import {prepareDelivery,commitDelivery} from './delivery.mjs';

// Synthetic ordered transport contract. Sequence starts at 1 per stream epoch.
// Caller must map a permitted upstream stream to a stable streamId and replay
// missing sequences. No upstream protocol, network request or ACK is performed.
export async function receiveFrame(ledger,{streamId,sequence,raw}={}){
 if(typeof streamId!=='string'||!streamId.trim()||!Number.isSafeInteger(sequence)||sequence<1||sequence>=Number.MAX_SAFE_INTEGER)
  return {kind:'invalid-frame',acknowledge:false};
 const prepared=await prepareDelivery(raw);
 const streams=ledger.db.table('streams'),frames=ledger.db.table('frames');
 const deliveries=ledger.db.table('deliveries'),streaks=ledger.db.table('streaks'),events=ledger.db.table('events');
 return ledger.db.transaction('rw',streams,frames,deliveries,streaks,events,async()=>{
  const current=await streams.get(streamId)||{streamId,committed:0,highestSeen:0,conflicts:0,sessionId:null};
  const expected=current.committed+1;
  const response=(kind,extra={})=>({kind,acknowledge:false,committed:current.committed,expected:current.committed+1,highestSeen:current.highestSeen,...extra});
  if(prepared.invalid)return response('unrecordable-delivery');
  if(current.sessionId&&current.sessionId!==prepared.sessionId){
   current.conflicts++;await streams.put(current);return response('session-conflict');
  }
  current.sessionId=prepared.sessionId;
  current.highestSeen=Math.max(current.highestSeen,sequence);
  if(sequence<expected){
   const prior=await frames.get([streamId,sequence]);
   if(!prior||prior.digest!==prepared.digest){
    current.conflicts++;await streams.put(current);return response('sequence-conflict');
   }
   await streams.put(current);
   return response('replayed-frame',{acknowledge:true,disposition:prior.disposition});
  }
  if(sequence>expected){
   await streams.put(current);
   return response('gap',{missingFrom:expected,missingThrough:sequence-1});
  }
  const receipt=await commitDelivery(ledger,prepared);
  // Conflicting identity requires explicit intervention, not a successful ACK.
  if(!receipt.recorded||receipt.kind==='delivery-conflict'||receipt.kind==='streak-conflict'||receipt.originalKind==='streak-conflict'){
   current.conflicts++;await streams.put(current);return response('delivery-blocked',{disposition:receipt.kind});
  }
  await frames.add({streamId,sequence,digest:prepared.digest,disposition:receipt.kind});
  current.committed=sequence;
  await streams.put(current);
  return response('committed',{acknowledge:true,disposition:receipt.kind});
 });
}
export async function streamStatus(ledger,streamId){
 const row=await ledger.db.table('streams').get(streamId);
 const committed=row?.committed||0,highestSeen=row?.highestSeen||0;
 return {committed,expected:committed+1,highestSeen,needsReplay:highestSeen>committed,conflicts:row?.conflicts||0};
}
