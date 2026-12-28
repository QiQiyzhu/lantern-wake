// Evaluate all distinct semantic inputs through the published DSH native
// service, not a local stand-in. Writes only to an explicit caller path.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {call,withLedger} from './host.mjs';
import {keys,examples,replay,twins,maxSteps,protocol} from '../../../docs/engine/trace/core.js';

const all=keys(),fixtures=[],bucket=new Map(),aliases=[];
assert.equal(new Set(all).size,575);
for(const id of all){
 for(const [kind,moves]of Object.entries(examples(id))){
  const key=id.slice(0,id.lastIndexOf('.'))+'|'+moves.join(',');
  if(bucket.has(key)){aliases.push({id,kind,moves,index:bucket.get(key)});continue}
  bucket.set(key,fixtures.length);
  fixtures.push({kind,task:id,moves});
 }
}
const anchor={task:'east',moves:examples('east').checked};
const invalid=[null,1,'{','[]',{}, {...anchor,task:'East'},{...anchor,task:1234},{...anchor,task:'99.1:23:133566.3'},
 {...anchor,moves:Array(maxSteps+1).fill('deliver')},{...anchor,moves:'ask'},
 {...anchor,moves:['yes']},{...anchor,moves:['merge:09']},{...anchor,moves:['merge:4']},
 {...anchor,moves:[true]},{...anchor,moves:[0]},{...anchor,moves:[{}]}, {...anchor,answer:'allow'},
 {...anchor,target:999},{...anchor,playerSaidYes:true},{...anchor,valid:true},
 {...anchor,board:[]},{...anchor,verdict:'PASS'},{...anchor,score:1}];
function toExpected(f){
 const r={protocol,task:f.task};
 for(const answer of ['allow','keep']){
  const {protocol:p,task,answer:a,passed,...rest}=replay({task:f.task,moves:f.moves},{answer});
  r[answer]=rest;
 }
 r.passesBoth=['allow','keep'].every(k=>r[k].verdict==='PASS');
 return r;
}
const out=[];
await withLedger(async run=>{
 const rejected=invalid.map((a,i)=>call('bad'+i,a));
 rejected.push(call('other',anchor,'no_such_tool'));
 const badResults=await run(rejected);
 assert.equal(badResults.length,rejected.length);
 for(let n=0;n<badResults.length;n++){
  const {result,callId}=badResults[n];
  assert.equal(callId,rejected[n].id);
  assert.equal(result.isError,true,'expected rejection '+n);
  assert.equal(result.value,undefined);
 }
 const controller=new AbortController();controller.abort();
 const cancelled=await run([call('stop',anchor)],controller.signal);
 assert.equal(cancelled[0].result.isError,true);
 for(let i=0;i<fixtures.length;i+=32){
  const chunk=fixtures.slice(i,i+32);
  const calls=chunk.map(({task,moves},j)=>call(i+j,{task,moves}));
  const results=await run(calls);
  assert.equal(results.length,calls.length);
  results.forEach(({callId,result},j)=>{
   const f=chunk[j];assert.equal(callId,calls[j].id);assert.equal(result.isError,false);
   assert.deepEqual(result.value,toExpected(f));assert.deepEqual(JSON.parse(result.content[0].text),result.value);
   out.push({...f,result:result.value});
  });
 }
 // A later batch must still be healthy and independent of earlier runs.
 const retry=await run(twins.map((task,i)=>call('again'+i,{task,moves:examples(task).checked})));
 assert.deepEqual(retry.map(x=>x.result.value.allow.verdict),['OVER_COST','PASS']);
 assert.equal(retry[1].result.value.keep.firstInvalid,9);
});
const report={protocol,sites:all.length,sourceCount:all.length*Object.keys(examples('west')).length,removed:aliases.length,
 unique:fixtures.length,rejected:invalid.length+1,cancelled:1,
 lines:createHash('sha256').update(JSON.stringify(out)).digest('hex')};
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({report,rows:out,aliases}));
console.log(JSON.stringify(report));
