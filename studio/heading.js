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

// Apply only to the rows displayed together. The feed keeps its original, page-independent
// fields so a new Full template can also read existing Workers.
export function displayHeading(r,scope,lineup){
  const h=raceHeading(r,scope)
  const categories=new Set(lineup.map(event=>event.category))
  const division={men:'Men',women:'Women'}[r.category]
  if(division && categories.has('men') && categories.has('women')){
    const context=[h.badge,...h.context.split(' · ')].filter(v=>v && v!==division)
    h.context=context.join(' · ').replace(' of ','/')
    h.badge=division
  }else if(lineup.length>1 && h.badge===division){
    h.context=[h.context,division].filter(Boolean).join(' · ')
    h.badge=''
  }
  if(lineup.length===1 && h.badge.startsWith('Round ')){
    h.context=h.context.replace('World Cup',h.badge.replace(' of ','/'))
    h.badge='World Cup'
  }
  h.badge=h.badge.replace(' of ','/')
  return h
}

// Scope comes from the full filtered schedule. Only combine categories after
// paging, when both visible entries really belong to the same CX meeting.
export function pageHeading(lineup,scope){
  if(lineup.length!==2)return {}
  const [a,b]=lineup
  if(a.category===b.category)return scope.categories && a.category ? {category:a.category} : {}
  if(a.discipline!=='cx'||b.discipline!=='cx'||!a.name||a.name!==b.name||
     a.classification!==b.classification||a.cup_round!==b.cup_round||a.cup_total!==b.cup_total||
     (a.venue&&b.venue&&a.venue!==b.venue))return {}
  const h=raceHeading(a,{...scope,categories:false})
  return {meeting:{title:h.title,context:[h.context.replace('Cyclocross','CX'),h.badge.replace(' of ','/')].filter(Boolean).join(' · ')}}
}

const namedCategory=title=>/\b(men|women|femmes|donne|femenina)\b/i.test(title)
export function deviceHeading(r,scope,shared){
  const h=raceHeading(r,{...scope,categories:scope.categories&&!shared.category})
  h.context=h.context.replace('Cyclocross','CX')
  if(['Women','Men'].includes(h.badge)){
    if(!namedCategory(h.title))h.context=[h.context,h.badge].filter(Boolean).join(' · ')
    h.badge=''
  }
  return h
}

export function followingLabel(later,scope){
  const r=later[0],{title}=raceHeading(r,scope)
  const category=scope.categories&&!namedCategory(title)&&r.category
  return [scope.disciplines&&r.discipline==='cx'&&'CX',title,
    later.length>1?'+'+(later.length-1):category].filter(Boolean).join(' · ')
}
