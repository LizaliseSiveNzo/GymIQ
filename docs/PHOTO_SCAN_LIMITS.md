# Photo scan usage safeguards

Each accepted photo analysis reserves a request before Google is contacted. The
reservation remains counted if the request fails, times out, is interrupted,
or does not identify a food. Free accounts have three attempts per South
African calendar day. All accounts share a maximum of 500 attempts per day and
10,000 per month; those interim limits live in `reserve_photo_scan` and should
be reviewed as the customer base and provider prices change. All accounts are
also limited to 10 attempts per minute. Manual food logging remains available.

The owner dashboard shows this month's attempts, outcomes, reported tokens and
missing token reports. The anonymous provider ledger survives account deletion;
it contains no photos, prompts or user IDs. Its `reserved` status can mean an
interrupted function or a failed outcome update, so it must not be assumed to
be free. Historic premium scans are not included.

These are request-count limits, not a currency-denominated billing ceiling.
Google billing is the source of actual charges, and other features using Google
are outside these limits. Configure and review provider-side quotas and billing
alerts separately; do not treat token reports as complete invoices.
