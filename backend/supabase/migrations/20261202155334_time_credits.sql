begin;

create schema if not exists skill_credit_private;
revoke all on schema skill_credit_private from public, anon, authenticated;

alter table public.skill_sessions
  add column exchange_type text not null default 'swap',
  add column learner_id uuid,
  add column teaching_skill text,
  add column return_skill text,
  add column requester_completed boolean,
  add column partner_completed boolean,
  add constraint session_credit_terms check (
    (exchange_type = 'swap' and learner_id is null and teaching_skill is null and return_skill is null
      and requester_completed is null and partner_completed is null)
    or (exchange_type = 'lesson' and learner_id = created_by and learner_id is not null
      and teaching_skill is not null and return_skill is null)
    or (exchange_type = 'earning_swap' and learner_id is null and teaching_skill is not null
      and return_skill is not null and duration_minutes % 2 = 0)
  );

create index skill_sessions_credit_holds_idx on public.skill_sessions(learner_id)
  where exchange_type = 'lesson' and status in ('confirmed', 'reschedule_requested');

-- Settled activity survives session deletion. No client has ledger write access.
create table skill_credit_private.activity (
  session_id uuid not null,
  user_id uuid not null,
  minutes integer not null check (minutes between -240 and 240 and minutes <> 0),
  skill text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, session_id)
);
alter table skill_credit_private.activity enable row level security;
create index credit_activity_recent_idx on skill_credit_private.activity(user_id, created_at desc, session_id);

-- Updating the lock rows also makes concurrent writes at stricter isolation
-- levels fail with a serialization error instead of using a stale balance.
create table skill_credit_private.account_locks (user_id uuid primary key);
alter table skill_credit_private.account_locks enable row level security;
revoke all on all tables in schema skill_credit_private from public, anon, authenticated;

create function skill_credit_private.summary(p_user uuid)
returns jsonb language sql stable set search_path = ''
as $$
  with holds as (
    select coalesce(sum(duration_minutes) filter (where scheduled_at > now()), 0) as reserved,
           coalesce(sum(duration_minutes) filter (where scheduled_at <= now()), 0) as awaiting
    from public.skill_sessions
    where learner_id = p_user and exchange_type = 'lesson' and status in ('confirmed','reschedule_requested')
  ), recent as (
    select session_id, minutes, skill, created_at from skill_credit_private.activity
    where user_id = p_user order by created_at desc, session_id limit 20
  )
  select jsonb_build_object(
    'available', (select coalesce(sum(minutes), 0) from skill_credit_private.activity where user_id = p_user)
                 - holds.reserved - holds.awaiting,
    'reserved', holds.reserved, 'awaiting', holds.awaiting,
    'activity', coalesce((select jsonb_agg(to_jsonb(recent) order by created_at desc, session_id) from recent), '[]'::jsonb)
  ) from holds;
$$;

create function public.my_time_credits()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.account_session_allowed() then
    raise insufficient_privilege using message = 'Verified session required';
  end if;
  return skill_credit_private.summary(auth.uid());
end;
$$;
revoke all on function public.my_time_credits() from public, anon, authenticated;
grant execute on function public.my_time_credits() to authenticated;

-- The current balance is shared with the teacher only while a lesson
-- proposal is awaiting acceptance. Acceptance always rechecks under locks.
create function public.lesson_credit_quotes(p_session_ids uuid[])
returns table(session_id uuid, available_minutes bigint)
language sql stable security definer set search_path = ''
as $$
  select s.id, (skill_credit_private.summary(s.learner_id)->>'available')::bigint
    from public.skill_sessions s
    join public.matches m on m.id = s.match_id
    where cardinality(p_session_ids) <= 100 and s.id = any(p_session_ids)
      and s.exchange_type = 'lesson' and s.status = 'proposed'
      and auth.uid() in (m.user_a,m.user_b) and public.account_session_allowed()
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id,b.blocked_id) in ((m.user_a,m.user_b),(m.user_b,m.user_a))
      );
$$;
revoke all on function public.lesson_credit_quotes(uuid[]) from public, anon, authenticated;
grant execute on function public.lesson_credit_quotes(uuid[]) to authenticated;

-- Preserve the prior transitions for regular swaps. Revoke direct access so
-- the old completion and cancellation rules cannot bypass credit handling.
alter function public.act_on_skill_session(text, uuid, uuid, timestamptz, integer, text)
  set schema skill_credit_private;
revoke all on function skill_credit_private.act_on_skill_session(text, uuid, uuid, timestamptz, integer, text)
  from public, anon, authenticated;

create function public.act_on_skill_session(
  p_action text, p_match_id uuid default null, p_session_id uuid default null,
  p_scheduled_at timestamptz default null, p_duration_minutes integer default null,
  p_notes text default null, p_exchange_type text default 'swap',
  p_skill_id uuid default null, p_return_skill_id uuid default null
) returns setof public.skill_sessions
language plpgsql volatile security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  other_member uuid;
  session_row public.skill_sessions%rowtype;
  match_row public.matches%rowtype;
  taught text;
  taught_back text;
  account_id uuid;
begin
  if actor is null or not public.account_session_allowed() then
    raise insufficient_privilege using message = 'Verified session required';
  end if;

  if p_action <> 'propose' then
    select s.* into session_row from public.skill_sessions s where s.id = p_session_id;
  end if;
  select m.* into match_row from public.matches m
    where m.id = case when p_action = 'propose' then p_match_id else session_row.match_id end
      and actor in (m.user_a, m.user_b);
  if not found or exists (
    select 1 from public.user_blocks b
    where (b.blocker_id, b.blocked_id) in ((match_row.user_a, match_row.user_b), (match_row.user_b, match_row.user_a))
  ) then
    raise no_data_found using message = 'Session or match unavailable';
  end if;
  other_member := case when actor = match_row.user_a then match_row.user_b else match_row.user_a end;

  if p_action = 'propose' then
    if p_exchange_type = 'swap' then
      return query select * from skill_credit_private.act_on_skill_session(
        p_action, p_match_id, p_session_id, p_scheduled_at, p_duration_minutes, p_notes);
      return;
    end if;
    if p_exchange_type is null or p_exchange_type not in ('lesson','earning_swap')
       or (p_exchange_type = 'earning_swap' and p_duration_minutes % 2 <> 0) then
      raise invalid_parameter_value using message = 'Invalid credit session terms';
    end if;
    select k.name into taught from public.user_skills u join public.skills k on k.id = u.skill_id
    where u.user_id = other_member and u.skill_id = p_skill_id and u.direction = 'teach';
    if p_exchange_type = 'earning_swap' then
      select k.name into taught_back from public.user_skills u join public.skills k on k.id = u.skill_id
      where u.user_id = actor and u.skill_id = p_return_skill_id and u.direction = 'teach';
    end if;
    if taught is null or (p_exchange_type = 'earning_swap' and taught_back is null) then
      raise sqlstate 'PT422' using message = 'Choose a skill currently offered by each teacher.';
    end if;
    if p_exchange_type = 'lesson' and (skill_credit_private.summary(actor)->>'available')::bigint < p_duration_minutes then
      raise sqlstate 'PT409' using message = 'You need more available credits. Earn credits by teaching in a credit-earning swap.';
    end if;
    select * into strict session_row from skill_credit_private.act_on_skill_session(
      p_action, p_match_id, p_session_id, p_scheduled_at, p_duration_minutes, p_notes);
    return query update public.skill_sessions s set exchange_type = p_exchange_type,
      learner_id = case when p_exchange_type = 'lesson' then actor end,
      teaching_skill = taught, return_skill = taught_back
      where s.id = session_row.id returning s.*;
    return;
  end if;

  -- Lock the session before reading votes, times, or changing a hold.
  select s.* into strict session_row from public.skill_sessions s where s.id = p_session_id for update;
  if session_row.exchange_type = 'swap' then
    return query select * from skill_credit_private.act_on_skill_session(
      p_action, p_match_id, p_session_id, p_scheduled_at, p_duration_minutes, p_notes);
    return;
  end if;

  if p_action in ('complete','did_not_happen') then
    if session_row.status = 'completed' and p_action = 'complete' then
      return next session_row;
      return;
    end if;
    if session_row.status not in ('confirmed','reschedule_requested')
       or session_row.scheduled_at + make_interval(mins => session_row.duration_minutes) > now() then
      raise invalid_parameter_value using message = 'Completion opens after the scheduled lesson ends';
    end if;
  elsif p_action in ('cancel','reschedule') and session_row.status in ('confirmed','reschedule_requested')
      and session_row.scheduled_at <= now() then
    raise sqlstate 'PT422' using message = 'The session has started. Record whether it happened after its scheduled end.';
  elsif p_action = 'accept' and (
      coalesce(session_row.proposed_at, session_row.scheduled_at) <= now()
      or session_row.requester_completed is not null or session_row.partner_completed is not null
    ) then
    raise sqlstate 'PT422' using message = 'This proposal can no longer be accepted. Check the scheduled time and completion responses.';
  end if;

  -- Lock accounts in UUID order across all sessions affecting them.
  for account_id in select id from unnest(array[actor, other_member]) as members(id) order by id loop
    insert into skill_credit_private.account_locks(user_id) values (account_id)
      on conflict (user_id) do update set user_id = excluded.user_id;
  end loop;

  if p_action = 'accept' and session_row.exchange_type = 'lesson' and session_row.status = 'proposed'
     and (skill_credit_private.summary(session_row.learner_id)->>'available')::bigint < session_row.duration_minutes then
    raise sqlstate 'PT409' using message = 'The learner no longer has enough available credits. No credits were reserved.';
  end if;

  if p_action not in ('complete','did_not_happen') then
    return query select * from skill_credit_private.act_on_skill_session(
      p_action, p_match_id, p_session_id, p_scheduled_at, p_duration_minutes, p_notes);
    return;
  end if;

  if not public.consume_action_limit('session') then
    raise sqlstate 'P0001' using message = 'Action rate limit exceeded';
  end if;

  if actor = session_row.created_by then
    session_row.requester_completed := p_action = 'complete';
  else
    session_row.partner_completed := p_action = 'complete';
  end if;

  if session_row.requester_completed and session_row.partner_completed then
    if session_row.exchange_type = 'lesson' then
      insert into skill_credit_private.activity(session_id, user_id, minutes, skill)
      values (session_row.id, session_row.learner_id, -session_row.duration_minutes, session_row.teaching_skill),
             (session_row.id, case when actor = session_row.learner_id then other_member else actor end,
              session_row.duration_minutes, session_row.teaching_skill);
    else
      insert into skill_credit_private.activity(session_id, user_id, minutes, skill)
      values (session_row.id, session_row.created_by, session_row.duration_minutes / 2, session_row.return_skill),
             (session_row.id, case when actor = session_row.created_by then other_member else actor end,
              session_row.duration_minutes / 2, session_row.teaching_skill);
    end if;
    session_row.status := 'completed';
    session_row.proposed_at := null;
  elsif session_row.requester_completed is false and session_row.partner_completed is false then
    session_row.status := 'cancelled';
    session_row.proposed_at := null;
  end if;

  return query update public.skill_sessions s set
    requester_completed = session_row.requester_completed, partner_completed = session_row.partner_completed,
    status = session_row.status, proposed_at = session_row.proposed_at, updated_at = now()
    where s.id = session_row.id returning s.*;
end;
$$;

revoke all on function public.act_on_skill_session(text, uuid, uuid, timestamptz, integer, text, text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.act_on_skill_session(text, uuid, uuid, timestamptz, integer, text, text, uuid, uuid)
  to authenticated;

-- A block closes upcoming credit sessions while leaving already-started
-- sessions pending. Blocking alone must never settle a completed lesson.
create function skill_credit_private.cancel_upcoming_on_block()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  with upcoming as materialized (
    select s.id from public.skill_sessions s
    join public.matches m on m.id = s.match_id
    where m.user_a = least(new.blocker_id,new.blocked_id)
      and m.user_b = greatest(new.blocker_id,new.blocked_id)
      and s.exchange_type <> 'swap'
      and s.status in ('proposed','confirmed','reschedule_requested')
      and s.scheduled_at > now()
    order by s.id for update of s
  )
  update public.skill_sessions s set status = 'cancelled', proposed_at = null, updated_at = now()
    from upcoming u where s.id = u.id;
  return new;
end;
$$;
revoke all on function skill_credit_private.cancel_upcoming_on_block() from public, anon, authenticated;
create trigger release_upcoming_credits_on_block after insert on public.user_blocks
  for each row execute function skill_credit_private.cancel_upcoming_on_block();

commit;
