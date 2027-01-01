// Authenticated polls check selected races and retry the previous two dates.
const source='https://cyclocross24.com'
const clean=s=>s.replace(/\s+/g,' ').trim()
// Only fixed codes leave this module. Provider bodies can contain spoilers.
class SourceError extends Error {}
const reason=e=>e instanceof SourceError?e.message:e?.name==='TimeoutError'?'timeout':'network_error'
async function read(path,parser){
  const res=await fetch(source+path,{redirect:'manual',signal:AbortSignal.timeout(4500),
    headers:{'User-Agent':'FlammeRouge/0.1 (https://github.com/nikokoren/tdf; personal race calendar)'}})
  const error=res.headers.get('cf-mitigated')==='challenge'?'challenge':
    !res.ok?'http_'+res.status:!res.headers.get('content-type')?.includes('text/html')?'unexpected_content_type':null
  if(error){
    await res.body?.cancel()
    throw new SourceError(error)
  }
  try{await parser.transform(res).arrayBuffer()}
  catch(e){throw new SourceError(e?.name==='TimeoutError'?'timeout':'html_read_failed')}
}

export async function finishers(path){
  const rows=[]
  let current
  const collect=field=>({text(t){if(current)current[field]+=t.text}})
  await read(path,new HTMLRewriter()
    .on('tr[data-rider]',{element(e){
      current=rows.length<3?{rank:'',name:''}:null
      if(current)rows.push(current)
      e.onEndTag(()=>{current=null})
    }})
    .on('tr[data-rider] td.res_position',collect('rank'))
    .on('tr[data-rider] a.rurl',collect('name')))
  if(!rows.length)throw new SourceError('no_result_rows')
  if(rows.length!==3||!rows.every((r,i)=>clean(r.rank)===String(i+1)&&clean(r.name)))throw new SourceError('incomplete_podium')
  const names=rows.map(r=>clean(r.name))
  if(new Set(names).size!==3)throw new SourceError('duplicate_rider')
  return names
}

export async function cupTable(path,category){
  const rows=[]
  let current,latest
  const field=key=>({text(t){if(current)current[key]+=t.text}})
  const division=category==='women'?'WE':'ME'
  await read('/standings/uci-world-cup/2026-2027/'+division+'/',new HTMLRewriter()
    .on('main a[href]',{element(e){
      const href=e.getAttribute('href')
      if(!/^\/race\/\d+\/$/.test(href))return
      e.onEndTag(()=>{if(clean(this.label)==='Results')latest=href})
      this.label=''
    },text(t){this.label=(this.label||'')+t.text}})
    .on('.cx-stnd-row',{element(e){
      current=rows.length<3?{rank:'',name:'',points:''}:null
      if(current)rows.push(current)
      e.onEndTag(()=>{current=null})
    }})
    .on('.cx-stnd-pos',field('rank'))
    .on('.cx-stnd-rider',field('name'))
    .on('.cx-stnd-pts',field('points')))
  if(latest!==path)throw new SourceError('cup_round_mismatch')
  if(rows.length!==3||!rows.every((r,i)=>clean(r.rank)===String(i+1)&&clean(r.name)&&/^\d+$/.test(clean(r.points))))throw new SourceError('incomplete_cup')
  return rows.map((r,i)=>(i+1)+'. '+clean(r.name)+' '+clean(r.points))
}

export async function collectCross(sourceId,classification,category){
  if(!/^\d+$/.test(sourceId))return {podium:'invalid_source_id'}
  const path='/race/'+sourceId+'/'
  let podium
  try{podium=await finishers(path)}catch(e){return {podium:reason(e)}}
  const out={podium:'ok',cup:'not_applicable',winner:podium[0],
    standings:['Podium',...podium.map((name,i)=>(i+1)+'. '+name)].join('\n')}
  if(classification==='CDM'){
    try{
      const table=await cupTable(path,category)
      out.standings+='\nWorld Cup\n'+table.join('\n')
      out.cup='ok'
    }catch(e){out.cup=reason(e)}
  }
  return out
}

// Create on first use so an upgrade does not need a separate migration.
async function report(db,r,day,podium,cup='skipped',storage='skipped'){
  console.log(JSON.stringify({event:'cx_check',day,category:r.category,podium,cup,storage}))
  try{
    await db.prepare(`CREATE TABLE IF NOT EXISTS cx_checks(
      race TEXT PRIMARY KEY,day TEXT,checked INTEGER,podium TEXT,cup TEXT,storage TEXT)`).run()
    // Every display reports a missing mapping on every poll. Note it once a day.
    await db.prepare(`INSERT INTO cx_checks VALUES(?,?,unixepoch(),?,?,?) ON CONFLICT(race) DO UPDATE SET
      day=excluded.day,checked=excluded.checked,podium=excluded.podium,cup=excluded.cup,storage=excluded.storage
      WHERE excluded.podium!='missing_source_mapping' OR cx_checks.podium!=excluded.podium
        OR cx_checks.checked<=unixepoch()-86400`)
      .bind(r.id,day,podium,cup,storage).run()
  }catch{console.warn('cx_check: diagnostic write failed')}
}

async function refreshOne(db,day,r){
  if(r.discipline!=='cx'||r.cancelled||r.rest_day||Date.parse(r.start_utc)>Date.now())return
  // Atomic claim covers concurrent devices, delayed publications and failures.
  const job=await db.prepare(`UPDATE cx_sources SET checked=unixepoch()
    WHERE race=? AND day=? AND checked<=unixepoch()-900 AND NOT EXISTS (
      SELECT 1 FROM results WHERE race=? AND day=? AND (?!='CDM' OR instr(standings,'World Cup')>0)
    ) RETURNING source_id`).bind(r.id,day,r.id,day,r.classification||'').first()
  if(!job){
    const source=await db.prepare('SELECT day FROM cx_sources WHERE race=?').bind(r.id).first()
    if(source?.day!==day)await report(db,r,day,'missing_source_mapping')
    return
  }
  const result=await collectCross(job.source_id,r.classification,r.category)
  const {podium,cup,winner,standings}=result
  if(!winner)return report(db,r,day,podium)
  let storage
  try{
    const saved=await db.prepare(`INSERT INTO results(race,stage,day,winner,standings) VALUES(?,1,?,?,?)
      ON CONFLICT(race,stage) DO UPDATE SET standings=excluded.standings
      WHERE results.day=excluded.day AND results.winner=excluded.winner
        AND instr(results.standings,'World Cup')=0 RETURNING race`)
      .bind(r.id,day,winner,standings).first()
    storage=saved?'saved':'existing_result_kept'
  }catch{storage='write_failed'}
  await report(db,r,day,podium,cup,storage)
}

export async function refreshCross(db,day,races){
  await Promise.all(races.map(r=>refreshOne(db,day,r).catch(()=>report(db,r,day,'claim_failed'))))
}

// Two complete calendar days after race day, in the same zone as the feed.
// Never substitute those races for today's cards or return them in the feed.
export async function retryCross(db,today,accepts){
  try{
    const {results}=await db.prepare(`SELECT day,races FROM agenda
      WHERE day>=date(?1,'-2 days') AND day<?1 ORDER BY day DESC`).bind(today).all()
    for(const {day,races} of results){
      const selected=JSON.parse(races).filter(r=>r.discipline==='cx'&&accepts(r))
      await refreshCross(db,day,selected)
    }
  }catch{console.warn('cx_check: history query failed')}
}
