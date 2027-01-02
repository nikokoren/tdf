// Test dates are a fixed allowlist. Live date and race selection stay independent.
const tests = new Map([
  ['omloop', ['2026-02-28','Omloop Nieuwsblad']],
  ['omloop_men', ['2026-02-28','Omloop Nieuwsblad','men']],
  ['omloop_women', ['2026-02-28','Omloop Nieuwsblad','women']],
  ['strade', ['2026-03-07','Strade Bianche']],
  // Stage races are not in the calendar yet. Their replays stay for the tests.
  ['tour19', ['2026-07-24','Tour de France','men']],
  ['tour20', ['2026-07-25','Tour de France','men']],
  ['roubaix', ['2026-04-12','Paris-Roubaix','men']],
  ['roubaix_pair', ['2026-04-12','Paris-Roubaix']]
])

export function preferences(params) {
  const choice=params.get('replay') || 'today'
  const test=tests.get(choice)
  if(choice!=='today'&&!test)return false
  if(params.get('device')==='1'){
    params.set('layout','auto')
    if(!['live','timed','hidden'].includes(params.get('mode')))params.set('mode','hidden')
    if(!['3','6','12','24'].includes(params.get('hours')))params.set('hours','3')
    for(const field of ['category','discipline']){
      if(['all','',null].includes(params.get(field)))params.delete(field)
    }
    const ids=(params.get('picks')||'').split(',').map(x=>x.trim()).filter(Boolean)
    if(!ids.includes('all'))for(const id of ids)params.append('race',id)
  }
  if(!test)return null
  const phase=params.get('phase')||'morning'
  if(!['week','morning','racing','finish','elapsed'].includes(phase))return false
  for(const field of ['category','discipline','classification','race','priority'])params.delete(field)
  const [day,name,category]=test
  params.set('discipline','road')
  if(category)params.set('category',category)
  const run=params.get('run')||'1'
  if(!/^\d{1,6}$/.test(run))return false
  return {day,name,phase,run}
}

// Send only geometry needed by the small display, keeping the poll response compact.
export function forDevice(r) {
  const {cobbles,climbs,elevation_m:points,finale,classic,finale_forecast,unlocked,...card}=r
  const km=card.distance_km
  if(r.view==='results'||!points?.length||!km)return card
  const min=Math.min(...points),max=Math.max(...points)
  const x=distance=>Math.round(1000*distance/km)
  const y=height=>Math.round(88-(height-min)*76/(max-min||1))
  const track=points.map((h,i)=>Math.round(i*1000/(points.length-1))+','+y(h)).join(' ')
  const course={track,low:Math.round(min),peak:Math.round(max)}
  if(cobbles?.length){
    course.sectors=cobbles.map(c=>({x:x(c.km),width:Math.max(3,x(c.metres/1000))}))
    course.legend=cobbles.filter(c=>/Arenberg|Mons-en-Pévèle|Carrefour de l/i.test(c.name))
      .map(c=>c.name+' · '+c.km+' km').slice(0,3)
  }else if(climbs?.length){
    course.legend=[]
    course.summits=[]
    for(const climb of climbs){
      const match=climb.match(/at kilometre ([\d.]+)/)
      const distance=match?Number(match[1]):climb.includes(' - finish ')?km:null
      if(!distance||distance>km)continue
      course.summits.push({x:x(distance),y:y(points[Math.round(distance/km*(points.length-1))])})
      const gradient=climb.match(/(\d+(?:\.\d+)?) kilometres? at ([\d.]+)%/)
      course.legend.push(climb.split(' - ')[0]+(gradient?' · '+gradient[1]+' km / '+gradient[2]+'%':''))
    }
  }
  card.course=course
  return card
}
