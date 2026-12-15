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
const fail = status => new Response('Unavailable',{status,headers})

// A preview GET carries no token. Only a visible browser submits the fragment.
function mobile() {
  const nonce = crypto.randomUUID()
  const page = `<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Race results</title><style nonce="${nonce}">
body{font:18px system-ui;margin:10vh auto;width:88%;max-width:34rem;color:#14251e}
h1{font-size:2rem;letter-spacing:-.04em}p{white-space:pre-line}strong{font-size:1.6rem}
</style><main><small>CYCLING / RESULTS</small><h1>Loading results…</h1><strong></strong><p></p></main>
<script nonce="${nonce}">
async function openResults(){
  if(document.visibilityState!=='visible'||document.prerendering)return
  document.removeEventListener('visibilitychange',openResults)
  try {
    const response=await fetch('/open',{method:'POST',body:location.hash.slice(1)})
    if(!response.ok)throw Error()
    const result=await response.json()
    document.querySelector('h1').textContent=result.name+' · '+result.day
    document.querySelector('strong').textContent='Winner · '+result.winner
    document.querySelector('p').textContent=result.standings
  } catch {document.querySelector('h1').textContent='Results unavailable. Try scanning again.'}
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
  const response = await fetch(endpoint,{method:'POST',redirect:'error',
    headers:{Authorization:'Bearer '+env.TRMNL_TOKEN}})
  if (!response.ok) throw Error('Refresh failed')
}

export async function handle(request, db, today, env={}, ctx) {
  const url = new URL(request.url)
  if (request.method==='GET' && url.pathname==='/results') return mobile()
  const image = url.pathname.match(/^\/qr\/([a-f0-9]{64})$/)
  if (image && request.method==='GET') {
    const code = qr(0,'L')
    code.addData(url.origin+'/results#'+image[1])
    code.make()
    return new Response(code.createSvgTag(4),{headers:{...headers,'Content-Type':'image/svg+xml'}})
  }
  if (url.pathname==='/open' && request.method==='POST') {
    if(request.headers.get('Origin')!==url.origin) return fail(403)
    const key=await request.text()
    if(!/^[a-f0-9]{64}$/.test(key)) return fail(404)
    const row=await db.prepare(`SELECT l.*,r.winner,r.standings,a.races FROM links l
      JOIN installs i ON i.reader=l.reader JOIN results r USING(race,stage,day)
      JOIN agenda a ON a.day=l.day WHERE digest=? AND l.day BETWEEN date(?,'-28 days') AND ?`)
      .bind(await hash(key),today,today).first()
    if(!row) return fail(404)
    const race=JSON.parse(row.races).find(r=>r.id===row.race)
    if(!race) return fail(404)
    const changed=await db.prepare(`INSERT INTO progress VALUES(?,?,?) ON CONFLICT(reader,race)
      DO UPDATE SET stage=excluded.stage WHERE excluded.stage>progress.stage RETURNING stage`)
      .bind(row.reader,row.race,row.stage).first()
    if(changed) {
      const job=notify(env,row.reader).catch(()=>console.warn('TRMNL refresh unavailable, awaiting poll'))
      if(ctx) ctx.waitUntil(job)
      else await job
    }
    return Response.json({name:race.name+' · '+race.category,day:row.day,winner:row.winner,standings:row.standings},{headers})
  }
  if(url.pathname!=='/feed'||request.method!=='GET') return fail(404)
  const token=request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if(!token) return fail(401)
  const reader=await hash(token)
  if(!await db.prepare('SELECT reader FROM installs WHERE reader=?').bind(reader).first()) return fail(401)
  const schedule=await db.prepare('SELECT races FROM agenda WHERE day=?').bind(today).first()
  const selection=new Set(url.searchParams.getAll('race'))
  const matches=JSON.parse(schedule?.races??'[]').filter(r =>
    (!selection.size || selection.has(r.id)) &&
    ['category','discipline','classification'].every(k=>!url.searchParams.get(k)||url.searchParams.getAll(k).includes(r[k])))
  // Choose pages from the schedule alone. Finishes and scans never reorder races.
  const total=matches.length
  const auto=url.searchParams.get('layout')==='auto'
  const pin=auto && total>1 && matches.find(r=>r.id===url.searchParams.get('priority'))
  const pages=pin?total-1:auto?Math.ceil(total/2):Number(total>0)
  const requested=Number(url.searchParams.get('page'))
  const slot=Number.isSafeInteger(requested)&&requested>0?requested-1:Math.floor(Date.now()/3600000)
  const page=pages?1+slot%pages:0
  const races=pin?[pin,matches.filter(r=>r!==pin)[page-1]]:
    auto?matches.slice(2*(page-1),2*page):matches
  if(pin)pin.priority=true
  for(const race of races){
    race.view='course'
    race.status=race.rest_day?'rest':'scheduled'
  }
  const mode=url.searchParams.get('mode') || 'hidden'
  const hours=Number(url.searchParams.get('hours')) || 24
  if(races.length && ['hidden','smart','timed','live'].includes(mode)) {
    const cutoff=mode==='live'?Number.MAX_SAFE_INTEGER:
      mode==='timed' && hours>0 ? Math.floor(Date.now()/1000-hours*3600) : 0
    const {results}=await db.prepare(`SELECT r.*,p.stage AS seen,t.at FROM results r
      LEFT JOIN progress p ON p.reader=? AND p.race=r.race
      LEFT JOIN published t ON t.race=r.race AND t.stage=r.stage
      WHERE r.day<=? AND r.race IN (SELECT value FROM json_each(?)) ORDER BY r.stage DESC`)
      .bind(reader,today,JSON.stringify(races.map(r=>r.id))).all()
    for(const race of races) {
      const rows=results.filter(r=>r.race===race.id)
      // An estimated finish is never proof of a result.
      if(rows[0]?.day===today)race.status='finished'
      const allowed=rows.filter(r=>r.stage<=r.seen || mode==='live' || (r.at && r.at<=cutoff))
      const known=allowed[0]
      if(known) {
        const {stage,day,winner,standings}=known
        race.unlocked={stage,day,winner,standings}
        if(day===today){
          race.view='results'
          race.tables=groups(standings)
        }else{
          for(const row of allowed){
            const gc=groups(row.standings).GC
            if(gc?.length){
              race.start_gc={day:row.day,rows:gc.slice(0,3)}
              break
            }
          }
        }
      }
      const latest=rows[0]
      if(!latest || latest.day!==today || latest===known || mode==='live') continue
      if(mode==='timed' && hours>0 && latest.at)race.reveal_at=latest.at+hours*3600
      const key=await hash(JSON.stringify([token,race.id,latest.stage,today]))
      await db.prepare('INSERT OR IGNORE INTO links VALUES(?,?,?,?,?)')
        .bind(await hash(key),reader,race.id,latest.stage,today).run()
      race.qr_url=url.origin+'/qr/'+key
    }
  }
  return Response.json({date:today,total,page,pages,races},{headers})
}

export function calendarDay(now, timeZone='UTC'){
  return new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
}

export default {fetch(request,env,ctx) {
  return handle(request,env.DB,calendarDay(new Date(),env.TIME_ZONE),env,ctx)
}}
