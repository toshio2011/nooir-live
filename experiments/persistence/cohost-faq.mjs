// Optional, offline, creator-approved FAQ matching. Never execute audience text.
// Exact normalized aliases only: conservative baseline, not semantic AI.
const normalized=s=>s.normalize('NFKC').toLocaleLowerCase('en-US').replace(/[\p{P}\p{Z}\s]+/gu,' ').trim();
const text=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(s);
const time=v=>Number.isSafeInteger(v)&&v>=0;
const active=(e,now,context)=>e.enabled&&(!e.context||e.context===context)&&(e.starts===null||now>=e.starts)&&(e.ends===null||now<e.ends);
export function compileFaq(entries,{expand=s=>s}={}){
 const normalize=s=>normalized(expand(s));
 if(!Array.isArray(entries)||entries.length>200)throw new TypeError('FAQ limit exceeded');
 const seen=new Set(),index=new Map();
 for(const e of entries){
  if(!e||!text(e.id,64)||seen.has(e.id)||!text(e.question,300)||!text(e.answer,1000)||!['ms-MY','en-US'].includes(e.lang)||typeof e.enabled!=='boolean'||!Array.isArray(e.aliases)||e.aliases.length>20||!e.aliases.every(a=>text(a,300)))throw new TypeError('Invalid FAQ');
  if(e.context!=null&&!text(e.context,80))throw new TypeError('Invalid FAQ context');
  const starts=e.starts??null,ends=e.ends??null;
  if(starts!==null&&!time(starts)||ends!==null&&!time(ends)||starts!==null&&ends!==null&&ends<=starts)throw new TypeError('Invalid FAQ validity');
  seen.add(e.id);
  const item=Object.freeze({id:e.id,answer:e.answer,lang:e.lang,enabled:e.enabled,context:e.context??null,starts,ends});
  const keys=new Set([e.question,...e.aliases].map(normalize));
  if(keys.has(''))throw new TypeError('Empty normalized FAQ');
  for(const key of keys){const list=index.get(key)||[];list.push(item);index.set(key,list);}
 }
 return Object.freeze({match(comment,{now,context=null}={}){
  if(!time(now)||!text(comment,300))return {kind:'read',reason:'invalid-input'};
  const candidates=(index.get(normalize(comment))||[]).filter(e=>active(e,now,context));
  if(candidates.length!==1)return {kind:'read',reason:candidates.length?'ambiguous':'unknown-or-inactive'};
  const {id,answer,lang}=candidates[0];return {kind:'answer',faqId:id,text:answer,lang};
 }});
}
