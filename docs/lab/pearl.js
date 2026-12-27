import {I,E,$,main,button,ib,link,head,kpi,select,title,fmt,dec,policyName,chartName,bots,validNum,state,setFragment,csv,download,status} from './kit.js';
import {attempts,indexPairs,projection,readBook,limits} from '../lib/ledger.js';
import {tails,chestCost} from '../lib/bounty.js';
const money=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
const ordinal=x=>x?'第 '+x+' 次':'未解锁';
const labels={earlier:'提前',later:'延后',same:'同次解锁',added:'新增解锁',lost:'未再解锁',neither:'均未解锁'};
const options=(from,n,s='')=>Array.from({length:n},(_,i)=>[from+i,from+i+s]);
const jump=v=>v&&[v.when,v.after].filter(Boolean).sort((a,b)=>a-b)[0]||v?.firstChange||1;
const file=()=>link('../data/balance.xlsx','FileSpreadsheet','数值表 XLSX','','download="Lantern-Wake-balance.xlsx"');
let cached=null;
export function pearl(params){
  const index=cached??=indexPairs(state.pairs);
  const set={k:validNum(params.get('k'),1,8,4),brain:validNum(params.get('brain'),-1,2,-1),
    cost:validNum(params.get('cost'),0,12,6),threshold:params.get('threshold')==='18'?18:45};
  if(!attempts.includes(set.k))set.k=4;
  set.target=validNum(params.get('target'),1,90,set.threshold);
  let current,group,entry,step=validNum(params.get('step'),1,96,0);
  let requested=validNum(params.get('book'),0,1535,null);
  const key=v=>(v.seed-limits.offset)/set.k+v.brain*(limits.blocks/set.k);
  const currentId=()=>key(entry);
  const showSave=v=>v?policyName(v.brain)+' · '+v.seed:'—';
  const remember=()=>setFragment('pearl',{...set,book:currentId(),step});
  const label=(name,key,list)=>`<label><span>${name}</span>${select(key,set[key],list,name)}</label>`;
  function controls(){
    const preset=(id,text,cost,target)=>`<button data-a="preset:${id}" aria-pressed="${set.cost===cost&&set.target===target}">${text}</button>`;
    return `<section class="panel economy-controls">
    <div class="between"><div class="q-presets" aria-label="对照方案">
     ${preset(1,'宝箱加一',6,set.threshold)}${preset(2,'门槛减一',5,set.threshold-1)}${preset(0,'维持原版',5,set.threshold)}
    </div><div class="tools">${button('resetRules','RotateCcw','重置','text')}${ib('permalink','Share2','复制当前试算链接')}</div></div>
    <div class="q-fields">
    ${label('每关尝试','k',attempts.map(x=>[x,x+' 次']))}
    ${label('脚本策略','brain',bots())}
    ${label('观察尾迹','threshold',tails.map(([_,name,en,t])=>[t,name+' · '+t+' 颗']))}
    ${label('宝箱试价','cost',options(0,13,' 颗'))}
    ${label('试验门槛','target',options(1,90,' 颗'))}
    </div></section>`;
  }
  function results(){
    const {raw,price,base,proposal,n,count,hitA,hitB,changed,total,groups}=current;
    const delta=price-raw,diff=proposal-base;
    const tail=tails.find(v=>v[3]===set.threshold)[1];
    const label=delta?'计分差的 '+dec(diff/delta*100,1)+'% 计入存档':'逐局计分不变';
    const stats=`<div class="kpis">
    ${kpi('逐局计分差',money(delta),fmt(raw)+' → '+fmt(price),'','Gem')}
    ${kpi('存档余额差',money(diff),fmt(base)+' → '+fmt(proposal),'','Shell')}
    ${kpi('余额改变的存档',fmt(changed)+' / '+fmt(n),label,'','NotebookText')}
    ${kpi('提前解锁'+tail,fmt(count.earlier),fmt(count.later)+' 份延后 · '+fmt(count.same)+' 份同次','','Clock')}
    </div>`;
    const line=`每档按顺序进行 ${limits.boards} 关的 ${set.k*limits.boards} 次尝试。${fmt(total)} 局共组成 ${fmt(n)} 份模拟存档。`;
    const timed=count.earlier+count.later;
    const conclusion=hitA!==hitB?`解锁存档${hitA>hitB?'减少':'增加'} ${fmt(Math.abs(hitA-hitB))} 份`:
      timed?`解锁总数不变，${fmt(timed)} 份存档的解锁时机有变化`:'解锁数量和时间都没变';
    const slice=(t,c,txt)=>`<div><span>${t}</span><b>${typeof c==='number'?fmt(c):c}</b><small>${txt}</small></div>`;
    const opt=`<section class="panel q-tally">
     <div class="q-tell"><div class="q-key">${I('Waves',19)} ${tail} · ${set.target===set.threshold?'门槛保持 '+set.threshold:set.threshold+' → '+set.target} 颗</div>
     <h2>${conclusion}</h2><p>${line} 每关只记最高分。改变奖励时不改变走法，解锁不扣珍珠。</p></div>
     <div class="q-count">${slice('原解锁',hitA,fmt(n-hitA)+' 未解锁')}${slice('试验解锁',hitB,fmt(n-hitB)+' 未解锁')}${slice('新增 / 失去',count.added+' / '+count.lost,'两边都未解锁 '+fmt(count.neither))}</div>
    </section>`;
    return stats+opt;
  }
  function use(v,s=0){
    entry=readBook(index,set,v.brain,v.seed,true);
    step=s>0&&s<=entry.lines.length?s:jump(entry);
    group=current.groups.findIndex(o=>key(o)===key(v));
    remember()
  }
  function trace(){
    const v=entry;
    const buttonFor=(item,txt)=>item?button('example:'+key(item),'',txt,key(item)===currentId()?'chosen':''):'';
    const ticks=current.groups.map(u=>[key(u),showSave(u)]);
    return `<section class="panel q-trace">
     ${head('逐次查看一份存档','每次只加上超过该关原纪录的部分。滑动时间轴可核对当次计分、入账和累计值。',button('exportBook','Download','导出这份明细'))}
     <div class="q-picker"><div class="tools">${buttonFor(current.delayed,'看解锁变化')}${buttonFor(current.example,'看重复计分')}${buttonFor(current.signal,'看入账变化')}</div>
      <div class="tools">${ib('backSave','ChevronLeft','上一份存档')}${select('sample',currentId(),ticks,'策略与起始种子')}${ib('nextSave','ChevronRight','下一份存档')}</div>
     </div>
     <div class="q-stage">
       <div class="q-scene"><div class="q-legend"><span>原规则 · ${ordinal(v.when)}</span><span>试验 · ${ordinal(v.after)}</span><strong>${labels[v.timing]}</strong></div>
       ${chart(v)}
       <div class="q-cursor">${ib('stepBack','ChevronLeft','上一次尝试')}<input type="range" id="try" value="${step}" min="1" max="${v.lines.length}" step="1" aria-label="尝试次序"><output for="try"></output>${ib('stepNext','ChevronRight','下一次尝试')}</div>
       </div>
       <div class="q-detail" aria-live="polite"></div>
     </div>
     <div class="q-feed"></div>
    </section>`;
  }
  const xy=(val,max)=>170-149*val/max;
  function chart(v){
    const max=Math.max(1,set.threshold,set.target,v.base,v.proposal);
    const width=616,x=n=>40+n/v.lines.length*width,y=n=>xy(n,max);
    const path=k=>'M40 170 '+v.lines.map(e=>'H'+x(e.step)+'V'+y(e[k])).join(' ');
    const grid=[0,Math.floor(max/2),max].map(n=>`<path d="M40 ${y(n)}H656"/><text x="30" y="${y(n)+4}" text-anchor="end">${n}</text>`).join('');
    const ticks=[1,3,5,7,9,12].map(l=>`<text x="${x(l*set.k)}" y="191" text-anchor="middle">${l}</text>`).join('');
    const markers=(n,color)=>n?`<circle cx="${x(n)}" cy="${y(v.lines[n-1][color])}" r="5" class="${color}"/>`:'';
    return `<svg class="q-chart" viewBox="0 0 684 203" role="img" aria-label="每次尝试后的珍珠余额，横轴为关卡序号，纵轴为珍珠数。原规则最终 ${v.base}，试验 ${v.proposal}。">
     <g class="q-grid">${grid}${ticks}</g>
     <path class="q-limit" d="M40 ${y(set.target)} H656"/><path class="q-line proposal" d="${path('proposal')}"/><path class="q-line base" d="${path('base')}"/>
     ${markers(v.when,'base')}${markers(v.after,'proposal')}
     <g id="spot"><path d="M0 12V170"/><circle class="base" r="5"/><circle class="proposal" r="5"/></g>
    </svg>`;
  }
  function seek(n){
    const v=entry;step=Math.max(1,Math.min(v.lines.length,n));
    const q=v.lines[step-1],x=40+616*step/v.lines.length;
    const max=Math.max(1,set.target,set.threshold,v.base,v.proposal);
    const a=$('#try');a.value=step;a.setAttribute('aria-valuetext',`第 ${step} 次，第 ${q.id} 关`);
    $('.q-cursor output').textContent=step+' / '+v.lines.length;
    $('#spot').setAttribute('transform','translate('+x+' 0)');
    for(const k of ['base','proposal'])$('#spot .'+k).setAttribute('cy',xy(q[k],max));
    const repl='#runs?lv='+q.id+'&bot='+q.brain+'&seed='+q.seed+'&kind=all';
    const item=(l,a,b)=>`<div><span>${l}</span><b>${a}</b><b>${b}</b></div>`;
    $('.q-detail').innerHTML=`<div class="q-round">${chartName(q.id)}<span>${status(q.status)}${q.box?' · 含宝箱':''}</span></div><div class="q-grid-values">
      ${item('第 '+step+' 次','原规则','试验')+item('本局计分',q.a,q.c)+item('本关此前最高',q.prev-q.inA,q.next-q.inB)+item('入账',money(q.inA),money(q.inB))+item('存档余额',q.base,q.proposal)}</div>
      <a href="${E(repl)}">看第 ${q.id} 关录像 ${I('ChevronRight',15)}</a>`;
    const picks=Array.from(new Set([...v.lines.filter(o=>o.inA!==o.inB).map(o=>o.step),v.when,v.after,step].filter(Boolean))).sort((a,b)=>a-b);
    $('.q-feed').innerHTML=`<span>变化与解锁时刻</span>${picks.map(r=>`<button data-a="seek:${r}" aria-pressed="${r===step}">第 ${r} 次</button>`).join('')}`;
    remember()
  }
  function render(){
    current=projection(index,set);
    use(current.groups.find(v=>key(v)===requested)||current.recommended,step);
    main.innerHTML=title('珍珠与解锁','用同一批通关和失败记录，对照单局得分、主线存档和首次解锁。',file()+button('exportAll','Download','导出存档','primary'))+
    `<div class="q-main">${controls()}${results()}<div id="single">${trace()}</div>
    <details class="panel q-reading"><summary>分组方法与限制 · LW-P1</summary>
    <p>发布版对局来自 12 关、3 个脚本和 512 个固定种子。对每个脚本，从 ${limits.offset} 起，将相邻 ${set.k} 个种子作为一份模拟存档。同一组种子逐关使用，按关号、种子顺序排列。即使通关也完成该关剩余的尝试。每局只使用一次。</p>
    <p>原版宝箱为 ${chestCost} 颗，只有通关才计分。试验单独改变宝箱奖励和尾迹门槛。主线记录各关最高分之和，重复打出相同分数不会额外入账。提前与延后只在两边都解锁时统计。新增解锁和失去解锁单独列示。</p>
    <p>没有模拟意愿、学习或路线改变。调节尝试次数会同时改变存档数量，不能跨组直接比较总余额。分组是为了检查计分机制，不代表真人行为。可在下载的表格中复核交错分组结果。</p>
    <div class="tools">${link('../sql/#payout','Terminal','SQL 复算')}${link('../study/#payout','BookOpen','阅读研究')}${link('../data/payout.json','Download','复算结果','','download="payout.json"')}</div></details></div>`;
    seek(step);
  }
  function swap(v){use(v);$('#single').innerHTML=trace();seek(step)}
  const filetag=()=>[set.cost,set.threshold,set.target,set.k,set.brain].join('-');
  const prefix=()=>['LW-P1',set.cost,set.threshold,set.target,set.k];
  const keyNames=['study','chest_test','gate_original','gate_test','attempts_per_level','script','first_seed'];
  return {render,
   event(e,t,el){
    if(t==='input'&&el.id==='try'){seek(Number(el.value));return}
    if(t!=='change'||!el.dataset.input)return;
    const field=el.dataset.input;
    if(field==='sample')swap(current.groups.find(g=>key(g)===Number(el.value)));
    else if(Object.hasOwn(set,field)){
      set[field]=Number(el.value);
      if(field==='threshold')set.target=set.threshold;
      requested=null;step=0;render();
    }
    $('select[name="'+field+'"]')?.focus({preventScroll:true});
   },
   action(n,[arg]){
    const focus=s=>$(s)?.focus({preventScroll:true});
    if(n==='resetRules'||n==='preset'){
      if(n==='resetRules')Object.assign(set,{k:4,brain:-1,cost:6,threshold:45,target:45});
      else{set.cost=arg==='1'?6:5;set.target=set.threshold-(arg==='2'?1:0)}
      requested=null;step=0;render();focus(n==='resetRules'?'[data-a="resetRules"]':'[data-a="preset:'+arg+'"]');
    }else if(n==='stepBack'||n==='stepNext')seek(step+(n==='stepNext'?1:-1));
    else if(n==='seek'){seek(+arg);focus('[data-a="seek:'+arg+'"]')}
    else if(n==='example'){swap(current.groups.find(g=>key(g)===+arg));focus('[data-a="example:'+arg+'"]')}
    else if(n==='backSave'||n==='nextSave'){swap(current.groups[(group+current.n+(n==='backSave'?-1:1))%current.n]);focus('[data-a="'+n+'"]')}
    else if(n==='exportAll'){
      const fields=['raw','price','base','proposal','when','after','chests','timing'];
      download('LW-P1-'+filetag()+'.csv',csv([[...keyNames,'points_a','points_b','balance_a','balance_b','unlock_a','unlock_b','won_chests','timing'],...current.groups.map(v=>[...prefix(),v.brain,v.seed,...fields.map(f=>['when','after'].includes(f)?v[f]||'':v[f])])]),'text/csv;charset=utf-8');
    }else if(n==='exportBook'){
      const keys=['step','id','seed','status','box','a','c','inA','inB','prev','next','base','proposal'];
      download('LW-P1-'+filetag()+'-'+entry.brain+'-'+entry.seed+'.csv',csv([[...keyNames,'step','chart','seed','status','won_chest','points_a','points_b','credit_a','credit_b','best_a','best_b','balance_a','balance_b'],...entry.lines.map(v=>[...prefix(),entry.brain,entry.seed,...keys.map(k=>v[k])])]),'text/csv;charset=utf-8')
    }
   }
  };
}
