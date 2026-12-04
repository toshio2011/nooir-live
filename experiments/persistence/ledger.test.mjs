import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createLedger} from './ledger.mjs';

async function fixture(t){
  const name='nooir-test-'+randomUUID();
  const connections=[];
  const open=()=>{const l=createLedger(name);connections.push(l);return l;};
  t.after(async()=>{for(const l of connections)l.db.close();await connections[0].db.delete();});
  return {open,ledger:open()};
}
const event=(eventId,sessionId='s')=>({eventId,sessionId,text:'Aina says hello.'});

test('deduplicate stable delivery ID, not identical comment text',async t=>{
 const {ledger:l}=await fixture(t);
 const a=await l.receive(event('1')),b=await l.receive(event('1')),c=await l.receive(event('2'));
 assert.equal(b.duplicate,true);assert.equal(a.seq,b.seq);assert.notEqual(c.seq,a.seq);
 assert.deepEqual(await l.counts('s'),{pending:2,speaking:0,announced:0,total:2});
});
test('concurrent duplicate reception produces one row',async t=>{
 const {ledger:l}=await fixture(t);
 const results=await Promise.all(Array.from({length:20},()=>l.receive(event('same'))));
 assert.equal(results.filter(r=>!r.duplicate).length,1);
 assert.equal((await l.counts('s')).total,1);
});
test('FIFO, one active claim and conditional acknowledgment',async t=>{
 const {ledger:l}=await fixture(t);
 await l.receive(event('1'));await l.receive(event('2'));
 const first=await l.claimNext('s');assert.equal(first.eventId,'1');
 assert.equal(await l.claimNext('s'),null);
 assert.equal(await l.settle('other',first.seq,first.attempt,'announced'),false);
 assert.equal(await l.settle('s',first.seq,first.attempt,'announced'),true);
 assert.equal(await l.settle('s',first.seq,first.attempt,'announced'),false);
 const second=await l.claimNext('s');assert.equal(second.eventId,'2');
 assert.equal(await l.settle('s',second.seq,second.attempt,'announced'),true);
 assert.deepEqual(await l.counts('s'),{pending:0,speaking:0,announced:2,total:2});
});
test('reopen preserves queue and deduplication; interrupted item retried',async t=>{
 const {ledger:l,open}=await fixture(t);
 await l.receive(event('1'));await l.receive(event('2'));
 const active=await l.claimNext('s');l.db.close();
 const reopened=open();
 assert.deepEqual(await reopened.counts('s'),{pending:1,speaking:1,announced:0,total:2});
 assert.equal(await reopened.recover('s'),1);
 const retry=await reopened.claimNext('s');assert.equal(retry.seq,active.seq);
 assert.equal(retry.attempt,active.attempt+1);
 assert.equal(await reopened.settle('s',active.seq,active.attempt,'announced'),false);
 assert.equal(await reopened.settle('s',retry.seq,retry.attempt,'announced'),true);
 assert.equal((await reopened.receive(event('1'))).duplicate,true);
 assert.equal((await reopened.claimNext('s')).eventId,'2');
});
test('retry returns event to head and sessions remain independent',async t=>{
 const {ledger:l}=await fixture(t);
 await l.receive(event('1'));await l.receive(event('2'));await l.receive(event('1','other'));
 const a=await l.claimNext('s');const b=await l.claimNext('other');
 assert.notEqual(a.seq,b.seq);
 assert.equal(await l.settle('s',a.seq,a.attempt,'pending'),true);
 const retry=await l.claimNext('s');assert.equal(retry.seq,a.seq);
 assert.equal(await l.recover('s'),1);assert.equal((await l.counts('other')).speaking,1);
});
test('invalid input cannot be silently persisted',async t=>{
 const {ledger:l}=await fixture(t);
 await assert.rejects(l.receive({sessionId:'s',text:'missing id'}),TypeError);
 assert.equal((await l.counts('s')).total,0);
});
test('1000 independently identified events are retained and drained',async t=>{
 const {ledger:l}=await fixture(t);
 for(let i=0;i<1000;i++)await l.receive(event(String(i)));
 for(let i=0;i<1000;i++){const row=await l.claimNext('s');assert.equal(row.eventId,String(i));assert.equal(await l.settle('s',row.seq,row.attempt,'announced'),true);}
 assert.equal(await l.claimNext('s'),null);
 assert.deepEqual(await l.counts('s'),{pending:0,speaking:0,announced:1000,total:1000});
});
