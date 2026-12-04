import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const html = readFileSync(new URL('../experiments/browser/index.html', import.meta.url), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function harness({local=true, speech=true}={}) {
  const nodes = new Map();
  const make = () => ({
    value:'', textContent:'', options:[], onclick:null,
    replaceChildren(...options){this.options=options;this.value=options[0]?.value??'';},
    add(option){this.options.push(option);}
  });
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) nodes.set(match[1],make());
  const el = id => {assert.ok(nodes.has(id), 'unknown element '+id);return nodes.get(id);};
  el('rate').value='1';el('volume').value='.7';el('pitch').value='1';el('maxRate').value='1.8';el('adaptive').checked=false;
  const utterances=[];
  const voiceList=[{name:'English local',lang:'en-US',voiceURI:'en',localService:local,default:true},{name:'Malay local',lang:'ms-MY',voiceURI:'ms',localService:local},{name:'Remote',lang:'en-US',voiceURI:'remote',localService:false}];
  const synth={getVoices:()=>voiceList,addEventListener(){},speak(u){utterances.push(u);},cancel(){}};
  const context={document:{getElementById:el,addEventListener(){},visibilityState:'visible'},window:{speechSynthesis:speech?synth:undefined,isSecureContext:false,addEventListener(){}},navigator:{},matchMedia:()=>({matches:false}),Option:class{constructor(text,value){this.text=text;this.value=value;}},SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},console};
  vm.runInNewContext(source,context);
  return {el,utterances,click:id=>el(id).onclick(),complete:()=>utterances.at(-1).onend(),fail:()=>utterances.at(-1).onerror({error:'synthetic'}),synth};
}

test('requires explicit start, speaks every independent event in order',()=>{
  const h=harness();h.click('burst');assert.equal(h.utterances.length,0);
  h.click('start');
  for(let i=0;i<6;i++){assert.equal(h.utterances.length,i+1);h.complete();}
  assert.equal(h.utterances[0].text,h.utterances[4].text);
  assert.match(h.el('counts').textContent,/Pending: 0; completed callbacks: 6/);
});
test('pause retains active item, stale completion cannot remove it',()=>{
  const h=harness();h.click('burst');h.click('start');const old=h.utterances[0];
  h.click('pause');old.onend();h.click('malay');
  assert.match(h.el('counts').textContent,/Pending: 7; completed callbacks: 0/);
  h.click('start');assert.equal(h.utterances[1].text,old.text);h.complete();
  assert.match(h.el('counts').textContent,/Pending: 6; completed callbacks: 1/);
});
test('error preserves item for retry',()=>{
  const h=harness();h.click('english');h.click('start');h.fail();
  assert.match(h.el('counts').textContent,/Pending: 1; completed callbacks: 0/);
  h.click('start');assert.equal(h.utterances.length,2);h.complete();
  assert.match(h.el('counts').textContent,/Pending: 0; completed callbacks: 1/);
});
test('local voice only, language choice and configured rate/volume',()=>{
  const h=harness();assert.ok(!h.el('voice').options.some(o=>o.value==='remote'));
  h.el('rate').value='1.7';h.el('volume').value='.4';h.click('malay');h.click('start');
  assert.equal(h.utterances[0].voice.voiceURI,'ms');assert.equal(h.utterances[0].rate,1.7);assert.equal(h.utterances[0].volume,.4);
});
test('no local voices retains queue; unavailable synthesis fails visibly',()=>{
  const h=harness({local:false});h.click('english');h.click('start');
  assert.equal(h.utterances.length,0);assert.match(h.el('status').textContent,/No reported local voice/);assert.match(h.el('counts').textContent,/Pending: 1/);
  const other=harness({speech:false});other.click('start');assert.match(other.el('status').textContent,/unavailable/);
});
test('replay creates a new announcement after completion',()=>{
  const h=harness();h.click('english');h.click('start');h.complete();h.click('repeat');
  assert.equal(h.utterances.length,2);assert.equal(h.utterances[0].text,h.utterances[1].text);h.complete();assert.match(h.el('counts').textContent,/Pending: 0; completed callbacks: 2/);
});
test('manifest and static offline shell reference real assets',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../experiments/browser/manifest.webmanifest',import.meta.url),'utf8'));
  assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');
  for(const icon of manifest.icons)assert.ok(readFileSync(new URL('../experiments/browser/'+icon.src,import.meta.url)).length);
  const sw=readFileSync(new URL('../experiments/browser/sw.js',import.meta.url),'utf8');new vm.Script(sw);
  assert.match(sw,/cache\.addAll\(ASSETS\)/);assert.match(sw,/event\.request\.method!=="GET"/);
});

test('duplicate terminal callbacks cannot acknowledge another item',()=>{
  const h=harness();h.click('english');h.click('start');const first=h.utterances[0];first.onend();first.onend();first.onerror({error:'late'});
  assert.match(h.el('counts').textContent,/Pending: 0; completed callbacks: 1; playback: enabled/);
  h.click('malay');const second=h.utterances[1];second.onerror({error:'synthetic'});second.onend();
  assert.match(h.el('counts').textContent,/Pending: 1; completed callbacks: 1; playback: paused/);
  h.click('start');h.complete();assert.match(h.el('counts').textContent,/Pending: 0; completed callbacks: 2/);
});
test('adaptive rate is opt-in, bounded, returns to normal, and pitch is applied',()=>{
  const h=harness();h.el('adaptive').checked=true;h.el('rate').value='1.2';h.el('maxRate').value='1.4';h.el('pitch').value='1.3';
  h.click('burst');h.click('start');assert.equal(h.utterances[0].rate,1.4);assert.equal(h.utterances[0].pitch,1.3);
  h.complete();assert.equal(h.utterances[1].rate,1.2);
  for(let i=1;i<6;i++)h.complete();
  assert.match(h.el('counts').textContent,/Pending: 0; completed callbacks: 6/);
});
test('synthetic burst of 600 distinct interactions completes without loss',()=>{
  const h=harness();for(let i=0;i<100;i++)h.click('burst');
  h.click('start');for(let i=0;i<600;i++){assert.equal(h.utterances.length,i+1);h.complete();}
  assert.match(h.el('counts').textContent,/Pending: 0; completed callbacks: 600/);
});
