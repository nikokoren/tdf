"""Offline checks for published course facts."""
import json
from pathlib import Path
import unittest

from course_facts import check, same_finale, summit

FACTS=json.loads(Path('planning/course-facts-2026.json').read_text())


def race(**changes):
    return dict(dict(race='R',category='men',day='2026-01-01',km=100,start='10:00',finish='12:30',climbs=[],sectors=[]),**changes)


class CourseFacts(unittest.TestCase):
    def setUp(self):
        # 100 km, flat, with one hill from 22 to 20 km to go.
        self.fine=[10]*1001
        for i in range(21):
            self.fine[780+i]=10+5*i
        for i in range(1,21):
            self.fine[800+i]=110-5*i

    def test_a_climb_must_be_a_summit_on_the_route(self):
        self.assertTrue(summit(self.fine,20))
        for wrong in (22,24,18,50):
            self.assertFalse(summit(self.fine,wrong),wrong)
        out,problems=check(race(climbs=[['Hill',20],['Ghost',50]]),self.fine)
        self.assertEqual(out['climbs'],[['Hill',20]])
        self.assertIn('Ghost',problems[0])

    def test_times_must_exist_and_fit_the_distance(self):
        self.assertEqual(check(race(start='tba'),None)[0].get('start'),None)
        out,problems=check(race(finish='17:30'),None)
        self.assertNotIn('finish',out)
        self.assertEqual(out['start'],'10:00')

    def test_wrong_route_or_sector_list_is_left_out(self):
        self.assertIn('different length',check(race(km=120,finish='13:00'),self.fine)[1][0])
        good=race(sectors=[['A',60,2],['B',30,3]],announced=5,surface='gravel')
        self.assertEqual(len(check(good,None)[0]['sectors']),2)
        self.assertEqual(check({**good,'announced':9},None)[0]['sectors'],[])
        self.assertEqual(check({**good,'sectors':good['sectors'][::-1]},None)[0]['sectors'],[])

    def test_only_an_identical_finale_is_shared(self):
        by={(f['race'],f['category']):f for f in FACTS}
        self.assertTrue(same_finale(by['Omloop Nieuwsblad','men'],by['Omloop Nieuwsblad','women']))
        self.assertTrue(same_finale(by['Milano-Sanremo','men'],by['Milano-Sanremo Donne','women']))
        self.assertFalse(same_finale(by['Omloop Nieuwsblad','men'],by['Milano-Sanremo','men']))
        moved=json.loads(json.dumps(by['Omloop Nieuwsblad','women']))
        moved['climbs'][-1][1]+=1
        self.assertFalse(same_finale(by['Omloop Nieuwsblad','men'],moved))

    def test_every_fact_names_its_sources(self):
        for f in FACTS:
            self.assertTrue(f['times'].startswith('https://') and f['points'].startswith('https://'),f['race'])


if __name__=='__main__':
    unittest.main()
