import {planCohostSpeech} from './cohost-speech-plan.mjs';
// Essential comment must already be durably completed. Optional reply failure
// cannot undo it. A committed reservation is never automatically replayed.
export async function speakApprovedAnswer(row,{faq,journal,ledger,speak,signal,now=()=>Date.now(),cooldownMs=120000,maxBacklog=5}){
 if(signal.aborted)return {kind:'cancelled'};
 const plan=planCohostSpeech(row,{faq,mode:'automatic',now:now()});
 if(plan.kind!=='answer')return {kind:'read',reason:plan.reason};
 const counts=await ledger.counts(row.sessionId);
 if(signal.aborted)return {kind:'cancelled'};
 const decision=await journal.reserve({sessionId:row.sessionId,seq:row.seq,faqId:plan.faqId,now:now(),cooldownMs,busy:counts.pending>maxBacklog||counts.speaking>0});
 if(decision.kind!=='reserved')return decision;
 let outcome='cancelled';
 if(!signal.aborted){
  // Recheck expiry just before optional speech. Do not substitute changed answers.
  const current=planCohostSpeech(row,{faq,mode:'automatic',now:now()});
  if(current.kind==='answer'&&current.faqId===plan.faqId&&current.utterances[1].text===plan.utterances[1].text){
   try{await speak(plan.utterances[1],{signal});outcome=signal.aborted?'cancelled':'completed-callback';}
   catch{outcome=signal.aborted?'cancelled':'failed';}
  }
 }
 if(!await journal.settle(row.sessionId,row.seq,outcome))throw Error('Optional answer receipt conflict');
 return {kind:outcome};
}
