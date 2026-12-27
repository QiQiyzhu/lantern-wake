/** LW-D1. Exploratory intervention, distinct from the frozen LW-01 score.
 * Compare FIRST with the release using a complete policy/level/seed block.
 * At first DIFFERING COMMAND (not merely state) force the old action in B
 * only if legal. Then release the controls to the exact same script in B.
 * Count both recoveries in the regressions and costs among the gains.
 * Repeat with fresh blocks to check dependence on the original stream.
 */
import {writeFileSync} from 'node:fs';
import {mapPair} from '../docs/lib/compare.js';
import {scene,fork,verifyRoute,variants} from '../docs/lib/diverge.js';
import {commandText} from '../docs/lib/sea.js';
import {simulate} from '../docs/lib/pilot.js';
import {PROTOCOL} from '../docs/lib/protocol.js';
import assert from 'node:assert/strict';
const groups=['keptWin','lostWin','gainedWin','keptLoss'];
const blank=()=>({pairs:0,sameOrPrefix:0,illegal:0,forced:0,wonAfter:0,stillLost:0,identicalRouteToA:0});
const init=()=>Object.fromEntries(groups.map(g=>[g,blank()]));
function pop(start,n){
  const bag=init(),byLevel={},byPilot={},costs=[],recoveries=[];
  for(let id=1;id<=12;id++){
    const maps=mapPair(id,'first');
    const byL=byLevel[id]=init();
    for(let brain=0;brain<3;brain++){
      const byB=byPilot[brain]??=init();
      for(let seed=start;seed<start+n;seed++){
        const input={id,brain,seed},x=scene(input,maps);
        const {L,A,B,rng,split,compatible}=x;
        const wonA=A.end.status==='won',wonB=B.end.status==='won';
        const g=groups[Number(!wonA)*2+Number(!wonB)];
        const count=k=>{for(let b of [bag,byL,byB])b[g][k]++};
        count('pairs');
        if(seed===start||wonA!==wonB){
          assert.deepEqual(simulate(L,brain,rng,true).commands,B.commands);
          assert.deepEqual(simulate(x.old,brain,rng,true).commands,A.commands);
        }
        if(split<0){count('sameOrPrefix');continue}
        if(!compatible){count('illegal');continue}
        const R=fork(L,brain,rng,B,split,A.commands[split]);
        count('forced');
        if(R.commands.length===A.commands.length&&R.commands.every((a,i)=>a===A.commands[i]))count('identicalRouteToA');
        const wonR=R.end.status==='won';
        count(wonR?'wonAfter':'stillLost');
        if(wonR!==wonB){
          assert(verifyRoute(L,R));
          const issue={...input,at:split,b:B.commands[split],pick:A.commands[split],baseline:B.end.status,revised:R.end.status};
          let arr=wonR?recoveries:costs;
          if(arr.length<16)arr.push(issue);
        }
      }
    }
  }
  const A=bag.keptWin.pairs+bag.lostWin.pairs,B=bag.keptWin.pairs+bag.gainedWin.pairs;
  const up=bag.lostWin.wonAfter+bag.keptLoss.wonAfter,down=bag.gainedWin.stillLost+bag.keptWin.stillLost;
  for(const s of Object.values(bag)){
    assert.equal(s.pairs,s.forced+s.sameOrPrefix+s.illegal);
    assert.equal(s.forced,s.wonAfter+s.stillLost);
  }
  return {start,n,total:36*n,A,B,netPolicy:B+up-down,up,down,bag,byLevel,byPilot,recoveries,costs};
}
const example=scene({});
const options=variants(example,0).map(({a,trace})=>({a,label:commandText(a),result:trace.end.status,turns:trace.end.turn,hp:trace.end.hp}));
const record={
 method:'LW-D1',fresh:[781000,781511],example:{id:12,brain:0,seed:20261344,options},
 audit:pop(PROTOCOL.offset,PROTOCOL.blocks),replica:pop(781000,512)
};
for(const x of [record.audit,record.replica])console.log(x.start,x.A,x.B,x.netPolicy,x.up,x.down,JSON.stringify(x.bag));
assert.equal(record.audit.bag.lostWin.pairs,87);
assert.equal(record.audit.bag.gainedWin.pairs,2380);
writeFileSync(new URL('../docs/data/fork.json',import.meta.url),JSON.stringify(record)+'\n');
