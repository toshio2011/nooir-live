import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {benchmark} from './benchmark.mjs';
const corpus=JSON.parse(readFileSync(new URL('./corpus.json',import.meta.url)));
test('original corpus covers Malay, English, mixed language and unique IDs',()=>{
 assert.equal(corpus.length,18);
 assert.equal(new Set(corpus.map(x=>x.id)).size,18);
 assert.deepEqual(new Set(corpus.map(x=>x.lang)),new Set(['ms-MY','en-US','mixed']));
});
test('benchmark measures local provider load and complete waveform RTF',async()=>{
 let clock=0,disposed=false;
 const adapter={load:async()=>{clock+=100;return {synthesize:async()=>{clock+=250;return {samples:new Float32Array(24000),sampleRate:24000};},dispose:async()=>{disposed=true;}}}};
 const r=await benchmark(adapter,corpus.slice(0,1),{now:()=>clock});
 assert.equal(r.loadMs,100);assert.equal(r.results.length,2);assert.equal(r.results[0].realTimeFactor,.25);assert.equal(disposed,true);
});
test('invalid waveform and failed synthesis recorded without losing subsequent samples',async()=>{
 let n=0;
 const adapter={load:async()=>({synthesize:async()=>{n++;if(n===1)throw new Error('bad');if(n===2)return {samples:new Float32Array([NaN]),sampleRate:24000};return {samples:new Float32Array(24000),sampleRate:24000};}})};
 const r=await benchmark(adapter,corpus.slice(0,3),{repeats:1});
 assert.equal(r.results[0].error,'Error');assert.equal(r.results[1].error,'Error');assert.equal(r.results[2].audioSeconds,1);
});
