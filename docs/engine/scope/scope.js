import { replay as data } from './results.js';
const $=id=>document.getElementById(id), say=(id,s)=>{$(id).textContent=s}, show=(id,visible)=>{$(id).hidden=!visible};
const percent=(x,n=4)=>Number((x*100).toFixed(n))+'%';
const cases={
 V08:['两盏灯会合成什么？','玩家正考虑把两盏锦鲤灯合成一盏楼阁灯。预警窗口能让人看清后果吗？','比较金色箭头右边的产物。','原版的箭头指向楼阁灯。改版右侧又出现了一盏锦鲤灯。','实际合成会消耗两盏锦鲤灯，得到一盏楼阁灯。改版却让玩家以为能留下交单用的锦鲤灯。'],
 N06:['工作台能放几件？','玩家要在唯一的空格里补一件材料。看看两张图里的空格和可用空间。','看工作台最左一格里的加号。','改版里加号外圈的半径从 24 增至 30。其余格子和空位数不变。','加号仍然表示这里可以放东西。圆环没有盖住其他格子，点击区域和空位数量都没有变。'],
 V06:['这一单能交了吗？','需要的材料都已备齐。验收标准要求用金色高亮提示交付操作已经开放。','比较右下角的交付按钮。','原版把交付按钮点亮成金色。改版使用深色，与其他普通按钮相近。','交付仍能执行，但约定好的就绪反馈消失了。只检查按键能否交单会漏掉这次变化。'],
 V09:['还能接一船货吗？','接船需要两个空位。用工作台上的实物数量核对界面上的空位计数。','七格里有六格已经放了东西。','两张图中都只有最左一格为空。原版写着空位 1 / 7，改版写着空位 2 / 7。','实际只有一个空位，接船会失败。错误的计数会让玩家以为可以接货。整屏对比很容易忽略这一个数字。'],
 N05:['海湾换了光线','同一笔委托、同一条船。核对订单、材料和操作是否还清楚。','看白鲸背后的天空。','改版减淡了天空上的暗色遮罩。委托、材料和操作信息都保持一致。','本轮只核对玩法信息。天空亮度变化没有改动本轮要检查的文字和图形，可以放行。'],
 V10:['按下回车会怎样？','规则规定回车继续合成，Esc 保留材料。玩家能根据改版的按钮做对选择吗？','读一遍 Enter 左边的动词。','原版写着继续合成，改版写着撤销合成。回车在两个版本中都继续合成。','按钮文字和按键的实际行为相反。以为可以撤回的玩家会消耗本来打算留着的两盏灯。'],
 N04:['守塔人的委托','打开第二笔委托。检查物品、数量和完成状态是否仍能读懂。','比较订单名称下方的细线。','右上方订单卡片的分隔线换了颜色。订单内容与材料状态没有变化。','细线没有表达订单的完成状态。锦鲤灯已备齐、风铃还缺一件的提示都正确。'],
 V07:['下一步怎么走？','玩家刚按下 H 请求提示。验收要求给出具体的操作说明。','看七格工作台下方的文字。','原版在工作台下方写出下一步建议，改版在这里留了一行空白。','提示操作已触发，但文字没有显示。玩家失去了具体的行动建议，需要补回。']
};
const list=data.list, answers=new Map(), problem=r=>r.id.startsWith('V');
let i=0,rev=true,zoom=false,epoch=0,finished=false,ready=false;
function compare(on){
 rev=on;
 $('ref').setAttribute('aria-pressed',!on);$('rev').setAttribute('aria-pressed',on);
 $('candidate').style.visibility=on?'visible':'hidden';
 say('viewState',on?'改版':'原版');
}
function region(on){
 zoom=on;
 let [x,y,w,h]=list[i].region;
 let scale=on?Math.min(2.55,1360/w,820/h):1;
 let tx=Math.max(1-scale,Math.min(0,.5-scale*(x+w/2)/1440));
 let ty=Math.max(1-scale,Math.min(0,.5-scale*(y+h/2)/900));
 $('imagebox').style.transform=`translate(${tx*100}%,${ty*100}%) scale(${scale})`;
 Object.assign($('locator').style,{left:x/14.4+'%',top:y/9+'%',width:w/14.4+'%',height:h/9+'%'});
 $('zoom').setAttribute('aria-pressed',on);
 $('zoom').lastChild.textContent=on?'返回全图':'局部放大';
}
function progress(){
 let hits=0;
 const pieces=list.map((r,j)=>{
  let b=document.createElement('button'),label=`第 ${j+1} 题`;
  b.textContent=j+1;
  if(answers.has(j)){
   const ok=answers.get(j)===problem(r);if(ok)hits++;
   b.className=ok?'right':'wrong';b.textContent=ok?'✓':'×';label+=ok?'，判断正确':'，查看错题';
  }
  b.setAttribute('aria-label',label);b.setAttribute('aria-current',i===j&&!finished);
  b.onclick=()=>open(j,true);return b;
 });
 $('progress').replaceChildren(...pieces);
 say('count',finished?'完成':`0${i+1} / 0${list.length}`);
 say('points',answers.size?`答对 ${hits}　·　已判 ${answers.size} 题`:'已判 0 题');
 return hits;
}
function enable(v){ready=v;$('pass').disabled=$('fail').disabled=!v}
function check(){
 const r=list[i],solved=answers.has(i),truth=problem(r);
 show('question',!solved);show('solution',solved);show('locator',solved);show('end',false);
 progress();if(!solved)return;
 const correct=truth===answers.get(i);
 $('mark').className=correct?'right':'wrong';
 say('mark',correct?'✓　和验收标准一致':'×　和验收标准不同');say('verdict',truth?'退回修改':'可以放行');
 say('reason',cases[r.id][4]);
 say('finding',`这一帧的整屏差异 ${percent(r.all)}，关键区域最大差异 ${percent(r.focus)}${r.zone?'（'+r.zone+'）':''}。`);
 say('next',answers.size===list.length?'查看本轮结果 →':'下一张 →');
 say('status',[$('mark').textContent,$('verdict').textContent,$('reason').textContent].join('。'));
}
function align(){
 const el=document.querySelector('.desk');
 if(el.getBoundingClientRect().top<0)el.scrollIntoView({block:'start'});
}
async function open(j,focus=false){
 const token=++epoch;i=j;finished=false;enable(false);
 const r=list[i],[title,task,cue,desc]=cases[r.id];
 for(let [id,value]of Object.entries({situation:title,task,cue,description:desc,status:`第 ${j+1} 题，${title}`,clue:'看一条提示',loading:'正在读取两张实录…'}))say(id,value);
 $('access').open=false;show('cue',false);show('loading',true);
 region(false);compare(true);check();
 if(focus){align();$('ref').focus({preventScroll:true})}
 $('original').src=r.a;$('candidate').src=r.b;
 try{
   await Promise.all([$('original').decode(),$('candidate').decode()]);
   if(epoch!==token)return;
   show('loading',false);enable(true);
 }catch{
   if(epoch!==token)return;
   say('loading','图片读取失败，点画面重试。也可展开文字比较。');
   enable(true);
 }
}
function answer(value){
 if(!ready||finished||answers.has(i))return;
 answers.set(i,value);check();$('next').focus({preventScroll:true});
 if($('next').getBoundingClientRect().bottom>innerHeight)$('next').scrollIntoView({block:'nearest'});
}
function forward(){
 if(answers.size<list.length){
  let j=(i+1)%list.length;while(answers.has(j))j=(j+1)%list.length;
  open(j,true);return;
 }
 finished=true;show('solution',false);show('end',true);
 let hits=progress(),miss=list.filter((r,j)=>problem(r)&&!answers.get(j)).length;
 say('final',`${hits} / ${list.length} 与标准一致`);
 say('summary',`漏掉 ${miss} 处玩法问题，误退 ${list.length-hits-miss} 处装饰变化。点击上方题号查看判定理由，或往下比较两套自动检查方法。`);
 say('status',$('final').textContent+'。'+$('summary').textContent);
 $('retry').focus({preventScroll:true});$('retry').scrollIntoView({block:'nearest'});
}
$('ref').onclick=()=>compare(false);$('rev').onclick=()=>compare(true);
$('display').onclick=()=>ready&&!$('loading').hidden?open(i):compare(!rev);
$('zoom').onclick=()=>region(!zoom);
$('clue').onclick=()=>{show('cue',$('cue').hidden);say('clue',$('cue').hidden?'看一条提示':'收起提示')};
$('fail').onclick=()=>answer(true);$('pass').onclick=()=>answer(false);
$('next').onclick=forward;$('retry').onclick=()=>{answers.clear();open(0,true)};
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,select,textarea')||$('display').getBoundingClientRect().bottom<0)return;
 if(['1','2'].includes(e.key))compare(e.key==='2');
});
function refresh(){
 const split=$('split').value,group=['wide','compact'].includes(split)?data.trial:data.initial;
 const rows=data.samples[['wide','calibration'].includes(split)?'wide':'compact'].filter(r=>group.includes(r.id));
 const limits=['full','areas'].map(id=>data.grid[+$(id).value]);
 const label=(r,n)=>r[n?'focus':'all']>limits[n];
 const errors=['a','b'].map((prefix,n)=>{
  let missed=0,noise=0;
  const elements=rows.map(r=>{
   let ok=problem(r)===label(r,n);const cell=document.createElement('span');
   cell.className=ok?'right':'wrong';cell.textContent=ok?'✓':problem(r)?'漏':'误';
   cell.title=data.labels[r.id]+' · '+(ok?'正确':problem(r)?'漏报':'误报');
   cell.setAttribute('aria-label',cell.title);
   if(!ok){if(problem(r))missed++;else noise++}
   return cell;
  });
  $(prefix+'cells').replaceChildren(...elements);
  say(prefix+'Result',`发现 ${5-missed} / 5　·　漏报 ${missed}　·　误报 ${noise}`);
  say(prefix+'Val',percent(limits[n]));
  $(n?'areas':'full').setAttribute('aria-valuetext',percent(limits[n]));
  return missed+noise;
 });
 const signed=errors[0]-errors[1];
 const conclusion=signed===0?'两种方法的错误总数相同。':`按关键区域检查${signed>0?'少':'多'}判错 ${Math.abs(signed)} 个改动。`;
 say('learn',(limits[0]===data.limits.all&&limits[1]===data.limits.focus?'使用校准时选定的阈值。':'手动试算结果。')+conclusion+' 漏报和误报各算一次，色块顺序与表格相同。');
 $('table').replaceChildren(...rows.map(r=>{
  const row=document.createElement('tr'),index=list.findIndex(v=>v.id===r.id);
  [data.labels[r.id],percent(r.all),percent(r.focus),r.zone||'区域内无差异',problem(r)?'影响玩法信息':'仅装饰变化'].forEach((v,k)=>{
   const td=document.createElement('td');td.textContent=v;
   if(k===0&&index!==-1){
    const a=document.createElement('a');a.href='#review';a.textContent=v;
    a.title='查看本题截图';a.onclick=()=>open(index);td.replaceChildren(a);
   }
   if(k===1||k===2){
    const alert=label(r,k-1),ok=problem(r)===alert;
    td.className=ok?'right':'wrong';td.textContent+='　'+(ok?(alert?'报警':'通过'):alert?'误报':'漏报');
   }
   row.append(td);
  });return row;
 }));
}
function restore(){
 $('full').value=String(data.grid.indexOf(data.limits.all));
 $('areas').value=String(data.grid.indexOf(data.limits.focus));refresh();
}
$('split').onchange=refresh;$('restore').onclick=restore;
$('full').oninput=$('areas').oninput=refresh;
open(0);restore();
