const icons={
 chat:'M4 4h16v12H9l-5 4z M8 8h8M8 12h5',
 export:'M12 16V3m-5 5 5-5 5 5M4 13v7h16v-7',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 search:'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 5 6',
 check:'m5 12 4 4L19 6',close:'M5 5l14 14M5 19 19 5',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',
 two:'M3 4h7v16H3z M14 4h7v16h-7z',three:'M3 4h4v16H3zM10 4h4v16h-4zM17 4h4v16h-4z',
 four:'M3 4v16M9 4v16M15 4v16M21 4v16',
 overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 logic:'M3 4h6v5H3zM15 15h6v5h-6zM9 6.5h5a4 4 0 0 1 4 4V15M5 15h5v5H5zM7 9v6',
 settings:'M3 6h4m4 0h10M3 17h10m4 0h4M7 3h4v6H7zM13 14h4v6h-4z',
 file:'M5 3h10l4 4v14H5zM14 3v6h5M9 13h6M9 17h4',save:'M5 3h12l4 4v14H3V3h2M8 3v6h8V3M8 21v-8h8v8'
}
const ic=k=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=ic(n.dataset.icon))
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
// Keep the storage and exchange format compatible with earlier boards.
const version='breakaway-review-1'
const storageKey=version+'-'+(seed?.copy||'base')
const emptyState=()=>({version,threads:[],marks:{}})
let state=seed?.state||emptyState(),author='',drafts={}
try{
 const saved=JSON.parse(localStorage.getItem(storageKey))
 if(saved?.state?.version===version){state=saved.state;drafts=saved.drafts||{}}
 author=localStorage.getItem(version+'-author')||''
}catch{}
let sectionKey='all',device='color',columns=3,shownCases=[],reviewList=[],active=null,variant='color',target=null,selected=null
const threads=c=>state.threads.filter(t=>t.caseId===c.id)
const done=c=>!!state.marks[c.id]?.done
const num=n=>String(n).padStart(2,'0')
const deviceText=p=>panels[p]?.label||({phone:'Mobile',setting:'Setting'})[p]
const opts=Object.entries(panels).map(([v,p])=>'<option value="'+v+'">'+p.label+'</option>').join('')
const panelFor=c=>c.options?'setting':c.phone?'phone':c.panel||device
const labelOf=c=>c.scope||c.phone&&'Phone simulation'||modeName(c)
const getGroup=c=>sections.find(g=>g.key===c.group)
const submitLabel=()=>target?.reply?'Reply':target?.edit?'Save edit':'Post comment'
const timeLabel=ts=>new Date(ts).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const summary=t=>t.kind==='logic'?'Display rule':t.kind==='option'?'Setting · '+t.part:t.part||'Layout'
const selectedCaseLabel=c=>'#'+c.code+' '+c.title
function save(){
 try{
  localStorage.setItem(storageKey,JSON.stringify({state,drafts}))
  localStorage.setItem(version+'-author',author)
  $('saveState').textContent='Saved locally'
 }catch{
  $('saveState').className='warn push'
  $('saveState').textContent='Session only · export to save'
 }
}
function counts(){
 const total=cases.filter(done).length
 const open=state.threads.filter(t=>!t.closed).length
 $('openCount').textContent=open
 $('progress').innerHTML='<div class="row"><b>Reviewed</b><span class="push">'+total+' / '+cases.length+'</span></div><div class="track"><i style="width:'+100*total/cases.length+'%"></i></div><span class="muted">'+open+' open '+(open===1?'thread':'threads')+'</span>'
}
function updateMark(c){
 state.marks[c.id]={done:!done(c),at:Date.now()}
 save()
 render()
 if(active)displayMark()
}
const headerCases=['road-rest','day-morning','cx-season','cx-one','classic-men','split-timer',
 'split-stages','split-combined','priority-gc','priority-rotate','priority-odd2','settings-header']
const latestCases=['cx-one','cx-revealed','cx-season','priority-four','priority-keep','priority-rotate']
const updatedCases=new Set([...latestCases,
 'day-protected','spoilers-unseen','spoilers-older','spoilers-waiting','spoilers-midnight',
 'road-open','road-rest','road-podium','classic-men','classic-hidden','classic-no-route',
 'split-both','split-timer','split-stage-result','priority-protected','priority-gc',
 'phone-load','phone-success','phone-expired','gaps-none','gaps-leader','gaps-late',
 'devices-x','settings-spoiler','settings-delay','settings-pages'])
function accepts(c){
 const terms=$('query').value.trim().toLowerCase().split(/\s+/)
 const events=c.options?[]:sourceData[c.config.date||tour].filter(r=>(c.config.follow||[1]).includes(r.id)).map(name)
 const allText=[c.title,c.rule,c.question,c.scope,...events,c.code,c.id,getGroup(c).title,labelOf(c),...c.options||[],...threads(c).flatMap(t=>[t.body,t.part,t.by,...t.replies.map(r=>r.body)])].join(' ').toLowerCase()
 if(!terms.every(q=>allText.includes(q)))return false
 switch($('filter').value){
  case 'headers':return headerCases.includes(c.id)
  case 'updates':return updatedCases.has(c.id)
  case 'cxChanges':return latestCases.includes(c.id)
  case 'todo':return !done(c)
  case 'done':return done(c)
  case 'noted':return !!threads(c).length
  case 'open':return threads(c).some(t=>!t.closed)
  case 'ask':return !!c.question||c.scope==='Open decision'
  default:return true
 }
}
function navMarkup(){
 const entries=[{key:'all',title:'All sections',items:cases},...sections]
 $('chapters').innerHTML=entries.map((g,i)=>'<button data-group="'+g.key+'" class="'+(sectionKey===g.key?'active':'')+'">'+
  (i===0?ic('overview'):g.key==='settings'?ic('settings'):'<small>'+num(i)+'</small>')+g.title+'<span class="num">'+g.items.length+'</span></button>').join('')
 $('mobileNav').innerHTML=entries.map(g=>'<option value="'+g.key+'">'+g.title+'</option>').join('')
 $('mobileNav').value=sectionKey
}
function pickGroup(key){
 sectionKey=key
 $('filter').value='all'
 $('query').value=''
 render()
 window.scrollTo(0,0)
}
function meta(c,p){
 const tag=c.config.mode||'hidden'
 return '<div class="meta"><span class="chip '+tag+'">'+labelOf(c)+'</span>'+
  (c.question?'<span class="chip ask">Discuss</span>':'')+
  (c.options||c.phone?'':'<span>·</span><span>'+deviceText(p)+'</span>')+'</div>'
}
function markers(c,p){
 const items=threads(c)
 return items.map((t,i)=>t.point&&t.panel===p?pinHtml(t.point,i+1,t.id,(t.closed?'solved ':'')+(active&&selected===t.id?'focused':'')):'').join('')
}
function pinHtml(point,number,id,extra){
 const [x,y]=point
 return '<button class="pin '+(y<.18?'lower ':'')+(x>.90?'end ':'')+extra+'" data-thread="'+id+'" aria-label="Comment '+number+'" style="top:'+100*y+'%;left:'+100*x+'%">'+number+'</button>'
}
function artwork(c,p,large=false){
 return '<div class="art '+(c.phone?'mobileArt':'')+'" data-panel="'+p+'" tabindex="0" role="group" aria-label="'+esc((large?'Annotate ':'Inspect ')+c.title)+'">'+
  draw(c,p)+'<div class="markers">'+markers(c,p)+'</div></div>'
}
function choices(c){
 return '<div class="choices">'+c.options.map((o,i)=>'<button data-option="'+i+'">'+esc(o)+'</button>').join('')+'</div>'
}
function card(c){
 const p=panelFor(c),n=threads(c).length
 const header='<div class="cardTitle"><span class="code">'+c.code+'</span><button class="bare titleBtn" data-action="inspect">'+esc(c.title)+'</button>'+
 '<button class="push tick '+(done(c)?'done':'')+'" title="'+(done(c)?'Reopen review':'Mark reviewed')+'" aria-label="Mark '+esc(c.title)+' reviewed" aria-pressed="'+done(c)+'" data-action="mark">'+ic('check')+'</button></div>'
 const rule='<p class="ruleText">'+esc(c.rule)+(c.question?'<span class="prompt">'+esc(c.question)+'</span>':'')+'</p>'
 const body=c.options?'<div class="setting"><span class="chip">'+c.scope+'</span>'+rule+choices(c)+'</div>':artwork(c,p)+meta(c,p)+rule
 return '<article class="card" id="card-'+c.id+'" data-id="'+c.id+'">'+header+body+
 '<div class="foot"><button class="bare" data-action="inspect">'+ic(c.options?'settings':'pin')+(c.options?'Options':'Pin comment')+'</button>'+
 '<button class="bare" data-action="logic">'+ic('logic')+'Rule</button><button class="push bare '+(n?'counting':'')+'" data-action="thread" aria-label="'+n+' comments">'+ic('chat')+n+'</button></div></article>'
}
const observer=new ResizeObserver(entries=>{
 for(const item of entries){
  const screen=item.target.querySelector('.screen')
  if(screen)screen.style.transform='scale('+item.contentRect.width/800+')'
 }
})
function fit(root){
 root.querySelectorAll('.art').forEach(el=>{
  el.querySelector('.screen').inert=false
  el.querySelectorAll('.reveal').forEach(b=>{b.tabIndex=-1;b.setAttribute('aria-hidden','true')})
  observer.observe(el)
 })
}
function render(){
 observer.disconnect()
 navMarkup()
 counts()
 shownCases=[]
 const out=sections.map((g,i)=>{
  if(sectionKey!=='all'&&sectionKey!==g.key)return ''
  const list=g.items.filter(accepts)
  if(!list.length)return ''
  shownCases.push(...list)
  return '<section class="chapter"><div class="sectionTitle"><span class="number">'+num(i+1)+'</span><div><h2>'+esc(g.title)+'</h2><p>'+esc(g.question)+'</p></div><div class="push">'+list.filter(done).length+' / '+list.length+' reviewed</div></div><div class="grid">'+list.map(card).join('')+'</div></section>'
 }).join('')
 $('board').innerHTML=out||'<div class="empty">No matching cases. <button data-action="reset">Show all</button></div>'
 fit($('board'))
 if(active)fit($('preview'))
}
$('chapters').onclick=e=>{const b=e.target.closest('[data-group]');if(b)pickGroup(b.dataset.group)}
$('home').onclick=()=>pickGroup('all')
$('mobileNav').onchange=e=>pickGroup(e.target.value)
$('filter').onchange=()=>{render();window.scrollTo(0,0)}
$('device').innerHTML=opts
$('device').onchange=e=>{device=e.target.value;render()}
$('query').oninput=()=>{render();window.scrollTo(0,0)}
function density(n){
 columns=n
 document.documentElement.style.setProperty('--cols',n)
 $('density').querySelectorAll('button').forEach(b=>b.classList.toggle('sel',+b.dataset.cols===n))
}
$('density').onclick=e=>{const b=e.target.closest('[data-cols]');if(b)density(+b.dataset.cols)}
$('board').onclick=e=>{
 const b=e.target.closest('button'),c=byId.get(e.target.closest('.card')?.dataset.id)
 if(b?.dataset.action==='reset')return pickGroup('all')
 if(!c)return
 if(b?.dataset.action==='mark')return updateMark(c)
 if(b?.dataset.thread)return inspect(c,{thread:b.dataset.thread})
 if(b?.hasAttribute('data-option'))return inspect(c,{option:+b.dataset.option})
 if(b?.dataset.action==='thread'&&threads(c).length)return inspect(c,{thread:threads(c)[0].id})
 inspect(c,{logic:b?.dataset.action==='logic'})
}
$('board').onkeydown=e=>{
 if(e.target.classList.contains('art')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}
}
const inspectBox=$('inspector')
const closeButton='<button class="bare" data-action="close" aria-label="Close">'+ic('close')+'</button>'
function inspect(c,options={}){
 const thread=threads(c).find(t=>t.id===options.thread)
 active=c
 variant=thread?.panel||panelFor(c)
 selected=thread?.id||null
 if(!inspectBox.open||!reviewList.includes(c))reviewList=shownCases.includes(c)?shownCases:cases
 const list=reviewList
 const i=list.indexOf(c)
 inspectBox.innerHTML='<div class="modalhead"><button class="bare" aria-label="Previous case" data-action="prev" '+(!i?'disabled':'')+'>'+ic('left')+'</button><button class="bare" aria-label="Next case" data-action="next" '+(i===list.length-1?'disabled':'')+'>'+ic('right')+'</button>'+
 '<strong><span class="wide">'+esc(getGroup(c).title)+'　/　</span>Case '+c.code+'</strong><button class="push doneBtn" data-action="mark"></button>'+closeButton+'</div>'+
 '<div class="inspect"><div class="previewPane"><div class="row context"><div><h2>'+esc(c.title)+'</h2><div id="context"></div></div>'+
 (isScreen(c)&&!c.panel?'<select id="panel" aria-label="Display for this comment">'+opts+'</select>':'')+'</div>'+
 '<div id="preview"></div><div class="annotationTip">'+ic(c.options?'settings':'pin')+(c.options?'Select an option to discuss that specific value.':'Click a feature to place a pin. Select a numbered pin to open its thread. QR codes are samples.')+'</div>'+
 '<div class="rulebox"><div class="row"><div class="label">'+ic('logic')+'Display rule</div><button class="bare push link" data-action="logic">Comment on rule</button></div><p>'+esc(c.rule)+'</p>'+
 (c.question?'<p class="question">'+esc(c.question)+'</p>':'')+'</div><div class="detailFoot row" id="detailFoot"></div></div>'+
 '<div class="feedback"><form class="compose" id="composer"><div class="seg"><button type="button" data-action="layout">'+ic(c.options?'settings':'pin')+(c.options?'Setting':'Layout')+'</button><button type="button" data-action="logic">'+ic('logic')+'Rule</button></div>'+
 '<div class="target"></div><textarea id="message" rows="3" maxlength="8000" aria-label="Comment"></textarea><div class="row"><input id="author" class="nameInput" maxlength="50" aria-label="Your name" placeholder="Your name" autocomplete="given-name"><button class="dark" id="post"></button></div></form>'+
 '<div class="row" style="margin:18px 0 7px"><b id="threadTitle"></b><button class="bare push" data-action="new">+ New</button></div><div id="threadList"></div></div></div>'
 $('author').value=author
 $('author').oninput=e=>{author=e.target.value;save()}
 $('message').oninput=keepDraft
 $('composer').onsubmit=post
 if($('panel')){
  $('panel').value=variant
  $('panel').onchange=e=>{variant=e.target.value;selected=null;detail();composeTarget(layoutTarget())}
 }
 if(!inspectBox.open)inspectBox.showModal()
 inspectBox.scrollTop=0
 displayMark()
 detail()
 const initial=options.logic?{kind:'logic'}:options.option!==undefined?{kind:'option',part:c.options[options.option]}:layoutTarget()
 const draft=Object.values(drafts).filter(d=>d.caseId===c.id).sort((a,b)=>b.at-a.at)[0]
 if(thread)focusThread(thread)
 else if(draft&&!options.logic&&options.option===undefined){
  if(variant!==draft.panel||draft.target.edit||draft.target.reply){variant=draft.panel;selected=draft.target.edit||draft.target.reply||null;detail()}
  composeTarget(draft.target)
 }else composeTarget(initial,options.logic||options.option!==undefined)
 listThreads()
}
function layoutTarget(){return active.options?{kind:'option',part:'All options'}:{kind:'layout',part:'Whole screen'}}
function displayMark(){
 const el=inspectBox.querySelector('.doneBtn')
 el.classList.toggle('done',done(active))
 el.setAttribute('aria-pressed',String(done(active)))
 el.innerHTML=ic('check')+(done(active)?'Reviewed':'Mark reviewed')
}
function detail(){
 const c=active
 if($('panel'))$('panel').value=variant
 $('context').innerHTML=meta(c,variant)
 const preview=$('preview')
 preview.querySelectorAll('.art').forEach(el=>observer.unobserve(el))
 preview.innerHTML=c.options?'<div class="settingBox"><div class="eyebrow">Available choices</div>'+choices(c)+'<p class="muted">Selecting a value here targets your comment. The simulator stays unchanged.</p></div>':artwork(c,variant,true)
 fit(preview)
 const v=stateFor(c,variant)
 const phase=['Morning','After finish','Delay elapsed'][v.phase]
 const moment=c.id==='gaps-late'?'No result yet':Object.keys(v.phases).length?'Independent finishes':phase
 const raceNames=sourceData[v.date].filter(r=>v.follow.includes(r.id)).map(name).join(' / ')
 $('detailFoot').innerHTML=c.options?'<button class="bare link" data-case="'+c.example+'">See example '+ic('right')+'</button>':
  '<span>'+esc([fmt(v.date,true),raceNames||'No matching races',moment,isScreen(c)?panels[variant].size:'Mobile page sample'].join(' · '))+'</span>'
}
// Keep independent drafts for each thread, rule, option and panel. Moving
// a layout pin while typing should preserve the in-progress comment.
function draftKey(t){
 return [active.id,variant,t.kind,t.edit||'',t.reply||'',t.kind==='option'?t.part:''].join('/')
}
function keepDraft(){
 const value=$('message').value
 $('post').disabled=!value.trim()
 const key=draftKey(target)
 const unchanged=target.edit&&value===threads(active).find(t=>t.id===target.edit)?.body
 if(value.trim()&&!unchanged)drafts[key]={caseId:active.id,value,target,panel:variant,at:Date.now()}
 else delete drafts[key]
 save()
}
function composeTarget(t,focusInput=false){
 const c=active,logic=t.kind==='logic'
 const msg=$('message')
 const previous=drafts[draftKey(t)]
 if(previous&&!t.point)t=previous.target
 target=t
 msg.value=previous?.value??(t.edit?threads(c).find(note=>note.id===t.edit)?.body:'')??''
 msg.placeholder=logic?'When should this appear?':t.reply?'Write a reply…':c.options?'How should this setting work?':'What would you change here?'
 $('post').textContent=submitLabel()
 inspectBox.querySelector('.rulebox').classList.toggle('selected',logic)
 inspectBox.querySelectorAll('.compose .seg button').forEach(b=>b.classList.toggle('sel',(b.dataset.action==='logic')===logic))
 inspectBox.querySelectorAll('[data-option]').forEach(b=>b.classList.toggle('selected',!logic&&t.part===c.options[+b.dataset.option]))
 const prefix=t.edit?'Edit · ':t.reply?'Reply · ':''
 inspectBox.querySelector('.target').innerHTML=esc(prefix+summary(t))+'<small>'+esc('#'+c.code+' · '+deviceText(variant)+(t.point?' · '+Math.round(t.point[0]*100)+'%, '+Math.round(t.point[1]*100)+'%':''))+'</small>'
 const layer=$('preview').querySelector('.markers')
 if(layer)layer.innerHTML=markers(c,variant)+(t.point&&!t.edit&&!t.reply?pinHtml(t.point,'+','','temp'):'')
 keepDraft()
 if(focusInput)msg.focus()
}
function pinAt(e){
 const art=e.target.closest('.art'),rect=art.getBoundingClientRect()
 const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
 const c=active
 const h=variant==='x'?600:480
 const localX=x*800,localY=y*h
 const nodes=Array.from(art.querySelectorAll('text,.reveal')).reverse()
 const node=nodes.find(el=>{
  const r=el.getBoundingClientRect()
  return e.clientX>=r.left-2&&e.clientX<=r.right+2&&e.clientY>=r.top-2&&e.clientY<=r.bottom+2
 })
 let part=c.phone?'Phone page':localY<92?'Header':localY>h-102?'Footer':'Main area'
 if(art.querySelector('.pair'))part=localY<40?'Date strip':y<.54?'Upper race':'Lower race'
 if(art.querySelector('.runner'))part=localY>h-(variant==='x'?154:130)?'Secondary race':'Priority race'
 const body=art.querySelector('[data-slot="1"]')
 if(body){
  const area=body.getBoundingClientRect()
  if(e.clientY<area.top)part='Header'
  else if(e.clientY>=area.bottom)part='Footer'
  else if(body.textContent.includes('NEXT UP'))part='Race list'
  else if(body.textContent.includes('SUMMIT FINISH'))part='Final climb'
  else part='Course profile'
 }
 if(!c.phone&&!art.querySelector('.section,.runner,.pair')&&localY>92){
  if(art.textContent.includes('No followed races'))part='Empty day'
  else if(art.textContent.includes('FINAL PODIUM'))part='Podium'
  else part=localY>h*.64?'Lower results':localX<400?'Podium':'Standings'
 }
 if(node?.textContent.trim())part+=' · '+node.textContent.trim().slice(0,70)
 selected=null
 composeTarget({kind:'layout',part,point:[x,y]},true)
 listThreads()
}
function post(e){
 e.preventDefault()
 const body=$('message').value.trim()
 if(!body)return
 const now=Date.now(),by=author.trim()||'Reviewer'
 const list=threads(active)
 const parent=list.find(t=>t.id===(target.reply||target.edit))
 if(target.edit&&parent){
  parent.body=body;parent.updated=now
 }else if(target.reply&&parent){
  parent.replies.push({id:uid(),body,by,created:now})
  parent.closed=false;parent.updated=now
 }else{
  const id=uid()
  state.threads.push({id,caseId:active.id,kind:target.kind,part:target.part||'',point:target.point||null,
   panel:variant,created:now,updated:now,body,by,closed:false,replies:[]})
  selected=id
 }
 delete drafts[draftKey(target)]
 $('message').value=''
 save()
 refreshCard()
 composeTarget(layoutTarget())
 listThreads()
}
function refreshCard(){
 counts()
 const old=$('card-'+active.id)
 if(!old)return
 old.querySelectorAll('.art').forEach(el=>observer.unobserve(el))
 old.outerHTML=card(active)
 fit($('card-'+active.id))
}
function listThreads(){
 const list=threads(active)
 $('threadTitle').textContent='Comments ('+list.length+')'
 $('threadList').innerHTML=list.map((t,i)=>'<div id="note-'+t.id+'" class="thread '+(t.id===selected?'current':'')+'"><div class="threadHead">'+
 '<button class="bare anchor '+(t.closed?'solved':'')+'" data-thread="'+t.id+'">#'+(i+1)+' '+esc(summary(t))+'</button>'+(t.closed?'<span class="small">Resolved</span>':'')+'</div>'+
 '<div class="small">'+esc(t.by)+' · '+esc(deviceText(t.panel))+' · '+timeLabel(t.created)+'</div><p>'+esc(t.body)+'</p>'+
 t.replies.map(r=>'<div class="reply"><div class="small">'+esc(r.by)+' · '+timeLabel(r.created)+'</div><p>'+esc(r.body)+'</p></div>').join('')+
 '<div class="row actions">'+['Reply','Edit',t.closed?'Reopen':'Resolve'].map(op=>'<button class="bare" data-op="'+op+'" data-id="'+t.id+'">'+op+'</button>').join('')+'</div></div>').join('')||
 '<div class="muted" style="margin:15px 0">No comments yet. '+(active.options?'Choose a setting or its rule.':'Pin a feature or comment on the display rule.')+'</div>'
 const found=$('note-'+selected)
 if(found)$('threadList').scrollTop=found.offsetTop-$('threadList').offsetTop
}
function focusThread(t,op=''){
 selected=t.id
 if(variant!==t.panel){variant=t.panel;detail()}
 const action=op==='Edit'?{edit:t.id}:{reply:t.id}
 composeTarget({kind:t.kind,part:t.part,point:t.point,...action},!!op)
 listThreads()
}
function step(n){
 const list=reviewList
 const c=list[list.indexOf(active)+n]
 if(c)inspect(c)
}
inspectBox.onclick=e=>{
 const b=e.target.closest('button')
 if(b?.dataset.thread)return focusThread(threads(active).find(t=>t.id===b.dataset.thread))
 if(b?.dataset.case)return inspect(byId.get(b.dataset.case))
 if(b?.dataset.op){
  const t=threads(active).find(t=>t.id===b.dataset.id)
  if(['Resolve','Reopen'].includes(b.dataset.op)){
   t.closed=!t.closed;t.updated=Date.now();save();refreshCard();listThreads()
   const layer=$('preview').querySelector('.markers')
   if(layer)layer.innerHTML=markers(active,variant)
   return
  }
  return focusThread(t,b.dataset.op)
 }
 if(b?.hasAttribute('data-option')){
  selected=null
  return composeTarget({kind:'option',part:active.options[+b.dataset.option]},true)
 }
 if(e.target.closest('.art'))return pinAt(e)
 if(!b)return
 switch(b.dataset.action){
  case 'close':inspectBox.close();break
  case 'prev':step(-1);break
  case 'next':step(1);break
  case 'logic':case 'layout':case 'new':
   selected=null
   composeTarget(b.dataset.action==='logic'?{kind:'logic'}:layoutTarget(),true)
   listThreads();break
  case 'mark':updateMark(active);break
 }
}
inspectBox.onkeydown=e=>{
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&e.target===$('message')){e.preventDefault();$('composer').requestSubmit();return}
 if(e.target.matches('textarea,input,select'))return
 if(e.key==='ArrowRight')step(1)
 if(e.key==='ArrowLeft')step(-1)
}
inspectBox.onclose=()=>{
 const id=active?.id
 active=null;selected=null
 inspectBox.replaceChildren()
 render()
 const card=$('card-'+id)
 if(card&&(card.getBoundingClientRect().top<80||card.getBoundingClientRect().top>innerHeight-90))card.scrollIntoView({block:'center'})
}
let inboxMode='open'
function inbox(){
 const list=state.threads.filter(t=>inboxMode==='all'||(inboxMode==='resolved')===t.closed).sort((a,b)=>b.updated-a.updated)
 $('inbox').innerHTML='<div class="modalhead"><strong>Comments</strong><span class="push"></span>'+closeButton+'</div><div class="pad"><div class="seg">'+
 ['open','resolved','all'].map(k=>'<button data-status="'+k+'" class="'+(k===inboxMode?'sel':'')+'">'+k[0].toUpperCase()+k.slice(1)+'</button>').join('')+'</div>'+
 (list.map(t=>'<button class="inboxRow" data-thread="'+t.id+'"><span class="row">'+esc(selectedCaseLabel(byId.get(t.caseId)))+'<small class="push">'+(t.closed?'Resolved':'Open')+'</small></span><p>'+esc(t.body)+'</p><span class="muted">'+esc(t.by+' · '+summary(t)+' · '+deviceText(t.panel))+' · '+t.replies.length+' replies</span></button>').join('')||'<p class="empty">No '+(inboxMode==='all'?'':inboxMode+' ')+'comments yet.</p>')+'</div>'
 if(!$('inbox').open)$('inbox').showModal()
}
$('activity').onclick=()=>{inboxMode='open';inbox()}
$('inbox').onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.action==='close')return $('inbox').close()
 if(b.dataset.status){inboxMode=b.dataset.status;return inbox()}
 const t=state.threads.find(t=>t.id===b.dataset.thread)
 if(t){$('inbox').close();inspect(byId.get(t.caseId),{thread:t.id})}
}
const sharing=$('sharing')
$('share').onclick=()=>{
 const actions=[
 ['copy','save','Download annotated board','A standalone HTML copy with all screens, posted comments and review marks.'],
 ['json','download','Export feedback','A small JSON file to send back or merge into another copy.'],
 ['text','file','Download readable notes','A Markdown list of comments, replies, pin locations and rules.'],
 ['merge','export','Import feedback','Combine a feedback JSON file with this board. Existing threads are retained.']]
 sharing.innerHTML='<div class="modalhead"><strong>Share review</strong><span class="push"></span>'+closeButton+'</div><div class="pad"><p class="helper">This board saves in this browser. Changes on separate copies stay local until you exchange files. Attach the exported feedback file to the project chat to discuss your comments.</p>'+
 (Object.keys(drafts).length?'<p class="question">Unposted drafts stay on this device.</p>':'')+
 actions.map(([k,icon,title,sub])=>'<button class="exportRow" data-action="'+k+'">'+ic(icon)+'<span><b>'+title+'</b><span class="muted">'+sub+'</span></span>'+ic('right')+'</button>').join('')+
 '<div id="shareMessage" role="status"></div></div>'
 sharing.showModal()
}
function download(file,body,type){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([body],{type}))
 a.download=file
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function feedback(){
 // Give readers of the JSON the exact wording that prompted each note.
 const context={}
 for(const c of cases){
  if(!threads(c).length&&!done(c))continue
  context[c.id]={section:getGroup(c).title,title:c.title,rule:c.rule,question:c.question}
 }
 return {...state,context}
}
function realNotes(){
 const out=['# Flamme Rouge design review','',cases.filter(done).length+' of '+cases.length+' cases reviewed.']
 for(const c of cases){
  if(!threads(c).length&&!done(c))continue
  out.push('','## '+selectedCaseLabel(c)+(done(c)?' · Reviewed':''),'',c.rule)
  if(c.question)out.push('',c.question)
  for(const t of threads(c)){
   const loc=t.point?' · '+t.point.map(v=>(v*100).toFixed(1)+'%').join(', '):''
   out.push('','### '+summary(t)+' · '+deviceText(t.panel)+loc+' · '+(t.closed?'Resolved':'Open'),'',t.by+' — '+t.body)
   for(const r of t.replies)out.push('',r.by+' — '+r.body)
  }
 }
 return out.join('\n')
}
sharing.onclick=e=>{
 const action=e.target.closest('button')?.dataset.action
 if(!action)return
 const file='Flamme-Rouge-review'
 if(action==='close')return sharing.close()
 if(action==='merge')return $('importer').click()
 if(action==='copy'){
  const json=JSON.stringify({copy:uid(),state}).replaceAll('<','\\u003c')
  const html=original.replace(/(<script id="reviewState"[^>]*>).*?(<\/script>)/s,(_,start,end)=>start+json+end)
  download(file+'.html','<!doctype html>'+html,'text/html')
 }
 if(action==='json')download('Flamme-Rouge-feedback.json',JSON.stringify(feedback(),null,2),'application/json')
 if(action==='text')download('Flamme-Rouge-notes.md',realNotes(),'text/markdown')
 $('shareMessage').textContent='Download prepared. '+state.threads.length+' threads included.'
}
function mergeState(incoming){
 const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{8,70}$/.test(id)
 const validDate=ts=>Number.isSafeInteger(ts)&&ts>0&&ts<8640000000000000
 const message=r=>validId(r.id)&&validDate(r.created)&&typeof r.body==='string'&&r.body.length<=8000&&typeof r.by==='string'&&r.by.length<=50
 if(incoming.version!==version||!Array.isArray(incoming.threads)||!incoming.marks)throw Error()
 const map=new Map(state.threads.map(t=>[t.id,t]))
 const before=map.size
 for(const t of incoming.threads){
  const c=byId.get(t.caseId)
  if(!c||typeof t.panel!=='string'||(c.panel&&t.panel!==c.panel)||!message(t)||!validDate(t.updated)||typeof t.closed!=='boolean'||typeof t.part!=='string'||
   !['logic','layout','option'].includes(t.kind)||!(isScreen(c)?Object.hasOwn(panels,t.panel):panelFor(c)===t.panel)||
   !Array.isArray(t.replies)||!t.replies.every(message)||
   (t.point!==null&&(!Array.isArray(t.point)||t.point.length!==2||!t.point.every(x=>Number.isFinite(x)&&x>=0&&x<=1))))throw Error()
  const current=map.get(t.id)
  if(current&&current.caseId!==t.caseId)throw Error()
  const replies=new Map([...(current?.replies||[]),...t.replies].map(r=>[r.id,r]))
  const newest=!current||current.updated<t.updated?t:current
  map.set(t.id,{...newest,replies:[...replies.values()].sort((a,b)=>a.created-b.created)})
 }
 const marks={...state.marks}
 for(const [id,m] of Object.entries(incoming.marks)){
  if(!byId.has(id)||!validDate(m.at)||typeof m.done!=='boolean')throw Error()
  if(!marks[id]||marks[id].at<m.at)marks[id]=m
 }
 state={version,threads:[...map.values()],marks}
 save()
 render()
 return map.size-before
}
$('importer').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 try{
  if(file.size>5000000)throw Error()
  const added=mergeState(JSON.parse(await file.text()))
  $('shareMessage').textContent='Merged feedback. '+added+' new threads, '+state.threads.length+' total.'
 }catch{$('shareMessage').textContent='Choose a feedback JSON exported by this version of the review board (up to 5 MB).'}
}
density(columns)
save()
Promise.all([document.fonts.load('20px Barlow'),document.fonts.load('20px Race')]).then(render,render)
