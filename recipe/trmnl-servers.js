// The shared recipe is meant for TRMNL's own servers. They publish their addresses
// and change them from time to time, so the list is kept in D1 and refreshed here.
const source='https://trmnl.com/api/ips'
const fresh=6*3600,retry=300
let held

// An address as a number plus its length in bits, or null when it is not one.
export function address(text){
  if(/^\d{1,3}(\.\d{1,3}){3}$/.test(text)){
    const parts=text.split('.').map(Number)
    return parts.every(n=>n<256)?{bits:32,n:parts.reduce((n,p)=>(n<<8n)+BigInt(p),0n)}:null
  }
  if(!/^[\da-f:]{2,39}$/i.test(text)||!text.includes(':'))return null
  const halves=text.split('::')
  if(halves.length>2)return null
  const [head,tail]=halves.map(h=>h?h.split(':'):[])
  const missing=8-head.length-(tail?.length||0)
  if(tail?missing<1:missing)return null
  const groups=[...head,...Array(tail?missing:0).fill('0'),...(tail||[])]
  return groups.every(g=>/^[\da-f]{1,4}$/i.test(g))?{bits:128,n:groups.reduce((n,g)=>(n<<16n)+BigInt('0x'+g),0n)}:null
}
// Entries are single addresses or ranges such as 2a01:4f8::/64. A range wider than
// any one provider hands out is a mistake in the list and would let everybody in.
function range(entry){
  const [ip,size]=entry.split('/')
  const a=address(ip),length=size===undefined?a?.bits:Number(size)
  return a&&Number.isInteger(length)&&length<=a.bits&&length>=(a.bits===32?16:32)?{...a,length}:null
}
export function listed(ip,entries){
  const a=address(ip||'')
  return !!a&&entries.some(entry=>{
    const r=range(entry)
    return !!r&&r.bits===a.bits&&(r.n>>BigInt(r.bits-r.length))===(a.n>>BigInt(r.bits-r.length))
  })
}
export function readList(data){
  const found=new Set(),walk=v=>{
    if(typeof v==='string'){if(range(v.trim()))found.add(v.trim())}
    else if(v&&typeof v==='object')Object.values(v).forEach(walk)
  }
  walk(data)
  return [...found]
}

async function refresh(db,now,load){
  // One display at a time asks, and never more often than every five minutes.
  const turn=await db.prepare('UPDATE trmnl_servers SET tried=?1 WHERE id=1 AND tried<=?1-?2 RETURNING id').bind(now,retry).first()
  if(!turn)return null
  try{
    const answer=await load(source,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(4000)})
    const list=answer.ok?readList(await answer.json()):[]
    if(!list.length||list.length>500)return null
    await db.prepare('UPDATE trmnl_servers SET checked=?,list=? WHERE id=1').bind(now,JSON.stringify(list)).run()
    return {read:now,checked:now,list}
  }catch{return null}
}

// True or false, or null while no list has ever been read.
export async function fromTrmnl(ip,db,ctx,{now=Math.floor(Date.now()/1000),load=(...a)=>fetch(...a)}={}){
  if(!held||now-held.read>600||now<held.read){
    const row=await db.prepare('SELECT checked,list FROM trmnl_servers WHERE id=1').bind().first()
    held={read:now,checked:row?.checked||0,list:JSON.parse(row?.list||'[]')}
  }
  if(listed(ip,held.list)){
    if(now-held.checked>=fresh){
      const job=refresh(db,now,load).then(next=>{if(next)held=next})
      if(ctx)ctx.waitUntil(job)
      else await job
    }
    return true
  }
  // A server nobody knows yet may be new, so read the list again before saying no.
  held=await refresh(db,now,load)||held
  return held.list.length?listed(ip,held.list):null
}
export const forget=()=>{held=null}

// TRMNL_ONLY is "on" to refuse everybody else, or "log" to only count them.
export async function admitted(request,db,env,ctx,options){
  if(!['on','log'].includes(env.TRMNL_ONLY))return true
  const known=await fromTrmnl(request.headers.get('CF-Connecting-IP'),db,ctx,options)
  if(env.TRMNL_ONLY==='on')return known!==false
  await db.prepare(`INSERT INTO trmnl_polls VALUES(date('now'),?,1)
    ON CONFLICT(day,listed) DO UPDATE SET polls=polls+1`).bind(known===null?'no list':known?'yes':'no').run()
  return true
}
