// Coordinates stay in the same design space as the editable layers.
const overlay=$('feedback')
let stroke
function point(e){
 const b=frame.getBoundingClientRect()
 return [round(clamp((e.clientX-b.left)*800/b.width,0,800)),round(clamp((e.clientY-b.top)*screen.height/b.height,0,screen.height))]
}
function drawStroke(target,points){
 return svg(target,'polyline',{points:points.join(' '),fill:'none',stroke:'#ff4265','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round'})
}
function marks(target,d,items,height){
 for(const path of d?.strokes||[])drawStroke(target,path)
 for(const [index,c] of (d?.comments||[]).entries()){
   const layer=items.find(i=>i.id===c.layer)
   const x=clamp(c.x+(layer?layer.x-c.left:0),16,784),y=clamp(c.y+(layer?layer.y-c.top:0),16,height-16)
   const pin=svg(target,'g',{'data-pin':index,transform:'translate('+x+' '+y+')'})
   svg(pin,'circle',{r:14,fill:'#c92351',stroke:'white','stroke-width':2})
   svg(pin,'text',{'font-size':15,'font-family':'Arial','font-weight':700,'text-anchor':'middle',y:5,fill:'white'}).textContent=index+1
   svg(pin,'title').textContent=c.text
 }
}
function refreshFeedback(){
 overlay.replaceChildren()
 const d=project[key]
 if(!original)marks(overlay,d,layers,screen.height)
 const list=$('comments')
 list.replaceChildren()
 list.hidden=original||!d?.comments?.length
 for(const [i,c] of (d?.comments||[]).entries()){
   const b=make(list,'button')
   make(b,'b',(i+1)+' · '+c.label)
   make(b,'span',c.text)
   b.onclick=()=>pinDialog(c,i)
 }
 $('clearInk').hidden=original||!d?.strokes?.length
}
function pinDialog(c,index){
 const editing=index!==undefined
 const box=document.createElement('div')
 make(box,'b',c.label)
 const note=make(box,'textarea')
 note.id='pinText';note.rows=5;note.required=true;note.maxLength=8000
 note.placeholder='What would you change here?'
 note.value=c.text||''
 if(editing){
   const remove=make(box,'button','Delete comment')
   remove.type='button'
   remove.onclick=()=>{$('dialog').close('cancel');change(()=>entry().comments.splice(index,1))}
 }
 dialog(editing?'Comment '+(index+1):'Pin a comment',box,editing?'Save':'Add comment',()=>{
   if(!note.value.trim())return
   change(()=>{
     const comments=entry().comments??=[]
     comments[editing?index:comments.length]={...c,text:note.value.trim()}
   })
 })
 note.focus()
 note.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))$('ok').click()}
}
function beginMark(e){
 const pin=e.target.closest('[data-pin]')
 if(pin){
   const index=Number(pin.dataset.pin)
   pinDialog(project[key].comments[index],index)
   return true
 }
 if(!['comment','draw'].includes(mode))return false
 e.preventDefault()
 const [x,y]=point(e)
 if(mode==='comment'){
   const i=layers.find(item=>item.id===e.target.closest('[data-id]')?.dataset.id)
   pinDialog({x,y,panel,...(i?{layer:i.id,left:i.x,top:i.y,label:i.block+' · '+i.name+(i.text?' · '+i.text:'')}:{label:'Screen'})})
 }else{
   const points=[[x,y]]
   stroke={id:e.pointerId,points,line:drawStroke(overlay,points)}
   frame.setPointerCapture(e.pointerId)
 }
 return true
}
function inkMove(e){
 if(!stroke||stroke.id!==e.pointerId)return
 const p=point(e),q=stroke.points.at(-1)
 if(Math.hypot(p[0]-q[0],p[1]-q[1])<1.3)return
 stroke.points.push(p)
 stroke.line.setAttribute('points',stroke.points.join(' '))
}
function endInk(cancel=false){
 if(!stroke)return
 const {points}=stroke
 stroke=null
 if(cancel||points.length<2){refreshFeedback();return}
 change(()=>{(entry().strokes??=[]).push(points)})
}
function annotations(v,sc){
 const comments=v.comments??[],strokes=v.strokes??[]
 const coord=([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=800&&y>=0&&y<=sc.height
 if(!Array.isArray(comments)||!comments.every(c=>c&&typeof c.label==='string'&&typeof c.text==='string'&&coord([c.x,c.y])&&
   (!c.layer||typeof c.layer==='string'&&Number.isFinite(c.left)&&Number.isFinite(c.top))))throw Error('Invalid comment')
 if(!Array.isArray(strokes)||!strokes.every(s=>Array.isArray(s)&&s.every(p=>Array.isArray(p)&&p.length===2&&coord(p))))throw Error('Invalid stroke')
 return {comments,strokes}
}
$('gallery').onclick=showBoard
$('comment').onclick=()=>switchMode('comment')
$('draw').onclick=()=>switchMode('draw')
$('clearInk').onclick=()=>change(()=>entry().strokes=[])
