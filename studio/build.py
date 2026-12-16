"""Bundle a portable, offline studio from the current local snapshot."""
from pathlib import Path
import argparse,hashlib,json,sys
from bundle import bundle
from datetime import date,timedelta
here=Path(__file__).resolve().parent
root=here.parent
sys.path.insert(0,str(root))
from cycling import daily

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--mvp',action='store_true',help='Use the isolated MVP calendar with fictional results')
parser.add_argument('--demo',action='store_true',help='Use fictional results only')
args=parser.parse_args()
if args.mvp and not args.demo:
    parser.error('--mvp requires --demo to keep the private results out of the studio')
source=root/'.race-cache/mvp' if args.mvp else root
events=json.loads((source/'calendar.json').read_text())
results={} if args.demo else {(r['race'],r['day']):r for r in json.loads((root/'results.local.json').read_text())}
days={}
# Keep preferences stable across calendar refreshes without embedding provider IDs.
ids={e['id']:int(hashlib.sha256(e['id'].encode()).hexdigest()[:12],16) for e in events}
assert len(set(ids.values()))==len(ids)
day=min(date.fromisoformat(e['start']) for e in events)
end=max(date.fromisoformat(e['end']) for e in events)
while day<=end:
    rows=daily(events,str(day))['races']
    for row in rows:
        key=row['id']
        result=results.get((key,str(day)))
        row['id']=ids[key]
        if result:
            row['result']=result['standings']
    days[str(day)]=sorted(rows,key=lambda r: (not r.get('elevation_m'),not r.get('start_local'),not r.get('stage')))
    day+=timedelta(days=1)
demo=''
if args.demo:
    demo=(here/'fictional.js').read_text()+"""
for(const d of days)for(const r of data[d]){
 if(!r.cancelled&&!r.rest_day&&(r.stage||r.start===r.end))r.result=fictional(d,r)
}
document.querySelector('header .path').textContent='Studio · Fictional results'
"""
bundle('studio.html',root/('Flamme-Rouge-mvp.html' if args.mvp else 'Flamme-Rouge-demo.html' if args.demo else 'Flamme-Rouge.html'),days,
       DEMO=demo,MVP=json.dumps(args.mvp),STORE='mvp' if args.mvp else 'demo' if args.demo else 'main')
