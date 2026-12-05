// Test-only hosted consumer; no production origin, persistent token or public registration.
import {pullOrderedReceipt} from '../persistence/fixture-client.mjs';
const epoch=/^hosted-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
async function decode(response){
 const reader=response.body?.getReader();
 if(!reader)throw Error('missing body');
 const chunks=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('oversized body');}chunks.push(value);}
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export function createHostedConsumer({approvedOrigin,consumerToken,ledger,receiveFrame,streamStatus,fetcher=fetch}){
 // Origin must come from a trusted deployment/test configuration, not audience input.
 const url=new URL(approvedOrigin);
 if(url.protocol!=='https:'||url.origin!==approvedOrigin||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new TypeError('Approved HTTPS origin required');
 if(typeof consumerToken!=='string'||!/^[a-f0-9]{64}$/.test(consumerToken))throw new TypeError('Invalid consumer capability');
 let descriptor=null;
 const request=signal=>async(path,method='GET')=>{
  try{return await fetcher(url.origin+path,{method,headers:{Authorization:'Bearer '+consumerToken},signal,cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});}
  catch(error){if(signal?.aborted)throw error;return null;}
 };
 async function connect(signal){
  descriptor=null;
  const response=await request(signal)('/session');
  if(!response)return {kind:'network-error'};
  if(!response.ok)return {kind:'transport-error',status:response.status};
  let body;try{body=await decode(response);}catch(error){if(signal?.aborted)throw error;return {kind:'invalid-session'};}
  if(body?.schema!==1||body.kind!=='synthetic-pilot'||!epoch.test(body.streamId||'')||!Number.isSafeInteger(body.expires)||body.expires<=Date.now()||body.expires-Date.now()>14400000)return {kind:'invalid-session'};
  descriptor={streamId:body.streamId,sessionId:JSON.stringify(['simulator',body.streamId]),expires:body.expires};
  return {kind:'ready',...descriptor};
 }
 async function pull(signal){
  const d=descriptor;
  if(!d)return {kind:'not-connected'};
  if(Date.now()>=d.expires)return {kind:'session-expired'};
  return pullOrderedReceipt({ledger,receiveFrame,streamStatus,streamId:d.streamId,signal,request:request(signal),decode,validateFrame:f=>{
   const r=f.raw;
   return !!r&&r.platform==='simulator'&&r.sessionId===d.streamId&&r.actor==='Fixture'&&typeof r.deliveryId==='string'&&/^[a-z0-9-]{1,40}$/.test(r.deliveryId)&&r.lang==='ms-MY'&&(
    (r.type==='comment'&&r.text==='Hai, synthetic sample '+f.sequence)||(r.type==='gift'&&r.giftName==='ros'&&r.quantity===1)||r.type==='follow');
  }});
 }
 return {connect,pull,disconnect:()=>{descriptor=null;}};
}
