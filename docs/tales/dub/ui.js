import {icon} from '../../lib/icons.js';
import {FPS,FRAMES,DURATION,pad,clock,timecode,here,signed,numbers,issue,subtitles,drawPair,trial,readGrid,segment,comparisons} from './review.js';
const get=id=>document.getElementById(id), qsa=s=>[...document.querySelectorAll(s)];
const params=new URLSearchParams(location.search);
const lang=params.get('lang')==='en', t=(zh,en)=>lang?en:zh;
const version=params.get('example');
const formats={
 screen:[t('看成片','Film'),'MonitorPlay'],listen:[t('盲听','Listen'),'AudioLines'],
 words:[t('错词','Words'),'Speech'],frames:[t('对帧','Frames'),'ScanLine'],edit:[t('字幕','Edit'),'PencilLine']
};
const names={dry:t('干声','Dry'),sum:t('直叠','Direct'),fixed:t('固定','Fixed'),ride:t('逐句','Adaptive')};
function txt(id,s){get(id).textContent=s}
function html(id,s){get(id).innerHTML=s}
function label(id,title){get(id).setAttribute('aria-label',title);get(id).title=title}
function flag(id,b){get(id).hidden=!b}
function chips(id,items,act,choice){
 const parent=get(id);
 parent.innerHTML=Object.entries(items).map(([key,s])=>'<button type="button" data-value="'+key+'">'+s+'</button>').join('');
 parent.onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled)act(b.dataset.value)};
 mark(id,choice);
}
function mark(id,choice){for(const b of get(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===choice))}
function options(id,items,choice){
 get(id).replaceChildren(...Object.entries(items).map(([k,v])=>new Option(v,k)));
 get(id).value=choice;
}
const table=(heads,rows)=>'<table><thead><tr>'+heads.map(s=>'<th scope="col">'+s+'</th>').join('')+
 '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
async function fetchData(path){
 const r=await fetch(path);
 if(!r.ok)throw Error(path);
 return path.endsWith('.json')?r.json():r.text();
}
function save(name,s,type='application/json'){
 const url=URL.createObjectURL(new Blob([s],{type:type+';charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function fail(e){
 flag('error',true);console.error(e);
 txt('error',t('数据未能完整加载。请刷新重试，也可以从页尾下载成片和原始数据。','Unable to load all data. Reload or use the file links below.'));
}
const film=get('film'),player=get('player');
let mix,rows,asr,chapter='',loadedFrame=false,loadingFrame=false;
if(lang){
 document.documentElement.lang='en';document.title='Dubbing room · Lantern Wake';
 for(const el of qsa('[data-en]'))el.textContent=el.dataset.en;
 get('old').href='../#en';txt('lang','中文');
}
get('lang').onclick=()=>{
 const u=new URL(location.href);
 if(lang)u.searchParams.delete('lang');else u.searchParams.set('lang','en');
 location.assign(u);
};
label('lang',t('切换到英语，临时编辑会清除','Switch to Chinese and discard temporary edits'));
label('chapters',t('译制工作台','Dubbing room'));
html('chapters',Object.entries(formats).map(([key,[title,i]])=>'<button data-page="'+key+'">'+icon(i,19)+title+'</button>').join(''));
const choosePage=()=>{
 const f=location.hash.slice(1);
 return Object.hasOwn(formats,f)?f:({blink:'frames',crop:'frames',drift:'frames',boat:'words',listen:'listen'})[version]||'screen';
};
function show(target,scroll=true){
 if(!Object.hasOwn(formats,target))target='screen';
 flag('error',false);
 if(chapter!==target){film.pause();stopSample();chapter=target}
 for(const id of Object.keys(formats))flag(id,id===target);
 for(const b of get('chapters').children)b.setAttribute('aria-current',b.dataset.page===target?'page':'false');
 if(target==='screen')requestAnimationFrame(()=>{paintWave();paintLine()});
 if(target==='frames'&&!loadingFrame&&!loadedFrame)loadFrames().catch(fail);
 if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
function go(target){
 if(!Object.hasOwn(formats,target))return;
 const url=new URL(location.href);url.hash=target;url.searchParams.delete('example');
 history.pushState({},'',url);show(target);
}
for(const b of qsa('[data-go]')){
 const id=b.dataset.go;
 b.innerHTML=(id==='listen'?icon('AudioLines',19):'')+({listen:t('盲听这句','Compare this line'),words:t('检查模型听到了什么','Inspect the transcripts'),frames:t('逐帧检查画面','Check the frames'),edit:t('调整字幕时间','Edit the captions'),screen:t('回到原版成片','Back to the film')})[id]+icon('ChevronRight',16);
 b.onclick=()=>{if(id==='listen'){get('lineSelect').value=String(line);newPair()}go(id)};
}
for(const b of get('chapters').children)b.onclick=()=>go(b.dataset.page);
window.addEventListener('popstate',()=>show(choosePage()));
// Film and synchronized stems
let mode='dub',cc='en',line=0,stopAt=null,showing=-2,reelFrame=0;
function paintWave(){
 if(!mix||chapter!=='screen')return;
 const c=get('wave'),box=c.getBoundingClientRect(),d=Math.min(3,window.devicePixelRatio||1);
 if(!box.width)return;
 const w=c.width=Math.round(box.width*d),h=c.height=Math.round(box.height*d),ctx=c.getContext('2d');
 for(const row of rows){
  ctx.fillStyle=row.id%2?'#acdec908':'#acdec914';ctx.fillRect(w*row.start/FRAMES,0,w*(row.end-row.start)/FRAMES,h);
 }
 for(let i=0;i<FRAMES;i++){
  const x=w*i/FRAMES;
  const main=(mix.levels.voice[i]+70)/70,back=(mix.levels.bed[i]+(mode==='dub'?mix.levels.duck[i]:0)+70)/70;
  if(mode==='dub'){
   ctx.fillStyle='#83e6cb';ctx.fillRect(x,h*.60,w/FRAMES+.25,-Math.max(0,main)*h*.64);
  }
  ctx.fillStyle='#f6cc86';ctx.fillRect(x,h*.62,w/FRAMES+.25,Math.max(0,back)*h*.49);
 }
}
function paintLine(){
 if(!rows)return;
 const frame=Math.max(0,Math.min(FRAMES-1,Math.floor((film.currentTime||0)*FPS+.0001)));
 reelFrame=frame;get('seek').value=frame;txt('at',timecode(frame));
 get('seek').setAttribute('aria-valuetext',timecode(frame));get('needle').style.left=100*frame/FRAMES+'%';
 const i=here(rows,frame);
 if(i>=0)line=i;
 else if(frame<rows[0].start)line=0;
 else if(frame>=rows.at(-1).end)line=rows.length-1;
 else line=rows.findIndex(c=>c.start>frame);
 if(i===showing&&get('subtitle').dataset.line===String(line))return;
 showing=i;get('subtitle').dataset.line=line;
 txt('cueNumber',(i<0?t('选句 ','Line '):t('旁白 ','Cue '))+pad(line+1)+' / 10');
 get('subtitle').classList.toggle('gap',i<0||cc==='off');
 get('subtitle').lang=cc==='off'?document.documentElement.lang:cc;
 txt('subtitle',cc==='off'?t('字幕已关闭','Captions off'):rows[line][cc]);
 get('prev').disabled=!line;get('next').disabled=line===9;
 for(const b of get('ticks').children)b.setAttribute('aria-pressed',String(+b.dataset.at===line));
}
function sync(){paintLine();if(stopAt!==null&&film.currentTime>=stopAt){stopAt=null;film.pause()}}
async function roll(){
 stopSample();flag('go',false);film.controls=true;
 try{await film.play()}catch(e){if(e.name!=='AbortError')flag('go',true)}
}
let ticket=0,animation=0;
function playCue(i,play=true){
 if(i<0||i>=rows.length)return;
 const row=rows[i];film.pause();stopAt=play?row.end/FPS:null;
 film.currentTime=(row.start+.01)/FPS;
 paintLine();if(play)roll();
}
function selectMovie(choice){
 if(choice===mode)return;
 const id=++ticket,current=film.currentTime||reelFrame/FPS;
 const resume=!film.paused;
 film.pause();mode=choice;mark('filmMode',mode);stopAt=null;
 film.poster=mode==='zh'?'../chest.webp':'../chest-en.webp';
 film.onloadedmetadata=()=>{if(id!==ticket)return;film.currentTime=Math.min(current,DURATION-.04);if(resume&&chapter==='screen')roll()};
 film.src={zh:'../chest.mp4',en:'../chest-en.mp4',dub:'voyage-en.mp4'}[mode];film.load();
 paintWave();paintLine();
}
function initMovie(){
 label('seek',t('按帧定位','Seek by frame'));label('film',t('灯潮航线游戏复盘','Lantern Wake gameplay replay'));
 html('go',icon('Play',27,true));label('go',t('播放短片','Play film'));
 get('go').onclick=()=>{stopAt=null;roll()};
 film.onplay=()=>{if(chapter!=='screen'){film.pause();return}stopSample();flag('go',false);film.controls=true};
 film.onended=()=>{flag('go',true);film.controls=false;stopAt=null};
 film.ontimeupdate=sync;film.onseeked=sync;film.onseeking=paintLine;
 film.onpause=()=>{if(film.paused&&film.controls&&!film.ended)stopAt=null};
 film.addEventListener('play',()=>{cancelAnimationFrame(animation);const tick=()=>{if(!film.paused){sync();animation=requestAnimationFrame(tick)}};tick()});
 get('seek').oninput=e=>{stopAt=null;film.currentTime=(+e.target.value+.01)/FPS;paintLine()};
 chips('filmMode',{dub:t('英文配音','Dub'),zh:t('中文原片','Chinese'),en:t('英文无旁白','No voice')},selectMovie,mode);
 chips('cc',{en:'EN',zh:'中',off:t('关','Off')},v=>{cc=v;mark('cc',v);showing=-2;paintLine()},cc);
 html('ticks',rows.map((c,j)=>'<button data-at="'+j+'" style="left:'+100*c.start/FRAMES+'%;width:'+100*(c.end-c.start)/FRAMES+'%">'+pad(j+1)+'</button>').join(''));
 for(const b of get('ticks').children){b.title=rows[b.dataset.at][t('zh','en')];b.onclick=()=>playCue(+b.dataset.at)}
 html('prev',icon('SkipBack',16));html('next',icon('SkipForward',16));
 label('prev',t('上一句','Previous line'));label('next',t('下一句','Next line'));
 get('prev').onclick=()=>playCue(line-1);get('next').onclick=()=>playCue(line+1);
 html('current',icon('Repeat',16)+t('重听这句','Replay line'));get('current').onclick=()=>playCue(line);
 html('editCue',t('校对字幕','Edit line'));get('editCue').onclick=()=>{edit(line);go('edit')};
 html('dlFilm',icon('Download',17)+t('下载成片','Download MP4'));
 window.addEventListener('resize',paintWave);
 if('ResizeObserver' in window)new ResizeObserver(paintWave).observe(get('wave'));
}
// Blind listening: no automatic vote, no storage and no analytics.
let pair,heard=[false,false],decision='',result=null,selected=-1,lastToken=0,segmentEnd=0,sampleLine=0;
function stopSample(){
 lastToken++;selected=-1;player.pause();player.oncanplay=null;player.onloadedmetadata=null;
 player.onended=null;player.ontimeupdate=null;player.onerror=null;
 if(pair)renderButtons();
}
function renderButtons(){
 for(const [j,b] of [...get('choices').children].entries()){
  b.innerHTML=icon(j===selected?'Pause':'Play',18,true)+'<b>'+('AB'[j])+'</b><span>'+
   (result?names[pair[j]]:selected===j?t('暂停','Pause'):heard[j]?t('重播','Again'):t('试听','Play'))+'</span>';
  b.setAttribute('aria-pressed',String(j===selected));
 }
 const done=heard.every(Boolean);
 for(const b of get('votes').children)b.disabled=!done||!!result;
 get('reveal').disabled=!done||!decision||!!result;get('concern').disabled=!!result;
 txt('listenState',result?t('结果已揭晓，可以再次试听。','Mixes revealed. Replay either version.'):
  (!done?t('两条都听完，再选择。','Finish both clips before choosing.')+' '+heard.filter(Boolean).length+' / 2':
   t('可以重听，也可以选择听不出差别。','Replay a clip or select no preference.')));
}
async function hear(j){
 const was=selected===j;stopSample();if(was)return;
 film.pause();selected=j;renderButtons();
 const id=lastToken,[a,b]=segment(rows[sampleLine]);segmentEnd=b;
 const broken=()=>{if(lastToken===id){stopSample();txt('listenState',t('播放失败，请重试。','Unable to play. Please retry.'))}};
 const finish=()=>{if(id!==lastToken||player.currentTime<segmentEnd-.035)return;heard[j]=true;stopSample()};
 player.onerror=broken;
 // Setting currentTime before playback records a default start position even while loading.
 player.src=pair[j]+'.m4a';player.load();player.currentTime=a;
 player.onloadedmetadata=()=>{if(id===lastToken&&player.currentTime<a-.1)player.currentTime=a};
 player.ontimeupdate=finish;player.onended=finish;
 try{
  await player.play();if(id!==lastToken)return;
  const tick=()=>{if(id!==lastToken)return;if(player.currentTime>=segmentEnd)finish();else requestAnimationFrame(tick)};
  requestAnimationFrame(tick);
 }catch(e){broken()}
}
function newPair(){
 stopSample();heard=[false,false];result=null;decision='';mark('votes','');
 const coin=crypto.getRandomValues(new Uint8Array(1))[0]&1;
 pair=drawPair(get('variant').value,coin);sampleLine=+get('lineSelect').value;
 txt('sampleText',rows[sampleLine].en);get('concern').value='none';
 txt('mixTitle',t('先听，后看数字','Listen before looking'));
 html('mixReadout','<p>'+t('先听旁白，再把注意力移到背景。说话开始或结束时，海浪和鼓点有没有忽然消失？','First listen to the narration. Then follow the waves and drums. Do they disappear suddenly when the voice comes in?')+'</p><p>'+
  t('两段都从同一帧开始。整片都以 −20 LUFS 为目标，四倍过采样估算的峰值都低于 −1 dBFS。单句响度会有差异。','Both clips start on the same frame. Each 34-second program targets −20 LUFS with estimated 4× oversampled peaks below −1 dBFS. Individual lines may vary.')+'</p>');
 flag('mixData',false);flag('voteSave',false);renderButtons();
}
function revealPair(){
 if(result||!decision||!heard.every(Boolean))return;
 stopSample();result=trial(pair,sampleLine+1,decision,get('concern').value,heard);
 result.release=mix.delivery.sha256;
 result.tracks=pair.map(k=>mix.stems[k].sha256);
 txt('mixTitle',t('这一句的前后景音量差','Voice over background'));
 const c=rows[sampleLine];
 html('mixReadout',table([t('方案','Mix'),t('这句','This line'),t('全片','Full track'),t('响度','LUFS')],
  pair.map((v,i)=>['AB'[i]+' · '+names[v],signed(+c[v].toFixed(2))+' dB',signed(+mix.stems[v].wholeDb.toFixed(2))+' dB',mix.stems[v].lufs.toFixed(2)])));
 html('mixData','<p>'+t('在有人声的 20 毫秒小段里，分别计算旁白和背景的均方根音量。这里只比较编码前两条分轨的差值。差值越大，旁白相对越响。','Compare pre-encode stem RMS during active 20 ms voice windows. A larger margin means a louder voice relative to the background.')+'</p><p>'+
  (pair.includes('fixed')?t('固定与逐句两版在全片说话时段的背景总能量相同。固定版有两句低于 +6 dB，逐句版没有。这个阈值是本片的混音选择。','Fixed and adaptive match the total background energy during speech. Two fixed lines fall below our +6 dB threshold. No adaptive line does.'):
  t('直叠版把预处理后的旁白和配乐音效直接相加，十句都低于 +6 dB。逐句版依据每一句的能量调低配乐。','The direct mix sums the prepared stems. All ten lines fall below +6 dB. The adaptive mix attenuates the background per line.'))+'</p>');
 flag('mixData',true);flag('voteSave',true);renderButtons();
}
function initListen(){
 options('lineSelect',Object.fromEntries(rows.map((c,j)=>[j,pad(j+1)+'  ·  '+clock(c.start).slice(3,8)])),0);
 options('concern',{none:t('没有明显问题','Nothing stood out'),voice:t('字词听不清','Lost words'),music:t('配乐太弱','Background too quiet'),pump:t('音量突变','Pumping'),pace:t('语速或断句','Pacing'),other:t('其他','Other')},'none');
 get('lineSelect').onchange=get('variant').onchange=newPair;
 html('choices','<button></button><button></button>');
 [...get('choices').children].forEach((b,i)=>b.onclick=()=>hear(i));
 chips('votes',{A:'A',B:'B',tie:t('没有偏好','Tie'),uncertain:t('听不出','Unsure')},key=>{decision=key;mark('votes',key);renderButtons()},'');
 get('reveal').onclick=revealPair;
 html('again',icon('RotateCw',15)+t('重新随机','Reshuffle'));
 get('again').onclick=get('forget').onclick=newPair;
 html('localTrial',icon('FileDown',16)+t('保存本次记录','Save my result'));
 get('localTrial').onclick=()=>{if(result)save('listen.json',JSON.stringify(result,null,2))};
 newPair();
}
const playback={release:t('原版','Original'),mono48:t('低码率','48 kbps'),phone:t('窄带','Bandpass'),room:t('回声','Echo'),slower:t('慢放','0.95×')};
let model='tiny.en',condition='release',mixName='ride';
function readEdits(){
 mark('models',model);
 const ids=asr.mixes;
 html('matrix',table([t('条件','Path'),...ids.map(k=>names[k])],asr.conditions.map(k=>[playback[k],...ids.map(m=>{
  const n=asr.rows.find(r=>r.model===model&&r.condition===k&&r.mix===m).errors;
  return '<button data-test="'+k+'" data-mix="'+m+'" style="--heat:'+Math.min(.54,.05+n*.012)+'" aria-label="'+playback[k]+' '+names[m]+' '+n+'">'+n+'</button>';
 })])));
 for(const b of get('matrix').querySelectorAll('button')){
  b.onclick=()=>{condition=b.dataset.test;mixName=b.dataset.mix;transcribe()};
 }
 transcribe();
}
function transcribe(){
 for(const b of get('matrix').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.test===condition&&b.dataset.mix===mixName));
 const row=asr.rows.find(r=>r.model===model&&r.condition===condition&&r.mix===mixName);
 txt('condition',model+' / '+playback[condition]+' / '+names[mixName]);
 txt('asrTitle',row.errors+' / '+row.words+'   ·   '+row.wer.toFixed(1)+'% WER');
 const diff=row.edits.map(([op,pos,from,to])=>{
  const el=document.createElement('span');el.textContent=(from||'∅')+' → '+(to||'∅');el.title=op+' @ '+pos;return el;
 });
 get('edits').replaceChildren(...diff);
 if(!diff.length)txt('edits',t('本次识别和标准文稿的词序列一致。','Exact reference words in this run.'));
 txt('transcript',row.transcript);
}
function initWords(){
 const list=comparisons(asr);
 chips('models',Object.fromEntries(asr.models.map(k=>[k,k])),k=>{model=k;readEdits()},model);
 txt('reference',asr.reference);
 html('werSummary',list.map(([key,n,wer])=>'<div class="rr"><span>'+names[key]+' · '+n+'</span><div class="bar"><i style="width:'+100*wer/Math.max(...list.map(v=>v[2]))+'%"></i></div><small>'+wer.toFixed(1)+'%</small></div>').join(''));
 txt('conclusion',t('逐句版在原片的 base.en 上少错一个词，在 tiny.en 上多错两个。十次合计，固定版 48 次编辑，逐句版 51 次。这里按句调整音量让人声更均衡，没有得到更低的总词错率。','Adaptive removes one error on base.en and adds two on tiny.en for the original path. Across ten runs, fixed needs 48 edits and adaptive 51. The steadier voice margin does not yield a lower pooled WER.'));
 readEdits();
}
// Frame inspector. Hash the evidence files before attaching scores to the playback UI.
let frameInfo,regInfo,temporal,spatial,kind='series',effect='release',center=167,offset=0,frameToken=0;
const faults={series:t('持续偏移','Sustained'),flash:t('单帧跳变','One bad frame'),crop:t('轻微裁切','Small crop'),register:t('画幅校准','Registration')};
const methods={whole:t('整张图','Full'),play:t('游戏区','Play area'),context:t('连续七帧','7 frames'),fallback:t('分歧回退','Fallback'),raw:t('原始估计','Original'),corrected:t('校准后','Aligned')};
const conditions={release:t('原图','Original'),reduced:t('降采样','Reduced'),contrast:t('低对比','Contrast'),crop:t('左上裁切','Crop left'),reverse:t('右下裁切','Crop right'),border:t('黑边','Borders'),drift:t('中途变幅','Mid-cut')};
async function verifiedGrid(text,info,name){
 if(crypto.subtle){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  const hash=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  if(hash!==info.csvSha256)throw Error('Evidence mismatch');
 }
 return readGrid(text,name);
}
function ready(video){
 return new Promise((resolve,reject)=>{
  let timer=0;
  const finish=()=>{clearTimeout(timer);video.removeEventListener('loadeddata',on);video.removeEventListener('error',bad)};
  const on=()=>{finish();resolve()};
  const bad=()=>{finish();reject(Error('Frame load'))};
  if(video.readyState>=2)return on();
  timer=setTimeout(bad,30000);
  video.addEventListener('loadeddata',on);video.addEventListener('error',bad);
 });
}
function toFrame(video,n){
 return new Promise((resolve,reject)=>{
  const sec=(n+.40)/FPS;
  if(!video.seeking&&Math.abs(video.currentTime-sec)<.0001&&video.readyState>=2)return resolve();
  let timer=0;
  const finish=()=>{clearTimeout(timer);video.removeEventListener('seeked',on);video.removeEventListener('error',bad)};
  const on=()=>{finish();resolve()};
  const bad=()=>{finish();reject(Error('Video seek'))};
  timer=setTimeout(bad,14000);
  video.addEventListener('seeked',on);video.addEventListener('error',bad);
  video.currentTime=sec;
 });
}
const scratch=document.createElement('canvas');scratch.width=720;scratch.height=1280;
function paintFrame(id,video,fx,n){
 const c=get(id).getContext('2d'),stage=scratch.getContext('2d');
 stage.fillStyle='#101010';stage.fillRect(0,0,720,1280);
 if(fx==='crop'||fx==='drift'&&n>=250)stage.drawImage(video,6,4,714,1276,0,0,720,1280);
 else if(fx==='reverse')stage.drawImage(video,0,0,716,1274,0,0,720,1280);
 else if(fx==='border')stage.drawImage(video,5,8,710,1264);
 else if(fx==='reduced'){
  const small=document.createElement('canvas');small.width=180;small.height=320;
  small.getContext('2d').drawImage(video,0,0,180,320);stage.drawImage(small,0,0,720,1280);
 }else{
  stage.save();
  if(fx==='contrast')stage.filter='brightness(78%) contrast(100%)';
  stage.drawImage(video,0,0);
  if(fx==='contrast'){stage.globalCompositeOperation='lighter';stage.fillStyle='rgb(20,20,20)';stage.fillRect(0,0,720,1280)}
  stage.restore();
 }
 c.save();c.fillStyle='#101010';c.fillRect(0,0,720,1280);
 if(kind==='register'&&id==='bFrame'&&get('warp').checked){
  const [[a,b,x],[d,e,y]]=regInfo.report[fx].matrix;
  c.setTransform(new DOMMatrix([a,d,b,e,x,y]).inverse());
 }
 c.drawImage(scratch,0,0);c.restore();
 if(get('roi').checked){
  c.lineWidth=4;c.strokeStyle='#9cf7d6';c.setLineDash([15,8]);
  for(const [x,y,x2,y2] of frameInfo.rois)c.strokeRect(x,y,x2-x,y2-y);
 }
}
async function seekFrames(){
 const id=++frameToken,l=get('aSource'),r=get('bSource'),f=center,g=center+offset;
 txt('seekState',t('定位中…','Seeking…'));
 try{
  await Promise.all([ready(l),ready(r)]);if(id!==frameToken)return;
  await Promise.all([toFrame(l,f),toFrame(r,g)]);if(id!==frameToken)return;
  paintFrame('aFrame',l,'release',f);paintFrame('bFrame',r,effect,g);
  txt('aCode',timecode(f));txt('bCode',timecode(g));txt('seekState',t('画面近似预览','Preview only'));
 }catch(e){if(id===frameToken)txt('seekState',t('无法预览，请重试。','Preview failed. Retry.'))}
}
function showCase(){
 const reg=kind==='register',bucket=reg?regInfo.report[effect]:frameInfo.byCase[kind];
 const grid=reg?spatial:temporal;
 const row=grid.get([effect,kind==='flash'?'flash':'series',center,offset].join('/'));
 if(!row)return fail(Error('No score'));
 const keys=reg?['raw','corrected']:frameInfo.methods;
 txt('sourceNo',center);
 html('estimates',keys.map(k=>'<div class="'+(row[k]===offset?'':'bad')+'">'+methods[k]+'<strong>'+signed(row[k])+'</strong></div>').join(''));
 const data=keys.map(k=>{
   const z=bucket[k],den=z.total||z.n;
   return [methods[k],z.exact+' / '+den,z.clean===0?'—':String(z.falseAlerts),z.misses];
 });
 html('framesTotal',table([t('方法','Method'),t('完全一致','Exact'),t('误报','False'),t('漏报','Miss')],data));
 const a=bucket[keys[0]];
 const explain={
  series:t('中英文标题不同，整张图可能误报。只在游戏区打分能减少干扰。','Different headings can fool full-frame matching. Constraining it to the game area helps.'),
  flash:t('只替换中心帧，前后三帧原样保留。连续七帧求平均时，六帧正常画面会盖住这一次跳变。','Only the center frame is replaced. Six intact neighbors can conceal a single bad frame.'),
  crop:t('英文版去掉左边 6 像素、上方 4 像素后放大，画面相似度会受影响。试试画幅校准。','A six-pixel crop at left and four at top can look like a time shift. Try registration.'),
  register:effect==='drift'?t('第 250 帧起，英文版才出现裁切。开头半秒的校准无法预见后续变化，需要分段复核。','The crop begins at frame 250. A calibration from the first half-second misses this change. Check each shot separately.'):
   t('从双船镜头开头 12 帧估算画幅变化。校准和计分用不同的帧。切换预览不会改变表中的离线计分。','Fit one affine correction on the first 12 frames of the two-boat shot. Score on disjoint frames. Preview settings never change offline scores.')
 }[kind];
 html('pictureIntro','<h2>'+faults[kind]+' · '+signed(offset)+' '+t('帧','frames')+'</h2><p>'+explain+'</p>');
 const group=reg?conditions[effect]:kind==='crop'?conditions.crop:t('原图、降采样、低对比合计','Original, reduced and contrast pooled');
 txt('frameLimit',group+' · '+t('无偏移 '+a.clean+' 例，偏移至少三帧 '+a.shifted+' 例。均来自同一镜头。','Clean '+a.clean+', shifted at least three frames '+a.shifted+'. All come from one shot.'));
 html('frameMethod','<p>'+t('24 帧每秒，帧号从 0 开始。正数表示英文画面取自更晚的一帧。向前后各搜索 12 帧，比较亮度均方误差。估计偏离零超过一帧就报警。误报只看零偏移，漏报只看至少三帧的偏移。','24 fps, zero-based. Positive shifts use a later English frame. Search ±12 frames by luma MSE. Alert above one frame in either direction. False alerts use unshifted cases and misses use shifts of at least three.')+'</p><p>'+
  t('回退规则在单帧与七帧相差超过一帧时采信单帧。裁切和校准两张表各有自己的帧区间。预览用浏览器解码，计分使用离线解码的原始亮度平面。','Fallback trusts the single frame when the two estimates differ by more than one frame. Calibration changes the scoring range. The browser previews decoded RGB. Offline metrics use decoded luma.')+'</p>');
 seekFrames();
}
function setCase(k,fx,c,d){
 const reg=k==='register',span=reg?regInfo.centers:frameInfo.centers;
 kind=k;center=Math.max(span[0],Math.min(span[1],c));
 const list=reg?regInfo.conditions:k==='crop'?['crop']:frameInfo.conditions.slice(0,3);
 effect=list.includes(fx)?fx:list[0];offset=kind==='flash'&&!d?10:d;
 get('fault').value=kind;
 const s=get('frameNo');s.min=span[0];s.max=span[1];s.value=center;
 get('offset').replaceChildren(...numbers.filter(n=>kind!=='flash'||n).map(n=>new Option(signed(n)+'  /  '+signed(Math.round(1000*n/FPS))+' ms',n)));
 get('offset').value=offset;
 chips('distortion',Object.fromEntries(list.map(v=>[v,conditions[v]])),v=>{
  effect=v;mark('distortion',v);mark('presets','');showCase();
 },effect);
 flag('distortion',list.length>1);flag('warpLabel',reg);get('warp').checked=false;showCase();
}
async function loadFrames(){
 loadingFrame=true;
 try{
  txt('seekState',t('读取对照表…','Reading scores…'));
  const left=get('aSource'),right=get('bSource');
  for(const [vid,url]of [[left,'../chest.mp4'],[right,'voyage-en.mp4']]){vid.preload='auto';vid.src=url;vid.load()}
  const [f,r,a,b]=await Promise.all(['frames.json','registration.json','frames.csv','registration.csv'].map(fetchData));
  if([f,r].some(v=>v.dub!==mix.delivery.sha256||v.source!==mix.sourceChinese))throw Error('Film version mismatch');
  frameInfo=f;regInfo=r;
  [temporal,spatial]=await Promise.all([verifiedGrid(a,f,'frames'),verifiedGrid(b,r,'registration')]);
  const examples={title:['series','release',167,0],blink:['flash','release',259,10],crop:['register','crop',122,0],drift:['register','drift',310,3]};
  const key=Object.hasOwn(examples,version)?version:'title';
  chips('presets',{title:t('标题干扰','Headings'),blink:t('闪一下','Blink'),crop:t('裁切修正','Crop'),drift:t('中途变幅','Drift')},v=>{mark('presets',v);setCase(...examples[v])},key);
  options('fault',faults,'series');
  get('fault').onchange=e=>{mark('presets','');setCase(e.target.value,e.target.value==='register'?'crop':effect,center,offset)};
  get('offset').onchange=e=>{offset=Number(e.target.value);mark('presets','');showCase()};
  get('frameNo').oninput=e=>{center=Number(e.target.value);mark('presets','');showCase()};
  get('roi').onchange=get('warp').onchange=seekFrames;
  setCase(...examples[key]);loadedFrame=true;
 }finally{loadingFrame=false}
}
// Editor is local and separate from all reference data.
let draft=[],editing=0,exportIn='en';
const inputKeys={en:'en',zh:'zh',from:'start',to:'end'};
function inspect(){
 const found=issue(draft);
 const prev=get('draftState');prev.classList.toggle('bad',!!found);
 get('vtt').disabled=get('srt').disabled=!!found;
 if(found){
  const [id,problem,lang]=found;
  const reason={time:t('请检查首尾帧和时长','Check range and duration'),overlap:t('与前一句重叠','Overlaps previous line'),
    shape:t('请检查行数、每行长度和特殊字符','Check lines, length and unsupported characters'),
    speed:t('阅读速度过快','Reading speed too high'),missing:t('缺少字幕','Missing captions')}[problem];
  prev.textContent=pad(id+1)+' '+(lang||'').toUpperCase()+' · '+reason;
 }else{
  const r=draft[editing];prev.textContent='✓ 10 / 10   ·   '+clock(r.start).slice(3)+' → '+clock(r.end).slice(3);
 }
 for(const [j,b] of [...get('scriptRows').children].entries()){
  b.querySelector('div').textContent=draft[j][exportIn]||'…';
  b.querySelector('i').textContent=found&&found[0]===j?'!':j===editing?'←':'';
  b.setAttribute('aria-pressed',String(j===editing));
 }
}
function edit(i){
 editing=i;
 txt('draftTitle',t('第 '+pad(i+1)+' 句','Line '+pad(i+1))+' / 10');
 for(const [k,key] of Object.entries(inputKeys))get(k).value=draft[i][key]??'';
 inspect();
}
function initEditor(){
 draft=structuredClone(rows);
 html('scriptRows',draft.map(c=>'<button><span>'+pad(c.id)+'</span><div></div><i></i></button>').join(''));
 [...get('scriptRows').children].forEach((b,i)=>b.onclick=()=>edit(i));
 chips('exportLang',{en:t('导出英文','English file'),zh:t('导出中文','Chinese file')},v=>{exportIn=v;mark('exportLang',v);inspect()},exportIn);
 for(const [id,key] of Object.entries(inputKeys))get(id).oninput=e=>{
  const v=e.target.value;draft[editing][key]=['from','to'].includes(id)?(v===''?null:Number(v)):v;
  inspect();
 };
 for(const type of ['vtt','srt'])get(type).onclick=()=>{
  if(issue(draft))return;
  save('captions-'+exportIn+'.'+type,subtitles(draft,exportIn,type),type==='vtt'?'text/vtt':'application/x-subrip');
 };
 get('resetAll').onclick=()=>{draft=structuredClone(rows);edit(editing)};
 get('resetCue').onclick=()=>{draft[editing]={...rows[editing]};edit(editing)};
 edit(0);
}
async function boot(){
 [mix,asr]=await Promise.all(['mix.json','asr.json'].map(fetchData));
 rows=mix.rows;
 if(mix.frames!==FRAMES||mix.fps!==FPS||issue(rows)||asr.script!==mix.script)throw Error('Version mismatch');
 initMovie();initListen();initWords();initEditor();
 show(choosePage(),false);
 document.body.dataset.ready='yes';
}
boot().catch(fail);
