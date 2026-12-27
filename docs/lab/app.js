
import {I,E,$,$$,state,main,close,root,loadData,popup,toast,link,button,ib,empty,head,urlFor,share,fmt,keys,getStore} from './kit.js';
const rail=$('#rail');
const entries={
  tour:['产品演示','CirclePlay','tour','tour','light'],
  overview:['关卡总览','LayoutDashboard','summary','overview','all'],
  path:['路径诊断','Route','summary','path','all'],
  runs:['对照回放','GitCompare','replays','runs','all'],
  risk:['风险排序','Radar','risk','risk','risk'],
  tune:['数值实验','FlaskConical','experiment','tune','all'],
  pearl:['珍珠与解锁','Shell','pearl','pearl','all'],
  dispatch:['到货排班','Boxes','dispatch','dispatch','shipments'],
  editor:['海图编辑','PencilRuler','editor','editor','light'],
  local:['我的航迹','NotebookText','replays','local','light'],
  field:['试玩研究','Users','field','field','light'],
  ab:['独立分流检验','Scale','external','ab','light'],
  review:['评审记录','ClipboardCheck','review','review','light']
};
const sets=[['版本分析',['overview','path','runs','risk']],['设计与调试',['tune','pearl','dispatch','editor','local']],['评审工具',['field','ab','review']]];
const nav=()=>sets.map(([h,items])=>`<div class="nav-group"><h2>${h}</h2>${items.map(key=>`<a href="#${key}" data-pane="${key}">${I(entries[key][1],19)}<span>${entries[key][0]}</span>${key==='review'?'<small id="noteCounter"></small>':''}</a>`).join('')}</div>`).join('');
rail.innerHTML=`<div class="brand"><a href="#overview"><img src="../assets/lens.svg" alt=""><span>潮镜<small>TideLens</small></span></a>${ib('menu','X','关闭导航')}</div>
 <div class="project-wrap"><a class="project" href="../"><img src="../assets/wake.svg" alt=""><span>灯潮航线<small>Lantern Wake</small></span>${I('Gamepad2',20)}</a></div>
 <nav aria-label="模块导航">${nav()}</nav>
 <div class="rail-bottom"><a href="../sql/">${I('Terminal',18)}SQL 工作台</a><a href="../studio/">${I('MonitorPlay',18)}试玩工坊</a><a data-pane="tour" href="#tour">${I('CirclePlay',18)}产品演示</a><a href="../study/">${I('BookOpenText',18)}开发手记</a><button data-a="help">${I('CircleHelp',18)}使用与数据说明</button><span class="version">TideLens 1.7 · LW-01</span></div>`;
let current=null,screen='',revision=0;
function updateCount(){
  const v=getStore(keys.issues);$('#noteCounter').textContent=Array.isArray(v)&&v.length?v.length:'';
}
function hide(){
  document.body.classList.remove('open-nav');$('#drawer')?.setAttribute('aria-expanded','false');
}
function help(){
  popup('使用与数据说明',`<div class="reading">
  <h3>从一条反例开始</h3>
  <p>在总览中选一关，查看超时、沉没和卡点。进入对照回放，找到结果翻转的一步。带着猜想进入数值实验，只改一个参数，再用评审记录导出结论和待验证事项。</p>
  <h3>六种数据不能混用</h3><ul><li><b>版本分析</b>以 12 关、3 个固定脚本、512 个种子形成 18,432 对模拟，A 为初稿，B 为发布版。两边共享随机输入。没有采集玩家数据。珍珠与解锁只重新计分，模拟存档按同一脚本的相邻种子分组。</li>
   <li><b>数值实验</b>在本机生成一批新对局。不同参数、筛选或种子都会改变结果。</li>
   <li><b>到货排班</b>对造灯铺七个班次的货物分码头重排，逐一计算可解性。排班、局面和操作均按规则枚举。导入的货单只在本机核对，试排不影响游戏中的船次或存档。</li>
   <li><b>我的航迹</b>只读本浏览器已结算的对局和显式导入的记录。可在游戏日志里清除本机航迹。</li>
   <li><b>试玩研究</b>只复核主动交回的单局回执。名额不等同于真人数量。邀请表与回执在本机保存，可备份或清除。</li>
   <li><b>独立分流检验</b>分析随机分组且每人只入组一次的外部汇总数。不可用于上面的成对模拟。</li></ul>
  <h3>数据如何保存</h3>
  <p>网站读取随包的模拟数据、图片和模型。草稿、评审和对局只保存在此浏览器。导入的独立分流表格在本地处理，刷新后清空。分享对局只包含海图规则和操作序列，链接可交给任何人打开。</p>
  <div class="tools">${link('../study/#benchmark','BookOpen','研究方法')}${button('shut','Check','知道了','primary')}</div></div>`);
}
const canonical=hash=>{
  const r=hash.slice(1);
  if(r.startsWith('track='))return ['local',new URLSearchParams(r)];
  if(r.startsWith('edit='))return ['editor',new URLSearchParams(r)];
  const [id,qs='']=r.split('?');return [Object.hasOwn(entries,id)?id:'overview',new URLSearchParams(qs)];
};
function mast(id){
  const name=entries[id][0];
  const cat=id==='tour'?'作品介绍':sets.find(([,a])=>a.includes(id))[0];
  const type=id==='tour'?'实机与脚本模拟':['overview','path','runs','risk','pearl'].includes(id)?'脚本模拟':id==='ab'?'外部数据 · 本地计算':id==='dispatch'?'规则枚举 · 本地试排':id==='tune'?'本机模拟':'本地工作区';
  $('#mast').innerHTML=`<button class="btn square" type="button" id="drawer" aria-label="打开导航" aria-expanded="false" data-a="menu">${I('Menu')}</button>
  <div class="crumb"><img src="../assets/lens.svg" alt=""><span>${cat}</span>${I('ChevronRight',14)}<b>${name}</b></div>
  <div class="mast-tools"><button data-a="help" class="data-src"><i></i>${type}</button>${link('../','Gamepad2','试玩','play-link')}${ib('help','CircleHelp','使用说明')}</div>`;
  document.title=name+' · 潮镜 TideLens';
  $$('[data-pane]').forEach(el=>el.dataset.pane===id?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current'));
  $('#foot').innerHTML=`<span>${I('CloudOff',15)} 本地计算，无需登录</span><a href="../study/">方法与复现</a><button data-a="help">数据说明</button>`;
  updateCount();
}
function showError(e){
  console.error(e);
  main.innerHTML=empty('CircleAlert','无法读取这一页',E(e?.message||'打开失败'),button('reload','RefreshCw','重新加载','primary')+link('#overview','Home','总览'));
}
async function navigate(){
  hide();close();const key=++revision;state.revision=key;
  current?.destroy?.();current=null;
  const [id,params]=canonical(location.hash);screen=id;
  mast(id);main.innerHTML='<div class="loading">正在准备工作区…</div>';
  window.scrollTo(0,0);
  try{
    const [,,mod,method,scope]=entries[id];
    const [lib]=await Promise.all([import('./'+mod+'.js'),loadData(scope)]);
    if(revision!==key)return;
    current=lib[method](params);
    current?.render?.();
  }catch(e){if(revision===key)showError(e)}
}
function task(a,el){
  switch(a){
    case 'menu':{
      const show=document.body.classList.toggle('open-nav');
      $('#drawer').setAttribute('aria-expanded',show);if(show)$('#rail a')?.focus();return;
    }
    case 'help':return help();
    case 'shut':return close();
    case 'reload':return location.reload();
    case 'permalink':return share(location.href);
    case 'print':return window.print();
    case 'saveNote':return current?.saveNote?.();
  }
  const [name,...args]=a.split(':');
  return current?.action?.(name,args,el);
}
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href]');
  if(a?.classList.contains('skip')){e.preventDefault();main.focus();return}
  if(a?.getAttribute('href').startsWith('#')){
    hide();if(a.hash===location.hash){e.preventDefault();navigate()}
  }
  const b=e.target.closest('[data-a]');
  if(!b||b.disabled)return;
  try{Promise.resolve(task(b.dataset.a,b)).catch(e=>toast(e.message||'操作未完成'))}catch(e){toast(e.message||'操作未完成')}
});
for(const type of ['input','change','submit','keydown','pointerover','pointerout','focusin','focusout']){
  document.addEventListener(type,e=>{
    if(type==='keydown'&&e.key==='Escape'&&document.body.classList.contains('open-nav')){hide();$('#drawer').focus();return}
    if(type==='submit')e.preventDefault();
    if(!current||root.open&&!root.contains(e.target))return;
    try{const result=current.event?.(e,type,e.target);
      if(result?.catch)result.catch(e=>toast(e.message||'操作未完成'))}catch(e){toast(e.message||'操作未完成')}
  });
}
$('#shade').addEventListener('click',hide);
root.addEventListener('click',e=>{if(e.target===root){const r=root.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
window.addEventListener('hashchange',navigate);
window.addEventListener('resize',()=>current?.resize?.());
window.addEventListener('storage',updateCount);
window.addEventListener('notes-changed',updateCount);
window.addEventListener('pageshow',e=>{if(e.persisted&&['local','review'].includes(screen))navigate()});
navigate();
