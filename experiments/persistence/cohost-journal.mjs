import Dexie from 'dexie';
// Separate optional journal: no schema upgrade or mutation of the audience ledger.
// Caller holds the same exclusive audio ownership used by the main reader.
export function createCohostJournal(name){
 const db=new Dexie(name);
 db.version(1).stores({answers:'[sessionId+seq],[sessionId+state]',cooldowns:'[sessionId+faqId]'});
 const answers=db.table('answers'),cooldowns=db.table('cooldowns');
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
 return {db,reserve,settle,recover};
}
