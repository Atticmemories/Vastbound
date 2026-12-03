/* Vastbound Library Lens: deterministic, local-only indexed filtering.
 * No personal tracking information leaves the device during these queries.
 */
const strip = x => String(x??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim();
export const lensText = strip;
export const LENS_SORTS = Object.freeze({newest:'Recently added',updated:'Recently edited',title:'Title A–Z',rating:'Highest rated',progress:'Most progress',time:'Most logged time',recentActivity:'Recently experienced',oldest:'Oldest collected',release:'Newest release'});
export const LENS_FIELDS = Object.freeze(['title','type','status','genre','tag','shelf','note','source','year','is','has']);
const tokenize=query=>{const words=[];let current='',quoted=false,escape=false;for(const ch of String(query??'').slice(0,512)){
 if(escape){current+=ch;escape=false;continue;}if(ch==='\\'&&quoted){escape=true;continue;}if(ch==='"'){quoted=!quoted;continue;}
 if(/\s/.test(ch)&&!quoted){if(current)words.push(current);current='';}else current+=ch;
}if(current)words.push(current);return words.slice(0,40);};
export function parseLibraryQuery(query){const clauses=[],errors=[];for(let term of tokenize(query)){
 let negative=false;if(term.startsWith('-')&&term.length>1){negative=true;term=term.slice(1);}
 const numeric=term.match(/^(rating|progress|time)(>=|<=|>|<|=)(\d+(?:\.\d+)?)$/i);
 if(numeric){const val=Number(numeric[3]);if(!Number.isFinite(val)||numeric[1].toLowerCase()==='rating'&&val>10||numeric[1].toLowerCase()==='progress'&&val>100){errors.push(`Invalid value: ${term}`);continue;}clauses.push({field:numeric[1].toLowerCase(),op:numeric[2],value:val,negative});continue;}
 const at=term.indexOf(':');if(at>0){const key=term.slice(0,at).toLowerCase(),value=strip(term.slice(at+1));if(LENS_FIELDS.includes(key)){
  if(!value){errors.push(`Missing value for ${key}:`);continue;}
  if(key==='year'&&!/^\d{4}$/.test(value)){errors.push('Year must be four digits.');continue;}
  if(key==='is'&&!['favorite','unrated','completed','unfinished','unlinked'].includes(value)){errors.push(`Unknown is:${value}`);continue;}
  if(key==='has'&&!['poster','source','sessions','notes','rating'].includes(value)){errors.push(`Unknown has:${value}`);continue;}
  clauses.push({field:key,value,negative});continue;
 }}
 clauses.push({field:'any',value:strip(term),negative});
}return {clauses,errors};}
const includes=(v,needle)=>strip(v).includes(needle);
const tokenizeList=v=>String(v??'').split(',').map(strip).filter(Boolean);
export function createLibraryIndex(state){const total=new Map(state.items.map(item=>[item.id,{loggedMinutes:0,lastActivity:''}]));for(const e of state.events){const record=total.get(e.itemId);if(!record)continue;if(e.action==='session'&&Number.isFinite(e.minutes))record.loggedMinutes+=e.minutes;if(e.action==='session'&&(!record.lastActivity||e.at>record.lastActivity))record.lastActivity=e.at;}
 return {state,records:total};}
const comparable=(x,op,y)=>op==='>='?x>=y:op==='<='?x<=y:op==='>'?x>y:op==='<'?x<y:x===y;
function matchesClause(item,clause,activity){const val=clause.value;
 switch(clause.field){
 case 'rating':return item.rating!==null&&comparable(item.rating,clause.op,val);
 case 'progress':return comparable(item.progress,clause.op,val);
 case 'time':return comparable((activity?.loggedMinutes||0)/60,clause.op,val);
 case 'title':return includes(item.title,val);
 case 'type':return includes(item.type,val);
 case 'status':return includes(item.status,val);
 case 'genre':return tokenizeList(item.genre).some(v=>v.includes(val));
 case 'tag':return tokenizeList(item.tags).some(v=>v.includes(val));
 case 'shelf':return tokenizeList(item.shelves).some(v=>v.includes(val));
 case 'note':return includes(item.note,val);
 case 'source':return includes(item.source?.provider,val);
 case 'year':return item.releaseDate?.startsWith(val)===true||item.source?.year===Number(val);
 case 'is':return val==='favorite'?item.favorite:val==='unrated'?item.rating===null:val==='completed'?item.status==='Completed':val==='unfinished'?item.status!=='Completed'&&item.status!=='Dropped':val==='unlinked'?!item.source:false;
 case 'has':return val==='poster'?Boolean(item.source?.poster):val==='source'?Boolean(item.source):val==='sessions'?(activity?.loggedMinutes||0)>0:val==='notes'?Boolean(item.note):val==='rating'?item.rating!==null:false;
 default:return [item.title,item.type,item.status,item.genre,item.note,item.tags,item.shelves,item.source?.creator,item.source?.provider].some(s=>includes(s,val));
 }
}
export function queryLibrary(index,{query='',type='All',status='All',tag='All',shelf='All',sort='newest',onlyDuplicates=false}={}){
 const parsed=parseLibraryQuery(query);const items=(parsed.errors.length?[]:index.state.items).filter(item=>{
  if(type!=='All'&&(type!=='Favorites'||!item.favorite)&&item.type!==type)return false;
  if(status!=='All'&&item.status!==status)return false;
  if(tag!=='All'&&!tokenizeList(item.tags).includes(strip(tag)))return false;
  if(shelf!=='All'&&!tokenizeList(item.shelves).includes(strip(shelf)))return false;
  return parsed.clauses.every(c=>matchesClause(item,c,index.records.get(item.id))!==c.negative);
 });
 const duplicateIds=onlyDuplicates?new Set(possibleDuplicates(index.state).flatMap(group=>group.items.map(i=>i.id))):null;
 const filtered=duplicateIds?items.filter(i=>duplicateIds.has(i.id)):items;
 const stamp=(i)=>index.records.get(i.id)?.lastActivity||'';
 const sorts={
  newest:(a,b)=>b.addedAt.localeCompare(a.addedAt),updated:(a,b)=>b.updatedAt.localeCompare(a.updatedAt),
  title:(a,b)=>a.title.localeCompare(b.title),rating:(a,b)=>(b.rating??-1)-(a.rating??-1),progress:(a,b)=>b.progress-a.progress,
  time:(a,b)=>(index.records.get(b.id)?.loggedMinutes||0)-(index.records.get(a.id)?.loggedMinutes||0),
  recentActivity:(a,b)=>stamp(b).localeCompare(stamp(a)),oldest:(a,b)=>a.addedAt.localeCompare(b.addedAt),
  release:(a,b)=>(b.releaseDate||'').localeCompare(a.releaseDate||'')
 };
 filtered.sort((a,b)=>(sorts[sort]||sorts.newest)(a,b)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 const facets={types:{},statuses:{},rated:0,withArtwork:0,minutes:0};for(const item of filtered){facets.types[item.type]=(facets.types[item.type]||0)+1;facets.statuses[item.status]=(facets.statuses[item.status]||0)+1;if(item.rating!==null)facets.rated++;if(item.source?.poster)facets.withArtwork++;facets.minutes+=index.records.get(item.id)?.loggedMinutes||0;}
 return {items:filtered,facets,errors:parsed.errors};
}
/* Possible matches are *never* merged automatically. Numbers remain significant:
 * Jailer and Jailer 2, season 1 and season 2 are different identities.
 */
export function possibleDuplicates(state){const groups=new Map();for(const item of state.items){const key=item.type+'|'+strip(item.title);if(!strip(item.title))continue;const group=groups.get(key)||[];group.push(item);groups.set(key,group);}
 return [...groups.entries()].filter(([,items])=>items.length>1).map(([key,items])=>({key,items:[...items].sort((a,b)=>a.title.localeCompare(b.title))})).sort((a,b)=>b.items.length-a.items.length||a.key.localeCompare(b.key));}
export function normalizeSavedViews(raw){if(!Array.isArray(raw))return [];const ids=new Set();return raw.slice(0,24).flatMap(view=>{if(!view||typeof view!=='object')return [];
 const id=String(view.id??'').slice(0,90),name=String(view.name??'').trim().slice(0,40);
 if(!id||!name||ids.has(id))return [];ids.add(id);
 const safe=(value,limit=100)=>String(value??'').slice(0,limit);
 return [{id,name,query:safe(view.query,512),type:['All','Favorites','Movie','TV','Anime','Manga','Game','Book','Comic','Music','Podcast','Audiobook'].includes(view.type)?view.type:'All',status:['All','Planning','In progress','Completed','Paused','Dropped'].includes(view.status)?view.status:'All',shelf:safe(view.shelf),tag:safe(view.tag),sort:Object.hasOwn(LENS_SORTS,view.sort)?view.sort:'newest',layout:['grid','list','table'].includes(view.layout)?view.layout:'grid'}];});}
