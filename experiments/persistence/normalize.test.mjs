import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createLedger} from './ledger.mjs';
import {normalizeEvent,ingestEvent} from './normalize.mjs';
const comment=(overrides={})=>({platform:'simulator',sessionId:'live1',deliveryId:'d1',type:'comment',actor:'Aina',text:'Hai!',lang:'ms-MY',...overrides});
async function fixture(t){const ledger=createLedger('normalize-'+randomUUID());t.after(async()=>{ledger.db.close();await ledger.db.delete();});return ledger;}
test('plain text stays literal, repeated independent comments are retained',async t=>{
 const l=await fixture(t);
 const raw=comment({text:'<script>not executable</script>'});
 const a=await ingestEvent(l,raw),b=await ingestEvent(l,raw),c=await ingestEvent(l,{...raw,deliveryId:'d2'});
 assert.equal(a.kind,'stored');assert.equal(b.kind,'duplicate');assert.equal(c.kind,'stored');assert.equal(a.event.text,'Aina: <script>not executable</script>');
 assert.equal((await l.counts(a.event.sessionId)).total,2);
});
test('platform and stream IDs namespace event identities',async t=>{
 const l=await fixture(t);
 for(const raw of [comment(),comment({platform:'tiktok'}),comment({sessionId:'live2'})]){
  const a=await ingestEvent(l,raw);assert.equal(a.kind,'stored');assert.equal((await l.counts(a.event.sessionId)).total,1);
 }
});
test('gift streak updates deferred, repeated finals deduplicated, independent gifts retained',async t=>{
 const l=await fixture(t);
 const gift=comment({type:'gift',giftName:'ros',quantity:1,streakId:'s1',streakState:'update'});
 assert.equal((await ingestEvent(l,gift)).kind,'deferred');
 const a=await ingestEvent(l,{...gift,deliveryId:'d2',quantity:5,streakState:'final'});
 assert.equal(a.kind,'stored');assert.equal(a.event.text,'Aina menghantar 5 ros.');
 assert.equal((await ingestEvent(l,{...gift,deliveryId:'d3',quantity:5,streakState:'final'})).kind,'duplicate');
 const b=await ingestEvent(l,{...gift,deliveryId:'d4',streakId:'s2',streakState:'final'});
 assert.equal(b.kind,'stored');assert.equal((await l.counts(a.event.sessionId)).total,2);
});
test('invalid and unsupported deliveries have explicit dispositions',()=>{
 assert.equal(normalizeEvent(comment({deliveryId:''})).kind,'invalid');
 assert.equal(normalizeEvent(comment({type:'share'})).kind,'unsupported');
 assert.equal(normalizeEvent(comment({type:'gift',giftName:'ros',quantity:0})).kind,'invalid');
 assert.equal(normalizeEvent(comment({type:'gift',giftName:'ros',quantity:1,streakState:'final'})).kind,'invalid');
});
test('independent gifts and follow are eligible without gift value threshold',async t=>{
 const l=await fixture(t);
 const a=await ingestEvent(l,comment({type:'gift',giftName:'rose',quantity:1,lang:'en-US'}));
 const b=await ingestEvent(l,comment({type:'follow',deliveryId:'d2'}));
 assert.equal(a.event.text,'Aina sent 1 rose.');assert.equal(b.event.text,'Aina mula mengikuti.');
 assert.equal((await l.counts(a.event.sessionId)).pending,2);
});
test('storage failure is propagated without successful disposition',async()=>{
 await assert.rejects(ingestEvent({receive:async()=>{throw new Error('storage');}},comment()),/storage/);
});
