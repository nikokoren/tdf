import {artwork,smallView,sizes} from './artwork.js'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {zipSync,strToU8} from 'fflate'
import {pathToFileURL} from 'node:url'
import {stringify} from 'yaml'

export const seed='.race-cache/mvp/feed.sql'
export const about={
  keyname:'author_bio',field_type:'author_bio',name:'About Flamme Rouge',
  description:'Follow the men’s and women’s one-day classics and cyclocross, with course profiles, standings and optional spoiler protection. This private recipe uses your own Cloudflare Worker. Follow the setup guide to create your Private reader key, then copy it from Flamme-Rouge-device/reader.txt. Keep it private. More races will follow in early 2027. On our radar: Paris-Nice, Tirreno-Adriatico, Tour of the Alps, Giro d’Italia, Tour Auvergne-Rhône-Alpes, Tour de Suisse, Tour de France, Tour of Austria, Deutschland Tour and Vuelta a España, including the women’s editions of the Giro, Tour de Suisse, Tour de France and Vuelta. Would you like to follow another race? Open an issue on GitHub and we’ll see if we can add it. That’s the place for help, too. Forecasts by Open-Meteo (https://open-meteo.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Values rounded and precipitation aggregated.',
  github_url:'https://github.com/nikokoren/tdf',
  learn_more_url:'https://github.com/nikokoren/tdf/blob/main/recipe/START-HERE.md'
}
// For one Worker serving every installation. Nobody needs a key or a setup step.
export const sharedAbout={...about,description:about.description
  .replace(/This private recipe uses.*?Keep it private\. /,'Scanning an Unlock results code reveals that result on all of your displays. ')}
export const dir='.race-cache/device'
// TRMNL accepts name=value. The deployed feed expects a capital B in Bearer.
export const pollingHeader='authorization=Bearer {{ reader_key | strip }}'
// The visual form builder recognizes a field only at a column-zero "- keyname:".
export function fieldsYaml(fields){
  return stringify(fields.map(({keyname,field_type,name,...rest})=>({
    keyname,field_type,name,...rest
  })),{version:'1.1',indentSeq:false,lineWidth:0})
}

export function build(origin,{shared=false}={}){
  if(shared&&!origin)throw Error('A shared recipe needs the address of its Worker')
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
    '&tz={{ trmnl.user.time_zone_iana | url_encode }}'+
    '&user={{ trmnl.user.id }}&display={{ trmnl.device.friendly_id | url_encode }}'
  const fields=[shared?sharedAbout:about]
  const select=(keyname,name,values,extra={})=>fields.push({
    keyname,name,field_type:'select',
    options:Object.entries(values).map(([v,k])=>({[k]:v})),default:Object.keys(values)[0],...extra})
  if(!origin)fields.push({keyname:'worker_host',name:'Worker hostname',field_type:'string',
    description:'Only the hostname, for example flamme-rouge.example.workers.dev. Omit https:// and the trailing slash.'})
  if(!shared)fields.push({keyname:'reader_key',name:'Private reader key',field_type:'password',
    description:'Run node recipe/setup.js --deploy once from the setup folder. Paste the 64 characters in Flamme-Rouge-device/reader.txt without the Bearer prefix. For an existing installation, use the original file.'})
  select('result_mode','Results',{hidden:'Spoiler-free',timed:'Timed reveal',live:'Show all'})
  select('delay_hours','Timed reveal delay',{'3':'3 hours','6':'6 hours','12':'12 hours','24':'24 hours'})
  select('sport','Discipline',{all:'Road and cyclocross',road:'Road',cx:'Cyclocross'})
  select('division','Category',{all:'Men and women',women:'Women',men:'Men'})
  fields.push({keyname:'picks',name:'Follow specific races',field_type:'select',multiple:true,optional:true,
    description:'Combine series and races. Leave empty for the full calendar. Category and discipline filters still apply.',
    options:[{'Road WorldTour':'series:worldtour'},{'CX World Cup':'series:cup'},
      {'All road':'series:road'},{'All cyclocross':'series:cx'},
      ...[...editions].map(([id,label])=>({[label]:id}))]})
  select('priority','Shared screen',{auto:'Automatic',equal:'Equal split',women:'Prioritize women',men:'Prioritize men'},
    {description:'Category priority only applies when both categories are followed. A single race always fills the screen.'})
  select('replay','Calendar',{today:'Today and upcoming races',tour19:'Replay · Tour stage 19',tour20:'Replay · Tour stage 20',
    roubaix:'Replay · Paris–Roubaix men',roubaix_pair:'Replay · Both Paris–Roubaix races'},
    {description:'Replays use historical data and separate reveal history. Return to Today for live races.'})
  select('phase','Replay phase',{morning:'Morning',finish:'After the finish',elapsed:'Delay elapsed'})
  fields.push({keyname:'run',name:'Replay number',field_type:'number',min:1,max:999999,default:1,
    description:'Change this number for fresh replay QR codes. It has no effect on live results.'})
  const customFields=fieldsYaml(fields)
  const settings=['---','name: Flamme Rouge','strategy: polling','refresh_interval: 15',
    'polling_url: '+JSON.stringify(poll),'polling_verb: GET',...(shared?[]:['polling_headers: '+JSON.stringify(pollingHeader)]),
    'no_screen_padding: "yes"','dark_mode: "no"','custom_fields:',customFields].join('\n')
  const files={'settings.yml':strToU8(settings),'full.liquid':strToU8(markup),
    ...Object.fromEntries(sizes.map(size=>[size+'.liquid',strToU8(smallView(size))]))}
  if(Object.values(files).some(f=>f.length>100000))throw Error('TRMNL file too large')
  mkdirSync(dir,{recursive:true})
  // The editor takes only the list. Keep the extra file outside the import ZIP.
  for(const name of ['full',...sizes])writeFileSync(dir+'/'+name+'.liquid',files[name+'.liquid'])
  writeFileSync(dir+'/custom-fields.yml',customFields)
  const destination=dir+'/Flamme-Rouge.zip'
  writeFileSync(destination,zipSync(files))
  console.log('TRMNL import file',destination)
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)build(process.argv[2],{shared:process.argv.includes('--shared')})
