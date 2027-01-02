import json
import unittest
from datetime import date, datetime, timedelta, timezone
from road_forecast import FIELDS, finale, near
from road_results import collect, following


def item(key, day=None, after=None, before=None, series='Q9', podium=()):
    ref = lambda q: {'id': q}
    claim = lambda v, **q: {'mainsnak': {'datavalue': {'value': v}}, 'qualifiers': q}
    c = {'P3450': [claim(ref(series))]}
    if day:
        c['P585'] = [claim({'time': f'+{day}T00:00:00Z', 'precision': 11})]
    if after:
        c['P156'] = [claim(ref(after))]
    if podium:
        c['P2321'] = [claim(ref(q), P1352=[{'datavalue': {'value': {'amount': f'+{n}', 'unit': '1'}}}]) for n, q in enumerate(podium, 1)]
    return {'id': key, 'claims': c, 'labels': {'en': {'value': 'Rider '+key}}}


class Client:
    def __init__(self, *items, hits=()):
        self.items, self.hits = {i['id']: i for i in items}, list(hits)

    def load(self, ids, prop='claims'):
        return {k: self.items[k] for k in ids}

    def search(self, query):
        return self.hits


class RoadImports(unittest.TestCase):
    def test_next_edition_needs_link_date_and_series(self):
        day = '2027-02-27'
        self.assertEqual(following(Client(item('Q1', '2026-02-28', after='Q2'), item('Q2', day)), 'Q1', day), 'Q2')
        self.assertEqual(following(Client(item('Q1', '2026-02-28'), item('Q2', day), hits=['Q2']), 'Q1', day), 'Q2')
        self.assertIsNone(following(Client(item('Q1', '2026-02-28')), 'Q1', day))
        self.assertIsNone(following(Client(item('Q1', after='Q2'), item('Q2', '2027-02-28')), 'Q1', day))
        self.assertIsNone(following(Client(item('Q1', after='Q2'), item('Q2')), 'Q1', day))
        self.assertIsNone(following(Client(item('Q1', after='Q2'), item('Q2', day, series='Q8')), 'Q1', day))
        self.assertIsNone(following(Client(item('Q1'), item('Q2', day), item('Q3', day), hits=['Q2', 'Q3']), 'Q1', day))

    def test_2027_podium_uses_the_linked_edition(self):
        job = dict(kind='road', source='after:Q136720142', slot=1, day='2027-02-27', category='men', race='road:x')
        riders = [item(q) for q in ('Q11', 'Q12', 'Q13')]
        done = Client(item('Q136720142', '2026-02-28', after='Q2'), item('Q2', '2027-02-27', podium=('Q11', 'Q12', 'Q13')), *riders)
        self.assertEqual(collect(job, done), dict(job, groups={'Podium': ['1. Rider Q11', '2. Rider Q12', '3. Rider Q13']}))
        waiting = Client(item('Q136720142', '2026-02-28', after='Q2'), item('Q2', '2027-02-27'))
        self.assertIsNone(collect(job, waiting))

    def test_finale_weather_follows_the_race(self):
        first = datetime(2026, 2, 25, tzinfo=timezone.utc)
        times = [(first+timedelta(hours=i)).strftime('%Y-%m-%dT%H:00') for i in range(120)]
        def place(direction):
            hours = {f: [1.0]*120 for f in FIELDS}
            hours.update(time=times, wind_speed_10m=[20]*120, wind_direction_10m=[direction]*120)
            return hours
        job = dict(places=[[50, 3], [50, 4]], **{'from': '2026-02-28T13:56:00.000Z', 'to': '2026-02-28T14:52:00.000Z'})
        w = finale(job, [place(350), place(10)])
        self.assertIn(w['direction_deg'], (0, 360))
        self.assertEqual((w['wind_kmh'], w['prior_48h_mm'], w['precip_mm']), (20, 48, 1))
        broken = place(10)
        broken['wind_gusts_10m'][86] = broken['wind_gusts_10m'][87] = None
        with self.assertRaises(ValueError):
            finale(job, [place(350), broken])
        with self.assertRaises(ValueError):
            finale(job, [place(350)])

    def test_job_only_runs_near_a_race(self):
        self.assertTrue(near(date(2027, 2, 24)))
        self.assertTrue(near(date(2027, 2, 27)))
        self.assertFalse(near(date(2027, 1, 2)))


if __name__ == '__main__':
    unittest.main()
