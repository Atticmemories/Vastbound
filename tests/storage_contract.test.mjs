/* In-memory IndexedDB contract simulator for testing the repository protocol.
   This checks revision/transaction logic, not a claim of real-browser IDB verification. */
import assert from 'node:assert/strict';
import {emptyState,addItem,validateImport} from '../src/core.mjs';
import {openRepository,STORAGE_KEY} from '../src/storage.mjs';
const local=new Map();
globalThis.localStorage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,String(v)),removeItem:k=>local.delete(k)};
class FakeDatabase{
 constructor(){this.maps=new Map();this.objectStoreNames={contains:name=>this.maps.has(name)};}
 createObjectStore(name){this.maps.set(name,new Map());}
 close(){}
 transaction(names){const db=this;let pending=0,abort=false,completeTimer=null;const tx={oncomplete:null,onabort:null,onerror:null,error:null,objectStore(name){const map=db.maps.get(name);const send=(fn)=>{pending++;clearTimeout(completeTimer);const req={onsuccess:null,onerror:null,result:null,error:null};setTimeout(()=>{try{if(abort)return;req.result=fn();req.onsuccess?.({target:req});}catch(error){req.error=error;req.onerror?.({target:req});}finally{pending--;tick();}},0);return req;};return {
 get:key=>send(()=>structuredClone(map.get(key))),
 put:(value,key)=>send(()=>{map.set(key??value.revision,structuredClone(value));return key;}),
 getAll:()=>send(()=>[...map.values()].map(x=>structuredClone(x))),
 openCursor(_range,direction){let keys=null;let index=0;pending++;clearTimeout(completeTimer);const req={onsuccess:null,onerror:null,result:null};const emit=()=>setTimeout(()=>{if(abort)return;if(keys===null)keys=[...map.keys()].sort((a,b)=>direction==='prev'?b-a:a-b);const key=keys[index++];req.result=key===undefined?null:{key,value:structuredClone(map.get(key)),delete:()=>map.delete(key),continue:()=>emit()};if(key===undefined){pending--;tick();}req.onsuccess?.({target:req});},0);emit();return req;}
 };},abort(){abort=true;clearTimeout(completeTimer);tx.onabort?.();}};
 function tick(){if(pending===0&&!abort){completeTimer=setTimeout(()=>{if(pending===0&&!abort)tx.oncomplete?.();},0);}}
 return tx;}
}
const fake=new FakeDatabase();
globalThis.indexedDB={open(){const req={onsuccess:null,onerror:null,onupgradeneeded:null,result:fake};setTimeout(()=>{req.onupgradeneeded?.();req.onsuccess?.();},0);return req;}};
let previous=addItem(emptyState(),{title:'Old Universe',type:'Book'});
local.set('universe-lab-local-v1',JSON.stringify(previous));
const first=await openRepository();
assert.equal(first.mode,'indexeddb');
assert.equal(first.state.items.length,1,'migrated legacy library');
assert.equal(first.repo.revision,0);
const changed=addItem(first.state,{title:'New Universe',type:'Game'});
await first.repo.commit(changed);
assert.equal(first.repo.revision,1);
assert.equal((await first.repo.read()).state.items.length,2);
const records=await first.repo.history();
assert.equal(records[0].revision,0);
const snapshot=await first.repo.snapshot(0);
assert.equal(snapshot.items.length,1);
const stale=await openRepository();assert.equal(stale.repo.revision,1);
await first.repo.commit(addItem(changed,{title:'Third Universe',type:'Movie'}));
await assert.rejects(stale.repo.commit(addItem(stale.state,{title:'Wrong Revision',type:'Music'})),/different tab/);
assert.equal((await stale.repo.read()).state.items.length,3);
await first.repo.commit(snapshot);
assert.equal((await first.repo.read()).state.items.length,1,'snapshot restored as new revision');
assert.equal(validateImport(JSON.parse(local.get(STORAGE_KEY))).items.length,1,'compatibility mirror updated');
const backups=await first.repo.history();assert.ok(backups.length>=2);
// Test count and total-byte retention on the same protocol simulator.
for(let j=0;j<15;j++){
 const updated=addItem((await first.repo.read()).state,{title:'Revision '+j,type:'Game'});
 await first.repo.commit(updated);
}
assert.ok((await first.repo.history()).length<=12,'history is bounded by 12 revisions');
fake.maps.get('history').set(-1,{revision:-1,state:emptyState(),savedAt:new Date().toISOString(),sizeBytes:99_000_000});
await first.repo.commit(addItem((await first.repo.read()).state,{title:'After oversized snapshot',type:'Book'}));
assert.ok(!(await first.repo.history()).some(h=>h.revision===-1),'oversized old history is removed');
// Large collections must still save to the primary store without forcing a
// potentially quota-exhausting second full-state snapshot.
const seed=(await first.repo.read()).state;
const template=seed.items[0];
const heavy={...seed,items:[...seed.items]};
const longNote='x'.repeat(500);
for(let j=0;j<22500;j++)heavy.items.push({...template,id:'heavy-'+j,title:'Huge shelf title '+j,note:longNote});
await first.repo.commit(heavy); // existing small state becomes a snapshot
await first.repo.commit({...heavy,settings:{...heavy.settings,tone:'minimal'}});
assert.equal(first.repo.snapshotSkipped,true,'too-large prior revision skips local snapshot rather than failing the main save');
assert.equal((await first.repo.read()).state.items.length,heavy.items.length,'large primary library persisted');
first.repo.close();stale.repo.close();
delete globalThis.indexedDB;
const fallback=await openRepository();assert.equal(fallback.mode,'localStorage');
const state=addItem(fallback.state,{title:'Offline fallback',type:'Manga'});
await fallback.repo.commit(state);assert.equal((await fallback.repo.read()).state.items.length,state.items.length);
assert.equal((await fallback.repo.history()).length,0);
console.log('PASS: simulated IndexedDB atomic revision checks, legacy migration, snapshot recovery, and fallback storage');
