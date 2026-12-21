// Exercise the review catalogue through the real request handler and Liquid.
// Only public schedule fields and fictional results enter this in-memory database.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {Liquid} from 'liquidjs'
import {handle} from '../worker.js'
import {phoneBody,phoneStyle} from '../studio/phone.js'
import {brandLogo} from '../studio/brand.js'
import {groups} from '../studio/standings.js'

const read=file=>readFileSync(file,'utf8')
const dir='.race-cache/scenarios'
mkdirSync(dir,{recursive:true})
const data=JSON.parse(read('studio/review-schedule.json'))
const panels=Object.fromEntries(['color','x','og','bw'].map(k=>[k,{label:k}]))
const cases=runInNewContext(read('studio/fictional.js')+'\n'+read('studio/cases.js')+
  '\ncases.map(c=>({...c,state:stateFor(c,"color")}))',{data,days:Object.keys(data).sort(),panels,base:[]})
const engine=new Liquid({strictFilters:true})
const templates={full:engine.parse(read('recipe/full.liquid'))}
if(process.argv[2])templates.previous=engine.parse(read(process.argv[2]))
const token='9'.repeat(64),origin='https://flamme-rouge-0123456789.trmnl-personal.example'
const hash=createHash('sha256').update(token).digest('hex')
const clock=Date.now
for(const c of cases){
  if(c.options)continue
  if(c.phone){
    const sample={name:'Tour de France · Men',day:'Stage 19 · 24 July 2026',tables:groups(data['2026-07-24'][0].result)}
    writeFileSync(dir+'/'+c.id+'.html','<style>'+phoneStyle()+'</style><div class="fr-phone">'+phoneBody(c.phone,brandLogo(),sample)+'</div>')
    continue
  }
  const s=c.state
  const sql=new DatabaseSync(':memory:')
  sql.exec(read('schema.sql'))
  sql.prepare('INSERT INTO installs VALUES(?,?)').run(hash,'a'.repeat(64))
  const db={prepare:q=>({bind:(...args)=>({
    first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)}),run:()=>sql.prepare(q).run(...args)
  })})}
  const now=Date.parse(s.date+(s.phase||Object.keys(s.phases).length?'T19:00Z':'T06:00Z'))
  Date.now=()=>now
  for(const day of Object.keys(data).sort()){
    const agenda=[]
    for(const entry of data[day]){
      let {result,exampleCircuit,...r}=entry
      const phase=s.phases[r.id]??s.phase
      if(r.id===s.follow[0]){
        if(day===s.date){
          if(c.omit==='profile')delete r.elevation_m
          if(c.omit==='zone')delete r.start_utc
          if(c.omit==='result')result=null
          if(c.omit==='gc')result=result.split('\nGC')[0]
          if(c.omit==='jerseys')result=result.split('\nPoints')[0]
        }
        if(c.omit==='previous'&&day==='2026-07-23')result=result.split('\nGC')[0]
      }
      r.id=String(r.id)
      agenda.push(r)
      if(!result||day>s.date||(day===s.date&&!phase))continue
      const id=Math.floor(Date.parse(day)/86400000)
      sql.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run(r.id,id,day,'Example',result)
      const at=day<s.date?Date.parse(r.finish_utc||day+'T16:00Z'):now-(phase===2?s.hours+1:0.6)*3600000
      sql.prepare('UPDATE published SET at=? WHERE race=? AND stage=?').run(at/1000,r.id,id)
      if(s.seen[day+'/'+r.id])sql.prepare('INSERT OR REPLACE INTO progress VALUES(?,?,?)').run(hash,r.id,id)
    }
    sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify(agenda))
  }
  const params=new URLSearchParams({device:1,picks:s.solo?s.id:s.follow.join(','),priority:s.pin||'auto',
    page:s.page+1,mode:s.mode,hours:s.hours})
  const response=await handle(new Request(origin+'/feed?'+params,{headers:{Authorization:'Bearer '+token}}),db,s.date)
  if(!response.ok)throw Error(c.id+' '+response.status)
  const payload=await response.json()
  for(const race of payload.races){
    if(race.qr_url){
      const svg=await (await handle(new Request(race.qr_url),db,s.date)).text()
      race.qr_url='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')
    }
    if(race.start_gc?.hidden&&(race.start_gc.rows||race.start_gc.leaders))throw Error('Protected GC '+c.id)
    if(race.view!=='results'&&race.tables)throw Error('Protected results '+c.id)
  }
  sql.close()
  const ctx={...payload,trmnl:{user:{time_zone_iana:s.zone==='venue'?'':s.zone}}}
  writeFileSync(dir+'/'+c.id+'.json',JSON.stringify(ctx))
  for(const [name,template] of Object.entries(templates)){
    writeFileSync(dir+'/'+name+'-'+c.id+'.html',engine.renderSync(template,ctx))
  }
}
Date.now=clock
writeFileSync(dir+'/cases.json',JSON.stringify(cases))
console.log('Rendered',cases.filter(c=>!c.options).length,'display and phone states')
