# Personal TRMNL backend

Use Node 24, npm ci, Python 3.11+ and curl. Run npm test and python3 -m unittest. Local testing requires no Cloudflare account.

```sh
npx wrangler d1 execute cycling --local --file schema.sql
./refresh.sh --local
node pair.js http://localhost:8787
npx wrangler d1 execute cycling --local --file pair.local.sql
npx wrangler dev --local --port 8787
```

Pair once per installation in a private directory. Only the reader key is needed. Rerun schema.sql on existing databases to add the link and publication tables. Discard old phone SVGs.

## Display and phone

Poll GET /feed with Authorization set to Bearer followed by a space and reader.local.txt contents. Insert results.liquid inside the Liquid loop over races. Filters include category, discipline and classification. Dates roll over at midnight UTC by default. Set the Worker variable `TIME_ZONE` to an IANA zone such as `Europe/Paris` for the paired display. The race start stays in the venue’s local time.

- Default hidden (also smart) hides results until someone opens Show results.
- ?mode=timed&hours=12 reveals each result 12 hours after first import, or sooner on scan. Default delay is 24 hours.
- ?mode=live shows available results without QR codes.

Pass one URL-encoded calendar edition ID per `race` parameter to follow specific races. Use the original calendar IDs for the Worker. Local studio identifiers are private to the offline file. For example, `/feed?mode=hidden&race=A&race=B&layout=auto` selects the two example IDs. Omit `race` for all matching events. Without `layout=auto` the feed keeps the entire list.

With `layout=auto`, the Worker groups the matches in schedule order, two per page. The current page changes on the hour UTC, observed at the next poll. Poll at least hourly to see each page or set `page=1` and advance the one-based page number explicitly. The response includes `page`, `pages` and `total`. Results never change the order. The schedule can change as the calendar refreshes.

Each race has an independent `view`. A `course` can include `start_gc` with a date and up to three permitted rows. A `results` view includes today's unlocked `tables` for the podium and available classifications. The Liquid partial handles these result sections. The 800 × 480 graphics and simulator controls live in the studio.

The time slot uses `start_local` while `status` is `scheduled`, displays Finished for `finished` and is omitted for `rest`. A confirmed result sets the finish status independently of permission to read the result. The estimated finish never changes the status.

| Mode | When the result arrives | When the results view replaces the course |
| --- | --- | --- |
| Show all | Show standings immediately | First poll with the result |
| Timed | Keep the course and add Show results | First poll after `reveal_at` (Unix seconds), or an earlier scan |
| Spoiler-free | Keep the course and add Show results | Only a scan on the selected race day |

At midnight the next agenda replaces the old one even if a delay is pending. A past deadline can make a dated prior GC eligible. A calendar change alone never unlocks a hidden result. Each race on a shared screen follows its own publication time and scan progress.

Only today's available, still-hidden result gets a QR. Anyone seeing the code can reveal that exact snapshot for the paired display for 28 days. Keep feed and QR URLs private. The visible page automatically posts the fragment token. A plain preview GET is inert, though a scanner running visible JavaScript could trigger it. Opening an older link never rolls back progress. The next stage keeps dated standings through the last known stage. Other races remain independent.

For immediate plugin refresh set Worker secrets TRMNL_PLUGIN (plugin setting ID), TRMNL_READER_HASH (SHA-256 hex of the raw reader key, first value in pair.local.sql) and TRMNL_TOKEN (server-only TRMNL bearer token authorized to refresh that plugin). Use wrangler secret put for each. Only that reader triggers POST /api/plugin_settings/{id}/refreshes. Other installations and failed refreshes rely on regular polling. Hardware check-in timing still applies.

## Import

By default ./refresh.sh --local imports the automated results. For an override use ./refresh.sh --local override.local.json with a JSON array of authorized final snapshots. Example shape with fictional data follows.

```json
[{"race":"REPLACE_WITH_CALENDAR_ID","day":"2026-07-04","stage":1,"winner":"Example rider","standings":"1. Example rider"}]
```

Use the exact edition ID and a date within that event. Include only standings as of that stage. Reimporting the same key replaces it. Omitting results retains existing snapshots. Serialize imports. For an existing calendar, python3 import_feed.py > feed.local.sql skips downloading. Import the generated SQL with wrangler d1 execute. Refresh from one trusted machine on a timer if desired, rather than fetching per viewer. A failed calendar download stops before D1 import. Monitor for missing routes and stale feeds.

## Optional deployment on Workers Free

Verify your account plan and source permissions first. Run npx wrangler login on your own machine, then npx wrangler d1 create cycling. Set database_id in a private copy of wrangler.jsonc to the returned UUID. Use --remote instead of --local for schema, refresh and pairing imports. Run npx wrangler deploy with that configuration, then pair using the actual HTTPS workers.dev origin. Keep the default free plan. No paid add-ons or custom domain required. No schedule is installed automatically.

[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) allows 100,000 requests per day and 10 ms CPU per invocation. [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) covers 5 million rows read and 100,000 written daily with 5 GB total. Limits are shared across the account. Monitor usage. This prototype has no public signup, per-user rate limiting or complete TRMNL layout. Check TRMNL account entitlements separately.

## Priority and start-time conversion

With `layout=auto`, add `priority=B` to keep selected event B first and rotate one other selection per page. The preferred event must already pass the race and category filters. When it is absent or racing alone, the standard layout applies. The response sets `priority: true` on a pinned race. Example request for a fixture with three selections is `/feed?layout=auto&race=A&race=B&race=C&priority=B`.

When the source time zone is known, the schedule adds an ISO timestamp in `start_utc` and the original `start_day`. The Liquid partial uses the [TRMNL time zone variable](https://docs.trmnl.com/go/private-plugins/templates#built-in-variables) `trmnl.user.time_zone_iana` and the race timestamp to compute the displayed clock, including daylight saving and a day offset when applicable. It keeps the venue time if conversion is unavailable. The account clock affects displayed times. The Worker setting `TIME_ZONE` still determines which date the feed selects.
