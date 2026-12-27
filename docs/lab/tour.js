import {I,$,main,link,button,title,toast} from './kit.js';

const src='../tales/lens.mp4',poster='../tales/lens.webp';
const chapters=[
  [0,'再通关一次','第一关连续两次拿到 10 颗，第二次入账为零。主线只保留每关的最高纪录。'],
  [12,'从结算页提出问题','第二关拿到 11 颗，余额变成 21，解锁了「鎏金」。如何让下一条尾迹更早出现？'],
  [18,'按存档重算','固定 18,432 局脚本的每一步。同一脚本的四个相邻种子组成一份存档，每份尝试 48 局。'],
  [25,'给宝箱多加一颗','逐局总分多了 2,134 颗，384 份存档的总余额只多 1,172 颗。370 份余额提高，2 份提前解锁。'],
  [32,'定位到第 13 次尝试','整份存档的第 12 次尝试在第三关，多入账一颗。下一局各加 10 颗，余额变成 44 和 45，刚好跨过门槛。'],
  [41,'只把门槛调低一颗','保持宝箱奖励为 5 颗，只把「星蓝」解锁门槛从 45 颗降到 44 颗。7 份模拟存档提前解锁。'],
  [48,'换组复核','用同一批记录，把间隔 128 的种子编为一组。多给一颗和少要一颗分别让 1 份和 8 份存档提前解锁。'],
  [55,'决定下一步','先验证结算解释能否被理解。两种分组都来自相同脚本，无法判断真实玩家是否愿意重玩。']
];
const clock=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
export function tour(){
  let player,live=false,row=-1,seek=0;
  function highlight(){
    if(!live)return;
    let k=0;
    while(k+1<chapters.length&&player.currentTime>=chapters[k+1][0])k++;
    if(k===row)return;
    row=k;
    for(const b of main.querySelectorAll('.chapters button')){
      if(b.dataset.a==='chapter:'+k)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    }
  }
  function render(){
    main.innerHTML=title('奖励变多，会更早解锁吗？','实机操作与脚本重算 · 64 秒 · 音乐与画面字幕',
      button('permalink','Copy','复制链接')+link(src,'Download','下载影片','','download="TideLens.mp4"'))+
    `<div class="film-layout">
      <section class="film" aria-label="珍珠去哪了">
        <div class="film-screen">
          <video playsinline preload="none" aria-label="珍珠去哪了，64 秒潮镜演示" aria-describedby="filmText" poster="${poster}" src="${src}"></video>
          <button type="button" class="film-cover" data-a="chapter:0" aria-label="播放潮镜演示">${I('Play',26)}</button>
        </div>
        <div class="film-caption"><span>${I('MonitorPlay',18)} 灯潮航线　/　主线奖励</span>
        <button type="button" data-a="script">${I('BookText',16)} 文字版</button></div>
      </section>
      <section aria-label="章节" class="chapters"><h2>跳至章节</h2>${chapters.map(([s,n],i)=>`<button type="button" data-a="chapter:${i}"><span>${clock(s)}</span>${n}${I('Play',14)}</button>`).join('')}</section>
    </div>
    <p id="filmError" role="alert" hidden>此浏览器未能播放影片。可下载 MP4 或展开下方文字版。</p>
    <section class="film-try">
      <div><h2>带着同一批对局，自己算一遍</h2><p>比较 384 份模拟存档，观察哪一局提前解锁「星蓝」。</p></div>
      <div class="tools">${link('#pearl','Shell','宝箱 5 → 6')+link('#pearl?cost=5&target=44&k=4','Goal','门槛 45 → 44','primary')}</div>
    </section>
    <details id="filmText" class="film-script"><summary>文字版与计算方法</summary>
      ${chapters.map(([s,n,v],i)=>`<div><button type="button" data-a="chapter:${i}">${I('CirclePlay',17)} ${clock(s)}</button><p><b>${n}</b>　${v}</p></div>`).join('')}
      <div class="tools">${link('../study/#payout','BookOpen','分组与局限')+link('../data/balance.xlsx','FileSpreadsheet','下载数值表','','download="Balance.xlsx"')}</div>
    </details>`;
    player=$('.film video');live=true;row=-1;
    player.ontimeupdate=highlight;
    player.onloadedmetadata=()=>{if(live&&seek)player.currentTime=seek};
    player.onended=()=>{if(live){$('.film-cover').hidden=false;player.controls=false;player.load();row=-1;seek=0;highlight()}};
    player.onerror=()=>{if(live){$('#filmError').hidden=false;$('#filmText').open=true}};
    highlight();
  }
  function action(n,args,el){
    if(n==='script'){
      const s=$('#filmText');s.open=true;s.scrollIntoView({block:'start'});s.querySelector('summary').focus({preventScroll:true});
    }
    if(n!=='chapter'||!live)return;
    seek=chapters[+args[0]][0];$('.film-cover').hidden=true;player.controls=true;
    if(player.readyState>0)player.currentTime=seek;
    if(el.closest('details')||player.getBoundingClientRect().top<0)player.scrollIntoView({block:'center'});
    if(el.classList.contains('film-cover'))player.focus({preventScroll:true});
    player.play().catch(e=>{if(live&&e.name!=='AbortError')toast('请点视频控制条播放，或查看文字版。')});
  }
  return {render,action,destroy(){live=false;if(player){player.pause();player.removeAttribute('src');player.load()}}};
}
