import days from '../planning/road-days.json' with {type:'json'}

// Only editions with checked mappings can receive results. Calendar order alone
// cannot distinguish rest days, prologues and cancelled stages.
export async function roadQueue(db,today,now){
  const first=new Date(Date.parse(today)-2*86400000).toISOString().slice(0,10)
  if(!Object.keys(days).some(day=>day>=first&&day<=today))return []
  const {results}=await db.prepare(`SELECT a.day,e.value event
    FROM agenda a JOIN json_each(a.races) e WHERE a.day BETWEEN ? AND ?
    AND json_extract(e.value,'$.discipline')='road'
    AND NOT EXISTS(SELECT 1 FROM results r WHERE r.race=json_extract(e.value,'$.id') AND r.day=a.day)`)
    .bind(first,today).all()
  const jobs=[]
  for(const {day,event} of results){
    const r=JSON.parse(event)
    if(r.cancelled||r.rest_day||Date.parse(r.start_utc)>now)continue
    const entries=(days[day]||[]).filter(d=>d.name===r.name&&d.category===r.category&&
      d.stage===(r.stage==null?null:String(r.stage)))
    if(entries.length!==1)continue
    const {source,slot}=entries[0]
    jobs.push({kind:'road',source,slot,day,race:r.id,category:r.category})
  }
  return jobs
}

export async function saveRoad(db,job,groups){
  if(!groups||!Array.isArray(groups.Podium)||groups.Podium.length!==3)return false
  const lines=[]
  for(const [label,rows] of Object.entries(groups)){
    if(!['Podium','GC','Points','Mountains','Youth'].includes(label)||!Array.isArray(rows)||
       rows.length<1||rows.length>(label==='GC'?5:3))return false
    if(!rows.every((line,i)=>typeof line==='string'&&line.startsWith((i+1)+'. ')&&
      line.length<=150&&/\p{L}/u.test(line)&&!/[<>\p{Cc}]/u.test(line)))return false
    lines.push(label,...rows)
  }
  const names=groups.Podium.map(s=>s.slice(3).replace(/ (?:\+|\d+:|\().*$/,'').trim())
  if(!names.every(s=>/\p{L}/u.test(s))||new Set(names).size!==3)return false
  return !!await db.prepare(`INSERT INTO results(race,stage,day,winner,standings)
    VALUES(?,?,?,?,?) ON CONFLICT(race,stage) DO NOTHING RETURNING race`)
    .bind(job.race,job.slot,job.day,names[0],lines.join('\n')).first()
}

export function passages(r){
  const windows=r.cobbles?.filter(c=>c.window_utc?.length===2 &&
    /Arenberg|Mons-en-Pévèle|Carrefour de l/i.test(c.name))
  if(windows?.length)return windows.map(({name,km,window_utc})=>({name,km,window_utc}))
}
