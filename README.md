/* Vastbound shell + opt-in-to-view public poster thumbnails. No API, saved items,
 * private URLs, navigation, credentials, or user history are cached here. */
const CACHE='vastbound-shell-fixed-stage-1';
const ASSETS=['./','./index.html','./src/styles.css','./src/core.mjs','./src/app.mjs','./src/storage.mjs','./src/backup.mjs','./src/catalog.mjs','./src/explore.mjs','./src/multi_search.mjs','./src/media_cache.mjs','./src/library_engine.mjs','./src/media_details.mjs','./src/living_dossier.mjs','./favicon.svg','./manifest.webmanifest','./assets/vastbound-approved-identity.webp'];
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


## Development update 0.13 — Fixed Living Dossier

The dossier now fits within the available viewport and **does not vertically or horizontally scroll**. The title header, same-category previous/next arrows, tab navigation, quick actions, and recommendation placement control stay visible. Detailed content is organized into bounded, explicitly paginated panes: synopsis, complete personal notes, production credits, episodes, activity, artwork and metadata editing. Long descriptions are paginated, not discarded. Metadata changes are saved per page.

The related-title panel is now a **true overlay** on top of the detail window, rather than a column that reduces the main pane width. It alone supports vertical scrolling. It can be positioned on the right, left, bottom or floating; it can also be disabled. Keyboard focus is restricted to the drawer while it is open, and the opener regains focus after closing it. The dossier remembers the active filtered/sorted sequence for previous/next navigation.

The fixed layout has been browser-tested at 1280×850, 900×600, 390×844, and 320×568. The provider integrations and storage architecture have not changed. On extremely small viewports or while an onscreen keyboard is open, some controls may be cramped; manual accessibility audits on real devices remain necessary. This is still a development build, not a hosted production certification.

### Connected Worlds (Vastbound 0.15 development)

Open a saved title's Living Dossier and select **Connections**. Choose a relationship, type at least two letters of another saved title, then select the matching result. You can choose **Direct links** or **Entire universe** to explore chains of explicitly related titles. Click a connected title to open its dossier; the back/forward arrows switch through that title's own media category. The direct connection is bidirectional in presentation but stored once to avoid divergent copies.

This feature is *curated by the user*: it does **not** claim to discover or confirm franchises automatically from third-party catalogs. To link an untracked sequel, first save it from Find Media or create it manually. Each title retains independent ratings, status, lists, notes, artwork and session history. Connections survive version-1 JSON backups and old v0.2 imports. Invalid or orphaned relationship records are rejected at import, while deleting a title removes links pointing to it.

The patch is a tested standalone/browser-local development build, not production-certified sync or hosted catalog integration. See `docs/CONNECTED_WORLDS.md` for relationship directions, import rules, tests and unresolved features.

### Personal Atlas (Vastbound 0.16 development)

Open **Insights** to see an editorial story calculated from actual session events, weekday/daily rhythm, the most revisited saved titles, time by medium, private rating distributions, genre tastes, a dated annual recap, and a session journal for corrections. Choose a medium and 7/30/90/365 days or all time. The comparison is against an equal preceding window; all-time cannot be compared to an arbitrary previous window. Events and streaks are consistently grouped by UTC date; periods use actual elapsed days. A title's Completed status never creates fictitious watch time. Personal ratings/genre breakdowns are explicitly labeled current **lifetime snapshots**, not period activity. Correcting/deleting session events changes all computed statistics. No external AI, user profiling service, or provider API is required.

Personal Atlas CSV export is initiated by the user and includes personal title names and aggregate numbers, but no notes, API keys or individual session logs. Treat it as private. New charts use bundled CSS with no chart-library network dependency. Existing Insights modules remain optional and reorderable through Customize panels. The added modules have unit and controlled Chromium UI tests; production HTTPS/IndexedDB and independent device checks remain necessary.
