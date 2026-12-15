// Snapshot sections are emitted by sources.py. Manual snapshots may be a simple ranked list.
export function groups(value){
 const result={}
 let group
 for(const line of value.split('\n')){
  if(['Podium','GC','Points','Mountains','Youth','World Cup'].includes(line))group=result[line]=[]
  else if(group&&line.trim())group.push(line)
 }
 if(!result.Podium)result.Podium=value.split('\n').filter(line=>/^\d+[.]?\s/.test(line)).slice(0,3)
 return result
}
