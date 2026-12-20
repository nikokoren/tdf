// Replay real organizer pages into isolated SQLite, without production keys.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {pending,storeResult} from './ingest.js'

const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('schema.sql','utf8'))
const db={prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)})
})})}
for(const [date,id] of [['2026-12-19',18677],['2026-12-20',18683]]){
  const events=['men','women'].map((category,i)=>{
    const race='cx:test:'+String(id+i)
    sql.prepare('INSERT INTO cx_sources VALUES(?,?,?,0)').run(race,date,String(id+i))
    return {id:race,category,discipline:'cx',classification:'CDM',start_utc:date+'T12:00Z'}
  })
  sql.prepare('INSERT INTO agenda VALUES(?,?)').run(date,JSON.stringify(events))
}
const jobs=await pending(db,'2026-12-20',Date.parse('2026-12-20T21:00Z'))
assert.equal(jobs.length,4)
const read=spawnSync('python3',['-c',`
import ingest, sys, json, contextlib
catalog=ingest.schedule()
with contextlib.redirect_stdout(sys.stderr):
    data=[ingest.collect(j,catalog[j['source']]) for j in json.load(sys.stdin)]
print(json.dumps(data))
`],{input:JSON.stringify(jobs),encoding:'utf8'})
assert.equal(read.status,0,'Organizer replay failed')
const data=JSON.parse(read.stdout)
for(const [i,job] of jobs.entries()){
  assert.ok(await storeResult(db,job,data[i]))
  assert.equal(await storeResult(db,job,data[i]),false)
  console.log(job.day,job.category,'podium verified',data[i].cup?'with dated table':'without table')
}
assert.equal(sql.prepare('SELECT count(*) AS n FROM published').get().n,4)
