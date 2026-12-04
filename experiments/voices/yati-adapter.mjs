// Original Nooir adapter against the pinned Suaradee public interface.
// No upstream module bundled/imported; caller supplies a reviewed local module.
// Keep model runtime in an isolated context: upstream local mode changes global
// Transformers.js environment. Caller must supply and enforce local runtime assets.
export function createYatiAdapter({Suaradee,modelRoot,g2pBase,device='wasm',speed=1}){
 if(typeof Suaradee?.load!=='function')throw new TypeError('Reviewed local Suaradee module required');
 if(!['wasm','webgpu'].includes(device))throw new TypeError('Explicit browser backend required');
 if(!Number.isFinite(speed)||speed<=0)throw new RangeError('Invalid speed');
 function localPath(value){
  if(typeof value!=='string'||!value.startsWith('./')||value.includes('..')||/[\\?#:%]/.test(value)||!value.endsWith('/'))throw new TypeError('Local relative asset directory required');
  return value;
 }
 const root=localPath(modelRoot),g2p=localPath(g2pBase);
 return {
  async load(){
   const engine=await Suaradee.load({model:'yati',local:true,modelRoot:root,g2pBase:g2p,device,dtype:'q8'});
   let disposed=false,busy=false;
   return {
    async synthesize(text){
     if(disposed||busy)throw new Error('Provider unavailable or busy');
     busy=true;
     try{
      const result=await engine.speak(text,{speed});
      return {samples:result.audio,sampleRate:result.sampleRate};
     }finally{busy=false;}
    },
    async dispose(){
     if(busy)throw new Error('Wait for synthesis before disposing');
     if(disposed)return;
     disposed=true;
     await engine.model?.dispose?.();
    }
   };
  }
 };
}
