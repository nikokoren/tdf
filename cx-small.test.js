import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Liquid} from 'liquidjs'
import {sizes,smallView} from './recipe/artwork.js'
import {cxPanels} from './recipe/cx-panels.js'
import venues from './planning/cx-venues.json' with {type:'json'}

const engine=new Liquid({strictFilters:true})
const text=html=>html.replace(/<(style|script)[\s\S]*?<\/\1>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
const race=(category,start_local,more={})=>({name:'UCI World Cup Zonhoven',category,discipline:'cx',classification:'CDM',cup_round:9,cup_total:12,
  header:{title:'Zonhoven',badge:'Round 9 of 12',context:'World Cup'},start_utc:'2027-01-03T12:40:00Z',start_day:'2027-01-03',
  status:'scheduled',start_local,features:venues.Zonhoven.features,circuit:venues.Zonhoven.circuit,weather:{prior_48h_mm:5,temp_c:5,rain_pct:4,wind_kmh:10},...more})
const cup={dates:[{venue:'Benidorm',day:'2027-01-17'}],
  forms:[{category:'men',kind:'start',count:40,individual:true,riders:[{name:'VAN DER POEL Mathieu',places:[1,1]}]}],
  tables:[{category:'men',round:8,as_of:'2026-12-29',leaders:[{name:'DEL GROSSO Tibor',points:203,gap:0}]}]}
const render=(size,data)=>engine.parseAndRender(smallView(size),{date:'2027-01-03',total:0,races:[],...data})
const podium={status:'finished',view:'results',tables:{Podium:['1. VAN DER POEL Mathieu','2. NYS Thibau','3. Tibor Del Grosso'],'World Cup':['1. Tibor Del Grosso 203','2. Michael Vanthourenhout 199','3. Joran Wyseure 167']}}
const code={status:'finished',view:'course',qr_url:'https://example.com/qr/x'}

for(const size of sizes){
  test(size+' is up to date and below the TRMNL limit',()=>{
    const markup=readFileSync('recipe/'+size+'.liquid','utf8')
    assert.equal(markup,smallView(size))
    assert.ok(Buffer.byteLength(markup)<=100000)
  })
  for(const single of [false,true])for(const panel of ['weather','course','form-men','points-men','season','times'])
    test(size+' '+panel+(single?' for one category':'')+' shows one start time and one series name',async()=>{
      const html=await render(size,{cup,upcoming:{days:2,day:'2027-01-03',races:[race('women','13:40'),race('men','15:10')].slice(single?1:0)},
        cx_slide:{panel,position:1,total:5,single_category:single}})
      const t=text(html)
      assert.equal(t.match(/15:10/g).length,1)
      assert.equal(html.match(/data-fr-time="/g).length,single?1:2)
      assert.match(t,/CX WORLD CUP · R9\/12/)
      assert.doesNotMatch(t,/UCI|(?<!CX )WORLD CUP/)
      if(single)assert.doesNotMatch(t,/WOMEN|\bMEN\b/)
    })
  test(size+' keeps a hidden result hidden between the races',async()=>{
    const html=await render(size,{total:2,races:[race('women','13:40',code),race('men','15:10')]})
    assert.equal(html.match(/<img /g).length,1)
    assert.match(text(html),/WOMEN FINISHED .*MEN START 15:10/)
  })
  test(size+' never offers an old result as today’s',async()=>{
    const html=await render(size,{total:1,races:[race('men','15:10',{qr_url:'https://example.com/qr/x',qr_day:'2027-01-02'})]})
    assert.doesNotMatch(html,/<img /)
    assert.match(text(html),/15:10/)
  })
  test(size+' shows podium, standings and next round for one category',async()=>{
    const t=text(await render(size,{total:1,races:[race('men','15:10',{...podium,next_race:{name:'UCI World Cup Benidorm',day:'2027-01-17'}})]}))
    assert.match(t,/PODIUM 1 MATHIEU VAN DER POEL 2 THIBAU NYS/)
    assert.match(t,/NEXT BENIDORM SUN 17 JAN/)
    if(size==='quadrant')assert.doesNotMatch(t,/STANDINGS/)
    else assert.match(t,/STANDINGS 1 TIBOR DEL GROSSO 203/)
  })
  test(size+' handles road races and an empty calendar',async()=>{
    const road=(name,more)=>({name,category:'men',discipline:'road',status:'scheduled',start_local:'12:00',header:{title:name,badge:'Stage 7',context:'Men'},...more})
    assert.match(text(await render(size,{total:1,races:[road('Paris-Nice')]})),/STAGE 7 PARIS-NICE MEN START 12:00/)
    assert.match(text(await render(size,{total:2,races:[road('Paris-Nice'),road('Tirreno-Adriatico')]})),/2 RACES PARIS-NICE 12:00 TIRRENO-ADRIATICO 12:00/)
    const empty=text(await render(size,{}))
    assert.match(empty,/TODAY .*NO UPCOMING RACES/)
    assert.doesNotMatch(empty,/IN DAYS|ROAD/)
  })
}

for(const size of sizes)test(size+' gives every text pair a step for upright screens',()=>{
  const markup=smallView(size).split('</style>')[1]
  const pairs=markup.match(/(?:value|label)(?:--[a-z]+)? lg:(?:value|label|title)--[a-z]+(?: \S+)?/g)
  assert.ok(pairs.length>30)
  for(const pair of pairs)assert.match(pair,/ lg:portrait:/,pair)
  assert.doesNotMatch(markup,/undefined/)
  // The builder once cut value--base to value--bas; only real framework sizes may appear.
  for(const [,step] of markup.matchAll(/(?:value|label|title)--([a-z]+)/g))assert.match(step,/^(x{0,3}large|base|x{0,2}small)$/)
})

test('the full layout draws the elevation chart and fits TRMNL',()=>{
  const full=readFileSync('recipe/full.liquid','utf8')
  assert.match(full,/\.fr \.fr-plot \.fr-mini\{[^}]*height:auto;align-self:stretch\}/)
  assert.ok(Buffer.byteLength(full)<=100000)
})

for(const size of sizes)test(size+' uses the accent like the full screen',async()=>{
  const upcoming={days:2,day:'2027-01-03',races:[race('women','13:40'),race('men','15:10')]}
  const slide=panel=>render(size,{cup,upcoming,cx_slide:{panel,position:1,total:5}})
  const accented=html=>[...html.matchAll(/<(span|div) class="[^"]*fr-(?:accent|series)[^"]*">([^<]*)</g)].map(m=>m[2].trim())
  const points=accented(await slide('points-men'))
  assert.deepEqual(points,['CX WORLD CUP · R9/12','STANDINGS · MEN','1'])
  assert.deepEqual(accented(await slide('season')),['CX WORLD CUP · R9/12','NEXT ROUNDS','SUN 17 JAN'])
  assert.deepEqual(accented(await slide('form-men')),['CX WORLD CUP · R9/12','RIDER FORM · MEN','1','1'])
  const done=accented(await render(size,{total:2,races:[race('women','13:40',podium),race('men','15:10',code)]}))
  assert.deepEqual(done,['CX WORLD CUP · R9/12','PODIUM','1','2','3','FINISHED','UNLOCK'])
})

test('the last round has no empty Next rounds screen',()=>{
  const now=Date.parse('2027-01-23T12:00:00Z')
  const last=race('men','15:10',{start_utc:'2027-01-24T14:10:00Z',status:undefined})
  assert.ok(cxPanels([last],null,cup,false,now).includes('season'))
  assert.ok(!cxPanels([last],null,{...cup,dates:[]},false,now).includes('season'))
  assert.ok(!cxPanels([last],null,{...cup,dates:[]},false,now-5*86400000).includes('season'))
})

for(const size of sizes)test(size+' says what a result code is for',async()=>{
  const locked=(category,time)=>race(category,time,code)
  assert.equal(text(await render(size,{total:2,races:[locked('women','13:40'),locked('men','15:10')]})).match(/UNLOCK RESULTS/g)?.length,2)
  const single=text(await render(size,{total:1,races:[locked('men','15:10')]}))
  assert.match(single,/SCAN TO UNLOCK RESULT/)
  assert.doesNotMatch(single,/SCAN FOR RESULT/)
})
