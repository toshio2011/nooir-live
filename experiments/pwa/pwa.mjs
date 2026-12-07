const network=document.getElementById('network');
const offline=document.getElementById('offline');
function updateNetwork(){network.textContent=navigator.onLine?'Network: online (browser indication).':'Network: offline. Simulator only.';}
updateNetwork();
window.addEventListener('online',updateNetwork);
window.addEventListener('offline',updateNetwork);
if(!window.isSecureContext||!('serviceWorker' in navigator)){
 offline.textContent='Offline shell unavailable. Open on HTTPS or localhost in a supported browser.';
}else{
 try{
  const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./'});
  await navigator.serviceWorker.ready;
  offline.textContent='Offline shell cached. Reopen once before testing offline.';
  if(reg.waiting)offline.textContent='Update ready. Pause playback and close all demo tabs before reopening.';
  reg.addEventListener('updatefound',()=>{
   const worker=reg.installing;
   if(!worker)return;
   worker.addEventListener('statechange',()=>{
    if(worker.state==='installed'&&navigator.serviceWorker.controller)offline.textContent='Update ready. Pause playback and close all demo tabs before reopening.';
   });
  });
 }catch(e){offline.textContent='Offline shell setup failed: '+(e.name||'Error');}
}
