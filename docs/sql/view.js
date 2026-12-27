import {icon} from '../lib/icons.js';
import {byId} from '../lib/charts.js';
import {PILOTS} from '../lib/pilot.js';

const HTML={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
export const esc=value=>String(value).replace(/[&<>"']/g,c=>HTML[c]);
export const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:3});
export const levelName=l=>byId(l)?.name?.[0] || '';
export const pilotName=p=>PILOTS[p]?.name?.[0] || '';
export const outcomeName=n=>n===1?'通关':n===0?'超时':n===-1?'沉没':'';
const keywords=new Set('SELECT DISTINCT CASE WHEN THEN ELSE END SUM ROUND AVG MIN MAX COUNT COUNT_BIG GROUP BY AS ORDER WITH WHERE FROM INDEX AND OR NOT ASC DESC OVER PARTITION ROWS UNBOUNDED PRECEDING LAG LIMIT OFFSET NULL IS IN HAVING UNION ALL JOIN ON INNER LEFT CROSS BETWEEN FILTER COALESCE WINDOW CAST REAL INTEGER FLOAT LIKE GLOB RANK DENSE_RANK ROW_NUMBER'.split(' '));
const tables=new Set(['pairs','outcomes','attempt','book_steps']);
export function color(text) {
  const re=/(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:''|[^'])*'?|"(?:""|[^"])*"?|\b[a-z_][a-z_\d]*\b|\b\d+\.?\d*\b)/gi;
  let end=0,html='';
  for (const m of text.matchAll(re)) {
    html+=esc(text.slice(end,m.index));
    const w=m[0],cls=/^(?:--|\/\*)/.test(w)?'comment':/^['"]/.test(w)?'literal':/^\d/.test(w)?'num':keywords.has(w.toUpperCase())?'kw':tables.has(w.toLowerCase())?'tbl':'';
    html+=cls?`<span class="${cls}">${esc(w)}</span>`:esc(w);
    end=m.index+w.length;
  }
  return html+esc(text.slice(end))+(text.endsWith('\n')?' ':'');
}
export function csvFile(columns,values){
  function quote(x){
    if (x===null) return '';
    let s=String(x);
    if(typeof x==='string' && (/^[\s\u0000-\u001f\ufeff]*[=+@\-＝＋－＠]/.test(s)||/^[\t\r\n]/.test(s)))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  return '\uFEFF'+[columns,...values].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
}
export function runUrl(level,policy,seed){
  if(!Number.isInteger(level)||level<1||level>12||!Number.isInteger(policy)||policy<0||policy>2||!Number.isInteger(seed)||seed<20261228||seed>20261739)return '';
  return `../lab/#runs?lv=${level}&bot=${policy}&kind=all&seed=${seed}`;
}
export function replay(l,p,s){
  const url=runUrl(l,p,s);
  return url?`<a class="jump" href="../lab/#runs?lv=${l}&amp;bot=${p}&amp;kind=all&amp;seed=${s}" rel="noopener" target="_blank" aria-label="在新页面打开第 ${l} 关${pilotName(p)}脚本种子 ${s} 的回放">${icon('Play',13)}回放</a>`:'';
}

const legend=(a,b,cls='')=>`<div class="legend ${cls}"><span>${a}</span><span>${b}</span></div>`;
const head=(a,b='')=>`<div class="statshead"><h3>${a}</h3>${b}</div>`;
const bar=(n,lim,cls='')=>`<span class="rail"><span class="draw ${cls}" style="--pct:${100*n/lim}%"></span></span>`;
const note=(text,link='')=>`<div class="finding"><span>${text}</span>${link}</div>`;
const total=(rows,k)=>rows.reduce((n,r)=>n+r[k],0);
const pairRows=(items,a,b,cls='')=>{
  const max=Math.max(1,...items.flatMap(x=>[x[a],x[b]]));
  return `<div class="twobars ${cls}">${items.map(x=>`<div class="twin"><span>${x.label}</span>
   <div>${bar(x[a],max)}<b>${fmt(x[a])}</b>${bar(x[b],max,'second')}<b>${fmt(x[b])}</b></div></div>`).join('')}</div>`;
};
// Only called for results that match both independent checks. Never infer a
// conclusion for an arbitrary query just because it happens to reuse a name.
export function plot(id,rows,filter=0){
 if(id==='levels'){
   const changed=rows.filter(r=>r.gained+r.lost>0).sort((a,b)=>a.level-b.level);
   const both=Math.max(...changed.map(x=>x.gained+x.lost));
   const losses=total(rows,'lost'),gains=total(rows,'gained');
   return head('胜负发生变化的 6 关',legend('转胜','转败'))+
     `<div class="moves">${changed.map(r=>{
       const title=`${String(r.level).padStart(2,'0')} · ${levelName(r.level)}`;
       const inner=`<span>${title}</span><span class="stack"><i style="width:${r.gained/both*100}%"></i><i style="width:${r.lost/both*100}%"></i></span><b>${r.gained}</b><b class="neg">${r.lost||'0'}</b>${r.lost?icon('ChevronRight',14):'<span></span>'}`;
       return r.lost?`<button data-loss="${r.level}" aria-label="第 ${r.level} 关转胜 ${r.gained}，查看 ${r.lost} 组转败">${inner}</button>`:`<div>${inner}</div>`;
     }).join('')}</div>`+
     note(`净增 <b>${fmt(gains-losses)}</b> 场，仍有 <b class="neg">${losses}</b> 组转败。`,'<a href="#losses">查看转败'+icon('ChevronRight',14)+'</a>');
 }
 if(id==='losses'){
   const rowsByPilot=PILOTS.map((p,i)=>({label:p.name[0],timeout:rows.filter(r=>r.policy===i&&r.b_reason===0).length,sunk:rows.filter(r=>r.policy===i&&r.b_reason===-1).length}));
   const first=[...rows].sort((a,b)=>b.level-a.level||a.policy-b.policy||a.seed-b.seed)[0];
   return head((filter?'第 '+filter+' 关 · ':'')+'B 版失败原因',legend('超时','沉没'))+pairRows(rowsByPilot,'timeout','sunk')+
     note(`${rows.length} 组中 <b>${total(rowsByPilot,'timeout')}</b> 组超时，<b>${total(rowsByPilot,'sunk')}</b> 组沉没。`,replay(first.level,first.policy,first.seed));
 }
 if(id==='policies'){
   const groups=rows.map(r=>({...r,label:pilotName(r.policy)})).sort((a,b)=>a.policy-b.policy);
   const high=[...groups].sort((a,b)=>b.delta_pp-a.delta_pp)[0];
   return head('同脚本通关场次',legend('调整前 A','调整后 B','soft'))+pairRows(groups,'a_wins','b_wins','soft')+
     note(`提升最大的是${high.label}脚本，增加 <b>${high.delta_pp.toFixed(2)}</b> 个百分点。`);
 }
 if(id==='seeds'){
   const items=[...rows].sort((a,b)=>a.net-b.net);
   const max=Math.max(...items.map(r=>r.blocks)),mode=items.find(x=>x.blocks===max);
   const improved=total(items.filter(x=>x.net>0),'blocks');
   return head('每个种子组净增的胜场','<span class="unit">纵轴 · 种子组数</span>')+
     `<div class="hist">${items.map(r=>`<div class="${r===mode?'peak':''}"><div style="height:${Math.max(1.5,r.blocks/max*100)}%"><b>${r.blocks}</b></div><span>${r.net}</span></div>`).join('')}</div>`+
     note(`<b>${improved} / ${total(rows,'blocks')}</b> 组净胜增加，出现最多的是每组多赢 ${mode.net} 场。`);
 }
 if(id==='payout'){
   const paid=total(rows,'extra_paid'),kept=total(rows,'extra_kept');
   const items=[...rows].sort((a,b)=>b.extra_paid-a.extra_paid).slice(0,3).map(r=>({...r,label:levelName(r.level)}));
   return head('增发最多的 3 关',legend('增发','增收','soft'))+pairRows(items,'extra_paid','extra_kept','soft')+
     note(`全部 12 关增发 <b>${fmt(paid)}</b> 珠，账本增加 <b>${fmt(kept)}</b> 珠。`,'<a href="#unlock">比较解锁'+icon('ChevronRight',13)+'</a>');
 }
 if(id==='unlock'){
   const groups=rows.map(r=>({...r,label:pilotName(r.policy)})).sort((a,b)=>a.policy-b.policy);
   return head('提前解锁的账本数量',legend('奖励 +1','门槛 −1','soft'))+pairRows(groups,'raise_earlier','lower_earlier','soft')+
     note(`${total(rows,'books')} 本中，涨奖励让 <b>${total(rows,'raise_earlier')}</b> 本提前，降门槛让 <b>${total(rows,'lower_earlier')}</b> 本提前。`);
 }
 return '';
}

export function preview({columns,values,truncated}) {
 if(!values.length)return head('没有匹配的记录')+`<div class="empty">语句已执行。试着放宽 WHERE 条件或检查 JOIN 的连接键。</div>`;
 const ix=columns.map((c,i)=>values.every(r=>typeof r[i]==='number'&&Number.isFinite(r[i]))).lastIndexOf(true);
 const key=ix===0&&columns.length>1?1:0;
 if(ix===-1){
    return head('自由查询 · 前 4 行')+'<div class="preview">'+values.slice(0,4).map(r=>`<div>${esc(r.join(' · ').slice(0,70))}</div>`).join('')+'</div>'+note('完整结果见下表，点击列头可排序。');
 }
 const rs=values.slice(0,5), max=Math.max(0.00000001,...rs.map(r=>Math.abs(r[ix])));
 return head('自由查询 · 前 '+rs.length+' 行',`<span class="unit">${esc(columns[ix].slice(0,20))}</span>`)+
   '<div class="freebars">'+rs.map((r,i)=>`<div><span>${ix===key?'第 '+(i+1)+' 行':esc(String(r[key]).slice(0,15))}</span>${bar(Math.abs(r[ix]),max,r[ix]<0?'second':'')}<b>${esc(String(r[ix]).slice(0,20))}</b></div>`).join('')+
   '</div>'+note(`按返回顺序展示，条长按绝对值缩放。${truncated?'结果已截断。':''}`);
}

export const guide=`<p>使用《灯潮航线》的离线脚本记录练习决策分析。选择左侧问题后，会运行可编辑的参考语句。也可以从空白开始，试着用另一种写法得到同一结果。</p>
<h3>怎样核对</h3><ol><li>对完整的 18,432 组配对执行 SQL，用独立的 JavaScript 计算结果检查指定列。</li>
<li>通过后，再用前 64 个连续种子复查一次，共 2,304 组配对。子集来自同一数据集，不能当作独立试验。</li>
<li>列名忽略大小写，行列顺序和附加列不影响核对。计数须精确，百分点容差 0.005。通过仅表示两组输出相符。</li></ol>
<h3>怎样解释</h3>
<p>A、B 沿用同一关卡、脚本和随机种子。第 1、2、3、4、7、8 关保持原样，作为对照。一个种子会用于 36 组配对，不能将每局视作独立玩家。</p>
<p>经济测算固定 B 版走法。每套脚本的每 4 个相邻种子组成一本合成账，按关卡、种子升序尝试。每关只保留最高分。奖励变化可能反过来影响走法，这里没有模拟行为反馈。</p>
<h3>本机执行与导出</h3>
<p>编辑框按 Ctrl / ⌘ + Enter 运行一条 SELECT 或 WITH。每次最多预览 600 行、24 列，超时可停止。当前页内分题保留草稿，刷新后清空。保存 .sql 文件可保留修改。</p>
<p>点击关卡的转败数字可同时筛选回放图和明细。搜索框只筛选表格。CSV 导出筛选后的全部结果行，包含其他页，含公式前缀的文本会添加单引号。下载数据库可用 SQLite 直接复查。数据、查询和结果都不上传。</p>
<p><a href="../study/">查看完整实验方法与脚本局限</a> · <a href="../data/research-kit.zip" download="research-kit.zip">下载复算包</a></p>`;
const catalog=[
  ['outcomes','配对结果','每组一行。level、policy、seed 共同确定一次配对。',[
    ['level','1–12，关卡编号'],['policy','0 逐灯，1 避险，2 领航'],['seed','20261228 到 20261739，共 512 个整数种子'],
    ['a_win','原版是否通关，1 成功，0 失败'],['b_win','调整版是否通关，1 成功，0 失败'],
    ['a_reason','原版结局。1 通关，0 超时，−1 沉没'],['b_reason','调整版结局，编码同上'],
    ['a_turns','原版回合数'],['b_turns','调整版回合数'],
    ['transition','gain 转胜，loss 转败，both 都胜，neither 都败'],['lift','b_win − a_win，取值 −1、0 或 1']
  ]],
  ['attempt','调整版得分','固定 B 版对局，比较宝箱从 5 珠调到 6 珠。每组配对只取 B 一局。',[
    ['level','关卡编号'],['policy','脚本编号'],['seed','随机种子'],['book','0–383，合成账本唯一编号'],['t','账内第 1–48 次挑战'],['won','是否通关'],['chest','是否捡到宝箱，失败不发奖励'],['raw','原有得分，单位为珠'],['alt','通关且捡到宝箱时加 1 珠']
  ]],
  ['book_steps','余额快照','每次尝试结束后的累计余额。重复挑战同一关仅补最高分差额。',[
    ['level','关卡编号'],['policy','脚本编号'],['seed','随机种子'],['book','合成账本编号'],['t','账内挑战次序'],['balance','原奖励的累计入账'],['bonus_balance','宝箱奖励 +1 后累计入账']
  ]]
];
export function dictionary(focus) {
 return '<p>三个视图均有 18,432 行，来源于同一批脚本对局。点击表名或列名，可插入编辑器。</p>'+catalog.map(([key,label,detail,fields])=>`<details ${key===focus?'open':''}><summary><code>${key}</code> ${label}</summary><div><p>${detail}</p><button class="outline" data-insert="${key}">插入表名 ${key}</button><dl>${fields.map(([name,desc])=>`<dt><button data-insert="${name}">${name}</button></dt><dd>${desc}</dd>`).join('')}</dl></div></details>`).join('');
}
