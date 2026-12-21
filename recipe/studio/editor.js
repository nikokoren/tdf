'use strict'
const $=id=>document.getElementById(id)
const svg=(parent,name,attrs={})=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',name)
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v)
  parent.append(n)
  return n
}
const make=(parent,tag,text='',cls='')=>{
  const el=document.createElement(tag)
  el.textContent=text;el.className=cls;parent.append(el);return el
}
const icons={
  pointer:'M4 3l15 10-7 1-3 7Z',blocks:'M3 4h18v6H3zM3 14h18v6H3z',
  text:'M4 8V4h16v4M12 4v16M8 20h8',box:'M4 4h16v16H4z',note:'M4 5h16v15H9l-5 4zm4 4h8m-8 4h5',
  undo:'M9 5l-6 6 6 6M3 11h11a6 6 0 016 6',redo:'M15 5l6 6-6 6m6-6H10a6 6 0 00-6 6',
  grid:'M3 8h18M3 16h18M8 3v18M16 3v18',magnet:'M4 4v10a8 8 0 0016 0V4h-5v10a3 3 0 01-6 0V4zM4 8h5m6 0h5',
  eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 11-6 0 3 3 0 016 0Z',
  reset:'M4 5v6h6M4 11a8 8 0 118 9',download:'M12 3v15m-5-5 5 5 5-5M4 16v4h16v-4',
  left:'M3 5h18M3 10h10M3 15h18M3 20h12',middle:'M3 5h18M7 10h10M3 15h18M6 20h12',
  right:'M3 5h18M11 10h10M3 15h18M9 20h12',front:'M4 10V4h10v10H4zm5 7v3h11V9h-3',
  back:'M10 10h10v10H10zM7 14H4V4h10v3',copy:'M8 8h12v15H8zM5 16H3V3h13v2'
}
for(const el of document.querySelectorAll('[data-icon]')){
  svg(svg(el,'svg',{viewBox:'0 0 24 24'}),'path',{d:icons[el.dataset.icon],stroke:'currentColor',fill:'none','stroke-width':1.8,'stroke-linejoin':'round','stroke-linecap':'round'})
}
const mini={peaks:'M3 17l5-8 4 4 6-9 5 9 3-3 4 7',slope:'M3 17l6-6 3 2 5-4 4 2 5-5 4 11',lines:'M4 6h21M4 11h13M4 16h18',pave:'M4 11l4-4 4 3 6-3 6 4 5-3M5 14v4M10 14v4M14 14v4M21 14v4M25 14v4M28 14v4',cup:'M10 5h12l-2 7-4 2-4-2ZM16 14v4m-5 0h10M10 7H6l3 5h3M22 7h4l-3 5h-3',split:'M1 11h30M4 6h5m3 0h15M4 16h5m3 0h15',pin:'M1 15h30M5 6h6M5 10h18',rest:'M13 6v11m6-11v11',calendar:'M3 7h26M8 11h3m4 0h3m4 0h3M8 16h3m4 0h3'}
let storage='flamme-rouge-studio-v16'
const format='Flamme Rouge layout edits',version=2
const art=$('art'),guides=$('guides'),frame=$('frame')
const round=n=>Math.round(n*100)/100, clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
let groups,group,state,panel='color',screen,key,project={},selection=[],layers=[],nodes=new Map()
let undo=[],redo=[],mode='pointer',snap=true,grid=false,original=false,zoom=0,ratio=1,drag=null,flashTimer,editSession
const active=()=>layers.filter(item=>selection.includes(item.id))
const frameKey=(g,s,p)=>g.id+'/'+s.name+'/'+(p==='x'?'X':'OG')
const entry=(k=key)=>project[k]??={layers:{}}
const base=(id,sc=screen)=>sc.items.find(i=>i.id===id)
const data=()=>({format,version,screen:key,panel,edits:project})
function say(text){
  $('toast').hidden=false;$('toast').textContent=text
  clearTimeout(flashTimer);flashTimer=setTimeout(()=>$('toast').hidden=true,3300)
}
function dialog(title,content,button,action){
  $('modalTitle').textContent=title
  $('content').replaceChildren()
  if(typeof content==='string')$('content').textContent=content
  else $('content').append(content)
  $('ok').textContent=button;$('cancel').hidden=!action
  $('dialog').returnValue=''
  $('dialog').onclose=()=>{if($('dialog').returnValue==='ok')action?.()}
  $('dialog').showModal()
}
function save(){
  for(const [k,d] of Object.entries(project))if(!Object.keys(d.layers).length&&!d.note&&!d.comments?.length&&!d.strokes?.length)delete project[k]
  const n=Object.keys(project).length
  try{
    localStorage.setItem(storage,JSON.stringify(data()))
    $('saved').textContent=n?'Saved locally · '+n+' edited':'Saved locally'
  }catch{$('saved').textContent='Session only · Export to keep'}
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length
  for(const b of document.querySelectorAll('[data-key]'))b.classList.toggle('dirty',Object.keys(project).some(k=>k.startsWith(b.dataset.key)))
}
function snapshot(){return {json:JSON.stringify(project),group:group.id,state:state.name,panel,selection:[...selection]}}
function record(before){
  if(before.json===JSON.stringify(project))return
  undo.push(before);if(undo.length>90)undo.shift()
  redo=[];save()
}
function historyStep(from,to){
  if(!from.length)return
  const prior=from.pop()
  to.push(snapshot())
  project=JSON.parse(prior.json)
  const g=groups.find(g=>g.id===prior.group)
  navigate(g,g.states.find(s=>s.name===prior.state),prior.panel,prior.selection)
}
function navigate(g,s=g.states[0],p=panel,ids=null){
  group=g;state=s;panel=p;key=frameKey(g,s,p);screen=s[p];original=false
  $('device').value=p;$('path').textContent=g.group+'  /  '+s.name;$('title').textContent=g.title
  $('notes').value=project[key]?.note||''
  for(const el of document.querySelectorAll('.family'))el.classList.toggle('active',el.dataset.key===group.id+'/')
  $('states').replaceChildren()
  if(g.description){
    const overview=make($('states'),'button','All layouts','active')
    overview.onclick=showBoard
    make($('states'),'span',g.description)
  }else for(const st of group.states){
    const btn=make($('states'),'button',st.name,st===s?'active':'')
    btn.dataset.key=frameKey(group,st,p);btn.onclick=()=>navigate(g,st)
  }
  for(const node of [art,guides,overlay])node.setAttribute('viewBox','0 0 800 '+screen.height)
  selection=ids||[]
  paint()
  if((mode==='pointer'||mode==='blocks')&&(!ids||(ids.length&&!selection.length))){
    const header=layers.find(i=>i.name==='Headline'&&!i.hidden)
    if(header)selection=mode==='blocks'?blockIds(header):[header.id]
  }
  fit();sync();save()
}
function families(){
  $('count').textContent=groups.length
  let last
  for(const g of groups){
    if(last!==g.group)make($('families'),'div',last=g.group,'familyTitle')
    const b=make($('families'),'button','','family')
    const icon=svg(b,'svg',{viewBox:'0 0 32 22'})
    svg(icon,'rect',{x:1,y:1,width:30,height:20,rx:2,fill:'#25312d'})
    svg(icon,'path',{d:mini[g.icon],fill:'none',stroke:'#ffdf27','stroke-width':1.6})
    make(b,'span',g.title)
    b.title=g.group+' · '+g.title
    b.setAttribute('aria-label',b.title)
    b.dataset.key=g.id+'/';b.onclick=()=>navigate(g)
  }
}
function fit(){
  if(!screen)return
  const space=$('work'),pad=parseFloat(getComputedStyle($('pad')).paddingLeft)*2
  ratio=zoom||Math.max(.15,Math.min((space.clientWidth-pad)/800,(space.clientHeight-pad)/screen.height))
  frame.style.width=800*ratio+'px';frame.style.height=screen.height*ratio+'px'
  $('zoom').textContent=(zoom?'':'Fit · ')+Math.round(ratio*100)+'%'
  outline()
}
// The contact sheet and the editor render the same layers and unsaved draft.
function renderLayers(art,screen,edits,nodes){
  const base=id=>screen.items.find(item=>item.id===id)
  const layers=screen.items.map(i=>({...i,...edits[i.id]}))
  for(const [id,p] of Object.entries(edits))if(p.added){
    const src=p.source&&base(p.source)
    layers.push({...src,...p,id})
  }
  // A label can move across a chart or panel without disappearing behind it.
  layers.sort((a,b)=>depth(a)-depth(b))
  art.replaceChildren();nodes.clear()
  for(const i of layers){
    if(i.hidden)continue
    const g=svg(art,'g',{'data-id':i.id})
    nodes.set(i.id,g)
    if(i.kind==='text'){
      const vertical=i.angle===-90, ref=base(i.source||i.id)
      const scale=ref?.size?i.size/ref.size:1
      const natural=(vertical?i.h:i.w),anchor={start:0,middle:.5,end:1}[i.align]||0
      const width=natural*scale*(i.stretch||1)
      const baseline=ref?.base!=null?ref.base*scale:i.size*.93
      const offset=anchor*(natural-width)
      g.setAttribute('transform',vertical?'translate('+i.x+' '+(i.y+i.h-offset)+') rotate(-90)':'translate('+(i.x+offset)+' '+i.y+')')
      const lines=i.text.split('\n')
      lines.forEach((value,j)=>{
        const t=svg(g,'text',{x:anchor*width,y:baseline+j*(ref?.leading||i.size*1.08)*(ref?.leading?scale:1),
          'text-anchor':i.align,'font-family':i.font+',Arial,sans-serif','font-weight':800,'font-size':i.size,
          'letter-spacing':i.tracking||0,fill:i.color})
        t.textContent=value||' '
        if(ref&&lines.length===1&&ref.text===i.text&&ref.font===i.font&&width>0){
          t.setAttribute('textLength',width);t.setAttribute('lengthAdjust','spacingAndGlyphs')
        }
      })
    }else{
      const dim={x:i.x,y:i.y,width:i.w,height:i.h}
      if(i.kind==='rect')svg(g,'rect',{...dim,rx:i.radius||0,fill:i.color})
      else svg(g,'image',{...dim,href:i.src,preserveAspectRatio:'none'})
    }
  }
  return layers
}
function showBoard(){
  const board=$('board')
  board.replaceChildren()
  const intro=make(board,'section')
  make(intro,'button','Back to editor').onclick=()=>board.close()
  const total=groups.reduce((n,g)=>n+g.states.length,0)
  make(intro,'h2',total+' screens · '+$('device').selectedOptions[0].textContent)
  make(intro,'p','Select a screen to move layers, pin comments or draw. Pink numbers mark edits. Results are fictional.')
  let index=0
  for(const g of groups)for(const s of g.states){
    const sc=s[panel],k=frameKey(g,s,panel)
    const tile=make(board,'button','','tile')
    if(project[k])tile.classList.add('dirty')
    const label=make(tile,'div')
    make(label,'b',String(++index).padStart(2,'0'))
    make(label,'span',g.title+' · '+s.name)
    const canvas=svg(tile,'svg',{viewBox:'0 0 800 '+sc.height,'aria-hidden':true})
    const items=renderLayers(canvas,sc,project[k]?.layers||{},new Map())
    marks(canvas,project[k],items,sc.height)
    tile.onclick=()=>{board.close();navigate(g,s)}
  }
  board.showModal()
}
$('board').onclose=()=>$('board').replaceChildren()
function paint(){
  layers=renderLayers(art,screen,original?{}:project[key]?.layers||{},nodes)
  selection=selection.filter(id=>layers.some(i=>i.id===id))
  refreshFeedback()
  frame.classList.toggle('original',original)
  $('compare').classList.toggle('on',original)
}
// Use design-space coordinates even on a zoomed or scrollable preview.
function bounds(i){
  if(i.kind!=='text'||!nodes.has(i.id))return i
  const node=nodes.get(i.id),b=node.getBBox(),m=node.transform.baseVal.getItem(0).matrix
  if(i.angle===-90)return {x:m.e+b.y,y:m.f-b.x-b.width,w:b.height,h:b.width}
  return {x:m.e+b.x,y:m.f+b.y,w:b.width,h:b.height}
}
function union(set=active()){
  const b=set.map(bounds)
  const x=Math.min(...b.map(o=>o.x)),y=Math.min(...b.map(o=>o.y))
  return {x,y,w:Math.max(...b.map(o=>o.x+o.w))-x,h:Math.max(...b.map(o=>o.y+o.h))-y}
}
function outline(lines=[]){
  guides.replaceChildren()
  if(!screen||original)return
  const u=1/ratio
  if(grid){
    const pat=svg(svg(guides,'defs'),'pattern',{id:'gridlines',width:8,height:8,patternUnits:'userSpaceOnUse'})
    svg(pat,'path',{d:'M0 8V0H8',fill:'none',stroke:'#56abff','stroke-opacity':.48,'stroke-width':u})
    svg(guides,'rect',{width:800,height:screen.height,fill:'url(#gridlines)'})
  }
  if(!selection.length)return
  const draw=(b,opacity)=>svg(guides,'rect',{x:b.x-u,y:b.y-u,width:b.w+2*u,height:b.h+2*u,fill:'none',stroke:'#4497ff','stroke-width':1.4*u,opacity})
  const b=union()
  if(selection.length>1)for(const i of active())draw(bounds(i),.5)
  draw(b,1)
  for(const [xx,yy] of [[0,0],[1,0],[0,1],[1,1]]){
    const grip=svg(guides,'rect',{x:b.x+xx*b.w-4*u,y:b.y+yy*b.h-4*u,width:8*u,height:8*u,
      rx:u,stroke:'#2273e5','stroke-width':1.4*u,fill:'white','data-grip':xx+','+yy})
    grip.style.pointerEvents='all';grip.style.cursor=xx===yy?'nwse-resize':'nesw-resize'
  }
  for(const [axis,v] of lines){
    svg(guides,'path',{d:axis==='x'?'M'+v+' 0V'+screen.height:'M0 '+v+'H800',stroke:'#ff5485','stroke-width':u,'stroke-dasharray':'4 2'})
  }
}
function select(ids,extend=false){
  if(extend){
    const all=ids.every(id=>selection.includes(id))
    selection=all?selection.filter(id=>!ids.includes(id)):[...new Set([...selection,...ids])]
  }else selection=ids
  sync()
}
function patch(id,values,k=key){
  const e=entry(k).layers
  e[id]={...e[id],...values}
}
function change(fn){
  if(original)return
  const before=snapshot()
  fn()
  record(before);paint();sync()
}
function modify(values){change(()=>selection.forEach(id=>patch(id,values)))}
function switchMode(m){
  mode=m
  frame.dataset.mode=m
  if(m==='draw'||m==='comment')selection=[]
  for(const id of ['blocks','pointer','comment','draw'])$(id).classList.toggle('active',m===id)
  if(m==='blocks'&&active().length===1)selection=blockIds(active()[0])
  if(m==='pointer'&&selection.length>1)selection=[]
  sync()
}
function blockIds(item){return layers.filter(o=>o.block===item.block&&!o.hidden).map(o=>o.id)}
function listLayers(){
  const box=$('layers'),top=box.scrollTop
  const closed=new Set([...box.querySelectorAll('.section.collapsed')].map(e=>e.dataset.name))
  box.replaceChildren()
  $('num').textContent=layers.length
  for(const name of new Set(layers.map(i=>i.block))){
    const items=layers.filter(i=>i.block===name)
    const b=make(box,'button','','layer section')
    b.dataset.name=name
    const arrow=make(b,'strong','▾')
    make(b,'span',name)
    const groupEl=make(box,'div')
    const fold=v=>{groupEl.hidden=v;b.classList.toggle('collapsed',v);arrow.textContent=v?'▸':'▾'}
    fold(closed.has(name))
    arrow.onclick=e=>{e.stopPropagation();fold(!groupEl.hidden)}
    b.onclick=e=>{if(!original)select(items.filter(i=>!i.hidden).map(i=>i.id),e.shiftKey)}
    for(const i of items){
      const on=selection.includes(i.id)
      const row=make(groupEl,'button','','layer'+(on?' mark':'')+(i.hidden?' off':''))
      make(row,'strong',i.hidden?'×':i.kind==='text'?'T':i.kind==='art'?'◩':'▭')
      make(row,'span',i.text||i.name)
      row.title=i.name+(i.text?' · '+i.text:'')
      row.onclick=e=>{if(!original){if(mode==='blocks')switchMode('pointer');select([i.id],e.shiftKey)}}
    }
  }
  box.scrollTop=top
}
const palette=['#ffffff','#bbc4c3','#1d2120','#000000','#ffda00','#df2929']
const hex=c=>c.startsWith('#')?c:'#'+(c.match(/\d+/g)||[]).slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join('')
function updateFields(){
  const a=active(),i=a[0],single=a.length===1,isText=single&&i.kind==='text'
  $('fields').hidden=!i||original
  $('tip').hidden=!!i&&!original
  $('revert').disabled=!i||original
  $('notes').disabled=original
  $('tip').textContent=original?'Showing the original. Click Original again to resume editing.':'Click a label to select it. Double-click to edit text. Shift-click to move several items together.'
  for(const id of ['addText','addBox','reset','blocks','pointer','comment','draw','grid','snap'])$(id).disabled=original
  $('message').textContent=original?'Original v16 · Read only':mode==='blocks'?'Drag a section · Corners scale it together':'Drag to move · Double-click text to edit · Shift-click to group'
  if(!original&&['comment','draw'].includes(mode)){
    $('message').textContent=mode==='draw'?'Draw on screen · Undo removes the last stroke':'Click any element or empty space to leave a pin'
    $('tip').textContent=$('message').textContent+'. Press V to move layers.'
  }
  if(!i||original)return
  const b=union(a)
  $('selected').textContent=single?i.block+' / '+i.name:a.length+' layers selected'
  $('typePanel').hidden=!isText
  if(isText){
    if(document.activeElement!==$('copy'))$('copy').value=i.text
    for(const id of ['font','size','scaleType'])if(document.activeElement!==$(id))$(id).value=id==='font'?i.font:round(i.size)
    for(const id of ['start','middle','end'])$(id).classList.toggle('on',i.align===id)
  }
  $('swatches').hidden=!single||!i.color
  if(single&&i.color){
    if(document.activeElement!==$('color'))$('color').value=hex(i.color)
    for(const btn of $('swatches').querySelectorAll('button'))btn.classList.toggle('chosen',btn.title===hex(i.color))
  }
  for(const id of ['x','y','w','h']){
    if(document.activeElement!==$(id))$(id).value=round(b[id])
    $(id).disabled=isText&&(id==='w'||id==='h')
  }
  $('hide').classList.toggle('on',!!i.hidden)
  $('apply').disabled=a.some(i=>i.added)||groups.length===1&&group.states.length===1
  if(b.x< -1||b.y< -1||b.x+b.w>801||b.y+b.h>screen.height+1)$('message').textContent='Part of the selection is outside the screen'
}
function sync(){outline();updateFields();listLayers()}
function transform(set,b,dx,dy,factor=1){
  for(const i of set){
    // Text is anchored inside the original run. Scale around the visible edge.
    const delta={x:i.x+dx,y:i.y+dy}
    if(factor!==1){
      delta.x+=(i.x-b.x)*(factor-1)
      delta.y+=(i.y-b.y)*(factor-1)
      if(i.kind==='text'){
        const anchor={start:0,middle:.5,end:1}[i.align]||0
        if(i.angle===-90)delta.y+=i.h*(1-anchor)*(factor-1)
        else delta.x+=i.w*anchor*(factor-1)
        delta.size=clamp(i.size*factor,3,300)
      }else{
        delta.w=i.w*factor;delta.h=i.h*factor
      }
    }
    patch(i.id,delta)
  }
}
function snapTo(coord,length,targets){
  let amount=4/ratio,line
  for(const v of [coord,coord+length/2,coord+length]){
    for(const t of grid?[...targets,Math.round(v/8)*8]:targets){
      if(Math.abs(t-v)<Math.abs(amount)){amount=t-v;line=t}
    }
  }
  return line===undefined?[0,null]:[amount,line]
}
function pointerDown(e){
  if(original||e.button!==0||drag||stroke)return
  if(beginMark(e))return
  document.activeElement?.blur()
  const grip=e.target.dataset.grip
  const id=e.target.closest('[data-id]')?.dataset.id
  if(!grip){
    if(!id){select([]);return}
    const item=layers.find(o=>o.id===id)
    const ids=mode==='blocks'?blockIds(item):[id]
    if(e.shiftKey){select(ids,true);return}
    if(!selection.includes(id)||e.detail===2)select(ids)
    if(mode==='blocks'&&selection.length===1)select(ids)
  }
  if(!selection.length)return
  const tx=[0,18,400,782,800],ty=[0,screen.height/2,screen.height]
  for(const i of layers){
    if(i.hidden||selection.includes(i.id)||i.name==='Course label')continue
    const b=bounds(i)
    tx.push(b.x,b.x+b.w);ty.push(b.y,b.y+b.h)
  }
  drag={hit:id,start:snapshot(),id:e.pointerId,x:e.clientX,y:e.clientY,grip,tx,ty,items:active(),b:union()}
  frame.setPointerCapture(e.pointerId)
}
function pointerMove(e){
  if(!drag||drag.id!==e.pointerId)return
  const {x,y,grip,b,items,tx,ty}=drag
  let dx=(e.clientX-x)/ratio,dy=(e.clientY-y)/ratio
  if(!drag.moved&&Math.hypot(dx,dy)<1.4)return
  drag.moved=true
  let lines=[]
  if(grip){
    const [hx,hy]=grip.split(',').map(Number)
    const fixed={x:b.x+(1-hx)*b.w,y:b.y+(1-hy)*b.h}
    if(items.length===1&&items[0].kind==='rect'){
      const w=Math.max(1,b.w+dx*(2*hx-1)),h=Math.max(1,b.h+dy*(2*hy-1))
      patch(items[0].id,{x:fixed.x-(1-hx)*w,y:fixed.y-(1-hy)*h,w,h})
    }else{
      const k=1+((2*hx-1)*dx*b.w+(2*hy-1)*dy*b.h)/Math.max(1,b.w*b.w+b.h*b.h)
      transform(items,fixed,0,0,clamp(k,.08,12))
    }
  }else{
    if(snap&&!e.altKey){
      const [sx,lx]=snapTo(b.x+dx,b.w,tx),[sy,ly]=snapTo(b.y+dy,b.h,ty)
      dx+=sx;dy+=sy
      if(lx!==null)lines.push(['x',lx])
      if(ly!==null)lines.push(['y',ly])
    }
    dx=clamp(dx,-b.x-b.w+6,794-b.x);dy=clamp(dy,-b.y-b.h+6,screen.height-b.y-6)
    transform(items,b,dx,dy)
  }
  paint();outline(lines);updateFields()
}
function finishDrag(cancel=false){
  if(!drag)return
  const d=drag;drag=null
  if(frame.hasPointerCapture(d.id))frame.releasePointerCapture(d.id)
  if(!d.moved&&d.hit&&mode==='pointer'&&d.items.length>1&&!cancel)select([d.hit])
  if(d.moved){
    if(cancel){project=JSON.parse(d.start.json);paint()}
    else record(d.start)
    sync()
  }
}
frame.onpointerdown=pointerDown
frame.onpointermove=e=>stroke?inkMove(e):pointerMove(e)
frame.onpointerup=e=>{if(stroke?.id===e.pointerId)endInk();else finishDrag()}
frame.onpointercancel=()=>{endInk(true);finishDrag(true)}
frame.onlostpointercapture=()=>{endInk();finishDrag()}
frame.ondblclick=()=>{
  if(!original&&mode==='pointer'&&active().length===1&&active()[0].kind==='text'){$('copy').focus();$('copy').select()}
}
function dynamic(id,fn){
  const el=$(id)
  const commit=()=>{
    if(editSession?.id===id){
      const original=editSession.before;editSession=null
      record(original)
    }
  }
  el.oninput=()=>{
    if(original||el.disabled)return
    if(!editSession)editSession={before:snapshot(),id}
    fn(el.value)
    if(id!=='notes'){paint();outline();updateFields();listLayers()}
    save()
  }
  el.onchange=commit
  el.onblur=()=>{commit();if(id!=='notes')requestAnimationFrame(updateFields)}
}
for(const id of ['x','y','w','h']){
  const label=make($('geometry'),'label','','input')
  make(label,'span',id.toUpperCase())
  const el=make(label,'input');el.id=id;el.type='number';el.step=1
  el.setAttribute('aria-label',({x:'Horizontal position',y:'Vertical position',w:'Width',h:'Height'})[id])
  el.onchange=()=>{
    if(!el.value)return
    const n=clamp(Number(el.value),-2000,2400),b=union(),a=active()
    change(()=>{
      if(id==='x'||id==='y')transform(a,b,id==='x'?n-b.x:0,id==='y'?n-b.y:0)
      else if(a.length===1&&a[0].kind==='rect')patch(a[0].id,{[id]:Math.max(1,n)})
      else transform(a,b,0,0,clamp(n/b[id],.08,12))
    })
    el.value=round(union()[id])
  }
}
for(const color of palette){
  const b=make($('swatches'),'button')
  b.style.backgroundColor=color;b.title=color;b.setAttribute('aria-label',color)
  b.onclick=()=>modify({color})
}
const color=make($('swatches'),'input')
color.id='color';color.type='color';color.title='Custom color'
dynamic('color',v=>patch(selection[0],{color:v}))
dynamic('notes',v=>entry().note=v)
dynamic('copy',v=>patch(selection[0],{text:v}))
for(const id of ['scaleType','size'])dynamic(id,v=>{if(v)patch(selection[0],{size:clamp(+v,3,300)})})
$('font').onchange=()=>modify({font:$('font').value})
for(const id of ['start','middle','end'])$(id).onclick=()=>modify({align:id})
function newId(){return 'Custom/'+Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join('-')}
function add(text){
  switchMode('pointer')
  change(()=>{
    const id=newId()
    const item=text?{kind:'text',name:'Custom text',text:'NEW LABEL',font:'Barlow',size:24,align:'start',color:'#ffffff',w:145,h:27}:
      {kind:'rect',name:'Custom panel',w:180,h:48,color:'#ffda00'}
    patch(id,{added:true,block:'Custom',...item,x:32,y:screen.height/2-24,z:front()})
    selection=[id]
  })
  if(text){$('copy').focus();$('copy').select()}
}
function depth(i){return i.z??(i.kind==='text'?1:0)}
function front(){return Math.max(0,...layers.map(depth))+1}
$('addText').onclick=()=>add(true);$('addBox').onclick=()=>add(false)
$('up').onclick=()=>modify({z:front()})
$('down').onclick=()=>modify({z:Math.min(0,...layers.map(depth))-1})
$('hide').onclick=()=>modify({hidden:!active()[0]?.hidden})
$('clone').onclick=()=>change(()=>{
  const z=front()
  selection=active().map(i=>{
    const id=newId()
    const {src,id:old,...props}=i
    patch(id,{...props,block:'Custom',added:true,source:i.source||(i.added?undefined:old),x:i.x+10,y:i.y+10,z})
    return id
  })
})
$('revert').onclick=()=>change(()=>{for(const id of selection)delete entry().layers[id]})
$('reset').onclick=()=>dialog('Reset this screen?','Restore the original positions, labels and sizes for this state and screen shape. Your layout note will stay.','Reset',()=>change(()=>entry().layers={}))
$('undo').onclick=()=>historyStep(undo,redo);$('redo').onclick=()=>historyStep(redo,undo)
$('pointer').onclick=()=>switchMode('pointer');$('blocks').onclick=()=>switchMode('blocks')
$('grid').onclick=()=>{$('grid').classList.toggle('on',grid=!grid);outline()}
$('snap').onclick=()=>$('snap').classList.toggle('on',snap=!snap)
$('compare').onclick=()=>{original=!original;paint();sync()}
$('minus').onclick=()=>{zoom=clamp(ratio-.2,.2,3);fit()}
$('plus').onclick=()=>{zoom=clamp(ratio+.2,.2,3);fit()}
$('zoom').onclick=()=>{zoom=0;fit()}
$('device').onchange=()=>navigate(group,state,$('device').value,selection)
$('apply').onclick=()=>{
  const content=document.createElement('div')
  make(content,'p','Copy the selected layers’ movement, scale, color, visibility and alignment. Each layout keeps its own starting positions.')
  const scope=make(content,'select')
  for(const label of ['Other states of this template','Matching layers in all templates'])make(scope,'option',label)
  if(group.states.length===1){
    scope.selectedIndex=1
    scope.disabled=true
  }
  const lbl=make(content,'label','','row'),check=make(lbl,'input');check.type='checkbox'
  make(lbl,'span','Also copy sample text')
  const info=make(content,'p')
  const plan=()=>{
    const targets=[]
    for(const g of scope.selectedIndex?groups:[group])for(const st of g.states){
      const k=frameKey(g,st,panel)
      if(k===key)continue
      const changes=[]
      for(const i of active()){
        const source=base(i.id),dest=base(i.id,st[panel])
        if(!dest||source.kind!==dest.kind)continue
        const update={}
        const attrs=project[key]?.layers[i.id]||{}
        for(const name of ['x','y'])if(name in attrs)update[name]=dest[name]+i[name]-source[name]
        for(const name of ['size','w','h'])if(name in attrs&&source[name])update[name]=dest[name]*i[name]/source[name]
        for(const name of ['color','font','align','hidden','z'])if(name in attrs)update[name]=i[name]
        if(check.checked&&i.kind==='text')update.text=i.text
        if(Object.keys(update).length)changes.push([i.id,update])
      }
      if(changes.length)targets.push([k,changes])
    }
    return targets
  }
  const update=()=>{info.textContent=plan().length+' other screens will change on this screen shape. Undo reverses the batch.'}
  check.onchange=scope.onchange=update;update()
  dialog('Apply matching edits',content,'Apply',()=>{
    const updates=plan()
    change(()=>{for(const [k,changes] of updates)for(const [id,p] of changes)patch(id,p,k)})
    say(updates.length+' screens updated')
  })
}
$('help').onclick=()=>{
  const content=document.createElement('div')
  for(const [a,b] of [
    ['Mark up','C pins a comment to an element. Click a pin to edit it. D draws freehand. Use Undo for the last stroke or Clear ink for this screen.'],
    ['Move','Drag a layer or use the arrow keys. Shift-click selects several. Shift + arrow moves 10 px. Hold Alt to ignore snapping.'],
    ['Resize','Pull a blue corner, or adjust the font size in the inspector. Use Blocks (B) to move a whole section. V returns to layers.'],
    ['Edit','Double-click text to replace the sample. T adds text, R adds a panel, Delete hides, Ctrl / Cmd D duplicates. Select hidden layers in the list to restore them.'],
    ['Reuse','Apply across copies changes to matching fields. Color and OG share geometry. X uses its own 800 × 600 design space.'],
    ['Keep','Ctrl / Cmd Z undoes. Export edits saves a JSON file for review or re-import. Browser storage may be cleared or unavailable offline.'],
    ['Scope','v16 layout mockups use example content and inert QR codes. Exported edits are design instructions for the recipe. No device or account is changed.']
  ]){
    const p=make(content,'p');make(p,'b',a+'  ');p.append(b)
  }
  dialog('Working with layouts',content,'Got it')
}
document.addEventListener('keydown',e=>{
  if($('dialog').open||$('board').open||e.target.matches('input,textarea,select'))return
  const k=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey
  if(drag){if(k==='escape')finishDrag(true);return}
  if(k==='o'&&!cmd){$('compare').click();return}
  if(original)return
  if(cmd&&k==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();return}
  if(cmd&&k==='d'&&selection.length){e.preventDefault();$('clone').click();return}
  if(cmd)return
  const move={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k]
  if(move&&selection.length){
    e.preventDefault();const step=e.shiftKey?10:1
    change(()=>transform(active(),union(),move[0]*step,move[1]*step))
  }
  if((k==='delete'||k==='backspace')&&selection.length){e.preventDefault();$('hide').click()}
  if(k==='escape'){endInk(true);switchMode('pointer');select([])}
  const btn={c:'comment',d:'draw',g:'grid',v:'pointer',b:'blocks',t:'addText',r:'addBox'}[k]
  if(btn)$(btn).click()
})
function locate(k,preferred){
  const p=preferred==='x'||k.endsWith('/X')?'x':['color','og','mono'].includes(preferred)?preferred:'color'
  for(const g of groups)for(const s of g.states)if(frameKey(g,s,p)===k)return [g,s,p]
  throw Error('Unknown template or state')
}
// A project only carries primitive edits. Never import markup, scripts or external imagery.
function validate(d){
  if(d.format!==format||d.version!==version||!d.edits||typeof d.edits!=='object')throw Error('Choose a Layout studio JSON export')
  const result={}
  for(const [k,v] of Object.entries(d.edits)){
    const [,s,p]=locate(k)
    const sc=s[p],changes={}
    if(v.note!==undefined&&typeof v.note!=='string')throw Error('Invalid note')
    for(const [id,item] of Object.entries(v.layers)){
      const custom=item.added===true
      if(custom?!/^Custom\/[a-f0-9-]+$/.test(id):!base(id,sc))throw Error('Unknown layer')
      if(custom&&(!['rect','art','text'].includes(item.kind)||item.block!=='Custom'||typeof item.name!=='string'))throw Error('Invalid custom layer')
      if(item.source&&base(item.source,sc)?.kind!==item.kind)throw Error('Unknown source')
      if(custom&&item.kind==='art'&&!item.source)throw Error('Missing artwork')
      if(custom&&item.kind==='text'&&typeof item.text!=='string')throw Error('Missing layer text')
      for(const [field,value] of Object.entries(item)){
        if(['x','y','w','h','size','z','angle','leading','base','tracking','ratio','radius'].includes(field)){
          if(!Number.isFinite(value)||Math.abs(value)>1e6)throw Error('Invalid measurement')
        }else if(['hidden','added','fit'].includes(field)){
          if(typeof value!=='boolean')throw Error('Invalid switch')
        }else if(field==='font'){
          if(!['Barlow','Race','Arial'].includes(value))throw Error('Unknown typeface')
        }else if(field==='align'){
          if(!['start','middle','end'].includes(value))throw Error('Invalid alignment')
        }else if(field==='color'){
          if(!/^(#[a-f0-9]{6}|rgb\([\d, ]+\))$/i.test(value))throw Error('Invalid color')
        }else if(typeof value!=='string'||!(field==='text'||(custom&&['block','name','source','kind'].includes(field))))throw Error('Unexpected property')
      }
      changes[id]=item
    }
    result[k]={layers:changes,note:v.note||'',...annotations(v,sc)}
  }
  return {edits:result,at:locate(d.screen,d.panel)}
}
$('export').onclick=()=>{
  const report=data()
  report.reference='Flamme Rouge v16 · Full landscape'
  report.units='800 × 480 design pixels for Color and OG, 800 × 600 for X. Coordinates refer to the top left of each text run or object.'
  report.originals={}
  for(const [k,v] of Object.entries(project)){
    const [,s,p]=locate(k)
    report.originals[k]={}
    for(const id of new Set([...Object.keys(v.layers),...(v.comments||[]).map(c=>c.layer).filter(Boolean)])){
      const i=base(id,s[p])
      if(i){
        const {src,...props}=i
        report.originals[k][id]=props
      }
    }
  }
  const link=document.createElement('a')
  link.download='Flamme-Rouge-v16-feedback.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
    if(file.size>5000000)throw Error('The project is too large')
    const imported=validate(JSON.parse(await file.text()))
    dialog('Open layout edits?',Object.keys(imported.edits).length+' edited screens. This replaces the current draft. You can undo the import.','Open',()=>{
      const before=snapshot()
      project=imported.edits
      record(before);navigate(...imported.at)
    })
  }catch(err){say('Import failed. '+err.message)}
}
async function init(){
  const raw=Uint8Array.from(atob($('data').textContent.trim()),c=>c.charCodeAt(0))
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  groups=await new Response(stream).json()
  await Promise.all(['Barlow','Race'].map(font=>document.fonts.load('800 20px '+font)))
  if(groups[0].description)storage+='-wireframes'
  families()
  let at=[groups[0]]
  try{
    const saved=localStorage.getItem(storage)
    if(saved){const parsed=validate(JSON.parse(saved));project=parsed.edits;at=parsed.at}
  }catch{say('Could not restore a saved draft. Use Import to open an export.')}
  $('snap').classList.add('on')
  $('pointer').classList.add('active')
  navigate(...at)
  new ResizeObserver(fit).observe($('work'))
}
// INSERT_FEEDBACK
init().catch(err=>{$('saved').textContent='Use a current browser';console.error(err)})
