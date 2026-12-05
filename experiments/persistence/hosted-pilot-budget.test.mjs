import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimatePilot} from './hosted-pilot-budget.mjs';
test('four-hour modest synthetic session fits conservative allocated caps',()=>{
 const r=estimatePilot();
 assert.equal(r.events,3600);assert.equal(r.polls,10800);
 assert.equal(r.estimated.requests,38892);assert.equal(r.estimated.rowsWritten,69132);
 assert.equal(r.withinPlanningBudget,true);assert.deepEqual(r.exceeded,[]);
});
test('higher event rate or simultaneous sessions exhaust planning budget',()=>{
 assert.ok(estimatePilot({eventsPerSecond:1}).exceeded.includes('rowsWritten'));
 assert.equal(estimatePilot({parallelSessions:4}).withinPlanningBudget,false);
});
test('quota estimates fail closed for nonsensical or unbounded settings',()=>{
 for(const args of [{hours:0},{pollSeconds:0},{eventsPerSecond:Infinity},{parallelSessions:1.5},{accountFraction:1.1},{overheadFactor:.5}])assert.throws(()=>estimatePilot(args));
});
