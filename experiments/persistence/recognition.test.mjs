import {test} from 'node:test';
import assert from 'node:assert/strict';
import {captureCommand} from './recognition.mjs';
function mock(availability='available'){
 let resolveStart;
 const started=new Promise(resolve=>resolveStart=resolve);
 class Recognition{
  static async available(options){assert.equal(options.processLocally,true);return availability;}
  processLocally=false;
  start(){assert.equal(this.processLocally,true);assert.equal(this.continuous,false);assert.equal(this.interimResults,false);resolveStart(this);}
  abort(){this.aborted=true;}
  result(text,isFinal=true){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal})]});}
  end(){this.onend?.();}
 }
 return {Recognition,started};
}
test('local-only recognition returns a preview after final result and confirmed end',async()=>{
 const m=mock(),controller=new AbortController();
 const pending=captureCommand({Recognition:m.Recognition,language:'ms-MY',signal:controller.signal});
 const r=await m.started;assert.equal(r.lang,'ms-MY');
 r.result('laju',false);assert.equal(r.aborted,undefined);
 r.result('Laju sikit');assert.equal(r.aborted,true);
 let resolved=false;pending.then(()=>resolved=true);await Promise.resolve();assert.equal(resolved,false);
 r.result('pause reading');r.end();
 assert.deepEqual(await pending,{kind:'preview',text:'Laju sikit',action:'faster'});
});
test('unsupported or unavailable local packs never start capture or fall back to cloud',async()=>{
 const controller=new AbortController();
 const m=mock('downloadable');
 assert.deepEqual(await captureCommand({Recognition:m.Recognition,language:'ms-MY',signal:controller.signal}),{kind:'language-unavailable'});
 class RemoteOnly{static async available(){return 'available';}start(){assert.fail('remote start');}}
 assert.deepEqual(await captureCommand({Recognition:RemoteOnly,language:'en-US',signal:controller.signal}),{kind:'unsupported'});
});
test('cancel before recognition ends discards a pending preview',async()=>{
 const m=mock(),controller=new AbortController(),pending=captureCommand({Recognition:m.Recognition,language:'en-US',signal:controller.signal});
 const r=await m.started;r.result('pause reading');controller.abort();r.end();assert.deepEqual(await pending,{kind:'cancelled'});
});
test('timeout requests abort but waits for end; late result cannot become command',async()=>{
 const m=mock(),controller=new AbortController();
 let stopping;const stopped=new Promise(resolve=>stopping=resolve);
 const pending=captureCommand({Recognition:m.Recognition,language:'en-US',signal:controller.signal,timeoutMs:5,onStatus:message=>{if(message.startsWith('Stopping'))stopping();}});
 const r=await m.started;await stopped;assert.equal(r.aborted,true);
 r.result('pause');r.end();assert.deepEqual(await pending,{kind:'timeout'});
});
test('unknown transcript is not returned or retained',async()=>{
 const m=mock(),controller=new AbortController(),pending=captureCommand({Recognition:m.Recognition,language:'en-US',signal:controller.signal});
 const r=await m.started;r.result('private unrecognized speech');r.end();
 assert.deepEqual(await pending,{kind:'unknown'});
});
