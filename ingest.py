"""One scheduled pass. No reader keys, D1 credentials or rider names in logs."""
import csv
from pathlib import Path
from datetime import datetime, timedelta, timezone
import json
import os
from urllib.parse import quote
from urllib.request import build_opener, HTTPRedirectHandler, Request
import sys

ENDPOINT = 'https://flamme-rouge-74359c936d.nikokoren.workers.dev/ingest'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(url, token, body=None, previews=False):
    req = Request(url, headers={'User-Agent':'FlammeRouge/0.1 (https://github.com/nikokoren/tdf)', 'Authorization': 'Bearer '+token, 'Content-Type': 'application/json'},
                  data=json.dumps(body).encode() if body is not None else None)
    if previews:
        req.add_header("X-FR-Previews",previews if isinstance(previews,str) else "due")
    with build_opener(NoRedirect).open(req, timeout=20) as res:
        return json.load(res) if res.status != 204 else None


def identity():
    url = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=' + quote(ENDPOINT, safe='')
    return request(url, os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN'])['value']


def schedule():
    with open('planning/mvp-2026.csv', encoding='utf8') as f:
        return {r['cx_source_id']: r for r in csv.DictReader(f) if r['discipline'] == 'cx'}


def collect(job, event):
    from world_cup import podium, ranking
    if (job['day'], job['category'], job['cup']) != (
            event['first_day'], event['category'], event['group']=='CX World Cup'):
        raise ValueError('calendar mismatch')
    result = {key: job[key] for key in ('race', 'day', 'category', 'source')}
    if not job['cup']:
        from race_sources import podium as fallback
        return dict(result, podium=fallback(job['source']))
    venue = event['race'].split(' · ')[1]
    result['podium'] = podium(job['day'], venue, job['category'])
    try:
        result['cup'] = ranking(job['day'], job['category'])
    except Exception:
        print(job['day'], job['category'], 'dated table unavailable')
        if job['partial']:
            return None
    return result


def due():
    jobs = request(ENDPOINT, identity())
    print('Authenticated. Pending race count', len(jobs), file=sys.stderr)
    return [j for j in jobs if not j['partial'] or os.environ.get('SLOT') != 'fast']


def run():
    jobs = due()
    if not jobs:
        return 0
    token = identity()
    events = schedule()
    failed = False
    for job in jobs:
        label = job['day']+' '+job['category']
        try:
            if job.get('kind') == 'road':
                from road_results import collect as road
                result = road(job)
                if result is None:
                    print(label,'waiting for confirmed road podium')
            else:
                result = collect(job, events[job['source']])
            if result:
                request(ENDPOINT, token, result)
                print(label, 'verified result stored', 'with table' if 'cup' in result else '')
        except Exception as error:
            print(label, 'unavailable', type(error).__name__)
            failed = True
    return int(failed)


if __name__ == '__main__':
    if '--plan' in sys.argv:
        today = datetime.now(timezone.utc).date()
        window = {str(today-timedelta(days=i)) for i in range(3)}
        active = any(e['first_day'] in window for e in schedule().values())
        active = active or bool(window.intersection(json.loads(Path('planning/road-days.json').read_text())))
        if active or os.environ.get('GITHUB_EVENT_NAME') == 'workflow_dispatch':
            active = bool(due())
        print('active=' + str(active).lower())
        manual = os.environ.get('GITHUB_EVENT_NAME') == 'workflow_dispatch'
        dates = {e['first_day'] for e in schedule().values() if e['group'] in ('CX World Cup','CX Worlds')
                 and 0 <= (datetime.fromisoformat(e['first_day']).date()-today).days <= 10}
        due_days = dates.intersection(request(ENDPOINT,identity(),previews=True)) if dates and not manual else set()
        print('preview=' + str(manual or bool(due_days)).lower())
        print('days=' + ','.join(sorted(due_days)))
        from road_forecast import near
        print('finale=' + str(near(today)).lower())
    else:
        raise SystemExit(run())
