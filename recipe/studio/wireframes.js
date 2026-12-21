// Synthetic content only. Render the same Liquid as Full, one example per structure.
import {readFileSync} from 'node:fs'
import {Liquid} from 'liquidjs'
const engine=new Liquid({strictFilters:true})
const template=engine.parse(readFileSync('recipe/full.liquid','utf8'))
const date='2026-07-24'
const course={summits:[{x:305,y:32},{x:706,y:10}],legend:['First climb','High point'],
  track:'0,82 70,76 94,79 146,62 190,69 224,54 245,57 305,32 359,65 409,68 456,59 503,75 558,70 593,53 632,56 706,10 775,62 810,67 873,54 912,62 959,39 1000,25'}
const stage={stage:'7',category:'men',discipline:'road',distance_km:156,terrain:'mountains',ascent_m:1850,
  header:{badge:'Stage 7',route:'Town A → Town B',title:'Stage race',facts:'156 km · Mountain'}}
const rows=['1. First rider','2. Second rider +0:24','3. Third rider +1:06']
const jerseys={Points:['1. Points leader 184'], Mountains:['1. Climb leader 68'], Youth:['1. Young rider 26:42:11']}
const prior={day:'2026-07-23',stage:'6',rows,leaders:Object.entries(jerseys).map(([label,[row]])=>({label,row}))}
const qr='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="white"/><path d="M6 6h22v22H6zM52 6h22v22H52zM6 52h22v22H6zM38 6v14m0 12v12H6m68-6H52v24H38v14m25-24h11v18H61" stroke="black" stroke-width="5" fill="none"/></svg>'
const overview={...stage,course,status:'finished',view:'course',start_gc:prior,qr_day:date,qr_stage:stage.stage,
  qr_url:'data:image/svg+xml;base64,'+Buffer.from(qr).toString('base64')}
const tables={Podium:['1. Stage winner 4:18:21','2. Runner-up +0:12','3. Third place +0:31'],GC:rows,...jerseys}
const result={...stage,status:'finished',view:'results',tables}
const race=(category,start_local)=>({category,course,start_local,discipline:'road',view:'course',
  header:{badge:category==='men'?'Men':'Women',title:'One-day race',route:'Start town → Finish town',
          facts:category==='men'?'212 km · Hilly':'146 km · Hilly'}})
const first=race('women','10:15'),second=race('men','13:30')
const groups=[]
function layout(group,id,title,icon,description,races,extra={}){
  const html=engine.renderSync(template,{date,total:races.length,races,...extra})
  groups.push({group,id:'base-'+id,title,icon,description,states:[{name:'Baseline',source:null,html}]})
}
layout('Single race','overview','Race overview','peaks','Course or venue, with optional dated standings and reveal code.',[overview])
layout('Single race','tables','Standings','lines','Podium, GC or cup standings. Rest days reuse the tables with a next-stage strip.',[result])
layout('Two races','equal','Equal split','split','Two equal slots. Each can show a course, standings or protected results.',[first,second])
layout('Two races','priority','Priority split','pin','A larger featured race and a compact second race with its own status.',[
  {...stage,view:'course',course,start_local:'12:30',priority:true},
  {...first,view:'results',status:'finished',tables:{Podium:tables.Podium},secondary:true}])
layout('Calendar','upcoming','Next up','calendar','Countdown with up to two upcoming races and an optional following date.',[],{
  upcoming:{day:'2026-07-27',days:3,races:[{...stage,start_local:'12:30'},first]},
  following:{day:'2026-08-02',header:{title:'Next event'}}})
console.log(JSON.stringify(groups))
