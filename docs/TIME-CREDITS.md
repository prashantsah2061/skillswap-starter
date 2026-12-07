# Time credits

One credit represents 60 minutes of teaching. The database records whole minutes. Every email-verified account receives one 60-minute Starter credit. It appears in the account's credit history and can be used to learn on SkillSwap. Additional credits come from teaching. Credits cannot be bought, sold, or withdrawn.

## Booking and completion

- After both members choose to connect, either can open Sessions from Matches or Messages. A direct swap does not use credits and keeps its existing completion flow.
- If the Starter credit does not cover a lesson, choose **Credit-earning swap**. The proposal names one listed skill for each member to teach. Each teaches for half of the agreed duration and earns that amount once both report that the session happened. A one-hour swap earns each member half a credit.
- To spend credits, the learner proposes a **Credit lesson** with a listed skill from the teacher. A member can publish a profile with a learning goal or a teaching skill. For a one-way learning fit, **Request a lesson** opens the form with the matching skill selected. The form shows the teacher, skill, duration, cost, and balance. While the proposal is open, both participants can see the learner's current available balance. Acceptance rechecks availability and reserves the cost atomically. Rescheduling preserves the hold.
- Either participant can cancel before the scheduled start and release the hold. Blocking also cancels upcoming credit sessions. After the scheduled end, both participants can record or revise whether the session happened. Two confirmations settle the lesson. Two reports that it did not happen cancel it and release the hold. A missing or conflicting response leaves the credits held. Blocking after the start preserves the hold for review.
- Profile → Account shows available credits, upcoming holds, holds awaiting completion or review, and the 20 most recent credit activity entries, including the Starter credit.

Completed credit entries are based on the participants' attestations. SkillSwap does not verify time taught using call data. There is no automated settlement or staff review interface for unresolved holds. A site operator investigating an unresolved session can inspect its stored terms and participant responses. Keep the hold until the case is resolved under the site's review process.

## Setup

Apply the time credits migration and the Starter credit migration after the earlier migrations in the intended Supabase project. The Starter migration backfills 60 minutes to existing verified accounts and installs an Auth trigger for accounts verified at signup. Accounts verified later receive the same one-time grant on their first eligible credit-summary request. The database enforces the one-time key and fixed amount. Existing earned/spent activity and lesson reservations stay intact. Deploy the backend and frontend after the migrations. [Time credits migration](../backend/supabase/migrations/20261202155334_time_credits.sql) · [Starter credit migration](../backend/supabase/migrations/20261202183448_starter_credits_and_learner_only.sql)

The time-credit migration preserves the existing session RPC name and argument defaults. Its original implementation is moved to a private schema so callers cannot bypass credit rules. Participant checks and the existing account assurance and rate limits still apply. The private ledger stores one row per participant per settled session. The session row and account locks serialize state changes, and the learner hold and settlement update in the same transaction. Direct clients cannot write to session rows or private ledger tables. The Starter credit migration adds a fixed, one-time ledger entry and changes profile publication to require a learning goal while making teaching skills optional.

Run `node --test tests/discovery/credits.test.cjs` to exercise the database rules on a disposable PostgreSQL instance via PGlite.

Apply the [Explore skill matching migration](../backend/supabase/migrations/20261207220644_explore_skill_matching.sql) after the Starter credit migration to enable teacher-only profiles and populate the Explore catalog.
