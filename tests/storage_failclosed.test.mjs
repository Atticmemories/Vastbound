import assert from 'node:assert/strict';
import {openRepository,STORAGE_KEY} from '../src/storage.mjs';
import {addItem,emptyState} from '../src/core.mjs';
let current=JSON.stringify(addItem(emptyState(),{type:'Movie',title:'A stale mirror'}));
let writes=0;
globalThis.localStorage={getItem:k=>k===STORAGE_KEY?current:null,setItem:(k,v)=>{writes++;current=v;}};
globalThis.location={origin:'https://vastbound.example',protocol:'https:'};
globalThis.indexedDB={open(){const req={error:new Error('Storage temporarily unavailable'),onerror:null};queueMicrotask(()=>req.onerror?.());return req;}};
await assert.rejects(openRepository(),/database could not be opened; fallback data may be out of date/i);
assert.equal(writes,0,'failed database open must not initialize or overwrite the stale mirror');
assert.equal(JSON.parse(current).items.length,1);
// A missing IndexedDB API, not a failure opening the primary store, is a valid explicit fallback.
delete globalThis.indexedDB;
const result=await openRepository();
assert.equal(result.mode,'localStorage');
assert.equal(result.state.items.length,1);
result.repo.close();
console.log('PASS: primary IndexedDB error fails closed on hosted origin; only explicit compatibility fallback is allowed');
