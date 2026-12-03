import assert from 'node:assert/strict';
import {federatedSearch,searchProviders,initialSearchState} from '../src/multi_search.mjs';
const page=(data,status=200)=>({ok:status===200,status,json:async()=>data});
const calls=[];
const movieFetch=async url=>{
 const u=new URL(url);calls.push(u);
 if(u.hostname==='itunes.apple.com')return page({results:[{trackId:11,trackName:'Jailer',artistName:'Film One',artworkUrl100:'https://is1-ssl.mzstatic.com/poster.jpg'}, {trackId:12,trackName:'Jailer 2',artistName:'Film Two'}]});
 if(u.hostname==='www.wikidata.org'){
  const cursor=u.searchParams.get('continue');
  return page(cursor?{search:[{id:'Q201',label:'Jailer 3',description:'2028 feature film'}]}:{search:[{id:'Q199',label:'Jailer',description:'2023 Tamil film'},{id:'Q200',label:'Jailer 2',description:'2026 Tamil film'}], 'search-continue':50});
 }
 throw Error('unexpected host '+u.hostname);
};
let first=await federatedSearch({category:'Movie',query:'Jailer',fetchImpl:movieFetch});
assert.equal(calls.length,2);assert.deepEqual(first.rows.map(x=>x.title),['Jailer','Jailer','Jailer 2','Jailer 2']);
assert.equal(first.sources.apple.status,'done');assert.equal(first.sources.wikidata.cursor,50);assert.equal(first.hasMore,true);
assert.equal(first.rows.filter(x=>x.title==='Jailer 2').length,2,'distinct provider records must stay visible');
let second=await federatedSearch({category:'Movie',query:'Jailer',fetchImpl:movieFetch,previous:first});
assert.equal(calls.length,3,'exhausted Apple is not fetched again');assert.equal(calls.at(-1).searchParams.get('continue'),'50');
assert.equal(second.rows.length,5);assert.equal(second.sources.wikidata.status,'done');assert.equal(second.hasMore,false);
assert.equal(second.rows.filter(x=>x.title==='Jailer').length,2);
assert.deepEqual((await federatedSearch({category:'Movie',query:'Jailer',fetchImpl:movieFetch,previous:second})).rows,second.rows);
const ids=new Set(second.rows.map(x=>x.provider+':'+x.id));assert.equal(ids.size,second.rows.length);
const partial=await federatedSearch({category:'Movie',query:'Jailer',fetchImpl:async url=>{
 if(String(url).includes('itunes.apple.com'))return page({results:[{trackId:41,trackName:'Jailer'}]});
 return page({},429);
}});
assert.equal(partial.rows.length,1);assert.equal(partial.sources.wikidata.status,'error');assert.equal(partial.hasMore,true);
let retried=await federatedSearch({category:'Movie',query:'Jailer',previous:partial,fetchImpl:async url=>{
 assert.match(String(url),/wikidata/);return page({search:[{id:'Q56',label:'Jailer 2',description:'2026 Tamil film'}]});
}});
assert.equal(retried.rows.length,2);assert.equal(retried.sources.wikidata.status,'done');assert.equal(retried.sources.apple.count,1);
let bookQueries=[];let book=await federatedSearch({category:'Book',query:'Fantasy',fetchImpl:async u=>{
 if(!String(u).includes('openlibrary.org'))return page(String(u).includes('gutendex')?{results:[],next:null}:{items:[],totalItems:0});
 bookQueries.push(new URL(u));return page({numFound:63,docs:Array.from({length:30},(_,i)=>({key:`/works/OL${i+100}W`,title:'Book '+i}))});
}});
assert.equal(book.rows.length,30);assert.equal(book.hasMore,true);
book=await federatedSearch({category:'Book',query:'Fantasy',previous:book,fetchImpl:async u=>{
 if(!String(u).includes('openlibrary.org'))return page(String(u).includes('gutendex')?{results:[],next:null}:{items:[],totalItems:0});
 bookQueries.push(new URL(u));return page({numFound:63,docs:Array.from({length:30},(_,i)=>({key:`/works/OL${i+130}W`,title:'Book '+(i+30)}))});
}});
assert.equal(book.rows.length,60);assert.equal(book.hasMore,true);
book=await federatedSearch({category:'Book',query:'Fantasy',previous:book,fetchImpl:async u=>{
 if(!String(u).includes('openlibrary.org'))return page(String(u).includes('gutendex')?{results:[],next:null}:{items:[],totalItems:0});
 bookQueries.push(new URL(u));return page({numFound:63,docs:Array.from({length:3},(_,i)=>({key:`/works/OL${i+160}W`,title:'Book '+(i+60)}))});
}});
assert.equal(book.rows.length,63);assert.equal(book.hasMore,false);assert.deepEqual(bookQueries.map(u=>u.searchParams.get('page')),['1','2','3']);
let gameCalls=[];
const game=await federatedSearch({category:'Game',query:'Portal',gameGateway:'/api/catalog/games',fetchImpl:async url=>{
 gameCalls.push(String(url));if(String(url).startsWith('/api'))return page({count:1,next:null,results:[{id:1234,slug:'portal-game',name:'Portal',genres:[{name:'Puzzle'}]}]});
 return page({search:[{id:'Q600',label:'Portal',description:'2007 video game'}]});
}});
assert.equal(game.rows.length,2);assert.deepEqual(Object.keys(game.sources),['rawg','wikidata']);
assert.equal(gameCalls.length,2);assert.match(gameCalls[0],/^\/api\/catalog\/games\?page=1/);
assert.equal(searchProviders('Game').length,1);assert.equal(searchProviders('Game',{gameGateway:'https://evil.example/key=123'}).length,1);
assert.equal(initialSearchState('Anime').hasMore,true);assert.equal(searchProviders('Anime').length,2);
let abortController=new AbortController();abortController.abort();
await assert.rejects(federatedSearch({category:'Movie',query:'Jailer',signal:abortController.signal,fetchImpl:async()=>{throw Object.assign(new Error('Aborted'),{name:'AbortError'})}}),/cancelled/i);
await assert.rejects(federatedSearch({category:'Movie',query:'X'}),/two characters/i);
console.log('PASS: federated providers, independent cursors, 63 books across pages, source failure/retry, no silent omissions, unsupported source, no key leakage');
