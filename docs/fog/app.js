import {icon as I} from '../lib/icons.js';
import {csv,download} from '../lib/records.js';
import {createSound} from '../game/sound.js';
import {packs,routes,craft,decisions,done,spaces,sailing,isFairWind,orders} from '../lib/festival.js';
import {example,scenarios,frontKey,buildWorld,playthrough,classify} from '../lib/fog.js';
import {ship,sea,startSea} from './tide.js';

const $=s=>document.querySelector(s),home=$('#canvas'),header=$('#top'),manual=$('#manual');
const audio={sound:false,fx:72,music:18};
const sound=createSound(audio);
const n=x=>x.toLocaleString('en-US');
const lang=()=>en?'en':'zh-CN';
const t=(a,b)=>en?b:a;
const nm=id=>t(['空格','灯纸','方灯','锦鲤灯','楼阁灯','扇贝','海螺','风铃','星盘'][id],['Empty','Silk','Lamp','Koi','Pagoda','Shell','Conch','Chime','Astrolabe'][id]);
const side=q=>q?t('东渡','East'):t('西渡','West');
const letter=i=>i?t('乙','B'):t('甲','A');
const unit=d=>t(d+' 步',d+(d===1?' step':' steps'));
const url=(r='')=>'#'+(en?'en/':'')+(r||'start');
const item=(id,cls='')=>`<i aria-hidden="true" class="goods ${cls}" style="--ix:${(id-1)%3*50}%;--iy:${Math.floor((id-1)/3)*50}%"></i>`;
const allItems=(arr,labels=true)=>arr.map(x=>`<span class="cargo">${item(x)}${labels?`<span>${nm(x)}</span>`:''}</span>`).join('');
const combo=(arr)=>arr.map(nm).join(t('、',', '));
const icon=(id,g,txt,att='')=>`<button class="icon" data-do="${id}" aria-label="${txt}" title="${txt}" ${att}>${I(g,19)}</button>`;
const stepBtn=(id,g,txt,c='muted',att='')=>`<button data-do="${id}" class="btn ${c}" ${att}>${I(g,18)}${txt}</button>`;
const link=(r,g,txt,c='muted')=>`<a href="${url(r)}" class="btn ${c}">${I(g,18)}${txt}</a>`;
const get=async name=>{
  const res=await fetch(new URL('../data/'+name+'.json',import.meta.url));
  if(!res.ok)throw Error('Missing resource');
  return res.json();
};
let data=null,en=false,route='',view='',level=0,lane=0,seen=-1,stopWaves=()=>{},timer=0,notice=0,film=null,frame=0,hand=null,shift=-1,friction=0.2;
function hint(s){
  const p=$('#toast');p.textContent=s;p.classList.add('on');clearTimeout(notice);
  notice=setTimeout(()=>p.classList.remove('on'),2600);
}
function soundLabel(){return audio.sound?t('关闭声音','Mute audio'):t('开启声音','Enable sound')}
function nav(){
  document.documentElement.lang=lang();
  document.title=t('雾港试航 · 灯潮航线','Fog Harbor · Lantern Wake');
  header.innerHTML=`<a class="home" href="../" aria-label="${t('回到灯潮航线','Back to Lantern Wake')}"><img src="../assets/wake.svg" alt=""><span>${t('灯潮航线','Lantern Wake')}</span></a>
    <nav aria-label="${t('章节','Chapters')}">${[
      ['start','Sailboat',t('雾港试航','The choice'),'intro'],
      ['pilot','Bot',t('模型实录','AI replay'),'watch'],
      ['report','ChartColumn',t('排班实验','Findings'),'report']
    ].map(([r,g,label,k])=>`<a href="${url(r)}" ${view===k||view==='result'&&k==='intro'?'aria-current="page"':''}>${I(g,17)}${label}</a>`).join('')}</nav>
    <div class="prefs">${icon('rules','CircleHelp',t('玩法说明','How to play'))}${icon('audio',audio.sound?'Volume2':'VolumeX',soundLabel(),`aria-pressed="${audio.sound}"`)}<button class="lang" data-do="lang" aria-label="${t('Switch to English','切换到中文')}">${t('EN','中文')}</button></div>`;
}
function openClip(play=false){
  if(timer){halt();arena()}
  const title=t('三船一步 · 30 秒','Three boats · 30s · Chinese');
  manual.classList.add('film-dialog');
  manual.innerHTML=`<div class="heading"><h2 id="manual-title">${title}</h2>${icon('close','X',t('回到实录','Back to replay'))}</div>
    <video playsinline controls preload="metadata" aria-label="${title}" aria-describedby="clip-caption"></video>
    <details id="clip-caption"><summary>${t('短片文字版','English summary')}</summary>
    <p>${t('首单交付后，模型只能看见当前船只和货物总表。它连卸三艘西渡船，只花了 1 步。第二手改卸东渡，最优总成本就从 15 变成 16。实录共 22 次操作，其中 7 次不计步。单次试航不能用来推算胜率。','After the first delivery, Codex could see the front boats and the cargo totals. Unloading West three times cost just one step. Changing the second pick to East raises the best final cost from 15 to 16. The actual run took 22 moves, seven of them free. One run cannot estimate a win rate.')}</p></details>`;
  const v=manual.querySelector('video');
  v.src='../tales/fog.mp4';
  manual.showModal();
  if(play)v.play().catch(()=>{});
}
manual.addEventListener('close',()=>{
  if(manual.open||!manual.classList.contains('film-dialog'))return;
  const v=manual.querySelector('video');
  if(v){v.pause();v.removeAttribute('src');v.load()}
  manual.classList.remove('film-dialog');manual.replaceChildren();
  if(location.hash===url('film'))history.replaceState(null,'',url('pilot'));
  if(route==='pilot')backFocus('watchclip');
});
function rules(){
  manual.innerHTML=`<div class="heading"><h2 id="manual-title">${t('七格造灯铺','The seven-slot workshop')}</h2>${icon('close','X',t('返回','Close'))}</div>
    <p>${t('首单已交，台面清空。先交锦鲤灯和风铃，再交楼阁灯和星盘。西渡、东渡各有四船存货，船序不同，货物总数相同。','Order one is out. Ship a koi and chime next, then a pagoda and astrolabe. Four boats wait on each side. The two schedules change their order, not the stock.')}</p>
    <div class="chains">${[1,5].map(j=>`<div>${[j,j+1,j+2,j+3].map(x=>allItems([x])).join(I('ChevronRight',14))}</div>`).join('')}</div>
    <dl class="rulebook">
    <dt>${I('Sailboat')}${t('接货','Unload')}</dt><dd>${t('每船带两件货，要留两个空格。台面已有其中任意一种时顺风接货，不计步。否则花 1 步。','Every boat needs two empty slots. A match with any item on the bench makes the delivery free. Otherwise it costs one step.')}</dd>
    <dt>${I('Combine')}${t('合成','Merge')}</dt><dd>${t('同级同类两件合成一件高一级的货。也能在有空格时反向拆分。两种操作都花 1 步。','Two identical pieces upgrade into one. With a spare slot, a piece can split back into two. Each action costs one step.')}</dd>
    <dt>${I('CheckCheck')}${t('交单','Deliver')}</dt><dd>${t('交单花 1 步。所有比较从首单交付后开始，未计之前的 3 步。试航不改正式游戏进度。','Each order costs one step. All comparisons start after the first delivery, leaving out its three steps. Your main game stays untouched.')}</dd>
    </dl><div class="btns">${stepBtn('close','Check',t('知道了','Got it'),'primary')}<a class="btn muted" href="../#fair">${t('去造灯铺','Play the Fair')}${I('ChevronRight',16)}</a></div>`;
  manual.showModal();
}
function packAt(code,d,j){return packs[Number(code[4*d+j])]}
function scheduleStats(code,k,id=0){
  const f=frontKey(code,k);
  return classify(data.list[id].filter(x=>frontKey(x[0],k)===f));
}
function cargoLine(code,i,k,caption){
  const goods=packAt(code,i,k);
  return `<span class="loadout"><small>${caption}</small><span>${allItems(goods)}</span></span>`;
}
function boatButtons(){
  const {paths,depth}=scenarios[level],code=paths[Math.max(0,seen)],extra=seen>=0;
  return [0,1].map(i=>`<button class="choose color${i}" data-do="unload${i}" aria-label="${t('先卸','Unload ')+side(i)+' · '+combo(packAt(code,i,0))}">
    <span aria-hidden="true" class="hull">${ship(i)}</span>
    <span class="bills">
    ${Array.from({length:depth+Number(extra)},(_,j)=>cargoLine(code,i,j,j===0?t('首船','Now'):t('第'+(j+1)+'船','No. '+(j+1)))).join('')}
    <strong>${t('先卸','Unload ')+side(i)}${I('ChevronRight',18)}</strong></span>
    </button>`).join('');
}
function intro(){
  const {paths,depth}=scenarios[level],extra=seen>=0,what=scheduleStats(paths[Math.max(0,seen)],depth+Number(extra));
  const other=level?'start':'two';
  const note=t('符合眼前信息的 '+what.size+' 份排班中，先卸西渡更省步的有 '+what.west+' 份，东渡 '+what.east+' 份，另有 '+what.ties+' 份一样快。',`Of ${what.size} matching schedules, West saves steps in ${what.west}, East in ${what.east}. Either works in ${what.ties}.`);
  home.innerHTML=`<section class="approach ${level||extra?'more':''} ${level&&extra?'three':''}">
    <article class="pitch">
      <div class="kicker"><span>${I('Wind',16)}${t('造灯铺','Lantern Fair')}</span><i></i> 0${level+1} / 02</div>
      <h1>${level?t('再看一艘，<br><em>够不够？</em>','See one more.<br><em>Is that enough?</em>'):t('雾里，<br><em>先卸哪艘船？</em>','In the mist,<br><em>who docks first?</em>')}</h1>
      <p class="lead">${extra?t('切换甲、乙，看看新露出的货物。选定一边，就能比较这一步在两份排班里的结果。','Switch A and B to check the newly visible cargo, then choose a side.'):t(level?'这次每边能看两艘。选一边，看看哪种船序能让你更早交单。':'首单已交，七格全空。你选的第一手，会在两种船序里各试一次。',`Seven empty slots. Two schedules with ${level?'the same first two boats':'identical first boats'} on each side. Pick once to finish two orders in fewer steps.`)}</p>
      <div class="ruleline">${I('Wind',19)}<span>${t('接货花 1 步，台面有同款就免费。','Unloading costs 1 step. Match an item on the bench to unload free.')}</span></div>
      <div class="look">${extra?`<div class="seg">${[0,1].map(i=>`<button data-do="clue${i}" aria-pressed="${seen===i}">${t('排班','Plan ')+letter(i)}</button>`).join('')}</div>`:''}
      ${stepBtn('peek',extra?'EyeOff':'Binoculars',extra?t('收起线索','Hide clue'):t('先看下一艘','Peek ahead'),'peek')}</div>
      ${extra?`<p class="clue">${note}</p>`:''}
    </article>
    <div class="stage">${sea()}<div class="shipping">${boatButtons()}</div></div>
  </section>
  <footer class="under"><button data-do="rules">${I('BookOpen',17)}${t('合成与交付规则','Merging & orders')}</button><span></span><a href="${url(other)}">${level?t('返回第一题','First puzzle'):t('试试第二题','Second puzzle')}${I('ChevronRight',16)}</a></footer>`;
  stopWaves=startSea(home.querySelector('.stage'));
}
function verdict(){
  const {paths,depth}=scenarios[level],pairs=paths.map(code=>data.list[0].find(a=>a[0]===code));
  const diff=Math.abs(pairs[0][1]-pairs[0][2]);
  const good=lane?1:0;
  const before=scheduleStats(paths[0],depth);
  const why=t(`按最初可见的货物筛选，还剩 ${before.size} 种船序。先卸西渡更快的有 ${before.west} 种，东渡 ${before.east} 种，另有 ${before.ties} 种一样快。`,`${before.size} schedules match the initial view. West saves steps in ${before.west}, East in ${before.east}. ${before.ties} tie.`);
  home.innerHTML=`<section class="outcome">
    <div class="resultHead"><div class="kicker">${I('Flag',17)} ${t('你先卸了','You picked ')+side(lane)}</div>
      <h1>${t(`排班${letter(good)}省 ${diff} 步，<em>换成${letter(1-good)}就多 ${diff} 步。</em>`,`Save ${diff} in ${letter(good)}. <em>Lose ${diff} in ${letter(1-good)}.</em>`)}</h1>
      <p>${t(`两份排班的货物总量相同，船序从第 ${depth+1} 艘开始不同。对照下面的货物，看看哪一边能顺风接货。`,`Same stock. The order starts to differ at boat ${depth+1}. Compare the cargo and its impact on free deliveries.`)}</p>
    </div>
    <div class="twins">${pairs.map(([code,w,e],q)=>`<article class="ticket color${q}"><div class="row"><strong>${t('排班','Plan ')+letter(q)}</strong><span class="serial">${code.slice(0,4)} · ${code.slice(4)}</span></div>
      <div class="captions"><span>${t('先卸','First')}</span><span>${t('第 '+(depth+1)+' 艘船','Boat '+(depth+1))}</span><span>${t('最少花费','Best cost')}</span></div>
      ${[w,e].map((d,i)=>`<div class="expense ${d===Math.min(w,e)?'better':''}"><span>${side(i)}${i===lane?`<small>${t('你选的','Yours')}</small>`:''}</span>
        <span class="load" title="${combo(packAt(code,i,depth))}">${allItems(packAt(code,i,depth),false)}<span class="sr">${combo(packAt(code,i,depth))}</span></span><strong>${unit(d)}${d===Math.min(w,e)?I('CheckCheck',18):''}</strong></div>`).join('')}
      ${link((q?'b':'a')+(level+1)+(lane?'e':'w'),'CirclePlay',t('复盘这条路线','Replay this choice'),'subtle')}</article>`).join('')}</div>
    <p class="explain">${why} ${t('上方只展示其中两种。步数包含你选的第一船，之后按完整船序走最短路线。','Two are shown. Each cost includes your first boat and optimal play with full sight thereafter.')}</p>
    <div class="btns">${link('r'+(level+1)+(lane?'w':'e'),'ArrowLeftRight',t('改选','Try ')+side(1-lane),'primary')}${link(level?'two':'start','RotateCcw',t('重来','Restart'))}${link(level?'report':'two',level?'ChartColumn':'ChevronRight',level?t('看全部排班','All results'):t('再试一题','Next puzzle'))}</div>
  </section>`;
}
function prepare(){
  const live=route==='pilot',conditional=route==='ask'||route==='front'||route==='second';
  const id=live?example.id:0,code=live?example.code:conditional?'25403176':scenarios[level].paths[+(route[0]==='b')];
  const world=buildWorld(id,code),prefix=live?example.actions:conditional?[]:[['ship',lane]];
  let cloud=[world];
  if(conditional){
    const head=frontKey(code,1);
    cloud=data.list[id].filter(x=>frontKey(x[0],1)===head).map(x=>x[0]===code?world:buildWorld(id,x[0]));
  }
  const path=playthrough(world,cloud,conditional?route:'chart',true,prefix);
  if(path.report.status!=='won'||live&&(path.report.cost!==15||path.frames.length!==22))throw Error('Incomplete recording');
  film={live,id,code,world,...path,conditional};
}
function command(s,a){
  const [op,k]=a;
  if(op==='ship')return t('卸','Unload ')+side(k)+' · '+combo(sailing(s,k));
  if(op==='deliver')return t('交付第 '+(s.sent+1)+' 单','Deliver order '+(s.sent+1));
  const x=s.board[k];
  if(op==='pair')return t('合成','Make ')+nm(x+1);
  return t('拆开','Split ')+nm(x);
}
function actionArt(s,a){
  const [op,i]=a;
  if(op==='ship')return I('Sailboat');
  if(op==='deliver')return I('Check');
  return item(s.board[i]);
}
function halt(){
  if(timer){clearInterval(timer);timer=0}
}
function togglePlay(){
  if(hand)return;
  if(timer)halt();
  else {
    if(frame>=film.frames.length)frame=0;
    timer=setInterval(()=>{
      if(manual.open||document.hidden){halt();arena();return}
      frame++;
      const f=film.frames[frame-1];
      if(frame===film.frames.length){halt();sound.cue('win')}
      else sound.cue(f.a[0]==='ship'?'turn':f.a[0]==='deliver'?'collect':'merge2');
      arena();
    },1400);
  }
  arena();
}
function tripControls(){
  const k=film.frames.length;
  return `<div class="scrub">
    ${icon('prev','StepBack',t('上一步','Previous action'),frame?'':'disabled')}
    ${icon('play',timer?'Pause':frame===k?'RotateCcw':'Play',timer?t('暂停','Pause'):frame===k?t('重播','Restart playback'):t('播放','Play'))}
    ${icon('next','StepForward',t('下一步','Next action'),frame===k?'disabled':'')}
    <input type="range" id="step" min="0" max="${k}" step="1" value="${frame}" aria-label="${t('回放进度','Replay position')}">
    <span>${frame} / ${k}</span>
  </div>`;
}
function sceneState(){
  if(hand)return hand.states.at(-1);
  return frame?film.frames[frame-1].next:film.frames[0].s;
}
function now(s){
  const {frames,live,report}=film;
  const count=hand?hand.origin+hand.moves.length:frame;
  const was=hand&&hand.moves.length?{s:hand.states.at(-2),a:hand.moves.at(-1)}:frames[frame-1];
  const description=was?command(was.s,was.a):t('首单已交，工作台清空','First order out. The bench is clear.');
  const outcome=done(s);
  const prior=was?(s.spent-was.s.spent):0;
  const step=hand?null:frames[frame];
  const marks=was?s.board.map((b,k)=>b!==was.s.board[k]):[];
  const text=outcome?t('全部交付','All orders filled'):t('第 '+(s.sent+1)+' 单','Order '+(s.sent+1));
  const milestone=`<div class="need"><span>${text}</span>${outcome?I('CheckCheck',27):allItems(orders[s.sent])}<div class="tally">${I('Footprints',17)} ${unit(s.spent-3)}<span> · ${t('操作 ','Moves ')+count}</span></div></div>`;
  const arrivals=`<div class="ports">${[0,1].map(j=>{
    const goods=sailing(s,j),free=goods&&isFairWind(s,j);
    const shown=step&&film.conditional?step.pick.at.seen[j]-s.pier[j]:1;
    const tag=`<span class="pname">${I('Sailboat',17)} ${side(j)} <small>${4-s.pier[j]}</small></span>`;
    return `<div class="port color${j}"><div class="dockline">${tag}
      <small>${goods?free?t('顺风 · 0','Match · 0'):t('靠岸 · 1','Dock · 1'):t('到齐','Empty')}</small></div>
      <div class="dockitems">${goods?allItems(goods):I('Anchor',34)}</div>
      ${shown>1?`<div class="nextload">${t('加看','Ahead')} ${Array.from({length:Math.min(shown,4-s.pier[j])-1},(_,l)=>combo(packAt(film.code,j,s.pier[j]+1+l))).join(' / ')}</div>`:''}
    </div>`;
  }).join('')}</div>`;
  const slots=`<div class="bench" aria-label="${t('七格工作台','Seven slots')}">${s.board.map((x,k)=>`<div class="slot ${marks[k]?'changed':''}">${x?item(x):'<span class="vacant">·</span>'}<small>${nm(x)}</small></div>`).join('')}</div>`;
  const bar=`<div class="after"><span>${description}</span>${was?`<span class="debit ${prior?'':'free'}">${prior?'+1':t('顺风 · 0','Free · 0')}</span>`:''}</div>`;
  return milestone+arrivals+slots+bar;
}
function handButtons(s){
  const end=done(s)||hand.moves.length>=68;
  return `<div class="moves">${end?'':decisions(s).map((a,i)=>{
    const shipMove=a[0]==='ship';
    return `<button data-do="move${i}" class="btn ${a[0]==='deliver'?'primary':shipMove?'portBtn':'muted'}">${actionArt(s,a)}${shipMove?t('卸','Take ')+side(a[1]):command(s,a)}</button>`;
  }).join('')}</div>
    <div class="btns">${stepBtn('undo','Undo2',t('撤回','Undo'),'muted',hand.moves.length?'':'disabled')}${stepBtn('back','CirclePlay',t('回到回放','Return to replay'))}${end?stepBtn('zero','RotateCcw',t('从头挑战','Play again'),'primary'):''}</div>`;
}
function brief(s){
  const {frames,live,conditional,report,world}=film,position=frame;
  const min=world.g.opt-3;
  const next=frames[position],spent=s.spent-3;
  const doneNow=done(s);
  if(hand){
    if(doneNow)return `<h3>${spent===min?t('达到最短路线','Matched the optimum'):t('全部订单已送出','All orders shipped')}</h3><p>${t(`你用了 ${spent} 步，同局最短 ${min} 步。${hand.origin?'包含接手前的操作。':''} 本局不存档。`,`You used ${spent} steps, including the replay prefix. The optimum is ${min}. No save is changed.`)}</p>`;
    if(hand.moves.length>=68)return `<h3>${t('已到试航上限','Move limit reached')}</h3><p>${t('本次接手已操作 68 次。可以撤回或重开。','68 takeover moves. Undo or start again.')}</p>`;
    return `<h3>${t('下一手由你决定','Your move')}</h3><p>${spaces(s)<2?t('不足两个空格，先合成或交单。','Fewer than two slots. Merge or deliver first.'):t('接货要留两个空格。台面有同款，接货不计步。','Keep two slots free. Match an item on the bench to unload for free.')}</p><p>${t('船序保持不变。展开剩余货单可看两岸还有哪些货，靠岸先后仍然保密。','The schedule stays fixed. Open the remaining stock to check each pier’s cargo without revealing the order.')}</p>`;
  }
  if(doneNow)return `<h3>${t('交齐两单，用了 ','All done in ')+unit(spent)}</h3><p>${t(`共 ${frames.length} 次操作，${frames.length-spent} 次顺风接货。完整船序下的最短花费是 ${min} 步。`,`${frames.length} actions, ${frames.length-spent} free arrivals. The full-information optimum is ${min} steps.`)}</p>`;
  let line='';
  if(live)line=position===0?t('模型先卸西渡。事后复核，先走任一侧都有 15 步完工的路线。','Codex opens on the west. Both sides have a 15-step finish with perfect follow-up.'):position===1?t('西渡有方灯，台面也有。这次顺风接货免费，换东渡至少多花 1 步。','A lamp on the bench matches West. It unloads free. East here would cost at least one more step.'):t('下方按当时的操作次序回放。可随时暂停，尝试不同选择。','Replay the recorded actions or pause and try another move.');
  else if(conditional){
    const r=next.pick;
    line=t(`眼前信息对应 ${r.base.n} 种船序。`,`${r.base.n} schedules match. `);
    line+=r.asks?t(`加看后剩 ${r.r.n} 种，有了共同最优的操作。`,`After the peek, ${r.r.n} remain with a shared best action.`):r.base.doubt?t('没有共同最优的操作，按平均损失最小来选。','No shared optimum. Choose the lowest mean extra cost.'):t('至少有一个操作在所有这些船序里都最优。','At least one action is optimal in all of them.');
  }else line=t(`第一船按你的选择接货，从第二次操作起按完整船序走最短路线。比自由选择多 ${report.loss} 步。`,`Your first boat is fixed. The rest uses full sight. The first decision costs ${report.loss} extra steps.`);
  return `<div class="micro">${t('下一手','NEXT MOVE')}</div><h3>${command(s,next.a)}</h3><p>${line}</p>`;
}
function stockSheet(s,open){
  if(done(s))return '';
  const slips=[0,1].map(i=>{
    const left=routes[s.id].slice(4*i,4*i+4).split('').sort();
    for(const tag of s.schedule.slice(4*i,4*i+s.pier[i]))left.splice(left.indexOf(tag),1);
    const loads=left.map(tag=>`<span class="slip" title="${combo(packs[tag])}">${allItems(packs[tag],false)}<span class="sr">${combo(packs[tag])}</span></span>`).join('');
    return `<div><b>${side(i)}</b>${loads||t('已到齐','All in')}</div>`;
  });
  return `<details class="stock" ${open?'open':''}><summary>${t('剩余货单 · 不含船序','Remaining cargo · order hidden')}</summary><p>${t('每框一船，包含码头当前的船。展示按货号排序。','One box per boat, including those at the piers. Sorted by cargo ID.')}</p>${slips.join('')}</details>`;
}
function arena(){
  const {live,code,conditional}=film,s=sceneState();
  const title=live?t('Codex 的七格试航','Codex at the helm'):conditional?t('同局换一种提示','Change the forecast'):t(`排班${letter(+(route[0]==='b'))} · 先卸${side(lane)}`,`Plan ${letter(+(route[0]==='b'))} · ${side(lane)} first`);
  const sub=live?t('真实单局记录。能看到当船货物和总货单，后续船序隐藏。','One recorded run. The stock and front boats are visible. Arrival order stays hidden.'):conditional?t('比较规划算法在三种可见范围下的选择。','The same planner, three information settings.'):t('从首单交付后开始，只计余下两单。','After order one, with two more to deliver.');
  const openStock=!!home.querySelector('.stock[open]');
  const current=document.activeElement?.dataset.do;
  const onRange=document.activeElement?.id==='step';
  home.innerHTML=`<section class="watch">
    <div class="row wtitle"><div><div class="kicker">${I(live?'Bot':'ShipWheel',17)}${hand?t('自由接手','YOUR TURN'):live?t('人工智能 · 单局','ONE AI RUN'):t('规则规划 · 可复核','PLANNING REPLAY')}</div><h1>${title}</h1></div>${stepBtn('rules','CircleHelp',t('规则','Rules'),'peek')}</div>
    <p class="subtitle">${sub}</p>
    ${conditional&&!hand?`<div class="seg playseg">${[['front',t('只看首船','Front')],['second',t('总看两艘','Two ahead')],['ask',t('按需加看','On demand')]].map(([id,label])=>`<a href="${url(id)}" ${route===id?'aria-current="page"':''}>${label}</a>`).join('')}</div>`:''}
    <div class="deck"><div class="workbench">${now(s)}${hand?handButtons(s):tripControls()}${stockSheet(s,openStock)}</div>
    <div class="notes" ${!timer?'aria-live="polite"':''}>${brief(s)}
      ${hand?'':`<div class="btns">${done(s)?stepBtn('zero','Gamepad2',t('从头试一局','Play from start'),'primary'):stepBtn('take','Gamepad2',t('从这里接手','Take over'),'primary')}${live?stepBtn('log','FileDown',t('单局记录','Run log'),'subtle'):link(conditional?'report':'r'+(level+1)+(lane?'e':'w'),'ChevronLeft',conditional?t('回到数据','Back to data'):t('两局对照','Both results'),'subtle')}</div>`}
      ${live&&!hand?stepBtn('watchclip','CirclePlay',t('看 30 秒短片','30s film · Chinese'),'miniFilm'):''}
    </div></div>
    ${!hand&&live?`<details class="fine"><summary>${t('当时给模型看了什么？','What could the model see?')}</summary>
    <p>${t('从 2,352 份候选排班中随机抽一份。固定交完首单后，通过文本给出两座码头各自的无序货单、当前货物、库存、订单、可选动作和计步。Codex 知道游戏规则与之前的总体实验结果。最后一船到齐后，剩余六次操作一次给出。','One schedule was drawn from 2,352 candidates. The text interface supplied unordered stock, front boats, inventory, orders, action choices and cost after delivery one. Codex knew the rules and earlier aggregate results. The last six actions were entered together once all cargo arrived.')}</p>
    <p>${t('这是一次演示，不能据此估算模型胜率。下载记录可复核每次状态和动作，打开页面不会调用模型。','A single illustration, with no model success-rate estimate. Download the observed states and commands. This page makes no model requests.')}</p></details>`:''}
    </section>`;
  if(current&&!current.startsWith('move'))home.querySelector('[data-do="'+current+'"]')?.focus({preventScroll:true});
  if(onRange)$('#step')?.focus({preventScroll:true});
}
function chosenRows(){
  return data.list.flatMap((g,i)=>shift===-1||i===shift?g.map(r=>[i+1,...r]):[]);
}
function totals(){
  const rows=chosenRows(),sum=k=>rows.reduce((x,row)=>x+row[k],0),has=k=>rows.reduce((x,row)=>x+Number(row[k]>0),0);
  // 0 shift, 1 code, 2 west, 3 east, 4 front, 5 both, 6 ask, 7 prompts, 8 levels, 9 extra cargo.
  const by=[4,5,6].map(k=>({loss:sum(k),best:rows.length-has(k)}));
  return {size:rows.length,by,asks:sum(7),unique:has(7),cards:sum(9),rounds:sum(8)};
}
function trade(){
  const {by,asks}=totals(),d=(by[0].loss-by[2].loss)-friction*asks;
  $('#value').textContent=friction.toFixed(2);
  $('#rate').setAttribute('aria-valuetext',friction.toFixed(2)+t(' 步',' steps'));
  $('#tradeout').innerHTML=`<strong>${asks===0?t('无需加看','No peeks needed'):Math.abs(d)<.00001?t('两种策略相同','Break-even'):t(`按需加看折合${d>0?'省':'多花'} ${Math.abs(d).toFixed(2)} 步`,`On demand ${d>0?'saves':'adds'} ${Math.abs(d).toFixed(2)} steps`)}</strong>
    <span>${by[0].loss} − ${by[2].loss} − ${n(asks)} × ${friction.toFixed(2)} = ${Math.abs(d)<.00001?'0.00':d.toFixed(2)}</span>`;
}
function findings(){
  const {size,by,asks,unique,cards,rounds}=totals();
  const titles=[t('只看首船','First only'),t('常看两艘','Always two'),t('按需加看','On demand'),t('完整船序','Full chart')];
  const header=[t('规划策略','Planner'),t('最短局数','Optimal'),t('额外步数','Extra steps'),t('合计花费','Total cost')];
  const base=chosenRows().reduce((v,x)=>v+Math.min(x[2],x[3]),0);
  home.innerHTML=`<section class="analysis">
    <div class="row reportHead"><span class="kicker">${I('FlaskConical',17)} ${t('造灯铺 · 排班实验','PLANNING STUDY')}  /  LF-F1</span>
    <select id="shift" aria-label="${t('选择班次','Select a shift')}">${[-1,0,1,2,3,4,5,6].map(x=>`<option value="${x}" ${x===shift?'selected':''}>${x===-1?t('全部班次','All shifts'):t('第 '+(x+1)+' 班','Shift '+(x+1))}</option>`).join('')}</select></div>
    <h1>${t('什么时候值得<em>多看一艘？</em>','When does <em>a peek pay off?</em>')}</h1>
    <p class="lead">${t(`从首单交完开始，规划算法走完 ${n(size)} 份可解排班。只看首船时，${n(size-by[0].best)} 局多花了步数。按需加看时，${n(unique)} 局需要额外信息。`,`Starting after order one, a planner plays ${n(size)} solvable schedules. A one-boat view loses steps in ${n(size-by[0].best)} runs. The adaptive planner peeks in ${n(unique)} runs.`)}</p>
    <div class="figures">
      <article class="analysisTable"><h2>${t('四种信息条件','Four views of the same cargo')}</h2>
        <table><thead><tr>${header.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${[...by,{loss:0,best:size}].map((s,i)=>`<tr ${i===2?'class="em"':''}><th scope="row">${titles[i]}</th><td>${n(s.best)}</td><td>+${n(s.loss)}</td><td>${n(s.loss+base)}</td></tr>`).join('')}</tbody></table>
        <p>${t('额外步数是逐局与完整船序的最短路线比较后求和。四种算法均交齐两单。这里的局数来自程序模拟。','Extra steps are summed against the optimum for each full schedule. All four planners finished both orders. These are simulations.')}</p>
        <div class="btns">${link('ask','CirclePlay',t('看同局对照','Compare a run'),'primary')}${stepBtn('csv','Download',t('明细 CSV','Data CSV'),'subtle')}</div>
      </article>
      <article class="balance">
        <h2>${t('如果查看线索也有成本','If peeking costs time')}</h2>
        <p>${t(`按需策略在 ${n(asks)} 次决策中，加看 ${n(rounds)} 轮，共提前揭开 ${n(cards)} 船。将一次决策中的多轮加看合为一次提示。`,`In ${n(asks)} decisions, ${n(rounds)} rounds exposed ${n(cards)} additional boats. Count one prompt per decision, including all its rounds.`)}</p>
        <label for="rate">${t('假设每次提示折合','Assumed cost per prompt')} <span><b id="value"></b> ${t('步','steps')}</span></label>
        <input type="range" id="rate" min="0" max="1" step=".01" value="${friction}">
        <div id="tradeout" aria-live="polite"></div>
        <p>${asks?t(`每次低于 ${(by[0].loss/asks).toFixed(3)} 步左右才比只看首船更省。这是试算，实际打扰程度要靠试玩观察。`,`Break-even vs first only is about ${(by[0].loss/asks).toFixed(3)} steps. The prompt cost is hypothetical, pending playtests.`):t('该班两种策略都不需要提示。','Neither strategy needs a prompt for this shift.')}</p>
      </article>
    </div>
    <details class="fine" open><summary>${t('实验条件与局限','Method and limits')}</summary>
      <p>${t('七班、每个码头四船，分别重排各自的货，得到 3,312 份排班。剔除 54 份开局无解的排班，其余逐份等权，含 324 份走错会卡死的排班。每个算法每份各跑一局，首单的 3 步不计。','Reorder each pier’s four shipments in seven shifts. Of 3,312 schedules, 54 have no solution. The rest are weighted equally, including 324 with traps. One run per policy and schedule. The three steps for the first order are excluded.')}</p>
      <p>${t('规划器知道每座码头的总货单，只用可见船序筛选可能排班。逐个试走合法操作，先排除可能卡死的选项，再选平均额外步数最少的操作。若没有共同最优解，按需策略才再看一轮，直到有共同解。','The planner knows the stock at each pier. It uses observed prefixes to filter possible schedules. It rejects actions that could trap the bench and minimizes mean one-step regret. An adaptive peek reveals another layer only if no shared optimal action exists.')}</p>
      <p>${t('这项实验测量信息的作用。算法能对未来的候选情况精确求解，也能按条件获取额外信息。结果不能推断真人表现或大模型胜率。Codex 的单局实录另列。','This is a study of information. The planner uses exact solutions for hypothetical futures and can request more information in one condition. No human or language-model win rate is implied. The Codex run is separate.')}</p>
      <div class="btns">${link('pilot','Bot',t('模型实录','AI replay'),'subtle')}<a class="btn subtle" href="../lab/#dispatch">${I('Table2',17)}${t('试排货单','Schedule lab')}</a><a class="btn subtle" href="../data/research-kit.zip" download>${I('FileDown',17)}${t('复现工具包','Research kit')}</a></div>
    </details></section>`;
  trade();
}
function exportRows(){
  const header=['班次','船序','首船西最少花费','首船东最少花费','只看首船整局额外步数','常看两艘整局额外步数','按需整局额外步数','加看决策数','加看轮数','加看货船数'];
  download('LF-F1-'+(shift+1)+'.csv',csv([header,...chosenRows().map(row=>row.map((v,j)=>j===1?'P'+v:v))]),'text/csv;charset=utf-8');
}
function repaint(reset=false){
  const raw=location.hash.slice(1);
  en=raw==='en'||raw.startsWith('en/');
  const key=raw.replace(/^en\/?/,'');
  const r=key==='film'?'pilot':key;
  if(reset&&manual.open)manual.close();
  const paired=/^([rab])([12])([we])$/.exec(r);
  route=paired||['two','pilot','report','ask','front','second'].includes(r)?r:'start';
  view=route==='start'||route==='two'?'intro':route==='report'?'report':paired?.[1]==='r'?'result':'watch';
  level=Number(route==='two'||paired?.[2]==='2');lane=Number(paired?.[3]==='e');
  if(reset){seen=-1;hand=null;film=null;frame=0}
  halt();stopWaves();nav();home.dataset.view=view;
  if(view==='intro')intro();
  if(view==='result')verdict();
  if(view==='watch'){if(!film)prepare();arena()}
  if(view==='report')findings();
  if(reset){window.scrollTo(0,0);home.focus({preventScroll:true})}
  if(key==='film')openClip();
}
const backFocus=id=>home.querySelector('[data-do="'+id+'"]')?.focus({preventScroll:true});
function redrawClue(k,go){
  seen=k;stopWaves();intro();backFocus(go);sound.cue('surge');
}
function takeAt(origin){
  halt();
  hand={origin,moves:[],states:[origin?film.frames[origin-1].next:film.frames[0].s]};
  frame=origin;arena();
  const place=home.querySelector('.workbench');
  if(place.getBoundingClientRect().bottom>innerHeight)place.scrollIntoView({block:'start'});
}
function takeMove(index,confirmed=false){
  const s=sceneState(),a=decisions(s)[index];
  if(!hand||!a||hand.moves.length>=68)return;
  const next=craft(s,a);if(!next)return;
  const x=s.board[a[1]];
  if(!confirmed&&a[0]==='pair'&&!next.board.includes(x)){
    const j=orders.findIndex((o,i)=>i>=s.sent&&o.includes(x));
    if(j>=0){
      manual.innerHTML=`<div class="heading"><h2 id="manual-title">${t('第 '+(j+1)+' 单还需要'+nm(x),'Order '+(j+1)+' needs a '+nm(x).toLowerCase())}</h2>${icon('close','X',t('取消','Cancel'))}</div>
        <div class="previewPair">${item(x)}${I('Plus',18)}${item(x)}${I('ChevronRight',24)}${item(x+1)}</div>
        <p>${t('合成后，台面将没有'+nm(x)+'。之后若缺货，可能要再拆分。','Merging uses the last '+nm(x).toLowerCase()+' items on your bench. Keep them or merge now.')}</p>
        <div class="btns warning">${stepBtn('close','Undo2',t('保留材料','Keep both'),'muted')}${stepBtn('confirm'+index,'Combine',t('仍然合成','Merge anyway'),'primary')}</div>`;
      manual.showModal();return;
    }
  }
  hand.states.push(next);hand.moves.push(a);
  sound.cue(done(next)?'win':a[0]==='ship'?'turn':a[0]==='pair'?'merge2':a[0]==='deliver'?'collect':'button');
  arena();home.querySelector('.moves button, [data-do="undo"]')?.focus({preventScroll:true});
}
async function act(k){
  if(k==='rules'){if(timer){halt();arena()}rules();return}
  if(k==='close'){manual.close();return}
  if(k==='watchclip'){openClip(true);return}
  if(k==='audio'){
    audio.sound=!audio.sound;nav();sound.sync();if(audio.sound){await sound.warm();sound.cue('collect')}
    header.querySelector('[data-do="audio"]')?.focus({preventScroll:true});return;
  }
  if(k==='lang'){
    en=!en;history.replaceState(null,'',url(route));repaint();
    header.querySelector('.lang').focus({preventScroll:true});return;
  }
  if(k==='peek'){redrawClue(seen<0?0:-1,'peek');return}
  if(k.startsWith('clue')){redrawClue(+k.at(-1),k);return}
  if(k.startsWith('unload')){
    sound.cue('collect');location.hash=url('r'+(level+1)+(k.endsWith('1')?'e':'w'));return;
  }
  if(k==='csv'){exportRows();return}
  if(k==='log'){
    try{download('LF-F1-single-run.json',await get('captain'))}
    catch{hint(t('记录暂时无法下载，请重试。','Run log unavailable. Try again.'))}
    return;
  }
  if(k==='take'||k==='zero'){takeAt(k==='take'?frame:0);return}
  if(k==='back'){frame=hand.origin;hand=null;arena();return}
  if(k==='undo'&&hand?.moves.length){
    hand.states.pop();hand.moves.pop();sound.cue('undo');arena();return;
  }
  if(k.startsWith('move')&&hand){takeMove(+k.slice(4));return}
  if(k.startsWith('confirm')&&hand){manual.close();takeMove(+k.slice(7),true);return}
  if(k==='play'){togglePlay();return}
  if((k==='prev'||k==='next')&&!hand){
    halt();frame=Math.max(0,Math.min(film.frames.length,frame+(k==='next'?1:-1)));
    sound.cue(frame===film.frames.length?'win':'button');arena();
  }
}
document.addEventListener('click',e=>{
  const key=e.target.closest('[data-do]')?.dataset.do;
  if(key)act(key);
});
document.addEventListener('input',e=>{
  if(e.target.id==='rate'){friction=+e.target.value;trade()}
  if(e.target.id==='step'&&!hand){
    halt();frame=+e.target.value;
    const label=home.querySelector('.scrub span');if(label)label.textContent=frame+' / '+film.frames.length;
  }
});
document.addEventListener('change',e=>{
  if(e.target.id==='shift'){shift=+e.target.value;findings();$('#shift').focus({preventScroll:true})}
  if(e.target.id==='step'&&!hand){frame=+e.target.value;arena()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer){halt();arena()}});
window.addEventListener('pagehide',()=>{if(timer){halt();arena()}});
function fail(){
  const alt=t('数据暂时读不到。可刷新重试，或先试玩原版。','The data did not load. Reload, or open the original game.');
  home.innerHTML=`<section class="failure"><h1>${alt}</h1><div class="btns"><button class="btn primary" id="retry">${t('重试','Reload')}</button><a href="../#fair">${t('去造灯铺','Play the Fair')}</a></div></section>`;
  $('#retry').onclick=()=>location.reload();
}
function routeTo(){if(data){try{repaint(true)}catch(e){console.error(e);fail()}}}
window.addEventListener('hashchange',routeTo);
get('fog').then(v=>{
  if(v.v!=='LF-F1'||v.list.length!==7)throw Error('Invalid resource');
  data=v;routeTo();
}).catch(fail);
