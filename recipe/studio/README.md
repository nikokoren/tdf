# Flamme Rouge layout studio

## Five shared wireframes

Open **All layouts** to see your draft and select a baseline. Each uses the production Full template with synthetic names, an illustrative profile and a non-scannable reveal placeholder.

| Baseline | Content that can change |
| --- | --- |
| Race overview | Route profile or CX venue, prior standings, jersey leaders, protection mask and QR |
| Standings | Podium, optional GC or cup table, jersey competitions and rest-day variations |
| Equal split | Two compact race cards with independent content |
| Priority split | A featured race and a compact partner |
| Next up | Countdown, upcoming races and a following date when available |

The full catalogue remains available separately for checking race-specific examples and combinations. Each editor saves drafts independently.

## Editing

Choose a template. Drag an object, Shift-click several objects, or use **Blocks** to move an entire section. Double-click text to edit the sample. Pull a blue corner to scale the selection. Arrow keys move by one design pixel and Shift moves by ten. Hold Alt to bypass snapping.

**Apply across** copies relative changes to matching fields in the other states of a template, or across the collection. Text replacement is opt-in. The match uses the section, field and position within that field type, such as the second fact in the header. Check each variation after applying changes. Color and OG share 800 × 480 geometry. X edits are independent at 800 × 600.

**Export edits** downloads a JSON draft with original measurements, layer changes and layout notes. Use **Import** to reopen a draft. Browser storage is a convenience and may be unavailable for local files. Export before closing or switching machines.

## Rebuild and check

Run from the repository root with Node 24, the project dependencies, Python Playwright, Chromium and the cached TRMNL 3.4 stylesheet at `.race-cache/framework/plugins.css`.

```sh
node recipe/artwork.js
python3 recipe/studio/build.py --wireframes
python3 recipe/studio/check.py .race-cache/layout-studio/Flamme-Rouge-Wireframes.html

# Optional full catalogue
node recipe/scenarios.js
python3 recipe/studio/build.py
python3 recipe/studio/check.py
```

The two builds write separate HTML files under `.race-cache/layout-studio/`. No server or network connection is needed to edit. Only use the generated public scenarios. Some presets combine them to exercise missing states. Full catalogue QR codes use the reserved example domain and results are fictional.

The build measures the rendered recipe with the framework loaded. It recreates text, fills, rules, QR images and course graphics in a fixed design space. The editor does not run the race logic or reflow dynamic content. Use the draft to guide edits to `recipe/layout.template` and rerun the device checks before updating a plugin.

## Filter map

Run `node recipe/studio/filter-map.js` after the MVP import. Open `.race-cache/Flamme-Rouge-Filter-Map.html` in a browser to compare all nine category and discipline combinations across selected dates. The map uses schedule fields and fictional podiums. It excludes rest days and cancelled events from the race-day counts. Dates without a match use the next filtered day. Individual picks and replays are outside this comparison.

The filter map illustrates the [five baselines](../HIERARCHY.md). Use the rendered Full scenarios to verify actual type sizes, permissions and device fit. The v12 Worker supplies shared meeting details and pre-race next-round previews.
