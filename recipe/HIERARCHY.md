# Full landscape layout guide

Choose the races and their order first. Use the same header for the morning, a protected finish and a published result. A scan changes only what the viewer may see. The badge depends on which races share the current page.

## Reading order

Use the filtered calendar to decide which labels are useful. A single category needs no repeated category label. When both are followed and both visible cards are in one category, put that category on the day strip once. Keep official event names intact. Treat a category priority as Automatic when the effective selection contains only one category.

For CX events at the same meeting, share the venue, series and round in the header. Each category retains its own clock, result permission, QR and standings. On quiet days share the same heading above the two starts. A single CX entry can preview the next matching race before the finish. World Cup previews stay within that series and category.


| Visible races | Lead with | Keep in supporting type |
| --- | --- | --- |
| Women and men together, including the same venue | Women and Men badges, then race or venue | Stage, prologue, rest day or round above the name. Route and facts alongside when supplied |
| Two races in one category | Event names and any stage or round badges | Route, distance and terrain. Use one category cue on the day strip for a mixed subscription |
| One stage or prologue | Stage number or Prologue and the route | Put the race name next to the slim highlighted stage tag. Omit the date on this row. Use the event name as the headline if the route is missing |
| One classic | Event name | Small category cue when both are followed. Distance and terrain or cobble facts. Reserve the town pair for stage headers |
| One cyclocross race | Venue and published round | Series, date and category when relevant |
| Rest day | Rest day and event name | Dated standings and next stage when available. No start clock |
| No races today | Countdown and next date | Use the same category rule for the first two upcoming races. Show an empty state when the calendar runs out |

In the shared layouts, the date and page count belong to the screen. The right edge of each racing row belongs to its own start or status. A scheduled start passing does not confirm a finish. An unpaired last race uses the solo header and keeps the page strip. In priority mode the lead race keeps its position as its partner changes. The badge can change with the pairing.

## Body and footer

| State | Main area | Secondary information |
| --- | --- | --- |
| Before results | Course, CX venue information or a missing-data message | Clearly dated pre-stage GC when permitted. The solo overview pairs the top three with available jersey leaders under one dated standings banner, even with a QR |
| Finished and protected | Keep the solo course or venue. A compact row uses the fixed mask for the result | Show the race-specific QR and any reveal time. Do not expose protected standings |
| Published stage | Highlighted stage podium and neutral GC when available | Jersey leaders on a solo screen |
| Published classic or CX | Podium | Available World Cup standings and the next followed round where space permits |
| Priority pair | Give the featured race the larger area | Keep the partner's identity, status and own reveal control. Reduce results before removing identity |

## Tuning type

The [template](layout.template) uses [TRMNL 3.4 element sizes](https://trmnl.com/framework/docs/3.4/element_sizes). The device selects the base step or the `lg:` step. These are framework CSS pixels before device scaling.

| Text | OG | X landscape |
| --- | ---: | ---: |
| Standard event title | 35 | 40 |
| Short stage route | 38 | 58 |
| Slim stage tag | 20 | 26 |
| Solo clock | 38 | 58 |
| Race facts and countdown dates | 20 | 26 |
| Fact labels | 16 | 21 |
| Following race / date | 30 / 26 | 40 / 38 |

Keep text sizing in the framework classes. Course artwork uses SVG units. On cobbled profiles the distance scale reserves the finish label and drops a sector mark if it would collide. The flag and sector bar stay visible.

Use **Shared layouts** in the comparison board to review the same components across events. Hover over the current recipe to inspect a text run. Click it to pin the measured size, role, panel and location to a note. Measurements are framework CSS pixels or drawing units for embedded SVGs. They do not predict exact glyph height on e-ink.

Edit the template and run `node recipe/artwork.js`. The [studio](../studio/heading.js) mirrors the page rules in Liquid so the existing feed can keep its format. Run `npm test` for header and permission checks and follow the [render instructions](../README.md#check-the-full-review-catalogue) for the four panels.
