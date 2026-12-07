import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
// Experimental local spool for synthetic events only. A persistent stream epoch
// and offered/acknowledged cursors survive clean close/reopen. No public server.
export function openFixtureSpool(path,{capacity=128}={}){
 if(typeof path!=='string'||!path||path===':memory:')throw new TypeError('File-backed fixture spool required');
 if(!Number.isSafeInteger(capacity)||capacity<1||capacity>10000)throw new TypeError('Invalid capacity');
 const db=new DatabaseSync(path,{timeout:1000,allowExtension:false});
 function transaction(fn){
  db.exec('BEGIN IMMEDIATE');
  try{const value=fn();db.exec('COMMIT');return value;}
  catch(error){try{db.exec('ROLLBACK');}catch{}throw error;}
 }
 try{
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  db.exec(`CREATE TABLE IF NOT EXISTS spool_state(
    id INTEGER PRIMARY KEY CHECK(id=1), epoch TEXT NOT NULL,
    highest INTEGER NOT NULL CHECK(highest>=0),
    offered INTEGER NOT NULL CHECK(offered>=0 AND offered<=highest),
    acked INTEGER NOT NULL CHECK(acked>=0 AND acked<=offered),
    capacity INTEGER NOT NULL CHECK(capacity>=1 AND capacity<=10000)
   ) STRICT;
   CREATE TABLE IF NOT EXISTS spool_frames(seq INTEGER PRIMARY KEY, raw TEXT NOT NULL) STRICT;`);
  const state=()=>db.prepare('SELECT epoch,highest,offered,acked,capacity FROM spool_state WHERE id=1').get();
  transaction(()=>{
   db.prepare('INSERT OR IGNORE INTO spool_state VALUES (1,?,0,0,0,?)').run('fixture-'+randomUUID(),capacity);
   const s=state();
   if(s.capacity!==capacity)throw new Error('Spool capacity mismatch');
   const count=db.prepare('SELECT COUNT(*) AS n,MIN(seq) AS first,MAX(seq) AS last FROM spool_frames').get();
   if(count.n!==s.highest-s.acked||(count.n>0&&(count.first!==s.acked+1||count.last!==s.highest)))throw new Error('Spool sequence invariant failed');
  });
  const streamId=state().epoch;
  function publish(raw){
   if(raw?.platform!=='simulator')throw new TypeError('Synthetic events only');
   const encoded=JSON.stringify(raw);
   if(Buffer.byteLength(encoded)>16000)return {accepted:false,reason:'frame-too-large'};
   return transaction(()=>{
    const s=state();
    if(s.highest-s.acked>=capacity)return {accepted:false,reason:'backpressure'};
    if(s.highest>=Number.MAX_SAFE_INTEGER-1)throw new RangeError('Sequence exhausted');
    const seq=s.highest+1;
    db.prepare('INSERT INTO spool_frames(seq,raw) VALUES (?,?)').run(seq,encoded);
    db.prepare('UPDATE spool_state SET highest=? WHERE id=1').run(seq);
    return {accepted:true,sequence:seq};
   });
  }
  function read(after){
   return transaction(()=>{
    const s=state();
    if(!Number.isSafeInteger(after)||after<0||after>s.highest||after>s.offered)return {status:400,error:'invalid-cursor'};
    if(after<s.acked)return {status:409,error:'replay-unavailable',acknowledged:s.acked,highest:s.highest};
    const frames=db.prepare('SELECT seq,raw FROM spool_frames WHERE seq>? ORDER BY seq LIMIT 32').all(after).map(r=>({streamId,sequence:r.seq,raw:JSON.parse(r.raw)}));
    if(frames.length)db.prepare('UPDATE spool_state SET offered=MAX(offered,?) WHERE id=1').run(frames.at(-1).sequence);
    return {status:200,streamId,frames,highest:s.highest,acknowledged:s.acked};
   });
  }
  function acknowledge(through){
   return transaction(()=>{
    const s=state();
    if(!Number.isSafeInteger(through)||through<0||through>s.offered)return {status:400,error:'invalid-ack'};
    if(through>s.acked){
     db.prepare('DELETE FROM spool_frames WHERE seq<=?').run(through);
     db.prepare('UPDATE spool_state SET acked=? WHERE id=1').run(through);
    }
    return {status:200,acknowledged:Math.max(s.acked,through)};
   });
  }
  return {streamId,publish,read,acknowledge,checkpoint:()=>{const {highest,offered,acked}=state();return {highest,offered,acknowledged:acked};},close:()=>db.close()};
 }catch(error){db.close();throw error;}
}
