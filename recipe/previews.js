import venues from '../planning/cx-venues.json' with {type:'json'}

const forecastWindow=72*3600000
const limits={temp_c:[-60,60],rain_pct:[0,100],precip_mm:[0,300],
  wind_kmh:[0,300],gust_kmh:[0,400],direction_deg:[0,360],prior_48h_mm:[0,1500]}

export async function publishProgramme(db,item,now=Date.now()){
  const {category,source,venue,day,start_utc,weather}=item
  if(!Object.hasOwn(venues,venue)||!['men','women'].includes(category)||
      !/^\d+$/.test(source)||!/^\d{4}-\d\d-\d\d$/.test(day)||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\+00:00$/.test(start_utc))return false
  const when=Date.parse(start_utc)
  if(!Number.isFinite(when)||when<=now||when-now>70*86400000)return false
  const timeZone=venues[venue].zone
  if(new Date(when).toLocaleDateString('sv-SE',{timeZone})!==day)return false
  const clock=new Date(when).toLocaleTimeString('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'})
  if(clock<'07:00'||clock>'22:00')return false
  if(weather && (when-now>forecastWindow||Object.keys(weather).length!==Object.keys(limits).length||
    !Object.entries(limits).every(([key,[lo,hi]])=>Number.isFinite(weather[key])&&weather[key]>=lo&&weather[key]<=hi)))return false
  const row=await db.prepare(`SELECT e.key idx,e.value event FROM agenda a JOIN json_each(a.races) e
    JOIN cx_sources s ON s.day=a.day AND s.race=json_extract(e.value,'$.id')
    WHERE a.day=? AND s.source_id=?`).bind(day,source).first()
  if(!row)return false
  const race=JSON.parse(row.event)
  if(race.category!==category||race.name!=='UCI World Cup '+venue||race.classification!=='CDM'||
    race.discipline!=='cx'||race.cancelled||race.rest_day||Date.parse(race.start_utc)<=now)return false
  const patch={start_day:day,start_local:clock,start_utc,programme_checked:now}
  if(weather)patch.forecast={...weather,checked:now}
  else if(race.start_utc!==start_utc)patch.forecast=null
  // Apply only whitelisted fields to one matching race. Keep the paired event intact.
  const path='$['+row.idx+']'
  return !!await db.prepare(`UPDATE agenda SET races=json_set(races,?1,
    json_patch(json_extract(races,?1),?2)) WHERE day=?3 AND json_extract(races,?1)=?4
    AND NOT EXISTS(SELECT 1 FROM results WHERE race=?5 AND day=?3) RETURNING day`)
    .bind(path,JSON.stringify(patch),day,row.event,race.id).first()
}

export function previewFields(r,now=Date.now()){
  const venue=r.classification==='CDM' && venues[r.name?.replace(/^UCI World Cup /,'')]
  if(!venue)return {}
  const extra={features:venue.features}
  if(r.programme_checked)extra.programme_url='https://www.ucicyclocrossworldcup.com/en/calendar/2026-2027/'+venue.slug
  const age=now-r.forecast?.checked
  const until=Date.parse(r.start_utc)-now
  if(until<=forecastWindow&&age>=0&&age<=(until<=86400000?3:12)*3600000&&until>=-2*3600000)
    extra.weather={...r.forecast,source:'Open-Meteo',url:'https://open-meteo.com/',for_utc:r.start_utc}
  return extra
}

// Use last successful refresh, since a scheduled runner can arrive hours late.
export async function duePreviews(db,today,now){
  const {results}=await db.prepare(`SELECT day,races FROM agenda
    WHERE day BETWEEN ?1 AND date(?1,'+10 days') ORDER BY day`).bind(today).all()
  return results.filter(({day,races})=>{
    const delta=(Date.parse(day)-Date.parse(today))/86400000
    const interval=(delta<=1?1:delta<=6?6:24)*3600000
    return JSON.parse(races).some(r=>{
      if(r.discipline!=='cx'||r.classification!=='CDM'||r.cancelled||r.rest_day||
        Date.parse(r.start_utc)<=now)return false
      const checked=r.programme_checked||0
      return now-checked>=interval || (Date.parse(r.start_utc)-now<=forecastWindow &&
        (now-checked>=3600000 || Date.parse(r.start_utc)-checked>forecastWindow) &&
        now-(r.forecast?.checked||0)>=interval)
    })
  }).map(row=>row.day)
}
