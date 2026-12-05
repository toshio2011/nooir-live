// Synthetic-only hosted relay prototype; deliberately no deployment config.
// Sessions are provisioned by a trusted test binding, not public registration.
import {DurableObject} from 'cloudflare:workers';
const JSON_HEADERS={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const sessionPattern=/^[a-z0-9-]{1,64}$/;
const tokenPattern=/^[a-f0-9]{64}$/;
const MAX_ADMISSIONS=3600,MAX_PENDING=128,MAX_PER_MINUTE=180;
const json=(status,data,headers={})=>Response.json(data,{status,headers:{...JSON_HEADERS,...headers}});
const integer=(url,key)=>{const s=url.searchParams.get(key);return s!==null&&/^\d+$/.test(s)?Number(s):NaN;};
async function equalToken(actual,expected){
 if(typeof actual!=='string'||!tokenPattern.test(actual)||typeof expected!=='string'||!tokenPattern.test(expected))return false;
 const bytes=new TextEncoder();
 const a=await crypto.subtle.digest('SHA-256',bytes.encode(actual)),b=await crypto.subtle.digest('SHA-256',bytes.encode(expected));
 const x=new Uint8Array(a),y=new Uint8Array(b);let diff=0;
 for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
 return diff===0;
}
function config(env){
 // One deliberately bounded synthetic session. No arbitrary account routing.
 const c={id:env.PILOT_SESSION,producer:env.PILOT_PRODUCER,consumer:env.PILOT_CONSUMER,origin:env.PILOT_ORIGIN,starts:Number(env.PILOT_STARTS),expires:Number(env.PILOT_EXPIRES)};
 if(!sessionPattern.test(c.id||'')||!tokenPattern.test(c.producer||'')||!tokenPattern.test(c.consumer||'')||c.producer===c.consumer||!Number.isSafeInteger(c.starts)||!Number.isSafeInteger(c.expires)||c.starts<=0||c.expires<=c.starts||c.expires-c.starts>14400000)return null;
 try{const u=new URL(c.origin);if(u.protocol!=='https:'||u.origin!==c.origin)return null;}catch{return null;}
 return c;
}
function authHeader(req){const value=req.headers.get('Authorization')||'';return value.startsWith('Bearer ')?value.slice(7):'';}
function cors(c){return {'Access-Control-Allow-Origin':c.origin,'Vary':'Origin'};}
export default {
 async fetch(req,env){
  const c=config(env);if(!c)return json(503,{error:'pilot-unconfigured'});
  const u=new URL(req.url),origin=req.headers.get('Origin');
  if(!['/admit','/session','/frames','/ack','/revoke'].includes(u.pathname))return json(404,{error:'not-found'});
  if(u.pathname!=='/revoke'&&(Date.now()<c.starts||Date.now()>=c.expires))return json(410,{error:'pilot-outside-window'});
  const producer=['/admit','/revoke'].includes(u.pathname);
  if(producer&&origin!==null||!producer&&origin!==c.origin)return json(403,{error:'origin-rejected'});
  const headers=producer?{}:cors(c);
  if(req.method==='OPTIONS'&&!producer){
   if(req.headers.get('Access-Control-Request-Method')!==(['/session','/frames'].includes(u.pathname)?'GET':'POST')||req.headers.get('Access-Control-Request-Headers')?.toLowerCase()!=='authorization')return json(403,{error:'preflight-rejected'},headers);
   return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Authorization','Cache-Control':'no-store'}});
  }
  const allowedMethod=['/session','/frames'].includes(u.pathname)?'GET':'POST';
  if(req.method!==allowedMethod)return json(405,{error:'method-not-allowed'},headers);
  if(!await equalToken(authHeader(req),producer?c.producer:c.consumer))return json(401,{error:'unauthorized'},headers);
  try{
   const stub=env.RELAY.get(env.RELAY.idFromName(c.id));
   const response=await stub.fetch(req);
   const out=new Headers(response.headers);for(const [k,v] of Object.entries(headers))out.set(k,v);
   return new Response(response.body,{status:response.status,headers:out});
  }catch{return json(503,{error:'storage-unavailable'},headers);}
 }
};
export class SyntheticRelay extends DurableObject {
 constructor(ctx,env){
  super(ctx,env);this.storage=ctx.storage;this.sql=ctx.storage.sql;this.env=env;
  this.sql.exec('CREATE TABLE IF NOT EXISTS relay_state (id INTEGER PRIMARY KEY CHECK(id=1), epoch TEXT NOT NULL, highest INTEGER NOT NULL, offered INTEGER NOT NULL, acked INTEGER NOT NULL, revoked INTEGER NOT NULL) STRICT');
  this.sql.exec('CREATE TABLE IF NOT EXISTS relay_frames (seq INTEGER PRIMARY KEY, raw TEXT NOT NULL) STRICT');
  this.sql.exec('CREATE TABLE IF NOT EXISTS relay_admissions (delivery_id TEXT PRIMARY KEY, kind TEXT NOT NULL, seq INTEGER NOT NULL) STRICT');
  this.sql.exec('INSERT OR IGNORE INTO relay_state VALUES (1, ?, 0, 0, 0, 0)','hosted-'+crypto.randomUUID());
  this.sql.exec('CREATE TABLE IF NOT EXISTS relay_policy (id INTEGER PRIMARY KEY CHECK(id=1), starts INTEGER NOT NULL, expires INTEGER NOT NULL, rate_window INTEGER NOT NULL, rate_count INTEGER NOT NULL) STRICT');
 }
 state(){return this.sql.exec('SELECT * FROM relay_state WHERE id=1').one();}
 policy(){return this.sql.exec('SELECT * FROM relay_policy WHERE id=1').toArray()[0];}
 revokeData(){
  this.storage.transactionSync(()=>{
   if(this.state().revoked)return;
   this.sql.exec('DELETE FROM relay_frames');this.sql.exec('DELETE FROM relay_admissions');this.sql.exec('UPDATE relay_state SET revoked=1,acked=highest,offered=highest WHERE id=1');
  });
 }
 async alarm(){
  const p=this.policy();if(!p||this.state().revoked)return;
  if(Date.now()<p.expires){await this.storage.setAlarm(p.expires);return;}
  this.revokeData();
 }
 async bindPolicy(c){
  const p=this.storage.transactionSync(()=>{
   this.sql.exec('INSERT OR IGNORE INTO relay_policy VALUES (1,?,?, -1,0)',c.starts,c.expires);
   return this.policy();
  });
  if(p.starts!==c.starts||p.expires!==c.expires)return false;
  if(!this.state().revoked&&await this.storage.getAlarm()!==p.expires)await this.storage.setAlarm(p.expires);
  return true;
 }
 async fetch(req){
  const c=config(this.env);if(!c)return json(503,{error:'pilot-unconfigured'});
  const u=new URL(req.url);
  if(u.pathname!=='/revoke'&&(Date.now()<c.starts||Date.now()>=c.expires))return json(410,{error:'pilot-outside-window'});
  // Repeat authorization at the object boundary. No public access to object stubs.
  const producer=['/admit','/revoke'].includes(u.pathname);
  if(!await equalToken(authHeader(req),producer?c.producer:c.consumer))return json(401,{error:'unauthorized'});
  // Revocation remains possible even if configuration has changed or expired.
  if(u.pathname==='/revoke'&&req.method==='POST'){
   this.revokeData();await this.storage.deleteAlarm();return json(200,{revoked:true});
  }
  if(!await this.bindPolicy(c))return json(409,{error:'session-policy-conflict'});
  if(u.pathname==='/admit'&&req.method==='POST'){
   // Accept only small generated fixtures, not arbitrary audience content.
   const length=Number(req.headers.get('Content-Length'));
   if(length>256)return json(413,{error:'body-too-large'});
   // Bound streaming input too, even if Content-Length is absent or false.
   if(!req.body)return json(400,{error:'invalid-fixture'});
   const reader=req.body.getReader();let size=0;const chunks=[];
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256){await reader.cancel();return json(413,{error:'body-too-large'});}chunks.push(value);}}finally{reader.releaseLock();}
   let input;try{const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}input=JSON.parse(new TextDecoder().decode(bytes));}catch{return json(400,{error:'invalid-fixture'});}
   if(!input||!['comment','gift','follow'].includes(input.type)||typeof input.id!=='string'||!/^[a-z0-9-]{1,40}$/.test(input.id)||Object.keys(input).sort().join(',')!=='id,type')return json(400,{error:'invalid-fixture'});
   return this.storage.transactionSync(()=>{
    const s=this.state();
    if(s.revoked)return json(410,{error:'revoked'});
    if(Date.now()>=c.expires)return json(410,{error:'pilot-expired'});
    const prior=this.sql.exec('SELECT kind,seq FROM relay_admissions WHERE delivery_id=?',input.id).toArray()[0];
    if(prior)return prior.kind===input.type?json(200,{accepted:true,duplicate:true,streamId:s.epoch,sequence:prior.seq}):json(409,{error:'delivery-conflict'});
    if(s.highest>=MAX_ADMISSIONS)return json(429,{error:'admission-budget-exhausted'});
    if(s.highest-s.acked>=MAX_PENDING)return json(409,{error:'backpressure'});
    const p=this.policy(),window=Math.floor((Date.now()-p.starts)/60000);
    const count=p.rate_window===window?p.rate_count:0;
    if(count>=MAX_PER_MINUTE)return json(429,{error:'admission-rate-limit'},{'Retry-After':String(Math.max(1,Math.ceil((p.starts+(window+1)*60000-Date.now())/1000)))});
    const seq=s.highest+1;
    const raw={platform:'simulator',sessionId:s.epoch,deliveryId:input.id,type:input.type,actor:'Fixture',lang:'ms-MY'};
    if(input.type==='comment')raw.text='Hai, synthetic sample '+seq;
    if(input.type==='gift')Object.assign(raw,{giftName:'ros',quantity:1});
    this.sql.exec('INSERT INTO relay_frames VALUES (?,?)',seq,JSON.stringify(raw));
    this.sql.exec('INSERT INTO relay_admissions VALUES (?,?,?)',input.id,input.type,seq);
    this.sql.exec('UPDATE relay_state SET highest=? WHERE id=1',seq);
    this.sql.exec('UPDATE relay_policy SET rate_window=?,rate_count=? WHERE id=1',window,count+1);
    return json(200,{accepted:true,streamId:s.epoch,sequence:seq});
   });
  }
  return this.storage.transactionSync(()=>{
   const s=this.state();if(s.revoked)return u.pathname==='/revoke'&&req.method==='POST'?json(200,{revoked:true}):json(410,{error:'revoked'});
   if(u.pathname!=='/revoke'&&(Date.now()<c.starts||Date.now()>=c.expires))return json(410,{error:'pilot-outside-window'});
   if(u.pathname==='/session'&&req.method==='GET')return json(200,{schema:1,kind:'synthetic-pilot',streamId:s.epoch,expires:this.policy().expires});
   if(u.pathname==='/frames'&&req.method==='GET'){
    const after=integer(u,'after');
    if(!Number.isSafeInteger(after)||after<0||after>s.highest||after>s.offered)return json(400,{error:'invalid-cursor'});
    if(after<s.acked)return json(409,{error:'replay-unavailable',acknowledged:s.acked,highest:s.highest});
    const frames=this.sql.exec('SELECT seq,raw FROM relay_frames WHERE seq>? ORDER BY seq LIMIT 32',after).toArray().map(r=>({streamId:s.epoch,sequence:r.seq,raw:JSON.parse(r.raw)}));
    if(frames.length&&frames.at(-1).sequence>s.offered)this.sql.exec('UPDATE relay_state SET offered=? WHERE id=1',frames.at(-1).sequence);
    return json(200,{streamId:s.epoch,frames,highest:s.highest,acknowledged:s.acked});
   }
   if(u.pathname==='/ack'&&req.method==='POST'){
    const through=integer(u,'through');if(!Number.isSafeInteger(through)||through<0||through>s.offered)return json(400,{error:'invalid-ack'});
    if(through>s.acked){this.sql.exec('DELETE FROM relay_frames WHERE seq<=?',through);this.sql.exec('UPDATE relay_state SET acked=? WHERE id=1',through);}
    return json(200,{acknowledged:Math.max(s.acked,through)});
   }
   return json(404,{error:'not-found'});
  });
 }
}
