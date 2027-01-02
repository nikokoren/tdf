import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {handle} from './worker.js'
import {address,listed,readList,fromTrmnl,admitted,forget} from './recipe/trmnl-servers.js'
import {dueFinales,publishFinale} from './recipe/road-forecast.js'
import {roadDays} from './recipe/road-calendar.js'
import {classicModel} from './recipe/classics.js'
import days from './planning/road-days.json' with {type:'json'}

function database(){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('schema.sql','utf8'))
  return {sql,db:{prepare:q=>({bind:(...a)=>({first:()=>sql.prepare(q).get(...a),all:()=>({results:sql.prepare(q).all(...a)}),run:()=>sql.prepare(q).run(...a)})})}}
}
const servers={data:{ipv4:['192.0.2.10','198.51.100.0/24'],ipv6:['2001:db8::10','2001:db8:1::/64']}}
const answer=(data=servers,log=[])=>async url=>{log.push(url);return Response.json(data)}
const down=async()=>{throw Error('down')}

test('addresses match exactly or by range, in every spelling',()=>{
  const list=readList(servers)
  assert.equal(list.length,4)
  for(const ip of ['192.0.2.10','198.51.100.77','2001:db8::10','2001:0db8:0:0:0:0:0:10','2001:DB8:1:0:aaaa::1'])assert.ok(listed(ip,list),ip)
  for(const ip of ['192.0.2.11','198.51.101.1','2001:db8::11','2001:db8:2::1','','x','1.2.3','::ffff:1.2.3.4',null,'999.1.1.1'])assert.ok(!listed(ip,list),String(ip))
  assert.equal(address('::1').n,1n)
  // One bad line must not open the door to everybody.
  assert.deepEqual(readList({a:['0.0.0.0/0','::/0','10.0.0.0/8','hello',5,null]}),[])
})

test('the list is fetched once, kept, and read again for a server it does not know',async()=>{
  const {db}=database(),log=[]
  forget()
  assert.equal(await fromTrmnl('192.0.2.10',db,null,{now:1e6,load:answer(servers,log)}),true)
  assert.equal(await fromTrmnl('203.0.113.9',db,null,{now:1e6+10,load:answer(servers,log)}),false)
  assert.equal(log.length,1)
  const more={data:{ipv4:[...servers.data.ipv4,'203.0.113.9']}}
  assert.equal(await fromTrmnl('203.0.113.9',db,null,{now:1e6+301,load:answer(more,log)}),true)
  assert.equal(log.length,2)
  forget()
  assert.equal(await fromTrmnl('203.0.113.9',db,null,{now:1e6+302,load:down}),true)
})

test('an outage of the list keeps the last one, and no list at all refuses nobody',async()=>{
  const {db}=database(),env={TRMNL_ONLY:'on'}
  const request=ip=>new Request('https://x.example/feed',{headers:{'CF-Connecting-IP':ip}})
  forget()
  assert.equal(await admitted(request('203.0.113.9'),db,env,null,{now:1e6,load:down}),true)
  assert.equal(await admitted(request('203.0.113.9'),db,env,null,{now:1e6+301,load:answer()}),false)
  assert.equal(await admitted(request('192.0.2.10'),db,env,null,{now:1e6+90000,load:down}),true)
  assert.equal(await admitted(request('203.0.113.9'),db,env,null,{now:1e6+90900,load:async()=>Response.json({data:[]})}),false)
})

test('only account polls are checked, keys and codes keep working from anywhere',async()=>{
  const {sql,db}=database(),key='a'.repeat(64),hash=s=>createHash('sha256').update(s).digest('hex')
  sql.prepare('INSERT INTO installs VALUES(?,?)').run(hash(key),'p')
  sql.prepare("UPDATE trmnl_servers SET checked=unixepoch(),tried=unixepoch(),list='[\"192.0.2.10\"]'").run()
  const ask=(path,ip,mode,headers={})=>handle(new Request('https://x.example'+path,{headers:{'CF-Connecting-IP':ip,...headers}}),db,'2027-01-02',{USER_SALT:'s',TRMNL_ONLY:mode})
  const poll='/feed?device=1&mode=hidden&user=123'
  forget()
  assert.deepEqual([(await ask(poll,'203.0.113.9','on')).status,(await ask(poll,'192.0.2.10','on')).status],[403,200])
  assert.equal(sql.prepare('SELECT count(*) n FROM accounts').get().n,1)
  assert.equal((await ask('/feed?device=1&mode=hidden','203.0.113.9','on',{Authorization:'Bearer '+key})).status,200)
  assert.equal((await ask('/results','203.0.113.9','on')).status,200)
  assert.equal((await ask('/qr/'+'b'.repeat(64),'203.0.113.9','on')).status,200)
  assert.equal(sql.prepare('SELECT count(*) n FROM trmnl_polls').get().n,0)
  assert.equal((await ask(poll,'203.0.113.9','log')).status,200)
  await ask(poll,'192.0.2.10','log')
  assert.deepEqual(sql.prepare('SELECT listed,polls FROM trmnl_polls ORDER BY listed').all().map(r=>({...r})),[{listed:'no',polls:1},{listed:'yes',polls:1}])
  assert.equal((await ask(poll,'203.0.113.9',undefined)).status,200)
})

test('a finale forecast is asked for and accepted only when it can be used',async()=>{
  const {sql,db}=database(),day='2026-02-28',[men,women]=roadDays()[day]
  sql.prepare('INSERT INTO agenda VALUES(?,?)').run(day,JSON.stringify([men,women]))
  const start=Date.parse(men.start_utc),now=start-30*3600000
  const due=await dueFinales(db,'2026-02-27',now)
  assert.deepEqual(due.map(j=>[j.race,j.from.slice(11,16),j.to.slice(11,16)]),[[men.id,'13:56','14:52'],[women.id,'15:12','16:17']])
  assert.deepEqual(await dueFinales(db,'2026-02-23',start-80*3600000),[])
  assert.deepEqual(await dueFinales(db,day,Date.parse(women.start_utc)+1),[])
  const weather={temp_c:8,rain_pct:20,precip_mm:0,wind_kmh:30,gust_kmh:45,direction_deg:225,prior_48h_mm:4}
  const item={kind:'finale',race:men.id,day,weather}
  for(const bad of [{...item,race:'x'},{...item,day:'2026-03-01'},{...item,weather:{...weather,wind_kmh:900}},{...item,weather:{...weather,extra:1}},{...item,weather:null}])
    assert.equal(await publishFinale(db,bad,now),false)
  assert.equal(await publishFinale(db,item,start+1),false)
  assert.equal(await publishFinale(db,item,now),true)
  const stored=JSON.parse(sql.prepare('SELECT races FROM agenda').get().races)
  assert.deepEqual(stored[0],{...men,finale_forecast:{...weather,checked:now}})
  assert.deepEqual(stored[1],women)
  assert.equal(classicModel(stored,{now,day,days:2,tz:'Europe/Brussels'}).panels[1],'forecast-0')
  assert.deepEqual((await dueFinales(db,'2026-02-27',now+60000)).map(j=>j.race),[women.id])
  assert.equal((await dueFinales(db,'2026-02-27',now+4*3600000)).length,2)
})

test('every 2027 race can receive its result',()=>{
  for(const [day,races] of Object.entries(roadDays()).filter(([d])=>d>'2027'))for(const r of races){
    const hits=(days[day]||[]).filter(e=>e.name===r.name&&e.category===r.category&&e.stage===null)
    assert.equal(hits.length,1,r.id)
    assert.match(hits[0].source,/^after:Q\d+$/)
  }
})
