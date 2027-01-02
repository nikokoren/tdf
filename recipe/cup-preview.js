import {groups} from '../studio/standings.js'
import {memo} from './memo.js'

function leaders(snapshot){
  const lines=groups(snapshot)['World Cup']
  if(lines?.length!==3)return
  const rows=[]
  for(const [i,line] of lines.entries()){
    const m=/^([123])\. ([\p{L}\p{M} .’'‐–-]+) (\d{1,4})$/u.exec(line)
    if(!m||Number(m[1])!==i+1||!Number(m[3])||Number(m[3])>(rows.at(-1)?.points??5000)||
      rows.some(r=>r.name===m[2]))return
    rows.push({name:m[2],points:Number(m[3]),gap:i?rows[0].points-Number(m[3]):0})
  }
  return rows
}

// A points table incorporates every previous round, even races outside the playlist.
// Only future dates are filtered by picks. Never infer a missing table from older data.
export async function cupPreview(db,today,day,events,accepts,reader,mode,cutoff){
  const first=events[0]
  if(!first?.cup_round||!events.every(r=>r.discipline==='cx'&&r.classification==='CDM'&&
    r.name===first.name&&r.cup_round===first.cup_round))return
  const year=Number(day.slice(0,4))-(day.slice(5,7)<'07'?1:0)
  // The whole season once for everybody, then only this reader's own scans.
  const season=await memo(db,'cup/'+year,async()=>(await db.prepare(`SELECT a.day,e.value event,r.stage,r.standings,t.at
    FROM agenda a,json_each(a.races) e
    LEFT JOIN results r ON r.race=json_extract(e.value,'$.id') AND r.day=a.day
    LEFT JOIN published t ON t.race=r.race AND t.stage=r.stage
    WHERE a.day>=?1 AND a.day<?2 AND json_extract(e.value,'$.classification')='CDM'
    AND json_extract(e.value,'$.discipline')='cx' ORDER BY a.day`)
    .bind(year+'-07-01',(year+1)+'-07-01').all()).results.map(({event,...row})=>{
      const {id,name,category,discipline,classification,cup_round,cancelled,rest_day}=JSON.parse(event)
      return {...row,r:{id,name,category,discipline,classification,cup_round,cancelled,rest_day}}
    }))
  const seen=mode==='live'?{}:Object.fromEntries((await db.prepare(`SELECT race,stage FROM progress WHERE reader=?1
    AND race IN (SELECT value FROM json_each(?2))`)
    .bind(reader,JSON.stringify(season.filter(x=>x.stage).map(x=>x.r.id))).all()).results.map(p=>[p.race,p.stage]))
  const dates=[],tables=[],forms=[]
  const rows=season.filter(x=>x.day!==day).map(x=>({...x,seen:x.stage?seen[x.r.id]:undefined}))
  for(const {day:d,r} of rows){
    if(d<=day||r.cancelled||r.rest_day||!accepts(r))continue
    const venue=r.name.replace(/^UCI World Cup /,'')
    if(!dates.some(x=>x.day===d&&x.venue===venue))dates.push({day:d,venue})
    if(dates.length===3)break
  }
  for(const {category,cup_round,entry_preview:field,start_utc} of events){
    const past=rows.filter(x=>x.day<day&&x.r.category===category)
    // Opening a round also opens every round before it.
    const opened=past.findLastIndex(x=>x.seen>=x.stage||(mode==='timed'&&x.at>0&&x.at<=cutoff))
    if(!past.length||past.length!==cup_round-1||!past.every((x,i)=>x.day<today&&x.r.cup_round===i+1&&
      x.stage>0&&(mode==='live'||i<=opened)))continue
    const recent=field?.individual?past:past.slice(-5)
    const now=Date.now(),until=Date.parse(start_utc)-now
    if(field&&until>0&&until<=5*86400000&&now>=field.checked&&
       now-field.checked<=(until<=86400000?3:12)*3600000&&
       field.days.length===recent.length&&recent.every((x,i)=>x.day===field.days[i]))
      forms.push({category,individual:field.individual,kind:field.kind,count:field.count,first:cup_round-recent.length,last:cup_round-1,riders:field.riders})
    const last=past.at(-1)
    const top=leaders(last.standings)
    if(!top)continue
    const total=first.cup_total
    const future=rows.filter(x=>x.day>day&&x.r.category===category)
    const complete=year===2026&&total===12&&future.length===total-cup_round&&
      future.every((x,i)=>!x.r.cancelled&&!x.r.rest_day&&x.r.cup_round===cup_round+i+1)&&
      past.every(x=>!x.r.cancelled&&!x.r.rest_day)&&top[0].points<=40*past.length
    const scenario=complete?titleScenario(top[1].gap,total-cup_round+1):undefined
    tables.push({category,as_of:last.day,round:cup_round-1,leaders:top,scenario})
  }
  return {dates,...(forms.length?{forms}:{}),...(tables.length?{tables}:{})}
}

// UCI 5.3.013, July 2026. All elite rounds count. A win over second
// gains at least ten. Equal totals need countback, never assume a winner.
export function titleScenario(gap,rounds){
  const available=rounds*40
  if(gap>available)return 'TITLE SECURED'
  if(gap+10>available-40)return 'LEADER CLINCHES WITH WIN'
  return available+' PTS AVAILABLE'
}
