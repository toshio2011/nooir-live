import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compilePronunciation,parseCustomDictionary,defaultPronunciation,readPronunciation,spokenComment} from './pronunciation.mjs';
import {compileFaq} from './cohost-faq.mjs';
const d=compilePronunciation();
test('Malay and mixed-language shortforms expand only whole tokens, punctuation and spacing retained',()=>{
 assert.equal(d.expand('kak yg ni brp harga? xde lampu ke?'),'kak yang ni berapa harga? tak ada lampu ke?');
 assert.equal(d.expand('yg ni  nk follow, tq!'),'yang ni  nak follow, thank you!');
 assert.equal(d.expand('x boleh ke?'),'tak boleh ke?');
});
test('ambiguous kg, multiplication, capitals, identifiers and links stay literal unless context is clear',()=>{
 assert.equal(d.expand('2 kg, balik kg Baru; kg? 2 x 3 X4 YG @yg #brp https://example.test/yg yg@example.test CODE-yg'),'2 kilogram, balik kampung Baru; kg? 2 x 3 X4 YG @yg #brp https://example.test/yg yg@example.test CODE-yg');
 assert.equal(d.expand('kg x'), 'kg x');
 assert.equal(d.expand('my kg report'), 'my kg report');
});
test('custom dictionary validated, explicit overrides, disabled mode and storage recovery',()=>{
 const custom=parseCustomDictionary('bgs = bagus\nbrp = berapa banyak');
 const p=compilePronunciation({version:1,enabled:true,custom});
 assert.equal(p.expand('bgs, brp?'),'bagus, berapa banyak?');
 assert.throws(()=>parseCustomDictionary('kg = kampung'));
 assert.throws(()=>parseCustomDictionary('bgs = bagus\nbgs = baik'));
 assert.throws(()=>parseCustomDictionary('bgs = <script>'));
 assert.equal(compilePronunciation({...defaultPronunciation(),enabled:false}).expand('yg ni'),'yg ni');
 assert.deepEqual(readPronunciation({getItem:()=>null}),defaultPronunciation());
 assert.throws(()=>readPronunciation({getItem:()=>'{'}));
});
test('only typed comment body is expanded; username, gifts, legacy row and ledger object unchanged',()=>{
 const row={text:'yg: yg ni brp?',commentOffset:4,lang:'ms-MY'};
 assert.equal(spokenComment(row,d),'yg: yang ni berapa?');
 assert.equal(row.text,'yg: yg ni brp?');
 assert.equal(spokenComment({text:'yg menghantar 2 kg.'},d),'yg menghantar 2 kg.');
 assert.equal(spokenComment({text:'yg: yg ni brp?',commentOffset:3},d),'yg: yg ni brp?');
});
const entry=(id,question,answer='Harga contoh.')=>({id,question,answer,aliases:[],enabled:true,lang:'ms-MY'});
test('FAQ expansion shares matching rules and rejects collisions, extra words and negation',()=>{
 const f=compileFaq([entry('a','yang ni berapa harga?')],{expand:d.expand});
 assert.equal(f.match('yg ni brp harga?',{now:1}).faqId,'a');
 assert.equal(f.match('bkn yg ni brp harga?',{now:1}).kind,'read');
 const collision=compileFaq([entry('a','yang ni berapa harga?'),entry('b','yg ni brp harga?')],{expand:d.expand});
 assert.equal(collision.match('yg ni brp harga?',{now:1}).reason,'ambiguous');
});
