import {normalizeEvent,commentMetadata} from './normalize.mjs';

// Experimental synthetic ingress. No network ACK or upstream gap guarantee.
// Hash canonical dispositions outside IndexedDB transaction; no raw comment text
// duplicated in receipt rows. Identifiers and hashes still require retention policy.
async function fingerprint(value){
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function prepareDelivery(raw){
 const n=normalizeEvent(raw);
 const sessionId=n.event?.sessionId||n.sessionId;
 const deliveryId=n.deliveryId;
 if(!sessionId||!deliveryId)return {invalid:{...n,recorded:false}};
 const streak=(n.kind==='deferred'||n.kind==='announcement')&&raw.type==='gift'&&typeof raw.streakId==='string'?
   {streakId:raw.streakId,quantity:raw.quantity,state:raw.streakState,actor:raw.actor,giftName:raw.giftName}:null;
 const digest=await fingerprint({normalized:n,streak});
 const identity=streak?await fingerprint([streak.actor,streak.giftName]):null;
 return {n,sessionId,deliveryId,streak,digest,identity,metadata:commentMetadata(raw,n)};
}
export async function receiveDelivery(ledger,raw){
 return commitDelivery(ledger,await prepareDelivery(raw));
}
// Prepared data must come from prepareDelivery; internal transaction helper.
export async function commitDelivery(ledger,prepared){
 if(prepared.invalid)return prepared.invalid;
 const {n,sessionId,deliveryId,streak,digest,identity,metadata}=prepared;
 const deliveries=ledger.db.table('deliveries'),streaks=ledger.db.table('streaks'),events=ledger.db.table('events');
 return ledger.db.transaction('rw',deliveries,streaks,events,async()=>{
  const key=[sessionId,deliveryId];
  const prior=await deliveries.get(key);
  if(prior){
   if(prior.digest!==digest){
    await deliveries.update(key,{conflicts:(prior.conflicts||0)+1});
    return {kind:'delivery-conflict',recorded:true,sessionId,deliveryId};
   }
   return {kind:'replayed-delivery',originalKind:prior.kind,seq:prior.seq,recorded:true,sessionId,deliveryId};
  }
  let kind=n.kind,reason=n.reason,seq;
  if(streak){
   const streakKey=[sessionId,streak.streakId],previous=await streaks.get(streakKey);
   if(previous&&previous.identity!==identity){
    kind='streak-conflict';reason='actor-or-gift-changed';
   }else if(previous?.state==='final'){
    if(streak.state==='update'&&streak.quantity<=previous.quantity){kind='late-update';reason='final-already-recorded';}
    else if(streak.state==='final'&&streak.quantity===previous.quantity){kind='duplicate';reason='same-final';seq=previous.seq;}
    else{kind='streak-conflict';reason='quantity-conflicts-with-final';}
   }else if(streak.state==='update'){
    await streaks.put({sessionId,streakId:streak.streakId,identity,state:'open',quantity:Math.max(previous?.quantity||0,streak.quantity)});
   }else if(previous&&streak.quantity<previous.quantity){
    kind='streak-conflict';reason='final-below-observed-quantity';
   }
   if(kind==='announcement'){
    const stored=await ledger.receive(n.event);
    seq=stored.seq;kind=stored.duplicate?'duplicate':'stored';
    await streaks.put({sessionId,streakId:streak.streakId,identity,state:'final',quantity:streak.quantity,seq});
   }
  }else if(kind==='announcement'){
   const stored=await ledger.receive({...n.event,...metadata});
   seq=stored.seq;kind=stored.duplicate?'duplicate':'stored';
  }
  await deliveries.add({sessionId,deliveryId,digest,kind,reason,seq,conflicts:0});
  return {kind,reason,seq,recorded:true,sessionId,deliveryId};
 });
}
export async function deliveryCounts(ledger,sessionId){
 const deliveries=ledger.db.table('deliveries'),streaks=ledger.db.table('streaks');
 return ledger.db.transaction('r',deliveries,streaks,async()=>{
  const kinds=['stored','duplicate','deferred','invalid','unsupported','late-update','streak-conflict'];
  const out={};
  for(const kind of kinds)out[kind]=await deliveries.where('[sessionId+kind]').equals([sessionId,kind]).count();
  out.total=await deliveries.where('sessionId').equals(sessionId).count();
  out.openStreaks=await streaks.where('[sessionId+state]').equals([sessionId,'open']).count();
  out.finalStreaks=await streaks.where('[sessionId+state]').equals([sessionId,'final']).count();
  return out;
 });
}
