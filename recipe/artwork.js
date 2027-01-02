import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {lockTexture,lockIcon} from '../studio/race-art.js'

const read=file=>readFileSync(file,'utf8')
const font=name=>readFileSync('recipe/'+name+'.woff2').toString('base64')
// The whole license travels in the name table of barlow.woff2, where OFL allows it.
const license=()=>read('studio/Barlow-OFL.txt').split('\n')[0]+'\nSIL Open Font License 1.1, full text inside the first font below and at https://openfontlicense.org'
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

const fill=(markup,resources)=>markup.replace(/%%([A-Z]+)%%/g,(_,key)=>{
  if(!Object.hasOwn(resources,key))throw Error('Missing layout resource '+key)
  return resources[key]
})
const classic=file=>read(file).replaceAll('%%FINALE%%',read('recipe/finale.liquid').trim())
// The two big times above the graph, and the top three, in the steps each small view uses.
const steps={quadrant:['value value--base lg:value--large lg:portrait:value--large portrait:value--base','value value--small lg:value--base lg:portrait:value--base portrait:value--xsmall'],
  half_horizontal:['value value--large lg:value--xxlarge lg:portrait:value--xxlarge portrait:value--large','value value--base lg:value--large lg:portrait:value--large portrait:value--base'],
  half_vertical:['value value--xlarge lg:value--xxlarge lg:portrait:value--xlarge portrait:value--large','value value--small lg:value--base lg:portrait:value--base portrait:value--xsmall']}
const tilde="{%if f.hero[2] == '~'%}<s>~</s>{%endif%}"
const hero=size=>'<div class="fc-h"><div><div class="fr-nar fr-sub {{lb}}">{{f.hero[0] | escape}}</div><div class="fr-nar fc-big '+
  (size==='half_vertical'?'{%if c.two%}value value--base lg:value--large lg:portrait:value--large portrait:value--base{%else%}'+steps[size][0]+'{%endif%}':steps[size][0])+
  '">'+tilde+"{{f.hero[1]}}</div></div>{%if f.hero[0] != 'FINISH' and f.hero[0] != 'START'%}<div class=\"text--right\">{%if c.two != true and f.status contains 'START '%}"+
  '<div class="fr-nar fr-sub {{lb}}">START</div><div class="fr-nar fc-big '+steps[size][1]+'">{{f.start}}</div>{%else%}<div class="fr-nar fr-sub {{lb}}">FINISH</div><div class="fr-nar fc-big '+steps[size][1]+
  '"><s>~</s>{{f.finish}}</div>{%endif%}</div>{%endif%}</div>'
const podium=size=>'<div class="grow flex flex--col flex--stretch-x flex--evenly gap--none">{%for p in rows%}<div class="fr-who flex flex--row gap--none '+
  (size==='quadrant'?'value value--small lg:value--small lg:portrait:value--small portrait:value--xsmall':'value {%if c.racing%}value--small{%else%}value--xsmall{%endif%} lg:value--base lg:portrait:value--base portrait:value--small')+
  '"><span class="fr-nar fr-no fr-accent flex-none">{{forloop.index}}</span><span class="fr-nar fr-clip grow">'+
  (size==='quadrant'?'<span class="fc-l">{{p.n | escape}}</span><span class="fc-u">{{p.s | escape}}</span>':'{{p.n | escape}}')+
  '</span><span class="fr-nar fr-sub flex-none">{{p.g}}</span></div>{%endfor%}</div>'
const time='<div class="fs-time"><div class="fr-nar fr-sub {{lb}}">{{f.hero[0] | escape}}</div><div class="fr-nar fc-big {{cls}}">'+tilde+
  "{{f.hero[1]}}</div>{%if f.finish.size > 0 and f.hero[0] != 'FINISH'%}<div class=\"fr-nar {{lb}}\"><span class=\"fr-sub\">FINISH</span> ~{{f.finish}}</div>{%endif%}</div>"
const smallClassic=size=>classic('recipe/classic-small.liquid').replace('%%BODY%%',()=>read('recipe/classic-'+size+'.liquid'))
  .replaceAll('%%HERO%%',hero(size)).replaceAll('%%PODIUM%%',podium(size)).replaceAll('%%TIME%%',time)
const shared=()=>({LICENSE:license(),BARLOW:font('barlow'),DISPLAY:font('display'),DISPLAYEXT:font('display-ext'),
  CLASSICCSS:read('recipe/classics.css'),TEXTURE:lockTexture(),LOCK:lockIcon(),NAME:name})

// Long class lists that come back many times are written once. TRMNL's limit
// counts every byte, and the sources stay readable.
function shorten(markup){
  const at=markup.indexOf('</style>')+9
  let body=markup.slice(at),names=''
  const lists=['flex flex--row flex--between','flex flex--col flex--stretch-x','flex flex--row','value value--xsmall lg:value--base',
    'value value--small lg:value--base','value value--base lg:value--large','value value--xsmall lg:value--small','description description--large']
  lists.forEach((list,i)=>{
    const name='k'+i
    body=body.replace(/class="[^"]*"/g,attr=>attr.replace(RegExp('(?<=["\\s}])'+list+'(?=["\\s{])'),'{{'+name+'}}'))
    names+="{%assign "+name+" = '"+list+"'%}"
  })
  return markup.slice(0,at)+names+'\n'+body
}

// Every course is drawn from the feed, so this file depends on nothing but the repo.
export function artwork(){
  const markup=shorten(squeeze(fill(read('recipe/layout.template').replace('%%CX%%',read('recipe/rotation.liquid'))
    .replace('%%CLASSIC%%',classic('recipe/classic.liquid')),{...shared(),
    CIRCUIT:read('recipe/circuit.liquid'),CARDMAP:read('recipe/circuit-card.liquid'),
    RIDER:rank+name+'<span class="fr-clip grow basis--0">{{ who | upcase | escape }}</span><span class="fr-gap flex-none description description--large lg:value--small">{{ gap | escape }}</span>',
    PERSON:rank+name+'<span class="fr-clip grow basis--0">{{ who | upcase | escape }}</span><b class="flex-none description description--large lg:value--small">{% if gap.size == 0 and forloop.first %}Leader{% else %}{{ gap | escape }}{% endif %}</b>'})))
  if(Buffer.byteLength(markup)>100000)throw Error('Full layout exceeds TRMNL size limit '+Buffer.byteLength(markup))
  return markup
}

// Quarter, wide half and tall half share one template, and take their fonts,
// colours and time conversion from the full layout.
export const sizes=['quadrant','half_horizontal','half_vertical']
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
    '<style>'+fill(style,shared())+
    read('recipe/small.css')+'</style>\n{% assign size = "'+size+'" %}\n'+
    portrait(fill(read('recipe/small.template').replace('%%CLASSIC%%',()=>smallClassic(size)),{NAME:name,RANK:rank,
      STATS:stat('TEMPERATURE','{{ w.temp_c | round }}°C')+stat('RAIN AT START','{{ w.rain_pct | round }}%')+stat('WIND','{{ w.wind_kmh | round }} km/h')}))+
    script+'\n')
  if(Buffer.byteLength(markup)>100000)throw Error(size+' exceeds TRMNL size limit')
  return markup
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  writeFileSync('recipe/full.liquid',artwork())
  for(const size of sizes)writeFileSync('recipe/'+size+'.liquid',smallView(size))
}
