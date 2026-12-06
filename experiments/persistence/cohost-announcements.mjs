// Pure optional announcement scheduler. Caller must persist state and reservation
// under exclusive session ownership BEFORE speech. No timers, I/O or audio here.
const MIN=60000,HOUR=60*MIN;
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const triggers=['quiet','periodic','audience','manual'];
export function compileAnnouncements(input){
 if(!input||typeof input.enabled!=='boolean'||!Array.isArray(input.templates)||input.templates.length>50)throw new TypeError('Invalid announcements');
 const {quietMinutes=3,intervalMinutes=10,cooldownMinutes=5,maxPerHour=3,viewerThreshold=50}=input;
 if(!int(quietMinutes,1,60)||!int(intervalMinutes,1,120)||!int(cooldownMinutes,1,60)||!int(maxPerHour,1,12)||!int(viewerThreshold,5,1000000))throw new TypeError('Invalid announcement limits');
 const ids=new Set(),templates=input.templates.map(t=>{
  if(!t||typeof t.id!=='string'||!t.id||t.id.length>64||ids.has(t.id)||typeof t.text!=='string'||!t.text.trim()||t.text.length>600||!['ms-MY','en-US'].includes(t.lang)||typeof t.enabled!=='boolean'||!Array.isArray(t.triggers)||!t.triggers.length||!t.triggers.every(x=>triggers.includes(x)))throw new TypeError('Invalid announcement template');
  const starts=t.starts??null,ends=t.ends??null;
  if(starts!==null&&!int(starts,0,Number.MAX_SAFE_INTEGER)||ends!==null&&!int(ends,0,Number.MAX_SAFE_INTEGER)||starts!==null&&ends!==null&&ends<=starts)throw new TypeError('Invalid announcement validity');
  if(t.context!=null&&(typeof t.context!=='string'||!t.context.trim()||t.context.length>80))throw new TypeError('Invalid context');
  ids.add(t.id);return Object.freeze({id:t.id,text:t.text,lang:t.lang,enabled:t.enabled,triggers:Object.freeze([...new Set(t.triggers)]),starts,ends,context:t.context??null});
 });
 return Object.freeze({enabled:input.enabled,quietMs:quietMinutes*MIN,intervalMs:intervalMinutes*MIN,cooldownMs:cooldownMinutes*MIN,maxPerHour,viewerThreshold,templates:Object.freeze(templates)});
}
export function initialAnnouncementState(now){
 if(!int(now,0,Number.MAX_SAFE_INTEGER))throw new TypeError('Invalid clock');
 return {version:1,clock:now,lastInteraction:now,lastPeriodic:now,quietUsed:false,lastReserved:null,recent:[],counter:0,lastTemplate:null,viewerArmed:false,viewerAt:null,viewerPending:false,pending:null};
}
// Returns a NEW state plus explicit outcome; persist atomically with caller's
// session identity. A reservation is consumed even if speech fails/crashes:
// optional announcements must never replay uncertain audio or crowd comments.
export function advanceAnnouncements(config,previous,{now,interaction=false,viewers=null,busy=true,paused=false,context=null,manualId=null}={}){
 if(!previous||previous.version!==1||!int(now,0,Number.MAX_SAFE_INTEGER)||now<previous.clock)return {state:previous,kind:'blocked',reason:'clock-or-state'};
 const s={...previous,recent:previous.recent.filter(t=>now-t<HOUR),clock:now};
 const result=(kind,reason,extra={})=>({state:s,kind,reason,...extra});
 if(interaction){s.lastInteraction=now;s.quietUsed=false;}
 // Only fresh monotonic viewer observations can create an edge. Initial high
 // sample is not a crossing. Re-arm below 80% to avoid threshold flapping.
 if(viewers&&int(viewers.count,0,100000000)&&int(viewers.at,0,now)&&now-viewers.at<=30000&&(s.viewerAt===null||viewers.at>s.viewerAt)){
  if(s.viewerAt===null||viewers.at-s.viewerAt>30000){s.viewerArmed=viewers.count<config.viewerThreshold;s.viewerPending=false;}
  else if(viewers.count<=Math.floor(config.viewerThreshold*.8)){s.viewerArmed=true;s.viewerPending=false;}
  else if(s.viewerArmed&&viewers.count>=config.viewerThreshold){s.viewerArmed=false;s.viewerPending=true;}
  s.viewerAt=viewers.at;
 }
 if(s.viewerAt===null||now-s.viewerAt>30000){s.viewerPending=false;s.viewerArmed=false;s.viewerAt=null;}
 const periodic=now-s.lastPeriodic>=config.intervalMs;
 const quiet=!s.quietUsed&&now-s.lastInteraction>=config.quietMs;
 const due=manualId!==null?['manual']:[...(s.viewerPending?['audience']:[]),...(quiet?['quiet']:[]),...(periodic?['periodic']:[])];
 const eligibleFor=reason=>config.templates.filter(t=>t.enabled&&t.triggers.includes(reason)&&(!t.context||t.context===context)&&(t.starts===null||now>=t.starts)&&(t.ends===null||now<t.ends)&&(manualId===null||t.id===manualId));
 const reason=due.find(r=>eligibleFor(r).length)||due[0]||null;
 if(periodic)s.lastPeriodic=now; // no catch-up burst
 if(quiet)s.quietUsed=true;
 s.viewerPending=false; // edge consumed even if busy
 if(!reason)return result('idle','not-due');
 if(!config.enabled||paused||busy||s.pending)return result('skipped',!config.enabled?'disabled':paused?'paused':s.pending?'reserved':'busy');
 if(reason!=='manual'&&(s.recent.length>=config.maxPerHour||s.lastReserved!==null&&now-s.lastReserved<config.cooldownMs))return result('skipped','cooldown');
 const eligible=eligibleFor(reason);
 if(!eligible.length)return result('skipped','no-active-template');
 const last=eligible.findIndex(t=>t.id===s.lastTemplate);
 const t=eligible[(last+1)%eligible.length];
 if(s.counter>=Number.MAX_SAFE_INTEGER)return result('blocked','sequence-exhausted');
 const reservation={id:++s.counter,templateId:t.id,text:t.text,lang:t.lang,trigger:reason};
 s.pending=reservation;s.lastTemplate=t.id;s.lastReserved=now;s.recent=[...s.recent,now];
 return result('reserved',reason,{announcement:reservation});
}
export function settleAnnouncement(previous,id,outcome){
 if(!['completed-callback','cancelled','failed','uncertain'].includes(outcome)||previous?.pending?.id!==id)return {state:previous,kind:'conflict'};
 return {state:{...previous,pending:null},kind:'settled',id,outcome};
}
