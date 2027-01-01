// Run from the project root. Only --deploy can change a Cloudflare account.
import {spawnSync} from 'node:child_process'
import {randomBytes,createHash} from 'node:crypto'
import {mkdirSync,writeFileSync,readFileSync,existsSync,copyFileSync} from 'node:fs'
import {build,dir,seed} from './build.js'
const mode=process.argv[2]
if(!['--local','--deploy'].includes(mode))throw Error('Choose --local or --deploy')
const local=mode==='--local'
const out=local?dir+'/test':'Flamme-Rouge-device'
const cfg=local?'wrangler.test.local.jsonc':'wrangler.device.local.jsonc'
const key=out+'/reader.txt'
const pair=out+'/pair.sql'
const stamp=out+'/initialized'
const save=(p,v)=>writeFileSync(p,v,{flag:'wx',mode:0o600})
const token=()=>randomBytes(32).toString('hex')
const hash=s=>createHash('sha256').update(s).digest('hex')
if(!existsSync(seed))throw Error('Missing private calendar. Run python3 mvp.py or use the prepared setup kit.')
mkdirSync(out,{recursive:true,mode:0o700})
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
if(!existsSync(cfg)){
  if(existsSync(key)||existsSync(stamp))throw Error('Missing deployment config. Restore it from the original setup folder.')
  const name='flamme-rouge-'+randomBytes(5).toString('hex')
  save(cfg,JSON.stringify({name,main:'worker.js',compatibility_date:'2026-01-01',workers_dev:true,
    cache:{enabled:true},ratelimits:[{name:'POLLS',namespace_id:'7401',simple:{limit:30,period:60}}],
    vars:{TIME_ZONE:zone,LIVE_CX:local?'off':'on'},
    d1_databases:local?[{binding:'DB',database_name:name,database_id:'00000000-0000-0000-0000-000000000000'}]:[]
  },null,2))
}
const config=JSON.parse(readFileSync(cfg,'utf8'))
const name=config.name
if(!/^flamme-rouge-[a-f0-9]{10}$/.test(name))throw Error('Unexpected config, refusing to use an existing Worker')
const cli=(...args)=>{
  const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--config',cfg],{
    stdio:['inherit','pipe','inherit'],encoding:'utf8',env:{...process.env,...(local?{XDG_CONFIG_HOME:process.cwd()+'/.race-cache/wrangler'}:{}),WRANGLER_HIDE_BANNER:'true',NO_COLOR:'1',WRANGLER_SEND_METRICS:'false'}
  })
  if(result.status!==0)throw Error('Wrangler failed. Check the message above before rerunning this command.')
  return result.stdout
}
if(!local&&!config.d1_databases?.length){
  console.log('Creating dedicated D1 database',name)
  cli('d1','create',name,'--binding','DB','--update-config')
}
const current=JSON.parse(readFileSync(cfg,'utf8'))
const [database]=current.d1_databases||[]
if(database?.binding!=='DB'||database.database_name!==name||!database.database_id)
  throw Error('D1 binding was not created. Stop here and inspect '+cfg)
if(!existsSync(key)){
  if(existsSync(pair)||existsSync(stamp))throw Error('Restore reader.txt from the original setup folder')
  save(key,token())
}
const reader=hash(readFileSync(key,'utf8'))
if(!existsSync(pair))save(pair,`INSERT OR IGNORE INTO installs VALUES('${reader}','${hash(token())}');
INSERT OR IGNORE INTO defaults_by_reader VALUES('${reader}','hidden',3);`)
const execute=file=>cli('d1','execute',name,...(local?['--local','--persist-to',out+'/db']:['--remote']),'--file',file,'--yes')
console.log('Installing schema and pairing')
execute('schema.sql')
if(!existsSync(stamp)){
  console.log('Loading the private schedule and historical results')
  execute(seed)
  save(stamp,name)
}
execute(pair)
const output=cli('deploy',...(local?['--dry-run','--outdir',out+'/bundle']:[]))
const origin=output.match(/https:\/\/[a-z\d.-]+\.workers\.dev/i)?.[0]
if(!local&&!origin)throw Error('Check the Worker URL in Cloudflare, then run node recipe/build.js https://YOUR-HOST.workers.dev')
build(origin)
if(!local){
  for(const file of ['Flamme-Rouge.zip','custom-fields.yml','full.liquid','quadrant.liquid','half_horizontal.liquid','half_vertical.liquid'])copyFileSync(dir+'/'+file,out+'/'+file)
  console.log('Worker',origin,'Calendar zone',current.vars.TIME_ZONE)
  console.log('Import Flamme-Rouge-device/Flamme-Rouge.zip into TRMNL. Enter the key from '+key+' in the private reader field.')
}else console.log('Local D1 import and Worker dry run passed. No changes were made to Cloudflare.')
