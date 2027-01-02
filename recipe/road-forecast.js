import {oneDay} from './classics.js'
import {limits} from './previews.js'

const window=72*3600000,span=40
const places=r=>Array.isArray(r.finale?.places)&&r.finale.places.length>1&&r.finale.places.length<=10&&
  r.finale.places.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))
// When the riders reach the last 40 km and the line, at the expected average speed.
function finale(r){
  const start=Date.parse(r.start_utc),finish=Date.parse(r.finish_utc),km=r.classic?.km||r.distance_km
  return finish>start&&km>span?{start,finish,from:finish-span*(finish-start)/km}:null
}
const open=(r,now)=>oneDay(r)&&!r.cancelled&&places(r)&&Array.isArray(r.finale.bearing)&&finale(r)&&
  finale(r).start>now&&finale(r).start-now<=window

export async function dueFinales(db,today,now){
  const {results}=await db.prepare(`SELECT day,races FROM agenda
    WHERE day BETWEEN ?1 AND date(?1,'+4 days') ORDER BY day`).bind(today).all()
  return results.flatMap(({day,races})=>JSON.parse(races).filter(r=>open(r,now)&&
    now-(r.finale_forecast?.checked||0)>=(finale(r).start-now<=86400000?1:3)*3600000).map(r=>({
      race:r.id,day,places:r.finale.places,from:new Date(finale(r).from).toISOString(),to:new Date(finale(r).finish).toISOString()})))
}

export async function publishFinale(db,item,now=Date.now()){
  const {race,day,weather}=item
  if(typeof race!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)||!weather||typeof weather!=='object'||
    Object.keys(weather).length!==Object.keys(limits).length||
    !Object.entries(limits).every(([key,[lo,hi]])=>Number.isFinite(weather[key])&&weather[key]>=lo&&weather[key]<=hi))return false
  const row=await db.prepare(`SELECT e.key idx,e.value event FROM agenda a JOIN json_each(a.races) e
    WHERE a.day=? AND json_extract(e.value,'$.id')=?`).bind(day,race).first()
  if(!row||!open(JSON.parse(row.event),now))return false
  const path='$['+row.idx+']'
  return !!await db.prepare(`UPDATE agenda SET races=json_set(races,?1,
    json_patch(json_extract(races,?1),?2)) WHERE day=?3 AND json_extract(races,?1)=?4 RETURNING day`)
    .bind(path,JSON.stringify({finale_forecast:{...weather,checked:now}}),day,row.event).first()
}
