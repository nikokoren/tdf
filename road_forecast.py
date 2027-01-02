"""Forecast for the last 40 km of one-day road races, at the hour the riders are expected."""
from datetime import datetime, timedelta, timezone
import json
import math
import sys
from urllib.parse import urlencode

FIELDS = ('temperature_2m','precipitation_probability','precipitation','wind_speed_10m','wind_gusts_10m','wind_direction_10m')


def hourly(places):
    from race_sources import fetch
    params = urlencode(dict(latitude=','.join(str(p[0]) for p in places), longitude=','.join(str(p[1]) for p in places),
                            hourly=','.join(FIELDS), timezone='UTC', past_days=2, forecast_days=5), safe=',')
    data = json.loads(fetch('https://api.open-meteo.com/v1/forecast?'+params))
    return [d['hourly'] for d in (data if isinstance(data, list) else [data])]


def finale(job, hours):
    """Mean wind as a vector, strongest gust and highest chance of rain along the way."""
    start, end = (datetime.fromisoformat(job[k].replace('Z', '+00:00')) for k in ('from', 'to'))
    if len(hours) != len(job['places']) or end <= start:
        raise ValueError('incomplete forecast')
    rows, before = [], []
    for n, place in enumerate(hours):
        moment = start+(end-start)*n/(len(hours)-1)+timedelta(minutes=30)
        i = place['time'].index(moment.replace(minute=0, second=0, microsecond=0).strftime('%Y-%m-%dT%H:00'))
        first = place['time'].index(start.replace(minute=0, second=0, microsecond=0).strftime('%Y-%m-%dT%H:00'))
        row, rain = [place[f][i] for f in FIELDS], place['precipitation'][max(first-48, 0):first]
        if first < 48 or any(v is None for v in row+rain):
            raise ValueError('incomplete forecast')
        rows.append(row)
        before.append(sum(rain))
    temp, chance, rain, speed, gust, direction = zip(*rows)
    x, y = (sum(s*f(math.radians(d)) for s, d in zip(speed, direction)) for f in (math.sin, math.cos))
    mean = lambda v: round(sum(v)/len(v), 1)
    return dict(temp_c=mean(temp), rain_pct=max(chance), precip_mm=mean(rain), wind_kmh=mean(speed), gust_kmh=max(gust),
                direction_deg=round(math.degrees(math.atan2(x, y)) % 360), prior_48h_mm=mean(before))


def near(today):
    with open('recipe/road-2027.json', encoding='utf8') as f:
        days = {r['start'] for r in json.load(f)['races']}
    return any(0 <= (datetime.fromisoformat(d).date()-today).days <= 4 for d in days)


def check():
    """Read a real forecast for the 2026 Omloop finale, as if it were raced the day after tomorrow."""
    with open('recipe/road-replays.json', encoding='utf8') as f:
        places = json.load(f)['2026-02-28'][0]['finale']['places']
    day = (datetime.now(timezone.utc)+timedelta(days=2)).strftime('%Y-%m-%d')
    job = {'places': places, 'from': day+'T13:57:00Z', 'to': day+'T14:52:00Z'}
    print('Finale forecast read', sorted(finale(job, hourly(places))))


if __name__ == '__main__':
    if '--check' in sys.argv:
        check()
        sys.exit()
    from ingest import request, identity, ENDPOINT
    jobs = request(ENDPOINT, identity(), previews='finale')
    print('Finale forecasts due', len(jobs))
    failed = False
    for job in jobs:
        try:
            request(ENDPOINT, identity(), dict(kind='finale', race=job['race'], day=job['day'], weather=finale(job, hourly(job['places']))))
            print(job['day'], 'finale forecast stored')
        except Exception as error:
            print(job['day'], 'finale forecast unavailable', type(error).__name__)
            failed = True
    raise SystemExit(int(failed))
