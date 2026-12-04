import {createLedger} from './ledger.mjs';
import {createPlayback} from './playback.mjs';
const $=id=>document.getElementById(id);
const ledger=createLedger('nooir-integrated-feasibility-v1'),session='demo';
const lockName='nooir-integrated-feasibility-v1:demo:playback';
const synth=window.speechSynthesis;
const locks=navigator.locks;
let ready=false,adding=false,run=null,refreshVersion=0;
const status=text=>{$('status').textContent=text;};
const localVoices=()=>synth?synth.getVoices().filter(v=>v.localService):[];
function loadVoices(){
 const select=$('voice'),old=select.value;
 select.replaceChildren(new Option('Automatic language match',''));
 for(const v of localVoices())select.add(new Option(v.name+' ('+v.lang+')',v.voiceURI));
 if(Array.from(select.options).some(o=>o.value===old))select.value=old;
}
function controls(){
 $('add').disabled=!ready||adding;
 $('refresh').disabled=!ready;
 $('start').disabled=!ready||!locks||!synth||!!run||adding;
 $('pause').disabled=!run||run.paused;
}
async function refresh(){
 const version=++refreshVersion;
 try{
  const c=await ledger.counts(session);
  if(version===refreshVersion)$('counts').textContent='Pending: '+c.pending+'; Speaking: '+c.speaking+'; Completed: '+c.announced+'; Total: '+c.total;
 }catch(e){if(version===refreshVersion)$('counts').textContent='Unable to read queue counts: '+(e.name||'Error');}
}
function speak(row,{signal}){
 return new Promise((resolve,reject)=>{
  const voices=localVoices(),selected=$('voice').value;
  const voice=voices.find(v=>v.voiceURI===selected)||voices.find(v=>v.lang.toLowerCase().startsWith(row.lang.split('-')[0]));
  if(!voice){reject(new Error('No local voice matches '+row.lang));status('No matching local voice for '+row.lang+'. Choose a local voice and retry.');return;}
  if(signal.aborted){reject(new Error('Paused'));return;}
  const u=new SpeechSynthesisUtterance(row.text);
  u.voice=voice;u.lang=voice.lang;u.rate=Number($('rate').value);u.volume=Number($('volume').value);
  let settled=false,timer;
  function finish(error,cancel=false){
   if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
   u.onend=null;u.onerror=null;
   if(cancel){try{synth.cancel();}catch{}}
   if(error)reject(error);else resolve();
  }
  const abort=()=>finish(new Error('Paused'),true);
  u.onend=()=>finish();u.onerror=e=>finish(new Error(e.error||'Speech error'),true);
  signal.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish(new Error('Speech callback timed out'),true),60000);
  void refresh();
  try{synth.speak(u);}catch(e){finish(e,true);}
 });
}
const player=createPlayback({ledger,session,speak,onStatus:()=>{void refresh();}});
$('add').onclick=async()=>{
 if(adding||!ready)return;adding=true;controls();let stored=0;
 try{
  for(const [text,lang] of [['Aina says hello.','en-US'],['Mira menghantar lima bunga ros.','ms-MY'],['Farah started following.','en-US'],['Amir bertanya, buku apa itu?','ms-MY'],['Aina says hello.','en-US'],['Thank you for following, Lee.','en-US']]){
   await ledger.receive({sessionId:session,eventId:crypto.randomUUID(),text,lang});stored++;
  }
  status(stored+' sample interactions stored.');
 }catch(e){status('Storage failed after '+stored+' saved samples. Remaining samples were not saved. '+(e.name||'Error'));}
 finally{adding=false;controls();await refresh();}
};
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
if(synth){loadVoices();synth.addEventListener('voiceschanged',loadVoices);}
try{
 await ledger.db.open();ready=true;await refresh();controls();
 status(!locks?'Web Locks unavailable; playback disabled to prevent concurrent speech.':!synth?'Speech synthesis unavailable. Samples can still be stored.':'Ready. Add samples, then start listening.');
}catch(e){status('Storage unavailable: '+(e.name||'Error'));}
