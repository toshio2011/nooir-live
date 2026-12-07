import Dexie from 'dexie';

// Phase 0 proof of concept. One playback owner per session; no connector or UI.
// The database retains acknowledged rows so deduplication survives reopening.
export function createLedger(name) {
  const db = new Dexie(name);
  db.version(1).stores({events:'++seq,&[sessionId+eventId],[sessionId+state+seq],sessionId'});
  // Additive schema upgrade: existing pending and completed rows are retained.
  db.version(2).stores({
    events:'++seq,&[sessionId+eventId],[sessionId+state+seq],sessionId',
    deliveries:'[sessionId+deliveryId],sessionId,[sessionId+kind]',
    streaks:'[sessionId+streakId],sessionId,[sessionId+state]'
  });
  db.version(3).stores({
    streams:'streamId',
    frames:'[streamId+sequence],streamId'
  });
  // Index history by session and insertion sequence; no full-table scan.
  db.version(4).stores({events:'++seq,&[sessionId+eventId],[sessionId+state+seq],sessionId,[sessionId+seq]'});
  const events = db.table('events');
  const validate = input => {
    if (!input || typeof input.sessionId !== 'string' || !input.sessionId ||
        typeof input.eventId !== 'string' || !input.eventId ||
        typeof input.text !== 'string' || !input.text) throw new TypeError('Missing event identity or text');
    const row={sessionId:input.sessionId,eventId:input.eventId,text:input.text,lang:input.lang==='ms-MY'?'ms-MY':'en-US',state:'pending',attempt:0};
    if(input.commentOffset!==undefined){
      if(!Number.isSafeInteger(input.commentOffset)||input.commentOffset<3||input.commentOffset>=input.text.length||input.text.slice(input.commentOffset-2,input.commentOffset)!==': ')throw new TypeError('Invalid comment boundary');
      row.commentOffset=input.commentOffset;
    }
    return row;
  };
  async function receive(input) {
    const row=validate(input);
    return db.transaction('rw',events,async()=>{
      const found=await events.where('[sessionId+eventId]').equals([row.sessionId,row.eventId]).first();
      if(found) return {seq:found.seq,duplicate:true};
      return {seq:await events.add(row),duplicate:false};
    });
  }
  function byState(session,state) {
    return events.where('[sessionId+state+seq]').between([session,state,Dexie.minKey],[session,state,Dexie.maxKey],true,true);
  }
  async function claimNext(session) {
    return db.transaction('rw',events,async()=>{
      // Do not start a second announcement until the active one is resolved.
      if(await byState(session,'speaking').first()) return null;
      const row=await byState(session,'pending').first();
      if(!row)return null;
      const attempt=row.attempt+1;
      await events.update(row.seq,{state:'speaking',attempt});
      return {...row,state:'speaking',attempt};
    });
  }
  async function settle(session,seq,attempt,result) {
    if(!['announced','pending'].includes(result))throw new TypeError('Invalid outcome');
    return db.transaction('rw',events,async()=>{
      const row=await events.get(seq);
      if(!row||row.sessionId!==session||row.state!=='speaking'||row.attempt!==attempt)return false;
      await events.update(seq,{state:result});
      return true;
    });
  }
  // Invoke only when exclusive ownership is established after an interruption.
  // Interrupted speech may be repeated: a callback is not proof of audible sound.
  async function recover(session) {
    return db.transaction('rw',events,()=>byState(session,'speaking').modify({state:'pending'}));
  }
  async function counts(session) {
    return db.transaction('r',events,async()=>{
      // Indexed counts avoid loading thousands of completed texts on each UI refresh.
      const pending=await byState(session,'pending').count();
      const speaking=await byState(session,'speaking').count();
      const announced=await byState(session,'announced').count();
      const total=await events.where('sessionId').equals(session).count();
      return {pending,speaking,announced,total};
    });
  }
  async function history(session,{state='all',before=null,limit=20}={}){
    if(typeof session!=='string'||!session||!['all','pending','speaking','announced'].includes(state)||
       !Number.isSafeInteger(limit)||limit<1||limit>100||
       (before!==null&&(!Number.isSafeInteger(before)||before<1)))throw new TypeError('Invalid history query');
    const prefix=state==='all'?[session]:[session,state];
    const index=state==='all'?'[sessionId+seq]':'[sessionId+state+seq]';
    const rows=await events.where(index).between([...prefix,Dexie.minKey],[...prefix,before??Dexie.maxKey],true,before===null).reverse().limit(limit+1).toArray();
    const more=rows.length>limit;
    const items=rows.slice(0,limit).map(({seq,text,lang,state,attempt})=>({seq,text,lang,state,attempt}));
    return {items,nextBefore:more?items.at(-1).seq:null};
  }
  return {db,receive,claimNext,settle,recover,counts,history};
}
