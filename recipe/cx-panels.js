// Pick a single venue only. Other lineups keep their regular race paging.
export function cxPanels(field,shared,cup,raceDay,now=Date.now()){
  const first=field[0]
  if(!first?.features?.length||!['CM','CDM'].includes(first.classification)||(field.length>1&&!shared?.meeting)||
     field.some(r=>r.qr_url||r.view==='results'||['cancelled','finished'].includes(r.status)))return
  const hours=r=>(Date.parse(r.start_utc)-now)/3600000
  const weather=field.every(r=>r.weather&&r.start_local&&hours(r)<=72&&hours(r)>=-2)
  const schedule=weather?'weather':'times'
  if(raceDay){
    if(field.some(r=>['start_passed','awaiting'].includes(r.status)))return ['course',schedule]
    return [schedule,'course',...(cup?.forms?.length?cup.forms.flatMap(f=>[schedule,'form-'+f.category]):[schedule])]
  }
  if(first.classification==='CM')return [schedule,'course']
  const close=field.some(r=>hours(r)>0&&hours(r)<=72)
  const panels=close?[schedule,'course'] : ['season','course','times']
  if(close){
    for(const f of cup?.forms||[])panels.push('form-'+f.category)
    panels.push(schedule,'season')
  }
  for(const t of cup?.tables||[])panels.push('points-'+t.category)
  return panels
}
