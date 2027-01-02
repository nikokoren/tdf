// One-day road races. Everything the four templates draw is worked out here:
// expected times, the graph of the last 40 km, which climb names fit and the
// pages of the week before. The templates only place it on the screen.

const SPAN=40
// Width of one letter in percent of the graph, widest screen of each group.
// A template names the group it uses for a screen on its side and upright.
export const tiers=[1.15,1.8,2.1,2.6,3.8]
const spoken=s=>String(s||'').toUpperCase()
const base=name=>String(name||'').replace(/ (Donne|Femmes|Women|Ladies|Vrouwen)$/i,'')

export const oneDay=r=>r?.discipline==='road'&&!r.stage&&!r.rest_day&&(!r.end||r.end===r.start)
// One race, or the men's and women's editions of the same race on one day.
export function classicField(field){
  if(!field?.length||field.length>2||!field.every(oneDay))return false
  if(field.length===1)return true
  const [a,b]=field
  return a.category!==b.category&&base(a.name)===base(b.name)
}

const seconds=gap=>{
  const m=/^\+?(?:(\d+):)?(\d+):(\d\d)$/.exec(gap||'')
  return m?(+m[1]||0)*3600+ +m[2]*60+ +m[3]:null
}
// A gap under 20 seconds is no solo, and the top three cannot tell how big a group was.
export function howWon(rows){
  const second=seconds(rows?.[1]?.g),third=seconds(rows?.[2]?.g)
  if(second==null||third==null)return ''
  if(second>=20)return 'SOLO BY '+rows[1].g.replace('+','')
  if(second>0)return 'WON BY '+rows[1].g.replace('+','')
  return third>0?'SPRINT OF 2':'SPRINT'
}
const particle=/^(van|von|de|del|della|di|da|der|den|ten|ter|la|le|lund|van't|el)$/i
// Lines look like "2. Tim van Dijke +0:22" or "1. Jasper Philipsen 5:08:03".
export function podiumRows(lines){
  const rows=(lines||[]).slice(0,3).map(line=>{
    const m=/^\d+\. (.+?)(?: ((?:\+?\d+:)?\+?\d+:\d\d|s\.t\.))?$/.exec(line)
    const words=(m?.[1]||'').split(' ')
    const at=words.findIndex((w,i)=>i&&particle.test(w))
    // A very long name keeps its family name whole: K. NIEWIADOMA-PHINNEY.
    const full=words.join(' ').length>22&&words.length>1?[words[0][0]+'.',...words.slice(1)]:words
    return {n:spoken(full.join(' ')),s:spoken(words.slice(at>0?at:words.length>1?1:0).join(' ')).replace(/^(.{6,}-.).{4,}$/,'$1.'),g:(m?.[2]||'').replace('s.t.','+0:00')}
  })
  return rows.length===3&&rows.every(r=>r.n)?rows:null
}

const clean=list=>Array.isArray(list)?list.filter(p=>Array.isArray(p)&&p[0]&&Number.isFinite(p[1])):[]
// Climbs count by height gained, cobbles and gravel by their length.
function weigh(points,heights,surface){
  const gain=g=>{
    const i=Math.round((SPAN-g)/SPAN*(heights.length-1))
    return Math.max(...heights.slice(Math.max(i-1,0),i+2))-Math.min(...heights.slice(Math.max(i-8,0),i+1))
  }
  return points.map(p=>surface&&p[2]?p[2]*100:gain(p[1]))
}

// Put as many names as fit: right of their line, or left of it when that side is
// taken. The next climb and the last one come first, then the biggest.
export function placeNames(points,weights,width,first,taken=[]){
  const last=points.length-1
  const order=points.map((_,i)=>i).sort((a,b)=>weights[b]-weights[a])
  const value=points.map((_,i)=>.68**order.indexOf(i)+(i===first?50:0)+(i===last?5:0))
  // Seven names never fit, so a long list of cobbles keeps its best candidates.
  const keep=points.map((_,i)=>i).sort((a,b)=>value[b]-value[a]).slice(0,7).sort((a,b)=>a-b)
  let best=0,sides=points.map(()=>'N')
  const walk=(at,boxes,score,picked)=>{
    if(score>best){best=score;sides=points.map((_,i)=>picked[i]||'N')}
    if(at===keep.length)return
    const i=keep[at],x=(SPAN-points[i][1])/SPAN*100,w=width(points[i][0],i===first)
    for(const [side,from,to] of [['R',x,x+w],['L',x-w-3,x]]){
      if(from<0||to>101||boxes.some(([a,b])=>from<b-1e-9&&a<to-1e-9))continue
      walk(at+1,[...boxes,[from,to]],score+value[i]-(side==='L'?.02:0),{...picked,[i]:side})
    }
    walk(at+1,boxes,score,picked)
  }
  walk(0,taken,0,{})
  return sides
}

const turn=(a,b)=>Math.abs(((a-b+180)%360+360)%360-180)
const relative=(road,from)=>{const x=turn(road,from+180);return x<=60?'tail':x>=120?'head':'cross'}
const WIND={tail:'TAILWIND',cross:'CROSSWIND',head:'HEADWIND'}
// A section gets a name only when it stays the same with the wind turned 20 degrees
// either way. The headline looks at the last 12 km, where races are decided.
export function windSections(bearing,from,cuts){
  const share=(a,b,wind)=>{
    const count={tail:0,cross:0,head:0}
    const lo=Math.round((SPAN-a)/SPAN*bearing.length),hi=Math.max(lo+1,Math.round((SPAN-b)/SPAN*bearing.length))
    for(const road of bearing.slice(lo,hi))count[relative(road,wind)]++
    return Object.entries(count).sort((x,y)=>y[1]-x[1])[0][0]
  }
  const steady=(a,b)=>{
    const kinds=new Set([-20,0,20].map(d=>share(a,b,from+d)))
    return kinds.size===1?[...kinds][0]:''
  }
  const edges=[...new Set([SPAN,...cuts.filter(c=>c>2&&c<SPAN-2),0])].sort((a,b)=>b-a)
  const out=[]
  for(let i=1;i<edges.length;i++){
    const kind=steady(edges[i-1],edges[i])
    if(out.at(-1)?.k===kind)out.at(-1).to=edges[i]
    else out.push({k:kind,from:edges[i-1],to:edges[i]})
  }
  // One letter per screen group again: R when the word fits into its section, N when not.
  const fits=(w,need)=>tiers.map(ch=>w>need*ch?'R':'N').join('')
  return {final:steady(12,0),sections:out.map(s=>{
    const w=(s.from-s.to)/SPAN*100,n=WIND[s.k]||'VARIES'
    return {k:s.k||'any',n,w:+w.toFixed(2),t:fits(w,n.length+(s.k?5:1.5)),i:s.k?fits(w,2.2):'NNNNN'}
  })}
}
const compass=deg=>['N','NE','E','SE','S','SW','W','NW'][Math.round(deg/45)%8]
export function forecastFor(r,cuts,now){
  const w=r.finale_forecast,bearing=r.finale?.bearing
  const start=Date.parse(r.start_utc)
  if(!w||!Array.isArray(bearing)||!(now-w.checked<36*3600000)||!(start-now<=72*3600000)||
     !['wind_kmh','gust_kmh','rain_pct','temp_c','direction_deg'].every(k=>Number.isFinite(w[k])))return null
  const {final,sections}=windSections(bearing,w.direction_deg,cuts)
  // Below 15 km/h the direction hardly matters, so the page does not pretend it does.
  const calm=w.wind_kmh<15
  const loose=r.classic?.surface==='gravel'||r.classic?.surface==='cobbles'&&!clean(r.classic?.climbs).length
  const mm=w.prior_48h_mm
  const headline=loose&&Number.isFinite(mm)?(mm>10?'MUDDY':mm>=2?'SOFT':'DRY'):
    w.rain_pct>=70&&w.precip_mm>=.5?'WET':calm?'CALM':WIND[final]||'MIXED WIND'
  return {h:headline,wind:compass(w.direction_deg)+' '+Math.round(w.wind_kmh)+' KM/H',gust:Math.round(w.gust_kmh)+' KM/H',
    rain:Math.round(w.rain_pct)+'%',temp:Math.round(w.temp_c)+'°C',sections:calm?[]:sections}
}

function zoneClock(timeZone){
  try{
    const clock=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    const day=new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'})
    return {at:ms=>clock.format(Math.round(ms/60000)*60000),day:ms=>day.format(ms)}
  }catch{return null}
}

// Everything one race needs on any page.
export function classicRace(r,{now,day,zone,racing,share}){
  const facts=r.classic||{},km=facts.km||r.distance_km
  const climbs=clean(facts.climbs)
  const sectors=clean(facts.sectors||r.cobbles?.map(c=>[c.name,km-c.km,c.metres/1000]))
  const surface=facts.surface==='gravel'?'GRAVEL':'COBBLE'
  const start=Date.parse(r.start_utc),finish=Date.parse(r.finish_utc)
  const clock=zone&&Number.isFinite(start)?zone:null
  const shift=clock&&clock.day(start)!==day?(clock.day(start)>day?' +1D':' −1D'):''
  const out={c:spoken(r.category),start:clock?clock.at(start)+shift:r.start_local||'',finish:clock&&Number.isFinite(finish)?clock.at(finish):'',
    km:km?String(+(+km).toFixed(1)):'',climbs:climbs.length,sectors:sectors.length,surface}

  const whole=r.elevation_m
  if(whole?.length>50&&km){
    const lo=Math.min(...whole),hi=Math.max(...whole),y=v=>+(100-(v-lo+(hi-lo)*.05)/((hi-lo||1)*1.1)*100).toFixed(1)
    out.route={a:0,p:whole.map((v,i)=>Math.round(i/(whole.length-1)*1000)+','+y(v)).join(' ')}
  }
  const x=g=>+((km-g)/km*100).toFixed(2)
  if(km)Object.assign(out,{up:climbs.map(c=>x(c[1])),rough:sectors.map(s=>x(s[1]))})

  const finale=r.finale||share?.finale
  const heights=finale?.elevation_m
  if(km)out.cut=+((km-SPAN)/km*100).toFixed(2)
  // Without a route file the last 40 km are still known when the races share them.
  if(!out.route&&km&&heights?.length>50){
    const lo=Math.min(...heights),hi=Math.max(...heights),y=v=>+(100-(v-lo+(hi-lo)*.05)/((hi-lo||1)*1.1)*100).toFixed(1)
    out.route={a:Math.round(out.cut*10),part:true,
      p:heights.map((v,i)=>Math.round(out.cut*10+i/(heights.length-1)*(1000-out.cut*10))+','+y(v)).join(' ')}
  }
  const expected=Number.isFinite(start)&&Number.isFinite(finish)&&finish>start&&km
  const at=g=>finish-g*(finish-start)/km
  const kind=climbs.some(c=>c[1]<=SPAN)?'CLIMBS':'SECTORS'
  const points=(kind==='CLIMBS'?climbs:sectors).filter(p=>p[1]<=SPAN&&p[1]>0).sort((a,b)=>b[1]-a[1])
  const started=racing&&expected&&now>=at(SPAN)
  const next=started?points.findIndex(p=>at(p[1])>=now):-1
  if(heights?.length>50){
    const lo=Math.min(...heights),rng=Math.max(Math.max(...heights)-lo,60)
    const y=v=>+(100-(v-lo+rng*.1)/(rng*1.12)*100).toFixed(1)
    const weights=weigh(points,heights,kind==='SECTORS')
    const plain=tiers.map(ch=>placeNames(points,weights,(n,hot)=>Math.max(n.length,4.6)*ch+1.8+(hot?1.4*ch:0),next))
    const timed=tiers.slice(0,3).map(ch=>placeNames(points,weights,n=>Math.max(n.length,5.4)*ch+1.2,next,[[100-7*ch-1.5,101]]))
    out.graph={p:heights.map((v,i)=>Math.round(i/(heights.length-1)*1000)+','+y(v)).join(' '),
      done:started?Math.round(Math.min((now-at(SPAN))/(finish-at(SPAN)),1)*1000):0,
      marks:points.map((p,i)=>({n:spoken(p[0]),x:+((SPAN-p[1])/SPAN*100).toFixed(2),
        a:plain.map(s=>s[i]).join(''),b:timed.map(s=>s[i]).join('')}))}
  }
  out.kind=kind==='SECTORS'?surface+' SECTORS':'CLIMBS'
  out.list=points.map((p,i)=>({n:spoken(p[0]),g:String(+p[1].toFixed(1)),t:expected&&clock?clock.at(at(p[1])):'',
    s:started&&at(p[1])<now?'past':i===next?'next':''}))
  out.long=points.some(p=>p[0].length>13)
  const five=ms=>Math.round(ms/300000)*300000
  out.from=expected&&clock?clock.at(five(at(SPAN))):''
  out.hero=!expected||!clock?[racing&&now>=start?'STARTED':'START',out.start||'TBC','']:
    !started?['LAST 40 KM FROM',out.from,'~']:
    next>=0?['NEXT: '+spoken(points[next][0]),out.list[next].t,'~']:['FINISH',out.finish,'~']

  const before=facts.last
  const rows=Array.isArray(before?.podium)?podiumRows(before.podium):null
  // Last year's podium belongs to the week before. On race day it would read as today's result.
  if(!racing)return rows?{...out,last:{how:howWon(rows),rows}}:out

  out.state='time'
  out.status=now<start||!Number.isFinite(start)?(out.start?'START '+out.start:'START TBC'):r.status==='awaiting'?'AWAITING RESULT':'UNDERWAY'
  if(r.status==='cancelled')Object.assign(out,{state:'note',status:'CANCELLED'})
  else if(r.view==='results'){
    const podium=podiumRows(r.tables?.Podium)
    Object.assign(out,podium?{state:'show',status:'FINISHED',podium:{how:howWon(podium),rows:podium}}:{state:'note',status:'FINISHED'})
  }else if(r.status==='finished')Object.assign(out,{state:r.qr_url?'hidden':'note',status:'FINISHED',qr:r.qr_url,
    lock:r.reveal_at&&zone?'HIDDEN UNTIL ~'+zone.at(Math.ceil(r.reveal_at/1800)*1800000):'RESULTS HIDDEN'})
  return out
}

// The week before rotates through what is known. A race without a route file or
// last year's podium simply has fewer pages.
export function classicPanels(races,forecasts){
  const panels=[]
  if(races.some(r=>r.route||r.climbs||r.sectors||r.km))panels.push('course')
  races.forEach((r,i)=>{if(r.graph)panels.push((forecasts[i]?'forecast-':'finale-')+i)})
  if(races.some(r=>r.last))panels.push('last')
  return panels
}

export function classicModel(field,{now,day,days=0,tz,single}){
  if(!classicField(field))return null
  const racing=!days,zone=zoneClock(tz||'Europe/Brussels')
  const ordered=[...field].sort((a,b)=>(a.category==='women')-(b.category==='women'))
  // The women often share the finale without a route file of their own.
  const share=i=>{
    const other=ordered[1-i],mine=ordered[i]
    const near=r=>JSON.stringify([...clean(r?.classic?.climbs),...clean(r?.classic?.sectors)].filter(p=>p[1]<=SPAN).map(p=>p.slice(0,2)))
    return other?.finale&&!mine.finale&&near(other)===near(mine)&&near(mine)!=='[]'?other:null
  }
  const races=ordered.map((r,i)=>classicRace(r,{now,day,zone,racing,share:share(i)}))
  const model={title:spoken(base(ordered[0].name)),over:/UWT|WWT/.test(ordered[0].classification||'')?'WORLD TOUR':ordered[0].classification==='CM'?'WORLD CHAMPIONSHIPS':'ROAD RACE',
    day,days,racing,two:races.length>1,named:races.length>1||!single,races}
  if(racing)return model
  const forecasts=ordered.map((r,i)=>forecastFor(r.finale?r:{...r,finale:share(i)?.finale},races[i].list.map(p=>+p.g),now))
  forecasts.forEach((f,i)=>{if(f)races[i].forecast=f})
  model.panels=classicPanels(races,forecasts)
  return model
}

// Keep one page only, so a display never downloads the others.
export function classicPage(model,position){
  const {panels=[],...page}=model
  if(model.racing)return page
  const [panel='course',index]=(panels[position-1]||'course').split('-')
  const shown=index?[model.races[+index]]:model.races
  const races=shown.map(({route,cut,up,rough,graph,list,last,forecast,...r})=>({...r,
    ...(panel==='course'?{route,cut,up,rough}:panel==='last'?{last}:{graph,list,forecast})}))
  return {...page,panel,position,total:panels.length,races}
}

