// Run from the original setup directory. No reader token or public write route.
// Use the same HTMLRewriter and validators locally as on the Worker.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {setTimeout as sleep} from 'node:timers/promises'

const args=process.argv.slice(2)
const local=args.includes('--test')
if(args.length!==1||!['--test','--once','--watch','--diagnose'].includes(args[0]))
  throw Error('Choose --test (offline DB), --diagnose (remote read), --once or --watch (remote repair)')
const config='wrangler.device.local.jsonc'
const cfg=local?{}:JSON.parse(readFileSync(config,'utf8'))
const binding=cfg.d1_databases?.find(b=>b.binding==='DB')
if(!local&&(!/^flamme-rouge-[a-f0-9]{10}$/.test(cfg.name)||binding?.database_name!==cfg.name||!binding.database_id))
  throw Error('Use the original Flamme Rouge installation directory with its paired DB configuration.')
const require=createRequire(resolve('package.json'))
const {Miniflare,convertV4MiniflareOptions}=require('miniflare')
const zone=cfg.vars?.TIME_ZONE||'UTC'
let sql
if(local){
  const {DatabaseSync}=await import('node:sqlite')
  sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  sql.exec(readFileSync('.race-cache/mvp/feed.sql','utf8'))
}
function run(query){
  if(local)return sql.prepare(query).all()
  const flags=['--command',query]
  const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB',
    '--config',config,'--remote','--json',...flags],{encoding:'utf8',timeout:60000,
    env:{...process.env,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1'}})
  if(result.status!==0)throw Error('D1 request failed. Check Wrangler login, DB binding and permissions.')
  const response=JSON.parse(result.stdout)
  if(!response[0]?.success)throw Error('D1 did not confirm the request.')
  return response[0].results

}
const literal=v=>"CAST(X'"+Buffer.from(String(v)).toString('hex')+"' AS TEXT)"
const jobs=`SELECT s.day,s.race,s.source_id,json_extract(e.value,'$.category') category,
 json_extract(e.value,'$.classification') classification,json_extract(e.value,'$.start_utc') start_utc,
 datetime(NULLIF(s.checked,0),'unixepoch') last_attempt_utc,
 CASE WHEN r.race IS NULL THEN 'missing' WHEN json_extract(e.value,'$.classification')='CDM'
 AND instr(r.standings,'World Cup')=0 THEN 'podium only' ELSE 'complete' END state
 FROM cx_sources s JOIN agenda a ON a.day=s.day JOIN json_each(a.races) e ON json_extract(e.value,'$.id')=s.race
 LEFT JOIN results r ON r.race=s.race AND r.day=s.day AND r.stage=1
 WHERE json_extract(e.value,'$.discipline')='cx' AND NOT coalesce(json_extract(e.value,'$.cancelled'),0)
 AND NOT coalesce(json_extract(e.value,'$.rest_day'),0)`
async function attempt(){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date())
  const rows=run(jobs+` AND s.day BETWEEN date('${today}','-2 days') AND '${today}' ORDER BY s.day DESC`)
  console.table(rows.map(({day,category,state,last_attempt_utc})=>({day,category,state,last_attempt_utc})))
  if(args[0]==='--diagnose'){
    if(run("SELECT name FROM sqlite_master WHERE type='table' AND name='cx_checks'").length)
      console.table(run("SELECT race,datetime(checked,'unixepoch') checked_utc,podium,cup,storage FROM cx_checks ORDER BY checked DESC LIMIT 10"))
    else console.log('No detailed checks recorded yet. Older Workers only record the last attempt.')
    return
  }
  for(const r of rows){
    if(r.state==='complete'||Date.parse(r.start_utc)>Date.now()||!/^\d+$/.test(r.source_id))continue
    const response=await mf.dispatchFetch('https://local.invalid/',{method:'POST',body:JSON.stringify(r)})
    if(!response.ok)throw Error('Local parser failed.')
    const {winner,standings,podium,cup}=await response.json()
    console.log(r.day,r.category,'podium',podium,'cup',cup||'skipped')
    if(!winner||r.state==='podium only'&&cup!=='ok')continue
    // Recheck identity and completeness at write time. Do not reset the publication clock.
    run(`INSERT INTO results(race,stage,day,winner,standings)
      SELECT race,1,day,${literal(winner)},${literal(standings)} FROM cx_sources
      WHERE race=${literal(r.race)} AND day=${literal(r.day)} AND source_id=${literal(r.source_id)}
      ON CONFLICT(race,stage) DO UPDATE SET standings=excluded.standings
      WHERE results.day=excluded.day AND results.winner=excluded.winner
      AND instr(results.standings,'World Cup')=0 AND instr(excluded.standings,'World Cup')>0`)
    const saved=run(jobs+' AND s.race='+literal(r.race))[0]
    console.log(r.day,r.category,'verified state',saved?.state||'mapping changed')
    if(!saved||saved.state==='missing')throw Error('Result was not saved.')
  }
}

const script=readFileSync(new URL('./cyclocross.js',import.meta.url),'utf8')+`
export default {async fetch(req){
 const r=await req.json()
 return Response.json(await collectCross(r.source_id,r.classification,r.category))
}}`
const mf=args[0]!=='--diagnose'&&new Miniflare(convertV4MiniflareOptions({
  modules:true,script,compatibilityDate:'2026-01-01',outboundService:async request=>{
    const url=new URL(request.url)
    if(url.origin!=='https://cyclocross24.com')throw Error('Unexpected provider')
    const result=spawnSync('curl',['-q','--silent','--max-time','4','--user-agent',request.headers.get('user-agent'),
      '--write-out','\n%{http_code} %{content_type}',url.href],{encoding:'utf8',maxBuffer:4000000})
    if(result.status!==0)throw Error('Source unavailable')
    const at=result.stdout.lastIndexOf('\n'),meta=result.stdout.slice(at+1)
    return new Response(result.stdout.slice(0,at),{status:Number(meta.slice(0,3)),headers:{'content-type':meta.slice(4)}})
  }
}))
try{
  do{
    try{await attempt()}catch(e){if(args[0]!=='--watch')throw e;console.warn('Check failed. Retrying in 15 minutes.')}
    if(args[0]!=='--watch')break
    await sleep(900000)
  }while(true)
}finally{if(mf)await mf.dispose()}
