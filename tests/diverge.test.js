import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scene,meet,variants,defaultPick,follow,fork,verifyRoute} from '../docs/lib/diverge.js';
import {legal,cell,code,preview} from '../docs/lib/sea.js';
import {simulate} from '../docs/lib/pilot.js';
test('First difference considers commands including surge, not state or missing suffix',()=>{
  assert.equal(meet({commands:[1,2]},{commands:[1,2,5]}),-1);
  assert.equal(meet({commands:[1,2]},{commands:[1,39]}),1);
});
test('Releasing the controls preserves noise, visit counts, and original decisions',()=>{
  for(let id=1;id<=12;id++)for(let brain=0;brain<3;brain++)for(let seed of [0,20261344,4294967295]){
    const {L,rng,B}=scene({id,brain,seed});
    const sample=simulate(L,brain,rng,true);
    assert.deepEqual(B.commands,sample.commands);
    assert.deepEqual(B.states,sample.states);
    for(let j=0;j<B.commands.length;j++){
      const same=fork(L,brain,rng,B,j,B.commands[j]);
      assert.deepEqual(same.commands,B.commands);
      assert.deepEqual(same.states,B.states);
    }
  }
});
test('All replacements at a split are legal and match a fresh replay',()=>{
  for(let id=1;id<=12;id++)for(let brain=0;brain<3;brain++)for(let seed of [781038,20261344]){
    const x=scene({id,brain,seed}),j=x.split<0?Math.floor(x.B.commands.length/2):x.split;
    const rows=variants(x,j);
    assert.deepEqual(rows.map(r=>r.a),legal(x.L,x.B.states[j]));
    assert(rows.some(r=>r.a===defaultPick(x,j,rows)));
    for(const {a,trace} of rows){
      assert(verifyRoute(x.L,trace));
      assert.deepEqual(trace.commands.slice(0,j),x.B.commands.slice(0,j));
      assert.deepEqual(trace.states.slice(0,j+1),x.B.states.slice(0,j+1));
      assert.equal(trace.commands[j],a);
      assert.deepEqual(trace.states[j+1],preview(x.L,x.B.states[j],a).next);
    }
  }
});
test('Homeward: a normal move and a surge to the same hex need not agree',()=>{
  const x=scene({}),r=variants(x,0);
  assert.equal(x.split,0);assert.equal(x.B.commands[0],code(cell('F1'),true));
  assert.equal(x.B.end.status,'late');
  assert.equal(r.length,12);assert.equal(r.filter(v=>v.won).length,2);
  for(const name of ['B1','C1']){
    const normal=r.find(z=>z.a===cell(name)),boost=r.find(z=>z.a===code(cell(name),true));
    assert(normal.won);assert.equal(normal.turn,14);
    assert.equal(boost.trace.end.status,'late');assert.equal(boost.turn,15);
  }
  assert.equal(defaultPick(x,0,r),cell('B1'));
});
test('A counterexample to always changing the first difference',()=>{
  const x=scene({id:11,brain:1,seed:20261246});
  assert.equal(x.split,4);assert.equal(x.B.end.status,'won');
  assert.equal(x.A.commands[x.split],cell('C5'));
  assert.equal(x.B.commands[x.split],cell('E4'));
  assert.equal(fork(x.L,x.brain,x.rng,x.B,x.split,x.A.commands[x.split]).end.status,'late');
});
test('Invalid samples, illegal destinations, boosts without charge, and past-end commands fail closed',()=>{
  const x=scene({}),y=scene({id:1});
  for(let q of [{seed:-1},{seed:'1'},{id:13},{brain:3},{id:NaN},{seed:2**32}])assert.throws(()=>scene(q));
  assert.throws(()=>follow(x.L,0,x.rng,[cell('D3')]));
  assert.throws(()=>follow(y.L,0,y.rng,[code(cell('D2'),true)]));
  assert.throws(()=>follow(y.L,0,y.rng,[...y.B.commands,1]));
  assert.throws(()=>variants(x,x.B.commands.length));
  assert.throws(()=>fork(x.L,0,x.rng,x.B,-1,0));
});
test('LW-D1 raw counts account for each pair, including downside and unchanged commands',()=>{
  const data=JSON.parse(readFileSync(new URL('../docs/data/fork.json',import.meta.url)));
  for(const [r,rescue,net] of [[data.audit,57,-298],[data.replica,52,-336]]){
    const g=r.bag;
    assert.equal(g.lostWin.wonAfter,rescue);
    assert.equal(Object.values(g).reduce((a,m)=>a+m.pairs,0),r.total);
    assert.equal(r.netPolicy-r.B,net);assert.equal(r.up-r.down,net);
    assert.equal(r.up,g.lostWin.wonAfter+g.keptLoss.wonAfter);
    assert.equal(r.down,g.keptWin.stillLost+g.gainedWin.stillLost);
    for(const key of Object.keys(g))for(const field of Object.keys(g[key])){
      for(const b of [r.byLevel,r.byPilot])assert.equal(Object.values(b).reduce((z,row)=>z+row[key][field],0),g[key][field]);
    }
    for(let [name,items] of [['recoveries',r.recoveries],['costs',r.costs]])for(let item of items){
      const x=scene(item),{split,L,brain,rng,B}=x;
      assert.equal(item.at,split);
      const v=fork(L,brain,rng,B,split,item.pick);
      assert.equal(v.end.status,item.revised);assert.equal(B.end.status,item.baseline);
      assert.equal(name==='recoveries',v.end.status==='won');
    }
  }
});
