import {test} from 'node:test';
import A from 'node:assert/strict';
import fs from 'node:fs';
import {routes,openFair,rank,done,manifest,craft,keyOf,decisions,fairGraph,nextWork,replayFair,canDeliver,fairDay,orderImpact,trialSteps,orders} from '../docs/lib/festival.js';

const fixture=JSON.parse(fs.readFileSync(new URL('../docs/data/fair.json',import.meta.url),'utf8'));
test('LF-1 all 3,454 reachable release states are completable and conserve stock',()=>{
  let seen=0,links=0;
  for(const id of routes.keys()){
    const g=fairGraph(id);A.equal(g.dead,0);
    for(const [i,s] of g.states.entries()){
      const x=manifest(s);
      A.deepEqual(x.total,[14,14]);A.ok(s.board.every(x=>rank(x)<=4));
      A.equal(s.board.filter(Boolean).length,4+s.pier.reduce((a,b)=>a+b)*2-s.sent*2+s.split-s.merged);
      A.equal(s.spent,s.merged+s.split+s.sent+s.pier[0]+s.pier[1]-s.wind);
      const move=nextWork(s,g);
      if(done(s)){
        A.deepEqual(x.bag,[0,0]);A.deepEqual(x.sea,[0,0]);A.equal(move,null);A.equal(g.dist[i],0);
      }else{
        A.equal(g.dist[i],move.d+move.cost);
        A.ok(g.edges[i].every(e=>g.dist[i]<=e.cost+g.dist[e.j]));
      }
      links+=g.edges[i].length;seen++;
    }
  }
  A.equal(seen,3454);A.equal(links,12754);
});
test('LF-1 next-step hints terminate even from over-merged positions, including free dock chains',()=>{
  for(const id of routes.keys()){
    const g=fairGraph(id);
    for(const [i,origin] of g.states.entries()){
      let s=origin,steps=0;
      while(!done(s)){
        const v=nextWork(s,g);
        A.ok(v);s=craft(s,v.a);A.ok(++steps<64);
      }
      A.equal(s.spent-origin.spent,g.dist[i]);
    }
  }
});
test('LF-1 seven complete replays, every manifest and the free-dock accounting match',()=>{
  const opt=[18,19,19,18,20,21,18];
  for(const [id,e] of fixture.examples.entries()){
    let s=openFair(id);
    for(const command of e.moves){
      const q=craft(s,command.a);
      A.equal(q.spent-s.spent,command.cost);A.equal(q.board.join(''),command.bag);
      A.equal(q.spent,command.spent);s=q;
    }
    A.ok(done(s));A.equal(s.spent,opt[id]);A.equal(s.spent,25+2*s.split-s.wind);
    A.equal(craft(s,['deliver']),null);
    A.deepEqual(replayFair(id,e.moves.map(x=>x.a)),s);
  }
});
test('LF-1 removing split strands an exact inventory, restoring it yields a valid rescue',()=>{
  const ex=fixture.counterexample,s=replayFair(ex.route-1,ex.actions);
  A.deepEqual(s.board,[0,7,5,1,6,2,4]);
  A.deepEqual(decisions(s,false),[]);A.ok(!canDeliver(s));
  A.ok(canDeliver(craft(s,['split',6])));A.ok(done(replayFair(ex.route-1,[...ex.actions,...ex.rescue])));
  const no=routes.reduce((n,_,i)=>n+fairGraph(i,7,false).dead,0);
  A.equal(no,20);
});
test('LF-1 rejects bogus events and leaves room for withdrawal, repositioning and Shanghai day changes',()=>{
  const s=openFair(1);A.equal(fairDay(Date.parse('2026-12-27T16:00:00Z')),0);
  A.equal(fairDay(Date.parse('2026-12-27T15:59:59Z')),6);
  for(const op of [['deliver'],['ship',1],['pair',1,1],['pair',0,5],['split',0],['slide',1,5],['slide',1,90],['bogus'],['pair','0',1],null]){
    A.equal(craft(s,op),null);A.throws(()=>replayFair(1,[op]))
  }
  const a=craft(s,['slide',0,2]);A.equal(a.spent,0);A.equal(keyOf(a),keyOf(s));
  A.deepEqual(craft(a,['slide',2,0]),s);A.throws(()=>openFair(7));
});

test('Order preview covers every lost requirement, no spare or past items',()=>{
  let merges=0;const sums=[0,0,0];
  for(const id of routes.keys()){
    const g=fairGraph(id);
    for(const [i,s] of g.states.entries()){
      for(const e of g.edges[i]){
        const hit=orderImpact(s,e.a,g),q=g.states[e.j];
        if(e.a[0]!=='pair'){A.equal(hit,null);continue}
        merges++;
        const k=orders.findIndex((o,n)=>n>=s.sent&&o.some(x=>s.board.includes(x)&&!q.board.includes(x)));
        if(k<0)A.equal(hit,null);
        else{
          A.equal(hit.order,k+1);A.equal(hit.ready,canDeliver(s));
          A.equal(hit.piece,s.board[e.a[1]]);A.equal(hit.remaining,g.dist[i]);
          A.equal(hit.committed,g.dist[e.j]+e.cost);A.ok(hit.extra>=0&&hit.extra<=2);
          sums[hit.extra]++;
          A.deepEqual(orderImpact(s,['pair',e.a[2],e.a[1]],g),hit);
        }
      }
    }
  }
  A.equal(merges,5154);A.deepEqual(sums,[545,18,12]);
});
test('Preview is read-only, a player can merge and recover or deliver immediately',()=>{
  const s=replayFair(1,trialSteps),g=fairGraph(1),prior=structuredClone(s),a=['pair',0,6];
  A.deepEqual(orderImpact(s,a,g),{order:2,piece:3,ready:true,remaining:9,committed:11,extra:2});
  A.deepEqual(s,prior);
  A.equal(g.dist[g.keys.get(keyOf(craft(s,['deliver'])))],8);
  const after=craft(s,a);
  A.equal(canDeliver(after),false);A.equal(canDeliver(craft(after,['split',6])),true);
  A.equal(orderImpact(s,['pair',0,1],g),null);
});

import {count} from '../studies/hints.js';
import {coachReplay} from '../docs/lib/coach.js';
test('LF-H1 minimise confirmations on all shortest completions without changing cost',()=>{
  const records=count();
  const sum=k=>records.reduce((r,x)=>r+x[k],0);
  A.deepEqual(['n','ever','forced','forcedTwice','improved','avoided','before','after'].map(sum),[3454,565,104,0,463,461,696,104]);
  A.deepEqual(records.map(x=>x.old),[2,0,0,0,0,0,0]);
  A.equal(sum('new'),0);
  const graph=fairGraph(0),old=coachReplay(0,graph,true),fresh=coachReplay(0,graph);
  A.deepEqual(old.slice(0,14),fresh.slice(0,14));
  A.equal(old[14].hit.piece,3);A.deepEqual(fresh[14].a,['ship',1]);
  A.equal(old[18].hit.piece,7);A.equal(fresh[16].s.sent,2);
  for(const series of [old,fresh]){
    A.equal(series.length,26);A.equal(series.at(-1).s.spent,18);A.equal(series.at(-1).s.wind,7);
  }
});
test('LF-H1 handles rearranged cells and unreachable states across alternate rules',()=>{
  for(const allow of [false,true])for(const id of routes.keys()){
    const g=fairGraph(id,7,allow);
    for(const [i,s] of g.states.entries()){
      const rotated={...s,board:[...s.board.slice(2),...s.board.slice(0,2)]};
      const move=nextWork(rotated,g);
      if(!Number.isFinite(g.dist[i])||done(s)){A.equal(move,null);continue}
      const t=craft(rotated,move.a),j=g.keys.get(keyOf(t));
      A.equal(g.dist[i],move.cost+g.dist[j]);
      A.equal(g.leastWarnings[i],Number(!!orderImpact(rotated,move.a,g))+g.leastWarnings[j]);
      A.ok(Number.isFinite(g.leastWarnings[i]));
      if(!allow)A.notEqual(move.a[0],'split');
    }
  }
});
