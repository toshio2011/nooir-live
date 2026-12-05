import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createYatiAdapter} from './yati-adapter.mjs';
test('adapter sets explicit local quantized model and converts waveform shape',async()=>{
 let options,spoken,disposed=0;
 const Suaradee={load:async o=>{options=o;return {speak:async(text,opts)=>{spoken={text,opts};return {audio:new Float32Array([.1,.2]),sampleRate:24000};},model:{dispose:async()=>{disposed++;}}};}};
 const adapter=createYatiAdapter({Suaradee,modelRoot:'./models/',g2pBase:'./g2p/',speed:1.2});
 const provider=await adapter.load();
 assert.deepEqual(options,{model:'yati',local:true,modelRoot:'./models/',g2pBase:'./g2p/',device:'wasm',dtype:'q8'});
 const audio=await provider.synthesize('Selamat pagi.');
 assert.equal(audio.sampleRate,24000);assert.equal(audio.samples.length,2);assert.deepEqual(spoken,{text:'Selamat pagi.',opts:{speed:1.2}});
 await provider.dispose();await provider.dispose();assert.equal(disposed,1);
 await assert.rejects(provider.synthesize('hello'));
});
test('adapter rejects remote and traversal paths and implicit backend selection',()=>{
 const base={Suaradee:{load:async()=>{}},modelRoot:'./models/',g2pBase:'./g2p/'};
 for(const modelRoot of ['https://example.com/','//example.com/','./../','./%2e%2e/','./models/?remote'])assert.throws(()=>createYatiAdapter({...base,modelRoot}));
 assert.throws(()=>createYatiAdapter({...base,device:'auto'}));
});
test('adapter rejects overlapping synthesis and allows retry after failure',async()=>{
 let rejectFirst;let count=0;
 const Suaradee={load:async()=>({speak:async()=>{if(++count===1)return new Promise((resolve,reject)=>{rejectFirst=reject;});return {audio:new Float32Array([0]),sampleRate:24000};}})};
 const provider=await createYatiAdapter({Suaradee,modelRoot:'./models/',g2pBase:'./g2p/'}).load();
 const first=provider.synthesize('satu');await assert.rejects(provider.synthesize('dua'));await assert.rejects(provider.dispose());
 rejectFirst(new Error('synthetic failure'));await assert.rejects(first);
 assert.equal((await provider.synthesize('tiga')).sampleRate,24000);await provider.dispose();
});
