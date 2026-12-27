// LF-F1. Exhaust every admitted shipping plan, without sampling or shuffling.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {frontKey,buildWorld,first,playthrough,visibility,modes} from '../docs/lib/fog.js';
const file=name=>new URL('../docs/data/'+name+'.json',import.meta.url);
const inputs=JSON.parse(fs.readFileSync(file('shipments'),'utf8'));
const totals=modes.map(()=>({states:{},wins:0,losses:{},extra:0,asks:0,opened:0,asked:0,flags:0,unique:0,turns:0}));
const list=[];
let base=0;
for(const [id,rows] of inputs.entries()){
  const group=[],classes=new Map();
  for(const [code,,,,cost] of rows){
    if(cost===null)continue;
    const key=frontKey(code,1);
    if(!classes.has(key))classes.set(key,[]);
    classes.get(key).push(code);
  }
  for(const bucket of classes.values()){
    const universe=bucket.map(code=>buildWorld(id,code));
    for(const w of universe){
      const best=w.g.opt-3; base+=best;
      const pair=first(w);
      assert.ok(pair.every(Number.isFinite));
      assert.equal(Math.min(...pair),best);
      const record=[w.code,...pair];
      for(const [m,mode] of modes.entries()){
        const {report:t}=playthrough(w,universe,mode);
        const r=totals[m];r.states[t.status]=(r.states[t.status]||0)+1;
        if(t.status==='won'){
          r.wins++;r.losses[t.loss]=(r.losses[t.loss]||0)+1;
          r.extra+=t.loss;r.asks+=t.asks;r.opened+=t.opened;r.asked+=t.prompts;r.unique+=+(t.prompts>0);
          r.flags+=t.doubt;r.turns+=t.turns;
        }
        if(mode==='chart')assert.equal(t.loss,0);
        else record.push(t.status==='won'?t.loss:t.status);
        if(mode==='ask')record.push(t.prompts,t.asks,t.opened);
      }
      group.push(record);
    }
  }
  group.sort((a,b)=>Number(a[0])-Number(b[0]));
  list.push(group);console.log('Shift',id+1,group.length);
}
const table=[0,1,2,3].map(w=>visibility(list,w));
console.log({base,table});
console.log(JSON.stringify(totals));
if(process.argv.includes('--write'))fs.writeFileSync(file('fog'),JSON.stringify({v:'LF-F1',base,table,totals,list})+'\n');
if(!process.argv.includes('--check-only'))assert.deepEqual(JSON.parse(fs.readFileSync(file('fog'),'utf8')),{v:'LF-F1',base,table,totals,list});
