
import {I,E,$,$$,main,toast,popup,button,ib,link,empty,pill,note,tab,head,kpi,select,title,option,fmt,dec,pp,pct,sign,interval,badge,state,withClass,download,csv,readFile,validNum,meter} from './kit.js';
import {planSample} from '../lib/stats.js';
import {evaluate,names,template,readCohorts,validateRow} from '../lib/groups.js';
import {editorNote} from './review.js';
const labels={activated:'首日激活',returned:'次日回访'};
const decision={
  srm:['分流比例异常','先检查分流、去重和漏数。修复前不解读效果。','bad','TriangleAlert'],
  allocation:['分组样本过小','预期分组数小于 5，分流检验的近似不稳定。','warn','CircleAlert'],
  small:['转化样本过少','至少一个格子的期望频数低于 5。先积累样本或改用精确检验。','warn','CircleAlert'],
  higher:['B 组比例更高','双侧检验达到 5% 阈值。结合成本、区间和预设护栏判断是否继续。','good','CircleCheck'],
  lower:['B 组比例更低','双侧检验达到 5% 阈值。核对相关流程后再决定是否扩大实验。','warn','TriangleAlert'],
  uncertain:['差异尚不明确','双侧检验未达 5% 阈值。不能据此断定两组表现相同。','','Info']
};
const pLabel=v=>v<.0001?'小于 0.0001':dec(v,4);
function sizePanel(){
  return `<section class="panel ab-plan">${head('实验前 · 估算样本量','两组等比例，独立用户，双侧 α = 0.05，功效 80%。这组参数与下方观测样本分别填写。')}
   <div class="plan-fields">
    <label>基准转化率 %<input id="base" type="number" step=".01" min=".01" max="99.99" required value="25"></label>
    <label>要检测的提升 (pp)<input id="lift" type="number" step=".01" min=".01" max="99.99" required value="3"></label>
    <label>每日总分流人数<input id="traffic" type="number" step="1" min="1" max="100000000" required value="900"></label>
    <div class="plan-box" id="target"></div>
   </div>
   </section>`;
}
function calcSize(){
  const nums=[$('#base'),$('#lift'),$('#traffic')];
  if(!nums[0])return;
  const [a,b,c]=nums.map(x=>+x.value);
  const n=planSample(a/100,b/100),ok=nums.every(x=>x.checkValidity());
  $('#target').innerHTML=ok&&n?`<b>每组约 ${fmt(n)} 人</b><small>约 ${fmt(Math.ceil(2*n/c))} 天分流，另等观察窗结束</small>`:'检查比例与每日人数，目标应低于 100%。';
}
const quantity=(lab,n,key)=>`<label>${lab}<input type="number" min="${key[1]==='0'?1:0}" max="100000000" step="1" required name="${key}" value="${n??''}"></label>`;
const ratePair=(d,key)=>[d.a,d.b].map(r=>`<div class="external-metric"><div class="between"><b>${r.arm} 组</b>${pct(r[key]/r.n)}</div>${meter(r[key]/r.n,r.arm==='A'?'blue':'')}<span class="mini">${fmt(r[key])} / ${fmt(r.n)}</span></div>`).join('');
export function ab(params){
  let source='demo',data=template,metric='returned',allocation=50,err='',stats=null,owned=null,sizes=[25,3,900];
  function reader(){
    const fields=source==='manual'?`<div class="manual-counts">${['A','B'].map((k,j)=>`<fieldset><legend>${k} 组</legend>${['分流人数','首日激活','激活后次日回访'].map((q,i)=>quantity(q,owned?.[j]?.[i+2],k+i)).join('')}</fieldset>`).join('')}</div>`:
    `<div class="upload-area"><b>${source==='demo'?'合成示例 · 7 天':'导入成功 · '+data.length/2+' 天'}</b>
      <p>每行是一批新用户的汇总人数，按首次分流日期和组别统计。只导入观察窗已满的批次。</p>
      <div class="tools">${button('file','FileUp','导入 CSV')+button('template','Download','示例模板','text')}</div>
      <input id="file" type="file" accept=".csv,text/csv" hidden>
      <details><summary>字段与约束</summary>
       <p><code>cohort</code> 为 YYYY-MM-DD，<code>arm</code> 为 A 或 B。每个日期必须有且只有一行 A 与一行 B。<code>assigned</code> 为首次入组人数，<code>activated</code> 为其中首日激活者，<code>returned</code> 为激活后次日回访者。每人整份文件仅入组一次。</p><p>UTF-8，半角逗号，非负整数，最多 2,000 行、500 KB。请勿包含个人信息。</p></details></div>`;
    return `<form id="sampling" class="form">
      <div class="split2"><label>预先指定的主指标${select('metric',metric,[['activated','激活 / 分流'],['returned','回访 / 分流']],'主指标')}</label>
       <label>A 组预期占比 %<input type="number" name="allocation" required min="5" max="95" step=".01" value="${allocation}"></label></div>
      ${fields}
      <div id="errors" role="alert">${err?note(E(err),'bad','TriangleAlert'):''}</div>
      <button class="btn primary" type="submit">${I('Scale',17)}检查分流与效果</button>
      <p class="mini">未主动导出或保存评审时，导入的数字只留在本页内存。离开此页后会清除。</p>
     </form>`;
  }
  function details(){
    if(!stats)return empty('Scale','等待有效的分组数据','先选择主指标并确认分流比例，再计算结果。');
    const d=stats,q=d.test,verdict=decision[d.gate],open=['higher','lower','uncertain'].includes(d.gate);
    return head(labels[d.metric]+'率','两组均以全部分流人数为分母。',pill(source==='demo'?'合成示例':source==='manual'?'手动汇总':'已导入',source==='demo'?'orange':'blue'))+
      `<div class="split2 rate-pair">${ratePair(d,'x')}</div>
      <div class="result-grid">
       <div><span>分流检验 p 值</span><b>${pLabel(q.srm)}</b></div>
       <div><span>实际 A 组占比</span><b>${pct(d.a.n/(d.a.n+d.b.n))}</b></div>
       <div><span>比例差 B − A</span><b>${pp(q.delta)}</b></div>
       <div><span>效果 p 值</span><b>${open?pLabel(q.p):'暂停解读'}</b></div>
      </div>`+
      (open?`<p class="range-label">差值 95% 区间　<b>${interval(q.ci)}</b></p>`:'')+
      note(`<b>${verdict[0]}</b><br>${verdict[1]}`,verdict[2],verdict[3])+
      `<div class="tools ab-tools">${button('note','ClipboardCheck','记入评审')+button('download','FileJson','导出结果')}</div>`;
  }
  function rowsTable(){
    return `<section class="panel">${head('样本构成','核对每组人数及事件计数。')}
      <div class="scroller ab-table"><table><thead><tr><th>入组日期</th><th>组别</th><th>分流</th><th>首日激活</th><th>次日回访</th></tr></thead><tbody>
       ${data.map(([day,k,n,x,y])=>`<tr><td>${day==='summary'?'汇总':E(day)}</td><td>${k}</td><td>${fmt(n)}</td><td>${fmt(x)}</td><td>${fmt(y)}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }
  function render(){
    main.innerHTML=title('独立分流检验','为真实产品实验准备。支持本地 CSV 与手动汇总。',button('reset','RotateCcw','恢复合成示例'))+
    note('仅适用于事先指定一次主检验的独立、随机分流样本。不要导入脚本配对结果、重复用户或尚未到齐的回访数据。','warn','TriangleAlert')+
    sizePanel()+
    `<div class="split2 external"><section class="panel inputs">${head('实验后 · 核对样本','确认前请检查统计口径。')}
     ${tab(source==='manual'?'manual':'csv',[['csv','文件 / 示例'],['manual','手动输入']],'source')}${reader()}</section>
     <section class="panel result-ab" id="analysis">${details()}</section></div>
     <div id="extTable">${stats?rowsTable():''}</div>
     <div class="methodline">${I('Info',18)}<span>先做分流比例异常检验（SRM，p &lt; 0.001 暂停）。效果为双侧合并方差 z 检验，差值区间采用 Newcombe 方法组合两侧 Wilson 区间。未校正多重比较、聚类或提前停测。</span></div>`;
    [$('#base'),$('#lift'),$('#traffic')].forEach((el,i)=>el.value=sizes[i]);calcSize();
  }
  function invalidate(){
    stats=null;$('#analysis').innerHTML=details();$('#extTable').innerHTML='';
  }
  function error(text){
    err=text;$('#errors').innerHTML=note(E(err),'bad','TriangleAlert');invalidate();
  }
  function action(a,[v]){
    if(a==='template')return download('TideLens-independent-example.csv',csv([names,...template]),'text/csv;charset=utf-8');
    if(a==='file')return $('#file').click();
    if(a==='reset'){
      source='demo';err='';allocation=50;metric='returned';data=template;owned=null;sizes=[25,3,900];stats=evaluate(data,metric,.5);return render();
    }
    if(a==='source'&&v==='manual'&&source!=='manual'){source='manual';stats=null;err='';return render()}
    if(a==='source'&&v==='csv'&&source==='manual'){source='demo';data=template;err='';allocation=50;stats=evaluate(data,metric,.5);return render()}
    if(!stats)return;
    const src=source==='demo'?'合成示例':source==='manual'?'手动输入':'外部 CSV';
    if(a==='download')return download('TideLens-independent-result.json',{source:src,method:'independent users, pooled z, Newcombe, SRM',...stats});
    if(a==='note'){
      const d=stats;
      editorNote({title:src+' · '+labels[metric]+'率',tag:'分流检验',proof:`${src} · 独立两组比较。${decision[d.gate][0]}。\nA ${fmt(d.a.x)} / ${fmt(d.a.n)}，B ${fmt(d.b.x)} / ${fmt(d.b.n)}，B − A ${pp(d.test.delta)}。\nA 组预期 ${allocation}%，分流检验 p 值 ${pLabel(d.test.srm)}。`,
        check:'复核分流、去重、观察窗和主指标是否事先指定。',hash:''});
    }
  }
  async function event(e,t,el){
    if(t==='input'&&['base','lift','traffic'].includes(el.id)){
      sizes=[$('#base'),$('#lift'),$('#traffic')].map(z=>z.value);calcSize();return;
    }
    if(t==='input'&&el.closest('#sampling')&&el.type!=='file'){
      if(el.name==='metric')metric=el.value;
      if(el.name==='allocation'&&el.validity.valid)allocation=+el.value;
      invalidate();return;
    }
    if(t==='change'&&el.id==='file'&&el.files[0]){
      const rev=state.revision;
      try{
        const newRows=readCohorts(await readFile(el.files[0],500000));if(rev!==state.revision)return;
        data=newRows;source='import';stats=null;err='';render();
      }catch(e){if(rev===state.revision){el.value='';error('未替换原有样本。'+e.message)}}
      return;
    }
    if(t==='submit'&&el.id==='sampling'){
      try{
        const fd=new FormData(el);
        metric=fd.get('metric');allocation=+fd.get('allocation');
        if(source==='manual'){
          owned=['A','B'].map(k=>validateRow(['summary',k,...[0,1,2].map(i=>+fd.get(k+i))]));data=owned;
        }
        stats=evaluate(data,metric,allocation/100);err='';
        $('#errors').innerHTML='';$('#analysis').innerHTML=details();$('#extTable').innerHTML=rowsTable();
        if(innerWidth<741)$('#analysis').scrollIntoView({block:'start'});
      }catch(e){error(e.message)}
    }
  }
  stats=evaluate(data,metric,allocation/100);
  return {render,action,event};
}
