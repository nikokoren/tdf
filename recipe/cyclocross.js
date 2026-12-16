// The personal recipe checks just today's selected races, on an authenticated poll.
const source='https://cyclocross24.com'
const clean=s=>s.replace(/\s+/g,' ').trim()
async function read(path,parser){
  const res=await fetch(source+path,{redirect:'manual',signal:AbortSignal.timeout(4500),
    headers:{'User-Agent':'FlammeRouge/0.1 (https://github.com/nikokoren/tdf; personal race calendar)'}})
  if(!res.ok||!res.headers.get('content-type')?.includes('text/html'))throw Error('Source unavailable')
  await parser.transform(res).arrayBuffer()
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
  if(rows.length!==3||!rows.every((r,i)=>clean(r.rank)===String(i+1)&&clean(r.name)))return []
  const names=rows.map(r=>clean(r.name))
  return new Set(names).size===3?names:[]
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
  if(latest!==path||rows.length!==3||!rows.every((r,i)=>clean(r.rank)===String(i+1)&&clean(r.name)&&/^\d+$/.test(clean(r.points))))return []
  return rows.map((r,i)=>(i+1)+'. '+clean(r.name)+' '+clean(r.points))
}

export async function refreshCross(db,day,races){
  for(const r of races){
    if(r.discipline!=='cx'||r.cancelled||Date.parse(r.start_utc)>Date.now())continue
    // Claim a retry window before fetching, including on failure or concurrent polls.
    const job=await db.prepare(`UPDATE cx_sources SET checked=unixepoch()
      WHERE race=? AND day=? AND checked<=unixepoch()-900 AND NOT EXISTS (
        SELECT 1 FROM results WHERE race=? AND day=? AND (?!='CDM' OR instr(standings,'World Cup')>0)
      ) RETURNING source_id`).bind(r.id,day,r.id,day,r.classification).first()
    if(!job||!/^\d+$/.test(job.source_id))continue
    try{
      const path='/race/'+job.source_id+'/'
      const podium=await finishers(path)
      if(!podium.length)continue
      const cup=r.classification==='CDM'?await cupTable(path,r.category).catch(()=>[]):[]
      const standings=['Podium',...podium.map((name,i)=>(i+1)+'. '+name),
        ...(cup.length?['World Cup',...cup]:[])].join('\n')
      await db.prepare(`INSERT INTO results(race,stage,day,winner,standings) VALUES(?,1,?,?,?)
        ON CONFLICT(race,stage) DO UPDATE SET standings=excluded.standings
        WHERE results.day=excluded.day AND results.winner=excluded.winner`)
        .bind(r.id,day,podium[0],standings).run()
    }catch{ console.warn('CX source unavailable. Next poll will retry.') }
  }
}
