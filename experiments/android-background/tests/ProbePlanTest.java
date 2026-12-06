package org.nooir.live.backgroundprobe;
public final class ProbePlanTest {
 static void expect(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){
  ProbePlan p=new ProbePlan(1000L);
  expect(p.due(1000)==1);expect(p.due(1001)==-1);
  expect(p.due(10999)==-1);expect(p.due(11000)==2);
  expect(p.due(61000)==7);expect(p.due(61001)==-1);
  expect(p.due(120999)==12);expect(p.expired(121000));
  expect(p.due(121000)==-1);expect(p.due(999)==-1);
  System.out.println("PASS: finite duration, no catch-up, elapsed clock");
 }
}
