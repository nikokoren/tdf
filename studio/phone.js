// The same phone states are used in the review, simulator and Worker.
export function phoneStyle(){
 return `
.fr-phone{box-sizing:border-box;position:relative;background:#090b0b;color:#f3f5ef;font:17px/1.35 Arial,sans-serif;padding:22px;max-width:560px;margin:auto}
.fr-phone .fr-wordmark{display:flex;gap:8px;align-items:center;font-size:.95em;text-transform:uppercase;letter-spacing:.07em;font-weight:900}
.fr-phone .fr-wordmark svg{width:3em;height:3em}
.fr-phone h1{font-size:1.75em;line-height:1.06;margin:.8em 0 .25em;letter-spacing:-.03em}
.fr-phone .fr-day{color:#bbc4c3}
.fr-phone h2{color:black;background:#ffda00;text-transform:uppercase;margin:1.1em 0 0;padding:.4em .65em;font-size:.9em}
.fr-phone .fr-row{display:flex;gap:.8em;padding:.5em .6em;border-bottom:1px solid #444;background:#1d2120}
.fr-phone b{color:#ffda00}
.fr-phone .fr-centered{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;min-height:inherit}
.fr-phone .fr-centered p{color:#bbc4c3;margin:1em 0}
.fr-phone .fr-pack{position:absolute;bottom:6%;width:82%;height:auto;left:9%;color:#ffda00}
.fr-phone button{background:#ffda00;color:#090b0b;padding:12px 20px;font:bold 16px Arial;border:0;border-radius:4px}`
}
export function phoneBody(step,logo,result){
 const brand='<div class="fr-wordmark">'+logo+'Flamme Rouge</div>'
 if(step==='loading'){
  const rider='<circle cx="9" cy="24" r="8"/><circle cx="34" cy="24" r="8"/><path d="M9 24l7-12 5 12H9l19-11 6 11M21 24l7-11-2-3h6M16 12l7-8 3 6M16 12l9 4-4 8"/><circle cx="28" cy="3" r="2" fill="currentColor"/>'
  const pack=Array.from({length:6},(_,i)=>'<g transform="translate('+i*46+' '+(i%2?7:2)+')">'+rider+'</g>').join('')
  return '<div class="fr-centered">'+brand+'<h1>Loading results…</h1><svg class="fr-pack" aria-hidden="true" viewBox="0 0 275 42" stroke="currentColor" stroke-width="1.7" fill="none">'+pack+'</svg></div>'
 }
 if(step==='error'||step==='retry')return '<div class="fr-centered">'+brand+(step==='error'?
  '<h1>This code has crossed the finish line.</h1><p>Scan the latest code on your display.</p>':
  '<h1>We lost the wheel.</h1><p>Check your connection and try again.</p><button id="retry">Try again</button>')+'</div>'
 const e=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 let body=brand+'<h1>'+e(result.name)+'</h1><div class="fr-day">'+e(result.day)+'</div>'
 const tables=result.tables
 const section=(label,rows)=>'<h2>'+label+'</h2>'+rows.map(([rank,name])=>'<div class="fr-row"><b>'+rank+'</b>'+e(name)+'</div>').join('')
 for(const key of ['Podium','GC','World Cup']){
  const rows=tables[key]?.slice(0,3)||[]
  if(!rows.length&&key==='Podium'&&result.winner)rows.push(result.winner)
  if(rows.length)body+=section(key==='GC'?'General classification':key,rows.map((line,i)=>[i+1,line.replace(/^\d+\.?\s+/,'')]))
 }
 const leaders=['Points','Mountains','Youth'].flatMap(k=>tables[k]?.length?[[k,tables[k][0].replace(/^1\.?\s+/,'')]]:[])
 if(leaders.length)body+=section('Classification leaders',leaders)
 return body
}
