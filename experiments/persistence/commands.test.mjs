import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCreatorCommand,createCommandDispatcher} from './commands.mjs';
test('fixed grammar maps English and Malay aliases with case and punctuation normalization',()=>{
 for(const [phrase,expected] of [['PAUSE reading!','pause'],[' Sambung   baca. ','resume'],['Laju sikit','faster'],['Perlahan sikit','slower'],['Volume up','louder'],['Volume turun','quieter'],['Berapa komen belum baca?','pending'],['Status bacaan','status'],['Bantuan','help']])assert.equal(parseCreatorCommand(phrase),expected);
});
test('reject partial phrases, arbitrary code, destructive requests and oversized text',()=>{
 for(const text of ['please pause reading now','pause; resume','<script>pause</script>','clear queue','delete history','__proto__','pause '+ 'x'.repeat(160),null])assert.equal(parseCreatorCommand(text),null);
});
test('audience, speech output, and untrusted recognition cannot dispatch even an exact command',async()=>{
 let called=0;const dispatch=createCommandDispatcher({pause:()=>{called++;}});
 for(const source of ['chat','tts','recognition','creator-voice',undefined])assert.deepEqual(await dispatch({source,text:'pause'}),{ok:false,reason:'untrusted-source'});
 assert.equal(called,0);
 assert.equal((await dispatch({source:'creator-manual',text:'pause'})).ok,true);assert.equal(called,1);
});
test('dispatch only own allowlisted handler, surface handler failure without raw errors',async()=>{
 const dispatch=createCommandDispatcher(Object.assign(Object.create({resume:()=>assert.fail('inherited')}),{pause:async()=>{throw new Error('private detail');}}));
 assert.deepEqual(await dispatch({source:'creator-manual',text:'resume'}),{ok:false,reason:'unavailable',action:'resume'});
 assert.deepEqual(await dispatch({source:'creator-manual',text:'pause'}),{ok:false,reason:'action-failed',action:'pause'});
 assert.deepEqual(await dispatch({source:'creator-manual',text:'unknown'}),{ok:false,reason:'unknown-command'});
});
