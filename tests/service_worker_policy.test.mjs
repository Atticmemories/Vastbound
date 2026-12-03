import assert from 'node:assert/strict';
import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const handlers={};const stored=[];
const scope={
 self:{registration:{scope:'https://example.test/vastbound/'},location:{origin:'https://example.test'},addEventListener:(name,cb)=>handlers[name]=cb,skipWaiting(){},clients:{claim(){}}},
 caches:{open:async()=>({addAll:async()=>{},put:async(req)=>stored.push(req.url)}),keys:async()=>[],match:async()=>null,delete:async()=>{}},
 URL,Response,fetch:async()=>({ok:true,clone(){return this;}}),console,
};
vm.runInNewContext(source,scope);
let result=null;const event=(url,method='GET')=>({request:{url,method},respondWith:x=>result=x});
handlers.fetch(event('https://example.test/vastbound/api/private-records'));
assert.equal(result,null,'API endpoints must not be routed through the offline cache');
handlers.fetch(event('https://example.test/vastbound/index.html?token=private'));
assert.equal(result,null,'Query-string requests must not be cached');
handlers.fetch(event('https://elsewhere.test/vastbound/index.html'));
assert.equal(result,null,'Third-party content must not be cached');
handlers.fetch(event('https://example.test/vastbound/src/core.mjs'));
assert.ok(result,'Shell module is handled');
await result;
await new Promise(resolve=>setTimeout(resolve,0));
assert.deepEqual(stored,['https://example.test/vastbound/src/core.mjs']);
console.log('PASS: service worker caches only its allowlisted application shell, not private/API or tokenized requests');
