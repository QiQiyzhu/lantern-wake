import {icon} from '../lib/icons.js';
import {urlFor} from '../lib/records.js';
const $=x=>document.querySelector(x),film=$('video'),start=$('#start');
const clips=['../tales/chest.mp4','../tales/chest-en.mp4'];
const posters=['../tales/chest.webp','../tales/chest-en.webp'];
const cues=[
 [0,'面前有个宝箱，先拿吗？','Take the chest?','第 12 关，必须在 15 步内带回五盏海灯、击退海眼，停靠灯塔。宝箱是可选目标。','Collect five lights, beat the warden and dock in 15 turns. The chest is optional.'],
 [4,'两艘船同步出发','Same seed, two routes','固定发布版和种子 20261344。逐灯脚本先乘潮到 F1，15 步超时。只把第一步改成航行到 B1，沿用原脚本，14 步通关。','The Collector pilot surged to F1 and timed out at turn 15. Force a normal move to B1 on the same released chart and seed 20261344, then let that pilot finish. It docks in 14.'],
 [17.5,'同一格，换一个动作','Same hex, different action','B 船在第 10 步也拿到了宝箱。若改为乘潮到 B1，反而超时。12 种合法开局中，普通航行到 B1 或 C1 能赢。','Boat B also picked up the chest on move 10. A surge to B1 runs late. Only two of 12 opening moves win here, sailing normally to B1 or C1.'],
 [22.5,'把改法用到 18,432 对模拟','Check 18,432 pairs','发生分歧时，强制用一次初稿指令。139 局转胜，437 局转败，净少赢 298 局。另一组 512 个种子也少赢 336 局。','Force the draft move at the first command difference. It restores 139 wins but costs 437, a net loss of 298. Testing 512 new seeds gives a net loss of 336.'],
 [29,'第 11 关，轮到你了','Your turn on chart 11','第 11 关，种子 20261246，避险脚本第 5 步从 E4 改到 C5，通关变超时。可在推演页面接手，试走自己的路线。','On chart 11 the Cautious pilot loses a win when move five goes to C5 instead of E4. Open the experiment and take control.']
];
let english=location.hash==='#en',last=-1;
const t=(a,b)=>english?b:a;
function paint(){
  const i=Number(english);
  document.documentElement.lang=t('zh-CN','en');
  document.title=t('宝箱拿早了？ · 灯潮航线','Too Soon for Treasure? · Lantern Wake');
  $('.Brand span').textContent=t('灯潮航线','Lantern Wake');
  $('#lab').innerHTML=icon('ChartSpline',17)+t('潮镜分析台','TideLens');
  $('#language').textContent=t('EN','中文');
  film.controls=false;film.poster=posters[i];film.src=clips[i];
  $('#dub').textContent=t('译制室 · 试听英文配音','Dubbing room · Compare audio');
  $('#dub').href=t('./dub/','./dub/?lang=en');
  const save=$('#mp4');save.href=clips[i];save.textContent=t('下载短片 MP4','Download MP4');
  save.download=t('一手之差.mp4','One-move-apart.mp4');
  film.setAttribute('aria-label',t('灯潮航线同步复盘，背景音乐和游戏音效','Lantern Wake synchronized replay with music and game audio'));
  start.innerHTML=icon('Play',25,true);start.setAttribute('aria-label',t('播放短片','Play video'));start.hidden=false;
  $('.eyebrow').textContent=t('游戏实机复盘     /     34 秒','GAMEPLAY STUDY     /     34 SEC');
  $('h1').textContent=t('宝箱拿早了？','Too soon for treasure?');
  $('.summary').textContent=t('同一张海图，同一个逐灯脚本。只换一个指令，两艘船都拿到了宝箱，只有一艘赶得及靠岸。','The same chart. The same Collector pilot. Change one move. Both boats find the chest, but only one makes it home.');
  $('#cuts').setAttribute('aria-label',t('跳到视频片段','Jump to a chapter'));
  $('#cuts').innerHTML=cues.map((c,n)=>`<button data-n="${n}"><span>00:${String(Math.floor(c[0])).padStart(2,'0')}</span>${c[i+1]}${icon('Play',13,true)}</button>`).join('');
  $('#play').innerHTML=icon('ShipWheel',18)+t('亲手改第一步','Change one move');
  $('#counter').innerHTML=t('试试第 11 关反例','Try chart 11')+icon('ChevronRight',16);
  const path='helm/'+(english?'?lang=en':'');
  $('#play').href=urlFor(path);
  $('#counter').href=urlFor(path,'lv=11&bot=1&seed=20261246');
  $('#method').textContent=t('使用游戏引擎逐帧重放，对照固定脚本。所有统计均来自模拟。画面、剪辑和声音制作有 AI 辅助。','Rendered with the game engine. Metrics describe scripted simulations. Visuals, editing and sound are AI-assisted.');
  $('summary').textContent=t('阅读文字版','Read the transcript');
  $('.captions').innerHTML=cues.map(c=>`<p><b>${c[i+1]}</b>${c[i+3]}</p>`).join('');
  $('#paper').textContent=t('试验设计与局限','Study design');
  $('#raw').textContent=t('分组数据 JSON','Grouped data · JSON');
  last=-1;active();
}
function active(){
  let index=cues.reduce((n,c,j)=>film.currentTime+.008>=c[0]?j:n,0);
  if(last!==index){last=index;document.querySelectorAll('[data-n]').forEach((b,i)=>b.setAttribute('aria-current',i===index?'true':'false'))}
}
function run(){
  film.controls=true;
  film.play().catch(()=>{start.hidden=true});
}
film.addEventListener('click',()=>{if(!film.controls)run()});
film.addEventListener('playing',()=>{start.hidden=true;film.controls=true});
film.addEventListener('ended',()=>{start.hidden=false});
film.addEventListener('timeupdate',active);
start.addEventListener('click',run);
$('#language').addEventListener('click',()=>{location.hash=english?'zh':'en'});
window.addEventListener('hashchange',()=>{
  const pos=film.currentTime,go=!film.paused;
  english=location.hash==='#en';paint();
  if(pos>0){film.currentTime=pos;film.controls=true;start.hidden=true}
  if(go)run();
});
$('#cuts').addEventListener('click',e=>{
  const b=e.target.closest('button[data-n]');
  if(!b)return;film.currentTime=cues[+b.dataset.n][0];active();run();
  if(matchMedia('(max-width: 749px)').matches)film.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
});
paint();
