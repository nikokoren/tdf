from pathlib import Path
import sqlite3
import unittest

from lxml import html
from cycling import daily
from import_feed import build
from sources import stages, profile, ranked, timetable, cross_calendar


class Pipeline(unittest.TestCase):
    def test_schedule(self):
        doc = html.fromstring("""<table>
        <tr><td>9</td><td>12-7</td><td>A – B</td><td>172.5</td><td>hills</td><td>Secret</td></tr>
        <tr><td></td><td>13 Jul</td><td>Rest day</td></tr></table>""")
        event = dict(id='x',start='2026-07-12',end='2026-07-13')
        event['days'] = {day:info for day,info,_ in stages(doc,event)}
        event['days']['2026-07-12']['winner']='Secret'
        self.assertNotIn('Secret',str(daily([event],event['start'])))
        self.assertTrue(daily([event],event['end'])['races'][0]['rest_day'])
        result = dict(race='x',day=event['start'],stage=9,winner="O'Brien",standings='GC')
        db = sqlite3.connect(':memory:')
        db.executescript(Path('schema.sql').read_text())
        for _ in range(2):
            db.executescript(build([event],[result]))
            if _ == 0:
                db.execute('UPDATE published SET at=123')
        self.assertEqual(db.execute('SELECT at FROM published').fetchall(),[(123,)])
        self.assertNotIn("O'Brien",db.execute('SELECT races FROM agenda').fetchone()[0])

    def test_gpx(self):
        raw = b'<gpx><trkpt lat="0" lon="0"><ele>1</ele></trkpt><trkpt lat="0" lon="1"><ele>200</ele></trkpt></gpx>'
        points = profile(raw)
        self.assertEqual((len(points),points[0],points[-1]),(101,1,200))

    def test_cx(self):
        raw = """<html><h1>Women Elite</h1><li data-race-class="CDM"><time datetime="2026-12-19"/>
        <a class="middle-ellipsis" href="/race/test/"><div class="cx-cal-truncate">Cup</div></a>
        <div data-race="12">Secret winner</div></li></html>"""
        self.assertNotIn('Secret',str(next(cross_calendar(raw,'women'))))
        with self.assertRaises(ValueError):
            list(cross_calendar(raw,'men'))

    def test_ranked(self):
        doc=html.fromstring('<article><h2>GC</h2><p>1. A<br> 2. B<br> 3. C</p></article>')
        self.assertEqual(next(ranked(doc)),('GC',['1. A','2. B','3. C']))

    def test_preview_times_require_edition_day_and_stage(self):
        from sources import preview_timetable
        url = 'https://example.test/tour-de-france-2026-stage-19-preview/'
        doc = html.fromstring(f"""<link rel="canonical" href="{url}"><ul>
            <li>Stage 19: Gap - Alpe d'Huez</li><li>Date: July 24, 2026</li>
            <li>Start time: 14:00 CET</li><li>Finish time: 17:34 CET</li>
            <li>Winner: Secret</li></ul>""")
        self.assertEqual(preview_timetable(doc,'2026-07-24','19',url),
                         {'start_local':'14:00','finish_local':'17:34'})
        self.assertFalse(preview_timetable(doc,'2026-07-24','20',url))
        self.assertFalse(preview_timetable(doc,'2026-07-25','19',url))
        self.assertFalse(preview_timetable(doc,'2026-07-24','19',url+'other'))

    def test_roubaix_start_excludes_caravan(self):
        doc = html.fromstring('<title>Paris-Roubaix 2026</title><div class="pageHeader__subheading">04/12/2026</div>'
            '<table><th>Schedules Local Time</th>'+
            ''.join('<tr>'+'<td></td>'*4+'<td>09:00</td>'+f'<td>{t}</td>'*3+'</tr>' for t in ['10:50','16:49'])+'</table>')
        self.assertEqual(timetable(doc,'2026-04-12',None),dict(start_local='10:50',finish_local='16:49'))
        self.assertFalse(timetable(doc,'2026-04-13',None))

    def test_timing(self):
        doc = html.fromstring('<html><title>Stage 2 - Tour 2026</title><div>Stage 2<span class="stageHeader__infos__date">07/05</span></div><table><th>Schedules Local Time</th>'+
            ''.join('<tr>'+'<td></td>'*4+f'<td>{t}</td>'*3+'</tr>' for t in ['12:10','17:20'])+'</table></html>')
        self.assertEqual(timetable(doc,'2026-07-05','2')['finish_local'],'17:20')
        self.assertFalse(timetable(doc,'2025-07-05','2'))

    def test_tour_classification_metric(self):
        from unittest.mock import patch
        from sources import tour_groups
        index = html.fromstring("""<main><div class="simple-dropdown__head-inner">Stage 3 - 08/03 -
            <span class="stage-select__option__route">Genève &gt; Poligny</span></div>
            <div data-ajax-stack='{"ipg":"/en/ajax/ranking/3/ipg/x"}'></div></main>""")
        table = html.fromstring('<table>'+''.join(
            f'<tr><td>{i}</td><td>Rider</td><td>1</td><td>22</td><td>Team</td><td>42 PTS</td></tr>'
            for i in [1,2,3])+'</table>')
        groups = {}
        with patch('sources.page',side_effect=[index,table]):
            tour_groups({'category':'women'},'2026-08-03',{'stage':'3','route':'Geneva - Poligny'},groups)
        self.assertEqual(groups['Points'][0],'1. Rider 42 PTS')

class CalendarAnalysis(unittest.TestCase):
    def test_counts_categories_and_excludes_explicit_rest(self):
        from overlaps import dates_by_race
        stage=dict(start='2026-07-04',end='2026-07-06',days={'2026-07-05':{'rest_day':True}})
        races=[stage]+[dict(start='2026-07-05',end='2026-07-05',category=c) for c in ('men','women')]
        self.assertEqual(list(map(len,dates_by_race(races).values())),[1,2,1])

    def test_zone_is_only_added_to_verified_venues(self):
        day='2026-04-12'
        event=dict(start=day,end=day,name='Paris-Roubaix',days={day:{'start_local':'10:50'}})
        self.assertEqual(daily([event],day)['races'][0]['start_utc'],'2026-04-12T08:50:00+00:00')
        self.assertNotIn('start_utc',daily([dict(event,name='Other')],day)['races'][0])

    def test_split_cobble_section(self):
        from sources import roubaix_roadbook
        doc = html.fromstring("""<title>The race - Denain &gt; Roubaix - Paris-Roubaix Femmes 2026</title>
            <div class="pageHeader__subheading">04/12/2026</div>
            <table><th>Schedules Local Time</th>""" +
            ''.join(f'<tr><td>1</td><td>Début du secteur pavé de Test (N° 1)</td><td></td><td>{km}</td>'+
                    '<td>12:10</td>'*3+'</tr><tr><td></td><td>Fin du secteur pavé 500 m</td><td></td><td></td></tr>'
                    for km in (10,12))+'</table>')
        data=roubaix_roadbook(doc,'2026-04-12',20)
        self.assertEqual(data['departure'],'Denain')
        self.assertEqual([x['km'] for x in data['cobbles']],[10,12])
        self.assertFalse(roubaix_roadbook(doc,'2026-04-11',20))

class ScheduleDetails(unittest.TestCase):
    def test_rounds_count_a_category_before_selection(self):
        from cycling import number_cup_rounds
        from sources import cx_venue
        races = [dict(start='2026-12-19',classification='CDM'),
                 dict(start='2026-12-14',classification='C2'),
                 dict(start='2026-12-13',classification='CDM')]
        number_cup_rounds(races)
        self.assertEqual([r.get('cup_round') for r in races], [2, None, 1])
        self.assertEqual(races[0]['cup_total'], 2)
        doc = html.fromstring("""<script type="application/ld+json">
            {"@type":"SportsEvent","startDate":"2026-12-13","winner":"Hidden",
            "location":{"@type":"Place","name":"Bari, Italy"}}</script>""")
        self.assertEqual(cx_venue(doc, '2026-12-13'), 'Bari, Italy')
        self.assertIsNone(cx_venue(doc, '2025-12-13'))

    def test_sector_window_uses_the_verified_zone_and_leaves_input_unchanged(self):
        day='2026-04-12'
        details=dict(start_local='10:50',finish_local='16:49',cobbles=[dict(window_local=['13:07','13:19'])])
        event=dict(start=day,end=day,name='Paris-Roubaix',days={day:details})
        row=daily([event],day)['races'][0]
        self.assertEqual(row['cobbles'][0]['window_utc'],[day+'T11:07:00+00:00',day+'T11:19:00+00:00'])
        self.assertNotIn('window_utc',details['cobbles'][0])
        self.assertEqual(row['finish_utc'],day+'T14:49:00+00:00')
