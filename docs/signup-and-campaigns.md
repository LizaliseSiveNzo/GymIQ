# GymIQ signup and campaign setup

## Release order

1. Apply `20261223090000_signup_funnel.sql` before updating the website. It adds fixed signup counters, an owner-only report and Google acceptance. Existing email registration keeps working independently.
2. Run `npm ci`, `npm run test --workspace web` and `npm run build:web` at the repository root with Node 24. Deploy the site with optional Meta measurement unset.
3. Check Home → Try a food search → One banana → Start a free food diary. The estimate must stay on the device. Try email signup, confirmation and setup. Check Owner dashboard → From visit to membership → Today. The public steps include test visits. Account outcomes exclude owners and flagged test users.
4. To roll back the website, restore the previous deployment. The additive database objects can remain unused. No existing signup or workout tables are replaced.

## Google sign-in

Open [Google Auth Platform](https://console.cloud.google.com/auth/clients) in the GymIQ Google Cloud project. Use the existing web OAuth client for this app or create one. Use an External audience, a support email and the basic email, profile and OpenID scopes. Add a test user in Audience while in testing. Use the public homepage, /privacy and /terms for branding. Before public rollout, check the Google publishing status and verification requirements.

- Authorized JavaScript origin is `https://www.gym-iq.co.za`
- Authorized redirect URI is `https://brnshmmsyfitmotauaud.supabase.co/auth/v1/callback`
- Under [Supabase URL Configuration](https://supabase.com/dashboard/project/brnshmmsyfitmotauaud/auth/url-configuration) allow `https://www.gym-iq.co.za/workout`. Preserve existing recovery and email redirect URLs.
- Save the Google web client ID and secret directly in [Supabase Auth Providers](https://supabase.com/dashboard/project/brnshmmsyfitmotauaud/auth/providers) and enable Google. Never put the secret in the website or chat.

[Supabase’s Google integration guide](https://supabase.com/docs/guides/auth/social-login/auth-google) describes the provider configuration. Test new and returning users in Chrome and Safari. A first Google login prompts for adult eligibility and terms before setup. A returning user should keep their existing account. In an embedded Facebook or Instagram browser use the copy-link option to continue in a regular browser. Email login remains available. Disabling Google hides its button on the next sign-in page load.

## Measure the next campaign

Create a link under **Owner dashboard → From visit to membership → Compare Meta ads**. Use one code per creative. Example link for a coaching demonstration

https://www.gym-iq.co.za/?ref=meta_coach_01&utm_source=meta&utm_medium=paid_social&utm_campaign=coach_01

Use only campaign codes without personal information. Enter the spend for the same dates to compare cost per confirmed account. Compare finished setups too. Spend is local and resets when the report reloads. The account source is the first saved referral within 30 days. Switching device or losing browser storage may lose attribution. A Facebook referral alone does not establish a paid click.

Public activity counts each step once per tab per South African day when session storage works. These anonymous aggregates are best-effort, can include automated visits and cannot be reconciled person by person. Registration errors include form validation and rejected submissions. Account outcomes are authoritative counts for signups in the selected period, including later progress. The first-activity measure checks existing workouts or food entries. Deleted entries can change the result. Live payment means at least one confirmed live payment, independent of current access. There is no historical backfill of website taps.

## Optional Meta event

Keep disabled until the owner confirms the correct dataset, applicable terms, permitted events and domain in [Events Manager](https://business.facebook.com/events_manager2/). If the category restricts registrations, continue with the first-party comparison. See [Meta data rules](https://secure.facebook.com/business/data-privacy/compliance) and [Conversions API parameters](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/v25.0).

1. Apply `20261223090100_optional_registration_event.sql` and deploy `registration-event` with authentication enabled. Set `META_DATASET_ID`, `META_CONVERSIONS_TOKEN` and `META_TEST_EVENT_CODE` in Supabase Edge Function secrets. Leave `META_REGISTRATION_LIVE` unset. Keep tokens out of Vercel and source control.
2. Set `VITE_META_REGISTRATION=true` only for an approved test build. A visit with a valid Meta click ID will offer a separate, unchecked opt-in. Confirm a fresh registration in that same tab within 24 hours. Look for one CompleteRegistration in Test Events. Declining, existing-account login and an unconfirmed email should produce none. New tabs, different browsers and offline exits can undercount conversions.
3. Only after approval and successful testing, remove the test code, set `META_REGISTRATION_LIVE=true` and enable the website flag on the approved production build. Disable delivery by unsetting both server switches. Remove the website flag and rebuild to hide the option.
4. For a future campaign, select website conversions and the approved dataset with CompleteRegistration as the optimisation event when available. Compare confirmed registrations and cost by tagged link before increasing spend. No existing campaign or budget is changed by this code.
