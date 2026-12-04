// Adapter-neutral local benchmark. No inference API, network, or model
// download is implemented here. Adapter must be preloaded locally by caller.
// Its load() returns a provider with synthesize(text) -> {samples, sampleRate}.
// Synthetic corpus only; timing measures complete waveform, not first audio.
export async function benchmark(adapter,corpus,{now=()=>performance.now(),repeats=2}={}){
 if(!Number.isInteger(repeats)||repeats<1||repeats>10)throw new RangeError('Invalid repeats');
 const started=now();const provider=await adapter.load();const loadMs=now()-started;
 const results=[];
 try{
  for(let round=0;round<repeats;round++){
   for(const item of corpus){
    const start=now();
    try{
     const {samples,sampleRate}=await provider.synthesize(item.text);
     const elapsedMs=now()-start;
     if(!(samples instanceof Float32Array)||samples.length===0||!Number.isFinite(sampleRate)||sampleRate<=0||!samples.every(Number.isFinite))throw Error('Invalid audio');
     const audioSeconds=samples.length/sampleRate;
     results.push({id:item.id,lang:item.lang,round,elapsedMs,audioSeconds,realTimeFactor:elapsedMs/1000/audioSeconds});
    }catch(error){results.push({id:item.id,lang:item.lang,round,error:error?.name||'Error'});}
   }
  }
  return {loadMs,results};
 }finally{await provider.dispose?.();}
}
