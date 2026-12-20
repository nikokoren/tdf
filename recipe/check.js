// Exercise the Cloudflare runtime, D1, QR URLs and HTMLRewriter with local provider captures.
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {buildSync} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const hash=s=>createHash('sha256').update(s).digest('hex')
const token='9'.repeat(64), origin='https://flamme-test.example'
const requests=[]
let blocked=false
// A clean setup kit has no raw provider HTML. Exercise the same parser with
// minimal fixtures in that case, without making outbound requests.
const captured=['race/18661/','race/18662/','standings/uci-world-cup/2026-2027/ME/','standings/uci-world-cup/2026-2027/WE/']
  .every(path=>existsSync('.race-cache/'+hash('https://cyclocross24.com/'+path)))
function fixture(url){
  if(url.includes('/race/'))return '<table>'+[1,2,3].map(n=>
    '<tr data-rider><td class="res_position">'+n+'</td><td><a class="rurl">Example '+n+'</a></td></tr>').join('')+'</table>'
  const id=url.endsWith('/ME/')?'18661':'18662'
  return '<main><a href="/race/'+id+'/">Results</a></main>'+[1,2,3].map(n=>
    '<div class="cx-stnd-row"><div class="cx-stnd-pos">'+n+'</div><div class="cx-stnd-rider">Test '+n+'</div><div class="cx-stnd-pts">60</div></div>').join('')
}
const script=buildSync({stdin:{contents:`
  import {handle} from './worker.js'
  export default {fetch(req,env,ctx){
    return handle(req,env.DB,req.headers.get('x-test-day')||'2026-12-16',env)
  }}`,resolveDir:process.cwd()},bundle:true,format:'esm',write:false}).outputFiles[0].text
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script,d1Databases:['DB'],compatibilityDate:'2026-01-01',
 bindings:{LIVE_CX:'on'},outboundService:async request=>{
  requests.push(request.url)
  if(blocked)return new Response("unavailable",{status:403})
  const file='.race-cache/'+hash(request.url)
  if(captured&&!existsSync(file))return new Response('unavailable',{status:503})
  return new Response(captured?readFileSync(file):fixture(request.url),{headers:{'content-type':'text/html'}})
 }}))
try{
  const db=await mf.getD1Database('DB')
  // D1.exec handles one statement per line. Keep multiline triggers intact.
  for(const s of readFileSync('schema.sql','utf8').replace(/^--.*$/gm,'').split(/;(?=\s*(?:CREATE|INSERT OR IGNORE|$))/)){
    if(s.trim())await db.prepare(s.trim()).run()
  }
  for(const line of readFileSync('.race-cache/mvp/feed.sql','utf8').split(/;\n/)){
    if(line.trim())await db.prepare(line).run()
  }
  await db.prepare('INSERT INTO installs VALUES(?,?)').bind(hash(token),'a'.repeat(64)).run()
  const feed=async (query='',day='2026-12-16')=>{
    const response=await mf.dispatchFetch(origin+'/feed?device=1&'+query,{headers:{Authorization:'Bearer '+token,'x-test-day':day}})
    assert.equal(response.status,200)
    return response.json()
  }
  const open=async race=>{
    const img=await mf.dispatchFetch(race.qr_url)
    assert.equal(img.status,200)
    const result=await mf.dispatchFetch(origin+'/open',{method:'POST',headers:{Origin:origin,Accept:'text/html'},body:race.qr_url.split('/').pop()})
    assert.equal(result.status,200)
    assert.ok((await result.text()).includes(race.qr_day))
  }
  const current=await feed()
  assert.equal(current.upcoming.day,'2026-12-19')
  assert.equal(current.following.day,'2026-12-20')
  assert.equal(current.upcoming.races.length,2)
  assert.equal((await feed('category=women')).upcoming.races.length,1)
  assert.equal((await feed('picks='+encodeURIComponent('cx:koksijde:2026-12-20:men'))).upcoming.day,'2026-12-20')
  const cup=await feed('picks=series:cup&category=women')
  assert.equal(cup.upcoming.day,'2026-12-19')
  assert.equal(cup.upcoming.races.length,1)
  assert.equal(cup.upcoming.races[0].classification,'CDM')
  const replay='replay=tour19&phase=finish'
  const first=(await feed(replay)).races[0]
  assert.equal(first.view,'course')
  assert.ok(first.course&&!first.tables&&!first.unlocked)
  await open(first)
  assert.equal((await feed(replay)).races[0].view,'results')
  const next=(await feed('replay=tour20')).races[0]
  assert.ok(next.start_gc.rows.length>0&&next.status==='scheduled'&&!next.qr_url)
  assert.equal((await feed('replay=tour20&phase=finish')).races[0].view,'course')
  assert.equal((await feed(replay+'&run=2')).races[0].view,'course')
  assert.equal((await feed('','2026-07-24')).races[0].view,'course')
  assert.equal((await feed('replay=tour20&phase=elapsed&mode=timed')).races[0].view,'results')
  const both='replay=roubaix_pair&phase=finish'
  const pair=(await feed(both)).races
  assert.ok(pair[0].qr_url!==pair[1].qr_url)
  await open(pair[0])
  assert.deepEqual((await feed(both)).races.map(r=>r.view),['results','course'])
  assert.deepEqual(current,await feed())
  assert.equal(requests.length,0)
  const day='2026-12-13'
  await db.prepare('DELETE FROM results WHERE day=?').bind(day).run()
  const cx=await feed('',day)
  assert.ok(cx.races.every(r=>r.status==='finished'&&r.qr_url&&!r.tables))
  const live=await feed('mode=live',day)
  assert.ok(live.races.every(r=>r.tables.Podium.length===3&&r.tables['World Cup']?.length===3))
  assert.equal(requests.length,4)
  // The harness awaits history work inline so D1 assertions are deterministic.
  await db.prepare('DELETE FROM results WHERE day=?').bind(day).run()
  const reset=()=>db.prepare('UPDATE cx_sources SET checked=0 WHERE day=?').bind(day).run()
  await reset()
  blocked=true
  assert.equal((await feed('category=women&discipline=all','2026-12-15')).total,0)
  assert.equal(requests.length,5)
  assert.equal(await db.prepare("SELECT count(*) n FROM cx_checks WHERE podium='http_403'").first('n'),1)
  await feed('category=women','2026-12-15')
  assert.equal(requests.length,5)
  blocked=false
  await reset()
  await feed('category=women','2026-12-16')
  assert.equal(requests.length,5)
  assert.deepEqual((await feed('category=women','2026-12-14')).races,[])
  assert.equal(requests.length,7)
  assert.equal(await db.prepare('SELECT count(*) n FROM results WHERE day=?').bind(day).first('n'),1)
  assert.ok(requests.at(-1).includes('WE'))
  console.log('Blocked source, throttle, category isolation, quiet-day recovery and expiry passed.')
  console.log('CX input',captured?'archived pages':'test fixtures')
  console.log('Local D1 and Worker passed. Both CX tables verified. Replay progress, calendar and paired QR links isolated.')
}finally{await mf.dispose()}
