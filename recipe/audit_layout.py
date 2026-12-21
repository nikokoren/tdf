"""Measure Full against revision 1. Run node recipe/render.js first. No rider data in output."""
from pathlib import Path
import json
import shutil
import subprocess
from playwright.sync_api import sync_playwright

root = Path('.race-cache/recipe')
assets = Path('.race-cache/framework')
panels = dict(OG='og screen--md screen--1bit', Gray='og screen--md screen--2bit',
              Colour='og screen--md screen--color-full', X='v2 screen--lg screen--4bit')
# Each check uses the standard's unit, inclusive lower and upper limits.
checks = {
    'inset':('.fr-page','leftPad',2,3),
    'solo header':('.fr-card:not(.fr-small) .fr-head','h',17,23),
    'strip':('.fr-strip','h',7,10),
    'pair header':('.fr-small:not(.fr-start) .fr-head','h',10,15),
    'divider':('.fr-divider','h',0,5),
    'focus header':('.fr-fixed','h',22,28),
    'topic strip':('.fr-tabs','h',9,13),
    'page indicator':('.fr-dots .fr-on','w',3,5),
    'solo title':('.fr-card:not(.fr-small) .fr-head .fr-title','em',32,48),
    'compact title':('.fr-small .fr-head .fr-title','em',24,36),
    'solo clock':('.fr-card:not(.fr-small) .fr-clock [data-day]','em',32,48),
    'clock slot':('.fr-card:not(.fr-small) .fr-clock','w',16,22),
    'compact clock':('.fr-small:not(.fr-start) .fr-clock [data-day]','em',24,36),
    'status':('.fr-status:not(.fr-wait)','em',22,32),
    'waiting':('.fr-wait','em',20,22),
    'identity tag':('.fr-tag,.fr-number','em',20,30),
    'countdown':('.fr-count','em',56,80),
    'schedule clock':('.fr-times .fr-clock [data-day],.fr-start .fr-clock [data-day]','em',64,100),
    'CX venue':('.fr-fixed .fr-title','em',50,62),
    'CX date':('.fr-fixed .fr-sub','em',18,26),
    'section label':('.fr-banner,.fr-ribbon','em',18,26),
    'standalone podium':('.fr-card:not(.fr-small) .fr-solo .fr-rank','em',24,36),
    'ranked name':('.fr-card:not(.fr-small) .fr-columns:not(.fr-solo) .fr-rank,.fr-small .fr-rank,.fr-person','em',20,32),
    'caption':('.fr-head small,.fr-qr>span,.fr-rank .fr-gap','em',16,22),
    'QR minimum':('.fr-qr img','h',16,100),
    'QR maximum':('.fr-qr img','w',0,22),
}
# Browser geometry includes transforms. Font sizes are computed before screen scaling.
measure = """checks=>{
 const board=document.querySelector('.fr-board'), box=board.getBoundingClientRect()
 const rows=[]
 function add(role,val,lo,hi){
   const value=Math.round(val*10)/10
   rows.push({role,value,lo,hi,ok:value>=lo&&value<=hi})
 }
 for(const [role,[selector,unit,lo,hi]] of Object.entries(checks)){
   for(const n of board.querySelectorAll(selector)){
     const r=n.getBoundingClientRect(),s=getComputedStyle(n)
     if(!r.width||!r.height||unit==='em'&&!n.textContent.trim())continue
     const val={em:parseFloat(s.fontSize)*480/board.offsetHeight,
       leftPad:parseFloat(s.paddingLeft)*100/board.offsetWidth,
       h:r.height*100/box.height,w:r.width*100/box.width}
     add(role,val[unit],lo,hi)
   }
 }
 const cards=Array.from(board.querySelectorAll('.fr-card'))
 if(cards.length===2){
   const [a,b]=cards.map(c=>c.getBoundingClientRect().height)
   const pin=cards[0].matches('.fr-lead')
   add(pin?'priority split':'equal split',100*a/(a+b),pin?60:47.5,pin?65:52.5)
 }
 for(const n of board.querySelectorAll('.fr-title,.fr-status,.fr-clock,.fr-number,.fr-banner,.fr-tag')){
   if(n.clientWidth&&n.clientHeight&&n.textContent.trim())
     add('horizontal excess',Math.max(0,n.scrollWidth-n.clientWidth),0,1)
 }
 for(const head of board.querySelectorAll('.fr-head')){
   const h=head.getBoundingClientRect()
   for(const n of head.querySelectorAll('.fr-title,.fr-sub,.fr-clock,.fr-tag,.fr-facts')){
     const r=n.getBoundingClientRect()
     if(!r.height||!n.textContent.trim())continue
     add('header overlap',Math.max(0,h.top-r.top,r.bottom-h.bottom)*board.offsetHeight/box.height,0,1)
     if(n.classList.contains('fr-sub'))add('context overflow',Math.max(0,n.scrollWidth-n.clientWidth),0,1)
   }
 }
 for(const n of board.querySelectorAll('.fr-qr img,.fr-qr span,.fr-qr b')){
   const card=n.closest('.fr-card').getBoundingClientRect(),r=n.getBoundingClientRect()
   add('action overlap',Math.max(0,card.top-r.top,r.bottom-card.bottom)*board.offsetHeight/box.height,0,1)
 }
 return rows
}"""


def synthetic():
    event=dict(name='Northern Highlands Invitational',category='women',discipline='road',
               stage=8,header=dict(badge='Stage 8',title='Northern Highlands Invitational',
               route='Saint-Martin-de-la-Montagne → Col de la Grande Traversée',context='',facts=''),
               status='scheduled',start_local='08:30',start_day='2027-01-10',start_utc='2027-01-10T07:30Z')
    other=dict(name='Winter Cross',category='men',discipline='cx',classification='C1',
               header=dict(title='Winter Cross',badge='',context='CX'),status='scheduled')
    cases={'long-route':[event], 'mixed-unknown':[event,other],
           'long-cancelled':[dict(event,status='cancelled')], 'empty':[]}
    cases={key:dict(races=races,total=len(races)) for key,races in cases.items()}
    for panel in ['times','weather','course','season','points-women','form-women']:
        riders=[dict(name='Sample Athlete '+str(i),points=126-i,gap=i,places=[0,5,'DNF',3,2]) for i in range(3)]
        field=[dict(other,category=c,name='UCI World Cup Pine Valley',classification='CDM',
                    start_day='2027-01-11',start_local=t,start_utc='2027-01-11T'+t+'Z',
                    cup_round=6,cup_total=12,features=['Sand','Short climb'],
                    weather=dict(temp_c=4,rain_pct=30,wind_kmh=19,prior_48h_mm=2)) for c,t in
               [('women','12:00'),('men','14:00')]]
        cases[panel]=dict(races=[],total=0,upcoming=dict(day='2027-01-11',days=1,races=field),
            cx_slide=dict(panel=panel,total=6,position=1),
            cup=dict(dates=[],tables=[dict(category='women',leaders=riders,round=5,as_of='2027-01-08')],
                     forms=[dict(category='women',individual=True,riders=riders,count=34,kind='entry')]))
    cases['road-countdown']=dict(races=[],total=0,upcoming=dict(day='2027-01-11',days=1,races=[event]))
    script="""import {Liquid} from 'liquidjs'
import {readFileSync as read} from 'node:fs'
const engine=new Liquid(), template=engine.parse(read('recipe/full.liquid','utf8'))
const out={}
for(const [key,data] of Object.entries(JSON.parse(read(0,'utf8'))))
 out[key]=engine.renderSync(template,{date:'2027-01-10',...data,page:1,pages:1})
console.log(JSON.stringify(out))"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',script],
                                              input=json.dumps(cases),text=True))


def audit():
    names=['route','timed-route','finish','tour','stage20','protected','after','rest',
           'morning-pair','pair','timed-stage','three','busy','cx','single','antwerp','today']
    cases={key:(root/(key+'.html')).read_text() for key in names}
    cases.update(synthetic())
    assert (assets/'plugins.css').exists()
    def serve(route):
        path=assets/route.request.url.split('/')[-1]
        if path.is_file():
            route.fulfill(path=path)
        else:
            route.abort()
    rows=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        p=browser.new_page(java_script_enabled=False)
        p.route('**/*',serve)
        for panel,classes in panels.items():
            for case,markup in cases.items():
                p.set_content(f'<!doctype html><link rel="stylesheet" href="https://trmnl.com/plugins.css">'
                              f'<body class="trmnl"><div class="screen screen--no-bleed screen--{classes}">'
                              f'<div class="view view--full">{markup}</div></div></body>')
                p.evaluate('document.fonts.ready.then(()=>Promise.all(Array.from(document.images,i=>i.decode())))')
                assert p.locator('.fr-board').evaluate('n=>n.offsetHeight')==(780 if panel=='X' else 480)
                rows.extend(dict(case=case,panel=panel,**r) for r in p.evaluate(measure,checks))
        browser.close()
    return rows


if __name__=='__main__':
    rows=audit()
    (root/'measurements.json').write_text(json.dumps(rows,indent=2))
    for role in dict.fromkeys(r['role'] for r in rows):
        print(role,end=' ')
        for panel in panels:
            sample=[r for r in rows if r['panel']==panel and r['role']==role]
            values=[r['value'] for r in sample]
            print(f"{panel} {sum(not r['ok'] for r in sample)}/{len(sample)} "
                  f"{min(values)}–{max(values)}" if values else '—',end=' ')
        print()

    if any(not row['ok'] for row in rows):
        raise SystemExit('Layout violations detected. See measurements.json for fixture names.')
