// Local Malaysian shortform expansion. Only complete lowercase tokens;
// never rewrite identifiers, URLs, handles, or original ledger text.
export const pronunciationKey='nooir-pronunciation-v1';
const builtins=Object.freeze({yg:'yang',xde:'tak ada',nk:'nak',dh:'dah',dgn:'dengan',sbb:'sebab',mcm:'macam',skrg:'sekarang',brp:'berapa',tgh:'tengah',jap:'sekejap',blh:'boleh',aq:'aku',utk:'untuk',dlm:'dalam',pd:'pada',jgn:'jangan',bkn:'bukan',klu:'kalau',kalau:'kalau',tk:'tak',tq:'thank you'});
const malay=new Set(['kak','abang','ni','tu','ini','itu','ada','tak','nak','boleh','harga','berapa','yang','dalam','gelap','lampu','balik','kampung','kat','dekat','di','ke','dari','saya','korang','awak','macam','bukan',...Object.keys(builtins).filter(x=>x!=='tq')]);
const negatable=new Set(['ada','nak','nk','boleh','blh','tahu','tau','mahu','perlu','suka','mau','faham','jadi','jalan','nampak','jelas']);
const placeBefore=new Set(['balik','kat','dekat','di','ke','dari']);
const word=/^([("“‘\[]*)([\p{L}]+)([.,!?;:)"”’\]]*)$/u;
const numeric=/^[0-9]+(?:[.,][0-9]+)?$/;
export const defaultPronunciation=()=>({version:1,enabled:true,custom:[]});
export function compilePronunciation(config=defaultPronunciation()){
 if(!config||config.version!==1||typeof config.enabled!=='boolean'||!Array.isArray(config.custom)||config.custom.length>100)throw TypeError('Invalid dictionary');
 const custom=new Map();
 for(const row of config.custom){
  if(!row||typeof row.short!=='string'||!/^[a-z]{2,12}$/.test(row.short)||['kg','x'].includes(row.short)||custom.has(row.short)||typeof row.full!=='string'||!row.full.trim()||row.full.length>80||!/^[\p{L}]+(?: [\p{L}]+)*$/u.test(row.full))throw TypeError('Invalid custom shortform');
  custom.set(row.short,row.full);
 }
 function expand(input){
  if(typeof input!=='string'||!config.enabled||input.length>16000)return input;
  const parts=input.split(/(\s+)/u);
  const tokens=parts.map(p=>p.match(word)?.[2]||p);
  const hasMalay=tokens.some(p=>malay.has(p.toLowerCase())||custom.has(p));
  const out=parts.map((part,i)=>{
   const m=part.match(word);if(!m)return part;
   const [,prefix,token,suffix]=m;
   // Preserve capitals used in product names, codes and acronyms.
   if(token!==token.toLowerCase())return part;
   const previous=tokens[i-2]||'',next=tokens[i+2]||'';
   let value;
   if(token==='kg'){
    if(numeric.test(previous))value='kilogram';
    else if(hasMalay&&placeBefore.has(previous.toLowerCase())&&/^[\p{Lu}][\p{L}]+$/u.test(next))value='kampung';
   }else if(token==='x'){
    if(hasMalay&&negatable.has(next.toLowerCase())&&!numeric.test(previous))value='tak';
   }else if(custom.has(token))value=custom.get(token);
   else if(token==='tq'||hasMalay)value=builtins[token];
   return typeof value==='string'?prefix+value+suffix:part;
  }).join('');
  // Avoid oversized utterances; retain literal input rather than truncate.
  return out.length<=16000?out:input;
 }
 return Object.freeze({expand});
}
export function parseCustomDictionary(source){
 if(typeof source!=='string'||source.length>12000)throw TypeError('Dictionary too large');
 const custom=source.split(/\r?\n/u).filter(x=>x.trim()).map(line=>{
  const parts=line.split('=');if(parts.length!==2)throw TypeError('Use shortform = full phrase');
  return {short:parts[0].trim(),full:parts[1].trim()};
 });
 compilePronunciation({version:1,enabled:true,custom});return custom;
}
export function readPronunciation(storage){
 const raw=storage.getItem(pronunciationKey);
 if(raw===null)return defaultPronunciation();
 if(raw.length>16000)throw TypeError('Dictionary too large');
 const config=JSON.parse(raw);compilePronunciation(config);return config;
}
export function spokenComment(row,dictionary){
 const text=row.text,offset=row.commentOffset;
 if(!dictionary||!Number.isSafeInteger(offset)||offset<3||offset>=text.length||text.slice(offset-2,offset)!==': ')return text;
 return text.slice(0,offset)+dictionary.expand(text.slice(offset));
}
