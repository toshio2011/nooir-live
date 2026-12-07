import {parseCreatorCommand} from './commands.mjs';

// Optional browser-local recognizer. A transcript is only a suggestion, never
// a dispatch. Caller holds exclusive playback lock until recognition ends.
function checkAvailability(Recognition,language,signal){
 return new Promise(resolve=>{
  let timer;
  const done=value=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);resolve(value);};
  const cancel=()=>done('cancelled');
  if(signal.aborted){cancel();return;}
  signal.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>done('unavailable'),5000);
  Promise.resolve().then(()=>Recognition.available({langs:[language],processLocally:true})).then(done,()=>done('unavailable'));
 });
}
export async function captureCommand({Recognition,language,signal,onStatus=()=>{},timeoutMs=8000}){
 if(typeof Recognition!=='function'||!['en-US','ms-MY'].includes(language)||typeof Recognition.available!=='function')
  return {kind:'unsupported'};
 if(signal.aborted)return {kind:'cancelled'};
 let recognition;
 try{
  recognition=new Recognition();
  if(!('processLocally' in recognition))return {kind:'unsupported'};
  recognition.processLocally=true;
  if(recognition.processLocally!==true)return {kind:'unsupported'};
  const availability=await checkAvailability(Recognition,language,signal);
  if(signal.aborted)return {kind:'cancelled'};
  if(availability!=='available')return {kind:'language-unavailable'};
 }catch{return {kind:'unavailable'};}
 return new Promise(resolve=>{
  let outcome=null,finished=false,aborting=false,timer;
  const notify=value=>{try{onStatus(value);}catch{}};
  function finish(result){
   if(finished)return;finished=true;clearTimeout(timer);
   signal.removeEventListener('abort',cancel);
   recognition.onresult=recognition.onerror=recognition.onend=null;
   resolve(result);
  }
  function abort(result){
   outcome=result;
   if(aborting)return;
   aborting=true;clearTimeout(timer);
   notify('Stopping microphone. Waiting for browser confirmation.');
   try{recognition.abort();}catch{notify('Microphone stop not confirmed. Close this page before restarting playback.');}
  }
  const cancel=()=>abort({kind:'cancelled'});
  recognition.lang=language;recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;
  recognition.onresult=event=>{
   if(outcome||aborting)return;
   const result=event.results?.[event.resultIndex];
   if(!result?.isFinal)return;
   const text=result[0]?.transcript;
   const action=parseCreatorCommand(text);
   abort(action?{kind:'preview',text,action}:{kind:'unknown'});
  };
  recognition.onerror=()=>{if(!outcome)abort({kind:'recognition-error'});};
  recognition.onend=()=>finish(outcome||{kind:'no-result'});
  if(signal.aborted){finish({kind:'cancelled'});return;}
  signal.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>abort({kind:'timeout'}),timeoutMs);
  try{notify('Listening for one command.');recognition.start();}
  catch{finish({kind:'unavailable'});}
 });
}
