# Flamme Rouge · Full landscape standard

**Revision 2 · Design target**

Applies to every Full landscape race, category, language and palette. Portrait and smaller views need their own space budgets. The [audit](LAYOUT-AUDIT.md) records implementation gaps separately. A screenshot cannot grant an exception.

## 1. Decide what deserves attention

A viewer passing the display should be able to identify the event, know when to watch and safely look away. A viewer who stops can inspect the course or compare riders. A viewer who wants results can act once. Use that order to allocate scarce space.

1. **Protect the viewer.** Determine permissions separately for each event and stage before composing any text, drawing or metadata. Remove disallowed facts and anything derived from them.
2. **Choose the comparison.** Filter the calendar, apply priority, then paginate using public schedule facts alone. A timing update, finish, scan or result must never promote a card. Reserve a stable slot for every race on the page.
3. **Identify the race.** Lead with what distinguishes these entries. Put shared context above them once. Give the clock or state a fixed location before allocating space to facts.
4. **Answer one question in the body.** When, what course, what happened, or what changed overall? Choose one primary answer per card. Rotate independent topics under a stationary header.
5. **Add context only if it fits.** A larger screen buys legibility and spacing first. Do not add a statistic just to fill a gap.

### What distinguishes these races?

| Visible selection | First read | Supporting context |
|---|---|---|
| One stage | Stage number in a slim tag, then departure → arrival | Event above the route. With no route, promote the event. Use Prologue when applicable. |
| One day | Event name | Distance and defining terrain or obstacle. No duplicate town pair. |
| Circuit race | Venue and series or championship | On a solo World Cup card, put World Cup in the badge and round in the context. A championship has no series progress. |
| Same meeting, different categories | Shared venue and series once, then category beside each clock | One common course. Separate status, results, locks and QR per start. Require matching venue, edition, competition and round. |
| Different events, different categories | Category tag and event on each row | Move stage or round into the context line. Never drop it to fit another fact. |
| Different events, same category | Event on each row, then stage or round | Show a shared category once only if other categories are followed. |
| Mixed disciplines | Identify the discipline where the name is ambiguous | Omit discipline labels for a single-discipline selection. |

Apply the category rule to the effective subscription, then to the visible page. A women-only or men-only selection needs no repeated division labels, even on a single countdown. Preserve official names. A priority preference that cannot distinguish the selection has no effect.

### What changes with time?

| Condition | Primary answer | What stays or disappears |
|---|---|---|
| No match today | Tomorrow or In N days, event and date | Keep the next start accessible. Show the next distinct date only if useful. With no future match, show a plain empty state and suggest checking filters. |
| Before the start | Local start, then course | Show only verified race starts. Label venue time if device conversion fails. Mark a local day shift. Coverage is a separately labelled secondary fact. |
| Start passed | Scheduled time, then course | No implied live position. An estimated finish may trigger Awaiting results. Only verified completion earns Finished. |
| Finished, protected | Finished in the clock position, familiar preview beneath | Keep a safe course or a fixed patterned mask. Offer the matching Unlock results QR at the lower right. |
| Finished, permitted | Today's podium, then overall standings | Clear that QR. Retain the identity and Finished. Use only a dated, permitted classification for this event. |
| Rest day | Rest day and event, then permitted standings | No race clock. Offer the next stage when known. A prior locked stage may retain its own dated QR. |
| Cancelled, postponed or missing | Explicit state or Time unknown | No invented clock, result, countdown to a cancelled start or empty chart. Name unavailable content only when the viewer expects it. |

**Permission overrides density.** Show all switches on confirmed publication. Timed reveal waits until publication plus the selected delay or an earlier scan. Spoiler-free waits for a scan. The next day advances the schedule without unlocking prior results. One scan opens the named results and authorizes that event through that stage on the next refresh. Never add a confirmation step. A prior QR must identify its date and stage. Show a timed estimate only with a known deadline. A lock must contain no hidden rider text, result-shaped silhouettes, varying row counts or identifying accessibility text.

Put **STANDINGS THROUGH [stage] / [date]** immediately above earlier figures at the same prominence as a result section heading. Never use an older unlocked table to stand in for a newer protected one. Suppress form, absences, standings and title scenarios if any contributing round is protected. Fill that slot with schedule or a verified circuit.

## 2. Use four compositions

Measure from the upper left of the visible display. W and H are its width and height. Reserve **2–3% W** on both outer sides. Align the first and last content edges within **1% W** across successive screens. Use **1–2% W** between columns and **1–2% H** between related vertical blocks. Adjacent cards can share a rule instead of a gap. Decorative backgrounds may bleed. No text or codes may bleed.

| Composition | Top | Body and bottom |
|---|---|---|
| Countdown or rotating guide | Fixed top quarter, 22–28% H. Countdown left with date directly below, series and venue right. Today replaces countdown on race day. | Topic strip directly below, 9–13% H. Center page dots on the divider, elongating the active dot. On guide pages keep starts beside the topic. Use remaining height for the body. |
| One race | Identity left, optional facts in the middle, status flush right. Header 17–23% H. | Course or results fill remaining height. Reserve a lower band of 20–32% H only for earlier standings, action or supporting facts. A required QR may expand that band. |
| Equal pair | Day and page strip 7–10% H. One shared meeting line up to 10% H when useful. | Stack two cards. Divide remaining content equally within 5 percentage points. Divider and spacing together ≤5% H. Align clocks. |
| Priority pair | Same page strip and outer edges as equal pairs. | Featured race above, 60–65% of combined card height. Keep the partner at 35–40%. Revert to equal if either action or identity cannot fit. |

Use at most two cards. Three or more races page in pairs. A unique pin stays above a rotating partner. Equal priority retains equal areas. An unpaired last entry gets the solo body and keeps page context. Use the followed race count on every pair. Put the stage route beneath the event when category context allows. A paired header takes 10–15% H per card. A schedule-only card can center its category and clock in the whole row. A card switching state cannot move its neighbor.

## 3. Component and type reference

Use native TRMNL title, value, label and description steps, including responsive variants. Choose by role. Use one condensed display face for identity, clocks and short states and one supporting face for facts and lists. Use bold emphasis and alignment before colour. Do not shrink one race to make a particular string fit.

**Size key.** These are design ranges for the rendered font em, expressed on a 480-high reference screen. Divide rendered em by the visible screen height and multiply by 480. For example, 36 units occupy 7.5% H. At 1404 high that is about 105 rendered pixels, including framework scaling. Select the nearest native step within range. No arbitrary per-event font overrides. The ranges are design choices to test at reading distance, not measured hardware limits.

| Role and native family | Size | Position and purpose |
|---|---:|---|
| Countdown · value | 56–80 | Top left. Dominant before race day. Never a full-screen numeral. |
| Schedule clock · value | 64–100 | Center in its column under the category or event. One or two equal columns. Keep this size when adding weather. |
| CX guide venue · value | 50–62 | Upper right beneath the competition and round. |
| Solo title or route · title/value | 32–48 | Left below context. At most two balanced lines. |
| Solo start · value | 32–48 | Right edge, vertically centered in header. Reserve 16–22% W including zone and day offset. |
| Compact title and start · title/value | 24–36 | Left and right in the same card. A shared venue may replace the repeated title. |
| Waiting or unknown in a race header · label/title | 20–22 | Replace the time entirely. |
| Finished or cancelled · label/title | 22–32 | Replaces the digits in the same right-aligned slot. Two lines allowed for a long state. |
| Identity tag · value/title | 20–30 | Left of context for a stage, left of row for category. One filled tag per race. A slim tag hugs the text, with one line and ≤1% H vertical padding per side. |
| Date, section banner, topic ribbon · value | 18–26 | Date above its content, banner immediately above its rows. Ribbon left, supporting clock information right. |
| Key fact or ranked name · value/title | 20–32 | Value under its label. Rank left, flexible name, right-aligned gap or points. Use 24–36 when the podium stands alone. |
| Caption, gap, axis, zone, QR label · label/description | 16–22 | Adjacent to the object explained. Keep units attached. Small chart detail can be removed, never required to interpret the main state. |
| Large comparison value · value | 28–40 | Course feature or points in a dedicated rotating panel. At most three rows. |
| Next event · title/value | 22–32 | Bottom left with date or start right. Keep below the primary event in size. |

### Component behavior

- **Course.** Use one adaptive road profile. Label the elevation range in metres and keep distances on one line. Align cobble markers vertically above their sectors. Reserve endpoints first, then decisive climbs, sprints or sectors. Reject overlapping labels. Keep sector bars distinct from elevation. For a circuit, use the left half for a sketch and pit symbol, the right half for up to three features. Date sketches and historical lap lengths independently. Skip course rotation when geometry is missing. Keep the schedule available.
- **Results.** Podium on the left, neutral overall table on the right. Use equal columns when both exist. Expand a lone podium. Keep three places, a consistent rank column and aligned units. Supplementary jersey leaders go below. On rest days use up to five overall places with classifications alongside. Compact partners may use winner and overall leader only, each explicitly identified.
- **Reveal.** Put a square QR in the lower right of its own card, at least 16% H per side and no more than 22% W. Preserve four white modules of quiet zone on every side. Put Unlock results immediately underneath. Identify catch-up codes with the date and stage. Omit the redundant caption for today. Keep any automatic reveal estimate with its code. Never use colour, a blurred result or a scan as the only way to identify a protected state.
- **Rotation.** Show position with both shape and contrast. Use a separate page fraction for multiple race pages. Never conflate page, topic and season progress. Keep start times in the footer when the body has no clock. On race morning, return to the schedule at least every other panel. Leave rotation on the first confirmed finish at a shared meeting.
- **Enrichment.** Use season progress farther out, then course and verified entries closer in. Weather requires fresh data for every displayed start within 72 hours. Label forecast, source and period. Never infer surface from precipitation. Entries are distinct from actual starts. Omit filler arithmetic and empty panels.
- **Palette.** Black ground, light foreground, one accent for active state, identity and the primary result banner. Reserve red, green and other route colours for meaningful marks. In single-bit mode use inversion, borders, patterns and explicit words. Greyscale cannot carry meaning by shade alone. No decorative logo competes with the event.

## 4. Resolve conflicts in this order

Keep permission, identity, status, date of prior standings and required reveal action. Drop the following race, decorative progress, extra facts and secondary leaders first. Shorten labels and wrap the route before removing optional detail from the plot. Move independent topics into rotation. If essential information still clips, change composition. Never reduce essential text below its role minimum, truncate a deciding category or merge adjacent times.

### Release gate

1. Test long and short names, unknown values, day shifts, mixed subscriptions, tied priority, odd pages and a partly finished meeting. Include invented events so the examples cannot define the rules.
2. Compare the same lineup before start, after an estimate, locked, partly revealed and fully permitted. Check the actual feed, accessible text and rendered image. One unlock must leave the other race unchanged.
3. Measure both landscape sizes. Check colour, greyscale and one-bit with the same content. No clipping, overlapping chart labels, low-contrast states or information lost without colour. Verify codes on hardware and with JavaScript disabled.
4. Record failures against this revision. A privacy leak, ambiguous result date, wrong event or unusable reveal blocks release. A size or spacing violation requires a shared component fix or a separately reviewed change to this standard.
