"""Audit the local calendar snapshot and public organizer entry points, no results in output."""
import csv
from functools import lru_cache
import json
from pathlib import Path
import sqlite3
import subprocess
from mvp import ALIASES
from lxml import html
import re

SITES={
 'Omloop Nieuwsblad':'www.omloophetnieuwsblad.be/en',
 'Strade Bianche':'www.strade-bianche.it',
 'Paris-Nice':'www.paris-nice.fr',
 'Tirreno-Adriatico':'www.tirrenoadriatico.it',
 'Milano-Sanremo':'www.milanosanremo.it',
 'Milano-Sanremo Donne':'www.milanosanremo.it',
 'E3 Saxo Classic':'www.e3saxoclassic.be',
 'In Flanders Fields (Gent–Wevelgem)':'www.inflandersfieldsmiddelkerkewevelgem.be/en',
 'Tour of Flanders':'www.rondevanvlaanderen.be',
 'Paris-Roubaix':'www.paris-roubaix.fr',
 'Amstel Gold Race':'www.amstel.nl/amstelgoldrace',
 'Tour of the Alps':'www.tourofthealps.eu',
 'La Flèche Wallonne':'www.la-fleche-wallonne.be',
 'Liège-Bastogne-Liège':'www.liege-bastogne-liege.be',
 'La Vuelta Femenina':'www.lavueltafemenina.es',
 "Giro d'Italia":'www.giroditalia.it',
 "Giro d'Italia Women":'www.giroditaliawomen.it',
 'Tour Auvergne-Rhône-Alpes (Dauphiné)':'www.tour-auvergne-rhone-alpes.fr/en',
 'Tour de Suisse':'www.tourdesuisse.ch',
 'Tour de Suisse Women':'www.tourdesuisse.ch',
 'Tour de France':'www.letour.fr',
 'Tour of Austria':'tourofaustria.com',
 'Tour de France Femmes':'www.letourfemmes.fr',
 'Deutschland Tour':'www.deutschland-tour.com',
 'Vuelta a España':'www.lavuelta.es',
 'Road Worlds · TT':'www.uci.org',
 'Road Worlds · Road Race':'www.uci.org',
 'Il Lombardia':'www.ilombardia.it'
}
WOMEN={'Paris-Roubaix':'www.paris-roubaix-femmes.fr','La Flèche Wallonne':'www.la-fleche-wallonne-femmes.be',
       'Liège-Bastogne-Liège':'www.liege-bastogne-liege-femmes.be'}


@lru_cache
def probe(url):
    p=subprocess.run(['curl','-q','-s','--proto','=https','--max-time','12','-L','--max-redirs','3',
                      '--max-filesize','6000000','-A','FlammeRouge/0.1 (https://github.com/nikokoren/tdf)',
                      '-w','%{http_code}',url],capture_output=True)
    if p.returncode:
        return 'unavailable',''
    code=p.stdout[-3:].decode()
    if code!='200':
        return code,''
    doc=html.fromstring(p.stdout[:-3])
    paths=' '.join(doc.xpath('//a/@href'))
    kinds={'route':r'route|parcours|percorso|etappe|stage-|strecke',
           'results':r'result|ranking|classifica|classement|uitslag|ergebnis',
           'riders':r'rider|startlist|coureur|partenti|deelnemer|fahrer',
           'GPX':r'\.gpx'}
    return code,' '.join(k for k,v in kinds.items() if re.search(v,paths,re.I))


def audit():
    db=sqlite3.connect(':memory:')
    db.executescript(Path('schema.sql').read_text()+Path('.race-cache/mvp/feed.sql').read_text())
    rows=[(d,r) for d,events in db.execute('SELECT day,races FROM agenda') for r in json.loads(events)
          if r['discipline']=='road' and not r.get('rest_day') and not r.get('cancelled')]
    with open('planning/mvp-2026.csv',encoding='utf8') as f:
        events=list(csv.DictReader(f))
    with open('planning/road-coverage.csv','w',encoding='utf8',newline='') as out:
        w=csv.writer(out,lineterminator='\n')
        w.writerow(['Race','Category','Edition','Days','Starts','Finish times','Profiles','Sector windows','Results','Organizer candidate','HTTP','Link hints'])
        for e in events:
            if e['discipline']!='road':
                continue
            race,cat,key=e['race'],e['category'],e['wikidata_edition']
            matches=[(d,r) for d,r in rows if r['name']==ALIASES.get(key,race) and r['category']==cat and e['first_day']<=d<=e['last_day']]
            assert matches,race
            url='https://'+(WOMEN.get(race,SITES[race]) if cat=='women' else SITES[race])
            w.writerow([race,cat,key,len(matches),*[sum(bool(r.get(k)) for _,r in matches) for k in ('start_utc','finish_utc','elevation_m')],
                        sum(bool(s.get('window_utc')) for _,r in matches for s in r.get('cobbles',[])),
                        sum(bool(db.execute('SELECT 1 FROM results WHERE race=? AND day=?',(r['id'],d)).fetchone()) for d,r in matches),
                        url,*probe(url)])
            out.flush()


if __name__=='__main__':
    audit()
