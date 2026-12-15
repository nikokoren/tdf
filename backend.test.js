import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {calendarDay, handle} from './worker.js'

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
  assert.doesNotMatch(await (await call('/results')).text(),/secret|GC/)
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
  assert.deepEqual(races[0].start_gc,{day:'2026-07-06',rows:['1. Leader','2. Chaser +1','3. Third +2']})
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
