// A read-only planner for the future Co-host playback owner. The original
// interaction is always present; approved answers are separate utterances.
// No cooldown reservation or speech is performed here.
export function planCohostSpeech(row,{faq,mode='reader',now,context=null}={}){
 if(!row||typeof row.text!=='string'||!row.text||!['ms-MY','en-US'].includes(row.lang))throw TypeError('Invalid speech row');
 const original={text:row.text,lang:row.lang};
 const fallback=reason=>({kind:'read',reason,utterances:[original]});
 if(mode!=='automatic')return fallback('reader-mode');
 const offset=row.commentOffset;
 if(!Number.isSafeInteger(offset)||offset<3||offset>=row.text.length||row.text.slice(offset-2,offset)!==': ')return fallback('not-typed-comment');
 const match=faq?.match(row.text.slice(offset),{now,context});
 if(match?.kind!=='answer')return fallback(match?.reason||'faq-unavailable');
 return {kind:'answer',faqId:match.faqId,utterances:[original,{text:match.text,lang:match.lang}]};
}
