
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
const sections=Array.from(document.querySelectorAll('section'));
const tabs=Array.from(document.querySelectorAll('.contents a'));
function current(){
  const index=Math.max(0,sections.filter(e=>e.getBoundingClientRect().top<innerHeight*.33).length-1);
  tabs.forEach((a,i)=>a.classList.toggle('active',index===i));
}
window.addEventListener('scroll',current,{passive:true});current();
