// Only acknowledge a contiguous frame once browser receipt has committed.
// Caller persists its ledger and supplies the stable stream epoch. No retries
// or upstream claims; a failed request is visible and can be retried explicitly.
export async function pullFixture({relay,ledger,receiveFrame,streamStatus,streamId=relay.streamId,signal}){
 // Deliberately loopback-only. Production transport needs a separate trust contract.
 const endpoint=new URL(relay.base);
 if(endpoint.protocol!=='http:'||endpoint.hostname!=='127.0.0.1'||endpoint.username||endpoint.password||endpoint.pathname!=='/'||endpoint.search||endpoint.hash)throw new TypeError('Loopback relay required');
 if(typeof relay.token!=='string'||!/^[a-f0-9]{64}$/.test(relay.token))throw new TypeError('Invalid fixture capability');
 const headers={Authorization:'Bearer '+relay.token};
 const cursor=(await streamStatus(ledger,streamId)).committed;
 const response=await fetch(relay.base+'/frames?after='+cursor,{headers,signal,cache:'no-store',redirect:'error',credentials:'omit'});
 if(!response.ok)return {kind:'transport-error',status:response.status};
 const body=await response.json();
 if(body.streamId!==streamId)return {kind:'invalid-epoch'};
 if(!Array.isArray(body.frames)||body.frames.length>32||!Number.isSafeInteger(body.highest)||!Number.isSafeInteger(body.acknowledged)||body.acknowledged<0||body.acknowledged>cursor||body.highest<cursor||body.highest<body.acknowledged)return {kind:'invalid-batch'};
 let committed=cursor;
 for(const frame of body.frames){
  if(!frame||frame.streamId!==streamId||frame.sequence!==committed+1||frame.sequence>body.highest)return {kind:'gap',committed};
  const result=await receiveFrame(ledger,frame);
  if(!result.acknowledge)return {kind:'receipt-blocked',committed};
  committed=result.committed;
 }
 // Re-send the cursor ACK even if the preceding ACK response was lost.
 if(committed>body.acknowledged){
  const ack=await fetch(relay.base+'/ack?through='+committed,{method:'POST',headers,signal,cache:'no-store',redirect:'error',credentials:'omit'});
  if(!ack.ok)return {kind:'ack-error',committed};
 }
 return {kind:'received',committed,count:body.frames.length};
}
