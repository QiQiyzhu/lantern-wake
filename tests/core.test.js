import {test} from 'node:test';
import A from 'node:assert/strict';
import fs from 'node:fs';
import {GRID,N,PATH,DIRS,RAYS,cell,label,distance,initial,adjust,cleanSpec,run,compile,solve,legal,preview,advance,valid,danger,medals,bounds,seeded,RULES,bitCount,earnings,code} from '../docs/lib/sea.js';
import {LEVELS,chinaDay,expedition,daily,rotated,kit} from '../docs/lib/charts.js';
import {FIRST} from '../docs/lib/first.js';
import {token,fromToken,trial,publicPart,csvCell,rawRecord} from '../docs/lib/records.js';
import {simulate,stream} from '../docs/lib/pilot.js';
const fixture=(patch={})=>compile({...LEVELS[0].spec,rocks:[],chest:null,...patch});
const load=k=>JSON.parse(fs.readFileSync(new URL('../docs/data/'+k+'.json',import.meta.url)));
const proofs=load('scorecard').proofs;
test('37 axial cells: unique labels, straight rays and reciprocal reachability',()=>{
  A.equal(GRID.length,N);A.equal(N,37);
  for(const g of GRID){
    A.equal(cell(label(g.id)),g.id);
    const targets=RAYS[g.id].flat();A.equal(new Set(targets).size,targets.length);
    for(const dst of targets){
      A.equal(distance(g.id,dst),PATH[g.id][dst].length);
      A.deepEqual([g.id,...PATH[g.id][dst]],[dst,...PATH[dst][g.id]].reverse());
    }
  }
});
test('input validation rejects collisions, off-grid positions, oversized or invalid fields',()=>{
  for(const patch of [{start:'A8'},{rocks:['D7']},{hp:0},{energy:3},{power:9},{limit:1.4},{reach:0},{lights:[]},{lights:['A2','A2']},{enemies:[['mouse','C1',1,1]]},{enemies:[['squid','C1',0,1]]},{enemies:[['crab','C1',1,-1]]}]){
    A.throws(()=>fixture(patch));
  }
  A.throws(()=>adjust(LEVELS[1].spec,{hull:100}));
  A.throws(()=>adjust(LEVELS[2].spec,{phase:'1'}));
});
test('pickups along a path, full charge and same-move recharge',()=>{
  const L=fixture({lights:['D2','D3','D4'],chest:'D5'});
  const s=initial(L),k=preview(L,s,cell('D3'));
  A.equal(k.got,2);A.equal(k.next.energy,2);A.equal(s.energy,0);
  const t=preview(L,k.next,code(cell('D6'),true));
  A.equal(t.got,1);A.equal(t.chest,1);A.equal(t.next.energy,1);
  A.equal(t.next.loot,1);A.equal(t.path.length,3);
  const last=advance(L,t.next,cell('D7'));
  A.equal(last.status,'won');A.equal(earnings(L,last),9+5+4);
});
test('cost, distance, reef and enemy blocking are enforced at every intermediate cell',()=>{
  for(const p of [{rocks:['D2']},{enemies:[['crab','D2',2,0]]}]){
    const L=fixture(p);const s=initial(L);
    for(const a of [cell('D3'),cell('D1'),cell('D4'),code(cell('D2'),true),-1,99,2.1,'18',NaN]){
      A.equal(valid(L,s,a),false);A.equal(preview(L,s,a),null);A.throws(()=>advance(L,s,a));
    }
  }
});
test('firing happens before retaliation, defeating a sentinel opens its cell',()=>{
  const L=fixture({enemies:[['crab','C3',2,0]]}),s=initial(L);
  A.equal(danger(L,s)[cell('D3')],1);
  const d=preview(L,s,cell('D3'));
  A.equal(d.dealt,2);A.equal(d.kills,1);A.equal(d.shots,0);
  A.ok(valid(L,d.next,cell('C3')));A.equal(d.next.hp,s.hp);
});
test('live attacks stack, Surge blocks the whole turn',()=>{
  const L=fixture({enemies:[['crab','C3',5,0],['crab','E2',4,0]],energy:2});
  const s=initial(L);
  const normal=preview(L,s,cell('D3')),boost=preview(L,s,code(cell('D3'),true));
  A.equal(normal.harm,2);A.equal(normal.next.hp,1);A.equal(boost.shots,2);
  A.equal(boost.harm,0);A.equal(boost.next.hp,3);
});
test('beams stop at reefs; attack phase changes without revising the previous frame',()=>{
  const L=fixture({rocks:['B3'],enemies:[['squid','B1',2,0]]});
  A.equal(danger(L,initial(L))[cell('B2')],1);
  A.equal(danger(L,initial(L))[cell('B4')],0);
  A.equal(danger(L,{...initial(L),turn:1})[cell('B2')],0);
});
test('final turn win is valid; loss of hull at the beacon has priority',()=>{
  const cmds=['D3','D5','D7'].map(cell);
  const W=fixture({limit:3});
  A.equal(run(W,cmds).end.status,'won');
  const D=fixture({limit:3,hp:2,enemies:[['crab','C6',9,0]]});
  A.equal(run(D,cmds).end.status,'sunk');
  A.throws(()=>run(W,[...cmds,0]));
});
test('remaining warden gates the port; ordinary sentinels need not be cleared',()=>{
  const seq=['D3','D5','D7'].map(cell);
  for(const k of ['warden','squid']){
    const L=fixture({enemies:[[k,'A4',9,0]],limit:3});
    A.equal(run(L,seq).end.status,k==='warden'?'late':'won');
  }
});
test('solver gives replayable shortest routes and a three-star certificate for every release chart',()=>{
  let before=0;
  for(const [idx,row] of LEVELS.entries()){
    for(const [arm,st] of [['a',FIRST[idx]],['b',row]]){
      const L=compile(st.spec),a=solve(L,initial(L),450000),b=solve(L,initial(L),450000,true);
      A.equal(a.status,'solved');A.notEqual(b.status,'budget');
      A.equal(a.route.length,proofs[idx][arm].shortest.length);
      A.equal(run(L,a.route).end.status,'won');
      A.ok(bounds(L)(initial(L))<=a.route.length);
      const got=b.status==='solved'&&medals(L,run(L,b.route).end,st.par)===3;
      A.equal(got,proofs[idx][arm].three);
      if(arm==='a')before+=Number(got);else A.ok(got);
    }
  }
  A.equal(before,5);
});
test('budget exhaustion is distinct from a no-path proof',()=>{
  const L=fixture();A.equal(solve(L,initial(L),0).status,'budget');
  const dead=fixture({rocks:['D2','E1','C1']});A.equal(legal(dead,initial(dead)).length,0);
  A.equal(solve(dead).status,'impossible');
});
test('all six rotations of each daily map preserve solvability and no-damage route lengths',()=>{
  for(const id of [3,4,5,6,7,9,10]){
    const src=LEVELS[id-1].spec;
    for(let j=0;j<6;j++){
      const L=compile(rotated(src,j)),r=solve(L,initial(L),450000,true);
      A.equal(r.route.length,proofs[id-1].b.minSafe.length);
      A.deepEqual(rotated(L.spec,-j),src);
    }
  }
  A.equal(chinaDay(Date.UTC(2026,11,27,15,59,59)),20261227);A.equal(chinaDay(Date.UTC(2026,11,27,16)),20261228);
  A.deepEqual(daily(20261227),daily(20261227));
});
test('voyage is deterministic and bounded even with repeated rewards',()=>{
  for(let x=0;x<128;x++){
    const r=expedition(128+x);A.deepEqual(r,expedition(128+x));
    A.equal(r.ids.length,5);A.equal(r.choices.length,4);
    A.ok(r.choices.every(v=>new Set(v).size===3));
    const changes=kit(r.choices.map(a=>a[x%3]));
    for(const id of r.ids)cleanSpec(adjust(LEVELS[id-1].spec,changes));
  }
  A.deepEqual(kit([4,4,2,2,2,2]),{reach:1,tide:5});
});
test('state transition, collision detection and legal action enumeration agree on 1,152 randomized histories',()=>{
  for(const {spec,id} of LEVELS){
    const L=compile(spec),rng=seeded(id);
    for(let j=0;j<96;j++){
      let s=initial(L);const route=[];
      while(s.status==='sailing'){
        const list=legal(L,s);
        A.equal(new Set(list).size,list.length);
        for(let a=0;a<2*N;a++)A.equal(valid(L,s,a),list.includes(a));
        const a=list[Math.floor(rng()*list.length)];
        const copy=structuredClone(s),d=preview(L,s,a);
        A.deepEqual(s,copy);A.deepEqual(d.next,advance(L,s,a));
        A.ok(d.next.hp>=0&&d.next.hp<=s.hp&&d.next.turn<=L.limit);
        A.equal(s.lit&d.next.lit,s.lit);A.ok(d.next.energy>=0&&d.next.energy<=2);
        s=d.next;route.push(a);
      }
      A.deepEqual(run(L,route).end,s);A.deepEqual(legal(L,s),[]);
    }
  }
});
test('public replay round-trips without local identifiers, timestamps, extra input or assistance history',()=>{
  const r={rules:RULES,id:'private-123',level:1,kind:'story',commands:proofs[0].b.minSafe,spec:LEVELS[0].spec,ended:17777777777,par:4,assists:[[0,'hint']],untrusted:'x'};
  const v=trial(r,true);
  A.equal(v.end.status,'won');A.equal(rawRecord(v).won,1);
  const b=fromToken(token(r));A.deepEqual(publicPart(r),publicPart(b));A.deepEqual(b.assists,[]);A.equal(b.ended,0);A.equal(b.id,'single');
  for(const bad of [{level:2},{result:'sunk'},{commands:[17,17]},{commands:[17]},{rules:'new'}])A.throws(()=>trial({...r,...bad},true));
  A.throws(()=>fromToken('a'.repeat(2900)));A.throws(()=>fromToken('<b>'));
});
test('CSV cells contain text, escaped delimiters and safe leading formula characters',()=>{
  A.equal(csvCell('=1+2'),"'=1+2");A.equal(csvCell('  @hello'),"'  @hello");
  A.equal(csvCell(-4),'-4');A.equal(csvCell('a,b"'),'"a,b"""');
});
