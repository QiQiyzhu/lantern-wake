
import {I,E,$,$$,main,toast,button,ib,link,empty,pill,note,tab,head,kpi,select,title,option,fmt,dec,pp,pct,sign,interval,badge,chartName,policyName,nameOf,state,p2,withClass,classDir,bots,maps,filterRows,validNum,exportPairs,compareNote,plans,deltaSpec,setFragment,LEVELS,byId,PILOTS} from './kit.js';
import {editorNote} from './review.js';
import {FIRST} from '../lib/first.js';
import {mapPair} from '../lib/compare.js';
import {summarize,groupSummaries} from '../lib/stats.js';
import {initial,compile,GRID,label,cell,commandText,RULES} from '../lib/sea.js';
import {still,nearest,surface} from '../lib/board.js';
import {urlFor,token} from '../lib/records.js';
const linkRun=(id=0,brain=-1,kind='down')=>'#runs?lv='+id+'&bot='+brain+'&kind='+kind;
function counterBook(d,v){
  const {a,b,gained,lost,n}=d;
  const keep=a.wins-lost,fail=n-b.wins-lost;
  const slices=[['两版均通关',keep,'#107b71','both'],['转为通关',gained,'#6cc8ae','up'],['转为失败',lost,'#df6847','down'],['两版均失败',fail,'#dfe7e5','neither']];
  let start=0;
  return `<div class="pair-stats">
    <div class="pair-ring"><svg viewBox="0 0 126 126" role="img" aria-label="配对结果">
     ${slices.map(([txt,x,c])=>{const offset=start;start+=100*x/n;
       return `<circle cx="63" cy="63" r="53" fill="none" stroke="${c}" pathLength="100" stroke-width="15" stroke-dasharray="${100*x/n} 100" stroke-dashoffset="${-offset}" transform="rotate(-90 63 63)"><title>${txt} ${fmt(x)}</title></circle>`}).join('')}
    </svg><div><b>${fmt(n)}</b><span>配对</span></div></div>
    <div class="pair-key">${slices.map(([txt,x,c,k])=>`<a class="pair-key-item" href="${linkRun(v.level,v.brain,k)}"><i style="background:${c}"></i><span>${txt}</span><b>${fmt(x)}</b></a>`).join('')}</div>
  </div>`;
}
const metrics={win:['通关率',1],late:['超时率',-1],sunk:['沉没率',-1],meanTurns:['回合数',-1],flawless:['无伤率',1]};
const chartLabel=(a,b)=>`<div class="legend"><span><i></i>${a}</span><span><i></i>${b}</span></div>`;
export const bars=(a,b,cap=1)=>`<div class="bar-pair"><span style="--v:${a/cap*100}%"></span><span style="--v:${b/cap*100}%"></span></div>`;
function levelBars(all,metric,focus,listOrder,brain){
  const lots=all.slice();
  const isCount=metric==='meanTurns',cap=isCount?Math.max(...lots.map(a=>Math.max(a.a.meanTurns,a.b.meanTurns)))*1.04:1;
  const value=x=>isCount?dec(x,1):pct(x,1);
  const order=listOrder==='delta'?((r,t)=>(t.b[metric]-t.a[metric]-r.b[metric]+r.a[metric])*metrics[metric][1]):listOrder==='value'?((r,t)=>r.b[metric]-t.b[metric]):((r,t)=>r.id-t.id);
  return `<div class="rank">
    <header><span>海图</span><span class="bar-key">${chartLabel('初稿 A','发布 B')}</span><span>初稿</span><span>发布</span><span>变化${isCount?'':' (pp)'}</span></header>
    ${lots.sort(order).map(z=>{
      const a=z.a[metric],b=z.b[metric],diff=b-a,ref='#path?lv='+z.id+'&bot='+brain;
      const alt=chartName(z.id)+'，'+metrics[metric][0]+'从'+value(a)+'到'+value(b);
      return `<a class="rank-row ${focus===z.id?'chosen':''}" href="${ref}" title="${alt}，打开路径诊断" aria-label="${alt}，打开路径诊断"><span class="rank-name"><em>${p2(z.id)}</em> ${nameOf(z.id)}</span>${bars(a,b,cap)}<span class="rank-a">${value(a)}</span><b>${value(b)}</b>${withClass(diff,sign(diff*(isCount?1:100),1),metrics[metric][1])}</a>`;
    }).join('')}
  </div>`;
}
function tier(d,card){
  return `<div class="kpis overview-kpis">
    ${kpi('发布版通关率',pct(d.b.win),`初稿 ${pct(d.a.win)}　${withClass(d.delta,pp(d.delta))}`,'lead','Flag')}
    ${kpi('超时率',pct(d.b.late),`${withClass(d.b.late-d.a.late,pp(d.b.late-d.a.late),-1)}　${fmt(d.b.timeouts)} 局`,'','Hourglass')}
    ${kpi('沉没率',pct(d.b.sunk),`${withClass(d.b.sunk-d.a.sunk,pp(d.b.sunk-d.a.sunk),-1)}　${fmt(d.b.sinks)} 局`,'','Anchor')}
    ${kpi('平均回合',dec(d.b.meanTurns),`初稿 ${dec(d.a.meanTurns)}　${withClass(d.b.meanTurns-d.a.meanTurns,sign(d.b.meanTurns-d.a.meanTurns),-1)} 回合`,'','Timer')}
  </div>`;
}
function breakdown(rows,key){
  const groups=groupSummaries(rows,'brain');
  return `<div class="policy-compare">${groups.map(r=>`<div><div class="between"><b>${policyName(r.brain)}</b><strong>${pct(r.b.win,1)}</strong></div>${bars(r.a.win,r.b.win)}<p class="mini">${PILOTS[r.brain].detail[0]}</p></div>`).join('')}</div>`;
}
function intervalText(d){
  return `<div class="uncertainty"><div class="between"><span>通关率差值</span><b>${pp(d.delta)}</b></div><div class="between sub"><span>95% 区间</span><span>${interval(d.ci)}</span></div></div>`;
}
export function overview(params){
  let f={level:validNum(params.get('lv'),0,12,0),brain:validNum(params.get('bot'),-1,2,-1)};
  let metric=Object.hasOwn(metrics,params.get('metric'))?params.get('metric'):'win',order=['delta','value'].includes(params.get('order'))?params.get('order'):'map';
  let rows,d,top,grouped;
  function table(){
    $('#rank').innerHTML=levelBars(grouped,metric,f.level,order,f.brain);
    setFragment('overview',{lv:f.level||null,bot:f.brain>=0?f.brain:null,metric:metric==='win'?null:metric,order:order==='map'?null:order});
  }
  function render(){
    rows=filterRows(state.pairs,f.level,f.brain);
    grouped=groupSummaries(filterRows(state.pairs,0,f.brain),'id');
    d=summarize(rows,2000);
    const list=groupSummaries(rows,'id').sort((x,y)=>y.lost-x.lost||y.delta-x.delta);
    top=list[0];
    const comp=state.score.proofs.filter(p=>!f.level||p.id===f.level);
    const n=comp.filter(p=>p.b.three).length;
    const k=comp.filter(p=>p.a.three).length;
    const counter=d.lost>0,source=counter?'down':d.gained?'up':'all';
    const why=counter?`${nameOf(top.id)}有 ${fmt(top.lost)} 对从通关变成失败，占选中范围内转败样本的 ${pct(top.lost/d.lost,1)}。`:
      d.gained?`有 ${fmt(d.gained)} 对从失败变成通关，暂无反向变化。`:'当前范围通关结果一致。可查看基础路径或切换其他关卡。';
    main.innerHTML=title('关卡总览',`初稿 A 与发布版 B 的同种子对照 · ${fmt(rows.length)} 对脚本模拟`,
      link('#tour','CirclePlay','64 秒演示')+button('export','Download','导出明细')+link('#tune?lv='+(f.level||12),'FlaskConical','新建实验','primary'))+
     `<div class="filters overview-filters"><div class="tools">${select('level',f.level,maps(),'样本关卡')+select('brain',f.brain,bots(),'策略筛选')}
      ${f.level||f.brain!==-1?button('reset','RotateCcw','清除','text'):''}</div>
      <div class="tools overview-links"><div class="tools meta">${I('Layers',16)} LW-01 <i></i> ${fmt(d.blocks)} 个种子 ${ib('permalink','Share2','复制筛选链接')}</div>${link('../sql/','Terminal','SQL 核对','text')}</div></div>`+
     tier(d,state.score)+
     `<div class="overview-grid">
      <section class="panel plot-panel">
       ${head('逐关表现',f.level?'表中保留全部关卡，当前选择已标出。':'选择一行查看掉队步骤与落点。',`<div class="tools">${select('metric',metric,Object.entries(metrics).map(([k,a])=>[k,a[0]]),'指标')+select('order',order,[['map','关卡顺序'],['delta','按改善排序'],['value','发布值升序']],'排序')}</div>`)}
       <div id="rank"></div>
       <div class="plot-caption">${I('Info',15)} <span>pp 表示百分点。每关 ${fmt(grouped[0].n)} 对，含同一批随机种子。</span></div>
      </section>
      <div class="aside-stack">
       <section class="panel pairs-panel">${head('通关结果变化','按关卡、脚本和种子逐对匹配。')}
         ${counterBook(d,f)}${intervalText(d)}
       </section>
       <section class="panel contrast">
         <div class="between"><span class="prompt-tag">${I('ScanLine',19)} ${counter?'优先复查':'样本观察'}</span><span class="index-tile">${p2(top.id)}</span></div>
         <h2>${counter?fmt(d.lost)+' 对结果转败':f.level?nameOf(f.level):'逐局核对'}</h2>
         <p>${why}</p>
         <div class="tools">${link(linkRun(top.id,f.brain,source),'GitCompare','对照回放','white')+button('flag','ClipboardCheck','记入评审','ghost')}</div>
       </section>
       <a class="quick-path" href="#path?lv=${top.id}&bot=${f.brain}">${I('Star',22)}<span><b>${k} / ${comp.length} → ${n} / ${comp.length} 关</b><small>存在可复现的三星路径</small></span>${I('ChevronRight',17)}</a>
      </div>
     </div>
     <section class="panel">${head('三种脚本的差异',f.level?chartName(f.level)+'，各策略单独计算。':'各策略覆盖相同的 12 关，等权汇总。',chartLabel('初稿','发布'))}
      ${breakdown(filterRows(state.pairs,f.level,-1))}
     </section>
     <div class="methodline">${I('Info',18)}<span>这是固定脚本下的模拟比较。95% 区间按整组种子重抽 2,000 次，未覆盖玩家偏好和未知关卡的差异。<a href="../study/#benchmark">查看评测方案</a></span></div>`;
    table();
  }
  function action(a){
    if(a==='reset'){f={level:0,brain:-1};render()}
    if(a==='export')exportPairs(rows);
    if(a==='flag')editorNote({title:d.lost?'核对「'+nameOf(top.id)+'」转败路径':'复核 '+plans(f),proof:plans(f)+'\n'+compareNote(rows,d),check:'逐步复查版本差异，再按相同随机种子单独验证参数。',tag:'版本比较'});
  }
  function event(e,t,el){
    if(t!=='change')return;
    const k=el.dataset.input;if(k==='brain'||k==='level'){f[k]=+el.value;render()}
    if(k==='metric'){metric=el.value;table()}
    if(k==='order'){order=el.value;table()}
  }
  return {render,action,event};
}


const sum=(rows,f)=>rows.reduce((n,r)=>n+f(r),0);
const funnel=(tot,v)=>[tot.n,tot.lights,tot.ready,tot.wins];
function funnelHTML(d) {
  const a=funnel(d.a),b=funnel(d.b);
  const names=['启航','拿到首灯','集齐海灯','靠岸通关'];
  return `<div class="funnel"><div class="fun-row fun-top"><span>里程碑</span><span>相对启航</span><span>完成数</span><span>逐步流失</span></div>
   ${names.map((t,j)=>`<div class="fun-row"><span>${t}</span>${bars(a[j],b[j],d.n)}<span><b>${fmt(b[j])}</b><small>${pct(b[j]/d.n,1)}</small></span><span class="sub">${j?fmt(b[j-1]-b[j]):'—'}</span></div>`).join('')}</div>`;
}
function bestPath(id,arm){
  const p=state.score.proofs[id-1][arm],active=arm==='b',par=active?byId(id).par:FIRST[id-1].par;
  const route=p.minSafe||p.shortest;
  const spec=active?byId(id).spec:FIRST[id-1].spec;
  const r={rules:RULES,kind:'sample',level:id,spec,commands:route,par};
  return `<div class="proof-row">
     <div class="between"><span class="sub">${active?'发布版 B':'初稿 A'} · 目标 ${par} 步</span>${pill(p.three?'可三星':p.minSafe?'无伤超步':'必然受伤',p.three?'green':'orange')}</div>
     <h3>最短 ${p.shortest.length} 步 · ${p.minSafe?'无伤 '+p.minSafe.length+' 步':'搜索未找到无伤路径'}</h3>
     <div class="ribbon">${route.map(x=>`<span>${commandText(x)}</span>`).join('')}</div>
     ${link(urlFor('','replay='+token(r)),'CirclePlay',p.minSafe?'回放最短无伤路线':'回放最短通关路线','text')}
    </div>`;
}
export function path(params){
  let level=validNum(params.get('lv'),1,12,12),brain=validNum(params.get('bot'),-1,2,-1);
  let arm=params.get('arm')==='a'?'a':'b';
  let heat=['fail','all','late','sunk','down'].includes(params.get('heat'))?params.get('heat'):'fail',hi=null,b,rows,d,values,selection;
  const types=[['fail','失败落点'],['late','超时落点'],['sunk','沉没落点'],['down','转败落点'],['all','全部终点']];
  const ref=()=>linkRun(level,brain,heat==='down'||heat==='late'||heat==='sunk'?heat:'all');
  function paintMap(){
    const el=$('#heatmap');if(!el)return;
    const top=Math.max(1,...values);
    still(el,b,initial(b),{heat:values.map(x=>x/top),values,highlight:hi,noShip:true});
  }
  function heatLayer(){
    b=compile(arm==='a'?FIRST[level-1].spec:byId(level).spec);
    values=Array(GRID.length).fill(0);
    selection=rows.filter(r=>heat==='down'?r.a.won&&!r.b.won:heat==='fail'?!r[arm].won:heat==='all'||r[arm].result===heat);
    for(const row of selection)values[row[arm].at]++;
    const order=values.map((n,i)=>[i,n]).filter(a=>a[1]).sort((x,y)=>y[1]-x[1]);
    hi=order[0]?.[0]??null;
    $('#distribution').innerHTML=`<div class="sea-map"><canvas id="heatmap" role="img" aria-label="${chartName(level)} 终点分布"></canvas>
     <div class="map-caption"><span>稀疏</span><i></i><span>密集</span></div></div><div class="heat-rank"><div class="between"><b>${fmt(selection.length)} 个终点</b>${pill(arm==='a'?'初稿 A':'发布 B')}</div>
      <div class="heat-list">${order.slice(0,5).map(([i,n])=>`<button data-a="cell:${i}" class="heat-row"><b>${label(i)}</b><span class="meter amber"><i style="--w:${100*n/order[0][1]}%"></i></span><span>${fmt(n)}</span></button>`).join('')||'<p class="sub">此条件下没有终点。</p>'}</div>
      <div id="bin"></div>
    </div>`;
    display(hi);setFragment('path',{lv:level,bot:brain>=0?brain:null,heat,arm});
  }
  function display(i){
    hi=i;
    $$('.heat-row').forEach(el=>el.classList.toggle('active',el.dataset.a==='cell:'+i));
    paintMap();
    const r=selection.find(r=>r[arm].at===i);
    const v=values[i];
    $('#bin').innerHTML=i==null?'':`<span class="tagline">${I('MapPinned',17)}${label(i)} · ${fmt(v)} 次 · ${pct(v/selection.length,1)}</span>${r?link('#runs?lv='+level+'&bot='+r.brain+'&kind=all&seed='+r.seed,'Play','查看一条航迹','text'):''}`;
  }
  function render(){
    rows=filterRows(state.pairs,level,brain);d=summarize(rows,2000);
    const s=byId(level),f=FIRST[level-1],diff=deltaSpec(f.spec,s.spec);
    const late=d.b.timeouts-d.a.timeouts,sinks=d.b.sinks-d.a.sinks;
    main.innerHTML=title('路径诊断',chartName(level)+' · '+diff+(f.par!==s.par?'，三星目标 '+f.par+' → '+s.par+' 步':''),
      link('../?level='+level,'Gamepad2','试玩本关')+link('#tune?lv='+level,'FlaskConical','试改数值','primary'))+
    `<div class="filters"><div class="tools">${select('level',level,maps(false),'海图')+select('brain',brain,bots(),'策略')}</div>
     <div class="tools">${ib('permalink','Share2','复制分析链接')+button('note','ClipboardCheck','记入评审')}</div></div>`+
    tier(d,state.score)+
    `<div class="split-grid path-top">
      <section class="panel">${head('目标漏斗','每对各取一次航局。完成数与流失取发布版。',chartLabel('初稿','发布'))}
      ${funnelHTML(d)}
      <div class="plot-caption">${I('Info',16)} 全灯之后仍需击破存活的海眼，并停在灯塔。</div></section>
      <section class="panel diagnosis">${head('结果拆分',fmt(rows.length)+' 对模拟 · '+(brain<0?'全部策略':policyName(brain)))}
      <div class="sublist">${[['转败对数',fmt(d.lost),null,'down'],['转胜对数',fmt(d.gained),null,'up'],['新版超时',fmt(d.b.timeouts),late,'late'],['新版沉没',fmt(d.b.sinks),sinks,'sunk']].map(([t,n,z,key])=>`<a href="${linkRun(level,brain,key)}"><span>${t}</span><strong>${n}</strong><span>${z===null?'对':withClass(z,sign(z,0),-1)}</span>${I('ChevronRight',16)}</a>`).join('')}</div>
      ${intervalText(d)}</section></div>
     <section class="panel map-panel">${head('对局结束在何处','按格统计最后停留位置。背景物件来自初始布局。',`<div class="tools">${tab(arm,[['a','初稿 A'],['b','发布 B']],'arm')+select('heat',heat,types,'终点范围')}</div>`)}
      <div id="distribution"></div>
      <div class="plot-caption">${I('MousePointerClick',16)} 选择海格或右侧行查看次数。热度按当前最大次数的平方根归一化，格内数字为实际次数。转败指 A 胜而 B 败。</div>
     </section>
     <section class="panel">${head('可达性证明','在规则允许的状态空间中做广度优先搜索。✦ 表示该步使用乘潮。',link('#editor?lv='+level,'PencilRuler','编辑海图'))}
     <div class="split2 proofs">${bestPath(level,'a')+bestPath(level,'b')}</div></section>`;
    heatLayer();
  }
  function action(a,[k]){
    if(a==='arm'){
      arm=k;$$('[data-a^="arm:"]').forEach(v=>v.setAttribute('aria-pressed',v.dataset.a.endsWith(k)));heatLayer();
    }
    if(a==='cell')display(+k);
    if(a==='note'){
      const p=hi==null?'':`\n${arm==='a'?'A':'B'} · ${types.find(x=>x[0]===heat)[1]} ${label(hi)} 占 ${fmt(values[hi])} / ${fmt(selection.length)}。`;
      editorNote({title:chartName(level)+' 的路径问题',proof:plans({level,brain})+'\n'+compareNote(rows,d)+p,tag:'路径诊断'});
    }
  }
  function event(e,t,el){
    if(t==='change'){
      if(el.name==='level'){level=+el.value;render()}
      if(el.name==='brain'){brain=+el.value;render()}
      if(el.name==='heat'){heat=el.value;heatLayer()}
    }
  }
  const onClick=e=>{
    if(e.target.id!=='heatmap')return;
    const el=e.target;const rect=el.getBoundingClientRect(),{layout}=surface(el);
    const a=nearest(e.clientX-rect.x,e.clientY-rect.y,layout);if(a!==-1)display(a);
  };
  main.addEventListener('click',onClick);
  return {render,event,action,resize:paintMap,destroy(){main.removeEventListener('click',onClick)}};
}
