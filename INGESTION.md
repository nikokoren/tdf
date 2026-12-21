# Flamme Rouge scheduled previews and results

The [import workflow](https://github.com/nikokoren/tdf/actions/workflows/ingest.yml) checks the committed CX and road calendars on GitHub-hosted Linux. It can run without a device refresh. Choose **Run workflow** on main to check the live queue immediately. A zero count means there are no eligible incomplete races.

- Runs are scheduled at minutes 07 and 37 UTC, plus 22 and 52 from 09 through 18 UTC. GitHub may delay runs. Results are checked on mapped race days and the following two UTC days. Preview checks run independently. The job does not discover new calendar dates.
- For CX the Worker checks the existing D1 calendar, excludes cancellations and opens a job 30 minutes after scheduled start. Missing starts become eligible the next day. A podium is required to mark a race finished. Remaining World Cup tables are checked at most twice an hour. Retries end after the second calendar day following the race, using UTC in production.
- World Cup results come from the [organizer](https://www.ucicyclocrossworldcup.com/en/results). Match the exact date, venue, elite category and three ranked riders. The rolling [ranking](https://www.ucicyclocrossworldcup.com/en/ranking) must match its official PDF for date, category and rider order. Use the PDF points after checking the round scores. A late table never delays a podium or resets its reveal timer. A missed historical table may require a dated archive.
- Other CX races still depend on Cyclocross24, which returned HTTP 403 from both hosted environments. Run `node recipe/cx-recovery.mjs --once` from an authorized setup with access to that source for manual recovery. The scheduled collector rebuilds the relevant history in memory. The local cx_history.py archive remains private.
- For road races the Worker matches date, event, category and stage in D1 against [verified mappings](planning/road-days.json). The Wikidata importer requires a complete podium before inserting results. A 2026 replay found 154 of 159 podiums. The five Tour of Austria stages still need organizer data. This replay measures historical coverage and cannot predict publication delays. See [road coverage](planning/road-coverage.csv) for recorded routes and times. A reachable organizer page alone does not establish data availability.
- Before a new season update the calendar in D1 and planning/mvp-2026.csv, verify venue slugs and build new road mappings. The 2026 road index does not cover 2027.

## World Cup previews

The Worker uses [venue facts](planning/cx-venues.json) and checks each elite category against the organizer programme. Scheduled runs look ahead ten days. The target interval is daily at seven to ten days, six hours at two to six days and hourly on the previous day and race day. A delayed run uses the last successful refresh time to find overdue dates. A manual run checks all remaining mapped programmes.

Starting 72 hours before each individual race the collector requests [Open-Meteo](https://open-meteo.com/) hourly forecasts at approximate venue coordinates for the start hour in UTC. Credit Open-Meteo when displaying these data. The preceding 48-hour precipitation total can include forecast hours. It is not a measurement of course conditions. Forecasts expire after twelve hours, or three hours within a day of the start. Missing weather does not prevent start updates.

### Calendar and points

On quiet days with an upcoming World Cup venue, the device feed includes up to three subsequent selected meetings in `cup.dates`. The season runs from July through June. The optional `cup.tables` contains dated top-three points and gaps from the previous round for each eligible category. A tie has a zero gap. Missing rounds, incomplete latest tables or protected results suppress the affected table. Changing the playlist cannot bypass protection for earlier rounds. Calendar dates remain visible.

### Course sketches and rider form

The venue library links the reference image for each simplified course sketch. The year identifies the source edition. These are schematic drawings with an approximate pit location. Do not derive lap length, elevation or navigation from them. Hamme has a terrain-only fallback because the available map was for a different series.

Within five days, the collector checks the organizer programme and then the matching Cyclocross24 schedule row for ChronoRace PDFs. The fallback can return HTTP 403. Sheets must match the elite category, date, start time and total entry count. Substitutes are excluded. Entries are provisional and a published start list does not guarantee attendance.

The collector matches normalized full name, nation, birth year and category within the latest five completed World Cup rounds of this season. It skips ambiguous matches and incomplete archives. The three displayed riders have the best individual top-20 results, with recent places breaking ties. Zero renders as a dash and means no verified top-20 match. The feed never includes birth years or full rosters. Form requires the same past-round permissions as points and expires after 12 hours, or three hours in the last day. The countdown skips unavailable panels.

## Checks

- Run `python3 previews.py --all` without `--publish` to inspect upcoming programmes. Run `node recipe/check-road.mjs` for the isolated road replay.
- The [read-only workflow](https://github.com/nikokoren/tdf/actions/workflows/source-check.yml) probes public providers and replays four World Cup races into isolated SQLite. Review individual probe lines for provider failures. It has no production identity. Run locally with Python 3, lxml, curl, pdftotext and Node 24 after npm ci. Use `python3 -m unittest`, `npm test` and `node recipe/check-import.mjs`.

## Deployment

The Worker only enables /ingest when INGEST_AUDIENCE is set to the exact HTTPS endpoint in ingest.py. Preserve that variable on redeploy. The live workflow uses GitHub OIDC with signed owner and repository IDs, repository name, main ref, exact workflow path, event and runner type. No repository secrets or Cloudflare credentials are required by the job. Protect push access to main and review changes to this workflow and its dependencies. The endpoint returns pending jobs or due preview dates. It accepts validated result snapshots and targeted start and forecast updates for existing World Cup entries. It cannot overwrite podiums, add races, read installs or unlock spoilers.

Disable the import workflow in GitHub Actions to pause collection. Remove INGEST_AUDIENCE from the Worker to revoke the integration. LIVE_CX controls the older direct device-poll collector independently. GitHub can suspend scheduled workflows in public repositories after 60 days without repository activity. Check the Actions tab before a new season.
