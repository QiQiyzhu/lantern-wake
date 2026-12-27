import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {routes,packs,orders,decisions,sailing,done,craft,manifest} from '../docs/lib/festival.js';
import {scenarios,example,observe,afterOrder,buildWorld,first,review,decide,distance,fleet,playthrough,visibility,moveName,frontKey} from '../docs/lib/fog.js';
const datum=name=>JSON.parse(fs.readFileSync(new URL('../docs/data/'+name+'.json',import.meta.url)));
const cap=datum('captain'),data=datum('fog'),order=datum('shipments');

test('LF-F1 admits exactly the feasible plans. Restoring the first order gives the same best cost',()=>{
  assert.equal(order.length,7);let skipped=0,count=0;
  for(const [id,g] of order.entries()){
    const remaining=new Map(data.list[id].map(r=>[r[0],r]));
    for(const [code,,,,cost] of g){
      if(cost==null){skipped++;assert.equal(remaining.has(code),false);continue}
      const r=remaining.get(code);assert.equal(r.length,9);count++;
      assert.equal(Math.min(r[1],r[2])+3,cost);
      assert.equal(r[5],0);assert.ok(r.slice(1).every(Number.isInteger));
      remaining.delete(code);
    }
    assert.equal(remaining.size,0);
  }
  assert.equal(skipped,54);assert.equal(count,3258);
  for(const [i,x] of data.table.entries())assert.deepEqual(visibility(data.list,i),x);
  assert.deepEqual(data.table.map(x=>x.bound),[291,78,3,0]);
});
test('LF-F1 concealed plans with identical visible cargo can favour opposite actions',()=>{
  for(const {paths,depth} of scenarios){
    const [L,R]=paths.map(code=>buildWorld(0,code));
    assert.deepEqual(first(L),[15,18-depth]);assert.deepEqual(first(R),[18-depth,15]);
    const [a,b]=paths.map(s=>afterOrder(0,s));
    assert.deepEqual(observe(a,depth),observe(b,depth));
    assert.notDeepEqual(observe(a,depth+1),observe(b,depth+1));
    const cloud=fleet(0,order[0],paths[0]);
    const x=review(observe(a,depth),cloud);
    assert.deepEqual(x,review(observe(b,depth),[...cloud].reverse()));
    assert.equal(x.doubt,true);
    for(const [lane,v] of [a,b].entries()){
      const out=decide(v,cloud,'ask');
      assert.equal(out.asks,depth);
      assert.deepEqual(out.choice,['ship',lane]);
      assert.equal(out.r.doubt,false);
    }
  }
});
test('LF-F1 does not let the true itinerary reach the scoring pass',()=>{
  const code='20543716';
  const s=afterOrder(0,code);
  const obs=observe(s);
  assert.equal(obs.s.schedule,'2???3???');
  assert.deepEqual(obs.visible,['2','3']);
  assert.equal(JSON.stringify(obs).includes(code),false);
  const cloud=fleet(0,order[0],code);
  assert.equal(cloud.length,36);
  assert.deepEqual(review(obs,cloud),review(obs,cloud.reverse()));
  assert.equal(decide(s,cloud,'front').r.n,36);
  const p=decide(s,cloud,'ask');
  const next=craft(s,p.choice);
  const again=observe(next,1,p.at.seen);
  assert.deepEqual(again.seen,[2,2]);
  assert.throws(()=>review(obs,[]));assert.throws(()=>decide(s,cloud,'nonsense'));
});
test('LF-F1 advisor reveals only on actual disagreement and remembers what was shown',()=>{
  for(const code of ['20543716','25403176','20543167','20453176']){
    const world=buildWorld(0,code),pool=fleet(0,order[0],code);
    for(const mode of ['front','second','ask','chart']){
      const run=playthrough(world,pool,mode,true);
      const entry=data.list[0].find(x=>x[0]===code);
      assert.equal(run.report.loss,mode==='chart'?0:entry[{front:3,second:4,ask:5}[mode]]);
      assert.equal(run.report.status,'won');
      let seen=[0,0],sum=0;
      for(const {pick,regret,s,next} of run.frames){
        assert.deepEqual(manifest(s).total,[14,14]);
        if(mode==='ask'){
          assert.equal(!!pick.asks,pick.base.doubt);
          assert.ok(!pick.r.doubt);assert.equal(regret,0);
        }
        assert.ok(pick.at.seen.every((v,i)=>v>=seen[i]));
        seen=pick.at.seen;
        assert.equal(regret,next.spent-s.spent+distance(world,next)-distance(world,s));
        sum+=regret;
      }
      assert.equal(sum,run.report.loss);
    }
  }
});
test('LF-F1 replays actual observations and actions instead of refitting a path after the reveal',()=>{
  assert.equal(cap.pool,order.flatMap((g,i)=>g.filter(r=>i!==0&&!r[3]&&r[0]!==routes[i])).length);
  const {id,schedule}=cap;
  assert.equal(createHash('sha256').update(JSON.stringify({id,schedule})).digest('hex'),example.commit);
  assert.equal(cap.commit,example.commit);
  assert.equal(id,example.id);assert.equal(schedule,example.code);
  assert.deepEqual(cap.actions,example.actions);assert.equal(cap.inputs.length,cap.actions.length);
  const deck=[0,1].map(i=>routes[id].slice(4*i,4*i+4).split('').sort().map(t=>packs[t].join('')));
  let s=afterOrder(id,schedule),free=0;
  for(const [i,a] of cap.actions.entries()){
    const candidates=decisions(s);
    assert.ok(candidates.some(u=>JSON.stringify(u)===JSON.stringify(a)));
    const top=[0,1].map(b=>sailing(s,b)?.join('')??'-');
    assert.deepEqual(cap.inputs[i],{deck,slots:s.board.join(''),need:orders.slice(s.sent).map(x=>x.join('')),shown:s.pier,top,choices:candidates.map(v=>moveName(s,v))});
    const q=craft(s,a);if(q.spent===s.spent)free++;
    s=q;
    if(i===15)assert.deepEqual(s.pier,[4,4]);
  }
  assert.equal(s.spent-3,15);assert.equal(free,7);
  assert.ok(done(s));assert.equal(s.spent,buildWorld(id,schedule).g.opt);
});
test('LF-F1 forced examples reproduce the two different cumulative costs',()=>{
  for(const sc of scenarios){
    for(const code of sc.paths){
      const world=buildWorld(0,code);
      for(const d of [0,1]){
        const t=playthrough(world,[world],'chart',true,[['ship',d]]);
        assert.equal(t.report.cost,first(world)[d]);assert.equal(t.report.status,'won');
        assert.equal(t.frames.slice(1).filter(f=>f.regret).length,0);
      }
    }
  }
});
test('LF-F1 published aggregates agree with each schedule including previews, ties and exclusions',()=>{
  const a=data.list.flat();
  for(const [j,y] of data.totals.entries()){
    const losses=a.map(r=>j===3?0:r[j+3]);
    assert.deepEqual(y.states,{won:3258});
    assert.equal(y.extra,losses.reduce((a,b)=>a+b,0));
    assert.equal(y.losses['0'],losses.filter(x=>x===0).length);
    assert.equal(y.turns,22*a.length);
  }
  const t=data.totals[2];
  assert.equal(t.asked,661);assert.equal(t.asks,692);assert.equal(t.opened,1324);assert.equal(t.unique,637);
  assert.equal(a.filter(r=>r[3]>r[4]).length,124);
  assert.equal(a.filter(r=>r[3]<r[4]).length,0);
  assert.equal(a.filter(r=>r[3]>0).length,139);
  assert.equal(a.filter(r=>frontKey(r[0],2)==='02/13').length>0,true);
});

test('The two cuts in the short film use the same schedule and differ at pick two',()=>{
  const w=buildWorld(3,'03211203');
  const actual=playthrough(w,[w],'chart',true,cap.actions);
  assert.deepEqual(cap.actions.slice(0,3),[['ship',0],['ship',0],['ship',0]]);
  assert.equal(actual.report.cost,15);
  const east=playthrough(w,[w],'chart',true,[['ship',0],['ship',1]]);
  assert.equal(east.report.cost,16);
  const west=playthrough(w,[w],'chart',true,[['ship',0],['ship',0]]);
  assert.equal(west.report.cost,15);
});
