import {createLedger} from './ledger.mjs';
import {createPlayback} from './playback.mjs';
import {receiveFrame,streamStatus} from './replay.mjs';
import {deliveryCounts} from './delivery.mjs';
import {createCommandDispatcher} from './commands.mjs';
import {captureCommand} from './recognition.mjs';
import {speakFeedback} from './feedback.mjs';
import {compileFaq} from './cohost-faq.mjs';
import {compilePronunciation,defaultPronunciation,parseCustomDictionary,readPronunciation,pronunciationKey,spokenComment} from './pronunciation.mjs';
import {compileAnnouncements} from './cohost-announcements.mjs';
import {maybeSpeakAnnouncement} from './cohost-idle.mjs';
import {createCohostJournal} from './cohost-journal.mjs';
import {speakApprovedAnswer} from './cohost-answer.mjs';
const $=id=>document.getElementById(id);
const ledger=createLedger('nooir-integrated-feasibility-v1');
const streamId='ordered-demo-v1',streamSession=JSON.stringify(['simulator','ordered-demo']);
let session='demo',player=null,streamBusy=false,collection=null;
const lockName=()=> 'nooir-integrated-feasibility-v1:demo:playback';
const synth=window.speechSynthesis;
const locks=navigator.locks;
let ready=false,adding=false,run=null,refreshVersion=0,audioTest=null,lastAudioProbe=null;
let historyVersion=0,historyBefore=null,historyBusy=false,commandBusy=false,mic=null,feedback=null,lastCommandResponse='',lastResponseLanguage='en-US';
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
const micSupported=window.isSecureContext&&typeof Recognition==='function'&&typeof Recognition.available==='function'&&!!locks;
let pronunciationConfig=defaultPronunciation(),pronunciation=compilePronunciation(pronunciationConfig),dictionaryDirty=false;
function loadPronunciation(){
 dictionaryDirty=false;
 try{pronunciationConfig=readPronunciation(localStorage);pronunciation=compilePronunciation(pronunciationConfig);$('pronunciationStatus').textContent='Dictionary ready. Original comments are unchanged.';}
 catch{pronunciationConfig={...defaultPronunciation(),enabled:false};pronunciation=compilePronunciation(pronunciationConfig);$('pronunciationStatus').textContent='Saved dictionary unavailable; reading literal text. Save settings to reset.';}
 $('pronunciationEnabled').checked=pronunciationConfig.enabled;
 $('pronunciationCustom').value=pronunciationConfig.custom.map(x=>x.short+' = '+x.full).join('\n');
}
function draftPronunciation(){return {version:1,enabled:$('pronunciationEnabled').checked,custom:parseCustomDictionary($('pronunciationCustom').value)};}
$('pronunciationSave').onclick=()=>{
 if(run)return;
 try{const config=draftPronunciation(),compiled=compilePronunciation(config);localStorage.setItem(pronunciationKey,JSON.stringify(config));pronunciationConfig=config;pronunciation=compiled;$('pronunciationStatus').textContent='Dictionary saved on this device.';}
 catch{$('pronunciationStatus').textContent='Dictionary not saved. Use one lowercase shortform = full phrase per line.';}
};
$('pronunciationPreview').onclick=()=>{
 try{$('pronunciationResult').textContent=compilePronunciation(draftPronunciation()).expand($('pronunciationSample').value);}
 catch{$('pronunciationResult').textContent='Check the dictionary entries first.';}
};
loadPronunciation();
window.addEventListener('storage',e=>{if(e.key===pronunciationKey||e.key===null){if(run)dictionaryDirty=true;else loadPronunciation();}});
const diagnosticLog=[];
let latestCounts=null,lastSpeechError=null;
function record(kind,detail=''){
 diagnosticLog.push({at:new Date().toISOString(),kind,detail});
 if(diagnosticLog.length>80)diagnosticLog.shift();
}
const status=text=>{$('status').textContent=text;};
const routes=new Set(['dashboard','activity','assistant','settings','help']);
let activeView='dashboard',recentVersion=0;
function syncView(){
 document.body.classList.add('app-routed');document.body.dataset.page=activeView;
 for(const panel of document.querySelectorAll('[data-view]'))panel.hidden=!panel.dataset.view.split(' ').includes(activeView);
 for(const group of document.querySelectorAll('[data-queue]'))group.hidden=group.dataset.queue!==$('queueMode').value;
 for(const advanced of document.querySelectorAll('[data-advanced]'))advanced.hidden=activeView!=='activity';
 for(const link of document.querySelectorAll('[data-route]')){
  if(link.dataset.route===activeView)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
}
function route(focus=false){
 const hash=location.hash.slice(1);
 if(hash==='main'&&focus)return;
 activeView=routes.has(hash)?hash:'dashboard';
 syncView();
 if(ready&&activeView==='dashboard')void refreshRecent();
 if(activeView!=='assistant'){cancelMic();stopFeedback();}
 if(activeView!=='dashboard')stopAudioTest();
 if(focus){
  const target=activeView==='settings'?$('voice-settings'):$((activeView==='dashboard')?'dashboard':activeView);
  const heading=target?.querySelector('h1,h2');
  if(heading){heading.tabIndex=-1;heading.focus();}
 }
}
window.addEventListener('hashchange',()=>route(true));
document.addEventListener('visibilitychange',()=>record('visibility',document.visibilityState));
for(const kind of ['pageshow','pagehide','online','offline'])window.addEventListener(kind,()=>record(kind));
record('opened',document.visibilityState);
$('report').onclick=()=>{
 const languages=[...new Set(localVoices().map(v=>v.lang))].sort();
 $('reportText').value=JSON.stringify({schema:1,secure:window.isSecureContext,standalone:matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,speech:!!synth,localVoiceLanguages:languages,webLocks:!!locks,indexedDB:!!window.indexedDB,serviceWorker:'serviceWorker' in navigator,online:navigator.onLine,counts:latestCounts,audioProbe:lastAudioProbe,heard:$('heard').value,lastSpeechError,events:diagnosticLog},null,2);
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
 syncView();
 for(const id of ['add','addEnglish','addMalay','addShortform'])$(id).disabled=!ready||adding||session!== 'demo';
 $('queueMode').disabled=!ready||adding||streamBusy||!!run||!!collection||!!mic||!!feedback||!!audioTest;
 for(const id of ['receiveNext','simulateGap','replayGap'])$(id).disabled=!ready||streamBusy||!!collection||session!==streamSession||!locks;
 $('collectionLimit').disabled=!!collection||session!==streamSession;
 $('collectStart').disabled=!ready||streamBusy||!!collection||session!==streamSession||!locks;
 $('collectStop').disabled=!collection||collection.stopped;
 $('refresh').disabled=!ready;
 $('start').disabled=!ready||!locks||!synth||!!run||adding||streamBusy||!!mic||!!feedback||!!audioTest;
 $('pause').disabled=!run||run.paused;
 $('continuous').disabled=!!run;
 $('pronunciationEnabled').disabled=!!run;
 $('pronunciationCustom').disabled=!!run;
 $('pronunciationSave').disabled=!!run;
 $('cohostAuto').disabled=!!run;
 $('cohostReminders').disabled=!!run;
 $('audioTestStart').disabled=!ready||!locks||!synth||!!run||!!mic||!!feedback||!!audioTest||commandBusy;
 $('audioTestStop').disabled=!audioTest||audioTest.signal.aborted;
 $('audioTestLang').disabled=!!audioTest;
 $('commandSubmit').disabled=!ready||commandBusy||!!mic||!!feedback||!!audioTest;
 $('responseLanguage').disabled=commandBusy||!!mic||!!feedback||!!audioTest;
 $('feedbackRead').disabled=!ready||!synth||!locks||!!run||!!mic||!!feedback||!!audioTest||commandBusy||!lastCommandResponse;
 $('feedbackStop').disabled=!feedback||feedback.signal.aborted;
 $('commandText').disabled=!!mic;
 $('micStart').disabled=!ready||!micSupported||!!run||!!mic||!!feedback||!!audioTest||commandBusy||!$('micConsent').checked;
 $('micCancel').disabled=!mic||mic.signal.aborted;
 $('micLanguage').disabled=!!mic;
 $('micConsent').disabled=!!mic;
 $('recentRefresh').disabled=!ready;
 $('historyRefresh').disabled=!ready||historyBusy;
 $('historyOlder').disabled=!ready||historyBusy||historyBefore===null;
}
async function refreshRecent(){
 if(!ready||activeView!=='dashboard')return;
 const version=++recentVersion,selected=session;
 try{
  const result=await ledger.history(selected,{limit:5});
  if(version!==recentVersion||session!==selected||activeView!=='dashboard')return;
  const rows=result.items.map(row=>{
   const li=document.createElement('li');
   const marker=document.createElement('span');marker.className='event-marker';marker.setAttribute('aria-hidden','true');marker.textContent='↗';
   const body=document.createElement('div');body.className='event-body';
   const meta=document.createElement('span');meta.className='event-state';meta.textContent={pending:'Pending',speaking:'Speaking',announced:'Completed callback'}[row.state];
   const message=document.createElement('span');message.className='event-text';message.lang=row.lang;message.textContent=row.text;
   body.append(meta,message);li.append(marker,body);return li;
  });
  $('recentItems').replaceChildren(...rows);
  $('recentStatus').textContent=rows.length?'Latest '+rows.length+' queued announcements · newest first.':'No interactions yet. Add samples or start simulated collection.';
 }catch{
  if(version===recentVersion&&session===selected&&activeView==='dashboard'){
   $('recentItems').replaceChildren();$('recentStatus').textContent='Recent interactions unavailable. Refresh to retry.';
  }
 }
}
$('recentRefresh').onclick=()=>refreshRecent();
async function refresh(){
 const version=++refreshVersion;
 try{
  const c=await ledger.counts(session);
  if(version===refreshVersion){latestCounts=c;$('counts').textContent='Pending: '+c.pending+'; Speaking: '+c.speaking+'; Completed: '+c.announced+'; Total: '+c.total;
   for(const [id,key] of [['statPending','pending'],['statSpeaking','speaking'],['statCompleted','announced'],['statTotal','total']])$(id).textContent=String(c[key]);
   if(activeView==='dashboard')void refreshRecent();
  }
 }catch(e){if(version===refreshVersion){latestCounts=null;$('counts').textContent='Unable to read queue counts: '+(e.name||'Error');for(const id of ['statPending','statSpeaking','statCompleted','statTotal'])$(id).textContent='—';}}
}
function resetHistory(){
 historyVersion++;historyBefore=null;historyBusy=false;
 $('historyItems').replaceChildren();
 $('historyStatus').textContent='History not loaded. Refresh to view.';
 $('historyReceipts').textContent=session===streamSession?'Refresh to inspect delivery receipts.':'Select Ordered LIVE simulation to inspect delivery receipts.';
 controls();
}
async function loadHistory(older=false){
 if(!ready||historyBusy||(older&&historyBefore===null))return;
 const version=++historyVersion,selected=session,filter=$('historyFilter').value;
 historyBusy=true;controls();
 try{
  const result=await ledger.history(selected,{state:filter,before:older?historyBefore:null,limit:20});
  const receipts=selected===streamSession?await deliveryCounts(ledger,selected):null;
  if(version!==historyVersion)return;
  const list=$('historyItems');
  // Replace pages rather than accumulating unbounded DOM or live announcements.
  const items=result.items.map(row=>{
   const li=document.createElement('li');
   const message=document.createElement('span');message.lang=row.lang;message.textContent=row.text;
   const state={pending:'Pending',speaking:'Speaking',announced:'Completed callback'}[row.state];
   li.append('Interaction '+row.seq+' — '+state+': ',message,' (attempts: '+row.attempt+')');
   return li;
  });
  list.replaceChildren(...items);
  historyBefore=result.nextBefore;
  $('historyStatus').textContent=items.length+' interactions shown. '+(historyBefore!==null?'Older interactions available.':'End of history.');
  $('historyReceipts').textContent=receipts?
    'Unique delivery receipts: '+receipts.total+'; Stored: '+receipts.stored+'; Duplicate: '+receipts.duplicate+'; Deferred: '+receipts.deferred+'; Invalid: '+receipts.invalid+'; Unsupported: '+receipts.unsupported+'; Late updates: '+receipts['late-update']+'; Streak conflicts: '+receipts['streak-conflict']+'; Open gift streaks: '+receipts.openStreaks+'; Final gift streaks: '+receipts.finalStreaks:
    'Select Ordered LIVE simulation to inspect delivery receipts.';
 }catch{if(version===historyVersion){historyBefore=null;$('historyItems').replaceChildren();$('historyStatus').textContent='Unable to load history. Refresh to retry.';$('historyReceipts').textContent='Receipt counts unavailable.';}}
 finally{if(version===historyVersion){historyBusy=false;controls();}}
}
$('historyFilter').onchange=resetHistory;
$('historyRefresh').onclick=()=>loadHistory();
$('historyOlder').onclick=()=>loadHistory(true);
async function speak(row,{signal}){
 const adaptive=$('adaptive').checked;
 const backlog=adaptive?await ledger.counts(session):null;
 return new Promise((resolve,reject)=>{
  const voices=localVoices(),selected=$('voice').value;
  const voice=voices.find(v=>v.voiceURI===selected)||voices.find(v=>v.lang.toLowerCase().startsWith(row.lang.split('-')[0]));
  if(!voice){lastSpeechError='missing-local-language';record('speech-error',lastSpeechError);reject(new Error('No local voice matches '+row.lang));status('No matching local voice for '+row.lang+'. Choose a local voice and retry.');return;}
  if(signal.aborted){reject(new Error('Paused'));return;}
  const u=new SpeechSynthesisUtterance(spokenComment(row,pronunciation));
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
function syntheticFrame(sequence){
 const raw={platform:'simulator',sessionId:'ordered-demo',deliveryId:'d'+sequence,type:'comment',actor:'Aina',text:'Hai, sample '+sequence,lang:'ms-MY'};
 const slot=(sequence-1)%4;
 if(slot===1)Object.assign(raw,{type:'gift',actor:'Mira',giftName:'ros',quantity:2,streakId:'s'+(sequence-1),streakState:'update'});
 if(slot===2)Object.assign(raw,{type:'gift',actor:'Mira',giftName:'ros',quantity:5,streakId:'s'+(sequence-2),streakState:'final'});
 if(slot===3)Object.assign(raw,{type:'follow',actor:'Farah',lang:'en-US'});
 return {streamId,sequence,raw};
}
async function refreshStream(){
 if(session!==streamSession){$('streamCounts').textContent='Select Ordered LIVE simulation to use these controls.';return;}
 try{
 const a=await streamStatus(ledger,streamId),d=await deliveryCounts(ledger,streamSession);
 if(session!==streamSession)return;
 $('streamCounts').textContent='Committed: '+a.committed+'; Highest seen: '+a.highestSeen+'; Replay needed: '+(a.needsReplay?'yes':'no')+'; Receipts: '+d.total+'; Open gift streaks: '+d.openStreaks;
 }catch{if(session===streamSession)$('streamCounts').textContent='Unable to read stream state.';}
}
async function streamAction(action){
 if(!ready||streamBusy||session!==streamSession)return false;
 streamBusy=true;controls();
 try{
  const a=await streamStatus(ledger,streamId);
  if(action==='auto'&&a.needsReplay)return false;
  if(action==='gap'){
   const r=await receiveFrame(ledger,syntheticFrame(a.expected+1));
   $('streamStatus').textContent=r.kind==='gap'?'Gap detected. Replay from '+r.expected+'.':'Unexpected disposition: '+r.kind;
  }else{
   const end=action==='replay'?Math.min(a.highestSeen,a.expected+19):a.expected;
   let count=0;
   for(let seq=a.expected;seq<=end;seq++){
    const r=await receiveFrame(ledger,syntheticFrame(seq));
    if(!r.acknowledge)throw new Error('Delivery blocked');
    count++;
   }
   if(action!=='auto')$('streamStatus').textContent=count+' simulated delivery receipt(s) recorded or replayed.';
  }
 return true;
 }catch(e){$('streamStatus').textContent='Simulation stopped. Check storage or replay status.';return false;}
 finally{streamBusy=false;controls();await refresh();await refreshStream();}
}
$('queueMode').onchange=async()=>{
 if(run||adding||streamBusy||collection||mic||feedback||audioTest)return;
 session=$('queueMode').value==='stream'?streamSession:'demo';
 recentVersion++;$('recentItems').replaceChildren();$('recentStatus').textContent='Loading selected session…';
 $('sessionLabel').textContent=session===streamSession?'Ordered LIVE simulation':'Original speech samples';
 resetHistory();controls();await refresh();await refreshStream();
};
async function manualAction(action){
 if(collection||streamBusy||!ready||session!==streamSession)return;
 if(!locks){$('streamStatus').textContent='Collection requires Web Locks.';return;}
 try{
  await locks.request('nooir-ordered-demo:collection',{ifAvailable:true},async lock=>{
   if(!lock){$('streamStatus').textContent='Another tab owns simulated collection.';return;}
   if(!collection)await streamAction(action);
  });
 }catch{$('streamStatus').textContent='Could not acquire collection ownership.';}
}
$('receiveNext').onclick=()=>manualAction('next');
$('simulateGap').onclick=()=>manualAction('gap');
$('replayGap').onclick=()=>manualAction('replay');
// A separate collection lock prevents two tabs generating the same batch.
// Playback ownership is independent, so pausing speech never stops collection.
function stopCollection(){
 if(!collection)return;
 collection.stopped=true;
 collection.wake?.();
 controls();
}
function waitTick(token){
 return new Promise(resolve=>{
  if(token.stopped){resolve();return;}
  const timer=setTimeout(()=>{token.wake=null;resolve();},1000);
  token.wake=()=>{clearTimeout(timer);token.wake=null;resolve();};
 });
}
$('collectStop').onclick=stopCollection;
window.addEventListener('pagehide',stopCollection);
$('collectStart').onclick=async()=>{
 if(collection||streamBusy||!ready||!locks||session!==streamSession)return;
 const limit=Number($('collectionLimit').value);
 if(![12,60].includes(limit))return;
 const token={stopped:false,wake:null};collection=token;controls();
 let count=0,message='Collection stopped.';
 try{
  await locks.request('nooir-ordered-demo:collection',{ifAvailable:true},async lock=>{
   if(!lock){message='Another tab is collecting simulated events.';return;}
   $('collectionStatus').textContent='Collecting up to '+limit+' simulated deliveries.';
   while(!token.stopped&&count<limit){
    if(!await streamAction('auto')){message='Collection stopped: replay or storage needs attention.';return;}
    count++;
    if(count<limit&&!token.stopped)await waitTick(token);
   }
   message=(token.stopped?'Collection stopped. ':'Batch complete. ')+count+' deliveries processed.';
  });
 }catch{message='Collection failed. Saved deliveries remain.';}
 finally{
  if(collection===token)collection=null;
  $('collectionStatus').textContent=message;controls();await refresh();await refreshStream();
 }
};
async function addSamples(samples){
 if(adding||!ready)return;adding=true;controls();let stored=0;
 try{
  for(const [text,lang,commentOffset] of samples){
   await ledger.receive({sessionId:session,eventId:crypto.randomUUID(),text,lang,...(commentOffset===undefined?{}:{commentOffset})});stored++;
  }
  status(stored+' sample interactions stored.');
 }catch(e){status('Storage failed after '+stored+' saved samples. Remaining samples were not saved. '+(e.name||'Error'));}
 finally{adding=false;controls();await refresh();}
}
$('add').onclick=()=>addSamples([['Aina says hello.','en-US'],['Mira menghantar lima bunga ros.','ms-MY'],['Farah started following.','en-US'],['Amir bertanya, buku apa itu?','ms-MY'],['Aina says hello.','en-US'],['Thank you for following, Lee.','en-US']]);
$('addEnglish').onclick=()=>addSamples([['Hello, thank you for joining.','en-US']]);
$('addShortform').onclick=()=>addSamples([['Aina: yg ni brp harga?','ms-MY',6]]);
$('addMalay').onclick=()=>addSamples([['Selamat datang, terima kasih sebab singgah.','ms-MY']]);
$('refresh').onclick=()=>{void refresh();void refreshStream();};
// Poll the durable queue while empty, including commits from another tab.
// No signal can be lost between a claim and a notification. The timer is
// bounded and abortable; suspended browser execution is not guaranteed.
function waitForWork(signal){
 return new Promise(resolve=>{
  if(signal.aborted){resolve();return;}
  let timer;
  const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve();};
  timer=setTimeout(done,1000);
  signal.addEventListener('abort',done,{once:true});
 });
}
$('cohostAuto').checked=false;$('cohostReminders').checked=false;
$('start').onclick=async()=>{
 if(run||!ready||!locks||!synth||streamBusy||mic||feedback||audioTest)return;
 if(dictionaryDirty)loadPronunciation();
 let journal=null,approved=null,reminders=null,savedSetup=null;
 let savedDictionary=null;
 try{savedDictionary=localStorage.getItem(pronunciationKey);}catch{}
 const optionalEnabled=$('cohostAuto').checked,remindersEnabled=$('cohostReminders').checked&&$('continuous').checked;
 const coStatus=text=>{if($('cohostStatus').textContent!==text)$('cohostStatus').textContent=text;};
 const stillApproved=()=>localStorage.getItem('nooir-cohost-setup-v1')===savedSetup&&localStorage.getItem(pronunciationKey)===savedDictionary;
 const optionalSpeech=async(answer,{signal,visibleOnly=false})=>{
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const check=()=>{try{if(!stillApproved()||visibleOnly&&document.hidden)abort();}catch{abort();}};
  signal.addEventListener('abort',abort,{once:true});
  window.addEventListener('storage',check);
  if(visibleOnly)document.addEventListener('visibilitychange',check);
  try{
   if(signal.aborted)abort();check();
   const result=await speakFeedback({synth,Utterance:window.SpeechSynthesisUtterance,text:answer.text,language:answer.lang,signal:controller.signal,rate:Number($('rate').value),volume:Number($('volume').value),timeoutMs:60000});
   if(result!=='completed-callback')throw Error(result);
  }finally{
   signal.removeEventListener('abort',abort);window.removeEventListener('storage',check);
   if(visibleOnly)document.removeEventListener('visibilitychange',check);
  }
 };
 const disableOptional=message=>{approved=null;reminders=null;coStatus(message);};
 const checkSetup=()=>{if(!stillApproved()){disableOptional('Co-host setup changed. Restart listening to review it.');return false;}return true;};
 coStatus(optionalEnabled||remindersEnabled?'Preparing approved Co-host settings…':$('cohostReminders').checked?'Reminders require continuous listening. Reader only.':'Reader only.');
 player=createPlayback({ledger,session,speak,
 afterCompleted:optionalEnabled||remindersEnabled?async(row,{signal})=>{
  if(!journal||!approved&&!reminders)return;
  try{
   if(!checkSetup())return;
   // A completed audience interaction restarts the quiet timer. Busy ticks
   // consume due optional reminders rather than accumulating stale speech.
   if(reminders)await journal.tickSchedule(session,reminders,{now:Date.now(),interaction:true,busy:true});
   if(approved){
    const outcome=await speakApprovedAnswer(row,{faq:approved,journal,ledger,signal,speak:optionalSpeech});
    if(outcome.kind!=='read')coStatus('Optional FAQ reply: '+outcome.kind+'.');
   }
  }catch{disableOptional('Optional speech stopped: storage or setup error. Reader continues.');}
 }:null,
 waitForWork:$('continuous').checked?async signal=>{
  if(reminders&&journal&&!signal.aborted){
   try{
    if(checkSetup()){
     const result=await maybeSpeakAnnouncement({sessionId:session,config:reminders,journal,ledger,speak:(a,{signal})=>optionalSpeech(a,{signal,visibleOnly:true}),signal,visible:()=>!document.hidden,stillApproved});
     if(result.kind==='blocked'){reminders=null;coStatus('Optional reminders stopped: clock or state error.');}
     else if(result.kind!=='idle')coStatus('Optional reminder: '+(result.reason||result.kind)+'.');
    }
   }catch{disableOptional('Optional speech stopped: storage or setup error. Reader continues.');}
  }
  await waitForWork(signal);
 }:null,onStatus:({state})=>{
  if(state==='waiting')status('Listening. Waiting for new interactions.');
  if(state==='listening')status('Listening.');
  void refresh();
 }});
 const token={paused:false};run=token;controls();
 try{
  await locks.request(lockName(),{ifAvailable:true},async lock=>{
   if(!lock){status('Another tab is listening. Pause that tab before starting here.');return;}
   if(token.paused){status('Paused.');return;}
   const recovered=await ledger.recover(session);
   if(optionalEnabled||remindersEnabled){
    try{
     savedSetup=localStorage.getItem('nooir-cohost-setup-v1');const setup=JSON.parse(savedSetup||'null');
     if(setup?.version!==1||!Array.isArray(setup.faqs)||savedSetup.length>262144||setup.faqs.some(f=>typeof f?.answer!=='string'||f.answer.length>600))throw Error('Missing or invalid setup');
     if(optionalEnabled)approved=compileFaq(setup.faqs,{expand:pronunciation.expand});
     if(remindersEnabled&&setup.announcements?.enabled===true)reminders=compileAnnouncements(setup.announcements);
     journal=createCohostJournal('nooir-integrated-cohost-v1');await journal.db.open();await journal.recover(session);
     if(reminders)await journal.startSchedule(session,Date.now());
     coStatus(approved||reminders?'Approved Co-host settings enabled for this listening run.':'No enabled optional rules. Reader continues.');
    }catch{disableOptional('Co-host setup unavailable. Reader continues.');}
   }
   if(token.paused){status('Paused.');return;}
   status(recovered?'Recovered '+recovered+' unfinished interaction(s). Listening.':'Listening.');
   const outcome=await player.start();
   const messages={idle:'Queue drained or no pending interactions.',paused:'Paused. Unfinished interaction retained.','speech-error':'Speech stopped. Unfinished interaction retained. Check local voice and retry.','storage-error':'Storage error. Playback stopped; start again to recover.','conflict':'Playback conflict. No further events spoken.'};
   status(messages[outcome]||'Playback stopped.');
  });
 }catch(e){status('Cannot start listening: '+(e.name||'Error'));}
 finally{journal?.db.close();if(run===token)run=null;controls();await refresh();}
};
function pauseListening(){if(!run)return;run.paused=true;controls();void player?.pause();}
$('pause').onclick=pauseListening;
window.addEventListener('pagehide',pauseListening);
function adjust(id,delta,label,language){
 const input=$(id);
 const value=Math.round(Math.min(Number(input.max),Math.max(Number(input.min),Number(input.value)+delta))*10)/10;
 input.value=String(value);
 return label+': '+value.toFixed(1)+(language==='ms-MY'?'. Digunakan pada pengumuman seterusnya.':'. Applies to the next announcement.');
}
function commandDispatcher(language){
 const reply=(en,ms)=>language==='ms-MY'?ms:en;
 return createCommandDispatcher({
 pause:()=>{if($('pause').disabled)return reply('Listening is not active or already pausing.','Bacaan tidak aktif atau sedang dijeda.');pauseListening();return reply('Pause requested. Collection is unchanged.','Permintaan jeda dihantar. Pengumpulan interaksi tidak berubah.');},
 resume:()=>{if($('start').disabled)return reply('Start unavailable. Check listening status.','Bacaan tidak dapat dimulakan. Semak status bacaan.');$('start').click();return reply('Start requested. Check listening status.','Permintaan mula dihantar. Semak status bacaan.');},
 faster:()=>adjust('rate',0.1,reply('Speech speed','Kelajuan bacaan'),language),
 slower:()=>adjust('rate',-0.1,reply('Speech speed','Kelajuan bacaan'),language),
 louder:()=>adjust('volume',0.1,reply('Volume','Kelantangan suara'),language),
 quieter:()=>adjust('volume',-0.1,reply('Volume','Kelantangan suara'),language),
 pending:async()=>{const selected=session,c=await ledger.counts(selected);return reply('Queued announcements (all eligible interaction types): '+c.pending+' pending, '+c.speaking+' speaking, '+c.announced+' completed callbacks.','Pengumuman dalam giliran (semua jenis interaksi yang layak): '+c.pending+' belum dibaca, '+c.speaking+' sedang dibaca, '+c.announced+' menerima isyarat selesai.');},
 status:()=>reply($('status').textContent+' '+$('collectionStatus').textContent,
  (run?(run.paused?'Bacaan sedang dijeda.':'Sesi bacaan aktif.'): 'Sesi bacaan tidak aktif.')+' '+(collection?(collection.stopped?'Pengumpulan sedang dihentikan.':'Pengumpulan simulasi aktif.'):'Pengumpulan automatik tidak aktif.')+' Semak status terperinci pada skrin.'),
 help:()=>reply('Pause reading, resume reading, faster, slower, volume up, volume down, pending, status, help. Malay alternatives: berhenti baca, sambung baca, laju sikit, perlahan sikit, kuat sikit, volume turun, berapa belum baca, status bacaan, bantuan.','Arahan yang tersedia: berhenti baca, sambung baca, laju sikit, perlahan sikit, kuat sikit, volume turun, berapa belum baca, status bacaan dan bantuan.')
 });
}
$('commandForm').onsubmit=async event=>{
 event.preventDefault();
 if(!ready||commandBusy||mic||feedback||audioTest)return;
 commandBusy=true;controls();
 try{
  const language=$('responseLanguage').value==='ms-MY'?'ms-MY':'en-US';
  const result=await commandDispatcher(language)({source:'creator-manual',text:$('commandText').value});
  lastResponseLanguage=language;
  lastCommandResponse=result.ok?result.message:result.reason==='unknown-command'?(language==='ms-MY'?'Arahan tidak dikenali. Cuba Bantuan. Tiada tindakan diambil.':'Command not recognized. Try Help. No action taken.'):(language==='ms-MY'?'Arahan tidak tersedia atau gagal. Semak status.':'Command unavailable or failed. Check status.');
  $('commandStatus').lang=language;
  $('commandStatus').textContent=lastCommandResponse;
 }finally{commandBusy=false;controls();}
};
function stopFeedback(){if(feedback){feedback.abort();controls();}}
$('feedbackStop').onclick=stopFeedback;
window.addEventListener('pagehide',stopFeedback);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopFeedback();});
$('feedbackRead').onclick=async()=>{
 if($('feedbackRead').disabled||feedback||run||mic||audioTest)return;
 const controller=new AbortController();feedback=controller;controls();
 $('feedbackStatus').textContent='Checking speech ownership.';
 let outcome='unavailable';
 try{
  await locks.request(lockName(),{ifAvailable:true},async lock=>{
   if(!lock){outcome='owned';return;}
   if(controller.signal.aborted){outcome='cancelled';return;}
   $('feedbackStatus').textContent='Reading command response.';
   outcome=await speakFeedback({synth,Utterance:window.SpeechSynthesisUtterance,text:lastCommandResponse,signal:controller.signal,language:lastResponseLanguage,rate:Number($('rate').value),volume:Number($('volume').value)});
  });
 }catch{outcome='speech-error';}
 finally{
  if(feedback===controller)feedback=null;
  const messages={'owned':'Another tab owns speech. Pause it first.','completed-callback':'Response speech completion callback received.','no-local-voice':'No matching local voice available. Read the text response.','cancelled':'Response stopped.','timeout':'Response timed out.','speech-error':'Response speech failed.','unavailable':'Spoken response unavailable.'};
  $('feedbackStatus').textContent=messages[outcome]||'Response stopped.';
  controls();
 }
};
$('micConsent').checked=false;
$('micStatus').textContent=micSupported?'Browser reports a local recognition API. Installed language support will be checked before capture.':'Local recognition unavailable. Typed commands remain available.';
$('micConsent').onchange=controls;
function cancelMic(){if(mic){mic.abort();controls();}}
$('micCancel').onclick=cancelMic;
window.addEventListener('pagehide',cancelMic);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelMic();});
$('micStart').onclick=async()=>{
 if($('micStart').disabled||mic||run||audioTest)return;
 const controller=new AbortController();mic=controller;controls();
 $('commandText').value='';
 $('micStatus').textContent='Checking microphone ownership and local language availability.';
 let result={kind:'unavailable'};
 try{
  await locks.request(lockName(),{ifAvailable:true},async lock=>{
   if(!lock){result={kind:'playback-owned'};return;}
   if(controller.signal.aborted){result={kind:'cancelled'};return;}
   result=await captureCommand({Recognition,language:$('micLanguage').value,signal:controller.signal,onStatus:text=>{$('micStatus').textContent=text;}});
  });
 }catch{result={kind:'unavailable'};}
 finally{
  if(controller.signal.aborted)result={kind:'cancelled'};
  if(mic===controller)mic=null;
  $('micConsent').checked=false;
  const messages={unsupported:'On-device recognition unsupported. Use typed commands.','language-unavailable':'Local language pack not available. No download or cloud fallback attempted.',unavailable:'Local recognition unavailable. Use typed commands.','recognition-error':'Recognition failed. No command executed.',unknown:'Command not recognized. No action taken.','no-result':'No final command received.',timeout:'Microphone test timed out. No action taken.',cancelled:'Microphone test cancelled.','playback-owned':'Another tab owns playback. Pause that tab before using the microphone.'};
  if(result.kind==='preview'){
   $('commandText').value=result.text;
   $('micStatus').textContent='Recognized command ready for review. Run creator command to apply it.';
  }else $('micStatus').textContent=messages[result.kind]||'No command executed.';
  controls();
  if(result.kind==='preview')$('commandText').focus();
 }
};
function stopAudioTest(){if(audioTest){audioTest.abort();controls();}}
$('audioTestStop').onclick=stopAudioTest;
window.addEventListener('pagehide',stopAudioTest);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudioTest();});
$('audioTestStart').onclick=async()=>{
 if($('audioTestStart').disabled||audioTest||run||mic||feedback)return;
 const controller=new AbortController();audioTest=controller;controls();
 const language=$('audioTestLang').value==='ms-MY'?'ms-MY':'en-US';
 const phrase=language==='ms-MY'?'Hai gaisss! Ini ujian suara Nooir Live. Boleh dengar dengan jelas?':'Hello! This is a Nooir Live audio test. Can you hear me clearly?';
 let result='unavailable';
 $('audioTestStatus').textContent='Checking local speaker and audio ownership…';
 try{
  await locks.request(lockName(),{ifAvailable:true},async lock=>{
   if(!lock){result='owned';return;}
   if(controller.signal.aborted){result='cancelled';return;}
   $('audioTestStatus').textContent='Speaking a test phrase…';
   result=await speakFeedback({synth,Utterance:window.SpeechSynthesisUtterance,text:phrase,language,signal:controller.signal,rate:Number($('rate').value),volume:Number($('volume').value)});
  });
 }catch{result='unavailable';}
 finally{
  if(controller.signal.aborted)result='cancelled';
  lastAudioProbe={language,outcome:result};
  const messages={'completed-callback':'Speech completed. Ask your listener whether the audio was clear.','cancelled':'Audio test stopped.','owned':'Another tab owns audio. Pause it before testing.','no-local-voice':'No matching local voice. Try another language.','timeout':'Audio test timed out.','speech-error':'Audio test failed.','unavailable':'Audio test unavailable.'};
  $('audioTestStatus').textContent=messages[result]||'Audio test stopped.';
  if(audioTest===controller)audioTest=null;controls();
 }
};
loadVoices();if(synth)synth.addEventListener('voiceschanged',loadVoices);
try{
 await ledger.db.open();ready=true; $('queueMode').value='samples';route();await refresh();controls();
 status(!locks?'Web Locks unavailable; playback disabled to prevent concurrent speech.':!synth?'Speech synthesis unavailable. Samples can still be stored.':'Ready. Add samples, then start listening.');
}catch(e){status('Storage unavailable: '+(e.name||'Error'));}
