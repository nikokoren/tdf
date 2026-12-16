import {artwork} from './artwork.js'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {zipSync,strToU8} from 'fflate'
import {pathToFileURL} from 'node:url'
import {stringify} from 'yaml'

export const seed='.race-cache/mvp/feed.sql'
export const dir='.race-cache/device'
// TRMNL accepts name=value. The deployed feed expects a capital B in Bearer.
export const pollingHeader='authorization=Bearer {{ reader_key | strip }}'
// The visual form builder recognizes a field only at a column-zero "- keyname:".
export function fieldsYaml(fields){
  return stringify(fields.map(({keyname,field_type,name,...rest})=>({
    keyname,field_type,name,...rest
  })),{version:'1.1',indentSeq:false,lineWidth:0})
}

export function build(origin){
  if(origin&&!/^https:\/\/[a-z\d.-]+\.workers\.dev$/.test(origin))throw Error('Use an HTTPS workers.dev origin')
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('schema.sql','utf8'))
  db.exec(readFileSync(seed,'utf8'))
  const editions=new Map()
  for(const {races} of db.prepare('SELECT races FROM agenda ORDER BY day').all()){
    for(const r of JSON.parse(races)){
      editions.set(r.id,r.name+' · '+(r.category==='women'?'Women':'Men'))
    }
  }
  const markup=artwork(db)
  db.close()
  const poll=(origin||'https://{{ worker_host }}')+'/feed?device=1&mode={{ result_mode }}&hours={{ delay_hours }}'+
    '&category={{ division }}&discipline={{ sport }}&priority={{ priority }}'+
    "&picks={{ picks | join: ',' | url_encode }}&replay={{ replay }}&phase={{ phase }}&run={{ run }}"+
    '&tz={{ trmnl.user.time_zone_iana | url_encode }}'
  const fields=[]
  const select=(keyname,name,values,extra={})=>fields.push({
    keyname,name,field_type:'select',
    options:Object.entries(values).map(([v,k])=>({[k]:v})),default:Object.keys(values)[0],...extra})
  if(!origin)fields.push({keyname:'worker_host',name:'Worker hostname',field_type:'string',
    description:'Only the hostname, for example flamme-rouge.example.workers.dev. Omit https:// and the trailing slash.'})
  fields.push({keyname:'reader_key',name:'Private reader key',field_type:'password',
    description:'Paste only the 64 characters from reader.txt. Leave off the Bearer prefix.'})
  select('result_mode','Results',{hidden:'Spoiler-free',timed:'Timed reveal',live:'Show all'})
  select('delay_hours','Timed reveal delay',{'3':'3 hours','6':'6 hours','12':'12 hours','24':'24 hours'})
  select('sport','Discipline',{all:'Road and cyclocross',road:'Road',cx:'Cyclocross'})
  select('division','Category',{all:'Men and women',women:'Women',men:'Men'})
  fields.push({keyname:'picks',name:'Follow specific races',field_type:'select',multiple:true,optional:true,
    description:'Leave empty for the full selection. Discipline and category filters still apply.',
    options:[...editions].map(([id,label])=>({[label]:id}))})
  select('priority','Shared screen',{auto:'Automatic',equal:'Equal split',women:'Prioritize women',men:'Prioritize men'})
  select('replay','Calendar',{today:'Today and upcoming races',tour19:'Replay · Tour stage 19',tour20:'Replay · Tour stage 20',
    roubaix:'Replay · Paris–Roubaix men',roubaix_pair:'Replay · Both Paris–Roubaix races'},
    {description:'Replays use historical data and separate reveal history. Return to Today for live races.'})
  select('phase','Replay phase',{morning:'Morning',finish:'After the finish',elapsed:'Delay elapsed'})
  fields.push({keyname:'run',name:'Replay number',field_type:'number',min:1,max:999999,default:1,
    description:'Change this number for fresh replay QR codes. It has no effect on live results.'})
  const customFields=fieldsYaml(fields)
  const settings=['---','name: Flamme Rouge','strategy: polling','refresh_interval: 15',
    'polling_url: '+JSON.stringify(poll),'polling_verb: GET','polling_headers: '+JSON.stringify(pollingHeader),
    'no_screen_padding: "yes"','dark_mode: "no"','custom_fields:',customFields].join('\n')
  const files={'settings.yml':strToU8(settings),'full.liquid':strToU8(markup)}
  if(Object.values(files).some(f=>f.length>100000))throw Error('TRMNL file too large')
  mkdirSync(dir,{recursive:true})
  // The editor takes only the list. Keep the extra file outside the import ZIP.
  writeFileSync(dir+'/full.liquid',markup)
  writeFileSync(dir+'/custom-fields.yml',customFields)
  const destination=dir+'/Flamme-Rouge.zip'
  writeFileSync(destination,zipSync(files))
  console.log('TRMNL import file',destination)
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)build(process.argv[2])
