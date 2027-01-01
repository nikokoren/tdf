import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {cupPreview} from './recipe/cup-preview.js'

const table='Podium\n1. A One\n2. B Two\n3. C Three\nWorld Cup\n1. A One 80\n2. B Two 60\n3. C Three 50'
const event=n=>({id:'round'+n,discipline:'cx',classification:'CDM',category:'men',name:'UCI World Cup X',cup_round:n,cup_total:12})
const run=async seen=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  for(const n of [1,2,3]){
    sql.prepare('INSERT INTO agenda VALUES(?,?)').run('2026-12-0'+n,JSON.stringify([event(n)]))
    sql.prepare('INSERT INTO results VALUES(?,1,?,?,?)').run('round'+n,'2026-12-0'+n,'A One',table)
    if(seen[n-1])sql.prepare('INSERT INTO progress VALUES(?,?,?)').run('reader','round'+n,1)
  }
  const db={prepare:q=>({bind:(...a)=>({first:()=>sql.prepare(q).get(...a),all:()=>({results:sql.prepare(q).all(...a)}),run:()=>sql.prepare(q).run(...a)})})}
  const out=await cupPreview(db,'2027-01-01','2027-01-03',[event(4)],()=>true,'reader','hidden',0)
  return !!out.tables
}

test('opening the latest round opens the earlier ones',async()=>assert.equal(await run([null,null,1]),true))
test('opening an older round leaves later ones hidden',async()=>assert.equal(await run([1,1,null]),false))
test('nothing opened stays hidden',async()=>assert.equal(await run([null,null,null]),false))
