
import {int,tuning,compile,initial,solve,run,adjust,medals,seeded,cleanSpec,clamp} from '../lib/sea.js';
import {LEVELS,byId} from '../lib/charts.js';
import {PILOTS,simulate,stream,packResult} from '../lib/pilot.js';
import {PROTOCOL} from '../lib/protocol.js';
import {mapPair,compact,simulatePairs,digestRows,features,predict} from '../lib/compare.js';
export function experiment(input,progress=()=>{}){
  const lv=int(input.lv,0,12,'关卡'),bot=int(input.bot,-1,2,'策略'),n=int(input.n,16,512,'种子数');
  const start=int(input.start,0,999999999,'随机种子');
  const ids=lv?[lv]:LEVELS.map(q=>q.id),brains=bot<0?[0,1,2]:[bot],changes=tuning(input.changes);
  const source=input.source==='edit-first'?'edit-first':'release',params={ids,brains,start,n,changes,source};
  const count=ids.length*brains.length*n;
  const pairs=simulatePairs(params,m=>progress(m,count));
  const summary=digestRows(pairs,2000);delete summary.target;
  const cert=[];
  for(const id of ids){
    const [a,b]=mapPair(id,source,changes);
    const f=solve(b,initial(b),90000,true);
    const g=f.status==='solved'?f:solve(b,initial(b),105000,false);
    cert.push({id,feasible:g.status,route:g.route,safe:f.status,safeSteps:f.route.length||null,changed:JSON.stringify(a.spec)!==JSON.stringify(b.spec)});
  }
  return {params,rows:compact(pairs),summary,cert};
}
export function rank(model,progress=()=>{}){
  if(model.version!=='LW-F3.1')throw Error('模型版本不一致');
  const data=[];
  for(const {spec,id} of LEVELS){
    const L=compile(spec);
    for(let k=0;k<3;k++){
      for(let j=0;j<PROTOCOL.blocks;j++){
        const seed=PROTOCOL.offset+j;
        const r=simulate(L,k,stream(seed,id,k),true);
        const x=features(L,r.states,3);
        const est=x?predict(model,x,id):null;
        data.push(est?.p??null);
      }
    }
    progress(id,12);
  }
  return data;
}
export function inspectMap(spec){
  const L=compile(spec);
  const a=solve(L,initial(L),320000),b=a.status==='impossible'?a:solve(L,initial(L),320000,true);
  const check=[a,b].map(r=>({status:r.status,visited:r.visited,route:r.route,rem:r.status==='solved'?run(L,r.route).end.hp:null}));
  const bench=PILOTS.map((p,k)=>{
    const runs=Array.from({length:128},(_,j)=>simulate(L,k,stream(813000+j,0,k)));
    const n=runs.filter(r=>r.won).length;
    return {k,n,total:runs.length,timeout:runs.filter(r=>r.result==='late').length,sinks:runs.filter(r=>r.result==='sunk').length,stuck:runs.filter(r=>r.result==='trapped').length};
  });
  return {check,bench};
}
export const jobs={experiment,rank,inspectMap};
