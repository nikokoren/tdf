import {artwork,smallView,sizes} from './artwork.js'
import {roadDays} from './road-calendar.js'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {zipSync,strToU8} from 'fflate'
import {pathToFileURL} from 'node:url'
import {stringify} from 'yaml'

export const seed='.race-cache/mvp/feed.sql'
export const title='Flamme Rouge: Cycling Race Tracker'
// Niko's text for the recipe page, 2 January 2027. TRMNL shows it as HTML and turns
// the address into a mail icon.
const pitch=[
  'Your front-row seat to the classics and cyclocross. Flamme Rouge turns your TRMNL into a race companion, with handcrafted screens for every race*.',
  '<b>The build-up is part of the race.</b><br>Screens evolve with every refresh as race day approaches. For the classics, follow the full course, the climbs and cobbled sectors in the decisive final 40 km, last year’s podium and a weather forecast for the finale. For cyclocross, get the circuit map, rider form, World Cup standings and expected mud conditions.',
  '<b>Never miss the decisive moment.</b><br>See start times in your local time zone and, for the classics, estimated arrival times at every climb and sector in the finale.',
  '<b>No spoilers unless you want them.</b><br>Scan the QR code to reveal results when you’re ready, set an automatic delay, or show everything immediately.',
  '*More races will follow in early 2027. On our radar: Paris-Nice, Tirreno-Adriatico, Tour of the Alps, Giro d’Italia, Tour Auvergne-Rhône-Alpes, Tour de Suisse, Tour de France, Tour of Austria, Deutschland Tour and Vuelta a España, including the women’s editions of the Giro, Tour de Suisse, Tour de France and Vuelta. Is your favorite missing? Reach out via the options linked below and we’ll see if we can add it.'
]
// The license asks to mention changes, and the screens round the numbers.
const credit='Weather forecasts by <a href="https://open-meteo.com">Open-Meteo</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, values rounded.'
const setup='This private recipe uses your own Cloudflare Worker. Follow the <a href="https://github.com/nikokoren/tdf/blob/main/recipe/START-HERE.md">setup guide</a> to create your Private reader key, then copy it from Flamme-Rouge-device/reader.txt. Keep it private.'
const bio=parts=>({keyname:'author_bio',field_type:'author_bio',name:'About This Plugin',
  description:parts.join('<br><br>\n'),category:'sports,calendar',email_address:'isarworks@gmail.com'})
export const about=bio([...pitch,setup,credit])
// For one Worker serving every installation. Nobody needs a key or a setup step.
export const sharedAbout=bio([...pitch,credit])
export const dir='.race-cache/device'
// TRMNL accepts name=value. The deployed feed expects a capital B in Bearer.
export const pollingHeader='authorization=Bearer {{ reader_key | strip }}'
// The visual form builder recognizes a field only at a column-zero "- keyname:".
export function fieldsYaml(fields){
  return stringify(fields.map(({keyname,field_type,name,...rest})=>({
    keyname,field_type,name,...rest
  })),{version:'1.1',indentSeq:false,lineWidth:0})
}

export function build(origin,{shared=false,today=new Date().toISOString().slice(0,10)}={}){
  if(shared&&!origin)throw Error('A shared recipe needs the address of its Worker')
  if(origin&&!/^https:\/\/[a-z\d.-]+\.workers\.dev$/.test(origin))throw Error('Use an HTTPS workers.dev origin')
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('schema.sql','utf8'))
  db.exec(readFileSync(seed,'utf8'))
  const editions=new Map()
  // Only races still to come. Stage races join the picker once they have their screens.
  const coming=db.prepare('SELECT day,races FROM agenda WHERE day>=? ORDER BY day').all(today)
    .map(a=>[a.day,JSON.parse(a.races)])
  for(const [day,races] of Object.entries(roadDays()))if(day>=today)coming.push([day,races])
  for(const [,races] of coming.sort((a,b)=>a[0]<b[0]?-1:1)){
    for(const r of races){
      if(r.stage||r.rest_day||(r.end&&r.end!==r.start))continue
      const name=r.name.replace('UCI World Cup','CX World Cup').replace('UCI World Championships','CX Worlds').replace(/ Donne$/,'')
      editions.set(r.id,name+' · '+(r.category==='women'?'Women':'Men'))
    }
  }
  const markup=artwork()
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
    options:[{'Classics':'series:worldtour'},{'CX World Cup':'series:cup'},
      {'All road':'series:road'},{'All cyclocross':'series:cx'},
      ...[...editions].map(([id,label])=>({[label]:id}))]})
  // The public recipe stops here. Without the fields below the feed shows today's
  // races and splits a shared screen by itself.
  if(!shared){
  select('priority','Shared screen',{auto:'Automatic',equal:'Equal split',women:'Prioritize women',men:'Prioritize men'},
    {description:'Category priority only applies when both categories are followed. A single race always fills the screen.'})
  select('replay','Calendar',{today:'Today and upcoming races',omloop:'Replay · Omloop Nieuwsblad 2026',
    omloop_men:'Replay · Omloop Nieuwsblad 2026, men',omloop_women:'Replay · Omloop Nieuwsblad 2026, women',
    strade:'Replay · Strade Bianche 2026'},
    {description:'Replays show a past race as if it were on right now. They use their own spoiler settings. Return to Today for live races.'})
  select('phase','Replay phase',{week:'The week before',morning:'Race morning',racing:'During the finale',
    finish:'After the finish',elapsed:'Reveal delay over'})
  fields.push({keyname:'run',name:'Replay number',field_type:'number',min:1,max:999999,default:1,
    description:'Change this number for fresh replay QR codes. It has no effect on live results.'})
  }
  const customFields=fieldsYaml(fields)
  const settings=['---','name: '+JSON.stringify(title),'strategy: polling','refresh_interval: 15',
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
