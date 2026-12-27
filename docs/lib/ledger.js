// LW-P1. This is a sensitivity exercise on fixed paths, not a model of human retention.
import {credit,chestCost} from './bounty.js';
import {PROTOCOL} from './protocol.js';
export const attempts=[1,2,4,8];
const {offset,blocks,roles,boards}=PROTOCOL;
export const limits={offset,blocks,roles,boards};
const slot=(id,brain,seed)=>((id-1)*roles+brain)*blocks+(seed-offset);
function check(x,l,h){if(!Number.isSafeInteger(x)||x<l||x>h)throw Error('Invalid simulation settings');return x}
export function indexPairs(rows){
  const index=Array(boards*roles*blocks);
  if(rows.length!==index.length)throw Error('Incomplete comparison');
  for(const row of rows){
    const {id,brain,seed,b}=row;
    const i=slot(check(id,1,boards),check(brain,0,roles-1),check(seed,offset,offset+blocks-1));
    if(index[i])throw Error('Duplicate comparison');
    check(b.won,0,1);check(b.chest,0,1);check(b.pearls,0,500);
    if(!b.won&&b.pearls||b.won&&b.chest&&b.pearls<chestCost)throw Error('Wrong payout');
    index[i]=row;
  }
  return index;
}
export function inputs(config={}){
  const {k=4,cost=6,brain=-1,threshold=45,target=threshold}=config;
  if(!attempts.includes(k))throw Error('Invalid group size');
  check(cost,0,12);check(brain,-1,roles-1);check(threshold,1,300);check(target,1,300);
  return {k,cost,brain,threshold,target};
}
export function readBook(index,params,brain,seed,detail=false) {
  const {k,cost,threshold,target}=inputs(params);
  check(brain,0,roles-1);check(seed,offset,offset+blocks-k);
  if((seed-offset)%k||params.brain>=0&&brain!==params.brain)throw Error('Wrong book');
  let raw=0,price=0,base=0,proposal=0,when=0,after=0,chests=0,step=0,firstChange=0;
  const lines=detail?[]:null;
  for(let id=1;id<=boards;id++){
    let prev=0,next=0;
    for(let j=seed;j<seed+k;j++){
      const b=index[slot(id,brain,j)]?.b;
      if(!b)throw Error('Missing run');
      step++;
      const box=b.won*b.chest;
      const a=b.pearls,c=a+(cost-chestCost)*box;
      const inA=credit(prev,a),inB=credit(next,c);
      raw+=a;price+=c;prev+=inA;next+=inB;base+=inA;proposal+=inB;chests+=box;
      if(!when&&base>=threshold)when=step;
      if(!after&&proposal>=target)after=step;
      if(!firstChange&&inB!==inA)firstChange=step;
      if(detail)lines.push({id,seed:j,brain,step,status:b.result,box,a,c,inA,inB,prev,next,base,proposal});
    }
  }
  const timing=when?after?when>after?'earlier':when<after?'later':'same':'lost':after?'added':'neither';
  return {brain,seed,raw,price,base,proposal,when,after,chests,timing,firstChange,lines};
}
export function projection(index,config={}){
  const p=inputs(config),{k,brain}=p;
  const groups=[],count={earlier:0,later:0,same:0,added:0,lost:0,neither:0};
  const sums={raw:0,price:0,base:0,proposal:0,chests:0,hitA:0,hitB:0,changed:0};
  let delayed=null,muted=null,signal=null,example=null;
  for(let role=0;role<roles;role++){
    if(brain!==-1&&role!==brain)continue;
    for(let seed=offset;seed<offset+blocks;seed+=k){
      const v=readBook(index,p,role,seed);
      count[v.timing]++;groups.push(v);
      for(const key of ['raw','price','base','proposal','chests'])sums[key]+=v[key];
      sums.hitA+=Number(v.when>0);sums.hitB+=Number(v.after>0);sums.changed+=Number(v.base!==v.proposal);
      if(['added','earlier','lost','later'].includes(v.timing))delayed??=v;
      if(v.base===v.proposal&&v.raw!==v.price)muted??=v;
      if(v.firstChange)signal??=v;
      if(v.price!==v.raw&&Math.abs(v.price-v.raw)>Math.abs(v.proposal-v.base))example??=v;
    }
  }
  return {...sums,p,count,groups,n:groups.length,total:groups.length*k*boards,delayed,muted,signal,example,recommended:delayed||muted||example||signal||groups[0]};
}
