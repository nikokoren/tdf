// Shared SVG artwork for the review board and full-screen TRMNL recipe.
// Each host supplies its own race selection, clock, QR and permitted results.
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=(d,long=false)=>new Date(d+'T12:00Z').toLocaleDateString('en-GB',{weekday:long?'long':'short',month:long?'long':'short',day:'numeric',timeZone:'UTC'})
const category=r=>r.category==='unknown'?'Unlisted':r.category==='women'?'Women':'Men'
const stage=r=>r.rest_day?'Rest day':r.stage==='p'?'Prologue':r.stage?'Stage '+r.stage:r.discipline==='cx'?'Cyclocross':r.start===r.end?'One day':'Stage race'
const name=r=>r.name+(r.category==='unknown'?'':' · '+category(r))
const svg=(w,h,body)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>'
// SVG coordinates use an 800-unit width and a panel-specific height.
const rect=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`
const ink='#090b0b', white='#f3f5ef', grey='#bbc4c3', yellow='#ffda00', red='#d83222', paper='#e5eae7'
function type(x,y,msg,sz,color=white,width=790,anchor='start',font='Barlow',spacing=0){
 // The build runs without a browser. Use a conservative width estimate
 // there so long roadbook labels still fit their allocated column.
 let w=String(msg).length*(sz*(font==='Race'?.48:.61)+spacing)
 if(typeof document!=='undefined'){
  const canvas=type.canvas||(type.canvas=document.createElement('canvas').getContext('2d'))
  canvas.font=sz+'px '+font
  w=canvas.measureText(msg).width+String(msg).length*spacing
 }
 return '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-family="'+font+',Arial,sans-serif" font-size="'+sz+'" letter-spacing="'+spacing+'" fill="'+color+'" '+(w>width?'textLength="'+width+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(msg)+'</text>'
}
const path=(d,fill='none',stroke='none',weight=1,extra='')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'" '+extra+'/>'
const stripe=(x,y,w,h,color)=>path('M'+(x+6)+' '+y+'h'+w+'l-6 '+h+'H'+x+'Z',color)
const micro=(x,y,v,w=200,col=grey,anchor='start')=>type(x,y,v.toUpperCase(),12,col,w,anchor,'Barlow',1)
const alpine=(r,day=s.date)=>r.name==='Tour de France'&&day==='2026-07-24'&&r.stage==='19'
const distance=r=>r.distance_km?r.distance_km+' km':'—'
const kind=r=>({mountains:'Mountain',hills:'Hilly',flat:'Flat',prologue:'Prologue'}[r.terrain]||r.terrain||stage(r))
const badge=r=>r.name==='Tour de France'?'TDF':r.name==='Tour de France Femmes'?'TDFF':r.discipline==='cx'?'CX':r.name.replace(/[-–]/g,' ').split(' ').map(x=>x[0]).join('').slice(0,4).toUpperCase()
const flag=(x,y,label,bg=red)=>'<g transform="translate('+x+' '+y+')">'+path('M-16 3Q-12 0 0 -3T16 -10V9Q10 14 0 16T-16 22Z',bg)+type(0,12,label,16,'white',26,'middle')+'</g>'
function checker(x,y,w,h){
 const dx=w/6,dy=h/4
 let cells=''
 for(let i=0;i<6;i++)for(let j=0;j<4;j++)if((i+j)%2===0)cells+='M'+(x+i*dx)+' '+(y+j*dy)+'h'+dx+'v'+dy+'h-'+dx+'Z'
 return rect(x,y,w,h,white)+path(cells,ink)
}
function startSlot(r){
 if(!r.start_local||!r.start_utc||s.zone==='venue')return ['Local start',r.start_local||'Time unknown']
 const timeZone=s.zone==='device'?Intl.DateTimeFormat().resolvedOptions().timeZone:s.zone
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone,hourCycle:'h23',hour:'2-digit',
  minute:'2-digit',year:'numeric',month:'2-digit',day:'2-digit',timeZoneName:'short'}).formatToParts(new Date(r.start_utc)).map(p=>[p.type,p.value]))
 const day=parts.year+'-'+parts.month+'-'+parts.day
 const offset=Math.round((Date.parse(day)-Date.parse(r.start_day))/86400000)
 return ['Start · '+parts.timeZoneName,parts.hour+':'+parts.minute+(offset?(offset>0?' +1d':' −1d'):'')]
}

function clockBlock(r,right,base,width=142){
 const slot=statusSlot(r)
 if(!slot)return ''
 const [label,value]=slot
 if(value==='Time unknown')return type(right,base-3,value,21,yellow,width,'end','Race')
 if(!label)return type(right,base-3,value,29,yellow,width,'end','Race')
 return type(right,base-34,label.toUpperCase(),15,grey,width,'end')+
  type(right,base,value,35,yellow,width,'end','Race')
}

function headerBadge(label,h){
 if(!label)return ''
 if(h===66&&label.startsWith('Stage '))return rect(18,0,113,h,yellow)+type(74,20,'STAGE',16,ink,96,'middle','Race')+type(74,57,label.slice(6),40,ink,96,'middle','Race')
 return rect(18,0,113,h,yellow)+type(74,h/2+8,label.toUpperCase(),label==='Rest day'?24:label.length>8?18:24,ink,101,'middle','Race')
}
function raceBar(r){
 const {badge,title,context,route,facts}=heading(r)
 const left=badge?146:32,split=route||facts
 const width=(split?365:622)-left
 const meta=context.toUpperCase()
 let b=rect(18,0,764,64,'#1d2120')+headerBadge(badge,64)
 b+=type(left,meta?53:43,title.toUpperCase(),29,white,width,'start','Race')
 if(meta)b+=type(left,21,meta,16,grey,width)
 if(split){
  b+=rect(378,10,1,44,grey)
  if(route)b+=type(391,facts?23:39,route,19,grey,233)
  if(facts)b+=type(391,route?51:40,facts,21,white,233)
 }
 return b+clockBlock(r,763,52,124)+rect(18,64,764,1,grey)
}
function mast(r,i){
 const {badge,title,context,route}=heading(r)
 const date=fmt(s.date).toUpperCase()
 const info=[context,date].filter(Boolean).join('   /   ')
 if(followToday().length>1){
  return svg(800,92,dayStrip()+'<g transform="translate(0 33) scale(1 .9)">'+raceBar(r)+'</g>')
 }
 if(r.rest_day)return svg(800,92,rect(18,12,215,68,yellow)+type(125,63,'REST DAY',44,ink,195,'middle','Race')+
  type(253,32,info.toUpperCase(),17,grey,524)+type(252,74,title.toUpperCase(),37,white,524,'start','Race'))
 const showRoute=r.stage&&route
 const primary=showRoute?route:title
 const sub=[showRoute?title:route,info].filter(Boolean).join('   /   ').toUpperCase()
 const stats=r.cobbles?.length?[['Distance',distance(r)],['Sectors',cobbleSummary(r).sectors],['Cobbles',cobbleSummary(r).km+' km']]:[
  r.terrain&&kind(r).toLowerCase()!==badge.toLowerCase()?['Type',kind(r)]:null,
  r.distance_km?['Distance',distance(r)]:null,
  alpine(r)?['D+', '3 900 m']:r.ascent_m?['D+',r.ascent_m+' m']:null
 ].filter(Boolean)
 if(i===2)return svg(800,92,rect(0,0,800,33,yellow)+type(18,23,sub,17,ink,603)+type(780,23,badge.toUpperCase(),18,ink,145,'end')+type(18,76,primary.toUpperCase(),37,white,590)+clockBlock(r,780,83))
 const left=badge?146:18,start=638-(i===1?0:88*stats.length)
 let b='<g transform="translate(0 13)">'+headerBadge(badge,66)+'</g>'
 b+=type(left,31,sub,17,grey,start-left-12)+type(left,72,primary.toUpperCase(),i===1?44:34,white,start-left-12,'start','Race')
 if(i!==1)stats.forEach(([k,v],j)=>{const x=start+j*88;b+=micro(x,31,k,80)+type(x,66,v,19,white,80)})
 return svg(800,92,b+clockBlock(r,780,69,137))
}
// Positions and heights transcribed from the 2026 stage 19 roadbook.
const villages=[[12.2,979,'La Fare-en-Champsaur'],[15.1,1059,'Poligny'],[18.5,1102,'Le Noyer'],[32.4,1285,'St-Étienne-en-Dévoluy'],[39.5,1034,'St-Disdier'],[42.4,919,'Pont de la Beaume'],[46.1,970,'La Posterle'],[49.1,927,'Les Payas'],[52.1,786,'Barrage du Sautet'],[55.4,927,'Corps'],[64.2,918,'Quet-en-Beaumont'],[67.5,805,'La Salle-en-Beaumont'],[73.2,852,'Les Marcels'],[79.7,782,'Valbonnais'],[95.3,1116,'Chantelouve'],[104.3,1033,'Pont des Oulles'],[111.6,718,'Le Bourg-d’Oisans'],[116.7,906,'La Garde'],[122.2,1426,'Huez-Village']]
export function routeDetail(r,date){
 return (alpine(r,date)?villages.length+1:0)+passes(r,{date}).reduce((score,c)=>score+(c.cat==='HC'?3:1),0)
}
function passes(r,style=s){
 if(!r.distance_km||!r.elevation_m)return []
 return (r.climbs||[]).map(line=>{
 const m=line.match(/^(.+?) [-–] ([\d.]+) kilometre.*? at ([\d.]+)% .*?(?:at kilometre ([\d.]+)|finish).*?(?:category ([1-4])|(HC|hors catégorie))$/i)
 if(!m)return null
 const km=Number(m[4]||r.distance_km)
 return {km,name:m[1],grade:m[3],length:m[2],cat:m[5]||'HC',height:alpine(r,style.date)?({4.7:1246,25.2:1664,99.2:1371,127.9:1850})[km]:r.elevation_m[Math.min(100,Math.round(km/r.distance_km*100))]}
 }).filter(Boolean)
}
// The numbered cobbled sectors are separate from the sampled elevation trace.
// Some numbers have two physically separate stretches, both drawn on the bar.
export function cobbleSummary(r){
 const sectors=new Set(r.cobbles.map(c=>c.number)).size
 const km=(r.cobbles.reduce((n,c)=>n+c.metres,0)/1000).toFixed(1)
 return {sectors,km}
}
export function keySectors(r){
 const starts=r.cobbles
 return [starts[0],starts.find(c=>c.name.includes('Arenberg'))||starts.find(c=>c.name.includes('Hornaing')),
   starts.find(c=>c.name.includes('Mons-en-Pévèle')),starts.find(c=>c.name.includes('Carrefour de'))].filter(Boolean)
}
function pave(r,h=286,style=s){
 const left=30,w=740,base=h-65,X=km=>left+w*km/r.distance_km
 const pts=r.elevation_m,max=Math.max(...pts),min=Math.min(...pts)
 const Y=z=>base-6-Math.min(69,h*.24)*(z-min)/(max-min||1)
 let b=rect(18,6,764,h-12,paper)
 const line=pts.map((z,i)=>left+i*w/(pts.length-1)+' '+Y(z)).join('L')
 b+=path('M30 '+base+'L'+line+'V'+base+'Z',{color:yellow,x:'#999',og:'#aaa',bw:ink}[style.panel],ink,2)
 b+=type(31,35,r.departure.toUpperCase(),18,ink,133)+type(769,35,r.arrival.toUpperCase(),18,ink,106,'end')
 b+=path('M30 46V'+base+'M770 43V'+base,'none',ink,2)+path('M30 46h24l-6 7 6 7H30Z','#1b6593')+checker(741,44,28,17)
 const featured=keySectors(r)
 // Keep flags on their true kilometre. Stagger the text where sectors cluster.
 featured.forEach((c,i)=>{
  const x=X(c.km),y=Y(pts[Math.round(c.km/r.distance_km*(pts.length-1))])
  const top=i%2?78:24
  const cx=Math.max(112,Math.min(700,x))
  b+=path('M'+x+' '+(top+55)+'V'+Math.max(top+55,y),'none',ink,1.3,'stroke-dasharray="3 2"')
  b+=flag(x,top,c.number)+type(cx,top+36,c.name,16,ink,133,'middle','Race')+type(cx,top+51,(c.metres/1000).toFixed(1)+' km',15,ink,110,'middle')
 })
 b+=type(31,83,Math.round(min)+'–'+Math.round(max)+' m',14,ink,112)
 b+=rect(left,base,w,29,ink)
 for(const c of r.cobbles){
  const featuredSector=featured.includes(c)
  b+=rect(X(c.km),base+3,Math.max(2,w*c.metres/(r.distance_km*1000)),featuredSector?23:14,featuredSector?yellow:white)
 }
 b+=type(30,h-12,'0 km',17,ink)+type(770,h-12,distance(r),17,ink,90,'end')
 // Reserve 90 units for the finish label plus half a sector label and a gutter.
 // Keep the remaining marks at their actual distances on the profile.
 let previous=left+50
 for(const c of featured){
  const x=X(c.km)
  if(x-22<previous+8||x+22+8>left+w-90)continue
  previous=x+22
  b+=type(x,h-12,c.km,16,ink,43,'middle')
 }
 return svg(800,h,b)
}
function gcBanner(prior,x,y,w,note=''){
 const label=(prior.rest?'':'PRE-STAGE   /   ')+'GC THROUGH '+prior.through.toUpperCase()+'   /   '+fmt(prior.day).toUpperCase()
 return rect(x,y,w,30,yellow)+type(x+11,y+21,label,17,ink,w-(note?218:22))+
   (note?type(x+w-11,y+21,note,16,ink,190,'end'):'')
}
export function course(r,style=s){
 if(r.rest_day)return schedule(r)
 if(r.cobbles&&r.elevation_m)return pave(r,286,style)
 if(r.discipline==='cx')return svg(800,286,rect(18,6,764,274,'#1b1e1d')+crossFacts(r,6,274,730))
 if(!r.elevation_m||!r.distance_km)return svg(800,286,rect(18,6,764,274,'#1b1e1d')+
  type(40,128,'Route profile unavailable',38,white,714)+type(41,181,[r.departure,r.arrival].filter(Boolean).join('  ›  ')||levelName(r),25,yellow,710))
 const pts=r.elevation_m,d=r.distance_km,max=Math.max(...pts),min=Math.min(...pts),climbs=passes(r,style)
 const X=km=>30+km/d*740,Y=h=>209-(alpine(r,style.date)?65:76)*(h-min)/Math.max(1,max-min)
 const ground=km=>Y(pts[Math.max(0,Math.min(100,Math.round(km/d*100)))])
 let b=rect(18,6,764,274,paper)
 b+=type(30,31,'START',18,ink,300)+type(30,48,(alpine(r,style.date)?907:pts[0])+' m',14,ink)
 b+=type(770,31,'FINISH',18,ink,300,'end')+type(770,48,(alpine(r,style.date)?1850:pts.at(-1))+' m',14,ink,150,'end')
 b+=path('M30 57v'+(ground(0)-57),'none',ink)+path('M30 55h24l-6 7 6 7H30Z','#1b6593')
 b+=checker(739,54,30,18)+path('M770 53V218','none',ink,2)
 const line=pts.map((h,n)=>X(d*n/100).toFixed(1)+' '+Y(h).toFixed(1)).join(' L')
 const groundInk={color:yellow,x:'#999',og:'#aaa',bw:'#fff'}[style.panel]
 b+=path('M30 221L'+line+'V221Z',groundInk,ink,1.8)
 b+=rect(30,219,740,31,ink)
 let labels=[]
 function marker(km,y,cx=X(km)){
  let x=X(km)
  b+=path('M'+cx+' '+y+(cx===x?'V':'L'+x+' ')+ground(km),'none','#46504e',1,'stroke-dasharray="2 3"')
  b+='<circle cx="'+x+'" cy="'+ground(km)+'" r="2.6" fill="'+ink+'"/>'
  labels.push(km)
 }
 if(alpine(r,style.date)){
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
 // Reserve space for the hardest climbs first, shifting nearby labels only as far
 // as necessary. The connector always ends at the original summit.
 const slots=[]
 const difficulty=c=>c.cat==='HC'?0:Number(c.cat)
 for(const c of [...climbs].sort((a,b)=>difficulty(a)-difficulty(b))){
  const x=X(c.km)
  let cx=alpine(r,style.date)?({4.7:61,25.2:176,99.2:607,127.9:753})[c.km]:Math.max(82,Math.min(715,x))
  let top=alpine(r,style.date)?({4.7:81,25.2:26,99.2:25,127.9:89})[c.km]:cx<180||cx>625?83:29
  if(!alpine(r,style.date)){
   const candidates=[cx,...slots.flatMap(v=>[v-102,v+102])]
   const nearest=candidates.filter(v=>v>=82&&v<=715&&Math.abs(v-cx)<=50&&slots.every(x=>Math.abs(v-x)>=101))
     .sort((a,b)=>Math.abs(a-cx)-Math.abs(b-cx))[0]
   if(nearest==null){
    if(c.km===d)b+=flag(752,88,c.cat)
    continue
   }
   cx=nearest
   slots.push(cx)
   if(top===83&&ground(c.km)<158)top=66
  }
  let edge=top+66
  if(alpine(r,style.date)&&c.cat==='HC'){
   b+=flag(cx,top,c.cat)+type(723,64,c.length+' km · '+c.grade+'%',13,ink,117,'end')
   continue
  }
  marker(c.km,Math.min(edge,ground(c.km)),cx)
  const width=alpine(r,style.date)?(c.km===4.7?62:c.km===25.2?65:46):93
  b+=flag(cx,top,c.cat)+type(cx,top+36,c.name,14,ink,width,'middle','Race')+type(cx,top+50,c.length+' km · '+c.grade+'%',12,ink,width,'middle','Race')+type(cx,top+64,c.height+' m',12,ink,width,'middle','Race')
 }
 // One baseline. Reserve the endpoints, then summits and sprint before towns.
 const placed=[30,770]
 const priorities=[...climbs.map(c=>c.km),...(alpine(r,style.date)?[89.4]:[]),...labels]
 for(const km of new Set(priorities)){
  const x=X(km)
  if(x>690||placed.some(p=>Math.abs(p-x)<46))continue
  placed.push(x)
  b+=type(x,241,km,16,yellow,42,'middle','Race')
 }
 b+=type(30,241,'0 km',16,yellow)+type(770,241,d+' km',16,yellow,82,'end')
 b+=type(30,271,'ELEVATION  '+Math.round(min)+'–'+Math.round(max)+' m',15,ink,235)
 if(alpine(r,style.date))b+=micro(400,269,'Hautes-Alpes',140,ink,'middle')+micro(665,269,'Isère',120,ink,'middle')
 return svg(800,286,b)
}

function parseRank(line){
 const raw=line.replace(/^\d+\.?\s+/,'').replace(/\s*\([a-z]{3}\)/ig,'')
 const metric=raw.match(/\s+(\+\s*.*|s\.t\.|\d[\d:]*h? .*|\d+:\d+(?::\d+)?|\d+)$/i)
 return [metric?raw.slice(0,metric.index):raw,metric?metric[1].replace(/\+\s+/,'+'):'']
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
// A constant stencil. Never blur, measure or embed any protected rider data.
export function lockTexture(){
 return '<svg width="100%" height="100%" viewBox="0 0 540 80" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3">'+
  [11,14,17,37,40,43,63,66,69].map(y=>'<path d="M12 '+y+'h126m52 0h126m52 0h126"/>').join('')+'</svg>'
}
export function lockIcon(){
 return '<svg width="18" height="24" viewBox="0 0 18 24" fill="currentColor"><path d="M2 10V7a7 7 0 0 1 14 0v3h2v14H0V10Zm3 0h8V7a4 4 0 0 0-8 0Z" fill-rule="evenodd"/></svg>'
}
function lockedPanel(x,y,w,h,label){
 return rect(x,y,w,h,'#1b1e1d')+'<g transform="translate('+x+' '+y+')" color="#828887">'+
  lockTexture().replace('100%',w).replace('100%',h)+'</g>'+rect(x+w/2-128,y+h/2-20,256,40,ink)+
  '<g transform="translate('+(x+w/2-111)+' '+(y+h/2-12)+')" color="'+yellow+'">'+lockIcon()+'</g>'+
  type(x+w/2+12,y+h/2+7,label,21,white,200,'middle')
}
function gcContent(prior,x,y,w){
 if(prior.hidden)return lockedPanel(x,y-20,w,56,'Standings hidden')
 if(!prior.rows.length)return type(x,y+15,'Standings unavailable',23,white,w)
 return trio(prior.rows,x,y,w)
}
function standingsFooter(prior,w,note){
 let b=gcBanner(prior,18,3,w,note)
 if(prior.hidden)return b+lockedPanel(18,38,w,tall()?142:58,'Standings hidden')
 if(!tall()||!prior.rows.length)return b+gcContent(prior,24,60,w-8)
 const leaders=['Points','Mountains','Youth'].filter(k=>prior.tables[k]?.length)
 const left=leaders.length?w-208:w
 b+=gcRows(prior.rows,left)
 leaders.forEach((key,i)=>{
  const [who]=parseRank(prior.tables[key][0])
  b+=type(32+left,54+i*45,key.toUpperCase(),14,yellow,180)+type(32+left,74+i*45,who,19,white,180)
 })
 return b
}
function footer(r,i,main){
 const prior=previousGC(r),day=protectedDay(r,prior),note=revealNote(r,day),limit=day?(tall()?600:642):764
 let b=''
 if(prior){
  b=standingsFooter(prior,limit,note)
 }else if(r.cobbles){
  const [first,...rest]=keySectors(r)
  const points=[first,rest.at(-1)||first,r.cobbles.at(-1)]
  points.forEach((c,i)=>{
   const w=limit/3,x=20+i*w
   const window=c.window_local?.map((t,j)=>startSlot({start_local:t,start_utc:c.window_utc?.[j],start_day:r.start_day})[1])
   b+=micro(x,21,['First cobbles',points[1].name,'Last cobbles'][i],w-12,yellow)
   b+=type(x,52,+(r.distance_km-c.km).toFixed(1)+' km to go',22,white,w-12)
   if(window)b+=type(x,80,'Est. '+window.join('–'),17,grey,w-12)
  })
  if(note)b+=rect(18,58,limit,35,ink)+type(20,83,note,19,yellow,limit)
 }else if(r.discipline==='cx'||!r.elevation_m){
  const next=upcoming()
  if(note)b=type(22,59,note,23,yellow,limit)
  else if(next&&r.discipline!=='cx')b=nextLine(next,0)

 }else if(day){
  b=type(20,60,note||'Race results available',25,yellow,limit)
 }else{
  const next=upcoming()
  const climbs=passes(r),final=climbs.at(-1)
  if(i===7&&final&&main!==4){
   b=micro(20,30,'Last classified climb',280,yellow)+type(20,70,final.name,29,white,355)
   b+=type(780,65,final.length+' km   /   '+final.grade+'%   /   '+final.height+' m',25,white,375,'end')
  }else if(next&&(i!==6||r.stage==='1')){
   b=nextLine(next,0)
  }else if(r.stage&&r.stage!=='1'&&s.mode!=='live'){
   b=micro(20,29,'General classification',410,grey)+type(20,68,s.mode==='timed'?'Standings delayed':'Standings hidden',26)
   if(next)b+=type(780,66,name(next.races[0]),22,white,405,'end')
  }else{
   b=micro(20,30,'Race information',390,yellow)+type(20,68,r.classification||r.discipline.toUpperCase(),23)
   b+=type(780,65,r.rest_day?'Recovery day':r.start===r.end?'Single-day event':r.stage==='1'?'Opening stage':'No standings available',22,white,440,'end')
  }
 }
 if(tall()&&!prior)b='<g transform="translate(0 43)">'+b+'</g>'
 return svg(800,tall()?190:102,b)+(day?scan(r,day):'')
}
function nextLine(next,y){
 if(!next)return ''
 const a=next.races[0]
 const facts=[a.terrain&&kind(a),a.distance_km&&distance(a),a.start_local&&startSlot(a)[1]].filter(Boolean).join('   /   ')
 return type(20,y+28,['NEXT UP',fmt(next.day),heading(a).title,heading(a).badge,heading(a).context].filter(Boolean).join('   /   ').toUpperCase(),17,yellow,760)+
  type(20,y+69,a.route||a.venue||levelName(a),26,white,426)+type(780,y+67,facts,21,white,315,'end')
}

function crossPreview(next){
 const cup=next.classification==='CDM'
 const division=heading(next).context.includes(category(next))||heading(next).badge===category(next)
 const label='NEXT '+(division?category(next).toUpperCase()+'’S ':'')+(cup?'WORLD CUP':'RACE')
 const title=heading(next).title
 const [zone,clock]=startSlot(next)
 const date=fmt(next.day).toUpperCase()
 const when=date+(next.start_local?'   /   '+clock+(zone==='Local start'?' LOCAL':''):'')
 return {label,title,zone,clock,date,when}
}
function nextCrossBanner(next,y,compact=false){
 const {label,title,zone,clock,date,when}=crossPreview(next)
 if(compact){
  return rect(18,y,764,34,yellow)+type(32,y+23,label,16,ink,206)
   +type(251,y+23,title.toUpperCase(),19,ink,242)
   +type(765,y+23,when,17,ink,257,'end')
 }
 return rect(18,y,764,134,'#1b1e1d')+rect(18,y,7,134,yellow)
   +type(43,y+37,label,19,yellow,472)
   +type(41,y+100,title.toUpperCase(),46,white,466,'start','Race')
   +rect(524,y+20,2,94,grey)
   +type(756,y+40,date,22,white,213,'end')
   +type(756,y+91,next.start_local?clock:'Time unknown',34,yellow,213,'end')
   +(next.start_local?micro(756,y+116,zone,215,grey,'end'):'')
}
function table(rows,label,x,y,w,accent=yellow,h=tall()?76:51){
 let b=rect(x,y,w,37,accent)+type(x+13,y+26,label.toUpperCase(),18,ink,w-26)
 rows.slice(0,3).forEach((line,i)=>{
  const [who,metric]=parseRank(line),top=y+37+i*h,base=top+Math.floor(h/2)+7
  b+=rect(x,top,w,h-1,'#222625')+type(x+14,base,i+1,19,accent)+type(x+44,base,who,tall()?25:22,white,w-155)+type(x+w-12,base,metric,18,grey,95,'end')
  if(['og','bw'].includes(s.panel)&&i)b+=rect(x,top,w,1,grey)
 })
 return b
}
function resultsScreen(r){
 const g=groups(r.result),second=g.GC||g['World Cup'],label=r.stage?'Stage podium':'Race podium'
 let b=mast(r,0).replace('<svg','<svg x="0" y="0"')
 if(r.discipline==='cx'){
  const next=followToday().length===1?nextCrossRace(r):null
  const rowHeight=Math.floor((height()-(next?177:22)-140)/3)
  b+=table(g.Podium,label,18,103,second?375:764,paper,rowHeight)
  if(second)b+=table(second,'World Cup standings',406,103,376,yellow,rowHeight)
  if(next)b+=nextCrossBanner(next,height()-155)
 }else if(!second){
  b+=rect(18,107,764,44,yellow)+type(33,137,r.stage?'PODIUM':'FINAL PODIUM',22,ink)
  g.Podium.forEach((v,i)=>{
   const [who,metric]=parseRank(v),h=tall()?140:101,y=153+i*h
   b+=rect(18,y,764,h-3,'#1b1e1d')+type(41,y+h/2+15,i+1,42,i?grey:yellow)+type(130,y+h/2+13,who,39,white,448)+type(754,y+h/2+10,metric,28,white,155,'end')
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
   b+=nextLine(upcoming(),325)
  }
  if(tall())b+='</g>'
 }
 return svg(800,height(),b)
}

function levelName(r){
 return {CDM:'World Cup',CM:'World Championships',C2:'Class 2',C1:'Class 1',
  '1.UWT':'WorldTour','2.UWT':'WorldTour','1.WWT':'Women’s WorldTour','2.WWT':'Women’s WorldTour'}[r.classification]||r.classification||stage(r)
}
function crossFacts(r,y,h,w,peer){
 if(r.exampleCircuit&&w>=700)return exampleCircuit(r,y,h)
 const mid=y+h/2,cup=r.cup_round&&r.cup_total
 const venue=r.venue||r.name.replace(/^UCI World Cup /i,'')
 const place=venue.split(', ')
 const country=place.length>1?place.at(-1):''
 const season=+r.start.slice(0,4)-(Number(r.start.slice(5,7))<7?1:0)
 const level=cup?[season+' / '+String(season+1).slice(-2)].filter(Boolean).join('   ·   '):levelName(r)
 const headline=cup&&country?country:venue
 const gap=peer&&peer.name===r.name?(startInstant(r)-startInstant(peer))/60000:0
 const order=gap&&Number.isFinite(gap)?(gap<0?'First start':'Second start')+'   /   '+Math.abs(gap)+' min apart':''
 const size=Math.min(62,h*.29)
 let b=rect(35,mid-h*.32,5,h*.64,yellow)
 b+=type(57,mid-h*.18,level.toUpperCase(),Math.min(22,h*.145),yellow,w-42)
 b+=type(55,mid+size*.54,headline.toUpperCase(),size,white,w-42,'start','Race')
 if(cup){
  const step=Math.min(47,(w-54)/r.cup_total),base=mid+h*.29
  for(let i=1;i<=r.cup_total;i++){
   const current=i===r.cup_round
   b+=rect(57+(i-1)*step,base-(current?9:3),step-5,current?14:3,current?yellow:grey)
  }
 }else if(order)b+=type(57,mid+h*.37,order,19,grey,w-40)
 return b
}
function details(r){
 return [r.route,r.distance_km&&distance(r),r.terrain&&kind(r),r.cobbles&&cobbleSummary(r).sectors+' sectors'].filter(Boolean).join('   /   ')
}
function compact(r,index,pair){
 const extra=tall()?60:0,y=index*(223+extra),win=openResult(r),prior=previousGC(r)
 const day=protectedDay(r,prior),note=revealNote(r,day),width=day?582:726
 let b=rect(17,0,766,211+extra,'#1d2120')
 b+=raceBar(r)
 if(win){
  const g=groups(r.result),other=g.GC||g['World Cup']
  function side(rows,x,w,heading){
   let part=type(x,89,heading.toUpperCase(),19,grey,w)
   rows.slice(0,3).forEach((line,i)=>{
    const [who,metric]=parseRank(line),top=124+i*35+(i+1)*extra/3
    part+=type(x,top,i+1,19,yellow)+type(x+29,top,who,other?20:24,white,w-124)+type(x+w,top,metric,18,grey,92,'end')
   })
   return part
  }
  b+=side(g.Podium,34,other?349:729,'Podium')
  if(other)b+=rect(399,80,1,116+extra,grey)+side(other,414,349,g.GC?'GC':'World Cup')
 }else{
  if(available(r))b+=lockedPanel(18,70,550,140+extra,'Results hidden')
  else if(r.discipline==='cx')b+=crossFacts(r,65,146+extra,width,pair[1-index])
  else if(prior){
   b+=gcBanner(prior,34,83,width,note)+gcContent(prior,34,153+extra/2,width)
  }else if(r.elevation_m&&r.distance_km){
   const pts=r.elevation_m,min=Math.min(...pts),max=Math.max(...pts)
   const left=34,right=left+width,high=left+width*pts.indexOf(max)/(pts.length-1)
   const line=pts.map((h,n)=>(left+n*width/(pts.length-1))+' '+(166+extra-(54+extra)*(h-min)/(max-min||1))).join('L')
   b+=path('M34 '+(170+extra)+'L'+line+'V'+(170+extra)+'Z',yellow)
   b+=path('M'+high+' 103V'+(169+extra),'none',white,1.3,'stroke-dasharray="3 3"')
   b+=type(high,98,max+' m',15,white,90,high<left+50?'start':high>right-50?'end':'middle')
   b+=checker(right-24,112,24,16)+path('M'+right+' 112V'+(170+extra),'none',white,1.5)
   for(let i=0;i<5;i++){
    const x=left+width*i/4
    b+=path('M'+x+' '+(170+extra)+'v5','none',grey,1.5)
    b+=type(x,194+extra,i===4?'FINISH':+(r.distance_km*i/4).toFixed(1)+' km',14,grey,95,!i?'start':i===4?'end':'middle')
   }
  }else{
   b+=type(34,123+extra/2,levelName(r),26,white,width)+type(34,160+extra/2,r.rest_day?'Rest day':'Route profile unavailable',20,grey,width)
  }
  if(note&&(!prior||available(r)))b+=type(762,88,note,16,yellow,178,'end')
 }
 return '<div class="pair" style="position:absolute;left:0;top:'+ (40+y)+'px;width:800px;height:'+(211+extra)+'px">'+svg(800,211+extra,b)+(day?scan(r,day):'')+'</div>'
}
function rotationDivider(){
 const count=pageCount()
 if(count<2)return rect(18,9,764,1,grey)
 const w=count>9?90:28+(count-1)*16
 let x=400-w/2
 let b=rect(18,9,x-32,1,grey)+rect(814-x,9,x-32,1,grey)
 if(count>9)b+=type(400,15,(s.page+1)+' / '+count,16,white,90,'middle')
 else for(let i=0;i<count;i++){
  const active=i===s.page,len=active?28:8
  b+='<rect x="'+x+'" y="5" rx="4" width="'+len+'" height="8" fill="'+(active?yellow:white)+'"/>'
  x+=len+8
 }
 return '<g class="rotation" aria-label="Race '+(s.page+1)+' of '+count+'">'+b+'</g>'
}
function secondaryCard(other,h){
 const result=openResult(other),prior=previousGC(other),day=protectedDay(other,prior),note=revealNote(other,day)
 let bar=rect(18,0,764,h-6,'#222625')
 bar+=raceBar(other)
 if(result){
  const g=groups(other.result)
  g.Podium.slice(0,3).forEach((line,i)=>{
   const x=30+i*250
   bar+=type(x,94,i+1,19,yellow)+type(x+26,94,parseRank(line)[0],21,white,207)
  })
  if(g.GC?.length)bar+=type(30,119,'GC LEADER   /   '+parseRank(g.GC[0])[0].toUpperCase(),16,grey,705)
 }else{
  const w=day?520:727
  if(available(other))bar+=lockedPanel(18,68,w,84,'Results hidden')
  else if(other.discipline==='cx'&&other.venue)bar+=type(30,101,other.venue,21,white,w)
  else if(prior)bar+=gcBanner(prior,24,73,w)+gcContent(prior,27,128,w)
  else if(!day)bar+=type(30,102,other.rest_day?'Next stage pending':levelName(other),20,grey,w)
  if(note)bar+=type(30,h-14,note,17,grey,w)
 }
 return svg(800,h,bar)+(day?scan(other,day):'')
}
// Only the secondary card rotates. Leave the divider outside both cards.
function priorityScreen(r,other){
 const H=height(),secondaryH=protectedDay(other,previousGC(other))||(!openResult(other)&&previousGC(other))?188:tall()?154:134,top=H-secondaryH-18,bodyH=top-92
 const win=openResult(r),prior=previousGC(r),day=protectedDay(r,prior),note=revealNote(r,day)
 let main=mast(r,0)
 if(win){
  const g=groups(r.result),second=g.GC||g['World Cup']
  const next=nextCrossRace(r)
  const rowH=Math.floor((bodyH-50-(next?42:0))/3)
  let rows=table(g.Podium,r.stage?'Stage podium':'Race podium',18,6,second?375:764,paper,rowH)
  if(second)rows+=table(second,g.GC?'General classification':'World Cup standings',406,6,376,yellow,rowH)
  if(next)rows+=nextCrossBanner(next,bodyH-36,true)
  main+=svg(800,bodyH,rows)
 }else if(available(r)){
  main+=svg(800,bodyH,lockedPanel(18,8,563,bodyH-16,'Results hidden')+(note?type(758,24,note,16,grey,168,'end'):''))+scan(r,day)
 }else if(r.discipline==='cx'){
  const facts=rect(18,6,764,bodyH-10,'#1b1e1d')+crossFacts(r,6,bodyH-10,day?565:730)
  main+=svg(800,bodyH,facts+(note?type(758,44,note,17,yellow,156,'end'):''))+(day?scan(r,day):'')
 }else if(!day&&!prior&&r.elevation_m){
  main+=r.cobbles?pave(r,bodyH):course(r).replace('height="286"','height="'+bodyH+'" preserveAspectRatio="none"')
 }else{
  const w=day?590:764
  let body=''
  if(r.elevation_m){
   const pts=r.elevation_m,min=Math.min(...pts),max=Math.max(...pts)
   const baseline=bodyH-(prior?112:note?50:16)
   const line=pts.map((z,i)=>(18+i*w/(pts.length-1))+' '+(baseline-6-(baseline-52)*(z-min)/(max-min||1))).join('L')
   body+=path('M18 '+baseline+'L'+line+'V'+baseline+'Z',yellow)
   body+=micro(20,28,r.departure||'Start',240)+micro(18+w,28,r.arrival||'Finish',240,white,'end')
   body+=checker(w-8,34,26,16)
  }else{
   body+=type(20,58,levelName(r),30,white,w)+type(20,99,'Route profile unavailable',22,grey,w)
  }
  if(prior)body+=gcBanner(prior,18,bodyH-100,w,note)+gcContent(prior,20,bodyH-42,w)
  else if(note)body+=type(20,bodyH-14,note,19,yellow,w)
  main+=svg(800,bodyH,body)+(day?scan(r,day):'')
 }
 return '<div class="screen"><div class="lead" style="height:'+top+'px">'+main+'</div>'+svg(800,18,rotationDivider())+'<div class="runner" style="height:'+secondaryH+'px">'+secondaryCard(other,secondaryH)+'</div></div>'
}
function restSummary(r,prior,layout){
 const H=height(),next=upcoming(),keys=['Points','Mountains','Youth'].filter(k=>prior.tables[k]?.length)
 const w=keys.length?418:764
 let b=mast(r,layout)+gcBanner(prior,18,98,w)
 const rows=prior.rows.slice(0,5),step=(H-213)/rows.length
 rows.forEach((v,i)=>{
  const [who,t]=parseRank(v),y=131+i*step,ty=y+step/2+7
  b+=rect(18,y,w,step-2,'#222625')+type(33,ty,i+1,22,yellow)+type(67,ty,who,24,white,w-172)+type(w,ty,t||(!i?'Leader':''),21,white,108,'end')
 })
 keys.forEach((key,i)=>{
  const y=98+(H-178)*i/keys.length
  b+=rect(458,y,324,2,grey)+type(465,y+23,key.toUpperCase(),17,yellow)
  prior.tables[key].slice(0,tall()?3:2).forEach((v,j)=>{
   const [who,score]=parseRank(v),ty=y+52+30*j
   b+=type(465,ty,j+1,18,grey)+type(492,ty,who,20,white,175)+type(774,ty,score,19,white,100,'end')
  })
 })
 if(next){
  const n=next.races.find(e=>e.id===r.id)||next.races[0]
  b+=rect(18,H-67,764,49,paper)+type(30,H-35,fmt(next.day).toUpperCase()+'   /   '+stage(n).toUpperCase(),18,ink,211)+type(260,H-35,n.route||n.name,21,ink,292)+type(765,H-35,[n.distance_km&&distance(n),startSlot(n)[1]].filter(Boolean).join('   /   '),19,ink,192,'end')
 }
 return svg(800,H,b)
}

const tall=()=>s.tall??(s.panel==='x')
const height=()=>tall()?600:480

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

function panelColors(html){
 if(s.panel==='color')return html
 const k={x:0,og:1,bw:2}[s.panel]
 return html.replace(/(fill|stroke)="(#[a-f0-9]{3,6})"/g,(all,attr,c)=>
   grayPalette[c]?attr+'="#'+grayPalette[c][k]+'"':all)
}
