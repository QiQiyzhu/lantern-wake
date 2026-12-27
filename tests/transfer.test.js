import {test} from 'node:test';
import A from 'node:assert/strict';
import {scenes,version,flow,token,parseTicket,assess,makeBatch,restore,ingest,receipt,report,sequence,sizes} from '../docs/lib/transfer.js';
import {fairGraph,replayFair,canDeliver,orderImpact,keyOf,craft} from '../docs/lib/festival.js';

const rng=()=>{let n=993;return ()=>n=(Math.imul(n,1664525)+1013904223)>>>0};
const plan=(n=8)=>makeBatch(n,rng());
const copy=x=>JSON.parse(JSON.stringify(x));
const right={short:'no',spare:'yes',koi:3,chime:7};
function finish(t,override={}){
  return flow(t).map(([k,v])=>[k,override[k]??right[k]??v[0]]);
}
function stop(t,at,override={}){
  const steps=finish(t,override);
  return [...steps.slice(0,steps.findIndex(v=>v[0]===at)),['stop',at]];
}
test('LF-T1 • all five boards are reachable in real shifts, and each effect matches the live warning',()=>{
  A.equal(Object.keys(scenes).length,5);
  for(const [k,s] of Object.entries(scenes)){
    const g=fairGraph(s.num-1),x=replayFair(s.num-1,s.path);
    A.equal(x.board.length,7);A.equal(x.sent,1);A.ok(canDeliver(x));A.ok(Number.isFinite(g.dist[g.keys.get(keyOf(x))]));
    for(const [item,v] of Object.entries(s.options)){
      const z=craft(x,v.a),hit=orderImpact(x,v.a,g);
      A.deepEqual(z,v.after);A.equal(v.ready,z.board.includes(3)&&z.board.includes(7));
      A.equal(v.left,x.board.filter(n=>n===+item).length-2);
      A.equal(hit?.order??null,v.ready?null:2);
      if(!v.ready)A.ok(hit.ready);
      A.equal(v.ready,k==='spare'||k==='koi'&&+item===3||k==='chime'&&+item===7);
    }
  }
});
test('LF-T1 • tickets, block permutations and constraints survive serialization',()=>{
  for(const n of sizes){
    const p=plan(n);A.deepEqual(restore(copy(p)),p);
    A.equal(new Set(p.slots.map(v=>v.slot)).size,n);
    for(let i=0;i<n;i+=8){
      const names=p.slots.slice(i,i+8).map(t=>t.arm+t.order).sort();
      A.deepEqual(names,['A0','A1','A2','A3','B0','B1','B2','B3']);
      for(let j=i;j<i+8;j+=2){
        const t=p.slots[j],v=p.slots[j+1];A.deepEqual(parseTicket(token(t)),t);
        A.equal(t.order,v.order);A.notEqual(t.arm,v.arm);
        A.deepEqual(flow(t).filter(([k])=>k!=='predict'),flow(v).filter(([k])=>k!=='predict'));
      }
    }
  }
  A.throws(()=>makeBatch(9));A.throws(()=>makeBatch(8,()=>3));
  A.throws(()=>parseTicket(token(plan().slots[0])+'\n'));A.throws(()=>sequence(4));
  for(const fn of [a=>a.slots[0].arm=a.slots[1].arm,a=>a.slots[1].slot=a.slots[2].slot,a=>a.slots[0].order=8,a=>a.tag='x']){
    const q=plan();fn(q);A.throws(()=>restore(q));
  }
});
test('LF-T1 • exhaustive full paths and stopping prefixes use the correct denominators',()=>{
  let completed=0,partial=0;
  for(const t of plan().slots){
    const steps=flow(t);
    function walk(ev){
      if(ev.length===steps.length){
        completed++;
        const a=assess(t,ev),v=Object.fromEntries(ev);
        A.equal(a.done,true);A.equal(a.judgments,v.short==='no'&&v.spare==='yes');
        A.equal(a.move,t.order<2?v.koi===3:v.chime===7);
        A.equal(a.verdicts.length,3);
        A.equal(a.prediction,t.arm==='A'?null:v.predict);
        A.equal(a.confidence,v.confidence);
        return;
      }
      const [k,choices]=steps[ev.length];
      if(ev.length){
        const s=assess(t,[...ev,['stop',k]]);partial++;
        const v=Object.fromEntries(ev);
        A.equal(s.done,false);
        A.equal(s.judgments,v.short&&v.spare?v.short==='no'&&v.spare==='yes':null);
        A.equal(s.move,k==='confidence'?v.koi===3||v.chime===7:null);
      }
      for(const x of choices)walk([...ev,[k,x]]);
    }
    walk([]);
  }
  A.equal(completed,1296);A.equal(partial,660);
});
test('LF-T1 • no skipped stages, free text, forged grades or mismatched slots',()=>{
  const p=plan(),t=p.slots[0],base=receipt(t,finish(t));
  for(const op of [r=>r.grade=1,r=>r.v='old',r=>r.ticket+='test',r=>r.events[1].push('x'),r=>r.events.pop(),r=>r.events.reverse(),r=>r.events[1]=['stop',r.events[1][0]],r=>r.events.at(-1)[1]='anything',r=>r.ticket=token({...t,arm:t.arm==='A'?'B':'A'}),r=>r.ticket=token({...t,batch:'0123456789ab'})]){
    const c=copy(base);op(c);
    const x=ingest(p,[c]);A.equal(x.next.replies.length,0);A.notEqual(x.results[0],'ok');
  }
  A.throws(()=>receipt(t,[['stop','start']]));
  A.throws(()=>restore({...p,replies:[base,copy(base)]}));
  A.throws(()=>ingest(p,Array(193).fill(base)));
});
test('LF-T1 • deduplication, conflict handling and stable originals',()=>{
  const p=plan(),[t,u]=p.slots;
  const a=receipt(t,finish(t)),b=receipt(t,finish(t,{short:'yes'})),c=receipt(u,finish(u));
  const r=ingest(p,[a,b,c,copy(c),null]);
  A.deepEqual(r.results,['conflict','conflict','ok','repeat','format']);A.deepEqual(r.next.replies,[c]);
  A.deepEqual(ingest(p,[b,a]).results,['conflict','conflict']);
  const v=ingest(r.next,[a,c]);A.deepEqual(v.results,['ok','repeat']);
  const mismatch=ingest(v.next,[b]);A.deepEqual(mismatch.results,['conflict']);
  A.deepEqual(mismatch.next,v.next);A.equal(p.replies.length,0);
});
test('LF-T1 • bounded missing outcomes agree with brute-force imputation and paired comparison',()=>{
  const p=plan(),q=report(p);
  A.equal(q.move.diff,null);A.equal(q.move.low,-1);A.equal(q.move.high,1);
  const a=p.slots.filter(t=>t.arm==='A'),b=p.slots.filter(t=>t.arm==='B');
  const first=t=>sequence(t.order)[0],second=t=>sequence(t.order)[1];
  const v=[
    receipt(a[0],finish(a[0])),receipt(b[0],finish(b[0],{spare:'no'})),
    receipt(a[1],stop(a[1],second(a[1]),{[first(a[1])]:'unsure'})),
    receipt(b[1],stop(b[1],second(b[1]))),
    receipt(b[2],finish(b[2])),receipt(a[3],stop(a[3],'confidence'))
  ];
  const d=report(ingest(p,v).next),m=d.judgments;
  A.equal(d.got,6);A.equal(d.stops,3);
  A.equal(m.a.observed,2);A.equal(m.a.pos,2);A.equal(m.a.ruledOut,1);
  A.equal(m.diff,-.5);A.equal(m.pairedDiff,-1);A.equal(m.pairs,1);
  const possibilities=[];
  for(const xa of [0,1])for(const xb of [0,1])for(const yb of [0,1])possibilities.push((1+xb+yb-2-xa)/4);
  A.equal(m.low,Math.min(...possibilities));A.equal(m.high,Math.max(...possibilities));
  A.equal(d.done.a.pos,1);A.equal(d.done.b.pos,2);
});
test('LF-T1 • a full backup round-trip replays every receipt and remains under local import limits',()=>{
  const p=plan(96);
  const xs=p.slots.map(t=>receipt(t,finish(t)));A.ok(xs.every(x=>JSON.stringify(x,null,2).length<4096));
  const m=ingest(p,xs),backup=JSON.stringify(m.next,null,2);
  A.ok(backup.length<145000);A.deepEqual(restore(JSON.parse(backup)),m.next);
  const d=report(m.next);
  for(const k of ['judgments','move','done']){
    A.equal(d[k].pairs,48);A.equal(d[k].diff,0);A.equal(d[k].high,0);A.equal(d[k].low,0);
  }
  A.equal(m.next.v,version);
});
