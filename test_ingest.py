import unittest
from unittest.mock import patch
from ingest import collect, schedule


class CollectorTests(unittest.TestCase):
    def setUp(self):
        self.event = schedule()['18683']
        self.job = dict(source='18683', day='2026-12-20', category='men', cup=True,
                        partial=False, race='cx:test')

    @patch('world_cup.ranking', side_effect=ValueError('previous round'))
    @patch('world_cup.podium', return_value=['First','Second','Third'])
    def test_late_standings_allow_podium_once(self, podium, ranking):
        result = collect(self.job, self.event)
        self.assertNotIn('cup', result)
        self.assertEqual(result['podium'], podium.return_value)
        self.assertIsNone(collect(dict(self.job, partial=True), self.event))

    @patch('world_cup.ranking', return_value=[['A',30],['B',20],['C',10]])
    @patch('world_cup.podium', return_value=['First','Second','Third'])
    def test_matching_round(self, podium, ranking):
        result = collect(self.job, self.event)
        self.assertEqual(result['cup'], ranking.return_value)
        podium.assert_called_once_with('2026-12-20','Koksijde','men')

    def test_wrong_category(self):
        with self.assertRaises(ValueError):
            collect(dict(self.job,category='women'),self.event)
