import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
const origin='https://preview.example.test';
function bindings(overrides={}){
 const now=Date.now();
 return {PILOT_SESSION:'synthetic-test',PILOT_PRODUCER:randomBytes(32).toString('hex'),PILOT_CONSUMER:randomBytes(32).toString('hex'),PILOT_ORIGIN:origin,PILOT_STARTS:String(now-1000),PILOT_EXPIRES:String(now+60000),...overrides};
}
function start(b,persist){
 return new Miniflare({modules:true,scriptPath:fileURLToPath(new URL('./worker.mjs',import.meta.url)),compatibilityDate:'2026-07-30',bindings:b,durableObjects:{RELAY:{className:'SyntheticRelay',useSQLite:true}},...(persist?{durableObjectsPersist:persist}:{})});
}
async function fixture(t,overrides={}){
 const b=bindings(overrides),mf=start(b);t.after(()=>mf.dispose());return {b,mf};
}
function call(mf,b,path,{role='consumer',method='GET',body,headers={},noOrigin=false}={}){
 const h={Authorization:'Bearer '+(role==='producer'?b.PILOT_PRODUCER:role==='consumer'?b.PILOT_CONSUMER:'0'.repeat(64)),...(role==='producer'||noOrigin?{}:{Origin:origin}),...headers};
 return mf.dispatchFetch('https://relay.example.test'+path,{method,headers:h,...(body===undefined?{}:{body:JSON.stringify(body)})});
}
const admit=(mf,b,id,type='comment')=>call(mf,b,'/admit',{role:'producer',method:'POST',body:{id,type}});
const ack=(mf,b,n)=>call(mf,b,'/ack?through='+n,{method:'POST'});
test('workerd: exact origin and capability roles, preflight, bounded synthetic input',async t=>{
 const {mf,b}=await fixture(t);
 assert.equal((await call(mf,b,'/frames?after=0',{role:'bad'})).status,401);
 assert.equal((await call(mf,b,'/frames?after=0',{headers:{Origin:'https://wrong.example'}})).status,403);
 assert.equal((await call(mf,b,'/frames?after=0',{noOrigin:true})).status,403);
 assert.equal((await call(mf,b,'/admit',{method:'POST',noOrigin:true,body:{id:'a',type:'comment'}})).status,401);
 const pre=await call(mf,b,'/frames?after=0',{method:'OPTIONS',headers:{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}});
 assert.equal(pre.status,204);assert.equal(pre.headers.get('Access-Control-Allow-Origin'),origin);
 assert.equal((await call(mf,b,'/admit',{role:'producer',method:'POST',body:{id:'x',type:'comment',text:'not allowed'}})).status,400);
 assert.equal((await call(mf,b,'/admit',{role:'producer',method:'POST',body:{id:'x'.repeat(300),type:'comment'}})).status,413);
 assert.equal((await admit(mf,b,'a')).status,200);
});
test('workerd: ordered durable admission, replay, dedup and ACK guards',async t=>{
 const {mf,b}=await fixture(t);
 const a=await (await admit(mf,b,'a')).json();assert.equal(a.sequence,1);
 assert.equal((await admit(mf,b,'b','gift')).status,200);
 assert.equal((await ack(mf,b,2)).status,400);
 assert.equal((await call(mf,b,'/frames?after=1')).status,400);
 const res=await call(mf,b,'/frames?after=0');const page=await res.json();
 assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
 assert.equal(page.streamId,a.streamId);assert.deepEqual(page.frames.map(x=>x.sequence),[1,2]);
 assert.equal(page.frames[1].raw.quantity,1);
 assert.equal((await ack(mf,b,1)).status,200);
 assert.equal((await call(mf,b,'/frames?after=0')).status,409);
 const duplicate=await (await admit(mf,b,'a')).json();assert.equal(duplicate.duplicate,true);assert.equal(duplicate.sequence,1);
 assert.equal((await admit(mf,b,'a','follow')).status,409);
 assert.deepEqual((await (await call(mf,b,'/frames?after=1')).json()).frames.map(x=>x.sequence),[2]);
});
test('workerd: persisted state survives Miniflare restart, revoke closes access',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'nooir-do-'));let mf;const b=bindings();
 t.after(async()=>{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});});
 mf=start(b,dir);const first=await (await admit(mf,b,'a')).json();
 await call(mf,b,'/frames?after=0');await ack(mf,b,1);await admit(mf,b,'b','follow');
 await mf.dispose();mf=null;mf=start(b,dir);
 const p=await (await call(mf,b,'/frames?after=1')).json();
 assert.equal(p.streamId,first.streamId);assert.equal(p.acknowledged,1);assert.deepEqual(p.frames.map(x=>x.sequence),[2]);
 assert.equal((await (await admit(mf,b,'a')).json()).duplicate,true);
 assert.equal((await call(mf,b,'/revoke',{role:'producer',method:'POST'})).status,200);
 assert.equal((await call(mf,b,'/frames?after=1')).status,410);
 assert.equal((await admit(mf,b,'c')).status,410);
});
test('workerd: fail closed on invalid or expired pilot configuration',async t=>{
 const now=Date.now(),{mf,b}=await fixture(t,{PILOT_STARTS:String(now-10000),PILOT_EXPIRES:String(now-1000)});
 assert.equal((await call(mf,b,'/frames?after=0')).status,410);
 assert.equal((await admit(mf,b,'a')).status,410);
 assert.equal((await call(mf,b,'/revoke',{role:'producer',method:'POST'})).status,200);
 const invalid=bindings({PILOT_ORIGIN:'http://bad.example'}),bad=start(invalid);t.after(()=>bad.dispose());
 assert.equal((await call(bad,invalid,'/frames?after=0')).status,503);
});

test('workerd: bounded capacity, pagination, and explicit retry after ACK',async t=>{
 const {mf,b}=await fixture(t,{PILOT_EXPIRES:String(Date.now()+180000)});
 for(let i=1;i<=128;i++)assert.equal((await admit(mf,b,'event-'+i)).status,200);
 assert.equal((await admit(mf,b,'overflow')).status,409);
 assert.equal((await (await admit(mf,b,'event-1')).json()).duplicate,true);
 const first=await (await call(mf,b,'/frames?after=0')).json();
 assert.equal(first.frames.length,32);assert.equal(first.highest,128);
 assert.equal((await ack(mf,b,33)).status,400);
 assert.equal((await ack(mf,b,32)).status,200);
 assert.equal((await (await admit(mf,b,'overflow')).json()).sequence,129);
 const next=await (await call(mf,b,'/frames?after=32')).json();
 assert.deepEqual(next.frames.map(x=>x.sequence),Array.from({length:32},(_,i)=>33+i));
});
