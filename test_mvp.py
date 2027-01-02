"""Small, offline checks for the MVP importer. No private records required."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import mvp
import wikidata as wd
from sources import finale, profile


def claim(value, rank=None):
    row={'mainsnak':{'datavalue':{'value':value}}}
    if rank is not None:
        row['qualifiers']={'P1352':[{'datavalue':{'value':{'amount':str(rank),'unit':'1'}}}]}
    return row


def stamp(day):
    return claim({'time':f'+2026-08-{day:02d}T00:00:00Z','precision':11})


class MvpTests(unittest.TestCase):
    def test_prologue_and_gap(self):
        entry=dict(wikidata_edition='Q1',first_day='2026-08-19',last_day='2026-08-21',race_days='2')
        edition={'P580':[stamp(19)],'P582':[stamp(21)],'P527':[claim({'id':'Q3'}),claim({'id':'Q2'})]}
        records={'Q1':dict(id='Q1',claims=edition)}
        for key,day,number in [('Q2',19,0),('Q3',21,1)]:
            records[key]=dict(id=key,claims={'P585':[stamp(day)],'P1545':[claim(str(number))]})
        self.assertEqual([x[1] for x in mvp.days_for(entry,records)],['p','1'])
        edition['P527'].pop()
        with self.assertRaises(ValueError):
            mvp.days_for(entry,records)

    def test_ranked_only_and_no_final_gc_on_previous_stages(self):
        ranks=[claim({'id':str(n)},n) for n in (2,1,3)]
        names={'1':'A','2':'B','3':'C'}
        stage=dict(id='Q2',claims={'P2417':ranks})
        edition=dict(id='Q1',claims={'P2321':ranks})
        self.assertEqual(mvp.classification(stage,edition,names),{'Podium':['1. A','2. B','3. C']})
        self.assertIn('GC',mvp.classification(stage,edition,names,final=True))
        self.assertNotIn('GC',mvp.classification(edition,edition,names))
        for invalid in [ranks[:2],ranks+[ranks[0]],[*ranks[:2],claim({'id':'1'},3)]]:
            stage['claims']['P2417']=invalid
            self.assertEqual(mvp.classification(stage,edition,names),{})

    def test_no_guessing_dates_units_or_caching_bad_gpx(self):
        stamp_without_day=stamp(19)
        wd.value(stamp_without_day)['precision']=10
        with self.assertRaises(ValueError):
            wd.day(dict(id='Q1',claims={'P585':[stamp_without_day]}))
        self.assertIsNone(wd.amount({'amount':'1','unit':'Q11573'},'Q828224'))
        raw=b'<gpx><trkpt lat="0" lon="0"><ele>4</ele></trkpt><trkpt lat="0" lon="1"><ele>6</ele></trkpt></gpx>'
        self.assertEqual(len(profile(raw,111)),101)
        self.assertEqual(profile(raw,115),[])
        with TemporaryDirectory() as directory:
            cache=Path(directory)
            (cache/'Q1.gpx').write_bytes(b'<bad')
            detail={'distance_km':111,'elevation_m':[5]}
            mvp.enrich_course(detail,{'id':'Q1'}, {},cache)
            self.assertNotIn('elevation_m',detail)

    def test_cx_replay_is_offline_and_category_specific(self):
        with TemporaryDirectory() as directory:
            client=wd.Client(directory,offline=True)
            entry=dict(discipline='cx',category='women',first_day='2026-12-13',last_day='2026-12-13',
                       cx_source_id='1',wikidata_edition='')
            event=dict(id='w',source_id='1',category='women',start='2026-12-13',discipline='cx')
            prior=[dict(race='w',stage=1,day='2026-12-13')]
            self.assertFalse(mvp.collect([entry],[event],prior,client,'2026-12-12')[1])
            self.assertEqual(mvp.collect([entry],[event],prior,client,'2026-12-13')[1],prior)
            with self.assertRaises(ValueError):
                mvp.collect([entry],[dict(event,category='men')],prior,client,'2026-12-13')

    def test_finale_counts_back_from_the_finish_and_knows_the_road_direction(self):
        def track(points):
            return ('<gpx>'+''.join(f'<trkpt lat="{a}" lon="{b}"><ele>{e}</ele></trkpt>' for a,b,e in points)+'</gpx>').encode()
        # 55 km north, then about 20 km east, climbing only on the eastern part.
        north=[(n/200,0,10) for n in range(100)]
        east=[(.5,n/200,10+n) for n in range(37)]
        last=finale(track(north+east))
        self.assertEqual((last['km'],len(last['elevation_m']),len(last['bearing']),len(last['places'])),(40,101,100,5))
        self.assertEqual((last['elevation_m'][0],last['elevation_m'][-1]),(10,46))
        self.assertEqual((last['bearing'][0],last['bearing'][-1]),(0,90))
        self.assertEqual(last['places'][-1],[.5,.18])
        self.assertIsNone(finale(track(east)),'shorter than the finale')
        self.assertIsNone(finale(track(north+east),expected_km=120),'length disagrees with the race')

    def test_finale_has_no_direction_where_the_road_doubles_back(self):
        out=[(n/1000,0) for n in range(501)]
        # The last 400 metres go 200 metres back and return to the same spot.
        turn=[(.5-200/111195,0),(.5,0)]
        raw=('<gpx>'+''.join(f'<trkpt lat="{a}" lon="{b}"><ele>1</ele></trkpt>' for a,b in out+turn)+'</gpx>').encode()
        self.assertIsNone(finale(raw)['bearing'][-1])

    def test_finale_is_for_one_day_races_and_replaces_older_data(self):
        raw=('<gpx>'+''.join(f'<trkpt lat="{n/100}" lon="0"><ele>{n}</ele></trkpt>' for n in range(101))+'</gpx>').encode()
        with TemporaryDirectory() as directory:
            cache=Path(directory)
            (cache/'Q1.gpx').write_bytes(raw)
            for stage,expected in ((None,True),('3',False)):
                detail={'distance_km':111.2,'finale':'old',**({'stage':stage} if stage else {})}
                mvp.enrich_course(detail,{'id':'Q1'},{},cache)
                self.assertEqual(isinstance(detail.get('finale'),dict),expected)
                self.assertIn('elevation_m',detail)

    def test_wind_on_the_omloop_finale_matches_the_published_analysis(self):
        """South-west wind, 28 February 2026. Labels from Jonas Creteur via radsport-news.com/sport/sportnews_144485.htm.

        The last 3 km are left out: he has crosswind, the track has mostly tailwind.
        """
        bearings=json.loads(Path('planning/finale-omloop-2026.json').read_text())['finale']['bearing']
        for name,start,end,expected in [('Haaghoek',40,38.5,'cross'),('Leberg',38.5,37.5,'tail'),
                ('Berendries',34.5,33.5,'tail'),('Tenbosse',26.6,26,'cross'),('Parikeberg',23.7,22.7,'cross'),
                ('to the Muur',22.7,16.8,'tail'),('Muur',16.8,15.7,'tail'),('Bosberg',12.8,11.8,'tail'),
                ('to 3 km',11.8,3,'tail')]:
            share=dict(tail=0,cross=0,head=0)
            for i,bearing in enumerate(bearings):
                overlap=min(start,40-i*.4)-max(end,40-(i+1)*.4)
                if overlap>0 and bearing is not None:
                    angle=abs((bearing-45+180)%360-180)
                    share['tail' if angle<=60 else 'head' if angle>=120 else 'cross']+=overlap
            self.assertEqual(max(share,key=share.get),expected,name)

