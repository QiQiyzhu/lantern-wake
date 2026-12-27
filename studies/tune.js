// Offline calibration split only. The holdout split lives in protocol.js.
import { FIRST } from '../docs/lib/first.js';
import { compile,solve,adjust } from '../docs/lib/sea.js';
import { simulate,stream } from '../docs/lib/pilot.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const size=128;
const target=[.98,.97,.93,.72,.55,.47,.54,.72,.5,.4,.48,.35];
const treatments=[{},{tide:1},{tide:2},{tide:3},{tide:4},{charge:1},{tide:1,charge:1},{tide:2,charge:1},{tide:1,hull:1},{tide:2,hull:1},{tide:3,hull:1},{phase:1},{phase:-1},{phase:2},{phase:3},{tide:1,phase:1},{tide:2,phase:1},{tide:1,phase:2},{tide:2,phase:2},{tide:1,phase:3},{tide:2,phase:3}];
const results=[];
for(let j=0;j<FIRST.length;j++) {
  const {spec,par,id}=FIRST[j];
  const rows=[];
  for(const patch of (j<3?[{}]:treatments)) {
    const c=adjust(spec,patch);
    // A second candidate for the bottleneck with only a single enemy shifted.
    if(j===10&&patch.phase==null)c.enemies[1][3]=0;
    const L=compile(c),res=[0,1,2].map(k=>{
      const profiles=Array.from({length:size},(_,i)=>simulate(L,k,stream(i+500,id,k)));
      return ['won','sunk','late','trapped'].map(t=>profiles.filter(a=>a.result===t).length);
    });
    const rates=res.map(v=>v[0]/size),agg=rates.reduce((a,b)=>a+b)/3;
    const difficulty=Math.abs(agg-target[j]);
    const meter=difficulty+Math.max(0,.62-rates[2])*.35+Math.max(0,.04-rates[0])*.6+.006*(patch.tide||0)+.014*(!!patch.hull+!!patch.charge+!!patch.phase);
    rows.push({patch,c,res,rates,agg,meter});
  }
  const finalists=[];
  for(const a of rows.slice().sort((a,b)=>a.meter-b.meter)){
    if(finalists.length>=3)break;
    const p=solve(compile(a.c),undefined,380000,true);if(p.status!=='solved')continue;
    a.safe=p.route.length;finalists.push(a);
  }
  results.push({id,rows,shortlist:finalists.map(a=>a.patch)});
  console.log(id,finalists.map(a=>[JSON.stringify(a.patch),a.safe,(a.agg*100).toFixed(1),a.rates.map(x=>Math.round(x*100)).join('/')].join(' ')).join(' | '));
}
fs.writeFileSync(fileURLToPath(new URL('./tuning.json',import.meta.url)),JSON.stringify({size,target,results}))
