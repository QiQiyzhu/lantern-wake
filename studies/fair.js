// Run "node studies/fair.js" to see all rows. --write regenerates the fixture.
import fs from 'node:fs';
import A from 'node:assert/strict';
import {routes,openFair,craft,sailing,fairGraph,manifest,nextWork,keyOf,done,rank} from '../docs/lib/festival.js';

const rows=[];
for(const capacity of [6,7,8,9])for(const split of [false,true])for(const [id,code] of routes.entries()){
  const g=fairGraph(id,capacity,split);
  let checked=0,links=0;
  for(const [k,s] of g.states.entries()){
    A.deepEqual(manifest(s).total,[14,14]);
    A.equal(s.board.filter(Boolean).length,4+2*(s.pier[0]+s.pier[1])-s.merged+s.split-2*s.sent);
    A.equal(s.spent,s.merged+s.split+s.sent+s.pier[0]+s.pier[1]-s.wind);
    if(!done(s))A.equal(g.dist[k],Math.min(...g.edges[k].map(e=>e.cost+g.dist[e.j])));
    checked++;links+=g.edges[k].length;
  }
  rows.push({capacity,split,route:id+1,code,states:checked,edges:links,stuck:g.dead,optimum:g.opt});
}
const examples=routes.map((code,id)=>{
  const g=fairGraph(id);
  let s=openFair(id);const moves=[];
  while(!done(s)){
    const {a,cost}=nextWork(s,g);
    const next=craft(s,a);moves.push({a,cost,bag:next.board.join(''),spent:next.spent});
    s=next;A.ok(moves.length<40);
  }
  A.equal(s.spent,g.opt);
  return {route:id+1,code,optimum:g.opt,merge:s.merged,split:s.split,wind:s.wind,moves};
});
// A worked counterexample in the very same supply order. Find a shortest
// prefix into an unrecoverable position, then solve it with splitting.
function findFork(){
  for(let id=0;id<routes.length;id++){
    const g=fairGraph(id,7,false),fix=fairGraph(id,7,true);
    const queue=[{s:openFair(id),actions:[]}],seen=new Set();
    for(let j=0;j<queue.length;j++){
      const {s,actions}=queue[j],k=keyOf(s);
      if(seen.has(k))continue;
      seen.add(k);
      const i=g.keys.get(k);
      if(!Number.isFinite(g.dist[i])&&g.edges[i].length===0){
        let v=s;const rescue=[];
        while(!done(v)){
          const a=nextWork(v,fix).a;rescue.push(a);v=craft(v,a);
        }
        return {route:id+1,actions,board:s.board,pier:s.pier,sent:s.sent,spent:s.spent,free:s.board.filter(x=>!x).length,rescue};
      }
      for(const {a} of g.edges[i])queue.push({s:craft(s,a),actions:[...actions,a]});
    }
  }
  throw Error('Counterexample not found');
}
const counterexample=findFork();
const summary=[];
for(const capacity of [6,7,8,9])for(const split of [false,true]){
  const a=rows.filter(x=>x.capacity===capacity&&x.split===split);
  const sum=k=>a.reduce((n,x)=>n+x[k],0);
  summary.push({capacity,split,states:sum('states'),edges:sum('edges'),stuck:sum('stuck'),min:Math.min(...a.map(x=>x.optimum)),max:Math.max(...a.map(x=>x.optimum))})
}
const result={summary,rows,examples,counterexample};
const file=new URL('../docs/data/fair.json',import.meta.url);
if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify(result)+'\n');
else A.deepEqual(result,JSON.parse(fs.readFileSync(file,'utf8')));
console.table(summary);console.log('Counterexample',JSON.stringify(counterexample));
console.log('Min costs',examples.map(x=>x.optimum).join('/'));
