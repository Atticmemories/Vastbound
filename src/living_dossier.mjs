/** Vastbound Living Dossier. Pure local-domain helpers; no outside telemetry. */
export const QUEUE_FLAGS=Object.freeze(['watchlist','wishlist','backlog']);
export const DOSSIER_DOCKS=Object.freeze(['right','bottom','left','overlay','off']);
export function normalizeQueues(queues){
 if(!Array.isArray(queues))return [];
 return QUEUE_FLAGS.filter(flag=>queues.includes(flag));
}
export function normalizeDossierDock(value){return DOSSIER_DOCKS.includes(value)?value:'right';}
export function dossierSequence(items,id){
 const match=items.find(x=>x.id===id);
 if(!match)return [];
 return items.filter(x=>x.type===match.type).map(x=>x.id);
}
export function dossierNeighbor(ids,current,step){
 const i=ids.indexOf(current);
 return i<0||i+step<0||i+step>=ids.length?null:ids[i+step];
}
// Recommendations are only existing saved titles, and never share data with providers.
// The display explains exact, verifiable genre intersections; no imaginary similarity.
export function localRelated(items,item,settings={},max=6){
 if(settings.discoveryMode==='off')return [];
 const genres=new Set(String(item.genre||'').toLowerCase().split(',').map(v=>v.trim()).filter(Boolean));
 return items.filter(x=>x.id!==item.id&&x.status!=='Dropped').map(x=>{
  const intersection=String(x.genre||'').toLowerCase().split(',').map(v=>v.trim()).filter(g=>genres.has(g));
  const sameMedium=x.type===item.type;
  const score=intersection.length*5+(sameMedium?2:0)+(x.favorite?1:0);
  const reason=intersection.length?`Shared genre: ${intersection.join(', ')}`:sameMedium?`Also in your ${item.type} collection`:'';
  return {...x,reason,relatedScore:score};
 }).filter(x=>x.relatedScore>0).sort((a,b)=>b.relatedScore-a.relatedScore||a.title.localeCompare(b.title)).slice(0,max);
}
