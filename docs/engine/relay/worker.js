import {pack,bind,preflight,measure,score} from './bridge.js';
import {readCases,input} from '../learner/predict.js';
import {packs} from '../../lib/festival.js';
let current='', api, p, rows, runId=0;
async function read(path,type){
  const res=await fetch(path,{credentials:'omit'});
  if(!res.ok)throw Error('data');
  return res[type]();
}
function record(v){
  const r=rows[v.i];
  return {...v,id:r.id,board:r.board,x:r.x,extra:r.extra};
}
async function init(variant){
  if(!p){
    const [csv,net,report]=await Promise.all([read('../learner/merge-cases.csv','text'),read('../learner/merge-model.json','json'),read('../learner/merge-report.json','json')]);
    rows=readCases(csv);
    const par=report.runs[0].params.full;
    if(rows.length!==19618||report.sets.test.n!==rows.length||par.cut!==300||par.margin!==298)throw Error('model');
    p=pack(net.full,rows,r=>input(r,packs));
  }
  let name=variant;
  if(name==='auto'){
    name='lanes';
    const v=await read('lanes.wasm','arrayBuffer');
    if(!WebAssembly.validate(v))name='core';
    if(name==='lanes'&&current!==name)api=await bind(v,p);
  }else if(name!=='lanes'&&name!=='core')throw Error('variant');
  if(name!==current&&!(variant==='auto'&&name==='lanes'))api=await bind(await read(name+'.wasm','arrayBuffer'),p);
  current=name;
  const results=preflight(api,rows,300,298);
  const changed=[];
  for(const [i,r]of rows.entries()){
    const ref=r.score,s=score(results[4].logits[i]);
    const gr=Math.abs(ref-300)<=298,g=Math.abs(s-300)<=298,wr=ref>=300,w=s>=300,y=r.extra>0;
    const prior=gr?y:wr,final=g?y:w;
    if(prior!==final)changed.push(record({i,ref,s,wr,w,gr,g,prior,final,y}));
  }
  const checks=results.map(x=>x.report);
  if(changed.length!==checks[4].decisionFlips)throw Error('inconsistent output');
  return {name,checks,changed,picks:checks[4].examples.map(record)};
}
self.onmessage=async e=>{
  const {op,mode,batch,seq}=e.data;
  runId=seq;
  try{
    const proof=await init(mode);
    if(seq!==runId)return;
    if(op==='init'){postMessage({op:'ready',seq,...proof});return}
    if(op!=='measure'||![1,19618].includes(batch))throw Error('config');
    postMessage({op:'checked',seq,...proof});
    const res=measure(api,batch,21,(done,total)=>{
      if(done%4===0)postMessage({op:'progress',seq,done,total});
    });
    postMessage({op:'result',res,seq,mode:current});
  }catch{postMessage({op:'failure',seq})}
};
