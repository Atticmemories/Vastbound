import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sha256,createBackupPackage,parseBackupPackage,BACKUP_KIND} from '../src/backup.mjs';
import {emptyState,addItem,logSession,updateItem,validateImport} from '../src/core.mjs';

for(const sample of ['', 'abc','Vastbound 🌌 — 漫画','a'.repeat(8193),'\u0000'.repeat(70)]){
 assert.equal(sha256(sample),createHash('sha256').update(sample,'utf8').digest('hex'),'matches Node SHA-256 for '+sample.length);
}
let state=emptyState();
state=addItem(state,{title:'海辺の カフカ 🌌',type:'Book',note:'A quiet, personal reading journal.',genre:'Literary fiction',rating:9.7,shelves:'Private universe',tags:'Japanese literature'},new Date('2024-05-04'));
const id=state.items[0].id;
state=logSession(state,id,48,new Date('2024-05-05'));
state=updateItem(state,id,{status:'Completed',progress:100},new Date('2024-05-06'));
state.settings.likedGenres='Literary fiction';
state.settings.automationRules=[{id:'rule1',enabled:true,trigger:'added',action:'favorite',mediaType:'All',value:'',threshold:9}];
const pkg=createBackupPackage(state,new Date('2026-11-14'));
assert.equal(pkg.kind,BACKUP_KIND);
assert.equal(pkg.summary.sessions,1);
const restored=parseBackupPackage(JSON.stringify(pkg,null,2));
assert.equal(restored.format,'verified');
assert.deepEqual(restored.state,validateImport(state,{preserveDemo:true}));
assert.equal(restored.state.settings.automationRules[0].enabled,true);
assert.equal(restored.state.items[0].title,state.items[0].title);
const legacy=parseBackupPackage(JSON.stringify(state));
assert.equal(legacy.format,'legacy');assert.equal(legacy.verified,false);
assert.deepEqual(legacy.state,restored.state);
const tamper=structuredClone(pkg);tamper.payload.items[0].rating=3;
assert.throws(()=>parseBackupPackage(tamper),/integrity check failed/i);
const removed=structuredClone(pkg);removed.payload.events.pop();
assert.throws(()=>parseBackupPackage(removed),/integrity check failed/i);
const wrongCounts=structuredClone(pkg);wrongCounts.summary.titles=999;
assert.throws(()=>parseBackupPackage(wrongCounts),/record counts do not match/i);
const wrongFormat=structuredClone(pkg);wrongFormat.version=8;
assert.throws(()=>parseBackupPackage(wrongFormat),/malformed Vastbound backup/i);
const malicious=structuredClone(pkg);malicious.kind='other-app';
assert.throws(()=>parseBackupPackage(malicious),/Unrecognized backup format/);
// No rollback state is changed until the caller explicitly persists restored.state.
assert.equal(state.items[0].rating,9.7);
assert.throws(()=>parseBackupPackage('{invalid-json'),SyntaxError);
console.log('PASS: SHA-256 vectors, Unicode, full history/automation round-trip, legacy compatibility, integrity and metadata tamper rejection');
