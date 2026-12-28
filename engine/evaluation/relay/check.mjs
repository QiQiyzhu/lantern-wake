import assert from 'node:assert/strict';
import {readFileSync as bytes,writeFileSync as write} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {packs} from '../../reference/festival.js';
import {readCases,input,predict} from '../merge-predict.mjs';
import {pack,bind,preflight,measure,names,stats} from './bridge.mjs';
const out=process.argv[2]||'build/relay',data=process.argv[3]||'evidence';
const json=f=>JSON.parse(bytes(join(data,f)));
const model=json('merge-model.json').full;
const {test,params:{full:{cut,margin}}}=json('merge-report.json').runs[0];
const rows=readCases(bytes(join(data,'merge-cases.csv'),'utf8')),encode=r=>input(r,packs);
assert.equal(rows.length,19618);
for(const row of rows)assert.equal(predict(model,encode(row)),row.score);
const p=pack(model,rows,encode);
assert.throws(()=>pack({...model,width:32},rows,encode));
assert.throws(()=>pack(model,[rows[0]],()=>Array(44).fill(8)));
assert.throws(()=>pack(model,[rows[0]],()=>Array(43).fill(3)));
assert.throws(()=>pack(model,[],encode));
assert.throws(()=>pack(model,Array(20481),encode));
assert.throws(()=>pack({...model,layers:model.layers.slice(1)},rows,encode));
assert.deepEqual(stats([8,4,1,6,3]),{median:4,p95:8,lo:1,hi:8});
const summary={source:'LF-1',rows:p.n,parameters:p.params.length,zeroInputs:p.zeros,cut,margin,modes:names,binaries:{}};
const digest=b=>createHash('sha256').update(b).digest('hex');
const snapshot=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
write(join(out,'features.bin'),p.x);
write(join(out,'weights.bin'),snapshot(p.params));
let ref=null;
for(const file of ['core.wasm','lanes.wasm']){
 const src=bytes(join(out,file));
 const api=await bind(src,p);
 const mod=await WebAssembly.compile(src);
 assert.deepEqual(WebAssembly.Module.imports(mod),[]);
 assert.deepEqual(WebAssembly.Module.exports(mod).map(x=>x.name).sort(),
  ['memory','capacity','weights','inputs','outputs','prepare','run'].sort());
 const result=preflight(api,rows,cut,margin);
 assert.equal(result[0].report.fn,test.full.defer.fn);
 assert.equal(result[0].report.fp,test.full.defer.fp);
 assert.equal(result[0].report.routed,test.full.defer.routed);
 const hashes=result.map(({logits})=>digest(snapshot(logits)));
 if(!ref){
   ref=hashes;
   summary.scores=result.map(x=>x.report);
   result.forEach(({logits},i)=>write(join(out,'values-'+i+'.bin'),snapshot(logits)));
 }else assert.deepEqual(hashes,ref);
 const {m}=api;
 for(const batch of [1,7,31,128,257,512,p.n-1,p.n]){
    for(let k=0;k<names.length;k++){
      api.out.fill(NaN);
      assert.equal(digest(snapshot(api.sweep(k,batch))),hashes[k]);
    }
 }
 const tests=[[4,0,0],[-1,0,1],[5,0,1],[3,-1,1],[0,1,p.n],[0,p.n-1,2],[0,1,2147483647],[0,2147483647,1],[0,0,-1]];
 for(const t of tests)assert(m.run(...t)<0);
 api.out.fill(42);assert.equal(m.run(1,16,1),1);assert.equal(api.out[15],42);assert.equal(api.out[17],42);
 assert.equal(api.out[16],result[1].logits[16]);
 for(const bad of [-7,0,m.capacity()+1,2147483647]){
   assert.equal(m.prepare(bad),-1);assert(m.run(0,0,1)<0);
 }
 api.params[0]=Infinity;assert.equal(m.prepare(1),-2);
 api.params[0]=NaN;assert.equal(m.prepare(1),-2);
 api.params[0]=p.params[0];api.x[0]=9;assert.equal(m.prepare(1),-3);api.x[0]=p.x[0];
 assert.equal(m.prepare(p.n),p.n);
 assert.throws(()=>api.sweep(0,0));
 assert.throws(()=>api.sweep(0,1.5));
 const check=preflight(api,rows,cut,margin);
 assert.deepEqual(check.map(r=>digest(snapshot(r.logits))),hashes);
 summary.binaries[file]={bytes:src.length,sha256:digest(src),guards:tests.length+4+3,layouts:8};
 console.log(file,'5 outputs × 8 call sizes, 16 ABI guards, 0 imports. Reference OK.');
 if(process.argv.includes('--time')){
   const reports=[p.n,1].map(b=>measure(api,b,21));
   write(join(out,'node-'+file+'.json'),JSON.stringify(reports));
   for(const r of reports)console.log(r.batch,r.summary.map(v=>v.median.toFixed(3)));
 }
}
write(join(out,'checks.json'),JSON.stringify(summary,null,2)+'\n');
console.table(summary.scores.map(({examples,...t},i)=>({name:names[i],...t})));
