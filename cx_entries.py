"""Read published elite entry sheets. Do not equate an entry with a race start."""
from datetime import date
import re
import sqlite3
import subprocess
from functools import lru_cache

from cx_history import backfill
from ingest import schedule
from race_sources import fetch, page, text
from world_cup import BASE, ELITE, norm

ROOT = 'https://cyclocross24.com'


def official_url(url):
    return re.fullmatch(re.escape(BASE)+r'/storage/programs/file_participants/(\d+)/\1\.pdf(?:\?t=\d+)?',url)


def entry_url(doc, source, category, day):
    code = {'women':'we','men':'me'}[category]
    season = int(day[:4]) - int(day[5:7]<'07')
    pattern = re.escape(ROOT)+rf'/files/pdf/startlist/{season}-{season+1}/[a-z0-9_-]+[-_]{code}(?:[-_](?:v\d+|\d{{4}}|startlist))?\.pdf'
    urls = {a.get('href') for row in doc.xpath('//div[contains(@class,"ri_row_sch")]')
            if f'/race/{source}/' in row.xpath('.//a/@href') and ELITE[category] in text(row)
            for a in row.xpath('.//a[@href]') if re.fullmatch(pattern, a.get('href')) or official_url(a.get('href'))}
    if len(urls)==1:
        return urls.pop()


def entries(raw, day, category, clock):
    pdf = subprocess.run(['pdftotext','-layout','-','-'],input=raw,timeout=12,check=True,
                         capture_output=True).stdout.decode()
    return parse_sheet(pdf, day, category, clock)


def parse_sheet(pdf, day, category, clock):
    head = ' '.join(pdf.splitlines()[:5])
    stamp = date.fromisoformat(day).strftime('%a %d %b %Y').upper()
    if not ((stamp in head or stamp.replace(' 0',' ') in head) and
            re.search(r'\b'+ELITE[category]+r'\b',head) and ('Start List' in head or 'Entries' in head) and
            'start time: '+clock in head.lower() and 'provided by ChronoRace' in pdf):
        raise ValueError('wrong entry sheet')
    total, = re.findall(r'Entries / Nations:\s*(\d+)',pdf)
    rows = []
    substitutes = set()
    for part in pdf.split('\f'):
        if not part.strip():
            continue
        header, = [line for line in part.splitlines() if line.count('Nr')==2 and 'YOB' in line]
        split = header.rindex('Nr')-4
        for column in (slice(None,split),slice(split,None)):
            pending = None
            for line in part.splitlines():
                cell = line[column]
                nation = re.search(r'\b([A-Z]{3}) +(19\d\d|20\d\d)\b',cell)
                label = cell[:nation.start()] if nation else cell
                bib = re.match(r'^ *[A-Za-z-]{0,4} *(\d{1,3}) +(?:\* +)?(.+?) *$',label)
                if bib:
                    pending = bib.groups()
                    if label.strip().startswith(('S-', 'S ')):
                        substitutes.add(pending[0])
                if pending and nation:
                    rows.append((*pending,*nation.groups()))
                    pending = None
    if not 3<=len(rows)==len({r[0] for r in rows})==int(total)<=200:
        raise ValueError('incomplete entry sheet')
    return ('start' if 'Start List' in head else 'entry'),[(name.strip(),nation,year) for bib,name,nation,year in rows if bib not in substitutes]


def shortlist(roster, db, day, category):
    days = sorted(e['first_day'] for e in schedule().values() if e['group']=='CX World Cup'
                  and e['category']==category and e['first_day']<day)
    if not days:
        return
    history = []
    for prior in days:
        rows=db.execute('SELECT rider,nation,birth_year,position FROM starts WHERE day=? AND category=?',
                        (prior,category)).fetchall()
        if not rows:
            return
        history.append(rows)
    def key(name,nation,year):
        return norm(name),nation,str(year)
    keys=[key(*row) for row in roster]
    candidates=[]
    for row,k in zip(roster,keys):
        if keys.count(k)!=1 or not 2<=len(row[0])<=100 or not all(
                c.isalpha() or c in " .’'‐–-" for c in row[0]):
            continue
        hits=[[p for name,nat,y,p in rows if key(name,nat,y)==k] for rows in history]
        if any(len(h)>1 for h in hits):
            continue
        places=[h[0] for h in hits if h][-5:]
        if any(isinstance(p,int) for p in places):
            candidates.append(dict(name=row[0],places=[0]*(min(len(days),5)-len(places))+places))
    def ranked(c):
        ranks=[p if isinstance(p,int) and p else 201 for p in reversed(c['places'])]
        return min(ranks), ranks
    candidates.sort(key=ranked)
    if candidates and len(roster)>=3:
        return dict(count=len(roster),individual=True,days=days,riders=candidates[:3])


@lru_cache
def archive():
    db=sqlite3.connect(':memory:')
    backfill(db)
    return db


@lru_cache
def meeting(slug):
    return page(ROOT+'/race/'+slug+'/')


def field(slug,source,day,category,clock,programme):
    # The organiser sometimes links the participant PDF next to the start.
    links=set()
    for title in programme.xpath('//p[@class="next-race-programma-title"]'):
        if text(title)==ELITE[category]:
            links.update(h for h in title.getparent().xpath('.//a/@href') if official_url(h))
    url=links.pop() if len(links)==1 else entry_url(meeting(slug),source,category,day)
    if url:
        kind,roster=entries(fetch(url),day,category,clock)
        result=shortlist(roster,archive(),day,category)
        if result:
            return dict(result,kind=kind)
