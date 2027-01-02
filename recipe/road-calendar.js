// One-day road races that go into the calendar by hand: the coming season and
// the two 2026 races used as replays. Stage races are added later in 2027.
import {readFileSync} from 'node:fs'

const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'))
export function roadDays(){
  const days={}
  for(const r of read('road-2027.json').races)(days[r.start]??=[]).push(r)
  for(const [day,races] of Object.entries(read('road-replays.json'))){
    days[day]=races.map(({finale_of,...r})=>finale_of?{...r,finale:races.find(o=>o.category===finale_of).finale}:r)
  }
  return days
}
// Same id replaces the old entry, everything else on that day stays.
export function mergeDay(existing,incoming){
  const ids=new Set(incoming.map(r=>r.id))
  return [...existing.filter(r=>!ids.has(r.id)),...incoming]
}
