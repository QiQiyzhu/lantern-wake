
import {I,E,$,$$,state,main,toast,link,button,ib,share,tab,fmt,pct,pp,dec,p2,stamp,crit,filterRows,exportPairs,option,select,maps,bots,head,kpi,title,note,empty,pill,chartName,nameOf,status,statusColor,policyName,readFile,clamp,validNum,deltaSpec,setFragment,urlFor,download,csv,byId,sign,meter,plans} from './kit.js';
import {editorNote} from './review.js';
import {features,featureLabels,predict,reproduce} from '../lib/compare.js';
import {still} from '../lib/board.js';
import {queue} from './queue.js';
const frac=(a,b)=>b?a/b:null;
function calibration(table){
  const pts=table.map(([n,m,y])=>[n,m,y]).filter(([n])=>n);
  return `<svg class="calib" viewBox="0 0 370 236" role="img" aria-label="按风险十分位区间统计预测与实际失败率"><g font-family="inherit" font-size="13">
    ${[0,.25,.5,.75,1].map(r=>`<path d="M45 ${197-174*r}H344" stroke="#d9e4e1" stroke-dasharray="4 4"/>
     <text x="36" y="${201-174*r}" text-anchor="end" fill="#657c7b">${pct(r,0)}</text><text x="${45+299*r}" y="220" text-anchor="middle" fill="#657c7b">${pct(r,0)}</text>`).join('')}
    <path d="M45 197L344 23" fill="none" stroke="#809c9d" stroke-width="1.5" stroke-dasharray="5 4"/>
    <polyline points="${pts.map(([,m,y])=>[45+299*m,197-174*y].join(',')).join(' ')}" fill="none" stroke="#148574" stroke-width="2"/>
    ${pts.map(([n,m,y])=>`<circle cx="${45+299*m}" cy="${197-174*y}" r="${3+Math.sqrt(n)/19}" fill="#148574" stroke="white" stroke-width="1.3"><title>${fmt(n)} 局 · 预测 ${pct(m)} · 实际 ${pct(y)}</title></circle>`).join('')}</g></svg>`;
}
function report(m){
  const d=m.score,b=m.baseline;
  return `<div class="kpis">
    ${kpi('ROC AUC',dec(d.auc,3),'仅关卡 '+dec(b.auc,3),'lead','ChartSpline')}
    ${kpi('平均精确率 AP',dec(d.ap,3),'仅关卡 '+dec(b.ap,3),'','Target')}
    ${kpi('Brier 分数',dec(d.brier,3),'仅关卡 '+dec(b.brier,3)+' · 低为优','','Gauge')}
    ${kpi('入选局失败率',pct(d.high.rate,1),'全部测试局 '+pct(d.rate,1),'','ScanLine')}
   </div>
   <div class="split2"><section class="panel model-card">${head('概率校准','横轴为预测风险，纵轴为实际失败比例。')}
   ${calibration(d.bins)}<div class="mini">每 10 个百分点分一箱，点越大样本越多，虚线表示完全校准。</div>
    <details><summary>查看各箱样本数</summary><div class="scroller"><table><thead><tr><th>风险箱</th><th>对局</th><th>预测均值</th><th>实际失败</th></tr></thead><tbody>
     ${d.bins.map(([n,x,y],j)=>`<tr><td>${10*j}–${10*(j+1)}%</td><td>${fmt(n)}</td><td>${pct(x,1)}</td><td>${pct(y,1)}</td></tr>`).join('')}</tbody></table></div></details>
   </section>
   <section class="panel model-card">${head('未见过的脚本','轮流移除一种策略，重新训练后只测被移除的策略。')}
     <div class="scroller"><table><thead><tr><th>留出策略</th><th>仅关卡 AUC</th><th>行为 AUC</th><th>Brier</th></tr></thead><tbody>
     ${m.leavePolicyOut.map(t=>`<tr><td>${policyName(t.policy)}</td><td>${dec(t.base.auc,3)}</td><td><b>${dec(t.test.auc,3)}</b></td><td>${dec(t.test.brier,3)}</td></tr>`).join('')}</tbody></table></div>
     ${note('去掉领航策略再训练，留出测试的 Brier 分数为 '+dec(m.leavePolicyOut[2].test.brier,3)+'。排序仍有区分度，概率会受策略变化影响。','warn','TriangleAlert')}
     <div class="tools">${link('../data/risk.json','FileJson','模型参数','text','download="LW-F3.1.json"')}${link('../study/#model','BookOpen','训练与验证','text')}</div>
    </section></div>
    <section class="panel">${head('模型说明','LW-F3.1 · 逻辑回归')}
    <dl class="facts"><dt>预测目标</dt><dd>发布版第 3 回合结束时仍在航行的脚本对局，最终是否失败。已结束的对局不入模。</dd>
    <dt>特征范围</dt><dd>用关卡截距和 10 个局面特征，按训练局的关卡均值中心化。脚本编号、种子和未来操作不入模。</dd>
    <dt>独立测试</dt><dd>训练种子 900100–901123，${fmt(m.train)} 局。测试种子 910100–910611，${fmt(m.test)} 局。测试关卡与训练相同。</dd>
    <dt>基准与阈值</dt><dd>基准用训练集各关失败均值。入选局取测试风险最高一成，按 ${pct(d.high.threshold)} 的边界含并列，共 ${fmt(d.high.n)} 局。</dd>
    <dt>适用边界</dt><dd>这只是一种回放抽检方法。未用真实玩家训练或校准，不能据此分析个人能力或预测留存。</dd></dl></section>`;
}
export function risk(params){
  const m=state.risk;
  let mode=params.get('tab')==='details'?'details':'queue';
  let level=validNum(params.get('lv'),0,12,0),brain=validNum(params.get('bot'),-1,2,-1),result=['pass','fail'].includes(params.get('res'))?params.get('res'):'all';
  let pointer=validNum(params.get('item'),0,50000,0),cancel=null,frame=null,view=[],current;
  function top(){
    return title('风险排序','第 3 回合结束时，哪些对局值得先看？',button('permalink','Share2','复制链接')+button('note','ClipboardCheck','记入评审','primary'))+
       `<div class="filters">${tab(mode,[['queue','抽检队列'],['details','模型评测']],'tab')}
       ${badgeInfo()}</div>`;
  }
  function badgeInfo(){return `<div class="tagline">${I('ScanLine',17)} LW-F3.1 · 仅脚本模拟</div>`}
  function updateURL(){setFragment('risk',{tab:mode,lv:level||null,bot:brain<0?null:brain,res:result==='all'?null:result,item:pointer||null})}
  function render(){
    updateURL();frame=null;
    if(mode==='details'){main.innerHTML=top()+report(m);return}
    if(!state.ranked){
      main.innerHTML=top()+`<section class="panel">${empty('Gauge','正在重放发布版前 3 步','只从已结束的第三回合提取局面，不读取后续动作。')}<progress value="0" max="12" id="calc"></progress></section>`;
      if(!cancel)cancel=queue('rank',m,probs=>{
        cancel=null;
        state.ranked=state.pairs.map((r,i)=>({r,p:probs[i]})).filter(x=>x.p!=null).sort((a,b)=>b.p-a.p||a.r.seed-b.r.seed||a.r.id-b.r.id||a.r.brain-b.r.brain);
        if(mode==='queue')render();
      },(pos,n)=>{if($('#calc'))$('#calc').value=pos},e=>{cancel=null;toast(e);mode='details';render()});
      return;
    }
    const eligible=state.ranked.filter(({r})=>(!level||r.id===level)&&(brain<0||r.brain===brain));
    const sample=eligible.slice(0,Math.min(100,eligible.length));
    const fail=a=>frac(a.filter(v=>!v.r.b.won).length,a.length);
    view=eligible.filter(({r})=>result==='all'||(result==='pass')===!!r.b.won);
    main.innerHTML=top()+
      `<div class="filters"><div class="tools">${select('lv',level,maps(),'关卡')+select('bot',brain,bots(),'脚本')+select('res',result,[['all','全部结果'],['pass','仅看通关'],['fail','仅看失败']],'回看结果')}</div>
      ${button('export','Download','导出队列','',view.length?'':'disabled')}</div>
      <div class="kpis">
      ${kpi('可评估脚本局',fmt(eligible.length),'到第 3 步仍在航行','','Layers')}
      ${kpi('整体失败率',pct(fail(eligible),1),'所选关卡与策略','','ChartColumn')}
      ${kpi('前 '+sample.length+' 局失败率',pct(fail(sample),1),'按预测风险降序抽检','lead','ScanLine')}
      ${kpi('测试 AUC',dec(m.score.auc,3),'独立测试 '+fmt(m.test)+' 局','','Target')}
      </div>`+
     (view.length?`<div class="split-grid audit">
       <section class="panel">${head('优先抽检',fmt(view.length)+' 条 · 选择一行解释风险')}<div id="risklist"></div></section>
       <section class="panel" id="reason"></section></div>`:
       `<section class="panel">${empty('Search','没有符合条件的对局','该关卡可能在第 3 回合前已经结算。',button('reset',null,'显示全部'))}</section>`)+
      note('队列来自 LW-01 发布版，与模型测试集分开。结果筛选只改变列表。前 100 局若同分，依次按种子、关卡、脚本编号排序。')+
      `<div class="methodline">${I('Info',18)} <span>概率只描述这些脚本。点击「模型评测」查看数据划分、误差和策略变化时的表现。</span></div>`;
    if(view.length)focus();
  }
  function paint(){
    const el=$('#riskboard');if(!el||!frame)return;
    still(el,frame.L,frame.states[3],{path:frame.states.slice(0,4).map(z=>z.at),highlight:frame.states[3].at});
  }
  function focus(){
    pointer=clamp(pointer,0,view.length-1);
    const page=Math.floor(pointer/8);
    const batch=view.slice(page*8,page*8+8);
    $('#risklist').innerHTML=`<div class="risk-row sub"><span>海图</span><span>脚本</span><span>失败风险</span><span>实际</span></div>
    ${batch.map(({r,p},i)=>`<button class="risk-row" data-a="pick:${page*8+i}" aria-pressed="${page*8+i===pointer}"><span><b>${chartName(r.id)}</b><small>${r.seed}</small></span><span>${policyName(r.brain)}</span><b>${pct(p,1)}</b>${pill(status(r.b.result),statusColor(r.b.result))}</button>`).join('')}
    <div class="pager">${ib('prev','ChevronLeft','上一页',page?'':'disabled')}${page+1} / ${Math.ceil(view.length/8)}${ib('next','ChevronRight','下一页',page+1<Math.ceil(view.length/8)?'':'disabled')}</div>`;
    current=view[pointer];
    const {r,p}=current;
    frame=reproduce(r,'b');
    const v=features(frame.L,frame.states),pred=predict(m,v,r.id);
    if(Math.abs(pred.p-p)>1e-8)throw Error('回放与风险计算不一致');
    const q=pred.impact.map((num,j)=>[featureLabels[m.col[j]][0],num,v[m.col[j]]]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,4);
    const top=Math.max(.1,...q.map(([,num])=>Math.abs(num)));
    $('#reason').innerHTML=head(chartName(r.id)+' · 第 3 步','种子 '+r.seed+' · '+policyName(r.brain)+'脚本',pill('风险 '+pct(p,1),'orange'))+
    `<div class="ocean-board"><canvas id="riskboard" aria-label="第 3 步局面"></canvas></div>
    <h3 class="impact-h">相对本关平均局面的贡献</h3>
    <div class="impact">${q.map(([txt,num,x])=>`<div><span>${txt} <small>${dec(x,Number.isInteger(x)?0:2)}</small></span>${meter(Math.abs(num)/top,num>0?'red':'')}<b class="${num>0?'minus':'plus'}">${sign(num)}</b></div>`).join('')}</div>
    <p class="mini">取绝对值最大的四项。正值推高失败的对数几率。贡献描述模型判断，无法证明因果。</p>
    <div class="tools reason-links">${link('#runs?lv='+r.id+'&bot='+r.brain+'&kind=all&seed='+r.seed+'&step=3','CirclePlay','查看完整回放','primary')+button('tab:details','ChartLine','验证模型')}</div>`;
    paint();updateURL();
  }
  function action(a,[v]){
    if(a==='tab'){mode=v;render()}
    if(a==='pick'||a==='prev'||a==='next'){
      pointer=a==='pick'?+v:(Math.floor(pointer/8)+(a==='prev'?-1:1))*8;focus();
      if(a==='pick'&&window.innerWidth<841)$('#reason').scrollIntoView({block:'start'});
    }
    if(a==='reset'){level=0;brain=-1;result='all';pointer=0;render()}
    if(a==='export')download('LW-F3.1-priorities.csv',csv([['chart','policy','seed','prediction_at_3','outcome'],...view.map(({r,p})=>[r.id,r.brain,r.seed,p,r.b.result])]),'text/csv;charset=utf-8');
    if(a==='note'){
      const proof=mode==='queue'&&current&&view.length?`${chartName(current.r.id)} · ${policyName(current.r.brain)} · 种子 ${current.r.seed}\n第 3 回合预估失败风险 ${pct(current.p)}，实际${status(current.r.b.result)}。`:
        `LW-F3.1，在 ${fmt(m.test)} 局第三回合仍在航行的独立测试脚本中，AUC ${dec(m.baseline.auc,3)} → ${dec(m.score.auc,3)}，Brier ${dec(m.baseline.brier,3)} → ${dec(m.score.brier,3)}。`;
      editorNote({title:'检查失败风险排序',tag:'模型抽检',proof:proof+'\n只用于固定脚本的回放排序。',check:'核查高风险但通关的样本，记录后续哪些行动改变了局面。'});
    }
  }
  function event(e,t,el){
    if(t!=='change'||!['lv','bot','res'].includes(el.name))return;
    if(el.name==='lv')level=+el.value;
    if(el.name==='bot')brain=+el.value;
    if(el.name==='res')result=el.value;
    pointer=0;render();
  }
  return {render,action,event,resize:paint,destroy:()=>cancel?.()};
}
