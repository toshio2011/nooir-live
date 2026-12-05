import {createServer} from 'node:http';
import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
// Local-only transport experiment. No platform connector, public server,
// credentials, or durable gateway storage. One synthetic stream per instance.
export async function startFixtureRelay({capacity=128,streamId='fixture-'+randomUUID(),browserOrigin=null,spool=null}={}){
 if(spool){if(typeof spool.streamId!=='string'||!['publish','read','acknowledge'].every(key=>typeof spool[key]==='function'))throw new TypeError('Invalid fixture spool');streamId=spool.streamId;}
 if(browserOrigin!==null){const u=new URL(browserOrigin);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.origin!==browserOrigin)throw new TypeError('Exact loopback browser origin required');}
 if(!Number.isSafeInteger(capacity)||capacity<1||capacity>10000)throw new TypeError('Invalid capacity');
 const token=randomBytes(32).toString('hex'),frames=[];
 let highest=0,acknowledged=0,offered=0;
 function publish(raw){
  if(spool)return spool.publish(raw);
  if(raw?.platform!=='simulator')throw new TypeError('Synthetic events only');
  if(frames.length>=capacity)return {accepted:false,reason:'backpressure'};
  const copy=structuredClone(raw);
  const bytes=Buffer.byteLength(JSON.stringify(copy));
  if(bytes>16000)return {accepted:false,reason:'frame-too-large'};
  if(highest>=Number.MAX_SAFE_INTEGER-1)throw new RangeError('Sequence exhausted');
  const frame={streamId,sequence:++highest,raw:copy};frames.push(frame);
  return {accepted:true,sequence:frame.sequence};
 }
 function send(res,status,value){
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(value));
 }
 function auth(req){
  const supplied=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+token);
  return supplied.length===expected.length&&timingSafeEqual(supplied,expected);
 }
 const server=createServer((req,res)=>{
  const origin=req.headers.origin;
  if(origin!==undefined){
   if(!browserOrigin||origin!==browserOrigin){send(res,403,{error:'origin-rejected'});return;}
   res.setHeader('Access-Control-Allow-Origin',browserOrigin);
   res.setHeader('Vary','Origin');
   if(req.method==='OPTIONS'){
    if(!['GET','POST'].includes(req.headers['access-control-request-method'])||String(req.headers['access-control-request-headers']||'').toLowerCase()!=='authorization'){send(res,403,{error:'preflight-rejected'});return;}
    res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Authorization','Cache-Control':'no-store'});res.end();return;
   }
  }
  if(!auth(req)){send(res,401,{error:'unauthorized'});return;}
  const url=new URL(req.url,'http://127.0.0.1');
  const integer=name=>{const value=url.searchParams.get(name);return value!==null&&/^\d+$/.test(value)?Number(value):NaN;};
  if(req.method==='GET'&&url.pathname==='/frames'){
   const after=integer('after');
   if(spool){try{const {status,...body}=spool.read(after);send(res,status,body);}catch{send(res,503,{error:'spool-unavailable'});}return;}
   if(!Number.isSafeInteger(after)||after<0||after>highest||after>offered){send(res,400,{error:'invalid-cursor'});return;}
   if(after<acknowledged){send(res,409,{error:'replay-unavailable',acknowledged,highest});return;}
   const result=frames.filter(f=>f.sequence>after).slice(0,32);
   if(result.length)offered=Math.max(offered,result.at(-1).sequence);
   send(res,200,{streamId,frames:result,highest,acknowledged});return;
  }
  if(req.method==='POST'&&url.pathname==='/ack'){
   const through=integer('through');
   if(spool){try{const {status,...body}=spool.acknowledge(through);send(res,status,body);}catch{send(res,503,{error:'spool-unavailable'});}return;}
   if(!Number.isSafeInteger(through)||through<0||through>offered){send(res,400,{error:'invalid-ack'});return;}
   if(through>acknowledged){acknowledged=through;while(frames.length&&frames[0].sequence<=through)frames.shift();}
   send(res,200,{acknowledged});return;
  }
  send(res,404,{error:'not-found'});
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+server.address().port;
 return {base,token,streamId,publish,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}

export {pullFixture} from './fixture-client.mjs';
