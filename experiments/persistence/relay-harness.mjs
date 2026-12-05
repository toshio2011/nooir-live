import {createLedger} from './ledger.mjs';
import {receiveFrame,streamStatus} from './replay.mjs';
import {pullFixture} from './fixture-client.mjs';
import {createRelayPoller,waitForPoll} from './relay-poller.mjs';
import {createPlayback} from './playback.mjs';
import {speakFeedback} from './feedback.mjs';
const $=id=>document.getElementById(id);
const ledger=createLedger('nooir-local-relay-harness-v1');
let config,session,poller,connectionRun=null,listeningRun=null,player=null,generating=false,ready=false,revision=0;
function controls(){
 $('connect').disabled=!ready||!!connectionRun||!navigator.locks;
 $('disconnect').disabled=!connectionRun||connectionRun.stopped;
 $('generate').disabled=!ready||generating;
 $('listen').disabled=!ready||!!listeningRun||!navigator.locks||!window.speechSynthesis;
 $('pause').disabled=!listeningRun||listeningRun.stopped;
}
async function refresh(){
 const v=++revision;
 try{const c=await ledger.counts(session);if(v===revision)$('counts').textContent='Pending: '+c.pending+'; Speaking: '+c.speaking+'; Completed: '+c.announced+'; Total: '+c.total;}
 catch{if(v===revision)$('counts').textContent='Queue storage unavailable.';}
}
$('generate').onclick=async()=>{
 if($('generate').disabled)return;
 generating=true;controls();
 try{
  const r=await fetch('./generate',{method:'POST',headers:{Authorization:'Bearer '+config.token},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)});
  $('generation').textContent=r.ok?'Synthetic interaction generated.':r.status===409?'Relay full. Connect and receive pending interactions first.':'Generation failed.';
 }catch{$('generation').textContent='Local relay unavailable.';}
 finally{generating=false;controls();}
};
$('connect').onclick=async()=>{
 if($('connect').disabled)return;
 const token={stopped:false};connectionRun=token;controls();
 try{
  await navigator.locks.request('nooir-harness:receive:'+config.streamId,{ifAvailable:true},async lock=>{
   if(!lock){$('connection').textContent='Another tab owns this connection.';return;}
   if(token.stopped)return;
   poller=createRelayPoller({pull:signal=>pullFixture({relay:config,ledger,receiveFrame,streamStatus,signal}),onStatus:s=>{
    const messages={connecting:'Connecting…',connected:'Connected · stored through '+s.committed,retrying:'Retrying connection ('+s.attempt+') in '+s.delay+' ms.',blocked:'Connection blocked: '+s.reason,'retry-exhausted':'Retry limit reached. Reconnect explicitly.',stopped:'Disconnected.'};
    // Avoid flooding live-region announcements on every successful idle poll.
    if(s.state!=='connecting'||!$('connection').textContent.startsWith('Connected')){const text=messages[s.state]||s.state;if($('connection').textContent!==text)$('connection').textContent=text;}
    if(s.state==='connected'||s.state==='blocked'||s.state==='stopped')void refresh();
   }});
   await poller.start();
  });
 }catch{$('connection').textContent='Connection unavailable.';}
 finally{if(connectionRun===token)connectionRun=null;controls();await refresh();}
};
function disconnect(){if(connectionRun){connectionRun.stopped=true;void poller?.stop();controls();}}
$('disconnect').onclick=disconnect;
$('listen').onclick=async()=>{
 if($('listen').disabled)return;
 const token={stopped:false};listeningRun=token;controls();
 try{
  await navigator.locks.request('nooir-harness:playback:'+config.streamId,{ifAvailable:true},async lock=>{
   if(!lock){$('speech').textContent='Another tab owns listening.';return;}
   if(token.stopped)return;
   await ledger.recover(session);
   if(token.stopped)return;
   player=createPlayback({ledger,session,waitForWork:signal=>waitForPoll(500,signal),speak:async(row,{signal})=>{
    const outcome=await speakFeedback({synth:window.speechSynthesis,Utterance:window.SpeechSynthesisUtterance,text:row.text,language:row.lang,signal,timeoutMs:60000});
    if(outcome!=='completed-callback')throw new Error(outcome);
   },onStatus:({state})=>{const text=state==='waiting'?'Waiting for interactions.':state==='listening'?'Listening.':'Playback: '+state;if($('speech').textContent!==text)$('speech').textContent=text;void refresh();}});
   const outcome=await player.start();
   $('speech').textContent=outcome==='paused'?'Listening paused.':outcome==='speech-error'?'Speech failed; unfinished interaction retained. Check local language.':'Listening stopped: '+outcome;
  });
 }catch{$('speech').textContent='Listening unavailable.';}
 finally{if(listeningRun===token)listeningRun=null;controls();await refresh();}
};
function pause(){if(listeningRun){listeningRun.stopped=true;void player?.pause();controls();}}
$('pause').onclick=pause;
window.addEventListener('pagehide',()=>{disconnect();pause();});
try{
 if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('loopback required');
 const r=await fetch('./fixture-config',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error('config unavailable');
 config=await r.json();
 if(config.sessionId!==config.streamId||typeof config.streamId!=='string')throw Error('invalid session');
 session=JSON.stringify(['simulator',config.sessionId]);
 $('relayStorage').textContent=config.durable===true?'File-backed relay: unacknowledged synthetic events survive restart. Reopen the page after relay restart.':'Memory relay: closing the relay loses unacknowledged server events.';
 await ledger.db.open();ready=true;controls();await refresh();
 $('connection').textContent=navigator.locks?'Disconnected. Connect to receive synthetic interactions.':'Web Locks unavailable; connection and playback disabled.';
}catch{$('connection').textContent='Local harness unavailable.';}
