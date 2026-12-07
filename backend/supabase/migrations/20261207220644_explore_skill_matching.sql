begin;

-- Explore and onboarding use the same catalog. Keep existing IDs, including
-- entries whose names differ only in capitalization.
insert into public.skills(name)
select entry.name
from (values
  ('Python'), ('Web Development'), ('JavaScript'), ('Git & GitHub'),
  ('UI Design'), ('Figma'), ('User Research'),
  ('Graphic Design'), ('Logo Design'), ('Branding'),
  ('Photography'), ('Photo Editing'), ('Video Editing'), ('Filmmaking'),
  ('Piano'), ('Guitar'), ('Singing'), ('Sketching'), ('Watercolor'), ('Digital Art'),
  ('Creative Writing'), ('Essay Writing'), ('Journaling'), ('Spanish'), ('French'), ('Nepali'),
  ('Cooking'), ('Meal Prep'), ('Baking'), ('Bread Making'), ('Fitness'), ('Running'),
  ('Yoga'), ('Meditation'), ('Dance'), ('Salsa'), ('Ballet'), ('Gardening'), ('Houseplants'),
  ('Budgeting'), ('Investing Basics'), ('Public Speaking'), ('Interview Prep'),
  ('Excel'), ('SQL'), ('Data Analysis'), ('Knitting'), ('Sewing'), ('Pottery'),
  ('Home Repair'), ('Bike Repair')
) as entry(name)
where not exists (
  select 1 from public.skills skill where lower(btrim(skill.name)) = lower(entry.name)
)
on conflict (name) do nothing;

create or replace function public.publish_my_public_profile()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null or not public.account_session_allowed() then
    raise insufficient_privilege using message = 'Verified session required';
  end if;
  if not exists (select 1 from public.profiles p where p.id = actor and p.suspended_at is null) then
    raise no_data_found using message = 'Save your public profile first';
  end if;
  if not exists (select 1 from public.user_skills s where s.user_id = actor) then
    raise invalid_parameter_value using message = 'Choose at least one skill to learn or teach';
  end if;

  update public.profiles
  set visible = true, onboarded = true, updated_at = now()
  where id = actor and suspended_at is null;
  return found;
end;
$$;
revoke all on function public.publish_my_public_profile() from public, anon, authenticated;
grant execute on function public.publish_my_public_profile() to authenticated;

commit;
