begin;

-- Extend the append-only ledger with an explicit starter-grant record. Existing
-- rows keep their amounts and receive the default session classification.
alter table skill_credit_private.activity
  add column entry_type text not null default 'session',
  add constraint credit_activity_entry_type_check
    check (entry_type in ('session', 'starter')),
  add constraint starter_credit_fixed_amount_check
    check (entry_type <> 'starter' or minutes = 60),
  add constraint starter_credit_fixed_key_check
    check ((entry_type = 'starter') = (session_id = '00000000-0000-4000-8000-000000000000'::uuid));

-- The ledger primary key and reserved starter ID enforce one grant per account.
create function skill_credit_private.grant_starter_credit_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into skill_credit_private.activity(session_id, user_id, minutes, skill, entry_type)
  values ('00000000-0000-4000-8000-000000000000'::uuid, new.id, 60, 'Starter credit', 'starter')
  on conflict (user_id, session_id) do nothing;
  return new;
end;
$$;
revoke all on function skill_credit_private.grant_starter_credit_on_signup() from public, anon, authenticated;
create trigger grant_starter_credit_on_signup after insert on auth.users
  for each row execute function skill_credit_private.grant_starter_credit_on_signup();

-- Install the trigger before backfilling so concurrent signups are covered.
insert into skill_credit_private.activity(session_id, user_id, minutes, skill, entry_type)
select '00000000-0000-4000-8000-000000000000'::uuid, u.id, 60, 'Starter credit', 'starter'
from auth.users u
on conflict (user_id, session_id) do nothing;

create or replace function skill_credit_private.summary(p_user uuid)
returns jsonb language sql stable set search_path = ''
as $$
  with holds as (
    select coalesce(sum(duration_minutes) filter (where scheduled_at > now()), 0) as reserved,
           coalesce(sum(duration_minutes) filter (where scheduled_at <= now()), 0) as awaiting
    from public.skill_sessions
    where learner_id = p_user and exchange_type = 'lesson' and status in ('confirmed','reschedule_requested')
  ), recent as (
    (select session_id, minutes, skill, created_at, entry_type from skill_credit_private.activity
     where user_id = p_user and entry_type = 'session' order by created_at desc, session_id limit 20)
    union all
    select session_id, minutes, skill, created_at, entry_type from skill_credit_private.activity
    where user_id = p_user and session_id = '00000000-0000-4000-8000-000000000000'::uuid
  )
  select jsonb_build_object(
    'available', (select coalesce(sum(minutes), 0) from skill_credit_private.activity where user_id = p_user)
                 - holds.reserved - holds.awaiting,
    'reserved', holds.reserved, 'awaiting', holds.awaiting,
    'activity', coalesce((select jsonb_agg(to_jsonb(recent) order by created_at desc, session_id) from recent), '[]'::jsonb)
  ) from holds;
$$;

-- A learning goal is enough to publish a profile.
create or replace function public.publish_my_public_profile()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not public.account_session_allowed() then
    raise insufficient_privilege using message = 'Verified session required';
  end if;
  if not exists (select 1 from public.profiles p where p.id = actor) then
    raise no_data_found using message = 'Save your public profile first';
  end if;
  if not exists (
    select 1 from public.user_skills s where s.user_id = actor and s.direction = 'learn'
  ) then
    raise invalid_parameter_value using message = 'Choose at least one skill you want to learn';
  end if;

  update public.profiles
  set visible = true, onboarded = true, updated_at = now()
  where id = actor;
  return true;
end;
$$;
revoke all on function public.publish_my_public_profile() from public, anon, authenticated;
grant execute on function public.publish_my_public_profile() to authenticated;

notify pgrst, 'reload schema';
commit;
