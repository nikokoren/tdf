"""Isolated MVP ingestion and replay. No production writes or organizer scraping."""
import argparse
from collections import Counter
import csv
from datetime import date, timedelta
import json
from pathlib import Path
import re
import time
from lxml import html, etree

from import_feed import build, quote
from sources import cx_detail, finale, get, profile, text
from cycling import refresh
import wikidata as wd


# https://www.cyclingstage.com/vuelta-2026-results/stage-3-spain-results-2026/
CANCELLED = {('Q136763385', '2026-08-24')}
CATALOG = Path('planning/mvp-2026.csv')
CACHE = Path('.race-cache/mvp')
ALIASES = {
    'Q136751974':'Tour Auvergne-Rhône-Alpes', 'Q136735256':'Gent-Wevelgem',
    'Q136455165':'Gent-Wevelgem', 'Q133257571':'Vuelta España Femenina',
    'Q136455166':'Ronde Van Vlaanderen', 'Q136735977':'Ronde Van Vlaanderen',
}
TERRAIN = {'Q2266066':'ITT','Q2348250':'TTT'}


def fetch_tracks(cache):
    with open('planning/gpx-2026.csv',encoding='utf-8') as f:
        for record in csv.DictReader(f):
            key,url=record['day_id'],record['url']
            if not re.fullmatch(r'Q[1-9]\d*',key) or not re.fullmatch(
                r'https://cdn\.cyclingstage\.com/images/[a-zA-Z0-9/_-]+\.gpx',url):
                raise ValueError(f'Unexpected GPX reference for {key}')
            path=cache/(key+'.gpx')
            if not path.exists():
                time.sleep(2)
                if raw:=get(url,ttl=86400*30):
                    path.write_bytes(raw)


def austria(path):
    """Optional archived organizer classification page, never fetch or publish HTML."""
    result = {}
    for table in html.parse(str(path),html.HTMLParser(encoding='utf-8')).xpath('//table'):
        heading=table.xpath('preceding::h2[1]')
        parent=table.xpath('preceding::h2[2]')
        if not parent or text(heading[0])!='Einzelwertung':
            continue
        label=text(parent[0])
        stage=re.fullmatch(r'(.+?) \| ([1-5])\. Etappe 2026',label)
        if not stage and label!='Endwertung nach der 5. Etappe':
            continue
        rows=[]
        for tr in table.xpath('.//tr')[1:6]:
            cells=[text(c) for c in tr.xpath('./td')]
            if len(cells)!=7 or cells[0]!=f'{len(rows)+1}.' or not cells[2]:
                break
            rows.append(f'{cells[0]} {cells[2]} ({cells[3]}) {cells[5] if not rows else cells[6]}')
        if len(rows)>=3:
            result[stage[2] if stage else 'GC']=(stage[1] if stage else '',rows)
    return result


def line_up(entity, prop, names, count=3):
    rows=[]
    for n,r in enumerate(wd.ranked(entity,prop,count),1):
        name=names.get(wd.value(r)['id'])
        if not name:
            break
        rows.append(f'{n}. {name} {wd.metric(r)}'.strip())
    return rows


def classification(entity, edition, names, final=False):
    stage=entity['id']!=edition['id']
    podium=line_up(entity,'P2417' if stage else 'P2321',names)
    if len(podium)!=3:
        return {}
    groups={'Podium':podium}
    if stage:
        for label in ('GC','Points','Mountains','Youth'):
            prop=wd.TABLES[label]
            rows=line_up(entity,prop,names,5 if label=='GC' else 3)
            if final and not rows:
                rows=line_up(edition,prop,names,5 if label=='GC' else 3)
            if rows:
                groups[label]=rows
    return groups


def days_for(entry, records):
    key=entry['wikidata_edition']
    edition=records[key]
    count=int(entry['race_days'])
    if count==1:
        if wd.day(edition)!=entry['first_day'] or entry['first_day']!=entry['last_day']:
            raise ValueError(f'One-day mismatch for {key}')
        return [(entry['first_day'],None,edition)]
    if (wd.day(edition,'P580'),wd.day(edition,'P582'))!=(entry['first_day'],entry['last_day']):
        raise ValueError(f'Edition mismatch for {key}')
    stages=[]
    for link in wd.statements(edition,'P527'):
        e=records[wd.value(link)['id']]
        number=wd.unique(e,'P1545')
        if not number or not number.isdigit():
            raise ValueError(f'Missing stage number for {key}')
        stages.append((wd.day(e),int(number),e))
    stages.sort(key=lambda t:t[0])
    if (len(set(t[0] for t in stages))!=count or len(stages)!=count or
        stages[0][0]!=entry['first_day'] or stages[-1][0]!=entry['last_day'] or
        stages[0][1] not in (0,1) or any(t[1]!=stages[0][1]+i for i,t in enumerate(stages))):
        raise ValueError(f'Incomplete stage list for {key}')
    return [(day,str(number) if number else 'p',e) for day,number,e in stages]


def enrich_course(detail,e,names,cache):
    for prop,field in [('P1427','departure'),('P1444','arrival')]:
        place=wd.unique(e,prop)
        if place and place['id'] in names:
            detail.setdefault(field,names[place['id']])
    if detail.get('departure') and detail.get('arrival') and not detail.get('cobbles'):
        detail.setdefault('route',detail['departure']+' - '+detail['arrival'])
    for prop,unit,field in [('P3157','Q828224','distance_km'),('P7297','Q11573','ascent_m')]:
        number=wd.amount(wd.unique(e,prop),unit)
        if number and number>0:
            detail.setdefault(field,number)
    for kind in wd.statements(e,'P31'):
        terrain=TERRAIN.get(wd.value(kind)['id'])
        if terrain:
            detail.setdefault('terrain',terrain)
    track=cache/(e['id']+'.gpx')
    if track.exists() and detail.get('distance_km'):
        # Never retain an older profile when a replacement fails validation.
        detail.pop('elevation_m',None)
        detail.pop('finale',None)
        last=None
        try:
            samples=profile(track.read_bytes(),expected_km=detail['distance_km'])
            if not detail.get('stage'):
                last=finale(track.read_bytes(),expected_km=detail['distance_km'])
        except (etree.XMLSyntaxError, ValueError, TypeError, OverflowError):
            samples=[]
        if samples:
            detail['elevation_m']=samples
            if last:
                detail['finale']=last
        else:
            print('Rejected course', e['id'])


def collect(catalog, calendar, previous, client, today, refresh_cx=False):
    editions=client.load(r['wikidata_edition'] for r in catalog if r['discipline']=='road')
    children=client.load(wd.value(s)['id'] for e in editions.values() for s in wd.statements(e,'P527'))
    records={**editions,**children}
    names=wd.names(client,records.values())
    local={(v['race'],v['day']):v for v in previous}
    events,results=[],[]
    path=client.directory/'austria-2026.html'
    at=austria(path) if path.exists() else {}
    cx_cache=client.directory/'cx.json'
    cached=json.loads(cx_cache.read_text()) if cx_cache.exists() else {}
    sources=Counter()
    for entry in catalog:
        key=entry['wikidata_edition']
        start,end=entry['first_day'],entry['last_day']
        category=entry['category']
        if entry['discipline']=='cx':
            event,=[r for r in calendar if r.get('source_id')==entry['cx_source_id']
                    and r['category']==category and r['start']==start and r['discipline']=='cx']
            events.append(event)
            cache_key=event['id']+'@'+start
            saved=cached.get(cache_key,{})
            detail=event.setdefault('days',{}).setdefault(start,{})
            for field in ('start_local','venue'):
                if field in saved:
                    detail[field]=saved[field]
            old=saved.get('result') or local.get((event['id'],start))
            current=cx_detail(event,detail,'2026-2027') if refresh_cx else None
            if refresh_cx:
                cached[cache_key]={k:detail[k] for k in ('start_local','venue') if k in detail}
                if current or old:
                    cached[cache_key]['result']=current or old
            if start<=today and (current or old):
                results.append(current or old)
                sources['CX refreshed' if current else 'CX cached']+=1
            continue
        name=ALIASES.get(key,entry['race'])
        candidates=[r for r in calendar if r['discipline']=='road' and r['name']==name and
                    r['category'] in (category,'unknown') and r['start']==start]
        if len(candidates)>1:
            raise ValueError(f'Ambiguous schedule for {key}')
        base=candidates[0] if candidates else {}
        event=dict(id=base.get('id','wd:'+key),name=name,start=start,end=end,category=category,
                   discipline='road',classification=base.get('classification','CM' if entry['group']=='Road Worlds' else '2.1'),days={})
        for slot,(day,stage,e) in enumerate(days_for(entry,records),1):
            original=base.get('days',{}).get(day,{})
            detail=dict(original) if original.get('stage')==stage and not original.get('rest_day') else {}
            if stage:
                detail['stage']=stage
            enrich_course(detail,e,names,client.directory)
            event['days'][day]=detail
            if key=='Q137456087' and stage in at:
                detail['route']=at[stage][0]
            if (e['id'],day) in CANCELLED:
                detail['cancelled']=True
                continue
            if day>today:
                continue
            groups=classification(e,editions[key],names,day==end)
            source='Wikidata'
            if not groups and key=='Q137456087' and stage in at:
                groups={'Podium':at[stage][1][:3]}
                if day==end and 'GC' in at:
                    groups['GC']=at['GC'][1]
                source='Austria archive'
            if groups:
                standings='\n'.join(label+'\n'+'\n'.join(rows) for label,rows in groups.items())
                winner=names[wd.value(wd.ranked(e,'P2417' if stage else 'P2321')[0])['id']] if source=='Wikidata' else groups['Podium'][0][3:].split(' (')[0]
                results.append(dict(race=event['id'],stage=slot,day=day,winner=winner,standings=standings))
                sources[source]+=1
            elif (old:=local.get((event['id'],day))) and old['stage']==slot:
                results.append(old)
                sources['Road cached']+=1
        # Only a complete, validated schedule establishes rest days.
        for n in range((date.fromisoformat(end)-date.fromisoformat(start)).days+1):
            event['days'].setdefault(str(date.fromisoformat(start)+timedelta(days=n)),{'rest_day':True})
        events.append(event)
    if len({r['id'] for r in events})!=len(catalog):
        raise ValueError('Duplicate edition')
    if refresh_cx:
        temp=cx_cache.with_suffix('.tmp')
        temp.write_text(json.dumps(cached))
        temp.replace(cx_cache)
    return events,results,sources


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline',action='store_true')
    parser.add_argument('--fetch-gpx',action='store_true',help='Download missing files from the reviewed GPX list')
    parser.add_argument('--refresh-cx',action='store_true',help='Check CX starts and published results against Cyclocross24')
    args=parser.parse_args()
    if args.offline and (args.refresh_cx or args.fetch_gpx):
        parser.error('Remove --offline to fetch CX or GPX data')
    with CATALOG.open(encoding='utf-8') as f:
        rows=list(csv.DictReader(f))
    previous=Path('results.local.json')
    client=wd.Client(CACHE,args.offline)
    schedule=Path('calendar.json')
    if not schedule.exists():
        schedule=CACHE/'base.json'
        if not schedule.exists():
            if args.offline:
                parser.error('Run online once to build the base schedule')
            schedule.write_text(json.dumps(refresh()))
    if args.fetch_gpx:
        fetch_tracks(CACHE)
    events,results,stats=collect(rows,json.loads(schedule.read_text()),
        json.loads(previous.read_text()) if previous.exists() else [],client,
        str(date.today()),args.refresh_cx)
    sql=build(events,results)
    for event in events:
        if event['discipline']=='cx':
            values=','.join(quote(event[field]) for field in ('id','start','source_id'))
            sql+="\nINSERT INTO cx_sources(race,day,source_id) VALUES("+values+") ON CONFLICT(race) DO UPDATE SET day=excluded.day,source_id=excluded.source_id;"
    (CACHE/'feed.sql').write_text(sql)
    (CACHE/'calendar.json').write_text(json.dumps(events))
    print(len(events),'editions,',len(results),'results',dict(stats))
    print('Schedule fields',Counter(k for e in events for d in e['days'].values() for k in d))
