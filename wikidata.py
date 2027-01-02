"""Small, rate-limited Wikidata client and cycling statement readers."""
import json
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import urlencode

TABLES = {'Podium':'P2417', 'GC':'P2321', 'Points':'P3494', 'Mountains':'P4320', 'Youth':'P4323'}


class Client:
    def __init__(self, directory, offline=False):
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True)
        self.offline = offline
        self.last = 0

    def load(self, ids, prop='claims'):
        ids = sorted(set(ids))
        if not all(re.fullmatch(r'Q[1-9]\d*', key) for key in ids):
            raise ValueError('Invalid Wikidata ID')
        paths = {k:self.directory/f'{prop}-{k}.json' for k in ids}
        missing = [k for k,p in paths.items() if not p.exists() or
                   (not self.offline and time.time()-p.stat().st_mtime > (86400 if prop=='labels' else 1800))]
        if missing and self.offline:
            raise ValueError(f'Offline cache missing {len(missing)} {prop} records')
        for start in range(0,len(missing),45):
            batch = missing[start:start+45]
            query = urlencode(dict(action='wbgetentities', ids='|'.join(batch), format='json',
                                   props=prop, languages='en|fr|de|it|es|nl', languagefallback=1))
            time.sleep(max(0, self.last+3-time.monotonic()))
            response = subprocess.check_output(['curl','-fsS','--max-time','60','--retry','2',
                '-A','FlammeRouge/0.1 (https://github.com/nikokoren/tdf; private cycling calendar)',
                'https://www.wikidata.org/w/api.php?'+query])
            self.last = time.monotonic()
            data = json.loads(response)
            for k in batch:
                entity = data['entities'][k]
                if entity.get('id')!=k or prop not in entity:
                    raise ValueError(f'Unexpected Wikidata {prop} record for {k}')
                tmp = paths[k].with_suffix('.tmp')
                tmp.write_text(json.dumps(entity,ensure_ascii=False))
                tmp.replace(paths[k])
        return {k:json.loads(p.read_text()) for k,p in paths.items()}


    def search(self, query):
        """Item numbers matching a Wikidata search such as haswbstatement:P155=Q1."""
        if self.offline:
            return []
        params = urlencode(dict(action='query', list='search', srsearch=query, srlimit=10, srprop='', format='json'))
        time.sleep(max(0, self.last+3-time.monotonic()))
        response = subprocess.check_output(['curl','-fsS','--max-time','60','--retry','2',
            '-A','FlammeRouge/0.1 (https://github.com/nikokoren/tdf; private cycling calendar)',
            'https://www.wikidata.org/w/api.php?'+params])
        self.last = time.monotonic()
        return [hit['title'] for hit in json.loads(response)['query']['search']]


def statements(entity, prop):
    return [s for s in entity.get('claims',{}).get(prop,[]) if
            s.get('rank')!='deprecated' and 'datavalue' in s['mainsnak']]


def value(statement):
    return statement['mainsnak']['datavalue']['value']


def unique(entity, prop):
    rows = statements(entity,prop)
    choices = [r for r in rows if r.get('rank')=='preferred'] or rows
    if choices and all(value(s)==value(choices[0]) for s in choices):
        return value(choices[0])


def day(entity, prop='P585'):
    stamp = unique(entity,prop)
    if not stamp or stamp['precision']<11:
        raise ValueError(f"Missing exact date for {entity['id']}")
    return stamp['time'][1:11]


def amount(v, unit):
    if v and v.get('unit','').split('/')[-1]==unit:
        return float(v['amount'])


def qualifier(row,prop):
    values = row.get('qualifiers',{}).get(prop,[])
    if len(values)==1:
        return values[0].get('datavalue',{}).get('value')


def ranked(entity,prop,limit=3):
    ranks = {}
    for row in statements(entity,prop):
        pos = amount(qualifier(row,'P1352'),'1')
        if pos in range(1,limit+1):
            if pos in ranks:
                return []  # Ambiguous tie, never infer an order from statement position.
            ranks[pos]=row
    result=[]
    for n in range(1,limit+1):
        if n not in ranks:
            break
        result.append(ranks[n])
    if len(set(value(r)['id'] for r in result))!=len(result):
        return []
    return result


def metric(row):
    points=amount(qualifier(row,'P1358'),'1')
    if points is not None:
        return f'{points:g}'
    for key in ('P2911','P2781'):
        seconds=amount(qualifier(row,key),'Q11574')
        if seconds is not None and seconds>=0:
            minutes,s=divmod(int(seconds),60)
            h,m=divmod(minutes,60)
            return ('+' if key=='P2911' else '')+(f'{h}:{m:02}:{s:02}' if h else f'{m}:{s:02}')
    return ''


def names(client, records):
    ids=set()
    for e in records:
        for key in ('P1427','P1444'):
            place=unique(e,key)
            if place:
                ids.add(place['id'])
        for key in TABLES.values():
            ids.update(value(r)['id'] for r in ranked(e,key,5 if key=='P2321' else 3))
    result={}
    for k,item in client.load(ids,'labels').items():
        labels=item['labels']
        name=next((labels[lang]['value'] for lang in ('en','fr','de','it','es','nl') if lang in labels),None)
        if name:
            result[k]=' '.join(name.split())
    return result
