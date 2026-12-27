import {test} from 'node:test';
import assert from 'node:assert/strict';
import {before,startDock,compareDocks,available,reduce,newRound,measure,roundSteps,warn,replay,continuePlan,distance,cargo} from '../docs/lib/docks.js';
import {done,craft,replayFair,keyOf} from '../docs/lib/festival.js';
import {enumerate,classify} from '../studies/dock_pairs.js';

test('LF-D1 starts are reachable from the same shift with only one unloading decision changed',()=>{
  const a=startDock(0),b=startDock(1);
  assert.deepEqual(a.board,b.board);assert.equal(a.board.join(''),'0635136');
  assert.equal(a.spent,b.spent);assert.equal(a.sent,1);assert.equal(b.sent,1);
  assert.notEqual(keyOf(a),keyOf(b));
  assert.equal(before(0).filter((v,i)=>v.join()!==before(1)[i].join()).length,1);
  assert.deepEqual(cargo(a),[[[2,6],[1,5],[6,6]],[]]);
  assert.deepEqual(cargo(b),[[[1,5],[6,6]],[[2,6]]]);
  assert.throws(()=>startDock(-1));
});
test('LF-D1 the four full routes prove their claimed costs from the same seven slots',()=>{
  const d=compareDocks();assert.deepEqual(d.map(r=>[r.best,r.conch.total,r.koi.total,r.warning.extra]),[[11,11,12,1],[10,10,10,0]]);
  for(const row of d)for(const p of [row.conch,row.koi]){
    let s=row.s;const all=before(row.id);
    for(const cmd of p.trail){
      all.push(cmd.command);s=craft(s,cmd.command);
      assert.deepEqual(s,cmd.after);assert.deepEqual(s,replayFair(2,all));
      assert.equal(cmd.spent+distance(s),p.total);
    }
    assert.ok(done(s));assert.equal(s.spent-row.s.spent,p.total);
  }
  assert.equal(d[0].koi.trail.filter(x=>x.summary[0]==='split').length,1);
  assert.equal(d[1].koi.trail.filter(x=>x.summary[0]==='split').length,0);
});
test('LF-D1 cancel never spends a turn or changes the board, both drag directions',()=>{
  for(const id of [0,1])for(const reverse of [false,true]){
    const x=newRound(id),y=reduce(x,'koi',reverse);
    assert.deepEqual(available(y),['save','commit']);assert.equal(reduce(y,'chime'),null);
    assert.equal(warn(y).order,2);assert.equal(warn(y).piece,3);
    assert.deepEqual(reduce(y,'save'),x);
    const z=reduce(y,'commit');assert.equal(roundSteps(z),1);assert.deepEqual(reduce(z,'undo'),x);
    assert.deepEqual(z.s.board[reverse?2:5],4);
    assert.equal(warn(reduce(x,'chime')).extra,id===0?2:0);
  }
});
test('LF-D1 repair, finish, replay and counters use the same commands',()=>{
  for(const id of [0,1]){
    for(const seq of [[['chime',1],['deliver',0]],[['koi',0],['save',0],['chime',0],['deliver',0]],[['koi',1],['commit',0],['split',0],['chime',1],['deliver',0]],[['chime',1],['koi',0],['commit',0],['split',0],['deliver',0]]]){
      const q=replay(id,seq);assert.ok(q.delivered);assert.equal(available(q).length,0);
      const r=measure(id,seq);assert.ok(r.delivered);assert.equal(r.moves,seq.some(s=>s[0]==='commit')?4:2);
      assert.equal(r.alerts,r.cancelled+r.accepted);assert.equal(r.finishIn,r.moves+continuePlan(q.s).total);
    }
  }
});
test('LF-D1 every reachable short-form layout has a route to delivery within 3 more moves',()=>{
  for(const id of [0,1]){
    const seen=new Set(),todo=[newRound(id)];
    while(todo.length){
      let q=todo.shift();
      const k=q.s.board.join('')+'|'+q.pending+'|'+q.delivered;
      if(seen.has(k))continue;seen.add(k);
      for(const command of available(q).filter(c=>c!=='undo')){
        for(const rev of [true,false])todo.push(reduce(q,command,rev));
      }
      for(const a of ['save','split','chime','deliver'])if(available(q).includes(a))q=reduce(q,a);
      assert.ok(q.delivered);
    }
    assert.ok(seen.size>12);
  }
});
test('LF-D1 event replays reject malformed, duplicate, late and impossible actions',()=>{
  for(const seq of [null,{},['koi'],[['commit',0]],[['chime',2]],[['deliver',0]],[['chime',0],['chime',0]],[['chime',0],['deliver',1]],[['chime',0],['deliver',0],['undo',0]],Array(241).fill(['commit',0])]){
    assert.throws(()=>replay(0,seq));
  }
});
test('LF-D1 census groups by schedule, stage, inventory and chosen piece, ignoring both docks',()=>{
  const raw=enumerate(),c=classify(raw);
  assert.deepEqual([c.total,c.groups,c.multiple,c.different,c.binary,c.binaryRows],[575,548,23,3,3,6]);
  assert.equal(raw.filter(x=>x[4]>x[3]).length,30);
  assert.deepEqual(c.flips['3/1/133566/3'],[{pier:'14',min:11,after:12,extra:1},{pier:'23',min:10,after:10,extra:0}]);
});
