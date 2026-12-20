import unittest
from datetime import datetime, timezone, timedelta
from lxml import html
from previews import programme, at_start, FIELDS


class PreviewTest(unittest.TestCase):
    def test_selects_elite_clocks_only(self):
        doc = html.fromstring('''<div><div class="calendar-detail--header"><h1>Gavere</h1></div>
            <p>Saturday 26 December 2026</p>
            <div class="next-race-programma-events">
            <p class="next-race-programma-title">Women U19</p><p>10:00</p>
            <p class="next-race-programma-title">Women Elite</p><p>13:40</p>
            <p class="next-race-programma-title">Men Elite</p><ol><li>Result</li></ol></div></div>''')
        self.assertEqual(programme(doc,'Gavere','2026-12-26'),
                         {'women':datetime(2026,12,26,12,40,tzinfo=timezone.utc)})
        for venue,day in [('Namur','2026-12-26'),('Gavere','2025-12-26')]:
            with self.assertRaises(ValueError):
                programme(doc,venue,day)

    def test_weather_window(self):
        start = datetime(2026,12,26,12,40,tzinfo=timezone.utc)
        hours = {f:[1]*48+[2] for f in FIELDS}
        hours['time']=[(start-timedelta(hours=i)).strftime('%Y-%m-%dT%H:00') for i in range(48,-1,-1)]
        data=at_start(hours,start)
        self.assertEqual(data['prior_48h_mm'],48)
        self.assertEqual(data['temp_c'],2)
