import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRelayPoller} from './relay-poller.mjs';

test('retry backoff is bounded, successful receipt resets failures, and conflict stops',async()=>{
 const replies=[{kind:'network-error'},{kind:'transport-error',status:503},{kind:'received',committed:1,count:1},{kind:'ack-error',status:429},{kind:'gap',committed:1}];
 const states=[],delays=[];
 const p=createRelayPoller({pull:async()=>replies.shift(),onStatus:s=>states.push(s),wait:async ms=>delays.push(ms),baseMs:5,maxMs:9});
 assert.equal(await p.start(),'blocked');
 assert.deepEqual(delays,[5,9,0,5]);
 assert.deepEqual(states.filter(s=>s.state==='retrying').map(s=>s.attempt),[1,2,1]);
 assert.deepEqual(states.at(-1),{state:'blocked',reason:'gap',committed:1});
 assert.equal(p.running,false);
});
test('bounded retry budget stops and requires explicit restart',async()=>{
 let calls=0;const delays=[],states=[];
 const p=createRelayPoller({pull:async()=>{calls++;return {kind:'network-error'};},maxRetries:3,baseMs:2,maxMs:5,wait:async ms=>delays.push(ms),onStatus:s=>states.push(s)});
 assert.equal(await p.start(),'retry-exhausted');
 assert.equal(calls,4);assert.deepEqual(delays,[2,4,5]);assert.equal(states.at(-1).state,'retry-exhausted');
 assert.equal(calls,4);
});
test('storage and authorization failures never retry',async()=>{
 for(const pull of [async()=>{throw Error('storage');},async()=>({kind:'transport-error',status:401}),async()=>({kind:'receipt-blocked',committed:2}),async()=>({kind:'invalid-ack',committed:2})]){
  const p=createRelayPoller({pull,wait:()=>assert.fail('unexpected retry')});
  assert.equal(await p.start(),'blocked');
 }
});
test('stop aborts active request, overlapping starts share one owner',async()=>{
 let entered,seen;const started=new Promise(r=>entered=r);
 const p=createRelayPoller({pull:signal=>new Promise((resolve,reject)=>{seen=signal;entered();signal.addEventListener('abort',()=>reject(signal.reason),{once:true});})});
 const first=p.start();assert.equal(p.start(),first);await started;
 assert.equal(await p.stop(),'stopped');assert.equal(await first,'stopped');assert.equal(seen.aborted,true);
 assert.equal(p.running,false);
});
test('request timeout retries within budget and stop cancels backoff',async()=>{
 let calls=0;const states=[];
 const p=createRelayPoller({timeoutMs:5,maxRetries:1,baseMs:1,maxMs:1,wait:async()=>{},pull:signal=>new Promise((resolve,reject)=>{calls++;signal.addEventListener('abort',()=>reject(signal.reason),{once:true});}),onStatus:s=>states.push(s)});
 assert.equal(await p.start(),'retry-exhausted');assert.equal(calls,2);assert.equal(states.find(s=>s.state==='retrying').reason,'timeout');
 let retry;const waiting=new Promise(r=>retry=r);
 const q=createRelayPoller({pull:async()=>({kind:'network-error'}),baseMs:30000,maxMs:30000,onStatus:s=>{if(s.state==='retrying')retry();}});
 const running=q.start();await waiting;assert.equal(await q.stop(),'stopped');assert.equal(await running,'stopped');
});

test('stop during connecting status never initiates a network request',async()=>{
 let calls=0;
 const p=createRelayPoller({pull:async()=>{calls++;return {kind:'received',committed:0,count:0};},onStatus:s=>{if(s.state==='connecting')void p.stop();}});
 assert.equal(await p.start(),'stopped');assert.equal(calls,0);
});
