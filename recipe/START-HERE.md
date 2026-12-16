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
4. Open **Flamme-Rouge-device/reader.txt** locally. Paste its contents into **Private reader key** in the TRMNL settings. Keep the key and any plugin export private. Save, enable the plugin in the playlist and use a full-screen landscape slot. **Today and upcoming races** and **Spoiler-free** are the defaults. Leave the individual race picker empty to follow the whole catalog.

Keep this folder for updates. Rerunning the deploy command there reuses the same database, pairing and Worker. Starting in a second clean folder creates new resources. If you downloaded a separate generic plugin ZIP, that version also asks for the Worker hostname. Use just one plugin.

## Update only the full-screen layout

Open the existing private plugin’s markup editor. Replace the **Full** tab with the entire generated `Flamme-Rouge-device/full.liquid`, save, then refresh. This preserves the polling URL, headers, preferences and QR progress.

Developers can run `node recipe/build.js` from the project root to write `.race-cache/device/full.liquid` without deploying anything. The source template needs the shared review artwork, course annotations and bundled Barlow fonts that the build inserts. Use the generated file in TRMNL. Rebuild when changing the course snapshot.

Liquid draws the first frame, including the course profile, with scripting disabled. The small script only converts clocks to the device time zone. If it cannot run, **Venue start** and the estimated sector times use the race venue’s time zone. The replay profiles for Roubaix and Tour stages 19 and 20 include detailed route annotations. Other road profiles use the geometry provided by the feed.

## Repair an existing plugin

If the private plugin already exists, replace the contents of its **Custom Fields** editor with the entire list in `Flamme-Rouge-device/custom-fields.yml`. It should start with `- keyname: reader_key`. Save, then verify the private reader key and preferences. The full `settings.yml` file belongs in the import ZIP only.

### HTTP 401 on a poll

Check that the polling URL points to your own Worker before entering a private key. Set **Polling Headers** to this single line. Keep the capital B.

```text
authorization=Bearer {{ reader_key | strip }}
```

Save the settings and enter only the 64-character value from `reader.txt` under **Private reader key**. Save and refresh. If the field is still empty on the next poll, use the same header with the key in place of the entire Liquid expression for a private diagnostic. This puts a credential directly in the plugin configuration. Keep it out of screenshots, exports and published recipes. Never put the key in the URL.

## What to check

- On December 16, 2026 the full selection shows the Antwerp World Cup on December 19 and Koksijde on December 20. Both race times are shown in your TRMNL zone where available. Otherwise the display labels the venue time. The Worker uses the setup computer's zone as a fallback for midnight.
- Select **Replay · Tour stage 19** and **Morning**. A QR for an unread **earlier** stage is labeled with that stage. Change to **After the finish** to get stage 19's QR. Scanning opens the real historical result and unlocks the screen on its next poll. Switch to **Tour stage 20** and **Morning** with the same replay number to see what carries forward.
- Try **Both Paris–Roubaix races** after the finish. Open only one code. The other result should remain protected. The men's solo replay uses the same result and progress. Change the replay number to start over. Replay scans are separate from live progress. **Delay elapsed** simulates the end of a timer in timed mode.
- Return to **Today and upcoming races** before the weekend. Expect a poll every 15 minutes. A hardware wake-up can take longer. Anyone with a visible QR can reveal its race for this installation.

## Data and timing

The included 2026 road and 2026–27 elite CX schedule is a snapshot. Historical replays use real results. Only the selected, on-screen cyclocross races have automatic result checks in this build. An authenticated poll on race day checks Cyclocross24 after the scheduled start, at most once per 15 minutes for each race. A failed request or incomplete podium leaves the result unconfirmed. The timer starts at first successful import. There is no background polling while the plugin is inactive. If the device misses the entire event day, there is no automatic backfill. Future schedule changes require an updated feed.

The phone records an unlock immediately. By default the next regular poll shows it. For an optional immediate TRMNL plugin refresh request, run the three commands below. Each prompts for its own secret. Supply the numeric plugin setting ID, the first 64-character hash in Flamme-Rouge-device/pair.sql and a TRMNL account API token with plugin refresh access, respectively. Do this only for your own paired plugin. Your device still controls hardware check-in.

```sh
npx wrangler secret put TRMNL_PLUGIN --config wrangler.device.local.jsonc
npx wrangler secret put TRMNL_READER_HASH --config wrangler.device.local.jsonc
npx wrangler secret put TRMNL_TOKEN --config wrangler.device.local.jsonc
```

The account owner can review usage under [Workers and Pages](https://dash.cloudflare.com/) and [D1](https://developers.cloudflare.com/d1/platform/pricing/). The setup never changes existing Workers or schedules. To stop the trial remove the plugin from the playlist. Keep the matching Worker and database names in wrangler.device.local.jsonc for cleanup.
