import assert from 'node:assert/strict';
import {CACHE_PREFIX,publicCacheKey,savePublicCache,readPublicCache,trimMetadataCache,clearPublicCache,imageAllowed,META_MAX_ENTRIES} from '../src/media_cache.mjs';
class MockStore{store=new Map;get length(){return this.store.size;}key(i){return [...this.store.keys()][i]??null;}getItem(k){return this.store.get(k)??null;}setItem(k,v){this.store.set(k,v);}removeItem(k){this.store.delete(k);}}
const cache=new MockStore();const key=publicCacheKey({category:'Movie',query:'Jailer',page:1});
assert.ok(key.startsWith(CACHE_PREFIX));
assert.equal(savePublicCache(cache,key,{rows:[{title:'Jailer'}]},10000),true);
assert.equal(readPublicCache(cache,key,10001).rows[0].title,'Jailer');
assert.equal(readPublicCache(cache,key,10000000),null,'Old entries are purged');
for(let i=0;i<70;i++)savePublicCache(cache,publicCacheKey({category:'Book',query:String(i)}),{rows:[{title:'Book '+i}]},10000+i);
assert.ok(cache.length<=META_MAX_ENTRIES);
assert.equal(imageAllowed('https://covers.openlibrary.org/b/id/99-M.jpg'),true);
assert.equal(imageAllowed('https://example.net/portrait.jpg'),false);
assert.equal(imageAllowed('javascript:alert(1)'),false);
assert.equal(imageAllowed('https://static.tvmaze.com/uploads/images/medium_portrait/1.jpg'),true);
clearPublicCache(cache);assert.equal(cache.length,0);
console.log('PASS: bounded metadata cache, TTL eviction, clear, and image host restrictions');
