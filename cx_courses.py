"""Rebuild dated, rider-free course facts from the World Cup timing archive."""
from datetime import datetime
import json
from pathlib import Path
import re
import subprocess
import sys

from cx_history import parse_report
from previews import VENUES
from world_cup import BASE, ELITE, results, norm, top, fetch, text


def facts(raw, day, category):
    pdf=subprocess.run(['pdftotext','-layout','-','-'],input=raw,check=True,
                       capture_output=True,timeout=12).stdout.decode()
    head=' '.join(pdf.splitlines()[:5])
    stamp=day.strftime('%a %d %b %Y').upper()
    if not ((stamp in head or stamp.replace(' 0',' ') in head) and
            re.search(r'\b'+ELITE[category]+r'\b',head) and 'Individual Results' in head):
        raise ValueError('wrong report')
    rows=parse_report(pdf)
    (laps,km,total), = re.findall(r'\b(\d+)x([\d.]+)km +([\d.]+)km',pdf)
    weather,temp=re.findall(r'Finished +Lapped +DNF +DSQ +DNS[^\n]*\n +(?:\d+ +){5}(.+?) +(-?\d+)°c',pdf)[0]
    return dict(lap_km=float(km),laps=int(laps),distance_km=float(total),
                starters=len(rows),weather=weather,temp_c=int(temp))


def build():
    data={}
    venues={norm(v):v for v in VENUES if v!='Oostende'}
    for block in results().xpath('//div[contains(@class,"accordion--uitslagen |")]'):
        day=datetime.strptime(text(block.xpath('.//p[@class="accordion--uitslagen-date"]')[0]),'%d/%m/%y')
        venue=venues.get(norm(text(block.xpath('.//p[@class="accordion--uitslagen-location"]')[0])))
        if not venue or day.year<2024 or day.year==2024 and venue!='Besançon':
            continue
        for cat in ELITE:
            try:
                url,=top(block,cat)[1].xpath('./a/@href')
                if not url.startswith(BASE+'/storage/rankings/file_results/'):
                    continue
                fact=facts(fetch(url),day,cat)
                data.setdefault(venue,{}).setdefault(day.date().isoformat(),{})[cat]=dict(fact,url=url)
            except Exception as error:
                print(venue,day.date(),cat,type(error).__name__,file=sys.stderr)
    return data


if __name__=='__main__':
    print(json.dumps(build(),ensure_ascii=False,indent=2))
