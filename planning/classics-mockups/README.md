# Classics mockups

Added 2 January 2027. Design reference for building the one-day road races into the recipe. These scripts draw test pages, nothing here runs in the recipe.

| Script | Draws |
| --- | --- |
| `rd7.py` | Full screen, race day |
| `wk.py` | Full screen, week before |
| `q.py` | Quarter |
| `h.py` | Half horizontal |
| `v.py` | Half vertical |
| `place.py` | Chooses which climb names fit, and on which side of their line |
| `vshot.py` | Screenshots plus checks for overlaps, cut off text and unreadable QR codes |

Rules agreed with Niko:

- Calculated times carry a tilde. Official start times do not.
- Graphs show the last 40 km only, with a torn left edge and a scale from 40 KM TO GO to 0.
- The next climb and the last one always get a name, then the biggest.
- Result codes say UNLOCK RESULTS, or SCAN TO UNLOCK RESULT in the small views of a single race.
- Wind arrows appear on the full screen and half horizontal only.
- Stage races stay out of the 2027 calendar until their screens are redesigned.

The scripts read local copies in `/tmp` of the framework stylesheet and the route heights. Re-check those paths before running them again.
