import unittest
from cycling import road, cross, daily


def race(code):
    return f"""BEGIN:VEVENT
UID:{code}
DTSTART;VALUE=DATE:20260412
DTEND;VALUE=DATE:20260414
SUMMARY:Paris-Roubaix (1.
 {code})
DESCRIPTION:Yesterday's winner
END:VEVENT
"""


class FeedTests(unittest.TestCase):
    def setUp(self):
        self.events = list(road(race("WWT") + race("UWT")))

    def test_overlap(self):
        rows = daily(self.events, "2026-04-12")["races"]
        self.assertEqual(len({r["id"] for r in rows}), 2)
        self.assertEqual([r["category"] for r in rows], ["women", "men"])
        self.assertNotIn("winner", str(rows))
        self.assertEqual(daily(rows, "2026-04-12", "road", "women")["races"], rows[:1])
        self.assertFalse(daily(rows, "2026-04-12", "cx")["races"])

    def test_dates(self):
        self.events[0]["opening_day_km"] = 143.1
        self.assertEqual(daily(self.events, "2026-04-12")["races"][0]["distance_km"], 143.1)
        self.assertNotIn("distance_km", daily(self.events, "2026-04-13")["races"][0])
        self.assertFalse(daily(self.events, "2026-04-14")["races"])

    def test_category(self):
        self.assertEqual(next(road(race("Pro")))["category"], "unknown")
        self.assertEqual(next(road(race("Pro").replace("Paris-Roubaix", "Women's TT")))["category"], "women")

    def test_cx(self):
        page = """<h1>Calendar - Women Elite</h1><script id="cx-jsonld">
        {"@graph":[{"@type":"SportsEvent","name":"Cup","startDate":"2026-12-19",
        "url":"https://cyclocross24.com/race/cup/","winner":"hidden"}]}</script>"""
        self.assertNotIn("winner", next(cross(page, "women")))
        with self.assertRaises(ValueError):
            list(cross(page, "men"))

    def test_no_check_ins_needed(self):
        for day in ("2026-04-12", "2026-04-13"):
            expected = daily(self.events, day)
            enriched = [dict(event, winner="A", gc_leader="B", withdrawals=["C"],
                             headline="A takes yellow", results_available=True,
                             watched=True, distance_km=999) for event in self.events]
            self.assertEqual(daily(enriched, day), expected)
