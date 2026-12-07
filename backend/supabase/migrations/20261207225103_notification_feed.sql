begin;

-- Keep the raw swipe table actor-only. This private function can read incoming
-- likes, but returns only actionable requests belonging to the current member.
create schema notification_private;
revoke all on schema notification_private from public, anon, authenticated;
grant usage on schema notification_private to authenticated;

create function notification_private.incoming_requests()
returns table (sender_id uuid, display_name text, requested_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select swipe.actor_id, sender.display_name, swipe.created_at
  from public.swipes swipe
  join public.profiles sender on sender.id = swipe.actor_id
  join public.profiles recipient on recipient.id = swipe.target_id
  where swipe.target_id = (select auth.uid())
    and (select public.account_session_allowed())
    and swipe.decision = 'like'
    and sender.visible and sender.onboarded and sender.suspended_at is null
    and recipient.visible and recipient.onboarded and recipient.suspended_at is null
    and not exists (
      select 1 from public.get_hidden_user_ids() hidden where hidden.user_id = swipe.actor_id
    )
    and not exists (
      select 1 from public.matches match
      where match.user_a = least(swipe.actor_id, swipe.target_id)
        and match.user_b = greatest(swipe.actor_id, swipe.target_id)
    )
  order by swipe.created_at desc, swipe.actor_id
  limit 50;
$$;
revoke all on function notification_private.incoming_requests() from public, anon, authenticated;
grant execute on function notification_private.incoming_requests() to authenticated;

-- Established connections, messages and sessions use their existing RLS.
-- Keep requests independent of the activity cap so messages cannot bury them.
create function public.get_my_notifications()
returns table (
  kind text, item_id uuid, partner_name text, occurred_at timestamptz,
  match_id uuid, event_time timestamptz, avatar_path text
)
language sql stable security invoker set search_path = ''
as $$
  with connections as (
    select m.id, m.created_at,
      case when m.user_a = (select auth.uid()) then m.user_b else m.user_a end as partner_id
    from public.matches m
    where (select auth.uid()) in (m.user_a, m.user_b)
  ), recent_activity as (
    select 'match'::text as kind, c.id as item_id, c.partner_id, c.created_at as occurred_at,
      c.id as match_id, null::timestamptz as event_time
    from connections c
    union all
    select 'message', msg.id, c.partner_id, msg.created_at, c.id, null
    from connections c
    cross join lateral (
      select m.id, m.created_at from public.messages m
      where m.match_id = c.id and m.sender_id = c.partner_id
      order by m.created_at desc, m.id desc
      limit 1
    ) msg
    union all
    select case s.status
        when 'proposed' then 'session_proposed'
        when 'reschedule_requested' then 'session_rescheduled'
        else 'session_confirmed'
      end,
      s.id, c.partner_id, s.updated_at, c.id, coalesce(s.proposed_at, s.scheduled_at)
    from public.skill_sessions s
    join connections c on c.id = s.match_id
    where (s.status = 'confirmed' and s.scheduled_at > now())
      or (s.status in ('proposed', 'reschedule_requested')
        and s.proposed_by <> (select auth.uid())
        and coalesce(s.proposed_at, s.scheduled_at) > now())
  ), newest as (
    select * from recent_activity order by occurred_at desc, item_id, kind limit 30
  ), partners as (
    select partner.*
    from public.get_match_partner_profiles(array(select distinct partner_id from newest)) partner
  )
  select 'request'::text as kind, request.sender_id as item_id, request.display_name as partner_name,
    request.requested_at as occurred_at, null::uuid as match_id, null::timestamptz as event_time, null::text as avatar_path
  from notification_private.incoming_requests() request
  union all
  select event.kind, event.item_id, partner.display_name, event.occurred_at, event.match_id, event.event_time, partner.avatar_path
  from newest event
  join partners partner on partner.user_id = event.partner_id
  order by occurred_at desc, item_id, kind;
$$;
revoke all on function public.get_my_notifications() from public, anon, authenticated;
grant execute on function public.get_my_notifications() to authenticated;

notify pgrst, 'reload schema';
commit;
