import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {csv} from '../docs/lib/records.js';
import {fairGraph,validSchedule,routes,manifest} from '../docs/lib/festival.js';
import {lines,swaps,alternatives,adjacent,kind,witness,live,checkSheet,evidence,routeReport} from '../docs/lib/arrival.js';
const data=JSON.parse(fs.readFileSync(new URL('../docs/data/shipments.json',import.meta.url)));
const source='69785849',target='69875849',fail='69785498';
const group=data[2],get=seq=>group.find(x=>x[0]===seq);
const route=code=>live(2,get(code));
const upload=l=>checkSheet(csv(l));
const good=()=>lines(2,source);

test('LF-S1 original manifests do not mutate the active schedule',()=>{
 const frozen=[...routes];
 for(let j=0;j<7;j++){
   const g=fairGraph(j),g2=fairGraph(j,7,true,routes[j]);
   assert.deepEqual(evidence(g2),evidence(g));
   const r=witness(g2);assert.equal(r.at(-1).s.sent,3);assert.equal(witness(g2,'trap'),null);
   for(const s of g2.states)assert.deepEqual(manifest(s).total,[14,14]);
 }
 assert.throws(()=>fairGraph(2,7,true,'69845879'));
 assert.throws(()=>fairGraph(2,7,true,0));
 assert.deepEqual(routes,frozen);
});
test('LF-S1 distinguishes a mixed schedule from a schedule with no solution',()=>{
 const mixed=route(source),blocked=route(fail);
 assert.deepEqual(evidence(mixed),[394,1358,45,19]);
 assert.deepEqual(evidence(blocked),[399,1491,399,null]);
 assert.equal(kind(get(source)),'some');assert.equal(kind(get(fail)),'none');
 assert.equal(witness(blocked),null);assert.equal(witness(blocked,'trap').length,1);
 assert.equal(witness(mixed).at(-1).s.spent,19);
 assert.throws(()=>live(2,[source,394,1358,44,19]));
});
test('LF-S1 west-only repair saves the same first eight decisions at the east pier',()=>{
 const trap=witness(route(source),'trap');
 assert.equal(trap.length,9);assert.equal(trap[7].left,13);
 assert.equal(trap[8].can,false);assert.equal(trap[8].s.spent,7);
 assert.equal(trap[8].text,'东渡第 4 船靠岸');
 const g=route(target),alt=witness(g,'win',trap.slice(1));
 for(let j=0;j<=8;j++){
   assert.deepEqual(trap[j].command,alt[j].command);
   assert.deepEqual(trap[j].s.board,alt[j].s.board);
 }
 assert.equal(alt[8].left,14);assert.equal(alt.at(-1).s.spent,21);
 assert.equal(witness(g).at(-1).s.spent,19);
 assert.equal(witness(fairGraph(2,7,true,'69878549'),'win',trap.slice(1)),null);
 assert.equal(routeReport(3,target,alt).length,alt.length+1);
});
test('LF-S1 minimum edits respect both the exact target and multiplicity',()=>{
 const same=alternatives(group,source,19),faster=alternatives(group,source,18);
 assert.equal(same.length,184);assert.equal(same[0].row[0],target);assert.deepEqual(same[0].change,[2]);
 assert.ok(same[1].change.length>1);
 assert.equal(faster.length,132);assert.equal(faster[0].change.length,2);
 assert.equal(alternatives(group,source,21).length,0);
 assert.equal(alternatives(group,source).length,324);
 for(let i=0;i<data.length;i++){
   for(const [s] of data[i]){
     assert.ok(validSchedule(i,s));
     const plan=swaps(routes[i],s);
     assert.equal(plan.reduce(adjacent,routes[i]),s);
   }
 }
 assert.throws(()=>adjacent(source,3));assert.throws(()=>swaps(source,'69758489'));
});
test('LF-S1 CSV import accepts reordered normalized rows and warns on duplicates',()=>{
 const [header,...lst]=good();const r=upload([header,...lst.reverse(),lst[2]]);
 assert.ok(r.valid);assert.equal(r.id,2);assert.equal(r.code,source);assert.equal(r.unique,8);assert.equal(r.warnings.length,1);
 const txt=csv(good()).replace('P6',' "Ｐ６" ').replace('3,西渡','３, 西渡 ');
 assert.equal(checkSheet(txt).code,source);
 const one=good();one[3][3]='P8';one[4][3]='P7';assert.equal(upload(one).code,target);
});
test('LF-S1 conflicts and mismatched inventory never produce a loadable record',()=>{
 const bad=[
   [['wrong'],...good()],good().slice(0,-1),
   [...good(),[3,'西渡',1,'P0']],[...good(),[2,'东渡',2,'P2']],
   [...good(),[3,'西渡',5,'P2']],[...good(),[3,'西渡',1,'P10']],
   [...good(),[3,'南渡',1,'P7']],[...good(),['=1','西渡',1,'P1']],
   lines(2,'69785848'),lines(2,'69785489').map((x,i)=>i===1?[3,'西渡',1,'P5']:i===5?[3,'东渡',1,'P6']:x)
 ];
 for(const b of bad){const r=upload(b);assert.ok(!r.valid&&r.errors.length&&!('code' in r))}
 assert.ok(!checkSheet('x'.repeat(32769)).valid);
 assert.ok(!checkSheet('\n'.repeat(131)).valid);
});
test('LF-S1 corpus partitions all schedules without counting equivalent cargo twice',()=>{
 const all=data.flat();assert.equal(all.length,3312);
 assert.deepEqual(['all','some','none'].map(k=>all.filter(r=>kind(r)===k).length),[2934,324,54]);
 assert.deepEqual(data.map(g=>new Set(g.map(r=>r[0])).size),[576,576,576,576,144,576,288]);
 assert.deepEqual(data.map(g=>g.filter(r=>r[3]>0).length),[0,0,252,0,0,0,126]);
});
