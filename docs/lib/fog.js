// Fog at the Fair. Same engine, seven spaces. An observation has no hidden cargo.
import {openFair,trialSteps,craft,keyOf,decisions,orders,done,fairGraph,validSchedule} from './festival.js';

export const scenarios=[
  {depth:1,paths:['20543716','25403176']},
  {depth:2,paths:['20543167','20453176']}
];
export const modes=['front','second','ask','chart'];
const sample='03211203';
const play=[['ship',0],['ship',0],['ship',0],['pair',1,3],['ship',1],['pair',5,6],['deliver'],['ship',1],['pair',0,4],['ship',1],['pair',0,3],['pair',3,6],['ship',1],['pair',3,4],['pair',4,6],['ship',0],['pair',4,5],['pair',0,3],['pair',1,2],['pair',2,3],['pair',3,5],['deliver']];
export const example={id:3,code:sample,actions:play,draw:2352,commit:'49883a73ea8ac1ed0a7ac541ec2ee1ac41ed633ce322b0cbe4eb1510e8546021'};
export function afterOrder(id,code){
  if(!validSchedule(id,code))throw Error('Unknown shipping plan');
  return trialSteps.slice(0,3).reduce((s,a)=>craft(s,a),{...openFair(id),schedule:code});
}
export const observe=(s,k=1,memory=[0,0])=>{
  // In LF-F1 only, the first order has shipped. The manifest for each pier is
  // known as a bag. What is uncertain is the sequence in which it will arrive.
  const {schedule,...publicState}=s;
  const seen=s.pier.map((n,i)=>Math.min(4,Math.max(memory[i],n+k)));
  const visible=seen.map((n,i)=>schedule.slice(i*4,i*4+n));
  const chart=visible.map(x=>x.padEnd(4,'?')).join('');
  return {s:{...publicState,schedule:chart},seen,visible};
};
export const fits=(code,{visible})=>code.startsWith(visible[0])&&code.startsWith(visible[1],4);
export const buildWorld=(id,code)=>({id,code,g:fairGraph(id,7,true,code)});
export function distance(world,s){
  const i=world.g.keys.get(keyOf(s));
  if(i===undefined)throw Error('Observation not reachable for a candidate');
  return world.g.dist[i];
}
export function first(world){
  const s=afterOrder(world.id,world.code);
  return [0,1].map(d=>1+distance(world,craft(s,['ship',d])));
}
export const frontKey=(code,k)=>code.slice(0,k)+'/'+code.slice(4,4+k);
export function fleet(id,rows,code){
  const key=frontKey(code,1);
  return rows.filter(r=>r[4]!==null&&frontKey(r[0],1)===key).map(r=>buildWorld(id,r[0]));
}
export function actID(s,[kind,i]){
  return kind==='deliver'?0:kind==='pair'?10+s.board[i]:kind==='ship'?20+i:30+s.board[i];
}
export const moveName=(s,a)=>a[0]==='deliver'?'send':a[0]==='pair'?'join'+s.board[a[1]]:a[0]==='split'?'split'+s.board[a[1]]:a[1]?'east':'west';
export function review(obs,options){
  // Every plan compatible with a visible prefix is counted once. Candidate
  // worlds are passed as peers. There is no flag marking the correct one.
  const {s}=obs, worlds=options.filter(w=>w.id===s.id&&fits(w.code,obs));
  if(!worlds.length||done(s))throw Error('No decision to evaluate');
  const before=worlds.map(w=>distance(w,s));
  if(before.some(d=>!Number.isFinite(d)))throw Error('Entered an unsolvable position');
  const rows=decisions(s).map(a=>{
    const next=craft(s,a),debit=next.spent-s.spent;
    let sum=0,peak=0,hit=0,stop=0;
    for(const [i,w] of worlds.entries()){
      const delta=debit+distance(w,next)-before[i];
      if(!Number.isFinite(delta)){stop++;continue}
      if(delta<0)throw Error('Negative regret');
      sum+=delta;peak=Math.max(peak,delta);hit+=Number(delta>0);
    }
    const x=s.board[a[1]];
    const warn=+(a[0]==='pair'&&!next.board.includes(x)&&orders.some((o,i)=>i>=s.sent&&o.includes(x)));
    return {a,id:actID(s,a),sum,peak,hit,stop,warn};
  });
  rows.sort((a,b)=>a.stop-b.stop||a.sum-b.sum||a.peak-b.peak||a.warn-b.warn||a.id-b.id);
  if(!rows.length)throw Error('No legal action');
  const best=rows[0];
  return {rows,n:worlds.length,best,doubt:!!(best.stop||best.sum)};
}
export function decide(view,options,mode='front',memory=[0,0]){
  if(!modes.includes(mode))throw Error('Unknown policy');
  let depth=mode==='chart'?4:mode==='second'?2:1;
  let asks=0,opened=0;
  const start=observe(view,depth,memory);
  let obs=start,r=review(obs,options),base=r;
  while(mode==='ask'&&r.doubt&&depth<4){
    const earlier=obs.seen;
    obs=observe(view,++depth,memory);
    opened+=obs.seen[0]+obs.seen[1]-earlier[0]-earlier[1];
    asks++;
    r=review(obs,options);
  }
  return {choice:r.best.a,blocked:!!r.best.stop,asks,opened,at:obs,before:start,r,base};
}
export function playthrough(world,options,mode='front',keep=false,prefix=[]){
  let s=afterOrder(world.id,world.code),memory=[0,0],frames=[],count=0;
  const visited=new Set(),report={status:'playing',cost:0,loss:0,asks:0,opened:0,prompts:0,warnings:0,doubt:0,turns:0};
  while(!done(s)){
    if(visited.has(keyOf(s))){report.status='loop';break}
    if(count>=120){report.status='budget';break}
    visited.add(keyOf(s));
    const pick=decide(s,options,mode,memory);
    const manual=count<prefix.length,a=manual?prefix[count]:pick.choice;
    if(!manual&&pick.blocked){report.status='unsafe';break}
    const next=craft(s,a);
    if(!next)throw Error('Invalid demonstration move');
    const regret=next.spent-s.spent+distance(world,next)-distance(world,s);
    const chosen=pick.r.rows.find(row=>row.id===actID(s,a));
    if(!chosen)throw Error('Move not available to the policy');
    memory=pick.at.seen;count++;
    report.asks+=pick.asks;
    report.opened+=pick.opened;
    report.prompts+=+(pick.asks>0);
    report.doubt+=+pick.base.doubt;
    report.warnings+=chosen.warn;report.loss+=regret;
    if(keep)frames.push({s,next,a,regret,pick,manual,chosen});
    s=next;
    if(!Number.isFinite(distance(world,s))){report.status='dead';break}
  }
  report.turns=count;report.cost=s.spent-3;
  if(done(s)){
    if(report.cost-world.g.opt+3!==report.loss)throw Error('Replay ledger mismatch');
    report.status='won';
  }
  return {report,frames,s};
}
export const gap=(w,e)=>[Math.max(w-e,0),Math.max(e-w,0)];
export function classify(rows){
  let west=0,east=0,ties=0,westLoss=0,eastLoss=0;
  for(const [,w,e] of rows){
    if(w===e)ties++;
    else if(w<e){west++;eastLoss+=e-w}
    else{east++;westLoss+=w-e}
  }
  return {west,east,ties,westLoss,eastLoss,size:rows.length,conflict:!!(west&&east),bound:Math.min(westLoss,eastLoss)};
}
export function visibility(groups,k){
  let classes=0,conflicts=0,uncertain=0,bound=0,ties=0,total=0;
  for(const group of groups){
    const buckets=new Map();
    for(const row of group){
      const code=frontKey(row[0],k);
      if(!buckets.has(code))buckets.set(code,[]);
      buckets.get(code).push(row);total++;
    }
    for(const bucket of buckets.values()){
      const r=classify(bucket);classes++;
      if(r.conflict){conflicts++;uncertain+=r.size}
      if(!r.west&&!r.east)ties+=r.size;
      bound+=r.bound;
    }
  }
  return {k,classes,conflicts,uncertain,ties,bound,total};
}
