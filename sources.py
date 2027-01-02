"""Public calendar and edition-specific detail adapters."""
import bisect
from datetime import date
from hashlib import sha256
from pathlib import Path
import math
import json
import re
import subprocess
import sys
import threading
import time
from urllib.parse import urljoin, urlsplit

from lxml import html, etree

CS = 'https://www.cyclingstage.com/'
CN = 'https://www.cyclingnews.com/pro-cycling/'
CX = 'https://cyclocross24.com/'
CACHE = Path('.race-cache')
CACHE.mkdir(exist_ok=True)
SLUGS = {
    'Tour de France': 'tour-de-france', 'Tour de France Femmes': 'tour-de-france-femmes',
    "Giro d'Italia": 'giro', "Giro d'Italia Women": 'giro-women',
    'Vuelta a España': 'vuelta', 'Vuelta España Femenina': 'vuelta-femenina',
    'Paris-Roubaix': 'paris-roubaix', 'Milano-Sanremo': 'milan-san-remo',
    'Milano-Sanremo Donne': 'milano-san-remo-donne', 'Ronde Van Vlaanderen': 'tour-of-flanders',
    'Liège-Bastogne-Liège': 'liege-bastogne-liege', 'Il Lombardia': 'tour-of-lombardy',
    'Paris-Nice': 'paris-nice', 'Tirreno-Adriatico': 'tirreno-adriatico',
    'Tour de Suisse': 'tour-de-suisse', 'Tour de Romandie': 'tour-de-romandie',
    'Strade Bianche': 'strade-bianche', 'La Flèche Wallonne': 'la-fleche-wallonne',
    'Amstel Gold Race': 'amstel-gold-race', 'Itzulia Basque Country': 'tour-of-the-basque-country',
    'Tour Down Under': 'tour-down-under', 'Volta a Catalunya': 'volta-a-catalunya',
    'Tour Auvergne-Rhône-Alpes': 'tour-auvergne-rhone-alpes', 'UAE Tour': 'uae-tour',
}
GRAND = {'giro','vuelta','tour-de-france'}


_cx_lock = threading.Lock()
_paused = set()


def get(url, ttl=86400):
    if url.startswith(CX):
        with _cx_lock:
            return download(url,ttl)
    return download(url,ttl)


def download(url, ttl):
    if not url.startswith((CS, CX, CN, 'https://www.paris-roubaix.fr/', 'https://www.paris-roubaix-femmes.fr/', 'https://cdn.cyclingstage.com/', 'https://www.letour.fr/', 'https://www.letourfemmes.fr/')):
        raise ValueError('Unexpected URL')
    path = CACHE / sha256(url.encode()).hexdigest()
    if not path.exists() or time.time()-path.stat().st_mtime > ttl:
        try:
            host = urlsplit(url).hostname
            if host in _paused:
                return path.read_bytes() if path.exists() else b''
            if url.startswith(CX):
                time.sleep(3)
            response = subprocess.check_output(['curl','-sSL','--proto','=https','--max-time','20',
                                                '-w','%{http_code}',url])
            raw, status = response[:-3],response[-3:]
            if status==b'429':
                _paused.add(host)
                print('Rate limited, pausing',host,file=sys.stderr)
            if status!=b'200':
                raise ValueError('HTTP error')
            if not raw:
                raise ValueError('Empty response')
            path.write_bytes(raw)
        except (subprocess.CalledProcessError, ValueError):
            print('Source unavailable',url,file=sys.stderr)
            if not path.exists():
                return b''
    return path.read_bytes()


def page(url, ttl=86400):
    return html.fromstring(get(url, ttl) or b'<html/>', parser=html.HTMLParser(encoding='utf-8'))


def text(node):
    return ' '.join(node.text_content().split())


def slug(event):
    key = SLUGS.get(event['name'])
    if event['category']=='women' and key not in ('tour-de-france-femmes','giro-women','vuelta-femenina','milano-san-remo-donne'):
        return key+'-femmes' if key in ('paris-roubaix','liege-bastogne-liege','la-fleche-wallonne') else None
    return key


def index(event):
    key = slug(event)
    root = CS + key + '-' + event['start'][:4]
    return root + ('-route/' if key in GRAND else '/')


def links(doc, pattern):
    return [urljoin(CS,a) for a in doc.xpath('.//a/@href') if re.search(pattern,a) and urljoin(CS,a).startswith(CS)]


def stages(doc, event):
    from datetime import datetime
    for row in doc.xpath('//table//tr'):
        cells = [text(c) for c in row.xpath('./td')]
        if len(cells)<3:
            continue
        for fmt in ('%Y %d-%m', '%Y %d %b'):
            try:
                day = str(datetime.strptime(event['start'][:4]+' '+cells[1], fmt).date())
                break
            except ValueError:
                continue
        else:
            continue
        if not event['start'] <= day <= event['end']:
            continue
        if cells[2].lower() == 'rest day':
            yield day, {'rest_day':True}, []
        elif len(cells)>=5 and re.fullmatch(r'\d+|p', cells[0], re.I):
            info = {'stage':cells[0], 'route':cells[2], 'terrain':cells[4]}
            if re.fullmatch(r'\d+([.,]\d+)?', cells[3]):
                info['distance_km'] = float(cells[3].replace(',', '.'))
            info['terrain'] = {'berg':'mountains','hils':'hills','hill':'hills','mountain':'mountains'}.get(cells[4],cells[4])
            yield day, info, links(row,r'/(stage-|prologue)')


def route(raw, expected_km=None):
    """Distances, heights and positions along a GPX track. Empty when the length disagrees."""
    root = etree.fromstring(raw, etree.XMLParser(resolve_entities=False,no_network=True))
    distances, heights, places = [], [], []
    total = 0
    for point in root.iter('{*}trkpt'):
        ele = point.findtext('{*}ele')
        if ele is None:
            continue
        place = float(point.get('lat')),float(point.get('lon'))
        lat,lon = map(math.radians,place)
        if distances:
            total += 6371*math.hypot(lat-y,(lon-x)*math.cos(lat))
        x,y = lon,lat
        distances.append(total)
        heights.append(round(float(ele)))
        places.append(place)
    if total<=0 or (expected_km is not None and abs(total-expected_km)>max(0.5,expected_km*0.02)):
        return [],[],[]
    return distances,heights,places


def profile(raw, expected_km=None):
    """Sample by distance along the GPX track, independent of recording frequency."""
    distances,heights,_ = route(raw,expected_km)
    if not distances:
        return []
    return [heights[bisect.bisect_left(distances,distances[-1]*(i/100))] for i in range(101)]


def finale(raw, expected_km=None, km=40):
    """The last kilometres in 100 equal steps: heights, road direction and forecast positions.

    Direction is the compass bearing from one step to the next, null where the road
    doubles back within a step and no single bearing describes it. Counted back from the
    finish, because published kilometre points and the GPX start rarely agree exactly.
    """
    distances,heights,places = route(raw,expected_km)
    if not distances or distances[-1]<km:
        return None
    total = distances[-1]

    def at(distance):
        i = min(max(bisect.bisect_left(distances,distance),1),len(distances)-1)
        gap = distances[i]-distances[i-1]
        share = min(max((distance-distances[i-1])/gap,0),1) if gap else 0
        return tuple(a+(b-a)*share for a,b in zip(places[i-1],places[i]))

    steps = [at(total-km+km*i/100) for i in range(101)]
    bearings = []
    for (lat,lon),(north,east) in zip(steps,steps[1:]):
        up,right = north-lat,(east-lon)*math.cos(math.radians(lat))
        straight = 6371*math.radians(math.hypot(up,right))
        bearings.append(round(math.degrees(math.atan2(right,up)))%360 if straight>=km/400 else None)
    return dict(km=km,
                elevation_m=[heights[min(bisect.bisect_left(distances,total-km+km*i/100),len(heights)-1)]
                             for i in range(101)],
                bearing=bearings,
                places=[[round(v,2) for v in steps[i]] for i in (0,25,50,75,100)])


def ranked(doc):
    for p in doc.xpath('//p'):
        rows = re.split(r'\s+(?=\d+\.\s+)', text(p))
        if len(rows)>=3 and all(rows[i].startswith(f'{i+1}. ') for i in range(3)):
            heading = p.xpath('preceding::*[self::h2 or self::h3][1]')
            yield text(heading[0]) if heading else '', rows[:3]


def snapshot(event,day,podium,groups):
    # For single-day races and prologues the result always occupies slot one.
    ordinal = 1
    return dict(race=event['id'],day=day,stage=ordinal,
                winner=re.split(r' \(| \d+:| \+ ',podium[0][3:])[0],
                standings='\n'.join(label+'\n'+'\n'.join(rows)
                                    for label,rows in {'Podium':podium,**groups}.items()))


def road_detail(event,day,info,urls):
    ttl = 1800 if day>=str(date.today()) else 30*86400
    route = next((u for u in urls if 'result' not in u),None)
    if route:
        doc = page(route,ttl)
        track = next((u for u in doc.xpath('//a/@href') if u.startswith('https://cdn.cyclingstage.com/') and u.endswith('.gpx')),None)
        if track:
            raw = get(track,ttl)
            if raw:
                try:
                    samples = profile(raw)
                    if samples:
                        info['elevation_m'] = samples
                    if 'stage' not in info and (last:=finale(raw)):
                        info['finale'] = last
                except (ValueError,etree.XMLSyntaxError,TypeError):
                    print('Invalid track',track,file=sys.stderr)
        if 'distance_km' not in info:
            km = re.search(r'\.kml&length=([\d.]+)',html.tostring(doc,encoding='unicode').replace('&amp;','&'))
            if km:
                info['distance_km'] = float(km[1])
    info.update(road_times(event, day, info))
    if day>str(date.today()):
        return
    podium, groups = [], {}
    for url in urls:
        if 'result' not in url and 'classification' not in url:
            continue
        doc = page(url,ttl)
        if 'classification' in url:
            label = 'Mountains' if '-kom-' in url else 'Points'
            first = next(ranked(doc),None)
            if first and re.search(r'classification|jersey|points|mountains', first[0],re.I):
                groups[label] = first[1]
            if label=='Mountains':
                climbs = [text(p) for p in doc.xpath('//p|//h3') if re.fullmatch(
                    r'[^.]{1,75} [-–] [\d.]+ kilometre.*? [-–] (?:category [1-4]|HC|hors catégorie)',text(p),re.I)]
                if climbs:
                    info['climbs'] = climbs
            continue
        for heading,rows in ranked(doc):
            if re.search(r'\bGC\b|general classification|overall standings',heading,re.I):
                groups.setdefault('GC',rows)
            elif re.search('young rider|youth',heading,re.I):
                groups.setdefault('Youth',rows)
            elif not podium and 'classification' not in heading.lower():
                podium = rows
    if podium:
        if slug(event) in ('tour-de-france','tour-de-france-femmes'):
            tour_groups(event,day,info,groups)
        result = snapshot(event,day,podium,groups)
        if info.get('stage','').isdigit():
            # Prologues occupy slot 1, so numbered stages then start at slot 2.
            result['stage'] = int(info['stage']) + int(event.get('prologue',False))
        return result


def road_days(event):
    url = index(event)
    ttl = 1800 if event['start']<=str(date.today())<=event['end'] else 86400
    doc = page(url,ttl)
    if event['start']==event['end']:
        yield event['start'], {}, links(doc,r'/(route|results)-.*/$')[:2]
        return
    extra = {}
    if slug(event) in GRAND:
        for section in ('results','kom-classification','points-classification'):
            for row in page(url.replace('-route/',f'-{section}/'),ttl).xpath('//table//tr'):
                for link in links(row,r'/stage-\d+-'):
                    number = re.search(r'/stage-(\d+)-',link)[1]
                    extra.setdefault(number,[]).append(link)
    for day,info,urls in stages(doc,event):
        if info.get('stage','').lower()=='p':
            event['prologue']=True
        more = extra.get(info.get('stage'),[])
        yield day,info,urls+more


def cross_calendar(raw,category):
    doc = html.fromstring(raw)
    if not any(category.title()+' Elite' in text(n) for n in doc.xpath('//h1')):
        raise ValueError('Wrong CX category')
    for li in doc.xpath('//li[@data-race-class]'):
        path = li.xpath('.//a[contains(@class,"middle-ellipsis")]/@href')
        name = li.xpath('.//*[contains(@class,"cx-cal-truncate")]')
        ids = li.xpath('.//@data-race')
        days = li.xpath('.//time/@datetime')
        if not (path and name and ids and days and ids[0].isdigit()):
            continue
        day = date.fromisoformat(days[0]).isoformat()
        key = path[0].strip('/').split('/')[-1]
        yield dict(id=f'cx:{key}:{day}:{category}',name=text(name[0]),discipline='cx',
                   category=category,start=day,end=day,classification=li.get('data-race-class'),
                   source_id=ids[0],source_path=path[0])


def cx_venue(doc, day):
    for raw in doc.xpath('//script[@type="application/ld+json"]/text()'):
        try:
            event = json.loads(raw)
        except ValueError:
            continue
        if not isinstance(event, dict) or event.get('@type') != 'SportsEvent' or event.get('startDate') != day:
            continue
        place = event.get('location')
        if isinstance(place, dict) and place.get('@type') == 'Place' and isinstance(place.get('name'), str):
            return place['name']


def cx_detail(event,info,season):
    day = event['start']
    path = '/race/'+event['source_id']+'/'
    doc = page(urljoin(CX,event['source_path']),1800)
    for row in doc.xpath('//div[contains(@class,"ri_row_sch")]'):
        dates = row.xpath('preceding-sibling::div[@class="ri_date"][1]')
        clock = row.xpath('.//*[contains(@class,"riLocalTime")]//span/text()')
        label = date.fromisoformat(day).strftime('%d %B %Y').lstrip('0')
        if dates and text(dates[0]).endswith(label) and clock and path in row.xpath('.//a/@href'):
            info['start_local'] = clock[0]
            if venue := cx_venue(doc, day):
                info['venue'] = venue
    if day>str(date.today()):
        return
    results = page(urljoin(CX,path),1800)
    podium = []
    for row in results.xpath('//tr[@data-rider]')[:3]:
        rank = row.xpath('./td[contains(@class,"res_position")]')
        name = row.xpath('.//a[@class="rurl"]')
        if name and rank and text(rank[0])==str(len(podium)+1):
            podium.append(f'{text(rank[0])}. {text(name[0])}')
    if len(podium)!=3:
        return
    groups = {}
    if event['classification']=='CDM':
        code = 'ME' if event['category']=='men' else 'WE'
        table = page(CX+f'standings/uci-world-cup/{season}/{code}/',1800)
        completed = [a.get('href') for a in table.xpath('//main//a') if text(a)=='Results']
        # Never copy current standings onto a previous round.
        if completed and completed[-1]==path:
            rows = table.xpath('//*[@class="cx-stnd-row"]')[:3]
            groups['World Cup'] = [' '.join(text(c) for c in r.xpath('./div')[:3]) for r in rows]
    return snapshot(event,day,podium,groups)


def tour_groups(event,day,info,groups):
    """Match the selected stage, since ASO switches its page title before the results."""
    import json
    import unicodedata
    def normalize(s):
        value = re.sub('[^a-z0-9]', '', unicodedata.normalize('NFKD',s.lower()))
        for name,alias in (('barcelone','barcelona'),('tarragone','tarragona'),('geneve','geneva'),('lavoultesurrhone','voultesurrhone'),
                           ('circuitneversmagnycours','magnycours'),('lemarksteinfellering','lemarkstein'),
                           ('lebourgdoisans','bourgdoissans'),('parischampselysees','paris')):
            value=value.replace(name,alias)
        return value
    stage = info['stage']
    origin = 'https://www.letourfemmes.fr' if event['category']=='women' else 'https://www.letour.fr'
    ttl = 1800 if day==str(date.today()) else 30*86400
    doc = page(origin+'/en/rankings/stage-'+stage, ttl)
    selected = doc.xpath('//*[contains(@class,"simple-dropdown__head-inner")]')
    route = doc.xpath('//*[contains(@class,"stage-select__option__route")]')
    if not (selected and route and text(selected[0]).startswith('Stage '+stage+' -') and date.fromisoformat(day).strftime('%m/%d') in text(selected[0])
            and normalize(text(route[0]))==normalize(info['route'])):
        return
    for data in doc.xpath('//@data-ajax-stack'):
        for code,path in json.loads(data).items():
            label = {'ijg':'Youth','ipg':'Points','img':'Mountains','itg':'GC'}.get(code)
            if not label or label in groups or not path.startswith(f'/en/ajax/ranking/{stage}/{code}/'):
                continue
            table = page(origin+path, ttl)
            rows = [[text(c) for c in r.xpath('./td')] for r in table.xpath('//table//tr[td]')[:3]]
            if len(rows)==3 and all(len(r)>=5 and r[0]==str(i) for i,r in enumerate(rows,1)):
                # The women's table adds a movement column before the rider number.
                metrics = [next((c for c in r[4:] if re.match(r"^\d+(?:h | PTS?\b)",c)), '') for r in rows]
                if all(metrics) and not all(c.startswith('0 PT') for c in metrics):
                    groups[label] = [f'{r[0]}. {r[1]} {m}' for r,m in zip(rows,metrics)]


def timetable(doc, day, number):
    """Read the middle speed scenario from a matching ASO local timetable."""
    title = doc.xpath('string(//title)')
    when = date.fromisoformat(day)
    if not title.endswith(day[:4]):
        return {}
    if number is None:
        dates = doc.xpath('//*[contains(@class,"pageHeader__subheading")]')
        if not any(when.strftime('%m/%d/%Y') in text(n) for n in dates):
            return {}
    else:
        if not title.startswith(f'Stage {number} -'):
            return {}
        stamp = when.strftime('%m/%d')
        if not any(stamp in text(n) and f'Stage {number}' in text(n.getparent())
                   for n in doc.xpath('//*[contains(@class,"stageHeader__infos__date")]')):
            return {}
    for table in doc.xpath('//table'):
        if 'Schedules Local Time' not in text(table):
            continue
        times = []
        for row in table.xpath('.//tr'):
            clocks = [text(c).replace('h',':') for c in row.xpath('./td')[4:][-3:]]
            if len(clocks)==3 and all(re.fullmatch(r'(?:[01]?\d|2[0-3]):[0-5]\d',c) for c in clocks):
                times.append(clocks[1])
        if len(times)>=2:
            return dict(start_local=times[0],finish_local=times[-1])
    return {}

def preview_timetable(doc, day, number, url):
    """Read only the schedule fields of the matching Cyclingnews Tour preview."""
    when = date.fromisoformat(day)
    if url not in doc.xpath('//link[@rel="canonical"]/@href'):
        return {}
    for box in doc.xpath('//ul[li]'):
        fields = {}
        for li in box.xpath('./li'):
            key, _, value = text(li).partition(':')
            fields[key] = value.strip()
        if f'Stage {number}' not in fields or fields.get('Date') != f'{when:%B} {when.day}, {when.year}':
            continue
        times = {}
        for field in ('Start', 'Finish'):
            value = fields.get(field+' time','')
            match = re.fullmatch(r'((?:[01]?\d|2[0-3]):[0-5]\d) (?:CET|CEST|local time)',value,re.I)
            if match:
                times[field.lower()+'_local'] = match[1].zfill(5)
        if 'start_local' in times:
            return times
    return {}


def roubaix_roadbook(doc, day, distance):
    """Match the edition and retain individual stretches, including split sectors."""
    details = timetable(doc, day, None)
    if not details or not distance:
        return details
    title = re.fullmatch(r'The race - (.+?) > (.+?) - Paris-Roubaix(?: Femmes)? \d{4}',
                         doc.xpath('string(//title)').strip())
    if not title:
        return details
    stretches = []
    pending = None
    for row in doc.xpath('//table//tr[td]'):
        cells = [text(c) for c in row.xpath('./td')]
        if len(cells)<4:
            continue
        start = re.search(r"Début du secteur pavé (?:de la |de |du |d')?(.+?) \(N° \d+\)", cells[1], re.I)
        finish = re.search(r"Fin du secteur pavé (\d+) m", cells[1])
        if start and cells[0].isdigit():
            if pending or not re.fullmatch(r'\d+(?:\.\d+)?', cells[3]):
                return details
            pending = dict(number=int(cells[0]),name=start[1],km=float(cells[3]))
            clocks = [c.replace('h', ':').zfill(5) for c in cells[4:][-3:]]
            if len(clocks) == 3 and all(re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', c) for c in clocks):
                pending['window_local'] = [min(clocks), max(clocks)]
        elif finish and pending:
            pending['metres'] = int(finish[1])
            if not 0 <= pending['km'] < pending['km']+pending['metres']/1000 <= distance+0.1:
                return details
            stretches.append(pending)
            pending = None
    if stretches and not pending:
        numbers = list(dict.fromkeys(x['number'] for x in stretches))
        if numbers == list(range(numbers[0],0,-1)):
            details.update(departure=title[1],arrival=title[2],cobbles=stretches)
    return details


def road_times(event, day, info):
    if info.get('rest_day'):
        return {}
    key = slug(event)
    past = day < str(date.today())
    ttl = 30*86400 if past else 3600
    if key in ('paris-roubaix','paris-roubaix-femmes'):
        doc = page(f'https://www.{key}.fr/en/stage-1',ttl)
        return roubaix_roadbook(doc,day,info.get('distance_km'))
    number = info.get('stage','')
    if key not in ('tour-de-france','tour-de-france-femmes') or not number.isdigit():
        return {}
    women = event['category']=='women'
    if not past:
        origin = 'https://www.letourfemmes.fr' if women else 'https://www.letour.fr'
        times = timetable(page(origin+'/en/stage-'+number,ttl),day,number)
        if times:
            return times
    section = 'womens-cycling' if women else 'racing'
    url = f'{CN}{section}/{key}-{day[:4]}-stage-{number}-preview/'
    return preview_timetable(page(url,ttl),day,number,url)
