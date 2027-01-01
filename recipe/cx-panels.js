// Pick a single venue only. Other lineups keep their regular race paging.
export function cxPanels(field,shared,cup,raceDay,now=Date.now()){
  const first=field[0]
  if(!first?.features?.length||!['CM','CDM'].includes(first.classification)||(field.length>1&&!shared?.meeting)||
     field.some(r=>r.qr_url||r.view==='results'||['cancelled','finished'].includes(r.status)))return
  const hours=r=>(Date.parse(r.start_utc)-now)/3600000
  const weather=field.every(r=>r.status!=='awaiting'&&r.weather&&r.start_local&&hours(r)<=72&&hours(r)>=-2)
  const schedule=weather?'weather':'times'
  const circuit=first.circuit?.line?['course']:[]
  if(raceDay){
    if(field.some(r=>['start_passed','awaiting'].includes(r.status)))return [...circuit,schedule]
    const panels=[schedule,...circuit]
    for(const f of cup?.forms||[]){
      if(panels.at(-1)!==schedule)panels.push(schedule)
      panels.push('form-'+f.category)
    }
    if(circuit.length&&!cup?.forms?.length)panels.push(schedule)
    return panels
  }
  if(first.classification==='CM')return [schedule,...circuit]
  const close=field.some(r=>hours(r)>0&&hours(r)<=72)
  // The last round has nothing left to list, so skip the empty Next rounds screen.
  const later=cup?.dates?.length>0
  const panels=close||!later?[schedule,...circuit] : ['season',...circuit,'times']
  if(close){
    for(const f of cup?.forms||[])panels.push('form-'+f.category)
    if(panels.at(-1)!==schedule&&(later||cup?.tables?.length))panels.push(schedule)
    if(later)panels.push('season')
  }
  for(const t of cup?.tables||[])panels.push('points-'+t.category)
  return panels
}
