/* Vastbound media dossiers: personal metadata, granular progress and opt-in catalog enrichment.
 * No title is silently modified by an external provider. This module never uses credentials.
 */
const dossierClean=(value,max=500)=>String(value??'').trim().slice(0,max);
const dossierNumber=(v,min,max,defaultValue=null)=>v===''||v===null||v===undefined?defaultValue:(Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):(()=>{throw new Error(`Number must be between ${min} and ${max}.`);})());
export const IMAGE_HOSTS=new Set(['covers.openlibrary.org','static.tvmaze.com','www.gutenberg.org','is1-ssl.mzstatic.com','is2-ssl.mzstatic.com','is3-ssl.mzstatic.com','is4-ssl.mzstatic.com','is5-ssl.mzstatic.com','media.rawg.io','books.google.com','books.googleusercontent.com','image.tmdb.org','media.kitsu.app','media.kitsu.io']);
export function safeArtworkUrl(url,{custom=false}={}){
 try{
  if(!url)return '';
  const u=new URL(String(url));
  if(u.protocol!=='https:'||u.username||u.password||u.href.length>700||u.hash||[...u.searchParams.keys()].some(k=>/token|key|secret|auth|signature|session|password/i.test(k)))return '';
  if(!custom&&!IMAGE_HOSTS.has(u.hostname))return '';
  if(custom&&u.hostname.includes(':'))return '';
  if(custom&&(u.hostname==='localhost'||u.hostname.endsWith('.local')||u.hostname==='127.0.0.1'||u.hostname==='[::1]'||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)))return '';
  return u.href;
 }catch{return '';}
}
export function safeTrailerUrl(url){
 try{
  if(!url)return '';
  const u=new URL(String(url));
  if(u.protocol!=='https:'||u.username||u.password||u.hash||u.href.length>700||[...u.searchParams.keys()].some(k=>/token|secret|auth|session|api_key/i.test(k)))return '';
  if(!['www.youtube.com','youtube.com','youtu.be','www.youtube-nocookie.com','vimeo.com','player.vimeo.com'].includes(u.hostname))return '';
  return u.href;
 }catch{return '';}
}
const money=(value)=>value===null||value===undefined||value===''?null:dossierNumber(value,0,1000000000000);
const normalizeDossierUnit=(row)=>{
 if(!row||typeof row!=='object')throw new Error('Invalid episode or chapter record.');
 return {index:dossierNumber(row.index,1,1000000),season:dossierNumber(row.season,0,200,0),title:dossierClean(row.title,140),complete:row.complete===true,note:dossierClean(row.note,350),airDate:/^\d{4}-\d{2}-\d{2}$/.test(String(row.airDate||''))?row.airDate:''};
};
export function normalizeDossier(value={}){
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid media details.');
 const units=Array.isArray(value.units)?value.units:[];
 if(units.length>3000)throw new Error('At most 3,000 episode, track or chapter records are supported.');
 const keys=new Set();
 const cleanedUnits=units.map(row=>{
  const item=normalizeDossierUnit(row);const k=`${item.season}/${item.index}`;
  if(keys.has(k))throw new Error('Duplicate episode or chapter number in one season.');
  keys.add(k);return item;
 }).sort((a,b)=>a.season-b.season||a.index-b.index);
 const gallery=Array.isArray(value.gallery)?value.gallery:typeof value.gallery==='string'?value.gallery.split(/[\n,]+/):[];
 const safeGallery=[...new Set(gallery.map(v=>safeArtworkUrl(v,{custom:true})).filter(Boolean))].slice(0,24);
 return {productionCompanies:dossierClean(value.productionCompanies,600),productionCountries:dossierClean(value.productionCountries,250),writers:dossierClean(value.writers,350),budget:money(value.budget),revenue:money(value.revenue),trailerUrl:safeTrailerUrl(value.trailerUrl),gallery:safeGallery,synopsis:dossierClean(value.synopsis,4000),creators:dossierClean(value.creators,400),cast:dossierClean(value.cast,700),originalTitle:dossierClean(value.originalTitle,200),language:dossierClean(value.language,90),platforms:dossierClean(value.platforms,200),runtimeMinutes:dossierNumber(value.runtimeMinutes,1,100000,null),coverUrl:safeArtworkUrl(value.coverUrl,{custom:true}),bannerUrl:safeArtworkUrl(value.bannerUrl,{custom:true}),unitTracking:value.unitTracking===true||cleanedUnits.some(u=>u.complete),units:cleanedUnits};
}
export function detailsFromCandidate(candidate){
 return normalizeDossier({synopsis:candidate.description||'',creators:candidate.creator||'',platforms:candidate.platforms||'',coverUrl:safeArtworkUrl(candidate.poster),bannerUrl:safeArtworkUrl(candidate.banner),gallery:[candidate.poster,candidate.banner].filter(Boolean)});
}
export function updateUnit(dossier,season,index,patch={}){
 const before=normalizeDossier(dossier);const s=dossierNumber(season,0,200,0),n=dossierNumber(index,1,1000000);
 const old=before.units.find(x=>x.season===s&&x.index===n)||{season:s,index:n,title:'',note:'',complete:false,airDate:''};
 return normalizeDossier({...before,units:[...before.units.filter(x=>!(x.season===s&&x.index===n)),{...old,...patch,season:s,index:n}]});
}
export function unitSummary(dossier){const rows=normalizeDossier(dossier).units;return {complete:rows.filter(x=>x.complete).length,total:rows.length};}
const stripDossierMarkup=s=>dossierClean(String(s||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"'),4000);
async function dossierJsonResponse(fetchImpl,url,signal){const response=await fetchImpl(url,{signal,headers:{Accept:'application/json'}});if(!response.ok)throw new Error(`Metadata provider returned HTTP ${response.status}`);return response.json();}
export async function fetchDossierMetadata(item,{fetchImpl=fetch,signal}={}){
 const source=item?.source;if(!source)throw new Error('This title has no linked catalog source.');
 if(source.provider==='tvmaze'&&/^\d+$/.test(source.id)){
  const base=`https://api.tvmaze.com/shows/${encodeURIComponent(source.id)}`;
  const [show,episodes]=await Promise.all([dossierJsonResponse(fetchImpl,base+'?embed=cast',signal),dossierJsonResponse(fetchImpl,base+'/episodes',signal)]);
  const cast=Array.isArray(show._embedded?.cast)?show._embedded.cast.slice(0,16).map(x=>x.person?.name).filter(Boolean).join(', '):'';
  return normalizeDossier({synopsis:stripDossierMarkup(show.summary),creators:show.network?.name||show.webChannel?.name||'',language:show.language||'',cast, runtimeMinutes:show.averageRuntime||show.runtime||null,coverUrl:safeArtworkUrl(show.image?.original||show.image?.medium),units:(Array.isArray(episodes)?episodes:[]).slice(0,3000).filter(x=>Number.isInteger(x.season)&&Number.isInteger(x.number)&&x.season>=0&&x.number>=1).map(x=>({season:x.season,index:x.number,title:x.name||'',airDate:x.airdate||'',complete:false}))});
 }
 if(source.provider==='openlibrary'&&/^OL\d+W$/.test(source.id)){
  const work=await dossierJsonResponse(fetchImpl,`https://openlibrary.org/works/${source.id}.json`,signal);
  const description=typeof work.description==='string'?work.description:work.description?.value||'';
  const cover=Array.isArray(work.covers)?work.covers.find(Number.isInteger):null;
  return normalizeDossier({synopsis:stripDossierMarkup(description),coverUrl:cover?`https://covers.openlibrary.org/b/id/${cover}-L.jpg`:''});
 }
 if(source.provider==='tmdb'&&/^\d+$/.test(source.id)&&['Movie','TV'].includes(item.type)){
  const gateway='/api/catalog/detail?'+new URLSearchParams({provider:'tmdb',type:item.type,id:source.id});
  const payload=await dossierJsonResponse(fetchImpl,gateway,signal);
  if(payload.id!==Number(source.id)||!payload.title)throw new Error('Unexpected TMDB detail identity.');
  return normalizeDossier({synopsis:payload.overview||'',creators:payload.director||payload.creator||'',writers:payload.writers||'',cast:Array.isArray(payload.cast)?payload.cast.slice(0,16).join(', '):'',productionCompanies:payload.production_companies||'',productionCountries:payload.production_countries||'',budget:payload.budget,revenue:payload.revenue,trailerUrl:payload.trailer||'',gallery:payload.gallery||[],language:payload.original_language||'',runtimeMinutes:payload.runtime||null,coverUrl:safeArtworkUrl(payload.poster),bannerUrl:safeArtworkUrl(payload.backdrop)});
 }
 throw new Error('Detailed metadata refresh is not yet supported for this catalog. Your saved details can still be edited manually.');
}
export function mergeDossier(base,remote){
 const current=normalizeDossier(base),next=normalizeDossier(remote);
 const merged={...current};
 // Fill blank fields only; never overwrite user-entered values or completed units.
 for(const k of ['synopsis','creators','cast','originalTitle','language','platforms','runtimeMinutes','coverUrl','bannerUrl','productionCompanies','productionCountries','writers','budget','revenue','trailerUrl'])if((merged[k]===null||merged[k]==='')&&next[k]!==null&&next[k]!=='')merged[k]=next[k];
 const own=new Map(merged.units.map(u=>[`${u.season}/${u.index}`,u]));
 for(const u of next.units){const key=`${u.season}/${u.index}`,existing=own.get(key);if(!existing)own.set(key,u);else own.set(key,{...existing,title:existing.title||u.title,airDate:existing.airDate||u.airDate,note:existing.note||u.note});}
 merged.gallery=[...new Set([...current.gallery,...next.gallery])].slice(0,24);merged.units=[...own.values()];return normalizeDossier(merged);
}
