import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {handle} from './worker.js'
import {about,sharedAbout} from './recipe/build.js'

const origin='https://test.example',day='2026-07-07',key='a'.repeat(64)
const hash=s=>createHash('sha256').update(s).digest('hex')
function fixture(env={USER_SALT:'test salt'}){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  sql.prepare('INSERT INTO installs VALUES(?,?)').run(hash(key),hash('p'))
  const races=['A','B','C','D'].map((id,i)=>({id,name:'Race '+id,category:i%2?'men':'women',discipline:'road'}))
  sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify(races))
  for(const r of races)sql.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run(r.id,1,day,'winner','Podium\n1. Winner')
  const db={prepare:q=>({bind:(...a)=>({first:()=>sql.prepare(q).get(...a),all:()=>({results:sql.prepare(q).all(...a)}),run:()=>sql.prepare(q).run(...a)})})}
  const poll=(query='',headers={})=>handle(new Request(origin+'/feed?device=1&mode=hidden'+query,{headers}),db,day,env)
  const feed=async(...args)=>(await poll(...args)).json()
  const open=race=>handle(new Request(origin+'/open',{method:'POST',headers:{Origin:origin},body:race.qr_url.split('/').pop()}),db,day,env)
  return {sql,poll,feed,open}
}
const views=feed=>feed.races.map(r=>r.id+':'+r.view).sort()

test('a scan unlocks every display of that account and nobody else’s',async()=>{
  const {feed,open}=fixture()
  const first=await feed('&user=123&display=AAA&picks=A')
  assert.equal(first.races[0].view,'course')
  assert.equal((await open(first.races[0])).status,200)
  assert.deepEqual(views(await feed('&user=123&display=AAA&picks=A')),['A:results'])
  assert.deepEqual(views(await feed('&user=123&display=BBB&picks=A')),['A:results'])
  const stranger=await feed('&user=124&display=AAA&picks=A')
  assert.deepEqual(views(stranger),['A:course'])
  assert.notEqual(stranger.races[0].qr_url,first.races[0].qr_url)
  assert.deepEqual(views(await feed('&picks=A',{Authorization:'Bearer '+key})),['A:course'])
})

test('the database never holds the account ID, display ID or derived token',async()=>{
  const {sql,feed}=fixture()
  const user='987654321',display='QWERTY'
  const link=(await feed('&user='+user+'&display='+display)).races[0].qr_url.split('/').pop()
  const tables=sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name)
  const dump=JSON.stringify(tables.map(t=>sql.prepare('SELECT * FROM '+t).all()))
  for(const secret of [user,display,hash(user),hash('trmnl-user/'+user),link])assert.ok(!dump.includes(secret))
})

test('only a shared Worker accepts an account ID, and bad input is refused',async()=>{
  const {poll}=fixture(),closed=fixture({})
  assert.equal((await closed.poll('&user=123')).status,401)
  assert.equal((await closed.poll('',{Authorization:'Bearer '+key})).status,200)
  for(const user of ['','0','-1','1e5','12 3','abc','{{ trmnl.user.id }}','1'.repeat(13)])
    assert.equal((await poll('&user='+encodeURIComponent(user))).status,401,user)
  assert.equal((await poll()).status,401)
  // An empty header falls back to the account. A wrong key never does.
  assert.equal((await poll('&user=123',{Authorization:'Bearer '})).status,200)
  assert.equal((await poll('&user=123',{Authorization:'Bearer nope'})).status,401)
  assert.equal((await poll('&user=123',{Authorization:'Bearer '+'f'.repeat(64)})).status,401)
})

test('a reader key wins over the account ID and keeps its history',async()=>{
  const {feed,open}=fixture(),auth={Authorization:'Bearer '+key}
  await open((await feed('&picks=A',auth)).races[0])
  assert.deepEqual(views(await feed('&picks=A&user=123&display=AAA',auth)),['A:results'])
  assert.deepEqual(views(await feed('&picks=A&user=123&display=AAA')),['A:course'])
})

test('two displays of one account rotate independently',async t=>{
  const {feed}=fixture()
  let now=0
  t.mock.method(Date,'now',()=>now*1000)
  const page=async query=>(await feed('&user=123'+query)).page
  for(let slot=0;slot<6;slot++){
    now=slot*900
    assert.equal(await page('&display=AAA'),1+slot%2)
    if(slot%2===0)assert.equal(await page('&display=BBB'),1+slot/2%2)
    // Same display, second instance with another filter in the playlist.
    assert.equal(await page('&display=AAA&picks=A,B,C'),1+slot%2)
  }
})

test('the shared recipe describes itself without a key',()=>{
  assert.match(about.description,/Private reader key/)
  assert.doesNotMatch(sharedAbout.description,/key|Worker|reader|private/i)
  for(const bio of [about,sharedAbout])assert.match(bio.description,/Tirreno-Adriatico.*Reach out[\s\S]*CC BY 4\.0<\/a>, values rounded/)
  assert.match(sharedAbout.description,/CC BY 4\.0/)
})

test('leaving out the replay and priority fields shows the same as their defaults',async()=>{
  const {feed}=fixture()
  const strip=async q=>{const {races,...rest}=await feed(q);return JSON.stringify({...rest,races:races.map(({qr_url,...r})=>r)})}
  const full=await strip('&user=5&display=A&priority=auto&replay=today&phase=week&run=1')
  assert.equal(await strip('&user=6&display=A&priority=&replay=&phase=&run='),full)
  assert.equal(await strip('&user=7&display=A'),full)
})
