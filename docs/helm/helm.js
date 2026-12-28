import {icon as I} from '../lib/icons.js';
import {byId,LEVELS} from '../lib/charts.js';
import {PILOTS} from '../lib/pilot.js';
import {scene,variants,defaultPick,verifyRoute,follow} from '../lib/diverge.js';
import {getStore,keys,copyLink,download,safeText as escape,urlFor} from '../lib/records.js';
import {GRID,label,bitCount,aim,chargeMove,legal,preview,run,clamp} from '../lib/sea.js';
import {createSound} from '../game/sound.js';
import {startView} from './view.js';

const $=x=>document.querySelector(x),$$=x=>Array.from(document.querySelectorAll(x));
const store=getStore(keys.opts,{})||{},query=new URLSearchParams(location.search),en=(query.get('lang')||store.lang)==='en';
const t=(zh,us)=>en?us:zh,pair=ar=>ar[Number(en)],pad=n=>String(n).padStart(2,'0');
const stopped=store.reduce??matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.lang=t('zh-CN','en');
document.title=t('一手之差 · 灯潮航线','One Move Apart · Lantern Wake');
const prefs={music:48,fx:68,sound:store.sound!==false},sound=createSound(prefs);
const title=t('一手之差','One Move Apart'),HOME={id:12,brain:0,seed:20261344};
const scenes=[HOME,{id:11,brain:1,seed:20261246},{id:11,brain:1,seed:20261231},{id:1,brain:0,seed:20261228}];
const names=[t('错过归港','Missed harbor'),t('反例 · 从赢到输','When a fix breaks a win'),t('第二步的转折','Second move rescue'),t('第一关练习','Tutorial chart')];
const endLabel={won:t('通关','Win'),sunk:t('沉没','Sunk'),late:t('超时','Late'),trapped:t('搁浅','Stuck'),sailing:t('航行中','At sea')};
const move=a=>t(chargeMove(a)?'乘潮':'航行',chargeMove(a)?'Surge':'Sail')+' '+label(aim(a));
const iconBtn=(key,name,text,more='',size=18)=>`<button type="button" data-k="${key}" aria-label="${text}" title="${text}" ${more}>${I(name,size)}</button>`;
let x,L,choices,selected,index=0,watch='branch',frame=0,boost=false,view,flat=false,showTags=false,ticker=0,speed=1,manual=null,manualStart=0,handHint=null,lastMessage=0,hovered=-1;
const hand=()=>manual!==null;
const branch=()=>selected.trace,route=()=>manual||(watch==='branch'?branch():x.B);
const steps=()=>route().commands.length;
const live=()=>route().states[frame];
const alternatives=()=>hand()?legal(L,live()):choices.map(v=>v.a);
const source=()=>hand()?live():x.B.states[index];
const stepText=n=>t('第 '+n+' 步','Move '+n);
const mark=()=>hand()?handHint:watch==='branch'?selected.a:x.B.commands[index];
const pointName=(a)=>t(chargeMove(a)?'乘潮到 ':'普通航行到 ',chargeMove(a)?'Surge to ':'Sail to ')+label(aim(a));
const winner=(a)=>a.end.status==='won';
function notify(text){
  const to=$('#toast');to.textContent=text;to.classList.add('show');clearTimeout(lastMessage);
  lastMessage=setTimeout(()=>to.classList.remove('show'),2910);
}
function keysFromHash(){
  const q=new URLSearchParams(location.hash.slice(1));
  const num=(k,s,lo,hi)=>{let v=q.get(k);return v!==null&&/^\d{1,10}$/.test(v)&&+v>=lo&&+v<=hi?+v:s};
  return {id:num('lv',HOME.id,1,12),brain:num('bot',HOME.brain,0,2),seed:num('seed',HOME.seed,0,4294967295),at:num('at',null,0,35),pick:num('pick',-1,0,73),watch:q.get('view')==='base'?'base':'branch'};
}
const toPair=()=>urlFor('lab/','runs?lv='+x.id+'&bot='+x.brain+'&seed='+x.seed+'&step='+(index+1));
function hash(){
  return 'lv='+x.id+'&bot='+x.brain+'&seed='+x.seed+'&at='+index+'&pick='+selected.a+'&view='+watch;
}
function saveLink(){
  try{history.replaceState(null,'','#'+hash())}catch{}
  $('#top .lens').href=(x.seed>=20261228&&x.seed<=20261739?toPair():urlFor('lab/'));
}
function fillTop(){
  $('#top').innerHTML=`<a class="brand" href="../" title="${t('回到灯潮航线','Return to Lantern Wake')}"><img src="../assets/wake.svg" width="32" height="32" alt=""><span>${t('灯潮航线','Lantern Wake')}</span></a>
  <span class="slash">/</span><b>${title}</b><i class="flag">${t('航路推演','Helm')}</i>
  <div class="group nav"><a class="lens" href="../lab/">${I('ChartSpline',16)}<span>${t('潮镜分析','TideLens')}</span></a>
  <button data-k="share">${I('Share2',16)}<span>${t('分享推演','Share')}</span></button>
  <button data-k="audio"></button>
  ${iconBtn('help','CircleHelp',t('推演说明','How it works'))}
  <button data-k="lang" title="${t('Switch to English','切换到中文')}">${t('EN','中')}</button></div>`;
  setAudio();
}
function setAudio(){
  const b=$('[data-k="audio"]');b.innerHTML=I(prefs.sound?'Volume2':'VolumeX',18);
  b.title=t(prefs.sound?'关闭声音':'打开声音',prefs.sound?'Mute':'Enable sound');
  b.setAttribute('aria-label',b.title);
}
function camera(){
  $('#camera').innerHTML=`<div>${flat?'':iconBtn('view-home','Crosshair',t('复位视角','Reset camera'))+iconBtn('rotate','RotateCw',t('旋转视角','Orbit'))}
  <button data-k="flat" title="${t('切换视图','Switch view')}">${flat?'3D':'2D'}</button>
  ${iconBtn('tags','MapPinned',t('标注格位','Label cells'),'aria-pressed="'+showTags+'"')}
  ${iconBtn('expand',$('#sea').classList.contains('expanded')?'Minimize':'Maximize',t('放大或还原海图','Expand or restore chart'))}</div>`;
}
function topMeta(){
  $('#meta').innerHTML=`<button data-k="load"><b>${pad(x.id)}</b><span><strong>${pair(byId(x.id).name)}</strong><small>${pair(PILOTS[x.brain].name)} · ${x.seed}</small></span>${I('ChevronDown',17)}</button>`;
}
function init(sample){
  stop();manual=null;handHint=null;
  x=scene(sample);L=x.L;frame=0;watch=sample.watch==='base'?'base':'branch';showTags=false;
  topMeta();camera();change(sample.at??Math.max(0,x.split),sample.pick,false);
}
function change(n,pick=-1,focus=true){
  stop();manual=null;handHint=null;index=clamp(n,0,x.B.commands.length-1);frame=index;
  choices=variants(x,index);selected=choices.find(v=>v.a===pick)||choices.find(v=>v.a===defaultPick(x,index,choices));
  if(focus)watch='branch';
  boost=chargeMove(mark());
  saveLink();refresh();
}
function select(a){
  if(!alternatives().includes(a))return;
  stop();
  if(hand()){
    const prefix=[...manual.commands,a];manual={commands:prefix,...run(L,prefix)};
    handHint=null;boost=false;go(prefix.length,true);return;
  }
  selected=choices.find(v=>v.a===a);
  boost=chargeMove(a);
  watch=a===x.B.commands[index]?'base':'branch';
  if(watch==='base')selected=choices.find(v=>v.a===defaultPick(x,index,choices));
  frame=index;saveLink();refresh();sound.cue('button');
}
function toggleHand(){
  stop();
  if(hand()){manual=null;frame=index;boost=chargeMove(selected.a);refresh();return}
  const r=route(),k=Math.min(frame,r.commands.length-1),prefix=r.commands.slice(0,k);
  manual={commands:prefix,...run(L,prefix)};manualStart=k;frame=k;boost=false;handHint=null;refresh();
}
function undo(){
  if(!hand()||!manual.commands.length)return;
  sound.cue('undo');let prefix=manual.commands.slice(0,-1);
  manual={commands:prefix,...run(L,prefix)};frame=prefix.length;handHint=null;boost=false;refresh();
}
function transfer(){
  if(!hand()||manual.end.status!=='sailing')return;
  const withPilot=follow(L,x.brain,x.rng,manual.commands);
  handHint=withPilot.commands[frame];boost=chargeMove(handHint);refresh();
  notify(t('脚本下一步会','The pilot would ')+pointName(handHint));
}
function cells(id){
  if(!hand()&&frame!==index){stop();go(index);notify(t('已回到干预步。选一个落点试算。','Back at the fork. Choose a move to test it.'));return}
  if(!hand()&&frame===index){
    const a=selected.a,b=x.B.commands[index];
    if(aim(a)!==aim(b)&&id===aim(b)){stop();watch='base';boost=chargeMove(b);saveLink();refresh();return}
    if(aim(a)!==aim(b)&&id===aim(a)){stop();watch='branch';boost=chargeMove(a);saveLink();refresh();return}
  }
  let a=alternatives().find(v=>aim(v)===id&&chargeMove(v)===boost)??alternatives().find(v=>aim(v)===id);
  if(a!=null){select(a);return}
  const e=L.foe[id],s=hand()?live():x.B.states[index];
  let status=L.rocks[id]?t('松礁，无法穿过','Reef. Blocks travel.'):e>=0&&s.health[e]?t('守卫耐久 ','Enemy hull ')+s.health[e]:L.port===id?t('集齐海灯，击退海眼后在这里停靠','Dock after all lights and the warden.'):L.light[id]?t('海灯，航线经过就能收集','Light. Sail through to collect it.'):id===L.chest?t('可选的宝箱','Optional treasure chest'):t('这一格无法在选中的步骤抵达','This cell is out of reach at the selected move.');
  notify(label(id)+' · '+status);
}
function actionText(e){
  const pieces=[move(e.at+(e.boosted?GRID.length:0))];
  if(e.got)pieces.push(t('收灯 +','Lights +')+e.got);
  if(e.chest)pieces.push(t('取宝箱','Treasure'));
  if(e.dealt)pieces.push(t('命中 ','Hit ')+e.dealt);
  if(e.kills)pieces.push(t('击破 ','KO ')+e.kills);
  if(e.harm)pieces.push(t('耐久 −','Hull −')+e.harm);
  else if(e.shots)pieces.push(t('格挡 ','Block ')+e.shots);
  return pieces.join('  ·  ');
}
function draw(transition){
  const r=route(),s=live(),draft=!hand()&&frame===index;
  const target=r.commands[frame],actions=draft||hand()?alternatives().filter(v=>chargeMove(v)===boost):[];
  const mark=hand()?handHint==null?-1:aim(handHint):draft?aim(selected.a):-1;
  const second=draft?aim(x.B.commands[index]):-1;
  let face=target!=null?aim(target):s.at;
  if(frame&&frame===steps())face=-1;
  view.update({L,s,face,actions,mark,second,original:x.B.commands[index],action:selected.a,display:showTags,
    trail:r.states.slice(0,frame+1).map(z=>z.at),compare:hand()?[]:(watch==='branch'?x.B:branch()).states.slice(index,frame+1).map(z=>z.at),
    choice:watch==='branch'||hand(),draft:draft?s.at:-1,pointTo:s.at,track:draft?mark<0?null:watch==='branch'?selected.a:x.B.commands[index]:null
  },transition);
  const left=L.limit-frame;
  $('#glass').innerHTML=`<span>${I('Heart',15,true)} ${s.hp}/${L.hp}</span><span>${I('Zap',15,true)} ${s.energy}/2</span><span>${I('Lamp',16)} ${bitCount(s.lit)}/${L.lights.length}</span><span>${I('Timer',15)} ${left}</span>`;
  const line=frame===0?(hand()?t('选一个亮起的落点开始航行','Choose a bright cell to sail'):t('选落点改第一步，或按播放查看结局','Pick a cell or press play to watch')):actionText(r.events[frame-1]);
  $('#readout').innerHTML=(frame===steps()&&s.status!=='sailing'?`<b class="${winner(r)?'yes':'no'}">${endLabel[s.status]}</b> `:'')+line;
  $('#sea').classList.toggle('playing',!!ticker);
  $('#sea').classList.toggle('byhand',hand());
}
function transport(){
  const ctrl=$('#controls');
  if(hand()){
    ctrl.innerHTML=`<div class="manualbar"><b>${I('ShipWheel')} ${t('自行掌舵','Manual')}</b><button data-k="undo" ${frame?'':'disabled'}>${I('Undo2',16)} ${t('撤回','Undo')}</button><button data-k="back">${I('RotateCcw',15)} ${t('重新开始','Restart')}</button><button data-k="hand">${t('回到推演','Return')}</button></div>`;return;
  }
  ctrl.innerHTML=`<div class="player"><button class="play" data-k="play" aria-label="${ticker?t('暂停','Pause'):t('播放','Play')}">${I(ticker?'Pause':frame===steps()?'RotateCcw':'Play',19,frame!==steps())}</button>
  ${iconBtn('prev','StepBack',t('上一步','Previous'),frame?'':'disabled',16)}
  ${iconBtn('next','StepForward',t('下一步','Next'),frame===steps()?'disabled':'',16)}
  <span class="clock"><strong>${pad(frame)}</strong> / ${pad(steps())}</span>
  <div class="seek"><i style="left:${index/steps()*100}%" title="${t('修改前','Before edit')}"></i>
  <input type="range" id="frame" aria-label="${t('航行步数','Replay frame')}" value="${frame}" min="0" max="${steps()}" style="--pct:${frame/steps()*100}%"></div>
  <button data-k="speed" class="speed">${speed}×</button>
  ${iconBtn('origin','GitCompare',t('回到修改前','Go to fork'),'',17)}
  </div>`;
}
function transUpdate(){
  if(hand()||!$('#frame')){transport();return}
  $('#frame').value=frame;$('#frame').style.setProperty('--pct',(frame/steps()*100)+'%');
  $('.clock strong').textContent=pad(frame);$('[data-k="prev"]').disabled=frame===0;$('[data-k="next"]').disabled=frame===steps();
  const b=$('[data-k="play"]');b.innerHTML=I(ticker?'Pause':frame===steps()?'RotateCcw':'Play',19,frame!==steps());b.setAttribute('aria-label',ticker?t('暂停','Pause'):t('播放','Play'));
}
function go(n,transition=false){
  const was=frame;frame=clamp(n,0,steps());
  const event=route().events[frame-1];let motion;
  if(transition&&frame===was+1&&event){
    const before=route().states[frame-1];
    motion={from:before.at,prev:before,detail:event};
    const over=live().status!=='sailing';
    sound.cue(over?live().status==='won'?'win':'fail':event.got?'collect':event.harm?'hit':event.chest?'collect':event.boosted?'surge':event.dealt?'shot':'turn');
  }
  if(frame===steps())stop();
  if(hand())renderPanel();
  draw(motion);transUpdate();
}
function stop(){if(!ticker)return;clearInterval(ticker);ticker=0;$('#sea').classList.remove('playing');transUpdate()}
function play(){
  if(hand())return;
  if(ticker){stop();return}
  if(frame===steps())go(0);
  ticker=setInterval(()=>go(frame+1,true),1150/speed);
  go(frame+1,true);
}
function lineRow(key,r,edit){
  const a=r.commands[index],active=watch===key;
  return `<button class="line ${key}" data-k="watch" data-line="${key}" aria-pressed="${active}">
    <span class="orb">${active?I('Check',14):''}</span><div><small>${edit?t('改后','Changed'):t('原航线','Original')}</small><strong>${move(a)}</strong></div>
    <span class="end ${winner(r)?'yes':'no'}">${endLabel[r.end.status]}</span><i>${r.end.turn}${t(' 步',' turns')}</i>
  </button>`;
}
function basics(){
  const s=source(),all=alternatives();
  const hasBoost=all.some(a=>chargeMove(a));
  if(!hasBoost)boost=false;
  const moves=all.filter(a=>chargeMove(a)===boost).sort((a,b)=>a-b);
  return `<div class="selectbar"><b>${t('选择落点','Pick a cell')}</b>
    <div class="tog"><button data-k="normal" aria-pressed="${!boost}">${t('航行','Sail')}</button>
    <button data-k="surge" aria-pressed="${boost}" ${hasBoost?'':'disabled'}>${I('Zap',13)}${t('乘潮','Surge')}</button></div>
  </div><div class="chips">${moves.map(a=>{
    const h=preview(L,s,a),on=mark()===a;
    return `<button data-k="choose" data-a="${a}" aria-pressed="${on}" title="${actionText(h)}">${label(aim(a))}${h.got?I('Lamp',12):h.chest?I('Gem',12):h.harm?I('Heart',11,true):''}</button>`;
  }).join('')}</div>
  <div class="note" id="cost">${boost?t('消耗 2 潮能，多走一格并抵挡这回合的反击。','Costs 2 charge. One extra hex and protection this turn.'):hasBoost?t('航行可直走 1–2 格。切换乘潮可多走一格。','Sail 1–2 hexes in a line. Surge to reach one more.'):t('潮能不足。收集海灯可补充潮能。','Collect lights to recharge before surging.')}</div>`;
}
function renderPanel(){
  const status=live().status,box=$('#drawer'),story=x.id===12&&x.seed===20261344&&x.brain===0&&index===0;
  if(hand()){
    const sailing=status==='sailing';
    box.innerHTML=`<div class="paper"><div class="kicker">${I('ShipWheel',17)} ${t('练习航线','Practice')}</div>
      <h1>${sailing?t('现在，换你掌舵','Take the helm'):endLabel[status]}</h1>
      <p>${t('集齐 '+L.lights.length+' 盏海灯，'+(L.enemies.some(e=>e.boss)?'击破海眼，':'')+'在 '+L.limit+' 步内停在 '+label(L.port)+' 灯塔。红纹格将在回合末受到攻击。','Collect '+L.lights.length+' lights, '+(L.enemies.some(e=>e.boss)?'defeat the warden, ':'')+'then dock at '+label(L.port)+' in '+L.limit+' turns. Red cells signal attacks.')}</p>
      <div class="manualInfo"><div><b>${stepText(frame)}</b><span>${label(live().at)}</span></div><div>${frame?actionText(route().events[frame-1]):pair(byId(x.id).story)}</div></div>
      ${sailing?basics():`<button class="mainbutton" data-k="back">${I('RotateCcw')}${t('重开这一局','Play again')}</button>`}
      ${sailing?`<button class="mainbutton" data-k="hint">${I('Compass',18)}${t('看看脚本会怎么走','Ask the pilot')}</button>`:''}
      <div class="note">${t('练习不写入关卡进度，也不计入模拟结果。','Practice never changes your save or the experiment.')}</div></div>
      <div class="links"><button data-k="hand">${I('GitCompare',16)} ${t('回到两条航线','Return to comparison')}</button></div>`;
    return;
  }
  const changed=x.B.commands[index]!==selected.a;
  const summary=story?t('第一步，要拿宝箱吗？','Treasure on turn one?'):t('换一步，能否改写结局？','Can one move change the ending?');
  box.innerHTML=`<div class="paper">
    <div class="kicker">${I('GitCompare',15)} ${t('单步干预','One-move test')}<button data-k="help">${I('Info',14)}</button>
    <span class="index">${iconBtn('earlier','ChevronLeft',t('前一步','Earlier'),index?'':'disabled',15)}
    <select aria-label="${t('修改第几步','Replace move')}" id="move">${x.B.commands.map((a,k)=>`<option value="${k}" ${k===index?'selected':''}>${stepText(k+1)}</option>`).join('')}</select>
    ${iconBtn('later','ChevronRight',t('后一步','Later'),index===x.B.commands.length-1?'disabled':'',15)}</span></div>
    <h1>${summary}</h1>
    <p>${story?t('船从 D1 起航。只替换一次指令，之后让同一个逐灯脚本在相同规则和随机种子下继续。','Depart D1. Change one move, then let the same Collector pilot continue with the same rules and seed.'):t('保留前 '+index+' 步，从 '+label(x.B.states[index].at)+' 改走另一个落点。后续沿用原脚本和种子。','Keep the first '+index+' moves. Choose a new move from '+label(x.B.states[index].at)+' and let the same pilot finish.')}</p>
    <div class="routes">${lineRow('base',x.B,false)}${lineRow('branch',branch(),true)}</div>
    <div class="rule"></div>
    ${basics()}
    <div class="decision">${changed?I('Route',16)+t('只改第 '+(index+1)+' 步，后续每步重新决策。','Only move '+(index+1)+' is forced. The pilot chooses again.'):t('这一步仅有原航线可选。','The original is the only move.')}</div>
    <button class="mainbutton" data-k="play-line">${I('Play',15,true)}${t('回放','Play ')+(watch==='branch'?t('改后航线','new route'):t('原航线','original'))}</button>
    <button class="take" data-k="hand">${I('ShipWheel',17)} ${t('从当前进度接手','Take the helm here')}</button>
  </div><div class="links"><button data-k="report"><span>${I('ChartNoAxesCombined',18)} ${t('能推广到其他对局吗？','Does it generalize?')}</span>${I('ChevronRight',16)}</button></div>`;
}
function refresh(){renderPanel();transport();draw()}
function modal(name,body){
  stop();
  const b=$('#box');b.innerHTML=`<section class="heading"><h2>${name}</h2>${iconBtn('close','X',t('关闭','Close'))}</section><section class="content">${body}</section>`;
  if(!b.open)b.showModal();
  b.scrollTop=0;
}
function selectSample(){
  modal(t('换一条航线','Choose a run'),`<div class="samples">${scenes.map((s,n)=>`<button data-k="sample" data-n="${n}"><span>${pad(s.id)}</span><div><b>${names[n]}</b><small>${pair(PILOTS[s.brain].name)} · ${s.seed}</small></div>${I('ChevronRight',16)}</button>`).join('')}</div>
    <form id="custom">
      <label>${t('海图','Chart')}<select name="id">${LEVELS.map(l=>`<option value="${l.id}" ${x.id===l.id?'selected':''}>${pad(l.id)} ${pair(l.name)}</option>`).join('')}</select></label>
      <label>${t('脚本','Pilot')}<select name="brain">${PILOTS.map((b,i)=>`<option value="${i}" ${x.brain===i?'selected':''}>${pair(b.name)}</option>`).join('')}</select></label>
      <label>${t('种子编号','Seed')}<input required type="number" min="0" max="4294967295" name="seed" value="${x.seed}"></label>
      <button class="mainbutton" type="submit">${t('载入推演','Load')}</button>
    </form>`);
}
function dialogHelp(){
  modal(t('为什么只改一步？','Why one move?'),`<p>${t('两条航线都使用发布版。上面一条是脚本原先会选的路线，下面一条只强制替换一次指令。之后脚本看到的位置、血量、能量和访问记录都由新航线决定。','Both routes use the released chart. The first uses the original decisions. The second forces one move. The pilot then responds to the new state and visit history.')}</p>
  <h3>${t('如何操作','Controls')}</h3>
  <ol><li>${t('点击两条路线的名称来切换。播放或拖动进度条，查看何时出现差异。','Switch routes by selecting their names. Play or drag the timeline to compare.')}</li>
  <li>${t('用下拉框换步骤，选择“航行”或“乘潮”，点格位试算一条新路。点击海图中的其他格位可以查看情报。','Select the move number, choose Sail or Surge, then select a cell. Tap other cells to inspect.')}</li>
  <li>${t('拖动海图旋转，滚轮缩放。方向键逐步查看，空格播放。按 2D 可切换平面海图。','Drag to orbit, scroll to zoom. Use ← and → to step, Space to play. Switch to 2D for the flat chart.')}</li>
  <li>${t('选择“接手”可从当前步开始实操。每回合只能沿六个方向直行，礁石和守卫会挡路。靠近敌人会自动攻击。','Take the helm at any move. Move straight along a hex axis. Reefs and enemies block movement. Stop beside an enemy to attack.')}</li></ol>
  <h3>${t('颜色和数值','Reading the map')}</h3>
  <p>${t('金色标出改后落点，珊瑚红标出原落点，红纹表示即将受到攻击。星号代表乘潮。底栏从左到右是耐久、潮能、已经收集的海灯和剩余回合。','Gold marks the replacement, coral the original, and hatched red cells incoming attacks. A star marks a surge. The counters show hull, charge, lights collected and remaining turns.')}</p>
  <p>${t('这里只对比脚本，不含真实玩家。固定种子控制逐步随机偏好，无法把结果解释为对玩家的因果影响。','The random preference for each move and turn is fixed. These scripted interventions do not establish a causal effect on people.')}</p>
  <button class="mainbutton" data-k="sample" data-n="3">${t('先试第一关','Try the first chart')}</button>`);
}
function report(){
  modal(t('救回一局，就该改规则吗？','Should we apply this everywhere?'),`<p>${t('试验统一做法：每次遇到发布版与初稿的首个指令分歧，在发布版中强制执行一次初稿指令，再交还给原脚本。没有分歧或指令无效时保持原样。','At the first command difference, force the draft move once on the released board. Then use the original pilot. Keep the unmodified run if there is no legal substitution.')}</p>
    <div class="stats"><article><small>${t('原评测集','Original set')}</small><b>−298</b><span>+139 / −437</span></article><article><small>${t('额外种子复查','New seeds')}</small><b>−336</b><span>+128 / −464</span></article></div>
    <p>${t('两组各 18,432 对脚本模拟。原评测集中有 87 局初稿赢、发布版输，改一步能救回其中 57 局。但同时有 437 局从赢变输，整体少赢 298 局。不能只展示救回的样本。','Each cohort has 18,432 paired simulations. The intervention rescued 57 of 87 draft wins lost in the release. Across all pairs it restored 139 wins but cost 437, a net loss of 298.')}</p>
    <p>${t('这是对固定脚本的探索性复盘，不建议据此更改船只初始能量。当前页面自行选择的落点不计入统计。','Exploratory analysis of fixed scripts. This does not justify changing opening charge. Your custom choices do not enter these totals.')}</p>
    <button class="mainbutton" data-k="sample" data-n="1">${t('试试反例 · 第 11 关','Inspect a lost win · chart 11')}</button>
    <button class="take" data-k="sample" data-n="0">${t('回到宝箱案例','See the chest example')}</button>
    <a class="reference" href="../tales/${en?'#en':''}">${I('Play',16)} ${t('观看 34 秒对照片','Watch the 34-second replay')}</a><a class="reference" href="../engine/frames/${en?'?lang=en':''}">${t('看帆索的逐帧对照','Compare the rigging frame by frame')} ${I('ChevronRight',16)}</a><a class="reference" href="../study/#diverge">${t('阅读试验设计与复现步骤','Read the study')} ${I('ChevronRight',16)}</a>`);
}
function packageFile(){
  if(!verifyRoute(L,route()))throw new Error('Invalid trace');
  const path=r=>({commands:r.commands,labels:r.commands.map(move),end:r.end});
  const obj={schema:'lw.helm.1',id:x.id,brain:x.brain,seed:x.seed,rng:x.rng,chart:L.spec,original:path(x.B),
    ...(hand()?{practice:path(manual)}:{forced:{turn:index+1,action:selected.a},branch:path(branch()),firstDifference:x.split<0?null:x.split+1})};
  download('lw-'+x.id+'-'+x.brain+'-'+x.seed+(hand()?'-practice':'-step-'+(index+1))+'.json',obj);
}
function share(){
  const link=urlFor('helm/'+(en?'?lang=en':''),hash());
  modal(t('分享与复核','Share and verify'),`${hand()?`<p>${t('当前为手动练习。可以导出完整轨迹，回到推演后可分享单步实验。','Practice can be exported. Return to the experiment to share a one-move change.')}</p>`:
   `<p>${t('链接只包含海图、脚本、种子、修改步骤、所选指令和正在查看的路线。打开即可重新计算。','The link only includes chart, pilot, seed, edited move, command and route. Opening it reruns the test.')}</p><input id="share" readonly value="${escape(link)}"><button class="mainbutton" data-k="copy">${I('Copy',16)} ${t('复制链接','Copy link')}</button>`}
   <button class="take" data-k="save">${I('FileDown',17)} ${t('下载复核数据 JSON','Download JSON')}</button>`);
}
function shortcut(k,b){
  const close=()=>$('#box').close();
  if(k==='close')close();
  else if(k==='help')dialogHelp();
  else if(k==='sample'){close();init(scenes[+b.dataset.n])}
  else if(k==='load')selectSample();
  else if(k==='report')report();
  else if(k==='share')share();
  else if(k==='copy'){
    const field=$('#share');field.select();
    copyLink(field.value).then(ok=>{b.textContent=ok?t('已复制','Copied'):t('选中链接后按 Ctrl+C 复制','Press Ctrl+C or copy the selected text')});
  }else if(k==='save')packageFile();
  else if(k==='lang'){const link=new URL(location.href);link.searchParams.set('lang',en?'zh':'en');location.assign(link.href)}
  else if(k==='audio'){prefs.sound=!prefs.sound;setAudio();prefs.sound?sound.warm():sound.sync()}
  else if(k==='view-home')view.orient({reset:true});
  else if(k==='rotate')view.orient({dx:Math.PI/3});
  else if(k==='flat')view.swap();
  else if(k==='tags'){showTags=!showTags;camera();draw()}
  else if(k==='expand'){
    const on=$('#sea').classList.toggle('expanded');document.body.classList.toggle('focused',on);camera();view.resize()
  }
  else if(k==='earlier')change(index-1);
  else if(k==='later')change(index+1);
  else if(k==='watch'){stop();watch=b.dataset.line;frame=index;boost=chargeMove(mark());saveLink();refresh()}
  else if(k==='normal'||k==='surge'){stop();boost=k==='surge';if(!hand())frame=index;refresh()}
  else if(k==='choose')select(+b.dataset.a);
  else if(k==='play')play();
  else if(k==='play-line'){stop();go(index);play()}
  else if(k==='prev'){stop();go(frame-1)}
  else if(k==='next'){stop();go(frame+1,true)}
  else if(k==='origin'){stop();go(index)}
  else if(k==='speed'){let live=!!ticker;stop();speed=speed===1?2:speed===2?.5:1;b.textContent=speed+'×';if(live)play()}
  else if(k==='hand')toggleHand();
  else if(k==='hint')transfer();
  else if(k==='undo')undo();
  else if(k==='back'){frame=0;manual={commands:[],...run(L,[])};handHint=null;boost=false;refresh()}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-k]');
  if(b)shortcut(b.dataset.k,b);
  else if(e.target===$('#box')&&!e.target.querySelector('.content').contains(e.target)){
    const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();
  }
});
document.addEventListener('change',e=>{if(e.target.id==='move')change(+e.target.value)});
document.addEventListener('input',e=>{if(e.target.id==='frame'){stop();go(+e.target.value)}});
document.addEventListener('submit',e=>{
  if(!e.target.matches('form#custom'))return;
  e.preventDefault();const f=new FormData(e.target);
  $('#box').close();init({id:+f.get('id'),brain:+f.get('brain'),seed:+f.get('seed')});
});
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||$('#box').open||/input|select|textarea/i.test(e.target.tagName))return;
  if(e.key==='Escape'&&$('#sea').classList.contains('expanded'))shortcut('expand');
  if(hand())return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();shortcut(e.key==='ArrowLeft'?'prev':'next')}
  else if(e.code==='Space'&&!e.target.closest('button,a')){e.preventDefault();play()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
window.addEventListener('hashchange',()=>{init(keysFromHash())});
window.addEventListener('pagehide',e=>{stop();if(!e.persisted)view.dispose()});
fillTop();sound.theme('surge');
view=startView({onCell:cells,onFallback:()=>notify(t('已切换 2D 海图，推演仍可继续','Switched to 2D. The experiment still works.')),onReady:v=>{flat=v;camera()},reduced:stopped,flatOnly:query.get('flat')==='1',t});
init(keysFromHash());
