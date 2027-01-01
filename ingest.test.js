import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {SignJWT,generateKeyPair} from 'jose'
import {authorized,ingest,pending,storeResult} from './recipe/ingest.js'

test('only this hosted main-branch workflow can publish',async()=>{
  const {privateKey,publicKey}=await generateKeyPair('RS256')
  const audience='https://test.example/ingest'
  const claims={repository_owner_id:'24648429',repository_id:'1497737719',repository:'nikokoren/tdf',ref:'refs/heads/main',
    workflow_ref:'nikokoren/tdf/.github/workflows/ingest.yml@refs/heads/main',event_name:'schedule',
    runner_environment:'github-hosted',sub:'repo:nikokoren/tdf:ref:refs/heads/main'}
  const signed=overrides=>new SignJWT({...claims,...overrides}).setProtectedHeader({alg:'RS256'})
    .setIssuer('https://token.actions.githubusercontent.com').setAudience(audience)
    .setIssuedAt().setNotBefore('0s').setExpirationTime('5m').sign(privateKey)
  assert.ok(await authorized(await signed({}),audience,publicKey))
  for(const patch of [{ref:'refs/heads/dev'},{repository_id:'123'},{repository_owner_id:'999'},{workflow_ref:'other'},
                      {event_name:'pull_request'},{runner_environment:'self-hosted'}])
    assert.equal(await authorized(await signed(patch),audience,publicKey),false)
  assert.equal(await authorized(await signed({}),audience+'/other',publicKey),false)
  assert.equal((await ingest(new Request(audience),null,'',{INGEST_AUDIENCE:audience})).status,403)
})

test('only mapped started races in the two-day window, one immutable podium and one dated enrichment',async()=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  const db={prepare:q=>({bind:(...args)=>({
    first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)})
  })})}
  const day='2026-12-19'
  const race={id:'cx:test',discipline:'cx',category:'women',classification:'CDM',start_utc:day+'T12:00Z'}
  sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify([race]))
  const now=Date.parse(day+'T14:00Z')
  assert.deepEqual(await pending(db,day,now),[])
  sql.prepare('INSERT INTO cx_sources VALUES(?,?,?,0)').run(race.id,day,'123')
  assert.deepEqual(await pending(db,day,now-7200000),[])
  assert.deepEqual(await pending(db,'2026-12-22',now),[])
  const [job]=await pending(db,'2026-12-21',now)
  const podium=['Example A','Example B','Example C']
  const cup=podium.map((name,i)=>[name,100-i])
  assert.equal(await storeResult(db,job,{podium:['A','A','A']}),false)
  assert.equal(await storeResult(db,job,{podium:['<script>',...podium.slice(1)]}),false)
  assert.equal(await storeResult(db,{...job,source:'99'},{podium}),false)
  assert.equal(await storeResult(db,job,{podium}),true)
  sql.exec('UPDATE published SET at=123')
  const [partial]=await pending(db,day,now)
  assert.ok(partial.partial)
  assert.equal(await storeResult(db,partial,{podium,cup:cup.toReversed()}),false)
  assert.equal(await storeResult(db,partial,{podium:[podium[0],podium[2],podium[1]],cup}),false)
  assert.equal(await storeResult(db,partial,{podium,cup}),true)
  assert.equal(await storeResult(db,job,{podium,cup}),false)
  assert.equal(sql.prepare('SELECT at FROM published').get().at,123)
  assert.deepEqual(await pending(db,day,now),[])
})

import {publishProgramme,previewFields} from './recipe/previews.js'
test('programme patches only one future mapped start and expires forecasts',async()=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  const db={prepare:q=>({bind:(...args)=>({first:()=>sql.prepare(q).get(...args)})})}
  const day='2026-12-26', now=Date.parse('2026-12-23T12:40Z')
  const rows=['women','men'].map(category=>({id:'cx:'+category,name:'UCI World Cup Gavere',
    discipline:'cx',classification:'CDM',category}))
  sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify(rows))
  sql.prepare('INSERT INTO cx_sources VALUES(?,?,?,0)').run(rows[0].id,day,'18702')
  const item={category:'women',venue:'Gavere',day,source:'18702',start_utc:day+'T12:40:00+00:00',
    weather:{temp_c:4,wind_kmh:9,gust_kmh:15,direction_deg:270,rain_pct:20,precip_mm:0,prior_48h_mm:4}}
  for(const patch of [{venue:'Namur'},{category:'men'},{day:'2026-12-27'},{source:'18701'},
    {weather:{...item.weather,winner:'hidden'}},{weather:{...item.weather,temp_c:null}}])
    assert.equal(await publishProgramme(db,{...item,...patch},now),false)
  assert.equal(await publishProgramme(db,item,now-1),false)
  const entries={kind:'start',count:50,days:['2026-12-20'],riders:[{name:'A Rider',places:[3],birth_year:1980}]}
  assert.equal(await publishProgramme(db,{...item,entries:{...entries,days:[day]}},now),false)
  const full={...entries,individual:true,days:['2026-11-27','2026-11-29','2026-12-13','2026-12-19','2026-12-20'],
    riders:[{name:'A Rider',places:[0,31,'DNF','DSQ',1]}]}
  assert.ok(await publishProgramme(db,{...item,entries:full},now))
  for(const places of [[0,31,0,1,1],[0,31,'DNS',2,1],[0,31,2,1,201]])
    assert.equal(await publishProgramme(db,{...item,entries:{...full,riders:[{name:'A Rider',places}]}},now),false)
  assert.ok(await publishProgramme(db,{...item,entries},now))
  const [a,b]=JSON.parse(sql.prepare('SELECT races FROM agenda').get().races)
  assert.equal(a.start_local,'13:40')
  assert.equal(a.entry_preview.riders[0].birth_year,undefined)
  assert.equal(previewFields(a,now).entry_preview,undefined)
  assert.equal(previewFields(a,now).circuit.year,2026)
  assert.deepEqual(previewFields(a,now).previous_lap,{year:'2025',km:2.8})
  assert.equal(previewFields({...a,start_day:'2025-12-26'},now).previous_lap,undefined)
  assert.deepEqual(b,rows[1])
  assert.equal(previewFields(a,now).weather.temp_c,4)
  assert.equal(previewFields({...a,start_utc:day+"T14:10:00+00:00"},now).weather,undefined)
  assert.equal(previewFields(a,now+13*3600000).weather,undefined)
  assert.equal(await publishProgramme(db,item,Date.parse(day+'T15:00Z')),false)
})

import {roadQueue,saveRoad,passages} from './recipe/road-ingest.js'
test('road jobs match edition, category and stage and never overwrite a result',async()=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  const db={prepare:q=>({bind:(...args)=>({
    first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)})
  })})}
  const day='2026-07-04'
  const race={id:'road:test',name:'Tour de France',stage:'1',category:'men',discipline:'road'}
  sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify([
    race,{...race,id:'other',stage:'2'},{...race,id:'women',category:'women'},{...race,id:'cancel',cancelled:true}
  ]))
  const jobs=await roadQueue(db,day,Date.parse(day+'T15:00Z'))
  assert.deepEqual(jobs.map(j=>j.race),[race.id])
  const podium=['1. A Rider','2. B Rider','3. C Rider']
  assert.equal(await saveRoad(db,jobs[0],{Podium:podium,Other:['1. D']}),false)
  assert.ok(await saveRoad(db,jobs[0],{Podium:podium}))
  assert.equal(await saveRoad(db,jobs[0],{Podium:podium}),false)
  assert.equal((await roadQueue(db,day,Date.now())).length,0)
  assert.equal(passages({cobbles:[{name:'Arenberg'}]}),undefined)
})

import {duePreviews} from './recipe/previews.js'
test('a late runner catches up without refetching fresh forecasts',async()=>{
  const now=Date.parse('2026-12-21T08:15Z')
  const rows=[1,3,4,5,9].map((n,i)=>({day:'2026-12-'+(21+n),races:JSON.stringify([{
    discipline:'cx',classification:'CDM',start_utc:new Date(now+n*86400000).toISOString(),programme_checked:now-[2,2,7,3,9][i]*3600000,
    forecast:{checked:now-[2,2,7,30,9][i]*3600000}}])}))
  const db={prepare:()=>({bind:()=>({all:()=>({results:rows})})})}
  assert.deepEqual(await duePreviews(db,'2026-12-21',now),['2026-12-22','2026-12-25'])
})

import {cupPreview} from './recipe/cup-preview.js'
test('Cup countdown filters future rounds and requires all contributing results per category',async()=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  const db={prepare:q=>({bind:(...args)=>({first:()=>sql.prepare(q).get(...args),run:()=>sql.prepare(q).run(...args),all:()=>({results:sql.prepare(q).all(...args)})})})}
  const pair=n=>['women','men'].map(category=>({category,id:category+n,discipline:'cx',
    name:'UCI World Cup Venue '+n,classification:'CDM',cup_round:n,cancelled:n===5}))
  for(const n of [1,2,3,4,5,6,7,8,9]){
    const day='2026-12-0'+n
    sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify(pair(n)))
    if(n<3)for(const r of pair(n))sql.prepare('INSERT INTO results VALUES(?,?,?,?,?)')
      .run(r.id,1,day,'Secret','World Cup\n1. A Rider 100\n2. B Rider 100\n3. C Rider 82')
  }
  sql.exec("UPDATE published SET at=100 WHERE race!='men2'")
  const preview=(mode,reader='one',events=pair(3))=>cupPreview(db,'2026-12-03','2026-12-03',
    events,r=>r.cup_round!==4,reader,mode,101)
  const women={...pair(3)[0],start_utc:new Date(Date.now()+3600000).toISOString(),
    entry_preview:{kind:'entry',count:80,checked:Date.now(),days:['2026-12-01','2026-12-02'],
      riders:[{name:'Secret Entry',places:[2,0]}]}}
  assert.equal((await preview('hidden','one',[women])).forms,undefined)
  assert.equal((await preview('timed','one',[women])).forms[0].riders[0].name,'Secret Entry')
  women.entry_preview.checked-=4*3600000
  assert.equal((await preview('live','one',[women])).forms,undefined)
  women.entry_preview.checked=Date.now()
  women.entry_preview.days[0]='2026-11-30'
  assert.equal((await preview('live','one',[women])).forms,undefined)
  const hidden=await preview('hidden')
  assert.deepEqual(hidden.dates.map(r=>r.venue),['Venue 6','Venue 7','Venue 8'])
  assert.doesNotMatch(JSON.stringify(hidden),/Secret|Rider|tables/)
  assert.deepEqual((await preview('timed')).tables.map(t=>t.category),['women'])
  assert.deepEqual((await preview('live')).tables[0].leaders.map(r=>r.gap),[0,0,18])
  sql.exec("INSERT INTO progress VALUES('one','men2',1)")
  // Opening the latest round opens the earlier ones, per category.
  assert.deepEqual((await preview('hidden')).tables.map(t=>t.category),['men'])
  assert.equal((await preview('hidden','two')).tables,undefined)
  assert.equal((await preview('hidden','one',[pair(3)[0]])).tables,undefined)
  sql.exec("UPDATE results SET standings='Podium' WHERE race='men2'")
  assert.equal((await preview('live')).tables.length,1)
  assert.equal(await preview('live','one',[{...pair(3)[0],classification:'CM'}]),undefined)
})

import {cxPanels} from './recipe/cx-panels.js'
test('CX countdown prioritizes available content and exits rotation on the first finish',()=>{
  const now=Date.parse('2026-12-23T12:40Z')
  const rows=['women','men'].map((category,i)=>({category,classification:'CDM',
    start_local:i?'15:10':'13:40',start_utc:i?'2026-12-26T14:10Z':'2026-12-26T12:40Z',
    features:['Climbs'],circuit:{line:'0,0 1,1'},weather:{temp_c:3},status:'scheduled'}))
  const options={dates:[{day:'2026-12-27'}],tables:[{category:'women'}],forms:[{category:'men'}]}
  const unmapped={...rows[0],circuit:undefined}
  assert.deepEqual(cxPanels([unmapped],null,null,false,now),['weather'])
  assert.deepEqual(cxPanels([{...unmapped,status:'awaiting'}],null,null,true,now),['times'])
  const plan=(at=now,day=false)=>cxPanels(rows,{meeting:{}},options,day,at)
  assert.deepEqual(plan(now-1),['season','course','times','points-women'])
  assert.deepEqual(plan(),['times','course','form-men','times','season','points-women'])
  assert.equal(plan(now+5400000)[0],'weather')
  assert.equal(cxPanels(rows,{},options,false,now),undefined)
  const morning=Date.parse('2026-12-26T07:00Z')
  assert.deepEqual(plan(morning,true),['weather','course','weather','form-men'])
  options.forms.push({category:'women'})
  assert.deepEqual(plan(morning,true),['weather','course','weather','form-men','weather','form-women'])
  rows[0].status='start_passed'
  assert.deepEqual(plan(morning,true),['course','weather'])
  delete rows[1].weather
  assert.deepEqual(plan(morning,true),['course','times'])
  rows[0].status='finished'
  assert.equal(plan(morning,true),undefined)
})

import {titleScenario} from './recipe/cup-preview.js'
test('elite points scenarios leave countbacks open',()=>{
  assert.equal(titleScenario(81,2),'TITLE SECURED')
  assert.equal(titleScenario(80,2),'LEADER CLINCHES WITH WIN')
  assert.equal(titleScenario(30,2),'80 PTS AVAILABLE')
  assert.equal(titleScenario(31,2),'LEADER CLINCHES WITH WIN')
  assert.equal(titleScenario(0,1),'LEADER CLINCHES WITH WIN')
})
test('Worlds gets a championship schedule and course only',async()=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  const db={prepare:q=>({bind:(...args)=>({first:()=>sql.prepare(q).get(...args)})})}
  const day='2027-01-31',now=Date.parse('2027-01-28T15:00Z')
  const race={id:'cx:men',category:'men',discipline:'cx',classification:'CM',name:'UCI World Championships Oostende'}
  sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify([race]))
  sql.prepare('INSERT INTO cx_sources VALUES(?,?,?,0)').run(race.id,day,'18829')
  const item={category:'men',source:'18829',venue:'Oostende',day,start_utc:day+'T14:10:00+00:00'}
  assert.equal(await publishProgramme(db,{...item,venue:'Gavere'},now),false)
  assert.equal(await publishProgramme(db,item,now),true)
  const [event]=JSON.parse(sql.prepare('SELECT races FROM agenda').get().races)
  assert.equal(event.start_local,'15:10')
  const extra=previewFields(event,now)
  assert.equal(extra.circuit.year,2027)
  assert.deepEqual(cxPanels([{...event,...extra}],null,null,false,now),['times','course'])
})
