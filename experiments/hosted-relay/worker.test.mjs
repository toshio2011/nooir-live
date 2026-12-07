import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as sleep} from 'node:timers/promises';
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
 return new Miniflare({cf:false,modules:true,scriptPath:fileURLToPath(new URL('./worker.mjs',import.meta.url)),compatibilityDate:'2026-07-30',bindings:b,durableObjects:{RELAY:{className:'SyntheticRelay',useSQLite:true}},...(persist?{durableObjectsPersist:persist}:{})});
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

test('workerd: durable admission-rate ceiling retains idempotent retry and rejects session-window changes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'nooir-rate-'));let mf;
 const now=Date.now(),b=bindings({PILOT_STARTS:String(now-1000),PILOT_EXPIRES:String(now+180000)});
 t.after(async()=>{if(mf)await mf.dispose();await rm(dir,{recursive:true,force:true});});
 mf=start(b,dir);
 for(let i=1;i<=180;i++){
  assert.equal((await admit(mf,b,'rate-'+i)).status,200);
  if(i%30===0){const page=await (await call(mf,b,'/frames?after='+(i-30))).json();assert.equal(page.frames.length,30);assert.equal((await ack(mf,b,i)).status,200);}
 }
 const r=await admit(mf,b,'rate-overflow');assert.equal(r.status,429);assert.equal((await r.json()).error,'admission-rate-limit');
 assert.ok(Number(r.headers.get('Retry-After'))>=1);
 assert.equal((await (await admit(mf,b,'rate-1')).json()).duplicate,true);
 await mf.dispose();mf=null;
 mf=start({...b,PILOT_EXPIRES:String(now+200000)},dir);
 const changed=await call(mf,b,'/frames?after=180');assert.equal(changed.status,409);assert.equal((await changed.json()).error,'session-policy-conflict');
 await mf.dispose();mf=null;
 mf=start(b,dir);
 assert.equal((await admit(mf,b,'rate-overflow')).status,429);
 assert.equal((await call(mf,b,'/revoke',{role:'producer',method:'POST'})).status,200);
});
async function sqliteFiles(dir){
 const entries=await readdir(dir,{withFileTypes:true});
 const out=[];
 for(const e of entries){const path=join(dir,e.name);if(e.isDirectory())out.push(...await sqliteFiles(path));else if(e.name.endsWith('.sqlite'))out.push(path);}
 return out;
}
async function readExpiryState(dir){
 for(const path of await sqliteFiles(dir)){
  let db;
  try{
   db=new DatabaseSync(path,{readOnly:true});
   const table=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='relay_state'").get();
   if(table)return {revoked:db.prepare('SELECT revoked FROM relay_state WHERE id=1').get().revoked,frames:db.prepare('SELECT COUNT(*) AS n FROM relay_frames').get().n,admissions:db.prepare('SELECT COUNT(*) AS n FROM relay_admissions').get().n};
  }catch{/* local runtime may be initializing the file */}finally{db?.close();}
 }
 return null;
}
test('workerd: scheduled expiry removes pending fixture data without another HTTP request', {timeout:30000},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'nooir-expiry-')),now=Date.now(),expires=now+7000;
 const b=bindings({PILOT_STARTS:String(now-1000),PILOT_EXPIRES:String(expires)}),mf=start(b,dir);
 t.after(async()=>{await mf.dispose();await rm(dir,{recursive:true,force:true});});
 assert.equal((await admit(mf,b,'expire-pending')).status,200);
 assert.deepEqual(await readExpiryState(dir),{revoked:0,frames:1,admissions:1});
 let state;
 // Observe the pinned local runtime database read-only; do not trigger cleanup via a request.
 for(let i=0;i<80;i++){state=await readExpiryState(dir);if(state?.revoked===1)break;await sleep(200);}
 assert.deepEqual(state,{revoked:1,frames:0,admissions:0});
 assert.equal((await call(mf,b,'/frames?after=0')).status,410);
});

test('workerd: authenticated consumer handshake returns stable synthetic epoch and no credentials',async t=>{
 const {mf,b}=await fixture(t);
 const pre=await call(mf,b,'/session',{method:'OPTIONS',headers:{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}});
 assert.equal(pre.status,204);
 assert.equal((await call(mf,b,'/session',{role:'bad'})).status,401);
 assert.equal((await call(mf,b,'/session',{role:'producer'})).status,403);
 const res=await call(mf,b,'/session');assert.equal(res.status,200);
 const d=await res.json();assert.deepEqual(Object.keys(d).sort(),['expires','kind','schema','streamId']);
 assert.equal(d.kind,'synthetic-pilot');assert.equal(d.expires,Number(b.PILOT_EXPIRES));
 const a=await (await admit(mf,b,'handshake-1')).json();assert.equal(a.streamId,d.streamId);
 assert.deepEqual(await (await call(mf,b,'/session')).json(),d);
 await call(mf,b,'/revoke',{role:'producer',method:'POST'});
 assert.equal((await call(mf,b,'/session')).status,410);
});


// Target-runtime transport experiment only. No external provider, credentials,
// platform endpoints, or production route; the upstream is a loopback fixture.
test('workerd: outbound WebSocket loopback, explicit close and reconnect', {timeout:30000}, async t => {
 const {WebSocketServer}=await import('ws'); // already in the reviewed test lockfile
 const {once}=await import('node:events');
 const upstream=new WebSocketServer({host:'127.0.0.1',port:0});
 t.after(async()=>{for(const socket of upstream.clients)socket.terminate();await new Promise(resolve=>upstream.close(resolve));});
 await once(upstream,'listening');
 const address=upstream.address();
 let connections=0;
 upstream.on('connection',socket=>{
  const connection=++connections;
  socket.on('error',()=>{});
  socket.once('message',data=>{
   if(String(data)!=='fixture-start'){socket.close(1008,'unexpected fixture request');return;}
   socket.send(JSON.stringify({id:'synthetic-'+connection,type:'comment',text:'fixture only'}));
   socket.close(connection===1?1011:1000,connection===1?'fixture interruption':'fixture complete');
  });
 });
 const mf=new Miniflare({
  cf:false,modules:true,compatibilityDate:'2026-07-30',
  bindings:{FIXTURE_URL:'http://127.0.0.1:'+address.port+'/fixture'},
  script:`
   async function receive(url){
    const response=await fetch(url,{headers:{Upgrade:'websocket'}});
    const socket=response.webSocket;
    if(response.status!==101||!socket)throw new Error('upgrade rejected');
    return new Promise((resolve,reject)=>{
     const messages=[];
     const timeout=setTimeout(()=>{try{socket.close(1000,'fixture timeout');}catch{}reject(new Error('fixture timeout'));},5000);
     socket.addEventListener('message',event=>{
      try{messages.push(JSON.parse(event.data));}catch(error){clearTimeout(timeout);try{socket.close(1003,'invalid fixture');}catch{}reject(error);}
     });
     socket.addEventListener('close',event=>{clearTimeout(timeout);resolve({messages,code:event.code});});
     socket.addEventListener('error',()=>{clearTimeout(timeout);reject(new Error('fixture socket error'));});
     socket.accept();
     socket.send('fixture-start');
    });
   }
   export default {async fetch(request,env){
    // Fixed test binding: request input cannot select a destination.
    const first=await receive(env.FIXTURE_URL);
    if(first.code!==1011)return Response.json({first,error:'unexpected close'},{status:502});
    const second=await receive(env.FIXTURE_URL);
    return Response.json({first,second,gapPossible:true});
   }};
  `
 });
 t.after(()=>mf.dispose());
 const response=await mf.dispatchFetch('http://relay.example.test/probe');
 assert.equal(response.status,200);
 const result=await response.json();
 assert.deepEqual(result,{
  first:{messages:[{id:'synthetic-1',type:'comment',text:'fixture only'}],code:1011},
  second:{messages:[{id:'synthetic-2',type:'comment',text:'fixture only'}],code:1000},
  gapPossible:true
 });
 assert.equal(connections,2);
});
