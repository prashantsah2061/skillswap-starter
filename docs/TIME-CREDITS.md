# Time credits

One credit represents 60 minutes of teaching. The database records whole minutes. Credits can only be used to learn on SkillSwap. There is no signup grant or purchase, sale, or withdrawal flow.

## Booking and completion

- After both members choose to connect, either can open Sessions from Matches or Messages. A direct swap does not use credits and keeps its existing completion flow.
- To earn a first balance, choose **Credit-earning swap**. The proposal names one listed skill for each member to teach. Each teaches for half of the agreed duration and earns that amount once both report that the session happened. A one-hour swap earns each member half a credit.
- To spend credits, the learner proposes a **Credit lesson** with a listed skill from the teacher. The form shows the teacher, skill, duration, cost, and balance. While the proposal is open, both participants can see the learner's current available balance. Acceptance rechecks availability and reserves the cost atomically. Rescheduling preserves the hold.
- Either participant can cancel before the scheduled start and release the hold. Blocking also cancels upcoming credit sessions. After the scheduled end, both participants can record or revise whether the session happened. Two confirmations settle the lesson. Two reports that it did not happen cancel it and release the hold. A missing or conflicting response leaves the credits held. Blocking after the start preserves the hold for review.
- Profile → Account shows available credits, upcoming holds, holds awaiting completion or review, and the 20 most recent earned or spent entries.

Completed credit entries are based on the participants' attestations. SkillSwap does not verify time taught using call data. There is no automated settlement or staff review interface for unresolved holds. A site operator investigating an unresolved session can inspect its stored terms and participant responses. Keep the hold until the case is resolved under the site's review process.

## Setup

Apply [the time credits migration](../backend/supabase/migrations/20261202155334_time_credits.sql) after the existing migrations in the intended Supabase project. Apply it first in a development project and verify with two matched accounts with listed teaching skills. Reload the PostgREST schema cache if the new RPCs are not picked up, then deploy the backend and frontend. This uses the existing Supabase Auth settings and backend proxy URL. No new environment variables or seed balances are required.

The migration preserves the existing session RPC name and argument defaults. Its original implementation is moved to a private schema so callers cannot bypass credit rules. Participant checks and the existing account assurance and rate limits still apply. The private ledger stores one row per participant per settled session. The session row and account locks serialize state changes, and the learner hold and settlement update in the same transaction. Direct clients cannot write to session rows or private ledger tables.

Run `node --test tests/discovery/credits.test.cjs` to exercise the database rules on a disposable PostgreSQL instance via PGlite.
