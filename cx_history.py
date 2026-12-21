"""Private, local top-20 archive from dated elite result sheets. Never log names."""
import re
import sqlite3
import subprocess
from datetime import date
from pathlib import Path
from ingest import schedule
from race_sources import fetch, text
from world_cup import BASE, ELITE, results, norm, top


def sheet(raw, day, category):
    pdf = subprocess.run(['pdftotext','-layout','-f','1','-l','1','-','-'], input=raw,
                         capture_output=True, timeout=10, check=True).stdout.decode()
    head = ' '.join(pdf.splitlines()[:5])
    stamp = date.fromisoformat(day).strftime('%a %d %b %Y').upper()
    if not (stamp in head or stamp.replace(' 0',' ') in head) or not re.search(
            r'\b'+ELITE[category]+r'\b',head) or 'Individual Results' not in head:
        raise ValueError('wrong edition')
    rows = []
    for pos,name,nation,year in re.findall(r'^ *(\d+)\. +\d+ +(.+?) +([A-Z]{3}) +(\d{4}) +',pdf,re.M):
        if int(pos)!=len(rows)+1:
            break
        rows.append((int(pos),name.strip(),nation,year))
        if len(rows)==20:
            break
    if len(rows)!=20:
        raise ValueError('partial sheet')
    return rows


def confirm_podium(rows,podium,box):
    countries=[re.search(r'\(([A-Za-z]{3})\)$',text(p))[1].upper()
               for p in box.xpath('./ol/li/p[1]')]
    for (rider,_),nation,row in zip(podium,countries,rows[:3],strict=True):
        parts=[norm(n) for n in rider.split()]
        # A document can omit middle names. Require an unambiguous exact
        # first and last token in that nation at the published position.
        candidates=[r for r in rows if r[2]==nation and
                    {parts[0],parts[-1]} <= {norm(n) for n in r[1].split()}]
        if len(parts)<2 or candidates!=[row]:
            raise ValueError('unmatched podium')


def backfill(db):
    db.execute('''CREATE TABLE IF NOT EXISTS finishes(day,venue,category,position,rider,nation,birth_year,
              PRIMARY KEY(day,venue,category,position))''')
    for event in schedule().values():
        day,category = event['first_day'],event['category']
        if event['group']!='CX World Cup' or day>date.today().isoformat():
            continue
        venue=event['race'].split(' · ')[1]
        if db.execute('SELECT count(*) FROM finishes WHERE day=? AND venue=? AND category=?',
                      (day,venue,category)).fetchone()[0]==20:
            continue
        try:
            block, = [b for b in results().xpath('//div[contains(@class,"accordion--uitslagen |")]')
                      if b.xpath('.//p[@class="accordion--uitslagen-date"]/text()')==[date.fromisoformat(day).strftime('%d/%m/%y')]
                      and norm(text(b.xpath('.//p[@class="accordion--uitslagen-location"]')[0]))==norm(venue)]
            podium,box=top(block,category)
            url,=box.xpath('./a/@href')
            if not re.fullmatch(re.escape(BASE)+r'/storage/rankings/file_results/\d+/\d+\.pdf(?:\?t=\d+)?',url):
                raise ValueError('document')
            rows=sheet(fetch(url),day,category)
            confirm_podium(rows,podium,box)
            with db:
                db.executemany('INSERT INTO finishes VALUES(?,?,?,?,?,?,?)',
                               [(day,venue,category,*row) for row in rows])
            print(venue,category,len(rows),flush=True)
        except Exception as error:
            print(venue,category,'skipped',str(error) if isinstance(error,ValueError) else type(error).__name__,flush=True)


if __name__=='__main__':
    cache=Path('.race-cache')
    cache.mkdir(exist_ok=True)
    with sqlite3.connect(cache/'cx-history.sqlite') as archive:
        backfill(archive)
        print('Recorded finishes', archive.execute('SELECT COUNT(*) FROM finishes').fetchone()[0])
