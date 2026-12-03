/* Vastbound Connections: explicit, local, directed relationships. No guessed links.
 * A stored edge lives on its source title; reverse labels are derived at display time.
 * Provider metadata is not treated as proof of relationships.
 */
export const CONNECTION_KINDS=Object.freeze({
 sequel:['Next sequel','Preceded by'],
 prequel:['Earlier prequel','Followed by'],
 franchise:['Same franchise','Same franchise'],
 adaptation:['Adaptation of this work','Based on this work'],
 edition:['Another edition','Another edition'],
 season:['Next season','Previous season'],
 spinoff:['Spin-off of this work','Origin of spin-off'],
 remake:['Remake of this work','Earlier version']
});
export function normalizeConnections(input,selfId=''){
 if(input==null)return [];
 if(!Array.isArray(input)||input.length>80)throw new Error('Invalid connected titles (maximum 80).');
 const seen=new Set();
 return input.map(edge=>{
  if(!edge||typeof edge!=='object'||Array.isArray(edge))throw new Error('Invalid title connection.');
  const id=typeof edge.id==='string'?edge.id.trim():'';
  if(!id||id.length>100||id===selfId||!Object.hasOwn(CONNECTION_KINDS,edge.kind)||seen.has(id))throw new Error('Invalid, duplicate or self-referencing title connection.');
  seen.add(id);return {id,kind:edge.kind};
 });
}
export function connectionsFor(state,id){
 const index=new Map(state.items.map(x=>[x.id,x]));
 if(!index.has(id))return [];
 const edges=[];
 for(const item of state.items){
  for(const edge of item.connections||[]){
   if(item.id===id&&index.has(edge.id))edges.push({id:edge.id,title:index.get(edge.id).title,type:index.get(edge.id).type,kind:edge.kind,label:CONNECTION_KINDS[edge.kind][0],direction:'out'});
   else if(edge.id===id)edges.push({id:item.id,title:item.title,type:item.type,kind:edge.kind,label:CONNECTION_KINDS[edge.kind][1],direction:'in'});
  }
 }
 return edges.sort((a,b)=>a.kind.localeCompare(b.kind)||a.title.localeCompare(b.title));
}
// Traverse the user's explicitly linked media graph; this never makes up a
// franchise relation, uses external requests, or crosses into unsaved records.
export function connectedUniverse(state,rootId,limit=100){
 if(!state.items.some(item=>item.id===rootId))return [];
 const visited=new Set([rootId]),queue=[{id:rootId,depth:0}],out=[];
 for(let i=0;i<queue.length&&out.length<limit;i++){
  const node=queue[i];
  for(const edge of connectionsFor(state,node.id)){
   if(visited.has(edge.id))continue;
   visited.add(edge.id);queue.push({id:edge.id,depth:node.depth+1});
   out.push({...edge,depth:node.depth+1,label:node.depth===0?edge.label:`Connected through ${state.items.find(x=>x.id===node.id)?.title||'another title'}`});
   if(out.length>=limit)break;
  }
 }
 return out;
}
export function linkTitles(state,fromId,toId,kind,date=new Date()){
 if(!Object.hasOwn(CONNECTION_KINDS,kind))throw new Error('Choose a valid relationship.');
 const from=state.items.find(x=>x.id===fromId),to=state.items.find(x=>x.id===toId);
 if(!from||!to||fromId===toId)throw new Error('Choose two different saved titles.');
 if(connectionsFor(state,fromId).some(x=>x.id===toId))throw new Error('These titles are already linked. Unlink them before changing their relationship.');
 const list=normalizeConnections([...(from.connections||[]),{id:toId,kind}],fromId);
 // updateItem is responsible for atomic state creation and the activity ledger.
 return updateConnectionState(state,fromId,list,date);
}
export function unlinkTitles(state,a,b,date=new Date()){
 if(!state.items.some(x=>x.id===a)&&!state.items.some(x=>x.id===b))throw new Error('Neither title exists.');
 const items=state.items.map(item=>({...item,connections:(item.connections||[]).filter(edge=>!(item.id===a&&edge.id===b)&&!(item.id===b&&edge.id===a))}));
 const changed=items.some((item,i)=>item.connections.length!==(state.items[i].connections||[]).length);
 if(!changed)return state;
 // Preserve tracking and ratings. Relation changes are explicit, dated updates.
 const stamp=date.toISOString(),changedIds=items.filter((x,i)=>x.connections.length!==(state.items[i].connections||[]).length).map(x=>x.id);
 return {...state,items:items.map(x=>changedIds.includes(x.id)?{...x,updatedAt:stamp}:x),events:[...state.events,...changedIds.map(itemId=>({id:connectionEventId(),itemId,action:'updated',at:stamp,fields:['connections']}))]};
}
export function pruneConnections(items,removedIds){
 const removed=new Set(removedIds);
 return items.filter(x=>!removed.has(x.id)).map(x=>({...x,connections:(x.connections||[]).filter(edge=>!removed.has(edge.id))}));
}
// In modular source, core attaches the update implementation before use through
// the single canonical updateItem operation; no shadow media store is created.
let connectionUpdate=null;
export function setConnectionUpdate(fn){connectionUpdate=fn;}
function updateConnectionState(state,id,connections,date){if(!connectionUpdate)throw new Error('Connection storage is unavailable.');return connectionUpdate(state,id,{connections},date);}
function connectionEventId(){return (globalThis.crypto?.randomUUID?.()||'c-'+Math.random().toString(36).slice(2));}
