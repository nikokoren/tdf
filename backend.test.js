import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {calendarDay, handle} from './worker.js'
import {brandLogo} from './studio/brand.js'

test('the 512px plugin icon matches the shared final kilometre pennant', () => {
  const icon = readFileSync('studio/flamme-rouge.svg', 'utf8').trim()
  assert.equal(icon, brandLogo())
  assert.match(icon, /width="512" height="512" viewBox="0 0 512 512"/)
  assert.match(icon, /1 km/)
})

const origin='https://test.example'
const day='2026-07-07'
const hash=s=>createHash('sha256').update(s).digest('hex')
const reader='a'.repeat(64), phone='b'.repeat(64), other='c'.repeat(64)

function fixture() {
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  for (const [r,p] of [[reader,phone],[other,'d'.repeat(64)]])
    sql.prepare('INSERT INTO installs VALUES(?,?)').run(hash(r),hash(p))
  const races=['A','B'].map(id=>({id,name:'Tour '+id,category:id==='A'?'women':'men'}))
  for (const d of ['2026-07-06',day,'2026-07-08'])
    sql.prepare('INSERT INTO agenda VALUES(?,?)').run(d,JSON.stringify(races))
  for (const id of ['A','B'])
    for (const stage of [1,2,3,4])
      sql.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run(id,stage,'2026-07-0'+(4+stage),'secret'+stage,'GC'+stage)
  const db={prepare:q=>({bind:(...args)=>({
    first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)}),
    run:()=>sql.prepare(q).run(...args)
  })})}
  const call=(path,init,date=day)=>handle(new Request(origin+path,init),db,date)
  const feed=async (mode='smart',r=reader,date)=> (await call('/feed?mode='+mode,{headers:{Authorization:'Bearer '+r}},date)).json()
  const open=(race,date=day,env={})=>handle(new Request(origin+'/open',{
    method:'POST',headers:{Origin:origin},body:race.qr_url.split('/').pop()
  }),db,date,env)
  return {call,feed,open,sql}
}

test('preview is inert, scan reveals one result and requests one plugin refresh',async t=>{
  const {call,feed,open}=fixture()
  const env={TRMNL_TOKEN:'test',TRMNL_PLUGIN:'123',TRMNL_READER_HASH:hash(reader)}
  const ping=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:202}))
  assert.equal((await call('/feed')).status,401)
  const race=(await feed('hidden')).races[0]
  assert.match(await (await call(new URL(race.qr_url).pathname)).text(),/<svg/)
  const phonePage=await (await call('/results')).text()
  assert.match(phonePage,/aria-label="Flamme Rouge"/)
  assert.doesNotMatch(phonePage,/secret|GC/)
  assert.equal((await feed('hidden')).races[0].unlocked,undefined)
  assert.equal((await (await open(race,day,env)).json()).winner,'secret3')
  await open(race,day,env)
  assert.equal(ping.mock.callCount(),1)
  assert.equal(ping.mock.calls[0].arguments[0],'https://trmnl.com/api/plugin_settings/123/refreshes')
  const {races}=await feed('hidden')
  assert.equal(races[0].unlocked.standings,'GC3')
  assert.equal(races[0].qr_url,undefined)
  assert.equal(races[1].unlocked,undefined)
  assert.equal((await feed('hidden',other)).races[0].unlocked,undefined)
  const next=(await feed('hidden',reader,'2026-07-08')).races[0]
  assert.equal(next.unlocked.stage,3)
  assert.notEqual(next.qr_url,race.qr_url)
  assert.ok(next.qr_url)
  assert.equal((await open(race,'2026-08-10')).status,404)
})

test('timer, early scan, and live mode',async()=>{
  const {feed,open,sql}=fixture()
  const timed=(await feed('timed&hours=12')).races[0]
  assert.ok(timed.qr_url)
  await open(timed)
  assert.equal((await feed('timed')).races[0].unlocked.stage,3)
  const live=(await feed('live')).races[1]
  assert.equal(live.unlocked.stage,3)
  assert.equal(live.qr_url,undefined)
  sql.exec('UPDATE published SET at=unixepoch()-86401')
  assert.equal((await feed('timed')).races[1].qr_url,undefined)
  assert.equal((await feed('timed')).races[1].unlocked.stage,3)
  assert.ok((await feed('hidden')).races[1].qr_url)
})

test('two races on one day can independently show start GC and final results',async()=>{
  const {feed,sql,open}=fixture()
  sql.prepare("UPDATE results SET standings=? WHERE stage=2")
    .run('Podium\n1. Previous winner\nGC\n1. Leader\n2. Chaser +1\n3. Third +2\nPoints\n1. Points leader')
  sql.prepare("UPDATE results SET standings=? WHERE stage=3")
    .run('Podium\n1. Today\nGC\n1. New leader')
  sql.exec("DELETE FROM results WHERE race='A' AND stage=3")
  const both='&layout=auto&race=A&race=B'
  const {races,total,pages}=await feed('live'+both)
  assert.equal(total,2)
  assert.equal(pages,1)
  assert.equal(races[0].view,'course')
  assert.deepEqual(races[0].start_gc,{day:'2026-07-06',stage:2,leaders:[{label:'Points',row:'1. Points leader'}],rows:['1. Leader','2. Chaser +1','3. Third +2']})
  assert.equal(races[1].view,'results')
  assert.deepEqual(races[1].tables.GC,['1. New leader'])
  const hidden=await feed('hidden'+both)
  assert.doesNotMatch(JSON.stringify(hidden),/winner|Leader|Today|Chaser/)
  await open(hidden.races[1])
  const after=await feed('hidden'+both)
  assert.equal(after.races[1].view,'results')
  assert.deepEqual(after.races[0],hidden.races[0])
  assert.deepEqual((await feed('live&race=B')).races.map(r=>r.id),['B'])
  assert.deepEqual((await feed('live&race=C')).races,[])
})

test('three selections rotate in pairs without dropping the odd event',async t=>{
  const {feed,sql}=fixture()
  sql.prepare('UPDATE agenda SET races=?').run(JSON.stringify(['A','B','C','D'].map(id=>({id}))))
  const options='hidden&layout=auto&race=A&race=C&race=D'
  t.mock.method(Date,'now',()=>0)
  const first=await feed(options)
  assert.equal(first.total,3)
  assert.equal(first.pages,2)
  assert.deepEqual(first.races.map(r=>r.id),['A','C'])
  Date.now.mock.mockImplementation(()=>3600000)
  assert.deepEqual((await feed(options)).races.map(r=>r.id),['D'])
  assert.deepEqual((await feed(options+'&page=1')).races.map(r=>r.id),['A','C'])
  assert.equal((await feed()).races.length,4)
})

test('finish confirmation and disclosure are separate for each race, including at the deadline',async t=>{
  const {feed,sql}=fixture()
  const at=1790000000
  t.mock.method(Date,'now',()=>at*1000)
  sql.prepare('UPDATE published SET at=? WHERE stage=3').run(at)
  sql.prepare('UPDATE published SET at=? WHERE stage<3').run(at-86400)
  sql.prepare('UPDATE agenda SET races=?').run(JSON.stringify([
    {id:'A',start_local:'10:50',finish_local:'16:49'},{id:'B',start_local:'14:35',finish_local:'18:20'}]))
  sql.exec("DELETE FROM results WHERE race='B' AND stage=3")
  const timed='timed&hours=3'
  const {races:[locked,scheduled]}=await feed(timed)
  assert.equal(locked.status,'finished')
  assert.equal(locked.view,'course')
  assert.ok(locked.qr_url)
  assert.equal(locked.reveal_at,at+10800)
  assert.equal(locked.tables,undefined)
  assert.equal(scheduled.start_local,'14:35')
  assert.equal(scheduled.status,'scheduled')
  assert.equal(scheduled.qr_url,undefined)
  Date.now.mock.mockImplementation(()=>(at+10800)*1000-1)
  assert.equal((await feed(timed)).races[0].view,'course')
  Date.now.mock.mockImplementation(()=>(at+10800)*1000)
  const final=(await feed(timed)).races[0]
  assert.equal(final.view,'results')
  assert.equal(final.status,'finished')
  assert.equal(final.qr_url,undefined)
  assert.equal((await feed('hidden')).races[0].view,'course')
  const later=(await feed('hidden',reader,'2026-07-08')).races[0]
  assert.equal(later.unlocked,undefined)
  assert.notEqual(later.qr_url,locked.qr_url)
})

test('the paired display can roll over at its own midnight',()=>{
  const time=new Date('2026-07-24T22:05:00Z')
  assert.equal(calendarDay(time,'Europe/Paris'),'2026-07-25')
  assert.equal(calendarDay(time),'2026-07-24')
  assert.equal(calendarDay(time,'America/New_York'),'2026-07-24')
})

test('priority stays first as the second race rotates and cannot bypass filters',async()=>{
  const {feed,sql,open}=fixture()
  sql.prepare('UPDATE agenda SET races=?').run(JSON.stringify(['A','B','C','D'].map(id=>({id}))))
  const options='hidden&layout=auto&priority=B'
  const first=await feed(options+'&page=1')
  assert.equal(first.pages,3)
  assert.deepEqual(first.races.map(r=>r.id),['B','A'])
  assert.equal(first.races[0].priority,true)
  await open(first.races[0])
  for(const [page,id] of [[1,'A'],[2,'C'],[3,'D']]){
    const {races}=await feed(options+'&page='+page)
    assert.deepEqual(races.map(r=>r.id),['B',id])
    assert.equal(races[0].view,'results')
    assert.equal(races[1].view,'course')
  }
  assert.deepEqual((await feed(options+'&race=A&race=D')).races.map(r=>r.id),['A','D'])
})

test('automatic priority ranks the schedule, treats categories equally and respects overrides',async()=>{
  const {feed,sql,open}=fixture()
  const dates=sql.prepare('UPDATE agenda SET races=? WHERE day=?')
  const road={discipline:'road',classification:'2.UWT',category:'men'}
  const tour={...road,id:'A',name:'Tour de France Femmes',category:'women',classification:'2.WWT'}
  const other={...road,id:'B',name:'Tour de Pologne'}
  const regional={id:'C',name:'Local cross',discipline:'cx',classification:'C2'}
  const options='hidden&layout=auto&page=1'
  dates.run(JSON.stringify([regional,other,tour]),day)
  const first=await feed(options)
  assert.equal(first.pages,2)
  assert.deepEqual(first.races.map(r=>r.id),['A','B'])
  assert.equal(first.races[0].priority,true)
  await open(first.races[0])
  const second=await feed('hidden&layout=auto&page=2')
  assert.deepEqual(second.races.map(r=>r.id),['A','C'])
  assert.equal(second.races[0].view,'results')
  assert.equal((await feed(options+'&priority=equal')).races[0].priority,undefined)
  assert.equal((await feed(options+'&priority=C')).races[0].id,'C')
  assert.equal((await feed(options+'&race=B&race=C')).races[0].id,'B')
  assert.equal((await feed(options+'&race=B')).races[0].priority,undefined)
  dates.run(JSON.stringify([{...tour,rest_day:true},other]),day)
  assert.equal((await feed(options)).races[0].id,'B')
  dates.run(JSON.stringify([{...other,name:'Paris-Roubaix',start_utc:day+'T11:00:00Z'},
    {...tour,name:'Paris-Roubaix',start_utc:day+'T09:00:00Z'},regional]),day)
  const equal=await feed(options)
  assert.deepEqual(equal.races.map(r=>r.id),['A','B'])
  assert.equal(equal.races[0].priority,undefined)
  assert.deepEqual((await feed('hidden&layout=auto&page=2')).races.map(r=>r.id),['C'])
})

test('CX results preview only a followed future race in the same category without leaking future results',async()=>{
  const {feed,sql,open}=fixture()
  const cup={id:'A',discipline:'cx',category:'women',classification:'CDM',name:'Glasgow'}
  const local={...cup,id:'B',classification:'C2',name:'Bari',category:'men'}
  const other={...local,id:'C',classification:'CDM',name:'Men’s cup'}
  const early={...cup,id:'D',name:'Regional race',classification:'C2'}
  const future={...cup,id:'E',name:'Antwerpen',start_utc:'2026-07-09T12:00:00Z',start_local:'14:00',
    result:'secret future winner',qr_url:'secret token'}
  const agenda=sql.prepare('INSERT OR REPLACE INTO agenda VALUES(?,?)')
  agenda.run(day,JSON.stringify([local,cup]))
  agenda.run('2026-07-08',JSON.stringify([early,other]))
  agenda.run('2026-07-09',JSON.stringify([future]))
  sql.prepare('UPDATE results SET standings=? WHERE race=? AND stage=3')
    .run('Podium\n1. A\n2. B\n3. C\nWorld Cup\n1. D\n2. E\n3. F','A')
  const options='hidden&layout=auto'
  const first=await feed(options)
  assert.equal(first.races[0].priority,true)
  assert.equal(first.races[0].next_race,undefined)
  await open(first.races[0])
  const {races:[shown,hidden]}=await feed(options)
  assert.equal(hidden.view,'course')
  assert.equal(hidden.next_race,undefined)
  assert.equal(shown.tables.Podium.length,3)
  assert.deepEqual(shown.next_race,{day:'2026-07-09',name:'Antwerpen',category:'women',
    classification:'CDM',start_local:'14:00',start_utc:'2026-07-09T12:00:00Z'})
  assert.equal((await feed(options+'&race=A')).races[0].next_race,undefined)
  assert.equal((await feed(options+'&race=A&race=E')).races[0].next_race.name,'Antwerpen')
  assert.equal((await feed('live&race=B&race=C')).races[0].next_race.name,'Men’s cup')
  assert.equal((await feed('live&classification=C2')).races[0].next_race,undefined)
})

test('catch-up targets the latest past stage and never falls back to stale GC',async()=>{
  const {feed,sql,open}=fixture()
  sql.exec("DELETE FROM results WHERE race='A' AND stage=3")
  sql.prepare('INSERT INTO progress VALUES(?,?,1)').run(hash(reader),'A')
  sql.exec("UPDATE results SET standings='GC'||char(10)||'1. Stale' WHERE stage=1")
  const hidden=(await feed('hidden&race=A')).races[0]
  assert.equal(hidden.qr_day,'2026-07-06')
  assert.equal(hidden.qr_stage,2)
  assert.equal(hidden.status,'scheduled')
  assert.deepEqual(hidden.start_gc,{day:'2026-07-06',stage:2,hidden:true})
  assert.doesNotMatch(JSON.stringify(hidden),/Stale|secret|GC2/)
  assert.equal((await (await open(hidden)).json()).winner,'secret2')
  const seen=(await feed('hidden&race=A')).races[0]
  assert.equal(seen.qr_url,undefined)
  assert.deepEqual(seen.start_gc.rows,[])
  assert.doesNotMatch(JSON.stringify(seen),/Stale/)
  sql.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run('A',3,day,'Today','GC\n1. New')
  const finish=(await feed('hidden&race=A')).races[0]
  assert.equal(finish.qr_day,day)
  assert.notEqual(finish.qr_url,hidden.qr_url)
  await open(hidden)
  assert.equal((await feed('hidden&race=A')).races[0].view,'course')
})

test('refresh rotation counts only secondary races, holds a scan and skips no pages',async t=>{
  const {feed,sql,open}=fixture()
  sql.prepare('UPDATE agenda SET races=?').run(JSON.stringify(['A','B','C','D'].map(id=>({id}))))
  const options='hidden&layout=auto&priority=A'
  let seconds=0
  t.mock.method(Date,'now',()=>seconds*1000)
  const first=await feed(options)
  assert.deepEqual(first.races[0].rotation,{page:1,pages:3,markers:[true,false,false]})
  seconds=899
  assert.equal((await feed(options)).page,1)
  await open(first.races[0])
  seconds=901
  assert.equal((await feed(options)).page,1)
  seconds=1800
  assert.equal((await feed(options)).page,2)
  seconds=3600
  assert.equal((await feed(options)).page,3)
  assert.equal((await feed(options,other)).page,1)
  seconds=4500
  assert.equal((await feed(options)).page,1)
  assert.equal((await feed(options+'&race=A&race=B')).races[0].rotation,undefined)
})

test('equal splits and secondary cards do not promote future rounds',async()=>{
  const {feed,sql}=fixture()
  const cup={id:'A',name:'Glasgow',discipline:'cx',category:'women',classification:'CDM'}
  const agenda=sql.prepare('UPDATE agenda SET races=? WHERE day=?')
  agenda.run(JSON.stringify([cup,{...cup,id:'B',category:'men'}]),day)
  agenda.run(JSON.stringify([{...cup,id:'C',name:'Next'},{...cup,id:'D',name:'Next',category:'men'}]),'2026-07-08')
  const pair=await feed('live&layout=auto')
  assert.ok(pair.races.every(r=>!r.next_race))
  const featured=await feed('live&layout=auto&priority=B')
  assert.equal(featured.races[0].next_race.name,'Next')
  assert.equal(featured.races[1].next_race,undefined)
})

test('only new pairings default to Show all and a three-hour timed delay',async()=>{
  const {feed,sql}=fixture()
  sql.prepare("INSERT INTO defaults_by_reader VALUES(?,'live',3)").run(hash(reader))
  assert.equal((await feed('')).races[0].view,'results')
  assert.equal((await feed('',other)).races[0].view,'course')
  assert.equal((await feed('hidden')).races[0].view,'course')
  sql.exec('UPDATE published SET at=unixepoch()-10801')
  assert.equal((await feed('timed')).races[0].view,'results')
  assert.equal((await feed('timed',other)).races[0].view,'course')
})

test('phone response renders ranked rows safely without a second click',async()=>{
  const {feed,call,sql}=fixture()
  sql.prepare('UPDATE results SET standings=? WHERE stage=3').run('Podium\n1. Rider <img>\nGC\n1. Leader')
  const code=(await feed('hidden')).races[0].qr_url.split('/').pop()
  const page=await call('/open',{method:'POST',headers:{Origin:origin,Accept:'text/html'},body:code})
  const html=await page.text()
  assert.match(html,/Rider &lt;img&gt;/)
  assert.doesNotMatch(html,/<img>|secret/)
  assert.match(html,/General classification/)
  assert.equal((await feed('hidden')).races[0].view,'results')
})

test('empty day previews only the first matching date with schedule fields',async()=>{
  const {feed,sql}=fixture()
  sql.prepare('UPDATE agenda SET races=? WHERE day=?').run(JSON.stringify([
    {id:'C',category:'women',rest_day:true},
    {id:'D',category:'men',name:'Other'},
    {id:'E',category:'women',name:'Tomorrow',winner:'Secret',result:'Hidden',qr_url:'Private'}
  ]),'2026-07-08')
  const later=await feed('hidden&category=women&race=C&race=D&race=E')
  assert.equal(later.upcoming.days,1)
  assert.deepEqual(later.upcoming.races,[{day:'2026-07-08',category:'women',name:'Tomorrow',header:{title:'Tomorrow',badge:'',route:'',facts:'',context:''}}])
  assert.equal((await feed('hidden&race=C')).upcoming,undefined)
})

test('stage labels come from the agenda when a prologue offsets result keys',async()=>{
  const {feed,sql}=fixture()
  sql.prepare('UPDATE agenda SET races=? WHERE day=?').run(JSON.stringify([{id:'A',stage:'1'}]),'2026-07-06')
  sql.exec("DELETE FROM results WHERE race='A' AND stage=3")
  const [race]=(await feed('hidden&race=A')).races
  assert.equal(race.qr_stage,'1')
  assert.equal(race.start_gc.stage,'1')
})

test('badges follow the selected season, even if the second category races tomorrow',async()=>{
  const {call,sql}=fixture()
  const men={id:'M',category:'men',discipline:'road',name:'Roubaix'}
  const women={id:'W',category:'women',discipline:'cx',name:'UCI World Cup Glasgow',
    cup_round:3,cup_total:12,classification:'CDM'}
  const update=sql.prepare('UPDATE agenda SET races=? WHERE day=?')
  update.run(JSON.stringify([men]),day)
  update.run(JSON.stringify([women]),'2026-07-08')
  const header=async (date,filter='')=>{
    const response=await call('/feed?'+filter,{headers:{Authorization:'Bearer '+reader}},date)
    return (await response.json()).races[0].header
  }
  assert.equal((await header(day)).badge,'Men')
  assert.equal((await header(day,'category=men')).badge,'')
  assert.equal((await header(day,'race=M')).badge,'')
  const all=await header('2026-07-08')
  assert.equal(all.badge,'Round 3 of 12')
  assert.equal(all.context,'Cyclocross · World Cup · Women')
  assert.equal((await header('2026-07-08','discipline=cx')).context,'World Cup')
  for(const [fields,badge] of [[{stage:'p'},'Prologue'],[{stage:'9'},'Stage 9'],[{rest_day:true},'Rest day']]){
    update.run(JSON.stringify([{...men,...fields}]),day)
    assert.equal((await header(day)).badge,badge)
    assert.equal((await header(day,'category=men')).context,'')
  }
})

test('TRMNL fields use column-zero keynames and multiline options in the ZIP and editor',async()=>{
  const {fieldsYaml,about}=await import('./recipe/build.js')
  const {parse}=await import('yaml')
  const fields=[
    {name:'Race',keyname:'picks',field_type:'select',multiple:true,optional:true,
      options:[{'World Cup · Women':'cx:antwerpen:2026-12-19:women'},{'Nice · Men':'road:one@google.com'}]},
    {keyname:'delay_hours',field_type:'select',name:'Delay',options:[{'3 hours':'3'}],default:'3'}
  ]
  const bio=parse(fieldsYaml([about]))[0]
  assert.equal(bio.field_type,'author_bio')
  assert.equal(bio.github_url,'https://github.com/nikokoren/tdf')
  assert.match(bio.description,/Flamme-Rouge-device\/reader\.txt/)
  const editor=fieldsYaml(fields)
  assert.deepEqual(editor.match(/^- keyname: .+$/gm),['- keyname: picks','- keyname: delay_hours'])
  assert.match(editor,/^  options:\n  - World Cup · Women: /m)
  assert.deepEqual(parse(editor),fields)
  assert.deepEqual(parse('custom_fields:\n'+editor,{version:'1.1'}).custom_fields,fields)
})

test('TRMNL polling header authenticates a saved reader key and fails closed on empty settings',async()=>{
  const {pollingHeader}=await import('./recipe/build.js')
  const {Liquid}=await import('liquidjs')
  const {call}=fixture()
  const engine=new Liquid()
  for(const [input,status] of [[reader,200],['  '+reader+'\n',200],['',401],[undefined,401]]){
    const header=engine.parseAndRenderSync(pollingHeader,{reader_key:input})
    const [name,value]=header.split('=')
    assert.equal(name,'authorization')
    if(status===200)assert.ok(value==='Bearer '+reader)
    const result=await call('/feed?device=1&mode=hidden',{headers:{[name]:value}})
    assert.equal(result.status,status)
  }
})

test('device markup includes the review artwork and only public route annotations',async()=>{
  const {artwork}=await import('./recipe/artwork.js')
  const {forDevice}=await import('./recipe/device.js')
  const {Liquid}=await import('liquidjs')
  const {sql}=fixture()
  const race={name:'Paris-Roubaix',category:'men',distance_km:258.3,elevation_m:Array(101).fill(42),
    departure:'Compiègne',arrival:'Roubaix',header:{title:'Paris-Roubaix',facts:'258.3 km · 1 sector'},
    cobbles:[{number:19,name:'Arenberg',km:163,metres:2300}],result:'FORBIDDEN-RESULT',
    qr_url:'FORBIDDEN-QR',tables:{Podium:['FORBIDDEN-PODIUM']}}
  sql.prepare('UPDATE agenda SET races=? WHERE day=?').run(JSON.stringify([race]),day)
  const template=artwork(sql)
  assert.doesNotMatch(template,/replaceChildren|document.fonts|data-races=|JSON.parse/)
  const engine=new Liquid({strictFilters:true})
  const card=forDevice({...race,view:'course',result:null,qr_url:null,tables:null})
  const hill=forDevice({distance_km:10,elevation_m:[40,250,1010],
    climbs:['Summit - 10 kilometres at 9.7% - finish - category 1']})
  assert.deepEqual([hill.course.low,hill.course.peak],[40,1010])
  assert.deepEqual(hill.course.legend,['Summit · 10 km / 9.7%'])
  const firstFrame=engine.parseAndRenderSync(template,{date:day,total:1,races:[card]}).split('<script>')[0]
  assert.match(firstFrame,/<svg class="fr-profile"/)
  assert.match(firstFrame,/Arenberg/)
  assert.match(firstFrame,/PARIS-ROUBAIX/)
  assert.doesNotMatch(firstFrame,/Unlock results|FORBIDDEN/)
  assert.match(template,/Arenberg/)
  assert.doesNotMatch(template,/FORBIDDEN-|%%[A-Z]+%%/)
  assert.equal(forDevice(race).distance_km,258.3)
  const html=new Liquid({strictFilters:true}).parseAndRenderSync(template,{
    date:day,races:[{header:{title:'Test "route" </script>'}}]})
  assert.equal(html.match(/<\/script>/g).length,1)
  assert.match(html,/data:font\/woff2;base64,/)
})

test('the Full file copied directly from Git contains the fonts and maps both Roubaix profiles',async()=>{
  const {artwork}=await import('./recipe/artwork.js')
  const {Liquid}=await import('liquidjs')
  const raw=readFileSync('recipe/full.liquid','utf8')
  assert.ok(raw===artwork(),'Run node recipe/artwork.js to refresh the public Full markup')
  assert.doesNotMatch(raw,/%%[A-Z]+%%/)
  const fonts=[...raw.matchAll(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g)]
  assert.equal(fonts.length,3)
  for(const [i,name] of ['barlow','display','display-ext'].entries()){
    assert.ok(Buffer.from(fonts[i][1],'base64').equals(readFileSync('recipe/'+name+'.woff2')))
  }
  const engine=new Liquid({strictFilters:true})
  const template=engine.parse(raw)
  for(const [category,first,other] of [['men','Troisvilles à Inchy','Solesmes à Haussy'],['women','Solesmes à Haussy','Troisvilles à Inchy']]){
    // The deployed Worker omits distance_km. Header formatting must never select the artwork.
    const race={name:'Paris–Roubaix',category,start_day:'2026-04-12',course:{peak:149},
      header:{title:'Paris-Roubaix',facts:'',route:'Start → Roubaix',context:''},start_local:'10:50'}
    const render=()=>engine.renderSync(template,{date:'2026-04-12',replay:'morning',total:1,races:[race]})
    const html=render()
    assert.ok(html.includes(first)&&!html.includes(other))
    assert.match(html,/class="fr-profile"/)
    assert.match(html,/FIRST COBBLES/)
    assert.doesNotMatch(html,/HIGH POINT|Unlock results|\/\s+\//)
    race.start_day='2027-04-11'
    const fallback=render()
    assert.doesNotMatch(fallback,/FIRST COBBLES/)
    assert.match(fallback,/class="fr-summary flex flex--col /)
  }
})

test('series picks combine with individual races, deduplicate and respect viewer filters',async()=>{
  const {sql,call}=fixture()
  sql.exec('DELETE FROM agenda')
  const insert=sql.prepare('INSERT INTO agenda VALUES(?,?)')
  const make=(id,category,discipline,classification)=>({id,name:id,category,discipline,classification})
  insert.run(day,JSON.stringify([make('cup','women','cx','CDM'),make('regional','men','cx','C2'),
    make('tour','men','road','2.UWT'),make('other','men','road','2.1')]))
  insert.run('2026-07-08',JSON.stringify([make('future','women','cx','CDM')]))
  const poll=async picks=>(await call('/feed?device=1&picks='+picks,{headers:{Authorization:'Bearer '+reader}})).json()
  assert.equal((await poll('series:worldtour,series:cup,cup')).total,2)
  assert.equal((await poll('series:road,regional')).total,3)
  assert.equal((await poll('series:cup&category=men')).total,0)
  assert.equal((await poll('series:cx&category=women')).total,1)
  assert.equal((await poll('series:missing')).total,0)
})

test('rest-day projections include permitted ranks and only public next-stage facts',async()=>{
  const {sql,call}=fixture()
  const update=sql.prepare('UPDATE agenda SET races=? WHERE day=?')
  update.run(JSON.stringify([{id:'A',rest_day:true}]),day)
  update.run(JSON.stringify([{id:'A',stage:'3',route:'Hill - Town',winner:'Forbidden',result:'Forbidden'}]),'2026-07-08')
  sql.exec("DELETE FROM results WHERE day>='2026-07-07'")
  sql.prepare("UPDATE results SET standings=? WHERE race='A' AND stage=2")
    .run('GC\n1. A\n2. B\n3. C\n4. D\n5. E\n6. F\nPoints\n1. A 90\n2. B 81\n3. C 77')
  const poll=async mode=>(await (await call('/feed?device=1&mode='+mode,
    {headers:{Authorization:'Bearer '+reader}})).json()).races[0]
  const locked=await poll('hidden')
  assert.equal(locked.start_gc.hidden,true)
  assert.doesNotMatch(JSON.stringify(locked),/Forbidden|B 81|classifications|leaders/)
  assert.equal(locked.next_stage.header.badge,'Stage 3')
  const shown=await poll('live')
  assert.equal(shown.start_gc.rows.length,5)
  assert.equal(shown.start_gc.classifications[0].rows[1],'2. B 81')
})

test('the first Liquid frame supplies a fixed mask and a single stage-specific code',async()=>{
  const {Liquid}=await import('liquidjs')
  const engine=new Liquid({strictFilters:true})
  const template=engine.parse(readFileSync('recipe/full.liquid','utf8'))
  const card={stage:'9',status:'scheduled',header:{title:'Tour'},qr_day:'2026-07-06',qr_stage:'8',
    qr_url:'https://example.test/qr',start_gc:{stage:'8',day:'2026-07-06',hidden:true,rows:['1. Forbidden']}}
  const render=()=>engine.renderSync(template,{date:day,total:1,races:[card]}).split('</style>')[1].split('<script>')[0]
  assert.match(render(),/fr-mask[\s\S]*Standings hidden[\s\S]*Yesterday · Stage 8[\s\S]*<img[\s\S]*Unlock results/)
  assert.doesNotMatch(render(),/Forbidden/)
  card.reveal_at=1783424290
  assert.match(render(),/Auto-reveal[\s\S]*<img[\s\S]*Unlock results/)
})

test('Full and studio choose the leading information from the visible lineup',async()=>{
  const {Liquid}=await import('liquidjs')
  const {headingScope,raceHeading,displayHeading}=await import('./studio/heading.js')
  const engine=new Liquid({strictFilters:true})
  const template=engine.parse(readFileSync('recipe/full.liquid','utf8'))
  const classic={name:'Roubaix',category:'men',discipline:'road'}
  const stage={...classic,name:'Tour',stage:'4',route:'Gap - Pau'}
  const cup={name:'UCI World Cup Glasgow',discipline:'cx',cup_round:3,cup_total:12,classification:'CDM',category:'women'}
  const men={...cup,category:'men'}
  const women={...classic,category:'women'}
  const rest={...stage,stage:null,rest_day:true}
  const prologue={...stage,stage:'p'}
  const scope=headingScope([classic,cup])
  const render=(lineup,{quiet=false,total=lineup.length,scope:selection=scope}={})=>{
    const races=lineup.map(r=>({...r,header:raceHeading(r,selection)}))
    const data=quiet?{races:[],total:0,upcoming:{days:1,races}}:{races,total}
    const html=engine.renderSync(template,{date:'2026-03-15',...data})
    const parts=html.split('<div class="fr-head ').slice(1)
    assert.equal(parts.length,lineup.length)
    return parts.map((part,i)=>{
      const read=re=>(part.match(re)?.[1]||'').replace(/<b(?: [^>]*)?>/g,' ').replace(/<[^>]+>/g,'')
      const badge=read(/class="fr-tag [^"]*">(.*?)<\/div>/)||read(/class="fr-number [^"]*">(.*?)<\/span>/)
      const title=read(/class="fr-title [^"]*">(.*?)<\/div>/)
      const meta=read(/class="fr-clip fr-sub [^"]*">(.*?)<\/div>/)
      const studio=displayHeading(lineup[i],selection,lineup)
      // The device always names the cyclocross series the same way.
      const label=text=>lineup[i].discipline==='cx'?text.toUpperCase().replace('CYCLOCROSS · WORLD CUP','WORLD CUP')
        .replace('WORLD CUP','CX WORLD CUP'):text.toUpperCase()
      assert.equal(badge,label(studio.badge))
      if(part.includes('fr-shared')||html.includes('class="fr-meet ')){assert.equal(title,'');assert.equal(meta,'')}
      else if(quiet||lineup.length>1){
        assert.equal(meta,label(studio.context).replace('ROUND ','R'))
        assert.equal(title,studio.title.toUpperCase())
      }
      return {badge,title,meta}
    })
  }
  const badges=(list,o)=>render(list,o).map(h=>h.badge)
  assert.deepEqual(badges([classic],{scope:headingScope([classic])}),[''])
  assert.deepEqual(badges([classic],{total:3}),['MEN'])
  assert.deepEqual(badges([stage,{...stage,stage:'7'}]),['STAGE 4','STAGE 7'])
  assert.deepEqual(badges([women,{...women,name:'Binda'}]),['',''])
  assert.equal(render([stage])[0].title,'GAP → PAU')
  assert.deepEqual(render([stage,women])[0],{badge:'MEN',title:'TOUR',meta:'STAGE 4'})
  assert.equal(render([cup,men])[0].meta,'')
  assert.deepEqual(badges([cup,women]),['ROUND 3/12',''])
  for(const [race,lead] of [[stage,'STAGE 4'],[prologue,'PROLOGUE'],[rest,'REST DAY'],[men,'ROUND 3/12']]){
    assert.deepEqual(badges([race]),[race===men?'CX WORLD CUP':lead])
    for(const partner of [cup,women,{...stage,category:'women'}]){
      for(const quiet of [true,false]){
        const rows=render([{...partner,priority:true,status:'finished'},{...race,secondary:true}],{quiet})
        assert.deepEqual(rows.map(h=>h.badge),['WOMEN','MEN'])
        if(race!==men||partner!==cup)assert.ok(rows[1].meta.startsWith(lead.replace('ROUND ','R')))
        assert.doesNotMatch(rows[1].meta,/\bMEN\b/)
        assert.deepEqual(badges([race,partner],{quiet}),['MEN','WOMEN'])
      }
    }
  }
})

test('device headings follow all nine category and discipline combinations, even on quiet days',async()=>{
  const {feed,sql}=fixture()
  sql.exec('DELETE FROM results; DELETE FROM agenda')
  const insert=sql.prepare('INSERT INTO agenda VALUES(?,?)')
  const cup={id:'A',category:'women',discipline:'cx',name:'UCI World Cup Glasgow',classification:'CDM',cup_round:3,cup_total:12}
  const duo=[cup,{...cup,id:'B',category:'men'}]
  insert.run(day,JSON.stringify(duo))
  insert.run('2026-07-08',JSON.stringify([{...cup,id:'skip',cancelled:true}]))
  insert.run('2026-07-09',JSON.stringify(duo.map(r=>({...r,id:r.id+'2',cup_round:4,name:'UCI World Cup Antwerpen',winner:'secret',qr_url:'secret'}))))
  insert.run('2026-07-10',JSON.stringify(duo.map(r=>({name:'Classic',id:r.id+'3',category:r.category,discipline:'road'}))))
  for(const category of ['all','women','men'])for(const sport of ['all','cx','road']){
    const q='hidden&device=1&priority=women&category='+category+'&discipline='+sport
    const today=await feed(q)
    const preview=await feed(q,undefined,'2026-07-06')
    const rows=preview.upcoming.races
    assert.equal(rows.length,category==='all'?2:1)
    assert.equal(preview.upcoming.day,sport==='road'?'2026-07-10':day)
    assert.ok(!JSON.stringify([today,preview]).includes('secret'))
    if(sport==='road'){assert.equal(today.total,0);continue}
    assert.equal(preview.following.day,'2026-07-09')
    assert.deepEqual(preview.shared,today.shared)
    if(category==='all'){
      assert.equal(today.shared.meeting.title,'Glasgow')
      assert.equal(today.shared.meeting.context,(sport==='all'?'CX · ':'')+'World Cup · Round 3/12')
      assert.equal(today.races[0].category,'women')
      assert.ok(today.races[0].priority)
    }else{
      const [r]=today.races
      assert.equal(r.category,category)
      assert.equal(r.header.badge,'Round 3 of 12')
      assert.doesNotMatch(r.header.context,/men/i)
      assert.ok(!r.priority && !r.next_category)
      assert.equal(r.next_race.category,category)
      assert.equal(r.next_race.day,'2026-07-09')
    }
  }
  assert.equal((await feed('hidden&device=1&picks=A')).races[0].next_race,undefined)
})

test('only matching CX meetings share identity, and common categories appear once',async()=>{
  const {pageHeading,deviceHeading}=await import('./studio/heading.js')
  const scope={categories:true,disciplines:true}
  const a={discipline:'cx',name:'Glasgow',cup_round:4,category:'men'}
  const b={...a,category:'women'}
  for(const change of [{name:'Bari'},{cup_round:3},{discipline:'road'},{classification:'CM'}])
    assert.equal(pageHeading([a,{...b,...change}],scope).meeting,undefined)
  const shared=pageHeading([a,{...a,name:'Bari'}],scope)
  assert.equal(shared.category,'men')
  assert.equal(deviceHeading(a,scope,shared).context,'CX')
  assert.equal(deviceHeading({...b,name:'Tour de France Femmes',discipline:'road',cup_round:null},scope,{}).context,'')
})

test('finale data for the forecast stays out of the device feed',async()=>{
  const {forDevice}=await import('./recipe/device.js')
  const race={distance_km:10,elevation_m:[40,250,1010],finale:{km:40,bearing:[90]}}
  assert.equal('finale' in forDevice(race),false)
  assert.equal('finale' in forDevice({...race,view:'results'}),false)
})
