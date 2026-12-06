// Synthetic connector contract, NOT a TikTok wire protocol.
// Only final gift streak messages become announcements; intermediate updates
// are returned explicitly as deferred and must be accounted for by the adapter.
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const positive=v=>Number.isSafeInteger(v)&&v>0;
const key=(...parts)=>JSON.stringify(parts);
export function normalizeEvent(raw){
 if(!raw||!['simulator','tiktok','youtube','twitch','kick'].includes(raw.platform)||
    !nonempty(raw.sessionId)||!nonempty(raw.deliveryId)||!nonempty(raw.type))
  return {kind:'invalid',reason:'missing-or-invalid-identity'};
 const sessionId=key(raw.platform,raw.sessionId);
 const deliveryId=raw.deliveryId;
 const lang=raw.lang==='ms-MY'?'ms-MY':'en-US';
 const result=(kind,reason)=>({kind,reason,sessionId,deliveryId});
 if(!['comment','follow','gift'].includes(raw.type))return result('unsupported','event-type-not-enabled');
 if(!nonempty(raw.actor))return result('invalid','missing-actor');
 let eventId=key('delivery',deliveryId),text;
 if(raw.type==='comment'){
  if(!nonempty(raw.text))return result('invalid','missing-comment');
  text=raw.actor+': '+raw.text;
 }else if(raw.type==='follow'){
  text=lang==='ms-MY'?raw.actor+' mula mengikuti.':raw.actor+' started following.';
 }else{
  if(!nonempty(raw.giftName)||!positive(raw.quantity))return result('invalid','invalid-gift');
  if(raw.streakId!==undefined){
   if(!nonempty(raw.streakId)||!['update','final'].includes(raw.streakState))
    return result('invalid','invalid-streak');
   if(raw.streakState==='update')return result('deferred','awaiting-streak-final');
   eventId=key('streak',raw.streakId);
  }else if(raw.streakState!==undefined)return result('invalid','missing-streak-identity');
  text=lang==='ms-MY'?raw.actor+' menghantar '+raw.quantity+' '+raw.giftName+'.':raw.actor+' sent '+raw.quantity+' '+raw.giftName+'.';
 }
 return {kind:'announcement',deliveryId,event:{sessionId,eventId,text,lang}};
}
// Additive metadata kept OUTSIDE the legacy canonical delivery fingerprint.
 // The rendered comment already contains the original question; store its
 // UTF-16 boundary rather than another copy. Never infer a boundary for old rows.
export function commentMetadata(raw,normalized){
 if(normalized.kind!=='announcement'||raw.type!=='comment')return {};
 const commentOffset=raw.actor.length+2;
 return {commentOffset};
}
// Storage failure is surfaced to caller. Only a successful ledger commit
// permits an accepted result; never acknowledge a network delivery here.
export async function ingestEvent(ledger,raw){
 const normalized=normalizeEvent(raw);
 if(normalized.kind!=='announcement')return normalized;
 const stored=await ledger.receive({...normalized.event,...commentMetadata(raw,normalized)});
 return {...normalized,kind:stored.duplicate?'duplicate':'stored',seq:stored.seq};
}
