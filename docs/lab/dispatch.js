import {I,E,$,main,button,ib,link,head,select,title,fmt,validNum,state,setFragment,csv,download,tab,toast,popup,close,root} from './kit.js';
import {routes,packs,orders,validSchedule} from '../lib/festival.js';
import {products,piers,kind,kindName,checkSheet,lines,routeReport,live,alternatives,witness,adjacent,cargoName} from '../lib/arrival.js';

const shiftOptions=routes.map((_,i)=>[i+1,'第 '+(i+1)+' 班']);
const sample='69785849',broken='69785498';
const arrow=i=>piers[i>>2]+'第 '+(i%4+1)+'、'+(i%4+2)+' 船';
const tile=k=>k?`<i aria-hidden="true" class="dock-icon" style="--dx:${(k-1)%3*50}%;--dy:${Math.floor((k-1)/3)*50}%"></i>`:'';
const num=t=>t===null?'无解':t+' 步';
function exportCSV(n,list){download(n+'.csv',csv(list),'text/csv;charset=utf-8')}
const vtag=v=>`<span class="dock-grade ${v}">${I(v==='all'?'ShieldCheck':'TriangleAlert',16)}${kindName[v]}</span>`;
export function dispatch(params){
  let id=validNum(params.get('shift'),1,7,3)-1;
  let code=params.get('seq')??(id===2?sample:routes[id]);
  const reset=!validSchedule(id,code);
  if(reset)code=routes[id];
  let rows,row,graph,tries,winning,trapped,repair,mode,step=0,target=0,previous=[],pending=null,token=0,active=true;
  const catalog=state.shipments;
  const restore=()=>setFragment('dispatch',{shift:id+1,seq:code,target,view:mode,step});
  const shown=()=>mode==='trap'?trapped:mode==='repair'?repair:winning;
  const visibleCode=()=>mode==='repair'?tries[0].row[0]:code;
  function evaluate(){
    tries=alternatives(rows,code,target);
    repair=trapped&&winning&&tries[0]?witness(live(id,tries[0].row),'win',trapped.slice(1)):null;
  }
  const focus=s=>$(s)?.focus({preventScroll:true});
  function derive(qs){
    rows=catalog[id];row=rows.find(v=>v[0]===code);
    if(!row)throw Error('未找到该组合，请检查货单。');
    graph=live(id,row);
    winning=witness(graph);
    trapped=witness(graph,'trap');
    const t=qs?.get('target');
    target=t==='0'?0:validNum(t,18,22,row[4]??rows.find(r=>r[0]===routes[id])[4]);
    evaluate();
    mode=repair&&qs?.get('view')==='repair'?'repair':winning&&(qs?.get('view')==='win'||!trapped)?'win':'trap';
    const steps=shown();
    step=validNum(qs?.get('step'),0,steps.length-1,mode==='win'?0:trapped.length-1);
  }
  derive(params);
  function ticket(ch,j){
    return `<div class="dock-ticket ${ch!==routes[id][j]?'altered':''}" data-key="${j}" aria-label="第 ${j%4+1} 船，P${ch}，${cargoName(ch)}" title="${cargoName(ch)}">
      <span><em>${j%4+1}</em> P${ch}</span><b>${packs[+ch].map(tile).join('')}</b>
      <small>${cargoName(ch).replace('、',' · ')}</small></div>`;
  }
  function pier(d){
    return `<section class="dock-row" aria-label="${piers[d]}接货顺序">
      <h3>${I('Ship',18)}${piers[d]}</h3><div class="dock-lane">${[0,1,2,3].map(n=>{
        const j=d*4+n;
        const name='交换'+arrow(j);
        return ticket(code[j],j)+(n===3?'':ib('switchShip:'+j,'ArrowLeftRight',name,code[j]===code[j+1]?'disabled':''));
      }).join('')}</div></section>`;
  }
  function solution(){
    const a=tries[0];
    const available=[...new Set(rows.filter(r=>!r[3]).map(r=>r[4]))].sort();
    const label=select('shipGoal',target,[[0,'不限定'],...[18,19,20,21,22].map(n=>[n,n+' 步'])],'目标最短步数');
    let body='';
    if(!a)body=`<p>没有满足条件的排班。全程可解时能设为 ${available.join('、')} 步。换一个目标，或取消步数限制。</p>${button('anyCost','RotateCcw','取消步数限制')}`;
    else if(!a.change.length)body=`<h3>当前排班已满足要求</h3><p>任一可达局面都能完成三单。可尝试其他步数，查看改动最少的排班。</p>`;
    else {
      const total=tries.filter(v=>v.change.length===a.change.length).length;
      const explain=a.change.length===1?'交换'+arrow(a.change[0])+'，其余船次不动。':'按下面的序号依次换船，每次以换完后的顺序为准。';
      const swaps=`<ol>${a.change.map(i=>'<li>交换'+arrow(i)+'</li>').join('')}</ol>`;
      body=`<h3>最少交换 ${a.change.length} 次</h3>
        <p>${explain}调整后最短 ${num(a.row[4])}，所有局面可解。</p>
        ${a.change.length>1?' <details><summary>查看调换顺序</summary>'+swaps+'</details>':''}
        ${button('adoptShip','Check','应用试排','primary')}
        <small>${total>1?'有 '+total+' 份同样省改动，按货号排序取首份。':'这是唯一改动最少的方案。'}</small>`;
    }
    return `<div class="dock-target"><label><b>最短步数</b>${label}</label>
      <span>全程可解且符合步数的排班有 <b>${tries.length}</b> 份</span></div>${body}`;
  }
  function tileList(s){
    return `<div class="dock-tiles">${s.board.map((k,i)=>`<div aria-label="第 ${i+1} 格，${products[k]}" class="${k?'contains':''}">${tile(k)}<small>${products[k]}</small></div>`).join('')}</div>`;
  }
  function position(){
    const entry=shown()[step],s=entry.s;
    const info=s.sent===3?'三笔委托已交付':(entry.can?'从这里最少还需 '+entry.left+' 步':'从这里起，后续没有任何完成路线');
    const order=s.sent===3?'订单已完成':'第 '+(s.sent+1)+' 单需要'+orders[s.sent].map(k=>products[k]).join('和');
    return `<div class="dock-path-title"><strong>${step?'第 '+step+' 次操作 · ':''}${entry.text}</strong><span class="${entry.can?'good':'bad'}">${info}</span></div>${tileList(s)}
      <div class="dock-path-meta"><b>${order}</b><span>已用 ${s.spent} 步　西渡 ${s.pier[0]}/4　东渡 ${s.pier[1]}/4</span></div>`;
  }
  function replay(){
    const last=shown().length-1;
    const labels=[...trapped?[['trap',winning?'最早死局':'初始局面']]:[],...winning?[['win','最短解']]:[],...repair?[['repair','同局复测']]:[]];
    const sub=mode==='repair'?`按建议排班 ${visibleCode()}，前 ${trapped.length-1} 次操作与每格物品完全一致。接下来用 ${repair[trapped.length-1].left} 步完成，共 ${repair.at(-1).s.spent} 步。从头最优为 ${tries[0].row[4]} 步。`:mode==='win'?'按游戏提示走完三单。顺风接货不计步，实际操作次数可能更多。':winning?'按操作次数寻找最早的不可挽回点。回退一次，看看最后一次操作前还有没有解。':'开局就没有通关路径。换序后再查看最短解。';
    return `<div class="dock-replay" id="shipProof">
      ${head('逐步核对',sub,labels.length>1?tab(mode,labels,'proofShip'):'')}
      ${mode==='trap'&&repair?`<button type="button" class="dock-contrast" data-a="proofShip:repair">${I('GitCompare',18)}<span>保持前 ${trapped.length-1} 次操作不变，按建议调换船次，还能再用 ${repair[trapped.length-1].left} 步完成。查看同局复测</span>${I('ChevronRight',17)}</button>`:''}
      <div id="shipPosition" role="status" aria-live="polite">${position()}</div>
      ${last?`<div class="dock-slider">${ib('prevShip','ChevronLeft','上一次操作')}<input type="range" id="shipStep" aria-label="查看第几次操作" min="0" max="${last}" value="${step}">${ib('nextShip','ChevronRight','下一次操作')}<output id="shipOrdinal" for="shipStep">${step} / ${last}</output></div>`:''}
      <div class="tools">${last?button('lastShip','SkipForward','到结尾'):''}${button('proofCSV','FileDown','导出当前路径')+link('../#choice','Gamepad2','试玩正式例局','text')}</div></div>`;
  }
  function changeGoal(n){
    target=n;evaluate();
    if(mode==='repair'){mode='trap';step=trapped.length-1}
    $('#dockTips').innerHTML=solution();
    $('#dockProofPanel').innerHTML=replay();timeline();restore();focus('[name="shipGoal"]');
  }
  function timeline(){
    const a=$('#shipStep');if(!a)return;
    a.value=step;
    $('[data-a="prevShip"]').disabled=step<=0;
    $('[data-a="nextShip"]').disabled=step>=+a.max;
    $('[data-a="lastShip"]').disabled=step>=+a.max;
    $('#shipOrdinal').textContent=step+' / '+a.max;
    a.setAttribute('aria-valuetext','第 '+step+' 次操作，'+shown()[step].text);
  }
  const presets=()=>`<div class="dock-samples" role="group" aria-label="选择排班">
     ${select('shipShift',id+1,shiftOptions,'选择班次')}
     ${button('baseShip','Anchor','正式排班','','aria-pressed="'+(code===routes[id])+'"')}
     ${button('testShip','ArrowLeftRight','一处换序','','aria-pressed="'+(code===sample)+'"')}
     ${button('badShip','CircleX','无解示例','','aria-pressed="'+(code===broken)+'"')}</div>`;
  function render(){
    const stage=kind(row);
    const context={none:'这一班凑不齐所有订单，先调整船次。',some:'能找到通关路线，但部分选择无法挽回。',all:'从每个可达局面出发都能完成三单。'}[stage];
    const actions=button('importShip','FileUp','核对货单')+button('saveShip','FileDown','下载货单')+ib('permalink','Share2','复制当前试排链接');
    main.innerHTML=title('到货排班','造灯铺有七格工作台，两座码头各来四艘船。货物总量相同，换个顺序还能完成三笔订单吗？',actions)+
    `<section class="panel dock-top">
       <div class="between">${presets()}<div class="tools">${button('undoShip','Undo2','撤回','text',previous.length?'':'disabled')}</div></div>
       <div class="dock-summary ${stage}" role="status">
        <div>${vtag(stage)}<p>${context}</p></div>
        <dl>${[['最短步数',num(row[4])],['可达局面',fmt(row[1])],['无解局面',fmt(row[3])]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
       </div></section>
     <div class="dock-grid">
       <section class="panel dock-manifest">${head('调换靠岸顺序','点两船之间的箭头交换船次。橙色标出与正式排班不同的位置。')}
         ${pier(0)+pier(1)}
         <div class="dock-note">${I('Boxes',16)}<span>折算原料后，灯纸与扇贝各 14 份，含初始库存。只改试排，不影响游戏存档。</span></div>
       </section>
       <section class="panel dock-fix">${head('试排建议','先排除所有存在死局的方案，再找最省改动的顺序。')}<div id="dockTips">${solution()}</div></section>
     </div>
     <section class="panel" id="dockProofPanel">${replay()}</section>${census()}`;
    timeline();restore();
  }
  function census(){
    const count=k=>rows.filter(r=>kind(r)===k).length;
    const totals=['all','some','none'].map(k=>[k,count(k)]);
    return `<section class="panel dock-census">
      ${head('第 '+(id+1)+' 班的 '+rows.length+' 种排法','只在各自码头重排四艘船，相同货物不重复计数。每份排班都按游戏规则穷举局面。',button('allShips','Download','排班明细'))}
      <div class="dock-band">${totals.map(([g,n])=>`<span class="${g}" style="width:${n*100/rows.length}%"></span>`).join('')}</div>
      <div class="dock-labels">${totals.map(([g,n])=>`<span><i class="${g}"></i>${kindName[g]} <b>${n}</b></span>`).join('')}</div>
      <p>所有七班合计 3,312 种排法，其中 2,934 种全程可解，324 种存在死局，54 种开局无解。以上是规则枚举，不能当作玩家卡关概率。</p>
      <div class="tools">${link('../study/#dispatch','BookOpen','计算与核验')+link('../fog/','Wind','雾港试航','text')+link('../data/research-kit.zip','FileDown','下载复算包','text','download="Lantern-research.zip"')}</div></section>`;
  }
  function update(id2,code2,t,anchor){
    if(!validSchedule(id2,code2))throw Error('未通过货物检查。');
    if(id2!==id||code!==code2){
      previous.push({id,code,target,step,mode});if(previous.length>64)previous.shift();
    }
    id=id2;code=code2;
    derive(t===undefined?undefined:new URLSearchParams({target:t}));
    render();
    if(anchor)focus(anchor);
  }
  function seek(to){
    step=Math.max(0,Math.min(shown().length-1,to));
    $('#shipPosition').innerHTML=position();timeline();restore();
  }
  function inspectModal(){
    token++;pending=null;
    popup('核对一班货物',`<div class="dock-reader"><p>本机检查 UTF-8 CSV，每份只填一个班次的八艘船。原始内容不会提交，校验通过后仍由你选择是否载入。</p>
      <div class="tools">${button('templateShip','FileDown','模板')+button('conflictShip','CircleAlert','试一份冲突样例','text')}</div>
      <label>选择货单<input id="shipsFile" type="file" accept=".csv,text/csv"></label>
      <div id="shipReader" role="status" aria-live="polite"></div>
      <div class="tools">${button('loadShip','Check','载入试排','primary','disabled')+button('shut','','取消')}</div>
      <details><summary>填写规则</summary><p>班次填 1 至 7。码头填西渡或东渡。船次是各自的 1 至 4。货号填 P0 至 P9，保留该班次各码头的原货号及数量。只支持普通四列数据，最多 32 KB。全角数字、字母及两边空格会规范化。</p>
      <p>每一条由班次、码头和船次确定。相同行只计一次，货号冲突、缺项或码头间换货会阻止载入。</p></details></div>`);
  }
  function result(r){
    const success=r.valid;
    pending=success?r:null;
    const text=success?'第 '+(r.id+1)+' 班通过核对':'暂不载入，保留当前试排';
    $('#shipReader').innerHTML=`<strong class="${success?'good':'bad'}">${E(text)}</strong>
     <p>共 ${r.rows} 条明细，识别出 ${r.unique} 个不同船次。</p>
     ${[...r.errors,...r.warnings].map(s=>'<div>'+E(s)+'</div>').join('')}
     ${success?`<p>西渡 ${[...r.code.slice(0,4)].map(v=>'P'+v).join(' → ')}<br>东渡 ${[...r.code.slice(4)].map(v=>'P'+v).join(' → ')}</p>`:''}`;
    $('[data-a="loadShip"]').disabled=!success;
  }
  async function examine(file){
    const attempt=++token;
    pending=null;$('[data-a="loadShip"]').disabled=true;
    $('#shipReader').textContent='正在检查货物与船次…';
    try{
      if(!file||file.size>32768)throw Error('文件须小于或等于 32 KB。');
      const v=await file.text();
      if(active&&attempt===token&&root.open&&$('#shipReader'))result(checkSheet(v));
    }catch(e){
      if(active&&attempt===token&&root.open&&$('#shipReader'))$('#shipReader').textContent=e.message||'无法读取文件，请重新选择。';
    }
  }
  return {
    render(){
      render();if(reset)toast('链接中的货物不符合该班清单，已恢复正式排班。');
    },
    destroy(){active=false;token++},
    event(e,type,t){
      if(type==='input'&&t.id==='shipStep')seek(+t.value);
      if(type!=='change')return;
      if(t.id==='shipsFile'&&t.files.length){const file=t.files[0];t.value='';return examine(file)}
      if(t.name==='shipShift')return update(+t.value-1,routes[+t.value-1],undefined,'[name="shipShift"]');
      if(t.name==='shipGoal'){
        changeGoal(+t.value);
      }
    },
    action(a,[v],el){
      const anchor='[data-a="'+el.dataset.a+'"]';
      if(a==='switchShip')return update(id,adjacent(code,+v),target,anchor);
      if(a==='baseShip')return update(id,routes[id],undefined,anchor);
      if(a==='testShip'||a==='badShip')return update(2,a==='testShip'?sample:broken,19,anchor);
      if(a==='undoShip'&&previous.length){
        const x=previous.pop();id=x.id;code=x.code;
        derive(new URLSearchParams({target:x.target,view:x.mode,step:x.step}));render();focus(previous.length?anchor:'[name="shipShift"]');return;
      }
      if(a==='anyCost'){
        return changeGoal(0);
      }
      if(a==='adoptShip'&&tries[0]){
        update(id,tries[0].row[0],target,'[name="shipGoal"]');
        toast('已在工作区应用试排，可撤回。');return;
      }
      if(a==='proofShip'){
        mode=v;step=mode==='win'?0:trapped.length-1;
        $('#dockProofPanel').innerHTML=replay();timeline();restore();focus(anchor);return;
      }
      if(a==='prevShip')return seek(step-1);
      if(a==='nextShip')return seek(step+1);
      if(a==='lastShip')return seek(shown().length-1);
      if(a==='templateShip'||a==='saveShip')return exportCSV('LF-S1-'+(id+1)+'-schedule',lines(id,a==='templateShip'?routes[id]:code));
      if(a==='proofCSV')return exportCSV('LF-S1-'+(id+1)+'-'+mode,routeReport(id+1,visibleCode(),shown()));
      if(a==='allShips')return exportCSV('LF-S1-'+(id+1)+'-alternatives',[['班次','货单','可达局面','动作边','无解局面','最短步数','判定'],...rows.map(r=>[id+1,'LF-'+r[0],...r.slice(1),kindName[kind(r)]])]);
      if(a==='importShip')return inspectModal();
      if(a==='conflictShip'){
        token++;const list=lines(id,code);
        list.push([...list[2]],[...list[1].slice(0,3),'P'+((+code[0]+1)%10)]);
        result(checkSheet(csv(list)));return;
      }
      if(a==='loadShip'&&pending?.valid){
        const {id:i,code:s}=pending;pending=null;token++;close();
        update(i,s,undefined,'[name="shipShift"]');toast('已载入第 '+(i+1)+' 班，在本机试排。');
      }
    }
  };
}
