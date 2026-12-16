# GymIQ free and premium launch

New accounts start free without a trial. Existing trials, paid time and valid access codes continue to their expiry. Free users can plan and edit programmes, schedule workouts and rest, log sets, track runs, use Health on supported phones, view records, reports and patterns, share achievements and train with partners. They can set nutrition goals, use barcode lookup, build and schedule meals, use quick commands and view saved Insights, weekly check-ins and standard reviews.

Premium pays for new AI replies, Live Coach, cloud speech, AI reviews, AI meal planning, food photo and label analysis and new provider searches. Free users can read previously saved content. The shared Discover feed only requests a paid refresh for a Premium member.

Premium costs R100 for 30 days, manually renewed through the existing Yoco checkout. No automatic debit. Paid renewals extend the later of current membership/invited access. Redeeming a code grants premium and also enables the personal AI coach for that account. A premium code never grants owner or administrator permissions.

## Issue access codes

1. Sign into the owner account and open Account → Owner dashboard → Premium access codes.
2. Enter a label, premium duration (1–365 days), maximum recipients (1–100), redemption deadline (1–90 days), and optionally an account email restriction.
3. Create the code, then copy and share it privately. The full code is returned only once; the dashboard retains its last four characters and settings.
4. Recipients sign in and open Account → Have an access code? → Unlock premium. The same form appears at each paywall.
5. Revoke ends invited access associated with that code, without cancelling separately paid access. A redemption deadline only stops new redemptions; it does not shorten previously granted premium days.

Default codes grant 30 days, permit one recipient, and must be redeemed within 30 days. Redemption extends current access. Re-entering a previously redeemed code does not extend it again. Email restrictions use the authenticated, confirmed email supplied by the server, not an editable profile field.

## Security and operations

The server generates 96-bit random codes and stores SHA-256 hashes only. Code metadata, grants, management and redemption RPCs are inaccessible to customer/anonymous database roles. The two Edge Functions verify the signed-in user; only enabled owners can manage codes. Redemption is limited to ten attempts per account per hour. Row locks prevent exceeding usage caps and an account advisory lock serializes extensions, including Yoco confirmations. Failed code requests do not log the raw code. Codes are not payment records or revenue.

The free_training_paid_ai migration preserves ownership policies and the separate server membership check. Apply it alongside the updated workout week, meal plan, meal analysis, weekly check-in, search, form coaching and Discover functions. Keep the existing JWT settings.

Verification: `npm --prefix web test`, `npm --prefix web run build`, plus rollback-only SQL scripts in `scripts/verification/premium-access.sql`, `owner-app-access.sql` and `owner-dashboard.sql`. SQL fixtures cover free logging, saving session selections, undoing sets and finishing, free programme writes, ownership, invite redemption, idempotency, usage/email limits, revocation, in-progress recovery, billing extension and rate limiting. Mobile interface previews use demonstration codes, never production credentials.
