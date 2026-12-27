// Independently reconstruct every imported manifest with the production engine.
// Also compare the proposed minimum adjacent swap count to a BFS in permutation space.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {routes} from '../docs/lib/festival.js';
import {live,adjacent,kind,witness,swaps,checkSheet,lines} from '../docs/lib/arrival.js';
import {csv} from '../docs/lib/records.js';
const groups=JSON.parse(fs.readFileSync(new URL('../docs/data/shipments.json',import.meta.url)));
const sum={plans:0,all:0,some:0,none:0,states:0,arcs:0,stuck:0,proofs:0};
for(const [id,rows] of groups.entries()){
  const base=routes[id];
  const q=[base],min=new Map([[base,0]]);
  for(const v of q)for(const pos of [0,1,2,4,5,6]){
    const u=adjacent(v,pos);
    if(!min.has(u)){q.push(u);min.set(u,min.get(v)+1)}
  }
  assert.equal(rows.length,min.size);
  for(const r of rows){
    const [code,n,e,d,t]=r;
    assert.equal(swaps(base,code).length,min.get(code));
    min.delete(code);
    const imported=checkSheet(csv(lines(id,code)));
    assert.equal(imported.id,id);assert.equal(imported.code,code);
    const g=live(id,r);
    sum[kind(r)]++;sum.plans++;sum.states+=n;sum.arcs+=e;sum.stuck+=d;
    const win=witness(g),trap=witness(g,'trap');
    if(t===null)assert.equal(win,null);
    else {assert.equal(win.at(-1).s.spent,t);assert.equal(win.at(-1).s.sent,3);sum.proofs++}
    if(!d)assert.equal(trap,null);
    else {
      assert.equal(trap.at(-1).can,false);
      assert.equal(trap.length===1,t===null);
      if(trap.length>1)assert.ok(trap.slice(0,-1).every(x=>x.can));
      sum.proofs++;
    }
  }
  assert.equal(min.size,0);
  console.log('Shift',id+1,rows.length,'schedules verified.');
}
assert.deepEqual(sum,{plans:3312,all:2934,some:324,none:54,states:1628932,arcs:6004082,stuck:41256,proofs:3636});
console.log(JSON.stringify(sum));
