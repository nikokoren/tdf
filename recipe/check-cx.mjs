// Run only against an isolated, private schedule and results snapshot.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {Liquid} from 'liquidjs'
import {handle} from '../worker.js'
import {cxPanels} from './cx-panels.js'
const root='.race-cache/cx-replay/'
mkdirSync(root,{recursive:true})
const [agenda,results]=JSON.parse(read('.race-cache/koksijde.json'))
const liquid=new Liquid({strictFilters:true}),template=liquid.parse(read('recipe/full.liquid','utf8'))
const day='2026-12-20', origin='https://test.example',token='d'.repeat(64)
const reader=createHash('sha256').update(token).digest('hex')
const events=JSON.parse(agenda.results.find(x=>x.day===day).races)
assert.equal(events.length,2)
assert.ok(events.every(r=>r.name==='UCI World Cup Koksijde'&&r.start_utc))
const sql=new DatabaseSync(':memory:')
sql.exec(read('schema.sql','utf8'))
for(const row of agenda.results)sql.prepare('INSERT INTO agenda VALUES(?,?)').run(row.day,row.races)
sql.prepare('INSERT INTO installs VALUES(?,?)').run(reader,'test')
const db={prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)}),run:()=>sql.prepare(q).run(...args)
})})}
const fixture=new Map()
for(const event of events){
 const result=results.results.find(x=>x.race===event.id)
 assert.ok(result.standings.includes('World Cup'))
 fixture.set(event.category,result)
}
const time=s=>Date.parse(day+'T'+s+':00Z')
const publication={women:time('13:40'),men:time('15:20')}
const original=Date.now
let checks=0
const save=(name,data)=>{
 const html=liquid.renderSync(template,{...data,trmnl:{user:{time_zone_iana:'Europe/Vienna'}}})
 assert.equal((html.match(/alt="Unlock results"/g)||[]).length,data.races.filter(r=>r.qr_url).length)
 write(root+name+'.html',html)
 checks++
}
for(const mode of ['live','timed','hidden'])for(const category of ['all','women','men','pinWomen','pinMen']){
 sql.exec('DELETE FROM results;DELETE FROM published;DELETE FROM progress;DELETE FROM links;DELETE FROM rotation_views')
 const prefix=mode+'-'+category+'-'
 const pin=category.startsWith('pin')?category.slice(3).toLowerCase():null
 const feed=async(date=day)=>{
  const response=await handle(new Request(origin+'/feed?device=1&mode='+mode+'&hours=3&category='+(pin?'all&priority='+pin:category)+'&discipline=cx&tz=Europe%2FVienna',
    {headers:{Authorization:'Bearer '+token}}),db,date)
  assert.equal(response.status,200)
  return response.json()
 }

 for(const [label,clock] of Object.entries({morning:'08:00',course:'08:15',start:'12:41',between:'13:45',second:'14:15',finish:'15:25',firstTimer:'16:45',elapsed:'18:25'})){
  Date.now=()=>time(clock)
  for(const [key,r] of fixture)if(Date.now()>=publication[key]){
   sql.prepare('INSERT OR IGNORE INTO results VALUES(?,?,?,?,?)').run(r.race,r.stage,r.day,r.winner,r.standings)
   sql.prepare('UPDATE published SET at=? WHERE race=?').run(publication[key]/1000,r.race)
  }
  const data=await feed()
  assert.equal(data.total,pin||category==='all'?2:1)
  if(pin)assert.equal(data.races[0].category,pin)
  for(const r of data.races){
   const at=publication[r.category],done=Date.now()>=at
   const allowed=done&&(mode==='live'||mode==='timed'&&Date.now()>=at+10800000)
   assert.equal(!!r.qr_url,done&&!allowed)
   assert.equal(!!r.tables,allowed)
   if(allowed)assert.equal(r.tables['World Cup'].length,3)
   else assert.ok(!JSON.stringify(r).includes(fixture.get(r.category).winner),'spoiler')
   if(done)assert.equal(r.status,'finished')
   if(r.qr_url){
    const url=new URL(r.qr_url)
    const image=await handle(new Request(url),db,day)
    assert.equal(image.status,200)
    write(root+url.pathname.split('/').pop()+'.svg',await image.text())
   }
  }
  save(prefix+label,data)
  if(label==='finish'&&mode!=='live'){
   const r=data.races[0]
   const res=await handle(new Request(origin+'/open',{method:'POST',headers:{Origin:origin},body:r.qr_url.split('/').pop()}),db,day)
   assert.equal(res.status,200)
   const scanned=await feed()
   assert.equal(scanned.races.filter(x=>x.view==='results').length,1)
   assert.equal(scanned.races.find(x=>x.category===r.category).view,'results')
   save(prefix+'scan',scanned)
   sql.exec('DELETE FROM progress')
  }
 }
 for(const [date,label] of [['2026-12-21','next'],['2026-12-24','near'],['2026-12-25','eve'],['2026-12-26','gavere'],['2026-12-27','namur'],['2026-12-29','besancon']]){
  Date.now=()=>Date.parse(date+'T08:00Z')
  const data=await feed(date)
  assert.equal(data.cx_slide.single_category,['women','men'].includes(category))
  assert.equal(data.cx_slide.panel,label==='next'?'season':'times')
  if(!data.total)assert.equal(data.upcoming.day,'2026-12-26')
  else assert.equal(data.races[0].header.title.toLowerCase().replace('ç','c'),label)
  save(prefix+label,data)
 }
}
for(const delay of [3,6,12,24]){
 sql.exec('DELETE FROM progress')
 for(const category of ['women','men']){
  const when=publication[category]+delay*3600000
  for(const delta of [-1000,0]){
   Date.now=()=>when+delta
   const response=await handle(new Request(origin+'/feed?device=1&mode=timed&hours='+delay+'&category='+category,
    {headers:{Authorization:'Bearer '+token}}),db,day)
   const {races:[r]}=await response.json()
   assert.equal(!!r.tables,delta===0)
   assert.equal(!!r.qr_url,delta<0)
  }
 }
}
Date.now=original
const pair=events.map(r=>({...r,features:['Sand'],weather:{},status:'scheduled'}))
const playlist=(hours)=>cxPanels(pair,{meeting:{}},{forms:[{category:'women'}]},false,Date.parse(pair[0].start_utc)-hours*3600000)
assert.ok(playlist(72).includes('weather'))
assert.ok(!playlist(73).includes('weather'))
assert.ok(!playlist(97).includes('form-women'))
assert.ok(playlist(24).includes('form-women'))


// Exercise panels whose data is deliberately absent in the protected replay.
const worlds={classification:'CM',name:'UCI World Championships Oostende',category:'women',
  start_day:'2027-01-30',start_utc:'2027-01-30T14:10Z',start_local:'15:10'}
const {previewFields}=await import('./previews.js')
Object.assign(worlds,previewFields(worlds))
const example=(races,panel,cup)=>save('preview-'+panel+'-'+races[0].classification,{
  races:[],upcoming:{races,days:2,day:races[0].start_day},cup,cx_slide:{panel,position:1,total:4}})
for(const panel of ['times','course'])example([worlds],panel)
const sample=events.map(r=>({...r,...previewFields(r),weather:{wind_kmh:28,prior_48h_mm:12.4,temp_c:4,rain_pct:90}}))
example(sample,'weather')
example(sample,'course')
const riders=['Rider One','Rider Two','Rider Three'].map((name,i)=>({name,points:390-i,gap:i,places:[0,31,'DNF','DSQ',1]}))
example(sample,'form-men',{forms:[{category:'men',count:93,kind:'entry',individual:true,riders}]})
example(sample,'points-men',{tables:[{category:'men',round:11,as_of:day,scenario:'LEADER CLINCHES WITH WIN',leaders:riders}]})
console.log(checks,'isolated feed and Liquid checks passed')
