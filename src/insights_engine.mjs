/** Vastbound Personal Atlas: deterministic, private, source-of-truth statistics.
 * Time and streaks use explicitly logged session events, never estimated media runtime.
 * Dates are grouped by UTC day, including imported timezone-aware ISO timestamps.
 * The chosen period filters activity; current rating/status/genre snapshots are labeled lifetime.
 */
export const INSIGHT_WINDOWS = [7,30,90,365,0];
const pad = n => String(n).padStart(2,'0');
const utcDay = ms => new Date(ms).toISOString().slice(0,10);
const asTime = v => {const t=Date.parse(v);return Number.isFinite(t)?t:NaN;};
const genresOf = item => String(item.genre||'').split(',').map(s=>s.trim()).filter(Boolean);
export function personalAtlas(state,{type='All',days=90,now=new Date()}={}) {
 const end=now instanceof Date?now.getTime():new Date(now).getTime();
 if(!Number.isFinite(end)||!INSIGHT_WINDOWS.includes(Number(days)))throw new Error('Invalid Insights date range.');
 const windowDays=Number(days),start=windowDays?end-windowDays*86400000:-Infinity;
 const items=state.items.filter(i=>type==='All'||i.type===type),byId=new Map(items.map(i=>[i.id,i]));
 const all=state.events.filter(e=>byId.has(e.itemId)).map(e=>({...e,_ms:asTime(e.at)})).filter(e=>Number.isFinite(e._ms)&&e._ms<=end);
 const current=all.filter(e=>e._ms>=start),sessions=current.filter(e=>e.action==='session');
 const prior=windowDays?all.filter(e=>e.action==='session'&&e._ms>=start-windowDays*86400000&&e._ms<start):[];
 const totalMinutes=sessions.reduce((s,e)=>s+e.minutes,0),priorMinutes=prior.reduce((s,e)=>s+e.minutes,0);
 const daily=new Map(),weekly=Array.from({length:7},(_,weekday)=>({weekday,minutes:0,sessions:0}));
 const byMedium=new Map(),byTitle=new Map(),durationMinutes=[];
 for(const e of sessions){
  const item=byId.get(e.itemId),day=utcDay(e._ms),d=daily.get(day)||{day,minutes:0,sessions:0};
  d.minutes+=e.minutes;d.sessions++;daily.set(day,d);
  const w=weekly[new Date(e._ms).getUTCDay()];w.minutes+=e.minutes;w.sessions++;
  byMedium.set(item.type,(byMedium.get(item.type)||0)+e.minutes);
  const v=byTitle.get(item.id)||{id:item.id,title:item.title,type:item.type,minutes:0,sessions:0};v.minutes+=e.minutes;v.sessions++;byTitle.set(item.id,v);durationMinutes.push(e.minutes);
 }
 const orderedDays=[...daily.keys()].sort(),activeDays=orderedDays.length;
 let longestStreak=0,streak=0,lastDay=null;
 for(const day of orderedDays){const ms=Date.parse(day+'T00:00:00Z');streak=(lastDay!==null&&ms-lastDay===86400000)?streak+1:1;longestStreak=Math.max(streak,longestStreak);lastDay=ms;}
 const startDay=windowDays?utcDay(start):orderedDays[0]||utcDay(end);
 const series=[];if(windowDays){
  const startKey=Date.parse(startDay+'T00:00:00Z');const endKey=Date.parse(utcDay(end)+'T00:00:00Z');
  // At most 366 UTC date buckets, including partial boundary days.
  for(let t=startKey;t<=endKey;t+=86400000){const day=utcDay(t);series.push(daily.get(day)||{day,minutes:0,sessions:0});}
 } else series.push(...[...daily.values()].sort((a,b)=>a.day.localeCompare(b.day)));
 const months=new Map();for(const d of daily.values()){const key=d.day.slice(0,7),m=months.get(key)||{month:key,minutes:0,sessions:0};m.minutes+=d.minutes;m.sessions+=d.sessions;months.set(key,m);}
 const ratings=items.filter(i=>Number.isFinite(i.rating));
 const byGenre=new Map();for(const i of items){for(const name of genresOf(i)){const key=name.toLocaleLowerCase(),g=byGenre.get(key)||{name,count:0,rated:0,sum:0};g.count++;if(Number.isFinite(i.rating)){g.rated++;g.sum+=i.rating;}byGenre.set(key,g);}}
 const snapshot={total:items.length,completed:items.filter(i=>i.status==='Completed').length,inProgress:items.filter(i=>i.status==='In progress').length,planned:items.filter(i=>i.status==='Planning').length,rated:ratings.length,avgRating:ratings.length?Math.round(ratings.reduce((sum,i)=>sum+i.rating,0)/ratings.length*100)/100:null};
 const ratingBins=Array.from({length:11},(_,score)=>({score,count:0}));for(const item of ratings)ratingBins[Math.max(0,Math.min(10,Math.round(item.rating)))].count++;
 const medium=[...byMedium].map(([name,minutes])=>({name,minutes})).sort((a,b)=>b.minutes-a.minutes||a.name.localeCompare(b.name));
 const topTitles=[...byTitle.values()].sort((a,b)=>b.minutes-a.minutes||a.title.localeCompare(b.title)).slice(0,12);
 const genre=[...byGenre.values()].map(g=>({name:g.name,count:g.count,rated:g.rated,average:g.rated?Math.round(g.sum/g.rated*100)/100:null})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
 const countActions=action=>current.filter(e=>e.action===action).length;
 const comparison=windowDays?{previousMinutes:priorMinutes,previousSessions:prior.length,minutesDelta:totalMinutes-priorMinutes,sessionsDelta:sessions.length-prior.length,previousWindowDays:windowDays}:null;
 const durationSorted=durationMinutes.slice().sort((a,b)=>a-b);const medianSession=durationSorted.length?(durationSorted[Math.floor((durationSorted.length-1)/2)]+durationSorted[Math.floor(durationSorted.length/2)])/2:0;
 return {type,windowDays,totalMinutes,sessions:sessions.length,activeDays,longestStreak,medianSession,meanSession:sessions.length?Math.round(totalMinutes/sessions.length):0,
  firstSession:orderedDays[0]||null,lastSession:orderedDays.at(-1)||null,daysWithSessions:daily,series,months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)),
  weekday:weekly,medium,topTitles,genre,ratingBins,snapshot,comparison,updates:countActions('updated'),completions:countActions('completed'),newlyAdded:countActions('added'),
  provenance:'session-events',calendarTimezone:'UTC',totalEvents:current.length};
}
export function atlasNarrative(atlas,tone='reflective'){
 if(!atlas.sessions)return {headline:'The next chapter is unwritten.',detail:'No logged sessions in this selection. Titles and ratings are still shown as your current collection snapshot.'};
 if(tone==='minimal')return {headline:`${atlas.sessions} sessions · ${atlas.activeDays} active days.`,detail:`${atlas.totalMinutes} verified minutes; ${atlas.longestStreak} longest consecutive UTC session days.`};
 const top=atlas.topTitles[0];
 const type=atlas.medium[0];
 if(tone==='playful')return {headline:`${atlas.sessions} tickets stamped in your own universe.`,detail:`${atlas.totalMinutes} real minutes across ${atlas.activeDays} active days${top?`. ${top.title} has the spotlight.`:'.'}`};
 return {headline:`${atlas.sessions} ${atlas.sessions===1?'session':'sessions'}. ${atlas.activeDays} ${atlas.activeDays===1?'day':'days'} that belonged to your stories.`,
  detail:`You logged ${atlas.totalMinutes} real minutes${type?`, most of them in ${type.name.toLowerCase()}`:''}${top?`. ${top.title} received the most logged time.`:'.'}`};
}
/** CSV intentionally contains aggregates only, not notes or item-level private history. */
export function atlasCsv(atlas){const q=v=>{let s=String(v??'');if(/^[\t\r\n ]*[=+@]/.test(s)||/^[\t\r\n ]*-[^0-9]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return [
 ['Metric','Value'],['Media',atlas.type],['Activity period days',atlas.windowDays||'All'],['Calendar timezone','UTC'],['Logged minutes',atlas.totalMinutes],['Sessions',atlas.sessions],['Session active days',atlas.activeDays],['Longest logged-session streak',atlas.longestStreak],['Current saved titles',atlas.snapshot.total],['Currently completed',atlas.snapshot.completed],['Currently rated',atlas.snapshot.rated],['Current average rating',atlas.snapshot.avgRating??''],
 [],['Medium','Logged minutes'],...atlas.medium.map(x=>[x.name,x.minutes]),[],['Title','Type','Logged minutes','Session count'],...atlas.topTitles.map(x=>[x.title,x.type,x.minutes,x.sessions]),[],['Genre','Current titles','Currently rated','Current average rating'],...atlas.genre.map(x=>[x.name,x.count,x.rated,x.average??''])
 ].map(row=>row.map(q).join(',')).join('\r\n');}
