import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Liquid} from 'liquidjs'
import venues from './planning/cx-venues.json' with {type:'json'}

test('A single finished race keeps its map and QR code without the course guide',async()=>{
  const v=venues.Zonhoven
  const race={id:'cx:zonhoven:2027-01-03:women',name:'UCI World Cup Zonhoven',category:'women',discipline:'cx',classification:'CDM',
    status:'finished',view:'course',features:v.features,circuit:v.circuit,qr_url:'https://example.com/qr/x',qr_day:'2027-01-03',start_local:'13:40',
    header:{title:'Zonhoven',badge:'Round 9 of 12',context:'World Cup',facts:'',route:''}}
  const html=await new Liquid().parseAndRender(readFileSync('recipe/full.liquid','utf8'),{date:'2027-01-03',total:1,page:1,pages:1,races:[race]})
  assert.match(html,/Unlock results/)
  assert.ok(html.includes(v.circuit.line))
  assert.ok(!html.includes('COURSE GUIDE'))
  assert.ok(!html.includes('<div class="fr-starts'))
})
