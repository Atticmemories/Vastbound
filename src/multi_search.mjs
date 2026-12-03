/* Federated title search. Each supported catalog is independently paginated,
 * ranked, deduplicated by provider identity and isolated from failed peers.
 * Catalog coverage is never guaranteed; the app never sends personal library data.
 * No developer credentials are embedded in browser scripts.
 */
import {parseBookPage,parseTVPage,parseApplePage,parseRawgPage,parseWikidataPage,parseGutenbergPage,parseGoogleBooksPage,parseKitsuPage,parseTmdbPage,parseMusicBrainzPage,rankExactResults,distinctCatalog,validGameGateway,validMetadataGateway} from './explore.mjs';
const PAGE_SIZE=30;
const APPLE_TYPES={Movie:['movie','movie'],Music:['music','album'],Podcast:['podcast','podcast'],Audiobook:['audiobook','audiobook']};
const WikiTYPES=new Set(['Movie','Game','Music','TV','Anime','Manga','Comic']);
const validCategory=new Set(['Movie','TV','Anime','Manga','Game','Book','Comic','Music','Podcast','Audiobook']);
const normalizeQuery=v=>String(v??'').replace(/\s+/g,' ').trim().slice(0,100);
const noProviderNotice='No licensed live catalog is currently connected to this category. You can still add titles manually.';
export function searchProviders(category,{gameGateway='',metadataGateway=''}={}){
 if(!validCategory.has(category))return [];
 const list=[];
 const add=(id,name,pagination)=>list.push({id,name,pagination});
 if(['Book','Comic','Manga'].includes(category))add('openlibrary','Open Library','pages');
 if(['Book','Comic','Manga'].includes(category))add('googlebooks','Google Books','pages');
 if(category==='Book')add('gutenberg','Project Gutenberg · public domain','pages');
 if(category==='TV')add('tvmaze','TVmaze','bounded');
 if(['Anime','Manga'].includes(category))add('kitsu','Kitsu · experimental','pages');
 if(APPLE_TYPES[category])add('apple','Apple Search','bounded');
 if(category==='Game'&&validGameGateway(gameGateway))add('rawg','RAWG · optional server','pages');
 if(WikiTYPES.has(category))add('wikidata','Wikidata','cursor');
 if(validMetadataGateway(metadataGateway)&&['Movie','TV','Music'].includes(category))add(category==='Music'?'musicbrainz':'tmdb',category==='Music'?'MusicBrainz · optional server':'TMDB · optional server','pages');
 return list;
}
export function initialSearchState(category,options={}){
 const sources={};for(const spec of searchProviders(category,options))sources[spec.id]={page:0,cursor:null,hasMore:true,status:'pending',count:0,error:'',name:spec.name};
 return {sources,rows:[],hasMore:Object.keys(sources).length>0,notice:Object.keys(sources).length?'Every source reports independently; results depend on catalog coverage and provider rules.':noProviderNotice};
}
async function jsonFetch(fetchImpl,url,signal){
 let r;try{r=await fetchImpl(url,{signal,headers:{Accept:'application/json'}});}catch(e){if(e?.name==='AbortError')throw e;throw new Error('Connection failed');}
 if(!r?.ok){if(r?.status===429)throw new Error('Rate limited (HTTP 429)');throw new Error(`HTTP ${r?.status||'error'}`);}
 try{return await r.json();}catch{throw new Error('Invalid catalog JSON');}
}
async function fetchOne({id,category,query,page,cursor,fetchImpl,signal,gameGateway,metadataGateway}){
 if(id==='openlibrary'){
  const args=new URLSearchParams({q:query,page:String(page),limit:String(PAGE_SIZE),fields:'key,title,author_name,first_publish_year,subject,cover_i'});
  const data=await jsonFetch(fetchImpl,'https://openlibrary.org/search.json?'+args,signal);
  const out=parseBookPage(data,category),total=Number(data?.numFound??data?.num_found),count=Array.isArray(data?.docs)?data.docs.length:0;
  return {...out,hasMore:Number.isFinite(total)?(page-1)*PAGE_SIZE+count<total:count===PAGE_SIZE};
 }
 if(id==='googlebooks'){
  const offset=(page-1)*40;
  const args=new URLSearchParams({q:query,startIndex:String(offset),maxResults:'40',printType:'books',projection:'lite'});
  const data=await jsonFetch(fetchImpl,'https://www.googleapis.com/books/v1/volumes?'+args,signal);
  return parseGoogleBooksPage(data,category,offset);
 }
 if(id==='gutenberg'){
  const args=new URLSearchParams({search:query,page:String(page)});
  const data=await jsonFetch(fetchImpl,'https://gutendex.com/books?'+args,signal);
  // Gutendex is a community test host; no unattended crawling or repeated polling.
  return parseGutenbergPage(data);
 }
 if(id==='tvmaze'){
  const data=await jsonFetch(fetchImpl,'https://api.tvmaze.com/search/shows?'+new URLSearchParams({q:query}),signal);
  return {...parseTVPage(data),hasMore:false,notice:'TVmaze name search is bounded; no further cursor is exposed.'};
 }
 if(id==='kitsu'){
  const args=new URLSearchParams({'filter[text]':query,'page[limit]':'20','page[offset]':String((page-1)*20)});
  const data=await jsonFetch(fetchImpl,`https://kitsu.app/api/edge/${category==='Manga'?'manga':'anime'}?${args}`,signal);
  return parseKitsuPage(data,category,(page-1)*20);
 }
 if(id==='apple'){
  const [media,entity]=APPLE_TYPES[category];
  const args=new URLSearchParams({term:query,media,entity,limit:'200',country:'US',explicit:'No'});
  const data=await jsonFetch(fetchImpl,'https://itunes.apple.com/search?'+args,signal);
  return {...parseApplePage(data,category),hasMore:false,notice:'Up to 200 results: Apple does not expose a search page cursor.'};
 }
 if(id==='wikidata'){
  const args=new URLSearchParams({action:'wbsearchentities',search:query,language:'en',uselang:'en',limit:'50',format:'json',origin:'*'});
  if(cursor!=null)args.set('continue',String(cursor));
  const data=await jsonFetch(fetchImpl,'https://www.wikidata.org/w/api.php?'+args,signal);
  return parseWikidataPage(data,category);
 }
 if(id==='rawg'){
  if(!validGameGateway(gameGateway))throw new Error('RAWG gateway not configured');
  const args=new URLSearchParams({page:String(page),page_size:String(PAGE_SIZE),search:query,search_precise:'true'});
  return parseRawgPage(await jsonFetch(fetchImpl,gameGateway+'?'+args,signal));
 }
 if(id==='tmdb'){
  if(!validMetadataGateway(metadataGateway))throw new Error('TMDB gateway not configured');
  const args=new URLSearchParams({provider:'tmdb',type:category,query,page:String(page)});
  return parseTmdbPage(await jsonFetch(fetchImpl,metadataGateway+'?'+args,signal),category);
 }
 if(id==='musicbrainz'){
  if(!validMetadataGateway(metadataGateway))throw new Error('MusicBrainz gateway not configured');
  const args=new URLSearchParams({provider:'musicbrainz',type:category,query,page:String(page)});
  return parseMusicBrainzPage(await jsonFetch(fetchImpl,metadataGateway+'?'+args,signal),(page-1)*PAGE_SIZE);
 }
 throw new Error('Unsupported provider');
}
// A single indefinitely hanging provider must not stall every available source.
// Each request has its own deadline and abort signal. User-cancel remains global.
async function fetchWithDeadline(input,parentSignal,timeoutMs=9500){
 const child=new AbortController();const cancel=()=>child.abort();
 if(parentSignal?.aborted)throw Object.assign(new Error('Search cancelled'),{name:'AbortError'});
 parentSignal?.addEventListener('abort',cancel,{once:true});
 let timer;
 try{
  return await Promise.race([
   fetchOne({...input,signal:child.signal}),
   new Promise((_,reject)=>{timer=setTimeout(()=>{child.abort();reject(new Error('Provider timed out'));},timeoutMs);})
  ]);
 }finally{clearTimeout(timer);parentSignal?.removeEventListener('abort',cancel);}
}

/** Search each eligible source independently. Errors never suppress other sources;
 * a user-initiated Load More retries errors. No hidden pagination ceiling.
 */
export async function federatedSearch({category,query,previous=null,fetchImpl=fetch,signal,gameGateway='',metadataGateway=''}={}){
 const term=normalizeQuery(query);
 if(!validCategory.has(category))throw new Error('Unknown search category.');
 if(term.length<2)throw new Error('Enter at least two characters to search.');
 const specs=searchProviders(category,{gameGateway,metadataGateway});
 const old=previous?.category===category&&previous?.query===term?previous:null;
 const sources={};for(const spec of specs){
  const saved=old?.sources?.[spec.id];sources[spec.id]=saved&&typeof saved==='object'?{...saved,name:spec.name}:{page:0,cursor:null,hasMore:true,status:'pending',count:0,error:'',name:spec.name};
 }
 const prior=Array.isArray(old?.rows)?old.rows:[];
 const work=specs.filter(spec=>sources[spec.id].hasMore);
 if(!work.length)return {category,query:term,rows:prior,sources,hasMore:false,notice:specs.length?'All connected source windows exhausted; the whole world is not indexed.':noProviderNotice};
 const fetched=await Promise.allSettled(work.map(spec=>{
  const s=sources[spec.id];return fetchWithDeadline({id:spec.id,category,query:term,page:s.page+1,cursor:s.cursor,fetchImpl,gameGateway,metadataGateway},signal);
 }));
 if(signal?.aborted)throw Object.assign(new Error('Search cancelled'),{name:'AbortError'});
 const fresh=[];
 work.forEach((spec,i)=>{
  const state=sources[spec.id],out=fetched[i];
  if(out.status==='rejected'){
   if(out.reason?.name==='AbortError')return;
   sources[spec.id]={...state,status:'error',error:String(out.reason?.message||'Unavailable').slice(0,120),hasMore:true};return;
  }
  const result=out.value,cursorNext=result.continuation??null,stuck=spec.pagination==='cursor'&&state.page>0&&cursorNext!==null&&cursorNext===state.cursor;
  const count=(result.rows||[]).length;fresh.push(...result.rows);
  sources[spec.id]={...state,page:state.page+1,cursor:cursorNext,hasMore:!!result.hasMore&&!stuck,status:result.hasMore&&!stuck?'more':'done',count:state.count+count,error:'',notice:result.notice||''};
 });
 const rows=rankExactResults(distinctCatalog([...prior,...fresh]),term);
 return {category,query:term,rows,sources,hasMore:Object.values(sources).some(s=>s.hasMore),notice:specs.length?'Provider results are independent. Distinct editions and sequels remain separate; duplicates across sources are not silently merged.':noProviderNotice};
}
