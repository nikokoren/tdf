import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {routeDetail,course,keySectors,cobbleSummary,lockTexture,lockIcon} from '../studio/race-art.js'

// Compile the review board's SVG at build time. The display renderer may
// capture the very first frame or skip inline scripts altogether.
const colors={
  '#090b0b':'black','#e5eae7':'var(--paper)','#ffda00':'var(--accent)',
  '#f3f5ef':'white','#d83222':'var(--flag)','#1b6593':'var(--start)',
  '#17884d':'var(--sprint)','#46504e':'black','#d2a900':'var(--hatch)'
}
// Share repeated SVG presentation attributes across the embedded courses.
// The Full tab has a 100 KB cap. Keep geometry, text and label lengths intact.
const svgStyles={
  'text-anchor:middle':'m','text-anchor:end':'e','font-family:Race,"FR Narrow","Inter Variable",Arial,sans-serif':'r',
  'fill:white':'w','fill:var(--accent)':'a','fill:none':'n','stroke:black':'k',
  'stroke-dasharray:2 3':'d','font-size:12px':'s','font-size:14px':'b','font-size:16px':'l'
}
function compactTag(tag){
  const classes=[]
  const result=tag.replace(/ (text-anchor|fill|stroke|stroke-dasharray|font-size|class)="([^"]+)"/g,(attr,name,value)=>{
    const style=name==='class'&&value==='fr-condensed'?'r':
      svgStyles[name+':'+value+(name==='font-size'?'px':'')]
    if(!style)return attr
    classes.push(style)
    return ''
  })
  return classes.length?result.replace(/^<\w+/,start=>start+' class="'+classes.join(' ')+'"'):result
}
function profile(day,r){
  const svg=course(r,{date:day,panel:'color'})
  // Shorten repeated attributes and round only SVG geometry (never labels).
  return svg.replace('fill="#ffda00" stroke=',r.cobbles?'fill="var(--pave)" stroke=':'fill="var(--ground)" stroke=')
    .replace(/<svg [^>]+>/,'<svg class="fr-profile" viewBox="18 6 764 274" preserveAspectRatio="none">')
    .replace(/<[^>]+>/g,tag=>tag
      .replace(/(d|x|y|width|height|transform)="([^"]*)"/g,a=>a.replace(/\d+\.\d{2,}/g,v=>String(+Number(v).toFixed(1))))
      .replace(/#[0-9a-f]{6}/g,c=>colors[c]||c)
      .replace(' font-family="Barlow,Arial,sans-serif"','')
      .replace(' font-family="Race,Arial,sans-serif"',' class="fr-condensed"')
      .replace(' text-anchor="start"','').replace(' letter-spacing="0"','')
      .replace(' stroke="none" stroke-width="1"','')
      .replace(' fill="black"','')
      .replace(' stroke-width="1"','')
      .replace(/^<text x="0" y="0"/,'<text'))
    // The long elevation trace retains sub-pixel geometry in the studio.
    .replace(/d="M30 221L[^"]+"/g,d=>d.replace(/\d+\.\d+/g,n=>String(Math.round(n))))
    .replace(/<(?:text|path|rect|circle) [^>]+>/g,compactTag)
    // Keep room for the responsive markup under TRMNL's byte cap. Adjacent
    // sector bars of the same colour can share one path without moving a bar.
    .replace(/(?:<rect class="[aw]" x="[\d.]+" y="224" width="[\d.]+" height="\d+"\/>)+/g,bars=>{
      let color='',path=''
      for(const [,fill,x,width,height] of bars.matchAll(/class="(.)" x="([^"]+)" y="224" width="([^"]+)" height="([^"]+)"/g)){
        if(color!==fill)path+=(color?'"/>':'')+'<path class="'+fill+'" d="'
        color=fill
        path+='M'+x+' 224h'+width+'v'+height+'H'+x+'Z'
      }
      return path+'"/>'
    })
    .replaceAll('{','&#123;')
}
function cobbleNotes(r){
  const featured=keySectors(r)
  return [featured[0],featured.at(-1),r.cobbles.at(-1)].map((c,i)=>{
    const label=['First cobbles',c.name,'Last cobbles'][i].toUpperCase()
      .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('{','&#123;')
    const window=c.window_local?.map((t,j)=>{
      const utc=c.window_utc?.[j]
      if(!/^\d{2}:\d{2}$/.test(t))return ''
      return /^[0-9T:+.Z-]+$/.test(utc)?'<span data-fr-time="'+utc+'">'+t+'</span>':t
    }).join('–')
    return '<div><small class="label lg:label--large">'+label+'</small><b class="title lg:title--large">'+ +(r.distance_km-c.km).toFixed(1)+' km to go</b>'+
      (window?'<div class="fr-est description description--large lg:value--small">Est. '+window+'</div>':'')+'</div>'
  }).join('')
}

const read=file=>readFileSync(file,'utf8')
const font=name=>readFileSync('recipe/'+name+'.woff2').toString('base64')
const license=()=>read('studio/Barlow-OFL.txt').replace(/[ \t]+$/gm,'')
const squeeze=markup=>markup.replace(/^[ \t]+/gm,'').replace(/\n{2,}/g,'\n')
  .replace(/({[%{]) +| +([%}]})/g,'$1$2')

// Split a ranked line without requiring a new feed format. Names can have spaces.
const rank=`{% assign who = line | replace: '+ ', '+' | remove: ' PTS' | split: ' ' | slice: 1, 50 | join: ' ' %}
{% assign gap = who | split: ' ' | last %}
{% assign numeric = gap | plus: 0 %}
{% if gap contains ':' or gap contains '+' or gap == 's.t.' or numeric > 0 %}
{% assign n = who.size | minus: gap.size | minus: 1 %}{% assign who = who | slice: 0,n %}
{% else %}{% assign gap = '' %}{% endif %}
`
// Sources mix 'SURNAME First' and 'First Last'. Always show the first name first.
const name=`{% assign family = '' %}{% assign given = '' %}{% assign words = who | split: ' ' %}
{% for w in words %}{% assign caps = w | upcase %}{% if given == '' and w == caps %}{% assign family = family | append: ' ' | append: w %}{% else %}{% assign given = given | append: ' ' | append: w %}{% endif %}{% endfor %}
{% if given != '' and family.size > 3 %}{% assign who = given | append: family | strip %}{% if who.size > 24 %}{% assign who = given | strip | split: ' ' | first | append: family %}{% endif %}{% endif %}`

// The file shipped in Git is reproducible with just the public review data.
// The private setup kit can also build from its own D1 calendar snapshot.
export function artwork(db){
  const profiles=[],notes=[],facts=[],annotated=[]
  const agenda=db
    ? db.prepare('SELECT day,races FROM agenda ORDER BY day').all().map(row=>[row.day,JSON.parse(row.races)])
    : Object.entries(JSON.parse(readFileSync('studio/review-schedule.json','utf8')))
  for(const [day,races] of agenda){
    for(const r of races){
      if(!r.elevation_m?.length||!r.distance_km)continue
      const roubaix=r.name==='Paris-Roubaix'&&r.cobbles?.length
      if(!roubaix&&!r.climbs?.length)continue
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!['men','women'].includes(r.category))continue
      const key=[day,r.name.toLowerCase(),r.category,r.stage||''].join('/')
      const when="{% when '"+key+"' %}"
      // The on-device chart handles every route. Spend the optional SVG
      // budget on the most annotated, complete 101-sample courses first.
      if(!roubaix){
        if(r.elevation_m.length===101)annotated.push({day,r,when,score:routeDetail(r,day)})
        continue
      }
      profiles.push(when+profile(day,r))
      if(roubaix){
        notes.push(when+cobbleNotes(r))
        const summary=cobbleSummary(r)
        facts.push(when+'{% assign sectors = '+summary.sectors+' %}{% assign pave = "'+summary.km+'" %}')
      }
    }
  }
  const resources={
    NAME:name,
    CIRCUIT:read('recipe/circuit.liquid'),CARDMAP:read('recipe/circuit-card.liquid'),
    RIDER:rank+name+'<span class="fr-clip grow basis--0">{{ who | upcase | escape }}</span><span class="fr-gap flex-none description description--large lg:value--small">{{ gap | escape }}</span>',
    PERSON:rank+name+'<span class="fr-clip grow basis--0">{{ who | upcase | escape }}</span><b class="flex-none description description--large lg:value--small">{% if gap.size == 0 and forloop.first %}Leader{% else %}{{ gap | escape }}{% endif %}</b>',
    SVGSTYLE:Object.entries(svgStyles).map(([rule,c])=>'.fr-profile .'+c+'{'+rule+'}').join(''),
    TEXTURE:lockTexture(),LOCK:lockIcon(),
    PROFILES:profiles.join(''),NOTES:notes.join(''),FACTS:facts.join(''),
    LICENSE:license(),BARLOW:font('barlow'),DISPLAY:font('display'),DISPLAYEXT:font('display-ext')
  }
  const render=()=>squeeze(read('recipe/layout.template').replace('%%CX%%',read('recipe/rotation.liquid')).replace(/%%([A-Z]+)%%/g,(_,name)=>{
    if(!Object.hasOwn(resources,name))throw Error('Missing layout resource '+name)
    return resources[name]
  }))
  let markup=render()
  for(const {day,r,when} of annotated.filter(a=>a.score>3).sort((a,b)=>b.score-a.score)){
    const drawing=when+profile(day,r)
    resources.PROFILES=profiles.join('')+drawing
    const candidate=render()
    if(Buffer.byteLength(candidate)>100000)continue
    profiles.push(drawing)
    markup=candidate
  }
  if(Buffer.byteLength(markup)>100000)throw Error('Full layout exceeds TRMNL size limit '+Buffer.byteLength(markup))
  return markup
}

// Quarter, wide half and tall half share one template, and take their fonts,
// colours and time conversion from the full layout.
export const sizes=['quadrant','half_horizontal','half_vertical']
const fill=(markup,resources)=>markup.replace(/%%([A-Z]+)%%/g,(_,key)=>{
  if(!Object.hasOwn(resources,key))throw Error('Missing small layout resource '+key)
  return resources[key]
})
// An X held upright is about as wide as an OG on its side, so it takes the OG's
// step. An upright OG is narrower still and goes one further down. Markup that
// names its own portrait step right after the pair keeps it.
const narrower={xsmall:'xxsmall',small:'xsmall',base:'small',large:'base',xlarge:'base',xxlarge:'large',xxxlarge:'xlarge'}
const portrait=markup=>markup
  .replace(/\bvalue--([a-z]+) lg:value--[a-z]+\b(?! lg:portrait:)/g,(pair,step)=>pair+' lg:portrait:value--'+step+' portrait:value--'+narrower[step])
  .replace(/\blabel label--large lg:title--large(?! lg:portrait:)/g,'$& lg:portrait:label--large portrait:label--base')
  .replace(/\blabel lg:label--xlarge(?! lg:portrait:)/g,'$& lg:portrait:label--large')
export function smallView(size){
  if(!sizes.includes(size))throw Error('Unknown view '+size)
  const full=read('recipe/layout.template')
  const style=full.match(/<style>([\s\S]*?)<\/style>/)[1]
  const script=full.match(/<script>[\s\S]*?<\/script>/)[0]
  const stat=(label,value)=>'<div class="fr-row3 flex flex--row flex--between flex--center-y"><span class="fr-sub label lg:label--xlarge">'+label+
    '</span><span class="value value--xsmall lg:value--base">'+value+'</span></div>'
  const markup=squeeze('{% comment %}Flamme Rouge · '+size+' · Ready to paste into TRMNL. Generated by node recipe/artwork.js.{% endcomment %}\n'+
    '<style>'+fill(style,{LICENSE:license(),BARLOW:font('barlow'),DISPLAY:font('display'),DISPLAYEXT:font('display-ext'),SVGSTYLE:''})+
    read('recipe/small.css')+'</style>\n{% assign size = "'+size+'" %}\n'+
    portrait(fill(read('recipe/small.template'),{NAME:name,RANK:rank,
      STATS:stat('TEMPERATURE','{{ w.temp_c | round }}°C')+stat('RAIN AT START','{{ w.rain_pct | round }}%')+stat('WIND','{{ w.wind_kmh | round }} km/h')}))+
    script+'\n')
  if(Buffer.byteLength(markup)>100000)throw Error(size+' exceeds TRMNL size limit')
  return markup
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  writeFileSync('recipe/full.liquid',artwork())
  for(const size of sizes)writeFileSync('recipe/'+size+'.liquid',smallView(size))
}
