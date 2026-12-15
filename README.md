# Cycling calendar for TRMNL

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

## Coverage and limitations

- [INRNG](https://inrng.com/calendar/) supplies all-day road events. Dates in output are inclusive. UWT, WWT and explicit labels identify categories. Other classes stay unknown. Filters accept men, women or unknown and road or cx.
- [Cyclingstage](https://www.cyclingstage.com/) provides stage tables for mapped races, explicit rest days, route profiles from GPX sampled at 101 points, and podiums. Stage dates come from the table. An event range alone never establishes a stage number. The internal result key reserves slot 1 for a prologue when present.
- [Tour](https://www.letour.fr/) and [Tour Femmes](https://www.letourfemmes.fr/) classification tabs supplement missing stage-specific top threes after matching route, stage and date. The websites rotate editions. Local schedules require a matching year and date. Finish estimates use the middle timetable speed. Historical times are often absent. Categorised climbs require a recognised published list.
- [Cyclocross24](https://cyclocross24.com/calendar/) provides current-season elite calendars, local times and podiums. World Cup standings are attached only to the latest completed round for that category. Earlier snapshots are retained if collected at the time.
- The display receives allowlisted schedule fields. No raw HTML, headlines or rankings enter the calendar. Rankings are separate until unlocked. Missing data stays absent. Review source permissions before public use. Some pages change, rate-limit or omit fields. A failed detail request uses cached data when available. Check stderr and the counts printed after each run.

## Breakaway design studio

Run `npm ci` and `python3 studio/build.py` after populating the calendar and results. Open Breakaway.html in a desktop browser. This offline file contains the whole snapshot including spoilers, with provider IDs replaced by local numbers. The three concepts share simulator state. Drag blocks from the library or click them. Use the note tool to leave feedback. Share board exports an editable copy with reveals cleared. Copies are independent. The preview simulates QR scans by clicking Show results and never calls the production Worker. The finish and delay controls are simulated intervals.

The bundled Barlow Condensed font is distributed under the SIL Open Font License in studio/OFL.txt.

The studio opens on the 2026 Tour de France stage 19 roadbook. Towns, sprint, climb elevations and ascent for this example come from the supplied reference and the [stage profile](https://cdn.cyclingstage.com/images/tour-de-france/2026/stage-19-profile.jpg?01). Other dates use the available feed fields. The final climb view estimates sector gradients from the GPX samples. It falls back to the full profile or schedule when the finish lacks climb data. Fonts include Barlow (studio/Barlow-OFL.txt).

### Trying the display states

- Select **Show all** and **Start of day** on Alpe d’Huez to see the last available general classification (GC), including the stage and date. **After the finish** replaces the course with the stage podium, GC and available jersey leaders. A one-day race gets a full podium. These are stored snapshots. There is no live position feed.
- **Spoiler-free** shows only previously revealed standings. **Timed reveal** offers 1, 3, 6, 12 or 24 hours. Choose **Delay elapsed** to simulate the deadline on the selected race. For older stages the offline replay uses local finish estimates, falling back to the end of the day. The Worker measures time from first publication. Each locked, available result gets its own **Show results** control. Opening it also reveals the corresponding standings for later stage previews.
- Select **Both Roubaix races** to change the finish state for each race separately. **Follow races** changes the selection for the date. Selecting one race in the view switcher temporarily fills the display without changing follows. The **Four CX races** preset demonstrates automatic paging. Preview advances every 12 seconds, two events at a time. A final unpaired race fills the screen. Presets replace the simulated follow list.
- The studio saves preferences and edits in the current browser. There is no automatic sync to a TRMNL account. Some races lack stage details, start times or result snapshots.

For the optional browser checks, install Python Playwright and Chromium, build the studio with the 2026 calendar and run `python3 studio/check.py`. Add `--screenshots /tmp/breakaway-examples` for screenshots with fictional results. Test fixtures never change the exported data.

### Start times and panels

The local start is the published race time at the venue. **TBC** means no matching time has been verified. A rest day omits the slot. The Tour and Tour Femmes use the official local timetable when available. For archived editions and missing timetables, the adapter checks [Cyclingnews stage previews](https://www.cyclingnews.com/pro-cycling/racing/tour-de-france-2026-stage-19-preview/) against the expected edition URL, stage and calendar day. The two Roubaix races use their [men’s](https://www.paris-roubaix.fr/en/stage-1) and [women’s](https://www.paris-roubaix-femmes.fr/en/stage-1) timetables. Finish times are estimates. The Worker waits for the result to arrive before displaying **Finished**.

Under **Display**, choose Color, TRMNL X, OG with four grays or OG in black and white. The [TRMNL model catalog](https://trmnl.com/api/models) lists the X at 1872 × 1404 with 16 gray levels and OG at 800 × 480 with two or four. The X preview uses a 4∶3 layout with additional vertical space for GC rows. The OG uses profile hatching, numeric gradients, text labels and high-contrast flags. Browser rendering simulates the palettes. Panel refresh, dithering and QR readability still need hardware testing.

### Comparing race days

Use **Calendar** in the simulator to explore overlaps. The series filter starts with both WorldTours and the elite CX World Cup. Select a date to simulate the listed races. **Priority race** gives one selection the large area and rotates the others through the bottom strip. Equal split remains the default. Each race retains its own reveal status. **One day · Roubaix** opens a one-day course on its own.

Generate a date-level CSV and a summary with `python3 overlaps.py Race-overlap.csv`. The current snapshot spans 17 January 2026 to 21 February 2027, combining the 2026 road season with the 2026–27 CX season. Men's and women's races count separately. Each stage race counts once per scheduled day, excluding seven marked rest days. An active date has at least one match for the selected filter. Counts measure calendar overlap, independent of start hour or result availability. Events without a detailed timetable still count. Missing or unmarked rest days and changes to the source calendars can affect counts.

### Route graphics and clocks

The SVG route profile uses elevation at 101 points spaced by distance along a GPX track. The vertical scale adjusts to the course. The roadbook adds available climbs, course features and distance labels. For 2026 Roubaix the [men's GPX](https://cdn.cyclingstage.com/images/paris-roubaix/2026/route.gpx) and [women's GPX](https://cdn.cyclingstage.com/images/paris-roubaix/2026/route-women.gpx) supply the elevation trace. The official race timetables provide cobbled stretches, highlighted with a separate bar. Sector 8 has two stretches, both included in the distance and counted as one numbered sector. Distances are summed from the timetable and may differ from promotional figures. A permitted one-day result replaces the course with the podium.

The simulator defaults to the browser's time zone. **Race local time** retains the published start. Choose another city to preview a different device. Conversion uses the race date and only applies to known venue zones in `cycling.race_zone`. Other races show the source's local time or TBC. Check start locations when refreshing for a new season.
