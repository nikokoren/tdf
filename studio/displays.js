// Fixed 800 × 480 display. Every composition uses the same three interchangeable regions.
const rect=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`
const ink='#090b0b', white='#f3f5ef', grey='#bbc4c3', yellow='#ffda00', red='#d83222', paper='#e5eae7'
function type(x,y,msg,sz,color=white,width=790,anchor='start',font='Barlow',spacing=0){
 const canvas=type.canvas||(type.canvas=document.createElement('canvas').getContext('2d'))
 canvas.font=sz+'px '+font
 const w=canvas.measureText(msg).width+String(msg).length*spacing
 return '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-family="'+font+',Arial,sans-serif" font-size="'+sz+'" letter-spacing="'+spacing+'" fill="'+color+'" '+(w>width?'textLength="'+width+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(msg)+'</text>'
}
const path=(d,fill='none',stroke='none',weight=1,extra='')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'" '+extra+'/>'
const stripe=(x,y,w,h,color)=>path('M'+(x+6)+' '+y+'h'+w+'l-6 '+h+'H'+x+'Z',color)
const micro=(x,y,v,w=200,col=grey,anchor='start')=>type(x,y,v.toUpperCase(),12,col,w,anchor,'Barlow',1)
const alpine=r=>r.name==='Tour de France'&&s.date==='2026-07-24'&&r.stage==='19'
const distance=r=>r.distance_km?r.distance_km+' km':'—'
const kind=r=>({mountains:'Mountain',hills:'Hilly',flat:'Flat',prologue:'Prologue'}[r.terrain]||r.terrain||stage(r))
const badge=r=>r.name==='Tour de France'?'TDF':r.name==='Tour de France Femmes'?'TDFF':r.discipline==='cx'?'CX':r.name.replace(/[-–]/g,' ').split(' ').map(x=>x[0]).join('').slice(0,4).toUpperCase()
const flag=(x,y,label,bg=red)=>'<g transform="translate('+x+' '+y+')">'+path('M-16 3Q-12 0 0 -3T16 -10V9Q10 14 0 16T-16 22Z',bg)+type(0,12,label,16,'white',26,'middle')+'</g>'
function checker(x,y,w,h){
 let o=rect(x,y,w,h,white)
 for(let i=0;i<6;i++)for(let j=0;j<4;j++)if((i+j)%2===0)o+=rect(x+i*w/6,y+j*h/4,w/6,h/4,ink)
 return o
}
function startSlot(r){
 if(!r.start_local||!r.start_utc||s.zone==='venue')return ['Local start',r.start_local||'TBC']
 const timeZone=s.zone==='device'?Intl.DateTimeFormat().resolvedOptions().timeZone:s.zone
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone,hourCycle:'h23',hour:'2-digit',
  minute:'2-digit',year:'numeric',month:'2-digit',day:'2-digit',timeZoneName:'short'}).formatToParts(new Date(r.start_utc)).map(p=>[p.type,p.value]))
 const day=parts.year+'-'+parts.month+'-'+parts.day
 const offset=Math.round((Date.parse(day)-Date.parse(r.start_day))/86400000)
 return ['Start · '+parts.timeZoneName,parts.hour+':'+parts.minute+(offset?(offset>0?' +1d':' −1d'):'')]
}
function statusSlot(r){
 if(r.rest_day)return null
 if(currentPhase(r)>0)return ['Status','Finished']
 return startSlot(r)
}
function mast(r,i){
 const date=fmt(s.date).toUpperCase(),title=(r.route||r.name).replace(/ [–-] /,'  ›  ').toUpperCase()
 const division=r.category==='unknown'?r.discipline:category(r)
 const sub=[r.route?r.name:'',division,date].filter(Boolean).join('   /   ')
 const slot=statusSlot(r)
 const stats=r.cobbles?[['Distance',distance(r)],['Sectors',cobbleSummary(r).sectors],['Cobbles',cobbleSummary(r).km+' km']]:[
   r.terrain&&!r.rest_day?['Type',kind(r)]:null,
   r.distance_km?['Distance',distance(r)]:null,
   alpine(r)?['D+', '3 900 m']:r.elevation_m?['High point',Math.max(...r.elevation_m)+' m']:null
 ].filter(Boolean)
 // Reserve the rightmost column across all headers, even before times are known.
 function clock(top,base){
  return slot?micro(780,top,slot[0],104,grey,'end')+type(780,base,slot[1],24,yellow,104,'end'):''
 }
 if(i===2)return svg(800,92,rect(0,0,800,33,yellow)+type(18,23,sub.toUpperCase(),16,ink,610)+type(780,23,stage(r).toUpperCase(),16,ink,145,'end')+type(18,76,title,37,white,625)+clock(51,78))
 let b=stripe(17,14,86,66,yellow)
 if(r.stage&&r.stage!=='p')b+=type(63,32,'STAGE',14,ink,68,'middle','Barlow',1.2)+type(61,70,r.stage,40,ink,68,'middle')
 else b+=type(62,54,stage(r).toUpperCase(),17,ink,70,'middle')
 if(i===1)return svg(800,92,b+micro(129,31,sub,530)+type(126,77,title,49,white,530,'start','Race')+clock(34,66))
 const start=(slot?696:782)-91*stats.length
 b+=micro(126,34,sub,start-138,grey)+type(124,72,title,34,white,start-138)
 stats.forEach(([k,v],j)=>{const x=start+j*91;b+=micro(x,34,k,80)+type(x,66,v,19,white,80)})
 return svg(800,92,b+clock(34,66))
}
// Positions and heights transcribed from the 2026 stage 19 roadbook.
const villages=[[12.2,979,'La Fare-en-Champsaur'],[15.1,1059,'Poligny'],[18.5,1102,'Le Noyer'],[32.4,1285,'St-Étienne-en-Dévoluy'],[39.5,1034,'St-Disdier'],[42.4,919,'Pont de la Beaume'],[46.1,970,'La Posterle'],[49.1,927,'Les Payas'],[52.1,786,'Barrage du Sautet'],[55.4,927,'Corps'],[64.2,918,'Quet-en-Beaumont'],[67.5,805,'La Salle-en-Beaumont'],[73.2,852,'Les Marcels'],[79.7,782,'Valbonnais'],[95.3,1116,'Chantelouve'],[104.3,1033,'Pont des Oulles'],[111.6,718,'Le Bourg-d’Oisans'],[116.7,906,'La Garde'],[122.2,1426,'Huez-Village']]
function passes(r){
 if(!r.distance_km||!r.elevation_m)return []
 return (r.climbs||[]).map(line=>{
 const m=line.match(/^(.+?) [-–] ([\d.]+) kilometre.*? at ([\d.]+)% .*?(?:at kilometre ([\d.]+)|finish).*?(?:category ([1-4])|(HC|hors catégorie))$/i)
 if(!m)return null
 const km=Number(m[4]||r.distance_km)
 return {km,name:m[1],grade:m[3],length:m[2],cat:m[5]||'HC',height:alpine(r)?({4.7:1246,25.2:1664,99.2:1371,127.9:1850})[km]:r.elevation_m[Math.min(100,Math.round(km/r.distance_km*100))]}
 }).filter(Boolean)
}
// The numbered cobbled sectors are separate from the sampled elevation trace.
// Some numbers have two physically separate stretches, both drawn on the bar.
function cobbleSummary(r){
 const sectors=new Set(r.cobbles.map(c=>c.number)).size
 const km=(r.cobbles.reduce((n,c)=>n+c.metres,0)/1000).toFixed(1)
 return {sectors,km}
}
function keySectors(r){
 const starts=r.cobbles
 return [starts[0],starts.find(c=>c.name.includes('Arenberg'))||starts.find(c=>c.name.includes('Hornaing')),
   starts.find(c=>c.name.includes('Mons-en-Pévèle')),starts.find(c=>c.name.includes('Carrefour de'))].filter(Boolean)
}
function pave(r,h=286){
 const left=30,w=740,base=h-65,X=km=>left+w*km/r.distance_km
 const pts=r.elevation_m,max=Math.max(...pts),min=Math.min(...pts)
 const Y=z=>base-6-Math.min(69,h*.24)*(z-min)/(max-min||1)
 let b=rect(18,6,764,h-12,paper)
 const line=pts.map((z,i)=>left+i*w/(pts.length-1)+' '+Y(z)).join('L')
 b+=path('M30 '+base+'L'+line+'V'+base+'Z',{color:yellow,x:'#999',og:'#aaa',bw:ink}[s.panel])
 b+=path('M'+line,'none',ink,2)
 b+=type(31,35,r.departure.toUpperCase(),18,ink,133)+type(769,35,r.arrival.toUpperCase(),18,ink,106,'end')
 b+=path('M30 46V'+base+'M770 43V'+base,'none',ink,2)+path('M30 46h24l-6 7 6 7H30Z','#1b6593')+checker(741,44,28,17)
 const featured=keySectors(r)
 const slots=[r.cobbles[0].km/r.distance_km>.3?225:176,383,531,659]
 featured.forEach((c,i)=>{
  const x=X(c.km),cx=slots[i],y=Y(pts[Math.round(c.km/r.distance_km*100)])
  const top=i%2?63:23
  b+=path('M'+cx+' '+(top+59)+'L'+x+' '+Math.min(base-2,y),'none',ink,1.3,'stroke-dasharray="3 2"')
  b+=flag(cx,top,c.number)+type(cx,top+38,c.name,16,ink,140,'middle','Race')+type(cx,top+53,(c.metres/1000).toFixed(1)+' km',13,ink,110,'middle')
 })
 b+=rect(left,base,w,29,ink)
 for(const c of r.cobbles){
  const featuredSector=featured.includes(c)
  b+=rect(X(c.km),base+3,Math.max(2,w*c.metres/(r.distance_km*1000)),featuredSector?23:14,featuredSector?yellow:white)
 }
 b+=type(30,h-14,'0 km',14,ink)+type(770,h-14,distance(r),14,ink,90,'end')
 for(const c of featured){
  const x=Math.min(X(c.km),680)
  b+=type(x,h-14,c.km,14,ink,44,'middle')
 }
 return svg(800,h,b)
}
function gcBanner(prior,x,y,w){
 const text='GC THROUGH '+prior.through.toUpperCase()+'   /   '+fmt(prior.day).toUpperCase()
 return rect(x,y,w,30,yellow)+type(x+11,y+21,'PRE-STAGE',17,ink,101)+rect(x+121,y+6,2,18,ink)+type(x+137,y+21,text,17,ink,w-147)
}
function course(r){
 if(r.cobbles&&r.elevation_m)return pave(r)
 if(!r.elevation_m||!r.distance_km)return schedule(r)
 const pts=r.elevation_m,d=r.distance_km,max=Math.max(...pts),min=Math.min(...pts),climbs=passes(r)
 const X=km=>30+km/d*740,Y=h=>209-(alpine(r)?65:76)*(h-min)/Math.max(1,max-min)
 const ground=km=>Y(pts[Math.max(0,Math.min(100,Math.round(km/d*100)))])
 let b=rect(18,6,764,274,paper)
 b+=type(30,31,'START',18,ink,300)+type(30,48,(alpine(r)?907:pts[0])+' m',14,ink)
 b+=type(770,31,'FINISH',18,ink,300,'end')+type(770,48,(alpine(r)?1850:pts.at(-1))+' m',14,ink,150,'end')
 b+=path('M30 57v'+(ground(0)-57),'none',ink)+path('M30 55h24l-6 7 6 7H30Z','#1b6593')
 b+=checker(739,54,30,18)+path('M770 53V218','none',ink,2)
 const line=pts.map((h,n)=>X(d*n/100).toFixed(1)+' '+Y(h).toFixed(1)).join(' L')
 const groundInk={color:yellow,x:'#999',og:'#aaa',bw:'#fff'}[s.panel]
 b+=path('M30 221L'+line+'V221Z',groundInk)+path('M'+line,'none',ink,1.8)
 for(let y=214;y>=140;y-=4){
  let x0=null
  for(let n=0;n<=101;n++){
   if(n<101&&Y(pts[n])<y-3){if(x0===null)x0=n}
   else if(x0!==null){b+=path('M'+X(x0*d/100)+' '+y+' H'+X((n-1)*d/100),'none','#d2a900',s.panel==='color'?.6:1);x0=null}
  }
 }
 b+=rect(30,219,740,31,ink)
 let labels=[]
 function marker(km,y){
  let x=X(km)
  b+=path('M'+x+' '+y+'V'+ground(km),'none','#46504e',1,'stroke-dasharray="2 3"')
  b+='<circle cx="'+x+'" cy="'+ground(km)+'" r="2.6" fill="'+ink+'"/>'
  labels.push(km)
 }
 if(alpine(r)){
  for(const [km,h,n] of villages){
   const x=X(km)-(km===122.2?10:0),y=ground(km)-9,limit=y-(km<15?68:km<20?70:km===32.4?64:km>=110?76:km>90?102:km>63?54:51)
   b+='<g transform="translate('+(x+3)+' '+y+') rotate(-90)">'+type(0,0,h+' m  '+n,12,ink,limit,'start','Race')+'</g>'
   marker(km,y-7)
  }
  marker(89.4,114)
  b+=flag(X(89.4),56,'S','#17884d')+type(X(89.4),94,'LE PÉRIER',12,ink,62,'middle')+type(X(89.4),108,'897 m',12,ink,58,'middle')
 }else{
  for(let k=1;k<10;k++){
   let km=+(d*k/10).toFixed(1)
   if(climbs.some(c=>Math.abs(km-c.km)<d*.077))continue
   if(climbs.some(c=>Math.abs(X(c.km)-X(km))<70))continue
   const labelY=climbs.length?Math.min(ground(km)-28,116):96+18*(k%2)
   marker(km,labelY+8)
   b+=type(X(km),labelY,pts[k*10]+' m',15,ink,60,'middle')
  }
 }
 const slots=[]
 for(const c of climbs){
  const x=X(c.km)
  let cx=alpine(r)?({4.7:61,25.2:176,99.2:607,127.9:753})[c.km]:Math.max(82,Math.min(715,x))
  let top=alpine(r)?({4.7:81,25.2:26,99.2:25,127.9:89})[c.km]:cx<180||cx>625?83:29
  if(!alpine(r)){
   if(slots.some(v=>Math.abs(v-cx)<101)){
    if(c.km===d)b+=flag(752,88,c.cat)
    continue
   }
   slots.push(cx)
   if(top===83&&ground(c.km)<158)top=66
  }
  let edge=top+66
  if(alpine(r)&&c.cat==='HC'){
   b+=flag(cx,top,c.cat)+type(723,64,c.length+' km · '+c.grade+'%',13,ink,117,'end')
   continue
  }
  if(cx!==x)b+=path('M'+cx+' '+edge+'L'+x+' '+Math.max(edge,ground(c.km)-8),'none',ink,1)
  marker(c.km,Math.min(edge,ground(c.km)))
  const width=alpine(r)?(c.km===4.7?62:c.km===25.2?65:46):93
  b+=flag(cx,top,c.cat)+type(cx,top+36,c.name,14,ink,width,'middle','Race')+type(cx,top+50,c.length+' km · '+c.grade+'%',12,ink,width,'middle','Race')+type(cx,top+64,c.height+' m',12,ink,width,'middle','Race')
 }
 const ends=[-999,-999]
 for(const km of [...new Set(labels)].sort((a,b)=>a-b)){
  const x=X(km)
  if(x>754)continue
  let row=ends.findIndex(a=>x-a>31)
  if(row<0)continue
  ends[row]=x
  b+=type(x,231+row*14,km,12,yellow,32,'middle','Race')
 }
 b+=type(30,271,'0 km',15,ink)+type(770,271,d+' km',15,ink,120,'end')
 if(alpine(r))b+=micro(147,269,'Hautes-Alpes',140,ink,'middle')+micro(401,269,'Isère',120,ink,'middle')
 else b+=micro(400,270,'Elevation • metres above sea level',400,ink,'middle')
 return svg(800,286,b)
}
function summit(r){
 if(!r.elevation_m)return schedule(r)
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

function schedule(r){
 const daysList=[]
 for(const d of days.slice(days.indexOf(s.date)+1)){
  if(daysList.length>=4)break
  for(const a of data[d].filter(x=>x.id===r.id||s.follow.includes(x.id)))daysList.push([d,a])
 }
 let b=rect(18,6,764,274,paper)+rect(18,6,764,37,'#292d2b')
 if(!daysList.length)b+=type(400,165,'No upcoming stages in your selection',23,ink,720,'middle')
 for(const [x,k] of [[30,'Next up'],[148,'Race / Route'],[520,'Category'],[656,'Start / km']])b+=micro(x,31,k,146,white)
 daysList.slice(0,4).forEach(([d,a],i)=>{
  const height=236/Math.min(4,daysList.length),top=44+height*i
  const y=top+(height-59)/2
  if(!i)b+=rect(18,top,764,height,s.panel==='color'?yellow:s.panel==='bw'?paper:'#aaa')
  b+=type(30,y+35,d===s.date?'TODAY':fmt(d).toUpperCase(),17,ink,108)+type(148,y+25,a.name,21,ink,355)+type(148,y+46,a.rest_day?'Rest day':a.route?stage(a)+'  /  '+a.route:stage(a),15,ink,353)+type(520,y+34,category(a),18,ink,129)+type(757,y+36,a.start_local?startSlot(a)[1]:distance(a),21,ink,112,'end')
  if(i<3)b+=path('M18 '+(top+height)+'h764','none','#777')
 })
 return svg(800,286,b)
}


// A simulated finish is independent for each event. No names enter a
// display until the corresponding result is eligible for that display.
const currentPhase=r=>s.phases[r.id]??s.phase
const available=r=>!!r.result&&currentPhase(r)>0
const openResult=r=>available(r)&&(s.mode==='live'||s.seen[s.date+'/'+r.id]||(s.mode==='timed'&&currentPhase(r)===2))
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
  const allowed=s.mode==='live'||s.seen[day+'/'+r.id]||
    (s.mode==='timed'&&simulatedDelayElapsed(entry,r,days.indexOf(s.date)-j))
  if(allowed){
   const rows=groups(entry.result).GC
   if(rows)return {day,rows,through:stage(entry)}
  }
 }
}
function parseRank(line){
 const raw=line.replace(/^\d+\.?\s+/,'').replace(/\s*\([a-z]{3}\)/ig,'')
 const metric=raw.match(/\s+(\+\s*.*|s\.t\.|\d[\d:]*h? .*|\d+:\d+(?::\d+)?|\d+)$/i)
 return [metric?raw.slice(0,metric.index):raw,metric?metric[1].replace(/\+\s+/,'+'):'']
}
function followToday(){return data[s.date].filter(r=>s.follow.includes(r.id))}
function race(){return data[s.date].find(x=>x.id===s.id)||followToday()[0]||(!s.follow.length&&data[s.date][0])}
function pinned(list=followToday()){return list.length>1&&list.find(r=>r.id===s.pin)}
function pageCount(list=followToday()){return pinned(list)?list.length-1:Math.ceil(list.length/2)}
function pageRaces(){
 const list=followToday()
 if(s.solo||list.length<2)return race()?[race()]:[]
 const pin=pinned(list)
 if(pin)return [pin,list.filter(r=>r.id!==pin.id)[s.page]]
 return list.slice(s.page*2,s.page*2+2)
}
function scan(r){
 let code=qrcode(0,'M');code.addData('Sim '+s.date+' '+r.id);code.make()
 return '<button class="reveal" data-race="'+r.id+'" aria-label="Show results for '+esc(name(r))+'">Show results '+code.createSvgTag(2.5,8)+'</button>'
}
function gcRows(rows,w){
 return rows.slice(0,3).map((line,i)=>{
  const [who,metric]=parseRank(line),y=38+i*45
  return rect(18,y,w,42,'#222625')+type(33,y+29,i+1,19,white)+type(76,y+29,who,22,white,w-194)+type(w+1,y+29,metric||(!i?'Leader':''),19,grey,116,'end')
 }).join('')
}
function trio(rows,x,y,w){
 const [first,second,third]=rows
 return [first,second,third].map((line,i)=>{
  if(!line)return ''
  const [who,metric]=parseRank(line),left=x+i*w/3
  return type(left,y,1+i,17,yellow)+type(left+21,y,who,19,white,w/3-30)+type(left+21,y+23,metric||(!i?'Leader':''),16,grey,w/3-30)
 }).join('')
}
function footer(r,i,main){
 const prior=previousGC(r),locked=available(r)&&!openResult(r),limit=locked?546:764
 let b=''
 if(prior){
  b=gcBanner(prior,18,3,limit)+(tall()?gcRows(prior.rows,limit):trio(prior.rows,20,59,limit))
 }else if(locked){
  b=micro(20,30,s.mode==='timed'?'Timed reveal':'Spoiler-free',300,grey)+type(20,69,s.mode==='timed'?'Results after '+s.hours+(s.hours===1?' hour':' hours'):'Results hidden',26,white,460)
 }else if(r.cobbles){
  const [first,...rest]=keySectors(r)
  const points=[first,rest.at(-1)||first,r.cobbles.at(-1)]
  points.forEach((c,i)=>{
   const x=20+i*256
   b+=micro(x,29,['First cobbles',points[1].name,'Last cobbles'][i],234,yellow)
   b+=type(x,69,+(r.distance_km-c.km).toFixed(1)+' km to go',24,white,230)
  })
 }else{
  const next=main!==5&&r.elevation_m&&days.slice(days.indexOf(s.date)+1).map(d=>data[d].find(x=>x.id===r.id)).find(Boolean)
  const climbs=passes(r),final=climbs.at(-1)
  if(i===7&&final&&main!==4){
   b=micro(20,30,'Last classified climb',280,yellow)+type(20,70,final.name,29,white,355)
   b+=type(780,65,final.length+' km   /   '+final.grade+'%   /   '+final.height+' m',25,white,375,'end')
  }else if(next&&i!==6){
   b=micro(20,30,'Next  /  '+stage(next),310,yellow)+type(20,70,next.route||next.name,30,white,600)+type(780,67,next.distance_km?distance(next):'',23,white,148,'end')
  }else if(r.stage&&r.stage!=='1'&&s.mode!=='live'){
   b=micro(20,29,'General classification',410,grey)+type(20,68,s.mode==='timed'?'Standings delayed':'Standings hidden',26)
   if(next)b+=micro(780,29,'Next  /  '+stage(next),310,yellow,'end')+type(780,66,next.route||next.name,22,white,405,'end')
  }else{
   b=micro(20,30,'Race information',390,yellow)+type(20,68,r.classification||r.discipline.toUpperCase(),23)
   b+=type(780,65,r.rest_day?'Recovery day':r.start===r.end?'Single-day event':r.stage==='1'?'Opening stage':'No standings available',22,white,440,'end')
  }
 }
 if(tall()&&!prior)b='<g transform="translate(0 43)">'+b+'</g>'
 return svg(800,tall()?190:102,b)+(locked?scan(r):'')
}
function table(rows,label,x,y,w,accent=yellow){
 let b=rect(x,y,w,37,accent)+type(x+13,y+26,label.toUpperCase(),18,ink,w-26)
 rows.slice(0,3).forEach((line,i)=>{
  const [who,metric]=parseRank(line),h=tall()?76:51,top=y+37+i*h,base=top+(tall()?46:32)
  b+=rect(x,top,w,h-1,'#222625')+type(x+14,base,i+1,19,accent)+type(x+44,base,who,tall()?25:22,white,w-155)+type(x+w-12,base,metric,18,grey,95,'end')
  if(['og','bw'].includes(s.panel)&&i)b+=rect(x,top,w,1,grey)
 })
 return b
}
function resultsScreen(r){
 const g=groups(r.result),second=g.GC||g['World Cup'],label=r.stage?'Stage podium':'Race podium'
 let b=mast(r,0).replace('<svg','<svg x="0" y="0"')
 if(!second){
  b+=rect(18,107,764,44,yellow)+type(33,137,'FINAL PODIUM',22,ink)
  g.Podium.forEach((v,i)=>{
   const [who,metric]=parseRank(v),h=tall()?140:101,y=153+i*h
   b+=rect(18,y,764,h-3,'#1b1e1d')+type(41,y+h/2+15,'0'+(i+1),42,i?grey:yellow)+type(130,y+h/2+13,who,39,white,448)+type(754,y+h/2+10,metric,28,white,155,'end')
  })
 }else{
  b+=table(g.Podium,label,18,103,375,paper)+table(second,g.GC?'General classification':'World Cup standings',406,103,376)
  const jerseys=[['Points','#35c67d'],['Mountains','#ff6250'],['Youth',white]].filter(([k])=>g[k]?.length)
  if(tall())b+='<g transform="translate(0 95)">'
  if(jerseys.length){
   b+=micro(18,331,'Classification leaders',500)
   jerseys.forEach(([k,color],i)=>{
    const x=18+259*i,[who,score]=parseRank(g[k][0])
    b+=rect(x,347,246,112,'#1b1e1d')+rect(x,347,246,5,color)+micro(x+13,379,k,215,color)+type(x+13,412,who,22,white,220)+type(x+13,442,score,18,grey,220)
   })
  }else{
   const next=data[days[days.indexOf(s.date)+1]]?.find(a=>a.id===r.id)
   b+=micro(20,361,next?'Tomorrow':'Results through',500,yellow)+type(20,414,next?.route||next&&stage(next)||fmt(s.date,true),34,white,750)
  }
  if(tall())b+='</g>'
 }
 return svg(800,height(),b)
}

function compact(r,index){
 const extra=tall()?56:0,y=index*(223+extra),win=openResult(r),locked=available(r)&&!win,prior=previousGC(r)
 let b=rect(17,0,766,211+extra,'#1d2120')
 if(s.panel!=='color')b+=rect(17,44,766,1,grey)

 const slot=statusSlot(r)
 b+=rect(17,0,104,45,yellow)+type(69,30,category(r).toUpperCase(),18,ink,87,'middle')
 b+=type(136,31,r.name.toUpperCase(),25,white,410)
 b+=type(763,30,slot?(slot[0]==='Status'?'Finished':slot[0].toUpperCase()+'   '+slot[1]):'REST DAY',19,yellow,200,'end')
 if(tall())b+='<g transform="translate(0 24)">'
 if(win){
  const g=groups(r.result),other=g.GC||g['World Cup']
  function side(rows,x,w,heading){
   let part=micro(x,72,heading,w)
   rows.slice(0,3).forEach((line,i)=>{
    const [who,metric]=parseRank(line),top=109+i*39
    part+=type(x,top,i+1,19,yellow)+type(x+29,top,who,other?19:24,white,w-124)+type(x+w,top,metric,18,grey,92,'end')
   })
   return part
  }
  b+=side(g.Podium,34,other?349:729,r.stage?stage(r)+' podium':'Podium')
  if(other)b+=side(other,414,349,g.GC?'GC':'World Cup')
 }else{
  const width=locked?472:726
  const details=[r.stage?stage(r):null,r.route,r.distance_km&&distance(r),r.terrain&&kind(r),r.cobbles&&cobbleSummary(r).sectors+' sectors'].filter(Boolean)
  if(prior||r.elevation_m){
   b+=type(34,80,details.join('   /   '),20,white,width)
  }
  if(prior){
   b+=gcBanner(prior,34,96,width)+trio(prior.rows,34,158,width)
  }else if(r.elevation_m){
   const pts=r.elevation_m,min=Math.min(...pts),max=Math.max(...pts)
   const left=34,right=left+width,high=left+width*pts.indexOf(max)/(pts.length-1)
   const line=pts.map((h,n)=>(left+n*width/(pts.length-1))+' '+(166-54*(h-min)/(max-min||1))).join('L')
   b+=path('M34 170L'+line+'V170Z',yellow)
   b+=path('M'+high+' 103V169','none',white,1.3,'stroke-dasharray="3 3"')
   b+=type(high,98,max+' m',15,white,90,high<left+50?'start':high>right-50?'end':'middle')
   b+=checker(right-24,112,24,16)+path('M'+right+' 112V170','none',white,1.5)
   for(let i=0;i<5;i++){
    const x=left+width*i/4
    b+=path('M'+x+' 170v5','none',grey,1.5)
    b+=type(x,194,i===4?'FINISH':+(r.distance_km*i/4).toFixed(1)+' km',14,grey,95,!i?'start':i===4?'end':'middle')
   }
  }else{
   const info=[r.route,r.distance_km&&distance(r),r.terrain&&kind(r),r.cobbles&&cobbleSummary(r).sectors+' sectors'].filter(Boolean)
   b+=micro(34,93,r.stage?'Stage':'Class',216,grey)+type(34,151,r.stage||r.classification||'—',36,white,204)
   b+=micro(268,93,info.length?'Course':'Discipline',190,grey)+type(268,147,info.join('  /  ')||(r.discipline==='cx'?'Cyclocross':'Road'),26,white,width-240)
  }
 }
 if(tall())b+='</g>'
 return '<div class="pair" style="position:absolute;left:0;top:'+ (40+y)+'px;width:800px;height:'+(211+extra)+'px">'+svg(800,211+extra,b)+(locked?scan(r):'')+'</div>'
}
// Retain the featured race on every page, with one independently gated race below.
function priorityScreen(r,other){
 const H=height(),secondaryH=tall()?144:102,top=H-secondaryH
 const win=openResult(r),locked=available(r)&&!win,prior=previousGC(r)
 let main=mast(r,0)
 if(win){
  const g=groups(r.result),second=g.GC||g['World Cup']
  let rows=table(g.Podium,r.stage?stage(r)+' podium':'Race podium',18,12,second?375:764,paper)
  if(second)rows+=table(second,g.GC?'General classification':'World Cup standings',406,12,376)
  main+=svg(800,top-92,rows)
 }else if(!locked&&!prior&&r.elevation_m){
  main+=r.cobbles?pave(r,top-92):course(r)
 }else{
  const w=locked?514:764
  let body=''
  if(r.elevation_m){
   const pts=r.elevation_m,min=Math.min(...pts),max=Math.max(...pts)
   const baseline=top-224
   const line=pts.map((z,i)=>(18+i*w/(pts.length-1))+' '+(baseline-6-(baseline-52)*(z-min)/(max-min||1))).join('L')
   body+=path('M18 '+baseline+'L'+line+'V'+baseline+'Z',yellow)
   body+=micro(18,28,r.departure||'Start',240)+micro(18+w,28,r.arrival||'Finish',240,white,'end')
   body+=checker(w-8,34,26,16)
  }else{
   body+=micro(20,42,'Race details',w,yellow)+type(20,96,r.classification||stage(r),32,white,w)
  }
  if(prior)body+=gcBanner(prior,18,top-200,w)+trio(prior.rows,20,top-140,w)
  else if(locked)body+=type(20,top-149,'Results hidden',25)
  else body+=type(20,top-149,r.discipline==='cx'?'Cyclocross':stage(r),25)
  main+=svg(800,top-92,body)+(locked?scan(r):'')
 }
 const result=openResult(other),protectedResult=available(other)&&!result
 const slot=statusSlot(other),width=protectedResult?510:726
 let bar=rect(18,0,764,secondaryH-10,'#222625')+rect(18,0,764,2,grey)
 const where=34+width
 bar+=type(34,35,name(other).toUpperCase(),22,white,width-210)
 if(slot)bar+=type(where,35,slot[0]==='Status'?'Finished':slot[0].toUpperCase()+'   '+slot[1],18,yellow,195,'end')
 if(result){
  const [who,metric]=parseRank(groups(other.result).Podium[0]||'')
  bar+=type(34,72,'Winner   /   '+who,22,white,width-160)+type(where-(pageCount()>1?62:0),72,metric,19,grey,125,'end')
 }else{
  const detail=[other.stage&&stage(other),other.route,other.distance_km&&distance(other),other.cobbles&&cobbleSummary(other).sectors+' sectors',other.classification].filter(Boolean)
  bar+=type(34,72,detail.join('    /    ')||stage(other),19,grey,width-(pageCount()>1?65:0))
 }
 if(pageCount()>1)bar+=type(protectedResult?535:755,72,(s.page+1)+' / '+pageCount(),14,grey,50,'end')
 return '<div class="screen"><div class="lead" style="height:'+top+'px">'+main+'</div><div class="runner" style="height:'+secondaryH+'px">'+svg(800,secondaryH,bar)+(protectedResult?scan(other):'')+'</div></div>'
}
function compose(i,edit){
 const active=pageRaces(),r=active[0],[a,b,c]=s.layouts[i]
 if(!r)return '<div class="screen">'+svg(800,480,micro(25,65,fmt(s.date,true),410,yellow)+type(25,239,'No followed races today',40))+'</div>'
 if(active.length>1){
  if(pinned())return priorityScreen(r,active[1])
  const total=followToday().length
  return '<div class="screen">'+svg(800,40,micro(18,26,fmt(s.date,true),410,white)+micro(782,26,total+' followed races'+(total>2?'   /   Page '+(s.page+1)+' of '+Math.ceil(total/2):''),370,yellow,'end'))+active.map(compact).join('')+'</div>'
 }
 if(openResult(r))return '<div class="screen">'+resultsScreen(r)+'</div>'
 const sections=[mast(r,a),[course,summit,schedule][b-3](r),footer(r,c,b)]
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
const tall=()=>s.panel==='x'
const height=()=>tall()?600:480
const panelLabel=()=>panels[s.panel].label+' · '+panels[s.panel].size
const grayPalette={
 '#090b0b':['000','000','000'], '#f3f5ef':['fff','fff','fff'],
 '#bbc4c3':['ccc','aaa','fff'], '#ffda00':['fff','fff','fff'],
 '#d83222':['222','000','000'], '#e5eae7':['eee','fff','fff'],
 '#17884d':['333','000','000'], '#1b6593':['111','000','000'],
 '#1b1e1d':['222','000','000'], '#1d2120':['222','000','000'],
 '#222625':['222','000','000'], '#292d2b':['222','000','000'],
 '#35c67d':['ddd','fff','fff'], '#ff6250':['ccc','fff','fff'],
 '#46504e':['333','000','000'], '#505452':['777','555','fff'],
 '#777':['777','555','000'], '#d2a900':['666','555','000'],
 '#fa4a22':['888','aaa','fff'], '#ff9b0b':['bbb','aaa','fff']
}
function screen(i,edit=false){
 const html=compose(i,edit)
 if(s.panel==='color')return html
 const k={x:0,og:1,bw:2}[s.panel]
 return html.replace(/(fill|stroke)="(#[a-f0-9]{3,6})"/g,(all,attr,c)=>
   grayPalette[c]?attr+'="#'+grayPalette[c][k]+'"':all)
}
