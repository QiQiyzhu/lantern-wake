// LF-S1. A worksheet cannot introduce new cargo. Only the order at each
// pier can change. The live game never reads or stores this schedule.
import {routes,packs,validSchedule,fairGraph,keyOf,nextWork,craft,done,manifest} from './festival.js';

export const piers=['西渡','东渡'];
export const products=['空位','灯纸','方灯','锦鲤灯','楼阁灯','扇贝','海螺','风铃','星盘'];
export const cargoName=ch=>packs[+ch].map(x=>products[x]).join('、');
export const kind=row=>row[4]===null?'none':row[3]?'some':'all';
export const kindName={none:'开局无解',some:'存在死局',all:'全程可解'};
export const headline=['班次','码头','船次','货号'];
export const lines=(id,code)=>[headline,...[...code].map((ch,k)=>[id+1,piers[k>>2],1+k%4,'P'+ch])];
export const checkSheet=input=>{
  const errors=[],warnings=[],slots=new Map();
  const result={errors,warnings,rows:0,unique:0,valid:false};
  const single=msg=>{errors.push(msg);return result};
  if(typeof input!=='string'||input.length>32768)return single('文件须为 UTF-8 文本，大小不超过 32 KB。');
  const flat=input.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  if(flat.length>130)return single('最多读取 130 行，含表头与空行。');
  const parse=line=>line.normalize('NFKC').split(',').map(x=>x.trim().replace(/^"([^"]*)"$/,'$1').trim());
  if(parse(flat.shift()).join(',')!==headline.join(','))return single('请使用模板中的四列表头，按班次、码头、船次、货号的顺序排列。');
  let id;
  for(const [j,s] of flat.entries()){
    if(!s.trim())continue;
    const row=j+2,p=parse(s);
    result.rows++;
    if(p.length!==4){errors.push(`第 ${row} 行应有 4 列。`);continue}
    const [a,b,c,f]=p;
    if(!/^[1-7]$/.test(a)||!piers.includes(b)||!/^[1-4]$/.test(c)||!/^P\d$/.test(f)){
      errors.push(`第 ${row} 行的字段无效。请核对班次 1–7、东渡或西渡、船次 1–4 及货号 P0–P9。`);continue
    }
    if(id===undefined)id=+a-1;
    if(id!==+a-1){errors.push(`第 ${row} 行属于另一个班次，请每次只导入一班。`);continue}
    const k=piers.indexOf(b)*4+Number(c)-1,prev=slots.get(k);
    if(!prev){slots.set(k,{row,f});continue}
    const prefix=`第 ${prev.row} 行与第 ${row} 行的${b}第 ${c} 船`;
    if(prev.f===f)warnings.push(prefix+'重复，已合并为一条。');
    else errors.push(prefix+'货号冲突，请确认后只保留正确的一条。');
  }
  result.unique=slots.size;
  if(!slots.size)return single('没有可用的船次。');
  let code='';
  for(let j=0;j<8;j++){
    if(!slots.has(j))errors.push(`缺少${piers[j>>2]}第 ${1+j%4} 船。`);
    else code+=slots.get(j).f[1];
  }
  if(slots.size===8&&!validSchedule(id,code)){
    const bag=(s,d)=>[...s.slice(4*d,4*d+4)].sort().join('');
    for(const d of [0,1])if(bag(code,d)!==bag(routes[id],d)){
      errors.push(`${piers[d]}货物与第 ${id+1} 班不一致。允许重排，须保留 ${[...bag(routes[id],d)].map(i=>'P'+i).join('、')}。`);
    }
  }
  return errors.length?result:{...result,id,code,valid:true};
};
export function adjacent(code,i){
  if(!Number.isInteger(i)||i<0||i>6||i%4===3||!(/^\d{8}$/).test(code))throw Error('只能交换同一码头的相邻船次。');
  return code.slice(0,i)+code[i+1]+code[i]+code.slice(i+2);
}
// Each extraction crosses the preceding unmatched elements, charging one
// swap per crossing. Equal cargo is matched in arrival order.
export function swaps(input,goal){
  let code=input;
  const plan=[];
  for(let i=0;i<8;i++){
    let j=code.indexOf(goal[i],i);
    if(j<0||(j>>2)!==(i>>2))throw Error('两份排班的货物不一致。');
    while(j>i){
      j--;
      code=adjacent(code,j);
      plan.push(j);
    }
  }
  if(code!==goal)throw Error('排班数据不完整。');
  return plan;
}
export function alternatives(rows,code,request=0){
  const candidates=[];
  for(const r of rows)if(!r[3]&&r[4]!==null&&(!request||r[4]===request)){
    candidates.push({row:r,change:swaps(code,r[0])});
  }
  // Tie break with the route ID, never the size of its state graph.
  return candidates.sort((a,b)=>a.change.length-b.change.length||(a.row[0]===b.row[0]?0:a.row[0]<b.row[0]?-1:1));
}
export const evidence=g=>[g.states.length,g.edges.reduce((n,es)=>n+es.length,0),g.dead,Number.isFinite(g.opt)?g.opt:null];
export function live(id,row){
  const g=fairGraph(id,7,true,row[0]);
  if(evidence(g).some((v,i)=>v!==row[i+1]))throw Error('预计算结果与游戏规则不符，请重新载入本页。');
  return g;
}
function firstTrap(g){
  // Breadth-first by number of actions, including free shipments.
  const mark=new Int32Array(g.states.length).fill(-1),queue=[0],via=[];
  mark[0]=0;
  for(const i of queue){
    if(!Number.isFinite(g.dist[i])){
      const path=[];
      for(let k=i;k;k=mark[k])path.push(via[k]);
      return path.reverse();
    }
    for(const edge of g.edges[i]){
      if(mark[edge.j]!==-1)continue;
      mark[edge.j]=i;via[edge.j]=edge;queue.push(edge.j);
    }
  }
  return null;
}
function label(s,a){
  const [k,i]=a,b=s.board[i];
  if(k==='deliver')return '交付第 '+(s.sent+1)+' 单';
  if(k==='ship')return piers[i]+'第 '+(s.pier[i]+1)+' 船靠岸';
  if(k==='split')return '拆回'+products[b];
  return '合成'+products[b+1];
}
export function witness(g,mode='win',prefix=[]){
  const lose=mode==='trap';
  const seq=lose?firstTrap(g):null;
  if(lose&&!seq||!lose&&!Number.isFinite(g.opt))return null;
  let s=g.states[0];
  const items=[];
  const snap=(text,price,command=null)=>{
    const i=g.keys.get(keyOf(s));
    if(i===undefined||manifest(s).total.some(x=>x!==14))throw Error('状态与货物清单不一致。');
    items.push({text,price,s,command,can:Number.isFinite(g.dist[i]),left:Number.isFinite(g.dist[i])?g.dist[i]:null});
  };
  snap('初始工作台',0);
  if(prefix.length){
    if(lose||prefix.length>64)return null;
    for(const {command,s:old} of prefix){
      const next=craft(s,command);
      // Same command AND exact slot inventory through the matched prefix.
      if(!next||next.spent!==old.spent||next.sent!==old.sent||
         next.pier.some((p,i)=>p!==old.pier[i])||
         next.board.some((n,i)=>n!==old.board[i]))return null;
      const text=label(s,command),cost=next.spent-s.spent;
      s=next;snap(text,cost,command);
    }
  }
  const matched=items.at(-1);
  if(!lose&&!matched.can)return null;
  const targetCost=s.spent+matched.left;
  while(lose?items.length<=seq.length:!done(s)){
    const edge=lose?seq[items.length-1]:nextWork(s,g);
    if(!edge||items.length>g.states.length)throw Error('无法还原操作。');
    const text=label(s,edge.a);
    s=craft(s,edge.a);
    if(!s||lose&&keyOf(s)!==keyOf(g.states[edge.j]))throw Error('操作重放不一致。');
    snap(text,edge.cost,edge.a);
  }
  const last=items.at(-1);
  if(lose?last.can:!done(s)||s.spent!==targetCost)throw Error('未达到预期结果。');
  return items;
}
export function routeReport(shift,code,items){
  return [['班次','货单','序号','操作','本次计步','已用步数','已交单数','西渡接货','东渡接货','最少余步','可完成','工作台'],
    ...items.map(({s,text,price,can,left},i)=>[shift,'LF-'+code,i,text,price,s.spent,s.sent,...s.pier,left??'',can?'是':'否',s.board.map(n=>products[n]).join(' / ')])];
}
export function preview(id,code,mode='win'){
  const g=fairGraph(id,7,true,code);
  return witness(g,mode);
}
