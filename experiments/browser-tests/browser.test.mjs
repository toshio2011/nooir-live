import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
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
 ['/experiments/persistence/ledger.mjs','experiments/persistence/ledger.mjs'],
 ['/experiments/persistence/node_modules/dexie/dist/dexie.mjs','experiments/persistence/node_modules/dexie/dist/dexie.mjs']
]);
let server,origin;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname,file=files.get(path);
  if(!file){res.writeHead(404).end();return;}
  try{
   const type=file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.webmanifest')?'application/manifest+json':'text/javascript; charset=utf-8';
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
test('Chromium: automated accessibility checks on both experiment pages',async t=>{
 const browser=await chromium.launch();t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:667}});
 for(const path of ['/experiments/browser/','/experiments/persistence/browser.html']){
  await page.goto(origin+path);
  if(path.includes('persistence'))await expected(page,'#message',/Ready/);
  await page.addScriptTag({path:require.resolve('axe-core')});
  const result=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
  assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],path);
 }
});
