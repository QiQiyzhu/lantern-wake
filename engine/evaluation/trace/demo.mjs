// One successful tool call can still describe an unsuccessful game plan.
import {call,withLedger} from './host.mjs';
import {strict as assert} from 'node:assert';
const checked='merge:3 ask merge:6 west merge:1 merge:5 west merge:6 east merge:2 deliver merge:6 merge:7 deliver';
const safe='merge:6 deliver west merge:1 merge:5 west merge:6 east merge:2 merge:6 merge:7 merge:3 deliver';
const plans=[checked.replace('ask','force'),checked,safe].map(s=>({task:'east',moves:s.split(' ')}));
const custom=process.argv.length>2;
if(custom&&process.argv.length!==4)throw Error('Usage: node demo.mjs [TASK "SPACE-SEPARATED MOVES"]');
const input=custom?[{task:process.argv[2],moves:process.argv[3].trim().split(/\s+/).filter(Boolean)}]:plans;
await withLedger(async run=>{
 const rows=await run(input.map((x,i)=>call(i,x)));
 for(const {callId,result} of rows){
  if(result.isError){console.error(callId,'Tool error:',result.content?.[0]?.text);process.exitCode=1;continue}
  const v=result.value;
  console.log(callId,v.task,'passesBoth='+v.passesBoth);
  for(const reply of ['allow','keep']){
   const r=v[reply];
   console.log(' ',reply,r.verdict,'paid='+r.cost+'/'+r.target,
    'firstOverride='+r.firstOverride,'firstInvalid='+r.firstInvalid,r.stopped);
  }
 }
 if(!custom){
  const labels=rows.map(x=>[x.result.value.allow.verdict,x.result.value.keep.verdict]);
  assert.deepEqual(labels,[['UNCONFIRMED','UNCONFIRMED'],['PASS','INVALID'],['PASS','PASS']]);
 }
});
