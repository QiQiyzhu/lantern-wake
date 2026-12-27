import {icon as I} from '../lib/icons.js';
import {edition,compareDocks,measure} from '../lib/docks.js';
import {sourceFiles,artFiles,prepareBuild,assemble,presets,freshDraft,validateDraft,checked} from '../lib/creative.js';

const $=id=>document.getElementById(id),many=(s,node=document)=>Array.from(node.querySelectorAll(s));
const command=k=>document.querySelector('[data-cmd="'+k+'"]');
const h=t=>String(t??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const describe={chime:'合出风铃',koi:'请求合成锦鲤灯',save:'保留锦鲤灯',commit:'确认合成楼阁灯',split:'拆回两盏锦鲤灯',deliver:'交付第 2 单',undo:'撤回上一步'};
const storeKey='TideLens:creative:1';
import {reportKind,uploadLimit as maxSize,screens as profiles,fingerprint,compareFiles} from '../lib/handoff.js';
const defaults=()=>({lang:'zh',zh:freshDraft('zh'),en:freshDraft('en')});
const clone=d=>JSON.parse(JSON.stringify(d));
const deviceMap={portrait:[390,844],wide:[844,390],small:[320,568]};

const fits=(w,h,report)=>report.ok&&report.horizontal<=1&&report.vertical<=1&&report.width===w&&report.height===h;
let project=defaults(),history=[],manual=false,variant='portrait',template='',build='',bytes=0,revision=0,timer=0,debounce=0;
let ready=false,frame=null,enlarged=false,session=null,gate=null,generation=0,testing=false,openChecks=[],notifyId=null;
const otherLang=k=>k==='zh'?'en':'zh';
const fileFor=lang=>assemble(template,project[lang],project[otherLang(lang)]);
function parseDraft(raw){
  if(raw?.kind!=='TL-EDIT-1'||!['zh','en'].includes(raw.lang)||raw.zh?.lang!=='zh'||raw.en?.lang!=='en')throw Error('请选择本工坊保存的工程 JSON');
  const zh=checked(raw.zh),en=checked(raw.en);
  if(zh.scene!==en.scene)throw Error('两个语言版本的到船顺序不一致');
  return {lang:raw.lang,zh,en};
}
function current(){return project[project.lang]}
function projectJSON(){return {kind:'TL-EDIT-1',lang:project.lang,zh:checked(project.zh),en:checked(project.en)}}
function issue(){return validateDraft(current())||validateDraft(project[project.lang==='zh'?'en':'zh'])}
function plain(k,name){return `<button type="button" class="line" data-cmd="${k}">${h(name)}</button>`}
function notify(t){$('toaster').textContent=t;$('toaster').hidden=false;clearTimeout(notifyId);notifyId=setTimeout(()=>$('toaster').hidden=true,3600)}
function reading(){
  try{const s=localStorage.getItem(storeKey);if(s)project=parseDraft(JSON.parse(s))}
  catch{$('persist').textContent='仅本页保留修改'}
}
function saveLocal(){
  if(issue()){$('persist').textContent='请检查输入';return}
  try{
    localStorage.setItem(storeKey,JSON.stringify(projectJSON()));
    $('persist').textContent='已保存到本机'
  }catch{$('persist').textContent='请保存工程到本机'}
}
function remember(){
  const prev=history[history.length-1];
  if(prev&&JSON.stringify(project)===JSON.stringify(prev))return;
  history.push(clone(project));if(history.length>35)history.shift();
}
function output(name,text,type){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));
  a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),25000);
}
function fileName(){return '守塔人的委托-'+current().lang.toUpperCase()+'-'+(current().scene?'西2东1':'西3东0')}
function row(title,amount,state=''){
  return `<div class="qaItem"><span>${h(title)}</span><span class="qaState ${state}">${state?I(state==='ok'?'CircleCheck':'CircleX',16):''}<span>${h(amount)}</span></span></div>`;
}
function quality(){
  const g=gate?.revision===revision?gate:null;
  const fail=g&&g.pass===false,success=g&&g.pass===true;
  $('gate').className='pill'+(testing?' run':success?' fine':fail?' bad':'');
  $('gate').textContent=testing?'检查中':success?'检查通过':fail?'需要调整':manual?'重新检查':'待检查';
  $('size').textContent=bytes?(bytes/1e6).toFixed(2)+' MB':'—';
  $('barBytes').value=bytes;
  $('qa').innerHTML=row('文件与资源',g?.self?(g.self.pass?'已内嵌':'需检查'):'待验证',g?.self?(g.self.pass?'ok':'fail'):'')
   +row('交单与撤回',g?.rules?(g.rules.pass?'通过':'未通过'):'待验证',g?.rules?(g.rules.pass?'ok':'fail'):'')
   +row('首屏适配',g?g.layouts.filter(x=>x.pass).length+' / '+(profiles.length*2)+' 通过':'双语 · 4 种尺寸',g&&!testing?(g.layouts.length===profiles.length*2&&g.layouts.every(x=>x.pass)?'ok':'fail'):'');
  $('review').disabled=!!issue()||!template||!build||testing;
  $('review').innerHTML=I(success?'CheckCheck':'ListChecks',18)+(testing?'正在预览不同屏幕':success?'重新检查':'运行检查');
  const message=issue()||(!template?'正在准备游戏资源。':testing?'使用当前文件逐个检查首屏。':success?'仅当前版本通过。导出后可离线打开。':fail?g.reason:'修改标题或局面后，需重新检查。');
  $('gateHint').textContent=message;
  $('gateHint').classList.toggle('bad',!!fail||!!issue());
  $('proofline').hidden=command('receipt').hidden=!(g&&!testing);
  command('paircheck').hidden=!(success&&g.sha256);
  command('download').disabled=!!issue()||!template||!build||testing;
  command('save').disabled=!!issue();
  $('undo').disabled=!history.length;
}
function reflect(patch=false){
  const d=current();
  if(!patch){$('title').value=d.title;$('hint').value=d.hint}
  for(let [k,id,n] of [['title','nTitle',d.lang==='en'?28:12],['hint','nHint',d.lang==='en'?52:22]]){
    const size=Array.from(d[k]).length;$(id).textContent=size+' / '+n;$(id).classList.toggle('excess',size>n);
    $(k).setAttribute('aria-invalid',String(!d[k].trim()||size>n||/[<>\r\n]/.test(d[k])));
  }
  many('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===d.lang)));
  many('[data-preset]').forEach(b=>{b.setAttribute('aria-pressed',String(presets[b.dataset.preset][d.lang]===d.title));b.title=presets[b.dataset.preset][d.lang]});
  many('[data-scene]').forEach(b=>{
    b.setAttribute('aria-pressed',String(+b.dataset.scene===d.scene));
    b.querySelector('.fleet').innerHTML=I('Sailboat',19).repeat(2)+I('Sailboat',19).replace('class="i"',b.dataset.scene==='1'?'class="i east"':'class="i"');
  });
  $('sceneNote').textContent=d.scene?'换一艘到东渡，先合锦鲤灯与先合海螺都能在 10 步内交完余单。':'本单最快 2 步。交完余下两单最少 11 步，先合锦鲤灯则需 12 步。';
  $('issue').textContent=issue();$('issue').hidden=!issue();
  saveLocal();quality();
}
function choosePanel(id){
  $('layout').dataset.active=id;
  for(let n of many('[data-go]'))if(n.dataset.go===id)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');
  fit();
}
function fit(){
  const zone=$('canvas'),view=$('holder');
  if(!zone.clientWidth||!zone.clientHeight)return;
  const natural=zone.clientHeight>=830?[390,844]:zone.clientHeight>=725?[375,760]:zone.clientHeight>=658?[360,680]:zone.clientHeight>=585?[360,640]:[338,588];
  const largeW=Math.min(1110,zone.clientWidth),largeH=Math.min(906,zone.clientHeight);
  const [w,h]=enlarged?(largeW>largeH?[Math.max(568,largeW),Math.max(320,largeH)]:[Math.max(320,largeW),Math.max(568,largeH)]):variant==='portrait'?natural:deviceMap[variant];
  const scale=Math.min(1,zone.clientWidth/w,zone.clientHeight/h);
  view.style.width=Math.floor(w*scale)+'px';view.style.height=Math.floor(h*scale)+'px';
  view.style.borderRadius=(variant==='wide'?16:22)+'px';
  if(frame){if(+frame.width!==w)frame.width=w;if(+frame.height!==h)frame.height=h;frame.style.transform=`scale(${scale})`}
  $('dimensions').textContent=w+' × '+h;
  $('ratio').textContent=Math.round(100*scale)+'%';
  many('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(variant===b.dataset.view)));
}
function makeFrame(w,h,title){
  const el=document.createElement('iframe');el.setAttribute('sandbox','allow-scripts');
  el.setAttribute('referrerpolicy','no-referrer');el.title=title;el.width=w;el.height=h;
  return el;
}
function preview(){
  clearTimeout(debounce);debounce=0;
  if(!template||issue())return;
  build=fileFor(project.lang);bytes=new Blob([build]).size;ready=false;
  $('cover').hidden=false;$('cover').textContent='准备试玩…';
  const next=makeFrame(...deviceMap[variant],'当前短试玩');
  session=null;frame=next;
  next.srcdoc=build;
  $('holder').replaceChildren(next);
  clearTimeout(timer);timer=setTimeout(()=>{
    if(!ready&&frame===next){$('cover').textContent='预览未启动，请重新试玩。';$('cover').hidden=false}
  },8000);
  fit();quality();live();
}
function stopChecks(){
  generation++;testing=false;
  for(const x of openChecks){x.cancel()}
  openChecks=[];$('yard').replaceChildren();
}
function invalidate(){
  clearTimeout(debounce);clearTimeout(timer);
  stopChecks();manual=manual||!!gate;gate=null;++revision;
  build='';bytes=0;session=null;ready=false;
  if(frame)frame.remove();frame=null;$('cover').hidden=false;$('cover').textContent=issue()||'正在更新预览…';live();
}
function changed(text=false){
  invalidate();reflect(text);
  if(!issue()){
    if(text)debounce=setTimeout(preview,230);else preview();
  }
}
function setPartial(field,value){
  if(current()[field]===value)return;
  remember();current()[field]=value;changed(true);
}
function live(){
  let s=session?.summary;
  $('metrics').innerHTML=[['已用步数',s?.moves||0],['合成提醒',s?.alerts||0],['撤回',s?.undos||0]].map(([name,x])=>'<div><b>'+x+'</b><small>'+name+'</small></div>').join('');
  $('last').innerHTML=I(s?.delivered?'CircleCheck':'MousePointerClick',18)+'<span>'+h(!s||!session.turns.length?'亲手试一局，这里会显示你的操作。':s.delivered?'交单成功，共 '+s.moves+' 步。可打开记录复查。':s.pending?'合成可能影响第 2 单，等待你决定。':describe[session.turns[session.turns.length-1][0]]+'。'+(s.ready?'两件已齐，可以交单。':'订单尚未齐备。'))+'</span>';
}
function accepted(ev){
  const d=ev.data;
  if(!d||d.product!==edition||![0,1].includes(d.which))return;
  if(d.tag==='layout'){
    if(ev.source===frame?.contentWindow){
      ready=true;clearTimeout(timer);$('cover').hidden=true;return;
    }
    const check=openChecks.find(r=>r.el.contentWindow===ev.source);
    if(check)check.end(d);
    return;
  }
  if(ev.source!==frame?.contentWindow)return;
  if(d.tag==='exit-preview'){if(enlarged)expand(false);return}
  try{
    if(!Array.isArray(d.turns)||!['en','zh'].includes(d.language))return;
    const summary=measure(d.which,d.turns);
    if(!ready&&ev.source===frame?.contentWindow&&d.tag!=='start'){ready=true;$('cover').hidden=true;clearTimeout(timer)}
    session={which:d.which,turns:d.turns,lang:d.language,summary,origin:enlarged?'放大试玩':'内嵌预览'};
    live();
  }catch{}
}
window.addEventListener('message',accepted);

function resources(){
  const bound=maxSize,bytes=new Blob([build]).size;
  const inlined=(build.match(/url\(data:image\/webp;base64,/g)||[]).length===2;
  const standalone=!/<(?:script|link|img)\s[^>]*(?:src|href)\s*=/i.test(build)&&!/url\(\s*(?!data:image)/.test(build.split('<style>')[1].split('</style>')[0]);
  const networkBlocked=build.includes("connect-src 'none'")&&build.includes("default-src 'none'");
  return {bytes,bound,inlined,standalone,networkBlocked,pass:bytes>0&&bytes<=bound&&inlined&&standalone&&networkBlocked};
}
function rules(){
  const profiles=[
   ['先合海螺',['chime','deliver'],2],['选择保留',['koi','save','chime','deliver'],2],
   ['合成再拆回',['koi','commit','split','chime','deliver'],4],
   ['合成后撤回',['koi','commit','undo','chime','deliver'],2],
   ['先备齐再合成',['chime','koi','commit','split','deliver'],4],
   ['交单前撤回',['chime','undo','chime','deliver'],2]
  ];
  try{
    const checked=[];
    for(const scene of [0,1])for(const [name,seq,expected] of profiles){
      const summary=measure(scene,seq.map(a=>[a,0]));
      checked.push({scene,name,expected,steps:summary.moves,ok:summary.delivered&&summary.moves===expected});
    }
    const minima=compareDocks().map(r=>[r.conch.total,r.koi.total]);
    return {cases:checked,minima,pass:checked.every(x=>x.ok)&&JSON.stringify(minima)==='[[11,12],[10,10]]'};
  }catch{return {pass:false}}
}
function inspect(lang,w,h,source,gen){
  return new Promise(resolve=>{
    const el=makeFrame(w,h,'检查画面 '+lang+' '+w+' × '+h);
    let settled=false,timeout;
    const finish=data=>{
      if(settled)return;
      settled=true;clearTimeout(timeout);el.remove();
      openChecks=openChecks.filter(x=>x.el!==el);
      const result={lang,w,h,pass:!!data&&fits(w,h,data),overflowX:Math.max(0,data?.horizontal||0),overflowY:Math.max(0,data?.vertical||0)};
      if(!data)result.interrupted=true;
      else if(!result.pass)result.observed={width:data.width,height:data.height,bottom:data.bottom,ok:data.ok};
      if(gen===generation){gate.layouts.push(result);quality()}
      resolve(result);
    };
    openChecks.push({el,end:finish,cancel:()=>finish(null)});
    timeout=setTimeout(()=>finish(null),10000);el.srcdoc=source;$('yard').append(el);
    // Resolve the test viewport before the nested load can report its size.
    el.getBoundingClientRect();
  });
}
function limitMsg(g){
  if(!g.self.pass)return g.self.bytes>maxSize?'文件超过内部 2 MB 限制。':'文件内嵌检查未通过。';
  if(!g.rules.pass)return '交单或复测步数不符。';
  const d=g.layouts.find(x=>!x.pass);
  if(!d)return '所有检查均已完成。';
  const name=(d.lang==='en'?'英文 ':'中文 ')+d.w+' × '+d.h;
  if(d.interrupted)return name+' 未收到画面结果，请重试。';
  if(d.observed&&(d.observed.width!==d.w||d.observed.height!==d.h))return name+' 实际为 '+d.observed.width+' × '+d.observed.height+'。请退出设备模拟后重试。';
  return name+' 超出首屏，请缩短标题或提示。';
}
function win(){
  return gate&&gate.revision===revision&&gate.pass===true;
}
function download(){
  if(!win()||!build||testing)return;
  output(fileName()+'.html',build,'text/html;charset=utf-8');notify('已导出独立 HTML。可断网打开，点右上角切换中英文。');
}
async function inspectCurrent(alsoDownload=false){
  if(testing)return;
  if(!template||issue()){notify(issue()||'等待素材准备好后再试。');return}
  if(!build)preview();
  const gen=++generation;
  testing=true;
  gate={scope:'TL-PLAY-1 / local preview',revision,defaultLanguage:project.lang,layouts:[],pass:null,self:resources(),rules:rules()};
  quality();
  if(!alsoDownload)choosePanel('checks');
  try{
    for(const lang of [project.lang,otherLang(project.lang)]){
      const sample=lang===project.lang?build:fileFor(lang);
      for(let i=0;i<profiles.length;i+=2){
        if(gen!==generation)return;
        await Promise.all(profiles.slice(i,i+2).map(([w,h])=>inspect(lang,w,h,sample,gen)));
      }
    }
    if(gen!==generation)return;
    const g=gate;
    g.pass=g.self.pass&&g.rules.pass&&g.layouts.length===profiles.length*2&&g.layouts.every(r=>r.pass);
    g.reason=limitMsg(g);g.checkedAt=new Date().toISOString();
    try{g.sha256=await fingerprint(new TextEncoder().encode(build))}catch{g.sha256=null}
    if(gen!==generation)return;
  }catch(e){
    if(gen!==generation)return;
    gate.pass=false;gate.reason='预览中断，请重新检查。';
  }
  if(gen!==generation)return;
  testing=false;quality();
  if(gate.pass){if(alsoDownload)download();else notify('文件、规则和中英文首屏均已通过。')}
  else{choosePanel('checks');notify(gate.reason)}
}
function modal(title,body){
  const d=$('dialog');
  d.innerHTML=`<div class="dhead"><h2 id="dialogtitle">${h(title)}</h2><button type="button" class="btnicon" aria-label="关闭" data-cmd="close">${I('X',21)}</button></div><div class="dbody">${body}</div>`;
  if(!d.open)d.showModal();d.querySelector('.dbody').scrollTop=0;
}
function guide(){
  modal('从改稿到交付',`<h3>先编辑，再亲手验收</h3><p>左侧切换中英文，分别修改开场标题和提示。到船顺序由两种语言共用。中间可直接合成，右侧按规则复算每次操作。小屏可切换编辑、预览、验收。</p>
  <h3>导出哪一种文件</h3><p>保存工程会得到可继续修改的 JSON。导出试玩会生成一个包含两种语言和游戏素材的 HTML，默认打开当前语言。点击导出时，如果还没检查，会先运行检查。</p>
  <h3>检查覆盖到哪里</h3><p>文件按 2,000,000 字节的项目预算检查。用六条动作序列分别复测两组船序，再对两种语言各加载四种竖横屏尺寸，检查初始台面、导航和操作区是否溢出。交付检查只覆盖本地文件和首屏，尚未接入广告平台或完成平台审核。</p>
  <p class="fineprint">工程优先保存在本机浏览器，清除缓存可能导致丢失。每次改稿会重置预览和检查结果。试玩事件只在当前页面处理，不上传。不要在标题和提示中加入敏感信息。</p>
  <div class="dialogBtns">${plain('why','了解船序差异')}${plain('test','查看测试口径')}${plain('paircheck','核对已交付文件')}</div>`);
}
function compareCopies(){
  modal('核对交付文件',`<p>同时选中独立试玩 HTML 和对应的验收记录 JSON。即使文件改过名，也能核对两个版本是否一致。</p>
  <div class="dialogBtns"><button type="button" data-cmd="pickPair" class="primary">选择两个文件</button><input hidden type="file" id="filePair" multiple accept=".json,.html"></div>
  <div id="comparison" role="status" aria-live="polite"></div>
  <p class="fineprint">只在本地读取字节，不会打开、执行或上传试玩。用 SHA-256 比较内容，不验证记录来源或签名。</p>`);
  const input=$('filePair'),out=$('comparison');
  command('pickPair').addEventListener('click',()=>input.click());
  input.addEventListener('change',async()=>{
    if(!input.files.length)return;
    out.textContent='正在本机核对…';out.className='';
    input.disabled=true;const b=command('pickPair');b.disabled=true;
    try{
      const r=await compareFiles(input.files);
      out.className=r.ok?'match':'bad';
      out.innerHTML=`<h3>${r.ok?'文件与通过检查的版本一致':'与验收记录不一致，请重新确认版本'}</h3>
       <p>试玩文件 · ${r.bytes.toLocaleString('zh-CN')} 字节</p><code>${h(r.digest)}</code>`+(r.ok?'':`<p>验收记录 · ${r.expected.toLocaleString('zh-CN')} 字节</p><code>${h(r.stamp)}</code>`);
    }catch(e){out.className='bad';out.textContent=e.message||'读取中断，请重新选择。'}
    finally{input.value='';input.disabled=false;b.disabled=false}
  });
}
function why(){
  modal('为什么交换一艘船会有影响？',`<p>第 2 单要一盏锦鲤灯和一个风铃。眼前的任务可以两步完成。合出风铃，再交单。考虑到第 3 单还要楼阁灯，先合锦鲤灯对整班的影响取决于后续到货。</p>
  <div class="log">${compareDocks().map(r=>`<div class="trailrow"><b>${r.id?'西 2 东 1':'西 3 东 0'}</b><span>先合海螺 ${r.conch.total} 步</span><span>先合锦鲤灯 ${r.koi.total} 步</span></div>`).join('')}</div>
  <h3 style="margin-top:16px">把可见库存固定住</h3><p>把 575 个会触发提示的合成按班次、待交订单、台面物品和合成种类分组，共有 548 组。23 组有多种到船进度。其中 3 组的额外步数随进度改变。这里展示了其中一组。</p>
  <p class="fineprint">统计以规则可达局面为单位。短试玩不开放补货，路径对照则按完整游戏规则推演，均从开场台面开始计算。</p>
  <div class="dialogBtns"><a href="../play/#proof" target="_blank" rel="noopener noreferrer">逐步看四条路线</a>${plain('guide','检查范围')}</div>`);
}
function plan(){
  modal('一次只改一条标题',`<p>将“强调目标”和“提出问题”各导出一份。锁定语言、船序、提示和素材。先写下假设，例如疑问式标题是否会促使玩家主动尝试第一步。</p>
  <h3>怎么记录</h3><p>先按人随机分组，每人只分析首局。分母为打开成功且可操作的独立参与者。分别统计首次有效合成、确认合成后又拆分、成功交付。点击物品或打开确认提示都不算完成合成。</p>
  <h3>怎么判断</h3><p>可将首次有效合成率设为主指标，同看交单率、撤回和误解原因。记录打不开和中途退出的人数，先确定观察窗口和判断阈值。一次内部预览只能找出问题，样本不足时保留不确定性。</p>
  <p class="fineprint">此文件不连接投放 SDK，无真实曝光、点击、安装或转化数据。试玩规则参考 <a href="https://docs.unity.com/en-us/grow/acquire/creatives/playable/best-practices" target="_blank" rel="noreferrer">Unity 交互建议</a> 和 <a href="https://docs.unity.com/en-us/user-acquisition/creatives/specifications/playable" target="_blank" rel="noreferrer">素材规范</a>。各平台对包结构和跳转的要求不同，正式投放前需逐项适配。</p>
  <div class="dialogBtns">${plain('guide','导出与检查')}<a href="../lab/#ab" target="_blank" rel="noopener noreferrer">打开独立分流检验</a></div>`);
}
function log(){
  if(!session?.turns.length){
    modal('等待第一步',`<p>先在预览里点两盏锦鲤灯，再决定保留还是合成。这里会列出每次已经处理的操作，以及到那一步为止花掉的步数。</p><div class="dialogBtns">${plain('try','回到试玩')}</div>`);return;
  }
  const {turns,which,summary:s}=session;
  const items=turns.map(([name],idx)=>{
    const d=measure(which,turns.slice(0,idx+1));
    return `<div class="trailrow"><span>${idx+1}</span><b>${describe[name]}</b><em>累计 ${d.moves} 步</em></div>`;
  });
  modal('本次操作记录',`<p>${session.origin} · ${session.lang==='en'?'英文':'中文'} · ${which?'西渡 2 船，东渡 1 船':'西渡 3 船，东渡已空'}</p>
   <p>提醒 ${s.alerts} 次，保留 ${s.cancelled} 次，继续合成 ${s.accepted} 次。${s.pending?'还有一次尚未确认。':''}${s.delivered?'已交单。':'尚未交单。'}</p>
   <div class="log">${items.join('')}</div><p class="fineprint" style="margin-top:13px">按当前试玩的实际操作复算。提醒和取消不扣步，撤回恢复先前步数。每次重开、换船序或改稿都会重置记录。</p>
   <div class="dialogBtns">${plain('trace','下载本局记录')}${plain('try','继续试玩')}</div>`);
}
function expand(open=true){
  if(open&&(!frame||issue()||!build))return;
  if(enlarged===open)return;
  enlarged=open;
  const stage=$('preview');
  stage.classList.toggle('zoomed',open);
  document.body.classList.toggle('expanded',open);
  for(const n of many('a.skip,body>header,.mainbar,nav.compact,#control,#checks'))n.inert=open;
  if(open){stage.setAttribute('role','dialog');stage.setAttribute('aria-modal','true')}
  else{stage.removeAttribute('role');stage.removeAttribute('aria-modal')}
  fit();
  command(open?'shut':'expand').focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{if(enlarged&&e.key==='Escape'){e.preventDefault();expand(false)}});
function run(cmd){
  const dialog=$('dialog');
  switch(cmd){
    case 'guide':guide();break;
    case 'paircheck':compareCopies();break;
    case 'why':why();break;
    case 'test':plan();break;
    case 'events':log();break;
    case 'close':dialog.close();break;
    case 'try':dialog.close();choosePanel('preview');break;
    case 'expand':expand();break;
    case 'shut':expand(false);break;
    case 'retry':preview();break;
    case 'undo':if(history.length){project=history.pop();changed()}break;
    case 'defaults':remember();project[project.lang]=freshDraft(project.lang,current().scene);changed();break;
    case 'review':inspectCurrent();break;
    case 'download':if(win())download();else inspectCurrent(true);break;
    case 'receipt':if(gate&&!testing){
      output(fileName()+'-验收记录.json',JSON.stringify({kind:reportKind,draft:projectJSON(),build:gate,notice:'当前文件的本地检查。未连接广告平台，无用户指标。'},null,2),'application/json');notify('已导出本版本的检查细节。')
    }break;
    case 'trace':if(session)output(fileName()+'-本局操作.json',JSON.stringify({version:edition,...session},null,2),'application/json');break;
    case 'save':if(!issue()){output('守塔人的委托-双语工程.json',JSON.stringify(projectJSON(),null,2),'application/json');notify('工程已导出。要分享可玩文件，请选“导出试玩”。')}break;
    case 'import':$('file').click();break;
  }
}

document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const x=b.dataset;
  if(x.cmd)return run(x.cmd);
  if(x.go){choosePanel(x.go);return}
  if(x.view){variant=x.view;fit();return}
  if(x.lang){
    if(x.lang===project.lang)return;
    if(validateDraft(current())){notify('请先修正当前语言的文案。');return}
    remember();project.lang=x.lang;changed();return;
  }
  if(x.preset){
    const d=current(),newText=presets[x.preset][d.lang];if(d.title===newText)return;
    remember();d.title=newText;changed();return;
  }
  if(x.scene!=null&&+x.scene!==current().scene){
    remember();project.zh.scene=project.en.scene=+x.scene;changed();
  }
});
for(const key of ['title','hint']){
  $(key).addEventListener('input',e=>{if(!e.isComposing)setPartial(key,e.target.value)});
  $(key).addEventListener('compositionend',e=>setPartial(key,e.target.value));
}
$('file').addEventListener('change',async e=>{
  const file=e.target.files?.[0];
  if(!file)return;
  try{
    if(file.size>131072)throw Error('请选择本工坊保存的 JSON 工程');
    const next=parseDraft(JSON.parse(await file.text()));
    remember();project=next;changed();choosePanel('control');
    notify('已导入。可撤销这次修改，导出前会重新检查。');
  }catch(err){notify('导入失败。请选择完整的双语工程 JSON。')}
  finally{e.target.value=''}
});
async function source(){
  if(window.__lfEditor){
    // Optional portable edition. Same assets as the standalone build.
    return prepareBuild(window.__lfEditor.source,window.__lfEditor.images);
  }
  const load=async(name,media=false)=>{
    const resp=await fetch(new URL('../'+name,document.baseURI));
    if(!resp.ok)throw Error('素材暂不可用');
    if(!media)return [name,await resp.text()];
    const blob=await resp.blob();
    const image=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(new Blob([blob],{type:'image/webp'}));
    });
    return [name,image];
  };
  const [text,images]=await Promise.all([Promise.all(sourceFiles.map(k=>load(k))),Promise.all(artFiles.map(k=>load(k,true)))]);
  return prepareBuild(Object.fromEntries(text),Object.fromEntries(images));
}
function setup(){
  reading();many('[data-i]').forEach(el=>el.innerHTML=I(el.dataset.i,18));
  live();reflect();
  if(typeof ResizeObserver==='function'){
    const obs=new ResizeObserver(()=>fit());obs.observe($('canvas'));
  }
  window.addEventListener('resize',fit);
  source().then(data=>{template=data;preview();quality()}).catch(()=>{
    $('cover').textContent='无法准备素材。请检查网络后刷新，或打开离线完整版。';
    $('gateHint').textContent='资源准备失败，暂不能导出。';
  });
}
setup();
