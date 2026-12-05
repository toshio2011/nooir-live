import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {startFixtureRelay,pullFixture} from './fixture-relay.mjs';
import {createLedger} from './ledger.mjs';
import {receiveFrame,streamStatus} from './replay.mjs';
const raw=i=>({platform:'simulator',sessionId:'relay-test',deliveryId:'d'+i,type:'comment',actor:'Aina',text:'Hai!'});
async function fixture(t){
 const relay=await startFixtureRelay({capacity:2}),name='relay-'+randomUUID(),connections=[];
 const open=()=>{const l=createLedger(name);connections.push(l);return l;};
 const ledger=open();
 t.after(async()=>{await relay.close();for(const l of connections)l.db.close();await ledger.db.delete();});
 const pull=l=>pullFixture({relay,ledger:l,receiveFrame,streamStatus});
 return {relay,ledger,open,pull};
}
test('HTTP relay refuses unauthorized access, applies backpressure, releases acknowledged frames',async t=>{
 const {relay,ledger,pull}=await fixture(t);
 assert.equal((await fetch(relay.base+'/frames?after=0')).status,401);
 assert.equal(relay.publish(raw(1)).accepted,true);assert.equal(relay.publish(raw(2)).accepted,true);
 assert.deepEqual(relay.publish(raw(3)),{accepted:false,reason:'backpressure'});
 assert.equal((await fetch(relay.base+'/frames?after=1',{headers:{Authorization:'Bearer '+relay.token}})).status,400,'cannot skip unoffered sequence');
 assert.deepEqual(await pull(ledger),{kind:'received',committed:2,count:2});
 assert.equal(relay.publish(raw(3)).sequence,3);
 assert.deepEqual(await pull(ledger),{kind:'received',committed:3,count:1});
 assert.equal((await ledger.counts(JSON.stringify(['simulator','relay-test']))).total,3);
});
test('storage failure does not acknowledge and unacknowledged frames survive reconnect',async t=>{
 const {relay,ledger,open,pull}=await fixture(t);
 relay.publish(raw(1));
 await assert.rejects(pullFixture({relay,ledger,streamStatus,receiveFrame:async()=>{throw new Error('storage failed');}}),/storage failed/);
 const headers={Authorization:'Bearer '+relay.token};
 const body=await (await fetch(relay.base+'/frames?after=0',{headers})).json();
 assert.equal(body.acknowledged,0);assert.equal(body.frames.length,1);
 ledger.db.close();const reopened=open();
 assert.deepEqual(await pull(reopened),{kind:'received',committed:1,count:1});
 assert.equal((await fetch(relay.base+'/frames?after=0',{headers})).status,409);
});
test('committed but unacknowledged frame can be recovered and acknowledged after restart',async t=>{
 const {relay,ledger,open,pull}=await fixture(t);
 relay.publish(raw(1));const headers={Authorization:'Bearer '+relay.token};
 assert.equal((await fetch(relay.base+'/ack?through=1',{method:'POST',headers})).status,400);
 const body=await (await fetch(relay.base+'/frames?after=0',{headers})).json();
 await receiveFrame(ledger,body.frames[0]);ledger.db.close();
 const reopened=open();assert.deepEqual(await pull(reopened),{kind:'received',committed:1,count:0});
 assert.equal((await reopened.counts(JSON.stringify(['simulator','relay-test']))).total,1);
 assert.equal((await fetch(relay.base+'/frames?after=0',{headers})).status,409);
});
