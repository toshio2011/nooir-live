import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createLedger} from './ledger.mjs';
import {receiveDelivery,deliveryCounts} from './delivery.mjs';
const session=JSON.stringify(['simulator','live']);
const comment=(overrides={})=>({platform:'simulator',sessionId:'live',deliveryId:'d1',type:'comment',actor:'Aina',text:'Hai!',lang:'ms-MY',...overrides});
const gift=(overrides={})=>comment({type:'gift',giftName:'ros',quantity:2,streakId:'s1',streakState:'update',...overrides});
async function fixture(t){
 const name='delivery-'+randomUUID();const connections=[];
 const open=()=>{const l=createLedger(name);connections.push(l);return l;};
 t.after(async()=>{for(const l of connections)l.db.close();await connections[0].db.delete();});
 return {ledger:open(),open};
}
test('durable receipt and queue commit together; replay after reopening',async t=>{
 const {ledger:l,open}=await fixture(t);
 const first=await receiveDelivery(l,comment());assert.equal(first.kind,'stored');l.db.close();
 const reopened=open();const repeated=await receiveDelivery(reopened,comment());
 assert.equal(repeated.kind,'replayed-delivery');assert.equal(repeated.seq,first.seq);
 assert.equal((await reopened.counts(session)).total,1);
 assert.equal((await deliveryCounts(reopened,session)).total,1);
 assert.equal(JSON.stringify(await reopened.db.table('deliveries').toArray()).includes('Hai!'),false);
});
test('concurrent retries commit one receipt and announcement',async t=>{
 const {ledger:l}=await fixture(t);
 const result=await Promise.all(Array.from({length:12},()=>receiveDelivery(l,comment())));
 assert.equal(result.filter(r=>r.kind==='stored').length,1);
 assert.equal(result.filter(r=>r.kind==='replayed-delivery').length,11);
 assert.equal((await l.counts(session)).total,1);
});
test('open streak survives reopen; final closes it and late update is recorded',async t=>{
 const {ledger:l,open}=await fixture(t);
 assert.equal((await receiveDelivery(l,gift())).kind,'deferred');
 assert.equal((await deliveryCounts(l,session)).openStreaks,1);
 l.db.close();const r=open();
 assert.equal((await receiveDelivery(r,gift({deliveryId:'d2',quantity:5,streakState:'final'}))).kind,'stored');
 assert.equal((await receiveDelivery(r,gift({deliveryId:'d3',quantity:3}))).kind,'late-update');
 assert.equal((await receiveDelivery(r,gift({deliveryId:'d4',quantity:5,streakState:'final'}))).kind,'duplicate');
 const c=await deliveryCounts(r,session);
 assert.equal(c.total,4);assert.equal(c.openStreaks,0);assert.equal(c.finalStreaks,1);
 assert.equal((await r.counts(session)).total,1);
});
test('conflicting finals and actor mismatch do not overwrite observed streak',async t=>{
 const {ledger:l}=await fixture(t);
 await receiveDelivery(l,gift({quantity:5}));
 assert.equal((await receiveDelivery(l,gift({deliveryId:'d2',quantity:3,streakState:'final'}))).kind,'streak-conflict');
 assert.equal((await receiveDelivery(l,gift({deliveryId:'d3',actor:'Other'}))).kind,'streak-conflict');
 assert.equal((await deliveryCounts(l,session)).openStreaks,1);
 assert.equal((await l.counts(session)).total,0);
 assert.equal((await receiveDelivery(l,gift({deliveryId:'d4',quantity:5,streakState:'final'}))).kind,'stored');
 assert.equal((await receiveDelivery(l,gift({deliveryId:'d5',quantity:6,streakState:'final'}))).kind,'streak-conflict');
 assert.equal((await l.counts(session)).total,1);
});
test('conflicting delivery identity is durable without rewriting original receipt',async t=>{
 const {ledger:l}=await fixture(t);
 await receiveDelivery(l,comment());
 assert.equal((await receiveDelivery(l,comment({text:'Changed'}))).kind,'delivery-conflict');
 const receipt=await l.db.table('deliveries').get([session,'d1']);
 assert.equal(receipt.kind,'stored');assert.equal(receipt.conflicts,1);
 assert.equal((await l.counts(session)).total,1);
});
test('identifiable invalid and unsupported deliveries recorded; missing identity explicit',async t=>{
 const {ledger:l}=await fixture(t);
 assert.equal((await receiveDelivery(l,comment({actor:''}))).kind,'invalid');
 assert.equal((await receiveDelivery(l,comment({deliveryId:'d2',type:'share'}))).kind,'unsupported');
 assert.equal((await receiveDelivery(l,comment({deliveryId:''}))).recorded,false);
 const c=await deliveryCounts(l,session);
 assert.equal(c.total,2);assert.equal(c.invalid,1);assert.equal(c.unsupported,1);
 assert.equal((await l.counts(session)).total,0);
});
test('receipt failure aborts announcement and streak transaction',async t=>{
 const {ledger:l}=await fixture(t);
 l.db.table('deliveries').hook('creating',()=>{throw new Error('receipt failed');});
 await assert.rejects(receiveDelivery(l,gift({streakState:'final'})),/receipt failed/);
 assert.equal((await l.counts(session)).total,0);
 assert.equal((await deliveryCounts(l,session)).total,0);
 assert.equal((await deliveryCounts(l,session)).finalStreaks,0);
});
test('schema v1 queue upgrades to v2 without deleting historical rows',async t=>{
 const name='migration-'+randomUUID();
 const old=new Dexie(name);
 old.version(1).stores({events:'++seq,&[sessionId+eventId],[sessionId+state+seq],sessionId'});
 await old.table('events').add({sessionId:session,eventId:'old',text:'saved',state:'pending',attempt:0,lang:'en-US'});
 old.close();const l=createLedger(name);
 t.after(async()=>{l.db.close();await l.db.delete();});
 assert.equal((await l.counts(session)).pending,1);
 assert.equal((await deliveryCounts(l,session)).total,0);
 await receiveDelivery(l,comment());assert.equal((await l.counts(session)).total,2);
});
