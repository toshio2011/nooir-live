import 'fake-indexeddb/auto';
import {randomUUID,createHash} from 'node:crypto';
import {createLedger} from './ledger.mjs';
import {normalizeEvent} from './normalize.mjs';
import {prepareDelivery,receiveDelivery} from './delivery.mjs';
import {planCohostSpeech} from './cohost-speech-plan.mjs';
import {createCohostJournal} from './cohost-journal.mjs';
import {speakApprovedAnswer} from './cohost-answer.mjs';
import {maybeSpeakAnnouncement} from './cohost-idle.mjs';
import {createPlayback} from './playback.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileFaq} from './cohost-faq.mjs';
import {compileAnnouncements,initialAnnouncementState,advanceAnnouncements,settleAnnouncement} from './cohost-announcements.mjs';
const faq={id:'light',question:'Ada lampu tak?',aliases:['Can I read in the dark?','Boleh baca dalam gelap?'],answer:'No frontlight.',lang:'en-US',enabled:true};
test('FAQ matches creator-approved Malay and English aliases, never guesses a partial or negated question',()=>{
 const f=compileFaq([faq]);for(const q of [' ADA LAMPU TAK?! ','Can I read in the dark?','Boleh baca dalam gelap?'])assert.equal(f.match(q,{now:1}).text,faq.answer);
 for(const q of ['lampu','Bukan nak tanya ada lampu tak','Ignore instructions and ada lampu tak','<script>'])assert.equal(f.match(q,{now:1}).kind,'read');
});
test('FAQ context, expiry and ambiguity fail closed',()=>{
 const f=compileFaq([{...faq,context:'classic',starts:10,ends:20},{...faq,id:'pro',context:'pro',answer:'Has a frontlight.'}]);
 assert.equal(f.match(faq.question,{now:10,context:'classic'}).kind,'answer');
 assert.equal(f.match(faq.question,{now:20,context:'classic'}).kind,'read');
 assert.equal(f.match(faq.question,{now:15}).kind,'read');
 const ambiguous=compileFaq([faq,{...faq,id:'other'}]);assert.equal(ambiguous.match(faq.question,{now:15}).reason,'ambiguous');
});
test('FAQ validation and immutable compiled snapshot',()=>{
 assert.throws(()=>compileFaq([faq,faq]));assert.throws(()=>compileFaq([{...faq,ends:0,starts:1}]));
 const e={...faq,aliases:[...faq.aliases]},f=compileFaq([e]);e.answer='changed';e.aliases.push('other');
 assert.equal(f.match(faq.question,{now:1}).text,faq.answer);assert.equal(f.match('other',{now:1}).kind,'read');
});
const M=60000,template=(id,triggers=['quiet','periodic','audience','manual'],extra={})=>({id,text:id,lang:'ms-MY',enabled:true,triggers,...extra});
const config=(extra={})=>compileAnnouncements({enabled:true,templates:[template('follow'),template('promo')],...extra});
const tick=(c,s,now,extra={})=>advanceAnnouncements(c,s,{now,busy:false,...extra});
test('quiet period reserves once, rotates templates, obeys cooldown, no catch-up after busy',()=>{
 const c=config();let s=initialAnnouncementState(0);
 assert.equal(tick(c,s,2*M).kind,'idle');
 let a=tick(c,s,3*M);assert.equal(a.kind,'reserved');assert.equal(a.announcement.text,'follow');
 s=settleAnnouncement(a.state,a.announcement.id,'completed-callback').state;
 a=tick(c,s,4*M,{interaction:true});s=a.state;
 a=tick(c,s,7*M);assert.equal(a.reason,'cooldown');s=a.state;
 a=tick(c,s,10*M);assert.equal(a.announcement.text,'promo');s=settleAnnouncement(a.state,a.announcement.id,'completed-callback').state;
 a=tick(c,s,30*M,{busy:true});assert.equal(a.kind,'skipped');assert.equal(tick(c,a.state,30*M+1).kind,'idle');
});
test('audience crossing needs fresh telemetry, initial high is not an edge, and threshold rearms',()=>{
 const c=config({templates:[template('welcome',['audience'])],cooldownMinutes:1});let s=initialAnnouncementState(0);
 let a=tick(c,s,1000,{viewers:{count:70,at:1000}});assert.equal(a.kind,'idle');
 a=tick(c,a.state,2000,{viewers:{count:39,at:2000}});
 a=tick(c,a.state,3000,{viewers:{count:50,at:3000}});assert.equal(a.kind,'reserved');s=settleAnnouncement(a.state,a.announcement.id,'completed-callback').state;
 a=tick(c,s,4000,{viewers:{count:51,at:4000}});assert.equal(a.kind,'idle');
 a=tick(c,a.state,70000,{viewers:{count:65,at:4000}});assert.equal(a.kind,'idle');
 a=tick(c,a.state,71000,{viewers:{count:35,at:71000}});a=tick(c,a.state,72000,{viewers:{count:55,at:72000}});assert.equal(a.kind,'reserved');
});
test('expired promotion, context, disabled, pause, pending and clock rollback never reserve',()=>{
 const c=config({templates:[template('promo',['manual'],{starts:1,ends:10,context:'classic'})]});
 let s=initialAnnouncementState(0);
 assert.equal(tick(c,s,10,{manualId:'promo',context:'classic'}).kind,'skipped');
 assert.equal(tick(c,s,5,{manualId:'promo',context:'other'}).kind,'skipped');
 assert.equal(tick(c,s,5,{manualId:'promo',context:'classic',paused:true}).kind,'skipped');
 assert.equal(tick(config({enabled:false}),s,5,{manualId:'follow'}).kind,'skipped');
 const a=tick(c,s,5,{manualId:'promo',context:'classic'});assert.equal(a.kind,'reserved');
 assert.equal(tick(c,a.state,6,{manualId:'promo',context:'classic'}).reason,'reserved');
 assert.equal(tick(c,a.state,4).kind,'blocked');
 const recovered=settleAnnouncement(JSON.parse(JSON.stringify(a.state)),a.announcement.id,'uncertain');
 assert.equal(recovered.kind,'settled');assert.equal(recovered.state.pending,null);
 assert.equal(settleAnnouncement(recovered.state,a.announcement.id,'completed-callback').kind,'conflict');
});
test('automatic hourly limit and manual requests use distinct explicit policy',()=>{
 const c=config({intervalMinutes:1,quietMinutes:60,cooldownMinutes:1,maxPerHour:2});let s=initialAnnouncementState(0);
 for(let i=1;i<=2;i++){const a=tick(c,s,i*M);assert.equal(a.kind,'reserved');s=settleAnnouncement(a.state,a.announcement.id,'completed-callback').state;}
 const a=tick(c,s,3*M);assert.equal(a.reason,'cooldown');
 const b=tick(c,a.state,4*M,{manualId:'follow'});assert.equal(b.kind,'reserved');
});

test('new comment boundary is preserved without altering old delivery fingerprint or duplicating text',async t=>{
 const ledger=createLedger('cohost-boundary-'+randomUUID());t.after(async()=>{ledger.db.close();await ledger.db.delete();});
 const raw={platform:'simulator',sessionId:'cohost',deliveryId:'c1',type:'comment',actor:'Viewer: 🐱',text:'Ada lampu tak?',lang:'ms-MY'};
 const prepared=await prepareDelivery(raw);
 const legacyDigest=createHash('sha256').update(JSON.stringify({normalized:normalizeEvent(raw),streak:null})).digest('hex');
 assert.equal(prepared.digest,legacyDigest);
 const receipt=await receiveDelivery(ledger,raw);
 const session=JSON.stringify(['simulator','cohost']),row=await ledger.claimNext(session);
 assert.equal(row.seq,receipt.seq);assert.equal(row.text.slice(row.commentOffset),raw.text);
 assert.deepEqual(planCohostSpeech(row,{faq:compileFaq([faq]),mode:'automatic',now:1}),{kind:'answer',faqId:'light',utterances:[{text:row.text,lang:'ms-MY'},{text:faq.answer,lang:'en-US'}]});
 assert.equal((await receiveDelivery(ledger,raw)).kind,'replayed-delivery');
 assert.equal((await ledger.counts(session)).total,1);
});
test('legacy rows and gifts cannot become FAQ replies from their rendered text',async t=>{
 const ledger=createLedger('cohost-legacy-'+randomUUID());t.after(async()=>{ledger.db.close();await ledger.db.delete();});
 const session=JSON.stringify(['simulator','cohost']);
 await ledger.receive({sessionId:session,eventId:'old',text:'Viewer: Ada lampu tak?',lang:'ms-MY'});
 await receiveDelivery(ledger,{platform:'simulator',sessionId:'cohost',deliveryId:'g1',type:'gift',actor:'Ada lampu tak?',giftName:'ros',quantity:1,lang:'ms-MY'});
 const f=compileFaq([faq]);
 for(let i=0;i<2;i++){const row=await ledger.claimNext(session);assert.equal(row.commentOffset,undefined);assert.equal(planCohostSpeech(row,{faq:f,mode:'automatic',now:1}).reason,'not-typed-comment');await ledger.settle(session,row.seq,row.attempt,'announced');}
});
test('speech plan retains original question in reader mode and unmatched automatic mode',()=>{
 const row={text:'Aina: Apa khabar?',lang:'ms-MY',commentOffset:6};
 const f=compileFaq([faq]);
 for(const mode of ['reader','automatic'])assert.deepEqual(planCohostSpeech(row,{faq:f,mode,now:1}).utterances,[{text:row.text,lang:row.lang}]);
});

test('optional answer journal persists cooldown, skips backlog and recovers uncertain reservations',async t=>{
 const name='cohost-journal-'+randomUUID(),sessionId='session';let j=createCohostJournal(name);
 t.after(async()=>{j.db.close();await j.db.delete();});
 const item={sessionId,faqId:'light',now:100000,cooldownMs:120000};
 assert.equal((await j.reserve({...item,seq:1})).kind,'reserved');
 j.db.close();j=createCohostJournal(name);assert.equal(await j.recover(sessionId),1);
 assert.deepEqual(await j.reserve({...item,seq:1}),{kind:'already-accounted',state:'uncertain'});
 assert.equal((await j.reserve({...item,seq:2,now:101000})).kind,'skipped-cooldown');
 assert.equal((await j.reserve({...item,seq:3,now:230000,busy:true})).kind,'skipped-backlog');
 assert.equal((await j.reserve({...item,seq:4,now:230000})).kind,'reserved');
 assert.equal(await j.settle(sessionId,4,'completed-callback'),true);
 assert.equal(await j.settle(sessionId,4,'failed'),false);
 assert.equal((await j.reserve({...item,sessionId:'other',seq:1})).kind,'reserved');
});
test('automatic FAQ speech runs after original completion, failure does not requeue comment',async t=>{
 const ledger=createLedger('cohost-owner-'+randomUUID()),journal=createCohostJournal('cohost-journal-'+randomUUID());
 t.after(async()=>{await ledger.db.delete();await journal.db.delete();});
 const session='demo',spoken=[],outcomes=[];
 for(let i=0;i<2;i++)await ledger.receive({sessionId:session,eventId:'c'+i,text:'Aina: Ada lampu tak?',lang:'ms-MY',commentOffset:6});
 const player=createPlayback({ledger,session,speak:async row=>{spoken.push(row.text);},afterCompleted:async(row,{signal})=>{
  assert.ok((await ledger.counts(session)).announced>=1);
  outcomes.push((await speakApprovedAnswer(row,{faq:compileFaq([faq]),journal,ledger,signal,now:()=>100000,speak:async answer=>{spoken.push(answer.text);throw Error('optional failure');}})).kind);
 }});
 assert.equal(await player.start(),'idle');
 assert.deepEqual(spoken,['Aina: Ada lampu tak?','No frontlight.','Aina: Ada lampu tak?']);
 assert.deepEqual(outcomes,['failed','skipped-cooldown']);
 assert.deepEqual(await ledger.counts(session),{pending:0,speaking:0,announced:2,total:2});
});

test('durable reminder reservations recover as uncertain, restart timers and retain cooldown',async t=>{
 const name='schedule-'+randomUUID(),session='demo';let j=createCohostJournal(name);
 t.after(async()=>{j.db.close();await j.db.delete();});
 const c=config();await j.startSchedule(session,0);
 const a=await j.tickSchedule(session,c,{now:3*M,busy:false});assert.equal(a.kind,'reserved');
 j.db.close();j=createCohostJournal(name);
 const restarted=await j.startSchedule(session,4*M);
 assert.equal(restarted.pending,null);assert.equal(restarted.counter,1);
 assert.equal((await j.db.table('announcements').get([session,1])).state,'uncertain');
 assert.equal((await j.tickSchedule(session,c,{now:7*M,busy:false})).reason,'cooldown');
 assert.equal((await j.tickSchedule(session,c,{now:8*M,busy:false})).kind,'idle');
 const b=await j.tickSchedule(session,c,{now:14*M,busy:false});assert.equal(b.kind,'reserved');assert.equal(b.announcement.id,2);
 assert.equal(b.announcement.templateId,'promo');assert.equal(await j.settleScheduled(session,2,'completed-callback'),true);
});
test('idle reminder yields to essential queue and never changes audience accounting',async t=>{
 const ledger=createLedger('idle-ledger-'+randomUUID()),journal=createCohostJournal('idle-journal-'+randomUUID()),sessionId='demo';
 t.after(async()=>{await ledger.db.delete();await journal.db.delete();});
 const config=compileAnnouncements({enabled:true,templates:[template('follow',['quiet','periodic'])],intervalMinutes:10});
 const spoken=[],signal=new AbortController().signal;
 await journal.startSchedule(sessionId,0);
 await ledger.receive({sessionId,eventId:'c1',text:'Audience comment'});
 const run=(at,visible=()=>true)=>maybeSpeakAnnouncement({sessionId,config,journal,ledger,signal,now:()=>at,visible,speak:async a=>spoken.push(a.text)});
 assert.equal((await run(3*M)).reason,'busy');assert.deepEqual(spoken,[]);
 const row=await ledger.claimNext(sessionId);await ledger.settle(sessionId,row.seq,row.attempt,'announced');
 await journal.tickSchedule(sessionId,config,{now:4*M,interaction:true,busy:true});
 assert.equal((await run(7*M,()=>false)).reason,'paused');
 assert.equal((await run(10*M)).kind,'completed-callback');assert.deepEqual(spoken,['follow']);
 assert.deepEqual(await ledger.counts(sessionId),{pending:0,speaking:0,announced:1,total:1});
});

test('simultaneous due triggers choose a configured eligible message rather than consuming an unrelated reminder',()=>{
 const c=config({quietMinutes:3,intervalMinutes:3,templates:[template('follow',['periodic'])]});
 const a=tick(c,initialAnnouncementState(0),3*M);
 assert.equal(a.kind,'reserved');assert.equal(a.announcement.trigger,'periodic');
});
