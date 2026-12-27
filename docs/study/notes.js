
import {compile,label,bitCount} from '../lib/sea.js';
import {LEVELS} from '../lib/charts.js';
import {FIRST} from '../lib/first.js';
import {stream,simulate} from '../lib/pilot.js';
import {still} from '../lib/board.js';
const $=s=>document.querySelector(s);
const frames=[FIRST[11],LEVELS[11]].map(item=>{
  const L=compile(item.spec);
  const {states}=simulate(L,0,stream(20261344,12,0),true);
  return {L,states};
});
let pos=1,timer;
function show(){
  for(let j=0;j<2;j++){
    const {L,states}=frames[j],k=Math.min(pos,states.length-1),s=states[k];
    still($(j?'#right':'#left'),L,s,{path:states.slice(0,k+1).map(x=>x.at),highlight:s.at});
    $(j?'#b-note':'#a-note').textContent=label(s.at)+'　灯 '+bitCount(s.lit)+'/5　潮能 '+s.energy+'/2'+(k<pos?' · 已抵港':'');
  }
  $('#step').value=pos;
  $('#frame').textContent=pos+' / 15';
  $('#toggle').textContent=timer?'暂停':pos===15?'重播':'播放';
}
function pause(){clearInterval(timer);timer=null}
$('#toggle').onclick=()=>{
  if(timer)pause();
  else{
    if(pos===15)pos=0;
    timer=setInterval(()=>{if(++pos===15)pause();show()},800);
  }
  show();
};
$('#step').oninput=e=>{pause();pos=+e.currentTarget.value;show()};
window.addEventListener('resize',show);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();show()});
show();
const sources=["https://www.statsmodels.org/stable/generated/statsmodels.stats.proportion.confint_proportions_2indep.html","https://research.google/blog/leveraging-machine-learning-for-game-development/","https://www.microsoft.com/en-us/research/publication/diagnosing-sample-ratio-mismatch-in-online-controlled-experiments-a-taxonomy-and-rules-of-thumb-for-practitioners/","https://learn.microsoft.com/en-us/gaming/playfab/live-service-management/game-configuration/experiments/analyze-experiments","https://scikit-learn.org/stable/modules/calibration.html"],labels=['statsmodels · 两独立比例的区间方法','Google Research · 自动化游戏测试与平衡','Microsoft Research · 诊断样本比例异常','Microsoft PlayFab · 检查分流和实验结果','scikit-learn · 概率校准'];
sources.forEach((url,j)=>{
  const li=document.createElement('li'),a=document.createElement('a');a.href=url;a.textContent=labels[j];a.rel='noreferrer';li.append(a);$('#sources').append(li);
});
const tabs=Array.from(document.querySelectorAll('.contents a'));
const sections=tabs.map(a=>document.getElementById(a.hash.slice(1)));
function current(event){
  const index=Math.max(0,sections.filter(e=>e.getBoundingClientRect().top<Math.max(125,innerHeight*.26)).length-1);
  const changed=tabs[index]&&!tabs[index].classList.contains('active');
  if(!changed&&event?.type!=='resize')return;
  tabs.forEach((a,i)=>{a.classList.toggle('active',index===i);if(index===i)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
  if(tabs[index].parentElement.scrollWidth>tabs[index].parentElement.clientWidth){
    const nav=tabs[index].parentElement;
    const a=tabs[index],bounds=nav.getBoundingClientRect(),r=a.getBoundingClientRect();
    if(r.left<bounds.left||r.right>bounds.right)nav.scrollLeft+=r.left-bounds.left-(nav.clientWidth-r.width)/2;
  }
}
window.addEventListener('scroll',current,{passive:true});window.addEventListener('resize',current);current();document.fonts.ready.then(()=>current({type:'resize'}));


import {craft,replayFair,routes,fairGraph} from '../lib/festival.js';
const fork=replayFair(1,[["pair",0,1],["pair",5,6],["deliver"],["ship",0],["pair",0,1],["ship",0],["ship",0],["pair",0,4],["pair",2,4],["ship",1],["ship",1],["pair",2,6],["pair",4,6],["ship",0],["pair",0,4]]);
const rescued=craft(fork,['split',6]);
const tileNames=['空位','灯纸','方灯','锦鲤灯','楼阁灯','扇贝','海螺','风铃','星盘'];
let fixed=false;
function illustrate(){
  const bench=fixed?rescued:fork;
  $('#forkText').textContent=fixed?'拆回两盏锦鲤灯，交一盏与一只风铃，手里还留一盏。两个空格正好够下一艘船靠岸。':'风铃已经有了。锦鲤灯却被合成了楼阁灯。船上还有货，可台面只剩一个空位。';
  $('#forkToggle').textContent=fixed?'还原这一步':'拆开楼阁灯';
  const pieces=bench.board.map((n,i)=>`<div class="${(i===6||i===0&&fixed)?'hot':''}">${n?`<i style="--x:${(n-1)%3*50}%;--y:${Math.floor((n-1)/3)*50}%"></i>`:''}${tileNames[n]}</div>`);
  $('#forkBoard').innerHTML='<div class="dock">西渡<br>已清空</div>'+pieces[0]+'<div class="dock">东渡<br>余两批</div>'+pieces.slice(1).join('');
}
$('#forkToggle').addEventListener('click',()=>{fixed=!fixed;illustrate()});illustrate();
const reports=new Map();
function recount(){
  const count=+$('#bench').value,allow=$('#split').checked,k=count+'/'+allow;
  if(!reports.has(k)){
    const data=routes.map((_,id)=>{const g=fairGraph(id,count,allow);return {n:g.states.length,dead:g.dead,opt:g.opt}});
    const n=data.reduce((s,x)=>s+x.n,0),stuck=data.reduce((s,x)=>s+x.dead,0),cost=data.map(x=>x.opt);
    reports.set(k,{n,stuck,min:Math.min(...cost),max:Math.max(...cost)});
  }
  const {n,stuck,min,max}=reports.get(k);
  $('#fairStates').textContent=n.toLocaleString('en-US');$('#fairDead').textContent=stuck.toLocaleString('en-US');$('#fairDead').className=stuck?'obstructed':'';
  $('#fairRange').textContent=min+'–'+max;
  $('#fairFinding').textContent=count===6?'六个空位仍显局促。即使可以拆分，部分中间局面依然无法完成。两组能走出的局面不同，不能只按绝对数量比较。':count===7?(allow?'七格加拆分已覆盖全部可达局面。撤回可以保留给想挑战更少步数的人。':'去掉拆分就有 20 个局面无法继续交齐三单。重试时需要回到操作历史里的更早一步。'):'增加格数也能保证七班都可完成，但要给船只的操作入口另找位置。';
}
for(const el of [$('#bench'),$('#split')])el.addEventListener('change',recount);recount();



import {renderCheck} from './render.js';
import {download} from '../lib/records.js';
let measuring=false,cancel=false,session;
const trigger=$('#perfStart'),dl=$('#perfExport'),feedback=$('#perfMessage');
trigger.addEventListener('click',async()=>{
  if(measuring){cancel=true;trigger.disabled=true;return}
  cancel=false;measuring=true;trigger.textContent='停止测试';dl.hidden=true;
  feedback.textContent='正在预热，请保持页面可见…';
  try{
    const result=await renderCheck({progress:(k,n)=>{feedback.textContent=`正在比较第 ${k} / ${n} 组画面，请保持页面可见…`},aborted:()=>cancel||document.hidden});
    const [left,right]=result.summary,format=(a,b)=>a.toFixed(1)+' → '+b.toFixed(1)+' ms';
    $('#perfLabel').textContent='本机复测　/　Canvas 2D';
    $('#perf50').textContent=format(left.all.p50,right.all.p50);
    $('#perf95').textContent=format(left.all.p95,right.all.p95);
    $('#perfFirst').textContent=format(left.cold.p50,right.cold.p50);
    const v=result.tally;
    feedback.textContent=`两组各 ${left.all.n} 帧。对比 ${v.verified} 组末帧的 ${v.pixels.toLocaleString('en-US')} 个像素，${v.mismatch?'发现 '+v.mismatch.toLocaleString('en-US')+' 个像素存在差异，最大通道差 '+v.maxDelta:'未发现差异'}。${left.all.p50===right.all.p50?'两种画法的中位数相同。':left.all.p50>right.all.p50?'此次缓存的中位耗时较低。':'此次直接绘制的中位耗时较低。'}`;
    session=result;dl.hidden=false;
  }catch(e){feedback.textContent=e.message+' 上方数值保持不变。'}
  finally{trigger.disabled=false;trigger.textContent='在本机复测';measuring=false}
});
dl.addEventListener('click',()=>{if(session)download('LW-R1.json',session)});


import {coachReplay} from '../lib/coach.js';
// The first schedule has equal action counts. Index the timeline by action,
// not paid move, because matching cargo may make an unload free.
const coachGraph=fairGraph(0);
const paths=[coachReplay(0,coachGraph,true),coachReplay(0,coachGraph)];
const scrub=$('#coachStep');
function showCoach(i){
  const last=paths[0].length-1;
  const k=Math.min(Math.max(i,0),last);
  scrub.max=last;scrub.value=k;
  $('#coachCount').textContent=`${k} / ${last}`;
  $('#coachPrev').disabled=k===0;$('#coachNext').disabled=k===last;
  $('#coachRows').innerHTML=paths.map((trail,n)=>{
    const {s,a,piece,hit,warnings,before}=trail[k];
    const [op,j]=a||[];
    const action=op==='deliver'?'交付第 '+s.sent+' 单':op==='pair'?`合成${tileNames[piece+1]}`:op==='ship'?(j?'东渡':'西渡')+'接货'+(s.spent===before.spent?' · 顺风':''):op==='split'?'拆分'+tileNames[piece]:'工作台开张';
    const board=s.board.map((x,j)=>`<div class="${before&&before.board[j]!==x?'changed':''}">${x?`<i style="--x:${(x-1)%3*50}%;--y:${Math.floor((x-1)/3)*50}%"></i>`:'<i></i>'}${tileNames[x]}</div>`).join('');
    const alerts=hit?`第 ${hit.order} 单还需要${tileNames[hit.piece]}`:s.sent===3?'三单已交齐':'待交第 '+(s.sent+1)+' 单';
    return `<div class="guideLine"><div class="guideLabel"><b>${n?'新':'旧'}提示 · ${action}</b><span class="${hit?'caution':''}">${alerts}</span></div>
      <div class="guideBench">${board}</div>
      <div class="guideLabel"><span>已用 ${s.spent} 步　已交 ${s.sent} / 3 单</span><b>累计提醒 ${warnings} 次</b></div></div>`
  }).join('');
}
scrub.oninput=()=>showCoach(+scrub.value);
$('#coachPrev').onclick=()=>showCoach(+scrub.value-1);
$('#coachNext').onclick=()=>showCoach(+scrub.value+1);
$('#coachFork').onclick=()=>showCoach(14);
showCoach(14);
