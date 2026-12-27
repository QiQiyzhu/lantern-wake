import {N,GRID,cell,label,aim,PATH,RAYS,initial,advance,code,compile,run,legal,valid,preview,chargeMove,bitCount,danger,ready,medals,earnings,clamp,adjust,RULES,solve} from '../lib/sea.js';
import {LEVELS,CHAPTERS,byId,RELICS,expedition,kit,chinaDay,daily} from '../lib/charts.js';
import {keys,setStore,getStore,drop,localId,trial,storeLog,listLog,rawRecord,removeLog,token,fromToken,copyLink,download,publicPart,urlFor,safeText as E,equalSpec} from '../lib/records.js';
import {paint,surface,spritesLoaded,iconCanvas} from '../lib/board.js';
import {icon as I} from '../lib/icons.js';
import {createSound} from './sound.js';
import {parseInvitation,replyFor,taskId} from '../lib/field.js';
import {balance,tails,updateRecord} from '../lib/bounty.js';
import {installFair,unlocked} from './fair.js';
import {createSky} from './sky.js';
const $=sel=>document.querySelector(sel),$$=s=>Array.from(document.querySelectorAll(s)),app=$('#app'),modal=$('#dialog'),notice=$('#notice');
const saved=getStore(keys.opts,{})||{},query=new URLSearchParams(location.search);
const opts={lang:(query.get('lang')||saved.lang)==='en'?'en':'zh',sound:saved.sound!==false,fx:clamp(Number(saved.fx??70),0,100),music:clamp(Number(saved.music??55),0,100),
  reduce:saved.reduce??matchMedia('(prefers-reduced-motion: reduce)').matches,labels:!!saved.labels,ink:!!saved.ink,tail:saved.tail==='whale'&&unlocked()?'whale':['ice','gold'].includes(saved.tail)?saved.tail:'green',confirm:saved.confirm??false,keep:saved.keep!==false};
const sound=createSound(opts),sky=createSky($('#sky'),opts);
const t=(a,b)=>opts.lang==='en'?b:a,pair=x=>x[opts.lang==='en'?1:0],p2=n=>String(n).padStart(2,'0');
const stamp=(n,k=34)=>`<canvas class="item-icon" width="184" height="184" style="width:${k}px;height:${k}px" data-sprite="${n}" aria-hidden="true"></canvas>`;
const signs=()=>$$('[data-sprite]').forEach(el=>{iconCanvas(el,el.dataset.sprite);el.removeAttribute('data-sprite')});
const fair=installFair({modal,dialog,opts,t,pair,sound,saveOptions});
let field=null;
let page='home',layer='',timer=0,timer2=0,localWarn=false;
let L,s,chart,mode,custom,logId,commands=[],assists=[],endRecord,choices=null,boost=false,forecast=false,hint=null,hover=null,locked=false,hold=null,lastDetail='',moves=null,face=false;
let canvas,geom,ro,boardClock=0,request=0,epoch=0,lastTick=0,hintWorker=null,restartFor=null,undoCount=0,landmark=0;
const scoreInit=()=>({levels:{},days:{},pearl:0,voyage:0});
function getScore() {
  const d=getStore(keys.scores);if(!d?.levels||!d.days||!Number.isFinite(d.pearl))return scoreInit();return d;
}
let scores=getScore(),payout=null;
const totalStars=()=>LEVELS.reduce((r,l)=>r+Math.max(0,Math.min(3,scores.levels[l.id]?.stars||0)),0);
const tag=n=>`<span class="chapter-tag">${t('第 '+n+' 海域','Sector '+n)}</span>`;
const stars=(n,max=3)=>`<span class="stars" aria-label="${n}/${max}">${Array.from({length:max},(_,i)=>`<i class="${i<n?'lit':''}">${I('Star',16,i<n)}</i>`).join('')}</span>`;
const btn=(id,ico,txt,cls='soft',more='')=>`<button type="button" data-do="${id}" class="${cls}" ${more}>${ico?I(ico):''}<span>${txt}</span></button>`;
const dotBtn=(id,ico,lbl,more='')=>`<button data-do="${id}" class="circle" type="button" title="${lbl}" aria-label="${lbl}" ${more}>${I(ico)}</button>`;
const mark=()=>`<button data-do="home" class="mark" aria-label="${t('灯潮航线，返回首页','Lantern Wake, home')}"><img alt="" src="./assets/wake.svg"><span>${t('灯潮航线','Lantern Wake')}</span></button>`;
const toolbar=()=>`<div class="icons">
  ${btn('lang','Languages',t('EN','中文'),'lang')}
  ${dotBtn('sound',opts.sound?'Volume2':'VolumeX',opts.sound?t('静音','Mute'):t('开启声音','Enable sound'),'aria-pressed="'+!!opts.sound+'"')}
  ${dotBtn('guide','BookOpen',t('航海手册','Sailing guide'))}
  ${dotBtn('prefs','Settings2',t('设置','Settings'))}</div>`;
function nameFor(rec){
  return rec.kind==='daily'?t('每日航线','Daily'):rec.kind==='custom'?t('自制海图','Custom chart'):rec.level&&byId(rec.level)?pair(byId(rec.level).name):t('练习','Practice');
}
function message(txt,ms=2700) {
  if(!txt){notice.className='';notice.textContent='';return}
  notice.textContent=txt;notice.className='on';clearTimeout(timer);timer=setTimeout(()=>notice.className='',ms);
}
function warnStore(ok){
  if(!ok&&!localWarn){localWarn=true;message(t('当前浏览器无法存档，仍可继续游玩。','Storage unavailable. You can still play.'),4100)}
}
function saveOptions() {
  setStore(keys.opts,opts);document.documentElement.lang=opts.lang==='zh'?'zh-CN':'en';
  document.body.classList.toggle('reduced',opts.reduce);sky.run(page);sound.sync();
}
function closeDialog(){if(modal.open)modal.close();layer='';modal.className='';modal.innerHTML='';if(page==='play')scheduleDraw()}
function dialog(key,title,body,wide=false,kicker='') {
  layer=key;
  modal.className=key+(wide?' wide':'');
  modal.innerHTML=`<div class="dialog-inner"><header><div>${kicker?`<div class="over">${kicker}</div>`:''}<h2 id="modalTitle">${title}</h2></div>${dotBtn('close','X',t('关闭','Close'))}</header>${body}</div>`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;signs();
}
function teardown(){
  stopReplay();
  if(ro)ro.disconnect();ro=null;canvas=null;geom=null;
  cancelAnimationFrame(request);request=0;locked=false;epoch++;moves=null;hintWorker?.terminate();hintWorker=null;
  clearTimeout(timer2);message('');closeDialog();
}
function savedRound(){
  try{
    const x=getStore(keys.stage);if(!x)return null;
    const r=trial(x);
    if(r.end.status!=='sailing'||!['story','voyage','daily'].includes(r.record.kind))return null;
    if(r.record.kind==='voyage'){
      if(!x.trip||!Number.isInteger(x.trip.seed)||!Array.isArray(x.trip.loot)||x.trip.loot.length>=5)return null;
      const {ids,choices}=expedition(x.trip.seed);
      if(!x.trip.loot.every((a,i)=>availableRelics(x.trip.seed,x.trip.loot.slice(0,i)).includes(a))||ids[x.trip.loot.length]!==r.record.level)return null;
      if(!equalSpec(adjust(byId(r.record.level).spec,kit(x.trip.loot)),r.record.spec))return null;
    }
    return {...r,...{trip:x.trip,day:x.day}};
  }catch{return null}
}
function resumeButton(){
  const v=savedRound();
  const next=LEVELS.find(l=>!scores.levels[l.id]?.stars)?.id||1;
  const label=v?t('继续航行','Resume voyage'):next>1?t('下一海图','Next chart'):t('开始航行','Set sail');
  return `<button class="primary go" data-do="${v?'resume':'start:'+next}">${I('Sailboat',25)}<b>${label}</b><span>${p2(v?.record.level||next)} · ${v?nameFor(v.record):pair(byId(next).name)}</span></button>`;
}
function home(){
  field=null;teardown();page='home';document.body.dataset.page=page;sky.run('home');sound.theme('harbour');
  app.innerHTML=`<section class="title-screen">
    <header class="title-top"><div class="series">${I('Waves',28)}<span>${t('海上策略冒险','A tactical voyage')}</span></div>${toolbar()}</header>
    <div class="title-block">
      <div class="wordline"><span class="sunmark"></span><span>${t('L A N T E R N　 W A K E','灯　潮　航　线')}</span></div>
      <h1>${t('灯潮航线','Lantern <br>Wake')}</h1>
      <p class="tagline">${t('驾红帆，拾海灯。在潮水合拢之前归港。','Gather the lanterns. Outsail the tide.')}</p>
      <nav class="main-menu" aria-label="${t('游戏模式','Modes')}">
        ${resumeButton()}
        <div class="modes">${btn('map','Map',t('海图','Charts'),'mode')+btn('daily','CalendarDays',t('每日挑战','Daily'),'mode')+btn('voyage','Compass',t('远航','Voyage'),'mode')}</div>
      </nav>
      <div class="home-records">
        ${btn('logs','NotebookText',t('航海日志','Logbook'),'quiet')}
        ${btn('fair','Lamp',t('造灯铺','Fair'),'quiet fair-door')}
        <span class="coin">${I('Star',16,true)} ${totalStars()} / 36</span>
        <span class="coin cyan">${I('Shell',17)} ${Math.floor(scores.pearl)}</span>
      </div>
    </div>
    <footer class="title-bottom"><a href="./lab/" class="labdoor">${I('ChartNoAxesCombined',19)} ${t('潮镜 · 关卡分析台','TideLens · Analysis')}</a><a href="./helm/" class="helmd">${t('3D 推演','3D Helm')}</a><a href="./study/">${t('开发手记','Field notes')}</a><span>LW 1.8.0</span></footer>
    </section>`;
  signs();
}
function openMap() {
  scores=getScore();
  dialog('map',t('选择海图','Select a chart'),`<p class="lede">${t('可自由选关。抵港、无伤、在目标回合内抵港，各得一星。','Play any chart. Earn stars by docking, keeping full hull and meeting par.')}</p>
  <div class="groups">${CHAPTERS.map((v,k)=>`<section><div class="sect">${I(['Waves','Wind','Moon'][k],18)} ${pair(v)}</div><div class="chart-grid">${LEVELS.filter(a=>a.chapter===k).map(l=>{
    const sc=scores.levels[l.id];return `<button data-do="start:${l.id}" class="chart ${page==='play'&&l.id===chart?.id?'here':''}"><div class="chart-top">${stamp(['lamp','tree','squid','crab','tree','crab','squid','warden','rock','chest','warden','ship'][l.id-1],38)}<span>${p2(l.id)}</span></div><b>${pair(l.name)}</b>
      <div class="best">${stars(sc?.stars||0)}<small>${sc?.best?t(sc.best+' 步',sc.best+'t'):t(l.spec.limit+' 回合',l.spec.limit+' turns')}</small></div></button>`
  }).join('')}</div></section>`).join('')}</div>
  <div class="dialog-foot"><a href="./lab/#editor">${I('PencilRuler')} ${t('绘制海图','Chart editor')}</a>${btn('logs','NotebookText',t('查看日志','Logbook'),'quiet')}</div>`,true,`${totalStars()} / 36 · ${t('航海纪','Campaign')}`);
}
function guide(){
 const lines=[
  ['ship','直线航行','Sail in a line','点亮着的海格前进。每回合直行 1–2 格，不穿过礁石或活着的守卫。抵港前集齐所有灯。','Tap a lit hex to sail 1–2 steps in a straight line. Reefs and living sentinels block passage.'],
  ['lamp','经过就能收灯','Sweep up lanterns','途中自动收灯，每盏加 1 点潮能。两点蓄满后点「乘潮」，下一次多走一格、火力加一且免伤。','Collect lights along the entire path. Each gives one charge. Spend two on Surge for +1 range, +1 shot power and full protection for that turn.'],
  ['squid','停船后自动开炮','Fire from the landing','对落点旁所有守卫造成 1 点伤害，航行两格或更远则为 2 点。墨哨的射线顺时针旋转，遇礁石停止。','Landing hits all adjacent foes for 1, or 2 after sailing at least two cells. Scout beams rotate clockwise and stop at reefs.'],
  ['crab','留意红纹','Watch the red water','只在落点结算伤害。每个仍存活的守卫造成 1 点，多个叠加。甲蟹交替攻击相距一格和两格的水域。','Only the final cell takes damage. Each surviving threat deals 1. Crabs alternate near and far rings.'],
  ['warden','击破海眼','Break the eye','有海眼时，必须先将它击破。它交替释放三条射线和环形波。你总是先手。','Defeat any eye before docking. It alternates three rays and rings. Your ship fires first.'],
  ['port','最后一步也算','Dock on the last turn','拾齐灯、击破海眼，再停到灯塔。哪怕用尽最后一回合也可以，但耐久不能归零。','Collect every light, defeat the eye if present and stop on the beacon. Your hull must survive the final retaliation.'],
  ['chest','珍珠与航迹','Pearls and wakes','通关时，每盏灯 3 颗、宝箱 5 颗、普通守卫 2 颗、海眼 5 颗、每个剩余回合 1 颗。主线每关只记最佳收益，用珍珠解锁尾迹。','Clearing pays 3 per light, 5 for a chest, 2 per sentinel, 5 per eye and 1 per spare turn. Your best earnings per campaign chart unlock wakes.']
 ];
 dialog('guide',t('航海手册','Sailing guide'),`<div class="guide-list">${lines.map(([k,a,b,c,d])=>`<div>${stamp(k,50)}<div><b>${t(a,b)}</b><p>${t(c,d)}</p></div></div>`).join('')}</div>
 <p class="keys">${field?t('方向键选格，回车确认，空格切换乘潮，Esc 暂停。本次无提示和撤回。','Arrows select a cell, Enter confirms, Space toggles Surge. Esc pauses. No hints or rewinds.'):t('键盘可用方向键选格，回车确认，空格切换乘潮，Z 撤回，H 提示，Esc 暂停。每张图可撤回两次。','Arrow keys select a cell. Enter confirms, Space toggles Surge, Z rewinds, H gives a hint and Esc pauses. Two rewinds per chart.')}</p>${btn('close','Check',t('明白了','Got it'),'primary')}`,true);
}
function prefs(){
  const ranges=[['music','音乐','Music'],['fx','音效','Effects']];
  const flags=[['sound','启用声音','Enable sound'],['confirm','航行前点两次确认','Tap twice to confirm'],['reduce','减少动态效果','Reduce motion'],['ink','高对比度','High contrast'],['labels','显示海格编号','Show coordinates'],['keep','在此设备保存进度和最近 120 局','Keep progress and the last 120 runs on this device']];
  dialog('prefs',t('航行设置','Settings'),`<div class="pref-list">
   ${ranges.map(([key,a,b])=>`<label>${t(a,b)}<input type="range" min="0" max="100" value="${opts[key]}" data-opt="${key}"><output>${Number(opts[key])}</output></label>`).join('')}
   ${flags.filter(([k])=>!field||k!=='keep').map(([key,a,b])=>`<label>${t(a,b)}<input type="checkbox" role="switch" data-opt="${key}" ${opts[key]?'checked':''}></label>`).join('')}
    <label>${t('船尾光迹','Wake')}<select data-opt="tail">${[['green','青波','Jade',0],...tails,...((fair.eligible()||unlocked())?[['whale','鲸光','Whalelight',0]]:[])].map(([k,a,b,cost])=>`<option value="${k}" ${cost>scores.pearl?'disabled':''} ${opts.tail===k?'selected':''}>${t(a,b)}${cost>scores.pearl?' · '+cost+t(' 珍珠解锁',' pearls'):''}</option>`).join('')}</select></label>
    <p class="note">${field?t('试玩不会写入航海日志或覆盖主线。','Sessions do not create log entries or replace campaign progress.'):t('航局只保存在本浏览器。关掉记录后，已存的日志仍可查看或在日志页清除。','Runs stay in this browser. Turning storage off keeps earlier runs until cleared in Logbook.')}</p>
    <div class="double">${btn('lang','Globe',t('Switch to English','切换到中文'))}${btn('close','Check',t('完成','Done'),'primary')}</div></div>`);
}
function voyageStart(){
  dialog('voyage',t('远航 · 五岛接力','Voyage · Five islands'),`<div class="prologue">${stamp('ship',116)}
  <p>${t('穿过五片海域。每次抵港，从三件信物里带走一件，强化之后的航行。每关刷新耐久，沉船或超时后从首岛重来。','Cross five islands. Choose a relic after each passage. Hull resets at each island. Sink or run out of turns and the voyage restarts.')}</p>
  <label>${t('航线编号','Route number')}<input id="seednum" type="number" inputmode="numeric" min="1" max="999999999" value="${Math.floor(Math.random()*899999+100000)}"></label>
  <p class="note">${t('相同编号会得到相同海图和信物选项。','The same number gives the same charts and relics.')}</p>
  ${btn('sailTrip','Compass',t('出发','Begin'),'primary')}</div>`);
}
function dailyStart(){
  const d=daily(),prior=scores.days[d.day];
  dialog('daily',t('每日挑战','Daily challenge'),`<div class="prologue">${stamp('lamp',97)}
    <h3>${pair(d.name)} · ${p2(d.id)}</h3><p>${t('每天北京时间零点更新。每日只记录最佳成绩，允许反复练习。','A fresh rotation at midnight, Beijing time. Retry freely. Only your best score counts.')}</p>
    <div class="day-stats">${stars(prior?.stars||0)}<span>${prior?.best?t('最佳 '+prior.best+' 步','Best '+prior.best+' turns'):t('今日未通关','No clear today')}</span></div>${btn('sailDaily','CalendarDays',t('挑战今日航线','Play today'),'primary')}</div>`,false,String(d.day));
}


const endWord=k=>pair(({won:['顺利抵港','Docked'],sunk:['小船沉没','Sunk'],late:['潮水已满','Out of time'],trapped:['航线封闭','Trapped'],sailing:['航行中','Sailing']})[k]);
const enemyName=k=>pair(({squid:['墨哨','Scout'],crab:['甲蟹','Crab'],warden:['海眼','Eye']})[k]);
const kindName=k=>pair(({custom:['自制海图','Custom'],daily:['每日挑战','Daily'],story:['海图','Chart'],voyage:['远航','Voyage'],practice:['演练','Practice'],sample:['模拟','Simulation']})[k]);
const rTitle=()=>field?fieldName():mode==='voyage'?`${t('远航','Voyage')} ${choices.loot.length+1}/5`:mode==='story'?pair(CHAPTERS[chart.chapter]):kindName(mode);
const isSaved=()=>['story','daily','voyage'].includes(mode);
function record(){
  return {rules:RULES,id:logId,kind:mode,level:chart.id,spec:L.spec,par:chart.par,
    commands:[...commands],result:s.status,assists:assists.slice(0,128),ended:s.status==='sailing'?0:Date.now()};
}
function snapshot(){
  if(!opts.keep||!isSaved()||s.status!=='sailing')return;
  warnStore(setStore(keys.stage,{...record(),trip:choices,day:chart.day}));
}
function requestOpen(x,m='story',trip=null){
  const a=savedRound();
  if(a&&opts.keep&&(a.record.commands.length||a.trip?.loot?.length)){
    restartFor=()=>begin(x,m,trip);
    return dialog('replace',t('开始新航线？','Set out again?'),`<p class="lede">${t('将替换尚未完成的','This replaces the unfinished run on ')}「${nameFor(a.record)}」 · ${a.record.commands.length} ${t('步。已取得的星星和珍珠会保留。','turns. Stars and pearls are safe.')}</p><div class="double">${btn('resume','Play',t('继续原航线','Resume'))}${btn('replace','Compass',t('开始新的','Start new'),'primary')}</div>`);
  }
  begin(x,m,trip);
}
function tripChart(trip){
  const k=trip.loot.length,a=byId(expedition(trip.seed).ids[k]),spec=adjust(a.spec,kit(trip.loot));
  return {...a,spec};
}
function resume(){
  const x=savedRound();if(!x)return home();
  const kind=x.record.kind;
  begin({...byId(x.record.level),spec:x.record.spec,day:x.day},kind,x.trip,x.record);
}
function customChart(r) {
  return {id:0,chapter:0,name:['自由海域','Open sea'],spec:r.spec,par:r.par||r.spec.limit,
    story:['这是在潮镜编辑器绘制的海图。','A chart from the TideLens editor.'],
    tip:['收齐全部灯，击破海眼，再停上灯塔。可以在潮镜中修改这张海图。','Find the lights, defeat the eye, then dock. Edit this chart in TideLens.']};
}
function begin(x,m='story',trip=null,rec=null){
  teardown();page='play';document.body.dataset.page=page;sky.run('play');
  mode=m;chart=x;choices=trip;logId=rec?.id||localId();endRecord=null;
  L=compile(x.spec);commands=rec?.commands.slice()||[];assists=rec?.assists.slice()||[];
  undoCount=assists.filter(a=>a[1]==='undo').length;
  s=run(L,commands).end;boost=false;forecast=false;hint=null;hover=hold=null;lastDetail='';moves=null;face=false;landmark=0;
  sound.theme(chart.id>=7||m==='voyage'?'surge':'harbour');
  view();snapshot();
  if(!legal(L,s).length)dialog('blocked',t('没有出海的路','Passage blocked'),`<p class="lede">${t('起点周围全是障碍。请回到编辑器调整。','All routes are closed. Revise the starting point in the editor.')}</p><a class="primary" href="./lab/#editor">${t('打开编辑器','Open editor')}</a>`);
}
function view(){
  if(ro)ro.disconnect();ro=null;
  app.innerHTML=`<section class="voyage-screen">
    <header class="play-top"><div class="port-brand">${mark()}<span></span>${field?'':btn('map','Map',t('选关','Charts'),'quiet')}</div>
      <div class="now"><small>${rTitle()}</small><h2>${chart.id?p2(chart.id)+'　':''}${pair(chart.name)}</h2></div>
      ${toolbar()}</header>
    <div class="sea-layout">
      <aside id="ledger" class="glass"></aside>
      <div class="main-board">
        <div class="callout" id="callout" aria-live="polite"></div>
        <div class="tableau" id="tableau">
          <canvas id="boardShade" aria-hidden="true"></canvas>
          <canvas id="board" aria-hidden="true"></canvas>
          <div id="cells" role="group" aria-label="${t('选择可抵达的海格','Choose a reachable cell')}"></div>
        </div>
        <div class="chart-legend" id="legend"></div><button class="helm-tip" data-do="story" id="helmTip"></button>
      </div>
      <aside id="navigator" class="glass"></aside>
    </div>
    <div class="bottom-controls"><div class="portside">
      ${dotBtn('pause','Pause',t('暂停','Pause'))}
      ${field?'':btn('restart','RotateCcw',t('重开','Restart'),'quiet')}
    </div>
    <div id="skills"></div>
    <div class="starboard">${btn('story','ScrollText',t('海域情报','Field notes'),'quiet')}${dotBtn('full',document.fullscreenElement?'Minimize':'Maximize',t('全屏切换','Full screen'))}</div>
    </div></section>`;
  canvas=$('#board');geom=null;boardClock=0;
  ro=new ResizeObserver(resizeBoard);ro.observe(canvas);
  refresh();resizeBoard();spritesLoaded.then(scheduleDraw);
}
function resizeBoard(){
  if(page!=='play'||!canvas?.isConnected)return;
  geom=surface(canvas,Math.min(2,window.innerWidth>1700?1.5:2));positionTargets();scheduleDraw();
}
const nextHelp=()=>{
  if(hint!=null)return aim(hint);
  if(mode!=='story'||chart.id!==1||s.status!=='sailing')return null;
  const targets=['D3','D5','D7'].map(cell);
  for(const a of targets){
    if(L.light[a]&&(s.lit&L.light[a]))continue;
    return valid(L,s,code(a,boost))?a:null;
  }return null;
};
// Keep the broad shadow separate from the moving Canvas. Rebuild only with
// the board geometry. The shadow is decorative and never used for hit tests.
function shadeBoard(source,space){
  const layer=$('#boardShade');
  if(!layer||space.shaded)return;
  const scale=Math.min(.5,1024/space.w,1024/space.h);
  const sw=Math.max(1,Math.round(space.w*scale)),sh=Math.max(1,Math.round(space.h*scale));
  layer.width=sw;layer.height=sh;
  const c=layer.getContext('2d');if(!c)return;
  c.save();c.shadowBlur=44*scale;c.shadowColor='rgba(1,20,32,.36)';
  c.shadowOffsetX=sw*2;c.shadowOffsetY=8*scale;
  c.drawImage(source,-sw*2,0,sw,sh);c.restore();
  space.shaded=true;
}
function draw(now=performance.now()){
  if(!canvas||!geom||page!=='play')return;
  const {ctx,w,h}=geom;
  paint(ctx,w,h,L,s,{cacheTiles:true,move:moves,boost,guide:nextHelp()??-1,forecast,hover,flip:face,ink:opts.ink,labels:opts.labels,tail:opts.tail},opts.reduce?.6:now/1000);
  if(!geom.shaded)shadeBoard(canvas,geom);
}
function animate(now) {
  request=0;if(page!=='play'||!canvas?.isConnected||document.hidden||!geom)return;
  if(moves){
    moves.p=opts.reduce?1:Math.min(1,(now-moves.start)/moves.length);
    if(moves.p>=1){finishMove();return}
  }
  if(moves||opts.reduce||now-boardClock>=1000/28||!boardClock){draw(now);boardClock=now}
  if(moves||!modal.open&&!opts.reduce)scheduleDraw(false);
}
function scheduleDraw(soon=true){
  if(page!=='play'||!canvas||!geom)return;
  if(soon===true)boardClock=0;
  if(!request)request=requestAnimationFrame(animate);
}
function positionTargets(){
  if(!geom)return;
  const {u,points}=geom.layout;
  for(const el of $$('[data-step]')){
    const {x,y}=points[aim(+el.dataset.step)];
    Object.assign(el.style,{left:x+'px',top:y+'px',width:(u*1.72)+'px',height:(u*1.99)+'px'});
  }
}
function moveText(x,full=false){
  const f=[];
  if(x.got)f.push(t('灯 +','Lights +')+x.got);
  if(x.chest)f.push(t('拾得宝箱','Chest'));
  if(x.dealt)f.push(t('炮击 ','Hit ')+x.dealt);
  if(x.kills)f.push(t('击破 ','Defeated ')+x.kills);
  if(x.harm)f.push(t('耐久 −','Hull −')+x.harm);
  if(x.boosted&&x.shots)f.push(t('抵挡 ','Blocked ')+x.shots);
  if(x.next.status!=='sailing')f.push(endWord(x.next.status));
  if(!f.length&&full)f.push(t('安全航行','Safe passage'));
  return f.join(' · ');
}
function targets(){
  if(!$('#cells'))return;
  const a=legal(L,s,boost?'boost':'normal');
  $('#cells').innerHTML=a.map(k=>{
    const x=preview(L,s,k);
    return `<button tabindex="0" data-step="${k}" aria-label="${t('驶向 ','Sail to ')}${label(x.at)} · ${x.path.length} ${t('格','cells')} · ${moveText(x,true)}" class="hex-button"></button>`;
  }).join('');
  positionTargets();
}
const infoIcon=(i,n,typ='')=>`<span class="count ${typ}">${I(i,17)} ${n}</span>`;
const gauge=(n,max,ico,c)=>`<span class="gauge ${c}" aria-label="${n}/${max}">${Array.from({length:max},(_,j)=>`<i class="${j<n?'full':''}">${I(ico,17,j<n)}</i>`).join('')}</span>`;
const taskLine=(done,txt,img)=>`<div class="task ${done?'complete':''}">${stamp(img,34)}<span>${txt}</span>${I(done?'CircleCheck':'Circle',18)}</div>`;
function updateLedger(){
  const e=L.enemies.filter(e=>e.boss);
  const left=L.limit-s.turn,lit=bitCount(s.lit);
  $('#ledger').innerHTML=`<div class="ledger-stat">
    <div class="clock ${left<=2?'danger':''}">${I('Hourglass',21)}<div>${t('剩余回合','Turns left')}<div><strong>${left}</strong> / ${L.limit}</div></div></div>
    <div class="strip"><div class="life ${L.hp>4?'many':''}"><span>${t('耐久','Hull')}</span>${gauge(s.hp,L.hp,'Heart','heart')}</div>
    <div class="life"><span>${t('潮能','Charge')}</span>${gauge(s.energy,2,'Zap','electric')}</div></div></div>
    <div class="task-list">
      <h3>${t('本关目标','Objectives')}</h3>
      ${taskLine(lit===L.lights.length,t('收灯 ','Lights ')+lit+' / '+L.lights.length,'lamp')}
      ${e.length?taskLine(!L.enemies.some((v,j)=>v.boss&&s.health[j]),t('击破海眼','Defeat the eye'),'warden'):''}
      ${taskLine(s.status==='won',t('抵达灯塔','Dock at beacon'),'port')}
      <div class="star-note">${I('Star',15,true)}${t('无伤且 '+chart.par+' 步内抵港','Full hull in ≤ '+chart.par+' turns')}</div>
    </div>`;
  updateGuidance(lit);
}
function updateGuidance(lit=bitCount(s.lit)){
  const objective=s.status!=='sailing'?endWord(s.status):ready(L,s)?t('停在灯塔，带灯归港','Dock at the beacon'):s.lit===L.all?
    t('击破海眼，再归港','Defeat the eye, then dock'):t('收集海灯','Collect lights')+' '+lit+'/'+L.lights.length;
  let guidance='';
  if(hint!=null)guidance=t('建议航向 ','Suggested ')+label(aim(hint))+(chargeMove(hint)?t(' · 乘潮',' · Surge'):'');
  else if(hold!==null)guidance=t('再次点击 ','Tap ')+label(aim(hold))+t(' 确认',' again to confirm');
  else if(mode==='story'&&chart.id===1&&nextHelp()!=null)guidance=s.turn===0?t('点击发光的灯，向右走两格','Tap the bright lantern two cells to the right'):s.lit===L.all?t('最后一步，点击灯塔','Tap the beacon to dock'):t('再收一盏，沿途经过也算','Sweep up the next light');
  else if(boost)guidance=t('乘潮中 · 免伤，航程和炮力各 +1','Surge · shield, +1 range and fire');
  else if(hover!=null&&valid(L,s,hover))guidance=label(aim(hover))+' · '+moveText(preview(L,s,hover),true);
  else if(chart.id===3&&s.turn===0)guidance=t('红纹会受伤，停在墨哨旁可开炮','Avoid red. Land beside the scout to fire.');
  else if(field?.arm==='B'&&s.turn===0)guidance=objective+t(' · 宝箱可跳过',' · Chest optional');
  else guidance=objective;
  $('#callout').innerHTML=`<span class="${hint!=null||boost?'is-boost':''}">${I(hint!=null?'Lightbulb':boost?'Zap':ready(L,s)?'Anchor':'Compass',19)}${guidance}</span>`;
}
function readout(){
  const x=hover==null?null:preview(L,s,hover);
  const name=x?t('预览 · ','Preview · ')+label(x.at):t('领航提示','Navigator');
  return `<h3>${I('Compass',18)} ${name}</h3><div class="readout">
    ${x?`<div class="plot"><div>${label(s.at)} <span>·</span> ${label(x.at)}　${x.path.length} ${t('格','cells')}</div><strong class="${x.harm?'hurt':'ok'}">${moveText(x,true)}</strong><div>${infoIcon('Heart',x.next.hp,'heart')+infoIcon('Zap',x.next.energy,'electric')+infoIcon('Hourglass',L.limit-x.next.turn)}</div></div>`:`<p>${boost?t('乘潮能挡住本次所有反击，直航范围和火力各加一。','Surge blocks attacks and adds one to range and power.'):pair(chart.tip)}</p>`}
    </div>`;
}
function updateNav(){
  const dangerList=L.enemies.map((e,j)=>[e,s.health[j]]).filter(([e,h])=>h>0);
  $('#navigator').innerHTML=`<div id="liveCourse">${readout()}</div><div class="nearby">${dangerList.length?
      dangerList.map(([e,h])=>`<div>${stamp(e.kind,35)}<span>${enemyName(e.kind)} <em>${label(e.at)}</em></span><b>${h}</b></div>`).join(''):
      `<div>${stamp(L.chest<0?'tree':'chest',40)}<span>${L.chest<0?t('风平浪静','Clear waters'):s.loot?t('已拾取宝箱','Chest collected'):t('宝箱可选','Optional chest')}</span></div>`}
    </div><div class="last">${lastDetail||t('直航 1–'+L.reach+' 格','Sail 1–'+L.reach+' cells')}</div>`;
  $('#legend').innerHTML=`<span><i></i>${t('可到达','In reach')}</span>${dangerList.length?`<span class="red"><i></i>${t('反击区','Threat')}</span>`:''}${forecast?`<span class="future"><i></i>${t('下回合威胁','Next threat')}</span>`:`<span class="quiet-detail">${lastDetail||t('点击亮格航行','Tap a glowing tile')}</span>`}`;
  $('#helmTip').innerHTML='<span>'+I('Compass',20)+'</span><span>'+pair(chart.tip)+'</span>';
  signs();
}
function actions(){
  let a=btn('undo','Undo2',t('撤回','Undo')+' '+Math.max(0,2-undoCount),'skill',commands.length&&undoCount<2?'':'disabled');
  a+=btn('hint',hintWorker?'Hourglass':'Lightbulb',hintWorker?t('计算中','Solving'):t('提示','Hint'),'skill',hintWorker?'disabled':'');
  if(field)a='';
  if(L.enemies.length)a+=btn('forecast','Eye',t('预判','Forecast'),'skill '+(forecast?'on':''),'aria-pressed="'+forecast+'"');
  a+=btn('boost','Zap',(boost?t('取消乘潮','Cancel'):t('乘潮','Surge'))+` <small>${s.energy}/2</small>`,'skill surge '+(s.energy===2?'charged ':'')+(boost?'on':''),'aria-pressed="'+boost+'" aria-disabled="'+(s.energy<2)+'"');
  $('#skills').innerHTML=a;
}
function refresh(){
  if(page!=='play')return;
  updateLedger();updateNav();actions();targets();scheduleDraw();signs();
}



function stopHint(){
  if(hintWorker)hintWorker.terminate();hintWorker=null;hint=null;
}
function toggleBoost(){
  if(s.energy<2)return message(t('每盏灯积蓄 1 点潮能，满 2 点可乘潮。','Each light adds one charge. Surge at two.'));
  boost=!boost;stopHint();hold=hover=null;sound.cue(boost?'surge':'button');refresh();
}
function showStep(u,persist=false){
  if(page!=='play'||locked||modal.open||!opts.confirm&&hold!=null)return;
  if(hold!==null&&!persist)return;
  if(u!=null&&!valid(L,s,u))return;
  hover=u;updateGuidance();$('#liveCourse').innerHTML=readout();scheduleDraw();
}
function go(a){
  if(locked||modal.open||!valid(L,s,a))return;
  if(opts.confirm&&hold!==a){hold=a;showStep(a,true);return}
  locked=true;hold=hover=null;stopHint();message('');
  const f=preview(L,s,a);
  face=GRID[f.at].x<GRID[s.at].x;
  moves={p:0,start:performance.now(),length:345+59*f.path.length+(f.hits.length||f.shots?184:0),detail:f,a};
  sound.cue(f.boosted?'surge':'turn');
  if(f.got||f.chest)sound.cue('collect');
  if(f.dealt)sound.cue('shot');
  if(f.harm)sound.cue('hit');
  $('#cells').innerHTML='';$('#tableau').classList.add('moving');
  if(opts.reduce)finishMove();else scheduleDraw();
}
function finishMove(){
  if(!moves)return;
  const {a,detail:f}=moves;
  commands.push(a);s=f.next;lastDetail=moveText(f,true);moves=null;boost=false;locked=false;
  $('#tableau')?.classList.remove('moving');
  if(f.harm&&!opts.reduce)$('#tableau')?.animate([{translate:'-3px -3px'},{translate:'4px 2px'},{translate:'-4px 3px'},{translate:'0 0'}],{duration:183});
  refresh();draw();
  if(s.status==='sailing'){
    snapshot();
    if(s.energy===2&&chart.id!==1&&!landmark&&L.enemies.length){landmark=1;message(t('潮能已满 · 乘潮时免伤','Fully charged · Surge blocks attacks'))}
    return;
  }
  finish();
}
function undo(){
  if(locked||!commands.length||undoCount>=2||s.status==='won')return;
  const settled=s.status!=='sailing';
  if(settled)logId=localId();
  closeDialog();stopHint();clearTimeout(timer2);endRecord=null;locked=false;undoCount++;
  commands.pop();s=run(L,commands).end;
  assists.push([s.turn,'undo']);boost=false;hover=hold=null;lastDetail=t('已撤回一步','One turn rewound');face=false;
  sound.cue('undo');refresh();snapshot();
}
function getHint(){
  if(locked||hintWorker||s.status!=='sailing')return;
  hold=hover=null;let key=epoch,count=commands.length;
  function display(ans) {
    if(key!==epoch||count!==commands.length||locked)return;
    stopHint();
    if(ans.a!=null&&valid(L,s,ans.a)){
      hint=ans.a;boost=chargeMove(hint);
      assists.push([s.turn,'hint']);snapshot();
      message(t('沿亮框航行，还可用 '+ans.steps+' 步抵港','Follow the gold rim. '+ans.steps+' turns to dock.'));
    }else message(ans.status==='impossible'?t('当前位置已无法抵港。试试撤回一步。','No route from here. Try rewinding.'):t('搜索到了上限，请尝试其他航向。','Search limit reached. Try another route.'),4100);
    refresh();
  }
  function backup(){
    try{const a=solve(L,s,47000);display({a:a.route[0],steps:a.route.length,status:a.status})}
    catch{display({status:'error'})}
  }
  try{
    const worker=new Worker(new URL('./hint.js',import.meta.url),{type:'module'});
    hintWorker=worker;
    worker.onmessage=e=>{if(worker===hintWorker)display(e.data)};
    worker.onerror=e=>{e.preventDefault();if(worker===hintWorker)backup()};
    worker.postMessage({spec:L.spec,commands});actions();
  }catch{backup()}
}
function finish(){
  if(field){sound.cue(s.status==='won'?'win':'fail');return fieldResults()}
  endRecord=record();locked=true;payout=null;
  if(opts.keep){
    warnStore(storeLog(endRecord));
    if(getStore(keys.stage)?.id===logId)drop(keys.stage);
  }
  if(s.status==='won'){
    const star=medals(L,s,chart.par),prize=earnings(L,s);
    if(opts.keep)scores=getScore();
    const row=mode==='story'?scores.levels:mode==='daily'?scores.days:null;
    if(row){
      const id=mode==='story'?chart.id:chart.day;
      const result=updateRecord(row,id,s.turn,star,prize);
      scores.pearl=balance(scores.levels);
      if(mode==='story')payout={...result,total:scores.pearl};
      const days=Object.keys(scores.days).sort();while(days.length>60)delete scores.days[days.shift()];
    }
    if(mode==='voyage'&&choices.loot.length===4)scores.voyage=(scores.voyage||0)+1;
    if(opts.keep)warnStore(setStore(keys.scores,scores));
    sound.cue('win');
  }else sound.cue('fail');
  timer2=setTimeout(()=>{locked=false;result()},opts.reduce?16:435);
}
function result(){
  if(!endRecord)return;
  const win=s.status==='won',count=medals(L,s,chart.par),prize=earnings(L,s),more=mode==='voyage'&&choices.loot.length<4;
  const details=s.status==='sunk'?t('反击让耐久归零。贴身消灭守卫或用乘潮挡下伤害。','Return fire broke your hull. Use Surge or destroy the nearest foe first.'):s.status==='late'?ready(L,s)?t('已能归港，只差停上灯塔。','The beacon was ready. Dock before time runs out.'):t('没能及时完成目标。航行途中也可以收灯。','Time ran out. Sweep up lights along longer moves.'):t('四周都无法通行。','No passage from here.');
  let focus;
  if(!win&&undoCount<2)focus=btn('undo','Undo2',t('撤回一步','Rewind'),'primary');
  else if(!win)focus=btn('retry','RotateCcw',t('重新挑战','Try again'),'primary');
  else if(more)focus=btn('relics','Gem',t('挑选信物','Choose relic'),'primary');
  else if(mode==='story'&&chart.id!==12)focus=btn('next','Sailboat',t('下一海图','Next chart'),'primary');
  else if(['custom','practice'].includes(mode))focus=`<a href="${urlFor('lab/','edit='+token(endRecord))}" class="primary">${I('PencilRuler')} ${t('编辑海图','Edit chart')}</a>`;
  else focus=btn('map','Map',t('其他海图','More charts'),'primary');
  const report=t('复盘','Analyze');
  let payoutNote=t('仅主线珍珠计入尾迹解锁。','Only campaign pearls unlock wakes.');
  if(payout){
    const {total,gain,best}=payout;
    const open=tails.filter(x=>x[3]<=total&&x[3]>total-gain),next=tails.find(x=>x[3]>total);
    const unlocked=open.map(x=>t(x[1],x[2])).join(' / ');
    payoutNote=t('本局 '+prize+' · 本关最高 '+best+' · 累计 '+total,'Run '+prize+' · Chart best '+best+' · Total '+total);
    payoutNote+='<br>'+(open.length?t('已解锁「'+unlocked+'」，可在设置中装备。',unlocked+' unlocked. Equip it in Settings.'):
      gain===0?t('本关只记最高分，这次未增加珍珠。','Only a new best adds pearls.'):
      next?t('再得 '+(next[3]-total)+' 颗解锁「'+next[1]+'」。',(next[3]-total)+' more to unlock '+next[2]+'.'):t('已解锁全部珍珠尾迹。','All pearl wakes unlocked.'));
  }
  dialog('result',win&&mode==='voyage'&&!more?t('五岛凯旋','Voyage complete'):endWord(s.status),
   `<div class="settle ${win?'win':''}">
     ${win?stars(count):stamp('ship',76)}
     ${win?`<div class="results-mini">${[[true,t('抵达灯塔','Docked')],[s.hp===L.hp,t('全程无伤','Full hull')],[s.turn<=chart.par,t(chart.par+' 步内','Par '+chart.par)]].map(([ok,txt])=>`<span class="${ok?'yes':''}">${I(ok?'CircleCheck':'Circle',16)}${txt}</span>`).join('')}</div>`:`<p>${details}</p>`}
     <div class="receipt">${infoIcon('Hourglass',s.turn+' / '+L.limit)}${infoIcon('Heart',s.hp,'heart')}${infoIcon('Shell',payout?'+'+payout.gain:String(prize),'electric')}</div>
     <p class="note payout-note">${win?payoutNote:pair(chart.tip)}</p>
     <div class="double">${focus}${win||undoCount<2?btn('retry','RotateCcw',mode==='voyage'&&!win?t('重走五岛','New voyage'):t('再来一局','Retry')):btn('map','Map',t('其他海图','Charts'))}</div>
     <div class="result-actions">
       ${btn('watch','CirclePlay',t('回放','Replay'),'quiet')}
       <a class="quiet" href="${urlFor('lab/','track='+token(endRecord))}">${I('ChartNoAxesCombined')} ${report}</a>
       ${btn('share','Share2',t('分享','Share'),'quiet')}</div>
    </div>`,false,`${rTitle()} · ${pair(chart.name)}`);
}
function availableRelics(seed,loot){
  const q=expedition(seed),k=loot.length;
  return [...new Set([...q.choices[k],0,1,2,3,4])].filter(id=>q.ids.slice(k+1)
    .some(j=>!equalSpec(adjust(byId(j).spec,kit(loot)),adjust(byId(j).spec,kit([...loot,id]))))).slice(0,3);
}
function relics(){
  if(mode!=='voyage'||s.status!=='won'||choices.loot.length>=4)return;
  const {seed,loot}=choices,q=expedition(seed),k=loot.length;
  const all=availableRelics(seed,loot);
  dialog('relics',t('带一件信物上船','Take a relic'),`<p class="lede">${t('信物在本次远航的后续海图生效，耐久会回满。','Relics persist for the rest of this voyage. Your hull will refill.')}</p>
     <div class="relics">${all.map(i=>`<button class="relic" data-do="take:${i}">${I(['Shield','Zap','Timer','Flame','Sailboat'][i],24)}<div><b>${pair(RELICS[i].name)}</b><small>${pair(RELICS[i].text)}</small></div></button>`).join('')}</div>`,false,`${t('下一岛','Next')} · ${pair(byId(q.ids[k+1]).name)}`);
}
function pause(){
  if(field)return fieldPause();
  dialog('pause',t('稍停片刻','Paused'),`<div class="v-stack">${btn('close','Play',t('继续航行','Resume'),'primary')}
  ${btn('restart','RotateCcw',t('重新开始','Restart'))}${btn('story','ScrollText',t('海域情报','Field notes'))}${btn('prefs','Settings2',t('设置','Settings'))}${btn('map','Map',t('选择海图','Select chart'))}
  ${btn('home','Home',t('返回首页','Main menu'),'quiet')}</div><p class="note">${opts.keep&&isSaved()?t('已在当前设备尝试自动保存。','Progress saves on this device when available.'):t('本局没有自动存档。','This run does not auto-save.')}</p>`);
}
function story(){
  dialog('story',pair(chart.name),`<div class="prologue">${stamp('port',85)}<p>${pair(chart.story)}</p><p class="note">${pair(chart.tip)}</p>
    <p>${t('航程 ','Range ')+L.reach} · ${t('基础炮力 ','Power ')+(1+L.power)} · ${t('三星上限 ','Par ')+chart.par}</p>
    ${choices?`<p>№ ${choices.seed} · ${choices.loot.map(i=>pair(RELICS[i].name)).join(' / ')||t('尚无信物','No relics')}</p>`:''}
    ${btn('close','Compass',t('继续','Continue'),'primary')}</div>`,false,rTitle());
}
function retry(){
  if(mode==='voyage'&&s.status!=='won'){const trip={seed:choices.seed,loot:[]};return begin(tripChart(trip),mode,trip)}
  begin(chart,mode,choices);
}



let replay=null,replayTimer=0,logPage=0;
function logs(n=0){
  stopReplay();logPage=Math.max(0,n);
  const a=listLog(),chunk=a.slice(n*7,n*7+7);
  if(a.length&&!chunk.length&&logPage>0)return logs(n-1);
  dialog('logs',t('航海日志','Logbook'),`<p class="lede">${t('仅在此设备保留最近 120 场已结束航行。选一局，逐步回看。','The last 120 finished runs on this device. Pick one for a replay.')}</p>
  ${a.length?`<div class="log-rows">${chunk.map(({record:r,end:v})=>`<button class="log-row" data-do="log:${r.id}">
    ${I('CirclePlay',22)}<span><b>${nameFor(r)}</b><small>${kindName(r.kind)} · ${new Date(r.ended).toLocaleDateString(opts.lang==='zh'?'zh-CN':'en-US')}</small></span>
    <span>${v.turn} ${t('步','turns')}</span><em class="${v.status==='won'?'ok':'hurt'}">${endWord(v.status)}</em></button>`).join('')}</div>
    <div class="page-controls">${dotBtn('logs:'+Math.max(0,n-1),'ChevronLeft',t('上一页','Previous'),n?'':'disabled')}${n+1} / ${Math.ceil(a.length/7)}${dotBtn('logs:'+(n+1),'ChevronRight',t('下一页','Next'),a.length>(n+1)*7?'':'disabled')}</div>
    <div class="result-actions">${btn('saveLogs','Download',t('导出','Export'),'quiet')}<a class="quiet" href="./lab/#local">${I('ChartLine')} ${t('复盘','Review')}</a>${btn('clearLogs','Trash2',t('清除','Clear'),'quiet')}</div>`:
      `<div class="prologue">${stamp('chest',98)}<p>${t('这里还没有航迹。完成一局后再来看看。','No voyages yet. Come back after your first run.')}</p>${btn('map','Map',t('选择海图','Choose chart'),'primary')}</div>`}`,false,'LOCAL · '+a.length);
}
function stopReplay(){
  clearTimeout(replayTimer);replayTimer=0;
}
function showReplay(r,k=0,from='link'){
  if(!r)return;
  stopReplay();const a=trial(r);
  replay={...a,k,from};
  const link=urlFor('lab/','track='+token(r));
  dialog('replay',nameFor(r)+' · '+t('回放','Replay'),`<div class="re-board"><canvas id="re-canvas"></canvas></div>
    <div id="rStatus"></div>
    <div class="r-control">${dotBtn('prev','StepBack',t('上一步','Previous'))}${dotBtn('auto','Play',t('播放','Play'))}${dotBtn('after','StepForward',t('下一步','Next'))}
    <input id="scrub" type="range" min="0" max="${a.events.length}" value="${k}" aria-label="${t('航迹进度','Replay position')}"><output id="pos"></output></div>
    <div class="result-actions">
      ${from==='result'?btn('showResult','Award',t('结算','Result'),'quiet'):from==='logs'?btn('logs:'+logPage,'NotebookText',t('日志','Logs'),'quiet'):btn('imitate','Gamepad2',t('试一局','Try it'),'quiet')}
      <a href="${link}" class="quiet">${I('ChartLine')} ${t('复盘','Review')}</a>
      ${btn('share','Share2',t('分享','Share'),'quiet')}</div>`,false,kindName(r.kind)+' · '+endWord(a.end.status));
  drawReplay();spritesLoaded.then(drawReplay);
}
function drawReplay(){
  if(!replay||layer!=='replay'||!$('#re-canvas'))return;
  const {k,L:b,states,events}=replay;
  const z=states[k],a=events[k-1],el=$('#re-canvas'),{ctx,w,h}=surface(el);
  paint(ctx,w,h,b,z,{play:false,labels:opts.labels,path:states.slice(0,k+1).map(x=>x.at)},.6);
  $('#rStatus').textContent=label(z.at)+'　'+(a?moveText(a,true):t('起航','Departure'));
  $('#scrub').value=k;$('#pos').textContent=k+' / '+events.length;
  $('[data-do="prev"]').disabled=k===0;$('[data-do="after"]').disabled=k===events.length;
  const b1=$('[data-do="auto"]');b1.innerHTML=I(replayTimer?'Pause':'Play');b1.setAttribute('aria-label',replayTimer?t('暂停','Pause'):t('播放','Play'));
}
function seek(k){stopReplay();replay.k=clamp(k,0,replay.events.length);drawReplay()}
function auto(){
  if(replayTimer){stopReplay();return drawReplay()}
  if(replay.k>=replay.events.length)replay.k=0;
  const tick=()=>{
    if(layer!=='replay'||replay.k>=replay.events.length){stopReplay();return drawReplay()}
    replay.k++;sound.cue(replay.events[replay.k-1].got?'collect':'turn');
    replayTimer=replay.k===replay.events.length?0:setTimeout(tick,830);
    drawReplay();
  };
  replayTimer=setTimeout(tick,400);drawReplay();
}
async function share(){
  const rec=layer==='replay'?replay.record:endRecord;if(!rec)return;
  const link=urlFor('','replay='+token(rec)),ok=await copyLink(link);
  if(ok){
    const el=$('[data-do="share"] span');if(el)el.textContent=t('已复制','Copied');return;
  }
  const v=document.createElement('input');v.readOnly=true;v.value=link;v.className='copy-box';
  v.setAttribute('aria-label',t('复制回放网址','Copy replay link'));
  modal.querySelector('.copy-box')?.remove();$('.dialog-inner').append(v);v.select();
}
function closeLayer(){
  stopReplay();const at=layer;
  if(['fieldInvite','fieldEnd','fieldInvalid'].includes(at))return fieldExit();
  if(at==='fair'&&['#fair','#choice'].includes(location.hash)){try{history.replaceState(null,'',location.pathname+location.search)}catch{}}
  if(at==='result'){closeDialog();return home()}
  closeDialog();
  if(page==='play'&&s.status!=='sailing'&&endRecord)return result();
  if(page==='play'&&!locked)refresh();
}
function lang(){
  if(locked)return;
  const at=layer;stopReplay();opts.lang=opts.lang==='en'?'zh':'en';saveOptions();closeDialog();
  if(page==='play')view();else if(at==='fieldInvite')return fieldStart(field.ticket);else home();
  if(at==='prefs')prefs();if(at==='guide')guide();
}
function soundToggle(){
  opts.sound=!opts.sound;saveOptions();if(opts.sound){sound.warm();sound.cue('button')}
  const el=$('[data-do=sound]');
  if(el){el.innerHTML=I(opts.sound?'Volume2':'VolumeX');el.title=opts.sound?t('静音','Mute'):t('开启声音','Enable sound');el.setAttribute('aria-label',el.title);el.setAttribute('aria-pressed',!!opts.sound)}
}
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{message(t('此浏览器未启用全屏。','Full screen unavailable.'))}
}
function action(raw){
  const [doIt,v]=raw.split(':');
  if(locked&&doIt!=='sound')return;
  if(doIt!=='sound'&&doIt!=='boost')sound.cue(['guide','prefs','story','logs','map','pause'].includes(doIt)?'page':'button');
  if(!['auto','prev','after','share'].includes(doIt))stopReplay();
  if(field){
    if(['home','retry','restart','map'].includes(doIt))return fieldPause();
    if(['hint','undo'].includes(doIt))return message(t('本次试玩不提供提示或撤回','Hints and rewinds are disabled in this session'));
  }
  switch(doIt){
    case 'fieldGo':if(field&&layer==='fieldInvite')return begin(byId(taskId),'practice');return;
    case 'fieldQuit':if(field&&layer==='fieldPause')return fieldResults();return;
    case 'fieldExit':return fieldExit();
    case 'fieldFile':return fieldFile();
    case 'home':return home();
    case 'fair':return fair.open();
    case 'close':return closeLayer();
    case 'lang':return lang();
    case 'sound':return soundToggle();
    case 'guide':return guide();
    case 'prefs':return prefs();
    case 'full':return fullscreen();
    case 'map':return openMap();
    case 'voyage':return voyageStart();
    case 'daily':return dailyStart();
    case 'sailDaily':return requestOpen(daily(),'daily');
    case 'sailTrip':{
      const f=$('#seednum'),seed=f.valueAsNumber;
      if(!Number.isInteger(seed)||!f.reportValidity()){f.focus();return}
      const trip={seed,loot:[]};return requestOpen(tripChart(trip),'voyage',trip);
    }
    case 'resume':return resume();
    case 'replace':return restartFor?.();
    case 'start':if(byId(+v))requestOpen(byId(+v));return;
    case 'next':if(chart.id<12)begin(byId(chart.id+1));return;
    case 'showResult':return result();
    case 'take':{
      const trip={seed:choices.seed,loot:[...choices.loot,+v]};return begin(tripChart(trip),'voyage',trip);
    }
    case 'relics':return relics();
    case 'pause':return pause();
    case 'story':return story();
    case 'undo':return undo();
    case 'boost':return toggleBoost();
    case 'hint':return getHint();
    case 'forecast':forecast=!forecast;if(forecast){assists.push([s.turn,'forecast']);snapshot()}return refresh();
    case 'restart':if(commands.length||choices?.loot.length)return dialog('restart',t('重新开始？','Restart?'),`<p class="lede">${mode==='voyage'?t('将回到第一座岛。','Restart from the first island.'):t('当前海图的步数和已收集的灯会重置。','This chart and its lanterns will reset.')}</p><div class="double">${btn('close','Play',t('继续','Continue'))}${btn('retry','RotateCcw',t('重开','Restart'),'primary')}</div>`);
    case 'retry':return retry();
    case 'logs':return logs(Number(v)||0);
    case 'clearLogs':return dialog('clearLogs',t('清除航迹？','Clear logs?'),`<p class="lede">${t('清除本机所有回放，星星和珍珠仍会保留。此操作无法撤销。','This permanently deletes local replays. Stars and pearls are safe.')}</p><div class="double">${btn('logs','X',t('取消','Cancel'))}${btn('remove','Trash2',t('确认清除','Clear logs'),'primary')}</div>`);
    case 'remove':removeLog();return logs();
    case 'saveLogs':return download('lantern-wake-local.json',listLog().map(v=>v.record));
    case 'log':return showReplay(listLog().find(x=>x.record.id===v)?.record,0,'logs');
    case 'watch':return showReplay(endRecord,0,'result');
    case 'prev':return seek(replay.k-1);
    case 'after':return seek(replay.k+1);
    case 'auto':return auto();
    case 'share':return share();
    case 'imitate':return begin(customChart(replay.record),'custom');
  }
}
document.addEventListener('click',event=>{
  const target=event.target.closest('button');
  if(!target||target.disabled)return;
  if('step' in target.dataset)return go(+target.dataset.step);
  if(target.dataset.do)return action(target.dataset.do);
});
document.addEventListener('pointerover',e=>{
  const el=e.target.closest('[data-step]');if(!el||e.pointerType==='touch')return;
  showStep(+el.dataset.step);
});
document.addEventListener('pointerout',e=>{
  if(e.target.closest('[data-step]')&&e.pointerType!=='touch')showStep(null);
});
document.addEventListener('focusin',e=>{const el=e.target.closest('[data-step]');if(el?.matches(':focus-visible'))showStep(+el.dataset.step)});
document.addEventListener('focusout',e=>{if(e.target.closest('[data-step]')&&e.target.matches(':focus-visible'))showStep(null)});
document.addEventListener('input',e=>{
  const f=e.target;if(f.id==='scrub')return seek(+f.value);
  const k=f.dataset.opt;if(!k||!Object.hasOwn(opts,k))return;
  opts[k]=f.type==='range'?+f.value:f.type==='checkbox'?f.checked:f.value;
  if(f.type==='range')f.nextElementSibling.textContent=f.value;
  if(k==='keep'&&opts.keep&&page==='play')snapshot();
  if(k==='sound'){opts.sound=!opts.sound;soundToggle()}else saveOptions();
  scheduleDraw();
});
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,textarea,select'))return;
  if(modal.open||locked||page!=='play'||e.repeat&&!e.key.startsWith('Arrow'))return;
  const k=e.key.toLowerCase();
  if(k==='escape'){e.preventDefault();if(hold!==null){hold=null;return showStep(null)}return pause()}
  if(k==='z'||k==='h'||k===' '&&!e.target.closest('[data-do]')){e.preventDefault();return action(k==='z'?'undo':k==='h'?'hint':'boost')}
  if(k.startsWith('arrow')){
    e.preventDefault();hold=null;
    const dir={arrowright:0,arrowdown:90,arrowleft:180,arrowup:-90}[k],p=GRID[s.at],ix=e.target?.dataset?.step;
    const score=a=>{
      const q=GRID[aim(+a.dataset.step)],r=ix!=null?GRID[aim(+ix)]:p;
      const dx=q.x-r.x,dy=q.y-r.y;if(!dx&&!dy)return 1e4;
      const diff=Math.abs((Math.atan2(dy,dx)*180/Math.PI-dir+540)%360-180);
      return diff+Math.hypot(dx,dy)*10;
    };
    const next=$$('[data-step]').sort((a,b)=>score(a)-score(b))[0];
    if(next){next.focus({preventScroll:true});showStep(+next.dataset.step)}
  }
});
modal.addEventListener('cancel',e=>{e.preventDefault();closeLayer()});
modal.addEventListener('click',e=>{if(e.target===modal){const a=modal.getBoundingClientRect();if(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom)closeLayer()}});
window.addEventListener('resize',drawReplay);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopReplay();else{scheduleDraw();drawReplay()}});
document.addEventListener('fullscreenchange',()=>{const b=$('[data-do=full]');if(b)b.innerHTML=I(document.fullscreenElement?'Minimize':'Maximize')});
function route(){
  const hash=location.hash.slice(1),a=new URLSearchParams(hash),lv=+new URLSearchParams(location.search).get('level');
  home();
  if(a.has('field'))return fieldStart(a.get('field'));
  if(a.has('chart')||a.has('replay')){
    try{
      if(a.has('chart'))return begin(customChart(fromToken(a.get('chart'))),'custom');
      return showReplay(fromToken(a.get('replay')));
    }catch{message(t('这条航迹无法读取，请核对完整链接。','Invalid replay. Check that the full link was copied.'),4600);return}
  }
  if(hash==='map')return openMap();
  if(hash==='logs')return logs();
  if(hash==='fair')return fair.open();
  if(hash==='choice')return fair.open(true);
  if(hash==='daily')return dailyStart();
  if(byId(lv))return requestOpen(byId(lv));
}
window.addEventListener('storage',ev=>{if(ev.key===keys.scores)scores=getScore()});
window.addEventListener('hashchange',route);
saveOptions();route();



// A facilitated, voluntary playtest. Its run never uses the campaign journal.
// Only choosing "Download" creates a return file, including on an early exit.
function fieldName(){return field.demo?t('预览 · ','Preview · ')+field.arm:t('单局试玩','Playtest')}
function fieldStart(ticket){
  try{
    const demo=['previewA','previewB'].includes(ticket);
    field={ticket,demo,...(demo?{arm:ticket.slice(-1)}:parseInvitation(ticket))};
  }catch{
    return dialog('fieldInvalid',t('邀请链接有缺失','Incomplete invitation'),`<p class="lede">${t('请向邀请人核对完整链接。没有开始试玩。','Ask the host to check the full link. No playtest has started.')}</p>${btn('fieldExit','Home',t('回到首页','Home'),'primary')}`)
  }
  dialog('fieldInvite',t('带五盏灯回家','Bring five lights home'),`<div class="prologue">
    ${stamp('lamp',78)}
    <p>${t('点发光的海格直航。沿途收灯，停在海眼旁会自动开炮。击破海眼后，带齐五盏灯停到灯塔。','Tap a glowing tile to sail. Collect lights on your path. Land beside the eye to fire automatically. Defeat it and dock at the beacon with all five lights.')}</p>
    <div class="f-brief"><b>${I('Compass',18)} ${t('一次航行 · 最多 15 步','One voyage · Up to 15 turns')}</b>
    <p>${t('这是一次关卡引导测试。没有提示或撤回，可以在暂停菜单里提前结束。不会覆盖存档。','This tests the game’s instructions. Hints and rewinds are disabled. End early from Pause. Your campaign save is safe.')}</p>
    <p>${field.demo?t('这是预览模式，无法生成回执，也不会计入任何研究。','Preview only. No return file or study entry will be created.'):t('自愿参加。结束后可自行下载回执并交给邀请人。文件仅含随机编号、分组、走法、结局及可选回答，不含姓名或时间。游戏不会自动发送回执。','Participation is voluntary. After your run you may download and give the host a file containing random codes, group, moves, outcome and an optional answer. No name or time is recorded. Nothing is sent automatically.')}</p></div>
    ${btn('fieldGo','Sailboat',field.demo?t('预览本局','Preview round'):t('同意并开始试玩','Agree and play'),'primary')}
    <div class="double">${btn('lang','Languages',t('English','中文'),'quiet')}${btn('fieldExit','Home',t('先不参加','Decline'),'quiet')}</div></div>`,false,fieldName()+'  /  F1')
}
function fieldPause(){
  dialog('fieldPause',t('靠岸休息','Take a break'),`<p class="lede">${t('结束后可以保留这次未走完的经历。直接离开将舍弃本局。','End now to keep a partial run, or leave to discard it.')}</p>
    <div class="v-stack">${btn('close','Play',t('继续航行','Resume'),'primary')}
    ${btn('fieldQuit','Anchor',t('提前结束','End early'))}${btn('fieldExit','Home',t('放弃并离开','Discard and leave'),'quiet')}</div>`,false,fieldName());
}
function fieldResults(){
  const status=s.status==='sailing'?t('提前结束','Ended early'):endWord(s.status);
  dialog('fieldEnd',status,`<div class="prologue">${stamp(s.status==='won'?'port':'ship',76)}
    <p>${t('本次共航行 ','You sailed for ')+s.turn+t(' 步。感谢你参与试玩。',' turns. Thanks for playing.')}</p>
    <label class="f-question"><span>${t('你认为通关一定要开宝箱吗？','Must you open the chest to win?')}</span>
    <select id="fieldAnswer">${[['skip','跳过','Skip'],['yes','是','Yes'],['no','否','No'],['unsure','不确定','Not sure']].map(([k,a,b])=>`<option value="${k}">${t(a,b)}</option>`).join('')}</select></label>
    <p class="note">${field.demo?t('预览不会生成文件或增加回收数。','Preview only. No file or study entry is created.'):t('如愿意反馈，请下载 JSON 文件，再自行交给邀请人。文件含随机编号、分组、走法、结局和上面的选择。没有自动上传。','To share feedback, download the JSON file and send it to your host. It contains random codes, group, moves, outcome and your selection. No automatic upload.')}</p>
    <div class="v-stack">${field.demo?'':btn('fieldFile','Download',t('下载本局回执','Download return file'),'primary')}
    ${btn('fieldExit','Home',t('离开试玩','Leave session'),field.demo?'primary':'quiet')}</div>
    </div>`,false,fieldName()+'  /  F1');
}
function fieldFile(){
  if(!field||field.demo||layer!=='fieldEnd')return;
  download('TideLens-F1-'+field.key+'.json',replyFor(field.ticket,commands,$('#fieldAnswer').value));
  message(t('已请求下载。本局未自动提交。','Download requested. Nothing has been sent.'));
}
function fieldExit(){
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  home()
}
