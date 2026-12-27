import {main,$,I,E,title,head,kpi,button,link,tab,select,note,pill,share,popup,close,toast,pct,pp,interval,urlFor,download,csv,byId,status,ib} from './kit.js';
import {taskId,sizes,fieldKey,question,makePlan,readPlan,invitation,mergeReplies,fieldStats,asTrial} from '../lib/field.js';
import {token} from '../lib/records.js';
import {compile,initial} from '../lib/sea.js';
import {still} from '../lib/board.js';

const chart=compile(byId(taskId).spec);
const gameLink=x=>urlFor('','field='+x);
const trialLink=q=>urlFor('lab/','track='+token(asTrial(q)));
const other='target="_blank" rel="noopener noreferrer"';
const news=(x)=>x.outcome==='quit'?'提前结束':status(x.outcome);
const answers={yes:'是',no:'否',unsure:'不确定',skip:'跳过'};
const formats={accepted:'接收',invalid:'不符合',conflict:'冲突',duplicate:'重复'};
const policies=[['took','首步拾取宝箱','有首步的回执，含途经 F1'],['won','通关','全部有效回执，提前结束按未通关计'],['clarity','知道宝箱可跳过','回答了末尾问题的回执，跳过不计']];
const number=i=>String(i+1).padStart(3,'0');
const sizeBox=v=>select('fSize',v,sizes.map(n=>[n,n+' 个名额 · 每组 '+n/2]),'试玩名额');
function arms(){
  return ['A','B'].map((x,i)=>`<div class="field-arm">
    <b>${x}</b><div><small>${i?'加一句提示':'原始引导'}</small><strong>收集海灯 0/5${i?' · 宝箱可跳过':''}</strong></div>
    ${link(gameLink('preview'+x),'Play','预览 '+x,'small',other)}
    </div>`).join('');
}
function intro(){
  return `<section class="panel field-first">
    <div class="field-water"><canvas id="fMap" aria-label="第 12 关长夜归航，起点 D1，宝箱 F1"></canvas><small>12　长夜归航　 /　15 步</small></div>
    <div class="field-probe"><div class="eyebrow">F1　单局可用性测试</div>
    <h2>一句提示，能改变第一步吗？</h2><p>换版后，第 12 关有 68 对模拟从通关变为失败。开局宝箱就在船旁边。先验证玩家能否理解目标，再决定要不要改关卡。</p>
    <div class="field-arms">${arms()}</div>
    <p class="field-fine">只改开局任务栏的文案。两组地图、回合、起点和敌人相同。预览不会生成回执。</p>
    <div class="tools"><a href="../transfer/#desk" class="btn small">另一项研究 · 造灯铺的判断练习 ↗</a></div>
    </div></section>
    <section class="panel field-begin"><div>${head('创建一轮试玩','尚未回收任何样本。分组在本机完成，先备份，再逐个分发。')}</div>
    <div class="tools">${sizeBox(12)}${button('fMake','Plus','创建邀请','primary')}</div></section>
    <section class="field-steps">
    ${[['ListOrdered','逐一邀请','按列表顺序为每位参与者提供一个独立链接，避免按组挑选。'],
      ['FileJson','自愿带回回执','参与者可提前结束，选择下载一份 JSON。收到后在本机批量导入。'],
      ['SearchCheck','逐步复核','用相同规则重放每一步，区分未回收、提前结束和自然结算。']].map(([ico,h,p])=>`<div>${I(ico,22)}<div><h3>${h}</h3><p>${p}</p></div></div>`).join('')}
    </section>`;
}
function protocol(){
  popup('F1 · 试玩协议',`<div class="reading">
    <h3>${question}</h3>
    <p>对象为从未玩过第 12 关的参与者。先选定总名额，将等量的 A、B 打乱，再按顺序一人一条发完。发出之前明确说明用途与停止日期，截止后一次性比较。不要看了结果再扩样或换组。</p>
    <p>同一张发布版海图，两组只在初始目标提示上有差别。均允许乘潮、预判和查看手册，禁用提示、撤回及重开。根据浏览器语言可以切换中英文。建议统一设备和语言，全程不引导走法。</p>
    <h3>事先定义的指标</h3><ul>
    ${policies.map(([k,h,d])=>`<li><b>${h}</b> · ${d}。${k==='took'?'它只表示路径选择，下降本身不能证明体验改善。':k==='won'?'与提前结束率一起看，避免把更多放弃当成优化。':'问题为「你认为通关一定要开宝箱吗？」仅“否”记为答对。'}</li>`).join('')}
    </ul>
    <p>汇报 B 减 A 的百分点差。缺失范围将所有分配名额都算在内。取最坏情况时，B 组未知项全为否，A 组全为是，最好情况反过来。未发出的名额也算未知。范围不含抽样误差，不是置信区间。</p>
    <h3>边界与隐私</h3>
    <p>仅适合有组织的小规模试玩。链接是随机码，能被转发与改写，回执通过规则复算也不能证明真人唯一性。只记录名额、分组、走法、结局和可选回答。链接放在地址栏片段中，页面不会将回执上传。请妥善保管分发表与备份。回执可由名额定位并删除。</p>
    <p>首轮只作可用性观察。组间回收不均、问答缺失或区间跨过零时，不据此决定上线。即使全部回收也需后续独立验证。</p>
    <div class="tools">${button('shut','Check','知道了','primary')}</div></div>`);
}
function compare(stats){
  const value=m=>`<strong>${pct(m.p,1)}</strong><small>${m.hits} / ${m.seen}</small>`;
  return `<section class="panel">${head('两组表现','分母按指标分别计算。若无人满足条件，则不显示比例。',button('fData','FileDown','导出明细','small',stats.all?'':'disabled'))}
    <div class="scroller"><table class="field-table"><thead><tr><th>指标与分母</th><th>A　原版</th><th>B　加提示</th><th>B − A</th><th>计入未知后的可能范围</th></tr></thead>
    <tbody>${policies.map(([key,h,d])=>`<tr><td><b>${h}</b><small>${d}</small></td>
      <td data-label="A　原版">${value(stats.A[key])}</td><td data-label="B　加提示">${value(stats.B[key])}</td>
      <td data-label="B − A"><b>${pp(stats[key].diff,1)}</b></td><td data-label="计入未知的范围">${stats.all?interval(stats[key].bounds,1):'—'}</td></tr>`).join('')}</tbody></table></div>
    <p class="field-fine">pp 表示百分点。右列把未回收或该项缺失的名额分别按最有利、最不利情形补齐，不代表统计置信度。${!stats.all?'还没有有效回执。':'没有独立身份校验，按名额解读，不能外推到所有玩家。'}</p>
    <div class="field-groups">${[stats.A,stats.B].map(g=>`<div><b>${g.arm} 组</b><span>已收 ${g.replies}/${g.n}</span><span>有首步 ${g.first}</span><span>提前结束 ${g.quit}</span><span>未收 ${g.missing}</span></div>`).join('')}</div>
  </section>`;
}
function stored(){
  try{return localStorage.getItem(fieldKey)}catch{return undefined}
}
async function readJSON(file,max){
  if(!file||file.size>max)throw Error('文件缺失或超出容量限制');
  try{return JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch{throw Error('文件不是可读的 JSON')}
}


export function field(){
  let snapshot=stored(),plan=null,damaged=false,volatile=snapshot===undefined,retired=false,working=false;
  let selected='all',page=0,pending=null;
  const limit=8;
  if(snapshot!==null&&snapshot!==undefined){
    try{plan=readPlan(JSON.parse(snapshot))}catch{damaged=true}
  }
  function guard(){
    if(working)throw Error('正在读取文件，请稍候');
    if(snapshot!==stored())throw Error('其他标签页已修改这轮试玩，请刷新后操作');
  }
  function save(next){
    guard();const clean=next?readPlan(next):null;
    try{
      if(clean)localStorage.setItem(fieldKey,JSON.stringify(clean));else localStorage.removeItem(fieldKey);
      snapshot=stored();volatile=snapshot===undefined;
    }catch{volatile=true}
    plan=clean;damaged=false;pending=null;selected='all';page=0;
    close();render();
    if(volatile)toast('本机无法保存，离开前请下载备份',6000);
  }
  const invite=s=>gameLink(invitation(plan.id,s));
  function roster(stats){
    const lookup=new Map(stats.rows.map(q=>[q.key,q]));
    const all=plan.slots.map((s,j)=>({s,j,q:lookup.get(s.key)})).filter(x=>selected==='all'||(selected==='have')===!!x.q);
    const last=Math.max(0,Math.ceil(all.length/limit)-1);page=Math.max(0,Math.min(last,page));
    const rows=all.slice(page*limit,page*limit+limit);
    return `<section class="panel">
      ${head('名额与回执','依次分发，一人一条。未回收包含尚未发出及未交回的邀请。',tab(selected,[['all','全部'],['open','未回收'],['have','已回收']],'fTab'))}
      <div class="scroller"><table class="field-roster"><thead><tr><th>序号</th><th>随机编号</th><th>状态</th><th>步数</th><th>首步落点</th><th>首步取宝箱</th><th>可选回答</th><th>操作</th></tr></thead>
      <tbody>${rows.length?rows.map(({s,j,q})=>`<tr class="${q?'has-file':'no-file'}"><td>${number(j)}</td><td><code>${s.key}</code></td>
        <td>${q?pill(news(q),q.won?'green':q.completed?'blue':'orange'):'未回收'}</td><td data-label="步数">${q?q.turns:'—'}</td>
        <td data-label="落点">${q?.first??'—'}</td><td data-label="取箱">${q?.took==null?'—':q.took?'是':'否'}</td><td data-label="回答">${q?answers[q.answer]:'—'}</td>
        <td>${q?link(trialLink(q),'Play','回放 '+q.arm,'text',other)+ib('fDrop:'+j,'Trash2','删除第 '+number(j)+' 份回执'):button('fCopy:'+j,'Copy','复制邀请','small')}</td></tr>`).join(''):'<tr><td colspan="8">没有符合条件的名额。</td></tr>'}</tbody></table></div>
      <div class="between field-pages"><span>共 ${all.length} 个名额</span><div class="tools">${ib('fPage:-1','ChevronLeft','上一页',page?'':'disabled')}<b>${page+1} / ${last+1}</b>${ib('fPage:1','ChevronRight','下一页',page===last?'disabled':'')}</div></div>
    </section>`;
  }
  function dashboard(){
    const stats=fieldStats(plan),n=plan.slots.length;
    return `<section class="panel field-hub">
      <div><div class="eyebrow">F1　/　${plan.id}</div><h2>首步与宝箱</h2>
      <p>第 12 关 · 各 ${n/2} 个名额　${button('fArms','Eye','查看两组','text')}</p></div>
      <div class="tools">${button('fLinks','ListOrdered','导出邀请表')}${button('fBackup','Download','备份')}${button('fLoad','FileUp','导入回执','primary')}</div>
      </section>
      <div class="kpis">${kpi('已回收',stats.all+' / '+n,'通过逐步复算的名额','','Inbox')}
       ${kpi('未回收',n-stats.all,'不假设其实际行为','','Hourglass')}
       ${kpi('提前结束',stats.A.quit+stats.B.quit,'含未走第一步的回执','','CircleStop')}
       ${kpi('自然结算',stats.A.done+stats.B.done,'含通关和所有失败结局','','Flag')}</div>
      ${!stats.all?note('还没有有效回执。请先备份本轮，再按顺序逐一发送邀请。参与者须自行下载并交回 JSON 文件。','','ShieldCheck'):''}
      ${compare(stats)}${roster(stats)}
      <div class="tools end">${button('fNew','Plus','另开一轮','text')}${button('fWipe','Trash2','清除本轮','text')}</div>`;
  }
  function render(){
    main.innerHTML=title('试玩研究',plan?'复算每份回执，检查缺失对判断的影响。':'把模拟中的疑问，带到一轮自愿试玩中。',button('fProtocol','ScrollText','试玩协议')+button('fOpen','FolderOpen','恢复备份'))+
      '<input type="file" id="fRestore" accept=".json,application/json" hidden><input type="file" id="fReturns" accept=".json,application/json" hidden multiple>'+
      (damaged?note('本地批次格式有误，无法读取。可恢复其他备份，或先清除损坏内容。'+button('fWipe','Trash2','清除损坏内容','text'),'bad'):'')+
      (volatile?note('浏览器未能保存变更。关闭或切换页面前，请先下载备份。','warn'):'')+
      (plan?dashboard():intro());
    resize();
  }
  function resize(){const el=$('#fMap');if(el)still(el,chart,initial(chart),{play:true})}
  function confirm(next,heading,detail,ok,red=false){
    pending={next};
    popup(heading,`<div class="reading"><p>${detail}</p><div class="tools end">${button('shut','X','取消')}${button('fOK','Check',ok,red?'danger':'primary')}</div></div>`);
  }
  function exportData(links){
    let data;
    if(links)data=[['序号','编号','邀请链接','已收回执'],...plan.slots.map((s,j)=>[number(j),s.key,invite(s),plan.replies.some(q=>q.key===s.key)?'是':'否'])];
    else{
      const rows=fieldStats(plan).rows;
      data=[['批次','序号','编号','组别','是否回收','步数','首步落点','首步拾取','结局','必开宝箱回答','答对','通关','操作序列'],...plan.slots.map((s,j)=>{
        const q=rows.find(x=>x.key===s.key);
        return [plan.id,number(j),s.key,s.arm,q?1:0,q?.turns,q?.first,q?.took==null?'':+q.took,q?.outcome,q?.answer,q?.clarity==null?'':+q.clarity,q?+q.won:'',q?.commands.join(' ')];
      })]
    }
    return download('F1-'+plan.id+(links?'-邀请.csv':'-回收.csv'),csv(data),'text/csv;charset=utf-8');
  }
  function action(a,[v],el){
    if(a==='fBackup')return download('TideLens-F1-backup-'+plan.id+'.json',plan);
    guard();
    switch(a){
      case 'fProtocol':return protocol();
      case 'fArms':return popup('预览两组',`<div class="field-arms">${arms()}</div><p class="field-fine">预览无法生成回执。请勿将预览链接作为参与邀请。</p>`);
      case 'fMake':if(damaged)return toast('请先恢复或清除损坏的内容');return save(makePlan(+$('[data-input=fSize]').value));
      case 'fOK':if(pending)return save(pending.next);return;
      case 'fLinks':return exportData(true);
      case 'fData':return exportData(false);
      case 'fCopy':return share(invite(plan.slots[+v]));
      case 'fOpen':return $('#fRestore').click();
      case 'fLoad':return $('#fReturns').click();
      case 'fTab':selected=v;page=0;break;
      case 'fPage':page+=+v;break;
      case 'fWipe':return confirm(null,'清除当前批次？','当前分组表及全部回执都将从本机移除。先前下载的文件不受影响。','清除',true);
      case 'fDrop':return confirm({...plan,replies:plan.replies.filter(q=>q.key!==plan.slots[+v].key)},'删除第 '+number(+v)+' 份回执？','这个名额将恢复为未回收。其他名额和已下载的文件不受影响。','删除回执',true);
      case 'fNew':return popup('另开一轮',`<div class="reading"><p>新批次会替换原有名额及全部回执。请先备份，之后可以重新恢复。</p>${sizeBox(12)}<div class="tools end">${button('shut','X','取消')}${button('fMake','Plus','替换并创建','danger')}</div></div>`);
      default:return;
    }
    const oldY=scrollY;render();scrollTo(0,oldY);$('[data-a="'+el.dataset.a+'"]')?.focus({preventScroll:true});
  }
  async function event(e,type,target){
    if(type!=='change'||!['fRestore','fReturns'].includes(target.id))return;
    const files=Array.from(target.files);target.value='';if(!files.length)return;
    guard();working=true;
    try{
      if(target.id==='fRestore'){
        const p=readPlan(await readJSON(files[0],160000));
        if(retired)return;
        return confirm(p,'恢复批次 '+p.id+'？','已复算 '+p.replies.length+' 份有效回执，共 '+p.slots.length+' 个名额。'+(plan||damaged?'恢复时会替换当前内容，请先保留备份。':''),'恢复备份');
      }
      if(files.length>256)throw Error('一次最多复核 256 份文件');
      const issues={};
      const items=await Promise.all(files.map((f,i)=>readJSON(f,4096).catch(err=>{issues[i]=err.message;return null})));
      if(retired)return;
      const {plan:merged,results}=mergeReplies(plan,items);
      const count=k=>results.filter(a=>a.status===k).length;
      working=false;
      if(count('accepted'))save(merged);
      const summary=Object.entries(formats).map(([k,v])=>v+' '+count(k)).join('　');
      popup('已复核 '+files.length+' 份回执',`<div class="reading"><b>${summary}</b>
        <p>每个名额只收一份。新名额的多个不同回执会全部搁置。若已有回执则保留原件。确认来源后再单独导入。</p>
        <div class="scroller"><table><thead><tr><th>文件序号</th><th>结果</th><th>说明</th></tr></thead>
        <tbody>${results.map((r,j)=>`<tr><td>${j+1}</td><td>${formats[r.status]}</td><td>${E(issues[j]||r.message)}</td></tr>`).join('')}</tbody></table></div>
        <div class="tools end">${button('shut','Check','完成','primary')}</div></div>`);
    }finally{working=false}
  }
  return {render,resize,action,event,destroy(){retired=true}};
}
