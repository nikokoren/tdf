import courses from '../planning/cx-course-facts.json' with {type:'json'}
import venues from '../planning/cx-venues.json' with {type:'json'}

const forecastWindow=72*3600000
export const limits={temp_c:[-60,60],rain_pct:[0,100],precip_mm:[0,300],
  wind_kmh:[0,300],gust_kmh:[0,400],direction_deg:[0,360],prior_48h_mm:[0,1500]}

function validEntries({count,days,riders,kind,individual=false},day){
  return typeof individual==='boolean'&&['entry','start'].includes(kind)&&Number.isInteger(count)&&count>=3&&count<=200&&
    Array.isArray(days)&&days.length>0&&days.length<=(individual?12:5)&&days.every((d,i)=>
      typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d<day&&(!i||days[i-1]<d))&&
    Array.isArray(riders)&&riders.length>=1&&riders.length<=3&&
    new Set(riders.map(r=>r?.name)).size===riders.length&&riders.every(r=>
      typeof r?.name==='string'&&/^[\p{L}\p{M} .’'‐–-]{2,100}$/u.test(r.name)&&
      Array.isArray(r.places)&&r.places.length===Math.min(5,days.length)&&r.places.some(Boolean)&&
      r.places.every((n,i)=>individual?
        (n===0?!r.places.slice(0,i).some(Boolean):['DNF','DSQ'].includes(n)||Number.isInteger(n)&&n>0&&n<=200)
        :Number.isInteger(n)&&n>=0&&n<=20))
}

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
  const worlds=venue==='Oostende'
  if(worlds&&(day!==(category==='women'?'2027-01-30':'2027-01-31')||item.entries))return false
  if(race.category!==category||race.name!==(worlds?'UCI World Championships ':'UCI World Cup ')+venue||
    race.classification!==(worlds?'CM':'CDM')||
    race.discipline!=='cx'||race.cancelled||race.rest_day||Date.parse(race.start_utc)<=now)return false
  const patch={start_day:day,start_local:clock,start_utc,programme_checked:now}
  const field=item.entries
  // Only keep the short display projection, never birth years or the raw sheet.
  if(field&&(when-now>5*86400000||!validEntries(field,day)))return false
  patch.entry_preview=field?{individual:!!field.individual,kind:field.kind,count:field.count,days:field.days,checked:now,
    riders:field.riders.map(({name,places})=>({name,places}))}:null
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
  const worlds=r.classification==='CM'&&r.name==='UCI World Championships Oostende'
  const name=worlds?'Oostende':r.name?.replace(/^UCI World Cup /,'')
  const venue=worlds||r.classification==='CDM'&&name!=='Oostende'?venues[name]:null
  if(!venue)return {}
  const extra={features:venue.features,circuit:venue.circuit}
  const history=courses[name]
  const day=Object.keys(history||{}).filter(d=>d<(r.start_day||r.start)&&history[d][r.category]).sort().at(-1)
  if(day)extra.previous_lap={year:day.slice(0,4),km:history[day][r.category].lap_km}
  if(r.programme_checked)extra.programme_url=venue.programme||'https://www.ucicyclocrossworldcup.com/en/calendar/2026-2027/'+venue.slug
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
      if(r.discipline!=='cx'||!['CDM','CM'].includes(r.classification)||r.cancelled||r.rest_day||
        Date.parse(r.start_utc)<=now)return false
      const checked=r.programme_checked||0
      return now-checked>=interval || (Date.parse(r.start_utc)-now<=forecastWindow &&
        (now-checked>=3600000 || Date.parse(r.start_utc)-checked>forecastWindow) &&
        now-(r.forecast?.checked||0)>=interval)
    })
  }).map(row=>row.day)
}
