# Release checks and recovery

Owner: Lizalise Nzo. Before a customer-facing release, run the web checks on the exact commit, verify the database migrations against an isolated test environment, and review payment, workout, food and coach paths. Do not put production credentials or customer data in CI or logs.

## Release process

1. Open a pull request against `main`. Wait for **Web checks / test-and-build** to pass on its latest commit; check that the build and all tests ran. A passing earlier commit is not enough after a new push.
2. Review migrations and Edge Function changes separately. The web checks do not run database, real-payment or signed-in phone tests. Run the relevant SQL security and regression tests on an isolated Supabase environment; the older `supabase/tests/launch_security.sql` predates current workout rules and must be updated before relying on it.
3. For backend changes, deploy backward-compatible database changes first, verify them, then deploy functions and frontend. Record the prior working deployment, function versions and migration changes. Confirm that existing app versions can still talk to the backend during rollout.
4. Confirm the production deployment uses the intended commit and is ready. A GitHub test run on its own does not hold a Vercel deployment; configure Vercel Deployment Checks separately and test a deliberately failing check before relying on that release gate.
5. Test sign-in, workout logging and finishing, offline queue recovery, food logging, and owner payment review using controlled accounts. Use provider test mode for checkout where possible; confirm the real paid path and webhook with a controlled transaction before commercial launch. Do not use customers as test fixtures.

## Monitor and respond

- Review the owner dashboard reliability reports, payment review and AI usage; compare payment outcomes with Yoco's records. Client-reported issues and AI cost estimates are incomplete.
- Check Supabase Edge Function and database logs for repeated 4xx/5xx errors in checkout, webhook, sync and coach, and Vercel deployment/runtime status. Confirm each platform's retention; short-lived logs are not a durable alerting system.
- Assign an owner for monitoring and set up an independent alert destination and retention appropriate to the service plan. Test an alert in an isolated environment; never put a webhook secret, payment data, health information or access token into a test alert.

## Frontend rollback

Identify the last known good production deployment in Vercel and verify its commit and backend compatibility before using Vercel's rollback controls. A frontend rollback does not roll back database migrations or functions. Vercel rollback can change automatic production promotion settings; verify and restore the intended promotion configuration after the incident. Refresh an installed PWA and verify users can sign in and use the critical paths. Never force-promote a failing release to bypass a check.

## Database and backend recovery

- Check Supabase's actual plan, backup schedule, latest successful backup, retention and restore permissions in **Database → Backups**. Do not assume a backup exists. Supabase says Free plans require manual backups; paid plans have different retention. Storage object contents are not included in database backups. [Supabase backups](https://supabase.com/docs/guides/platform/backups)
- Rehearse restoring a sanitized or disposable backup to a separate non-production project. Verify account isolation, memberships, workouts, food, migration history and Storage separately. Do not restore over production as a drill. Record the restore date, duration, result, data age and remaining gaps.
- Before a real restore, stop and assess the data that would be lost since the backup, preserve evidence and coordinate payment/webhook reconciliation. A database restore is not a frontend rollback and may require replaying or reconciling later payments and uploads. Use an approved incident plan for the actual production restore.
- For an Edge Function regression, compare the last working source and secrets configuration, deploy a compatible prior version or forward fix, then verify affected flows. Never expose secret values. Schema changes may not be safely reversible; use a reviewed forward migration where possible.

## Commercial hosting

Confirm the Vercel team plan before accepting paying customers. Vercel's Hobby plan is for personal, non-commercial use; switching plans may incur charges and requires the account owner's decision. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
