import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {chromium} from '../browser-tests/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
// Frontend resources intercepted locally; the relay is actual loopback HTTPS/workerd.
// No public Internet, credentials or real audience data.
test('Chromium: hosted HTTPS handshake, native ledger and ACK across reload', {timeout:60000},async t=>{
 const origin='https://127.0.0.1:54433',now=Date.now();
 const b={PILOT_SESSION:'native-hosted-browser',PILOT_PRODUCER:randomBytes(32).toString('hex'),PILOT_CONSUMER:randomBytes(32).toString('hex'),PILOT_ORIGIN:origin,PILOT_STARTS:String(now-1000),PILOT_EXPIRES:String(now+120000)};
 const mf=new Miniflare({cf:false,host:'127.0.0.1',https:true,modules:true,scriptPath:fileURLToPath(new URL('./worker.mjs',import.meta.url)),compatibilityDate:'2026-07-30',bindings:b,durableObjects:{RELAY:{className:'SyntheticRelay',useSQLite:true}}});
 t.after(()=>mf.dispose());const relay=(await mf.ready).origin;assert.ok(relay.startsWith('https://'));
 const browser=await chromium.launch();t.after(()=>browser.close());
 // Only this isolated test context trusts Miniflare's self-signed certificate.
 const context=await browser.newContext({ignoreHTTPSErrors:true});
 const files=new Map([
 ['/hosted/consumer.mjs','./consumer.mjs'],
 ...['fixture-client.mjs','ledger.mjs','replay.mjs','delivery.mjs','normalize.mjs'].map(n=>['/persistence/'+n,'../persistence/'+n]),
 ['/dexie.mjs','../persistence/node_modules/dexie/dist/dexie.mjs']
 ]);
 await context.route(origin+'/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><head><meta charset="utf-8"><script type="importmap">{"imports":{"dexie":"/dexie.mjs"}}</script><title>Hosted receipt test</title></head><body><main>Local synthetic test</main></body></html>'});
  const file=files.get(path);if(!file)return route.fulfill({status:404});
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(file,import.meta.url))});
 });
 const page=await context.newPage();await page.goto(origin);
 const config={approvedOrigin:relay,consumerToken:b.PILOT_CONSUMER};
 async function admit(id,type){return mf.dispatchFetch(relay+'/admit',{method:'POST',headers:{Authorization:'Bearer '+b.PILOT_PRODUCER},body:JSON.stringify({id,type})});}
 assert.equal((await admit('c1','comment')).status,200);
 assert.equal((await admit('g1','gift')).status,200);
 const connect=async()=>page.evaluate(async config=>{
  const {createHostedConsumer}=await import('/hosted/consumer.mjs');
  const {createLedger}=await import('/persistence/ledger.mjs');
  const {receiveFrame,streamStatus}=await import('/persistence/replay.mjs');
  const ledger=createLedger('hosted-native-acceptance');
  const consumer=createHostedConsumer({...config,ledger,receiveFrame,streamStatus});
  const session=await consumer.connect(AbortSignal.timeout(10000));
  window.__hosted={consumer,ledger,session};return session;
 },config);
 const first=await connect();assert.equal(first.kind,'ready');
 const pull=()=>page.evaluate(async()=>{
  const {consumer,ledger,session}=window.__hosted;
  const result=await consumer.pull(AbortSignal.timeout(10000));
  return {result,counts:await ledger.counts(session.sessionId)};
 });
 const initial=await pull();assert.deepEqual(initial.result,{kind:'received',committed:2,count:2});assert.equal(initial.counts.pending,2);
 await page.evaluate(()=>window.__hosted.ledger.db.close());await page.reload();
 const second=await connect();assert.equal(second.streamId,first.streamId);
 assert.equal((await admit('f1','follow')).status,200);
 const next=await pull();assert.deepEqual(next.result,{kind:'received',committed:3,count:1});assert.deepEqual(next.counts,{pending:3,speaking:0,announced:0,total:3});
 assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 const revoked=await mf.dispatchFetch(relay+'/revoke',{method:'POST',headers:{Authorization:'Bearer '+b.PILOT_PRODUCER}});
 assert.equal(revoked.status,200);
 const blocked=await pull();assert.deepEqual(blocked.result,{kind:'transport-error',status:410});assert.equal(blocked.counts.pending,3);
});
