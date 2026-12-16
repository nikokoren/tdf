// Decide from the whole subscription, before paging or applying result permissions.
export function headingScope(events){
  const count=key=>new Set(events.map(e=>e[key]).filter(Boolean)).size
  return {categories:count('category')>1,disciplines:count('discipline')>1}
}

export function raceHeading(r,scope){
  const cx=r.discipline==='cx'
  const division=scope.categories?({men:'Men',women:'Women'}[r.category]||''):''
  const round=cx && r.cup_round
  const badge=r.rest_day?'Rest day':r.stage==='p'?'Prologue':r.stage?'Stage '+r.stage:
    round?'Round '+round+(r.cup_total?' of '+r.cup_total:''):division
  let title=r.name||''
  const context=[]
  if(cx){
    title=title.replace(/^(UCI World Cup |CX )/i,'')
    const level={CDM:'World Cup',CM:'World Championships',C1:'Class 1',C2:'Class 2'}[r.classification]
    if(scope.disciplines)context.push('Cyclocross')
    if(level&&!title.toLowerCase().includes(level.toLowerCase()))context.push(level)
  }
  // An official event name such as Tour de France Femmes stays intact.
  if(division && badge!==division && !/\b(men|women|femmes|donne|femenina)\b/i.test(title))context.push(division)
  const route=r.rest_day?'':r.route?.replace(/ [–-] /,' → ')||[r.departure,r.arrival].filter(Boolean).join(' → ')
  const sectors=new Set((r.cobbles||[]).map(c=>c.number).filter(v=>v!=null)).size
  const terrain=({mountains:'Mountain',hills:'Hilly',flat:'Flat'}[r.terrain]||r.terrain)
  const facts=r.rest_day?'':[r.distance_km&&r.distance_km+' km',sectors?sectors+' sectors':
    terrain&&terrain.toLowerCase()!==badge.toLowerCase()?terrain:''].filter(Boolean).join(' · ')
  return {badge,title,context:context.join(' · '),route,facts}
}
