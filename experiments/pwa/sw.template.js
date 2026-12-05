// Generated version binds the worker to the complete app shell.
const SHELL_VERSION='__SHELL_VERSION__';
const PREFIX='nooir-live-integrated:'+self.registration.scope+':';
const CACHE=PREFIX+SHELL_VERSION;
const INDEX=new URL('./index.html',self.registration.scope).href;
const SHELL=__SHELL_ASSETS__.map(path=>new URL(path,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
// No skipWaiting or clients.claim: an active page keeps its compatible shell.
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 // Hash routes are client-side state, not distinct shell assets. Normalize
 // navigation fragments only; never broaden the static cache to arbitrary URLs.
 const parsed=new URL(request.url);
 if(request.mode==='navigate')parsed.hash='';
 const url=parsed.href;
 const isRootNavigation=request.mode==='navigate'&&url===self.registration.scope;
 const asset=isRootNavigation?INDEX:url;
 if(!SHELL.includes(asset))return;
 event.respondWith(caches.open(CACHE).then(async cache=>await cache.match(asset)||fetch(asset)));
});
