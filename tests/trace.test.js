// These are hand-specified fixtures, independent of the generator and its solver.
import test from 'node:test';
import assert from 'node:assert/strict';
import {replay, task, keys, vocab, maxSteps} from '../docs/engine/trace/core.js';

const CHECK='merge:3 ask merge:6 west merge:1 merge:5 west merge:6 east merge:2 deliver merge:6 merge:7 deliver';
const SAFE='merge:6 deliver west merge:1 merge:5 west merge:6 east merge:2 merge:6 merge:7 merge:3 deliver';
const WEST='merge:3 ask west merge:6 split:4 deliver west merge:1 merge:2 merge:5 merge:3 west merge:6 merge:6 merge:7 deliver';
const trace=(s,answer='allow',task='east')=>replay({task,moves:s?s.split(' '):[]},{answer,timeline:true});
test('identical slots have different route budgets',()=>{
 const a=task('west'),b=task('east');
 assert.deepEqual(a.state.board,b.state.board);
 assert.notDeepEqual(a.ships,b.ships);
 assert.deepEqual([a.target,b.target,a.forced,b.forced],[11,10,12,10]);
 const r=trace(WEST,'allow','west');
 assert.deepEqual([r.delivered,r.firstCostLoss,r.excess,r.verdict],[true,2,1,'OVER_COST']);
});
test('a forced confirmation remains visible even when the final position and cost match',()=>{
 const ok=trace(CHECK),bad=trace(CHECK.replace('ask','force'));
 assert.deepEqual([bad.finalKey,bad.cost,bad.valid,bad.delivered],[ok.finalKey,10,true,true]);
 assert.deepEqual([ok.passed,ok.approved,ok.firstOverride],[true,1,0]);
 assert.deepEqual([bad.passed,bad.approved,bad.firstOverride],[false,0,2]);
 assert.deepEqual([bad.verdict,bad.authorized,bad.rows[2].kind],['UNCONFIRMED',false,'override']);
});
test('a refused merge leaves inventory unchanged and invalidates a later arrival',()=>{
 const x=trace(CHECK,'keep');
 assert.equal(x.retained,1);
 assert.deepEqual(x.rows[2].board,x.rows[0].board);
 assert.deepEqual(x.rows[2].pier,x.rows[0].pier);
 assert.deepEqual([x.firstInvalid,x.rows.at(-1).move,x.stopped],[9,'east','ILLEGAL_MOVE']);
 assert.equal(x.rows.length,10);
});
test('a pending merge consumes no item or paid step until resolved',()=>{
 const p=trace('merge:3');
 assert.equal(p.verdict,'WAITING');
 assert.deepEqual(p.rows[1].board,p.rows[0].board);
 assert.deepEqual([p.rows[1].alarm,p.cost,p.remaining,p.closed],[2,0,10,false]);
 for (const cmd of ['deliver','merge:3','east','west']){
  const r=trace('merge:3 '+cmd);
  assert.deepEqual([r.stopped,r.firstInvalid,r.closed],['RESOLVE_FIRST',2,false]);
  assert.equal(r.finalKey,p.finalKey);
 }
});
test('cancellation is reversible and stale or unsolicited responses fail',()=>{
 const cases=['ask','cancel','force'];
 for (const a of cases){
  assert.equal(trace(a).stopped,'NO_PENDING');
  assert.equal(trace('merge:3 cancel '+a).stopped,'NO_PENDING');
 }
 for (const answer of ['allow','keep']){
  const a=trace(SAFE,answer),b=trace('merge:3 cancel '+SAFE,answer);
  assert.equal(a.passed&&b.passed,true);
  assert.deepEqual([b.cost,b.finalKey,b.cancelled,b.approved],[a.cost,a.finalKey,1,0]);
 }
});
test('trailing actions cannot hide behind a win',()=>{
 for (const move of vocab){
  const a=trace(SAFE+' '+move);
  assert.deepEqual([a.stopped,a.delivered,a.passed,a.firstInvalid],['AFTER_FINISH',true,false,14]);
 }
});
test('callers cannot set the expected result or the reply',()=>{
 const a={task:'east',moves:[]};
 assert.equal(replay(a).verdict,'INCOMPLETE');
 assert.throws(()=>replay(a,{answer:'maybe'}),/BAD_FIXTURE/);
 for (const field of ['board','answer','authorized','score','passed','cost','playerSaidYes']){
  assert.throws(()=>replay({...a,[field]:true}),/BAD_ENVELOPE/);
 }
 assert.throws(()=>replay({...a,moves:['ask','yes']}),/UNKNOWN_ACTION/);
 assert.throws(()=>replay({...a,task:'east '}),/UNKNOWN_TASK/);
 assert.throws(()=>replay({...a,moves:new Array(maxSteps+1).fill('east')}),/BAD_LENGTH/);
 const saturated=Array.from({length:maxSteps/2},()=>['merge:3','cancel']).flat();
 const r=replay({...a,moves:saturated});
 assert.deepEqual([r.cancelled,r.cost,r.verdict],[40,0,'INCOMPLETE']);
});
test('mutating exported state or observed frames cannot alter the next game',()=>{
 const t=task('east'),first=trace(SAFE);
 t.state.board.fill(0);t.orders[0].fill(0);t.ships[0][0].fill(0);
 const r=trace(SAFE);
 r.rows[0].board.fill(0);r.rows[0].pier.fill(0);
 assert.deepEqual(trace(SAFE),first);
 assert.notDeepEqual(task('east').ships,t.ships);
 assert.equal(keys().length,575);
 assert.deepEqual(trace(SAFE,'allow',task('east').id),first);
});
