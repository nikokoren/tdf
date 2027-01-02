# Flamme Rouge on your TRMNL

Use the **setup kit** on a computer with [Node.js 24](https://nodejs.org/) and a browser. The kit contains a private copy of the race data. Keep the folder private. Its SQL contains historical results.

## First installation

1. Unzip the kit, open a terminal in the folder containing this file and run the commands below. The first two commands install the locked dependencies and test an isolated local Cloudflare database. The login command opens Cloudflare in your browser. Use the account you want to own the Worker.

```sh
npm ci
node recipe/setup.js --local
npx wrangler login
npx wrangler whoami
```

2. Check that the account is correct, has a free D1 slot and has Workers enabled with a workers.dev subdomain. The next command creates **one new D1 database and one new Worker** with matching randomized names. It installs the schema and data, generates a private pairing key on your computer and builds the plugin file. It uses no Cron Triggers. No payment or plan upgrade is needed by this script. If you hit an account limit, stop and check the message before changing a plan.

```sh
node recipe/setup.js --deploy
```

3. In TRMNL open **Plugins → Private Plugin → Import new**. Select **Flamme-Rouge-device/Flamme-Rouge.zip** from the folder you just used. This ZIP already knows the Worker address. The outer setup kit is for the computer.
4. Open **Flamme-Rouge-device/reader.txt** locally. Paste its contents into **Private reader key** in the TRMNL settings. Keep the key and any plugin export private. Save, enable the plugin in the playlist and use a full-screen landscape slot, or one of the smaller mashup slots. **Today and upcoming races** and **Spoiler-free** are the defaults for new imports. Select **Spoiler-free** or **Timed reveal** before the first refresh to protect results. Leave the individual race picker empty to follow the whole catalog.

Keep this folder for updates. Rerunning the deploy command there reuses the same database, pairing and Worker. Starting in a second clean folder creates new resources. If you downloaded a separate generic plugin ZIP, that version also asks for the Worker hostname. Use just one plugin.

## Smaller views

Added 1 January 2027. The recipe also has a layout for each mashup slot. Paste each file into the tab of the same name in the markup editor:

| TRMNL tab | File |
| --- | --- |
| Quadrant | [quadrant.liquid](quadrant.liquid) |
| Half horizontal | [half_horizontal.liquid](half_horizontal.liquid) |
| Half vertical | [half_vertical.liquid](half_vertical.liquid) |

All three are generated from `small.template` and `small.css` by `node recipe/artwork.js`, which also takes the fonts, colours and time conversion from `layout.template`. They read the same feed as the full screen and follow its rotation. CX World Cup races and one-day road races have every screen. All other races show start time, podium or QR code only.

All four layouts work upright and on their side, on the OG and the X. Checked 2 January 2027 with every page in both orientations. An upright X takes the text step of an OG on its side (`lg:portrait:`), an upright OG goes one step further down (`portrait:`), and blocks stack instead of shrinking. In the small views `recipe/artwork.js` adds those steps to every text pair by itself. In `layout.template` they are written by hand, because that file is close to the 100 KB limit. Check both orientations after any layout change.

QR codes are sized for a 49 module code, which fits a Worker address of 34 to 61 characters including `https://`. Any other length makes a code that no longer lands on whole pixels. In that case change the sizes in `small.css`.

## One-day road races

Added 2 January 2027. `recipe/classics.js` turns a race into everything the screens need: expected times, the graph of the last 40 km, which climb names fit, the pages of the week before and how the race was won. `classic.liquid` draws the full screen, `classic-small.liquid` with one file per size draws the small ones, and both share the graph in `finale.liquid`.

- `road-2027.json` is the calendar. It holds one-day races only, with last year's podium. Stage races follow when their screens exist. Dates were checked on 2 January 2027. Paris-Roubaix may still move, see `open` in that file.
- `road-replays.json` holds the two 2026 races used as replays, with their climbs, sectors and the podium of 2025.
- `road-calendar.js` reads both and merges them into a day of the `agenda` table by id.
- A page only appears once its facts are known. Until the routes are published a 2027 race shows its date and last year's podium.
- A forecast page needs `finale_forecast` on the race, not older than 36 hours and at most three days ahead. `road_forecast.py` fills it from the scheduled import. It needs the start and expected finish, and `finale` with `bearing` and a few `places` along the last 40 km.
- Results of 2027 come from Wikidata. `road-days.json` names the 2026 edition of each race, and `road_results.py` follows the link to the next one. A race without that link, or with another date there, stays without a result.

## Who may poll

Added 2 January 2027. `recipe/trmnl-servers.js` checks polls that carry a TRMNL account number against the addresses TRMNL publishes at https://trmnl.com/api/ips. Set the Worker variable `TRMNL_ONLY` to `on` to refuse everybody else, or to `log` to only count both kinds per day in `trmnl_polls`. Without the variable nothing is checked. Installations with their own key, the result page and the codes work from anywhere. The list is read again every six hours and whenever an unknown address asks, at most every five minutes. If it cannot be read the last copy stays in use.

## Update only the full-screen layout

Open the existing private plugin’s markup editor. Replace the **Full** tab with the entire [ready-to-paste full.liquid](full.liquid), save, then refresh. In GitHub use **Copy raw file**. This preserves the polling URL, headers, preferences and QR progress. The first line identifies Flamme Rouge v17. Choose **Replay · Omloop Nieuwsblad 2026** and **Race morning** and look for the graph of the last 40 km.

Developers can edit `recipe/layout.template` and run `node recipe/artwork.js` from the repository root to regenerate `recipe/full.liquid`. The command needs no data, every course is drawn from the feed.

Liquid draws the first frame, including the course profile, with scripting disabled. The small script only converts clocks to the device time zone. If it cannot run, **Venue start** and the estimated sector times use the race venue’s time zone. Course profiles use the geometry provided by the feed.

## World Cup rotation in v13

Existing installations only need the matching Full markup and Worker. Keep your polling URL, reader key, spoiler preferences and scan history.

- The next World Cup meeting opens with the season calendar, then rotates through the course, schedule and permitted standings. Inside 72 hours the start times lead, with forecasts when every selected race has one. Verified rider form can enter this rotation.
- Race morning starts with large local clocks. Once a scheduled start passes the course takes the lead. Scheduled times do not establish that racing is underway. Results require a published podium.
- A verified finish stops rotation for the meeting. Each elite race has independent standings, timer and Unlock results code. At midnight in the selected timezone the feed picks the new day.
- With a 15-minute refresh, an observed poll in a new quarter-hour advances one slot. Missed polls never jump over panels. Mixed venues and road races retain ordinary paging.

The private replay test expects `.race-cache/koksijde.json` containing two Wrangler D1 JSON result sets. Select day and races from agenda for 20–29 December 2026 and all results for 20 December 2026. Run `node recipe/check-cx.mjs`, then `python3 recipe/check_cx_display.py` with local TRMNL framework assets. The test simulates publication times and scans against in-memory SQLite. Keep the results and replay images private.

## Native TRMNL layout in v13

The [layout guide](HIERARCHY.md) describes the badge, title and results hierarchy. When women and men share the screen, their categories take the badges and the stage or cup round moves above each name.

All current full-screen landscape states use one TRMNL layout with native flex rows, columns, grid and responsive utilities. The platform supplies the screen and view wrappers and its 3.4 stylesheet. A bare HTML file without that stylesheet will lack the layout. TRMNL’s title, value, label and description classes set the text sizes with lg: steps for X. Custom CSS retains the race typefaces, color palette and spacing. Inline SVG draws course annotations and the fixed spoiler pattern. The larger screen uses native size utilities for additional GC detail.

For an existing installation, paste the new **Markup → Full**. To enable the complete filter rules and pre-race CX previews, update the existing Worker with v13 using your original deployment configuration. Keep the D1 database, keys, polling URL and headers. No schema changes or scheduled triggers are needed. Existing v11 fields continue to work. Use the matching v13 field list if you want the new priority help text.

## Update the Worker for the full v7 feature set

The Full tab alone adds the protected background, QR grouping and redesigned standings. The new phone loading screen, rest-day detail, tomorrow’s stage, replay delay label and series selections need the updated Worker. Existing data may contain only three GC positions. A Worker update cannot recover ranks missing from older snapshots.

Use the original setup folder with its existing `wrangler.device.local.jsonc`. With the updated source files installed there, run `npx wrangler deploy --config wrangler.device.local.jsonc` to update that Worker. Keep the existing pairing, database and settings. Series choices also require the new custom fields. They can be combined with individual races in the same picker. Do not select series on an older Worker.

## Repair an existing plugin

If the private plugin already exists, replace the contents of its **Custom Fields** editor with the entire list in `Flamme-Rouge-device/custom-fields.yml`. The v13 list starts with `- keyname: author_bio`. Save, then verify the private reader key and preferences. The full `settings.yml` file belongs in the import ZIP only.

### HTTP 401 on a poll

Check that the polling URL points to your own Worker before entering a private key. Set **Polling Headers** to this single line. Keep the capital B.

```text
authorization=Bearer {{ reader_key | strip }}
```

Save the settings and enter only the 64-character value from `reader.txt` under **Private reader key**. Save and refresh. If the field is still empty on the next poll, use the same header with the key in place of the entire Liquid expression for a private diagnostic. This puts a credential directly in the plugin configuration. Keep it out of screenshots, exports and published recipes. Never put the key in the URL.

## What to check

- On December 16, 2026 the full selection shows the Antwerp World Cup on December 19 and Koksijde on December 20. Both race times are shown in your TRMNL zone where available. Otherwise the display labels the venue time. The Worker uses the setup computer's zone as a fallback for midnight.
- Select **Spoiler-free**, **Replay · Omloop Nieuwsblad 2026** and step through the phases: **The week before**, **Race morning**, **During the finale**, **After the finish**. The last one shows a code for each race. Scanning one opens the real result and unlocks that race on the next poll. The other stays hidden.
- The men's and women's replays of the same race share their progress. Change the replay number to start over. Replay scans are separate from live progress. **Reveal delay over** simulates the end of a timer in timed mode.
- Return to **Today and upcoming races** before the weekend. Expect a poll every 15 minutes. A hardware wake-up can take longer. Anyone with a visible QR can reveal its race for this installation.

## Data and timing

The included 2026 road and 2026–27 elite CX schedule is a snapshot. Historical replays use real results. Automatic result checks cover selected cyclocross races. An authenticated poll on race day checks Cyclocross24 after the scheduled start, at most once per 15 minutes for each race. A failed request or incomplete podium leaves the result unconfirmed. The timer starts at first successful import. There is no background polling while the plugin is inactive. Each calendar poll also retries missing results from the previous two local dates, even on quiet days. Recovered results stay on their original date. Future schedule changes require an updated feed.

The phone records an unlock immediately. By default the next regular poll shows it. For an optional immediate TRMNL plugin refresh request, run the three commands below. Each prompts for its own secret. Supply the numeric plugin setting ID, the first 64-character hash in Flamme-Rouge-device/pair.sql and a TRMNL account API token with plugin refresh access, respectively. Do this only for your own paired plugin. Your device still controls hardware check-in.

```sh
npx wrangler secret put TRMNL_PLUGIN --config wrangler.device.local.jsonc
npx wrangler secret put TRMNL_READER_HASH --config wrangler.device.local.jsonc
npx wrangler secret put TRMNL_TOKEN --config wrangler.device.local.jsonc
```

The account owner can review usage under [Workers and Pages](https://dash.cloudflare.com/) and [D1](https://developers.cloudflare.com/d1/platform/pricing/). The setup never changes existing Workers or schedules. To stop the trial remove the plugin from the playlist. Keep the matching Worker and database names in wrangler.device.local.jsonc for cleanup.

### Weather credits

Forecasts by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Values are rounded and precipitation aggregated. When updating an existing recipe, include this credit in the custom fields author bio. Preserve the private reader key and preferences.
