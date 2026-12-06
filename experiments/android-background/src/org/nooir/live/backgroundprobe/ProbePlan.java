package org.nooir.live.backgroundprobe;
final class ProbePlan {
 static final long DURATION_MS=120000L, INTERVAL_MS=10000L;
 private final long start; private int next=0;
 ProbePlan(long start){this.start=start;}
 boolean expired(long now){return now<start||now-start>=DURATION_MS;}
 int due(long now){
  if(expired(now))return -1;
  int slot=(int)((now-start)/INTERVAL_MS);
  if(slot<next)return -1;
  next=slot+1;return slot+1;
 }
}
