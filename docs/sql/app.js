import {TASKS, POSITION, MAX_ROWS, MAX_LENGTH} from '../lib/query.js';
import {icon} from '../lib/icons.js';
import {esc,fmt,levelName,pilotName,outcomeName,color,csvFile,replay,plot,preview,guide,dictionary} from './view.js';

const el=id=>document.getElementById(id);
const $sql=el('sql'), keys=Object.keys(TASKS), modal=el('modal');
const drafts=new Map(), modes=new Map();
const items=Object.entries(TASKS);
let id='', task, own=false, current='', worker, assets, op='load', timeout, blink,
    pending='', output=null, view=[], page=0, sort=-1, asc=true, version='', filterLevel=0;
const perPage=8;

function notify(text){
  clearTimeout(blink);
  el('toast').textContent=text;
  blink=setTimeout(()=>el('toast').textContent='',3600);
}
function save(name,bytes,type='text/plain;charset=utf-8') {
 const url=URL.createObjectURL(new Blob([bytes],{type}));
 const a=document.createElement('a');
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function show(title,html){
 el('dialogTitle').textContent=title;
 el('detail').innerHTML=html;
 if(!modal.open)modal.showModal();
 el('detail').scrollTop=0;
}
function renderCode(){
 el('numbers').textContent=$sql.value.split('\n').map((_,i)=>i+1).join('\n');
 el('colored').innerHTML=color($sql.value);
 syncScroll();
}
function syncScroll(){
 el('numbers').style.transform=`translateY(${-$sql.scrollTop}px)`;
 el('colored').style.transform=`translate(${-$sql.scrollLeft}px,${-$sql.scrollTop}px)`;
}
function setSql(text){
 $sql.value=text;$sql.scrollLeft=$sql.scrollTop=0;renderCode();
}
function nav(){
 const groups=[...new Set(items.map(([,r])=>r.group))];
 el('questions').innerHTML=groups.map(name=>`<div><h3>${name}</h3>${items.filter(([,r])=>r.group===name).map(([k,r])=>
   `<a href="#${k}" ${id===k?'aria-current="page"':''}>${icon(r.icon,17)}${r.name}${id===k?icon('ChevronRight',14):''}</a>`).join('')}</div>`).join('');
 el('pick').innerHTML=groups.map(name=>`<optgroup label="${name}">${items.filter(([,r])=>r.group===name).map(([k,r])=>`<option value="${k}">${r.name}</option>`).join('')}</optgroup>`).join('');
 el('pick').value=id;
}
function prompt(){
 el('crumb').textContent=`${task.group}   /   0${keys.indexOf(id)+1}  ·  06`;
 el('heading').textContent=task.title;
 document.title=task.name+' · SQL 工作台 · 潮镜';
 el('note').textContent=task.note;
 el('mode').innerHTML=icon(own?'Eye':'Code2',16)+(own?'查看示例':'自己写 SQL');
 el('practice').hidden=!own;
 el('hint').textContent=task.hint;
 el('expected').textContent=task.fields.split(' ').join('  ·  ');
 el('filename').textContent=(own?'my-':'')+id+'.sql';
 el('reset').innerHTML=icon('RotateCcw',14)+(own?'清空':'还原示例');
}
function empty(message='在左侧更改 SQL，再运行一次即可更新结果。',sym='ChartColumn'){
 return `<div class="empty">${icon(sym,27)}<span>${esc(message)}</span></div>`;
}
function wipe(message){
 output=null;current='';view=[];sort=-1;page=0;
 el('find').value='';el('results').hidden=true;el('audit').textContent='';
 el('insight').innerHTML=empty(message);
}
function sampleKey(){return id+(own?'*':'');}
function route(){
 const hash=location.hash.slice(1);
 if(hash==='sql'&&id)return;
 const [key,level]=hash.split('/');
 const priorFilter=filterLevel;
 const selected=keys.includes(key)?key:'levels';
 filterLevel=selected==='losses'&&['11','12'].includes(level)?Number(level):0;
 if(selected===id&&output&&$sql.value===current&&id==='losses'&&!own&&current===task.sql){
   resetFilter();return;
 }
 if(id&&(!priorFilter||$sql.value!==task.sql))drafts.set(sampleKey(),$sql.value);
 id=selected;task=TASKS[id];own=!!modes.get(id);
 if(filterLevel)own=false;
 nav();prompt();
 const text=filterLevel?task.sql:(drafts.get(sampleKey())??(own?'':task.sql));
 setSql(text);
 wipe(own?'根据提示写一条查询。保留需要核对的列名，运行后会自动核对。':'正在读取脚本记录…');
 if(op==='query'||op==='file')return restart(!own);
 if(op==='ready' && text===task.sql&&!own)run();
 else if(op==='ready'&&text)wipe('保留了这一题的草稿。按运行查询查看结果。');
 else if(op==='error')unavailable('引擎未加载，可以点击重试。');
}
function changeMode(){
 drafts.set(sampleKey(),$sql.value);
 own=!own;modes.set(id,own);
 if(filterLevel){filterLevel=0;history.replaceState(null,'','#losses');}
 prompt();setSql(drafts.get(sampleKey())??(own?'':task.sql));
 wipe(own?'按题目写一条查询。两组结果都相符时会显示核对通过。':'点击运行查询，查看结果。');
 if(op==='query'||op==='file')restart();
 else if(!own&&op==='ready'&&$sql.value===task.sql)run();
 if(own)$sql.focus();
}

function state(next){
 op=next;
 const busy=next==='query'||next==='file';
 el('saveDB').disabled=next!=='ready';
 el('run').disabled=next==='load';
 el('run').innerHTML=busy?icon('X',16)+'停止':next==='error'?icon('RotateCcw',16)+'重试':icon('Play',16)+'运行查询';
 el('ready').className=next;
 el('ready').lastElementChild.textContent={ready:'SQLite '+version,query:'正在本机核对',load:'载入引擎',error:'暂不可用',file:'正在导出'}[next];
}
async function resources(){
 const name='paired';
 const [data,wasm] = await Promise.all([
   fetch(new URL('../data/'+name+'.json',import.meta.url)),
   fetch(new URL('../data/sqlite.wasm',import.meta.url))
 ]);
 if(!data.ok||!wasm.ok)throw new Error('未能读取数据或引擎，请刷新后重试。');
 return {rows:await data.json(),wasm:await wasm.arrayBuffer()};
}
let generation=0;
function unavailable(reason){
 clearTimeout(timeout);
 worker?.terminate();worker=null;
 ++generation;state('error');
 wipe();
 el('insight').innerHTML=empty('载入失败。'+reason+' 也可以下载复算包离线核对。','CircleAlert');
}
async function restart(auto=true,reason=''){
 const n=++generation;
 clearTimeout(timeout);worker?.terminate();worker=null;
 state('load');
 if(reason)wipe(reason);
 timeout=setTimeout(()=>unavailable('等待超过 40 秒。'),40000);
 try{
   assets??=await resources();
   if(n!==generation)return;
   worker=new Worker(new URL('./execute.js',import.meta.url),{type:'module'});
   worker.onerror=e=>{if(n===generation)unavailable(e.message||'请检查浏览器是否允许 Worker 和 WebAssembly。');};
   worker.onmessage=({data:msg})=>{
     if(n!==generation)return;
     clearTimeout(timeout);
     if(msg.type==='unavailable')return unavailable(msg.error);
     if(msg.type==='ready'){
       version=msg.version;
       state('ready');
       if(auto&&!own&&$sql.value===task.sql)run();
       else if(!reason&&!own)wipe('草稿已保留，点运行查看结果。');
       return;
     }
     state('ready');
     if(msg.type==='file')return save('Lantern-Wake.sqlite',msg.bytes,'application/vnd.sqlite3');
     if(pending!==$sql.value){wipe('编辑器在执行期间有修改，请重新运行最新语句。');return;}
     if(msg.type==='error'){
       wipe();
       el('insight').innerHTML=`<div class="problem">${icon('CircleAlert',22)}<h3>查询未完成</h3><code>${esc(msg.error)}</code><p>检查字段名、分组条件和括号。也可以打开数据字典查看。</p><button class="outline" data-action="dict">数据字典</button></div>`;
       el('insight').setAttribute('role','alert');return;
     }
     if(msg.type==='rows')display(msg);
   };
   worker.postMessage({type:'init',...assets});
 }catch(e){if(n===generation){assets=null;unavailable(e.message);}}
}
function run(){
 if(op==='error')return restart();
 if(op==='load')return;
 if(op==='query'||op==='file')return restart(false,'已停止，编辑框内容保留。');
 if(!$sql.value.trim()){$sql.focus();return notify('请先填入查询，或切到示例。');}
 if($sql.value.length>MAX_LENGTH)return notify('当前查询超过 8,000 个字符。');
 pending=$sql.value;
 wipe('正在计算…');el('insight').removeAttribute('role');
 state('query');
 timeout=setTimeout(()=>restart(false,'查询超过 8 秒，已停止。缩小范围后重试。'),8000);
 worker.postMessage({type:'query',id,query:pending});
}

function paint(r,k){
 const value=r[k];
 if(value===null)return '<em>NULL</em>';
 const col=output.columns[k].toLowerCase();
 if(typeof value!=='number')return esc(value);
 if(col==='level' && Number.isInteger(value)&&levelName(value))
   return `<span class="dim">${String(value).padStart(2,'0')}</span> ${esc(levelName(value))}`;
 if(col==='policy' && pilotName(value))return `<span class="dim">${value}</span> ${esc(pilotName(value))}`;
 if(col.endsWith('_reason')&&outcomeName(value))return `${value} · ${outcomeName(value)}`;
 if(col==='delta_pp' && output.checked)return `<b class="${value>0?'pos':value<0?'neg':''}">${value>0?'+':''}${value.toFixed(2)}</b>`;
 if(col==='lost' && value>0 && id==='levels' && output.checked) {
   const l=r[output.cols.indexOf('level')];
   if(l===11||l===12)return `<button class="negative" data-loss="${l}" title="查看第 ${l} 关的转败样本">${value} ${icon('ChevronRight',12)}</button>`;
 }
 return esc(String(value));
}
function pageTable(){
 const count=view.length, pages=Math.max(1,Math.ceil(count/perPage));
 page=Math.min(pages-1,Math.max(0,page));
 const start=page*perPage,rows=view.slice(start,start+perPage);
 const {columns,cols}=output;
 const pos=['level','policy','seed'].map(n=>cols.indexOf(n)),canPlay=pos.every(i=>i>=0);
 compactRows(rows,canPlay,pos);
 const arrow=i=>icon(i!==sort?'ArrowUpDown':asc?'ChevronUp':'ChevronDown',12);
 el('tablewrap').innerHTML=`<table>
 <thead><tr>${columns.map((c,i)=>{
   const label=Object.hasOwn(POSITION,cols[i])?POSITION[cols[i]]:'';
   const aria=i===sort?` aria-sort="${asc?'ascending':'descending'}"`:'';
   return `<th scope="col"${aria}><button data-col="${i}" title="按 ${esc(c)} 排序"><span>${label||esc(c)||'未命名'}${label?`<small>${esc(c)}</small>`:''}</span>${arrow(i)}</button></th>`;
 }).join('')}${canPlay?'<th scope="col">对照回放</th>':''}</tr></thead>
 <tbody>${rows.map(r=>`<tr>${r.map((_,k)=>`<td>${paint(r,k)}</td>`).join('')}${canPlay?'<td>'+replay(...pos.map(i=>r[i]))+'</td>':''}</tr>`).join('')}</tbody></table>${rows.length?'':'<p class="noRows">没有符合条件的行</p>'}`;
 el('range').textContent=count?`第 ${start+1}–${start+rows.length} 行，共 ${count} 行`:'共 0 行';
 el('page').textContent=`${page+1} / ${pages}`;
 el('prev').disabled=page<=0;el('next').disabled=page>=pages-1;
 el('csv').disabled=!count;
}
function filterRows(){
 if(!output)return;
 const q=el('find').value.trim().toLowerCase();
 const level=output.cols.indexOf('level');
 view=output.values.filter(r=>{
   if(filterLevel&&r[level]!==filterLevel)return false;
   if(!q)return true;
   return r.some((v,i)=>{
     const k=output.cols[i];
     const label=typeof v==='number'?(k==='level'?levelName(v):k==='policy'?pilotName(v):k.endsWith('_reason')?outcomeName(v):''):'';
     return (String(v)+' '+label).toLowerCase().includes(q);
   });
 });
 if(sort>=0)view.sort((a,b)=>{
  const x=a[sort],y=b[sort];
  const diff=x===y?0:x==null?-1:y==null?1:
    typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'zh-CN',{numeric:true});
  return asc?diff:-diff;
 });
 page=0;pageTable();
}
function resetFilter(){
 if(!output)return;
 const metrics=el('metrics');
 const count=output.values.length;
 if(id==='losses'&&output.checked){
   const rows=output.values.map(r=>Object.fromEntries(task.fields.split(' ').map(k=>[k,r[output.cols.indexOf(k)]])));
   const cases=filterLevel?rows.filter(r=>r.level===filterLevel):rows;
   el('insight').innerHTML=plot(id,cases,filterLevel);
   if(filterLevel&&matchMedia('(max-width:850px)').matches)requestAnimationFrame(()=>el('insight').scrollIntoView({block:'start'}));
 }
 metrics.innerHTML=`${count}${output.truncated?'+':''} 行 · ${output.elapsed.toFixed(1)} ms`+
   (filterLevel?`<a href="#losses" aria-label="取消第 ${filterLevel} 关筛选">第 ${filterLevel} 关 ${icon('X',12)}</a>`:'');
 el('find').value='';
 filterRows();
}
function display({result,elapsed,full,slice}){
 current=pending;
 const good=full===''&&slice==='';
 const cols=result.columns.map(c=>c.toLowerCase());
 output={...result,elapsed,checked:good,cols};
 if(id!=='losses'||!good||current!==task.sql)filterLevel=0;
 const audit=el('audit');
 const limited=result.truncated?'仅预览前 '+result.values.length+' 行，请先缩小结果范围。':'';
 audit.className=good?'pass':'custom';
 audit.innerHTML=icon(good?'CircleCheck':'CircleHelp',15)+
   (good?`<strong>${own?'练习通过':current===task.sql?'示例已核对':'核对通过'}</strong> <span>全量与前 64 个种子子集均相符</span>`:
    `<span>${esc(limited)}${own?'练习待核对':'自由查询'} · ${esc(full||'全量一致，子集有差异。'+slice)}</span>`);
 el('results').hidden=false;
 // Use only columns validated against the numerical oracle in a labelled plot.
 const asObjects=()=>result.values.map(r=>Object.fromEntries(task.fields.split(' ').map(k=>[k,r[cols.indexOf(k)]])));
 el('insight').innerHTML=good?plot(id,asObjects()):preview(result);
 resetFilter();
}
function dirty(){
 renderCode();
 if(output&&current!==$sql.value){
   wipe('SQL 已修改，请重新运行以更新解读与结果。');
   if(filterLevel){filterLevel=0;history.replaceState(null,'','#losses');}
 }
}

async function action(key){
 switch(key){
   case 'db':
     if(op!=='ready')return;
     state('file');timeout=setTimeout(()=>restart(false,'导出超时，请重试。'),8000);
     worker.postMessage({type:'file'});break;
   case 'csv':
     if(output&&output.checked!==undefined&&view.length)save(id+(filterLevel?'-'+filterLevel:'')+'.csv',csvFile(output.columns,view),'text/csv;charset=utf-8');
     break;
   case 'save':save(el('filename').textContent,$sql.value,'text/plain;charset=utf-8');break;
   case 'prev':page--;pageTable();break;
   case 'next':page++;pageTable();break;
   case 'mode':changeMode();break;
   case 'run':run();break;
   case 'reset':
     if(op==='query'||op==='file')restart(!own);
     if(filterLevel){filterLevel=0;history.replaceState(null,'','#losses');}
     setSql(own?'':task.sql);
     wipe(own?'已清空，试写自己的查询。':'准备运行示例…');
     if(!own&&op==='ready')run();else $sql.focus();break;
   case 'dict':show('数据字典',dictionary(id==='payout'?'attempt':id==='unlock'?'book_steps':'outcomes'));break;
   case 'help':show('使用方法与实验边界',guide);break;
   case 'close':modal.close();break;
   case 'license':{
     try{
       const res=await fetch(new URL('./LICENSE.txt',import.meta.url));
       if(!res.ok)throw new Error();
       show('sql.js 1.17.0',`<p>本机使用 SQLite 的 WebAssembly 版本。<a href="https://github.com/sql-js/sql.js" target="_blank" rel="noreferrer">项目源码</a></p><pre>${esc(await res.text())}</pre>`);
     }catch{notify('许可文件未载入，请检查本地副本。');}
     break;
   }
 }
}
function init(){
 document.querySelectorAll('[data-i]').forEach(s=>s.outerHTML=icon(s.dataset.i,17));
 document.addEventListener('click',e=>{
  const hit=e.target.closest('button,a');
  if(!hit)return;
  const d=hit.dataset;
  if(hit.classList.contains('skip')){e.preventDefault();$sql.focus();return;}
  if(d.action)return action(d.action);
  if(d.loss){
    location.hash='losses/'+d.loss;
  }
  if(d.col!=null){
    const left=el('tablewrap').scrollLeft;
    asc=sort===+d.col?!asc:true;sort=+d.col;filterRows();
    el('tablewrap').scrollLeft=left;
    el(matchMedia('(max-width:590px)').matches&&output.checked?'compactList':'tablewrap').querySelector(`[data-col="${sort}"]`)?.focus({preventScroll:true});
  }
  if(d.insert){
    modal.close();$sql.focus();
    if($sql.value.length+d.insert.length>MAX_LENGTH)return notify('SQL 已达到字符上限。');
    $sql.setRangeText(d.insert,$sql.selectionStart,$sql.selectionEnd,'end');dirty();
  }
 });
 $sql.addEventListener('input',dirty);
 $sql.addEventListener('scroll',syncScroll);
 $sql.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();if(op==='ready')run();}
 });
 el('pick').addEventListener('change',e=>location.hash=e.target.value);
 el('find').addEventListener('input',filterRows);
 window.addEventListener('hashchange',route);
 route();restart();
}
init();

function compactRows(rows,canPlay,pos) {
 const node=el('compactList');
 const {columns,cols}=output;
 const builtIn=output.checked&&columns.length===task.fields.split(' ').length;
 node.hidden=!builtIn;
 el('tablewrap').classList.toggle('switchable',builtIn);
 if(!builtIn){node.innerHTML='';return;}
 const idx=cols.indexOf(task.fields.split(' ')[0]);
 const excluded=new Set(canPlay?pos:[idx]);
 const rest=cols.map((_,j)=>j).filter(j=>!excluded.has(j));
 const label=j=>POSITION[cols[j]]||columns[j];
 const cards=rows.map(r=>{
   const main=canPlay?`<span>${paint(r,pos[0])} · ${pilotName(r[pos[1]])}</span><small>${r[pos[2]]}</small>${replay(...pos.map(i=>r[i]))}`
     :`<span>${id==='seeds'?'净增胜场 ':''}${paint(r,idx)}</span>`;
   return `<article class="slim"><div>${main}</div><dl style="--n:${rest.length}">${rest.map(j=>`<div><dt>${esc(label(j))}</dt><dd>${paint(r,j)}</dd></div>`).join('')}</dl></article>`;
 }).join('');
 const select=`<div class="mob-sort"><select id="sortBy" aria-label="排序列"><option value="-1">SQL 原序</option>${columns.map((c,i)=>`<option value="${i}" ${sort===i?'selected':''}>按${esc(label(i))}排序</option>`).join('')}</select>
   <button data-col="${sort}" ${sort<0?'disabled':''}>${asc?'升序':'降序'}${icon(asc?'ChevronUp':'ChevronDown',14)}</button></div>`;
 node.innerHTML=select+(cards||'<p class="noRows">没有符合条件的行</p>');
 el('sortBy').addEventListener('change',e=>{sort=+e.target.value;asc=true;filterRows();el('sortBy').focus({preventScroll:true});});
}
