/**
 * One move, then hand the helm back to the same pilot. No input from a different
 * policy, no fresh draws. Visits are recomputed along THIS trajectory. This is
 * a deterministic intervention in a script, not a claim about player behavior.
 */
import {N,initial,preview,legal,valid,run,bitCount} from './sea.js';
import {PILOTS,stream,choose} from './pilot.js';
import {mapPair} from './compare.js';
export function follow(L,brain,rng,prefix=[]){
  if(!Number.isInteger(brain)||!PILOTS[brain]||!Number.isSafeInteger(rng)||rng<0||rng>4294967295)throw new Error('Invalid pilot');
  if(!Array.isArray(prefix)||prefix.length>L.limit)throw new Error('Prefix length');
  const seen=new Uint8Array(N),states=[initial(L)],events=[],commands=[];
  let s=states[0];
  while(s.status==='sailing'){
    seen[s.at]++;
    const a=s.turn<prefix.length?prefix[s.turn]:choose(L,s,brain,rng,seen);
    if(a==null||!valid(L,s,a))throw new Error('Illegal prefix or action');
    const event=preview(L,s,a);
    commands.push(a);events.push(event);states.push(s=event.next);
  }
  if(commands.length<prefix.length)throw new Error('Past the end');
  return {commands,states,events,end:s};
}
export function fork(L,brain,rng,route,index,action){
  if(!Number.isInteger(index)||index<0||index>=route.commands.length)throw new Error('Move out of range');
  return follow(L,brain,rng,[...route.commands.slice(0,index),action]);
}
export function meet(A,B){
  const n=Math.min(A.commands.length,B.commands.length);
  for(let i=0;i<n;i++)if(A.commands[i]!==B.commands[i])return i;
  return -1;
}
export function scene({id=12,brain=0,seed=20261344},maps){
  if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isInteger(id)||id<1||id>12)throw new Error('Scene parameters');
  const [old,L]=maps??mapPair(id,'first'),rng=stream(seed,id,brain);
  const A=follow(old,brain,rng),B=follow(L,brain,rng);
  const split=meet(A,B);
  const compatible=split>=0&&valid(L,B.states[split],A.commands[split]);
  return {id,brain,seed,rng,old,L,A,B,split,compatible};
}
export function variants(caseData,index){
  const {L,B,brain,rng}=caseData;
  if(!Number.isInteger(index)||index<0||index>=B.commands.length)throw new Error('Move out of range');
  return legal(L,B.states[index]).map(a=>{
    const trace=a===B.commands[index]?B:fork(L,brain,rng,B,index,a);
    const {status,hp,lit,turn}=trace.end;
    return {a,trace,won:status==='won',turn,hp,lamps:bitCount(lit)};
  });
}
export function defaultPick(data,index,rows){
  if(index===data.split&&data.compatible)return data.A.commands[index];
  const wonAlt=rows.find(r=>r.won&&r.a!==data.B.commands[index]);
  return wonAlt?.a??rows.find(r=>r.a!==data.B.commands[index])?.a??data.B.commands[index];
}
export function verifyRoute(L,route){
  const replay=run(L,route.commands);
  return JSON.stringify(replay.states)===JSON.stringify(route.states)&&JSON.stringify(replay.events)===JSON.stringify(route.events);
}
