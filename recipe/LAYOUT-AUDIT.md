# Layout audit · Full landscape v16

The [revision 2 standard](HIERARCHY.md) moves the CX date below the countdown and reserves the right side for competition and venue. The audit measures active page marks, the larger venue and separate waiting and terminal states. The topic and schedule share a row on guide pages. The old footer is retired.

Run `python3 recipe/audit_layout.py` after rendering the recipe. Check the course scale, caption placement and legibility on physical devices separately.

## Previous audit · v15

**All measured checks pass.** This baseline used revision 1. This audit covers 28 cases on OG, greyscale, colour and X landscape. It measures the rendered template in Chromium using the local TRMNL framework. Hardware validation is still open.

## What changed

| Component | v14 finding | v15 result |
|---|---|---|
| Solo headlines | 4 of 10 small on OG and 8 of 10 on X | 35–38 on OG and 35.7 on X. Allow a second line. Reserve more height for stages. |
| Compact titles | All 12 small on X | 30 on OG and 24.6 on X. Category and stage context take precedence over extra facts. |
| Clock and status | 12.5% width. Cancellation and long status text could overflow. | Reserve 16.5% width, expanding to 22% for a day shift. State text measures 26 on OG and 23.4 on X. |
| Prior standings and result banners | Compact headings and X labels too small | 20 on OG and 23.4 on X. Retain the through-stage and date above earlier standings. |
| Standings rows | All 30 sampled X names too small | 20–21 on OG and 21.5–23.4 on X. The smaller priority card labels the winner and available GC leader. |
| Tags and captions | Inconsistent rest, stage and category tags. Undersized X captions. | Tags measure 20–26 on OG and 23.4 on X. Sampled captions measure 16 on both. |
| Countdown | General header could move as content changed | General and rotating countdowns reserve the upper quarter. CX date measures 20 on OG and 23.4 on X. |
| Paired races | Priority partner had little room for actions | Equal cards share 50/50. Priority uses 60/40. A compact action can put timing alongside the code. |
| QR and clock | Full clocks and code dimensions already in range | Keep full weather clocks. Sampled QR sides measure at least 16% of height. Labels and codes stay within the relevant card. |

Type values are rendered em sizes normalized to a 480-high screen. The X framework scales a 1040 × 780 layout to 1872 × 1404. A 40 CSS pixel title therefore measures 40 × 480 / 780 ≈ 24.6 reference units. The same geometry is used across the three OG-sized palettes.

## Behavior

- The filtered subscription determines whether a lone CX start needs a category. Shared meetings retain both labels and separate controls. Form and points panels still indicate category when the selection is mixed.
- Morning rotation returns to the schedule between the two form panels. Weather keeps the same clock size. A confirmed finish ends the rotation, letting each card show its own permitted result or protected state.
- With restricted space, stage context outranks route details on mixed pairs. On narrower stage boards, the terrain label can yield to distance and ascent. This frees space for the main route.
- The protected result remains a fixed patterned mask. The code targets a specific event and stage. Replays exercise timed expiry and a scan of one race without unlocking the other.

## Checks and boundaries

Seventeen existing cases cover stage races, classics, rest days, equal and pinned cards, paging, protected and published results, and CX. Eleven invented cases add long routes, cancellation, mixed disciplines, an unknown clock, an empty calendar, general countdown and six rotating topics.

The audit checks the original ranges plus header containment, context overflow and QR containment. It now exits with a failure if any measured value falls outside the standard. Counts refer to element instances. An absent optional component is not a pass for that component.

With the local calendar seed, framework assets, Node dependencies and Playwright Chromium installed, run the following from the repository root.

```sh
node recipe/artwork.js
node recipe/render.js
python3 recipe/audit_layout.py
python3 recipe/check_display.py
npm test
```

With the private CX replay snapshot available, also run `node recipe/check-cx.mjs` and `python3 recipe/check_cx_display.py`. The audit writes case, panel, bounds and measurements to `.race-cache/recipe/measurements.json` without rider information. Shared sources include the [template](layout.template), [rotation](rotation.liquid), [header selection](../studio/heading.js) and [panel logic](cx-panels.js).

**Still open** · Check physical QR scans, viewing distance, e-ink contrast and refresh timing on actual hardware. Browser measurements cannot establish those properties. The test matrix does not cover every translated string, future course or combination of missing inputs.
