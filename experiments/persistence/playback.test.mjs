import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createLedger} from './ledger.mjs';
import {createPlayback} from './playback.mjs';
async function setup(t,n=2){
 const ledger=createLedger('playback-'+randomUUID());
 t.after(async()=>{ledger.db.close();await ledger.db.delete();});
 for(let i=0;i<n;i++)await ledger.receive({sessionId:'s',eventId:String(i),text:'Same comment'});
 return ledger;
}
test('drains only committed events in FIFO, coalesces duplicate start',async t=>{
 const ledger=await setup(t),seen=[];
 const p=createPlayback({ledger,session:'s',speak:async row=>{seen.push(row.eventId);assert.equal((await ledger.counts('s')).speaking,1);}});
 const a=p.start(),b=p.start();assert.equal(a,b);
 assert.equal(await a,'idle');assert.deepEqual(seen,['0','1']);
 assert.deepEqual(await ledger.counts('s'),{pending:0,speaking:0,announced:2,total:2});
});
test('pause aborts active provider, retains item, next start retries in order',async t=>{
 const ledger=await setup(t);
 let entered;const began=new Promise(r=>entered=r);const seen=[];
 let first=true;
 const p=createPlayback({ledger,session:'s',speak:async(row,{signal})=>{
  seen.push(row.eventId);
  if(first){first=false;entered();await new Promise((resolve,reject)=>{if(signal.aborted)reject(new Error('abort'));else signal.addEventListener('abort',()=>reject(new Error('abort')),{once:true});});}
 }});
 const running=p.start();await began;assert.equal(await p.pause(),'paused');assert.equal(await running,'paused');
 assert.deepEqual(await ledger.counts('s'),{pending:2,speaking:0,announced:0,total:2});
 assert.equal(await p.start(),'idle');assert.deepEqual(seen,['0','0','1']);
});
test('provider failure stops drain, does not acknowledge or skip',async t=>{
 const ledger=await setup(t);let fail=true;const seen=[];
 const p=createPlayback({ledger,session:'s',speak:async row=>{seen.push(row.eventId);if(fail)throw new Error('voice');}});
 assert.equal(await p.start(),'speech-error');
 assert.deepEqual(await ledger.counts('s'),{pending:2,speaking:0,announced:0,total:2});
 fail=false;assert.equal(await p.start(),'idle');assert.deepEqual(seen,['0','0','1']);
});
test('storage acknowledgment failure is visible and requires recovery',async t=>{
 const ledger=await setup(t),seen=[],status=[];
 const broken={...ledger,settle:async()=>{throw new Error('storage');}};
 const p=createPlayback({ledger:broken,session:'s',speak:async row=>seen.push(row.eventId),onStatus:s=>status.push(s.state)});
 assert.equal(await p.start(),'storage-error');assert.deepEqual(seen,['0']);assert.ok(status.includes('storage-error'));
 assert.deepEqual(await ledger.counts('s'),{pending:1,speaking:1,announced:0,total:2});
 await ledger.recover('s');const retry=createPlayback({ledger,session:'s',speak:async row=>seen.push(row.eventId)});
 assert.equal(await retry.start(),'idle');assert.deepEqual(seen,['0','0','1']);
});
test('pause before claim leaves all rows pending',async t=>{
 const ledger=await setup(t);const p=createPlayback({ledger,session:'s',speak:async()=>assert.fail('must not speak')});
 const running=p.start();assert.equal(await p.pause(),'paused');assert.equal(await running,'paused');assert.equal((await ledger.counts('s')).pending,2);
});
