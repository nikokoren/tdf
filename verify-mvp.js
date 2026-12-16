// Replay the isolated, private MVP import against the real Worker without a network or D1 account.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {handle} from './worker.js'

const sql=new DatabaseSync(':memory:')
const cache='.race-cache/mvp/'
sql.exec(readFileSync('schema.sql','utf8'))
const input=readFileSync(cache+'feed.sql','utf8')
sql.exec(input)
const count=sql.prepare('SELECT count(*) n FROM results').get().n
assert.ok(count>0,'Expected at least one result to exercise the reveal flow')
const age=seconds=>sql.prepare('UPDATE published SET at=unixepoch()-?').run(seconds)
age(1)
sql.exec(input)
assert.equal(sql.prepare('SELECT count(*) n FROM published WHERE at<unixepoch()').get().n,count)
const token='a'.repeat(64), origin='https://test.example'
sql.prepare('INSERT INTO installs VALUES(?,?)').run(createHash('sha256').update(token).digest('hex'),'b'.repeat(64))
const db={prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)}),
  run:()=>sql.prepare(q).run(...args)
})})}
const call=(day,path,init)=>handle(new Request(origin+path,init),db,day)
async function feed(day,mode,extra=''){
  const response=await call(day,'/feed?mode='+mode+'&hours=3'+extra,{headers:{Authorization:'Bearer '+token}})
  assert.equal(response.status,200)
  return response.json()
}
const rows=sql.prepare('SELECT * FROM agenda ORDER BY day').all()
const scans=[], editions=new Set(), totals={}, csv=[['Date','Race','Category','Discipline','Stage','Status','Start local','Start UTC','Distance km','Elevation profile','GC rows','Scheduled races on date']]
const add=k=>totals[k]=(totals[k]||0)+1
for(const {day,races} of rows){
  const events=JSON.parse(races)
  const scheduled=events.filter(r=>!r.rest_day).length
  if(scheduled)add(scheduled+' scheduled')
  // Roll back the day's publications to replay the same schedule before results arrive.
  sql.exec('SAVEPOINT morning')
  sql.prepare('DELETE FROM results WHERE day=?').run(day)
  for(const mode of ['live','hidden']){
    for(const r of (await feed(day,mode)).races){
      assert.ok(r.view==='course'&&r.status!=='finished'&&!r.tables)
      assert.ok(!r.qr_day||r.qr_day<day)
      assert.ok(!r.unlocked||r.unlocked.day<day)
      if(mode==='hidden')assert.ok(!r.unlocked&&!r.start_gc?.rows)
    }
  }
  sql.exec('ROLLBACK TO morning; RELEASE morning')
  const hidden=await feed(day,'hidden')
  const live=await feed(day,'live')
  const paged=[]
  for(let page=1; ;page++){
    const response=await feed(day,'hidden','&layout=auto&priority=equal&page='+page)
    assert.ok(response.races.length<=2)
    paged.push(...response.races.map(r=>r.id))
    if(page>=response.pages)break
  }
  assert.deepEqual(paged.sort(),events.map(r=>r.id).sort())
  if(events.length>2){
    const pinned=events[0].id, others=[]
    for(let page=1;page<events.length;page++){
      const {races}=await feed(day,'hidden','&layout=auto&priority='+encodeURIComponent(pinned)+'&page='+page)
      assert.equal(races[0].id,pinned)
      others.push(races[1].id)
    }
    assert.deepEqual(others.sort(),events.slice(1).map(r=>r.id).sort())
  }
  const timed=await feed(day,'timed')
  for(const r of hidden.races){
    editions.add(r.id)
    assert.equal(r.view,'course')
    assert.ok(!r.unlocked&&!r.tables&&!r.start_gc?.rows&&!r.start_gc?.leaders)
    const result=sql.prepare('SELECT * FROM results WHERE day=? AND race=?').get(day,r.id)
    const shown=live.races.find(x=>x.id===r.id)
    const waiting=timed.races.find(x=>x.id===r.id)
    assert.equal(waiting.view,'course')
    assert.equal(waiting.qr_url,r.qr_url)
    assert.ok(!shown.qr_url)
    if(r.stage)assert.equal(r.header.badge,r.stage==='p'?'Prologue':'Stage '+r.stage)
    if(r.rest_day)assert.equal(r.header.badge,'Rest day')
    if(r.cancelled)assert.equal(r.status,'cancelled')
    assert.equal(r.status==='finished',!!result)
    assert.equal(shown.view==='results',!!result)
    if(result){
      assert.ok(r.qr_url&&r.qr_day===day&&waiting.reveal_at)
      assert.equal(shown.tables.Podium.length,3)
      assert.ok(shown.unlocked.winner===result.winner)
      scans.push([day,r.id,new URL(r.qr_url).pathname,result.stage])
      if(shown.tables.GC?.length)add('with GC')
    }
    const status=result?'Published':r.cancelled?'Cancelled':r.rest_day?'Rest day':
      day>new Date().toISOString().slice(0,10)?'Upcoming':'Missing'
    add(status)
    if(r.start_local)add('starts')
    if(r.start_utc)add('zoned starts')
    if(r.elevation_m){
      assert.equal(r.elevation_m.length,101)
      assert.ok(r.elevation_m.every(Number.isFinite))
      add('profiles')
    }
    csv.push([day,r.name,r.category,r.discipline,r.stage==='p'?'Prologue':r.stage,status,r.start_local,
      r.start_utc,r.distance_km,r.elevation_m?'Yes':'',shown.tables?.GC?.length,scheduled])
  }
}
assert.equal(scans.length,count)
assert.equal(new Set(scans.map(x=>x[2])).size,count)
age(3*3600+60)
for(const {day} of rows){
  for(const r of (await feed(day,'timed')).races){
    assert.equal(r.view==='results',r.status==='finished')
    assert.ok(!r.qr_url)
  }
}
age(1)
for(const [day,id,path,stage] of scans){
  const before=await feed(day,'hidden')
  const race=before.races.find(r=>r.id===id)
  assert.equal(race.view,'course')
  assert.equal(new URL(race.qr_url).pathname,path)
  const image=await call(day,path)
  assert.match(await image.text(),/<svg/)
  const key=path.split('/').pop()
  const open=()=>call(day,'/open',{method:'POST',headers:{Origin:origin,Accept:'text/html'},body:key})
  const phone=await open()
  assert.equal(phone.status,200)
  assert.ok((await phone.text()).includes(day))
  assert.equal((await open()).status,200)
  const early=(await feed(day,'timed')).races.find(r=>r.id===id)
  assert.ok(early.view==='results'&&!early.qr_url)
  const after=await feed(day,'hidden')
  for(const r of after.races){
    if(r.id!==id){
      assert.ok(JSON.stringify(r)===JSON.stringify(before.races.find(x=>x.id===r.id)))
      continue
    }
    assert.equal(r.view,'results')
    assert.ok(!r.qr_url&&r.unlocked.stage===stage)
  }
  const next=sql.prepare('SELECT day FROM results WHERE race=? AND stage>? ORDER BY stage LIMIT 1').get(id,stage)
  if(next){
    const locked=(await feed(next.day,'hidden')).races.find(r=>r.id===id)
    assert.ok(locked.view==='course'&&!locked.tables&&locked.qr_url&&locked.unlocked?.day===day)
    add('stage resets')
  }
}
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"'
writeFileSync(cache+'coverage.csv',csv.map(row=>row.map(quote).join(',')).join('\n')+'\n')
console.log('Verified',editions.size,'editions on',rows.length,'dates,',scans.length,'distinct QR reveals',totals)
sql.close()
