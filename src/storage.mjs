/* Vastbound local-first repository: atomic IndexedDB snapshots with revision checks.
   LocalStorage is a compatibility fallback when IndexedDB is unavailable.
   Neither medium is off-device backup or multi-device sync. */
import {emptyState,validateImport} from './core.mjs';
export const STORAGE_KEY='vastbound-local-v1';
const LEGACY_KEY='universe-lab-local-v1';
const DATABASE='vastbound-records-v2';
const MAX_HISTORY=12;
const HISTORY_BYTE_BUDGET=24_000_000;
const SINGLE_SNAPSHOT_LIMIT=12_000_000;
const request = req => new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('Database request failed'));});
function complete(tx){
 let requestError=null;
 const completion=new Promise((resolve,reject)=>{
  tx.oncomplete=()=>resolve();
  tx.onerror=e=>{requestError=e?.target?.error||requestError;}; // Do not cancel default IDB abort behavior.
  tx.onabort=()=>reject(requestError||tx.error||new Error('Database transaction aborted'));
 });
 // An individual IDBRequest may reject before the transaction abort event.
 // Keep a rejection observer attached even if the caller exits that path early.
 completion.catch(()=>{});
 return completion;
}
function connect(){return new Promise((resolve,reject)=>{
 let settled=false;
 if(!('indexedDB' in globalThis)){reject(new Error('IndexedDB unavailable'));return;}
 const req=indexedDB.open(DATABASE,1);
 req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('main'))db.createObjectStore('main');if(!db.objectStoreNames.contains('history'))db.createObjectStore('history',{keyPath:'revision'});};
 req.onsuccess=()=>{const db=req.result;if(settled){db.close();return;}settled=true;db.onversionchange=()=>db.close();resolve(db);};
 req.onerror=()=>{if(!settled){settled=true;reject(req.error||new Error('Cannot open browser database'));}};
 req.onblocked=()=>{if(!settled){settled=true;reject(new Error('Database upgrade blocked by another open tab'));}};
 });}
function legacyLoad(){
 for(const key of [STORAGE_KEY,LEGACY_KEY]){
  const raw=localStorage.getItem(key);
  if(raw){const state=validateImport(JSON.parse(raw),{preserveDemo:true});return state;}
 }
 return emptyState();
}
export async function openRepository(){
 let db,mode='indexeddb',revision=0,state,fallbackFingerprint=null,snapshotSkipped=false;
 const idbMissing=!('indexedDB' in globalThis);
 const isolatedOrigin=globalThis.location?.origin==='null'||globalThis.location?.protocol==='file:';
 try {
  db=await connect();
  const tx=db.transaction('main','readonly');
  const record=await request(tx.objectStore('main').get('current'));
  if(record){state=validateImport(record.state,{preserveDemo:true});revision=record.revision;}
  else {
   state=legacyLoad();
   const init=db.transaction('main','readwrite');const done=complete(init);
   init.objectStore('main').put({revision:0,state,savedAt:new Date().toISOString()},'current');await done;
  }
 }catch(error){
  if(db){db.close();throw error;} // Corrupt IDB never silently overwrites valid records.
  // Never silently substitute a stale localStorage mirror when the real origin's
  // database may still contain newer records (quota/permission/crash/upgrade error).
  // Opaque file/controlled-test origins and browsers without IDB use compatibility mode.
  if(!idbMissing&&!isolatedOrigin)throw new Error('The browser database could not be opened; fallback data may be out of date. No records were overwritten. '+(error?.message||'Database unavailable'));
  mode='localStorage';
  try{state=legacyLoad();fallbackFingerprint=localStorage.getItem(STORAGE_KEY);}catch(parseError){throw new Error('Existing browser backup is invalid. Nothing has been overwritten: '+parseError.message);}
 }
 const repo={
  get mode(){return mode;},
  get revision(){return revision;},
  get snapshotSkipped(){return snapshotSkipped;},
  async read(){
   if(mode==='localStorage'){state=legacyLoad();fallbackFingerprint=localStorage.getItem(STORAGE_KEY);return {state,revision};}
   const tx=db.transaction('main','readonly');const x=await request(tx.objectStore('main').get('current'));
   if(!x)throw new Error('Database record is unexpectedly missing.');
   state=validateImport(x.state,{preserveDemo:true});revision=x.revision;return {state,revision};
  },
  async commit(next){
   const safe=validateImport(next,{preserveDemo:true});
   if(mode==='localStorage'){
    try{
     if(localStorage.getItem(STORAGE_KEY)!==fallbackFingerprint)throw new Error('A different tab updated your fallback library. Reload before saving to avoid overwriting changes.');
     const serialized=JSON.stringify(safe);localStorage.setItem(STORAGE_KEY,serialized);fallbackFingerprint=serialized;revision++;state=safe;return revision;
    }
    catch(e){throw new Error('Browser storage write failed. Your previous records are unchanged. '+e.message);}
   }
   const tx=db.transaction(['main','history'],'readwrite');const done=complete(tx);
   const main=tx.objectStore('main'),history=tx.objectStore('history');
   try{
    const prior=await request(main.get('current'));
    if(!prior||prior.revision!==revision){tx.abort();try{await done;}catch{};throw new Error('A different tab updated your library. Changes were not saved. Reload the updated library and retry.');}
    const nextRevision=revision+1;
    // Full historical snapshots multiply storage usage. Bound both individual
    // snapshot size and rolling total so backups do not exhaust IDB quota.
    const previousBytes=new TextEncoder().encode(JSON.stringify(prior.state)).byteLength;
    const omitSnapshot=previousBytes>SINGLE_SNAPSHOT_LIMIT;
    if(!omitSnapshot)history.put({revision:prior.revision,state:prior.state,savedAt:prior.savedAt,sizeBytes:previousBytes});
    main.put({revision:nextRevision,state:safe,savedAt:new Date().toISOString()},'current');
    // Newest first: retain 12 snapshots max, bounded to 24 MB combined.
    const cursorRequest=history.openCursor(null,'prev');let retained=0,totalBytes=0;
    cursorRequest.onsuccess=e=>{
      const cursor=e.target.result;if(!cursor)return;
      const size=Number.isSafeInteger(cursor.value.sizeBytes)?cursor.value.sizeBytes:new TextEncoder().encode(JSON.stringify(cursor.value.state)).byteLength;
      if(size>SINGLE_SNAPSHOT_LIMIT||retained>=MAX_HISTORY||totalBytes+size>HISTORY_BYTE_BUDGET)cursor.delete();
      else{retained++;totalBytes+=size;}
      cursor.continue();
    };
    await done;
    revision=nextRevision;state=safe;snapshotSkipped=omitSnapshot;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(safe));}catch{} // Secondary mirror is best effort.
    return revision;
   }catch(e){try{tx.abort();}catch{/* Transaction already completed or aborted. */}throw e;}
  },
  async history(){
   if(mode!=='indexeddb')return [];
   const tx=db.transaction('history','readonly');const records=await request(tx.objectStore('history').getAll());
   return records.sort((a,b)=>b.revision-a.revision).map(x=>({revision:x.revision,savedAt:x.savedAt,items:x.state.items.length}));
  },
  async snapshot(rev){
   if(mode!=='indexeddb')throw new Error('Browser snapshot history is not supported in fallback mode.');
   const tx=db.transaction('history','readonly');const item=await request(tx.objectStore('history').get(rev));
   if(!item)throw new Error('Snapshot no longer available.');
   return validateImport(item.state,{preserveDemo:true});
  },
  close(){db?.close();}
 };
 return {repo,state,revision,mode};
}
