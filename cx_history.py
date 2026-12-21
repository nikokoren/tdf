"""Private, local starter archive from dated elite result sheets. Never log names."""
import re
import sqlite3
import subprocess
from datetime import date
from pathlib import Path
from ingest import schedule
from race_sources import fetch, text
from world_cup import BASE, ELITE, results, norm, top


def sheet(raw, day, category):
    pdf = subprocess.run(['pdftotext','-layout','-','-'], input=raw,
                         capture_output=True, timeout=10, check=True).stdout.decode()
    head = ' '.join(pdf.splitlines()[:5])
    stamp = date.fromisoformat(day).strftime('%a %d %b %Y').upper()
    if not (stamp in head or stamp.replace(' 0',' ') in head) or not re.search(
            r'\b'+ELITE[category]+r'\b',head) or 'Individual Results' not in head:
        raise ValueError('wrong edition')
    return parse_report(pdf)


def parse_report(pdf):
    total, = re.findall(r'Entries / Nations[^\n]*\n +(\d+)',pdf)
    summary, = re.findall(r'Finished +Lapped +DNF +DSQ +DNS[^\n]*\n +(.+)',pdf)
    finished,lapped,dnf,dsq,dns=map(int,summary.split()[:5])
    rows=[]
    bibs=set()
    for pos,bib,name,nation,year,tail in re.findall(
            r'^ *(?:(\d+)\. +)?(\d+) +(?:\* +)?(.+?) +([A-Z]{3}) +(\d{4}) +(.*)$',pdf,re.M):
        rank=int(pos) if pos else tail.strip()
        if bib in bibs or (not pos and rank not in ('DNS','DSQ','DNF')):
            raise ValueError('invalid result row')
        bibs.add(bib)
        if rank!='DNS':
            rows.append((rank,name.strip(),nation,year))
    ranks=[r[0] for r in rows]
    if (len(bibs)!=int(total) or len(rows)+dns!=int(total) or
        ranks.count('DNF')!=dnf or ranks.count('DSQ')!=dsq or
        [r for r in ranks if isinstance(r,int)]!=list(range(1,finished+lapped+1)) or finished+lapped<3):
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
    db.execute('''CREATE TABLE IF NOT EXISTS starts(day,venue,category,position,rider,nation,birth_year,
              PRIMARY KEY(day,venue,category,rider,nation,birth_year))''')
    for event in schedule().values():
        day,category = event['first_day'],event['category']
        if event['group']!='CX World Cup' or day>date.today().isoformat():
            continue
        venue=event['race'].split(' · ')[1]
        if db.execute('SELECT count(*) FROM starts WHERE day=? AND venue=? AND category=?',
                      (day,venue,category)).fetchone()[0]>0:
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
                db.executemany('INSERT INTO starts VALUES(?,?,?,?,?,?,?)',
                               [(day,venue,category,*row) for row in rows])
            print(venue,category,len(rows),flush=True)
        except Exception as error:
            print(venue,category,'skipped',str(error) if isinstance(error,ValueError) else type(error).__name__,flush=True)


if __name__=='__main__':
    cache=Path('.race-cache')
    cache.mkdir(exist_ok=True)
    with sqlite3.connect(cache/'cx-history.sqlite') as archive:
        backfill(archive)
        print('Recorded starts', archive.execute('SELECT COUNT(*) FROM starts').fetchone()[0])
