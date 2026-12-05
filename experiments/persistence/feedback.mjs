// Spoken creator feedback is separate from audience announcements.
// Caller must hold the exclusive playback lock; never enqueue or acknowledge.
export async function speakFeedback({synth,Utterance,text,signal,language='en-US',rate=1,volume=.7,timeoutMs=15000}){
 if(signal.aborted)return 'cancelled';
 if(!synth||typeof Utterance!=='function'||typeof text!=='string'||!text.trim()||text.length>600)return 'unavailable';
 const voice=synth.getVoices().find(v=>v.localService===true&&v.lang.toLowerCase().split('-')[0]===language.toLowerCase().split('-')[0]);
 if(!voice)return 'no-local-voice';
 return new Promise(resolve=>{
  let finished=false,timer;
  const u=new Utterance(text);
  u.voice=voice;u.lang=voice.lang;
  u.rate=Math.min(2.5,Math.max(.5,Number.isFinite(rate)?rate:1));
  u.volume=Math.min(1,Math.max(0,Number.isFinite(volume)?volume:.7));
  function finish(outcome,cancel=false){
   if(finished)return;
   finished=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
   u.onend=u.onerror=null;
   if(cancel){try{synth.cancel();}catch{}}
   resolve(outcome);
  }
  const abort=()=>finish('cancelled',true);
  u.onend=()=>finish('completed-callback');
  u.onerror=()=>finish('speech-error',true);
  if(signal.aborted){finish('cancelled');return;}
  signal.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish('timeout',true),timeoutMs);
  try{synth.speak(u);}catch{finish('speech-error',true);}
 });
}
