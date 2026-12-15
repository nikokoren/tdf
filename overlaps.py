"""Measure simultaneous calendar entries per date for common follow selections."""
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path
import csv
import json
import sys


def dates_by_race(events):
    by_day = defaultdict(list)
    for race in events:
        start, end = date.fromisoformat(race['start']), date.fromisoformat(race['end'])
        for index in range((end-start).days+1):
            day = (start+timedelta(days=index)).isoformat()
            if not race.get('days', {}).get(day, {}).get('rest_day'):
                by_day[day].append(race)
    return dict(sorted(by_day.items()))


def selections():
    def worldtour(r):
        return r['discipline']=='road' and r['classification'].endswith(('.UWT','.WWT'))

    def worldcup(r):
        return r['discipline']=='cx' and r['classification']=='CDM'

    return {
        'All events': lambda r: True,
        'Road': lambda r: r['discipline']=='road',
        'WorldTour': worldtour,
        'WorldTour + CX World Cup': lambda r: worldtour(r) or worldcup(r),
        'All CX': lambda r: r['discipline']=='cx',
        'CX World Cup': worldcup,
    }


def analyze(days, output=None):
    counts = {name:{day:sum(matches(r) for r in races) for day,races in days.items()}
              for name,matches in selections().items()}
    print('Selection | Active dates | 1 | 2 | 3+ | 3+ share | Max')
    for name,series in counts.items():
        c=Counter(series.values())
        n=len(series)-c[0]
        if not n:
            continue
        busy=n-c[1]-c[2]
        print(f'{name} | {n} | {c[1]} | {c[2]} | {busy} | {busy/n:.1%} | {max(c)}')
    if output:
        with open(output,'w',encoding='utf-8-sig',newline='') as f:
            writer=csv.writer(f)
            writer.writerow(['Date',*counts,'Races'])
            for day,races in days.items():
                names=' • '.join(f"{r['name']} ({r['category']})" for r in races)
                writer.writerow([day,*(series[day] for series in counts.values()),names])
    return counts


if __name__=='__main__':
    data=dates_by_race(json.loads(Path('calendar.json').read_text()))
    analyze(data,sys.argv[1] if len(sys.argv)>1 else None)
