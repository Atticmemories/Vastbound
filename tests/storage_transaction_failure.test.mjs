/* Regression: IDBRequest failures must never falsely commit, and an abort may
   follow a rejected request. Our protocol simulation has no tx.error field.
   Real-origin IndexedDB remains a separate release gate. */
import assert from 'node:assert/strict';
import {openRepository} from '../src/storage.mjs';
import {emptyState,addItem} from '../src/core.mjs';
let writes=0, getCalls=0, closed=0;
const initial=emptyState();
const failures=[];
const onUnhandled=e=>failures.push(e);
process.on('unhandledRejection',onUnhandled);
globalThis.location={origin:'https://vastbound.test',protocol:'https:'};
globalThis.localStorage={getItem:()=>null,setItem:()=>{writes++;}};
const fake={close(){closed++;},objectStoreNames:{contains:()=>true},transaction(names,mode){
 let finished=false;
 const tx={oncomplete:null,onabort:null,onerror:null,abort(){if(!finished){finished=true;queueMicrotask(()=>tx.onabort?.());}},objectStore(){return {get(){
  const req={result:null,error:null,onsuccess:null,onerror:null};
  queueMicrotask(()=>{
   if(mode==='readwrite' && getCalls++===0){
    req.error=new Error('Simulated IDBRequest read failure');
    req.onerror?.({target:req});
    tx.onerror?.({target:req});
    tx.abort();
   }else{
    req.result={revision:0,state:initial,savedAt:new Date().toISOString()};
    req.onsuccess?.({target:req});
    queueMicrotask(()=>{if(!finished){finished=true;tx.oncomplete?.();}});
   }
  });return req;
 }};}};
 return tx;
}};
globalThis.indexedDB={open(){const req={result:fake,onsuccess:null,onerror:null,onupgradeneeded:null};queueMicrotask(()=>req.onsuccess?.());return req;}};
try{
 const opened=await openRepository();
 await assert.rejects(opened.repo.commit(addItem(opened.state,{title:'Should not save',type:'Movie'})),/Simulated IDBRequest read failure/);
 assert.equal(opened.repo.revision,0,'failed commit must not advance revision');
 assert.equal(writes,0,'failed commit must not update the compatibility mirror');
 await new Promise(resolve=>setTimeout(resolve,10));
 assert.deepEqual(failures,[],'later transaction abort must not cause unhandled promise rejection');
 opened.repo.close();assert.equal(closed,1);
 console.log('PASS: request-error + subsequent transaction-abort does not report a save or leak an unhandled rejection');
}finally{process.off('unhandledRejection',onUnhandled);}
