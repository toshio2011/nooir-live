import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {openFixtureSpool} from './fixture-spool.mjs';
const raw=i=>({platform:'simulator',sessionId:'spool-fixture',deliveryId:'s'+i,type:'comment',actor:'Aina',text:'Sample '+i});
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'nooir-spool-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return join(dir,'spool.sqlite');
}
test('file spool preserves epoch, unacknowledged frames and offered cursor across reopen',t=>{
 const path=fixture(t);
 let s=openFixtureSpool(path,{capacity:2});
 const epoch=s.streamId;
 try{
  assert.equal(s.publish(raw(1)).sequence,1);assert.equal(s.publish(raw(2)).sequence,2);
  assert.deepEqual(s.publish(raw(3)),{accepted:false,reason:'backpressure'});
  assert.equal(s.acknowledge(2).status,400);
  assert.equal(s.read(1).status,400,'cannot skip an unoffered sequence');
  assert.equal(s.read(0).frames.length,2);
 }finally{s.close();}
 s=openFixtureSpool(path,{capacity:2});
 try{
  assert.equal(s.streamId,epoch);
  assert.deepEqual(s.acknowledge(1),{status:200,acknowledged:1});
  assert.equal(s.read(0).status,409);
  assert.equal(s.publish(raw(3)).sequence,3);
  assert.deepEqual(s.read(1).frames.map(f=>f.sequence),[2,3]);
  assert.equal(s.acknowledge(3).acknowledged,3);
  assert.equal(s.acknowledge(1).acknowledged,3);
 }finally{s.close();}
 s=openFixtureSpool(path,{capacity:2});
 try{assert.equal(s.read(3).frames.length,0);assert.equal(s.publish(raw(4)).sequence,4);}
 finally{s.close();}
});
test('spool rejects invalid capacity, non-synthetic data and oversized frames',t=>{
 const path=fixture(t);
 const s=openFixtureSpool(path,{capacity:2});
 try{
  assert.throws(()=>s.publish({...raw(1),platform:'tiktok'}),/Synthetic events only/);
  assert.deepEqual(s.publish({...raw(1),text:'x'.repeat(17000)}),{accepted:false,reason:'frame-too-large'});
  assert.equal(s.read(1).status,400);assert.equal(s.read(-1).status,400);
  assert.equal(s.publish(raw(1)).sequence,1);
 }finally{s.close();}
 assert.throws(()=>openFixtureSpool(path,{capacity:3}),/capacity mismatch/);
});
test('committed spool frames and ACK survive abrupt process termination',t=>{
 const path=fixture(t);
 const moduleUrl=new URL('./fixture-spool.mjs',import.meta.url).href;
 const script=`import {openFixtureSpool} from ${JSON.stringify(moduleUrl)};
 const s=openFixtureSpool(process.argv[1],{capacity:2});
 s.publish(${JSON.stringify(raw(1))});s.publish(${JSON.stringify(raw(2))});
 s.read(0);s.acknowledge(1);
 console.log(s.streamId);
 process.kill(process.pid,'SIGKILL');`;
 const child=spawnSync(process.execPath,['--input-type=module','-e',script,path],{encoding:'utf8',timeout:10000});
 assert.equal(child.signal,'SIGKILL',child.stderr);
 const s=openFixtureSpool(path,{capacity:2});
 try{
  assert.equal(s.streamId,child.stdout.trim());
  const b=s.read(1);assert.equal(b.acknowledged,1);assert.deepEqual(b.frames.map(f=>f.sequence),[2]);
  assert.equal(s.publish(raw(3)).sequence,3);
 }finally{s.close();}
});
