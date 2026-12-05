import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {startFixtureRelay} from './fixture-relay.mjs';
import {openFixtureSpool} from './fixture-spool.mjs';
// Local developer harness only: never included in the public Pages package.
// All content is synthetic, no account access, no external network calls.
const files=new Map([
 ['/','relay-harness.html'],['/relay-harness.html','relay-harness.html'],
 ...['relay-harness.mjs','fixture-client.mjs','relay-poller.mjs','ledger.mjs','playback.mjs','normalize.mjs','delivery.mjs','replay.mjs','feedback.mjs'].map(x=>['/'+x,x]),
 ['/node_modules/dexie/dist/dexie.mjs','node_modules/dexie/dist/dexie.mjs']
]);
export async function startHarness({port=0,spoolPath=null}={}){
 let relay,origin,sequence=0,sessionId;
 const spool=spoolPath===null?null:openFixtureSpool(spoolPath);
 const server=createServer(async(req,res)=>{
  const respond=(status,body,type='application/json')=>{
   res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' "+(relay?.base||"")+"; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});res.end(body);
  };
  if(!origin||req.headers.host!==new URL(origin).host||(req.headers.origin&&req.headers.origin!==origin)){respond(403,'{"error":"origin-rejected"}');return;}
  const path=new URL(req.url,origin).pathname;
  if(req.method==='GET'&&path==='/fixture-config'){
   if(!relay){respond(503,'{"error":"not-ready"}');return;}
   respond(200,JSON.stringify({base:relay.base,token:relay.token,streamId:relay.streamId,sessionId,durable:!!spool}));return;
  }
  if(req.method==='POST'&&path==='/generate'){
   if(!relay||req.headers.authorization!=='Bearer '+relay.token){respond(401,'{"error":"unauthorized"}');return;}
   const next=sequence+1;
   const slot=(next-1)%3;
   const raw={platform:'simulator',sessionId,deliveryId:'h'+next,type:'comment',actor:'Aina',text:'Hai, sample '+next,lang:'ms-MY'};
   if(slot===1)Object.assign(raw,{type:'gift',actor:'Mira',giftName:'ros',quantity:5});
   if(slot===2)Object.assign(raw,{type:'follow',actor:'Farah',lang:'en-US'});
   try{
    const result=relay.publish(raw);
    if(result.accepted)sequence=next;
    respond(result.accepted?200:409,JSON.stringify(result));
   }catch{respond(503,'{"error":"spool-unavailable"}');}return;
  }
  const file=req.method==='GET'&&files.get(path);
  if(!file){respond(404,'{"error":"not-found"}');return;}
  try{respond(200,await readFile(new URL(file,import.meta.url)),file.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');}
  catch{respond(500,'{"error":"asset-unavailable"}');}
 });
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});}
 catch(error){spool?.close();throw error;}
 origin='http://127.0.0.1:'+server.address().port;
 try{relay=await startFixtureRelay({capacity:128,browserOrigin:origin,spool});sessionId=relay.streamId;if(spool)sequence=spool.checkpoint().highest;}
 catch(error){if(relay)await relay.close();await new Promise(r=>server.close(r));spool?.close();throw error;}
 return {origin,close:async()=>{await relay.close();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});spool?.close();}};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const args=process.argv.slice(2);
 if(args.length&&!(args.length===2&&args[0]==='--spool'&&args[1]))throw Error('Usage: node relay-harness-server.mjs [--spool /path/to/synthetic.sqlite]');
 const app=await startHarness({port:8765,spoolPath:args[1]||null});
 console.log('Synthetic Nooir Live relay harness: '+app.origin);
 const stop=async()=>{await app.close();process.exit(0);};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
