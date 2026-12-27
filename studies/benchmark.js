import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {compile,initial,solve,run,medals,RULES} from '../docs/lib/sea.js';
import {LEVELS} from '../docs/lib/charts.js';
import {FIRST} from '../docs/lib/first.js';
import {PROTOCOL,layout} from '../docs/lib/protocol.js';
import {expand,compact,simulatePairs,digestRows,reproduce} from '../docs/lib/compare.js';
import {packResult} from '../docs/lib/pilot.js';
const w=fileURLToPath(new URL('../docs/data/',import.meta.url));
const proofs=[];
for(const [j,row] of LEVELS.entries()) {
  const stage=[];
  for(const [idx,spec] of [FIRST[j].spec,row.spec].entries()){
    const L=compile(spec);
    const r=solve(L,initial(L),450000),safe=solve(L,initial(L),450000,true);
    assert.equal(r.status,'solved');
    assert.equal(run(L,r.route).end.status,'won');
    const par=idx?row.par:FIRST[j].par;
    if(idx) {
      assert.equal(safe.status,'solved');
      assert.equal(medals(L,run(L,safe.route).end,par),3);
    }
    stage.push({par,shortest:r.route,minSafe:safe.status==='solved'?safe.route:null,visited:r.visited,
      three:safe.status==='solved'&&safe.route.length<=par});
  }
  proofs.push({id:row.id,a:stage[0],b:stage[1]});
}
const t=performance.now(),pairs=simulatePairs({}),d=digestRows(pairs),rows=compact(pairs);
const coords=new Set();let control=0,diverged=0;
for(const row of pairs) {
  coords.add([row.id,row.brain,row.seed].join('/'));
  if(!PROTOCOL.changed.includes(row.id)){
    assert.deepEqual(packResult(row.a),packResult(row.b));control++;
  }else if(row.a.won!==row.b.won)diverged++;
}
assert.equal(coords.size,PROTOCOL.roles*PROTOCOL.boards*PROTOCOL.blocks);
assert.equal(coords.size,pairs.length);
const check=expand(rows);
for(let index=0;index<check.length;index+=17)for(const arm of ['a','b'])reproduce(check[index],arm);
const result={rules:RULES,protocol:PROTOCOL,layout,proofs,control,diverged,...d};
fs.writeFileSync(w+'scorecard.json',JSON.stringify(result));
fs.writeFileSync(w+'paired.json',JSON.stringify(rows));
const display=s=>[s.a.wins,s.b.wins,s.n,+(100*s.delta).toFixed(2),s.ci.map(x=>+(100*x).toFixed(2)),s.gained,s.lost];
console.log('Elapsed ms',Math.round(performance.now()-t),'controls',control,'three-star',proofs.filter(p=>p.a.three).length,proofs.filter(p=>p.b.three).length);
console.log('Overall',display(d.all),'Changed',display(d.target));
console.log('Sunk',d.all.a.sinks,d.all.b.sinks,'Mean turns',d.all.a.meanTurns,d.all.b.meanTurns,'Timeout',d.all.a.timeouts,d.all.b.timeouts);
for(const section of [...d.byLevel,...d.byBrain])console.log(section.id??'pilot'+section.brain,...display(section));
