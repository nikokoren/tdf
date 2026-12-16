function statusSlot(r){
 if(r.cancelled)return ['', 'CANCELLED']
 if(r.rest_day)return null
 if(available(r))return ['', 'FINISHED']
 if(currentPhase(r)>0&&r.finish_local)return ['', 'Awaiting results']
 return startSlot(r)
}
// The same badge and context rules cover the full frame, split and pinned rows.
function heading(r){
 const ids=new Set(s.savedFollow||s.follow)
 const chosen=[...headingEvents.values()].filter(e=>ids.has(e.id))
 return raceHeading(r,headingScope([...chosen,...followToday(),r]))
}
const headingEvents=new Map(days.flatMap(d=>data[d].map(r=>[r.id,r])))
function dayStrip(){
 const n=followToday().length
 const page=n>2&&!pinned()&&!s.solo?'   /   PAGE '+(s.page+1)+' OF '+pageCount():''
 return type(18,26,fmt(s.date,true).toUpperCase(),18,white,360)+
  type(782,26,n+' FOLLOWED RACES TODAY'+page,17,yellow,395,'end')
}
function summit(r){
 if(!r.elevation_m)return course(r)
 const pts=r.elevation_m,d=r.distance_km,finish=passes(r).find(c=>c.km===d)
 if(!finish)return course(r)
 const km=finish?Math.min(d,+finish.length):d
 const steps=finish?Math.min(11,Math.max(3,Math.round(km*100/d))):100
 const part=Array.from({length:steps+1},(_,j)=>{
  const t=Math.max(0,100-100*km/d*(1-j/steps)),lo=Math.floor(t)
  return pts[lo]+(pts[Math.ceil(t)]-pts[lo])*(t-lo)
 })
 const lo=Math.min(...part),hi=Math.max(...part)
 const x=n=>24+n*750/(part.length-1),y=h=>241-186*(h-lo)/Math.max(1,hi-lo)
 let b=''
 for(let i=0;i<5;i++){
  const h=lo+i*(hi-lo)/4
  b+=path('M24 '+y(h)+'H774','none','#505452',1,'stroke-dasharray="3 5"')
 }
 const line=part.map((h,n)=>x(n)+' '+y(h)).join('L')
 b+=path('M24 247L'+line+'V247Z',yellow)
 for(let n=0;n<part.length-1;n++){
  let g=(part[n+1]-part[n])*steps/(km*10)
  if(g>8.5&&finish)b+=path('M'+x(n)+' 247V'+y(part[n])+'L'+x(n+1)+' '+y(part[n+1])+'V247Z',g>=10?'#fa4a22':'#ff9b0b')
  if(finish&&part.length<=15){
   b+=path('M'+x(n)+' 247V'+y(part[n]),'none',ink,2)
   let h=Math.max(y(part[n]),y(part[n+1]))
   b+=type((x(n)+x(n+1))/2,h>212?Math.min(y(part[n]),y(part[n+1]))-8:232,g.toFixed(1)+'%',16,h>212?white:ink,45,'middle','Race')
  }
 }
 b+=checker(739,14,35,23)+path('M774 14V54','none',white,2)
 if(finish){
  b+=flag(42,19,finish.cat)+micro(73,34,'Summit finish',470,yellow)
  b+=type(20,103,finish.grade+'%',78,white,175)+type(201,100,'AVG.',20,grey)
  b+=type(24,139,finish.length+' KM   /   '+finish.height+' M',24,white,390)
 }else b+=micro(24,34,'Course profile   /   '+kind(r),520,yellow)
 for(let n=0;n<=4;n++)b+=type(24+750*n/4,272,n===4?'FINISH':+(km*(4-n)/4).toFixed(1)+' km to go',15,white,145,n===0?'start':n===4?'end':'middle')
 return svg(800,286,b)
}

function upcoming(){
 for(const d of days)if(d>s.date){
  const races=orderRaces(data[d].filter(x=>s.follow.includes(x.id)&&!x.rest_day))
  if(races.length)return {day:d,races}
 }
}
function schedule(r){
 const rows=[]
 for(const d of days)if(d>s.date&&rows.length<4){
  const a=data[d].find(x=>x.id===r.id&&!x.rest_day)
  if(a)rows.push([d,a])
 }
 let b=rect(18,6,764,274,paper)+rect(18,6,764,37,'#292d2b')
 if(!rows.length)b+=type(400,165,'No upcoming stages in your selection',23,ink,720,'middle')
 for(const [x,k] of [[30,'Next up'],[148,'Stage / Route'],[468,'Terrain'],[585,'Distance'],[690,'Start']])b+=micro(x,31,k,130,white)
 rows.forEach(([d,a],i)=>{
  const h=236/rows.length,top=44+h*i,y=top+(h-59)/2
  if(!i)b+=rect(18,top,764,h,s.panel==='color'?yellow:s.panel==='bw'?paper:'#aaa')
  b+=type(30,y+35,fmt(d).toUpperCase(),17,ink,108)+type(148,y+25,stage(a),18,ink,300)+type(148,y+46,a.route||a.name,17,ink,300)
  b+=type(468,y+34,a.terrain?kind(a):'—',18,ink,110)+type(585,y+35,distance(a),18,ink,95)+type(758,y+35,a.start_local?startSlot(a)[1]:'—',19,ink,70,'end')
  if(i<3)b+=path('M18 '+(top+h)+'h764','none','#777')
 })
 return svg(800,286,b)
}

// A simulated finish is independent for each event. No names enter a
// display until the corresponding result is eligible for that display.
const currentPhase=r=>s.phases[r.id]??s.phase
const available=r=>!!r.result&&currentPhase(r)>0
function seenThrough(r,day){
 return Object.keys(s.seen).some(key=>s.seen[key]&&key.endsWith('/'+r.id)&&key.slice(0,10)>=day)
}
const openResult=r=>available(r)&&(s.mode==='live'||seenThrough(r,s.date)||(s.mode==='timed'&&currentPhase(r)===2))
// The offline replay has no publication timestamps. Prior stages use their
// local timetable, conservatively treating missing finish times as end of day.
function simulatedDelayElapsed(entry,r,daysApart){
 const minutes=(clock,fallback)=>{
  if(!clock)return fallback
  const [h,m]=clock.split(':').map(Number)
  return 60*h+m
 }
 const phase=currentPhase(r)
 const now=phase===0?0:minutes(r.finish_local,0)+(phase===2?s.hours*60:0)
 return daysApart*1440+now-minutes(entry.finish_local,1440)>=s.hours*60
}
function previousGC(r){
 for(let j=days.indexOf(s.date)-1;j>=0&&days[j]>=r.start;j--){
  const day=days[j],entry=data[day].find(a=>a.id===r.id)
  if(!entry?.result)continue
  const allowed=s.mode==='live'||seenThrough(r,day)||
    (s.mode==='timed'&&simulatedDelayElapsed(entry,r,(Date.parse(s.date)-Date.parse(day))/86400000))
  const tables=allowed?groups(entry.result):{}
  return {day,through:stage(entry),rest:r.rest_day,rows:tables.GC||[],tables,hidden:!allowed}
 }
}
function protectedDay(r,prior){
 if(openResult(r))return
 if(available(r))return s.date
 if(prior?.hidden&&Date.parse(s.date)-Date.parse(prior.day)<=28*86400000)return prior.day
}
function revealNote(r,day){
 if(!day)return ''
 const entry=data[day].find(a=>a.id===r.id)
 if(s.mode==='timed'){
  if(entry.finish_utc){
   const deadline=new Date(Date.parse(entry.finish_utc)+s.hours*3600000)
   const timeZone=s.zone==='device'?Intl.DateTimeFormat().resolvedOptions().timeZone:s.zone
   if(timeZone!=='venue'){
    const minutes=Number(deadline.toLocaleTimeString('en-GB',{timeZone,minute:'2-digit'}))
    deadline.setUTCMinutes(deadline.getUTCMinutes()+(minutes>=30?60:0)-minutes)
    const clock=deadline.toLocaleTimeString('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'})
    const date=deadline.toLocaleDateString('sv-SE',{timeZone})
    return 'Auto-reveal ~'+clock+(date>s.date?' +1d':'')
   }
  }
  return 'Auto-reveal after '+s.hours+'h'
 }
 return entry.stage?stage(entry)+' results':''
}
function followToday(){return orderRaces(data[s.date].filter(r=>s.follow.includes(r.id)))}
function race(){return data[s.date].find(x=>x.id===s.id)||followToday()[0]||(!s.follow.length&&data[s.date][0])}
function pinned(list=followToday()){return featuredRace(list,s.pin)}
function pageCount(list=followToday()){return pinned(list)?list.length-1:Math.ceil(list.length/2)}
function pageRaces(){
 const list=followToday()
 if(s.solo||list.length<2)return race()?[race()]:[]
 const pin=pinned(list)
 if(pin)return [pin,list.filter(r=>r.id!==pin.id)[s.page]]
 return list.slice(s.page*2,s.page*2+2)
}
function scan(r,day){
 let code=qrcode(0,'M');code.addData('Sim '+day+' '+r.id);code.make()
 return '<button class="reveal" data-day="'+day+'" data-race="'+r.id+'" aria-label="Show results for '+esc(name(r))+' '+day+'">'+code.createSvgTag(3)+'<span>Show results</span></button>'
}
function nextCrossRace(r){
 if(r.discipline!=='cx'||!r.category)return
 for(let i=days.indexOf(s.date)+1;i<days.length;i++){
  const day=days[i]
  const choices=data[day].filter(n=>n.discipline==='cx'&&n.category===r.category&&!n.rest_day
    &&s.follow.includes(n.id)&&(r.classification!=='CDM'||n.classification==='CDM'))
  if(choices.length){
   choices.sort((a,b)=>startInstant(a)-startInstant(b)||a.name.localeCompare(b.name,'en'))
   return scheduleSummary(day,choices[0])
  }
 }
}
function compose(i,edit){
 const active=pageRaces(),r=active[0],[a,b,c]=s.layouts[i]
 if(!r){
  const next=upcoming()
  if(next){
   const away=(Date.parse(next.day)-Date.parse(s.date))/86400000
   let b=type(22,52,fmt(s.date,true).toUpperCase(),19,grey,760)+type(20,129,away===1?'TOMORROW':'IN '+away+' DAYS',64,yellow,760,'start','Race')
   b+=type(22,170,fmt(next.day,true).toUpperCase(),22,white,760)
   next.races.slice(0,2).forEach((r,i)=>{
    const y=212+118*i
    b+='<g transform="translate(0 '+y+')">'+raceBar(r)+'</g>'
   })
   return '<div class="screen">'+svg(800,height(),b)+'</div>'
  }
  const logo=s.panel==='color'?brandLogo():brandLogo('#ffffff','#000000')
  return '<div class="screen">'+svg(800,height(),micro(25,65,fmt(s.date,true),410,yellow)+type(25,height()/2,'No followed races today',40))+
   '<div class="pennant" style="position:absolute;bottom:26px;left:15px;width:78px">'+logo+'</div></div>'
 }
 if(active.length>1){
  if(pinned())return priorityScreen(r,active[1])
  return '<div class="screen">'+svg(800,40,dayStrip())+active.map(compact).join('')+'</div>'
 }
 if(openResult(r))return '<div class="screen">'+resultsScreen(r)+'</div>'
 if(r.rest_day&&!edit&&b!==5){
  const prior=previousGC(r)
  if(prior?.rows.length)return '<div class="screen">'+restSummary(r,prior,a)+'</div>'
 }
 const fallback=b===4&&!passes(r).some(c=>c.km===r.distance_km)
 const sections=[mast(r,fallback?0:a),b===4?summit(r):course(r),footer(r,c,b)]
 return '<div class="screen '+(edit?'editable':'')+'">'+sections.map((v,k)=>'<div class="section '+(edit&&focus===k?'focus':'')+'" data-slot="'+k+'">'+v+'</div>').join('')+'</div>'
}
// Device previews use the panel aspect ratio, with independent ink choices for
// light paper, dark cards, labels and the profile. Preserve the color original.
const panels={
 color:{label:'Color',size:'800 × 480'},
 x:{label:'TRMNL X · 16 grays',size:'1872 × 1404'},
 og:{label:'TRMNL OG · 4 grays',size:'800 × 480'},
 bw:{label:'TRMNL OG · B&W',size:'800 × 480'}
}
const panelLabel=()=>panels[s.panel].label+' · '+panels[s.panel].size
function screen(i,edit=false){
 const html=compose(i,edit)
 return panelColors(html)
}
