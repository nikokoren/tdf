// Exercise the complete checked road calendar without writing to production.
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {roadQueue,saveRoad} from './road-ingest.js'
const sql=new DatabaseSync(':memory:')
for(const f of ['schema.sql','.race-cache/mvp/feed.sql'])sql.exec(readFileSync(f,'utf8'))
sql.exec('DELETE FROM results')
const db={prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)})
})})}
const jobs=[]
for(const day of Object.keys(JSON.parse(readFileSync('planning/road-days.json')))){
  jobs.push(...(await roadQueue(db,day,Date.parse(day+'T23:59Z'))).filter(j=>j.day===day))
}
assert.equal(jobs.length,159)
const response=spawnSync('python3',['-c',`
import json,sys,road_results as road
client=road.wd.Client('.race-cache/mvp',offline=True)
print(json.dumps([road.collect(job,client) for job in json.load(sys.stdin)]))
`],{input:JSON.stringify(jobs),encoding:'utf8'})
assert.equal(response.status,0)
const records=JSON.parse(response.stdout)
let saved=0
for(const result of records){
  if(!result)continue
  if(await saveRoad(db,result,result.groups))saved++
  else console.log('rejected',result.day,result.source)
  assert.equal(await saveRoad(db,result,result.groups),false)
}
console.log(jobs.length,'road days matched,',saved,'verified podiums,',records.filter(r=>!r).length,'missing from Wikidata')
assert.equal(saved,154)
