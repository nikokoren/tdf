"""Public programme and forecast imports, independent of result checks."""
from datetime import datetime, timezone, timedelta
from pathlib import Path
import json
import os
import re
import sys
from urllib.parse import urlencode
from zoneinfo import ZoneInfo
from ingest import schedule, request, identity, ENDPOINT
from race_sources import fetch, page, text
from world_cup import norm, BASE

VENUES = json.loads(Path('planning/cx-venues.json').read_text())
FIELDS = ('temperature_2m','precipitation_probability','precipitation','wind_speed_10m','wind_gusts_10m','wind_direction_10m')


def programme(doc, venue, day):
    heading, = doc.xpath('//div[@class="calendar-detail--header"]')
    stamp = text(heading.xpath('following-sibling::p[1]')[0])
    if norm(text(heading.find('h1'))) != norm(venue) or datetime.strptime(stamp,'%A %d %B %Y').date().isoformat() != day:
        raise ValueError('edition mismatch')
    starts = {}
    for p in doc.xpath('//div[@class="next-race-programma-events"]/p[@class="next-race-programma-title"]'):
        category = {'Women Elite':'women','Men Elite':'men'}.get(text(p))
        clock = p.getnext()
        if not category or clock is None or clock.tag!='p' or not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', text(clock)):
            continue
        if category in starts:
            raise ValueError('ambiguous start')
        local = datetime.fromisoformat(day+'T'+text(clock)).replace(tzinfo=ZoneInfo(VENUES[venue]['zone']))
        starts[category] = local.astimezone(timezone.utc)
    return starts


def worlds_programme(doc, day):
    panel,category,label={
        '2027-01-30':('zaterdag-30-januari','women','Vrouwen'),
        '2027-01-31':('zondag-31-januari','men','Mannen')
    }[day]
    pattern=r'(\d{2})\.(\d{2}) u\. *\| UCI Cyclo-cross World Championships Elite '+label
    match,=[m for li in doc.xpath('//*[@id=$panel]//li',panel=panel)
            if (m:=re.fullmatch(pattern,text(li)))]
    start=datetime.fromisoformat(day+'T'+':'.join(match.groups()))
    return {category:start.replace(tzinfo=ZoneInfo('Europe/Brussels')).astimezone(timezone.utc)}


def forecast(v):
    params = urlencode(dict(latitude=v['lat'],longitude=v['lon'],hourly=','.join(FIELDS),
                            timezone='UTC',past_days=2,forecast_days=7))
    return json.loads(fetch('https://api.open-meteo.com/v1/forecast?'+params))['hourly']


def at_start(hours, start):
    hour = start.replace(minute=0)
    i = hours['time'].index(hour.strftime('%Y-%m-%dT%H:00'))
    if i < 48 or hours['time'][i-48] != (hour-timedelta(hours=48)).strftime('%Y-%m-%dT%H:00'):
        raise ValueError('incomplete forecast')
    values = [hours[f][i] for f in FIELDS]
    if any(v is None for v in values):
        raise ValueError('missing hourly metric')
    return dict(zip(('temp_c','rain_pct','precip_mm','wind_kmh','gust_kmh','direction_deg'),values),
                prior_48h_mm=round(sum(hours['precipitation'][i-48:i]),1))


def collect(now, manual=False, days=None):
    events = {}
    for source,e in schedule().items():
        if e['group'] not in ('CX World Cup','CX Worlds'):
            continue
        day = e['first_day']
        delta = (datetime.fromisoformat(day).date()-now.date()).days
        if delta < 0 or (not manual and day not in (days or [])):
            continue
        venue = e['race'].split(' · ')[1]
        events.setdefault((day,venue),{})[e['category']] = source
    for (day,venue), mapping in events.items():
        v = VENUES[venue]
        try:
            doc = page(v.get('programme',BASE+'/en/calendar/2026-2027/'+v['slug']))
            starts = worlds_programme(doc,day) if venue=='Oostende' else programme(doc, venue, day)
        except Exception as error:
            print(venue,'programme unavailable',type(error).__name__)
            continue
        hours = None
        if any(now < t <= now+timedelta(hours=72) for t in starts.values()):
            try:
                hours = forecast(v)
            except Exception as error:
                print(venue,'forecast unavailable',type(error).__name__)
        for category,start in starts.items():
            if start <= now:
                continue
            item = dict(kind='programme',day=day,source=mapping[category],category=category,
                        start_utc=start.isoformat(),venue=venue)
            if hours and start <= now+timedelta(hours=72):
                try:
                    item['weather'] = at_start(hours,start)
                except (KeyError,ValueError,TypeError,IndexError):
                    print(venue,'forecast incomplete')
            if venue!='Oostende' and start <= now+timedelta(days=5):
                try:
                    from cx_entries import field
                    local=start.astimezone(ZoneInfo(v['zone'])).strftime('%H:%M')
                    entries=field(norm(venue),mapping[category],day,category,local,doc)
                    if entries:
                        item['entries']=entries
                except Exception as error:
                    print(venue,category,'entry sheet unavailable',type(error).__name__)
            yield item


if __name__ == '__main__':
    publish = '--publish' in sys.argv
    count = 0
    failed = False
    for item in collect(datetime.now(timezone.utc), '--all' in sys.argv, os.environ.get('PREVIEW_DAYS','').split(',')):
        if publish:
            try:
                request(ENDPOINT,identity(),item)
            except Exception as error:
                print(item['venue'],item['category'],'rejected',type(error).__name__)
                failed = True
                continue
        print(item['venue'],item['category'],item['start_utc'],'forecast' if 'weather' in item else 'programme',
              'with form' if 'entries' in item else 'no form', 'accepted' if publish else 'checked', flush=True)
        count += 1
    print('Programme rows',count)
    if failed:
        raise SystemExit('One or more programme writes failed')
    if '--all' in sys.argv and not count and any(
            e['group'] in ('CX World Cup','CX Worlds') and e['first_day']>str(datetime.now(timezone.utc).date())
            for e in schedule().values()):
        raise SystemExit('No upcoming programmes matched')
