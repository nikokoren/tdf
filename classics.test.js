import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Liquid} from 'liquidjs'
import {handle} from './worker.js'
import {classicField,classicModel,classicPage,howWon,podiumRows,placeNames,windSections,forecastFor} from './recipe/classics.js'
import {roadDays,mergeDay} from './recipe/road-calendar.js'
import {artwork,smallView,sizes} from './recipe/artwork.js'

const key='a'.repeat(64),origin='https://test.example',hash=s=>createHash('sha256').update(s).digest('hex')
const podiums={men:'Podium\n1. Mathieu van der Poel 4:53:55\n2. Tim van Dijke +0:22\n3. Florian Vermeersch +0:24',
  women:'Podium\n1. Demi Vollering 3:35:51\n2. Katarzyna Niewiadoma +0:00\n3. Lorena Wiebes +0:21'}
function fixture(finished=['men','women']){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  sql.prepare('INSERT INTO installs VALUES(?,?)').run(hash(key),hash('p'))
  for(const [day,races] of Object.entries(roadDays()))sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify(races))
  for(const r of roadDays()['2026-02-28'])if(finished.includes(r.category))
    sql.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run(r.id,1,'2026-02-28','X',podiums[r.category])
  const db={prepare:q=>({bind:(...a)=>({first:()=>sql.prepare(q).get(...a),all:()=>({results:sql.prepare(q).all(...a)}),run:()=>sql.prepare(q).run(...a)})})}
  return async(query,day='2027-01-05')=>(await handle(new Request(origin+'/feed?device=1&tz=Europe/Berlin'+query,
    {headers:{Authorization:'Bearer '+key}}),db,day,{})).json()
}
const engine=new Liquid({strictFilters:true})
const views={full:artwork(),...Object.fromEntries(sizes.map(s=>[s,smallView(s)]))}
for(const v in views)views[v]=engine.parse(views[v])
const text=html=>html.replace(/<(style|script)[\s\S]*?<\/\1>/g,'').replace(/<br[^>]*>/g,' ').replace(/<[^>]+>/g,'\u0001').replace(/[\s\u0001]+/g,' ').replace(/ ?~ /g,' ~')
const omloop=()=>roadDays()['2026-02-28']
const at=clock=>Date.parse('2026-02-28T'+clock+':00+01:00')
const model=(more={},field=omloop())=>classicModel(field,{now:at('08:00'),day:'2026-02-28',tz:'Europe/Berlin',...more})

test('only one-day road races get the classics screens',()=>{
  const [men,women]=omloop()
  assert.ok(classicField([men,women])&&classicField([women]))
  assert.ok(!classicField([{...men,stage:'3'}])&&!classicField([{...men,rest_day:true}])&&!classicField([{...men,end:'2026-03-06'}]))
  assert.ok(!classicField([men,{...women,name:'Strade Bianche'}])&&!classicField([men,men])&&!classicField([{...men,discipline:'cx'}])&&!classicField([]))
  assert.ok(classicField([{...men,name:'Milano-Sanremo'},{...women,name:'Milano-Sanremo Donne'}]))
})

test('times follow the published start and expected finish',()=>{
  const [men,women]=model().races
  assert.deepEqual([men.start,men.finish,men.from,women.start,women.finish],['11:05','15:52','14:55','13:35','17:17'])
  assert.deepEqual(men.hero,['LAST 40 KM FROM','14:55','~'])
  assert.deepEqual(model({now:at('15:24')}).races.map(r=>r.hero),[['NEXT: MUUR','15:30','~'],['LAST 40 KM FROM','16:10','~']])
  assert.deepEqual(model({now:at('15:45')}).races[0].hero,['FINISH','15:52','~'])
  assert.equal(model({tz:'America/New_York'}).races[0].start,'05:05')
  const [bare]=model({},[{name:'E3 Saxo Classic',category:'men',discipline:'road'}]).races
  assert.deepEqual([bare.start,bare.finish,bare.hero],['','',['START','TBC','']])
})

test('the margin says how a race was won',()=>{
  const won=(...gaps)=>howWon(podiumRows(['1. A Winner 4:00:00',...gaps.map((g,i)=>(i+2)+'. B Rider '+g)]))
  assert.deepEqual([won('+0:22','+0:24'),won('+0:03','+0:03'),won('+0:00','+0:21'),won('+0:00','+0:00'),won('','')],
    ['SOLO BY 0:22','WON BY 0:03','SPRINT OF 2','SPRINT',''])
  assert.deepEqual(podiumRows(podiums.men.split('\n').slice(1))[0],{n:'MATHIEU VAN DER POEL',s:'VAN DER POEL',g:'4:53:55'})
  assert.equal(podiumRows(['1. Katarzyna Niewiadoma-Phinney 3:00:00','2. B B +0:01','3. C C +0:02'])[0].n,'K. NIEWIADOMA-PHINNEY')
})

test('names on the graph never overlap and always include the next and last climb',()=>{
  const points=[['Leberg',37.5],['Berendries',33.5],['Tenbosse',26],['Parikeberg',22.7],['Muur',15.7],['Bosberg',11.8]]
  for(const width of [8,14,20,28])for(const next of [-1,0,2,4]){
    const sides=placeNames(points,[60,80,30,50,90,70],()=>width,next)
    const boxes=points.flatMap(([,g],i)=>{const x=(40-g)/40*100;return sides[i]==='R'?[[x,x+width]]:sides[i]==='L'?[[x-width,x]]:[]})
    for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1))assert.ok(a[1]<=b[0]+1e-9||b[1]<=a[0]+1e-9)
    if(next>=0)assert.notEqual(sides[next],'N')
  }
})

test('the wind is only named where it is sure, and old forecasts are dropped',()=>{
  const east=Array(40).fill(90)
  assert.equal(windSections(east,270,[20]).final,'tail')
  assert.equal(windSections(east,90,[20]).final,'head')
  assert.equal(windSections(east,0,[20]).final,'cross')
  assert.equal(windSections(east,210,[20]).final,'')
  const [men]=omloop(),now=Date.parse(men.start_utc)-86400000
  const w={wind_kmh:30,gust_kmh:40,rain_pct:20,temp_c:8,precip_mm:0,prior_48h_mm:12,direction_deg:225,checked:now-3600000}
  assert.ok(forecastFor({...men,finale_forecast:w},[20],now).h.length)
  assert.equal(forecastFor({...men,finale_forecast:{...w,wind_kmh:8}},[20],now).h,'CALM')
  assert.equal(forecastFor({...men,finale_forecast:{...w,checked:now-40*3600000}},[20],now),null)
  assert.equal(forecastFor({...men,finale_forecast:w},[20],now-4*86400000),null)
  const strade=roadDays()['2026-03-07'][0],eve=Date.parse(strade.start_utc)-86400000
  assert.equal(forecastFor({...strade,finale_forecast:{...w,checked:eve}},[20],eve).h,'MUDDY')
})

test('the week before rotates through course, finale and last year',()=>{
  const week=model({days:7,now:at('08:00')-7*86400000})
  assert.deepEqual(week.panels,['course','finale-0','finale-1','last'])
  assert.deepEqual(model({days:7,now:0},[omloop()[1]]).panels,['course','finale-0','last'])
  const pages=week.panels.map((_,i)=>classicPage(week,i+1))
  assert.deepEqual(pages.map(p=>p.races.length),[2,1,1,2])
  const shown=pages.map(p=>Object.fromEntries(Object.keys(views).map(v=>[v,text(engine.renderSync(views[v],{races:[],total:0,classic:p}))])))
  for(const v in views){
    assert.match(shown[0][v],/IN 7 DAYS .*OMLOOP NIEUWSBLAD .*MEN/)
    assert.match(shown[1][v],/FINALE · MEN .*6 CLIMBS.*BOSBERG.*40 KM TO GO.*START 11:05 FINISH ~15:52/)
    assert.match(shown[3][v],/LAST YEAR’S PODIUM.*SPRINT .*VOLLERING/)
    assert.doesNotMatch(shown.map(s=>s[v]).join(' '),/undefined|null|NaN|%%|\{\{|VAN DER POEL/)
  }
})

test('race day gives each race its own state and never leaks a hidden result',async()=>{
  const poll=fixture()
  const hidden=await poll('&replay=omloop&phase=finish&mode=hidden')
  assert.deepEqual(hidden.classic.races.map(r=>r.state),['hidden','hidden'])
  assert.doesNotMatch(JSON.stringify(hidden.classic),/POEL|VOLLERING|Claes|CLAES|PHILIPSEN|podium/i)
  const shown=await poll('&replay=omloop&phase=finish&mode=live')
  assert.deepEqual(shown.classic.races.map(r=>[r.state,r.podium.how]),[['show','SOLO BY 0:22'],['show','SPRINT OF 2']])
  for(const v in views){
    const html=engine.renderSync(views[v],hidden),t=text(html)
    assert.equal(html.match(/<img /g).length,2)
    assert.equal(t.match(/UNLOCK RESULTS/g).length,2)
    assert.match(text(engine.renderSync(views[v],shown)),/SOLO BY 0:22.*VAN DER POEL.*SPRINT OF 2.*VOLLERING/)
    const one=engine.renderSync(views[v],await poll('&replay=omloop_men&phase=finish&mode=hidden'))
    assert.equal(one.match(/<img /g).length,1)
    assert.match(text(one),v==='full'?/RESULTS HIDDEN.*UNLOCK RESULTS/:/SCAN TO UNLOCK RESULT/)
  }
})

test('before the finish no view can mistake last year’s podium for a result',async()=>{
  const poll=fixture([])
  for(const phase of ['morning','racing'])for(const pick of ['omloop','omloop_men','strade']){
    const feed=await poll('&replay='+pick+'&phase='+phase+'&mode=live')
    assert.ok(feed.classic.races.every(r=>r.state==='time'&&!r.last&&!r.podium))
    for(const v in views)assert.doesNotMatch(text(engine.renderSync(views[v],feed)),/PHILIPSEN|VOLLERING|POGAČAR|PODIUM/)
  }
})

test('a replay shows the week before, the morning and the finale',async()=>{
  const poll=fixture()
  const week=(await poll('&replay=strade&phase=week&mode=hidden')).classic
  assert.deepEqual([week.days,week.panel,week.total,week.title],[7,'course',4,'STRADE BIANCHE'])
  assert.match((await poll('&replay=omloop&phase=morning&mode=live')).classic.races[0].status,/^START 11:05$/)
  assert.deepEqual((await poll('&replay=omloop&phase=racing&mode=live')).classic.races.map(r=>r.hero[0]),['NEXT: MUUR','LAST 40 KM FROM'])
})

test('the 2027 calendar holds one-day races only and appears after the CX season',async()=>{
  const days=roadDays(),coming=Object.entries(days).filter(([d])=>d>'2027')
  const all=coming.flatMap(([,r])=>r)
  assert.equal(all.length,22)
  assert.equal(new Set(all.map(r=>r.id)).size,22)
  for(const [day,races] of coming)for(const r of races){
    assert.ok(classicField([r])&&r.start===day&&podiumRows(r.classic.last.podium)&&howWon(podiumRows(r.classic.last.podium)))
  }
  const feed=await fixture()('&mode=hidden','2027-02-01')
  assert.deepEqual([feed.classic.title,feed.classic.days,feed.classic.panel,feed.classic.total],['OMLOOP NIEUWSBLAD',26,'last',1])
  for(const v in views)assert.match(text(engine.renderSync(views[v],feed)),/IN 26 DAYS.*MEN TBC WOMEN TBC/)
  assert.deepEqual(mergeDay([{id:'a',v:1},{id:'b'}],[{id:'a',v:2}]),[{id:'b'},{id:'a',v:2}])
})
