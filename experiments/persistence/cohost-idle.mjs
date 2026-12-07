// Only call while the ordinary playback owner is idle and continuous mode is on.
// Never enqueue or complete a real audience interaction from this path.
export async function maybeSpeakAnnouncement({sessionId,config,journal,ledger,speak,signal,now=()=>Date.now(),visible=()=>true,stillApproved=()=>true,context=null}){
 if(signal.aborted)return {kind:'cancelled'};
 const counts=await ledger.counts(sessionId);
 if(signal.aborted)return {kind:'cancelled'};
 const result=await journal.tickSchedule(sessionId,config,{now:now(),busy:counts.pending>0||counts.speaking>0,paused:!visible()||!stillApproved(),context});
 if(result.kind!=='reserved')return result;
 const a=result.announcement;let outcome='cancelled';
 try{
  const latest=await ledger.counts(sessionId),template=config.templates.find(t=>t.id===a.templateId),at=now();
  if(!signal.aborted&&visible()&&stillApproved()&&latest.pending===0&&latest.speaking===0&&template&&template.enabled&&(template.starts===null||at>=template.starts)&&(template.ends===null||at<template.ends)){
   await speak(a,{signal});outcome=signal.aborted?'cancelled':'completed-callback';
  }
 }catch{outcome=signal.aborted?'cancelled':'failed';}
 if(!await journal.settleScheduled(sessionId,a.id,outcome))throw Error('Optional announcement receipt conflict');
 return {kind:outcome};
}
