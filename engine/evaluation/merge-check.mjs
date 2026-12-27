import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fairGraph,packs,keyOf,orders} from '../reference/festival.js';
import {readCases,input,predict,verifyMove,calculate} from './merge-predict.mjs';
const dir=process.argv[2]||'evidence',read=f=>readFileSync(join(dir,f),'utf8');
const nets=JSON.parse(read('merge-model.json')),report=JSON.parse(read('merge-report.json')),main=report.runs[0];
const rows=readCases(read('merge-cases.csv')),seen=new Set();
assert.equal(rows.length,report.sets.test.n);
assert.deepEqual(report.families,{train:[0,1,3,5],valid:[2],test:[4,6]});
const schedules=new Set();
let g=null,prior='',rebuilds=0;
for(const r of rows){
 assert(report.families.test.includes(r.id));
 assert(report.routes.manifest[r.id].codes.includes(r.schedule));
 if(r.id+r.schedule!==prior){
  g=fairGraph(r.id,7,true,r.schedule);
  prior=r.id+r.schedule;
  rebuilds++;
  assert(!schedules.has(prior));
  schedules.add(prior);
 }
 const {j}=verifyMove(r,g,keyOf);
 const rule=orders.slice(r.sent).some(o=>o.includes(r.x))&&!g.states[j].board.includes(r.x);
 assert.equal(+rule,r.rule);
 const v=input(r,packs),idx=v.join('');
 assert.equal(v.length,44);assert(!seen.has(idx));seen.add(idx);
 assert.equal(predict(nets.full,v),r.score);
 assert.equal(predict(nets.partial,v),r.partial);
}
assert.equal(rebuilds,report.sets.test.schedules);
let comparisons=0;
function check(a,r){
 for(const k of ['n','tn','tp','fp','fn','routed'])assert.equal(a[k],r[k]);
 assert(Math.abs(a.cost100-r.cost100)<1e-6);
 comparisons++;
}
for(const key of ['both',4,6]){
 const keyRows=key==='both'?rows:rows.filter(r=>r.id===key);
 const reference=key==='both'?main.test:main.byFamily[key];
 for(const name of ['order','never','always','oracle'])check(calculate(keyRows,name,0,-1),reference[name]);
 for(const [model,field] of [['full','score'],['partial','partial']]){
  const {cut,margin}=main.params[model];
  check(calculate(keyRows,field,cut,-1),reference[model].solo);
  check(calculate(keyRows,field,cut,margin),reference[model].defer);
 }
}
console.log('Verified',rebuilds,'schedules,',rows.length,'labels,',2*rows.length,'scores and',comparisons,'confusion matrices');
