# Flamme Rouge

A year-round cycling calendar and spoiler-aware race display for TRMNL. The red pennant marks the final kilometre. Upload the [512 × 512 icon](studio/flamme-rouge.svg) in the plugin settings. It follows [TRMNL’s icon size and format recommendation](https://docs.trmnl.com/go/plugin-marketplace/plugin-creation). The studio, review board and phone results page share the same vector artwork in [studio/brand.js](studio/brand.js).

## Full-screen landscape field test

See [device setup](recipe/START-HERE.md) for the private TRMNL plugin and dedicated D1 setup. The downloadable setup kit already has a private calendar. From this checkout first run the MVP import below to generate `.race-cache/mvp/feed.sql`. Run `npm ci`, `node recipe/setup.js --local` and `node recipe/check.js` before connecting an account. `node recipe/render.js` writes private HTML fragments for local preview with the TRMNL stylesheet. Replays contain actual results.

[The source template](recipe/full.liquid) uses TRMNL’s native full-screen layout and the [review board artwork](studio/race-art.js). Build the paste-ready template with `node recipe/build.js` after loading the MVP snapshot. Use `.race-cache/device/full.liquid` in the markup editor. The service uses a 15-minute on-demand CX check, no scheduled Worker and no repository secrets. Today's selection defaults to spoiler-free. Replays have separate scan progress. For this build the schedule ends with the 2027 CX Worlds. This implementation targets full-screen landscape only.

## Calendar development

Use Python 3.11+, curl and lxml. Run from this directory. See [BACKEND.md](BACKEND.md) for Wrangler, pairing and D1 instructions.

```sh
python3 -m pip install -r requirements.txt
python3 pipeline.py
python3 cycling.py --date 2026-04-12
python3 cycling.py --date 2026-12-19 --discipline cx --category women
python3 -m unittest
```

The pipeline builds calendar.json and separate private results.local.json snapshots. Keep the .race-cache directory, snapshots and SQL private. Use one writer. The normal refresh downloads mapped road schedules and enriches race days from two days ago through five days ahead. Run ./refresh.sh --local for the same refresh followed by local D1 import. Use a single machine for recurring jobs. No scheduler is installed.

For historical details select an inclusive date range or repeat --edition with slugs from sources.py. Full editions require many requests on the first run. A subsequent refresh retains matching days. To load the backfill without downloading again, run python3 import_feed.py > feed.local.sql and import as described in BACKEND.md.

```sh
python3 pipeline.py --edition tour-de-france --edition tour-de-france-femmes
python3 pipeline.py --from-day 2026-04-12 --to-day 2026-04-12
```

## Replay the 2026 MVP locally

The [selected calendar](planning/mvp-2026.csv) includes 38 road editions and 26 elite cyclocross entries across the 2026–27 season. A men's and a women's edition each count once. Run with Python 3.11+, curl, lxml and Node 24. This path uses a separate directory and an in-memory SQLite database. It never writes to the paired Worker or schedules a job.

```sh
npm ci
python3 mvp.py --refresh-cx --fetch-gpx
python3 mvp.py --offline
node verify-mvp.js
python3 studio/build.py --demo --mvp
```

- **Schedule and results.** The importer matches the local calendar by date, category and event. Without a local calendar it saves a base schedule from INRNG and Cyclocross24. It reads road editions, stage dates, places, distances and ranked results from the [Wikidata API](https://www.wikidata.org/w/api.php). A stage needs three explicitly ranked riders. An edition’s final GC can supplement the last stage only. Missing dates or inconsistent stage numbers stop the import. A prologue occupies slot 1. The [cancelled Vuelta stage](https://www.cyclingstage.com/vuelta-2026-results/stage-3-spain-results-2026/) keeps its place in the schedule without a podium.
- **Other sources.** `--refresh-cx` checks start times and completed results on Cyclocross24. When an archived copy of the [Tour of Austria results](https://tourofaustria.com/ergebnisse/) is present at `.race-cache/mvp/austria-2026.html`, it fills five missing stage podiums. This is a manual input. Existing private snapshots can supply missing results for matching race days. The MVP fetches neither ProCyclingStats nor Tour organizer pages.
- **Finales.** One-day races also keep the last 40 km of the track in 100 steps of 400 metres: height, road direction and five rounded map positions for the forecast. They count back from the finish. Stages do not have one yet. Checked 2 January 2027 on the [Omloop 2026 track](planning/finale-omloop-2026.json): with a south-west wind nine of ten sections match a published wind analysis. Turning the wind by 20 degrees changes some of them, so show a section label only when it holds at 20 degrees either way.
- **Course facts.** `planning/course-facts-2026.json` holds start, finish, climbs and sectors with their sources. `python3 course_facts.py FACTS ROUTES` checks them: a climb must be a summit on the route, sectors must add up, the finish must fit the distance. Whatever fails is left out. Sources disagree on whether a climb's position means the foot or the top, and press start times can be wrong, so use the organizer's race guide. The Route files workflow collects tracks read only. Trial on 2 January 2027: Omloop, Strade Bianche and Sanremo.
- **Routes.** Local schedules supply previously saved course data and clock times. `--fetch-gpx` downloads missing [Cyclingstage tracks](planning/gpx-2026.csv) by day ID. A local `.race-cache/mvp/Q….gpx` also works. New tracks must have usable elevations and match the schedule within 2% or 500 m, whichever is larger. Each accepted track yields 101 samples by distance. The display leaves missing data blank or indicates that a time or profile is unavailable. Check source permissions before redistribution.
- **Privacy.** Keep `.race-cache/mvp/` private. Its SQL contains real results. The verifier writes a separate `coverage.csv` with no rider names, rankings or QR keys. It exercises re-import, morning and finish states, paging, priority, hidden and timed releases, repeat reveals, neighboring races and next-stage resets. Publication time in the replay is the import time. Delays are simulated. This cannot measure real publication latency or physical-device refreshes.
- **Studio.** Open `Flamme-Rouge-mvp.html`. The file uses the imported schedule and fictional results. Try **Three races · 22 April**, **Two closing stages**, **Prologue** and **Cancelled stage**. An offline run requires the previous cache. A new machine will have less coverage without the archived schedules and results.

On 16 December 2026 the full local replay covered 186 scheduled starts on 139 dates, plus seven rest days. Wikidata supplied 154 podiums, the Austria archive five and Cyclocross24 six. One stage was cancelled and 20 CX races were still ahead. The snapshot had 53 time-zone-aware starts and 104 road profiles, including 41 previously saved profiles. Eighteen additional tracks failed the distance check. These are historical coverage figures. They do not predict how quickly results will arrive on race day.

## Full calendar coverage and limitations

- [INRNG](https://inrng.com/calendar/) supplies all-day road events. Dates in output are inclusive. UWT, WWT and explicit labels identify categories. Other classes stay unknown. Filters accept men, women or unknown and road or cx.
- [Cyclingstage](https://www.cyclingstage.com/) provides stage tables for mapped races, explicit rest days, route profiles from GPX sampled at 101 points, and podiums. Stage dates come from the table. An event range alone never establishes a stage number. The internal result key reserves slot 1 for a prologue when present.
- [Tour](https://www.letour.fr/) and [Tour Femmes](https://www.letourfemmes.fr/) classification tabs supplement missing stage-specific top threes after matching route, stage and date. The websites rotate editions. Local schedules require a matching year and date. Finish estimates use the middle timetable speed. Historical times are often absent. Categorised climbs require a recognised published list.
- [Cyclocross24](https://cyclocross24.com/calendar/) provides current-season elite calendars, verified venues, local times and podiums. Round numbers count published World Cup dates per category before applying user filters. World Cup standings are attached only to the latest completed round for that category. Earlier snapshots are retained if collected at the time.
- The display receives allowlisted schedule fields. No raw HTML, headlines or rankings enter the calendar. Rankings are separate until unlocked. Missing data stays absent. Review source permissions before public use. Some pages change, rate-limit or omit fields. A failed detail request uses cached data when available. Check stderr and the counts printed after each run.

## Flamme Rouge review board

Run `npm ci` and `python3 studio/build_review.py`. Open **Flamme-Rouge-review.html** in a browser. This self-contained board uses the studio renderer with a small 2026 schedule and fictional results. QR codes and phone pages are examples. The build reads no private results or pairing files. It works without a running feed, hosting or sign-in.

The overview contains 82 screen examples and 18 cards describing viewer choices, automatic rules and studio tools. Use **Round 6 · Headers** to compare twelve examples, **Six CX revisions** for the cyclocross layouts or **Updated screens** for the wider review. The full followed list determines whether category and discipline labels add information. Rest day, prologue, stage and cup round take precedence. Each case documents one situation. They cover the main transitions and exceptions across the three layouts, independent race finishes, spoiler modes, rotation and missing data. Use the display selector to compare color and grayscale. **Display comparison** keeps its four fixed examples. **Open decisions** filters for unresolved product questions.

1. Open a screen, then click the exact spot to pin a layout comment. Use **Rule** for timing or visibility. Select a setting value to discuss that option. Settings on this board leave the simulator unchanged.
2. Post the comment. **Comments** brings you back to the same case and display for replies, edits and resolution. Review marks are independent of comment status.
3. **Share review → Export feedback** downloads JSON with the rules, pin coordinates, display variants, comments and review marks. Send that file back for discussion. **Import feedback** merges threads and replies by ID. The latest timestamp wins for edits, resolution and review marks.
4. **Download annotated board** makes a portable HTML copy. Browser storage can be unavailable or cleared, so export a copy before moving the file or changing browsers. Drafts remain local. There is no live synchronization.

Case IDs in `studio/cases.js` anchor feedback across builds. Keep them stable when editing a case. Use `python3 studio/check_review.py` after building, with Playwright and Chromium installed, to check rendering, annotations, local saves and export/import.

## Flamme Rouge design studio

For a spoiler-safe demo, populate the calendar and run `python3 studio/build.py --demo`. Open **Flamme-Rouge-demo.html** and select **Glasgow + 3 rotating** to try paging. The demo uses fictional rankings and separate browser storage.

For the private studio, run `npm ci` and `python3 studio/build.py` after populating the calendar and results. Open Flamme-Rouge.html in a desktop browser. This offline file contains the whole snapshot including spoilers, with provider IDs replaced by local numbers. The three concepts share simulator state. Drag blocks from the library or click them. Use the note tool to leave feedback. Share board exports an editable copy with reveals cleared. Copies are independent. The preview simulates QR scans by clicking Unlock results and never calls the production Worker. The finish and delay controls are simulated intervals.

The bundled Barlow Condensed font is distributed under the SIL Open Font License in studio/OFL.txt.

The studio opens on the 2026 Tour de France stage 19 roadbook. Towns, sprint, climb elevations and ascent for this example come from the supplied reference and the [stage profile](https://cdn.cyclingstage.com/images/tour-de-france/2026/stage-19-profile.jpg?01). Other dates use the available feed fields. The final climb view estimates sector gradients from the GPX samples. It falls back to the Roadbook when the finish lacks climb data. Missing profiles are labeled. Rest days show a schedule. Fonts include Barlow (studio/Barlow-OFL.txt).

### Trying the display states

- Select **Show all** and **Start of day** on Alpe d’Huez to see the last available general classification (GC), including the stage and date. **After the finish** replaces the course with the stage podium, GC and available jersey leaders. A one-day race gets a full podium. These are stored snapshots. There is no live position feed.
- **Spoiler-free** offers a single catch-up code for the most recent published stage. An intervening locked stage hides older standings. A result without GC shows “Standings unavailable”. **Timed reveal** offers 1, 3, 6, 12 or 24 hours. Choose **Delay elapsed** to simulate the deadline on the selected race. For older stages the offline replay uses local finish estimates, falling back to the end of the day. The Worker measures time from first publication. Each locked, available result gets its own **Unlock results** control. Opening it also reveals the corresponding standings for later stage previews.
- Select **Both Roubaix races** to change the finish state for each race separately. **Follow races** searches the season by name and lets you combine individual events and series. Calendar previews temporarily replace the selection until you navigate to another day or apply new choices. Selecting one race in the view switcher temporarily fills the display without changing follows. The **Four CX races** preset demonstrates automatic paging. Preview advances every 12 seconds, two events at a time. A final unpaired race fills the screen. Presets replace the simulated follow list.
- The studio saves preferences and edits in the current browser. There is no automatic sync to a TRMNL account. Some races lack stage details, start times or result snapshots.

For the optional browser checks, install Python Playwright and Chromium, build the studio with the 2026 calendar and run `python3 studio/check.py`. Add `--screenshots /tmp/flamme-rouge-examples` for screenshots with fictional results. Test fixtures never change the exported data.

### Start times and panels

The local start is the published race time at the venue. A missing start displays **Time unknown**. A rest day omits the slot. The Tour and Tour Femmes use the official local timetable when available. For archived editions and missing timetables, the adapter checks [Cyclingnews stage previews](https://www.cyclingnews.com/pro-cycling/racing/tour-de-france-2026-stage-19-preview/) against the expected edition URL, stage and calendar day. The two Roubaix races use their [men’s](https://www.paris-roubaix.fr/en/stage-1) and [women’s](https://www.paris-roubaix-femmes.fr/en/stage-1) timetables. Finish times are estimates. The Worker waits for the result to arrive before displaying **Finished**.

Under **Display**, choose Color, TRMNL X, OG with four grays or OG in black and white. The [TRMNL model catalog](https://trmnl.com/api/models) lists the X at 1872 × 1404 with 16 gray levels and OG at 800 × 480 with two or four. The X preview uses a 4∶3 layout with additional vertical space for GC rows and the same stage’s available jersey leaders. The OG uses profile hatching, numeric gradients, text labels and high-contrast flags. Browser rendering simulates the palettes. Panel refresh, dithering and QR readability still need hardware testing.

### Comparing race days

Use **Calendar** in the simulator to explore overlaps. The series filter starts with both WorldTours and the elite CX World Cup. Select a date to simulate the listed races. **Priority race** defaults to Auto. A single highest-ranked event stays large. Ties share the screen, with earlier verified starts first. The simulator also lets you force an equal split or select one race. Each race retains its own reveal status. **One day · Roubaix** opens a one-day course on its own.

The ranking applies equally to men’s and women’s races. Grand Tours, Monuments and world championships come first, then other WorldTour events and CX World Cup rounds, then remaining races, then rest days. Only followed races can be featured. A late result or scan never changes their order.

The **Cyclocross** preset includes future World Cup rounds. After a reveal, the top three in Glasgow appear alongside their category’s available standings. Only a full or featured result shows the next followed round in the same category. Equal splits stay focused on the two races. On the divider, the dash marks the visible secondary race and each dot marks another secondary race. The featured event stays in place. Choose **Updated screens** in the review board to compare the changes using fictional riders.

Generate a date-level CSV and a summary with `python3 overlaps.py Race-overlap.csv`. The current snapshot spans 17 January 2026 to 21 February 2027, combining the 2026 road season with the 2026–27 CX season. Men's and women's races count separately. Each stage race counts once per scheduled day, excluding seven marked rest days. An active date has at least one match for the selected filter. Counts measure calendar overlap, independent of start hour or result availability. Events without a detailed timetable still count. Missing or unmarked rest days and changes to the source calendars can affect counts.

### Route graphics and clocks

The SVG route profile uses elevation at 101 points spaced by distance along a GPX track. The vertical scale adjusts to the course. The roadbook adds available climbs, course features and distance labels. For 2026 Roubaix the [men's GPX](https://cdn.cyclingstage.com/images/paris-roubaix/2026/route.gpx) and [women's GPX](https://cdn.cyclingstage.com/images/paris-roubaix/2026/route-women.gpx) supply the elevation trace. The official race timetables provide cobbled stretches and estimated passage windows from the rider speed scenarios. The course bar highlights each stretch. Sector 8 has two stretches, both included in the distance and counted as one numbered sector. Distances are summed from the timetable and may differ from promotional figures. A permitted one-day result replaces the course with the podium.

The simulator defaults to the browser's time zone. **Race local time** retains the published start. Choose another city to preview a different device. Conversion uses the race date and only applies to known venue zones in `cycling.race_zone`. Other races show the source's local time or **Time unknown**. Check start locations when refreshing for a new season.
