import test from 'node:test'
import assert from 'node:assert/strict'
import {cupPreview} from './recipe/cup-preview.js'

const table='Podium\n1. A One\n2. B Two\n3. C Three\nWorld Cup\n1. A One 80\n2. B Two 60\n3. C Three 50'
const event=n=>({discipline:'cx',classification:'CDM',category:'men',name:'UCI World Cup X',cup_round:n,cup_total:12})
const run=async seen=>{
  const rows=[1,2,3].map(n=>({day:'2026-12-0'+n,event:JSON.stringify(event(n)),stage:1,standings:table,seen:seen[n-1],at:0}))
  const db={prepare:()=>({bind:()=>({all:async()=>({results:rows})})})}
  const out=await cupPreview(db,'2027-01-01','2027-01-03',[event(4)],()=>true,'reader','hidden',0)
  return !!out.tables
}

test('opening the latest round opens the earlier ones',async()=>assert.equal(await run([null,null,1]),true))
test('opening an older round leaves later ones hidden',async()=>assert.equal(await run([1,1,null]),false))
test('nothing opened stays hidden',async()=>assert.equal(await run([null,null,null]),false))
