// A bounded, single-owner polling controller for the synthetic relay.
// No connection starts automatically. Stop never clears durable receipt state.
const retryable=result=>result?.kind==='network-error'||result?.kind==='timeout'||
 (['transport-error','ack-error'].includes(result?.kind)&&(result.status===408||result.status===429||result.status>=500&&result.status<=599));
export function waitForPoll(ms,signal){
 return new Promise(resolve=>{
  if(signal.aborted){resolve();return;}
  const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve();};
  const timer=setTimeout(done,ms);
  signal.addEventListener('abort',done,{once:true});
 });
}
export function createRelayPoller({pull,onStatus=()=>{},wait=waitForPoll,idleMs=1000,baseMs=1000,maxMs=16000,maxRetries=5,timeoutMs=10000}){
 for(const n of [idleMs,baseMs,maxMs,maxRetries,timeoutMs])if(!Number.isSafeInteger(n)||n<1)throw new TypeError('Invalid poll limit');
 if(maxMs<baseMs||maxRetries>20)throw new TypeError('Invalid retry policy');
 let active=null;
 const report=(state,detail={})=>{try{onStatus({state,...detail});}catch{}};
 async function run(owner){
  let failures=0,committed=0;
  const signal=owner.signal;
  try{
   while(!signal.aborted){
    report('connecting',{committed});
    if(signal.aborted)break;
    const request=new AbortController();
    const cancel=()=>request.abort(signal.reason);
    signal.addEventListener('abort',cancel,{once:true});
    let timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;request.abort();},timeoutMs);
    let result;
    try{result=await pull(request.signal);}
    catch{result={kind:timedOut?'timeout':'storage-or-client-error'};}
    finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
    if(signal.aborted)break;
    if(timedOut)result={kind:'timeout'};
    if(Number.isSafeInteger(result?.committed)&&result.committed>=committed)committed=result.committed;
    if(result?.kind==='received'){
     failures=0;
     report('connected',{committed,count:result.count});
     await wait(result.count>0?0:idleMs,signal);
     continue;
    }
    if(!retryable(result)){report('blocked',{reason:result?.kind||'invalid-result',committed});return 'blocked';}
    if(++failures>maxRetries){report('retry-exhausted',{reason:result.kind,committed});return 'retry-exhausted';}
    const delay=Math.min(maxMs,baseMs*2**(failures-1));
    report('retrying',{reason:result.kind,attempt:failures,delay,committed});
    await wait(delay,signal);
   }
   report('stopped',{committed});return 'stopped';
  }catch{report('blocked',{reason:'controller-error',committed});return 'blocked';}
 }
 function start(){
  if(active)return active.promise;
  const owner=new AbortController();
  // Set owner before callbacks can synchronously trigger another start.
  active=owner;
  owner.promise=Promise.resolve().then(()=>run(owner)).finally(()=>{if(active===owner)active=null;});
  return owner.promise;
 }
 function stop(){active?.abort();return active?.promise||Promise.resolve('stopped');}
 return {start,stop,get running(){return active!==null;}};
}
