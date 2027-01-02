# Personal TRMNL backend

For the full-screen landscape prototype use [the dedicated setup](recipe/START-HERE.md). It creates an isolated deployment and builds `.race-cache/device/full.liquid` from `recipe/full.liquid` for use with `/feed?device=1`. The manual pairing instructions below are for the original generic feed. Do not mix the two pairing methods.

Use Node 24, npm ci, Python 3.11+ and curl. Run npm test and python3 -m unittest. Local testing requires no Cloudflare account.

```sh
npx wrangler d1 execute cycling --local --file schema.sql
./refresh.sh --local
node pair.js http://localhost:8787
npx wrangler d1 execute cycling --local --file pair.local.sql
npx wrangler dev --local --port 8787
```

Pair once per installation in a private directory. Only the reader key is needed. Run the idempotent `schema.sql` before updating an existing Worker. It adds per-reader defaults and rotation state while preserving prior pairings. Rebuild and reimport the calendar to include the new schedule fields. Discard old phone SVGs.

## Display and phone

Poll GET /feed with Authorization set to Bearer followed by a space and reader.local.txt contents. Insert `results.liquid` inside the Liquid loop over `races` and `upcoming.liquid` in the loop’s `else` branch. On an empty day the feed supplies up to two schedule-only previews from the next matching date. Filters include category, discipline and classification. Dates roll over at midnight UTC by default. Set the Worker variable `TIME_ZONE` to an IANA zone such as `Europe/Paris` for the paired display. Where the polling client can pass the account zone, append a URL-encoded IANA value such as `tz=Europe%2FParis`. This takes precedence over `TIME_ZONE`. A Liquid rendering variable alone cannot change an earlier poll.

New pairings created by `pair.js` default to Show all and a three-hour timed delay. Existing installations with no recorded defaults retain hidden mode and a 24-hour timed delay. Explicit parameters override defaults at the next successful poll.

- ?mode=hidden (also smart) hides results until someone opens Unlock results.
- ?mode=timed&hours=12 reveals each result 12 hours after first import, or sooner on scan.
- ?mode=live shows available results without QR codes.

Pass one URL-encoded calendar edition ID per `race` parameter to follow specific races. Use the original calendar IDs for the Worker. Local studio identifiers are private to the offline file. For example, `/feed?mode=hidden&race=A&race=B&layout=auto` selects the two example IDs. Omit `race` for all matching events. Without `layout=auto` the feed keeps the entire list.

With `layout=auto`, the Worker ranks filtered races before paginating. A sole top-ranked race stays first on every page, paired with one rotating race. When the best rank is tied, the Worker returns pairs in rank order, with earlier verified UTC starts first within each rank. Unknown starts come last within a rank. Use a 15-minute TRMNL poll. Each reader advances at most once per observed UTC quarter-hour slot, even after missed polls. A changed lineup or local day restarts at page one. A successful new scan holds the page for 90 seconds to accommodate the immediate refresh. Set `page=1` and increment the one-based page explicitly to bypass the cursor. A featured race has `rotation` only when two or more secondary races are scheduled. The response includes `page`, `pages` and `total`. Results never change the order. The schedule can change as the calendar refreshes.

Each race has an independent `view`. A `course` can include `start_gc` with the latest completed stage and date. A locked stage has `hidden: true` and no rider data. A permitted stage has up to three GC rows and any available classification leaders. Empty rows indicate unavailable standings. A `results` view includes today's unlocked `tables` for the podium and available classifications. The Liquid partial handles these result sections. The 800 × 480 graphics and simulator controls live in the studio.

The time slot uses `start_local` while `status` is `scheduled`, displays FINISHED for `finished` and is omitted for `rest`. A confirmed result sets the finish status independently of permission to read the result. Passing a verified start changes the label to Scheduled start. Passing a verified finish estimate without publication displays Awaiting results. Only a snapshot confirms the finish.

| Mode | When the result arrives | When the results view replaces the course |
| --- | --- | --- |
| Show all | Show standings immediately | First poll with the result |
| Timed | Keep the course and add Unlock results | First poll after `reveal_at` (Unix seconds), or an earlier scan |
| Spoiler-free | Keep the course and add Unlock results | Only a scan of this result |

At midnight the next agenda replaces the old one even if a delay is pending. A past deadline can make a dated prior GC eligible. A calendar change alone never unlocks a hidden result. Each race on a shared screen follows its own publication time and scan progress.

A single code points to the newest locked result for that race. Before publication it can open the prior stage. Once today’s result is published, the new code targets today. The `qr_day` and `qr_stage` fields identify its target. Anyone seeing the code can reveal that exact snapshot for the paired display for 28 days. Keep feed and QR URLs private. The visible page automatically posts the fragment token. A plain preview GET is inert, though a scanner running visible JavaScript could trigger it. Opening an older link never rolls back progress. Only the most recent completed stage can supply dated GC. A locked result or missing GC never falls back to an older table. Other races remain independent.

For immediate plugin refresh set Worker secrets TRMNL_PLUGIN (plugin setting ID), TRMNL_READER_HASH (SHA-256 hex of the raw reader key, first value in pair.local.sql) and TRMNL_TOKEN (server-only TRMNL bearer token authorized to refresh that plugin). Use wrangler secret put for each. Only that reader triggers POST /api/plugin_settings/{id}/refreshes. Other installations and failed refreshes rely on regular polling. Hardware check-in timing still applies.

## Import

By default ./refresh.sh --local imports the automated results. For an override use ./refresh.sh --local override.local.json with a JSON array of authorized final snapshots. Example shape with fictional data follows.

```json
[{"race":"REPLACE_WITH_CALENDAR_ID","day":"2026-07-04","stage":1,"winner":"Example rider","standings":"1. Example rider"}]
```

Use the exact edition ID and a date within that event. Include only standings as of that stage. Reimporting the same key replaces it. Omitting results retains existing snapshots. Serialize imports. For an existing calendar, python3 import_feed.py > feed.local.sql skips downloading. Import the generated SQL with wrangler d1 execute. Refresh from one trusted machine on a timer if desired, rather than fetching per viewer. A failed calendar download stops before D1 import. Monitor for missing routes and stale feeds.

## Optional deployment on Workers Free

Verify your account plan and source permissions first. Run npx wrangler login on your own machine, then npx wrangler d1 create cycling. Set database_id in a private copy of wrangler.jsonc to the returned UUID. Use --remote instead of --local for schema, refresh and pairing imports. Run npx wrangler deploy with that configuration, then pair using the actual HTTPS workers.dev origin. Keep the default free plan. No paid add-ons or custom domain required. No schedule is installed automatically.

[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) allows 100,000 requests per day and 10 ms CPU per invocation. [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) covers 5 million rows read and 100,000 written daily with 5 GB total. Limits are shared across the account. Monitor usage. This prototype has no public signup, per-user rate limiting or portrait and mashup layouts. Check TRMNL account entitlements separately.

## Priority and start-time conversion

The [native TRMNL form builder](https://help.trmnl.com/en/articles/10513740-custom-plugin-form-builder) offers multi-select and single-select fields. It lists no per-choice star control. For automatic priority, poll with `layout=auto` and omit `priority`. The ranking uses the calendar only. Grand Tours, Monuments and world championships rank above other WorldTour and CX World Cup events, followed by other races, then rest days. Both categories use identical rules. Use `priority=equal` to force pairs.

An unlocked full or featured CX result can include `next_race`. Equal splits and secondary cards omit that field. A World Cup result points to the next followed World Cup round, other CX results to the next followed CX event. Both require a later date and the same category. With explicit race IDs, include the future event IDs too. The response includes only the next date, event name, category, class and available start fields. No match means no footer. The Liquid partial converts the verified time to the TRMNL account zone.

With `layout=auto`, add `priority=B` to keep selected event B first and rotate one other selection per page. The preferred event must already pass the race and category filters. When it is absent or racing alone, the standard layout applies. The response sets `priority: true` on a pinned race. Example request for a fixture with three selections is `/feed?layout=auto&race=A&race=B&race=C&priority=B`.

When the source time zone is known, the schedule adds an ISO timestamp in `start_utc` and the original `start_day`. The Liquid partial uses the [TRMNL time zone variable](https://docs.trmnl.com/go/private-plugins/templates#built-in-variables) `trmnl.user.time_zone_iana` and the race timestamp to compute the displayed clock, including daylight saving and a day offset when applicable. It keeps the venue time if conversion is unavailable. The feed’s `tz` parameter or `TIME_ZONE` determines the agenda date. Check the pairing against the device before relying on local rollover.

## One Worker for every installation

Added 2 January 2027. A published recipe cannot ask each person to run their own Worker, so a shared Worker can recognise people by their TRMNL account ID instead of a reader key.

- The polling URL sends `user={{ trmnl.user.id }}` and `display={{ trmnl.device.friendly_id }}`. TRMNL lists both as [built-in variables](https://docs.trmnl.com/go/private-plugins/templates#built-in-variables) (checked 1 January 2027). Re-check there if displays suddenly get a 401.
- The Worker turns the account ID into a token with the secret `USER_SALT`. Only hashes of that token are stored, never the account or display ID. Changing the salt resets everyone’s scan history.
- A scan unlocks the result on all displays of that account. Each display, and each set of filters on it, keeps its own place in the rotation.
- Account IDs can be guessed. Someone who knows yours could reveal a result on your display, because the Worker answers that ID with your QR codes. The stored data holds nothing else about you.
- Without `USER_SALT` a Worker accepts reader keys only, which is the default for a personal installation. A reader key always wins over the account ID, and a mistyped key is refused.

Run the updated `schema.sql` before deploying, because rotation moved to `rotation_views`. Build the shared import file with `node recipe/build.js https://YOUR-HOST.workers.dev --shared`. It has no key field.

### Capacity

Measured 2 January 2027 with Cloudflare's local D1 on a calendar of the live size (146 days, 193 races). Limits are those of the free plan, which has refused every D1 query for the rest of the UTC day once a limit is reached since 1 September 2026. Re-check [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [Workers](https://developers.cloudflare.com/workers/platform/limits/) limits before relying on these numbers.

| Rows read per refresh | Before | After |
| --- | --- | --- |
| Cyclocross or all races | about 520 | 10 |
| CX World Cup pick, spoiler free | 936 | 28 |
| Race day | 359 | 21 |

A refresh writes one row, for the rotation. The daily 100,000 requests and 100,000 written rows are now the limit, which is roughly 1,000 displays at a 15 minute refresh.

- `recipe/memo.js` keeps answers that are the same for everybody in the `memo` table. Triggers empty it whenever the calendar or a result changes, so a new podium shows on the next refresh. Never put anything there that depends on a reader.
- QR images carry a public cache header, and `cache.enabled` in the Worker settings lets Cloudflare answer repeats. Every other response stays `no-store`.
- `POLLS` allows about 30 refreshes per account and minute. `NEW_ACCOUNTS` allows about 5 newly seen accounts per minute, because anyone can invent an ID. Above that the answer is 429 and the next refresh tries again. A Worker without these bindings has no limits.
- The scheduled import runs `recipe/upkeep.js` once a day. It forgets accounts that have not been seen for 180 days and codes older than 35 days. Installations with a reader key are never removed.
- None of this stops someone from using up the daily requests of a `workers.dev` address on purpose. That needs a custom domain with firewall rules, or the paid plan.

Run `schema.sql` before deploying this version.
