import {version,key,sizes,token,flow,makeBatch,restore,receipt,ingest,report,scenes} from '../lib/transfer.js';

function specimen(){
  // Deliberately imperfect training data. Never serialized or mixed with any real batch.
  let a=2799;
  const p=makeBatch(8,()=>a=(Math.imul(1664525,a)+1013904223)>>>0);
  p.slots.forEach((t,i)=>{
    if(i===5)return;
    const log=[];
    for(const [k,opts] of flow(t)){
      if(i===1&&log.length===4){log.push(['stop',k]);break}
      const r={short:'no',spare:'yes',koi:3,chime:7};
      const good=r[k]||opts[0];
      const v=i===2&&k==='short'||i===4&&k==='spare'||i===6&&['koi','chime'].includes(k)?'unsure':good;
      log.push([k,v]);
    }
    p.replies.push(receipt(t,log));
  });
  return p;
}
export function desk({T,btn,esc,fileOut,toast,sheet,close,topFocus,root,english}){
  let p=null,demo=false,blocked=false,dirty=false,unavailable=false,busy=false,todo=null;
  try{
    const s=localStorage.getItem(key);
    if(s)try{p=restore(JSON.parse(s))}catch{blocked=true}
  }catch{unavailable=true}
  const link=t=>{
    const url=new URL(window.__public?window.__public():location.href);
    url.search='';url.hash='join='+token(t)+(english()?'/en':'');return url.href;
  };
  const closeBt=()=>btn('close',T('关闭','Close'),'quiet');
  const rate=x=>x==null?'—':(x*100).toFixed(1)+'%';
  const pp=x=>x==null?'—':(x>1e-8?'+':'')+(x*100).toFixed(1)+' pp';
  const label=k=>({judgments:T('两题都对','Both correct'),move:T('选对材料','Correct merge'),done:T('完成流程','Finished')})[k];
  const yn=x=>x==null?'—':x?T('是','Yes'):T('否','No');
  const names=()=>({
    ok:T('已收','Accepted'),repeat:T('重复','Duplicate'),conflict:T('冲突','Conflict'),other:T('批次不符','Other batch'),
    format:T('格式错误','Bad format'),ticket:T('名额代码有误','Bad code'),events:T('步骤有误','Bad sequence'),
    version:T('版本不符','Wrong version'),mismatch:T('分组不符','Wrong assignment'),file:T('文件过大或无法读取','File too large or unreadable')
  });
  function protocol(){
    const rows=[
      [T('问题','Question'),T('两版都解释一次合成代价。让人先作一次预测，能否帮助他们在不同库存下分清「恰好用完」和「还有剩余」？','Does adding a prediction before the same explanation help distinguish “none left” from “one left” on new boards?')],
      [T('分配','Assignment'),T('以未做过题的自愿参与者为对象。创建批次后按编号每人发一个链接。每两人一对，题序与选材局面相同，A、B 顺序随机。每八人走完四种组合。两版用同一语言。','Invite first-time volunteers, one link each in numerical order. Within each pair, the boards and order match. A/B order is random. Blocks of eight cover all four combinations. Use the same language for both groups.')],
      [T('主指标','Primary'),T('两道新判断都答对的比例。仅在两道都有记录时进入观察分母。「不确定」计未答对。先把两道答案锁定，选完材料后才揭晓。','Share answering both new judgments correctly, among those with both recorded. Unsure counts as incorrect. Answers lock before the final merge. No feedback until then.')],
      [T('行为与退出','Action & dropout'),T('另报选材正确率、流程完成率。前者按已答选材题计，后者按全部交回的回执计，含中途退出。没交回的邀请与已知退出分开。','Report correct merges among attempted merges, and completion among returned receipts including early stops. Missing receipts stay separate from known stops.')],
      [T('复核','Audit'),T('先备份，单独收回 JSON。按名额复算合法事件，冲突先核对来源。结束后导出明细，在本机清除。说明用途和期限，允许拒绝，不收姓名；回执只是编号，不校验身份。','Back up first. Collect JSON files voluntarily. Replay events and resolve conflicts before analysis. Export and clear the batch when done. Explain use and retention. Codes cannot verify identity.')],
      [T('能推断什么','Scope'),T('先用小批次排查歧义与退出点。没有实际招募就没有用户结论。题型固定，只能看同一订单下的即时近迁移，无法区分预测与额外停留时间，也不能证明长期记忆。','Pilot for confusion and dropouts. The fixed task only probes immediate near transfer on the same order. It cannot isolate extra time from prediction or measure long-term memory. No user conclusion without actual recruitment.')]
    ];
    sheet(T('试玩方案 · LF-T1','Protocol · LF-T1'),rows.map(([k,v])=>`<h3>${k}</h3><p>${v}</p>`).join('')+`<div class="tools">${btn('close',T('明白了','Done'),'primary')}</div>`);
  }
  function intro(){
    return `<div class="dhead"><div><div class="eyebrow">TIDELENS / LF-T1</div><h1 tabindex="-1">${T('先猜一次，会看得更准吗？','Does a prediction help?')}</h1>
      <p>${T('先猜再看，还是直接看示范。用两道新判断和一次合成选择来比较。','Compare prediction first with a worked example alone on two new judgments and one merge.')}</p></div>
      ${btn('protocol',T('查看方案','Protocol'),'quiet')}</div>`;
  }
  function start(){
    return `<div class="arms">${['A','B'].map(a=>`<article><b class="letter">${a}</b><h2>${a==='A'?T('直接看示范','Example first'):T('先猜再看','Predict first')}</h2>
      <p>${a==='A'?T('直接展示合完后的库存和缺少的材料。','See what the merge consumes.'):T('先预测能否交单，再看相同的示范。','Predict delivery, then see the same example.')}</p>
      ${btn('peek:'+a,T('预览 '+a,'Preview '+a),'quiet')}</article>`).join('')}</div>
      <article><h2>${T('自愿试玩','Facilitated playtest')}</h2>
      <p>${T('暂无回执。创建一轮后，按名额发链接，参与者自行决定是否交回文件。答案不会自动上传。','No receipts yet. Create a batch and give one link to each volunteer. They decide whether to give back a file. No automatic upload.')}</p>
      <div class="tools">${btn('new',T('创建一轮','Create batch'),'primary')+btn('sample',T('看合成样例','Synthetic example'),'quiet')+btn('load',T('恢复备份','Restore backup'),'quiet')}</div></article>`;
  }
  const tds=l=>l.map(s=>`<td>${s}</td>`).join('');
  const ths=l=>l.map(s=>`<th scope="col">${s}</th>`).join('');
  function readout(d){
    const group=g=>`<strong>${rate(g.rate)}</strong> <small>${g.pos} / ${g.observed}</small>`;
    return `<article><h2>${T('结果与缺失','Outcomes and missing data')}</h2>
      <div class="metrics">${[[T('已回收','Returned'),d.got+' / '+d.n],[T('未回收','Missing'),d.n-d.got],[T('已知退出','Known stops'),d.stops],[T('主指标完整配对','Complete pairs'),d.judgments.pairs]].map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      <div tabindex="0" class="scroll"><table><thead><tr>${ths([T('观察项','Measure'),'A','B','B − A',T('按完整配对','Paired'),T('全名额差值范围','All-slot bounds')])}</tr></thead>
      <tbody>${['judgments','move','done'].map(k=>{
        const x=d[k];return `<tr><th scope="row">${label(k)}</th>${tds([group(x.a),group(x.b),pp(x.diff),pp(x.pairedDiff)+' <small>n='+x.pairs+'</small>',pp(x.low)+' … '+pp(x.high)])}</tr>`
      }).join('')}</tbody></table></div>
      <p class="fine">${T('观察比例用该项有完整记录的名额计算。完整配对只比较同一对内都有该项记录的两人。pp 为百分点。','Rates use records complete for each measure. Paired differences use only pairs complete for that measure. pp = percentage points.')}</p>
      <p class="fine">${T('差值范围将缺失结果按最不利与最有利情况补齐。第一题已错又退出的人不可能两题都对。此范围不表示统计置信度。','Bounds assign all unknown outcomes in the worst and best directions. Someone who already missed the first judgment cannot get both right. These are not confidence intervals.')}</p>
    </article>`;
  }
  function list(d){
    const keys=[T('名额','Slot'),T('组别','Arm'),T('班次顺序','Shifts'),T('状态','Status'),label('judgments'),label('move'),T('操作','Action')];
    return `<article><h2>${T('逐份核对','Check each slot')}</h2><p>${T('按编号分发。不要自行调换试题或重复分发同一名额。','Issue in order. Do not swap forms or re-use a link.')}</p><div class="scroll" tabindex="0"><table>
      <thead><tr>${ths(keys)}</tr></thead>
      <tbody>${d.rows.map(({t,seat,score:s})=>{
        const n=t.order,order=(n%2?'7 → 4':'4 → 7')+(n<2?' → 1':' → 6');
        return `<tr><th scope="row">${String(seat).padStart(2,'0')}</th>${tds([t.arm,order,!s?T('未回收','Missing'):s.done?T('已完成','Done'):T('退出','Stopped'),yn(s?.judgments),yn(s?.move),s?btn('check:'+seat,T('复核','Inspect'),'compact'):demo?'—':btn('copy:'+seat,T('复制邀请','Copy link'),'compact')])}</tr>`
      }).join('')}</tbody></table></div></article>`;
  }
  function render(){
    const warn=blocked?T('本机批次无法读取。请先找回备份，再决定是否替换。','Unreadable local batch. Find your backup before replacing it.'):dirty||unavailable?T('无法在浏览器里保存。关闭页面前请下载备份。','Browser storage unavailable. Download a backup before leaving.'):'';
    let content;
    if(demo||p){
      const batch=demo?specimen():p,d=report(batch);
      content=(demo?`<div class="flag"><b>${T('合成样例 · 仅演示统计口径，无真人参与','Synthetic example · No people or real responses')}</b>${btn('sample',T('退出样例','Exit sample'),'quiet')}</div>`:
        `<article class="line"><b>${T('本机批次','Local batch')} · ${p.batch}</b><div class="tools">
         ${btn('import',T('导入回执','Import receipts'),'primary')+btn('save',T('备份','Backup'),'quiet')+btn('csv',T('导出 CSV','CSV'),'quiet')+btn('manage',T('管理','Manage'),'quiet')}</div></article>`)+readout(d)+list(d);
    }else content=start();
    root.innerHTML=intro()+(warn?`<p class="flag">${warn}</p>`:'')+content+
      `<input type="file" hidden accept=".json,application/json" multiple id="receipts"><input type="file" hidden accept=".json,application/json" id="backup">
       <p class="fine">${T('普通练习与合成样例不会写入批次。清除浏览器数据会丢失本地批次。','Practice and samples do not update batches. Clearing browser data deletes local batches.')}</p>`;
  }

  function apply(next){
    p=next;blocked=false;dirty=false;unavailable=false;
    try{if(p)localStorage.setItem(key,JSON.stringify(p));else localStorage.removeItem(key)}
    catch{unavailable=dirty=true}
    close();render();
  }
  function confirm(next){
    todo=next;
    const summary=next?T('名额 '+next.slots.length+'，已回收 '+next.replies.length+'。',next.slots.length+' slots, '+next.replies.length+' returned.'):'';
    const warn=p||blocked?T('本机现有批次将被替换，请先保存备份。','This replaces the local batch. Back it up first.'):'';
    sheet(next?T('启用这个批次？','Use this batch?'):T('清除本机批次？','Clear this batch?'),`<p>${summary} ${warn}</p><div class="tools">${btn('close',T('取消','Cancel'),'quiet')+btn('confirm',next?T('确认启用','Use batch'):T('确认清除','Clear'),'primary')}</div>`);
  }
  const read=async(f,max)=>{
    if(f.size>max)throw Error('file');
    return JSON.parse(await f.text());
  };
  async function change(input){
    if(!['backup','receipts'].includes(input.id)||busy||demo)return;
    const files=Array.from(input.files);input.value='';if(!files.length)return;
    const alive=()=>root.contains(input);
    busy=true;
    try{
      if(input.id==='backup'){
        const z=restore(await read(files[0],145000));
        if(alive())confirm(z);
        return;
      }
      if(files.length>192){toast(T('一次最多 192 个文件。','192 files per import.'));return}
      const items=await Promise.all(files.map(f=>read(f,4096).catch(()=>null)));
      if(!alive()||!p)return;
      const {next,results}=ingest(p,items);
      items.forEach((x,i)=>{if(!x)results[i]='file'});
      if(results.includes('ok'))apply(next);
      const dict=names(),n=results.filter(k=>k==='ok').length;
      sheet(T('新收 '+n+' 份，共检查 '+files.length+' 份','Accepted '+n+' of '+files.length),`<p>${T('同一名额的新文件不一致时全部搁置。已有回执保留原件，重复导入不增加计数。','Conflicting new files for one slot are set aside together. Existing originals are kept, duplicates are not counted twice.')}</p>
      <div class="scroll"><table><thead><tr>${ths([T('文件序号','File'),T('结果','Result')])}</tr></thead><tbody>${results.map((k,i)=>`<tr>${tds([i+1,dict[k]||dict.format])}</tr>`).join('')}</tbody></table></div>
      <div class="tools">${closeBt()}</div>`);
    }catch{if(alive())toast(T('无法读取文件。请检查版本、大小和分组。','Check version, file size and assignments.'))}
    finally{busy=false}
  }
  function toCsv(){
    const lines=[['protocol','pair','seat','arm','form','received','completed','predict','short','spare','merge','both_correct','merge_correct','confidence','stop_before']];
    const b=x=>x==null?'':+x;
    for(const {t,seat,pair,score:s} of report(p).rows){
      const a=Object.fromEntries(p.replies.find(r=>r.ticket===token(t))?.events||[]);
      lines.push([version,pair,seat,t.arm,t.order,+!!s,b(s?.done),a.predict,a.short,a.spare,a.koi??a.chime,b(s?.judgments),b(s?.move),s?.confidence,a.stop]);
    }
    fileOut('Next-Shift-'+p.batch+'.csv','\uFEFF'+lines.map(r=>r.join(',')).join('\r\n')+'\r\n','text/csv;charset=utf-8');
  }
  function review(i){
    const batch=demo?specimen():p,{t,score:s}=report(batch).rows[i-1];
    const what=x=>({yes:T('能交','Yes'),no:T('不能交','No'),3:T('合锦鲤灯','Merge Koi'),7:T('合风铃','Merge Chimes'),unsure:T('不确定','Unsure'),sure:T('有把握','Confident'),skip:T('跳过','Skipped')})[x]||'—';
    const r=batch.replies.find(x=>x.ticket===token(t));
    const names={start:T('自愿开始','Started'),predict:T('预测','Prediction'),explain:T('示范','Example'),short:T('恰好用完','No spare'),spare:T('尚有剩余','One spare'),koi:T('选材','Merge'),chime:T('选材','Merge'),confidence:T('把握','Confidence'),stop:T('结束于下一题前','Early stop')};
    sheet(T('名额 ','Slot ')+i+' · '+t.arm+(demo?T(' · 合成样例',' · Synthetic'):''),
      `<p>${r.events.map(e=>names[e[0]]).join(' → ')}</p>
      <p>${T('预测','Prediction')}　${what(s.prediction)}　·　${T('把握','Confidence')}　${what(s.confidence)}</p>
      <div class="scroll"><table><thead><tr>${ths([T('班次','Shift'),T('选择','Choice'),T('复算答案','Expected'),T('答对','Correct')])}</tr></thead><tbody>${s.verdicts.map(q=>`<tr>${tds([scenes[q.k].num,what(q.answer),what(q.correct),yn(q.hit)])}</tr>`).join('')}</tbody></table></div>
      <div class="tools">${closeBt()}${!demo?btn('forget:'+i,T('移除此回执','Remove receipt'),'quiet'):''}</div>`);
  }
  async function copy(t){
    const href=link(t);
    try{await navigator.clipboard.writeText(href);toast(T('已复制。请只交给这个名额的参与者。','Copied. Give this link to one participant only.'))}
    catch{
      sheet(T('请复制邀请','Copy invitation'),`<label>${T('线上链接','Web link')}<textarea readonly id="share">${esc(href)}</textarea></label><div class="tools">${closeBt()}</div>`);
      document.getElementById('share').select();
    }
  }
  function action(k,v){
    if(busy){toast(T('正在核对文件。','Checking files.'));return}
    if(k==='protocol')return protocol();
    if(k==='sample'){demo=!demo;close();render();topFocus();return}
    if(k==='check')return review(+v);
    if(demo)return;
    switch(k){
      case 'peek':location.hash=v+(english()?'/en':'');break;
      case 'save':fileOut('Next-Shift-backup-'+p.batch+'.json',p);break;
      case 'csv':toCsv();break;
      case 'copy':copy(p.slots[+v-1]);break;
      case 'manage':
        sheet(T('管理本机批次','Manage local batch'),`<p>${T('离开前请备份。恢复、清除或新建前会再确认。','Back up before leaving. Restore, clear or start over with confirmation.')}</p><div class="tools">${closeBt()+btn('save',T('备份','Backup'),'quiet')+btn('load',T('恢复备份','Restore'),'quiet')+btn('new',T('新建','New'),'quiet')+btn('drop',T('清除','Clear'),'quiet')}</div>`);break;
      case 'import':document.getElementById('receipts').click();break;
      case 'load':close();document.getElementById('backup').click();break;
      case 'new':
        sheet(T('选择名额数','Choose batch size'),`<p>${T('每八人覆盖题序与选材的四种组合。请先确定招募目标，避免看结果再选择停止时间。','Eight slots cover four task combinations. Set a target and stopping rule before reading outcomes.')}</p><div class="tools">${sizes.map(n=>btn('size:'+n,n,'quiet')).join('')+closeBt()}</div>`);break;
      case 'size':try{confirm(makeBatch(+v))}catch{toast(T('无法生成随机分组。','Could not draw random assignments.'))}break;
      case 'drop':confirm(null);break;
      case 'confirm':apply(todo);todo=null;topFocus();break;
      case 'forget':sheet(T('移除名额 '+v+' 的回执？','Remove receipt '+v+'?'),`<p>${T('名额会恢复为未回收。之前导出的文件不受影响。','The slot returns to missing. Earlier exports are unchanged.')}</p><div class="tools">${closeBt()+btn('erase:'+v,T('确认移除','Remove'),'primary')}</div>`);break;
      case 'erase':apply(restore({...p,replies:p.replies.filter(r=>r.ticket!==token(p.slots[+v-1]))}));break;
    }
  }
  return {render,action,change};
}
