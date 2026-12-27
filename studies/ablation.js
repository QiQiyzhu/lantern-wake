// Follow-up after observing LW-01. Keep this exploratory experiment independent of the main table.
import {writeFileSync} from 'node:fs';
import A from 'node:assert/strict';
import {LEVELS} from '../docs/lib/charts.js';
import {FIRST} from '../docs/lib/first.js';
import {compile,solve,initial,run} from '../docs/lib/sea.js';
import {stream,simulate} from '../docs/lib/pilot.js';
import {summarize,bootstrap} from '../docs/lib/stats.js';
const start=847000,n=1024,level=11;
const factors=[[12,1],[13,1],[12,0],[13,0]];
const variants=factors.map(([limit,phase])=>{
  const spec=structuredClone(FIRST[level-1].spec);spec.enemies[1][3]=phase;spec.limit=limit;
  const L=compile(spec),cert=solve(L,initial(L),450000,true);
  A.notEqual(cert.status,'budget');
  return {limit,phase,cert,L,rows:[]};
});
A.deepEqual(variants.at(-1).L.spec,LEVELS[level-1].spec);
const blocks=[];
for(let j=0;j<n;j++){
  const seed=start+j,totals=Array(4).fill(0);
  for(let k=0;k<3;k++){
    const noise=stream(seed,level,k);
    variants.forEach(({L,rows},v)=>{
      const result=simulate(L,k,noise);
      totals[v]+=result.won/3;
      rows.push({seed,k,result});
    });
  }
  blocks.push(totals[3]-totals[2]-totals[1]+totals[0]);
}
const tests=variants.map(({limit,phase,cert,rows},i)=>{
  const diff=summarize(rows.map((v,j)=>({seed:v.seed,a:variants[0].rows[j].result,b:v.result})),2000,91357);
  return {limit,phase,cert:cert.route.length||null,diff};
});
const interaction=blocks.reduce((a,b)=>a+b,0)/blocks.length,ci=bootstrap(blocks,2000,91357);
const extra=compile({...FIRST[10].spec,limit:15});
const q=solve(extra,initial(extra),450000,true);
A.equal(q.status,'impossible');
const spare={n:128,start:700100};
const f=compile(LEVELS[11].spec),g=compile({...LEVELS[11].spec,energy:1}),rows=[];
for(let j=0;j<spare.n;j++){
  for(let k=0;k<3;k++){
    const seed=spare.start+j,noise=stream(seed,12,k);
    rows.push({seed,a:simulate(f,k,noise),b:simulate(g,k,noise)});
  }
}
const rollback12={...spare,diff:summarize(rows,2000)};
const result={start,n,level,tests,interaction,ci,extended:q,rollback12};
writeFileSync(new URL('../docs/data/ablation.json',import.meta.url),JSON.stringify(result));
console.table(tests.map(({limit,phase,cert,diff})=>({limit,phase,cert,wins:diff.b.wins,rate:diff.b.win.toFixed(4),sunk:diff.b.sinks,expired:diff.b.timeouts,gained:diff.gained,lost:diff.lost})));
console.log('interaction',interaction,ci,'rollback',rollback12.diff.delta);
