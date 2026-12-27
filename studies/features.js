// Fixed feature snapshot. Arguments, map id and script are audit columns, not row features.
// Generate inside a clean checkout with: node studies/features.js | python studies/fit.py
import {initial,compile,run} from '../docs/lib/sea.js';
import {LEVELS} from '../docs/lib/charts.js';
import {features} from '../docs/lib/compare.js';
import {stream,simulate} from '../docs/lib/pilot.js';
import assert from 'node:assert/strict';
const train=[900100,1024],test=[910100,512];
console.log('split,seed,level,policy,fail,lights,hull,charge,port,remaining,lower,revisit,hit,guard,choices,threat,slack');
for(const [ix,[offset,n]] of [train,test].entries()){
  for(const {id,spec} of LEVELS){
    const L=compile(spec);
    for(let k=0;k<3;k++){
      let lines=[];
      for(let j=0;j<n;j++){
        const seed=offset+j;
        const r=simulate(L,k,stream(seed,id,k),true);
        const v=features(L,r.states);
        if(!v)continue;
        assert.deepEqual(v,features(L,r.states.slice(0,4)));
        lines.push([ix,seed,id,k,1-r.won,...v].join(','));
      }
      if(lines.length)console.log(lines.join('\n'));
    }
  }
}
