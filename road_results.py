"""Generate dated stage mappings from checked Wikidata editions and verify road results."""
import csv
import json
from pathlib import Path
import wikidata as wd
from mvp import days_for, classification, ALIASES, CANCELLED

INDEX=Path('planning/road-days.json')


def build_index(client):
    with open('planning/mvp-2026.csv',encoding='utf8') as f:
        editions=[r for r in csv.DictReader(f) if r['discipline']=='road']
    records=client.load(r['wikidata_edition'] for r in editions)
    children=client.load(wd.value(s)['id'] for e in records.values() for s in wd.statements(e,'P527'))
    records.update(children)
    days={}
    for entry in editions:
        key=entry['wikidata_edition']
        for slot,(day,stage,entity) in enumerate(days_for(entry,records),1):
            if (entity['id'],day) in CANCELLED:
                continue
            days.setdefault(day,[]).append(dict(source=entity['id'],edition=key,
                name=ALIASES.get(key,entry['race']),category=entry['category'],stage=stage,
                slot=slot,final=day==entry['last_day']))
    return days


def following(client,key,day):
    """The next edition of a race. New editions are linked on Wikidata during the winter."""
    last=client.load([key])[key]
    linked={wd.value(s)['id'] for s in wd.statements(last,'P156')} or set(client.search('haswbstatement:P155='+key))
    linked.discard(key)
    hits=[]
    for e in client.load(linked).values() if linked else []:
        series=[wd.unique(x,'P3450') for x in (last,e)]
        try:
            if wd.day(e)==day and not (all(series) and series[0]['id']!=series[1]['id']):
                hits.append(e['id'])
        except ValueError:
            continue
    return hits[0] if len(hits)==1 else None


def collect(job,client=None):
    if client is None:
        client=wd.Client('.race-cache/road')
    entry,=[r for r in json.loads(INDEX.read_text())[job['day']] if r['source']==job['source']
            and r['category']==job['category'] and r['slot']==job['slot']]
    key=entry['source']
    edition=entry['edition']
    if key.startswith('after:'):
        key=edition=following(client,key.removeprefix('after:'),job['day'])
        if not key:
            print(job['day'],job['category'],'edition not linked yet')
            return None
    records=client.load([key,edition])
    e=records[key]
    if wd.day(e)!=job['day']:
        raise ValueError('race day changed')
    if key!=edition and key not in [wd.value(s)['id'] for s in wd.statements(records[edition],'P527')]:
        raise ValueError('stage changed')
    rows=classification(e,records[edition],wd.names(client,records.values()),entry['final'])
    if not rows:
        return None
    return dict(job,groups=rows)


if __name__=='__main__':
    client=wd.Client('.race-cache/mvp',offline=True)
    index=build_index(client)
    INDEX.write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(index[k],ensure_ascii=False) for k in sorted(index))+'\n}\n')
    found=0
    for day,entries in index.items():
        for entry in entries:
            if collect(dict(entry,day=day),client):
                found+=1
    print('Road podiums verified',found,'of',sum(map(len,index.values())))
