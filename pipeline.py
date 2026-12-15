"""Refresh schedules and private snapshots. Scope heavy downloads to the selected window."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import json
from pathlib import Path
from collections import Counter

from cycling import refresh
from sources import cx_detail, road_detail, road_days, slug


def enrich(events, start, end, selected):
    def collect(event):
        results = []
        days = event.setdefault('days', {})
        def wanted(day):
            return start <= day <= end or slug(event) in selected
        if event['discipline']=='cx':
            day = event['start']
            if wanted(day):
                year = int(day[:4]) - (int(day[5:7])<7)
                result = cx_detail(event,days.setdefault(day,{}),f'{year}-{year+1}')
                if result:
                    results.append(result)
        elif slug(event):
            for day,info,urls in road_days(event):
                if wanted(day) and urls:
                    result = road_detail(event,day,info,urls)
                    if result:
                        results.append(result)
                days.setdefault(day,{}).update(info)
        return results

    with ThreadPoolExecutor(2) as pool:
        return [r for batch in pool.map(collect,events) for r in batch]


def save(path,data):
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(data,ensure_ascii=False,indent=2))
    temp.replace(path)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--from-day',type=date.fromisoformat,default=date.today()-timedelta(days=2))
    parser.add_argument('--to-day',type=date.fromisoformat,default=date.today()+timedelta(days=5))
    parser.add_argument('--edition',action='append',default=[],help='Cyclingstage slug for a full backfill')
    args=parser.parse_args()
    calendar = Path('calendar.json')
    private = Path('results.local.json')
    old = {e['id']:e for e in json.loads(calendar.read_text())} if calendar.exists() else {}
    events = refresh()
    for e in events:
        previous = old.get(e['id'])
        if previous and previous['start']==e['start']:
            e['days']=previous.get('days',{})
    valid = {e['id']:e for e in events}
    snapshots = {(r['race'],r['day']):r for r in json.loads(private.read_text())
                 if r['race'] in valid and valid[r['race']]['start']<=r['day']<=valid[r['race']]['end']} if private.exists() else {}
    for result in enrich(events,str(args.from_day),str(args.to_day),set(args.edition)):
        key = result['race'],result['day']
        previous = snapshots.get(key)
        if previous and previous['winner']==result['winner']:
            # A temporary outage of a secondary source must not drop a classification.
            for group in ('GC','Mountains','Points','Youth','World Cup'):
                marker = '\n'+group+'\n'
                if (marker in previous['standings'] and marker not in result['standings']
                        and ' 0 PT' not in previous['standings'].split(marker)[1].split('\n')[0]):
                    result['standings'] += marker+'\n'.join(previous['standings'].split(marker)[1].splitlines()[:3])
        snapshots[key] = result
    save(private,list(snapshots.values()))
    save(calendar,events)
    print(len(events),'events',len(snapshots),'snapshots')
    print(Counter(key for e in events for d in e['days'].values() for key in d))
