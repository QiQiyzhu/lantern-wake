// LF-D1. Short-form edition of Lantern Fair. The two start states share all
// seven slots and the same order. Their histories differ by one unload.
import {
  craft, canDeliver, orderImpact, fairGraph, keyOf, nextWork, done,
  replayFair, sailing, orders, packs, routes
} from './festival.js';

export const edition='LF-D1';
const lanes=[1,0];
const graph=()=>fairGraph(2);
let network;
function world(){return network||(network=graph())}
export function before(which=0){
  if(which!==0&&which!==1)throw Error('Unknown dock history');
  return [['pair',0,1],['pair',5,6],['deliver'],['ship',0],['pair',0,1],['ship',1],
    ['pair',0,2],['ship',1],['ship',1],['pair',0,5],['ship',lanes[which]],['pair',0,5]];
}
export const startDock=(which=0)=>replayFair(2,before(which));
export function cargo(s){
  return s.pier.map((count,lane)=>routes[2].slice(4*lane+count,4*lane+4).split('').map(k=>packs[+k].slice()));
}
export function distance(s){
  const g=world();
  const d=g.dist[g.keys.get(keyOf(s))];
  if(!Number.isSafeInteger(d))throw Error('Unreachable LF-D1 state');
  return d;
}
function pairFor(s,piece,reverse=false){
  const a=s.board.indexOf(piece),b=s.board.lastIndexOf(piece);
  return a===b||a<0?null:['pair',reverse?b:a,reverse?a:b];
}
function actName(s,a){
  const [kind,i]=a;
  if(kind==='pair'||kind==='split')return [kind,s.board[i]];
  if(kind==='ship')return [kind,i,...sailing(s,i)];
  return [kind,s.sent+1,...orders[s.sent]];
}
// A player in the ad can merge, split the upgraded koi and deliver order 2.
// After that point the proof viewer permits all actions from the full game.
export function continuePlan(initial,force=0){
  let s=initial;
  const trail=[];
  while(!done(s)){
    const a=force&&!trail.length?pairFor(s,force):nextWork(s,world())?.a;
    if(!a||trail.length>64)throw Error('No completion');
    const next=craft(s,a);
    if(!next)throw Error('Illegal move');
    trail.push({command:a,summary:actName(s,a),cost:next.spent-s.spent,spent:next.spent-initial.spent,after:next});
    s=next;
  }
  return {total:s.spent-initial.spent,trail};
}
export function compareDocks(){
  return [0,1].map(id=>{
    const s=startDock(id),koi=continuePlan(s,3),conch=continuePlan(s,6);
    const warning=orderImpact(s,pairFor(s,3),world());
    return {id,s,cargo:cargo(s),best:distance(s),conch,koi,warning};
  });
}
export function newRound(which=0){
  const s=startDock(which);
  return {which,s,actions:[],pending:null,delivered:false};
}
export const roundSteps=q=>q.s.spent-startDock(q.which).spent;
export function warn(q,reverse=false){
  const a=pairFor(q.s,3,reverse);
  return a?orderImpact(q.s,a,world()):null;
}
export const traceIDs=['chime','koi','save','commit','split','deliver','undo'];
export function available(q){
  const a=[];
  if(q.delivered)return a;
  if(q.pending)return ['save','commit'];
  if(pairFor(q.s,6))a.push('chime');
  if(pairFor(q.s,3))a.push('koi');
  if(q.s.board.includes(4))a.push('split');
  if(canDeliver(q.s))a.push('deliver');
  if(q.actions.length)a.push('undo');
  return a;
}
export function reduce(q,code,reverse=false){
  if(!available(q).includes(code))return null;
  if(code==='koi')return {...q,pending:pairFor(q.s,3,reverse)};
  if(code==='save')return {...q,pending:null};
  if(code==='undo'){
    const actions=q.actions.slice(0,-1);
    return {...q,actions,s:replayFair(2,[...before(q.which),...actions])};
  }
  const cmd=code==='commit'?q.pending:code==='split'?['split',q.s.board.indexOf(4)]:code==='deliver'?['deliver']:pairFor(q.s,6,reverse);
  const s=craft(q.s,cmd);
  if(!s||q.actions.length>=240)return null;
  return {...q,s,pending:null,actions:q.actions.concat([cmd]),delivered:s.sent===2};
}
// Preview replays persist commands, never trusted HTML, scores or raw input.
export function replay(which,events){
  if(!Array.isArray(events)||events.length>240)throw Error('Bad event count');
  let q=newRound(which);
  for(const event of events){
    if(!Array.isArray(event)||event.length!==2||!traceIDs.includes(event[0])||![0,1].includes(event[1]))throw Error('Invalid event');
    if(event[1]&&!['koi','chime'].includes(event[0]))throw Error('Not a merge');
    q=reduce(q,event[0],!!event[1]);
    if(!q)throw Error('Invalid event order');
  }
  return q;
}
export function measure(which,events){
  const q=replay(which,events);
  const count=k=>events.filter(e=>e[0]===k).length;
  return {
    current:q.s.board.join(''),order:q.s.sent+1,ready:canDeliver(q.s),
    moves:roundSteps(q),pending:!!q.pending,delivered:q.delivered,
    alerts:count('koi'),cancelled:count('save'),accepted:count('commit'),
    splits:count('split'),undos:count('undo'),first:events[0]?.[0]||null,
    firstCommitted:events.find(e=>['commit','chime'].includes(e[0]))?.[0]||null,
    finishIn:roundSteps(q)+distance(q.s)
  };
}
