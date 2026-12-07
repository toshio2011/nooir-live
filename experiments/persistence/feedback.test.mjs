import {test} from 'node:test';
import assert from 'node:assert/strict';
import {speakFeedback} from './feedback.mjs';
function setup(voices=[{localService:true,lang:'en-US'}]){
 const spoken=[];let cancels=0;
 const synth={getVoices:()=>voices,speak:u=>spoken.push(u),cancel:()=>{cancels++;}};
 const Utterance=class{constructor(text){this.text=text;}};
 const controller=new AbortController();
 return {spoken,get cancels(){return cancels;},controller,args:{synth,Utterance,text:'Three pending announcements.',signal:controller.signal}};
}
test('feedback uses only matching local voice and reports completion callback',async()=>{
 const m=setup([{localService:false,lang:'en-US'},{localService:true,lang:'ms-MY'},{localService:true,lang:'en-GB'}]);
 const result=speakFeedback({...m.args,rate:9,volume:-1});
 assert.equal(m.spoken[0].lang,'en-GB');assert.equal(m.spoken[0].rate,2.5);assert.equal(m.spoken[0].volume,0);
 m.spoken[0].onend();assert.equal(await result,'completed-callback');assert.equal(m.cancels,0);
});
test('missing local language does not start remote speech',async()=>{
 const m=setup([{localService:false,lang:'en-US'}]);
 assert.equal(await speakFeedback(m.args),'no-local-voice');assert.equal(m.spoken.length,0);
});
test('cancellation ignores late callback and cancels only once',async()=>{
 const m=setup(),result=speakFeedback(m.args),late=m.spoken[0].onend;
 m.controller.abort();late();assert.equal(await result,'cancelled');assert.equal(m.cancels,1);
});
test('bounded feedback timeout cancels speech',async()=>{
 const m=setup();assert.equal(await speakFeedback({...m.args,timeoutMs:5}),'timeout');assert.equal(m.cancels,1);
});

test('Malay response chooses only a matching local Malay voice',async()=>{
 const m=setup([{localService:true,lang:'en-US'},{localService:false,lang:'ms-MY'},{localService:true,lang:'ms-MY'}]);
 const result=speakFeedback({...m.args,language:'ms-MY',text:'Tiga pengumuman belum dibaca.'});
 assert.equal(m.spoken[0].lang,'ms-MY');assert.equal(m.spoken[0].voice.localService,true);
 m.spoken[0].onend();assert.equal(await result,'completed-callback');
});
test('Malay response cannot silently fall back to English or remote Malay',async()=>{
 const m=setup([{localService:true,lang:'en-US'},{localService:false,lang:'ms-MY'}]);
 assert.equal(await speakFeedback({...m.args,language:'ms-MY'}),'no-local-voice');
 assert.equal(m.spoken.length,0);
});
