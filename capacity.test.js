import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {handle} from './worker.js'
import {memo} from './recipe/memo.js'
import {upkeep} from './recipe/upkeep.js'

const origin='https://test.example',day='2026-12-05',hash=s=>createHash('sha256').update(s).digest('hex'),key='a'.repeat(64)
const race=n=>['women','men'].map(category=>({id:category+n,name:'UCI World Cup Venue '+n,category,discipline:'cx',classification:'CDM',cup_round:n,cup_total:12}))
function fixture(env={}){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  sql.prepare('INSERT INTO installs VALUES(?,?)').run(hash(key),'p')
  for(const n of [1,2,3,4,5,6,7,8])sql.prepare('INSERT INTO agenda VALUES(?,?)').run('2026-12-0'+n,JSON.stringify(race(n)))
  const queries=[]
  const db={prepare:q=>({bind:(...a)=>{queries.push(q);return {first:()=>sql.prepare(q).get(...a),all:()=>({results:sql.prepare(q).all(...a)}),run:()=>sql.prepare(q).run(...a)}}})}
  const poll=(query='&user=1',headers={})=>handle(new Request(origin+'/feed?device=1&mode=hidden&discipline=cx'+query,{headers}),db,day,{USER_SALT:'salt',...env})
  const count=table=>sql.prepare('SELECT count(*) n FROM '+table).get().n
  return {sql,db,poll,queries,count}
}
const limiter=max=>{const used={};return {used,limit:async({key})=>({success:(used[key]=(used[key]||0)+1)<=max})}}

test('a second display reuses the season instead of scanning the calendar',async()=>{
  const {poll,queries}=fixture()
  await poll()
  queries.length=0
  assert.equal((await poll('&user=2')).status,200)
  assert.ok(!queries.some(q=>/json_each\(a\.races\)/.test(q)&&!/r\.race IN/.test(q)),queries.find(q=>/json_each\(a\.races\)/.test(q)))
})

test('new results and calendar changes show up on the next refresh',async()=>{
  const {sql,db,count}=fixture()
  let made=0
  const answer=()=>memo(db,'k',async()=>++made)
  assert.deepEqual([await answer(),await answer()],[1,1])
  sql.prepare("INSERT INTO results VALUES('men1',1,'2026-12-01','W','Podium')").run()
  assert.deepEqual([await answer(),await answer()],[2,2])
  sql.prepare("UPDATE results SET standings='Podium 2'").run();assert.equal(await answer(),3)
  sql.prepare("UPDATE agenda SET races='[]' WHERE day=?").run(day);assert.equal(await answer(),4)
  sql.prepare('DELETE FROM agenda WHERE day=?').run(day);assert.equal(await answer(),5)
  assert.equal(count('memo'),1)
})

test('an import that lands while an answer is being made leaves nothing stale',async()=>{
  const {sql,db,count}=fixture()
  const old=await memo(db,'k',async()=>{sql.prepare("INSERT INTO results VALUES('men1',1,'2026-12-01','W','x')").run();return 'old'})
  assert.equal(old,'old')
  assert.equal(count('memo'),0)
  assert.equal(await memo(db,'k',async()=>'new'),'new')
  assert.equal(await memo(db,'none',async()=>undefined),null)
  assert.equal(await memo(db,'none',async()=>'again'),null)
})

test('shared answers hold nothing about a reader',async()=>{
  const {sql,poll}=fixture()
  await poll('&user=4242&display=SECRET')
  const before=JSON.stringify(sql.prepare('SELECT * FROM memo ORDER BY key').all())
  sql.prepare("INSERT INTO progress VALUES(?,'men1',1)").run(hash(key))
  await poll('',{Authorization:'Bearer '+key})
  assert.equal(JSON.stringify(sql.prepare('SELECT * FROM memo ORDER BY key').all()),before)
  assert.doesNotMatch(before,/4242|SECRET/)
})

test('too many refreshes pause one account only',async()=>{
  const POLLS=limiter(3),{poll}=fixture({POLLS})
  for(let i=0;i<3;i++)assert.equal((await poll()).status,200)
  const paused=await poll()
  assert.deepEqual([paused.status,paused.headers.get('Retry-After')],[429,'60'])
  assert.equal((await poll('&user=2')).status,200)
  assert.ok(Object.keys(POLLS.used).every(k=>/^[a-f0-9]{64}$/.test(k)))
})

test('invented accounts stop being created, known ones keep working',async()=>{
  const {poll,count}=fixture({NEW_ACCOUNTS:limiter(2)})
  assert.equal((await poll('&user=1')).status,200)
  assert.equal((await poll('&user=2')).status,200)
  for(let user=3;user<20;user++)assert.equal((await poll('&user='+user)).status,429)
  assert.equal((await poll('&user=1')).status,200)
  assert.equal(count('accounts'),2)
  assert.equal(count('installs'),3)
})

test('a broken limiter never blocks a display',async()=>{
  const broken={limit:async()=>{throw Error('down')}}
  assert.equal((await fixture({POLLS:broken,NEW_ACCOUNTS:broken}).poll()).status,200)
})

test('a visit is noted once a day',async()=>{
  const {poll,queries}=fixture()
  await poll()
  queries.length=0
  await poll()
  assert.ok(!queries.some(q=>/INSERT.*(accounts|installs)/.test(q)))
})

test('QR images can be cached, results and feeds cannot',async()=>{
  const {db,poll}=fixture()
  const image=await handle(new Request(origin+'/qr/'+'b'.repeat(64)),db,day)
  assert.match(image.headers.get('Cache-Control'),/^public, max-age=\d+, immutable$/)
  assert.equal((await poll()).headers.get('Cache-Control'),'private, no-store')
  assert.equal((await handle(new Request(origin+'/results'),db,day)).headers.get('Cache-Control'),'private, no-store')
  assert.equal((await poll('')).headers.get('Cache-Control'),'private, no-store')
})

test('upkeep forgets idle accounts and old codes once a day, never keys',async()=>{
  const {sql,db,poll,count}=fixture()
  await poll('&user=1');await poll('&user=2')
  const readers=sql.prepare('SELECT reader FROM accounts').all().map(r=>r.reader)
  sql.prepare('UPDATE accounts SET seen=? WHERE reader=?').run('2026-01-01',readers[0])
  for(const r of [...readers,hash(key)]){
    sql.prepare("INSERT INTO progress VALUES(?,'men1',1)").run(r)
    sql.prepare('INSERT INTO links VALUES(?,?,?,?,?)').run('new'+r,r,'men1',1,'2026-12-01')
    sql.prepare('INSERT INTO links VALUES(?,?,?,?,?)').run('old'+r,r,'men1',1,'2026-10-01')
  }
  sql.prepare('INSERT INTO links VALUES(?,?,?,?,?)').run('rehearsal',hash(key),'tour',1,'2026-07-24')
  sql.prepare('INSERT INTO replay_links VALUES(?,?,unixepoch())').run('rehearsal','x')
  assert.equal(await upkeep(db,day),true)
  assert.equal(await upkeep(db,day),false)
  assert.deepEqual(sql.prepare('SELECT reader FROM accounts').all().map(r=>r.reader),[readers[1]])
  for(const table of ['installs','progress'])
    assert.deepEqual(sql.prepare('SELECT reader FROM '+table+' ORDER BY reader').all().map(r=>r.reader),[readers[1],hash(key)].sort())
  assert.deepEqual(sql.prepare('SELECT digest FROM links ORDER BY digest').all().map(r=>r.digest),['new'+readers[1],'new'+hash(key),'rehearsal'].sort())
  assert.equal(sql.prepare('SELECT count(*) n FROM rotation_views WHERE reader=?').get(readers[0]).n,0)
  // Coming back simply starts over.
  for(const user of [1,2])assert.equal((await poll('&user='+user)).status,200)
  assert.equal(count('accounts'),2)
})
