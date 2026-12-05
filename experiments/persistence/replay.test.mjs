import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createLedger} from './ledger.mjs';
import {receiveFrame,streamStatus} from './replay.mjs';
const session=JSON.stringify(['simulator','live']);
const frame=(sequence,overrides={})=>({streamId:'epoch1',sequence,raw:{platform:'simulator',sessionId:'live',deliveryId:'d'+sequence,type:'comment',actor:'Aina',text:'Hai!',...overrides}});
async function fixture(t){const name='replay-'+randomUUID(),connections=[];const open=()=>{const l=createLedger(name);connections.push(l);return l;};t.after(async()=>{for(const l of connections)l.db.close();await connections[0].db.delete();});return {ledger:open(),open};}
test('gap is recorded without acknowledging or queuing the future frame; replay fills it after reopen',async t=>{
 const {ledger:l,open}=await fixture(t);
 assert.equal((await receiveFrame(l,frame(1))).acknowledge,true);
 const gap=await receiveFrame(l,frame(3));assert.equal(gap.kind,'gap');assert.equal(gap.acknowledge,false);assert.equal(gap.missingFrom,2);
 assert.equal((await l.counts(session)).total,1);
 l.db.close();const r=open();assert.deepEqual(await streamStatus(r,'epoch1'),{committed:1,expected:2,highestSeen:3,needsReplay:true,conflicts:0});
 assert.equal((await receiveFrame(r,frame(2))).acknowledge,true);
 assert.equal((await receiveFrame(r,frame(3))).acknowledge,true);
 assert.equal((await streamStatus(r,'epoch1')).needsReplay,false);assert.equal((await r.counts(session)).total,3);
});
test('replayed sequence is acknowledged only for identical canonical delivery',async t=>{
 const {ledger:l}=await fixture(t);
 await receiveFrame(l,frame(1));
 assert.equal((await receiveFrame(l,frame(1))).kind,'replayed-frame');
 const conflict=await receiveFrame(l,frame(1,{text:'different'}));assert.equal(conflict.kind,'sequence-conflict');assert.equal(conflict.acknowledge,false);
 assert.equal((await l.counts(session)).total,1);
});
test('receipt and sequence checkpoint roll back together when frame write fails',async t=>{
 const {ledger:l}=await fixture(t);
 l.db.table('frames').hook('creating',()=>{throw new Error('frame failed');});
 await assert.rejects(receiveFrame(l,frame(1)),/frame failed/);
 assert.equal((await l.counts(session)).total,0);assert.equal(await l.db.table('deliveries').count(),0);assert.equal((await streamStatus(l,'epoch1')).committed,0);
});
test('deferred and unsupported identifiable deliveries advance receipt cursor without fake speech',async t=>{
 const {ledger:l}=await fixture(t);
 const a=await receiveFrame(l,frame(1,{type:'gift',giftName:'rose',quantity:1,streakId:'s1',streakState:'update'}));
 assert.equal(a.disposition,'deferred');assert.equal(a.acknowledge,true);
 const b=await receiveFrame(l,frame(2,{type:'share'}));assert.equal(b.disposition,'unsupported');assert.equal(b.committed,2);
 assert.equal((await l.counts(session)).total,0);
});
test('delivery conflict blocks cursor without false acceptance',async t=>{
 const {ledger:l}=await fixture(t);
 await receiveFrame(l,frame(1));
 const r=await receiveFrame(l,frame(2,{deliveryId:'d1',text:'changed'}));
 assert.equal(r.kind,'delivery-blocked');assert.equal(r.acknowledge,false);assert.equal(r.committed,1);
 assert.equal((await receiveFrame(l,frame(3))).kind,'gap');
});
test('stream epoch cannot switch session; missing identity cannot advance',async t=>{
 const {ledger:l}=await fixture(t);
 assert.equal((await receiveFrame(l,frame(1,{deliveryId:''}))).kind,'unrecordable-delivery');
 await receiveFrame(l,frame(1));
 assert.equal((await receiveFrame(l,frame(2,{sessionId:'other'}))).kind,'session-conflict');
 assert.equal((await streamStatus(l,'epoch1')).committed,1);
 assert.equal((await receiveFrame(l,{...frame(1,{sessionId:'other'}),streamId:'epoch2'})).acknowledge,true);
});
test('concurrent same-sequence retries preserve a single durable receipt',async t=>{
 const {ledger:l}=await fixture(t);
 const results=await Promise.all(Array.from({length:10},()=>receiveFrame(l,frame(1))));
 assert.equal(results.filter(r=>r.kind==='committed').length,1);assert.equal(results.filter(r=>r.kind==='replayed-frame').length,9);
 assert.equal((await l.counts(session)).total,1);
});

test('repeated conflicting gift final cannot bypass blocked cursor',async t=>{
 const {ledger:l}=await fixture(t);
 await receiveFrame(l,frame(1,{type:'gift',giftName:'rose',quantity:5,streakId:'s1',streakState:'update'}));
 const bad=frame(2,{type:'gift',giftName:'rose',quantity:3,streakId:'s1',streakState:'final'});
 for(let i=0;i<2;i++){
  const r=await receiveFrame(l,bad);assert.equal(r.kind,'delivery-blocked');assert.equal(r.acknowledge,false);assert.equal(r.committed,1);
 }
 assert.equal((await l.counts(session)).total,0);
});
