// Provider-neutral feasibility controller. Caller MUST hold exclusive session
// ownership for the entire drain and any recovery. No microphone or network.
// Provider resolves only on its completion callback, rejects on error/abort;
// on abort it must cancel audio and settle promptly. Audible completion is not
// proven by a callback. Each invocation drains until empty, paused, or error; optional waitForWork
// keeps the owner alive while empty. Wait must settle promptly on abort.
export function createPlayback({ledger,session,speak,waitForWork=null,afterCompleted=null,onStatus=()=>{}}) {
  let active=null;
  function report(state,detail){try{onStatus({state,detail});}catch{/* observer cannot change ledger */}}
  async function drain(signal){
    let waiting=false;
    try{
      while(!signal.aborted){
        const row=await ledger.claimNext(session);
        if(!row){
          if(signal.aborted)break;
          if(!waitForWork){report('idle');return 'idle';}
          if(!waiting){waiting=true;report('waiting');}
          await waitForWork(signal);
          continue;
        }
        if(waiting){waiting=false;report('listening');}
        let completed=false;
        if(!signal.aborted){
          try{await speak(row,{signal});completed=!signal.aborted;}
          catch{/* retry on next explicit start */}
        }
        // A failed commit is not an acknowledgment. Leave interrupted row
        // available for exclusive-owner recovery; never advance silently.
        const ok=await ledger.settle(session,row.seq,row.attempt,completed?'announced':'pending');
        if(!ok){report('conflict');return 'conflict';}
        if(!completed){const state=signal.aborted?'paused':'speech-error';report(state);return state;}
        report('completed',row.seq);
        // Optional speech runs only AFTER essential completion is durable, under
        // the same owner. Failure never requeues the already completed comment.
        if(afterCompleted&&!signal.aborted){try{await afterCompleted(row,{signal});}catch{report('optional-error',row.seq);}}
      }
      report('paused');return 'paused';
    }catch(error){report('storage-error',error?.name||'Error');return 'storage-error';}
  }
  function start(){
    if(active)return active.promise;
    const abort=new AbortController();
    const run={abort,promise:null};
    active=run;
    run.promise=Promise.resolve().then(()=>drain(abort.signal)).finally(()=>{if(active===run)active=null;});
    return run.promise;
  }
  function pause(){
    if(!active)return Promise.resolve('idle');
    active.abort.abort();
    return active.promise;
  }
  return {start,pause,get running(){return active!==null;}};
}
