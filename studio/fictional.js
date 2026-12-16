const riders=['Luca Serra','Jules Martin','Ben Vermeer','Alex Morel','Finn Keller']
const women=['Mila Vosper','Isa Marin','Nora Klein','Lena Costa','Lou Klein']
function fictional(day,r){
 if(day==='2026-12-13'&&r.name==='UCI World Cup Glasgow')r.exampleCircuit=true
 const names=r.category==='women'?women:riders
 const prior=day<'2026-07-24'&&r.name==='Tour de France'
 const podium=['Podium','1. '+names[0]+' 3:29:15','2. '+names[1]+' + 0:12','3. '+names[2]+' + 0:19']
 if(r.discipline==='cx')podium[1]='1. '+names[0]+' 0:52:15'
 if(r.discipline==='cx'&&r.classification==='CDM')podium.push('World Cup','1. '+names[3]+' 224','2. '+names[0]+' 217','3. '+names[2]+' 200')
 if(r.stage)podium.push('GC','1. '+names[prior?3:0],'2. '+names[prior?0:3]+' + 0:34','3. '+names[1]+' + 1:08',
  'Points','1. '+names[2]+' 284','Mountains','1. '+names[1]+' 97','Youth','1. '+names[4]+' 68:41:18')
 if(prior&&day==='2026-07-12'){
  podium.splice(podium.indexOf('Points'),0,'4. Finn Keller + 1:39','5. Ben Vermeer + 2:10')
  podium.splice(podium.indexOf('Mountains'),0,'2. Alex Morel 221','3. Finn Keller 185')
  podium.splice(podium.indexOf('Youth'),0,'2. Luca Serra 74','3. Finn Keller 52')
  podium.push('2. Ben Vermeer + 0:31','3. Owen Reed + 2:24')
 }
 return podium.join('\n')
}

// Retrospective example traced from the published Glasgow circuit map.
// The diagram and lap length are bundled only in fictional previews.
function exampleCircuit(r,y,h){
 const cy=y+h/2,k=Math.min((h-23)/420,.62),x=181,tx=369
 const coursePath='M444 536 L490 411 L517 338 L560 304 L598 291 L662 314 L687 296 L687 267 L730 208 L765 195 L783 241 L777 279 L793 252 L805 286 L790 310 L796 341 L767 378 L752 410 L748 434 L732 441 L736 486 L786 497 L856 555 L884 541 L852 518 L830 487 L784 476 L814 349 L815 331 L858 259 L828 255 L819 237 L835 249 L823 209 L834 157 L756 184 L709 204 L677 264 L696 270 L766 254 L762 287 L736 307 L694 329 L700 357 L732 404 L730 426 L715 445 L729 493 L737 530 L688 551 L653 558 L598 534 L510 485 L493 490 L499 505 L453 539 Z'
 const river='M445 563 Q537 559 581 444 T654 241 Q669 180 748 153'
 const measures=[['LAP LENGTH','2.8 km'],['TARGET TIME',r.category==='women'?'50 min':'60 min']]
 const vivid=s.panel==='color',bw=s.panel==='bw'
 let b=rect(18,y,764,h,'#1b1e1d')
 b+='<g transform="translate('+x+' '+cy+') scale('+k+') translate(-660 -357)">'+path(river,'none',vivid?'#438eb5':bw?white:'#bbc4c3',bw?6:23,bw?'stroke-dasharray="14 12"':'')
 b+=path(coursePath,'none',ink,8/k,'stroke-linejoin="round"')+path(coursePath,'none',yellow,4/k,'stroke-linejoin="round"')+'</g>'
 const sx=x-170*k,sy=cy+54*k
 b+=rect(sx-13,sy-10,26,20,ink)+checker(sx-11,sy-8,22,16)
 b+=rect(tx-26,cy-h*.33,1,h*.66,grey)+type(tx,cy-15,'KELVINGROVE PARK',h>180?36:30,white,387,'start','Race')
 measures.forEach(([label,val],i)=>{const xx=tx+i*183;b+=type(xx,cy+13,label,15,grey,163)+type(xx,cy+46,val,28,i?white:yellow,167)})
 return b
}
