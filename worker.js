import {cxPanels} from './recipe/cx-panels.js'
import {admitted} from './recipe/trmnl-servers.js'
import {classicField,classicModel,classicPage} from './recipe/classics.js'
import {memo} from './recipe/memo.js'
import {cupPreview} from './recipe/cup-preview.js'
import {passages} from './recipe/road-ingest.js'
import {previewFields} from './recipe/previews.js'
import {ingest} from './recipe/ingest.js'
import {refreshCross,retryCross} from './recipe/cyclocross.js'
import {preferences,forDevice} from './recipe/device.js'
import {headingScope, raceHeading, pageHeading, deviceHeading, followingLabel} from './studio/heading.js'
import {phoneStyle,phoneBody} from './studio/phone.js'
import {orderRaces, featuredRace, scheduleSummary} from './studio/race-order.js'
import {brandLogo} from './studio/brand.js'
import {groups} from './studio/standings.js'
import qr from "qrcode-generator"
const headers = {
  'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options':'nosniff'
}
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
async function hash(key) {
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('')
}
// Who is polling? A reader key is checked against its pairing. Without one, a
// shared Worker derives a private token from the TRMNL account ID. The ID can be
// guessed but the token cannot, and only hashes of the token reach the database.
export async function identify(request,url,env){
  const key=(request.headers.get('Authorization')||'').replace(/^Bearer\b/,'').trim()
  // A mistyped key must fail visibly instead of starting a second, empty history.
  if(key)return /^[a-f0-9]{64}$/.test(key)?{token:key,reader:await hash(key)}:null
  const user=url.searchParams.get('user')
  if(!env.USER_SALT||!/^[1-9]\d{0,11}$/.test(user||''))return null
  const encode=text=>new TextEncoder().encode(text)
  const salt=await crypto.subtle.importKey('raw',encode(env.USER_SALT),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const derived=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',salt,encode('trmnl-user/'+user))),
    b=>b.toString(16).padStart(2,'0')).join('')
  return {token:derived,reader:await hash(derived),account:true}
}

// Limits apply per Cloudflare location and are approximate. They only need to
// stop runaway polling and invented account numbers, not count exactly.
async function within(limiter,key){
  if(!limiter)return true
  try{return (await limiter.limit({key})).success}catch{return true}
}
const tooMany=()=>new Response('Too many requests',{status:429,headers:{...headers,'Retry-After':'60'}})

// Write once a day per account at most. A first visit creates it.
async function register({token,reader},install,today,db,env){
  if(!install){
    if(!await within(env.NEW_ACCOUNTS,'new'))return false
    await db.prepare('INSERT OR IGNORE INTO installs VALUES(?,?)').bind(reader,await hash('phone/'+token)).run()
  }
  if(!(install?.seen>=today))await db.prepare(`INSERT INTO accounts VALUES(?1,?2)
    ON CONFLICT(reader) DO UPDATE SET seen=excluded.seen`).bind(reader,today).run()
  return true
}

const fail = status => new Response('Unavailable',{status,headers})

// A preview GET carries no token. Only a visible browser submits the fragment.
function mobile() {
  const nonce = crypto.randomUUID()
  const page = `<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flamme Rouge · Race results</title><style nonce="${nonce}">
body{background:#090b0b;margin:0}.fr-phone,.fr-centered{min-height:calc(100vh - 44px)}
${phoneStyle()}
</style><main class="fr-phone">${phoneBody('loading',brandLogo())}</main>
<script nonce="${nonce}">
const main=document.querySelector('main')
const loading=main.innerHTML
async function openResults(){
  if(document.visibilityState!=='visible'||document.prerendering)return
  document.removeEventListener('visibilitychange',openResults)
  try {
    const response=await fetch('/open',{method:'POST',headers:{Accept:'text/html'},body:location.hash.slice(1)})
    if(response.status===404){main.innerHTML=${JSON.stringify(phoneBody('error',brandLogo()))};return}
    if(!response.ok)throw Error()
    main.innerHTML=await response.text()
  } catch {
    main.innerHTML=${JSON.stringify(phoneBody('retry',brandLogo()))}
    document.getElementById('retry').onclick=()=>{main.innerHTML=loading;openResults()}
  }
}
document.addEventListener('visibilitychange',openResults)
openResults()
</script>`
  return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':headers['Content-Security-Policy']+"; connect-src 'self'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'"}})
}

async function notify(env, reader) {
  // A personal Worker can refresh only its explicitly paired plugin.
  if (!env.TRMNL_TOKEN || !env.TRMNL_PLUGIN || env.TRMNL_READER_HASH !== reader) return
  const endpoint = 'https://trmnl.com/api/plugin_settings/'+encodeURIComponent(env.TRMNL_PLUGIN)+'/refreshes'
  const response = await fetch(endpoint,{method:'POST',redirect:'manual',
    headers:{Authorization:'Bearer '+env.TRMNL_TOKEN}})
  if (!response.ok) throw Error('Refresh failed')
}

// Search future schedule rows only, within the viewer's filters. A World Cup
// result points to the next round in that category, not a local race in between.
async function nextCyclocross(db, today, race, selection, classifications) {
  const classes = race.classification === 'CDM' ? ['CDM'] : classifications
  const key='next-cx/'+(await hash(JSON.stringify([today,race.category,[...selection],classes]))).slice(0,32)
  return memo(db,key,async()=>{
    const row = await db.prepare(`SELECT a.day, event.value AS next_event
      FROM agenda a, json_each(a.races) event
      WHERE a.day > ?1 AND json_extract(event.value,'$.discipline')='cx'
        AND json_extract(event.value,'$.category')=?2
        AND NOT coalesce(json_extract(event.value,'$.rest_day'),0)
        AND NOT coalesce(json_extract(event.value,'$.cancelled'),0)
        AND (?3='[]' OR json_extract(event.value,'$.id') IN (SELECT value FROM json_each(?3)))
        AND (?4='[]' OR json_extract(event.value,'$.classification') IN (SELECT value FROM json_each(?4)))
      ORDER BY a.day, json_extract(event.value,'$.start_utc') IS NULL,
        json_extract(event.value,'$.start_utc'), json_extract(event.value,'$.name')
      LIMIT 1`).bind(today,race.category,JSON.stringify([...selection]),JSON.stringify(classes)).first()
    return row&&scheduleSummary(row.day,JSON.parse(row.next_event))
  })
}

// Advance by at most one observed refresh, even if a device sleeps through
// several slots. A scan-triggered refresh must redraw the current page.
async function rotationPage(db,reader,view,today,matches,pin,pages,requested){
  if(!pages)return 0
  if(pages===1)return 1
  if(Number.isSafeInteger(requested)&&requested>0)return 1+(requested-1)%pages
  const lineup=await hash(JSON.stringify([today,pin?.id,matches.map(r=>r.id)]))
  const now=Math.floor(Date.now()/1000)
  const row=await db.prepare(`INSERT INTO rotation_views(reader,view,lineup,slot,position) VALUES(?1,?6,?2,?3,0)
    ON CONFLICT(reader,view) DO UPDATE SET
      position=CASE WHEN lineup!=excluded.lineup THEN 0
                    WHEN slot<excluded.slot AND hold_until<=?4 THEN (position+1)%?5
                    ELSE position END,
      slot=excluded.slot,lineup=excluded.lineup,
      hold_until=CASE WHEN lineup!=excluded.lineup THEN 0 ELSE hold_until END
    RETURNING position`).bind(reader,lineup,Math.floor(now/900),now,pages,view).first()
  return row.position+1
}

async function cxSlide(db,reader,view,today,field,shared,cup,raceDay,scope){
  const panels=cxPanels(field,shared,cup,raceDay)
  if(!panels)return
  // Use the existing per-reader rotation so slow refreshes do not skip panels.
  const key=JSON.stringify(['cx',field.map(r=>[r.name,r.category]),panels])
  const position=await rotationPage(db,reader,view,today,[{id:key}],null,panels.length)
  return {panel:panels[position-1],position,total:panels.length,single_category:!scope.categories&&field.length===1}
}

// The week before a one-day road race turns its pages like the CX previews do.
async function classicSlide(db,reader,view,today,field,options){
  const model=classicModel(field,options)
  if(!model)return
  const total=model.panels?.length||1
  const key=JSON.stringify(['classic',field.map(r=>r.id),model.panels])
  return classicPage(model,model.racing?1:await rotationPage(db,reader,view,today,[{id:key}],null,total))
}
// A replay stands still at a telling moment: in the morning, or half an hour before the first finish.
function replayClock(replay,races){
  if(!replay)return Date.now()
  const moments=races.flatMap(r=>[Date.parse(r.start_utc),Date.parse(r.finish_utc)]).filter(Number.isFinite)
  const finish=Math.min(...races.map(r=>Date.parse(r.finish_utc)).filter(Number.isFinite))
  if(replay.phase==='racing'&&Number.isFinite(finish))return finish-28*60000
  return moments.length?Math.min(...moments)-3*3600000:Date.now()
}

export async function handle(request, db, today, env={}, ctx) {
  const url = new URL(request.url)
  if(url.pathname==="/ingest")return ingest(request,db,today,env)
  if (request.method==='GET' && url.pathname==='/results') return mobile()
  const image = url.pathname.match(/^\/qr\/([a-f0-9]{64})$/)
  if (image && request.method==='GET') {
    const code = qr(0,'L')
    code.addData(url.origin+'/results#'+image[1])
    code.make()
    // The same address always draws the same code, so repeats need no drawing.
    return new Response(code.createSvgTag(4),{headers:{...headers,'Cache-Control':'public, max-age=604800, immutable','Content-Type':'image/svg+xml'}})
  }
  if (url.pathname==='/open' && request.method==='POST') {
    if(request.headers.get('Origin')!==url.origin) return fail(403)
    const key=await request.text()
    if(!/^[a-f0-9]{64}$/.test(key)) return fail(404)
    const row=await db.prepare(`SELECT l.*,r.winner,r.standings,a.races,t.progress_reader FROM links l
      JOIN installs i ON i.reader=l.reader JOIN results r USING(race,stage,day)
      JOIN agenda a ON a.day=l.day LEFT JOIN replay_links t ON t.digest=l.digest
      WHERE l.digest=? AND ((t.digest IS NULL AND l.day BETWEEN date(?,'-28 days') AND date(?,'+1 day'))
        OR t.issued>=unixepoch()-2419200)`)
      .bind(await hash(key),today,today).first()
    if(!row) return fail(404)
    const race=JSON.parse(row.races).find(r=>r.id===row.race)
    if(!race) return fail(404)
    const changed=await db.prepare(`INSERT INTO progress VALUES(?,?,?) ON CONFLICT(reader,race)
      DO UPDATE SET stage=excluded.stage WHERE excluded.stage>progress.stage RETURNING stage`)
      .bind(row.progress_reader||row.reader,row.race,row.stage).first()
    if(changed) {
      if(!row.progress_reader)await db.prepare('UPDATE rotation_views SET hold_until=? WHERE reader=?')
        .bind(Math.floor(Date.now()/1000)+90,row.reader).run()
      const job=notify(env,row.reader).catch(()=>console.warn('TRMNL refresh unavailable, awaiting poll'))
      if(ctx) ctx.waitUntil(job)
      else await job
    }
    const result={name:race.name+' · '+race.category,day:row.day,winner:row.winner,standings:row.standings}
    if(request.headers.get('Accept')==='text/html'){
      const stage=race.stage==='p'?'Prologue':race.stage?'Stage '+race.stage:''
      const day=[row.progress_reader?'Replay':'',stage,row.day].filter(Boolean).join(' · ')
      const body=phoneBody('success',brandLogo(),{...result,day,tables:groups(row.standings)})
      return new Response(body,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
    }
    return Response.json(result,{headers})
  }
  if(url.pathname!=='/feed'||request.method!=='GET') return fail(404)
  const identity=await identify(request,url,env)
  if(!identity)return fail(401)
  // An installation with its own key has proved itself. Account numbers can be guessed.
  if(identity.account&&!await admitted(request,db,env,ctx))return fail(403)
  const {token,reader}=identity
  if(!await within(env.POLLS,reader))return tooMany()
  const install=await db.prepare(`SELECT mode,hours,seen FROM installs LEFT JOIN defaults_by_reader USING(reader)
    LEFT JOIN accounts USING(reader) WHERE reader=?`).bind(reader).first()
  if(!install&&!identity.account)return fail(401)
  if(identity.account&&!await register(identity,install,today,db,env))return tooMany()
  const defaults=install||{}
  const device=url.searchParams.get('device')==='1'
  const replay=preferences(url.searchParams)
  if(replay===false)return fail(400)
  const progressReader=replay?await hash('trial/'+reader+'/'+replay.run):reader
  if(replay)today=replay.day
  const schedule=await db.prepare('SELECT races FROM agenda WHERE day=?').bind(today).first()
  const selection=new Set(url.searchParams.getAll('race'))
  if(replay){
    for(const race of JSON.parse(schedule?.races??'[]'))if(race.name===replay.name)selection.add(race.id)
    if(!selection.size)return fail(404)
  }
  // One account can own several displays with different settings. Each keeps its
  // own place in the rotation, while a scan unlocks the result on all of them.
  const view=(await hash(JSON.stringify(['display','race','category','discipline','classification']
    .map(key=>url.searchParams.getAll(key))))).slice(0,16)
  // Expand series once, before the same selection drives headers, today and previews.
  // Keep the synthetic tokens in the set so an empty series cannot match every race.
  if(device&&!replay&&[...selection].some(id=>id.startsWith('series:'))){
    const series=JSON.stringify(['road','cx','cup','worldtour'].map(name=>'series:'+name).filter(id=>selection.has(id)))
    const ids=await memo(db,'series/'+series,async()=>(await db.prepare(`SELECT DISTINCT json_extract(e.value,'$.id') AS id
      FROM agenda a,json_each(a.races) e
      WHERE ('series:' || json_extract(e.value,'$.discipline')) IN (SELECT value FROM json_each(?1))
        OR (json_extract(e.value,'$.discipline')='cx' AND json_extract(e.value,'$.classification')='CDM'
            AND 'series:cup' IN (SELECT value FROM json_each(?1)))
        OR (json_extract(e.value,'$.discipline')='road' AND json_extract(e.value,'$.classification')
            IN ('1.UWT','2.UWT','1.WWT','2.WWT') AND 'series:worldtour' IN (SELECT value FROM json_each(?1)))`)
      .bind(series).all()).results.map(row=>row.id))
    for(const id of ids)selection.add(id)
  }
  const accepts=r=>(!selection.size || selection.has(r.id)) &&
    ['category','discipline','classification'].every(k=>!url.searchParams.get(k)||url.searchParams.getAll(k).includes(r[k]))
  const filtered=JSON.parse(schedule?.races??'[]').filter(accepts)
  const filters=['category','discipline','classification'].map(k=>JSON.stringify(url.searchParams.getAll(k).filter(Boolean)))
  const args=[JSON.stringify([...selection]),...filters]
  const follows=`(?1='[]' OR json_extract(e.value,'$.id') IN (SELECT value FROM json_each(?1)))
    AND (?2='[]' OR json_extract(e.value,'$.category') IN (SELECT value FROM json_each(?2)))
    AND (?3='[]' OR json_extract(e.value,'$.discipline') IN (SELECT value FROM json_each(?3)))
    AND (?4='[]' OR json_extract(e.value,'$.classification') IN (SELECT value FROM json_each(?4)))`
  // A quiet day or an odd last page must not change the meaning of the badge.
  const filterKey=(await hash(JSON.stringify(args))).slice(0,32)
  const scope=await memo(db,'scope/'+filterKey,async()=>headingScope((await db.prepare(`SELECT DISTINCT
    json_extract(e.value,'$.category') AS category, json_extract(e.value,'$.discipline') AS discipline
    FROM agenda a, json_each(a.races) e WHERE ${follows}`).bind(...args).all()).results))
  // Continue recovery on quiet days too. Only authenticated calendar polls
  // may trigger provider requests, and a replay never schedules recovery.
  if(device&&!replay&&env.LIVE_CX==='on'&&(!url.searchParams.get('discipline')||url.searchParams.getAll('discipline').includes('cx'))){
    const retry=retryCross(db,today,accepts)
    if(ctx)ctx.waitUntil(retry)
    else await retry
  }
  const mode=url.searchParams.get('mode') || defaults.mode || 'hidden'
  const hours=Number(url.searchParams.get('hours')) || defaults.hours || 24
  const cutoff=mode==='live'?Number.MAX_SAFE_INTEGER:
      mode==='timed' && hours>0 ? Math.floor(Date.now()/1000-hours*3600) : 0
  if(!filtered.length){
    const empty={date:today,total:0,page:0,pages:0,races:[]}
    const nextDay=async from=>{
      const day=await memo(db,'next/'+from+'/'+filterKey,async()=>(await db.prepare(`SELECT a.day FROM agenda a WHERE a.day>?5 AND EXISTS(
        SELECT 1 FROM json_each(a.races) e WHERE NOT coalesce(json_extract(e.value,'$.rest_day'),0)
        AND NOT coalesce(json_extract(e.value,'$.cancelled'),0) AND ${follows}) ORDER BY a.day LIMIT 1`).bind(...args,from).first())?.day)
      return day&&db.prepare('SELECT day,races FROM agenda WHERE day=?').bind(day).first()
    }
    const upcomingEvents=row=>orderRaces(JSON.parse(row.races).filter(r=>accepts(r)&&!r.rest_day&&!r.cancelled))
    const next=await nextDay(today)
    if(next){
      const events=upcomingEvents(next).slice(0,2)
      if(device)empty.shared=pageHeading(events,scope)
      if(device&&!replay&&['hidden','smart','timed','live'].includes(mode))
        empty.cup=await cupPreview(db,today,next.day,events,accepts,progressReader,mode,cutoff)
      empty.upcoming={day:next.day,days:(Date.parse(next.day)-Date.parse(today))/86400000,
        races:events.map(r=>({...scheduleSummary(next.day,r),
          ...(device?{...previewFields(r),cup_round:r.cup_round,cup_total:r.cup_total,
            distance_km:r.distance_km,ascent_m:r.ascent_m,terrain:r.terrain,stage:r.stage,
            finish_utc:r.finish_utc,passages:passages(r),course:forDevice(r).course}:{}),
          header:device?deviceHeading(r,scope,empty.shared):raceHeading(r,scope)}))}
    }
    if(device && next){
      const all=upcomingEvents(next)
      if(classicField(all))empty.classic=await classicSlide(db,reader,view,today,all,{now:Date.now(),day:next.day,
        days:empty.upcoming.days,tz:url.searchParams.get('tz'),single:!scope.categories&&all.length===1})
      empty.cx_slide=await cxSlide(db,reader,view,today,empty.upcoming.races,empty.shared,empty.cup,false,scope)
      const following=await nextDay(next.day)
      if(following){
        const later=upcomingEvents(following)
        empty.following={day:following.day,header:raceHeading(later[0],scope),label:followingLabel(later,scope)}
      }
    }
    return Response.json(empty,{headers})
  }
  // Choose pages from the schedule alone. Finishes and scans never reorder races.
  const total=filtered.length
  const auto=url.searchParams.get('layout')==='auto'
  const matches=auto?orderRaces(filtered):filtered
  const requestedPriority=url.searchParams.get('priority')
  const preference=!scope.categories&&['men','women'].includes(requestedPriority)?'auto':requestedPriority
  const preferred=matches.filter(r=>r.category===preference)
  const pin=auto && featuredRace(matches,preferred.length===1?preferred[0].id:preference)
  const pages=pin?total-1:auto?Math.ceil(total/2):Number(total>0)
  const requested=Number(url.searchParams.get('page'))
  const page=await rotationPage(db,reader,view,today,matches,pin,pages,requested)
  const races=pin?[pin,matches.filter(r=>r!==pin)[page-1]]:
    auto?matches.slice(2*(page-1),2*page):matches
  if(pin){
    pin.priority=true
    if(pages>1)pin.rotation={page,pages,markers:pages<=9?Array.from({length:pages},(_,i)=>i===page-1):[]}
    races[1].secondary=true
  }
  if(device&&!replay&&env.LIVE_CX==='on'){
    await refreshCross(db,today,races)
  }
  const shared=device?pageHeading(races,scope):null
  if(device&&replay?.phase==='week'&&classicField(races)){
    const classic=await classicSlide(db,reader,view,today,races,{now:Date.parse(today)-7*86400000,day:today,days:7,
      tz:url.searchParams.get('tz'),single:races.length===1})
    return Response.json({date:today,total:0,page:0,pages:0,races:[],classic,replay:'week'},{headers})
  }
  let cup
  if(device&&!replay&&pages===1&&races.some(r=>r.entry_preview)&&
     races.every(r=>Date.parse(r.start_utc)>Date.now())&&['live','timed','hidden','smart'].includes(mode)){
    const preview=await cupPreview(db,today,today,races,accepts,progressReader,mode,cutoff)
    if(preview?.forms)cup={forms:preview.forms}
  }
  for(const race of races){
    if(device)Object.assign(race,previewFields(race))
    if(device&&race.cobbles)race.passages=passages(race)
    delete race.entry_preview
    delete race.forecast
    race.header=device?deviceHeading(race,scope,shared):raceHeading(race,scope)
    race.view='course'
    race.status=race.cancelled?'cancelled':race.rest_day?'rest':'scheduled'
    if(!replay&&!race.rest_day&&!race.cancelled){
      if(Date.parse(race.finish_utc)<=Date.now())race.status='awaiting'
      else if(Date.parse(race.start_utc)<=Date.now())race.status='start_passed'
    }
  }
  if(races.length && ['hidden','smart','timed','live'].includes(mode)) {
    const {results}=await db.prepare(`SELECT r.*,p.stage AS seen,t.at,
      (SELECT json_extract(e.value,'$.stage') FROM agenda a,json_each(a.races) e
       WHERE a.day=r.day AND json_extract(e.value,'$.id')=r.race LIMIT 1) AS stage_label
      FROM results r
      LEFT JOIN progress p ON p.reader=? AND p.race=r.race
      LEFT JOIN published t ON t.race=r.race AND t.stage=r.stage
      WHERE r.day<=? AND r.race IN (SELECT value FROM json_each(?)) ORDER BY r.stage DESC`)
      .bind(progressReader,today,JSON.stringify(races.map(r=>r.id))).all()
    for(const race of races) {
      const rows=results.filter(r=>r.race===race.id&&!(r.day===today&&(race.cancelled||['morning','racing'].includes(replay?.phase))))
      // An estimated finish is never proof of a result.
      if(rows[0]?.day===today)race.status='finished'
      const elapsed=r=>replay ? mode==='timed'&&(r.day<today||replay.phase==='elapsed') : r.at&&r.at<=cutoff
      const allowed=rows.filter(r=>r.stage<=r.seen || mode==='live' || elapsed(r))
      const latest=rows[0]
      const prior=rows.find(r=>r.day<today)
      const known=allowed.includes(latest)?latest:allowed.includes(prior)?prior:null
      if(known) {
        const {stage,day,winner,standings}=known
        race.unlocked={stage,day,winner,standings}
        if(day===today){
          race.view='results'
          race.tables=groups(standings)
          if(race.discipline==='cx'&&race.classification!=='CDM')delete race.tables['World Cup']
        }
      }
      // A newer locked or incomplete snapshot supersedes any older GC.
      if(prior && race.view==='course'){
        race.start_gc={day:prior.day,stage:prior.stage_label??prior.stage}
        if(allowed.includes(prior)){
          const tables=groups(prior.standings)
          const rest=device&&race.rest_day
          race.start_gc.rows=(tables.GC||[]).slice(0,rest?5:3)
          if(rest)race.start_gc.classifications=['Points','Mountains','Youth'].flatMap(label=>
            tables[label]?.length?[{label,rows:tables[label].slice(0,3)}]:[])
          race.start_gc.leaders=['Points','Mountains','Youth'].flatMap(label=>
            tables[label]?.length?[{label,row:tables[label][0]}]:[])
        }else race.start_gc.hidden=true
      }
      if(!latest || allowed.includes(latest) || mode==='live' ||
         latest.day<new Date(Date.parse(today)-28*86400000).toISOString().slice(0,10))continue
      race.qr_day=latest.day
      race.qr_stage=latest.stage_label??latest.stage
      if(replay&&mode==='timed')race.delay_hours=hours
      if(!replay && mode==='timed' && hours>0 && latest.at)race.reveal_at=latest.at+hours*3600
      const identity=[token,race.id,latest.stage,latest.day]
      if(replay)identity.push(progressReader)
      const key=await hash(JSON.stringify(identity))
      const digest=await hash(key)
      await db.prepare('INSERT OR IGNORE INTO links VALUES(?,?,?,?,?)')
        .bind(digest,reader,race.id,latest.stage,latest.day).run()
      if(replay)await db.prepare('INSERT OR REPLACE INTO replay_links VALUES(?,?,unixepoch())')
        .bind(digest,progressReader).run()
      race.qr_url=url.origin+'/qr/'+key
    }
  }
  // Query only the schedule for a solo CX preview. Never attach tomorrow's
  // result, reveal URL or progress, even when viewing a historical date.
  const lead=races[0]
  if(lead?.discipline==='cx' && lead.category && !lead.cancelled &&
    ((lead.view==='results'&&(lead.priority||total===1)&&!shared?.meeting) ||
     (device&&total===1&&lead.status!=='finished'))){
    const next=await nextCyclocross(db,today,lead,selection,url.searchParams.getAll('classification').filter(Boolean))
    if(next){
      lead.next_race=next
      if(scope.categories)lead.next_category=next.category
    }
  }
  // Tomorrow's roadbook is a schedule-only projection. No result or link fields.
  if(device&&total===1){
    const race=races[0]
    if(race.rest_day||(race.stage&&race.view==='results'&&!race.tables.Points)){
      const tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10)
      const agenda=await db.prepare('SELECT races FROM agenda WHERE day=?').bind(tomorrow).first()
      const next=JSON.parse(agenda?.races||'[]').find(r=>r.id===race.id&&r.stage&&!r.cancelled)
      if(next)race.next_stage={...scheduleSummary(tomorrow,next),header:raceHeading(next,scope),ascent_m:next.ascent_m}
    }
  }
  const classic=device&&pages===1&&classicField(races)?await classicSlide(db,reader,view,today,races,
    {now:replayClock(replay,races),day:today,tz:url.searchParams.get('tz'),single:!scope.categories&&races.length===1}):undefined
  const cx_slide=device&&!replay&&pages===1?await cxSlide(db,reader,view,today,races,shared,cup,true,scope):undefined
  return Response.json({date:today,total,page,pages,...(device?{shared,cx_slide,cup,classic}:{}),races:device?races.map(forDevice):races,
    ...(replay?{replay:replay.phase}:{})},{headers})
}

export function calendarDay(now, timeZone='UTC'){
  return new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
}

export default {fetch(request,env,ctx) {
  const url=new URL(request.url)
  let day=calendarDay(new Date(),env.TIME_ZONE)
  const zone=url.searchParams.get('tz')
  if(url.pathname==='/feed' && zone){
    try{day=calendarDay(new Date(),zone)}catch{return fail(400)}
  }
  return handle(request,env.DB,day,env,ctx)
}}
