import {packs,orders,fairGraph,nextWork,craft,keyOf,done} from '../../lib/festival.js';
import {readCases,input,predict,calculate,pending,verifyMove} from './predict.js';
const $=id=>document.getElementById(id);
const set=(id,text)=>$(id).textContent=text;
const el=(tag,text='',className='')=>{
 const e=document.createElement(tag);e.textContent=text;if(className)e.className=className;return e;
};
const fmt=n=>n.toLocaleString('en-US'), ratio=(x,d)=>d?(100*x/d).toFixed(1)+'%':'—',score=n=>(n/1e4).toFixed(4);
const names=['空','灯纸','方灯','锦鲤灯','楼阁灯','扇贝','海螺','风铃','星盘'];
const pair=x=>names[x]+' × 2 → '+names[x+1];
const lane=['西港','东港'];
let cases,report,networks,main,caseIndex=0,current,part='all';
const examples=[
 [2170,'01　／　来船 A','下一单需要一盏锦鲤灯。东港先送扇贝，最后才送灯纸。注意免费接货的机会。'],
 [2449,'02　／　来船 B','同一张工作台，同一笔订单。把东港的第一艘和最后一艘对调。再猜一次。'],
 [5708,'03　／　分数极低','台上有两枚海螺。下一船的灯纸，能不能帮你省下一步？'],
 [909,'04　／　货已到齐','只剩最后一单。把两枚海螺合成风铃，再把两枚风铃合成星盘。'],
 [9363,'05　／　两步之差','这次合走的是第二单所需的两枚风铃。还可以用拆分补救。'],
 [8988,'06　／　最后一船','第三单要楼阁灯和星盘。两盏方灯一合，空格够不够接货？']
];
const guide=[
 '先合锦鲤灯腾出一格，工作台还差一格才能接货。图中这条走法提前合掉灯纸，最后一船灯纸就不能免费接了。先交单能留下灯纸，省下这一步。',
 '灯纸先到。合走锦鲤灯后，工作台上原有的灯纸还在，第一船免费。可以做出一盏新的锦鲤灯交单，最少消耗没有变。',
 '灯纸还在船上。先合锦鲤灯的示例路径为了腾位置，又把两枚海螺合成了风铃。再接海螺时少了一次免费机会。模型没能识别这一步。',
 '船已到齐。合成风铃、合成星盘、交单就是最短走法。模型给了很高的风险分数，仍然猜错。',
 '要交第二单就得再拆开星盘，刚才的合成与拆分各要一步。模型判断不用多花，所幸分数落入复核区间。',
 '先合方灯，再合锦鲤灯，仍能给最后一船留出两格。模型误报，精确搜索把它纠正了。'
];
let audio=null;
function ring(kind){
 if($('sound').getAttribute('aria-pressed')!=='true'||!audio)return;
 if(audio.state==='suspended')audio.resume().catch(()=>{});
 const notes=kind==='right'?[523.25,659.25,783.99]:kind==='start'?[659.25]:[523.25,392];
 const now=audio.currentTime;
 notes.forEach((hz,i)=>{
  const wave=audio.createOscillator(),gain=audio.createGain(),t=now+i*.10;
  wave.type='sine';wave.frequency.value=hz;
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.045,t+.015);
  gain.gain.exponentialRampToValueAtTime(.0002,t+.36);
  wave.connect(gain).connect(audio.destination);wave.start(t);wave.stop(t+.38);
 });
}
const grab=async(path,type='json')=>{
 const resp=await fetch(path);if(!resp.ok)throw Error('data');return resp[type]();
};
function drawBoard(r){
 let n=2;
 const bench=r.board.map(x=>{
  const f=x===r.x&&n-- > 0;
  const cell=el('div',x?'':'空','piece'+(f?' focus':x?'':' empty'));
  cell.setAttribute('role','img');cell.setAttribute('aria-label',names[x]+(f?'，已选中':''));
  if(x){
   const art=el('i');art.style.setProperty('--x',((x-1)%3)*50+'%');art.style.setProperty('--y',Math.floor((x-1)/3)*50+'%');
   cell.append(art,el('b',names[x]));
  }
  return cell;
 });
 $('bench').replaceChildren(...bench);
 set('orderNo',r.sent===1?'第二单 · 还有两单':'第三单 · 最后一单');
 set('target',orders[r.sent].map(x=>names[x]).join(' + '));
 set('pair',pair(r.x));
 $('cargo').replaceChildren(...pending(r).map((code,l)=>{
  const row=el('div','','port'),stack=el('div',code?'':'全部到港');
  for(let i=0;i<code.length;i++){
   const [a,b]=packs[+code[i]];
   if(i)stack.append(el('i','→'));
   stack.append(el('b',a===b?names[a]+' × 2':names[a]+' + '+names[b]));
  }
  row.append(el('span',lane[l]),stack);return row;
 }));
}
function showCase(i,{pick=null,label='',tip=''}={}){
 const custom=pick!==null;
 caseIndex=(i+examples.length)%examples.length;
 const [idx,name,note]=examples[caseIndex];
 current=custom?pick:cases[idx];
 set('category',custom?label:name);
 set('clue',custom?tip:note);
 set('number','航线 '+(current.id+1)+'　·　样本 '+fmt(current.index+1));
 set('question','合成'+names[current.x+1]+'会多花步数吗？');
 set('swap',custom?'回到第一题　→':caseIndex===0?'换一下来船顺序　→':caseIndex===1?'看模型漏掉的局面　→':caseIndex===examples.length-1?'再猜第一题　→':'再猜一题　→');
 $('swap').onclick=()=>showCase(custom?0:caseIndex+1);
 $('ask').hidden=false;$('answer').hidden=true;$('proof').hidden=true;$('inference').open=false;
 drawBoard(current);
}
function describe(s,a){
 if(a[0]==='ship')return '接'+lane[a[1]];
 if(a[0]==='deliver')return '交第'+['一','二','三'][s.sent]+'单';
 if(a[0]==='pair')return '合'+names[s.board[a[1]]+1];
 return '拆'+names[s.board[a[1]]];
}
function trace(r,g,commit){
 let s={...r,spent:0,wind:0,merged:0,split:0},first=true;
 const list=el('ol');
 while(!done(s)){
  const a=first&&commit?['pair',s.board.indexOf(r.x),s.board.lastIndexOf(r.x)]:nextWork(s,g)?.a;
  if(!a||list.children.length>80)throw Error('trace');
  const q=craft(s,a);if(!q)throw Error('invalid');
  const li=el('li',describe(s,a),s.spent===q.spent?'free':'');
  li.append(el('b',String(q.spent)));list.append(li);s=q;first=false;
 }
 if(s.spent!==r.d+(commit?r.extra:0))throw Error('incorrect replay');
 const row=el('div','','route'),title=el('div',commit?'先合'+names[r.x+1]:'不限定第一步');
 title.append(el('b',s.spent+' 步'));row.append(title,list);return row;
}
function choose(answer,{focus=true}={}){
 const r=current,correct=r.extra>0;
 const vector=input(r,packs);
 const value=predict(networks.full,vector);
 const p=main.params.full;
 const result=value>=p.cut,redirect=Math.abs(value-p.cut)<=p.margin;
 const g=fairGraph(r.id,7,true,r.schedule),{before,after}=verifyMove(r,g,keyOf);
 if(value!==r.score||predict(networks.partial,vector)!==r.partial)throw Error('model');
 const verdict=correct?'多花 '+r.extra+' 步':'不用多花';
 const left=answer===null?'精确搜索结果':answer===correct?'你猜对了':'换条路径看看';
 set('decision',left+'　·　'+verdict);
 const cell=(title,text)=>{const t=el('div',title);t.append(el('b',text));return t};
 $('split').replaceChildren(cell('模型单独判断',result?'会多花':'不用多花'),cell('最少消耗',before+' → '+after+' 步'));
 const state=result===correct?'模型判断正确。':correct?'模型漏报了。':'模型误报了。';
 const why=redirect?(result===correct?'复核没有改变答案。':'精确复核纠正了这次判断。'):(result===correct?'这次不需要复核。':'这次分数在复核区间外，错误被保留了。');
 set('reason',state+why+(r.rule?'第'+(r.sent+1)+'单会缺'+names[r.x]+'。':'这次没有耗尽待交订单的材料。'));
 set('proofHead',correct?'相差 '+r.extra+' 步，差在哪里？':'两条走法，步数相同');
 set('proofFlag','模型得分 '+score(value)+(redirect?' · 转交搜索':' · 在复核区间外'));
 const free=trace(r,g,false),forced=trace(r,g,true);
 const index=examples.findIndex(([k])=>k===r.index);
 set('why',index>=0?guide[index]:'不限定第一步，最优示例有 '+free.querySelectorAll('.free').length+' 次免费接货。先合'+names[r.x+1]+'的最优示例有 '+forced.querySelectorAll('.free').length+' 次。对照下方路径检查合成、拆分和接货。');
 $('paths').replaceChildren(free,forced);
 if(answer!==null)ring(answer===correct?'right':'show');
 $('features').replaceChildren(...[
  '用原实验的完整模型重新推理。得分 '+score(value)+'，阈值 '+score(p.cut)+'。分数达到阈值就提示。原复核区间为 '+score(Math.max(0,p.cut-p.margin))+' 至 '+score(p.cut+p.margin)+'。下方滑杆只影响对照实验。',
  '只看工作台的模型得分 '+score(r.partial)+'，阈值 '+score(main.params.partial.cut)+'。航线 '+(r.id+1)+'，船期 '+r.schedule+'。西港和东港分别已接 '+r.pier.join('、')+' 艘。',
  '交单阶段、合成等级和两类物品数量　'+vector.slice(0,12).join(' '),
  '剩余船货按对称关系排序　'+vector.slice(12,28).join(' ')+'　／　'+vector.slice(28).join(' '),
  '只把上面 44 个数字传给模型。标签由原游戏规则重新搜索得出。所有样本使用固定七格，空格和交换摆放不改变可选操作。'
 ].map(t=>el('p',t)));
 $('ask').hidden=true;$('answer').hidden=false;$('proof').hidden=false;
 if(focus)$('decision').focus({preventScroll:true});
}
function table(head,entries){
 const frame=el('div','','scroll');frame.tabIndex=0;
 const tab=el('table');frame.append(tab);
 const labels=tab.createTHead().insertRow();
 head.forEach(h=>{const t=el('th',h);t.scope='col';labels.append(t)});
 const body=tab.createTBody();
 for(const row of entries){
  const line=body.insertRow();
  for(let j=0;j<row.length;j++){const c=el(j?'td':'th',String(row[j]));if(!j)c.scope='row';line.append(c)}
 }
 return frame;
}
function graph(metrics){
 const max=Math.max(...metrics.map(d=>d[1].cost100),1);
 const make=(label,v,active)=>{
  const row=el('div','','barRow'+(active?' on':''));
  const bar=el('div','','bar');
  for(const c of [v.fp,3*v.fn]){const x=el('i');x.style.width=c/v.n*10000/max+'%';bar.append(x)}
  row.append(el('span',label),bar,el('b',v.cost100.toFixed(2)));return row;
 };
 $('bars').replaceChildren(...metrics.map(([name,v],i)=>make(name,v,i===4)));
 $('grid').replaceChildren(table(['策略','正确提示','误报','漏报','正确放行','查准率','召回率','搜索复核'],metrics.map(([name,m])=>[name,...[m.tp,m.fp,m.fn,m.tn].map(fmt),ratio(m.tp,m.tp+m.fp),ratio(m.tp,m.tp+m.fn),fmt(m.routed)])));
}
let matches=[],at=0,variant;
const outcome={fn:'漏报',fp:'误报',rescue:'复核纠正',all:'全部样本'};
function filter(){
 const {pool,field,cut,margin}=variant,type=$('outcome').value;
 matches=pool.filter(r=>{
  const wrong=(r[field]>=cut)!==(r.extra>0);
  const routed=Math.abs(r[field]-cut)<=margin;
  if(type==='all')return true;
  if(type==='rescue')return wrong&&routed;
  return wrong&&!routed&&((type==='fn')===(r.extra>0));
 });
 at=0;
 set('total',outcome[type]+'　'+fmt(matches.length)+' 例');
 set('explain',matches.length?'按测试文件顺序浏览。点击后会在七格工作台上复算。':'当前筛选没有这类样本，可以换一个条件。');
 $('sample').disabled=!matches.length;
}
function adjust(){
 const pool=part==='all'?cases:cases.filter(c=>c.id===+part);
 const net=$('net').value,field=net==='full'?'score':'partial',params=main.params[net],cut=params.cut;
 const desired=+$('rate').value;
 const margin=params.bandBy5[desired/5];
 variant={pool,field,cut,margin};
 const stat=(id,t=0,w=-1)=>calculate(pool,id,t,w);
 const baseline=stat('never'),alone=stat(field,cut),hybrid=stat(field,cut,margin);
 const grade=part==='all'?'全部样本':'航线 '+(+part+1);
 set('desired',desired+'%');
 set('band','阈值 '+score(cut)+'。'+(margin<0?'此时全部由模型判断。':'将得分在 '+score(Math.max(0,cut-margin))+' 到 '+score(Math.min(10000,cut+margin))+' 之间的局面交给搜索。')+'实际比例受分布和同分样本影响。');
 set('share',ratio(hybrid.routed,pool.length));set('share2',fmt(hybrid.routed)+' / '+fmt(pool.length)+' 例');
 set('miss',fmt(hybrid.fn));set('miss2','只用模型 '+fmt(alone.fn)+' 例');
 set('false',fmt(hybrid.fp));set('false2','只用模型 '+fmt(alone.fp)+' 例');
 set('cost',hybrid.cost100.toFixed(2));set('cost2','只用模型 '+alone.cost100.toFixed(2));
 graph([['从不提示',baseline],['始终提示',stat('always')],['耗尽订单材料',stat('order')],['只用所选模型',alone],['模型与复核',hybrid],['全部精确搜索',stat('oracle')]]);
 const diff=hybrid.cost100-baseline.cost100;
 const text=diff===0?'与从不提示相同':(diff>0?'比从不提示多 ':'比从不提示少 ')+Math.abs(diff).toFixed(2);
 set('takeaway',grade+'中，确实多花步数的局面占 '+ratio(hybrid.fn+hybrid.tp,pool.length)+'。当前方案每百例加权失误'+text+'。精确搜索提供标签，所以它和标签始终一致。');
 filter();
}
function change(k){
 part=k;
 for(const t of document.querySelectorAll('[data-part]'))t.setAttribute('aria-pressed',String(t.dataset.part===k));
 adjust();
}
function viewExample(){
 if(!matches.length)return;
 const pick=matches[at++%matches.length],{field,cut,margin}=variant;
 const name=field==='score'?'完整模型':'工作台模型';
 const check=Math.abs(pick[field]-cut)<=margin;
 const tip=name+'得分 '+score(pick[field])+'，阈值 '+score(cut)+'，'+(check?'交给搜索复核。':'直接采用模型判断。')+'下方展示原实验以便比较。';
 showCase(0,{pick,label:'检索　／　'+outcome[$('outcome').value],tip});
 choose(null,{focus:false});
 const game=$('bench').closest('.game');
 game.scrollIntoView({block:'start'});$('decision').focus({preventScroll:true});
}
function bind(){
 $('sound').onclick=()=>{
  try{
   const on=$('sound').getAttribute('aria-pressed')!=='true';
   if(on)audio??=new AudioContext();
   $('sound').setAttribute('aria-pressed',String(on));
   set('sound',on?'有声':'静音');if(on)ring('start');
  }catch{$('sound').disabled=true;set('sound','无声')}
 };
 for(const [k,v]of [['yes',true],['no',false],['skip',null]])$(k).onclick=()=>choose(v);
 $('prev').onclick=()=>showCase(caseIndex-1);$('next').onclick=()=>showCase(caseIndex+1);
 for(const t of document.querySelectorAll('[data-part]'))t.onclick=()=>change(t.dataset.part);
 $('net').onchange=adjust;$('rate').oninput=adjust;$('outcome').onchange=filter;
 $('sample').onclick=viewExample;
 $('restore').onclick=()=>{$('rate').value=20;$('net').value='full';$('outcome').value='fn';change('all')};
}
async function start(){
 const [csv,metrics,models]=await Promise.all([grab('merge-cases.csv','text'),grab('merge-report.json'),grab('merge-model.json')]);
 cases=readCases(csv);report=metrics;networks=models;main=report.runs[0];
 if(cases.length!==report.sets.test.n||report.protocol!==1)throw Error('dataset');
 $('seeds').replaceChildren(table(['种子','仅工作台 AP','完整模型 AP','只用模型失误 / 百例','加复核失误 / 百例'],report.runs.map(r=>[r.seed,r.test.partial.ap.toFixed(3),r.test.full.ap.toFixed(3),r.test.full.solo.cost100.toFixed(2),r.test.full.defer.cost100.toFixed(2)])),el('p','AP 为按分数排序的平均精度。主结果固定使用种子 28。每组均独立在验证集选择阈值和复核区间。'));
 bind();
 const token=new URLSearchParams(location.search).get('sample');
 const ix=/^[1-9]\d{0,4}$/.test(token||'')?Number(token)-1:-1;
 if(ix>=0&&ix<cases.length){
   const pick=cases[ix],lead=document.querySelector('#try .intro p:last-child');
   const back=el('a','返回精度对照 ↗');
   back.href='../relay/#inspect-'+(ix+1);
   lead.replaceChildren('看一眼工作台和下一艘船，猜一猜这次合成会不会增加步数。　',back);
   showCase(0,{pick,label:'精度对照　／　样本 '+String(ix+1).padStart(5,'0'),tip:'先自己判断，再对照两条最短路线。'});
 }else showCase(0);
 change('all');
 $('loading').hidden=true;$('ready').hidden=false;$('results').hidden=false;
 if(['#lab','#method'].includes(location.hash))$(location.hash.slice(1)).scrollIntoView();
}
start().catch(()=>{set('loading','实验数据未能完整加载。请刷新，或从页末下载样本、权重和源码。');$('loading').hidden=false});
