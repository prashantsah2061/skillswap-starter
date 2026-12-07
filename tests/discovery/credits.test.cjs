const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");

test("time credits reserve once, require agreement, and settle atomically with participant-only access", async () => {
  const db = new PGlite();
  const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const [a, b, outsider, match, cooking, guitar, learner, unverified] = [1, 2, 3, 4, 5, 6, 7, 8].map(id);
  const role = async user => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims', $1, false)",
      [JSON.stringify({ sub: user, session_id: user, aal: "aal1" })]);
    await db.exec("set role authenticated");
  };
  const summary = async () => (await db.query("select public.my_time_credits() as value")).rows[0].value;
  const action = async (name, session) =>
    (await db.query("select * from public.act_on_skill_session(p_action => $1, p_session_id => $2)", [name, session])).rows[0];
  const propose = async (type, duration, skill = null, returnSkill = null, matchId = match) => (await db.query(
    "select * from public.act_on_skill_session('propose', $1, null, now() + interval '1 day', $2, '', $3, $4, $5)",
    [matchId, duration, type, skill, returnSkill])).rows[0].id;
  const end = async (user, session) => {
    await db.exec("reset role");
    await db.query("update public.skill_sessions set scheduled_at = now() - interval '4 hours' where id = $1", [session]);
    await role(user);
  };
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
        raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}');
      create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id));
      create table auth.mfa_factors(user_id uuid, status text);
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
      grant usage on schema auth to authenticated, anon;
    `);
    for (const migration of [
      "202609210001_initial_schema.sql", "202610280001_private_account_profiles.sql",
      "20261106205430_matching_messaging.sql", "20261106210208_session_scheduling.sql",
      "20261106211146_user_safety_controls.sql", "20261106211800_public_onboarding_visibility.sql",
      "20261106214000_profile_update_grants.sql", "20261107000100_discovery_ranking_and_visibility.sql",
      "20261202155334_time_credits.sql",
    ]) await db.exec(fs.readFileSync("backend/supabase/migrations/" + migration, "utf8"));
    for (const user of [a, b, outsider]) {
      await db.query("insert into auth.users(id,email_confirmed_at) values ($1,now())", [user]);
      await db.query("insert into auth.sessions values ($1,$1)", [user]);
      await db.query("insert into public.profiles(id,display_name) values ($1,'Member')", [user]);
    }
    await db.query("insert into public.matches(id,user_a,user_b) values ($1,$2,$3)", [match,a,b]);
    await db.query("insert into public.skills(id,name) values ($1,'Cooking'),($2,'Guitar')", [cooking,guitar]);
    await db.query("insert into public.user_skills(user_id,skill_id,direction) values ($1,$3,'teach'),($2,$4,'teach')", [a,b,cooking,guitar]);

    await role(a);
    assert.deepEqual(await summary(), { available: 0, reserved: 0, awaiting: 0, activity: [] });
    await assert.rejects(() => propose("lesson", 30, guitar), { code: "PT409" });
    await assert.rejects(() => propose("earning_swap", 120, cooking, cooking), { code: "PT422" });
    await assert.rejects(() => db.exec("update public.skill_sessions set duration_minutes=240"), { code: "42501" });
    await assert.rejects(() => db.exec("select * from skill_credit_private.activity"), { code: "42501" });
    const swap = await propose("earning_swap", 120, guitar, cooking);
    await role(b);
    await action("accept", swap);
    await assert.rejects(() => action("complete", swap), { code: "22023" });
    await end(b, swap);
    assert.equal((await action("complete", swap)).status, "confirmed");
    assert.equal((await summary()).available, 0);
    await role(a);
    assert.equal((await action("complete", swap)).status, "completed");
    await action("complete", swap);
    assert.equal((await summary()).available, 60);

    const first = await propose("lesson", 60, guitar);
    const second = await propose("lesson", 60, guitar);
    const quote = () => db.query("select * from public.lesson_credit_quotes(array[$1::uuid])", [first]);
    await role(outsider);
    assert.equal((await quote()).rows.length, 0);
    await assert.rejects(() => action("accept", first), { code: "P0002" });
    await role(b);
    assert.equal(Number((await quote()).rows[0].available_minutes), 60);
    await action("accept", first);
    assert.equal((await quote()).rows.length, 0);
    await assert.rejects(() => action("accept", second), { code: "PT409" });
    await role(a);
    assert.equal((await summary()).reserved, 60);
    assert.equal((await summary()).available, 0);
    await action("cancel", first);
    assert.equal((await summary()).available, 60);
    await role(b);
    await action("accept", second);
    await end(a, second);
    assert.equal((await summary()).awaiting, 60);
    assert.equal((await action("complete", second)).status, "confirmed");
    await role(b);
    assert.equal((await action("did_not_happen", second)).status, "confirmed");
    assert.equal((await summary()).available, 60);
    await assert.rejects(() => action("cancel", second), { code: "PT422" });
    assert.equal((await action("complete", second)).status, "completed");
    assert.equal((await summary()).available, 120);
    await role(a);
    const settled = await summary();
    assert.equal(settled.available, 0);
    assert.equal(settled.awaiting, 0);
    assert.equal(settled.activity.find(entry => entry.session_id === second).minutes, -60);

    await role(b);
    const noShow = await propose("lesson", 30, cooking);
    const upcoming = await propose("lesson", 30, cooking);
    await role(a);
    await action("accept", noShow);
    await action("accept", upcoming);
    await end(a, noShow);
    assert.equal((await action("did_not_happen", noShow)).status, "confirmed");
    await role(b);
    assert.equal((await action("did_not_happen", noShow)).status, "cancelled");
    const beforeBackfill = await summary();
    assert.equal(beforeBackfill.reserved, 30);
    assert.equal(beforeBackfill.awaiting, 0);

    await db.exec("reset role");
    await db.query("insert into auth.users(id) values ($1)", [unverified]);
    await db.exec(fs.readFileSync("backend/supabase/migrations/20261202183448_starter_credits_and_learner_only.sql", "utf8"));
    const starters = async () => { await db.exec("reset role"); return (await db.query(`select user_id, minutes from skill_credit_private.activity
      where entry_type = 'starter' order by user_id`)).rows;
    };
    assert.deepEqual(await starters(), [a, b, outsider, unverified].map(user_id => ({ user_id, minutes: 60 })));
    await role(b);
    const afterBackfill = await summary();
    assert.equal(afterBackfill.available, beforeBackfill.available + 60);
    assert.equal(afterBackfill.reserved, beforeBackfill.reserved);
    assert.equal(afterBackfill.awaiting, beforeBackfill.awaiting);
    assert.deepEqual(afterBackfill.activity.filter(entry => entry.entry_type === "session")
      .map(({ entry_type, ...entry }) => entry), beforeBackfill.activity);
    // The grant is already recorded while account access still requires verification.
    await role(unverified);
    await assert.rejects(() => summary(), { code: "42501" });
    await db.exec("reset role");
    await db.query("update auth.users set email_confirmed_at = now() where id = $1", [unverified]);
    await db.query("insert into auth.sessions values ($1,$1)", [unverified]);
    await role(unverified);
    assert.equal((await summary()).available, 60);
    assert.equal((await summary()).available, 60);
    await role(a);
    const afterSpending = await summary();
    assert.equal(afterSpending.available, 60);
    assert.deepEqual(afterSpending.activity.filter(entry => entry.entry_type === "session")
      .map(({ entry_type, ...entry }) => entry), settled.activity);
    await role(b);
    await db.query("insert into public.user_blocks(blocker_id, blocked_id) values ($1,$2)", [b,a]);
    assert.equal((await summary()).available, 180);
    await assert.rejects(() => action("complete", upcoming), { code: "P0002" });

    await db.exec(`reset role;
      create role supabase_auth_admin;
      grant usage on schema auth to supabase_auth_admin;
      grant insert on auth.users to supabase_auth_admin;
      set role supabase_auth_admin`);
    await db.query("insert into auth.users(id) values ($1) on conflict do nothing", [learner]);
    await db.query("insert into auth.users(id) values ($1) on conflict do nothing", [learner]);
    await db.exec("reset role");
    assert.deepEqual(await starters(), [a, b, outsider, learner, unverified].map(user_id => ({ user_id, minutes: 60 })));
    await db.query("update auth.users set email_confirmed_at = now() where id = $1", [learner]);
    await db.query("insert into auth.sessions values ($1,$1)", [learner]);
    await db.query("insert into public.profiles(id, display_name) values ($1,'Learner')", [learner]);
    const teacher = outsider;
    await db.exec(fs.readFileSync("backend/supabase/migrations/20261207220644_explore_skill_matching.sql", "utf8"));
    assert.deepEqual((await db.query("select id from public.skills where lower(name) = 'guitar'")).rows, [{ id: guitar }]);
    assert.equal((await db.query("select count(*)::int as total from public.skills where name = 'Figma'")).rows[0].total, 1);
    await role(teacher);
    await assert.rejects(() => db.query("select public.publish_my_public_profile()"), { code: "22023" });
    await db.exec("reset role");
    await db.query("insert into public.user_skills(user_id,skill_id,direction) values ($1,$3,'learn'),($2,$3,'teach')",
      [learner,teacher,guitar]);

    await role(learner);
    const signupBalance = await summary();
    assert.equal(signupBalance.available, 60);
    assert.deepEqual(signupBalance.activity.map(({ entry_type, skill, minutes }) => ({ entry_type, skill, minutes })),
      [{ entry_type: "starter", skill: "Starter credit", minutes: 60 }]);
    await Promise.all([summary(), summary(), summary()]);
    assert.equal((await starters()).filter(row => row.user_id === learner).length, 1);
    await role(learner);
    await assert.rejects(() => db.query(`insert into skill_credit_private.activity
      (session_id,user_id,minutes,skill,entry_type) values ($1,$2,60,'Starter credit','starter')`, [id(999), learner]), { code: "42501" });
    // Even an administrative retry is idempotent; malformed starter amounts
    // are rejected by the database check constraint.
    await db.exec("reset role");
    await assert.rejects(() => db.query(`insert into skill_credit_private.activity
      (session_id,user_id,minutes,skill,entry_type) values ('00000000-0000-4000-8000-000000000000',$1,60,'Starter credit','starter')`, [learner]), { code: "23505" });
    await assert.rejects(() => db.query(`insert into skill_credit_private.activity
      (session_id,user_id,minutes,skill,entry_type) values ('00000000-0000-4000-8000-000000000000',$1,61,'Starter credit','starter')`, [id(900)]), { code: "23514" });
    await role(learner);
    await db.query("update public.profiles set display_name = 'New name' where id = $1", [learner]);
    assert.equal((await db.query("select public.publish_my_public_profile() as published")).rows[0].published, true);
    await role(teacher);
    await db.query("select public.publish_my_public_profile()");
    const teacherBalance = (await summary()).available;
    assert.equal((await db.query("select * from public.record_swipe($1, 'like')", [learner])).rows[0].matched, false);
    await role(learner);
    assert.deepEqual((await db.query("select skill_id, direction from public.user_skills where user_id = $1", [teacher])).rows,
      [{ skill_id: guitar, direction: "teach" }]);
    assert.deepEqual(await summary(), signupBalance);
    const connection = (await db.query("select * from public.record_swipe($1, 'like')", [teacher])).rows[0];
    assert.equal(connection.matched, true);
    const starterLesson = await propose("lesson", 60, guitar, null, connection.match_id);
    assert.equal((await summary()).available, 60);
    await role(teacher);
    assert.equal((await action("accept", starterLesson)).status, "confirmed");
    await role(learner);
    assert.equal((await summary()).reserved, 60);
    assert.equal((await summary()).available, 0);
    await end(learner, starterLesson);
    assert.equal((await action("complete", starterLesson)).status, "confirmed");
    assert.equal((await summary()).awaiting, 60);
    await role(teacher);
    assert.equal((await summary()).available, teacherBalance);
    assert.equal((await action("complete", starterLesson)).status, "completed");
    await action("complete", starterLesson);
    assert.equal((await summary()).available, teacherBalance + 60);
    await role(learner);
    const spent = await summary();
    assert.deepEqual([spent.available, spent.reserved, spent.awaiting], [0, 0, 0]);
    assert.equal(spent.activity.find(entry => entry.session_id === starterLesson).minutes, -60);
    assert.equal(spent.activity.filter(entry => entry.entry_type === "starter").length, 1);
  } finally {
    await db.close();
  }
});
