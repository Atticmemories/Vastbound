/* Transparent, paginated public catalog browsing. Never claims to represent every
 * title or true popularity when the source doesn't publish those measurements.
 * No AniList use: its terms prohibit competing media trackers without permission.
 */
import {makeCatalogCandidate} from './catalog.mjs';
export const EXPLORE_CATEGORIES=Object.freeze([
 {id:'All',label:'All media',type:'All'},
 {id:'Movie',label:'Movies',type:'Movie'},
 {id:'TV',label:'TV series',type:'TV'},
 {id:'AnimeFilm',label:'Anime films',type:'Anime'},
 {id:'Animation',label:'Animation',type:'Movie'},
 {id:'AnimeSeries',label:'Anime series',type:'Anime'},
 {id:'Game',label:'Games',type:'Game'},
 {id:'Manga',label:'Manga',type:'Manga'},
 {id:'Book',label:'Books',type:'Book'},
 {id:'Classics',label:'Public-domain classics',type:'Book'},
 {id:'Comic',label:'Comics',type:'Comic'},
 {id:'Podcast',label:'Podcasts',type:'Podcast'},
 {id:'Audiobook',label:'Audiobooks',type:'Audiobook'},
 {id:'Music',label:'Music',type:'Music'},
 {id:'Documentary',label:'Documentaries',type:'Movie'},
]);
export const EXPLORE_MODES=['search','trending','popular','new','recommended'];
export const EXPLORE_PER_PAGE=30;
export const categoryRecord=id=>EXPLORE_CATEGORIES.find(c=>c.id===id)||EXPLORE_CATEGORIES[0];
export function rankExactResults(rows,term){const n=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();const key=n(term);const score=c=>{const s=n(c.title);return s===key?100:s.startsWith(key+' ')?70:s.includes(' '+key+' ')?45:s.includes(key)?25:0;};return [...rows].sort((a,b)=>score(b)-score(a)||a.title.localeCompare(b.title));}
export function distinctCatalog(rows){const seen=new Set;return rows.filter(x=>{const k=x.provider+':'+x.id;if(!x.id||seen.has(k))return false;seen.add(k);return true;});}
export function validateExploreImage(url){try{const u=new URL(url);return u.protocol==='https:'&&[
 'covers.openlibrary.org','static.tvmaze.com','www.gutenberg.org','is1-ssl.mzstatic.com','is2-ssl.mzstatic.com','is3-ssl.mzstatic.com','is4-ssl.mzstatic.com','is5-ssl.mzstatic.com','media.rawg.io','books.google.com','books.googleusercontent.com','image.tmdb.org','media.kitsu.app','media.kitsu.io'
 ].includes(u.hostname)?u.href:'';}catch{return '';}}
const norm=(v,max=200)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,max);
export function parseBookPage(json,type='Book'){
 const docs=Array.isArray(json?.docs)?json.docs:Array.isArray(json?.works)?json.works:[];
 const rows=docs.flatMap(w=>{const id=String(w.key||'').match(/(OL\d+W)$/)?.[1];if(!id||!w.title)return [];
  const cover=Number(w.cover_i??w.cover_id);return [makeCatalogCandidate({provider:'openlibrary',id,type,title:w.title,year:w.first_publish_year??w.first_publish_date?.match(/\d{4}/)?.[0],creator:Array.isArray(w.author_name)?w.author_name.slice(0,2).join(', '):'',genre:Array.isArray(w.subject)?w.subject.slice(0,2).join(', '):'',poster:Number.isInteger(cover)&&cover>0?`https://covers.openlibrary.org/b/id/${cover}-M.jpg`:''})];});
 const found=Number(json?.numFound??json?.num_found??json?.total);return {rows:distinctCatalog(rows),hasMore:Number.isFinite(found)?Number(json.start??0)+docs.length<found:docs.length>=EXPLORE_PER_PAGE,provider:'Open Library',total:Number.isFinite(found)?found:null};
}
export function parseTVPage(json){const shows=Array.isArray(json)?json:[];const rows=shows.flatMap(w=>{const show=w?.show||w;if(!Number.isInteger(show?.id)||!show?.name)return [];return [makeCatalogCandidate({provider:'tvmaze',id:String(show.id),type:'TV',title:show.name,creator:show.network?.name||show.webChannel?.name||'',year:Number(show.premiered?.slice(0,4))||null,genre:show.genres?.slice(0,3).join(', '),description:show.summary?.replace(/<[^>]*>/g,'').slice(0,200),poster:show.image?.medium||show.image?.original,banner:''})];});return {rows:distinctCatalog(rows),hasMore:shows.length>=200,provider:'TVmaze',total:null};}
export function parseApplePage(json,type){const entries=Array.isArray(json?.results)?json.results:[];const rows=entries.flatMap(w=>{const id=String(w.trackId||w.collectionId||'');const title=w.collectionName||w.trackName;if(!/^\d+$/.test(id)||!title)return [];return [makeCatalogCandidate({provider:'itunes',id,type,title,creator:w.artistName,year:Number(w.releaseDate?.slice(0,4))||null,genre:w.primaryGenreName,poster:validateExploreImage(w.artworkUrl100),description:'Apple catalog result; image subject to Apple terms',storeUrl:w.collectionViewUrl||w.trackViewUrl})];});return {rows:distinctCatalog(rows),hasMore:false,provider:'Apple Search API',total:rows.length,notice:'Apple results are bounded and promotional artwork must link to the store.'};}
// Public Gutenberg data has genuine cumulative download counts, not instant trends.
// The free gutendex.com host is a test instance; production must self-host or
// obtain explicit permission for sustained usage.
export function parseGutenbergPage(json){
 const list=Array.isArray(json?.results)?json.results:[];
 const rows=list.flatMap(book=>{
  const id=Number(book?.id);
  if(!Number.isSafeInteger(id)||id<=0||!book.title)return [];
  const image=book.formats?.['image/jpeg']||'';
  return [makeCatalogCandidate({provider:'gutenberg',id:String(id),type:'Book',title:book.title,
   creator:Array.isArray(book.authors)?book.authors.slice(0,2).map(a=>a?.name).filter(Boolean).join(', '):'',
   genre:Array.isArray(book.subjects)?book.subjects.slice(0,2).join(', '):'',
   poster:validateExploreImage(image),
   description:Number.isFinite(Number(book.download_count))?`${Number(book.download_count).toLocaleString('en-US')} Gutenberg downloads (cumulative)`:''})];
 });
 return {rows:distinctCatalog(rows),hasMore:typeof json?.next==='string'&&json.next.length>0,
  total:Number.isSafeInteger(json?.count)?json.count:null,provider:'Project Gutenberg via Gutendex',
  notice:'Ordered by cumulative Gutenberg downloads, not real-time trending. Hosted Gutendex is a test service.'};
}
/** Parse a vetted, server-proxied RAWG page. The app NEVER fetches RAWG with
 * a client secret. The optional same-origin gateway is off by default. */
export function parseRawgPage(json){
 const records=Array.isArray(json?.results)?json.results:[];
 const rows=records.flatMap(game=>{
  const id=Number(game?.id),slug=String(game?.slug||'');
  if(!Number.isSafeInteger(id)||id<=0||!game?.name||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return [];
  const platforms=Array.isArray(game.platforms)?game.platforms.map(p=>p?.platform?.name).filter(Boolean).slice(0,8).join(', '):'';
  const genres=Array.isArray(game.genres)?game.genres.map(g=>g?.name).filter(Boolean).slice(0,4).join(', '):'';
  const year=/^\d{4}-/.test(game.released||'')?Number(game.released.slice(0,4)):null;
  return [makeCatalogCandidate({provider:'rawg',id:String(id),slug,type:'Game',title:game.name,year,genre:genres,platforms,
   poster:validateExploreImage(game.background_image),description:platforms?`Platforms: ${platforms}`:'',storeUrl:`https://rawg.io/games/${slug}`})];
 });
 return {rows:distinctCatalog(rows),provider:'RAWG (optional server gateway)',total:Number.isSafeInteger(json?.count)?json.count:null,
  hasMore:Boolean(json?.next),notice:'RAWG catalog via a server-managed key. Credit and source links are required. Rankings are provider-defined.'};
}

/** Google Books public-volume search: exact provider IDs are kept for import. */
export function parseGoogleBooksPage(json,type='Book',startIndex=0){
 const docs=Array.isArray(json?.items)?json.items:[];
 const rows=docs.flatMap(item=>{
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(String(item?.id||'')))return [];
  const b=item.volumeInfo||{};if(!b.title)return [];
  const image=String(b.imageLinks?.thumbnail||b.imageLinks?.smallThumbnail||'').replace(/^http:/,'https:');
  return [makeCatalogCandidate({provider:'googlebooks',id:item.id,type,title:b.title,
    creator:Array.isArray(b.authors)?b.authors.slice(0,3).join(', '):'',year:Number(String(b.publishedDate||'').slice(0,4))||null,
    genre:Array.isArray(b.categories)?b.categories.slice(0,2).join(', '):'',poster:validateExploreImage(image),
    description:String(b.description||'').replace(/<[^>]*>/g,'').slice(0,180)})];
 });
 const total=Number(json?.totalItems);
 return {rows:distinctCatalog(rows),hasMore:Number.isFinite(total)?startIndex+docs.length<total:docs.length===40,
   total:Number.isFinite(total)?total:null,provider:'Google Books',notice:'Public-volume results; covers and metadata remain subject to Google Books API terms.'};
}
/** Kitsu public JSON:API; record completeness and reuse terms require review before public launch. */
export function parseKitsuPage(json,type='Anime',offset=0){
 const docs=Array.isArray(json?.data)?json.data:[];
 const rows=docs.flatMap(x=>{
  if(!/^\d{1,12}$/.test(String(x?.id||'')))return [];
  const a=x.attributes||{};const title=a.canonicalTitle||a.titles?.en||a.titles?.en_jp||a.titles?.ja_jp;
  if(!title)return [];
  const poster=validateExploreImage(a.posterImage?.small||a.posterImage?.medium||'');
  return [makeCatalogCandidate({provider:'kitsu',id:String(x.id),type,title,
    description:String(a.synopsis||'').slice(0,180),year:Number(String(a.startDate||'').slice(0,4))||null,
    poster,progressUnit:type==='Anime'?'episodes':'chapters',
    progressTotal:Number(a.episodeCount||a.chapterCount)||null})];
 });
 return {rows:distinctCatalog(rows),hasMore:Boolean(json?.links?.next),provider:'Kitsu · public anime/manga',
  total:Number.isSafeInteger(json?.meta?.count)?json.meta.count:null,
  notice:'Kitsu supplies public media metadata; verify redistribution rights before commercial deployment.'};
}
/** TMDB response is only consumed from a same-origin, credential-protecting gateway. */
export function parseTmdbPage(json,type='Movie'){
 const docs=Array.isArray(json?.results)?json.results:[];
 const rows=docs.flatMap(x=>{
  if(!Number.isSafeInteger(x?.id)||x.id<=0||!x.title&&!x.name)return [];
  const year=Number(String(x.release_date||x.first_air_date||'').slice(0,4))||null;
  const poster=typeof x.poster_path==='string'&&/^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(x.poster_path)?'https://image.tmdb.org/t/p/w342'+x.poster_path:'';
  return [makeCatalogCandidate({provider:'tmdb',id:String(x.id),type,title:x.title||x.name,year,
    description:String(x.overview||'').slice(0,180),poster})];
 });
 return {rows:distinctCatalog(rows),hasMore:Number.isInteger(json?.page)&&Number.isInteger(json?.total_pages)&&json.page<json.total_pages,
   total:Number.isInteger(json?.total_results)?json.total_results:null,provider:'TMDB (optional server gateway)',
   notice:'TMDB records are available only when an administrator configures and licenses the gateway.'};
}
/** MusicBrainz: do not hit its API directly from browsers; a responsible gateway must identify itself and rate-limit. */
export function parseMusicBrainzPage(json,offset=0){
 const docs=Array.isArray(json?.['release-groups'])?json['release-groups']:[];
 const rows=docs.flatMap(x=>{
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(String(x?.id||''))||!x.title)return [];
  return [makeCatalogCandidate({provider:'musicbrainz',id:x.id,type:'Music',title:x.title,
   creator:Array.isArray(x['artist-credit'])?x['artist-credit'].map(a=>a.name||a.artist?.name||'').filter(Boolean).slice(0,3).join(', '):'',
   year:Number(String(x['first-release-date']||'').slice(0,4))||null,genre:String(x['primary-type']||'')})];
 });
 const total=Number(json?.['release-group-count']);
 return {rows:distinctCatalog(rows),hasMore:Number.isFinite(total)?offset+docs.length<total:docs.length>=30,
  total:Number.isFinite(total)?total:null,provider:'MusicBrainz (optional rate-limited gateway)'};
}

// Explicit same-origin path: no URL, secret, API key or arbitrary cross-site proxy
// is accepted from the browser. Admins may host this endpoint separately.
export function validGameGateway(path){return path==='/api/catalog/games';}
export function validMetadataGateway(path){return path==='/api/catalog/metadata';}
export function parseWikidataPage(json,type){
 const entries=Array.isArray(json?.search)?json.search:[];
 const checks={Movie:/\b(film|motion picture|documentary|animation)\b/i,Game:/\b(video game|computer game|interactive fiction)\b/i,
  Music:/\b(album|song|single|soundtrack|music)\b/i,TV:/\b(television series|tv series|television program|television show|sitcom|web series)\b/i,
  Anime:/\b(anime|japanese animated|japanese animation)\b/i,Manga:/\b(manga|japanese comics)\b/i,
  Comic:/\b(comic book|graphic novel|comics series|comic strip)\b/i};
 const rows=entries.flatMap(w=>{
  if(!/^Q\d+$/.test(String(w?.id||''))||!w.label)return [];
  const desc=norm(w.description);if(!checks[type]?.test(desc))return [];
  return [makeCatalogCandidate({provider:'wikidata',id:w.id,type,title:w.label,description:desc,year:Number(desc.match(/\b(?:19|20)\d{2}\b/)?.[0])||null})];
 });
 return {rows:distinctCatalog(rows),hasMore:json?.['search-continue']!==undefined,continuation:json?.['search-continue']??null,provider:'Wikidata',total:null};
}
async function fetchData(fetchImpl,url,options){let res;try{res=await fetchImpl(url,options);}catch(e){if(e?.name==='AbortError')throw e;throw new Error('Catalog connection failed.');}if(!res.ok){if(res.status===404)return {notFound:true};if(res.status===429)throw new Error('Catalog rate limit reached. Please slow down.');throw new Error('Catalog returned HTTP '+res.status);}return res.json();}
const unsupported=(message)=>({rows:[],hasMore:false,total:null,provider:'Not connected',notice:message});
export async function browseExplore({category='TV',mode='search',term='',page=1,continuation=null,fetchImpl=fetch,signal,gameGateway=''}={}){
 const c=categoryRecord(category);if(!EXPLORE_MODES.includes(mode))throw new Error('Invalid discovery mode.');if(!Number.isInteger(page)||page<1||page>100000)throw new Error('Invalid page.');
 const q=norm(term,100);const opts={signal,headers:{Accept:'application/json'}};
 if(category==='All')return unsupported('Select a category for a long list. All media offers category shortcuts and your local recommendations.');
 if(['Anime','AnimeFilm','AnimeSeries','Manga'].includes(category))return unsupported('No licensed live catalog is currently connected for this category. Manual tracking still works; a suitable provider is needed.');
 if(category==='Animation'||category==='Documentary'){
  if(mode!=='search'||!q)return unsupported('This facet requires an explicit search until a provider supports filtered browsing.');
 }
 if(category==='Classics'){
  if(mode==='trending')return unsupported('Gutenberg publishes cumulative download counts, not a verified real-time trending chart. Try Popular.');
  if(mode==='new'&&!q)return unsupported('Gutenberg book IDs do not identify original publication dates. Search or browse Popular instead.');
  const args=new URLSearchParams({page:String(page),sort:mode==='new'?'descending':'popular'});
  if(q)args.set('search',q);
  const json=await fetchData(fetchImpl,'https://gutendex.com/books?'+args,opts);
  const parsed=parseGutenbergPage(json);
  if(mode==='new'&&q)parsed.notice='Newest Gutenberg catalog IDs among query matches, NOT newly published books.';
  if(mode==='search'&&q)parsed.notice='Public-domain catalog matches, ordered by cumulative Gutenberg downloads.';
  return parsed;
 }
 if(category==='Book'||category==='Comic'){
  const query=q||(category==='Comic'?'graphic novels':'fiction');
  const args={q:query,page:String(page),limit:String(EXPLORE_PER_PAGE),fields:'key,title,author_name,first_publish_year,subject,cover_i'};
  if(mode==='trending'&&!q)args.sort='trending';
  if(mode==='new'&&!q)args.sort='new';
  const json=await fetchData(fetchImpl,'https://openlibrary.org/search.json?'+new URLSearchParams(args),opts);
  const parsed=parseBookPage(json,category);parsed.hasMore=Number.isFinite(Number(json?.numFound??json?.num_found))?((page-1)*EXPLORE_PER_PAGE+parsed.rows.length)<Number(json.numFound??json.num_found):parsed.rows.length>=EXPLORE_PER_PAGE;return {...parsed,notice:q?'Search ranked by Open Library; results are paginated':mode==='trending'?'Trending within a broad fiction query — not every book':mode==='new'?'Recently published within a broad fiction query': 'Browsing results from Open Library; not a global ranking'};
 }
 if(category==='TV'){
  if(mode==='search'&&q){const json=await fetchData(fetchImpl,'https://api.tvmaze.com/search/shows?'+new URLSearchParams({q}),opts);return {...parseTVPage(json),hasMore:false,notice:'TVmaze returns its full relevance-ranked search set; this endpoint has no page cursor.'};}
  if(mode==='trending'||mode==='popular'||mode==='recommended')return unsupported('TVmaze does not publish a global trending/popularity list on this endpoint. Switch to Catalog index or search.');
  const json=await fetchData(fetchImpl,'https://api.tvmaze.com/shows?page='+String(page-1),opts);
  if(json?.notFound)return {rows:[],hasMore:false,total:null,provider:'TVmaze',notice:'End of TVmaze catalog.'};
  return {...parseTVPage(json),hasMore:true,notice:'TVmaze catalog index ordered by provider ID, NOT by release date or popularity. Continue until the provider returns 404.'};
 }
 if(['Podcast','Audiobook','Music','Movie'].includes(category)&&q){
  const media={Podcast:'podcast',Audiobook:'audiobook',Music:'music',Movie:'movie'}[category];
  const entity={Podcast:'podcast',Audiobook:'audiobook',Music:'album',Movie:'movie'}[category];
  const params=new URLSearchParams({term:q,media,entity,limit:'200',country:'US',explicit:'No'});
  if(category!=='Movie'){
   const json=await fetchData(fetchImpl,'https://itunes.apple.com/search?'+params,opts);
   return {...parseApplePage(json,category),notice:'Apple returns a bounded search set (up to 200); there is no search page cursor. Displaying provider results, not claiming full coverage.'};
  }
  const wargs=new URLSearchParams({action:'wbsearchentities',search:q,language:'en',uselang:'en',limit:'50',format:'json',origin:'*'});
  if(continuation!==null)wargs.set('continue',String(continuation));
  const attempts=await Promise.allSettled([
   page===1?fetchData(fetchImpl,'https://itunes.apple.com/search?'+params,opts):Promise.resolve({results:[]}),
   fetchData(fetchImpl,'https://www.wikidata.org/w/api.php?'+wargs,opts)
  ]);
  const apple=attempts[0].status==='fulfilled'?parseApplePage(attempts[0].value,category):{rows:[]};
  const wiki=attempts[1].status==='fulfilled'?parseWikidataPage(attempts[1].value,category):{rows:[],hasMore:false};
  if(attempts.every(a=>a.status==='rejected'))throw new Error('Both film catalog requests failed. Retry or create manually.');
  return {rows:distinctCatalog([...apple.rows,...wiki.rows]),hasMore:wiki.hasMore,continuation:wiki.continuation,provider:'Apple + Wikidata',total:null,notice:'Includes released catalog entries and Wikidata film records. Unreleased sequels appear only when indexed by a source; completeness cannot be guaranteed.'};
 }
 if(category==='Game'&&validGameGateway(gameGateway)){
  if(mode==='trending'&&!q)return unsupported('RAWG does not expose a verified real-time trending feed in this integration. Choose Popular (most collected) or New (release date).');
  const args=new URLSearchParams({page:String(page),page_size:String(EXPLORE_PER_PAGE)});
  if(q){args.set('search',q);args.set('search_precise','true');}
  else args.set('ordering',mode==='new'?'-released':'-added');
  try{
   const json=await fetchData(fetchImpl,gameGateway+'?'+args,opts);
   if(json?.notFound)throw new Error('Optional game catalog gateway is unavailable.');
   return parseRawgPage(json);
  }catch(e){if(e?.name==='AbortError')throw e;
   if(!q)return unsupported('The optional game catalog server is unavailable. Use exact game search or manual tracking.');
   // A failed optional integration cannot make keyless/manual game search vanish.
  }
 }
 if(category==='Game'||category==='Movie'||category==='Music'){
  if(!q)return unsupported('An explicit query is needed for this category. Public Wikidata does not offer a trustworthy global trending chart.');
  const params=new URLSearchParams({action:'wbsearchentities',search:q,language:'en',uselang:'en',limit:'50',format:'json',origin:'*'});
  if(continuation!==null)params.set('continue',String(continuation));
  const json=await fetchData(fetchImpl,'https://www.wikidata.org/w/api.php?'+params,opts);
  return {...parseWikidataPage(json,category),notice:'Wikidata entity matches are filtered by public descriptions; some titles may be missing.'};
 }
 return unsupported('No connected provider supplies this feed.');
}
