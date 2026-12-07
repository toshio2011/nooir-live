// Local creator commands only. Never pass audience text to this dispatcher.
// Fixed grammar: no substring, fuzzy matching, scripts, or destructive actions.
const aliases=Object.freeze({
 pause:['pause','pause reading','pause listening','berhenti baca','jeda bacaan','pause baca'],
 resume:['resume','resume reading','resume listening','start listening','sambung','sambung baca','teruskan bacaan'],
 faster:['faster','read faster','speed up','laju sikit','lebih laju','cepat sikit'],
 slower:['slower','read slower','slow down','perlahan sikit','lebih perlahan','lambat sikit'],
 louder:['louder','volume up','kuat sikit','volume naik'],
 quieter:['quieter','volume down','perlahan suara','volume turun'],
 pending:['pending','how many pending','how many unread comments','berapa belum baca','berapa komen belum baca'],
 status:['status','listening status','status bacaan','status sekarang'],
 help:['help','commands','bantuan','senarai arahan']
});
const grammar=new Map(Object.entries(aliases).flatMap(([action,words])=>words.map(word=>[word,action])));
export function parseCreatorCommand(text){
 if(typeof text!=='string'||text.length>160)return null;
 const normalized=text.normalize('NFKC').toLowerCase().trim().replace(/[.!?]+$/u,'').trim().replace(/\s+/gu,' ');
 return grammar.get(normalized)||null;
}
export function createCommandDispatcher(handlers){
 // Recognition is intentionally not implemented. Only the explicit manual
 // submission path may invoke this function; no chat callback is wired here.
 return async function dispatch({source,text}={}){
  if(source!=='creator-manual')return {ok:false,reason:'untrusted-source'};
  const action=parseCreatorCommand(text);
  if(!action)return {ok:false,reason:'unknown-command'};
  if(!Object.hasOwn(handlers,action)||typeof handlers[action]!=='function')return {ok:false,reason:'unavailable',action};
  try{return {ok:true,action,message:await handlers[action]()};}
  catch{return {ok:false,reason:'action-failed',action};}
 };
}
