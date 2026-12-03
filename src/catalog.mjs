import {detailsFromCandidate} from './media_details.mjs';
/* Vastbound opt-in public catalog search.
 * This module does not read/write tracking data, send personal library data,
 * or require user API credentials. Searches happen only on explicit submit.
 * External metadata must remain optional and can disappear at any time.
 */
export const CATALOG_PROVIDERS = Object.freeze({
 Book:{provider:'openlibrary',label:'Open Library'},
 Comic:{provider:'openlibrary',label:'Open Library (books & graphic novels)'},
 Anime:{provider:'kitsu',label:'Kitsu + Wikidata'},
 Manga:{provider:'kitsu',label:'Kitsu + Open Library + Google Books + Wikidata'},
 TV:{provider:'tvmaze',label:'TVmaze'},
 Movie:{provider:'wikidata',label:'Wikidata (limited film search)'},
 Game:{provider:'wikidata',label:'Wikidata (limited game search)'},
 Music:{provider:'wikidata',label:'Wikidata (limited album & song search)'},
 Podcast:{provider:'itunes',label:'Apple Podcasts'},
 Audiobook:{provider:'itunes',label:'Apple Audiobooks'},
});
export const CATALOG_LIMIT=12;
const normText=(value,max=160)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const allowedProvider=new Set(['openlibrary','anilist','tvmaze','wikidata','itunes','gutenberg','rawg','googlebooks','tmdb','musicbrainz','kitsu']);
// Keep saved artwork URLs limited to known metadata hosts; image bytes never enter tracking backups.
const POSTER_HOSTS=new Set(['covers.openlibrary.org','static.tvmaze.com','www.gutenberg.org',
 'is1-ssl.mzstatic.com','is2-ssl.mzstatic.com','is3-ssl.mzstatic.com','is4-ssl.mzstatic.com','is5-ssl.mzstatic.com','media.rawg.io','books.google.com','books.googleusercontent.com','image.tmdb.org','media.kitsu.app','media.kitsu.io']);
const safePoster=url=>{try{const u=new URL(url);return u.protocol==='https:'&&POSTER_HOSTS.has(u.hostname)&&!u.username&&!u.password&&!u.searchParams.has('token')&&!u.searchParams.has('key')?u.href.slice(0,400):'';}catch{return '';}};
const safeStoreUrl=url=>{try{const u=new URL(url);return u.protocol==='https:'&&['music.apple.com','podcasts.apple.com','books.apple.com','itunes.apple.com','rawg.io'].includes(u.hostname)&&!u.username&&!u.password?u.href.slice(0,400):'';}catch{return '';}};
export const makeCatalogCandidate=(entry)=>({
 provider:entry.provider, id:normText(entry.id,80), type:entry.type, title:normText(entry.title),
 creator:normText(entry.creator,140), year:Number.isInteger(entry.year)&&entry.year>=1000&&entry.year<=2100?entry.year:null,
 genre:normText(entry.genre,70), progressTotal:Number.isInteger(entry.progressTotal)&&entry.progressTotal>0&&entry.progressTotal<=1000000?entry.progressTotal:null,
 progressUnit:entry.progressUnit||'custom',platforms:normText(entry.platforms,160),slug:normText(entry.slug,100),description:normText(entry.description,1600), poster:typeof entry.poster==='string'&&/^https:\/\//.test(entry.poster)?entry.poster.slice(0,400):'',banner:typeof entry.banner==='string'&&/^https:\/\//.test(entry.banner)?entry.banner.slice(0,400):'',storeUrl:typeof entry.storeUrl==='string'&&/^https:\/\//.test(entry.storeUrl)?entry.storeUrl.slice(0,400):'',
});
export function catalogUrl({provider,id,type,slug}){
 const key=String(id||'');
 if(provider==='openlibrary'&&/^OL\d+W$/.test(key))return `https://openlibrary.org/works/${key}`;
 if(provider==='gutenberg'&&/^[1-9]\d{0,9}$/.test(key))return `https://www.gutenberg.org/ebooks/${key}`;
 if(provider==='anilist'&&/^\d{1,12}$/.test(key))return `https://anilist.co/${type==='Manga'?'manga':'anime'}/${key}`;
 if(provider==='tvmaze'&&/^\d{1,12}$/.test(key))return `https://www.tvmaze.com/shows/${key}`;
 if(provider==='wikidata'&&/^Q[1-9]\d{0,11}$/.test(key))return `https://www.wikidata.org/wiki/${key}`;
 if(provider==='rawg'&&/^[1-9]\d{0,11}$/.test(key)&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(slug||'')))return `https://rawg.io/games/${slug}`;
 if(provider==='kitsu'&&/^\d{1,12}$/.test(key))return `https://kitsu.app/${type==='Manga'?'manga':'anime'}/${key}`;
 if(provider==='googlebooks'&&/^[A-Za-z0-9_-]{1,80}$/.test(key))return `https://books.google.com/books?id=${encodeURIComponent(key)}`;
 if(provider==='tmdb'&&/^\d{1,12}$/.test(key))return `https://www.themoviedb.org/${type==='TV'?'tv':'movie'}/${key}`;
 if(provider==='musicbrainz'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(key))return `https://musicbrainz.org/release-group/${key}`;
 if(provider==='itunes'&&/^\d{1,16}$/.test(key))return `https://music.apple.com/us/search?term=${encodeURIComponent(key)}`;
 return '';
}
export function normalizeCatalogSource(raw){
 if(!raw||typeof raw!=='object'||!allowedProvider.has(raw.provider))return null;
 const id=normText(raw.id,80);
 if(!catalogUrl({provider:raw.provider,id,slug:raw.slug}))return null;
 return {provider:raw.provider,id,type:(raw.provider==='anilist'||raw.provider==='kitsu')&&raw.type==='Manga'?'Manga':(raw.provider==='anilist'||raw.provider==='kitsu')?'Anime':undefined,creator:normText(raw.creator,140),year:Number.isInteger(raw.year)&&raw.year>=1000&&raw.year<=2100?raw.year:null,poster:safePoster(raw.poster),banner:safePoster(raw.banner),slug:raw.provider==='rawg'?normText(raw.slug,100):'',platforms:raw.provider==='rawg'?normText(raw.platforms,160):'',storeUrl:raw.provider==='itunes'||raw.provider==='rawg'?safeStoreUrl(raw.storeUrl):''};
}
export function matchSavedCatalogItem(state,candidate){
 const id=String(candidate?.id??'');const provider=candidate?.provider;
 const found=state.items.find(item=>item.source?.provider===provider&&item.source?.id===id);
 if(found)return found;
 const title=String(candidate?.title??'').trim().toLocaleLowerCase();
 return state.items.find(item=>item.type===candidate?.type&&!item.source&&item.title.trim().toLocaleLowerCase()===title)||null;
}
export function catalogEntry(candidate){
 if(!candidate||!catalogUrl(candidate))throw new Error('Invalid catalog record.');
 return {title:candidate.title,type:candidate.type,status:'Planning',genre:candidate.genre||'',
  rating:'',progress:0,progressCurrent:'',progressTotal:candidate.progressTotal??'',progressUnit:candidate.progressUnit||'custom',
  source:normalizeCatalogSource(candidate), dossier:detailsFromCandidate(candidate)};
}
function fromOpenLibrary(json,type){
 return (Array.isArray(json?.docs)?json.docs:[]).slice(0,CATALOG_LIMIT).flatMap(w=>{
  const key=String(w.key??'').match(/(?:\/works\/)?(OL\d+W)$/)?.[1];
  if(!key||!w.title)return [];
  return [makeCatalogCandidate({provider:'openlibrary',id:key,type,title:w.title,creator:Array.isArray(w.author_name)?w.author_name.slice(0,2).join(', '):'',year:w.first_publish_year,genre:Array.isArray(w.subject)?w.subject.slice(0,2).join(', '):'',poster:Number.isInteger(w.cover_i)&&w.cover_i>0?`https://covers.openlibrary.org/b/id/${w.cover_i}-M.jpg`:''})];
 });
}
function fromAniList(json,type){
 if(Array.isArray(json?.errors)&&json.errors.length)throw new Error('AniList: '+normText(json.errors[0]?.message,130));
 return (Array.isArray(json?.data?.Page?.media)?json.data.Page.media:[]).slice(0,CATALOG_LIMIT).flatMap(w=>{
  if(!Number.isInteger(w?.id))return [];
  return [makeCatalogCandidate({provider:'anilist',id:String(w.id),type,title:w.title?.english||w.title?.romaji||w.title?.native,
   creator:'',year:w.startDate?.year,genre:Array.isArray(w.genres)?w.genres.slice(0,3).join(', '):'',poster:w.coverImage?.medium||'',progressTotal:type==='Anime'?w.episodes:w.chapters,progressUnit:type==='Anime'?'episodes':'chapters'})];
 }).filter(w=>w.title);
}
function fromWikidata(json,type){
 if(json?.error)throw new Error('Wikidata: '+normText(json.error.info||'Search failed',130));
 const matcher=type==='Movie'?/\b(film|motion picture|documentary)\b/i:
   type==='Game'?/\b(video game|computer game|interactive fiction)\b/i:
   /\b(album|song|single|soundtrack|mixtape|musical recording|music track)\b/i;
 return (Array.isArray(json?.search)?json.search:[]).slice(0,20).flatMap(w=>{
  const desc=normText(w.description,180);
  if(!/^Q[1-9]\d{0,11}$/.test(String(w.id||''))||!w.label||!matcher.test(desc))return [];
  const year=desc.match(/\b(?:19|20)\d{2}\b/);
  return [makeCatalogCandidate({provider:'wikidata',id:w.id,type,title:w.label,description:desc,year:year?Number(year[0]):null})];
 }).slice(0,CATALOG_LIMIT);
}
function fromTVmaze(json){
 return (Array.isArray(json)?json:[]).slice(0,CATALOG_LIMIT).flatMap(result=>{
  const w=result?.show;
  if(!Number.isInteger(w?.id)||!w.name)return [];
  return [makeCatalogCandidate({provider:'tvmaze',id:String(w.id),type:'TV',title:w.name,creator:w.network?.name||w.webChannel?.name||'',
   year:/^\d{4}/.test(w.premiered||'')?Number(w.premiered.slice(0,4)):null,genre:Array.isArray(w.genres)?w.genres.slice(0,3).join(', '):'',poster:w.image?.medium||w.image?.original||''})];
 });
}
async function requestJson(fetchImpl,url,options={}){
 let response;
 try{response=await fetchImpl(url,options);}catch(e){if(e?.name==='AbortError')throw e;throw new Error('Catalog connection failed. Check connectivity and try again.');}
 if(!response?.ok){if(response?.status===429)throw new Error('Catalog rate limit reached. Try again later.');throw new Error(`Catalog returned HTTP ${response?.status||'error'}. You can still add manually.`);}
 try{return await response.json();}catch{throw new Error('Catalog response was not valid JSON.');}
}
export async function searchCatalog(type,query,{fetchImpl=fetch,signal}={}){
 if(!Object.hasOwn(CATALOG_PROVIDERS,type))throw new Error('No live catalog is connected for this category yet. Manual entry always works.');
 const term=normText(query,90);
 if(term.length<2)throw new Error('Enter at least two characters to search.');
 let rows=[];
 if(type==='Book'||type==='Comic'){
  const url=`https://openlibrary.org/search.json?${new URLSearchParams({q:term,limit:String(CATALOG_LIMIT),fields:'key,title,author_name,first_publish_year,subject,cover_i'})}`;
  rows=fromOpenLibrary(await requestJson(fetchImpl,url,{signal,headers:{Accept:'application/json'}}),type);
 }else if(type==='TV'){
  rows=fromTVmaze(await requestJson(fetchImpl,`https://api.tvmaze.com/search/shows?${new URLSearchParams({q:term})}`,{signal,headers:{Accept:'application/json'}}));
 }else if(type==='Movie'||type==='Game'||type==='Music'){
  const url=`https://www.wikidata.org/w/api.php?${new URLSearchParams({action:'wbsearchentities',search:term,language:'en',uselang:'en',limit:'20',format:'json',origin:'*'})}`;
  rows=fromWikidata(await requestJson(fetchImpl,url,{signal,headers:{Accept:'application/json'}}),type);
 }else{
  throw new Error('AniList use requires permission for competing trackers. This integration is disabled.');
 }
 // Guard against duplicate provider results. Catalog and user data stay separate.
 const seen=new Set();return rows.filter(row=>{const k=row.provider+':'+row.id;if(seen.has(k))return false;seen.add(k);return true;});
}
