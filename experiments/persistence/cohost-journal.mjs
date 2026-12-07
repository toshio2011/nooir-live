import Dexie from 'dexie';
import {initialAnnouncementState,advanceAnnouncements,settleAnnouncement} from './cohost-announcements.mjs';
// Separate optional journal: no schema upgrade or mutation of the audience ledger.
// Caller holds the same exclusive audio ownership used by the main reader.
export function createCohostJournal(name){
 const db=new Dexie(name);
 db.version(1).stores({answers:'[sessionId+seq],[sessionId+state]',cooldowns:'[sessionId+faqId]'});
 db.version(2).stores({schedule:'sessionId',announcements:'[sessionId+id],[sessionId+state]'});
 const answers=db.table('answers'),cooldowns=db.table('cooldowns'),schedule=db.table('schedule'),announcements=db.table('announcements');
 async function reserve({sessionId,seq,faqId,now,cooldownMs=120000,busy=false}){
  if(typeof sessionId!=='string'||!sessionId||!Number.isSafeInteger(seq)||seq<1||typeof faqId!=='string'||!faqId||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(cooldownMs)||cooldownMs<1000||cooldownMs>3600000)throw TypeError('Invalid reservation');
  return db.transaction('rw',answers,cooldowns,async()=>{
   const key=[sessionId,seq],old=await answers.get(key);
   if(old)return {kind:'already-accounted',state:old.state};
   const prior=await cooldowns.get([sessionId,faqId]);
   const state=busy?'skipped-backlog':prior&&now<prior.at?'skipped-clock':prior&&now-prior.at<cooldownMs?'skipped-cooldown':'reserved';
   await answers.add({sessionId,seq,faqId,at:now,state});
   if(state==='reserved')await cooldowns.put({sessionId,faqId,at:now});
   return {kind:state};
  });
 }
 async function settle(sessionId,seq,state){
  if(!['completed-callback','failed','cancelled','uncertain'].includes(state))throw TypeError('Invalid outcome');
  return db.transaction('rw',answers,async()=>{
   const row=await answers.get([sessionId,seq]);if(row?.state!=='reserved')return false;
   await answers.update([sessionId,seq],{state});return true;
  });
 }
 async function recover(sessionId){return answers.where('[sessionId+state]').equals([sessionId,'reserved']).modify({state:'uncertain'});}
 // Start/resume is explicit: reset due timers to now, not the cooldown,
 // sequence or rotation. Interrupted optional speech is never replayed.
 async function startSchedule(sessionId,now){
  return db.transaction('rw',schedule,announcements,async()=>{
   const previous=await schedule.get(sessionId);
   if(previous&&now<previous.state.clock)throw Error('Clock moved backwards');
   let state=previous?.state||initialAnnouncementState(now);
   if(state.pending){
    await announcements.update([sessionId,state.pending.id],{state:'uncertain'});
    state=settleAnnouncement(state,state.pending.id,'uncertain').state;
   }
   state={...state,clock:now,lastInteraction:now,lastPeriodic:now,quietUsed:false,viewerAt:null,viewerArmed:false,viewerPending:false};
   await schedule.put({sessionId,state,lastOutcome:'started'});
   return state;
  });
 }
 async function tickSchedule(sessionId,config,input){
  return db.transaction('rw',schedule,announcements,async()=>{
   const row=await schedule.get(sessionId);if(!row)throw Error('Schedule not started');
   const result=advanceAnnouncements(config,row.state,input);
   if(result.kind==='blocked')return result;
   // Idle polling need not write the advancing clock on every tick.
   const {clock:before,...old}=row.state,{clock:after,...next}=result.state;
   if(result.kind!=='idle'||JSON.stringify(old)!==JSON.stringify(next)){
    await schedule.put({sessionId,state:result.state,lastOutcome:result.kind==='idle'?row.lastOutcome:result.kind+':'+result.reason});
   }
   if(result.kind==='reserved'){
    const a=result.announcement;
    await announcements.add({sessionId,id:a.id,templateId:a.templateId,trigger:a.trigger,at:input.now,state:'reserved'});
   }
   return result;
  });
 }
 async function settleScheduled(sessionId,id,outcome){
  return db.transaction('rw',schedule,announcements,async()=>{
   const row=await schedule.get(sessionId),receipt=await announcements.get([sessionId,id]);
   const result=settleAnnouncement(row?.state,id,outcome);
   if(result.kind!=='settled'||receipt?.state!=='reserved')return false;
   await schedule.put({sessionId,state:result.state,lastOutcome:outcome});
   await announcements.update([sessionId,id],{state:outcome});return true;
  });
 }
 return {db,reserve,settle,recover,startSchedule,tickSchedule,settleScheduled};
}
