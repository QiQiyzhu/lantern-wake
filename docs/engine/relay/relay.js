import {stats} from './bridge.js';
const $=id=>document.getElementById(id);
const el=(tag,text='',cl='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cl;return e};
const set=(id,s)=>$(id).textContent=s,fmt=n=>n.toLocaleString('en-US');
const parts=['空','灯纸','方灯','锦鲤灯','楼阁灯','扇贝','海螺','风铃','星盘'];
const precision=['顺序计算','调整布局','跳过零值','单精度','8 位权重'];
const labels=['改分','改判','复核','漏报','误报'];
const perf=['逐个输出 · FP64','转置权重 · FP64','转置并跳零 · FP64','转置并跳零 · FP32'];
const target={core:'通用',lanes:'SIMD',host:'原生 C++'};
let store,job,measureId=0,busy=false,mark=null,cases={},choice='harm',cursor=0,good=false,lastHidden=false,slow=null;
const prob=n=>(n/10000).toFixed(4);
function board(id,r){
  let n=2;
  $(id).replaceChildren(...r.board.map(x=>{
    const hit=x===r.x && n-- > 0,b=el('span','','slot'+(hit?' hit':''));
    b.setAttribute('role','img');b.setAttribute('aria-label',parts[x]+(hit?'，准备合成':''));
    if(x){const art=el('i');art.style.setProperty('--x',((x-1)%3)*50+'%');art.style.setProperty('--y',Math.floor((x-1)/3)*50+'%');b.append(art)}
    return b;
  }));
}
function quality(scores){
  const leaf=(a,i)=>{
    const e=el('div','','stat');e.append(el('strong',a[0]));
    a.slice(1).forEach((value,j)=>{const b=el('span');if(i)b.append(el('small',labels[j]));b.append(typeof value==='number'?fmt(value):value);e.append(b)});
    return e;
  };
  const rows=scores.map((v,j)=>[precision[j],v.changed,v.decisionFlips,v.routed,v.fn,v.fp]);
  $('quality').replaceChildren(...[['实现','分数改变','最终改判','搜索复核','漏报','误报'],...rows].map(leaf));
}
function display(t){
  mark=t;
  const summary=t.times.map(stats),med=summary.map(a=>a.median);
  set('origin',t.source==='local'?'本机实测 · '+target[t.mode]:'实测存档 · '+target[t.mode]);
  set('context',t.source==='local'?'当前浏览器':t.mode==='host'?'Windows x64 · 原生':'Windows x64 · Node 24');
  set('factor',med[2]&&med[0]?(med[0]/med[2]).toFixed(2)+'×':'—');
  set('detail',!med[2]||!med[0]?'当前时钟精度不足，无法计算倍率。':'相同精度下，整轮中位耗时从 '+med[0].toFixed(2)+' 变为 '+med[2].toFixed(2)+' 毫秒。');
  $('rows').replaceChildren(...summary.map((v,i)=>{
    const b=el('div','','time'),wrap=el('div'),bar=el('div','','rail'),fill=el('i');
    fill.style.width=100*v.median/Math.max(...med,0.001)+'%';bar.append(fill);
    wrap.append(el('strong',perf[i]),bar);b.append(wrap,el('span',v.median.toFixed(2)),el('span',v.p95.toFixed(2)));return b;
  }));
  set('n',fmt(t.batch)+' 局 / 次调用　·　各 '+t.times[0].length+' 轮');$('raw').disabled=false;
  $('return').hidden=t.source!=='local';
}
function archive(){
  const mode=$('speed').value,host=mode==='host';
  if(host)$('batch').value='19618';
  $('batch').disabled=host||busy;
  $('start').disabled=host||(!good&&!busy);
  const batch=+$('batch').value;
  if(store)display({source:'saved',mode,batch,times:[0,1,2,3].map(i=>store.measurements[mode+'-'+batch].flatMap(rep=>rep[i]))});
  if(good)set('live',host?'原生库记录取自 Windows x64。选择 WebAssembly 后可在本机重新计时。':'将在后台线程逐项验算，随后各计时 21 轮。请保持此页在前台。');
}
function unlock(){
  busy=false;clearTimeout(slow);
  $('speed').disabled=false;$('batch').disabled=$('speed').value==='host';
  $('progress').hidden=true;$('start').disabled=!good||$('speed').value==='host';
  $('return').disabled=false;set('start','开始本机实测');
}
function sample(){
  const list=cases[choice];if(!list?.length)return;
  const v=list[cursor];set('idx',(cursor+1)+' / '+list.length);
  set('route','航线 0'+(v.id+1));set('item','样本 '+String(v.i+1).padStart(5,'0'));
  board('board',v);set('pair',parts[v.x]+' × 2 → '+parts[v.x+1]);
  set('explain',(v.extra?'先合会多花 '+v.extra+' 步。':'先合仍能用最少步数通关。')+
    (v.prior!==v.final?(v.y===v.final?'量化后纠正了原来的误判。':'量化后把原来判断正确的局面判错了。'):v.w!==v.wr?'预警判断变了。搜索复核让最终结果保持正确。':'复核路径变了。这次没有改变最终结果。'));
  $('open').href='../learner/?sample='+(v.i+1);
  if(good && location.hash!=='#inspect-'+(v.i+1))history.replaceState(null,'','#inspect-'+(v.i+1));
  const mx=Math.max(800,Math.ceil((Math.max(v.ref,v.s)+30)/100)*100);
  const draw=(name,score,g,flag)=>{
    const x=el('div'),t=el('div','','lane-title'),r=el('div','','lane-rail'),a=el('i'),b=el('em');
    t.append(el('b',name+' '+prob(score)),el('span',(g?'经复核':'未复核')+' · '+(flag?'提示':'放行')+(flag===v.y?' ✓':' ×')));
    a.style.left=(200/mx)+'%';a.style.width=(59600/mx)+'%';b.style.left=(100*score/mx)+'%';r.append(a,b);x.append(t,r);return x;
  };
  $('points').replaceChildren(draw('原始',v.ref,v.gr,v.prior),draw('量化',v.s,v.g,v.final));
  set('boundary','可见区间 0 至 '+prob(mx)+'。绿色带含两端，阈值附近的局面由搜索给出最终答案。');
}
function filter(key){
  choice=key;cursor=0;
  for(const b of document.querySelectorAll('[data-group]'))b.setAttribute('aria-pressed',String(b.dataset.group===choice));
  sample();
}
function initCases(msg){
  if(!store||JSON.stringify(msg.checks)!==JSON.stringify(store.checks.scores))throw Error('validation');
  cases={harm:msg.changed.filter(a=>a.final!==a.y),help:msg.changed.filter(a=>a.final===a.y),safe:msg.picks.filter(a=>a.final===a.prior)};
  if(cases.harm.length!==48||cases.help.length!==23||!cases.safe.length)throw Error('counts');
  if(!good){
    board('showcase',msg.picks[0]);$('pending').hidden=true;$('walk').hidden=false;
    const previous=Number(location.hash.match(/^#inspect-(\d{1,5})$/)?.[1])-1;
    const key=Object.keys(cases).find(k=>cases[k].some(v=>v.i===previous));
    filter(key||'harm');
    if(key){cursor=cases[key].findIndex(v=>v.i===previous);sample();$('inspect').scrollIntoView()}
    for(const b of document.querySelectorAll('.scrub button'))b.disabled=false;
  }
  good=true;
  set('verified','已核算 5 种实现 · '+fmt(store.checks.rows)+' 局');
}
function fail(initial){
  job?.terminate();job=null;unlock();
  if(initial){
    set('verified','仅展示已保存记录');set('pending','本机无法载入 WebAssembly。可下载测试样本和复现说明。');$('pending').hidden=false;
    set('live','本地验算未完成，计时未启动。保留存档。');
  }else set('live','本次未完成，未覆盖结果。可切到通用模式重试。');
}
function engine(){
  job=new Worker('worker.js',{type:'module'});
  job.onerror=()=>fail(!good);
  job.onmessage=e=>{
    const m=e.data;if(m.seq!==measureId)return;
    try{
      if(m.op==='failure')return fail(!good);
      if(m.op==='ready'||m.op==='checked'){
        initCases(m);
        if(m.op==='ready'){
          $('speed').value=m.name;archive();unlock();
        }else set('live','逐项比对完成。正在预热并交错运行四种实现。');
      }
      if(m.op==='progress'){$('progress').value=m.done;if(m.done%16===0)set('live','正在计时　'+Math.max(0,m.done/4-2)+' / 21 轮')}
      if(m.op==='result'){
        unlock();
        if(lastHidden){set('live','此页在计时期间进入后台，本次数据已舍弃。请在前台重测。');return}
        display({source:'local',mode:m.mode,...m.res});set('live','本机计时完成。可导出每一轮的数据，或用另一种调用方式重测。');
      }
    }catch{fail(!good)}
  };
}
function start(){
  if(busy){
    job?.terminate();job=null;measureId++;unlock();set('live','已停止。保留上一次完整结果。');return;
  }
  if(!good||$('speed').value==='host')return;
  busy=true;lastHidden=document.hidden;set('start','停止本次计时');set('live','先验证模型输出…');
  $('progress').value=0;$('progress').hidden=false;
  $('speed').disabled=true;$('batch').disabled=true;$('return').disabled=true;
  try{
    if(!job)engine();
    job.postMessage({op:'measure',seq:++measureId,mode:$('speed').value,batch:+$('batch').value});
    slow=setTimeout(()=>fail(false),120000);
  }catch{fail(false)}
}
async function boot(){
  for(const b of document.querySelectorAll('.scrub button'))b.disabled=true;
  $('speed').disabled=true;$('batch').disabled=true;
  const r=await fetch('timings.json',{credentials:'omit'});
  if(!r.ok)throw Error('data');
  store=await r.json();
  quality(store.checks.scores);archive();
  const c=store.checks.scores[4].examples[0];
  if(c.i!==73||c.ref!==554||c.s!==628)throw Error('sample');
  board('showcase',{board:[1,1,2,2,3,5,5],x:1});
  $('start').onclick=start;$('speed').onchange=archive;$('batch').onchange=archive;$('return').onclick=archive;
  $('raw').onclick=()=>{
    if(!mark)return;
    const json=JSON.stringify({schema:1,unit:'ms / 19618 cases',environment:mark.source==='local'?'browser':store.host,order:perf,...mark},null,2);
    const u=URL.createObjectURL(new Blob([json],{type:'application/json'})),a=el('a');a.href=u;a.download='Lantern-Timings.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);
  };
  for(const b of document.querySelectorAll('[data-group]'))b.onclick=()=>filter(b.dataset.group);
  const step=d=>{const l=cases[choice].length;cursor=(cursor+d+l)%l;sample()};
  $('back').onclick=()=>step(-1);$('next').onclick=()=>step(1);
  document.addEventListener('visibilitychange',()=>{if(busy&&document.hidden)lastHidden=true});
  engine();job.postMessage({op:'init',seq:++measureId,mode:'auto'});slow=setTimeout(()=>fail(true),60000);
}
boot().catch(()=>{fail(true);if(!store)set('live','载入失败，请刷新或下载源码离线复现。')});
