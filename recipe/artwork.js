import {readFileSync} from 'node:fs'
import {course,keySectors,cobbleSummary} from '../studio/race-art.js'

// Compile the review board's SVG at build time. The display renderer may
// capture the very first frame or skip inline scripts altogether.
const colors={
  '#090b0b':'black','#e5eae7':'var(--paper)','#ffda00':'var(--accent)',
  '#f3f5ef':'white','#d83222':'var(--flag)','#1b6593':'var(--start)',
  '#17884d':'var(--sprint)','#46504e':'black','#d2a900':'var(--hatch)'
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
      .replace(' fill="black"',''))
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
    return '<div><small>'+label+'</small><b>'+ +(r.distance_km-c.km).toFixed(1)+' km to go</b>'+
      (window?'<div class="fr-est">Est. '+window+'</div>':'')+'</div>'
  }).join('')
}

export function artwork(db){
  const profiles=[],notes=[],facts=[]
  for(const {day,races} of db.prepare('SELECT day,races FROM agenda ORDER BY day').all()){
    for(const r of JSON.parse(races)){
      if(!r.elevation_m?.length||!r.distance_km)continue
      const roubaix=r.name==='Paris-Roubaix'&&r.cobbles?.length
      const tour=r.name==='Tour de France'&&['19','20'].includes(r.stage)
      if(!roubaix&&!tour)continue
      const key=[day,r.name,r.category,r.distance_km+' km'].join('/')
      const when="{% when '"+key+"' %}"
      profiles.push(when+profile(day,r))
      if(roubaix){
        notes.push(when+cobbleNotes(r))
        const summary=cobbleSummary(r)
        facts.push(when+'{% assign sectors = '+summary.sectors+' %}{% assign pave = "'+summary.km+'" %}')
      }
    }
  }
  const read=file=>readFileSync(file,'utf8')
  const font=name=>readFileSync('recipe/'+name+'.woff2').toString('base64')
  const resources={
    PROFILES:profiles.join(''),NOTES:notes.join(''),FACTS:facts.join(''),
    LICENSE:read('studio/Barlow-OFL.txt'),BARLOW:font('barlow'),DISPLAY:font('display')
  }
  return read('recipe/full.liquid').replace(/%%([A-Z]+)%%/g,(_,name)=>resources[name])
}
