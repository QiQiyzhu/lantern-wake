// LF-H1. Test hint interruptions without assuming a distribution of players.
import {routes,craft,fairGraph,nextWork,done,orderImpact} from '../docs/lib/festival.js';
import A from 'node:assert/strict';
import {earlierHint} from '../docs/lib/coach.js';
export function trail(s,g,old=false){
  const events=[];let warnings=0;
  while(!done(s)){
    const a=old?earlierHint(s,g):nextWork(s,g).a;
    const hit=orderImpact(s,a,g),u=craft(s,a);
    events.push({a,order:hit?.order||0,piece:s.board[a[1]],cost:u.spent-s.spent});
    warnings+=Number(!!hit);s=u;
    A.ok(events.length<64);
  }
  return {spent:s.spent,warnings,events};
}
export function count(){
  const result=[];
  for(const id of routes.keys()){
    const g=fairGraph(id);
    const top=trail(g.states[0],g,true),updated=trail(g.states[0],g);
    let before=0,after=0,improved=0,avoided=0,ever=0,forced=0,forcedTwice=0;
    for(const [i,s] of g.states.entries()){
      const old=trail(s,g,true),now=trail(s,g);
      A.equal(old.spent,now.spent);A.equal(now.spent-s.spent,g.dist[i]);
      A.ok(now.warnings<=old.warnings);A.equal(now.warnings,g.leastWarnings[i]);
      before+=old.warnings;after+=now.warnings;
      improved+=Number(now.warnings<old.warnings);
      avoided+=Number(old.warnings>0&&!now.warnings);
      ever+=Number(!!old.warnings);forced+=Number(!!now.warnings);forcedTwice+=Number(now.warnings>1);
    }
    result.push({route:id+1,n:g.states.length,cost:g.opt,old:top.warnings,new:updated.warnings,ever,forced,forcedTwice,improved,avoided,before,after});
  }
  return result;
}
if(import.meta.main&&process.argv.includes('--dump')){
  // Counters only. Independent verification uses a bag representation.
  const a=routes.map((_,id)=>{
    const g=fairGraph(id);
    return Object.fromEntries([...g.keys.entries()].map(([k,i])=>[k,[g.dist[i],g.leastWarnings[i]]]));
  });
  console.log(JSON.stringify(a));
}else if(import.meta.main){
  const result=count();
  console.table(result);
  const sum=k=>result.reduce((s,x)=>s+x[k],0);
  console.log('All starting states, one canonical layout per state',Object.fromEntries(Object.keys(result[0]).slice(5).map(k=>[k,sum(k)])));
}
