
import {I,E,$,$$,state,popup,main,toast,link,button,ib,share,tab,fmt,pct,pp,dec,p2,stamp,crit,filterRows,exportPairs,option,select,maps,bots,head,kpi,title,note,empty,pill,chartName,nameOf,status,statusColor,policyName,readFile,clamp,validNum,deltaSpec,setFragment,urlFor,download,csv,byId} from './kit.js';
import {editorNote} from './review.js';
import {reproduce} from '../lib/compare.js';
import {FIRST} from '../lib/first.js';
import {bitCount,commandText,ready,label,RULES,run,compile,medals,aim,valid} from '../lib/sea.js';
import {trial,token,fromToken,listLog,rawRecord,publicPart} from '../lib/records.js';
import {still} from '../lib/board.js';
const noteMove=(L,x)=>{
  if(!x)return '起点';
  const a=[x.boosted?'乘潮':'航行',x.path.length+' 格'];
  if(x.got)a.push('灯 +'+x.got);
  if(x.chest)a.push('拾取宝箱');
  if(x.dealt)a.push('炮击 '+x.dealt);
  if(x.kills)a.push('击破 '+x.kills);
  if(x.shots&&x.boosted)a.push('护盾挡下 '+x.shots);
  if(x.harm)a.push('耐久 −'+x.harm);
  if(x.next.status!=='sailing')a.push(status(x.next.status));
  return a.join(' · ');
};
const routeWord=(frame,k)=>label(frame.states[k].at)+' · '+noteMove(frame.L,frame.events[k-1]);
const symbol=(ico,v)=>`<span>${I(ico,15)} ${v}</span>`;
function traceInfo(x,z){
  const {L,states,events}=x;
  const k=Math.min(z,events.length),s=states[k],f=events[k-1];
  const eye=L.enemies.findIndex(e=>e.boss);
  return `<div class="trace-head"><div class="mini-row">${symbol('Heart',s.hp+'/'+L.hp)}${symbol('Zap',s.energy+'/2')}${symbol('Lamp',bitCount(s.lit)+'/'+L.lights.length)}${symbol('Hourglass',L.limit-s.turn)}${eye>=0?symbol('Eye',s.health[eye]):''}</div></div>
    <div class="trace-detail">${z>k?'已结束 · ':''}${routeWord(x,k)}</div>`;
}
const rowLink=(r,k=0)=>'#runs?lv='+r.id+'&bot='+r.brain+'&kind=all&seed='+r.seed+'&step='+k;
export function divergence(a,b){
  const m=Math.max(a.events.length,b.events.length);
  let actions=null,outcomes=null;
  for(let i=0;i<m;i++){
    if(!actions&&a.commands[i]!==b.commands[i])actions=i+1;
    const x=a.events[i],y=b.events[i];
    if(!outcomes&&(!x||!y||x.harm!==y.harm||x.dealt!==y.dealt||x.got!==y.got||x.next.status!==y.next.status))outcomes=i+1;
  }
  return {actions,outcomes,first:Math.min(actions||999,outcomes||999)===999?null:Math.min(actions||999,outcomes||999)};
}
function recordFor(r,frame,arm){
  const par=Math.min(frame.L.limit,arm==='a'?FIRST[r.id-1].par:byId(r.id).par);
  return {rules:RULES,level:r.id,spec:frame.L.spec,commands:frame.commands,kind:'sample',par};
}
export function inspector(frames,step=0,afterStep=null){
  const deck=frames.map(v=>v.f);
  const n=Math.max(...deck.map(f=>f.events.length));let k=clamp(step,0,n);
  const compare=deck.length===2,div=compare?divergence(...deck):null;
  let timer=0,speed=1;
  const eventName=j=>deck[j].events[k-1]?routeWord(deck[j],k):k===0?'起点':'已结束';
  const frameHead=(v,j)=>`<div class="between tape-title"><b>${v.name}</b><span class="meta">${v.f.end.turn} 回合 ${pill(status(v.f.end.status),statusColor(v.f.end.status))}</span></div>`;
  const row=(i,x)=>{
    const d=x.events[i-1];return d?`<span><strong>${commandText(x.commands[i-1])}</strong>${noteMove(x.L,d)}</span>`:'<span class="muted">已结束</span>';
  };
  const turns=()=>`<div class="panel turn-log"><div class="section-head"><h2>逐步事件</h2><span class="tagline">✦ 表示使用乘潮</span></div>
   <div class="event-row header-row ${compare?'':'single'}"><span>步数</span>${frames.map(v=>`<span>${v.name}</span>`).join('')}</div>
   ${Array.from({length:n},(_,j)=>`<button type="button" class="event-row ${compare?'':'single'} ${j+1===div?.first?'different':''}" data-a="scrub:${j+1}"><b>${p2(j+1)}</b>${deck.map(x=>row(j+1,x)).join('')}</button>`).join('')}
   </div>`;
  function html(){
    return `<section class="panel viewer ${compare?'dual':'solo'}"><div class="viewer-sides">
      ${frames.map((v,j)=>`<div class="tape">${frameHead(v,j)}
        <button type="button" class="ocean-board" data-a="zoom:${j}" title="放大${v.name}" aria-label="放大${v.name}"><canvas id="track${j}" aria-label="${v.name}的航行路径"></canvas><span class="zoomcue">${I("ZoomIn",16)}</span></button>
        <div id="summary${j}"></div></div>`).join('')}</div>
      <div class="transport"><div class="tools">${ib('prev','StepBack','上一步')+button('auto','Play','','square active-btn','aria-label="播放"')+ib('next','StepForward','下一步')}</div>
        <input type="range" id="timeline" min="0" max="${n}" value="${k}" aria-label="回放步数"><output id="frameNo"></output>
        ${select('speed',1,[[.5,'0.5×'],[1,'1×'],[2,'2×']],'播放速度')}
        ${compare?button('diff','GitCompare','首个分歧','',div.first?'':'disabled'):''}
      </div>
      ${compare?`<p class="compare-line" id="diagnosis"></p>`:''}
    </section>${turns()}`;
  }
  function paint(){
    deck.forEach((x,i)=>{
      const el=$('#track'+i);if(!el)return;
      const t=Math.min(k,x.events.length);
      still(el,x.L,x.states[t],{path:x.states.slice(0,t+1).map(x=>x.at),labels:false,highlight:x.states[t].at});
    });
  }
  function show(){
    paint();
    deck.forEach((x,j)=>$('#summary'+j).innerHTML=traceInfo(x,k));
    $('#timeline').value=k;$('#frameNo').textContent=k+' / '+n;
    $('[data-a=prev]').disabled=k<=0;$('[data-a=next]').disabled=k>=n;
    const play=$('[data-a=auto]');play.innerHTML=I(timer?'Pause':'Play',19);play.setAttribute('aria-label',timer?'暂停':'播放');play.disabled=!n;
    $$('[data-a^="scrub:"]').forEach((v,j)=>v.setAttribute('aria-pressed',String(j+1===k)));
    if(compare){
      const f=div.first;
      const tag=f?`第 ${f} 步首次出现${div.actions===f?'操作':'结算'}分歧`:'两版操作与逐步结算一致';
      const now=f&&k===f;
      const c=now?deck.map((v,j)=>`${j?'B':'A'} · ${v.commands[k-1]!=null?commandText(v.commands[k-1]):'已结束'}`).join('　'):deltaSpec(deck[0].L.spec,deck[1].L.spec);
      $('#diagnosis').innerHTML=`${I('GitBranch',17)}<span><b>${tag}</b>　${c}</span>`;
    }
    afterStep?.(k);
  }
  function stop(){clearTimeout(timer);timer=0}
  function tick(){
    if(k<n)k++;
    timer=k===n?0:setTimeout(tick,850/speed);show();
  }
  function seek(pos){stop();k=clamp(pos,0,n);show()}
  function action(a,[v]){
    if(a==='zoom'){
      stop();show();const x=deck[+v],t=Math.min(k,x.events.length);
      popup(frames[+v].name+' · 第 '+t+' 步','<div class="ocean-board"><canvas class="zoom-board" id="zoomed"></canvas></div>'+traceInfo(x,t),'wide');
      still($('#zoomed'),x.L,x.states[t],{path:x.states.slice(0,t+1).map(s=>s.at),labels:true,highlight:x.states[t].at});
      return;
    }
    if(a==='auto'){
      if(timer){stop();return show()}
      if(k>=n)k=0;timer=setTimeout(tick,520/speed);show();
    }
    if(a==='prev')seek(k-1);
    if(a==='next')seek(k+1);
    if(a==='diff'&&div.first)seek(div.first);
    if(a==='scrub'){seek(+v);$('.viewer')?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
  }
  function event(e,t,el){
    if(t==='input'&&el.id==='timeline')seek(+el.value);
    if(t==='change'&&el.name==='speed')speed=+el.value;
    if(t==='keydown'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!el.matches('input,textarea,select,button')&&!$('#pop').open){
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();seek(k+(e.key==='ArrowRight'?1:-1))}
    }
  }
  return {html,show,action,event,resize:paint,destroy:stop,div,getStep:()=>k,eventName};
}
export function runs(params){
  let lv=validNum(params.get('lv'),0,12,0),bot=validNum(params.get('bot'),-1,2,-1);
  let kind=Object.hasOwn(crit,params.get('kind'))?params.get('kind'):'down';
  let seed=validNum(params.get('seed'),0,999999999,null),step=validNum(params.get('step'),0,24,null);
  let ix=0,box=null,rows,r,a,b,issue='';
  function setURL(k){
    setFragment('runs',{lv,bot,kind,seed:r?.seed,step:k??null,row:r?[r.id,r.brain].join('-'):null});
  }
  function render(){
    box?.destroy();box=null;
    rows=filterRows(state.pairs,lv,bot,kind);
    const src=params.get('row');
    if(seed!=null){
      const at=rows.findIndex(x=>x.seed===seed&&(!src||[x.id,x.brain].join('-')===src));
      if(at!==-1)ix=at;else issue='筛选结果中没有该种子，已显示首项。';
      seed=null;params.delete('row');
    }
    ix=clamp(ix,0,Math.max(0,rows.length-1));r=rows[ix];
    main.innerHTML=title('对照回放','同一策略与种子驱动两版海图，逐步核对差异。',(r?link('../helm/#lv='+r.id+'&bot='+r.brain+'&seed='+r.seed,'ShipWheel','改走一步'):'')+button('export','Download','导出样本','',r?'':'disabled')+button('note','ClipboardCheck','记入评审','primary',r?'':'disabled'))+
     `<div class="filters"><div class="tools">${select('lv',lv,maps(),'关卡')+select('bot',bot,bots(),'脚本')+select('kind',kind,Object.entries(crit).map(([k,v])=>[k,v]),'结果')}</div>
       <div class="tools">${button('reset','RotateCcw','清除筛选','text')}${ib('permalink','Share2','复制当前步骤链接')}</div></div>`;
    if(issue){toast(issue);issue=''}
    if(!r){
      setURL(null);main.insertAdjacentHTML('beforeend',`<section class="panel">${empty('Search','没有符合条件的配对','可切换为全部结果，或查看第 12 关的 68 对转败样本。',button('all','','全部结果','primary')+link(linkRun12(),'GitCompare','复查第 12 关'))}</section>`);return;
    }
    a=reproduce(r,'a');b=reproduce(r,'b');
    const divergenceAt=divergence(a,b).first;
    box=inspector([{name:'A · 初稿',f:a},{name:'B · 发布版',f:b}],step??divergenceAt??0,setURL);step=null;
    const rowSelect=`<div class="filters id-picker"><div class="tagline">${pill(chartName(r.id),'green')} ${policyName(r.brain)}脚本 <i></i> 种子 ${r.seed}</div>
       <div class="tools">${ib('back','ChevronLeft','上一对',ix?'':'disabled')}
       <form id="jump" class="inline-form"><input name="jump" aria-label="配对序号" type="number" value="${ix+1}" min="1" max="${rows.length}"> <span>/ ${fmt(rows.length)} 对</span></form>
       ${ib('forth','ChevronRight','下一对',ix<rows.length-1?'':'disabled')}</div></div>`;
    main.insertAdjacentHTML('beforeend',rowSelect+box.html()+`<section class="panel">${head('回放依据','每条命令均重新执行，并对照存档摘要验证。')}
    <div class="between"><div class="sub">${deltaSpec(a.L.spec,b.L.spec)} · A 与 B 共享随机流</div>
    <div class="tools">${link('../?level='+r.id,'Gamepad2','试玩发布版')+link('#tune?lv='+r.id+'&bot='+r.brain,'FlaskConical','单独试改')+button('bundle','FileJson','导出两条回放')}</div></div></section>`);
    box.show();
  }
  function linkRun12(){return '#runs?lv=12&kind=down'}
  function action(name,args){
    if(name==='reset'){lv=0;bot=-1;kind='all';ix=0;return render()}
    if(name==='all'){kind='all';ix=0;return render()}
    if(!r)return;
    if(name==='export')return exportPairs(rows,'LW-01-'+kind);
    if(name==='bundle')return download('LW-01-'+r.seed+'-replays.json',[recordFor(r,a,'a'),recordFor(r,b,'b')]);
    if(name==='back'||name==='forth'){ix+=name==='back'?-1:1;return render()}
    if(name==='note'){
      box.destroy();box.show();const k=box.getStep(),v=box.div;
      return editorNote({title:chartName(r.id)+' · '+status(a.end.status)+' → '+status(b.end.status),tag:'对照回放',
      proof:`LW-01 · ${policyName(r.brain)} · 种子 ${r.seed}\n${deltaSpec(a.L.spec,b.L.spec)}\n${v.first?'首次分歧在第 '+v.first+' 步。':'操作与结算一致。'}\n第 ${k} 步，A ${box.eventName(0)}，B ${box.eventName(1)}。`,
      check:'只改动一个参数，重复相同脚本和种子，复核通关率与沉没变化。'});
    }
    box?.action(name,args);
  }
  function event(e,t,el){
    if(t==='change'){
      if(el.name==='lv'){lv=+el.value;ix=0;render()}
      if(el.name==='bot'){bot=+el.value;ix=0;render()}
      if(el.name==='kind'){kind=el.value;ix=0;render()}
      if(el.name==='jump'&&el.validity.valid&&el.value){ix=+el.value-1;render()}
    }
    if(t==='submit'&&el.id==='jump'){ix=+el.elements.jump.value-1;render()}
    box?.event(e,t,el);
  }
  return {render,event,action,resize:()=>box?.resize(),destroy:()=>box?.destroy()};
}


const names={story:'主线',daily:'每日挑战',voyage:'远航',custom:'自制',practice:'演练',sample:'脚本样例'};
const recTitle=x=>x.record.level?chartName(x.record.level):'自制海图';
export function local(params){
  const own=listLog();
  let imported=[],mode='device',ix=0,box,issue='',picked=null,kind='any',lv=-1,page=0,runs=[];
  const part=8;
  if(params.get('track')){
    try{imported=[trial(fromToken(params.get('track')))];mode='import';picked=imported[0]}
    catch(e){issue='链接读取失败。'+e.message}
  }
  function render(){
    box?.destroy();box=null;
    const all=mode==='device'?own:imported;
    runs=all.filter(x=>(lv<0||x.record.level===lv)&&(kind==='any'||kind==='won'&&x.end.status==='won'||kind==='fail'&&!['won','sailing'].includes(x.end.status)));
    const labels=[...new Set(all.map(t=>t.record.level))].sort((x,y)=>x-y).map(k=>[k,chartName(k)]);
    const batch=[['device','本机 '+own.length],['import','外部 '+imported.length]];
    main.innerHTML=title('我的航迹','本机对局与外部文件独立查看，均不计入 LW-01 脚本基准。',button('import','FileUp','导入回放')+link('../','Gamepad2','去玩一局','primary'))+
      `<input hidden type="file" id="recordsFile" accept=".json,application/json">
      <div class="filters">${tab(mode,batch,'source')}${picked?button('list','ListOrdered','返回列表'):''}</div>`+(issue?note(E(issue),'warn','TriangleAlert'):'');
    if(picked){
      const v=picked,r=v.record,b=rawRecord(v),rec=token(r);
      const lab=urlFor('lab/','track='+rec);
      box=inspector([{name:recTitle(v),f:{...v,commands:r.commands}}]);
      main.insertAdjacentHTML('beforeend',`<div class="local-focus filters"><div class="meta">${pill(mode==='device'?'本机':'导入','blue')}${E(names[r.kind])} ${r.ended?stamp(r.ended):''} · ${r.commands.length} 步</div>
       <div class="tools">${button('share','Share2','分享航迹')+button('note','ClipboardCheck','记入评审')+link(urlFor('lab/','edit='+rec),'PencilRuler','编辑海图')}</div></div>
       <div class="kpis">${kpi('海灯',b.lights+' / '+b.required,b.first?'首灯在第 '+b.first+' 步':'未拾取')+kpi('结算耐久',b.hp+' / '+v.L.hp,b.firstHarm?'第 '+b.firstHarm+' 步首次受击':'未受伤')+kpi('乘潮',b.boosts+' 次','抵挡 '+b.blocked+' 次反击')+kpi('重复落点',b.revisited+' 次','实际航程 '+b.steps+' 格')}</div>`+
       box.html()+
       `<section class="panel">${head('对局存证','规则重放与终局一致。只校验逻辑，无法验证操作者身份。')}
       ${r.assists.length?`<p>${r.assists.filter(x=>x[1]==='hint').length} 次提示 · ${r.assists.filter(x=>x[1]==='undo').length} 次撤回 · ${r.assists.filter(x=>x[1]==='forecast').length} 次预判</p>`:''}
       <div class="tools">${link(urlFor('','chart='+rec),'Play','同图再试')+link(urlFor('','replay='+rec),'Sailboat','游戏内回放')+button('public','FileJson','导出脱敏航迹')}</div></section>`+
       note('链接和脱敏导出只含规则、海图、操作与模式，移除局次标识、时间和辅助记录。'));
      box.show();return;
    }
    if(!all.length){
      main.insertAdjacentHTML('beforeend',`<section class="panel">${empty('NotebookText',mode==='device'?'还没有本机对局':'还没有导入记录','完成一局后从结算页点「复盘」，或导入游戏航海日志和实验中导出的 JSON 文件。',link('../?level=1','Sailboat','开始首关','primary')+link('#runs?kind=down','GitCompare','先看模拟回放'))}</section>`+note('日志仅保留最近 120 局。导入文件最大 2 MB、最多 500 局，每条都要能按规则重放。','','CloudOff'));return;
    }
    const count=runs.length;
    const settled=runs.filter(v=>v.end.status!=='sailing');
    const wins=settled.filter(v=>v.end.status==='won');
    const assisted=settled.filter(v=>v.record.assists.some(a=>a[1]==='hint')).length;
    const sum=(arr,fn)=>arr.reduce((n,v)=>n+fn(v),0);
    const cleared=settled.length?pct(wins.length/settled.length,1):'—';
    page=Math.min(page,Math.max(0,Math.ceil(count/part)-1));
    main.insertAdjacentHTML('beforeend',`<div class="filters"><div class="tools">${select('map',lv,[[-1,'全部关卡'],...labels],'海图')+select('result',kind,[['any','全部结果'],['won','已通关'],['fail','失败']],'终局')}</div>${button('export','Download','导出指标','',count?'':'disabled')}</div>
      <div class="kpis">${kpi('已结算',settled.length,'共 '+count+' 条记录')+kpi('结算通关率',cleared,wins.length+' 局通关')+kpi('平均回合',settled.length?dec(sum(settled,v=>v.end.turn)/settled.length,1):'—','只含已结算对局')+kpi('有提示记录',assisted,'分享链接不含此项')}</div>
      <section class="panel">${head('逐局列表','选择一行回看每一步。')}
       ${count?`<div class="records-table"><div class="record-line row-top"><span>海图</span><span>模式</span><span>结果</span><span>步数</span><span>日期</span><span></span></div>
       ${runs.slice(page*part,page*part+part).map((v,i)=>`<button class="record-line" type="button" data-a="inspect:${page*part+i}"><b>${recTitle(v)}</b><span>${names[v.record.kind]}</span>${pill(status(v.end.status),statusColor(v.end.status))}<span>${v.end.turn} 步</span><span>${v.record.ended?stamp(v.record.ended):'—'}</span>${I('ChevronRight',15)}</button>`).join('')}</div>
       <div class="pager">${ib('previous','ChevronLeft','上一页',page?'':'disabled')}${page+1} / ${Math.ceil(count/part)}${ib('more','ChevronRight','下一页',page+1<Math.ceil(count/part)?'':'disabled')}</div>`:empty('Search','没有匹配的航迹','试试清除筛选',button('reset',null,'显示全部'))}
      </section>`+note('本机与导入数据不合并。不同难度与已挑选的航局不可用于衡量总体玩家表现。'));
  }
  function action(a,args){
    if(a==='source'){mode=args[0];picked=null;kind='any';lv=-1;page=0;issue='';setFragment('local');return render()}
    if(a==='inspect'){picked=runs[+args[0]];render();return window.scrollTo(0,0)}
    if(a==='list'){picked=null;setFragment('local');return render()}
    if(a==='previous'||a==='more'){page+=a==='more'?1:-1;page=Math.max(page,0);return render()}
    if(a==='reset'){lv=-1;kind='any';return render()}
    if(a==='import')return $('#recordsFile').click();
    if(a==='export'&&runs.length){
      const cols='level result turns hp lights required first collectedAt firstHarm damage boosts blocked hits steps revisited pearls chest'.split(' ');
      return download('lantern-traces.csv',csv([cols,...runs.map(v=>{const b=rawRecord(v);return cols.map(c=>b[c])})]),'text/csv;charset=utf-8');
    }
    if(!picked)return;
    const r=picked.record;
    if(a==='public')return download('lantern-replay.json',publicPart(r));
    if(a==='share')return share(urlFor('lab/','track='+token(r)));
    if(a==='note')return editorNote({title:recTitle(picked)+' · '+status(picked.end.status),proof:`${mode==='device'?'本机':'外部'}航迹 · ${names[r.kind]} · ${r.commands.length} 步。第 ${box.getStep()} 步，${box.eventName(0)}。`,tag:'单局分析',hash:'#track='+token(r)});
    box?.action(a,args);
  }
  async function event(e,t,el){
    if(t==='change'&&el.id==='recordsFile'&&el.files[0]){
      const rev=state.revision;
      try{
        const data=JSON.parse(await readFile(el.files[0]));
        const list=Array.isArray(data)?data:[data];
        if(list.length>500||!list.length)throw Error('请选择 1 至 500 条记录');
        const valid=[];
        let first='';
        list.forEach((r,i)=>{try{valid.push(trial(r))}catch(err){first||='第 '+(i+1)+' 条，'+err.message}});
        if(!valid.length)throw Error('没有可用航迹。'+first);
        if(rev!==state.revision)return;
        imported=valid;mode='import';page=0;lv=-1;kind='any';picked=valid.length===1?valid[0]:null;setFragment('local');
        issue=first?`跳过 ${list.length-valid.length} 条无效航迹。${first}`:'';
      }catch(err){issue='未替换现有航迹。'+(err instanceof SyntaxError?'JSON 格式无效。':err.message)}
      if(rev===state.revision)render();
      return;
    }
    if(t==='change'&&el.name==='map'){lv=+el.value;page=0;return render()}
    if(t==='change'&&el.name==='result'){kind=el.value;page=0;return render()}
    box?.event(e,t,el);
  }
  return {render,action,event,resize:()=>box?.resize(),destroy:()=>box?.destroy()};
}
