import {freshDraft,checked} from '../lib/creative.js';
import {newRound,available,reduce,roundSteps,warn,compareDocks,edition} from '../lib/docks.js';
import {canDeliver} from '../lib/festival.js';

const $=id=>document.getElementById(id),pick=s=>document.querySelector(s);
const root=$('game'),sheet=$('sheet'),embedded=$('workorder');
const en=location.hash==='#en'||location.hash==='#en-alt';
const content=embedded?JSON.parse(embedded.textContent):null;
const alternative=content?.alt?checked(content.alt):null;
const initial=content?checked(content):freshDraft(en?'en':'zh',location.hash.endsWith('-alt')?1:0,location.hash==='#pair'?'question':'goal');
const asPreview=!!embedded&&location.href==='about:srcdoc'&&parent!==window;
let language=initial.lang,which=initial.scene,round=newRound(which),turns=[],selected=-1,signal='',lastClicked=-1;
let drag=null,noClick=0,proofCache=null,comparison=null,dialogKey='',muted=true,synth=null;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const t=(s,e)=>language==='en'?e:s;
const h=x=>String(x??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const draft=()=>language===initial.lang?initial:alternative||freshDraft(language,which);
const steps=(n)=>t(n+' 步',n+(n===1?' move':' moves'));
const names=[['空格','Empty'],['灯纸','Silk'],['方灯','Lamp'],['锦鲤灯','Koi'],['楼阁灯','Pagoda'],['扇贝','Shell'],['海螺','Conch'],['风铃','Chime'],['星盘','Astrolabe'],['鲸光','Starwhale']];
const label=n=>t(...names[n]);
const shapes={
 bell:'M4 17h16l-1.5-2.5V10a6.5 6.5 0 0 0-13 0v4.5L4 17ZM10 20q2 2 4 0',
 sound:'M3 9h4l5-5v16l-5-5H3zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3zM16 9l5 6m0-6-5 6',help:'M12 17v.01M9.2 9.5a2.9 2.9 0 0 1 5.7 0c0 2.6-2.9 2.5-2.9 4M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 restart:'M4 6v5h5m-5 0C6 1 20 2 20 12a8 8 0 0 1-14 5',
 undo:'M8 4 3 9l5 5M4 9h8c8 0 10 10 3 11h-4',
 check:'m5 12 4 5L19 7',close:'M6 6l12 12M6 18 18 6',
 sail:'M10 3 3 15h7zM13 2v13h8L13 2ZM2 18h20l-4 4H6Z',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0m-6-4-2.5 5.5L8 16l2.5-5.5L16 8Z',
 eye:'M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
};
const ic=(name,size=20)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
const art=(n,c='')=>n?`<i class="item item-${n} ${c}" aria-hidden="true" style="--x:${((n-1)%3)*50}%;--y:${Math.floor((n-1)/3)*50}%"></i>`:'<i class="vacant" aria-hidden="true"></i>';
const bt=(a,s,c='quiet',icon='',dis='')=>`<button type="button" data-run="${a}" class="${c}" ${dis?'disabled':''}>${icon?ic(icon,18):''}${h(s)}</button>`;
const ib=(a,name,s,pressed)=>`<button type="button" data-run="${a}" class="icon" aria-label="${h(s)}" title="${h(s)}" ${pressed==null?'':'aria-pressed="'+pressed+'"'}>${ic(name,20)}</button>`;

const pairable=n=>[3,6].includes(n)&&round.s.board.filter(x=>x===n).length===2;
function speak(s){$('spoken').textContent=s}
function chime(name){
  if(muted||document.hidden)return;
  try{
    if(!synth)synth=new (window.AudioContext||window.webkitAudioContext)();
    if(synth.state==='suspended')synth.resume().catch(()=>{});
    const chords={select:[586],chime:[587,880,1175],koi:[415,369],save:[659,784],commit:[392,587],split:[784,523],undo:[523,392],deliver:[523,659,784,1047,1318],off:[370]};
    const notes=chords[name]||chords.select;
    for(const [i,f] of notes.entries()){
      const o=synth.createOscillator(),v=synth.createGain(),at=synth.currentTime+.005+i*.082;
      o.type='sine';o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(f*.993,at+.36);
      v.gain.setValueAtTime(0,at);v.gain.linearRampToValueAtTime(.048,at+.014);v.gain.exponentialRampToValueAtTime(.0001,at+.38);
      o.connect(v);v.connect(synth.destination);o.start(at);o.stop(at+.39);
    }
  }catch{muted=true}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)synth?.suspend().catch(()=>{})});
window.addEventListener('pagehide',()=>{synth?.suspend().catch(()=>{})});
function report(tag){
  if(asPreview){
    parent.postMessage({product:edition,which,tag,turns,language},'*');
  }
}
function flare(target){
  if(motion.matches||!target||!target.animate)return;
  const r=target.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  for(let i=0;i<16;i++){
    const a=2*Math.PI*i/16,l=r.width*(.28+.44*((i*7)%13)/13),p=document.createElement('b');
    p.style.cssText='left:'+x+'px;top:'+y+'px;background:'+(i%3?'#ffda77':'#71ffe2');
    $('elements').append(p);
    let dx=Math.cos(a)*l,dy=Math.sin(a)*l;
    const effect=p.animate([{opacity:0,transform:'scale(.2)'},{opacity:1,offset:.18},{opacity:1,transform:`translate(${dx*.83}px,${dy*.83-12}px) rotate(80deg)`,offset:.64},{opacity:0,transform:`translate(${dx}px,${dy+7}px) rotate(150deg) scale(.6)`}],{duration:450+29*(i%6),easing:'ease-out'});
    effect.onfinish=()=>p.remove();
  }
}
function transfer(from,dest){
  if(motion.matches||!from?.animate||!dest)return;
  const a=from.getBoundingClientRect(),b=dest.getBoundingClientRect();
  const f=from.cloneNode(true);f.classList.add('ghost');f.style.left=a.left+'px';f.style.top=a.top+'px';f.style.width=a.width+'px';f.style.height=a.height+'px';
  $('elements').append(f);
  let dx=b.left+(b.width-a.width)/2-a.left,dy=b.top+(b.height-a.height)/2-a.top;
  const anim=f.animate([{opacity:.94,transform:'scale(1)'},{offset:.52,transform:`translate(${dx*.65}px,${dy*.55-18}px) rotate(-12deg) scale(1.08)`},{opacity:0,transform:`translate(${dx}px,${dy}px) scale(.35)`}],{duration:310,easing:'ease-in-out'});
  anim.onfinish=()=>f.remove();
}
function info(){
  const b=round.s.board;
  if(b.includes(4))return t('点楼阁灯，拆回两盏锦鲤灯。','Tap the Pagoda to split it back into two Koi.');
  if(canDeliver(round.s))return t('已备齐。把两件物品交给守塔人。','Both ready. Deliver to the keeper.');
  return draft().hint;
}
function tile(i){
  const n=round.s.board[i],active=i===selected,twin=!active&&selected>=0&&round.s.board[selected]===n;
  const possible=pairable(n),message=n===4?t('拆分','Split'):possible?t('可合成','Mergeable'):t('材料','Material');
  const cls=['cell',n===0?'blank':'',active?'grabbed':'',twin?'twin':'',possible?'pairable':'',n===4?'openable':'',n===7?'obtained':''].filter(Boolean).join(' ');
  return `<button type="button" class="${cls}" data-cell="${i}" aria-pressed="${active}" aria-label="${t('第 '+(i+1)+' 格','Slot '+(i+1))} · ${label(n)}${n?' · '+message:''}" ${!n?'disabled':''}>${art(n)}${n?'<span>'+label(n)+'</span>':''}${n===4?'<b>'+t('拆','Split')+'</b>':''}</button>`;
}
function dock(i){
  const n=4-round.s.pier[i],side=i?t('东渡','East'):t('西渡','West');
  return `<div class="pier ${n?'waiting':'gone'}">${ic('sail',26)}<span>${side}</span><b>${n?t('余 '+n+' 船',n+(n===1?' boat':' boats')):t('已卸完','Empty')}</b></div>`;
}
function need(n){
  const ok=round.s.board.includes(n);
  return `<div class="want ${ok?'got':'miss'}">${art(n)}<div><b>${label(n)}</b><span>${ok?ic('check',15)+t('已备','Ready'):t('还缺 1 件','Need 1')}</span></div></div>`;
}
function header(){
  const brand=ic('sail',22)+'<span>'+t('灯潮航线','Lantern Wake')+'</span>';
  return `<header>${embedded?'<div class="mark">'+brand+'</div>':'<a href="../#fair" class="mark">'+brand+'</a>'}
  <div class="rights">${embedded?'':'<a class="benchLink" href="../studio/">'+t('试玩工坊','Studio')+'</a>'}
  ${bt('lang',t('EN','中'),'icon lang')}${ib('mute',muted?'mute':'sound',muted?t('打开音效','Sound on'):t('静音','Mute'),!muted)}${ib('guide','help',t('玩法说明','How to play'))}</div></header>`;
}
function setFocus(sel){
  const f=pick(sel);if(f&&!f.disabled)f.focus({preventScroll:true});
}
function status(extra){
  const msg=extra||signal||info();
  if($('line'))$('line').textContent=msg;
  speak(msg);
}
function play(){
  document.documentElement.lang=t('zh-CN','en');
  document.title=t('守塔人的委托 · 灯潮航线','Lantern Fair · Lantern Wake');
  if(round.delivered){finish();return}
  const d=draft(),count=roundSteps(round);
  const ready=canDeliver(round.s),has=round.s.board.includes(4);
  const measureHeading=Array.from(d.title).reduce((s,x)=>s+(x.codePointAt(0)>255?1:.54),0);
  const period=t('守塔人的委托','Keeper’s request');
  root.innerHTML=header()+`<div class="pit">
    <section class="letter">
      <div class="kicker">${ic('bell',16)}${period}<i></i>${t('第 2 单','Order 2')}</div>
      <h1 class="${measureHeading>10?'tight':measureHeading>7.4?'medium':''}">${h(d.title)}</h1>
      <div class="need">
        <div class="items">${need(3)}<span class="plus" aria-hidden="true">+</span>${need(7)}</div>
        <div class="spent"><b>${count}</b><span>${t('已用步数','Moves')}</span></div>
      </div>
    </section>
    <section class="dockBoard" aria-label="${t('七格工作台','Seven-slot workbench')}">
      <div class="bench ${!turns.length&&selected<0?'try':''}">${dock(0)}${tile(0)}${dock(1)}${[1,2,3,4,5,6].map(tile).join('')}</div>
    </section>
    <section class="foot">
      <p id="line"></p>
      <div class="movebar">
        ${has?bt('split',t('拆回锦鲤灯','Split Pagoda'),'gold'):ready?bt('deliver',t('现在交单','Deliver order'),'gold','check'):bt('show',t('看看合成方法','Show recipe'),'soft','eye')}
        ${bt('undo',t('撤回','Undo'),'ghostbtn','undo',!round.actions.length)}${ib('reset','restart',t('重来','Restart'))}
      </div>
    </section>
  </div>`;
  status();
}
function finish(){
  const n=roundSteps(round);
  root.innerHTML=header()+`<section class="end">
   <div class="rays">${art(9)}</div>
   <div class="kicker">${ic('check',20)}${t('第 2 单已交付','Order 2 delivered')}</div>
   <h1>${t('灯塔亮了','The beacon is lit')}</h1>
   <div class="receipt">
     <div class="stamps">${art(3)}${art(7)}</div>
     <div><strong>${t('这笔订单用了 ','Order complete in ')+steps(n)}</strong>
     <p>${n===2?t('先合海螺，刚好留下锦鲤灯。','Merging Conches kept a Koi for the order.'):t('你拆回了锦鲤灯。先合海螺能省 '+(n-2)+' 步。','You recovered the Koi. A direct delivery takes two moves.')}</p></div>
   </div>
   <p class="tease">${t('先合锦鲤灯，一定会让整班更慢吗？','Does merging Koi first always slow down the whole shift?')}</p>
   <div class="endbuttons">${bt('proof',t('对照两份船序','Compare both routes'),'gold','compass')}${bt('reset',t('再玩一次','Replay'),'soft','restart')}</div>
   ${embedded?'':'<a class="more" href="../#fair">'+t('到造灯铺挑战完整三单','Play all three orders')+'</a>'}
  </section>`;
  speak(t('交付成功。','Delivered. ')+steps(n));
}

function showDialog(kind,title,body,focus=''){
  const was=sheet.open,back=sheet.querySelector('.scroll')?.scrollTop||0;
  dialogKey=kind;
  sheet.className='mode-'+kind;
  sheet.innerHTML=`<div class="dheader"><h2 id="dtitle" tabindex="-1">${h(title)}</h2>${ib(kind==='ask'?'save':'hide','close',t('关闭','Close'))}</div><div class="scroll">${body}</div>`;
  if(!was)sheet.showModal();
  if(focus)setFocus(focus);else setFocus('#dtitle');
  sheet.querySelector('.scroll').scrollTop=kind==='trail'&&was&&focus?back:0;
}
function closeSheet(){dialogKey='';if(sheet.open)sheet.close()}
function confirmKoi(){
  const impact=warn(round);
  showDialog('ask',t('会用掉第 2 单的灯','Order 2 needs a Koi'),
  `<div class="mergepic">${art(3)}<b>+</b>${art(3)}<b>=</b>${art(4)}</div>
  <p>${t('两盏锦鲤灯将合成楼阁灯。','Both Koi will merge into a Pagoda. ')}${impact.ready?t('第 2 单现在就能交，合完会少一盏锦鲤灯。','You can deliver now. This would leave you one Koi short.'):t('第 2 单还要一盏锦鲤灯。合成后可以再拆回。','You need a Koi for order 2. You can split it back later.')}</p>
  <div class="ctas">${bt('save',t('保留锦鲤灯','Keep both'),'gold')}${bt('commit',t('继续合成','Merge anyway'),'soft')}</div>`,'#sheet [data-run="save"]');
}
const blend=(a,b)=>`<div class="blend">${art(a)}<span>+</span>${art(a)}<span>=</span>${art(b)}<b>${label(b)}</b></div>`;
function guide(){
  showDialog('guide',t('七格工作台','Seven slots'),`
    <p>${t('给守塔人一盏锦鲤灯和一个风铃。点两件相同物品，或把一件拖到另一件上。','The keeper needs a Koi and a Chime. Tap two matching pieces or drag one onto the other.')}</p>
    <div class="recipes">${blend(6,7)}${blend(3,4)}</div>
    <p>${t('合成、拆分和交单各花 1 步。短试玩只开放本单涉及的两种合成、楼阁灯拆分和交单。两边显示余船，试玩中无需进货。','Each merge, split or delivery costs one move. This short round offers just these two merges, splitting the Pagoda and delivering. The docks show remaining boats. No cargo handling here.')}</p>
    <p class="faint">${t('键盘可用 Tab 选格，空格或回车确认，Esc 取消。完成后可查看全班最短路线。','Tab between items. Space or Enter to choose. Esc to cancel. See full routes after delivery.')}</p>
    <div class="ctas">${bt('hide',t('回到委托','Play'),'gold')}${bt('proof',t('船序对照','Compare docks'),'soft')}</div>`);
}
const getProof=()=>proofCache||(proofCache=compareDocks());
function compare(){
  const data=getProof();
  showDialog('proof',t('同样七格，三船未到','Same board. Three boats left.'),`
   <p>${t('第三班，只在第 11 次操作时换个码头。桌上物品、订单和已用步数相同，余船顺序不同。','Same third shift, order, inventory and cost. Changing the dock on action 11 changes where the last three boats wait.')}</p>
   <div class="proofSheet">${data.map(r=>`<section>
      <h3>${r.id?t('西渡 2 船，东渡 1 船','2 west · 1 east'):t('西渡 3 船，东渡已空','3 west · east empty')}${r.id===which?'<span>'+t('本局','Played')+'</span>':''}</h3>
      <div class="cargo">${r.cargo.map((f,j)=>`<div><span>${j?t('东','E'):t('西','W')}</span>${f.map(a=>'<i role="img" aria-label="'+label(a[0])+' + '+label(a[1])+'" title="'+label(a[0])+' + '+label(a[1])+'">'+art(a[0])+art(a[1])+'</i>').join('')||'<em>—</em>'}</div>`).join('')}</div>
      <div class="pathBtns">${['conch','koi'].map((kind,i)=>`<button type="button" class="route" data-path="${r.id}-${kind}">${art(i?3:6)}<span>${i?t('先合锦鲤灯','Koi first'):t('先合海螺','Conch first')}<b>${steps(r[kind].total)}</b></span>${ic('eye',17)}</button>`).join('')}</div>
   </section>`).join('')}</div>
   <p class="faint">${t('点步数看路线。包含第一手，计至交完第 3 单。有同款时卸船不计步。','Tap a cost for a step-by-step route. These are minimum remaining moves through order 3, including the first merge. The full rules allow free unloads when an item matches.')}</p>
   <p>${t('东渡有货，留着楼阁灯也能补出锦鲤灯。东渡已空，先合锦鲤灯就要多花一步。','With one eastern boat left, you can keep the Pagoda and make another Koi later. With the east dock empty, that first merge costs one more move.')}</p>
   <div class="ctas">${bt('other',t('换到另一份船序','Switch docks'),'gold')}${bt('hide',t('返回','Back'),'soft')}</div>
  `);
}
function describe([kind,n,a,b]){
  if(kind==='pair')return t('合成'+label(n+1),'Merge into '+label(n+1));
  if(kind==='split')return t('拆分'+label(n),'Split '+label(n));
  if(kind==='deliver')return t('交付第 '+n+' 单','Deliver order '+n);
  return t((n?'东渡':'西渡')+'卸下'+label(a)+'、'+label(b),(n?'East':'West')+' · '+label(a)+' + '+label(b));
}
function showTrail(where,whichRoute,idx=0,focus=''){
  const r=getProof()[where],p=r[whichRoute],a=p.trail[idx-1],state=a?.after||r.s;
  comparison={where,whichRoute,idx};
  const text=(where?t('西 2 东 1','2W / 1E'):t('西 3 东 0','3W / 0E'))+' · '+(whichRoute==='koi'?t('先合锦鲤灯','Koi first'):t('先合海螺','Conch first'));
  showDialog('trail',text,`
    <div class="proofBar">${bt('proof',t('全部路线','Routes'),'soft')}<span>${t('操作 ','Action ')+idx+' / '+p.trail.length}</span></div>
    <div class="trailslots">${state.board.map(n=>'<div>'+art(n)+(n?'<span>'+label(n)+'</span>':'')+'</div>').join('')}</div>
    <div class="reportrow"><span>${t('西渡余 ','West ')+(4-state.pier[0])}</span><span>${t('东渡余 ','East ')+(4-state.pier[1])}</span><span>${t('已交 ','Sent ')+state.sent+' / 3'}</span></div>
    <h3>${a?describe(a.summary):t('起始台面','Starting board')}</h3>
    <p role="status">${a?(a.cost?steps(1):t('顺风，免费卸货','Tailwind · free unload'))+'　·　':''}${t('共花费 ','Used ')+(a?.spent||0)+' / '+steps(p.total)}</p>
    <label class="scrub"><input type="range" id="position" aria-label="${t('复盘进度','Replay step')}" value="${idx}" min="0" max="${p.trail.length}" step="1"></label>
    <div class="ctas">${bt('prev',t('上一步','Previous'),'soft','',!idx)}${bt('next',idx===p.trail.length?t('从头看','Restart'):t('下一步','Next'),'gold')}</div>
    <details><summary>${t('完整操作记录','Action list')}</summary><ol class="allActs">${p.trail.map((a,i)=>`<li><button data-seek="${i+1}" type="button" class="${idx===i+1?'here':''}">${h(describe(a.summary))}<span>+${a.cost}</span></button></li>`).join('')}</ol></details>`,focus);
}
function seek(idx,focus=''){
  const {where,whichRoute}=comparison;
  const p=getProof()[where][whichRoute];
  showTrail(where,whichRoute,idx>p.trail.length?0:Math.max(0,idx),focus);
}
function fresh(other=false){
  closeSheet();
  if(other)which=1-which;
  turns=[];selected=-1;round=newRound(which);signal='';play();
  report(other?'switch':'reset');
}
function run(a,reverse=false){
  if(turns.length>=240){showDialog('limit',t('本局已记录 240 次操作','240 actions recorded'),'<p>'+t('请重开一次短试玩。','Please start another round.')+'</p><div class="ctas">'+bt('reset',t('重开','Restart'),'gold')+'</div>');return}
  const was=round;
  const next=reduce(round,a,reverse);
  if(!next)return;
  selected=-1;
  turns.push([a,+reverse]);round=next;signal='';chime(a);
  if(a==='koi'){confirmKoi();report(a);return}
  const cmd=round.actions[round.actions.length-1];
  const effect=a==='commit'||a==='chime';
  if(effect&&cmd)transfer(pick('[data-cell="'+cmd[1]+'"] .item'),pick('[data-cell="'+cmd[2]+'"] .item'));
  closeSheet();
  if(a==='save')signal=t('锦鲤灯留好了。','Koi kept. ')+info();
  if(a==='split')signal=t('两盏锦鲤灯已拆回。','Koi restored. ')+info();
  if(a==='undo')signal=t('已撤回。','Undone. ')+info();
  play();
  report(a);
  if(effect&&cmd){
    const node=pick('[data-cell="'+cmd[2]+'"]');
    node?.classList.add('pop');flare(node);setFocus('[data-cell="'+cmd[2]+'"]');
  }else if(a==='deliver'){
    flare(pick('.rays'));setFocus('[data-run="proof"]');
  }else if(a==='save')setFocus('[data-cell="'+was.pending[1]+'"]');
  else if(lastClicked>=0)setFocus('[data-cell="'+lastClicked+'"]');
}
function touch(i){
  if(sheet.open||round.delivered)return;
  lastClicked=i;
  const n=round.s.board[i];
  if(n===4){run('split');return}
  if(!pairable(n)){
    selected=-1;signal=n===7?t('风铃已备好。','Chime ready. ')+info():t('这件暂时没有同款。请找一对相同的物品。','No match for this piece. Try a matching pair.');
    play();chime('off');setFocus('[data-cell="'+i+'"]');return;
  }
  if(selected>=0&&i!==selected&&round.s.board[selected]===n){run(n===3?'koi':'chime',selected>i);return}
  selected=selected===i?-1:i;
  signal=selected<0?'':t('再选一件'+label(n)+'，合成'+label(n+1)+'。','Pick the other '+label(n)+' to make a '+label(n+1)+'.');
  play();setFocus('[data-cell="'+i+'"]');chime('select');
}
function action(a){
  if(['save','commit','undo','split','deliver'].includes(a))return run(a);
  switch(a){
    case 'proof':compare();break;
    case 'other':fresh(true);break;
    case 'reset':fresh();break;
    case 'next':seek(comparison.idx+1,'#sheet [data-run=next]');break;
    case 'prev':seek(comparison.idx-1,comparison.idx===1?'#sheet [data-run=next]':'#sheet [data-run=prev]');break;
    case 'guide':guide();break;
    case 'show':{
      const slots=round.s.board.map((n,i)=>n===6?i:-1).filter(i=>i!==-1);
      selected=slots[0]??-1;
      signal=t('海螺加海螺，合成风铃。','Two Conches make a Chime.');
      play();if(slots[1]!=null)setFocus('[data-cell="'+slots[1]+'"]');chime('select');break;
    }
    case 'lang':language=language==='en'?'zh':'en';signal='';selected=-1;play();setFocus('[data-run="lang"]');report('language');break;
    case 'mute':muted=!muted;if(muted)synth?.suspend().catch(()=>{});else chime('save');
      pick('header').outerHTML=header();setFocus('[data-run="mute"]');break;
    case 'hide':closeSheet();break;
  }
}

document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.dataset.cell!=null){
    if(e.detail===0||performance.now()>noClick)touch(+b.dataset.cell);
  }else if(b.dataset.run)action(b.dataset.run);
  else if(b.dataset.path){
    const [id,k]=b.dataset.path.split('-');showTrail(+id,k);
  }else if(b.dataset.seek)seek(+b.dataset.seek);
});
sheet.addEventListener('change',e=>{if(e.target.id==='position')seek(+e.target.value,'#position')});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(dialogKey==='ask')run('save');else closeSheet()});
document.addEventListener('keydown',e=>{
  if(asPreview&&!sheet.open&&e.key==='Escape'&&selected<0)report('exit-preview');
  if(!sheet.open&&e.key==='Escape'&&selected>=0){const i=selected;selected=-1;signal='';play();setFocus('[data-cell="'+i+'"]')}
});
function releaseDrag(){
  if(!drag)return;
  drag.ghost?.remove();drag=null;pick('.drop')?.classList.remove('drop');
}
root.addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-cell]');
  if(!b||!e.isPrimary||e.button!==0||!b.classList.contains('pairable'))return;
  releaseDrag();const i=Number(b.dataset.cell);
  b.setPointerCapture(e.pointerId);
  drag={pid:e.pointerId,el:b,i,x:e.clientX,y:e.clientY,ghost:null};
});
root.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pid)return;
  if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9)return;
  if(!drag.ghost){
    const item=drag.el.querySelector('.item'),r=item.getBoundingClientRect();
    const f=item.cloneNode(true);f.classList.add('ghost','carrying');f.style.width=r.width+'px';f.style.height=r.height+'px';
    $('elements').append(f);drag.ghost=f;
  }
  drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]');
  pick('.drop')?.classList.remove('drop');
  if(target&&target!==drag.el&&round.s.board[+target.dataset.cell]===round.s.board[drag.i])target.classList.add('drop');
});
root.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.pid)return;
  const d=drag;
  const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]');
  releaseDrag();
  if(!d.ghost)return;
  noClick=performance.now()+240;
  if(to&&to!==d.el&&round.s.board[+to.dataset.cell]===round.s.board[d.i]){
    selected=d.i;touch(+to.dataset.cell);
  }else status(t('松开时要对准相同的物品。','Release over a matching item.'));
});
root.addEventListener('pointercancel',releaseDrag);
window.addEventListener('blur',releaseDrag);
$('shine').innerHTML=Array.from({length:15},(_,i)=>`<b style="left:${(37*i+8)%99}%;top:${(77*i+11)%93}%;--lag:-${(17*i)%71/6}s;--flight:${9+i%7}s"></b>`).join('');
play();report('start');
if(asPreview){
  window.addEventListener('load',async()=>{
    if(document.fonts?.ready)await document.fonts.ready;
    // A sandbox may finish loading before its parent gets a layout pass.
    // Wait for positive sizes. A hidden editor tab also wakes on resize.
    let sent=false,poll=0,attempt=0;
    function check(){
      if(sent)return;
      clearTimeout(poll);
      const width=innerWidth,height=innerHeight;
      const box=document.querySelector('.movebar')?.getBoundingClientRect();
      if(!width||!height||!box?.width||!box.height){
        if(attempt<10)poll=setTimeout(check,Math.min(40*++attempt,300));
        return;
      }
      sent=true;removeEventListener('resize',check);
      const ok=!!document.querySelector('.bench')&&document.querySelectorAll('[data-cell]').length===7;
      const horizontal=Math.max(document.documentElement.scrollWidth-width,...Array.from(document.querySelectorAll('.need,.rights,header,.movebar,.letter,.bench,.cell,.foot button'),node=>node.scrollWidth-node.clientWidth));
      const vertical=document.documentElement.scrollHeight-height;
      parent.postMessage({product:edition,which,tag:'layout',width,height,horizontal,vertical,bottom:box.bottom,ok:ok&&box.bottom<=height+1},'*');
    }
    addEventListener('resize',check);check();
  },{once:true});
}
if(!embedded&&location.hash==='#proof')compare();
