
import {I,E,$,$$,main,root,toast,popup,close,button,ib,link,share,empty,pill,note,tab,head,kpi,select,title,option,fmt,dec,pp,pct,sign,interval,badge,chartName,policyName,nameOf,state,p2,maps,validNum,setFragment,LEVELS,byId,PILOTS,clamp,download,urlFor,keys,getStore,setStore,readFile} from './kit.js';
import {editorNote} from './review.js';
import {initial,compile,commandText,RULES,cell,GRID,cleanSpec,legal,run} from '../lib/sea.js';
import {token,fromToken,trial} from '../lib/records.js';
import {still,iconCanvas,surface} from '../lib/board.js';
import {queue} from './queue.js';
const brushes=[['start','起点','ship'],['port','灯塔','port'],['lights','海灯','lamp'],['rocks','礁石','rock'],['chest','宝箱','chest'],['squid','墨哨','squid'],['crab','甲蟹','crab'],['warden','海眼','warden'],['remove','橡皮',null]];
const knobs={limit:['回合',3,24],hp:['耐久',1,8],energy:['潮能',0,2],reach:['航距',1,3],power:['炮力加成',0,2],par:['三星步数',1,24]};
const brushLabel=x=>brushes.find(a=>a[0]===x)?.[1]||'空海格';
const fresh=()=>({spec:cleanSpec({start:'D1',port:'D7',lights:['D4'],rocks:[],chest:null,enemies:[],limit:9,hp:3,energy:0}),par:5});
function readMap(x){
  const spec=cleanSpec(x?.spec??x);
  const par=x?.par??spec.limit;
  if(!Number.isInteger(par)||par<1||par>spec.limit)throw Error('三星步数必须在回合上限以内。');
  return {spec,par};
}
function contents(s,tag){
  if(s.start===tag)return 'start';
  if(s.port===tag)return 'port';
  if(s.chest===tag)return 'chest';
  if(s.lights.includes(tag))return 'lights';
  if(s.rocks.includes(tag))return 'rocks';
  return s.enemies.find(q=>q[1]===tag)?.[0]||null;
}
export function stampMap(a,tag,brush,hp=3,phase=0){
  if(cell(tag)<0||!brushes.some(x=>x[0]===brush))throw Error('不支持的操作');
  const s=cleanSpec(a),hit=contents(s,tag);
  if(hit==='start'||hit==='port'){
    if(brush===hit)return s;
    if(brush==='start'||brush==='port'){[s.start,s.port]=[s.port,s.start];return cleanSpec(s)}
    throw Error('先将'+brushLabel(hit)+'放到新位置。');
  }
  if(hit==='lights'&&s.lights.length===1&&brush!=='lights')throw Error('至少保留一盏灯，请先在其他格子放灯。');
  if(hit==='lights'||hit==='rocks'){
    if(brush===hit)return s;
    s[hit]=s[hit].filter(t=>t!==tag);
  }else if(hit==='chest')s.chest=null;
  else s.enemies=s.enemies.filter(q=>q[1]!==tag);
  if(brush==='lights'||brush==='rocks')s[brush].push(tag);
  else if(brush==='start'||brush==='port'||brush==='chest')s[brush]=tag;
  else if(brush!=='remove')s.enemies.push([brush,tag,hp,phase]);
  return cleanSpec(s);
}
const storeKey=keys.draft;
const asRecord=(item,commands=[])=>({rules:RULES,level:0,kind:'custom',...item,commands});
const pillStatus=k=>k==='solved'?pill('已找到','green'):k==='budget'?pill('达到上限','orange'):pill('无解','red');
function proofCard(ans,name,item){
  const r=ans.route,safe=ans.status==='solved';
  const linkReady=safe?link(urlFor('','replay='+token(asRecord(item,r))),'CirclePlay','查看回放','text'):'';
  return `<div class="proof-row"><div class="between"><b>${name}</b>${pillStatus(ans.status)}</div>
    <span class="sub">${safe?r.length+' 步 · 余 '+ans.rem+' 耐久 · ':''}展开 ${fmt(ans.visited)} 个状态</span>
    ${safe?`<div class="ribbon">${r.map(q=>`<span>${commandText(q)}</span>`).join('')}</div>${linkReady}`:`<span>${ans.status==='budget'?'尚不能判定，请减少守卫或缩小关卡。':'在给定回合内找不到符合条件的路径。'}</span>`}
  </div>`;
}
function benchTable(data){
  return `<div class="scroller"><table><thead><tr><th>策略</th><th>通关率</th><th>超时</th><th>沉没</th><th>被困</th></tr></thead>
   <tbody>${data.map(x=>`<tr><td>${policyName(x.k)}</td><td><b>${pct(x.n/x.total,1)}</b></td><td>${x.timeout}</td><td>${x.sinks}</td><td>${x.stuck}</td></tr>`).join('')}</tbody></table></div>`;
}
export function editor(params){
  let sample=validNum(params.get('lv'),1,12,0),flag='',draft=null;
  try{draft=readMap(getStore(storeKey))}catch{}
  let map=sample?readMap(byId(sample)):draft??readMap(byId(3));
  if(params.get('edit')){
    try{map=readMap(fromToken(params.get('edit')));sample=0}
    catch{flag='无法读取共享海图，已保留原有草稿。'}
  }
  let brush='lights',hp=2,phase=0,selected=null,layer='edit',lit=false,checks=null,abort=null,layout=null;
  let previous=[],future=[],saved=!!(draft&&JSON.stringify(draft)===JSON.stringify(map)),lastId=null;
  function serialize(){return token(asRecord(map))}
  function editLink(){return urlFor('lab/','edit='+serialize())}
  function testLink(){return urlFor('','chart='+serialize())}
  function store(){
    saved=setStore(storeKey,map);
    if(!saved)toast('本机存储不可用，请导出 JSON 留存');
    setFragment('editor');sample=0;
    const stateLabel=$('#saveState');if(stateLabel)stateLabel.textContent=saved?'草稿已存在本机':'本机未保存';
  }
  function stop(){
    abort?.();abort=null;
  }
  function change(other,undoable=true){
    const a=readMap(other);
    if(JSON.stringify(map)===JSON.stringify(a)){paint();return}
    if(undoable){previous.push(map);previous=previous.slice(-80);future=[]}
    stop();checks=null;map=a;store();flag='';render();
  }
  function drawTools(){
    $('#brushes').innerHTML=brushes.map(([k,label,img])=>`<button data-a="paint:${k}" aria-pressed="${brush===k}" aria-label="${label}">${img?`<canvas data-ico="${img}" width="110" height="110"></canvas>`:I('Eraser',28)}<span>${label}</span></button>`).join('');
    for(const el of $$('[data-ico]'))iconCanvas(el,el.dataset.ico);
    $('#foePower').innerHTML=['squid','warden','crab'].includes(brush)?`<div class="split2"><label>守卫耐久${select('foehp',hp,Array.from({length:9},(_,i)=>[i+1,i+1]),'守卫耐久')}</label><label>起始相位${select('phase',phase,Array.from({length:6},(_,i)=>[i,i]),'守卫起始相位')}</label></div><p class="mini">选好数值，再点海格放置。墨哨从右方按顺时针旋转，甲蟹奇数相位先打外圈。</p>`:
      `<p class="mini">${brush==='remove'?'点一个海格移除物件。移动起点与灯塔请使用各自画笔。':'选画笔，再点海格。新物件会替换旧物件。起点、灯塔和宝箱只有一个。'}</p>`;
  }
  function paint(){
    const canvas=$('#mapEdit');if(!canvas)return;
    const L=compile(map.spec);let s=initial(L);
    const a=checks?.check[1]?.route?.length?checks.check[1].route:checks?.check[0]?.route;
    const path=layer==='path'&&a?run(L,a).states.map(q=>q.at):[];
    still(canvas,L,s,{edit:true,labels:true,highlight:selected,path});
    layout=surface(canvas).layout;
    const {u,points}=layout;
    for(const b of $$('#hitGrid button')){
      const g=points[+b.dataset.num];
      Object.assign(b.style,{width:1.72*u+'px',height:1.99*u+'px',top:g.y+'px',left:g.x+'px'});
    }
    const tag=GRID[selected]?.tag,enemy=map.spec.enemies.find(e=>e[1]===tag);
    $('#cellDetails').innerHTML=tag?`<b>${tag}</b> ${brushLabel(contents(map.spec,tag))} ${enemy?' · 耐久 '+enemy[2]+'，相位 '+enemy[3]:''}`:'红纹标记开局反击区';
  }
  function results(){
    const wantPlay=!!legal(compile(map.spec),initial(compile(map.spec))).length;
    $('#validation').innerHTML=abort?`<div class="between"><div class="tagline">${I('Hourglass',18)}正在搜索可行路径并运行 384 局脚本</div>${button('stop','Square','取消')}</div>`:
     !checks?`<div class="between"><div>${head('验证这张海图','验证最短路线和无伤路线，再用三种脚本各试 128 次。')}</div>${button('validate','CircleCheck','运行验证','primary')}</div>${!wantPlay?note('起点已被封锁，请挪开相邻的守卫或礁石。','bad','CircleAlert'):''}`:
     `<div class="between">${head('验证结果','搜索每次最多展开 320,000 个状态。') }<div class="tools">${button('note','ClipboardCheck','记入评审')+button('validate','RotateCw','重新验证')}</div></div>
       ${checks.check[1].status==='solved'?
         checks.check[1].route.length<=map.par?note('已找到符合三星条件的路径，最短无伤路线为 '+checks.check[1].route.length+' 步。','good','CircleCheck'):
          note('无伤至少 '+checks.check[1].route.length+' 步，超过三星目标 '+map.par+' 步。 '+button('setpar',null,'采用最低可行步数','text'),'warn','TriangleAlert'):
         note(checks.check[1].status==='budget'?'已达到搜索上限，无法据此断定无解。':'当前无法无伤通关，请降低威胁或调整布局。','warn','TriangleAlert')}
       <div class="split2 proofs">${proofCard(checks.check[0],'任意通关',map)+proofCard(checks.check[1],'无伤通关',map)}</div>
       <div class="between">${head('模拟试玩','固定种子 813000–813127。每种脚本 128 局，合计 384 局。') }${checks.check.some(q=>q.status==='solved')?button('route','Route',layer==='path'?'隐藏解法':'在图中看解法'):''}</div>${benchTable(checks.bench)}`;
    const test=$('#mapTest');if(test)test.innerHTML=wantPlay?link(testLink(),'Gamepad2','试玩','primary','target="_blank" rel="noopener"'):button('noop','Gamepad2','试玩','primary','disabled');
  }
  function render(){
    const s=map.spec;
    main.innerHTML=title('海图编辑','修改布局，验证可达性，再把海图交给别人试玩。',button('export','Download','导出')+button('share','Share2','分享')+'<div id="mapTest"></div>')+
      `<div class="filters"><div class="tools">${select('template',sample,[['','载入模板'],['empty','空白海图'],['draft','已保存草稿'],...maps(false)],'载入模板')+button('import','FileUp','导入 JSON')}<input id="mapFile" type="file" accept=".json,application/json" hidden></div><div class="tools">${ib('undo','Undo2','撤回',previous.length?'':'disabled')+ib('redo','Redo2','重做',future.length?'':'disabled')+button('save','Save','保存草稿')}</div></div>`+
      (flag?note(E(flag),'warn','CircleAlert'):'')+
      `<div class="editing"><section class="panel map-editor">
       <div class="between"><h2>布局</h2><div class="meta" id="saveState">${saved?'已在本机保存':'修改后自动保存至本机'}</div></div>
       <div class="ocean-board edit-canvas"><canvas id="mapEdit" aria-hidden="true"></canvas><div id="hitGrid" role="group" aria-label="编辑海图">${GRID.map(q=>`<button data-a="cell:${q.id}" data-num="${q.id}" title="${q.tag} · ${brushLabel(contents(s,q.tag))}" aria-label="${q.tag} ${brushLabel(contents(s,q.tag))}"></button>`).join('')}</div></div>
       <div class="between chart-counts"><div id="cellDetails"></div><div class="meta">灯 ${s.lights.length}/5　礁石 ${s.rocks.length}/12　守卫 ${s.enemies.length}/5</div></div>
       <p class="mini">按住 Shift 点击可查看海格，不放置物件。右键或橡皮可擦除。Ctrl + Z 撤回，Ctrl + Shift + Z 重做。</p>
      </section><section class="panel palette">${head('画笔','选择一种物件')}
      <div id="brushes"></div><div id="foePower"></div>
      <h3>基础参数</h3><div class="map-params">${Object.entries(knobs).map(([k,[name,min,max]])=>`<label>${name}<input type="number" name="${k}" class="map-input" value="${k==='par'?map.par:s[k]}" aria-label="${name}" min="${min}" max="${k==='par'?s.limit:max}" required></label>`).join('')}</div>
      </section></div>
      <section id="validation" class="panel"></section>`+
      note('分享包含海图和规则，不含本机航迹和个人信息。自制海图不改变主线进度。建议先验证再分享。');
    drawTools();paint();results();
  }


  function place(i,tool=brush,peek=false){
    selected=i;layer='edit';
    if(peek){paint();return}
    try{
      const spec=stampMap(map.spec,GRID[i].tag,tool,hp,phase);
      change({...map,spec});
    }catch(e){paint();toast(e.message)}
  }
  function validate(){
    stop();const snap=structuredClone(map);
    abort=queue('inspectMap',snap.spec,ans=>{
      abort=null;checks=ans;results();if(innerWidth<841)$('#validation').scrollIntoView({block:'start'});
    },()=>{},e=>{abort=null;toast(e);results()});
    results();
  }
  function action(a,[v],el){
    if(a==='paint'){
      brush=v;hp=v==='warden'?5:v==='crab'?3:2;phase=0;drawTools();return;
    }
    if(a==='cell')return place(+v);
    if(a==='undo'&&previous.length){future.push(map);return change(previous.pop(),false)}
    if(a==='redo'&&future.length){previous.push(map);return change(future.pop(),false)}
    if(a==='save'){store();if(saved)toast('已保存海图草稿');return}
    if(a==='import')return $('#mapFile').click();
    if(a==='export')return download('Lantern-Wake-chart.json',asRecord(map));
    if(a==='share'){
      popup('分享这张海图',note(checks?.check?.some(q=>q.status==='solved')?'已找到通关路径。':'未确认这张图可以通关。可先运行验证。',checks?.check?.some(q=>q.status==='solved')?'good':'warn')+
        `<div class="v-stack"><label>试玩链接<input readonly id="playURL" value="${E(testLink())}"></label><label>可编辑副本<input readonly id="editURL" value="${E(editLink())}"></label></div>
        <div class="tools end">${button('edit-copy','Pencil','复制编辑链接')+button('play-copy','Gamepad2','复制试玩链接','primary')}</div>`);return;
    }
    if(a==='edit-copy'||a==='play-copy'){
      const url=a==='play-copy'?testLink():editLink();
      close();return share(url);
    }
    if(a==='stop'){stop();return results()}
    if(a==='validate')return validate();
    if(a==='setpar'&&checks){const value=checks.check[1].route.length;change({...map,par:value});validate();return}
    if(a==='route'){
      layer=layer==='path'?'edit':'path';paint();results();$('.map-editor').scrollIntoView({block:'center'});return;
    }
    if(a==='note'&&checks){
      const [s,safe]=checks.check,desc=q=>q.status==='solved'?q.route.length+' 步':q.status==='impossible'?'无解':'达到上限';
      editorNote({title:'自制海图可达性与难度',proof:`最短通关 ${desc(s)}，最短无伤 ${desc(safe)}，三星上限 ${map.par} 步。\n${checks.bench.map(q=>policyName(q.k)+'脚本 '+q.n+' / 128 局通关').join('，')}。`,tag:'海图设计',hash:'#edit='+serialize(),check:'邀请未看过解法的试玩者尝试，记录首次错误、失败原因与理解成本。'});
    }
  }
  async function event(e,t,el){
    if(t==='keydown'&&['z','y'].includes(e.key.toLowerCase())&&(e.ctrlKey||e.metaKey)&&!el.matches('input,select,textarea')&&!root.open){
      e.preventDefault();return action(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo',[]);
    }
    if(t!=='change')return;
    if(el.name==='foehp'){hp=+el.value;return}
    if(el.name==='phase'){phase=+el.value;return}
    if(el.name==='template'){
      selected=null;layer='edit';
      try{
        if(el.value==='empty')change(fresh());
        else if(el.value==='draft'){
          const d=getStore(storeKey);if(!d)throw Error('本机还没有保存海图。');change(readMap(d));
        }else if(byId(+el.value))change(readMap(byId(+el.value)));
      }catch(e){toast(e.message)}
      if(el.isConnected)el.value='';return;
    }
    if(el.classList.contains('map-input')){
      const k=el.name,q=+el.value;
      if(!el.reportValidity()){el.value=k==='par'?map.par:map.spec[k];return}
      const spec={...map.spec};if(k!=='par')spec[k]=q;
      change({spec,par:k==='par'?q:Math.min(map.par,spec.limit)});return;
    }
    if(el.id==='mapFile'&&el.files[0]){
      const rev=state.revision;
      try{
        const a=JSON.parse(await readFile(el.files[0],20000));
        if(a.rules&&a.rules!==RULES)throw Error('海图版本不匹配');
        const next=readMap(a);if(rev!==state.revision)return;
        change(next);toast('已载入海图');
      }catch(e){if(rev===state.revision)toast(e instanceof SyntaxError?'JSON 格式无效':e.message,4400)}
      el.value='';
    }
  }
  function alternate(e){
    const b=e.target.closest('[data-num]');if(!b||(!e.shiftKey&&e.type!=='contextmenu'))return;
    e.preventDefault();e.stopPropagation();place(+b.dataset.num,'remove',e.type==='click');
  }
  main.addEventListener('contextmenu',alternate);main.addEventListener('click',alternate,true);
  return {render,action,event,resize:paint,destroy(){stop();main.removeEventListener('contextmenu',alternate);main.removeEventListener('click',alternate,true)}};
}

