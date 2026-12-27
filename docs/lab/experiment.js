
import {I,E,$,$$,main,toast,button,ib,link,share,empty,pill,note,tab,head,kpi,select,title,option,fmt,dec,pp,pct,sign,interval,badge,chartName,policyName,nameOf,state,p2,withClass,classDir,bots,maps,filterRows,validNum,exportPairs,compareNote,plans,deltaSpec,setFragment,LEVELS,byId,PILOTS,clamp,download,urlFor} from './kit.js';
import {inspector,divergence} from './replays.js';
import {editorNote} from './review.js';
import {FIRST} from '../lib/first.js';
import {expand,reproduce,mapPair} from '../lib/compare.js';
import {summarize} from '../lib/stats.js';
import {initial,compile,commandText,RULES,adjust} from '../lib/sea.js';
import {token} from '../lib/records.js';
import {queue} from './queue.js';
const variables={tide:['回合上限',-3,5,'Hourglass'],hull:['初始耐久',-2,3,'Heart'],charge:['初始潮能',-2,2,'Zap'],phase:['守卫相位',-2,3,'Radar'],power:['炮力',0,2,'Flame'],reach:['基础航距',-1,1,'Sailboat']};
const emptyDelta=()=>({tide:0,hull:0,charge:0,phase:0,power:0,reach:0});
const proposals=[
  ['开局潮能回调','将第 12 关的初始潮能恢复到 1，复查抢宝箱的走法。',{lv:12,changes:{charge:-1}}],
  ['只加一回合','给第 6 关再增加一回合，观察沉没与耗时。',{lv:6,changes:{tide:1}}],
  ['错开火力','将第 11 关全体守卫的出手相位推迟一拍。',{lv:11,changes:{phase:-1}}],
  ['零改动自检','保持参数不变，检验相同种子下的结果是否一致。',{lv:0,changes:{}}]
];
const fromParams=p=>{
  const c=emptyDelta();for(const [k,[t,lo,hi]] of Object.entries(variables))c[k]=validNum(p.get(k),lo,hi,0);
  const cfg={lv:validNum(p.get('lv'),0,12,12),bot:validNum(p.get('bot'),-1,2,-1),n:[32,128,512].includes(+p.get('n'))?+p.get('n'):128,
    start:validNum(p.get('start'),0,999999999,700100),source:p.get('source')==='edit-first'?'edit-first':'release',changes:c};
  if(!p.has('tide')&&!p.has('custom')&&!Object.keys(c).some(k=>p.has(k)))c[cfg.lv===12?'charge':'tide']=cfg.lv===12?-1:1;
  return cfg;
};
const encode=x=>({custom:1,lv:x.lv,bot:x.bot,n:x.n,start:x.start,source:x.source,...x.changes});
const signature=x=>JSON.stringify(encode(x));
const expected=x=>x.n*(x.lv?1:12)*(x.bot===-1?3:1);
const groupName=x=>(x.source==='edit-first'?'初稿':'发布版')+' · '+plans({level:x.lv,brain:x.bot});
const describe=x=>Object.keys(variables).filter(k=>x.changes[k]).map(k=>variables[k][0]+' '+sign(x.changes[k],0)).join('，')||'不改变参数';
function controls(x){
  return `<section class="panel knobs">
   ${head('实验配置','A 保留原参数，B 叠加下列偏移。',ib('clean','RotateCcw','偏移归零'))}
   <div class="form">
    <div class="split2"><label>关卡${select('lv',x.lv,maps(),'关卡')}</label><label>基线 A${select('source',x.source,[['release','发布版'],['edit-first','初稿']],'基线版本')}</label></div>
    <div class="split2"><label>策略${select('bot',x.bot,bots(),'策略')}</label><label>种子数${select('n',x.n,[[32,'32 · 快速'],[128,'128 · 常规'],[512,'512 · 复核']],'种子数')}</label></div>
    <label>起始种子<input id="start" name="start" type="number" step="1" min="0" max="999999999" required inputmode="numeric" value="${x.start}"></label>
    <div class="sliders">${Object.entries(variables).map(([k,[t,min,max,ico]])=>`<label class="slider-line"><span>${I(ico,16)}${t}</span><input class="adjust" name="${k}" aria-label="${t}偏移" type="range" min="${min}" max="${max}" step="1" value="${x.changes[k]}"><output id="val-${k}">${sign(x.changes[k],0)}</output></label>`).join('')}</div>
    <div id="beforeAfter"></div>
    <div id="computeButtons"></div>
    <p class="mini">回合 3–24，耐久 1–8，潮能 0–2，航距 1–3，炮力加成 0–2。超界值自动截到边界，相位按六拍循环。</p>
    </div></section>`;
}
function matrix(summary,type){
  return `<div class="scroller"><table><thead><tr><th>${type==='lv'?'关卡':'策略'}</th><th>对数</th><th>A 通关</th><th>B 通关</th><th>差值</th><th>转败</th></tr></thead><tbody>${summary.map(v=>`<tr><td>${type==='lv'?chartName(v.id):policyName(v.brain)}</td><td>${fmt(v.n)}</td><td>${pct(v.a.win,1)}</td><td>${pct(v.b.win,1)}</td><td>${withClass(v.delta,pp(v.delta,1))}</td><td>${fmt(v.lost)}</td></tr>`).join('')}</tbody></table></div>`;
}
function checks(o){
  const d=o.summary.all,errs=o.cert.filter(q=>q.feasible==='impossible'),safe=o.cert.filter(q=>q.safe==='solved'),budget=o.cert.filter(q=>q.feasible==='budget');
  const altered=o.cert.filter(v=>v.changed).length;
  const route=errs.length?'有 '+errs.length+' 关无解':budget.length?'有 '+budget.length+' 关未证实可解':'可通关 '+o.cert.length+' / '+o.cert.length;
  const caution=d.ci&&d.ci[0]<=0&&d.ci[1]>=0;
  const lines=[
    ['有效改动',altered+' / '+o.cert.length+' 关',!altered?'muted':''],
    ['路径可达性',route,errs.length?'red':budget.length?'orange':'green'],
    ['无伤路径',safe.length+' / '+o.cert.length+' 关',safe.length===o.cert.length?'green':'orange'],
    ['沉没率',pp(d.b.sunk-d.a.sunk),d.b.sunk>d.a.sunk?'red':'green'],
    ['平均回合',sign(d.b.meanTurns-d.a.meanTurns),d.b.meanTurns>d.a.meanTurns?'orange':''],
    ['结果转败',fmt(d.lost)+' 对',d.lost?'orange':'green']
  ];
  let text=!altered&&o.rows.every(r=>JSON.stringify(r.a)===JSON.stringify(r.b))?'两版规则与结果一致，验证通过。':errs.length?'有地图在当前步数内不可通关，请先修正。':budget.length?'搜索达到上限，尚不能判断全部地图是否可通关。':caution?'区间跨过零，暂时不能判断通关率改善方向。':d.delta>0?'当前脚本下通关率增加。请检查转败样本和耗时，再决定是否保留。':'当前脚本下通关率下降。请检查是否符合预期难度。';
  return `<div class="experiment-checks">${lines.map(([t,v,c])=>`<div class="between"><span>${t}</span>${pill(v,c)}</div>`).join('')}</div>${note(text,errs.length?'bad':budget.length||caution&&altered?'warn':'','ScanLine')}`;
}
export function tune(params){
  let x=fromParams(params),done=state.last?.sig===signature(x)?state.last:null,stop=null,box=null,filter='any',sampleIx=0,samples=[];
  const testMap=()=>{
    if(!x.lv)return '';
    const [a,b]=mapPair(x.lv,x.source,x.changes),par=Math.min(b.limit,byId(x.lv).par);
    const spec={rules:RULES,kind:'custom',level:0,spec:b.spec,commands:[],par};
    return urlFor('','chart='+token(spec));
  };
  function render(){
    box?.destroy();box=null;
    main.innerHTML=title('数值实验','在相同随机输入下试改参数。所有试验都在当前设备运行。',button('share','Share2','复制配置')+link('#editor?lv='+(x.lv||12),'PencilRuler','编辑海图'))+
    `<div class="labbench">${controls(x)}<div class="v-stack exp-work" id="work"></div></div>`+
    note('每对使用相同关卡、脚本和随机种子。区间按种子整块重采样 2,000 次。反复挑选参数会放大偶然结果，请换一批种子复核。');
    update();out();
  }
  function update(){
    const after=$('#beforeAfter'),c=x.lv?byId(x.lv).spec:null;
    const old=x.source==='edit-first'&&x.lv?FIRST[x.lv-1].spec:c;
    const change=x.lv?deltaSpec(old,adjust(old,x.changes)):describe(x);
    after.innerHTML=`<div class="knob-preview"><span>实际变化</span><b>${change}</b></div>`;
    $('#computeButtons').innerHTML=stop?button('stop','Square','停止计算','danger'):button('compute','Play','运行 '+fmt(expected(x))+' 对','primary');
    $$('.knobs input, .knobs select, .knobs [data-a=clean]').forEach(el=>el.disabled=!!stop);
    setFragment('tune',encode(x));
  }
  function out(){
    box?.destroy();box=null;
    if(stop)return;
    const el=$('#work');
    if(!done||done.sig!==signature(x)){
      el.innerHTML=`<section class="panel">${head('选择一个待验证的问题','也可直接调整参数后运行。')}
      <div class="proposals">${proposals.map(([h,p,v],i)=>`<button data-a="example:${i}"><span>${I(['Zap','Hourglass','Radar','CircleCheck'][i],20)}</span><b>${h}</b><p>${p}</p></button>`).join('')}</div></section>
      <section class="panel">${head('这次实验将回答什么')}
       <div class="sublist exp-scope"><div class="between"><span>基线</span><b>${groupName(x)}</b></div><div class="between"><span>方案 B</span><b>${describe(x)}</b></div><div class="between"><span>配对航局</span><b>${fmt(expected(x))} 对</b></div></div>
       <p class="sub">检查通关率、沉没率、平均回合和无伤可达性，回看结果翻转的对局。所有结果都来自本次计算，未连接真实玩家。</p></section>`;
      return;
    }
    const d=done.summary.all;
    const chance=d.delta;
    const xName=x.source==='edit-first'?'初稿':'发布版';
    el.innerHTML=`<section class="panel exp-out">${head('实验结果',groupName(x)+' · '+fmt(d.n)+' 对',pill('本机已完成','green'))}
      <div class="ab-score"><div><span>A · ${xName}</span><strong>${pct(d.a.win)}</strong><small>${fmt(d.a.wins)} 局通关</small></div><div><span>B · 调整后</span><strong>${pct(d.b.win)}</strong><small>${fmt(d.b.wins)} 局通关</small></div></div>
      <div class="effect"><b>通关率变化 ${withClass(chance,pp(chance))}</b><span>95% 区间　${interval(d.ci)}</span></div>
      ${checks(done)}
      <div class="tools">${button('note','ClipboardCheck','记入评审','primary')+button('csv','Download','导出明细')+button('json','FileJson','导出参数')+(x.lv?link(testMap(),'Gamepad2','试玩 B'):'' )}</div></section>
      <section class="panel">${head('分组差异','比较不同脚本，避免只看总体。')}${matrix(done.summary.byBrain,'brain')}${x.lv?'':matrix(done.summary.byLevel,'lv')}</section>
      <section class="panel row-examples">${head('抽检配对','查看哪些行为改变了结局。')}
       <div class="filters">${select('sample',filter,[['down','转败 '+d.lost],['up','转胜 '+d.gained],['any','全部 '+d.n]],'抽检结果')}<div class="tools" id="picker"></div></div><p id="trace-source" class="sub"></p></section>
      <div id="pairedRun" class="v-stack"></div>`;
    traces();
  }
  function traces(){
    box?.destroy();box=null;
    samples=filterRows(done.rows,0,-1,filter==='any'?'all':filter);
    sampleIx=clamp(sampleIx,0,Math.max(0,samples.length-1));const row=samples[sampleIx];
    $('#picker').innerHTML=ib('left','ChevronLeft','上一对',sampleIx?'':'disabled')+(row?sampleIx+1:0)+' / '+fmt(samples.length)+ib('right','ChevronRight','下一对',sampleIx+1<samples.length?'':'disabled');
    if(!row){$('#trace-source').textContent='当前范围没有这类样本。';$('#pairedRun').innerHTML='';return}
    $('#trace-source').textContent=chartName(row.id)+' · '+policyName(row.brain)+'脚本 · 种子 '+row.seed;
    const a=reproduce(row,'a',x.source,x.changes),b=reproduce(row,'b',x.source,x.changes);
    box=inspector([{name:'A · 对照',f:a},{name:'B · 实验',f:b}],divergence(a,b).first||0);
    $('#pairedRun').innerHTML=box.html();box.show();
  }
  function runTest(){
    if(stop||!$('#start').reportValidity())return;
    const sig=signature(x);
    box?.destroy();box=null;
    $('#work').innerHTML=`<section class="panel">${head('正在计算','依次执行两版策略，再验证可达路径。')}<progress id="work-progress" max="${expected(x)}" value="0"></progress><p class="sub" id="done-label">准备中…</p></section>`;
    stop=queue('experiment',structuredClone(x),ans=>{
      done={...ans,sig,rows:expand(ans.rows)};state.last=done;stop=null;
      filter=ans.summary.all.lost?'down':ans.summary.all.gained?'up':'any';sampleIx=0;update();out();
      if(innerWidth<840)$('#work').scrollIntoView({block:'start'});
    },(j,n)=>{$('#work-progress').value=j;$('#done-label').textContent=fmt(j)+' / '+fmt(n)+' 对'+(j===n?' · 正在验证路径':'')},
    e=>{stop=null;update();out();toast(e,4600)});
    update();
  }
  function action(a,args){
    if(a==='share')return share(location.href);
    if(a==='stop'){stop?.();stop=null;update();out();return}
    if(stop)return;
    if(a==='example'){
      const v=proposals[+args[0]][2];x={...x,...v,source:'release',changes:{...emptyDelta(),...v.changes}};
      render();if(innerWidth<840)$('.knobs').scrollIntoView({block:'start'});return;
    }
    if(a==='clean'){x.changes=emptyDelta();return render()}
    if(a==='compute')return runTest();
    if(!done||done.sig!==signature(x))return;
    if(a==='json')return download('TideLens-experiment.json',{version:'LW-01',parameters:x,summary:done.summary,proofs:done.cert,link:location.href,scope:'scripted paired simulation'});
    if(a==='csv')return exportPairs(done.rows,'TL-'+x.start);
    if(a==='left'||a==='right'){sampleIx+=a==='left'?-1:1;return traces()}
    if(a==='note'){
      box?.destroy();box?.show();
      const r=samples[sampleIx],q=done.summary.all;
      return editorNote({title:(x.lv?chartName(x.lv):'全关')+' · '+describe(x),tag:'参数试验',status:1,
        proof:groupName(x)+'\n种子 '+x.start+'–'+(x.start+x.n-1)+'。'+describe(x)+'。\n'+compareNote(done.rows,q,x.source==='release'?'发布版':'初稿','试验版')+(r?'\n抽检 '+chartName(r.id)+' · '+policyName(r.brain)+' · '+r.seed+' · 第 '+box.getStep()+' 步。':''),
        check:'对另一组未使用的种子复核，检查沉没和转败，组织小样本盲玩。'});
    }
    box?.action(a,args);
  }
  function event(e,t,el){
    if(t==='change'&&el.name==='sample'){filter=el.value;sampleIx=0;return traces()}
    if(stop)return;
    if(t==='input'&&el.classList.contains('adjust')){
      x.changes[el.name]=+el.value;$('#val-'+el.name).textContent=sign(+el.value,0);update();out();return;
    }
    if(t==='input'&&el.name==='start'&&el.validity.valid){x.start=+el.value;update();out();return}
    if(t==='change'&&['lv','bot','source','n'].includes(el.name)){
      x[el.name]=el.name==='source'?el.value:+el.value;update();out();return;
    }
    box?.event(e,t,el);
  }
  return {render,event,action,resize:()=>box?.resize(),destroy:()=>{stop?.();box?.destroy()}};
}
