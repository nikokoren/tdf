"""Bundle a portable, offline studio from the current local snapshot."""
from pathlib import Path
import base64,hashlib,json,sys
from datetime import date,timedelta
here=Path(__file__).resolve().parent
root=here.parent
sys.path.insert(0,str(root))
from cycling import daily

events=json.loads((root/'calendar.json').read_text())
results={(r['race'],r['day']):r for r in json.loads((root/'results.local.json').read_text())}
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
template=(here/'studio.html').read_text()
for key,value in [('DISPLAYS',(here/'standings.js').read_text().replace('export function','function')+(here/'displays.js').read_text()),('BARLOW',base64.b64encode((here/'barlow.ttf').read_bytes()).decode()),('FONT',base64.b64encode((here/'display.ttf').read_bytes()).decode()),('LICENSE',(here/'OFL.txt').read_text()+(here/'Barlow-OFL.txt').read_text()),('DATA',json.dumps(days,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')),('QR',(root/'node_modules/qrcode-generator/dist/qrcode.js').read_text())]:
    template=template.replace('%%'+key+'%%',value)
(root/'Breakaway.html').write_text(template)
