import {compileFaq} from '../persistence/cohost-faq.mjs';
import {compilePronunciation,readPronunciation} from '../persistence/pronunciation.mjs';
import {compileAnnouncements} from '../persistence/cohost-announcements.mjs';
import {speakFeedback} from '../persistence/feedback.mjs';
const $=id=>document.getElementById(id),key='nooir-cohost-setup-v1',lock='nooir-integrated-feasibility-v1:demo:playback';
const defaults=()=>({version:1,faqs:[],announcements:{enabled:false,quietMinutes:3,intervalMinutes:10,cooldownMinutes:5,maxPerHour:3,viewerThreshold:50,templates:[]}});
let state=defaults(),matched=null,preview=null,validStorage=true;
function validate(s){
 if(!s||s.version!==1||!Array.isArray(s.faqs)||!s.announcements)throw Error('Unsupported setup version');
 compileFaq(s.faqs);compileAnnouncements(s.announcements);
 if(s.faqs.some(f=>f.answer.length>600))throw Error('Answer too long for preview');
 return s;
}
function status(s){$('status').textContent=s;}
function save(next){
 try{
  if(!validStorage)throw Error('Storage requires recovery');
  validate(next);const encoded=JSON.stringify(next);if(encoded.length>262144)throw Error('Setup too large');
  localStorage.setItem(key,encoded);state=next;matched=null;$('previewFaq').disabled=true;status('Saved on this device.');return true;
 }catch{status('Could not save. Existing setup unchanged. Check input or browser storage.');return false;}
}
function select(id,entries,selected,label){
 const node=$(id);node.replaceChildren(new Option(label,''));
 for(const e of entries)node.add(new Option((e.question||e.text).slice(0,100),e.id));
 node.value=selected||'';
}
function loadFaq(id=''){
 const item=state.faqs.find(x=>x.id===id);select('faqSelect',state.faqs,id,'New FAQ');
 $('question').value=item?.question||'';$('aliases').value=item?.aliases.join('\n')||'';$('answer').value=item?.answer||'';$('faqLang').value=item?.lang||'ms-MY';$('removeFaq').disabled=!item;
}
function loadAnnouncement(id=''){
 const item=state.announcements.templates.find(x=>x.id===id);select('announcementSelect',state.announcements.templates,id,'New message');
 $('announcement').value=item?.text||'';$('announcementLang').value=item?.lang||'ms-MY';$('trigger').value=item?.triggers[0]||'quiet';$('removeAnnouncement').disabled=!item;
}
function loadRules(){
 const a=state.announcements;$('enabled').checked=a.enabled;
 for(const [id,field] of [['quiet','quietMinutes'],['interval','intervalMinutes'],['cooldown','cooldownMinutes'],['maxPerHour','maxPerHour'],['threshold','viewerThreshold']])$(id).value=a[field];
}
function rules(){return {enabled:$('enabled').checked,quietMinutes:$('quiet').valueAsNumber,intervalMinutes:$('interval').valueAsNumber,cooldownMinutes:$('cooldown').valueAsNumber,maxPerHour:$('maxPerHour').valueAsNumber,viewerThreshold:$('threshold').valueAsNumber,templates:state.announcements.templates};}
$('faqSelect').onchange=()=>loadFaq($('faqSelect').value);
$('announcementSelect').onchange=()=>loadAnnouncement($('announcementSelect').value);
$('newFaq').onclick=()=>loadFaq();$('newAnnouncement').onclick=()=>loadAnnouncement();
$('exampleFaq').onclick=()=>{loadFaq();$('question').value='Ada lampu tak?';$('aliases').value='Boleh baca dalam gelap?\nDoes it have a light?';$('answer').value='Model contoh ini perlukan lampu luar untuk membaca dalam gelap.';};
$('exampleAnnouncement').onclick=()=>{loadAnnouncement();$('announcement').value='Gaisss, jangan lupa follow tau!';};
$('saveFaq').onclick=()=>{
 const id=$('faqSelect').value||crypto.randomUUID(),old=state.faqs.find(x=>x.id===id);
 const entry={...old,id,question:$('question').value.trim(),aliases:$('aliases').value.split('\n').map(x=>x.trim()).filter(Boolean),answer:$('answer').value.trim(),lang:$('faqLang').value,enabled:true};
 if(save({...state,faqs:[...state.faqs.filter(x=>x.id!==id),entry]}))loadFaq(id);
};
$('removeFaq').onclick=()=>{if(save({...state,faqs:state.faqs.filter(x=>x.id!==$('faqSelect').value)}))loadFaq();};
$('saveAnnouncement').onclick=()=>{
 const id=$('announcementSelect').value||crypto.randomUUID(),old=state.announcements.templates.find(x=>x.id===id);
 const entry={...old,id,text:$('announcement').value.trim(),lang:$('announcementLang').value,enabled:true,triggers:[$('trigger').value,'manual']};
 if(save({...state,announcements:{...state.announcements,templates:[...state.announcements.templates.filter(x=>x.id!==id),entry]}}))loadAnnouncement(id);
};
$('removeAnnouncement').onclick=()=>{if(save({...state,announcements:{...state.announcements,templates:state.announcements.templates.filter(x=>x.id!==$('announcementSelect').value)}}))loadAnnouncement();};
$('saveRules').onclick=()=>{if(save({...state,announcements:rules()}))loadRules();};
$('match').onclick=()=>{
 let dictionary;try{dictionary=compilePronunciation(readPronunciation(localStorage));}catch{dictionary=null;}
 matched=compileFaq(state.faqs,{expand:dictionary?.expand||((s)=>s)}).match($('viewerQuestion').value,{now:Date.now()});
 $('matchResult').textContent=matched.kind==='answer'?matched.text:'No unique approved answer. Read the viewer question normally.';
 $('matchResult').lang=matched.kind==='answer'?matched.lang:'en-US';$('previewFaq').disabled=matched.kind!=='answer'||!!preview;
};
$('viewerQuestion').oninput=()=>{matched=null;$('matchResult').textContent='Question changed; find answer again.';$('previewFaq').disabled=true;};
async function speak(text,language){
 if(preview)return;
 if(!navigator.locks||!window.speechSynthesis){$('speechStatus').textContent='Local speech or exclusive audio ownership unavailable.';return;}
 const controller=new AbortController();preview=controller;$('stopPreview').disabled=false;$('previewFaq').disabled=true;$('previewAnnouncement').disabled=true;
 try{
  await navigator.locks.request(lock,{ifAvailable:true},async owner=>{
   if(!owner){$('speechStatus').textContent='Reader audio is busy. Try again when it is idle.';return;}
   $('speechStatus').textContent='Previewing approved text…';
   const result=await speakFeedback({synth:window.speechSynthesis,Utterance:window.SpeechSynthesisUtterance,text,language,signal:controller.signal});
   $('speechStatus').textContent=result==='completed-callback'?'Speech completed callback.':result==='no-local-voice'?'No local voice for the selected language.':'Preview: '+result;
  });
 }catch{$('speechStatus').textContent='Speech preview unavailable.';}
 finally{preview=null;$('stopPreview').disabled=true;$('previewAnnouncement').disabled=false;$('previewFaq').disabled=matched?.kind!=='answer';}
}
$('previewFaq').onclick=()=>{if(matched?.kind==='answer')void speak(matched.text,matched.lang);};
$('previewAnnouncement').onclick=()=>void speak($('announcement').value,$('announcementLang').value);
$('stopPreview').onclick=()=>preview?.abort();
window.addEventListener('pagehide',()=>preview?.abort());
$('export').onclick=()=>{$('backup').value=JSON.stringify(state,null,2);};
$('import').onclick=()=>{
 try{
  const incoming=validate(JSON.parse($('backup').value));
  if(!confirm('Replace local Co-host setup? Imported entries and automatic rules will be disabled until reviewed.'))return;
  const next={version:1,faqs:incoming.faqs.map(e=>({...e,enabled:false})),announcements:{...incoming.announcements,enabled:false,templates:incoming.announcements.templates.map(e=>({...e,enabled:false}))}};
  const wasValid=validStorage;validStorage=true;
  if(save(next)){loadFaq();loadAnnouncement();loadRules();}else validStorage=wasValid;
 }catch{status('Invalid configuration. Existing setup unchanged.');}
};
try{const raw=localStorage.getItem(key);if(raw){if(raw.length>262144)throw Error('Too large');state=validate(JSON.parse(raw));}status('Ready. Setup is local; automatic speech is not connected.');}
catch{validStorage=false;status('Saved setup could not be loaded. Import a reviewed backup to replace it.');}
loadFaq();loadAnnouncement();loadRules();
