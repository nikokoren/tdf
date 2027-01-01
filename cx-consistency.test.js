import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Liquid} from 'liquidjs'
import venues from './planning/cx-venues.json' with {type:'json'}

const template=readFileSync('recipe/full.liquid','utf8')
const text=html=>html.replace(/<(style|script)[\s\S]*?<\/\1>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
const race=(category,start_local)=>({name:'UCI World Cup Zonhoven',category,discipline:'cx',classification:'CDM',cup_round:9,cup_total:12,
  status:'scheduled',start_local,features:venues.Zonhoven.features,circuit:venues.Zonhoven.circuit,weather:{prior_48h_mm:5,temp_c:5,rain_pct:4,wind_kmh:10}})
const cup={dates:[{venue:'Benidorm',day:'2027-01-17'}],
  forms:[{category:'men',kind:'start',count:40,individual:true,riders:[{name:'VAN DER POEL Mathieu',places:[1,1]}]}],
  tables:[{category:'men',round:8,as_of:'2026-12-29',leaders:[{name:'DEL GROSSO Tibor',points:203,gap:0},{name:'Michael Vanthourenhout',points:199,gap:4}]}]}
const render=(panel,single)=>new Liquid().parseAndRender(template,{date:'2027-01-01',races:[],cup,
  upcoming:{days:2,day:'2027-01-03',races:[race('women','13:40'),race('men','15:10')].slice(single?1:0)},cx_slide:{panel,position:1,total:5,single_category:single}})

for(const single of [false,true])for(const panel of ['weather','course','form-men','points-men','season'])
  test('CX '+panel+(single?' for one category':'')+' has one start line and one series name',async()=>{
    const html=await render(panel,single), t=text(html)
    assert.equal(html.match(/class="fr-starts /g)?.length,1)
    assert.equal(t.match(/15:10/g).length,1)
    assert.doesNotMatch(t,/VENUE START|UCI|ROUND 9/)
    assert.doesNotMatch(t,/(?<!CX )WORLD CUP/)
  })

test('rider names are capitals with the first name first',async()=>{
  assert.match(text(await render('form-men')),/MATHIEU VAN DER POEL/)
  const t=text(await render('points-men'))
  assert.match(t,/TIBOR DEL GROSSO/)
  assert.match(t,/MICHAEL VANTHOURENHOUT/)
})
