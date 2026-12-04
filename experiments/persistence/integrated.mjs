import {createLedger} from './ledger.mjs';
import {createPlayback} from './playback.mjs';
const $=id=>document.getElementById(id);
const ledger=createLedger('nooir-integrated-feasibility-v1'),session='demo';
const lockName='nooir-integrated-feasibility-v1:demo:playback';
const synth=window.speechSynthesis;
const locks=navigator.locks;
let ready=false,adding=false,run=null,refreshVersion=0;
const diagnosticLog=[];
let latestCounts=null,lastSpeechError=null;
function record(kind,detail=''){
 diagnosticLog.push({at:new Date().toISOString(),kind,detail});
 if(diagnosticLog.length>80)diagnosticLog.shift();
}
const status=text=>{$('status').textContent=text;};
document.addEventListener('visibilitychange',()=>record('visibility',document.visibilityState));
for(const kind of ['pageshow','pagehide','online','offline'])window.addEventListener(kind,()=>record(kind));
record('opened',document.visibilityState);
$('report').onclick=()=>{
 const languages=[...new Set(localVoices().map(v=>v.lang))].sort();
 $('reportText').value=JSON.stringify({schema:1,secure:window.isSecureContext,standalone:matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,speech:!!synth,localVoiceLanguages:languages,webLocks:!!locks,indexedDB:!!window.indexedDB,serviceWorker:'serviceWorker' in navigator,online:navigator.onLine,counts:latestCounts,heard:$('heard').value,lastSpeechError,events:diagnosticLog},null,2);
 $('copyReport').disabled=false;$('reportStatus').textContent='Report generated. Review before sharing.';
};
$('copyReport').onclick=async()=>{
 try{await navigator.clipboard.writeText($('reportText').value);$('reportStatus').textContent='Report copied.';}
 catch{$('reportText').focus();$('reportText').select();$('reportStatus').textContent='Clipboard unavailable. Copy the selected report manually.';}
};
const localVoices=()=>synth?synth.getVoices().filter(v=>v.localService):[];
function loadVoices(){
 const select=$('voice'),old=select.value;
 select.replaceChildren(new Option('Automatic language match',''));
 for(const v of localVoices())select.add(new Option(v.name+' ('+v.lang+')',v.voiceURI));
 if(Array.from(select.options).some(o=>o.value===old))select.value=old;
 const available=localVoices();
 const has=lang=>available.some(v=>v.lang.toLowerCase().split('-')[0]===lang);
 $('voiceCapabilities').textContent='Reported local voices: '+available.length+'; English: '+(has('en')?'available':'not reported')+'; Malay: '+(has('ms')?'available':'not reported')+'. An explicit local voice can be selected as a fallback.';
}
function controls(){
 for(const id of ['add','addEnglish','addMalay'])$(id).disabled=!ready||adding;
 $('refresh').disabled=!ready;
 $('start').disabled=!ready||!locks||!synth||!!run||adding;
 $('pause').disabled=!run||run.paused;
}
async function refresh(){
 const version=++refreshVersion;
 try{
  const c=await ledger.counts(session);
  if(version===refreshVersion){latestCounts=c;$('counts').textContent='Pending: '+c.pending+'; Speaking: '+c.speaking+'; Completed: '+c.announced+'; Total: '+c.total;}
 }catch(e){if(version===refreshVersion)$('counts').textContent='Unable to read queue counts: '+(e.name||'Error');}
}
async function speak(row,{signal}){
 const adaptive=$('adaptive').checked;
 const backlog=adaptive?await ledger.counts(session):null;
 return new Promise((resolve,reject)=>{
  const voices=localVoices(),selected=$('voice').value;
  const voice=voices.find(v=>v.voiceURI===selected)||voices.find(v=>v.lang.toLowerCase().startsWith(row.lang.split('-')[0]));
  if(!voice){lastSpeechError='missing-local-language';record('speech-error',lastSpeechError);reject(new Error('No local voice matches '+row.lang));status('No matching local voice for '+row.lang+'. Choose a local voice and retry.');return;}
  if(signal.aborted){reject(new Error('Paused'));return;}
  const u=new SpeechSynthesisUtterance(row.text);
  u.voice=voice;u.lang=voice.lang;
  const base=Number($('rate').value),n=backlog?backlog.pending+backlog.speaking:0;
  const factor=n<=5?1:n<=15?1.25:n<=30?1.5:1.8;
  u.rate=adaptive?Math.min(Math.max(base,Number($('maxRate').value)),base*factor):base;
  u.pitch=Number($('pitch').value);u.volume=Number($('volume').value);
  record('speech-requested',row.lang);
  let settled=false,timer;
  function finish(error,cancel=false){
   if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
   u.onend=null;u.onerror=null;u.onstart=null;
   if(cancel){try{synth.cancel();}catch{}}
   if(error)reject(error);else resolve();
  }
  const abort=()=>{record('speech-aborted');finish(new Error('Paused'),true);};
  u.onstart=()=>record('speech-started',row.lang);
  u.onend=()=>{record('speech-completed-callback',row.lang);lastSpeechError=null;finish();};u.onerror=e=>{lastSpeechError=['canceled','interrupted','audio-busy','audio-hardware','network','synthesis-unavailable','synthesis-failed','language-unavailable','voice-unavailable','text-too-long','invalid-argument','not-allowed'].includes(e.error)?e.error:'speech-error';record('speech-error',lastSpeechError);finish(new Error('Speech error'),true);};
  signal.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>{lastSpeechError='timeout';record('speech-error',lastSpeechError);finish(new Error('Speech callback timed out'),true);},60000);
  void refresh();
  try{synth.speak(u);}catch(e){lastSpeechError='speak-threw';record('speech-error',lastSpeechError);finish(e,true);}
 });
}
const player=createPlayback({ledger,session,speak,onStatus:()=>{void refresh();}});
async function addSamples(samples){
 if(adding||!ready)return;adding=true;controls();let stored=0;
 try{
  for(const [text,lang] of samples){
   await ledger.receive({sessionId:session,eventId:crypto.randomUUID(),text,lang});stored++;
  }
  status(stored+' sample interactions stored.');
 }catch(e){status('Storage failed after '+stored+' saved samples. Remaining samples were not saved. '+(e.name||'Error'));}
 finally{adding=false;controls();await refresh();}
}
$('add').onclick=()=>addSamples([['Aina says hello.','en-US'],['Mira menghantar lima bunga ros.','ms-MY'],['Farah started following.','en-US'],['Amir bertanya, buku apa itu?','ms-MY'],['Aina says hello.','en-US'],['Thank you for following, Lee.','en-US']]);
$('addEnglish').onclick=()=>addSamples([['Hello, thank you for joining.','en-US']]);
$('addMalay').onclick=()=>addSamples([['Selamat datang, terima kasih sebab singgah.','ms-MY']]);
$('refresh').onclick=()=>{void refresh();};
$('start').onclick=async()=>{
 if(run||!ready||!locks||!synth)return;
 const token={paused:false};run=token;controls();
 try{
  await locks.request(lockName,{ifAvailable:true},async lock=>{
   if(!lock){status('Another tab is listening. Pause that tab before starting here.');return;}
   if(token.paused){status('Paused.');return;}
   const recovered=await ledger.recover(session);
   if(token.paused){status('Paused.');return;}
   status(recovered?'Recovered '+recovered+' unfinished interaction(s). Listening.':'Listening.');
   const outcome=await player.start();
   const messages={idle:'Queue drained or no pending interactions.',paused:'Paused. Unfinished interaction retained.','speech-error':'Speech stopped. Unfinished interaction retained. Check local voice and retry.','storage-error':'Storage error. Playback stopped; start again to recover.','conflict':'Playback conflict. No further events spoken.'};
   status(messages[outcome]||'Playback stopped.');
  });
 }catch(e){status('Cannot start listening: '+(e.name||'Error'));}
 finally{if(run===token)run=null;controls();await refresh();}
};
$('pause').onclick=()=>{if(!run)return;run.paused=true;controls();void player.pause();};
loadVoices();if(synth)synth.addEventListener('voiceschanged',loadVoices);
try{
 await ledger.db.open();ready=true;await refresh();controls();
 status(!locks?'Web Locks unavailable; playback disabled to prevent concurrent speech.':!synth?'Speech synthesis unavailable. Samples can still be stored.':'Ready. Add samples, then start listening.');
}catch(e){status('Storage unavailable: '+(e.name||'Error'));}
