import assert from 'node:assert/strict';
import {personalAtlas,atlasNarrative,atlasCsv} from '../src/insights_engine.mjs';
import {emptyState,validateImport,updateSession,deleteSession} from '../src/core.mjs';
const now=new Date('2026-11-14T12:00:00Z');
const item=(id,title,type,genre,rating,status='Planning')=>({id,title,type,genre,rating,status,progress:0,addedAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'});
const e=(id,itemId,at,minutes,action='session')=>({id,itemId,at,action,...(action==='session'?{minutes}:{})});
let state={...emptyState(),items:[item('m','Jailer','Movie','Action, Drama',8,'Completed'),item('m2','Jailer 2','Movie','Action, Drama',9),item('g','=HYPERLINK("evil")','Game','Adventure',7),item('u','No history','Book','Drama',null)],events:[
 e('s1','m','2026-11-11T23:30:00.000Z',60),e('s2','m2','2026-11-12T00:15:00.000Z',120),e('s3','g','2026-11-12T22:30:00.000Z',30),e('s4','m','2026-11-13T01:15:00.000Z',90),e('s5','m','2026-11-14T18:00:00.000Z',999), // future excluded
 e('old','m','2026-09-01T00:00:00.000Z',400),e('add','u','2026-11-13T12:00:00.000Z',0,'added')
]};
state=validateImport(state);
let a=personalAtlas(state,{now,days:7});
assert.equal(a.totalMinutes,300,'only recorded, nonfuture sessions');
assert.equal(a.sessions,4);assert.equal(a.activeDays,3);assert.equal(a.longestStreak,3);assert.equal(a.medianSession,75);
assert.equal(a.snapshot.total,4);assert.equal(a.snapshot.rated,3);assert.equal(a.snapshot.completed,1);
assert.equal(a.snapshot.avgRating,8);assert.equal(a.completions,0,'completed status does not fabricate event');
assert.equal(a.medium.find(x=>x.name==='Movie').minutes,270);assert.equal(a.medium.find(x=>x.name==='Game').minutes,30);
assert.equal(a.topTitles[0].title,'Jailer');
assert.ok(a.genre.find(x=>x.name==='Action').average===8.5);assert.equal(a.ratingBins.find(x=>x.score===9).count,1);
assert.equal(a.weekday.reduce((sum,x)=>sum+x.minutes,0),300);assert.equal(a.series.reduce((sum,x)=>sum+x.minutes,0),300);
assert.equal(a.daysWithSessions.size,3);assert.match(atlasNarrative(a).headline,/4 sessions/);
assert.equal(personalAtlas(state,{now,days:7,type:'Book'}).sessions,0);
assert.equal(personalAtlas(state,{now,days:0,type:'Movie'}).totalMinutes,670);
assert.equal(personalAtlas(state,{now,days:7,type:'Game'}).totalMinutes,30);
assert.ok(atlasCsv(a).includes("'\"" )===false); // formula is CSV escaped below in a title value
assert.match(atlasCsv(a),/"'=HYPERLINK\(""evil""\)"/,'spreadsheet injection neutralized');
assert.throws(()=>personalAtlas(state,{now,days:1000}),/Invalid/);
let corrected=updateSession(state,'s2',40);assert.equal(personalAtlas(corrected,{now,days:7}).totalMinutes,220);
corrected=deleteSession(corrected,'s1');assert.equal(personalAtlas(corrected,{now,days:7}).totalMinutes,160);
assert.equal(personalAtlas({...state,events:[]},{now,days:30}).snapshot.avgRating,8,'snapshots not activity inferred');
// Timezone-aware timestamps must be bucketed consistently in UTC, not browser local time.
const shifted={...state,events:[e('z','m','2026-11-11T23:30:00-03:00',70)]};
assert.equal(personalAtlas(shifted,{now,days:7}).daysWithSessions.has('2026-11-12'),true);
// Large deterministic model needs to remain reasonable and should not create year-long arrays in all-time mode.
const many={...state,events:Array.from({length:40000},(_,i)=>e('bulk'+i,'m','2026-11-01T08:00:00.000Z',3))};
const start=performance.now();const big=personalAtlas(many,{now,days:90});
assert.equal(big.totalMinutes,120000);assert.ok(performance.now()-start<6000,'40k event throughput');
console.log('PASS: Personal Atlas date integrity, UTC, type selection, comparisons, narratives, CSV safety, corrections, and 40k sessions');
