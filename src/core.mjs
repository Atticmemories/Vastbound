/* Vastbound: framework-independent tracking domain model.
 * This prototype is original code, informed by public project documentation.
 * It does not copy code from Yamtrack, Floppy, Tonkatsu Box, or Atrium.
 */
import {normalizeCatalogSource} from './catalog.mjs';
import {normalizeSavedViews} from './library_engine.mjs';
import {normalizeDossier} from './media_details.mjs';
import {normalizeQueues,normalizeDossierDock} from './living_dossier.mjs';
import {normalizeConnections,setConnectionUpdate,pruneConnections} from './connections.mjs';
export const TYPES = ['Movie','TV','Anime','Manga','Game','Book','Comic','Music','Podcast','Audiobook'];
export const STATUSES = ['Planning','In progress','Completed','Paused','Dropped'];
export const VERSION = 1; // Existing Universe Lab/Vastbound JSON remains importable
export const UNITS=['episodes','chapters','volumes','pages','hours','tracks','issues','levels','custom'];
export const HOME_WIDGETS = [
 {id:'continue',label:'Continue exploring',description:'Your in-progress titles'},
 {id:'for-you',label:'Recommended for you',description:'Local, explainable genre matches'},
 {id:'because',label:'Because you loved…',description:'Suggestions connected to favorite titles'},
 {id:'most-time',label:'Most time spent with',description:'Actual session minutes, not estimated runtimes'},
 {id:'new-releases',label:'New releases',description:'Release dates from your records; live provider pending'},
 {id:'recent',label:'Recently collected',description:'Recently added to your library'},
 {id:'vault-preview',label:'Milestones in motion',description:'A glimpse of your Trophy Vault'},
];
export const DEFAULT_HOME_ORDER = HOME_WIDGETS.map(w=>w.id);
export const OFFLINE_DISCOVERY = [
 {id:'contact',title:'Contact',type:'Movie',genre:'Science fiction',year:1997},
 {id:'blade-runner',title:'Blade Runner 2049',type:'Movie',genre:'Science fiction',year:2017},
 {id:'ex-machina',title:'Ex Machina',type:'Movie',genre:'Science fiction',year:2014},
 {id:'dark',title:'Dark',type:'TV',genre:'Mystery',year:2017},
 {id:'the-night-of',title:'The Night Of',type:'TV',genre:'Mystery',year:2016},
 {id:'outer-wilds',title:'Outer Wilds',type:'Game',genre:'Exploration',year:2019},
 {id:'journey',title:'Journey',type:'Game',genre:'Exploration',year:2012},
 {id:'ori',title:'Ori and the Blind Forest',type:'Game',genre:'Platformer',year:2015},
 {id:'inside',title:'Inside',type:'Game',genre:'Platformer',year:2016},
 {id:'mushishi',title:'Mushishi',type:'Anime',genre:'Fantasy',year:2005},
 {id:'violet-evergarden',title:'Violet Evergarden',type:'Anime',genre:'Fantasy',year:2018},
 {id:'made-in-abyss',title:'Made in Abyss',type:'Anime',genre:'Fantasy',year:2017},
 {id:'monster',title:'Monster',type:'Manga',genre:'Mystery',year:1994},
 {id:'twentieth-century',title:'20th Century Boys',type:'Manga',genre:'Mystery',year:1999},
 {id:'piranesi',title:'Piranesi',type:'Book',genre:'Fantasy',year:2020},
 {id:'the-expanse',title:'Leviathan Wakes',type:'Book',genre:'Science fiction',year:2011},
 {id:'saga',title:'Saga',type:'Comic',genre:'Fantasy',year:2012},
];
const validHomeIds = new Set(DEFAULT_HOME_ORDER);
export function cleanHomeOrder(order){
 const unique = Array.isArray(order) ? [...new Set(order.filter(id=>validHomeIds.has(id)))] : [];
 return [...unique,...DEFAULT_HOME_ORDER.filter(id=>!unique.includes(id))];
}
export function homePreferences(settings={}){
 return {
  order:cleanHomeOrder(settings.homeOrder),
  hidden:Array.isArray(settings.homeHidden)?[...new Set(settings.homeHidden.filter(id=>validHomeIds.has(id)))]:[],
  cards:[3,4,6].includes(Number(settings.homeCards))?Number(settings.homeCards):4,
  focus:['All',...TYPES].includes(settings.homeFocus)?settings.homeFocus:'All',
  heroSize:settings.homeHeroSize==='comfortable'?'comfortable':'compact',
 };
}
export function trackTimeByItem(state){
 const totals=new Map(state.items.map(x=>[x.id,0]));
 for(const e of state.events) if(e.action==='session'&&totals.has(e.itemId)) totals.set(e.itemId,totals.get(e.itemId)+e.minutes);
 return [...state.items].map(item=>({...item,loggedMinutes:totals.get(item.id)||0})).filter(x=>x.loggedMinutes>0).sort((a,b)=>b.loggedMinutes-a.loggedMinutes||a.title.localeCompare(b.title));
}
export function recentReleases(state,now=new Date(),days=180){
 const t=now.getTime();
 return state.items.filter(item=>item.releaseDate&&Number.isFinite(Date.parse(item.releaseDate)))
  .filter(item=>{const delta=t-new Date(item.releaseDate+'T12:00:00').getTime();return delta>=0&&delta<=days*86400000;})
  .sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate));
}
// Offline recommendation preferences are explicit, portable, and never inferred from mere plans.
export function discoveryPreferences(settings={}) {
 const mode=['balanced','familiar','explore','off'].includes(settings.discoveryMode)?settings.discoveryMode:'balanced';
 const genres=(value)=>String(value??'').split(',').map(x=>x.trim().slice(0,40)).filter(Boolean).slice(0,16).filter((x,i,arr)=>arr.findIndex(v=>v.toLowerCase()===x.toLowerCase())===i);
 const hidden=Array.isArray(settings.hiddenIdeas)?[...new Set(settings.hiddenIdeas.filter(id=>OFFLINE_DISCOVERY.some(c=>c.id===id)))].slice(0,OFFLINE_DISCOVERY.length):[];
 return {mode,likedGenres:genres(settings.likedGenres),mutedGenres:genres(settings.mutedGenres),hiddenIdeas:hidden};
}
export function suggestions(state,{focus='All',limit=4,exclude=[]}={}){
 const prefs=discoveryPreferences(state.settings);
 if(prefs.mode==='off')return [];
 const added=new Set(state.items.map(i=>i.type+'|'+i.title.toLocaleLowerCase()));
 const excluded=new Set([...exclude,...prefs.hiddenIdeas]);
 const loved=state.items.filter(i=>i.status!=='Dropped'&&i.rating!==null&&i.rating>=7.5);
 const muted=new Set(prefs.mutedGenres.map(x=>x.toLowerCase()));
 const liked=new Set(prefs.likedGenres.map(x=>x.toLowerCase()));
 const candidates=OFFLINE_DISCOVERY.filter(c=>!added.has(c.type+'|'+c.title.toLocaleLowerCase())&&!excluded.has(c.id)&&!muted.has(c.genre.toLowerCase())&&(focus==='All'||c.type===focus));
 return candidates.map(c=>{
  const genre=c.genre.toLowerCase();
  const matched=loved.filter(x=>x.genre.toLowerCase().split(',').map(s=>s.trim()).includes(genre));
  const source=[...matched].sort((a,b)=>(b.rating??0)-(a.rating??0))[0]??null;
  const affinity=matched.reduce((sum,x)=>sum+Math.max(1,x.rating-6),0);
  const preference=liked.has(genre)?5:0;
  const score=prefs.mode==='explore'?preference+(matched.length?affinity*0.15:3):prefs.mode==='familiar'?preference*1.5+affinity*2:preference+affinity;
  const reason=source?`Shares ${c.genre} with ${source.title}`:liked.has(genre)?`You selected ${c.genre} as a favorite genre`:prefs.mode==='explore'?'Unfamiliar genre to explore from our offline examples':'General offline catalog example';
  return {...c,score,sourceTitle:source?.title??null,sourceGenre:source?c.genre:null,reason};
 }).sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title)).slice(0,Math.max(0,Math.min(30,limit)));
}

export const AUTOMATION_TRIGGERS=['added','completed','high-rating'];
export const AUTOMATION_ACTIONS=['favorite','tag','shelf'];
export function normalizeAutomationRules(value){
 if(!Array.isArray(value))return [];
 const seen=new Set();return value.slice(0,32).flatMap(input=>{
  if(!input||typeof input!=='object')return [];
  const id=String(input.id??'').trim().slice(0,64);
  if(!id||seen.has(id)||!AUTOMATION_TRIGGERS.includes(input.trigger)||!AUTOMATION_ACTIONS.includes(input.action))return [];
  seen.add(id);
  const mediaType=['All',...TYPES].includes(input.mediaType)?input.mediaType:'All';
  const threshold=Number.isFinite(Number(input.threshold))?Math.max(1,Math.min(10,Number(input.threshold))):9;
  const value=String(input.value??'').trim().replaceAll(',', ' ').slice(0,48);
  if(input.action!=='favorite'&&!value)return [];
  return [{id,enabled:input.enabled===true,trigger:input.trigger,action:input.action,mediaType,threshold,value}];
 });
}
// Deterministic, idempotent rules: run only on explicit user changes, never on imports, startup, or settings edits.
export function applyAutomationRules(before,after,date=new Date()){
 const rules=normalizeAutomationRules(after.settings?.automationRules).filter(r=>r.enabled);
 if(!rules.length)return after;
 const previous=new Map(before.items.map(i=>[i.id,i]));
 const stamp=iso(date);const automated=[];
 const items=after.items.map(original=>{
  const old=previous.get(original.id),fields=new Set(),firedRuleIds=new Set();let changed={...original};
  for(const rule of rules){
   if(rule.mediaType!=='All'&&rule.mediaType!==original.type)continue;
   const triggered=rule.trigger==='added'?!old:rule.trigger==='completed'?Boolean(old&&old.status!=='Completed'&&original.status==='Completed'):
     original.rating!==null&&original.rating>=rule.threshold&&(!old||old.rating===null||old.rating<rule.threshold);
   if(!triggered)continue;
   if(rule.action==='favorite'&&!changed.favorite){changed.favorite=true;fields.add('favorite');firedRuleIds.add(rule.id);}
   if(rule.action==='tag'||rule.action==='shelf'){
    const key=rule.action==='tag'?'tags':'shelves',max=key==='tags'?180:160;
    const existing=String(changed[key]||'').split(',').map(v=>v.trim()).filter(Boolean);
    if(!existing.some(v=>v.toLowerCase()===rule.value.toLowerCase())){
     const joined=[...existing,rule.value].join(', ');
     // Never silently truncate a user's collection taxonomy.
     if(joined.length<=max){changed[key]=joined;fields.add(key);firedRuleIds.add(rule.id);}
    }
   }
  }
  if(!fields.size)return original;
  changed.updatedAt=stamp;
  automated.push(event(original.id,'updated',date,{fields:[...fields],automated:true,automationRuleIds:[...firedRuleIds],automationBefore:Object.fromEntries([...fields].map(k=>[k,original[k]])),automationAfter:Object.fromEntries([...fields].map(k=>[k,changed[k]]))}));
  return changed;
 });
 return automated.length?{...after,items,events:[...after.events,...automated]}:after;
}

// Reversal is deliberately conservative: do not overwrite a subsequent manual
// edit to a field that automation touched. Log the reversal for full auditability.
export function revertAutomation(state,eventId,date=new Date()){
 const automated=state.events.find(e=>e.id===eventId&&e.automated===true);
 if(!automated||!automated.automationBefore||!automated.automationAfter)throw new Error('No reversible automation change exists for this event.');
 if(state.events.some(e=>e.revertedAutomation===eventId))throw new Error('This automatic change has already been reverted.');
 const old=state.items.find(x=>x.id===automated.itemId);
 if(!old)throw new Error('The affected title no longer exists.');
 const changes=Object.keys(automated.automationAfter);
 if(!changes.length||changes.some(k=>!['favorite','tags','shelves'].includes(k)||old[k]!==automated.automationAfter[k]))
  throw new Error('A field changed after this automation. Nothing was overwritten.');
 const next=normalizeEntry({...old,...automated.automationBefore,updatedAt:iso(date)});
 return {...state,items:state.items.map(i=>i.id===old.id?next:i),events:[...state.events,event(old.id,'updated',date,{fields:changes,revertedAutomation:eventId})]};
}

const TYPES_SET = new Set(TYPES);
const STATUSES_SET = new Set(STATUSES);
const trim = (x, max=160) => String(x ?? '').trim().slice(0,max);
const clamp = (x, min, max) => Math.min(max,Math.max(min,Number.isFinite(Number(x)) ? Number(x) : 0));
const iso = (d) => new Date(d).toISOString();
const strictNumber=(value,min,max,label)=>{const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw new Error(`${label} must be between ${min} and ${max}.`);return n;};
const safeDate = value => { const t=Date.parse(value); if(!Number.isFinite(t)) throw new Error('Invalid item timestamp.'); return new Date(t).toISOString(); };
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `m${Math.random().toString(36).slice(2)}${Date.now()}`;
export function emptyState() { return { version:VERSION, items:[], events:[], settings:{ theme:'obsidian', tone:'reflective', density:'cozy', demo:false, accent:'auto', homeOrder:[...DEFAULT_HOME_ORDER], homeHidden:[], homeCards:4, homeFocus:'All', homeHeroSize:'compact', posterSize:'medium', fontStyle:'modern', cardShape:'soft', motion:'system', ambience:'on', libraryView:'grid', insightOrder:['atlas','taste','recap','journals','heatmap','trend','mix'], insightHidden:['trend','mix'], customThemes:[], activePreset:'', backdrop:'aurora', sidebarMode:'full', contentWidth:'balanced', discoveryMode:'balanced',likedGenres:'',mutedGenres:'',hiddenIdeas:[],automationRules:[],savedViews:[],backupReminderDays:0,lastBackupAt:'',dossierDock:'right' } }; }
function sourceFitsType(source,type){
 if(!source)return true;
 const supported={openlibrary:['Book','Comic','Manga'],gutenberg:['Book'],anilist:['Anime','Manga'],kitsu:['Anime','Manga'],tvmaze:['TV'],wikidata:['Movie','TV','Anime','Manga','Game','Comic','Music'],itunes:['Movie','Music','Podcast','Audiobook'],rawg:['Game'],googlebooks:['Book','Comic','Manga'],tmdb:['Movie','TV'],musicbrainz:['Music']};
 return Boolean(supported[source.provider]?.includes(type))&&(!['anilist','kitsu'].includes(source.provider)||source.type===type);
}
export function normalizeEntry(data) {
  const title=trim(data.title);
  if (!title) throw new Error('A title is required.');
  if (!TYPES_SET.has(data.type)) throw new Error('Unsupported media category.');
  const status=STATUSES_SET.has(data.status) ? data.status : 'Planning';
  const source=normalizeCatalogSource(data.source);
  if((data.source!=null&&!source)||!sourceFitsType(source,data.type))throw new Error('Invalid or mismatched catalog source.');
  const quantity = v => v === '' || v === undefined || v === null ? null : (Number.isInteger(Number(v)) && Number(v)>=0 && Number(v)<=1_000_000 ? Number(v) : (()=>{throw new Error('Progress units must be whole numbers between 0 and 1,000,000.');})());
  const progressCurrent=quantity(data.progressCurrent),progressTotal=quantity(data.progressTotal);
  if(progressCurrent!==null&&progressTotal!==null&&(progressTotal===0||progressCurrent>progressTotal)) throw new Error('Current progress cannot exceed a positive total.');
  const progress=progressCurrent!==null&&progressTotal!==null?Math.round(progressCurrent/progressTotal*100):Math.round(data.progress==null||data.progress===''?0:strictNumber(data.progress,0,100,'Progress')); 
  return { title, type:data.type, status, genre:trim(data.genre,70), source, dossier:normalizeDossier(data.dossier||{}),connections:normalizeConnections(data.connections,data.id),
    rating:data.rating === '' || data.rating == null ? null : Math.round(strictNumber(data.rating,0,10,'Rating')*10)/10,
    progress,progressCurrent,progressTotal,progressUnit:UNITS.includes(data.progressUnit)?data.progressUnit:'custom',
    favorite:data.favorite===true||data.favorite==='on'||data.favorite==='true',queues:normalizeQueues(data.queues),
    shelves:trim(data.shelves,160),tags:trim(data.tags,180),
    note:trim(data.note,500),
    releaseDate: typeof data.releaseDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(data.releaseDate)&&!Number.isNaN(new Date(data.releaseDate+'T12:00:00Z').getTime())&&new Date(data.releaseDate+'T12:00:00Z').toISOString().slice(0,10)===data.releaseDate?data.releaseDate:'',
    id:trim(data.id,100) || makeId(), addedAt: safeDate(data.addedAt || new Date()),
    updatedAt:safeDate(data.updatedAt || new Date())
  };
}
const event=(itemId, action, date, extra={})=>({id:makeId(),itemId,action,at:iso(date),...extra});
export function addItem(state, raw, date=new Date()) {
  const data=normalizeEntry(raw);
  const duplicate=state.items.some(x=>(x.title.toLocaleLowerCase()===data.title.toLocaleLowerCase() && x.type===data.type)||(data.source&&x.source?.provider===data.source.provider&&x.source?.id===data.source.id));
  if (duplicate) throw new Error('That title already exists in this media category.');
  data.addedAt=iso(date); data.updatedAt=iso(date);
  const events=[...state.events,event(data.id,'added',date)];
  // Importing/adding an already-completed title does not prove when it was finished.
  return {...state,items:[data,...state.items],events};
}
export function updateItem(state,id,patch,date=new Date()) {
  const existing=state.items.find(x=>x.id===id);
  if(!existing) throw new Error('This item no longer exists.');
  const allowed={...existing};
  for(const key of ['title','type','status','genre','rating','progress','progressCurrent','progressTotal','progressUnit','favorite','queues','shelves','tags','note','releaseDate','dossier','connections']) if(Object.hasOwn(patch,key)) allowed[key]=patch[key];
  if(Object.hasOwn(patch,'type')&&patch.type!==existing.type)allowed.source=null;
  const next=normalizeEntry(allowed);
  if(state.items.some(x=>x.id!==id&&x.type===next.type&&x.title.toLowerCase()===next.title.toLowerCase())) throw new Error('Duplicate title.');
  const changed=['title','type','status','genre','rating','progress','progressCurrent','progressTotal','progressUnit','favorite','shelves','tags','note','releaseDate'].some(k=>next[k]!==existing[k])||JSON.stringify(next.dossier)!==JSON.stringify(existing.dossier)||JSON.stringify(next.source)!==JSON.stringify(existing.source)||JSON.stringify(next.connections)!==JSON.stringify(existing.connections);
  if(!changed) return state;
  next.updatedAt=iso(date);
  const events=[...state.events,event(id,next.status==='Completed'&&existing.status!=='Completed'?'completed':'updated',date,{fields:Object.keys(patch).filter(k=>next[k]!==existing[k])})];
  return {...state,items:state.items.map(x=>x.id===id?next:x),events};
}
// Attach an external identifier to a manually-entered title, without changing
// ratings, status, progress, notes, or history. Never link the same source twice.
export function linkCatalogSource(state,id,raw,date=new Date()){
 const item=state.items.find(x=>x.id===id);
 if(!item)throw new Error('Title no longer exists.');
 const source=normalizeCatalogSource(raw);
 if(!source)throw new Error('Invalid catalog source.');
 if(!sourceFitsType(source,item.type))throw new Error('Catalog source does not match this media category.');
 if(item.source?.provider===source.provider&&item.source?.id===source.id)return state;
 if(item.source)throw new Error('This title is already linked to a different catalog identity.');
 if(state.items.some(x=>x.id!==id&&x.source?.provider===source.provider&&x.source?.id===source.id))throw new Error('Catalog identity is linked to another title.');
 const updated={...item,source,updatedAt:iso(date)};
 return {...state,items:state.items.map(x=>x.id===id?updated:x),events:[...state.events,event(id,'updated',date,{fields:['source']})]};
}
export function logSession(state,id,minutes,date=new Date()) {
  if(!state.items.some(x=>x.id===id)) throw new Error('Item not found.');
  const value=Number(minutes);
  if(!Number.isInteger(value)||value<=0||value>1440) throw new Error('Enter between 1 and 1,440 minutes.');
  return {...state,events:[...state.events,event(id,'session',date,{minutes:Math.round(value)})]};
}
export function deleteItem(state,id) {
  return {...state,items:pruneConnections(state.items,[id]),events:state.events.filter(x=>x.itemId!==id)};
}
export function metrics(state,{type='All',days=0,now=new Date()}={}) {
  const items=state.items.filter(x=>type==='All'||x.type===type);
  const ids=new Set(items.map(x=>x.id));
  const after=days>0?new Date(now.getTime()-days*86400000):null;
  const events=state.events.filter(x=>ids.has(x.itemId)&&(!after||new Date(x.at)>=after)&&new Date(x.at)<=now);
  const sessions=events.filter(x=>x.action==='session');
  const totalMinutes=sessions.reduce((sum,x)=>sum+(Number(x.minutes)||0),0);
  const rated=items.filter(x=>x.rating!=null);
  const byType=Object.fromEntries(TYPES.map(t=>[t,items.filter(x=>x.type===t).length]));
  const byGenre={};
  for(const x of items) if(x.genre) for(const g of x.genre.split(',').map(y=>y.trim()).filter(Boolean)) byGenre[g]=(byGenre[g]||0)+1;
  const byDay={};
  for(const e of events) if(e.action!=='added') { const day=e.at.slice(0,10); byDay[day]=(byDay[day]||0)+1; }
  return { items,events,totalMinutes,trackedHours:Math.floor(totalMinutes/60),trackedRemaining:totalMinutes%60,
    total:items.length,completed:items.filter(x=>x.status==='Completed').length,
    active:items.filter(x=>x.status==='In progress').length,planning:items.filter(x=>x.status==='Planning').length,
    avgRating:rated.length?Math.round(rated.reduce((s,x)=>s+x.rating,0)/rated.length*10)/10:null,
    byType,byGenre,byDay,activeDays:Object.keys(byDay).length,sessions:sessions.length};
}
export function narrative(m,tone='reflective') {
  if(!m.total) return {headline:'Every universe begins with a single story.',detail:'Add your first film, game, manga or book. Your story starts here.'};
  const hours=m.totalMinutes>=60?`${m.trackedHours}h ${m.trackedRemaining?`${m.trackedRemaining}m`:''}`.trim():`${m.totalMinutes} minutes`;
  if(tone==='minimal') return {headline:`${m.total} titles. ${m.completed} completed.`,detail:`${m.totalMinutes?hours+' logged. ':'No time sessions logged yet. '}${m.active} in progress.`};
  if(tone==='playful') return {headline:`${m.total} worlds discovered. And you're just getting started.`,detail:m.totalMinutes?`You've deliberately logged ${hours} of adventures. Reality can wait.`:`${m.completed} completed. Your next obsession is waiting.`};
  return {headline:`You've made room for ${m.total} ${m.total===1?'story':'stories'} in your universe.`,detail:m.totalMinutes?`${hours} of real sessions logged across your collection. ${m.completed} stories completed.`:`${m.completed} completed, ${m.active} still unfolding. Your experiences deserve to be remembered.`};
}
const definitions=[
 {id:'first-light',name:'First Light',label:'Add your first title',target:1,kind:'total',tier:'Common',glyph:'✦'},
 {id:'finisher',name:'The Finisher',label:'Complete your first story',target:1,kind:'completed',tier:'Common',glyph:'◈'},
 {id:'crossroads',name:'Crossroads',label:'Explore three media categories',target:3,kind:'categories',tier:'Rare',glyph:'⌘'},
 {id:'timekeeper',name:'Timekeeper',label:'Log ten hours of sessions',target:600,kind:'minutes',tier:'Rare',glyph:'◷'},
 {id:'film-reel',name:'Silver Screen',label:'Complete five movies',target:5,kind:'movies',tier:'Epic',glyph:'▣'},
 {id:'constellation',name:'Constellation',label:'Explore six media categories',target:6,kind:'categories',tier:'Legendary',glyph:'✧'},
 {id:'storykeeper',name:'Storykeeper',label:'Complete ten titles',target:10,kind:'completed',tier:'Epic',glyph:'❖'},
 {id:'keepsake',name:'Keepsake',label:'Favorite your first title',target:1,kind:'favorites',tier:'Common',glyph:'♥'},
 {id:'collector',name:'Curator',label:'Organize five titles into named shelves',target:5,kind:'shelved',tier:'Rare',glyph:'▥'},
 {id:'worldhopper',name:'Worldhopper',label:'Collect 25 distinct titles',target:25,kind:'total',tier:'Epic',glyph:'✺'},
 {id:'deep-dive',name:'Deep Dive',label:'Log 50 hours of real sessions',target:3000,kind:'minutes',tier:'Legendary',glyph:'◉'},
 {id:'critic',name:'The Critic',label:'Rate at least ten titles',target:10,kind:'rated',tier:'Rare',glyph:'✎'},
 {id:'many-moods',name:'Many Moods',label:'Collect titles with eight distinct genre tags',target:8,kind:'genres',tier:'Epic',glyph:'❂'},
 {id:'booklight',name:'Booklight',label:'Finish five books',target:5,kind:'books',tier:'Rare',glyph:'▤'},
 {id:'curiosity',name:'Open Roads',label:'Start a collection of four different shelves',target:4,kind:'shelves',tier:'Rare',glyph:'⌑'},
 {id:'daybook',name:'The Daybook',label:'Record activity on 30 different days',target:30,kind:'activeDays',tier:'Epic',glyph:'☼'},
 {id:'listeners',name:'Listening Room',label:'Complete five music records',target:5,kind:'music',tier:'Rare',glyph:'♫'},
 {id:'wanderer',name:'Return Visitor',label:'Log 12 sessions across your universe',target:12,kind:'sessions',tier:'Epic',glyph:'⟡'},
 {id:'slow-burn',name:'A Long Goodbye',label:'Finish 20 different stories',target:20,kind:'completed',tier:'Legendary',glyph:'◍'},
 {id:'handpicked',name:'Handpicked',label:'Favorite ten titles for your archive',target:10,kind:'favorites',tier:'Epic',glyph:'♥'},
 {id:'several-horizons',name:'Several Horizons',label:'Collect fifty unique titles',target:50,kind:'total',tier:'Legendary',glyph:'✶'},
];
export function achievements(state){const m=metrics(state);const counts={total:m.total,completed:m.completed,categories:Object.values(m.byType).filter(Boolean).length,minutes:m.totalMinutes,movies:state.items.filter(x=>x.type==='Movie'&&x.status==='Completed').length,favorites:state.items.filter(x=>x.favorite).length,shelved:state.items.filter(x=>x.shelves?.trim()).length,rated:state.items.filter(x=>x.rating!=null).length,genres:new Set(state.items.flatMap(x=>x.genre.split(',').map(v=>v.trim().toLowerCase()).filter(Boolean))).size,books:state.items.filter(x=>x.type==='Book'&&x.status==='Completed').length,shelves:shelfNames(state).length,activeDays:Object.keys(m.byDay).length,music:state.items.filter(x=>x.type==='Music'&&x.status==='Completed').length,sessions:m.sessions};return definitions.map(a=>({...a,value:counts[a.kind],earned:counts[a.kind]>=a.target,percent:Math.min(100,Math.round(100*counts[a.kind]/a.target))}));}
export function shelfNames(state){return [...new Set(state.items.flatMap(i=>String(i.shelves||'').split(',').map(x=>x.trim()).filter(Boolean)))].sort((a,b)=>a.localeCompare(b));}
export function sessionByType(state,{days=0,now=new Date()}={}){const cutoff=days>0?now.getTime()-days*86400000:-Infinity;const byId=new Map(state.items.map(i=>[i.id,i.type]));const result=Object.fromEntries(TYPES.map(t=>[t,0]));for(const e of state.events){const t=Date.parse(e.at);if(e.action==='session'&&byId.has(e.itemId)&&t>=cutoff&&t<=now.getTime())result[byId.get(e.itemId)]+=e.minutes;}return result;}
export function ratingHistogram(state){const counts=Array(11).fill(0);for(const item of state.items){if(item.rating!==null)counts[Math.round(item.rating)]++;}return counts;}
export function recentSessions(state,limit=8){const titles=new Map(state.items.map(i=>[i.id,i]));return state.events.filter(e=>e.action==='session'&&titles.has(e.itemId)).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,limit).map(e=>({...e,item:titles.get(e.itemId)}));}
export function validateImport(obj,{preserveDemo=false}={}){
 if(!obj||obj.version!==VERSION||!Array.isArray(obj.items)||!Array.isArray(obj.events)||obj.items.length>50000||obj.events.length>500000) throw new Error('Invalid or unsupported Universe JSON file.');
 const ids=new Set(),titles=new Set(),sources=new Set();const items=obj.items.map(i=>{if(!i||typeof i!=='object'||typeof i.id!=='string'||!i.id.trim()||typeof i.addedAt!=='string'||typeof i.updatedAt!=='string'||!i.addedAt||!i.updatedAt)throw new Error('Imported titles require an ID and original timestamps; dates were not invented.');const x=normalizeEntry(i);if(ids.has(x.id)) throw new Error('Duplicate IDs in import.');const identity=x.type+'|'+x.title.toLocaleLowerCase();if(titles.has(identity))throw new Error('Duplicate title and type in import.');ids.add(x.id);titles.add(identity);if(x.source){const external=x.source.provider+':'+x.source.id;if(sources.has(external))throw new Error('Duplicate provider identity in import.');sources.add(external);}return x;});
 // Validate all references before importing anything; never invent missing titles.
 for(const item of items)for(const edge of item.connections){if(!ids.has(edge.id))throw new Error('Connected title missing from imported library.');}
 const linkedPairs=new Set();for(const item of items)for(const edge of item.connections){const pair=[item.id,edge.id].sort().join('\u0000');if(linkedPairs.has(pair))throw new Error('Duplicate relationship between imported titles.');linkedPairs.add(pair);}
 const eventIds=new Set();const events=obj.events.map(e=>{if(!ids.has(e.itemId)||!['added','updated','completed','session'].includes(e.action)||typeof e.at!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,3})?(?:Z|[+-][0-9]{2}:[0-9]{2})$/.test(e.at)||!Number.isFinite(Date.parse(e.at)))throw new Error('Invalid event timestamp or action in import.');const x={id:trim(e.id,100)||makeId(),itemId:e.itemId,action:e.action,at:iso(e.at)};if(eventIds.has(x.id))throw new Error('Duplicate event IDs in import.');eventIds.add(x.id);if(e.action==='session'){if(!Number.isInteger(e.minutes)||e.minutes<1||e.minutes>1440)throw new Error('Invalid session duration.');x.minutes=e.minutes;}if(Array.isArray(e.fields))x.fields=[...new Set(e.fields.filter(f=>typeof f==='string'&&f.length<=40))].slice(0,24);if(e.automated===true){
 x.automated=true;
 if(Array.isArray(e.automationRuleIds))x.automationRuleIds=[...new Set(e.automationRuleIds.filter(v=>typeof v==='string'&&v.length<=64))].slice(0,32);
 if(e.automationBefore&&e.automationAfter&&typeof e.automationBefore==='object'&&typeof e.automationAfter==='object'&&!Array.isArray(e.automationBefore)&&!Array.isArray(e.automationAfter)){
  const keys=Object.keys(e.automationAfter);
  if(keys.length&&keys.length<=3&&keys.every(k=>['favorite','shelves','tags'].includes(k)&&Object.hasOwn(e.automationBefore,k)&&typeof e.automationBefore[k]===(k==='favorite'?'boolean':'string')&&typeof e.automationAfter[k]===(k==='favorite'?'boolean':'string')&&(k==='favorite'||(e.automationBefore[k].length<=180&&e.automationAfter[k].length<=180)))){
   x.automationBefore=Object.fromEntries(keys.map(k=>[k,e.automationBefore[k]]));
   x.automationAfter=Object.fromEntries(keys.map(k=>[k,e.automationAfter[k]]));
  }
 }
}
if(e.action==='updated'&&typeof e.revertedAutomation==='string'&&e.revertedAutomation.length<=100)x.revertedAutomation=e.revertedAutomation;
return x;});
 const settings={...emptyState().settings};for(const k of ['theme','tone','density','accent','posterSize','fontStyle','cardShape','motion','ambience','libraryView','activePreset','backdrop','sidebarMode','contentWidth']) if(typeof obj.settings?.[k]==='string') settings[k]=trim(obj.settings[k],30);const home=homePreferences(obj.settings);
 settings.homeOrder=home.order;settings.homeHidden=home.hidden;settings.homeCards=home.cards;settings.homeFocus=home.focus;settings.homeHeroSize=home.heroSize;
 settings.theme=['obsidian','forest','sakura','paper','abyss'].includes(settings.theme)?settings.theme:'obsidian';settings.tone=['reflective','playful','minimal'].includes(settings.tone)?settings.tone:'reflective';settings.density=['cozy','compact'].includes(settings.density)?settings.density:'cozy';
 settings.accent=settings.accent==='auto'||/^#[0-9a-f]{6}$/i.test(settings.accent)?settings.accent:emptyState().settings.accent;settings.posterSize=['small','medium','large'].includes(settings.posterSize)?settings.posterSize:'medium';settings.fontStyle=['modern','editorial'].includes(settings.fontStyle)?settings.fontStyle:'modern';
 settings.cardShape=['soft','square','pill'].includes(settings.cardShape)?settings.cardShape:'soft';
 settings.motion=['system','reduced','full'].includes(settings.motion)?settings.motion:'system';
 settings.ambience=['on','off'].includes(settings.ambience)?settings.ambience:'on';
 settings.libraryView=['grid','list','table'].includes(settings.libraryView)?settings.libraryView:'grid';
 settings.backdrop=['aurora','starlight','quiet','grid'].includes(settings.backdrop)?settings.backdrop:'aurora';
 settings.sidebarMode=['full','compact'].includes(settings.sidebarMode)?settings.sidebarMode:'full';
 settings.contentWidth=['focused','balanced','wide'].includes(settings.contentWidth)?settings.contentWidth:'balanced';
 const validInsight=['atlas','taste','recap','journals','heatmap','trend','mix'];
 const sourceOrder=Array.isArray(obj.settings?.insightOrder)?obj.settings.insightOrder:[];
 const legacyDefault=['recap','trend','mix','journals','heatmap'].join('|')===sourceOrder.join('|');
 settings.insightOrder=legacyDefault?[...validInsight]:sourceOrder.length?[...new Set(sourceOrder.filter(x=>validInsight.includes(x))),...validInsight.filter(x=>!sourceOrder.includes(x))]:[...validInsight];
 settings.insightHidden=[...new Set([...(legacyDefault||!sourceOrder.length?['trend','mix']:[]),...(Array.isArray(obj.settings?.insightHidden)?obj.settings.insightHidden.filter(x=>validInsight.includes(x)):[])])];
 settings.customThemes=Array.isArray(obj.settings?.customThemes)?obj.settings.customThemes.slice(0,16).filter(x=>x&&typeof x.name==='string'&&typeof x.accent==='string'&&/^#[0-9a-f]{6}$/i.test(x.accent)&&['obsidian','forest','sakura','paper','abyss'].includes(x.base)).map(x=>({name:trim(x.name,40),accent:x.accent,base:x.base,shape:['soft','square','pill'].includes(x.shape)?x.shape:'soft',font:['modern','editorial'].includes(x.font)?x.font:'modern',backdrop:['aurora','starlight','quiet','grid'].includes(x.backdrop)?x.backdrop:'aurora',contentWidth:['focused','balanced','wide'].includes(x.contentWidth)?x.contentWidth:'balanced'})):[];
 const discovery=discoveryPreferences(obj.settings);
 settings.discoveryMode=discovery.mode;
 settings.likedGenres=discovery.likedGenres.join(', ');
 settings.mutedGenres=discovery.mutedGenres.join(', ');
 settings.hiddenIdeas=discovery.hiddenIdeas;
 settings.automationRules=normalizeAutomationRules(obj.settings?.automationRules);
 settings.savedViews=normalizeSavedViews(obj.settings?.savedViews);
 settings.dossierDock=normalizeDossierDock(obj.settings?.dossierDock);
 settings.backupReminderDays=[0,7,14,30].includes(Number(obj.settings?.backupReminderDays))?Number(obj.settings.backupReminderDays):0;
 const saved=typeof obj.settings?.lastBackupAt==='string'?obj.settings.lastBackupAt:'';
 settings.lastBackupAt=saved&&Number.isFinite(Date.parse(saved))?new Date(saved).toISOString():'';
 settings.demo=preserveDemo && obj.settings?.demo===true;
 return {version:VERSION,items,events,settings};
}
export function toCsv(state){const q=v=>{let x=String(v??'');if(/^[\t\r\n ]*[=+@]/.test(x)||/^[\t\r\n ]*-[^0-9]/.test(x))x="'"+x;return '"'+x.replaceAll('"','""')+'"';};return ['Title,Type,Status,Genre,Rating,Progress,Progress Current,Progress Total,Progress Unit,Favorite,Shelves,Tags,Release Date,Notes',...state.items.map(i=>[i.title,i.type,i.status,i.genre,i.rating??'',i.progress,i.progressCurrent??'',i.progressTotal??'',i.progressUnit,i.favorite,i.shelves,i.tags,i.releaseDate,i.note].map(q).join(','))].join('\r\n');}
export function demoState(now=new Date()) {
 let s=emptyState();s.settings.demo=true;
 const samples=[
  ['Arrival','Movie','Completed','Science fiction',9.2,100],
  ['Hollow Knight','Game','In progress','Exploration',9.5,65],
  ['Frieren: Beyond Journey’s End','Anime','In progress','Fantasy',9.3,38],
  ['Dune','Book','Completed','Science fiction',9.0,100],
  ['Vinland Saga','Manga','In progress','Historical',8.9,54],
  ['Severance','TV','Completed','Mystery',9.1,100],
  ['Spirited Away','Movie','Completed','Fantasy',9.7,100],
  ['The Sandman','Comic','Planning','Fantasy',null,0],
  ['Celeste','Game','Completed','Platformer',9.6,100],
 ];
 for(let i=samples.length-1;i>=0;i--) {const [title,type,status,genre,rating,progress]=samples[i];const date=new Date(now.getTime()-(i*3+1)*86400000);s=addItem(s,{title,type,status,genre,rating,progress},date);}
 for(let i=0;i<23;i++){const item=s.items[i%s.items.length];const date=new Date(now.getTime()-(i*2+1)*86400000);s=logSession(s,item.id,30+(i%5)*25,date);}
 return s;
}

// Session corrections are performed on the canonical event log; charts use these same events.
export function updateSession(state,eventId,minutes,date=null){
 const amount=Number(minutes);if(!Number.isInteger(amount)||amount<1||amount>1440)throw new Error('Sessions must be 1–1,440 minutes.');
 const existing=state.events.find(e=>e.id===eventId&&e.action==='session');if(!existing)throw new Error('Session not found.');
 const at=date==null?existing.at:safeDate(date);
 return {...state,events:state.events.map(e=>e.id===eventId?{...e,minutes:amount,at}:e)};
}
export function deleteSession(state,eventId){
 if(!state.events.some(e=>e.id===eventId&&e.action==='session'))throw new Error('Session not found.');
 return {...state,events:state.events.filter(e=>e.id!==eventId)};
}
export function bulkUpdate(state,ids,patch,date=new Date()){
 const chosen=new Set(ids);if(!chosen.size)throw new Error('Select at least one title.');
 if(chosen.size>5000)throw new Error('Bulk edits are limited to 5,000 titles at once.');
 const found=new Set();const addedEvents=[];
 const items=state.items.map(old=>{
  if(!chosen.has(old.id))return old;found.add(old.id);
  const update={};if(STATUSES_SET.has(patch.status))update.status=patch.status;
  if(typeof patch.favorite==='boolean')update.favorite=patch.favorite;
  if(patch.addShelf){const shelves=new Set([...(old.shelves||'').split(',').map(v=>v.trim()).filter(Boolean),trim(patch.addShelf,60)]);update.shelves=[...shelves].join(', ');if(update.shelves.length>160)throw new Error('Too many shelf names on one title.');}
  if(patch.addTag){const tags=new Set([...(old.tags||'').split(',').map(v=>v.trim()).filter(Boolean),trim(patch.addTag,60)]);update.tags=[...tags].join(', ');if(update.tags.length>180)throw new Error('Too many personal tags on one title.');}
  const next=normalizeEntry({...old,...update});const fields=Object.keys(update).filter(k=>next[k]!==old[k]);
  if(!fields.length)return old;
  next.updatedAt=iso(date);addedEvents.push(event(old.id,next.status==='Completed'&&old.status!=='Completed'?'completed':'updated',date,{fields}));
  return next;
 });
 if(found.size!==chosen.size)throw new Error('Selection includes a title no longer in the library.');
 return {...state,items,events:[...state.events,...addedEvents]};
}
export function removeItems(state,ids){const set=new Set(ids);return {...state,items:pruneConnections(state.items,ids),events:state.events.filter(e=>!set.has(e.itemId))};}
export function timeline(state,{type='All',days=365,now=new Date()}={}){
 const cutoff=now.getTime()-days*86400000;const ids=new Set(state.items.filter(i=>type==='All'||i.type===type).map(i=>i.id));
 const dayMap=new Map();for(const e of state.events){const t=Date.parse(e.at);if(!ids.has(e.itemId)||t<cutoff||t>now.getTime())continue;
   const key=new Date(t).toISOString().slice(0,10);const d=dayMap.get(key)||{date:key,minutes:0,updates:0};
   if(e.action==='session')d.minutes+=e.minutes;else d.updates++;dayMap.set(key,d);
 }
 return [...dayMap.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function annualRecap(state,year){
 const y=Number(year);if(!Number.isInteger(y)||y<1970||y>9999)throw new Error('Invalid recap year.');
 const itemsById=new Map(state.items.map(i=>[i.id,i]));const events=state.events.filter(e=>new Date(e.at).getUTCFullYear()===y&&itemsById.has(e.itemId));
 const sessions=events.filter(e=>e.action==='session');const minutes=sessions.reduce((a,e)=>a+e.minutes,0);
 const newlyAdded=events.filter(e=>e.action==='added');const completed=events.filter(e=>e.action==='completed');
 const byMonth=Array.from({length:12},(_,i)=>({month:i+1,minutes:0,events:0}));
 for(const e of events){const row=byMonth[new Date(e.at).getUTCMonth()];row.events++;if(e.action==='session')row.minutes+=e.minutes;}
 const byType=Object.fromEntries(TYPES.map(t=>[t,0]));for(const e of sessions)byType[itemsById.get(e.itemId).type]+=e.minutes;
 return {year,minutes,sessions:sessions.length,newlyAdded:new Set(newlyAdded.map(e=>e.itemId)).size,completed:completed.length,activeDays:new Set(events.map(e=>e.at.slice(0,10))).size,byMonth,byType};
}
export function comparePeriods(state,{days=30,now=new Date(),type='All'}={}){
 const cutoff=now.getTime()-days*86400000;const before=cutoff-days*86400000;const ids=new Set(state.items.filter(i=>type==='All'||i.type===type).map(i=>i.id));
 const a={minutes:0,sessions:0,updates:0},b={minutes:0,sessions:0,updates:0};
 for(const e of state.events){if(!ids.has(e.itemId))continue;const t=Date.parse(e.at);const target=t>=cutoff&&t<=now.getTime()?a:t>=before&&t<cutoff?b:null;if(!target)continue;
  if(e.action==='session'){target.sessions++;target.minutes+=e.minutes;}else target.updates++;
 }
 return {current:a,previous:b,days};
}

// Standard RFC-style CSV parser, including quoted newlines and escaped quotes.
export function parseCsv(text){
 if(typeof text!=='string'||text.length>20_000_000)throw new Error('CSV exceeds 20 MB.');
 if(text.charCodeAt(0)===0xfeff)text=text.slice(1);
 const records=[];let row=[],cell='',quoted=false,afterQuote=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quoted=false;afterQuote=true;}else cell+=c;continue;}
  if(c==='"'&&cell===''){quoted=true;continue;}
  if(afterQuote){if(c===','||c==='\n'||c==='\r'){afterQuote=false;}else if(c===' '||c==='\t')continue;else throw new Error('Malformed CSV after a quoted field.');}
  if(c===','){row.push(cell);cell='';continue;}
  if(c==='\n'||c==='\r'){row.push(cell);if(row.some(x=>x!==''))records.push(row);row=[];cell='';if(c==='\r'&&text[i+1]==='\n')i++;continue;}
  if(afterQuote)throw new Error('Malformed CSV after a quoted field.');
  if(c==='"')throw new Error('Malformed CSV quotation.');
  cell+=c;
 }
 if(quoted)throw new Error('CSV contains an unclosed quote.');
 if(cell!==''||row.length){row.push(cell);records.push(row);}
 return records;
}
export function importCsv(state,text,date=new Date()){
 const rows=parseCsv(text);if(rows.length<2)throw new Error('CSV must include a header and at least one title.');if(rows.length>10001)throw new Error('Please import CSV files in batches of up to 10,000 entries.');
 const keys=rows[0].map(x=>x.trim().toLowerCase().replace(/[ _-]/g,''));
 const idx=(...names)=>names.map(k=>keys.indexOf(k)).find(i=>i>=0)??-1;
 const titleCol=idx('title','name'),typeCol=idx('type','mediatype','category');
 if(titleCol<0||typeCol<0)throw new Error('CSV needs Title and Type (or Media Type) columns.');
 const columns={status:idx('status'),genre:idx('genre','genres'),rating:idx('rating','score'),progress:idx('progress'),progressCurrent:idx('progresscurrent'),progressTotal:idx('progresstotal'),progressUnit:idx('progressunit'),favorite:idx('favorite'),shelves:idx('shelves'),tags:idx('tags'),releaseDate:idx('releasedate'),note:idx('notes','note')};
 let imported=0,duplicates=0;const problems=[];const incoming=[],newEvents=[];const known=new Set(state.items.map(x=>x.type+'|'+x.title.toLocaleLowerCase()));
 for(let r=1;r<rows.length;r++){
  const row=rows[r],get=i=>i<0?'':(row[i]??'').trim();const title=get(titleCol),type=get(typeCol);
  if(!title&&!type)continue;
  try{
   const raw={title,type};for(const [key,i]of Object.entries(columns))if(i>=0)raw[key]=get(i);
   // Exported boolean strings are normalized; no user activity time is invented.
   raw.favorite=String(raw.favorite||'').toLowerCase()==='true';
   const item=normalizeEntry(raw);
   const identity=item.type+'|'+item.title.toLocaleLowerCase();if(known.has(identity)){duplicates++;continue;}
   item.addedAt=iso(date);item.updatedAt=iso(date);incoming.push(item);newEvents.push(event(item.id,'added',date));known.add(identity);imported++;
  }catch(e){if(problems.length<10)problems.push(`Row ${r+1}: ${e.message}`);}
 }
 if(imported===0&&duplicates===0)throw new Error('No usable records found. '+problems.slice(0,2).join(' '));
 return {state:{...state,items:[...incoming.reverse(),...state.items],events:[...state.events,...newEvents]},imported,duplicates,problems};
}

export function dateOnly(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('Enter a date in YYYY-MM-DD format.');
 const d=new Date(value+'T12:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw new Error('Invalid calendar date.');
 return d;
}

// Shareable look-and-layout profiles intentionally contain NO titles, sessions,
// ratings, notes, automation rules, or personal taste preferences.
export const APPEARANCE_KEYS=['theme','tone','density','accent','homeOrder','homeHidden','homeCards','homeFocus','homeHeroSize','posterSize','fontStyle','cardShape','motion','ambience','libraryView','insightOrder','insightHidden','customThemes','backdrop','sidebarMode','contentWidth'];
export function exportAppearance(settings){
 const sanitized=validateImport({version:VERSION,items:[],events:[],settings}).settings;
 return {kind:'vastbound-appearance',version:1,settings:Object.fromEntries(APPEARANCE_KEYS.map(k=>[k,sanitized[k]]))};
}
export function importAppearance(state,profile){
 if(!profile||profile.kind!=='vastbound-appearance'||profile.version!==1||!profile.settings||typeof profile.settings!=='object'||Array.isArray(profile.settings))throw new Error('Not a supported Vastbound appearance profile.');
 const sanitized=validateImport({version:VERSION,items:[],events:[],settings:{...state.settings,...profile.settings}}).settings;
 return {...state,settings:{...state.settings,...Object.fromEntries(APPEARANCE_KEYS.map(k=>[k,sanitized[k]]))}};
}

setConnectionUpdate(updateItem);
