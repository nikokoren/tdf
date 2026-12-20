# Product decisions

- [x] Support a split screen for two followed races, independent reveals and paired pages for larger selections in the studio and feed.
- [ ] Verify on-device split layouts and paging intervals on a TRMNL. Test overlapping stage races and shared CX venues. Add time zones before ordering starts across venues.
- [ ] Check whether the TRMNL mobile app can open race preferences or deep-link to the results page. Keep scanning independent of app installation.
- [ ] Expand stage matching and rest-day detection, verify category coverage outside the WorldTour, check source permissions and add refresh monitoring before deployment.

## Countdown and rotating race previews

- [x] Agree on the layout structure. Keep the bold countdown, race name and date fixed in the top quarter of the screen. Rotate one preview at a time in the remaining space.
- [ ] Redesign the schedule, course guide and season panels before rollout. Keep start times visible and test readability on OG and X. The individual prototype layouts are still open for review.
- [ ] Test rotation timing on device, skip unavailable or spoiler-sensitive panels and check the transition to the race-day screen.

## Cyclocross previews between races

- [ ] Prototype three moments for the same venue. Ten days out, lead with World Cup progress and the next rounds. One or two days out, feature the circuit and confirmed starters. On race morning, lead with local start times and distinguish coverage from the race start.
- [ ] Draw a reusable circuit with signature obstacles, lap length, ascent and pits. Contrast sand at Koksijde with the climbs at Gavere. Separate typical terrain from today's rain, frost, wind and surface conditions.
- [ ] Show the season timeline, points gaps, points available and possible title outcomes when permitted. Try a compact Kerstperiode calendar. For the Worlds, use the championship schedule and course history instead of Cup standings.
- [ ] Compare confirmed starters, last five starts and previous editions. Replace any information that could reveal a protected result (including absences, form, points and title maths) with course features, older history or upcoming dates. No extra check-in.
- [ ] Test one selected category, both elite races at one venue, separate venues, CX alongside road and a pinned race. Share common venue details while keeping times, results and reveals independent. Check the layouts in monochrome and colour.

## Show results

- [ ] Verify QR readability and plugin refresh timing on actual hardware. Scanning is consent to reveal this result on the phone and display. No extra tap or check-in.
- [ ] Test simultaneous races, stale codes, timed reveals and dated standings with replay viewers. Check for accidental scans from previews.
- [ ] Evaluate optional TRMNL sign-in for preference recovery only. Keep it out of the scan flow.
