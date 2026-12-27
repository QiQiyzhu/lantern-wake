import {test} from 'node:test';
import A from 'node:assert/strict';
import {makePlan,invitation,parseInvitation,checkReply,replyFor,readPlan,mergeReplies,fieldStats,inspectReply,asTrial,sizes} from '../docs/lib/field.js';
import {token,fromToken} from '../docs/lib/records.js';
const win=[22,47,9,0,1,3,49,24,33,73,32,21],next=(p,i=0)=>invitation(p.id,p.slots[i]);
const copy=x=>JSON.parse(JSON.stringify(x));
function rig(n=8){let k=42;return makePlan(n,()=>{k=(Math.imul(k,1664525)+1013904223)>>>0;return (k^(k>>>12))>>>0})}
test('F1 assigns balanced unique slots; only complete invitations parse',()=>{
  for(const n of sizes){
    const p=makePlan(n);A.deepEqual(readPlan(copy(p)),p);
    A.equal(p.slots.filter(s=>s.arm==='B').length,n/2);
    A.equal(new Set(p.slots.map(x=>x.key)).size,n);
    for(const slot of p.slots){
      const t=invitation(p.id,slot);
      A.deepEqual(parseInvitation(t),{version:p.version,id:p.id,...slot});
      for(const bad of [t+'x',t.slice(1),t.replace('TL-F1','TL-F2'),'previewA',t.slice(0,-1)+'X',''])A.throws(()=>parseInvitation(bad));
    }
  }
  A.throws(()=>makePlan(16));A.throws(()=>makePlan(8,()=>10));
});
test('F1 recomputes outcomes and allows empty or incomplete playback without recording a loss',()=>{
  const p=rig(),id=next(p);
  for(const [commands,result] of [[[],'quit'],[[22],'quit'],[win,'won']]){
    const r=replyFor(id,commands);
    A.equal(r.outcome,result);A.equal(inspectReply(r).completed,result!=='quit');
    A.deepEqual(fromToken(token(asTrial(r))).commands,commands);
    A.deepEqual(checkReply(r,p),r);
  }
  A.equal(inspectReply(replyFor(id,[])).took,null);
  A.equal(inspectReply(replyFor(id,[70])).took,true); // passed F1 and stopped on G1
  A.equal(inspectReply(replyFor(id,[70])).first,'G1');
  A.equal(inspectReply(replyFor(id,[22])).took,false);
});
test('F1 rejects foreign groups, changed outcomes, extra identity fields and illegal steps',()=>{
  const p=rig(),r=replyFor(next(p),win,'yes');
  const patches=[{other:'unexpected'},{arm:r.arm==='A'?'B':'A'},{outcome:'sunk'},{key:'xxxxxxxxxx'},{id:'zzzzzzzzzz'},{commands:[99]},{commands:['22']},{commands:[...win,22]},{commands:[-3]},{commands:win.concat(win)},{answer:'故意塞入的额外文本'},{answer:null}];
  const bad=patches.map(x=>({...r,...x}));
  for(const b of bad)A.throws(()=>checkReply(b,p));
  const out=mergeReplies(p,[...bad,r,r]);A.equal(out.plan.replies.length,1);
  A.equal(out.results.filter(x=>x.status==='invalid').length,bad.length);
  A.equal(out.results.at(-1).status,'duplicate');
  A.equal(p.replies.length,0);
});
test('F1 has no last-file-wins policy; backup validation checks conflicts, counts and versions',()=>{
  const p=rig(),r1=replyFor(next(p),[22]),r2=replyFor(next(p),[28]);
  for(const a of [[r1,r2],[r2,r1],[r1,r2,r1]]){
    const {plan,results}=mergeReplies(p,a);A.deepEqual(plan,p);A.ok(results.every(x=>x.status==='conflict'));
  }
  const got=mergeReplies(p,[r1]).plan,again=mergeReplies(got,[r2,r1]);A.deepEqual(again.plan,got);
  A.deepEqual(again.results.map(r=>r.status),['conflict','duplicate']);
  A.throws(()=>readPlan({...p,replies:[r1,r1]}));
  A.throws(()=>readPlan({...p,slots:p.slots.map(s=>({...s,arm:'B'}))}));
  A.throws(()=>readPlan({...p,version:'old'}));A.throws(()=>readPlan({...p,slots:[...p.slots.slice(1),p.slots[1]]}));
});
test('F1 values and missing-data bounds match direct enumeration of binary completions',()=>{
  const p=rig(),take=arm=>p.slots.filter(x=>x.arm===arm).map(x=>invitation(p.id,x));
  const a=take('A'),b=take('B');
  const none=fieldStats(p);A.equal(none.took.diff,null);A.deepEqual(none.took.bounds,[-1,1]);
  p.replies=[replyFor(a[0],[28],'yes'),replyFor(a[1],[]),replyFor(a[2],win,'no'),replyFor(b[0],[70],'no'),replyFor(b[1],[],'unsure')];
  const out=fieldStats(p);A.equal(out.all,5);
  A.equal(out.A.done,1);A.equal(out.B.done,0);A.equal(out.B.quit,2);A.equal(out.A.missing,1);
  A.equal(out.took.diff,.5);A.equal(out.clarity.diff,0);A.deepEqual(out.took.bounds,[-.5,.75]);
  for(const key of ['took','won','clarity']){
    const choices=x=>Array.from({length:x.n-x[key].seen+1},(_,j)=>(x[key].hits+j)/x.n);
    const d=choices(out.B).flatMap(b=>choices(out.A).map(a=>b-a));
    A.deepEqual(out[key].bounds,[Math.min(...d),Math.max(...d)]);
  }
});
