import {artwork} from './artwork.js'
// Local preview only. Render the *real* polling payload through the imported template.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {Liquid} from 'liquidjs'
import {handle} from '../worker.js'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('schema.sql','utf8'))
sql.exec(readFileSync('.race-cache/mvp/feed.sql','utf8'))
const token='9'.repeat(64),origin='https://flamme-rouge-0123456789.trmnl-personal.workers.dev'
sql.prepare('INSERT INTO installs VALUES(?,?)').run(createHash('sha256').update(token).digest('hex'),'a'.repeat(64))
const db={prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),all:()=>({results:sql.prepare(q).all(...args)}),run:()=>sql.prepare(q).run(...args)
})})}
const engine=new Liquid({strictFilters:true})
const template=engine.parse(artwork(sql))
const dir='.race-cache/recipe/'
mkdirSync(dir,{recursive:true})
const runs=[
  ['morning-pair','','&replay=roubaix_pair'],['timed-route','','&replay=roubaix&phase=finish&mode=timed'],
  ['stage20','','&replay=tour20&mode=timed'],['timed-tour','','&replay=tour19&mode=timed'],
  ['today','2026-12-16',''],['antwerp','2026-12-19',''],['single','2026-12-19','&category=women'],
  ['tour','','&replay=tour19'],['protected','','&replay=tour19&phase=finish'],
  ['after','','&replay=tour20&phase=elapsed&mode=timed'],['route','','&replay=roubaix'],
  ['pair','','&replay=roubaix_pair&phase=finish'],['finish','','&replay=roubaix&phase=finish&mode=live'],
  ['split','2026-03-15',''],['rest','2026-07-13',''],['three','2026-04-22','&page=1'],
  ['timed','2026-04-12','&mode=timed'],['timed-stage','2026-03-15','&mode=timed'],
  ['busy','2026-04-22','&page=1&priority=women&mode=live'],['cx','2026-12-13','&mode=live']
]
for(const [name,day,query] of runs){
  const res=await handle(new Request(origin+'/feed?device=1'+query,{headers:{Authorization:'Bearer '+token}}),db,day||new Date().toISOString().slice(0,10))
  const payload=await res.json()
  for(const race of payload.races){
    if(race.qr_url){
      const svg=await (await handle(new Request(race.qr_url),db,day)).text()
      race.qr_url='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')
    }
  }
  writeFileSync(dir+name+'.html',engine.renderSync(template,{...payload,trmnl:{user:{time_zone_iana:'Europe/Vienna'}}}))
}
