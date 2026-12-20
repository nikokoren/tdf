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
