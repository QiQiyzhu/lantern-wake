// Next Shift • LF-T1. A paired, counterbalanced *immediate* transfer task.
// State comes from the shipping game. No answer key, user id or wall clock is recorded.
import {fairVersion,replayFair,orders,craft,canDeliver,decisions} from './festival.js';
export const version='LF-T1',key='lantern:transfer:t1',sizes=[8,16,24,48,96];
const patterns={
  lesson:[2,'1705330','m01 m56 d p0 m01 p0 p1 m24 p1 m25',3],
  short:[4,'5077230','m01 m56 d p0 p1 m02 m12 p1 p1 m04 m35 p1 m13',7],
  spare:[7,'0037774','m01 m56 d p0 p0 m02 p1 m03 m14 p1 p1 m15 m26 m35 p1 m01 m12 m26 p0 p0 m02 m13',7],
  koi:[1,'5703373','m01 m56 d p0 p0 m03 p0 m02 m24 p0 m03 p1 m05 m15 p1 m01 p1 m26',0],
  chime:[6,'7320377','m01 m56 d p0 m01 p0 m02 p0 m03 p1 m04 p1 m05 m25 p1 m04 p1 m06 m36 s5',0]
};
const must=(ok,code='format')=>{if(!ok)throw Error(code)};
function build([num,board,log,piece]){
  const path=log.split(' ').map(x=>[({m:'pair',d:'deliver',p:'ship',s:'split'})[x[0]],...Array.from(x.slice(1),Number)]);
  const state=replayFair(num-1,path);
  must(fairVersion==='LF-1'&&state.sent===1&&state.board.join('')===board&&canDeliver(state),'rules');
  const options={};
  for(const a of decisions(state)){
    const item=state.board[a[1]];
    if(a[0]!=='pair'||!orders[1].includes(item))continue;
    const after=craft(state,a),ready=canDeliver(after);
    options[item]={a,after,ready,left:after.board.filter(n=>n===item).length};
  }
  must(piece?!!options[piece]:options[3]&&options[7]&&options[3].ready!==options[7].ready,'rules');
  return {num,path,state,piece,options};
}
export const scenes=Object.fromEntries(Object.entries(patterns).map(([k,v])=>[k,build(v)]));
export function sequence(order){
  must(Number.isInteger(order)&&order>=0&&order<4);
  return [...(order%2?['spare','short']:['short','spare']),order<2?'koi':'chime'];
}
function exact(obj,keys){
  must(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)));
}
const id=x=>typeof x==='string'&&/^[0-9a-f]{12}$/.test(x);
function validateTicket(t){
  exact(t,['batch','slot','arm','order']);
  must(id(t.batch)&&id(t.slot)&&['A','B'].includes(t.arm));sequence(t.order);
}
export function token(t){
  validateTicket(t);return `${version}.${t.batch}.${t.slot}.${t.arm}${t.order}`;
}
export function parseTicket(str){
  const m=/^LF-T1\.([a-f0-9]{12})\.([a-f0-9]{12})\.([AB])([0-3])$/.exec(str);
  must(m&&m[0]===str,'ticket');
  return {batch:m[1],slot:m[2],arm:m[3],order:+m[4]};
}
// Only the transition log is accepted. No free text, times, grade, contact or URL.
export function flow(t){
  validateTicket(t);
  return [['start',['ok']],...(t.arm==='B'?[['predict',['yes','no','unsure']]]:[]),['explain',['next']],
    ...sequence(t.order).map((k,i)=>[k,i===2?[3,7,'unsure']:['yes','no','unsure']]),
    ['confidence',['sure','unsure','skip']]];
}
export function assess(t,events){
  const stages=flow(t);
  must(Array.isArray(events)&&events.length>0&&events.length<=stages.length,'events');
  const answers={};
  let stopped=false;
  for(let i=0;i<events.length;i++){
    const step=events[i],stage=stages[i];
    must(Array.isArray(step)&&step.length===2,'events');
    if(step[0]==='stop'){
      must(i===events.length-1&&i>0&&step[1]===stage[0],'events');
      stopped=true;break;
    }
    must(step[0]===stage[0]&&stage[1].includes(step[1]),'events');
    answers[step[0]]=step[1];
  }
  must(stopped||events.length===stages.length,'events');
  const verdicts=sequence(t.order).map(k=>{
    const s=scenes[k],answer=answers[k]??null;
    const chosen=s.piece||(typeof answer==='number'?answer:0);
    const correct=s.piece?(s.options[s.piece].ready?'yes':'no'):(s.options[3].ready?3:7);
    return {k,answer,chosen,correct,hit:answer===null?null:answer===correct};
  });
  // Compare only complete judgments. Partial errors still limit the best possible outcome.
  const v=verdicts.map(x=>x.hit),both=v.slice(0,2);
  return {verdicts,arm:t.arm,stopped,explain:!!answers.explain,judgments:both.includes(null)?null:!both.includes(false),partialError:both.includes(null)&&both.includes(false),
    move:v[2],done:!stopped,confidence:answers.confidence??null,prediction:answers.predict??null};
}
export function receipt(t,events){
  assess(t,events);
  return {v:version,ticket:token(t),events:events.map(a=>[...a])};
}
const rng=()=>crypto.getRandomValues(new Uint32Array(1))[0];
function index(rand,n){
  // Rejection removes modulo bias for sets that are not powers of two.
  let r;for(let i=0;i<32;i++){r=rand();if(r<2**32-(2**32%n))return r%n}
  throw Error('rng');
}
function shuffle(items,rand){
  for(let j=items.length-1;j>0;j--){const k=index(rand,j+1);[items[j],items[k]]=[items[k],items[j]]}
  return items;
}
export function makeBatch(n,rand=rng){
  must(sizes.includes(n));
  const make=()=>[rand(),rand()].map(v=>v.toString(16).padStart(8,'0').slice(-6)).join('');
  const batch=make(),slots=[];
  for(let i=0;i<n;i+=8){
    // Four adjacent pairs per block, one pair per question / action combination.
    for(const order of shuffle([0,1,2,3],rand))for(const arm of shuffle(['A','B'],rand))
      slots.push({batch,slot:make(),arm,order});
  }
  return restore({v:version,batch,slots,replies:[]});
}
function verify(plan,r){
  exact(r,['v','ticket','events']);must(r.v===version,'version');
  const t=parseTicket(r.ticket);
  must(t.batch===plan.batch,'other');
  const seat=plan.slots.find(x=>x.slot===t.slot);
  must(seat&&token(seat)===r.ticket,'mismatch');
  return receipt(seat,r.events);
}
export function restore(p){
  exact(p,['v','batch','slots','replies']);
  must(p.v===version&&id(p.batch)&&Array.isArray(p.slots)&&sizes.includes(p.slots.length)&&Array.isArray(p.replies)&&p.replies.length<=p.slots.length);
  const seen=new Set();
  for(let i=0;i<p.slots.length;i+=8){
    const strata=new Set();
    for(let j=i;j<i+8;j++){
      const t=p.slots[j];validateTicket(t);
      must(t.batch===p.batch&&!seen.has(t.slot));seen.add(t.slot);
      if(j%2)must(t.order===p.slots[j-1].order&&t.arm!==p.slots[j-1].arm);
      strata.add(t.order);
    }
    must(strata.size===4);
  }
  const replies=p.replies.map(r=>verify(p,r));
  must(new Set(replies.map(r=>r.ticket)).size===replies.length,'conflict');
  return {v:version,batch:p.batch,slots:p.slots.map(t=>({...t})),replies};
}
export function ingest(p,inputs){
  const next=restore(p),old=new Map(next.replies.map(r=>[r.ticket,JSON.stringify(r)]));
  must(Array.isArray(inputs)&&inputs.length<=192);
  const incoming=new Map(),results=[];
  inputs.forEach((value,i)=>{
    let r;
    try{r=verify(next,value)}catch(err){results[i]=err.message;return}
    if(old.has(r.ticket)){
      results[i]=old.get(r.ticket)===JSON.stringify(r)?'repeat':'conflict';return;
    }
    if(!incoming.has(r.ticket))incoming.set(r.ticket,[]);
    incoming.get(r.ticket).push({r,i});
  });
  for(const group of incoming.values()){
    if(new Set(group.map(x=>JSON.stringify(x.r))).size>1){
      for(const {i} of group)results[i]='conflict';
    }else group.forEach(({r,i},j)=>{results[i]=j?'repeat':'ok';if(!j)next.replies.push(r)});
  }
  return {next,results};
}
export function report(p){
  const {slots,replies}=restore(p);
  const rows=slots.map((t,i)=>{
    const r=replies.find(x=>x.ticket===token(t));
    return {t,seat:i+1,pair:1+Math.floor(i/2),score:r?assess(t,r.events):null};
  });
  function metric(k){
    const groups=['A','B'].map(a=>{
      const members=rows.filter(x=>x.t.arm===a),n=members.length;
      const got=members.filter(x=>typeof x.score?.[k]==='boolean');
      const pos=got.filter(x=>x.score[k]).length,observed=got.length;
      const ruledOut=k==='judgments'?members.filter(x=>x.score?.partialError).length:0;
      return {n,pos,observed,ruledOut,rate:observed?pos/observed:null,lo:pos/n,hi:(pos+n-observed-ruledOut)/n};
    });
    const [a,b]=groups;
    const diff=b.rate!==null&&a.rate!==null?b.rate-a.rate:null;
    const pairs=[];
    for(let i=0;i<rows.length;i+=2){
      const duo=rows.slice(i,i+2),v=arm=>duo.find(x=>x.t.arm===arm).score?.[k];
      if(typeof v('A')==='boolean'&&typeof v('B')==='boolean')pairs.push(Number(v('B'))-Number(v('A')));
    }
    return {a,b,diff,low:b.lo-a.hi,high:b.hi-a.lo,pairs:pairs.length,pairedDiff:pairs.length?pairs.reduce((a,b)=>a+b,0)/pairs.length:null};
  }
  return {rows,n:slots.length,got:replies.length,stops:rows.filter(r=>r.score?.stopped).length,
    judgments:metric('judgments'),move:metric('move'),done:metric('done')};
}
