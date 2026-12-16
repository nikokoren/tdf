import {readFileSync} from 'node:fs'

// The existing poll transmits normalized SVG coordinates. Restore metre labels
// from this edition's public route only. Never bundle results or progress.
export function artwork(db){
  const routes={}
  for(const {day,races} of db.prepare('SELECT day,races FROM agenda ORDER BY day').all()){
    for(const r of JSON.parse(races)){
      if(!r.elevation_m?.length||!r.distance_km)continue
      const key=[day,r.name,r.category,r.distance_km].join('/')
      const entry=routes[key]=[Math.min(...r.elevation_m)]
      if(r.climbs||r.cobbles){
        const sectors=r.cobbles?.map(c=>[c.number,c.name,c.km,c.metres,c.window_local,c.window_utc])
        // Retain full sample precision for the replay courses.
        const detailed=sectors||(r.name==='Tour de France'&&['19','20'].includes(r.stage))
        entry.push(r.climbs,sectors,detailed?r.elevation_m:null)
      }
    }
  }
  const read=file=>readFileSync(file,'utf8')
  const font=name=>readFileSync('recipe/'+name+'.woff2').toString('base64')
  const resources={
    ART:read('studio/race-art.js'),LICENSE:read('studio/Barlow-OFL.txt'),
    BARLOW:font('barlow'),DISPLAY:font('display'),
    ROUTES:JSON.stringify(routes).replaceAll('<','\\u003c')
  }
  return read('recipe/full.liquid').replace(/%%([A-Z]+)%%/g,(_,name)=>resources[name])
}
