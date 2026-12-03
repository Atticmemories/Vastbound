/* Managed, temporary public metadata cache. Never contains user items/notes/history.
 * sessionStorage is best effort (including file:// fallback), explicitly bounded,
 * and never needed for the primary library to work. Image eviction is in sw.js.
 */
export const CACHE_PREFIX='vastbound-public-v1:';
export const META_TTL_MS=45*60*1000;
export const META_MAX_ENTRIES=24;
export const META_MAX_BYTES=950000;
export function imageAllowed(url){
 try{const u=new URL(url);return u.protocol==='https:'&&(
  u.hostname==='covers.openlibrary.org'||u.hostname==='static.tvmaze.com'||u.hostname.endsWith('.tvmaze.com')&&u.hostname!=='api.tvmaze.com'
 );}catch{return false;}
}
const readAll=(storage)=>{const out=[];if(!storage)return out;for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.startsWith(CACHE_PREFIX)){try{const value=JSON.parse(storage.getItem(key));out.push({key,...value});}catch{storage.removeItem(key);}}}return out;};
export function trimMetadataCache(storage,now=Date.now()){
 if(!storage)return {entries:0,bytes:0};
 let rows=readAll(storage).sort((a,b)=>b.savedAt-a.savedAt);
 for(const entry of rows){if(!Number.isFinite(entry.savedAt)||now-entry.savedAt>META_TTL_MS||entry.savedAt>now+60000)storage.removeItem(entry.key);}
 rows=readAll(storage).sort((a,b)=>b.savedAt-a.savedAt);
 let total=0;for(let i=0;i<rows.length;i++){const size=(storage.getItem(rows[i].key)||'').length*2;total+=size;if(i>=META_MAX_ENTRIES||total>META_MAX_BYTES){storage.removeItem(rows[i].key);total-=size;}}
 return {entries:readAll(storage).length,bytes:total};
}
export function publicCacheKey({category,query='',page=1,mode='search',provider='default'}){return CACHE_PREFIX+encodeURIComponent([category,query.toLowerCase().trim(),page,mode,provider].join('||'));}
export function readPublicCache(storage,key,now=Date.now()){
 try{const raw=storage?.getItem(key);if(!raw)return null;const record=JSON.parse(raw);if(!Array.isArray(record.rows)||now-record.savedAt>META_TTL_MS||record.savedAt>now+60000){storage.removeItem(key);return null;}return record.payload??null;}catch{return null;}
}
export function savePublicCache(storage,key,payload,now=Date.now()){
 try{if(!storage||!Array.isArray(payload?.rows))return false;const contents=JSON.stringify({savedAt:now,rows:payload.rows,payload});if(contents.length*2>175000)return false;storage.setItem(key,contents);trimMetadataCache(storage,now);return true;}catch{return false;}
}
export function clearPublicCache(storage){if(!storage)return;for(const row of readAll(storage))storage.removeItem(row.key);}
export function publicCacheSummary(storage){return trimMetadataCache(storage);}
