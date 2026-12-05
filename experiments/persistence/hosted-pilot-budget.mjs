// Planning only: conservative arithmetic for a single synthetic cloud pilot.
// This is not provider billing telemetry, a runtime quota enforcer, or a price guarantee.
export const freeCaps=Object.freeze({requests:100000,rowsRead:5000000,rowsWritten:100000,durationGBs:13000,storedBytes:5000000000});
export function estimatePilot({hours=4,pollSeconds=2,eventsPerSecond=.25,parallelSessions=1,accountFraction=.7,overheadFactor=1.2}={}){
 for(const [key,n] of Object.entries({hours,pollSeconds,eventsPerSecond,parallelSessions,accountFraction,overheadFactor})){
  if(typeof n!=='number'||!Number.isFinite(n)||n<0)throw new TypeError('Invalid '+key);
 }
 if(hours<=0||hours>24||pollSeconds<1||pollSeconds>60||eventsPerSecond>100||!Number.isSafeInteger(parallelSessions)||parallelSessions<1||parallelSessions>1000||accountFraction<=0||accountFraction>1||overheadFactor<1||overheadFactor>10)throw new RangeError('Outside planning bounds');
 const seconds=hours*3600,events=Math.ceil(seconds*eventsPerSecond)*parallelSessions;
 const idlePolls=Math.ceil(seconds/pollSeconds)*parallelSessions;
 // At most one additional catch-up poll, one ACK and one admission per event
 // under this scenario. Assume a preflight for every consumer poll and ACK.
 const polls=idlePolls+events;
 const requests=Math.ceil((2*polls+3*events+10*parallelSessions)*overheadFactor);
 // Logical writes per delivery: insert, highest update, offered update,
 // delete, acked update, admission receipt insert, rate counter update and expiry receipt deletion. Multiply by two for internal metadata/index allowance.
 const rowsWritten=Math.ceil((16*events+10*parallelSessions)*overheadFactor);
 // Bound a scenario with a 32-row read page and cursor bookkeeping; actual
 // database/query metering must be observed on the target runtime.
 const rowsRead=Math.ceil((40*polls+10*events+10*parallelSessions)*overheadFactor);
 // Pessimistic resident allocation for the whole session; no claim of actual hibernation.
 const durationGBs=Math.ceil(seconds*.128*parallelSessions*overheadFactor);
 const storedBytes=parallelSessions*(128*16000+3600*256)*2;
 const estimated={requests,rowsRead,rowsWritten,durationGBs,storedBytes};
 const budget=Object.fromEntries(Object.entries(freeCaps).map(([k,v])=>[k,Math.floor(v*accountFraction)]));
 const exceeded=Object.keys(estimated).filter(k=>estimated[k]>budget[k]);
 return {events,polls,estimated,budget,exceeded,withinPlanningBudget:exceeded.length===0};
}
