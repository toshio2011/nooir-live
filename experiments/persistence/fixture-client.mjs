// Only acknowledge a contiguous frame once browser receipt has committed.
// Caller persists its ledger and supplies the stable stream epoch. No retries
// or upstream claims; a failed request is visible and can be retried explicitly.
export async function pullFixture({relay,ledger,receiveFrame,streamStatus,streamId=relay.streamId,signal}){
 // Deliberately loopback-only. Production transport needs a separate trust contract.
 const endpoint=new URL(relay.base);
 if(endpoint.protocol!=='http:'||endpoint.hostname!=='127.0.0.1'||endpoint.username||endpoint.password||endpoint.pathname!=='/'||endpoint.search||endpoint.hash)throw new TypeError('Loopback relay required');
 if(typeof relay.token!=='string'||!/^[a-f0-9]{64}$/.test(relay.token))throw new TypeError('Invalid fixture capability');
 const headers={Authorization:'Bearer '+relay.token};
 // Keep network errors distinct from storage errors; only the former are retryable.
 const request=async(path,method='GET')=>{
  try{return await fetch(endpoint.origin+path,{method,headers,signal,cache:'no-store',redirect:'error',credentials:'omit'});}
  catch(error){if(signal?.aborted)throw error;return null;}
 };
 return pullOrderedReceipt({ledger,receiveFrame,streamStatus,streamId,signal,request});
}
// Shared ordered-receipt contract. The caller owns the endpoint trust policy.
export async function pullOrderedReceipt({ledger,receiveFrame,streamStatus,streamId,signal,request,decode=response=>response.json(),validateFrame=()=>true}){
 const cursor=(await streamStatus(ledger,streamId)).committed;
 const response=await request('/frames?after='+cursor);
 if(!response)return {kind:'network-error'};
 if(!response.ok)return {kind:'transport-error',status:response.status};
 let body;
 try{body=await decode(response);}catch(error){if(signal?.aborted)throw error;return {kind:'invalid-batch'};}
 if(!body||typeof body!=='object')return {kind:'invalid-batch'};
 if(body.streamId!==streamId)return {kind:'invalid-epoch'};
 if(!Array.isArray(body.frames)||body.frames.length>32||!Number.isSafeInteger(body.highest)||!Number.isSafeInteger(body.acknowledged)||body.acknowledged<0||body.acknowledged>cursor||body.highest<cursor||body.highest<body.acknowledged)return {kind:'invalid-batch'};
 if(body.frames.length===0&&body.highest>cursor)return {kind:'gap',committed:cursor};
 let committed=cursor;
 for(const frame of body.frames){
  if(signal?.aborted)throw signal.reason;
  if(!frame||frame.streamId!==streamId||frame.sequence!==committed+1||frame.sequence>body.highest)return {kind:'gap',committed};
  if(!validateFrame(frame))return {kind:'invalid-frame',committed};
  const result=await receiveFrame(ledger,frame);
  if(!result.acknowledge||result.committed!==frame.sequence)return {kind:'receipt-blocked',committed};
  committed=result.committed;
 }
 // Re-send the cursor ACK even if the preceding ACK response was lost.
 if(committed>body.acknowledged){
  if(signal?.aborted)throw signal.reason;
  const ack=await request('/ack?through='+committed,'POST');
  if(!ack)return {kind:'network-error',committed};
  if(!ack.ok)return {kind:'ack-error',status:ack.status,committed};
  let receipt;
  try{receipt=await decode(ack);}catch(error){if(signal?.aborted)throw error;return {kind:'invalid-ack',committed};}
  if(receipt?.acknowledged!==committed)return {kind:'invalid-ack',committed};
 }
 return {kind:'received',committed,count:body.frames.length};
}
