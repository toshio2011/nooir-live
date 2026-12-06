import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {startFixtureRelay} from '../persistence/fixture-relay.mjs';
import {startHarness} from '../persistence/relay-harness-server.mjs';
import {readFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,firefox,webkit} from 'playwright';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const root=new URL('../../',import.meta.url);
const files=new Map([
 ['/experiments/browser/','experiments/browser/index.html'],
 ['/experiments/browser/index.html','experiments/browser/index.html'],
 ['/experiments/browser/manifest.webmanifest','experiments/browser/manifest.webmanifest'],
 ['/experiments/browser/icon.svg','experiments/browser/icon.svg'],
 ['/experiments/browser/sw.js','experiments/browser/sw.js'],
 ['/experiments/persistence/browser.html','experiments/persistence/browser.html'],
 ['/experiments/persistence/integrated.html','experiments/persistence/integrated.html'],
 ['/experiments/persistence/integrated.mjs','experiments/persistence/integrated.mjs'],
 ['/experiments/persistence/playback.mjs','experiments/persistence/playback.mjs'],
 ['/experiments/persistence/ledger.mjs','experiments/persistence/ledger.mjs'],
 ['/experiments/persistence/node_modules/dexie/dist/dexie.mjs','experiments/persistence/node_modules/dexie/dist/dexie.mjs']
]);
for(const name of ['normalize.mjs','delivery.mjs','replay.mjs','commands.mjs','recognition.mjs','feedback.mjs','fixture-client.mjs','relay-poller.mjs'])files.set('/experiments/persistence/'+name,'experiments/persistence/'+name);
for(const name of ['cohost-faq.mjs','cohost-announcements.mjs','cohost-speech-plan.mjs','cohost-journal.mjs','cohost-answer.mjs','cohost-idle.mjs','pronunciation.mjs'])files.set('/experiments/persistence/'+name,'experiments/persistence/'+name);
for(const name of ['index.html','cohost-setup.mjs'])files.set('/experiments/cohost/'+name,'experiments/cohost/'+name);
const pwaAssets=['cohost-faq.mjs','cohost-announcements.mjs','cohost-speech-plan.mjs','cohost-journal.mjs','cohost-answer.mjs','cohost-idle.mjs','pronunciation.mjs','cohost/index.html','cohost/cohost-setup.mjs','feedback.mjs','recognition.mjs','commands.mjs','normalize.mjs','delivery.mjs','replay.mjs','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','integrated.mjs','ledger.mjs','playback.mjs','pwa.mjs','sw.js','vendor/dexie.mjs','DEXIE-LICENSE.txt','DEXIE-NOTICE.txt'];
for(const asset of pwaAssets)files.set('/demo/'+asset,'experiments/pwa/dist/'+asset);
files.set('/demo/','experiments/pwa/dist/index.html');
let server,origin;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname,file=files.get(path);
  if(!file){res.writeHead(404).end();return;}
  try{
   const type=file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.webmanifest')?'application/manifest+json':file.endsWith('.png')?'image/png':file.endsWith('.txt')?'text/plain; charset=utf-8':'text/javascript; charset=utf-8';
   res.writeHead(200,{'Content-Type':type});res.end(await readFile(new URL(file,root)));
  }catch{res.writeHead(500).end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 origin='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));});

const expected=async(page,selector,pattern)=>{await page.waitForFunction(({selector,pattern})=>new RegExp(pattern).test(document.querySelector(selector)?.textContent||''),{selector,pattern:pattern.source});};
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 test(name+': actual DOM speech controls with mocked synthesis',async t=>{
  const browser=await engine.launch();t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.addInitScript(()=>{
   const voice={name:'Local test voice',lang:'en-US',voiceURI:'local',localService:true,default:true};
   const utterances=[];
   Object.defineProperty(window,'__testSpeech',{value:utterances});
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[voice],addEventListener(){},speak(u){utterances.push(u);},cancel(){}}});
   Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text;}}});
  });
  await page.goto(origin+'/experiments/browser/');
  await page.getByRole('button',{name:'Add six simulated interactions'}).click();
  await expected(page,'#counts',/Pending: 6; completed callbacks: 0/);
  assert.equal(await page.evaluate(()=>window.__testSpeech.length),0);
  await page.getByRole('button',{name:'Start or resume speech'}).click();
  await page.getByRole('button',{name:'Pause speech'}).click();
  await page.evaluate(()=>window.__testSpeech[0].onend());
  await expected(page,'#counts',/Pending: 6; completed callbacks: 0/);
  await page.getByRole('button',{name:'Start or resume speech'}).click();
  for(let i=0;i<6;i++)await page.evaluate(()=>window.__testSpeech.at(-1).onend());
  await expected(page,'#counts',/Pending: 0; completed callbacks: 6/);
 });
 test(name+': native IndexedDB survives reload and interrupted claim',async t=>{
  const browser=await engine.launch();t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(origin+'/experiments/persistence/browser.html');
  await expected(page,'#counts',/Pending: 0; Claimed: 0; Completed: 0; Total: 0/);
  await page.getByRole('button',{name:'Add sample interaction'}).click();
  await expected(page,'#counts',/Pending: 1; Claimed: 0; Completed: 0; Total: 1/);
  await page.getByRole('button',{name:'Claim next interaction'}).click();
  await expected(page,'#counts',/Pending: 0; Claimed: 1; Completed: 0; Total: 1/);
  await page.reload();
  await expected(page,'#counts',/Pending: 0; Claimed: 1; Completed: 0; Total: 1/);
  await page.getByRole('button',{name:'Recover interrupted claim'}).click();
  await expected(page,'#counts',/Pending: 1; Claimed: 0; Completed: 0; Total: 1/);
  await page.getByRole('button',{name:'Claim next interaction'}).click();
  await expected(page,'#counts',/Pending: 0; Claimed: 1/);
  await page.getByRole('button',{name:'Mark claimed interaction complete (simulation)'}).click();
  await expected(page,'#counts',/Pending: 0; Claimed: 0; Completed: 1; Total: 1/);
  await page.reload();
  await expected(page,'#counts',/Pending: 0; Claimed: 0; Completed: 1; Total: 1/);
 });
}
test('Chromium: automated accessibility checks on all three experiment pages',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:667}});
 for(const path of ['/experiments/browser/','/experiments/persistence/browser.html','/experiments/persistence/integrated.html']){
  await page.goto(origin+path);
  if(path.endsWith('/browser.html'))await expected(page,'#message',/Ready/);
  if(path.endsWith('/integrated.html'))await expected(page,'#status',/Ready/);
  await page.addScriptTag({path:require.resolve('axe-core')});
  const result=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
  assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],path);
 }
});

async function mockVoices(context){
 await context.addInitScript(()=>{
  const voices=[{name:'English test',lang:'en-US',voiceURI:'en',localService:true,default:true},{name:'Malay test',lang:'ms-MY',voiceURI:'ms',localService:true}];
  const spoken=[];
  Object.defineProperty(window,'__testSpeech',{value:spoken});
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>voices,addEventListener(){},speak(u){spoken.push(u);},cancel(){}}});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text;}}});
 });
}
async function waitSpeech(page,n){
 await page.waitForFunction(n=>window.__testSpeech.length===n,n);
}
async function showPanel(page,name){
 const link=page.getByRole('link',{name,exact:true});
 if(await link.getAttribute('aria-current')!=='page'){
  await link.click();
  await page.waitForFunction(name=>Array.from(document.querySelectorAll('[data-route]')).some(a=>a.textContent===name&&a.getAttribute('aria-current')==='page'),name);
 }
}
const demoPath='/experiments/persistence/integrated.html';
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 test(name+': integrated ledger and speech survive reload without silent acknowledgment',async t=>{
  const browser=await engine.launch();t.after(()=>browser.close());
  const context=await browser.newContext();await mockVoices(context);
  const page=await context.newPage();
  await page.goto(origin+demoPath);
  await expected(page,'#status',/Ready/);
  await showPanel(page,'Activity');await page.getByRole('button',{name:'Add six sample interactions'}).click();
  await expected(page,'#counts',/Pending: 6; Speaking: 0; Completed: 0; Total: 6/);
  await page.getByRole('button',{name:'Start or resume listening'}).click();
  await waitSpeech(page,1);
  const firstText=await page.evaluate(()=>window.__testSpeech[0].text);
  await page.reload();
  await expected(page,'#counts',/Pending: 5; Speaking: 1; Completed: 0; Total: 6/);
  await page.getByRole('button',{name:'Start or resume listening'}).click();
  await waitSpeech(page,1);
  assert.equal(await page.evaluate(()=>window.__testSpeech[0].text),firstText);
  for(let i=1;i<=6;i++){
   await waitSpeech(page,i);
   await page.evaluate(()=>window.__testSpeech.at(-1).onend());
  }
  await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 6; Total: 6/);
  await expected(page,'#status',/Queue drained/);
  const spoken=await page.evaluate(()=>window.__testSpeech.map(u=>({text:u.text,lang:u.lang})));
  assert.equal(spoken[1].lang,'ms-MY');assert.equal(spoken[0].text,spoken[4].text);
  await page.reload();
  await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 6; Total: 6/);
 });
}
test('Chromium: competing tab cannot recover or speak an owned queue; pause releases lock',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const a=await context.newPage(),b=await context.newPage();
 await a.goto(origin+demoPath);await b.goto(origin+demoPath);
 await expected(a,'#status',/Ready/);await expected(b,'#status',/Ready/);
 await showPanel(a,'Activity');await a.getByRole('button',{name:'Add six sample interactions'}).click();
 await expected(a,'#counts',/Pending: 6/);
 await a.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(a,1);
 await b.getByRole('button',{name:'Start or resume listening'}).click();
 await expected(b,'#status',/Another tab is listening/);
 assert.equal(await b.evaluate(()=>window.__testSpeech.length),0);
 await expected(b,'#counts',/Pending: 5; Speaking: 1; Completed: 0; Total: 6/);
 await a.getByRole('button',{name:'Pause listening'}).click();
 await expected(a,'#counts',/Pending: 6; Speaking: 0; Completed: 0; Total: 6/);
 await a.waitForFunction(()=>!document.querySelector('#start').disabled);
 await b.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(b,1);
 assert.equal(await b.evaluate(()=>window.__testSpeech[0].text),await a.evaluate(()=>window.__testSpeech[0].text));
 await b.getByRole('button',{name:'Pause listening'}).click();
 await expected(b,'#counts',/Pending: 6; Speaking: 0; Completed: 0; Total: 6/);
});

test('Chromium: packaged PWA loads offline, retains events and accepts local samples',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();
 await page.goto(origin+'/demo/index.html');
 await expected(page,'#status',/Ready/);
 await expected(page,'#offline',/Offline shell cached/);
 await page.reload();
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const manifest=await page.evaluate(async()=>await (await fetch('./manifest.webmanifest')).json());
 assert.equal(manifest.display,'standalone');
 for(const size of [192,512]){
  const icon=manifest.icons.find(i=>i.sizes===size+'x'+size);
  assert.ok(icon);
  const dimensions=await page.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight];},icon.src);
  assert.deepEqual(dimensions,[size,size]);
 }
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add six sample interactions'}).click();
 await expected(page,'#counts',/Pending: 6; Speaking: 0; Completed: 0; Total: 6/);
 await context.setOffline(true);
 assert.equal(new URL(page.url()).hash,'#activity');
 await page.reload();
 await expected(page,'#network',/Network: offline/);
 assert.equal(await page.getByRole('link',{name:'Activity',exact:true}).getAttribute('aria-current'),'page');
 await expected(page,'#counts',/Pending: 6; Speaking: 0; Completed: 0; Total: 6/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add six sample interactions'}).click();
 await expected(page,'#counts',/Pending: 12; Speaking: 0; Completed: 0; Total: 12/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 await page.getByRole('button',{name:'Pause listening'}).click();
 await expected(page,'#counts',/Pending: 12; Speaking: 0; Completed: 0; Total: 12/);
 await page.reload();
 await expected(page,'#counts',/Pending: 12; Speaking: 0; Completed: 0; Total: 12/);
});

test('Chromium: 10000 durable events retain identity, order and recovery across reload', {timeout:240000},async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();const page=await context.newPage();
 await page.goto(origin+'/experiments/persistence/browser.html');
 await expected(page,'#message',/Ready/);
 const first=await page.evaluate(async()=>{
  const {createLedger}=await import('./ledger.mjs');
  const ledger=createLedger('nooir-native-stress-v1'),sessionId='stress';
  try{
   for(let i=0;i<10000;i++){
    const r=await ledger.receive({sessionId,eventId:String(i),text:'Identical sample text'});
    if(r.duplicate)throw Error('unexpected duplicate '+i);
   }
   for(let i=0;i<5000;i++){
    const r=await ledger.claimNext(sessionId);
    if(r?.eventId!==String(i)||!await ledger.settle(sessionId,r.seq,r.attempt,'announced'))throw Error('order or acknowledgment '+i);
   }
   const interrupted=await ledger.claimNext(sessionId);
   if(interrupted?.eventId!=='5000')throw Error('wrong interrupted event');
   return {counts:await ledger.counts(sessionId),attempt:interrupted.attempt,seq:interrupted.seq};
  }finally{ledger.db.close();}
 });
 assert.deepEqual(first.counts,{pending:4999,speaking:1,announced:5000,total:10000});
 await page.reload();await expected(page,'#message',/Ready/);
 const last=await page.evaluate(async first=>{
  const {createLedger}=await import('./ledger.mjs');
  const ledger=createLedger('nooir-native-stress-v1'),sessionId='stress';
  try{
   if(await ledger.recover(sessionId)!==1)throw Error('recovery count');
   if(await ledger.settle(sessionId,first.seq,first.attempt,'announced'))throw Error('stale acknowledgment accepted');
   for(let i=0;i<10000;i+=100){
    const r=await ledger.receive({sessionId,eventId:String(i),text:'Identical sample text'});
    if(!r.duplicate)throw Error('duplicate lost '+i);
   }
   for(let i=5000;i<10000;i++){
    const r=await ledger.claimNext(sessionId);
    if(r?.eventId!==String(i)||!await ledger.settle(sessionId,r.seq,r.attempt,'announced'))throw Error('order or acknowledgment '+i);
   }
   if(await ledger.claimNext(sessionId)!==null)throw Error('unexpected residual event');
   return await ledger.counts(sessionId);
  }finally{ledger.db.close();}
 },first);
 assert.deepEqual(last,{pending:0,speaking:0,announced:10000,total:10000});
});

test('Chromium: integrated adaptive rate and privacy-limited device report',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+demoPath);
 await expected(page,'#status',/Ready/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add six sample interactions'}).click();
 await expected(page,'#counts',/Pending: 6; Speaking: 0/);
 await showPanel(page,'Settings');await page.getByRole('checkbox',{name:'Adaptive speed (optional)'}).check();
 await page.locator('#pitch').fill('1.3');
 await page.locator('#maxRate').fill('1.2');
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 const first=await page.evaluate(()=>({rate:window.__testSpeech[0].rate,pitch:window.__testSpeech[0].pitch}));
 assert.deepEqual(first,{rate:1.2,pitch:1.3});
 await page.evaluate(()=>window.__testSpeech[0].onend());await waitSpeech(page,2);
 assert.equal(await page.evaluate(()=>window.__testSpeech[1].rate),1);
 await page.getByRole('button',{name:'Pause listening'}).click();
 await expected(page,'#counts',/Pending: 5; Speaking: 0; Completed: 1; Total: 6/);
 await showPanel(page,'Help');await page.getByLabel('Was speech audible?').selectOption('not-tested');
 await showPanel(page,'Help');await page.getByRole('button',{name:'Generate test report'}).click();
 const raw=await page.locator('#reportText').inputValue(),report=JSON.parse(raw);
 assert.equal(report.heard,'not-tested');assert.equal(report.counts.announced,1);
 assert.deepEqual(report.localVoiceLanguages,['en-US','ms-MY']);
 assert.ok(report.events.some(e=>e.kind==='speech-completed-callback'));
 assert.ok(report.events.some(e=>e.kind==='speech-aborted'));
 assert.ok(!raw.includes('Aina says hello'));assert.ok(!raw.includes('Mira'));
});

test('Chromium: missing Malay local voice retains interaction and permits explicit fallback',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();
 await context.addInitScript(()=>{
  const voices=[{name:'English local',lang:'en-US',voiceURI:'en',localService:true},{name:'Malay remote',lang:'ms-MY',voiceURI:'remote',localService:false}];
  const spoken=[];
  Object.defineProperty(window,'__testSpeech',{value:spoken});
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>voices,addEventListener(){},speak(u){spoken.push(u);},cancel(){}}});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text;}}});
 });
 const page=await context.newPage();await page.goto(origin+demoPath);
 await expected(page,'#status',/Ready/);
 await expected(page,'#voiceCapabilities',/English: available; Malay: not reported/);
 assert.equal(await page.locator('#voice option[value="remote"]').count(),0);
 await showPanel(page,'Activity');await page.getByRole('button',{name:"Add English sample"}).click();
 await expected(page,'#counts',/Pending: 1; Speaking: 0/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add Malay sample'}).click();
 await expected(page,'#counts',/Pending: 2; Speaking: 0/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 await page.evaluate(()=>window.__testSpeech[0].onend());
 await expected(page,'#status',/Speech stopped/);
 await expected(page,'#counts',/Pending: 1; Speaking: 0; Completed: 1; Total: 2/);
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),1);
 await showPanel(page,'Settings');await page.getByLabel('Local voice',{exact:true}).selectOption('en');
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,2);
 assert.equal(await page.evaluate(()=>window.__testSpeech[1].voice.voiceURI),'en');
 await page.evaluate(()=>window.__testSpeech[1].onend());
 await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 2; Total: 2/);
});

test('Chromium: packaged ordered simulation detects gap, survives reload and collects while paused',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');
 await expected(page,'#status',/Ready/);
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');
 await expected(page,'#streamCounts',/Committed: 0/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Receive next simulated event'}).click();
 await expected(page,'#streamCounts',/Committed: 1; Highest seen: 1; Replay needed: no; Receipts: 1/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Simulate missing delivery'}).click();
 await expected(page,'#streamCounts',/Committed: 1; Highest seen: 3; Replay needed: yes/);
 await page.reload();await expected(page,'#status',/Ready/);
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');
 await expected(page,'#streamCounts',/Committed: 1; Highest seen: 3; Replay needed: yes/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Replay missing deliveries'}).click();
 await expected(page,'#streamCounts',/Committed: 3; Highest seen: 3; Replay needed: no; Receipts: 3; Open gift streaks: 0/);
 await expected(page,'#counts',/Pending: 2; Speaking: 0; Completed: 0; Total: 2/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 await page.getByRole('button',{name:'Pause listening'}).click();
 await expected(page,'#counts',/Pending: 2; Speaking: 0; Completed: 0; Total: 2/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Receive next simulated event'}).click();
 await expected(page,'#counts',/Pending: 3; Speaking: 0; Completed: 0; Total: 3/);
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),1);
 await page.getByRole('button',{name:'Start or resume listening'}).click();
 for(let i=2;i<=4;i++){await waitSpeech(page,i);await page.evaluate(()=>window.__testSpeech.at(-1).onend());}
 await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 3; Total: 3/);
 await expected(page,'#status',/Queue drained/);
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('samples');
 await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 0; Total: 0/);
});

test('Chromium: bounded automatic collection continues independently of speech pause', {timeout:30000},async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');
 await expected(page,'#status',/Ready/);
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Receive next simulated event'}).click();
 await expected(page,'#counts',/Pending: 1; Speaking: 0/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 await page.getByRole('button',{name:'Pause listening'}).click();
 await expected(page,'#counts',/Pending: 1; Speaking: 0/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Start simulated collection'}).click();
 await expected(page,'#collectionStatus',/Collecting up to 12/);
 await expected(page,'#streamCounts',/Committed: (?:[3-9]|1[0-3]);/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Stop simulated collection'}).click();
 await expected(page,'#collectionStatus',/Collection stopped\./);
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),1);
 const before=await page.locator('#streamCounts').textContent();
 await page.waitForTimeout(1200);
 assert.equal(await page.locator('#streamCounts').textContent(),before);
 await page.reload();await expected(page,'#status',/Ready/);
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');
 await expected(page,'#streamCounts',new RegExp(before.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&')));
 await expected(page,'#collectionStatus',/Collection stopped/);
});

test('Chromium: continuous listening resumes for newly committed cross-tab deliveries and releases ownership on idle pause', {timeout:30000},async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const listener=await context.newPage(),collector=await context.newPage();
 for(const page of [listener,collector]){
  await page.goto(origin+'/demo/index.html');
  await expected(page,'#status',/Ready/);
  await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');
 }
 await listener.getByLabel('Keep listening when the queue is empty').check();
 await listener.getByRole('button',{name:'Start or resume listening'}).click();
 await expected(listener,'#status',/Waiting for new interactions/);
 await collector.getByRole('button',{name:'Start or resume listening'}).click();
 await expected(collector,'#status',/Another tab is listening/);
 await showPanel(collector,'Activity');await collector.getByRole('button',{name:'Receive next simulated event'}).click();
 await waitSpeech(listener,1);
 await listener.evaluate(()=>window.__testSpeech.at(-1).onend());
 await expected(listener,'#counts',/Pending: 0; Speaking: 0; Completed: 1; Total: 1/);
 await expected(listener,'#status',/Waiting for new interactions/);
 await showPanel(collector,'Activity');await collector.getByRole('button',{name:'Receive next simulated event'}).click();
 await expected(collector,'#streamCounts',/Committed: 2/);
 await showPanel(collector,'Activity');await collector.getByRole('button',{name:'Receive next simulated event'}).click();
 await waitSpeech(listener,2);
 await listener.evaluate(()=>window.__testSpeech.at(-1).onend());
 await expected(listener,'#status',/Waiting for new interactions/);
 await listener.getByRole('button',{name:'Pause listening'}).click();
 await expected(listener,'#status',/Paused/);
 await showPanel(collector,'Activity');await collector.getByRole('button',{name:'Receive next simulated event'}).click();
 await expected(collector,'#counts',/Pending: 1; Speaking: 0; Completed: 2; Total: 3/);
 await collector.getByRole('button',{name:'Start or resume listening'}).click();
 await waitSpeech(collector,1);
 await collector.evaluate(()=>window.__testSpeech.at(-1).onend());
 await expected(collector,'#counts',/Pending: 0; Speaking: 0; Completed: 3; Total: 3/);
 assert.equal(await listener.evaluate(()=>window.__testSpeech.length),2);
});

test('Chromium: packaged history renders literal text, filters states and isolates simulator queues',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await page.evaluate(async()=>{
  const {createLedger}=await import('/demo/ledger.mjs');
  const l=createLedger('nooir-integrated-feasibility-v1');
  try{for(let i=0;i<21;i++)await l.receive({sessionId:'demo',eventId:'history-'+i,text:'<b>literal '+i+'</b>'});}finally{l.db.close();}
 });
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Refresh interaction history'}).click();
 await expected(page,'#historyStatus',/20 interactions shown/);
 assert.equal(await page.locator('#historyItems li').count(),20);
 assert.equal(await page.locator('#historyItems b').count(),0);
 assert.ok((await page.locator('#historyItems').textContent()).includes('<b>literal 20</b>'));
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Show older interactions'}).click();
 await expected(page,'#historyStatus',/1 interactions shown/);
 await showPanel(page,'Activity');await page.getByLabel('Playback status').selectOption('announced');
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Refresh interaction history'}).click();
 await expected(page,'#historyStatus',/0 interactions shown/);
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');
 await showPanel(page,'Activity');await page.getByLabel('Playback status').selectOption('all');
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Receive next simulated event'}).click();
 await expected(page,'#streamCounts',/Committed: 1/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Refresh interaction history'}).click();
 await expected(page,'#historyReceipts',/Unique delivery receipts: 1; Stored: 1/);
 assert.equal(await page.locator('#historyItems li').count(),1);
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),0);
 await page.reload();await expected(page,'#status',/Ready/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Refresh interaction history'}).click();
 await expected(page,'#historyStatus',/20 interactions shown/);
});

test('Chromium: bilingual typed creator commands use real controls; audience text never dispatches',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 async function command(text,pattern){await showPanel(page,'Assistant');await page.getByLabel('Your command').fill(text);await showPanel(page,'Assistant');await page.getByRole('button',{name:'Run creator command'}).click();await expected(page,'#commandStatus',pattern);}
 await command('Laju sikit',/Speech speed: 1.1/);
 assert.equal(await page.locator('#rate').inputValue(),'1.1');
 await command('Perlahan sikit',/Speech speed: 1.0/);
 await command('Kuat sikit',/Volume: 0.8/);
 await command('Volume turun',/Volume: 0.7/);
 await command('delete history',/No action taken/);
 await page.evaluate(async()=>{
  const {createLedger}=await import('/demo/ledger.mjs');
  const l=createLedger('nooir-integrated-feasibility-v1');
  try{await l.receive({sessionId:'demo',eventId:'command-like-chat',text:'pause reading'});}finally{l.db.close();}
 });
 await command('Berapa komen belum baca?',/1 pending/);
 await command('Sambung baca',/Start requested/);
 await waitSpeech(page,1);
 assert.equal(await page.evaluate(()=>window.__testSpeech[0].text),'pause reading');
 await page.evaluate(()=>window.__testSpeech[0].onend());
 await expected(page,'#counts',/Completed: 1; Total: 1/);
 await page.getByLabel('Keep listening when the queue is empty').check();
 await command('Resume reading',/Start requested/);
 await expected(page,'#status',/Waiting for new interactions/);
 await command('Berhenti baca',/Pause requested/);
 await expected(page,'#status',/Paused/);
});

test('Chromium: local microphone preview requires consent, excludes playback, and never auto-dispatches',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 await context.addInitScript(()=>{
  class Recognition{
   static async available(options){return options.processLocally?'available':'unavailable';}
   processLocally=false;
   start(){window.__recognizer=this;}
   abort(){this.onend?.();}
  }
  Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:Recognition});
 });
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await showPanel(page,'Assistant');
 assert.equal(await page.getByRole('button',{name:'Speak one command'}).isDisabled(),true);
 await page.getByLabel('I agree to use the microphone for a one-command local recognition test.').check();
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Speak one command'}).click();
 await page.waitForFunction(()=>!!window.__recognizer);
 assert.equal(await page.getByRole('button',{name:'Start or resume listening'}).isDisabled(),true);
 assert.equal(await page.getByRole('button',{name:'Run creator command'}).isDisabled(),true);
 await page.evaluate(()=>window.__recognizer.onresult({resultIndex:0,results:[Object.assign([{transcript:'Laju sikit'}],{isFinal:true})]}));
 await expected(page,'#micStatus',/ready for review/);
 assert.equal(await page.locator('#rate').inputValue(),'1');
 assert.equal(await page.getByLabel('Your command').inputValue(),'Laju sikit');
 assert.equal(await page.getByRole('button',{name:'Speak one command'}).isDisabled(),true);
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Run creator command'}).click();
 await expected(page,'#commandStatus',/Speech speed: 1.1/);
 assert.equal(await page.locator('#rate').inputValue(),'1.1');
});

test('Chromium: spoken command feedback is explicit, exclusive and does not acknowledge audience events',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage(),other=await context.newPage();
 for(const p of [page,other]){await p.goto(origin+'/demo/index.html');await expected(p,'#status',/Ready/);}
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add English sample'}).click();
 await expected(page,'#counts',/Pending: 1; Speaking: 0; Completed: 0/);
 await showPanel(page,'Assistant');await page.getByLabel('Your command').fill('pending');
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Run creator command'}).click();
 await expected(page,'#commandStatus',/1 pending/);
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),0);
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Read command response aloud'}).click();await waitSpeech(page,1);
 assert.equal(await page.getByRole('button',{name:'Start or resume listening'}).isDisabled(),true);
 await other.getByRole('button',{name:'Start or resume listening'}).click();await expected(other,'#status',/Another tab is listening/);
 assert.ok((await page.evaluate(()=>window.__testSpeech[0].text)).includes('1 pending'));
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Stop command response'}).click();await expected(page,'#feedbackStatus',/Response stopped/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Refresh queue counts'}).click();await expected(page,'#counts',/Pending: 1; Speaking: 0; Completed: 0/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,2);
 await page.evaluate(()=>window.__testSpeech.at(-1).onend());
 await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 1/);
});

test('Chromium: Malay command response keeps its language even if next-command selection changes',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add English sample'}).click();await expected(page,'#counts',/Pending: 1/);
 await showPanel(page,'Assistant');await page.getByLabel('Command response language').selectOption('ms-MY');
 await showPanel(page,'Assistant');await page.getByLabel('Your command').fill('how many pending?');
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Run creator command'}).click();
 await expected(page,'#commandStatus',/1 belum dibaca/);
 assert.equal(await page.locator('#commandStatus').getAttribute('lang'),'ms-MY');
 await showPanel(page,'Assistant');await page.getByLabel('Command response language').selectOption('en-US');
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Read command response aloud'}).click();
 await waitSpeech(page,1);
 assert.equal(await page.evaluate(()=>window.__testSpeech[0].lang),'ms-MY');
 assert.ok((await page.evaluate(()=>window.__testSpeech[0].text)).includes('1 belum dibaca'));
 await page.evaluate(()=>window.__testSpeech[0].onend());await expected(page,'#feedbackStatus',/completion callback/);
 await showPanel(page,'Assistant');await page.getByLabel('Your command').fill('Laju sikit');
 await showPanel(page,'Assistant');await page.getByRole('button',{name:'Run creator command'}).click();
 await expected(page,'#commandStatus',/Speech speed: 1.1/);
 assert.equal(await page.locator('#commandStatus').getAttribute('lang'),'en-US');
 await expected(page,'#counts',/Pending: 1; Speaking: 0; Completed: 0/);
});

test('Chromium: creator dashboard mobile reflow, desktop layout, real counters and accessible themes', {timeout:60000},async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'light'});await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 assert.equal(await page.locator('#statPending').textContent(),'0');
 assert.equal(await page.getByRole('navigation',{name:'Main navigation'}).count(),1);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add six sample interactions'}).click();await expected(page,'#counts',/Pending: 6/);
 assert.equal(await page.locator('#statPending').textContent(),'6');
 assert.equal(await page.locator('#statTotal').textContent(),'6');
 await page.getByRole('link',{name:'Home',exact:true}).click();
 await page.evaluate(()=>window.scrollTo(0,0));
 await mkdir(new URL('./ui-review/',import.meta.url),{recursive:true});
 const screenshot=async name=>page.screenshot({path:fileURLToPath(new URL('./ui-review/'+name+'.png',import.meta.url)),animations:'disabled',fullPage:false});
 const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'horizontal overflow');
 await noOverflow();
 // At normal font size and 390px, each top navigation label must fit a line.
 assert.ok(await page.evaluate(()=>Array.from(document.querySelectorAll('[data-route] span')).every(el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1&&el.scrollWidth<=el.clientWidth+1)),'navigation labels fit without wrapping');
 await screenshot('mobile-light');
 await page.addScriptTag({path:require.resolve('axe-core')});
 const audit=async()=>{
  const result=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
  assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[]);
 };
 await audit();
 await page.emulateMedia({colorScheme:'dark'});await audit();await screenshot('mobile-dark');
 await page.setViewportSize({width:320,height:720});await noOverflow();
 await page.setViewportSize({width:1280,height:900});await noOverflow();await page.evaluate(()=>window.scrollTo(0,0));await screenshot('desktop-dark');
 await page.emulateMedia({colorScheme:'light'});await screenshot('desktop-light');
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');
 await expected(page,'#sessionLabel',/Ordered LIVE simulation/);
 await expected(page,'#counts',/Total: 0/);
 assert.equal(await page.locator('#statTotal').textContent(),'0');
});

test('Chromium: dedicated navigation keeps playback running, exposes only relevant controls and restores route on reload',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844}});await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 assert.equal(await page.getByRole('link',{name:'Home',exact:true}).getAttribute('aria-current'),'page');
 assert.equal(await page.locator('#assistant').isVisible(),false);
 assert.equal(await page.locator('#voice-settings').isVisible(),false);
 assert.equal(await page.locator('#add').isVisible(),true);
 assert.equal(await page.locator('#collectStart').isVisible(),false);
 await page.getByLabel('Simulator queue').selectOption('stream');
 assert.equal(await page.locator('#add').isVisible(),false);
 assert.equal(await page.locator('#collectStart').isVisible(),true);
 assert.equal(await page.locator('#simulateGap').isVisible(),false);
 await showPanel(page,'Activity');
 assert.equal(await page.locator('#simulateGap').isVisible(),true);
 assert.equal(await page.locator('#history').isVisible(),true);
 await page.getByRole('button',{name:'Receive next simulated event'}).click();await expected(page,'#counts',/Pending: 1/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 await showPanel(page,'Assistant');
 assert.equal(await page.locator('#activity').isVisible(),false);
 assert.equal(await page.locator('#pause').isEnabled(),true);
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),1);
 await page.getByRole('button',{name:'Pause listening'}).click();await expected(page,'#status',/Paused/);
 await showPanel(page,'Settings');
 assert.equal(await page.locator('#voice-settings').isVisible(),true);
 await page.reload();await expected(page,'#status',/Ready/);
 assert.equal(await page.getByRole('link',{name:'Settings',exact:true}).getAttribute('aria-current'),'page');
 await showPanel(page,'Help');assert.equal(await page.locator('#install-heading').isVisible(),true);
 await page.addScriptTag({path:require.resolve('axe-core')});
 for(const name of ['Home','Activity','Assistant','Settings','Help']){
  await showPanel(page,name);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'horizontal overflow '+name);
  const result=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
  assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],name);
 }
});

test('Chromium: compact dashboard recent feed shows only latest five literal announcements and isolates sessions',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844}});await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await expected(page,'#recentStatus',/No interactions yet/);
 await page.getByRole('button',{name:'Add six sample interactions'}).click();await expected(page,'#recentStatus',/Latest 5/);
 assert.equal(await page.locator('#recentItems li').count(),5);
 assert.ok((await page.locator('#recentItems li').first().textContent()).includes('Thank you for following, Lee.'));
 assert.equal(await page.locator('#recentItems li').first().locator('.event-state').textContent(),'Pending');
 await page.getByRole('link',{name:'View activity'}).click();
 await page.waitForFunction(()=>document.body.dataset.page==='activity');
 assert.equal(await page.locator('#recent').isVisible(),false);
 await page.getByLabel('Simulator queue').selectOption('stream');
 await expected(page,'#counts',/Total: 0/);
 await page.getByRole('button',{name:'Receive next simulated event'}).click();await expected(page,'#counts',/Total: 1/);
 await showPanel(page,'Home');await expected(page,'#recentStatus',/Latest 1/);
 assert.equal(await page.locator('#recentItems li').count(),1);
 assert.ok((await page.locator('#recentItems').textContent()).includes('Hai, sample 1'));
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),0);
});

test('Chromium: actual browser HTTP relay commits native IndexedDB before acknowledging and recovers across reload',async t=>{
 const relay=await startFixtureRelay({capacity:2,browserOrigin:origin});t.after(()=>relay.close());
 const browser=await chromium.launch();t.after(()=>browser.close());
 const page=await browser.newPage();
 const connection={base:relay.base,token:relay.token,streamId:relay.streamId};
 const raw=i=>({platform:'simulator',sessionId:'browser-relay',deliveryId:'b'+i,type:'comment',actor:'Aina',text:'Hai, sample '+i,lang:'ms-MY'});
 assert.equal(relay.publish(raw(1)).accepted,true);
 assert.equal(relay.publish(raw(2)).accepted,true);
 assert.equal(relay.publish(raw(3)).accepted,false);
 await page.goto(origin+demoPath);await expected(page,'#status',/Ready/);
 const pull=async(blockSecond=false)=>page.evaluate(async({connection,blockSecond})=>{
  const {createLedger}=await import('./ledger.mjs');
  const {receiveFrame,streamStatus}=await import('./replay.mjs');
  const {pullFixture}=await import('./fixture-client.mjs');
  const ledger=createLedger('native-browser-relay-test');
  try{
   const result=await pullFixture({relay:connection,ledger,streamStatus,receiveFrame:async(l,f)=>{
    if(blockSecond&&f.sequence===2)return {acknowledge:false};
    return receiveFrame(l,f);
   },signal:AbortSignal.timeout(10000)});
   return {result,counts:await ledger.counts(JSON.stringify(['simulator','browser-relay']))};
  }finally{ledger.db.close();}
 },{connection,blockSecond});
 const first=await pull(true);
 assert.deepEqual(first.result,{kind:'receipt-blocked',committed:1});
 assert.equal(first.counts.total,1);
 assert.equal(relay.publish(raw(3)).accepted,false,'no premature relay ACK');
 await page.reload();await expected(page,'#status',/Ready/);
 const second=await pull();
 assert.deepEqual(second.result,{kind:'received',committed:2,count:1});
 assert.equal(second.counts.total,2);
 assert.equal(relay.publish(raw(3)).sequence,3);
 const third=await pull();
 assert.deepEqual(third.result,{kind:'received',committed:3,count:1});
 assert.equal(third.counts.pending,3);
 assert.equal(third.counts.announced,0);
 const rejected=await fetch(relay.base+'/frames?after=3',{headers:{Authorization:'Bearer '+relay.token,Origin:'http://127.0.0.1:1'}});
 assert.equal(rejected.status,403);
 const idle=await pull();assert.deepEqual(idle.result,{kind:'received',committed:3,count:0});
});

test('Chromium: polling controller receives successive real HTTP batches without restarting playback or losing durable receipts',async t=>{
 const relay=await startFixtureRelay({capacity:2,browserOrigin:origin});t.after(()=>relay.close());
 const browser=await chromium.launch();t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.goto(origin+demoPath);await expected(page,'#status',/Ready/);
 const connection={base:relay.base,token:relay.token,streamId:relay.streamId};
 await page.evaluate(async connection=>{
  const {createLedger}=await import('./ledger.mjs');
  const {receiveFrame,streamStatus}=await import('./replay.mjs');
  const {pullFixture}=await import('./fixture-client.mjs');
  const {createRelayPoller}=await import('./relay-poller.mjs');
  const ledger=createLedger('poll-browser-relay-test');
  const states=[];
  // Inject one transient failure, then use actual browser HTTP throughout.
  let first=true;
  const poller=createRelayPoller({idleMs:30,baseMs:10,maxMs:40,timeoutMs:5000,
   pull:signal=>{if(first){first=false;return Promise.resolve({kind:'network-error'});}return pullFixture({relay:connection,ledger,receiveFrame,streamStatus,signal});},
   onStatus:state=>{states.push(state);if(states.length>100)states.shift();}
  });
  window.__relayTest={ledger,states,poller};
  void poller.start();
 },connection);
 await page.waitForFunction(()=>window.__relayTest.states.some(s=>s.state==='retrying'));
 const raw=i=>({platform:'simulator',sessionId:'poll-browser',deliveryId:'p'+i,type:'comment',actor:'Aina',text:'Sample '+i});
 relay.publish(raw(1));relay.publish(raw(2));
 await page.waitForFunction(()=>window.__relayTest.states.some(s=>s.state==='connected'&&s.committed===2));
 assert.equal(relay.publish(raw(3)).accepted,true);
 await page.waitForFunction(()=>window.__relayTest.states.some(s=>s.state==='connected'&&s.committed===3));
 const result=await page.evaluate(async()=>{
  const {ledger,states,poller}=window.__relayTest;
  const outcome=await poller.stop();
  const counts=await ledger.counts(JSON.stringify(['simulator','poll-browser']));
  ledger.db.close();
  return {outcome,counts,state:states.at(-1).state};
 });
 assert.deepEqual(result,{outcome:'stopped',counts:{pending:3,speaking:0,announced:0,total:3},state:'stopped'});
 assert.equal(relay.publish(raw(4)).accepted,true);
 // A stopped client must not fetch or acknowledge subsequent frames.
 await page.waitForTimeout(100);
 const pending=await (await fetch(relay.base+'/frames?after=3',{headers:{Authorization:'Bearer '+relay.token}})).json();
 assert.equal(pending.acknowledged,3);assert.equal(pending.frames.length,1);
});

test('Chromium: standalone local harness receives real HTTP interactions while listening is paused and recovers across reload',async t=>{
 const app=await startHarness();t.after(()=>app.close());
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(app.origin);
 await expected(page,'#connection',/Disconnected/);
 await page.getByRole('button',{name:'Connect synthetic relay'}).click();
 await expected(page,'#connection',/Connected/);
 await page.getByRole('button',{name:'Generate one interaction'}).click();
 await expected(page,'#counts',/Pending: 1; Speaking: 0; Completed: 0/);
 await page.getByRole('button',{name:'Start listening'}).click();await waitSpeech(page,1);
 await page.getByRole('button',{name:'Pause listening'}).click();await expected(page,'#speech',/Listening paused/);
 await page.getByRole('button',{name:'Generate one interaction'}).click();
 await expected(page,'#counts',/Pending: 2; Speaking: 0; Completed: 0/);
 // Actual browser network loss, not a mock result. Restore within retry budget.
 await context.setOffline(true);await expected(page,'#connection',/Retrying connection/);
 await context.setOffline(false);await expected(page,'#connection',/Connected · stored through 2/);
 await expected(page,'#counts',/Pending: 2; Speaking: 0; Completed: 0/);
 await page.getByRole('button',{name:'Disconnect relay'}).click();await expected(page,'#connection',/Disconnected/);
 await page.reload();await expected(page,'#connection',/Disconnected/);
 await expected(page,'#counts',/Pending: 2; Speaking: 0; Completed: 0/);
 await page.getByRole('button',{name:'Connect synthetic relay'}).click();await expected(page,'#connection',/stored through 2/);
 await page.getByRole('button',{name:'Start listening'}).click();await waitSpeech(page,1);
 await page.evaluate(()=>window.__testSpeech[0].onend());await waitSpeech(page,2);
 await page.evaluate(()=>window.__testSpeech[1].onend());await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 2/);
 await page.getByRole('button',{name:'Pause listening'}).click();
 await page.getByRole('button',{name:'Disconnect relay'}).click();
});

test('Chromium: durable local relay restart preserves browser session, unacknowledged events and new sequence IDs',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'nooir-browser-spool-'));
 const spoolPath=join(dir,'fixture.sqlite');
 let app=await startHarness({spoolPath});
 t.after(async()=>{await app?.close();await rm(dir,{recursive:true,force:true});});
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage(),origin=app.origin;
 await page.goto(origin);await expected(page,'#connection',/Disconnected/);await expected(page,'#relayStorage',/File-backed/);
 await page.getByRole('button',{name:'Connect synthetic relay'}).click();
 await page.getByRole('button',{name:'Generate one interaction'}).click();
 await expected(page,'#counts',/Pending: 1; Speaking: 0; Completed: 0/);
 await expected(page,'#connection',/stored through 1/);
 await page.getByRole('button',{name:'Disconnect relay'}).click();await expected(page,'#connection',/Disconnected/);
 await page.getByRole('button',{name:'Generate one interaction'}).click();await expected(page,'#generation',/generated/);
 await page.waitForFunction(()=>!document.getElementById('generate').disabled);
 await app.close();app=null;
 app=await startHarness({port:Number(new URL(origin).port),spoolPath});
 assert.equal(app.origin,origin);
 await page.reload();await expected(page,'#connection',/Disconnected/);
 await expected(page,'#counts',/Pending: 1; Speaking: 0; Completed: 0/);
 await page.getByRole('button',{name:'Connect synthetic relay'}).click();
 await expected(page,'#connection',/stored through 2/);
 await expected(page,'#counts',/Pending: 2; Speaking: 0; Completed: 0/);
 await page.getByRole('button',{name:'Generate one interaction'}).click();
 await expected(page,'#connection',/stored through 3/);
 await expected(page,'#counts',/Pending: 3; Speaking: 0; Completed: 0/);
 await page.getByRole('button',{name:'Disconnect relay'}).click();await expected(page,'#connection',/Disconnected/);
});

test('Chromium: local Co-host setup saves, matches, previews, reloads and rejects invalid import',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844}});await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/experiments/cohost/index.html');
 await expected(page,'#status',/Ready/);
 await page.getByRole('button',{name:'Fill example'}).first().click();
 await page.getByLabel('Approved spoken answer').fill('Contoh jawapan yang diluluskan.');
 await page.getByRole('button',{name:'Save FAQ'}).click();await expected(page,'#status',/Saved/);
 await page.getByLabel('Try a viewer question').fill('Boleh baca dalam gelap?');
 await page.getByRole('button',{name:'Find approved answer'}).click();await expected(page,'#matchResult',/Contoh jawapan/);
 await page.getByRole('button',{name:'Speak matched answer'}).click();await waitSpeech(page,1);
 assert.equal(await page.evaluate(()=>window.__testSpeech[0].text),'Contoh jawapan yang diluluskan.');
 await page.evaluate(()=>window.__testSpeech[0].onend());await expected(page,'#speechStatus',/completed callback/);
 await page.getByLabel('Try a viewer question').fill('Unrelated question');await page.getByRole('button',{name:'Find approved answer'}).click();await expected(page,'#matchResult',/No unique/);
 assert.equal(await page.getByRole('button',{name:'Speak matched answer'}).isDisabled(),true);
 await page.getByRole('button',{name:'Fill example'}).last().click();await page.getByRole('button',{name:'Save message'}).click();
 await page.getByLabel('Enable automatic announcement rules').check();await page.getByRole('button',{name:'Save announcement rules'}).click();
 await page.reload();await expected(page,'#status',/Ready/);
 assert.equal(await page.locator('#faqSelect option').count(),2);assert.equal(await page.locator('#announcementSelect option').count(),2);assert.equal(await page.locator('#enabled').isChecked(),true);
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),0);
 await page.getByLabel('FAQ and announcement configuration (JSON)').fill('{"version":9}');await page.getByRole('button',{name:'Replace from configuration'}).click();await expected(page,'#status',/Invalid configuration/);
 assert.equal(await page.locator('#faqSelect option').count(),2);
 await page.addScriptTag({path:require.resolve('axe-core')});
 const result=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
 assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[]);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('Chromium: packaged Co-host FAQ answers are opt-in, preserve original receipt and survive offline setup navigation',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await expected(page,'#offline',/Offline shell cached/);
 await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await showPanel(page,'Settings');
 assert.equal(await page.getByLabel('Speak approved FAQ answers automatically').isChecked(),false);
 await page.getByRole('link',{name:'Set up FAQs and announcements'}).click();await expected(page,'#status',/Ready/);
 await page.getByLabel('Question',{exact:true}).fill('Hai, sample 1');
 await page.getByLabel('Approved spoken answer').fill('Jawapan contoh.');
 await page.getByRole('button',{name:'Save FAQ'}).click();await expected(page,'#status',/Saved/);
 await page.getByRole('link',{name:'Back to Nooir Live'}).click();await expected(page,'#status',/Ready/);
 await showPanel(page,'Settings');await page.getByLabel('Speak approved FAQ answers automatically').check();
 await showPanel(page,'Activity');await page.getByLabel('Simulator queue').selectOption('stream');await page.getByRole('button',{name:'Receive next simulated event'}).click();
 await expected(page,'#counts',/Pending: 1/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 assert.equal(await page.evaluate(()=>window.__testSpeech[0].text),'Aina: Hai, sample 1');
 await page.evaluate(()=>window.__testSpeech[0].onend());await waitSpeech(page,2);
 await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 1; Total: 1/);
 assert.equal(await page.evaluate(()=>window.__testSpeech[1].text),'Jawapan contoh.');
 await page.evaluate(()=>window.__testSpeech[1].onend());await expected(page,'#cohostStatus',/completed-callback/);
 await expected(page,'#status',/Queue drained/);
 await context.setOffline(true);await showPanel(page,'Settings');
 await page.getByRole('link',{name:'Set up FAQs and announcements'}).click();await expected(page,'#status',/Ready/);
 assert.equal(await page.locator('#faqSelect option').count(),2);
});

test('Chromium: continuous Co-host reminders wait for essential speech, rotate and never enter audience ledger',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext();await mockVoices(context);
 await context.addInitScript(()=>{window.__cohostTestTime=1000000;Date.now=()=>window.__cohostTestTime;});
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await page.evaluate(()=>localStorage.setItem('nooir-cohost-setup-v1',JSON.stringify({version:1,faqs:[],announcements:{enabled:true,quietMinutes:1,intervalMinutes:2,cooldownMinutes:1,maxPerHour:3,viewerThreshold:50,templates:[{id:'follow',text:'Gaisss, jangan lupa follow!',lang:'ms-MY',enabled:true,triggers:['quiet','periodic']},{id:'promo',text:'Cek beg kuning, gaisss!',lang:'ms-MY',enabled:true,triggers:['periodic']}]}})));
 await showPanel(page,'Settings');
 assert.equal(await page.getByLabel('Allow automatic reminders during continuous listening').isChecked(),false);
 await page.getByLabel('Allow automatic reminders during continuous listening').check();
 await page.getByLabel('Keep listening when the queue is empty').check();
 await page.getByRole('button',{name:'Start or resume listening'}).click();await expected(page,'#status',/Waiting for new interactions/);
 await page.evaluate(()=>{window.__cohostTestTime+=60000;});await waitSpeech(page,1);
 assert.equal(await page.evaluate(()=>window.__testSpeech[0].text),'Gaisss, jangan lupa follow!');
 await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 0; Total: 0/);
 await page.evaluate(()=>window.__testSpeech[0].onend());await expected(page,'#cohostStatus',/completed-callback/);
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Add English sample'}).click();await waitSpeech(page,2);
 await page.evaluate(()=>{window.__cohostTestTime+=60000;});
 assert.equal(await page.evaluate(()=>window.__testSpeech.length),2);
 await page.evaluate(()=>window.__testSpeech[1].onend());await expected(page,'#counts',/Completed: 1; Total: 1/);
 // A periodic trigger became due while essential speech was active; no stale burst.
 await page.waitForTimeout(1200);assert.equal(await page.evaluate(()=>window.__testSpeech.length),2);
 await page.evaluate(()=>{window.__cohostTestTime+=120000;});await waitSpeech(page,3);
 // Both triggers are due; whichever is selected is an approved template.
 assert.ok(['Gaisss, jangan lupa follow!','Cek beg kuning, gaisss!'].includes(await page.evaluate(()=>window.__testSpeech[2].text)));
 await page.getByRole('button',{name:'Pause listening'}).click();await expected(page,'#status',/Paused/);
 await expected(page,'#counts',/Pending: 0; Speaking: 0; Completed: 1; Total: 1/);
});

test('Chromium: simple home audio probe uses local language, owns audio, cancels safely and never changes audience receipts',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844}});await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await page.getByRole('button',{name:'Test speaker'}).click();await waitSpeech(page,1);
 assert.equal(await page.evaluate(()=>window.__testSpeech[0].lang),'ms-MY');
 assert.equal(await page.getByRole('button',{name:'Start or resume listening'}).isDisabled(),true);
 await expected(page,'#counts',/Total: 0/);
 await page.evaluate(()=>window.__testSpeech[0].onend());await expected(page,'#audioTestStatus',/Speech completed/);
 await page.getByLabel('Test voice').selectOption('en-US');
 await page.getByRole('button',{name:'Test speaker'}).click();await waitSpeech(page,2);
 assert.equal(await page.evaluate(()=>window.__testSpeech[1].lang),'en-US');
 await showPanel(page,'Settings');await showPanel(page,'Home');await expected(page,'#audioTestStatus',/stopped/);
 await expected(page,'#counts',/Total: 0/);
 await showPanel(page,'Help');await page.getByRole('button',{name:'Generate test report'}).click();
 const report=JSON.parse(await page.locator('#reportText').inputValue());
 assert.deepEqual(report.audioProbe,{language:'en-US',outcome:'cancelled'});
 assert.equal(report.counts.total,0);
});

test('Chromium: Malaysian shortform speech and FAQ share saved dictionary while original history stays literal',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844}});await mockVoices(context);
 const page=await context.newPage();await page.goto(origin+'/demo/index.html');await expected(page,'#status',/Ready/);
 await page.evaluate(()=>localStorage.setItem('nooir-cohost-setup-v1',JSON.stringify({version:1,faqs:[{id:'price',question:'yang ni berapa harga?',aliases:[],answer:'Harga contoh.',lang:'ms-MY',enabled:true}],announcements:{enabled:false,templates:[]}})));
 await showPanel(page,'Settings');await page.getByText('Malaysian shortform dictionary',{exact:true}).click();
 await page.getByLabel('Custom shortforms (optional, one per line)').fill('bgs = bagus');
 await page.getByRole('button',{name:'Save dictionary'}).click();await expected(page,'#pronunciationStatus',/saved/);
 await page.getByLabel('Try a shortform comment').fill('yg ni bgs');
 await page.getByRole('button',{name:'Preview expanded text'}).click();await expected(page,'#pronunciationResult',/yang ni bagus/);
 await page.reload();await expected(page,'#status',/Ready/);
 await page.getByText('Malaysian shortform dictionary',{exact:true}).click();assert.equal(await page.getByLabel('Custom shortforms (optional, one per line)').inputValue(),'bgs = bagus');
 await page.getByLabel('Speak approved FAQ answers automatically').check();
 await showPanel(page,'Activity');await page.getByRole('button',{name:'Try Malaysian shortforms'}).click();await expected(page,'#counts',/Total: 1/);
 await page.getByRole('button',{name:'Start or resume listening'}).click();await waitSpeech(page,1);
 assert.equal(await page.evaluate(()=>window.__testSpeech[0].text),'Aina: yang ni berapa harga?');
 await page.evaluate(()=>window.__testSpeech[0].onend());await waitSpeech(page,2);
 assert.equal(await page.evaluate(()=>window.__testSpeech[1].text),'Harga contoh.');
 await page.evaluate(()=>window.__testSpeech[1].onend());await expected(page,'#status',/Queue drained/);
 await showPanel(page,'Home');await expected(page,'#recentItems',/Aina: yg ni brp harga/);
 await expected(page,'#counts',/Completed: 1; Total: 1/);
});
