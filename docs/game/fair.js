import {icon as I} from '../lib/icons.js';
import {getStore,setStore} from '../lib/records.js';
import {fairKey,awardKey,fairVersion,orders,fairDay,rank,canDeliver,done,spaces,openFair,craft,replayFair,sailing,isFairWind,fairGraph,nextWork,trialSteps,orderImpact} from '../lib/festival.js';

const names=[['空格','Empty'],['灯纸','Silk'],['方灯','Lamp'],['锦鲤灯','Koi'],['楼阁灯','Pagoda'],
  ['扇贝','Shell'],['海螺','Conch'],['风铃','Chime'],['星盘','Astrolabe'],['鲸光','Whalelight']];
const tales=[
  ['码头的两封信','Letters at the pier','“姐姐的船看不见岸。给我一盏灯，我就能吹着螺号迎她。”','“My sister can’t see the shore. With a lamp and a horn I can call her home.”'],
  ['守塔人的风铃','The keeper’s chime','“让鱼灯逆着潮水游。等风铃响起来，鲸就知道哪儿是家。”','“Let the koi swim upstream. When the chime rings, the whale will know the way home.”'],
  ['长夜引鲸','Call the sky whale','“把阁楼点亮，把星盘摆正。今晚，轮到我们为鲸群引路了。”','“Light the pagoda and align the stars. Tonight it’s our turn to guide the whales.”']
];
const pic=(x,k='')=>`<i aria-hidden="true" class="fair-pic ${k}" style="--ix:${((x-1)%3)*50}%;--iy:${Math.floor((x-1)/3)*50}%"></i>`;
const tile=(a,h,css,extra='')=>`<button type="button" class="${css}" data-f="${a}" ${extra}>${h}</button>`;
const act=(a,ico,h,css='soft',extra='')=>tile(a,`${I(ico,18)}<span>${h}</span>`,css,extra);
const validAward=obj=>Array.isArray(obj?.best)&&obj.best.length===7&&obj.best.every(x=>x===null||Number.isSafeInteger(x)&&x>=18&&x<=2048);
export function unlocked(){const obj=getStore(awardKey);return validAward(obj)&&obj.best.some(Number.isInteger)}
export function installFair({modal,dialog,opts,t,pair,sound,saveOptions}){
  const name=x=>pair(names[x]);
  let id=fairDay(),record=[],s=openFair(id),active=-1,last='',saved=true,loaded=false,graph=null,drag=null,noClick=0,helped=false;
  let backup=null;
  let awards={best:Array(7).fill(null)};
  const $=sel=>modal.querySelector(sel),all=sel=>Array.from(modal.querySelectorAll(sel));
  const host=()=>$('#fairHub');
  const pullAwards=()=>{const obj=getStore(awardKey);if(validAward(obj))awards=obj};
  const fairName=()=>t('造灯铺','Lantern Fair'),key=n=>t('第 '+(n+1)+' 班','Route '+(n+1));
  const eligible=()=>awards.best.some(Number.isInteger);
  function store(){
    if(!opts.keep||backup)return;
    saved=setStore(fairKey,{version:fairVersion,id,record,helped});
  }
  function trial(){
    id=1;record=trialSteps.map(a=>a.slice());s=replayFair(id,record);graph=fairGraph(id);saved=true;active=0;drag=null;noClick=0;helped=false;
    last=t('试着点右下角的锦鲤灯，看看合成会影响哪一单。','Tap the bottom-right Koi to see which order a merge would affect.');
    render('b6');
  }
  function open(sample=false){
    if(backup){
      ({id,record,s,graph,saved,helped,last}=backup);backup=null;
    }
    if(!loaded){
      if(opts.keep){
        const old=getStore(fairKey);
        try{
          if(old?.version===fairVersion){
            s=replayFair(old.id,old.record);record=old.record;id=old.id;helped=!!old.helped;
          }
        }catch{last=t('旧进度未通过校验，已重新开铺。','Progress did not validate. Started fresh.')}
      }
      loaded=true;
    }
    pullAwards();active=-1;drag=null;noClick=0;
    if(!graph)graph=fairGraph(id);
    dialog('fair',fairName(),'<div id="fairHub"></div>',true,t('港口夜市　/　双物合成','Harbour market　/　Merge two'));
    if(sample===true){backup={id,record,s,graph,saved,helped,last};return trial()}
    render();
  }
  function controls(){
    return `<div class="fair-controls">${act('undo','Undo2',t('撤回','Undo'),'quiet',record.length>(backup?trialSteps.length:0)?'':'disabled')}
      ${act('split','ArrowLeftRight',t('拆分','Split'),'quiet',active>=0&&rank(s.board[active])>1&&spaces(s)?'':'disabled')}
      ${act('hint','Lightbulb',t('下一步','Hint'),'quiet')}
      ${act('help','BookOpen',t('图鉴','Guide'),'quiet')}</div>`;
  }
  function pier(n){
    const cargo=sailing(s,n),match=isFairWind(s,n),off=spaces(s)<2||!cargo;
    const label=n?t('东渡','East'):t('西渡','West');
    const cost=!s.sent?t('首单后开','After 1st'):!cargo?t('已卸完','Empty'):match?t('顺风 · 0','Free · 0'):t('靠岸 · 1','Dock · 1');
    const alt=label+' '+(cargo?cargo.map(name).join(' '):'')+' '+cost+(off&&cargo?t('，需两个空位',' Needs two spaces'):'');
    return tile('s'+n,`<b>${I('Sailboat',15)} ${label} ${4-s.pier[n]}</b><div class="cargo">
      ${cargo?cargo.map(x=>pic(x)).join(''):I(s.sent?'Anchor':'LockKeyhole',24)}</div>
      <span>${cost}</span>`,'fair-boat '+(match?'wind':'')+(off?' off':''),`aria-label="${alt}" aria-disabled="${off}"`);
  }
  function box(i){
    const x=s.board[i],glow=active>=0&&active!==i&&x&&x===s.board[active]&&rank(x)<4;
    const aria=(i+1)+' · '+name(x)+(x?' '+rank(x):'');
    return tile('b'+i, x?`${pic(x)}<em>${rank(x)}</em><span>${name(x)}</span>`:'<i class="fair-socket"></i>',
      'fair-slot '+(x?'object ':'')+(active===i?'selected ':'')+(glow?'compatible':''),`data-index="${i}" aria-label="${aria}" aria-pressed="${active===i}"`);
  }
  function order(){
    const row=tales[s.sent],targets=orders[s.sent],ready=canDeliver(s);
    return `<aside class="fair-commission">
      <div class="fair-road">${t('委托','Order')} ${s.sent+1}/3 <div>${orders.map((_,j)=>`<i class="${j<=s.sent?'lit':''}"></i>`).join('')}</div>${pic(9)}</div>
      <h3>${t(row[0],row[1])}</h3><p>${t(row[2],row[3])}</p>
      <div class="fair-want">${targets.map(x=>`<div class="${s.board.includes(x)?'ready':''}">${pic(x)}
        <div><b>${name(x)}</b><small>Lv. ${rank(x)}</small></div>${I(s.board.includes(x)?'CircleCheck':'Circle',18)}</div>`).join('')}</div>
      ${act('deliver',ready?'Check':'Anchor',ready?t('交付委托 · 1 步','Deliver · 1'):t('凑齐两件后交付','Collect both items'),ready?'primary':'soft',ready?'':'disabled')}
      <div class="fair-prize">${I('Sparkles',17)} ${backup?t('例局不保存进度，也不发放奖励。','Practice does not affect progress or unlocks.'):t('完成三单，解锁「鲸光」船尾光迹。','Finish three orders for a Whalelight wake.')}</div>
    </aside>`;
  }
  function tip(){
    if(last)return last;
    if(active>=0){
      const piece=s.board[active],j=s.board.findIndex((v,k)=>k!==active&&v===piece);
      const hit=orderImpact(s,['pair',active,j],graph);
      if(hit)return t('第 '+hit.order+' 单还要'+name(piece)+'。合成前可查看影响。','Order '+hit.order+' needs a '+name(piece)+'. Preview before merging.');
    }
    if(canDeliver(s))return t('两件都齐了，点击交付委托。','Both ready. Tap Deliver.');
    if(active!==-1){
      const v=s.board[active];
      if(s.board.filter(y=>y===v).length>1&&rank(v)<4)return t('再点一个'+name(v)+'，合成'+name(v+1)+'。','Tap another '+name(v)+' to make '+name(v+1)+'.');
      return rank(v)>1?t('可移到空格，或拆回两件低一级的物品。','Move to a space or split into two lower-tier items.'):t('缺少相同物品。再点一下取消选中。','No match yet. Tap again to deselect.');
    }
    if(!s.sent)return t('点选或拖动两个相同物品，合成高一级的道具。','Tap or drag two matching items to merge them.');
    if(!s.pier.some(v=>v<4))return t('货已到齐，成品合过头可以拆分。','All stock is in. Split any over-merged item.');
    if(spaces(s)<2)return t('靠岸需要两个空格，先试试合成。','Free two spaces to unload a boat.');
    return t('点两侧船只补货。与台上物品有重复时，靠岸免步数。','Tap a boat for stock. Dock free when an item matches the bench.');
  }
  function draw(){
    const score=awards.best[id]??'—';
    host().innerHTML=`<div class="fair-stat">
      <span>${backup?t('例局 · 不存档','Practice'):key(id)} <b>${t('用步','Moves')} ${s.spent}</b></span>
      <span>${backup?t('第 2 班','Route 2'):t('最优','Par')+' '+graph.opt+' · '+t('最佳','Best')+' '+score}</span>
      ${backup?act('retry','RotateCcw',t('重试','Retry'),'quiet'):act('reset','RotateCcw',t('换班','Routes'),'quiet')}</div>
    <div class="fair-layout">
      <div class="fair-bench"><div class="fair-grid">${pier(0)}${box(0)}${pier(1)}${[1,2,3,4,5,6].map(box).join('')}</div>
        <div class="fair-coach" role="status">${I('Compass',17)} <span>${tip()}</span></div>${controls()}</div>
      ${order()}
    </div>${saved&&opts.keep?'':`<p class="note">${t('当前进度只会保留到页面关闭。','Progress will last only until the page closes.')}</p>`}`;
  }
  function guide(){
    host().innerHTML=`<div class="fair-book">
    <div class="fair-chains">${[1,5].map(base=>`<div>${[0,1,2,3].map(j=>`<span>${pic(base+j)}${name(base+j)}</span>`).join(I('ChevronRight',19))}</div>`).join('')}</div>
    <div class="reading-fair">${[
      t('点选两件相同物品，或把一个拖到另一个上。成品留在第二格。可以免费移到空格。','Tap two identical pieces or drag one onto the other to merge at the destination. Moving to an empty space is free.'),
      t('交第一单后可从两艘船补货。每艘带四批货，每批占两格。若台上已有同款，到港顺风，不计步数。','After order one, each boat offers four loads of two items. A load costs no moves if an item matches one already on the bench.'),
      t('合成、拆分、交付、普通靠岸各计一步。点选二级以上的成品，可消耗一个空格拆出两个低阶物品。','Merging, splitting, delivery and regular docking each cost a move. Select an upgraded piece and use an empty space to split it into two.'),
      t('合成会用完待交物品时，可先看受影响的委托和最少步数变化，再决定是否合成。保留不计步。','Before using the last items needed for an order, preview the remaining cost. Keeping the pair is free.'),
      t('每天轮换一套供货顺序，旧班次可以接着玩。七套都可以自由选，没有倒计时。提示先选最省步数的路线，步数相同则优先少触发订单提醒。','Seven schedules rotate daily. Resume or choose any route with no time limit. Hints minimise moves, then order alerts.')
    ].map((r,j)=>`<p><b>0${j+1}</b>${r}</p>`).join('')}</div>${act('back','ArrowLeftRight',t('回到造灯铺','Back to the fair'),'primary')}<p class="fog-entry"><a href="./play/${t('','#en')}" rel="noopener" target="_blank">${I('Lamp',17)} ${t('守塔人的委托 · 两步交单','The keeper’s request · Two moves')} ${I('ExternalLink',14)}</a></p><p class="fog-entry"><a href="./fog/${t('','#en/start')}" rel="noopener" target="_blank">${I('Wind',17)} ${t('雾港试航 · 猜猜先卸哪一船','Fog Harbor · Which boat comes first?')} ${I('ExternalLink',14)}</a></p></div>`;
  }
  function routes(){
    host().innerHTML=`<div class="fair-book"><h3>${t('选择补给班次','Choose a supply route')}</h3>
    <p class="note">${t('每班的委托相同，补给顺序不同。选择后重新开始，替换当前一局。最佳步数和已获光迹会保留。','The three orders stay the same. Each route changes the cargo. Choosing a route restarts the current round. Best scores and the wake are kept.')}</p>
    <div class="fair-routes">${awards.best.map((x,j)=>tile('r'+j,`<b>${I('Sailboat',19)} ${key(j)}</b><small>${j===fairDay()?t('今日','Today'):j===id?t('当前','Current'):''}</small><em>${t('最佳','Best')} ${x??'—'}</em>`,'soft '+(j===id?'picked':''))).join('')}</div>
    ${act('back','Undo2',t('取消','Cancel'),'quiet')}</div>`;
  }
  function complete(){
    if(backup){
      host().innerHTML=`<div class="fair-finish">${pic(9)}<h3>${t('例局完成','Practice complete')}</h3><p>${t('从两盏锦鲤灯的局面出发，最少还需 9 步。进度和奖励都未改动。','The two-Koi position needs at least 9 more moves. No progress or rewards changed.')}</p>${act('retry','RotateCcw',t('重试','Retry'),'primary')}${act('close','Sailboat',t('回港','Home'),'quiet')}</div>`;return
    }
    host().innerHTML=`<div class="fair-finish">
      ${pic(9)}<h3>${t('万家灯火，鲸归故里','Lights on. Whales home.')}</h3>
      <p>${t('螺号响过，三封信都到了。海面上多了一条金色的航迹。','The horn sounds. Three letters arrive. A new golden wake lights the water.')}</p>
      <div>${[[s.spent,t('用步','Moves')],[graph.opt,t('最优','Par')],[s.wind,t('顺风','Free docks')],[s.split,t('拆分','Splits')]].map(([v,l])=>`<span><strong>${v}</strong>${l}</span>`).join('')}</div>
      <p>${s.spent===graph.opt?t('达成本班最优路线','Optimal route achieved'):t('距离最优还差 '+(s.spent-graph.opt)+' 步',s.spent-graph.opt+' moves above par')} · ${helped?t('使用过提示','With hints'):t('全程无提示','No hints')}</p>
      ${opts.tail==='whale'?act('close','Sailboat',t('已装备鲸光 · 回港','Whalelight on · Home'),'primary'):act('equip','Sparkles',t('装备「鲸光」','Equip Whalelight'),'primary')}
      ${act('reset','RotateCw',t('再开一班','Try another route'),'quiet')}
      ${saved&&opts.keep?'':`<p class="note">${t('本次进度未保存。','This round was not saved.')}</p>`}
    </div>`;
  }
  function render(focus=''){
    if(!host())return;
    if(done(s))complete();else draw();
    if(focus)$('[data-f="'+focus+'"]')?.focus({preventScroll:true});
  }


  function tell(txt){
    last=txt;const el=$('.fair-coach span');if(el)el.textContent=txt;
  }
  function flash(indices,css='hint'){
    for(const j of indices){
      const el=$(typeof j==='string'?'[data-f="'+j+'"]':'[data-index="'+j+'"]');
      if(!el)continue;el.classList.add(css);
      if(opts.reduce||!el.animate||css==='hint')continue;
      el.querySelector('.fair-pic')?.animate([{scale:'.74',translate:'0 4px',opacity:.74},{scale:'1.16',translate:'0 -3px'},{scale:'1',translate:'0 0'}],{duration:385,easing:'cubic-bezier(.18,.8,.25,1)'});
    }
  }
  function preview(a,focus,hit){
    active=a[1];last='';render();flash([a[1],a[2]]);
    const label=name(hit.piece),higher=name(hit.piece+1);
    const d=document.createElement('dialog');
    d.className='fair-confirm';
    d.setAttribute('aria-labelledby','impactTitle');d.setAttribute('aria-describedby','impactDetails');
    const effect=hit.ready?t('这一单已备齐。合成后要重新准备'+label+'。','This order is ready. After merging you will need another '+label+'.'):t('合成会用完台上的'+label+'。之后可以拆回。','This uses the last two '+label+' pieces. You can split the result later.');
    const delta=hit.extra?t('最少多用 '+hit.extra+' 步','At least '+hit.extra+' extra '+(hit.extra===1?'move':'moves')):t('仍可走最短路线','Same best total');
    d.innerHTML=`<div class="fair-preview">${pic(hit.piece)} + ${pic(hit.piece)} ${I('ChevronsRight',22)} ${pic(hit.piece+1)}</div>
    <h3 id="impactTitle">${t('第 '+hit.order+' 单需要'+label,'Order '+hit.order+' needs a '+label)}</h3>
    <div id="impactDetails"><p>${effect}</p>
    <div class="fair-delta${hit.extra?' more':''}"><span>${t('剩余最少步数','Min. moves left')}　<b>${hit.remaining} → ${hit.committed}</b></span><strong>${delta}</strong></div>
    <small>${t('含本次合成，按完成全部委托的最短解计算。','Includes this merge and the best continuation to finish all orders.')}</small></div>
    <div class="fair-options"><button type="button" class="soft" autofocus>${t('保留'+label,'Keep both')}</button><button type="button" class="primary">${t('合成'+higher,'Make '+higher)}</button></div>`;
    host().appendChild(d);
    const [keep,merge]=d.querySelectorAll('button');
    function resolve(yes){
      if(!d.open)return;
      d.close();d.remove();active=-1;noClick=0;
      if(yes)return perform(a,focus,true);
      last=t('已保留'+label+'，没有消耗步数。',label+' kept. No move spent.');
      sound.cue('button');render('b'+a[1]);
    }
    d.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();resolve(false)});
    keep.onclick=()=>resolve(false);merge.onclick=()=>resolve(true);
    sound.cue('page');d.showModal();
  }
  function perform(a,focus,confirmed=false){
    const [kind,i,j]=a,q=craft(s,a);if(!q)return;
    if(record.length>=2047&&!done(q)){tell(t('本局操作过多，撤回几步或换班。','Action limit reached. Undo or choose a route.'));return}
    const hit=confirmed?null:orderImpact(s,a,graph);if(hit)return preview(a,focus,hit);
    const before=s;record.push(a);s=q;active=-1;last='';store();
    if(done(q)){
      if(backup){sound.cue('win');render();return}
      pullAwards();awards.best[id]=Math.min(q.spent,awards.best[id]||Infinity);
      if(opts.keep)saved=setStore(awardKey,awards)&&saved;
      sound.cue('win');render();return
    }
    let changed=[];
    if(kind==='deliver'){
      sound.cue('win');
      last=t('委托送达。点西渡或东渡，接一批新货。','Delivered. Tap either boat to restock.');
    }else if(kind==='ship'){
      const free=isFairWind(before,i);sound.cue(free?'collect':'turn');
      changed=s.board.map((v,k)=>v&&!before.board[k]?k:-1).filter(j=>j>=0);
      last=(free?t('顺风免步数 · ','Free dock · '):'')+changed.map(k=>name(s.board[k])).join(' + ');
    }else if(kind==='pair'){
      changed=[j];sound.cue('merge'+rank(s.board[j]));
      if(!canDeliver(s))last=t('合成了'+name(s.board[j])+'。','Made '+name(s.board[j])+'.');
    }else if(kind==='split'){
      sound.cue('undo');changed=[i,before.board.indexOf(0)];
    }else sound.cue('button');
    if(canDeliver(s))last='';
    render(focus);flash(changed,'fresh');
  }
  function pick(i){
    if(!Number.isInteger(i)||i<0||i>=7||done(s))return;
    const x=s.board[i],u=active;
    if(u>=0&&u!==i){
      if(!x)return perform(['slide',u,i],'b'+i);
      if(s.board[u]===x&&rank(x)<4)return perform(['pair',u,i],'b'+i);
    }
    active=!x||u===i?-1:i;last='';sound.cue('button');render('b'+i);
  }
  function hint(){
    if(done(s))return;
    const q=nextWork(s,graph);if(!q)return;
    active=-1;helped=true;store();render('hint');sound.cue('page');
    const [kind,i,j]=q.a;
    if(kind==='deliver'){flash(['deliver']);return tell(t('两件齐了，现在交付。','Deliver your two pieces now.'))}
    if(kind==='ship'){flash(['s'+i]);return tell(i?t('让东渡靠岸。','Unload the East boat.'):t('让西渡靠岸。','Unload the West boat.'))}
    if(kind==='split'){active=i;render('hint');flash([i,'split']);return tell(t('将选中的'+name(s.board[i])+'拆为两件。','Split the selected '+name(s.board[i])+'.'))}
    flash([i,j]);
    const hit=orderImpact(s,q.a,graph);
    if(hit)return tell(t('把两件'+name(s.board[i])+'合成'+name(s.board[i]+1)+'会影响第 '+hit.order+' 单，仍有最短解。','Merging '+name(s.board[i])+' affects order '+hit.order+' but still allows a shortest route.'));
    tell(t('把两个'+name(s.board[i])+'合起来。','Merge both '+name(s.board[i])+' pieces.'));
  }
  function handle(k){
    last='';
    if(/^b\d$/.test(k))return pick(+k[1]);
    if(/^s[01]$/.test(k)){
      const i=+k[1];
      if(!s.sent)return tell(t('先合成方灯和海螺，交付首单后船只才会靠岸。','Deliver a Lamp and a Conch before the first boats dock.'));
      if(!sailing(s,i))return tell(t('这艘船已经卸完货。','This boat is empty.'));
      if(spaces(s)<2)return tell(t('接货需要两个空位。先合成，或使用「下一步」。','Two spaces needed. Merge first or ask for a hint.'));
      return perform(['ship',i],k);
    }
    if(/^r[0-6]$/.test(k)){
      id=+k[1];record=[];active=-1;helped=false;s=openFair(id);graph=fairGraph(id);
      sound.cue('page');store();render();return;
    }
    switch(k){
      case 'help':active=-1;sound.cue('page');return guide();
      case 'back':sound.cue('page');return render();
      case 'retry':if(backup)trial();return;
      case 'reset':if(backup)return;active=-1;sound.cue('page');return routes();
      case 'undo':if(!record.length||backup&&record.length<=trialSteps.length||done(s))return;record.pop();s=replayFair(id,record);active=-1;store();sound.cue('undo');return render(k);
      case 'deliver':return perform(['deliver'],'s0');
      case 'split':return perform(['split',active],'b'+active);
      case 'hint':return hint();
      case 'close':return $('[data-do="close"]').click();
      case 'equip':if(eligible()){opts.tail='whale';saveOptions();sound.cue('collect');render('close')}return;
    }
  }
  modal.addEventListener('click',e=>{
    const b=e.target.closest('[data-f]');if(!b||b.disabled||!host())return;
    if(e.detail>0&&performance.now()<noClick)return;
    handle(b.dataset.f)
  });
  // Pointer capture supports drag on a touchscreen and fast mouse swipes.
  modal.addEventListener('pointerdown',e=>{
    const box=e.target.closest('.fair-slot.object');
    if(!box||e.button!==0||!e.isPrimary||!host())return;
    drag={root:box,i:+box.dataset.index,x:e.clientX,y:e.clientY,id:e.pointerId,active:false};
    box.setPointerCapture(e.pointerId)
  });
  const under=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('.fair-slot');
  modal.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.active&&Math.hypot(dx,dy)<8)return;
    drag.active=true;
    const source=drag.root;source.classList.add('carrying');
    source.querySelector('.fair-pic').style.translate=dx+'px '+dy+'px';
    const goal=under(e);for(const b of all('.fair-slot'))b.classList.toggle('dragto',b===goal&&source!==b);
  });
  function stop(e,cancel=false){
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag;drag=null;
    if(!d.active||!host())return;
    noClick=performance.now()+120;
    const goal=cancel?null:under(e);
    if(goal&&goal!==d.root){
      const j=+goal.dataset.index;
      if(!s.board[j])return perform(['slide',d.i,j]);
      if(s.board[j]===s.board[d.i]&&rank(s.board[j])<4)return perform(['pair',d.i,j]);
      last=t('需要两个相同且未满级的物品。','Match two identical items below level four.');
    }
    active=-1;render();
  }
  modal.addEventListener('pointerup',e=>stop(e));
  modal.addEventListener('pointercancel',e=>stop(e,true));
  modal.addEventListener('lostpointercapture',e=>stop(e,true));
  return {open,eligible};
}
