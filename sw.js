/* Vastbound shell + opt-in-to-view public poster thumbnails. No API, saved items,
 * private URLs, navigation, credentials, or user history are cached here. */
const CACHE='vastbound-shell-connections-1';
const ASSETS=['./','./index.html','./src/styles.css','./src/core.mjs','./src/insights_engine.mjs','./src/app.mjs','./src/storage.mjs','./src/backup.mjs','./src/catalog.mjs','./src/explore.mjs','./src/multi_search.mjs','./src/media_cache.mjs','./src/library_engine.mjs','./src/media_details.mjs','./src/living_dossier.mjs','./src/discovery_dossier.mjs','./src/connections.mjs','./favicon.svg','./manifest.webmanifest','./assets/vastbound-approved-identity.webp'];
const SHELL_URLS=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).pathname));
const ART='vastbound-public-art-1',ART_META='vastbound-public-art-meta-1';
const MAX_ART=80, ART_TTL=7*86400000;
function isPoster(url){return url.protocol==='https:'&&(
 url.hostname==='media.rawg.io'||url.hostname==='is1-ssl.mzstatic.com'||url.hostname==='is2-ssl.mzstatic.com'||url.hostname==='is3-ssl.mzstatic.com'||url.hostname==='is4-ssl.mzstatic.com'||url.hostname==='is5-ssl.mzstatic.com'||url.hostname==='covers.openlibrary.org'||url.hostname==='books.google.com'||url.hostname==='books.googleusercontent.com'||url.hostname==='media.kitsu.app'||url.hostname==='media.kitsu.io'||url.hostname==='image.tmdb.org'||url.hostname==='static.tvmaze.com'||url.hostname.endsWith('.tvmaze.com')&&url.hostname!=='api.tvmaze.com'
 )&&!url.searchParams.has('token')&&!url.searchParams.has('key');}
async function trimPosters(){
 const art=await caches.open(ART),meta=await caches.open(ART_META),requests=await art.keys(),now=Date.now();
 for(const req of requests){const stamp=await meta.match(req);const saved=Number(stamp?await stamp.text():0);if(!saved||now-saved>ART_TTL){await art.delete(req);await meta.delete(req);}}
 const remaining=await art.keys();
 if(remaining.length>MAX_ART){for(const req of remaining.slice(0,remaining.length-MAX_ART)){await art.delete(req);await meta.delete(req);}}
}
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
 caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('vastbound-shell-')&&key!==CACHE).map(key=>caches.delete(key)))),
 trimPosters()
]).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin){
  if(request.destination!=='image'||!isPoster(url))return;
  event.respondWith((async()=>{
   const art=await caches.open(ART),meta=await caches.open(ART_META),cached=await art.match(request);
   if(cached){const stamp=await meta.match(request);const saved=Number(stamp?await stamp.text():0);if(saved&&Date.now()-saved<=ART_TTL)return cached;await art.delete(request);await meta.delete(request);}
   const response=await fetch(request);
   if(response.ok||response.type==='opaque'){
    try{await art.put(request,response.clone());await meta.put(request,new Response(String(Date.now())));await trimPosters();}catch{}
   }
   return response;
  })());return;
 }
 // Explicitly forbid caching same-origin APIs or URL variants with query/credentials.
 if(!SHELL_URLS.has(url.pathname)||url.search)return;
 event.respondWith(fetch(request).then(response=>{
  if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy)).catch(()=>{});}
  return response;
 }).catch(()=>caches.match(request).then(cached=>cached||Response.error())));
});
