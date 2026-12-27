// Field study F1. These are transferable links for a facilitated playtest, not proof
// of identity or unique people. No call to a server is made by this module.
import {RULES,compile,run,aim,label} from './sea.js';
import {byId} from './charts.js';
export const fieldVersion='TL-F1',fieldKey='lantern:field:1',taskId=12;
export const sizes=[8,12,24,48,96,192],answers=['skip','yes','no','unsure'];
export const question='首步取宝箱的比例会因「宝箱可跳过」提示而降低吗？';
const map=byId(taskId),level=compile(map.spec);
const guard=(ok,msg='文件与当前研究格式不符')=>{if(!ok)throw Error(msg)};
function exact(x,keys){
  guard(x&&typeof x==='object'&&!Array.isArray(x));
  const names=Object.keys(x);
  guard(names.length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),'文件字段不完整或包含额外信息，未接收');
}
const group=g=>g==='A'||g==='B';
const codeOK=id=>typeof id==='string'&&/^[a-z0-9]{10}$/.test(id);
function randomWord(){return crypto.getRandomValues(new Uint32Array(1))[0]}
function uid(rand){return Array.from({length:10},()=>('0123456789abcdefghjkmnpqrstvwxyz')[rand()&31]).join('')}
export function makePlan(size,rand=randomWord){
  guard(sizes.includes(size),'请选择支持的名额数');
  const id=uid(rand),slots=[],seen=new Set([id]);
  for(let j=0;j<size;j++){
    let key,tries=0;
    do{guard(++tries<100,'生成名额失败，请重试');key=uid(rand)}while(seen.has(key));
    seen.add(key);slots.push({key,arm:j<size/2?'A':'B'});
  }
  for(let j=size-1;j>0;j--){
    const i=Math.floor((rand()>>>0)/4294967296*(j+1));
    [slots[j],slots[i]]=[slots[i],slots[j]];
  }
  return {version:fieldVersion,id,slots,replies:[]};
}
export function invitation(id,slot){
  guard(codeOK(id)&&codeOK(slot.key)&&group(slot.arm));
  return [fieldVersion,id,slot.key,slot.arm].join('.');
}
export function parseInvitation(v){
  guard(typeof v==='string'&&v.length===29,'此邀请不完整或已过期');
  const [version,id,key,arm]=v.split('.');
  guard(version===fieldVersion&&codeOK(id)&&codeOK(key)&&group(arm),'无法识别此邀请');
  return {version,id,key,arm};
}
export function replyFor(ticket,commands,answer='skip'){
  const t=parseInvitation(ticket);
  const replay=run(level,commands);
  guard(answers.includes(answer),'请选择有效反馈');
  return {...t,commands:commands.slice(),outcome:replay.end.status==='sailing'?'quit':replay.end.status,answer};
}
export function checkReply(value,plan){
  exact(value,['version','id','key','arm','commands','outcome','answer']);
  guard(value.version===fieldVersion&&value.id===plan.id,'其他批次或协议版本');
  const found=plan.slots.find(x=>x.key===value.key);
  guard(found,'名额不在这份名单里');
  guard(found.arm===value.arm,'分组与预先分配不符');
  guard(Array.isArray(value.commands)&&value.commands.length<=level.limit&&value.commands.every(Number.isInteger),'操作序列无效');
  guard(answers.includes(value.answer),'不是支持的选项');
  const clean=replyFor(invitation(plan.id,found),value.commands,value.answer);
  guard(clean.outcome===value.outcome,'复算结局与文件不符');
  return clean;
}
export function readPlan(value){
  exact(value,['version','id','slots','replies']);
  guard(value.version===fieldVersion&&codeOK(value.id));
  guard(Array.isArray(value.slots)&&sizes.includes(value.slots.length));
  guard(Array.isArray(value.replies)&&value.replies.length<=value.slots.length);
  const keys=new Set([value.id]);
  const slots=value.slots.map(x=>{
    exact(x,['key','arm']);guard(codeOK(x.key)&&group(x.arm)&&!keys.has(x.key),'无效或重复名额');
    keys.add(x.key);return {key:x.key,arm:x.arm};
  });
  guard(slots.filter(x=>x.arm==='A').length===slots.length/2,'应当等量分组');
  const plan={version:fieldVersion,id:value.id,slots,replies:[]},used=new Set();
  for(const r of value.replies){
    const q=checkReply(r,plan);guard(!used.has(q.key),'一份备份中每个名额只应出现一次');
    plan.replies.push(q);used.add(q.key);
  }
  return plan;
}
export function asTrial(reply){
  return {level:taskId,rules:RULES,kind:'practice',spec:map.spec,par:map.par,commands:reply.commands};
}
export function inspectReply(q){
  const {events,end}=run(level,q.commands);
  return {turns:end.turn,first:events.length?label(aim(q.commands[0])):null,took:events.length?!!events[0].chest:null,
    completed:q.outcome!=='quit',won:q.outcome==='won',clarity:q.answer==='skip'?null:q.answer==='no'};
}
// A conflict never selects a winner by upload order. If two different return
// files compete for one previously empty slot, leave that slot empty.
export function mergeReplies(plan,items){
  const clean=readPlan(plan),results=[],groups=new Map(),known=new Map(clean.replies.map(q=>[q.key,q]));
  for(const [i,raw] of items.entries()){
    try{
      const q=checkReply(raw,clean),key=q.key;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push({q,i});
    }catch(e){results[i]={status:'invalid',message:e.message}}
  }
  for(const [key,group] of groups){
    const existing=known.get(key),same=JSON.stringify(existing||group[0].q);
    const conflict=!existing&&group.some(({q})=>JSON.stringify(q)!==same);
    for(const {q,i} of group){
      if(conflict||JSON.stringify(q)!==same){results[i]={status:'conflict',message:'同名额有不同内容，未写入'};continue}
      if(known.has(key)){results[i]={status:'duplicate',message:'与已收文件重复'};continue}
      known.set(key,q);clean.replies.push(q);results[i]={status:'accepted',message:'复算通过'};
    }
  }
  return {plan:clean,results};
}
export function fieldStats(input){
  const plan=readPlan(input),rows=plan.replies.map(q=>({...q,...inspectReply(q)}));
  const perArm=arm=>{
    const a=rows.filter(r=>r.arm===arm),n=plan.slots.filter(s=>s.arm===arm).length;
    const count=test=>a.filter(test).length;
    const measure=key=>{
      const hits=count(x=>x[key]===true),seen=count(x=>typeof x[key]==='boolean');
      return {hits,seen,p:seen?hits/seen:null,low:hits/n,high:(hits+n-seen)/n};
    };
    const done=count(x=>x.completed);
    return {arm,n,replies:a.length,missing:n-a.length,quit:a.length-done,done,
      took:measure('took'),clarity:measure('clarity'),won:measure('won'),first:count(x=>x.first!==null)};
  };
  const A=perArm('A'),B=perArm('B');
  const compare=key=>({
    diff:A[key].p===null||B[key].p===null?null:B[key].p-A[key].p,
    bounds:[B[key].low-A[key].high,B[key].high-A[key].low]
  });
  return {A,B,rows,all:rows.length,took:compare('took'),clarity:compare('clarity'),won:compare('won')};
}
