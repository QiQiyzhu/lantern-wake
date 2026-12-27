import {scenes,sequence,token,parseTicket,receipt,flow,assess,version} from '../lib/transfer.js';
import {desk} from './desk.js';

const $=s=>document.querySelector(s),root=$('#root'),modal=$('#modal');
const langHash=()=>location.hash.slice(1).split('/');
let afterPreview=false,lastBoardTap=-Infinity;
let en=langHash().includes('en'),muted=true,ac,tm,card=null,log=[],seat=null,route='',review=0,panel=null;
export const T=(cn,english)=>en?english:cn;
export const btn=(a,label,cl='',attr='')=>`<button type="button" data-act="${a}" class="${cl}" ${attr}>${label}</button>`;
export const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const fileOut=(name,content,type='application/json')=>{
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([typeof content==='string'?content:JSON.stringify(content,null,2)],{type}));
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
};
export function toast(msg){
  clearTimeout(tm);$('#notice').textContent=msg;$('#notice').classList.add('open');
  tm=setTimeout(()=>{$('#notice').classList.remove('open');$('#notice').textContent=''},3800);
}
export function sheet(h,body){
  modal.innerHTML=`<h2 id="sheetTitle">${h}</h2>${body}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
export function close(){modal.close()}
export function topFocus(){
  root.querySelector('h1')?.focus({preventScroll:true});window.scrollTo(0,0);
}
function sound(notes){
  if(muted)return;
  try{
    ac??=new AudioContext();
    if(ac.state==='suspended')ac.resume().catch(()=>{});
    notes.forEach((f,i)=>{
      const o=ac.createOscillator(),g=ac.createGain(),now=ac.currentTime+i*.077;
      o.frequency.value=f;o.type='sine';g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.045,now+.015);g.gain.exponentialRampToValueAtTime(.0001,now+.39);
      o.connect(g).connect(ac.destination);o.start(now);o.stop(now+.41);
    });
  }catch{muted=true}
}
const arrows={
  go:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  sound:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  check:'<path d="m4 12 5 5 11-11"/>',quit:'<path d="m6 6 12 12M6 18 18 6"/>'
};
const ico=n=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${arrows[n]}</svg>`;
const names=[['空格','Empty'],['灯纸','Silk'],['方灯','Lamp'],['锦鲤灯','Koi'],['楼阁灯','Pagoda'],['扇贝','Shell'],['海螺','Conch'],['风铃','Chime'],['星盘','Astrolabe'],['鲸光','Starwhale']];
const name=x=>T(...names[x]),art=(x,c='')=>x?`<i class="item ${c}" style="--x:${((x-1)%3)*50}%;--y:${Math.floor((x-1)/3)*50}%" aria-hidden="true"></i>`:'<i class="empty" aria-hidden="true"></i>';
const answerLabel=v=>v===null?T('未回答','Not answered'):v==='unsure'?T('不确定','Unsure'):v==='yes'?T('能交','Yes'):v==='no'?T('不能交','No'):T('合','Merge ')+name(v);
const order=()=>`<div class="order"><div class="ticket"><span class="seal">02</span><span>${T('守灯人的订单','Keeper’s order')}<small>${T('必须各留一件','Keep one of each')}</small></span></div><div class="wanted">${art(3)}<b>${name(3)} ×1</b><span>+</span>${art(7)}<b>${name(7)} ×1</b></div></div>`;
function board(s,piece=0,after=false,caption=''){
  const mark=s.options[piece],cells=after?mark.after.board:s.state.board;
  const qty=(x)=>cells.filter(v=>v===x).length;
  const desc=cells.map((x,i)=>{
    const j=Boolean(mark&&!after&&mark.a.includes(i)),k=Boolean(mark&&after&&i===mark.a[2]);
    const labels=x===8&&en?'Astro':x===4&&en?'Tower':name(x)||(en?'Empty':'空');
    return `<li class="${j?'selected':k?'made':!x?'blank':''}" style="--i:${i}"><span class="sr">${i+1} · ${j?T('选中','Selected '):k?T('新合成','Made '):''}${name(x)}</span>${art(x)}<span aria-hidden="true">${x?labels:T('空','Empty')}</span></li>`;
  }).join('');
  return `<div class="supply"><div class="benchline"><strong>${caption||T('第 '+s.num+' 班 · 七格工作台','Shift '+s.num+' · Workbench')}</strong><span>${T('锦鲤灯 '+qty(3)+'　风铃 '+qty(7),'Koi '+qty(3)+'   Chimes '+qty(7))}</span></div>
    <ol class="cells">${desc}</ol></div>`;
}
const result=(s,piece,equation=true)=>{
  const r=s.options[piece],n=name(piece),m=name(piece+1);
  const eq=`<div class="equation">${art(piece)}<span>+</span>${art(piece)}<span>→</span>${art(piece+1)}<b>${T('余下 '+r.left+' 件'+n,n+' left · '+r.left)}</b></div>`;
  return (equation?eq:'')+`<p>${r.ready?T('合成'+m+'后还有'+n+'和'+name(piece===3?7:3)+'，第 2 单仍能交。','After making the '+m+', both a Koi and a Chime remain. You can deliver now.'):T('合成'+m+'用完了'+n+'，第 2 单还差一件。可以拆回，但不能立刻交付。','The '+m+' used up all the '+n+' pieces. You could split it later, but you cannot deliver now.')}</p>`;
};
const safe=()=>T('样例练习 · 不计入研究','Practice · excluded from studies');
function head(){
  document.documentElement.lang=en?'en':'zh-CN';
  document.title=T('下一班 · 造灯铺 × 潮镜','Next Shift · Lantern Fair × TideLens');
  const inTask=!!card&&log.length>0&&!isOver();
  const sl=muted?T('打开音效','Enable sound'):T('关闭音效','Mute sound');
  $('#top').innerHTML=`<div class="mast"><a class="brand" ${inTask||route==='desk'?'href="#"':'href="../play/"'} ${inTask?'data-act="leave"':''}><img src="../assets/wake.svg" alt="">${T('造灯铺','Lantern Fair')}<span>× ${T('潮镜','TideLens')}</span></a>
     <nav>${btn('sound',ico(muted?'mute':'sound'),'icon',`aria-label="${sl}" title="${sl}" aria-pressed="${!muted}"`)}
     ${btn('lang',en?'中文':'EN','quiet','aria-label="'+T('English','简体中文')+'"')}
     ${inTask?btn('leave',T('结束','End'),'quiet'):!seat&&route==='desk'?btn('home',T('返回','Back'),'quiet'):!seat?btn('desk',T('研究台','Study desk'),'quiet'):''}</nav></div>`;
  $('#foot').innerHTML=`<span>${seat?T('自愿参与 · 回执由你决定是否交回','Voluntary · You control your receipt'):route==='desk'?T('批次保存在创建它的浏览器中','Batches stay in this browser'):safe()}</span><span>${version}</span>`;
}
function home(){
  const a=card.arm;
  const hero=`<div class="fish" aria-hidden="true"><i class="orb"></i>${art(7,'swing')}${art(3,'float')}<span>✦</span></div>`;
  root.innerHTML=`<section class="intro"><div class="intro-h">${hero}
    <div class="copy"><div class="eyebrow">${T('守灯人的第 2 单','THE KEEPER’S ORDER · 02')}</div><h1 tabindex="-1">${T('下一班','Next Shift')}</h1>
      <p>${T('七个格子，三班新货。<br>合得更高级，还能马上交单吗？','Seven slots. Three new shipments.<br>Can you merge and still deliver?')}</p></div></div>
    <div class="intro-b"><div class="brief"><b>${T('先看一个例子，再独立试三次。','One example, then three solo decisions.')}</b>
    <p>${T('两件相同的物品可以合成一件更高级的。订单只收指定物品，高一级的也不能代替。','Merge two identical pieces into one higher tier. The keeper only accepts the exact items shown.')}</p>
    ${seat?`<p class="consent">${T('自愿试玩。只记录随机名额、版本、题序和选择。可随时停下。页面不上传答案，结束后可自行下载回执交给邀请者。请只做一次。','Voluntary playtest. Only your random slot, variant, question order and choices go into the receipt. Stop at any time. No answers are uploaded. You may download the receipt and give it to the host. Please try once only.')}</p>`:''}</div>
    <div class="entry">${btn('start',T(seat?'自愿参加':'开始练习',seat?'Join voluntarily':'Start practice')+ico('go'),'primary wide')}
    ${seat?btn('decline',T('不参加','Decline'),'sub'):btn('switch',a==='B'?T('切换到 A · 直接看示范','Switch to A · example first'):T('切换到 B · 先猜再看','Switch to B · predict first'),'sub')}</div>
    </div>${seat?'':`<div class="under"><b>${a==='B'?T('B · 先猜再看','B · Predict first'):T('A · 直接看示范','A · Example first')}</b>${T('可切换示范方式，两版共用同一批练习题。','Switch methods to compare the same tasks.')}</div>`}</section>`;
}
const isOver=()=>!!card&&(log.at(-1)?.[0]==='stop'||log.length===flow(card).length);
const step=()=>flow(card)[log.length]?.[0];
function ask(){
  const k=step(),predict=k==='predict',explain=k==='explain',confidence=k==='confidence',s=scenes[predict||explain?'lesson':k],i=sequence(card.order).indexOf(k);
  const stepName=predict||explain?T('示范','Example'):confidence?T('回顾','Reflect'):T('独立练习 '+(i+1)+' / 3','Solo '+(i+1)+' / 3');
  const progress=`<div class="ruler"><span>${stepName}</span><div class="steps" aria-hidden="true">${[0,1,2].map(n=>`<i class="${confidence||n<i?'done':n===i?'active':''}"></i>`).join('')}</div></div>`;
  if(confidence){
    root.innerHTML=`<section class="panel small">${progress}<h1 tabindex="-1">${T('刚才的选择，有把握吗？','How sure did you feel?')}</h1>
      <p>${T('回想你挑选合成材料的那一刻。这一题不计分。','Think about the pair you just picked. This is optional and unscored.')}</p>
      <div class="choices">${btn('answer:sure',T('有把握','Confident'),'choice')+btn('answer:unsure',T('不太确定','Unsure'),'choice')}</div>
      ${btn('answer:skip',T('跳过，看结果','Skip to results'),'sub')}</section>`;return;
  }
  const askText=explain?T('第 2 单会少一盏灯','Order 2 loses its Koi'):i===2?T('先合哪一对，仍能立刻交单？','Which merge keeps the order ready?'):T('合成标出的两件后，还能立刻交单吗？','Merge the two marked pieces. Can you still deliver now?');
  const pairButtons=[3,7].map(n=>btn('answer:'+n,art(n)+answerLabel(n),'choice')).join('');
  const note=explain?T('先数清会用掉几件，再看有没有剩。','Count what the merge uses, then what remains.'):i===2?T('这次由你选。只合一次，不拆分、不进货。','Your call. Merge once, without splitting or taking new cargo.'):T('只合这一次。不拆分，不进货。','One merge only. No splitting or restocking.');
  const answers=`<div class="choices">${i===2?pairButtons:['yes','no'].map(n=>btn('answer:'+n,answerLabel(n),'choice')).join('')}</div>${btn('answer:unsure',answerLabel('unsure'),'sub')}`;
  root.innerHTML=`<section class="panel">${progress}<h1 tabindex="-1">${askText}</h1><p>${note}</p>
    ${order()}${explain?`<div class="swapbar"><b>${T('第 2 班','Shift 2')}</b>${btn('toggle',afterPreview?T('看合成前','See before'):T('看合成后','See after'),'compact','aria-pressed="'+afterPreview+'"')}</div>`:''}${board(s,s.piece,explain&&afterPreview,explain?(afterPreview?T('合成后','After'):T('合成前','Before')):'')}
    ${explain?`<div class="feedback">${result(s,s.piece)}</div>${btn('answer:next',T('换一班新货','Try a new shift')+ico('go'),'primary next')}`:answers}
    </section>`;
}

function done(){
  const a=assess(card,log),q=a.verdicts[review],sc=scenes[q.k];
  const h=(a.judgments&&a.move)?T('三班都看准了','All three read correctly'):T('再看合完后还剩什么','What remains after merging?');
  const reportBtn=seat?btn('file',T('下载我的回执','Save my receipt'),'primary')+btn('decline',T('清除本页答案','Clear answers'),'quiet'):btn('retry',T('再练一次','Retry'),'primary')+`<a href="../play/" class="quiet">${T('去造灯铺交单','Play Lantern Fair')}</a>`;
  if(a.stopped){
    root.innerHTML=`<section class="panel small"><h1 tabindex="-1">${T('已结束这次练习','Session ended')}</h1><p>${seat?T('没有上传。可以下载未完成的回执，也可以直接清除。','Nothing uploaded. Download your partial receipt or clear your answers.'):safe()}</p><div class="tools">${reportBtn}</div></section>`;
    return;
  }
  const p=q.chosen||q.correct;
  const badge=x=>x?T('正确','Right'):T('未答对','Missed');
  const grade=a.verdicts.slice(0,2).filter(x=>x.hit).length;
  const outcome=`<div class="grade"><span>${T('判断题','Judgments')} <strong>${grade}/2</strong></span><span>${T('选材料','Action')} <strong>${a.move?'1':'0'}/1</strong></span></div>`;
  const reviewLine=`<div class="reviewMenu" role="group" aria-label="${T('逐题回看','Review choices')}">${a.verdicts.map((v,i)=>btn('review:'+i,ico(v.hit?'check':'quit')+T('第 '+scenes[v.k].num+' 班','Shift '+scenes[v.k].num),'chip',`aria-pressed="${i===review}"`)).join('')}</div>`;
  const compare=`<p class="verdict"><strong>${badge(q.hit)}</strong> · ${T('你的选择','You chose')} ${answerLabel(q.answer)}　${T('答案','Answer')} ${answerLabel(q.correct)}</p>`;
  const other=q.k==='koi'||q.k==='chime'?`<p class="other">${T('如果改为合'+name(10-p)+'，会剩 '+sc.options[10-p].left+' 件'+name(10-p)+'。','Merging '+name(10-p)+' instead leaves '+sc.options[10-p].left+' '+name(10-p)+'.')}</p>`:'';
  root.innerHTML=`<section class="panel results"><div class="ruler"><span>${T('本次练习','This practice')}</span>${outcome}</div><h1 tabindex="-1">${h}</h1>
    <p>${T('第 2 单始终需要 1 盏锦鲤灯和 1 个风铃。点班次回看。','Order 2 always needs one Koi and one Chime. Pick a shift to review.')}</p>
    ${reviewLine}${compare}
    ${board(sc,p,false,T('合成前','Before'))}${board(sc,p,true,T('合成后','After'))}
    <div class="summary">${result(sc,p,false)}${other}</div>
    <div class="tools">${reportBtn}</div>
    ${seat?`<p class="fine">${T('页面不会上传回执。要交回，请自行转交下载的 JSON 文件。','No upload. Give the downloaded JSON to the host only if you choose to.')}</p>`:''}</section>`;
}
function enter(k){
  if(k==='desk')location.hash='desk'+(en?'/en':'');
  else location.hash=(k||'')+(en?'/en':'');
}
function routeNow(){
  close();log=[];review=0;afterPreview=false;seat=null;card=null;panel=null;
  route=langHash()[0];
  if(route==='desk')panel=desk({T,btn,esc,fileOut,toast,sheet,close,topFocus,root,english:()=>en});
  else if(route.startsWith('join=')){
    try{seat=parseTicket(route.slice(5));card=seat}
    catch{route='invalid'}
  }else if(['','A','B','en'].includes(route))card={batch:'000000000000',slot:'000000000000',arm:route==='A'?'A':'B',order:0};
  else route='invalid';
  render();
}
function render(top=true){
  head();
  root.className=panel?'research':'';
  if(panel)panel.render();
  else if(route==='invalid')root.innerHTML=`<section class="panel small"><h1 tabindex="-1">${T('没有读到完整邀请','Incomplete invitation')}</h1><p>${T('请向邀请者索取原链接。普通练习不会生成研究回执。','Ask the host for the full link. Practice does not issue receipts.')}</p>${btn('home',T('进入普通练习','Practice instead'),'quiet')}</section>`;
  else if(route==='declined')root.innerHTML=`<section class="panel small"><h1 tabindex="-1">${T('本页没有保留答案','Answers cleared')}</h1><p>${T('可以关闭此页。已自行下载的文件仍由你保管。','You may close this page. Any files already downloaded remain yours.')}</p></section>`;
  else if(!log.length)home();
  else if(isOver())done();
  else ask();
  if(top)topFocus();
}
function act(ev){
  const b=ev.target.closest('[data-act]');if(!b||b.disabled)return;ev.preventDefault();
  const [k,v]=b.dataset.act.split(':');
  if(k==='close'){close();return}
  if(k==='sound'){
    muted=!muted;sound([523,784]);head();$('#top [data-act="sound"]').focus({preventScroll:true});return;
  }
  if(k==='lang'){en=!en;render(false);$('#top [data-act="lang"]').focus({preventScroll:true});return}
  if(k==='desk'||k==='home'){enter(k==='desk'?'desk':'');return}
  if(panel){panel.action(k,v);return}
  if(k==='switch'){enter(card.arm==='B'?'A':'B');return}
  if(k==='retry'){log=[];review=0;afterPreview=false;render();return}
  if(k==='toggle'&&step()==='explain'){afterPreview=!afterPreview;sound([523,784]);ask();root.querySelector('[data-act="toggle"]').focus({preventScroll:true});return}
  if(k==='decline'){
    close();log=[];card=null;route='declined';render();return;
  }
  if(k==='leave'){
    sheet(T('现在结束吗？','End now?'),`<p>${seat?T('可以保留未完成的回执，或者直接清除答案。','You can save an incomplete receipt or clear your answers.'):T('本次练习将停止。','Practice will stop.')}</p><div class="tools">${btn('close',T('继续','Continue'),'primary')+btn('stop',T('结束练习','End now'),'quiet')}</div>`);return;
  }
  if(k==='stop'&&!isOver()&&log.length){close();log.push(['stop',step()]);render();return}
  if(k==='file'&&seat&&isOver()){fileOut('Next-Shift-'+seat.slot+'.json',receipt(seat,log));return}
  if(k==='review'&&isOver()){review=Number(v);done();root.querySelector('[data-act="review:'+v+'"]')?.focus({preventScroll:true});return}
  if(k==='start'&&!log.length){log.push(['start','ok']);sound([392,587]);render();return}
  if(k==='answer'&&log.length&&!isOver()){
    // A rapid repeat at the same pointer position should not answer the next board.
    if(ev.detail>0&&['short','spare'].includes(step())){
      const now=performance.now();
      if(now-lastBoardTap<240){toast(T('已换一班货，请看新库存。','New shift. Check the new inventory.'));return}
      lastBoardTap=now;
    }
    const [name,values]=flow(card)[log.length],value=v==='3'||v==='7'?Number(v):v;
    if(!values.includes(value))return;
    log.push([name,value]);if(isOver())review=Math.max(0,assess(card,log).verdicts.findIndex(a=>a.hit===false));
    sound(isOver()?[523,659,784,1046]:[523,659]);render();
  }
}
document.addEventListener('click',act);
document.addEventListener('change',e=>{if(panel)panel.change(e.target)});
window.addEventListener('hashchange',routeNow);
routeNow();
