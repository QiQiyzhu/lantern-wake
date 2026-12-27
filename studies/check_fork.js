/**
 * Alternate reconstruction for LW-D1. Emit one CSV row per paired episode.
 * It does not import the fork evaluator or its statistics.
 */
import {FIRST} from '../docs/lib/first.js';
import {LEVELS} from '../docs/lib/charts.js';
import {N,compile,advance,valid,run} from '../docs/lib/sea.js';
import {choose,stream,simulate} from '../docs/lib/pilot.js';
import assert from 'node:assert/strict';
import {once} from 'node:events';
const columns=['sample','chart','pilot','seed','draft','release','alternate','step','legal','old_action','new_action','same_route','turns_b','turns_c','hull_c','treasure_c'];
console.log(columns.join(','));
for(const [set,start] of [['audit',20261228],['replica',781000]]){
  for(const {id,spec} of LEVELS){
    const a=compile(FIRST[id-1].spec),b=compile(spec);
    for(let pilot=0;pilot<3;pilot++){
      const buffer=[];
      for(let seed=start;seed<start+512;seed++){
        const rng=stream(seed,id,pilot);
        const A=simulate(a,pilot,rng,true),B=simulate(b,pilot,rng,true);
        const j=B.commands.findIndex((cmd,i)=>i<A.commands.length&&cmd!==A.commands[i]);
        const ok=j>=0&&valid(b,B.states[j],A.commands[j]);
        let seq=B.commands.slice(),last=B.states.at(-1);
        if(ok){
          seq=B.commands.slice(0,j);seq.push(A.commands[j]);
          const rolled=run(b,seq),counts=new Uint8Array(N);
          for(const state of rolled.states)counts[state.at]++;
          last=rolled.end;
          while(last.status==='sailing'){
            const cmd=choose(b,last,pilot,rng,counts);
            last=advance(b,last,cmd);seq.push(cmd);counts[last.at]++;
          }
          assert.deepEqual(run(b,seq).end,last);
        }
        const same=ok&&seq.join('/')===A.commands.join('/');
        buffer.push([set,id,pilot,seed,A.won,B.won,+(last.status==='won'),j+1,+ok,A.commands[j]??-1,B.commands[j]??-1,+same,B.turns,last.turn,last.hp,last.loot].join(','));
      }
      if(!process.stdout.write(buffer.join('\n')+'\n'))await once(process.stdout,'drain');
    }
  }
}
