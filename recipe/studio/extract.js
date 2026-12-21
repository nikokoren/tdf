// Capture editable primitives in a common 800-unit design space. The only active
// source is the recipe's own local-time script. No screenshots or private feeds.
async ([classes,html])=>{
 const box=document.querySelector('.view')
 box.parentElement.className='screen screen--no-bleed screen--'+classes
 box.innerHTML=html
 for(const script of box.querySelectorAll('script')){
   const run=document.createElement('script')
   run.textContent=script.textContent
   script.replaceWith(run)
 }
 await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode()))
 await document.fonts.ready
 const bounds=box.parentElement.getBoundingClientRect(), k=800/bounds.width
 // X uses an additional framework transform. DOM geometry already includes it.
 const css=800/box.parentElement.offsetWidth
 const x=v=>(v-bounds.left)*k, y=v=>(v-bounds.top)*k
 const context=document.createElement('canvas').getContext('2d')
 const cards=[...box.querySelectorAll('.fr-card')], out=[], counts={}
 const rect=r=>({x:x(r.left),y:y(r.top),w:r.width*k,h:r.height*k})
 const labels={ribbon:'Topic',tabs:'Topic strip',pos:'Finish position',track:'Season progress',number:'Stage tag',base:'Footer',times:'Schedule',meet:'Meeting',tag:'Badge',title:'Headline',sub:'Context',stats:'Race fact',clock:'Start time',status:'Status',profile:'Course label',strip:'Day & race count',banner:'Heading',place:'Rank',rank:'Rider',gap:'Gap',qr:'Reveal',hidden:'Protected label',notes:'Sector',axis:'Distance',scale:'Distance',est:'Estimate',waypoints:'Climb',route:'Route',facts:'Course facts',venue:'Venue',person:'Leader',count:'Countdown',nextstage:'Next stage',next:'Next race',tall:'Jersey leader',prizes:'Classification',panel:'Details',riders:'Standings',up:'Upcoming',rounds:'Round'}
 function add(el,obj){
   const card=el.closest('.fr-card'), n=cards.length>1&&card?cards.indexOf(card)+1:0
   const section=el.closest('.fr-fixed,.fr-meet')?'Header':el.closest('.fr-tabs')?'Topic':el.closest('.fr-base')?'Footer':el.closest('.fr-loop')?'Circuit':el.closest('.fr-focus')?'Preview':el.closest('.fr-strip,.fr-divider')?'Day strip':el.closest('.fr-head')?'Header':el.closest('.fr-qr')?'Reveal':el.closest('.fr-foot')?'Footer':el.closest('.fr-nextstage,.fr-next')?'Next up':el.closest('.fr-results')?'Results':el.closest('.fr-main')?'Course':el.closest('.fr-up')?'Countdown':'Frame'
   const block=(n?'Race '+n+' · ':'')+section
   let role
   for(let p=el;p&&p!==box&&!role;p=p.parentElement){
     role=[...p.classList].map(c=>c.slice(3)).find(c=>Object.hasOwn(labels,c))
   }
   const name=obj.name||labels[role]||section
   const base=block+'/'+name
   const id=base+'/'+(counts[base]=(counts[base]||0)+1)
   out.push({id,block,name,...obj})
 }
 function text(node,el,cs){
   const range=document.createRange()
   const arrow=node===el
   if(arrow)range.selectNodeContents(el)
   else range.selectNode(node)
   const txt=node.textContent.trim().replace(/\s+/g,' ')
   if(!txt)return
   const full=range.getBoundingClientRect()
   if(!full.width||!full.height)return
   const ps=parseFloat(cs.fontSize),font=cs.fontFamily.split(',')[0].replaceAll('"','')
   context.font='800 '+ps+'px '+font
   const met=context.measureText('Hg')
   // Preserve wrapped lines and the inline route arrow as one movable text object.
   let content=txt
   if(full.height*k>ps*css*1.65){
     const rows=[]
     const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
     let t=node.nodeType===3?node:walker.nextNode(),prev
     while(t){
       for(let j=0;j<t.length;j++){
         range.setStart(t,j);range.setEnd(t,j+1)
         const b=range.getBoundingClientRect()
         if(!b.width)continue
         if(!rows.length||Math.abs(b.y-prev)*k>ps*css*.6){prev=b.y;rows.push('')}
         rows[rows.length-1]+=t.data[j]
       }
       t=walker.nextNode()
     }
     if(rows.length)content=rows.map(s=>s.trim()).join('\n')
   }
   const a=el.closest('.fr-clock,.fr-gap')?'end':el.closest('.fr-tag,.fr-qr,.fr-waypoints')?'middle':'start'
   const name=el.matches('small')&&el.closest('.fr-clock')?'Clock label':el.closest('.fr-stats')?(el.matches('small')?'Fact label':'Fact value'):null
   add(el,{...rect(full),...(name?{name}:{}),kind:'text',text:content,color:cs.color,font,size:ps*css,align:a,
     base:met.fontBoundingBoxAscent*css,leading:(parseFloat(cs.lineHeight)||ps*1.1)*css,tracking:(parseFloat(cs.letterSpacing)||0)*css})
 }
 function vector(el,cs,b){
   const clone=el.cloneNode(true)
   for(const t of clone.querySelectorAll('text'))t.remove()
   const elements=el.querySelectorAll('*:not(text)')
   const copies=clone.querySelectorAll('*')
   for(let i=0;i<elements.length;i++){
     const shape=elements[i],s=getComputedStyle(shape),copy=copies[i]
     for(const key of ['stroke','fill','stroke-width','stroke-dasharray']){
       if(key.startsWith('stroke-')&&s.stroke==='none')continue
       copy.setAttribute(key,s.getPropertyValue(key))
     }
   }
   clone.removeAttribute('class')
   clone.setAttribute('width','100%');clone.setAttribute('height','100%')
   clone.setAttribute('opacity',cs.opacity)
   add(el,{...b,kind:'art',name:el.closest('.fr-mask')?'Lock artwork':'Course graphic',svg:new XMLSerializer().serializeToString(clone)})
   for(const t of el.querySelectorAll('text')){
     const style=getComputedStyle(t),m=t.getScreenCTM(),rot=m.a===0||Math.abs(m.b)>Math.abs(m.a)
     const kx=Math.hypot(m.a,m.b)*k,ky=Math.hypot(m.c,m.d)*k
     const bb=t.getBoundingClientRect(),p=t.getStartPositionOfChar(0).matrixTransform(m)
     add(t,{...rect(bb),kind:'text',text:t.textContent.replace(/\s+/g,' '),size:parseFloat(style.fontSize)*ky,
       font:style.fontFamily.split(',')[0],color:style.fill,align:style.textAnchor,base:(rot?p.x-bb.left:p.y-bb.top)*k,
       angle:rot?-90:0,fit:true,ratio:kx/ky})
   }
 }
 function walk(el){
   const cs=getComputedStyle(el),b=rect(el.getBoundingClientRect())
   if(cs.display==='none'||cs.visibility==='hidden')return
   if(el.localName==='svg'){vector(el,cs,b);return}
   if(el.localName==='img'){add(el,{...b,kind:'art',name:'QR code',src:el.src});return}
   if(b.w&&b.h&&cs.backgroundColor!=='rgba(0, 0, 0, 0)'&&!el.matches('.fr-page')){
     add(el,{...b,kind:'rect',...(el.matches('.fr-dots i')?{radius:b.h/2}:{}),color:cs.backgroundColor,name:el.matches('.fr-tag')?'Badge fill':el.matches('.fr-active')?'Active indicator':'Panel'})
   }
   for(const side of ['Left','Top','Right','Bottom']){
     const v=parseFloat(cs['border'+side+'Width'])*css
     if(!v)continue
     const line={...b}
     if(side==='Right')line.x+=b.w-v
     if(side==='Bottom')line.y+=b.h-v
     if(side==='Left'||side==='Right')line.w=v
     else line.h=v
     add(el,{...line,kind:'rect',name:'Rule',color:cs['border'+side+'Color']})
   }
   if(el.matches('.fr-divider,.fr-dots')){
     const start=el.firstElementChild,end=el.lastElementChild
     const c=cs.getPropertyValue('--muted')
     const left=start?x(start.getBoundingClientRect().left)-6:b.x+b.w
     const right=end?x(end.getBoundingClientRect().right)+6:b.x+b.w
     for(const [a,w] of [[b.x,left-b.x],[right,b.x+b.w-right]])if(w>0)add(el,{kind:'rect',name:'Rule',x:a,y:b.y+b.h/2,w,h:css,color:c})
   }
   if(el.querySelector(':scope > i')&&el.textContent.includes('→')){text(el,el,cs);return}
   for(const node of el.childNodes){
     if(node.nodeType===1)walk(node)
     else if(node.nodeType===3)text(node,el,cs)
   }
 }
 walk(box.querySelector('.fr-page'))
 return {height:Math.round(bounds.height*k),items:out}
}
