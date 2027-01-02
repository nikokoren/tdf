import {roadQueue,saveRoad} from './road-ingest.js'
import {publishProgramme,duePreviews} from './previews.js'
import {dueFinales,publishFinale} from './road-forecast.js'
import {upkeep} from './upkeep.js'
// The only authorized writer is the scheduled runner on the original main branch.
import {createRemoteJWKSet,jwtVerify} from 'jose'
const issuer='https://token.actions.githubusercontent.com'
const keys=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'))
const repo='nikokoren/tdf'
const ref='refs/heads/main'
export async function authorized(token,audience,resolve=keys){
  if(!token || !audience)return false
  try{
    const {payload:p}=await jwtVerify(token,resolve,{
      issuer,audience,algorithms:['RS256'],requiredClaims:['exp','iat','nbf'],
      maxTokenAge:360,clockTolerance:5
    })
    return p.repository_id==='1497737719' && p.repository===repo && p.ref===ref &&
      p.repository_owner_id==='24648429' && p.runner_environment==='github-hosted' &&
      p.workflow_ref===repo+'/.github/workflows/ingest.yml@'+ref &&
      ['schedule','workflow_dispatch'].includes(p.event_name)
  }catch{return false}
}

export async function pending(db,today,now){
  const {results}=await db.prepare(`SELECT a.day,e.value event,s.source_id,
    r.winner IS NOT NULL AS partial FROM agenda a JOIN json_each(a.races) e
    JOIN cx_sources s ON s.day=a.day AND s.race=json_extract(e.value,'$.id')
    LEFT JOIN results r ON r.race=s.race AND r.stage=1
    WHERE a.day BETWEEN date(?1,'-2 days') AND ?1
    AND (r.race IS NULL OR (r.day=a.day AND instr(r.standings,'World Cup')=0
      AND json_extract(e.value,'$.classification')='CDM'))`).bind(today).all()
  const jobs=[]
  for(const {day,event,source_id,partial} of results){
    const r=JSON.parse(event)
    if(r.discipline!=='cx'||r.cancelled||r.rest_day||!['men','women'].includes(r.category))continue
    // Do not infer completion. A verified full podium is still required.
    const start=Date.parse(r.start_utc)
    if(!Number.isFinite(start)?day===today:now<start+30*60000)continue
    jobs.push({race:r.id,day,category:r.category,source:source_id,
      cup:r.classification==='CDM',partial:!!partial})
  }
  return jobs.concat(await roadQueue(db,today,now))
}

const name=s=>typeof s==='string' && s===s.trim() &&
  /^[\p{L}\p{M} .’'‐–-]{2,100}$/u.test(s) && /\p{L}/u.test(s)
const valid=names=>Array.isArray(names)&&names.length===3&&names.every(name)&&new Set(names).size===3

export async function storeResult(db,j,data){
  const {podium,cup}=data
  if(!valid(podium)|| (j.partial&&!cup))return false
  let standings='Podium\n'+podium.map((n,i)=>(i+1)+'. '+n).join('\n')
  if(cup!==undefined){
    if(!j.cup||!Array.isArray(cup)||cup.length!==3||
       !cup.every((row,i)=>Array.isArray(row)&&row.length===2&&Number.isInteger(row[1])&&
         row[1]>0&&row[1]<=5000&&(!i||cup[i-1][1]>=row[1]))||
       !valid(cup.map(row=>row[0])))return false
    standings+='\nWorld Cup\n'+cup.map(([n,p],i)=>(i+1)+'. '+n+' '+p).join('\n')
  }
  // Existing results are immutable except for appending the matching Cup table.
  const row=await db.prepare(`INSERT INTO results(race,stage,day,winner,standings)
    SELECT race,1,day,?,? FROM cx_sources WHERE race=? AND day=? AND source_id=?
    ON CONFLICT(race,stage) DO UPDATE SET standings=excluded.standings
    WHERE results.day=excluded.day AND results.winner=excluded.winner
    AND instr(results.standings,'World Cup')=0 AND instr(excluded.standings,'World Cup')>0
    AND substr(excluded.standings,1,length(results.standings)+1)=results.standings||char(10)
    RETURNING race`).bind(podium[0],standings,j.race,j.day,j.source).first()
  return !!row
}

export async function ingest(request,db,today,env){
  const audience=env.INGEST_AUDIENCE
  const token=/^Bearer (\S+)$/i.exec(request.headers.get('Authorization')||'')?.[1]
  if(!audience||request.url!==audience||!await authorized(token,audience))
    return new Response(null,{status:403})
  if(request.method==='GET'&&request.headers.get('X-FR-Previews')==='due')
    return Response.json(await duePreviews(db,today,Date.now()),{headers:{'Cache-Control':'no-store'}})
  if(request.method==='GET'&&request.headers.get('X-FR-Previews')==='finale')
    return Response.json(await dueFinales(db,today,Date.now()),{headers:{'Cache-Control':'no-store'}})
  if(request.method==='GET'){
    await upkeep(db,today).catch(()=>console.warn('upkeep failed'))
    return Response.json(await pending(db,today,Date.now()),{headers:{'Cache-Control':'no-store'}})
  }
  if(request.method!=='POST')return new Response(null,{status:405})
  const length=Number(request.headers.get('Content-Length'))
  if(!length||length>4096)return new Response(null,{status:413})
  const data=await request.json().catch(()=>null)
  if(data?.kind==='programme')return new Response(null,{status:await publishProgramme(db,data)?204:422})
  if(data?.kind==='finale')return new Response(null,{status:await publishFinale(db,data)?204:422})
  const jobs=await pending(db,today,Date.now())
  const job=jobs.find(j=>j.race===data?.race && j.day===data.day &&
    j.category===data.category && j.source===data.source)
  if(!job)return new Response(null,{status:409})
  if(job.kind==='road'){
    if(data.kind!=='road'||data.slot!==job.slot)return new Response(null,{status:409})
    return new Response(null,{status:await saveRoad(db,job,data.groups)?204:422})
  }
  return new Response(null,{status:await storeResult(db,job,data)?204:422})
}
