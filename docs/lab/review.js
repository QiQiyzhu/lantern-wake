
import {I,E,$,$$,main,root,toast,close,popup,link,button,ib,empty,head,title,select,note,pill,keys,getStore,setStore,localId,download,share,stamp,urlFor,fmt,tab} from './kit.js';
const states=['待复现','待验证','保留改动','退回调整'];
const tone=['','blue','green','orange'];
const nextTitle=['记录改动','更新判断'];
const read=()=>{
  const v=getStore(keys.issues,[]);
  return Array.isArray(v)?v.filter(x=>x&&typeof x.id==='string'&&typeof x.title==='string'&&typeof x.proof==='string'&&typeof x.idea==='string'&&typeof x.check==='string'&&states[x.status]):[];
};
function store(data){
  if(!setStore(keys.issues,data))throw Error('此浏览器无法保存。请先启用站点存储。');
  window.dispatchEvent(new CustomEvent('notes-changed'));
}
function safeAnchor(x){
  return typeof x==='string'&&/^#(overview|runs|path|editor|risk|ab|tune|track=|local|edit=)[-A-Za-z0-9&=%_?.,]*$/.test(x)&&x.length<3000?x:'';
}
export function editorNote(v={},onSave){
  const a=v.id!=null;
  const anchor=safeAnchor(v.hash??location.hash);
  popup(nextTitle[+a],`<form id="reviewForm" class="form">
    <label>问题或改动<input name="name" required maxlength="90" value="${E(v.title||'')}" placeholder="例如，第 12 关是否应该保留满潮能开局"></label>
    <div class="split2"><label>当前判断${select('decision',v.status??0,states.map((x,j)=>[j,x]),'当前判断')}</label><label>归类<input name="category" required maxlength="24" value="${E(v.tag||'关卡评审')}"></label></div>
    <label>支持证据<textarea name="proof" required rows="5" maxlength="2500" placeholder="记录版本、范围、样本与结果">${E(v.proof||'')}</textarea></label>
    <label>原因假设<textarea name="idea" rows="2" maxlength="800" placeholder="哪些机制可能解释变化？">${E(v.idea||'')}</textarea></label>
    <label>怎么验证<textarea name="check" rows="2" maxlength="800" placeholder="写出责任、验收指标和撤回条件">${E(v.check||'')}</textarea></label>
    ${anchor?`<label class="checkline"><input name="keep" type="checkbox" checked>附上当前分析链接，方便复查</label>`:''}
    <p class="sub">只保存在本机。导出前请检查自由文本和回放地址。</p>
    <div class="tools end">${button('shut',null,'取消')}<button class="btn primary" type="submit">${I('Save',17)}保存评审</button></div>
  </form>`,'note-pop');
  $('#reviewForm').addEventListener('submit',e=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const f=k=>String(data.get(k)||'').trim();
    const issue={id:v.id||localId(),title:f('name'),tag:f('category'),proof:f('proof'),status:+f('decision'),idea:f('idea'),check:f('check'),hash:f('keep')?anchor:'',saved:Date.now()};
    if(!issue.title||!issue.tag||!issue.proof)return toast('请填写问题、归类和证据');
    try{
      const all=read();
      if(a&&!all.find(x=>x.id===issue.id))throw Error('这条记录已移除');
      if(!a&&all.length>=120)throw Error('已达到 120 条，请先导出并整理记录');
      store([issue,...all.filter(x=>x.id!==issue.id)]);close();onSave?.(issue);toast('已保存至评审记录');
    }catch(e){toast(e.message)}
  });
}
export const safeMd=v=>String(v||'—').replaceAll('\\','\\\\').replace(/([`<>*_\[\]#|~!])/g,'\\$1').replace(/(^|\n)[-+]/g,'$1•').replace(/\n/g,'  \n');
function report(rows){
  if(!rows.length)return;
  const now=new Date().toISOString().slice(0,10);
  const body=rows.map((r,j)=>`## ${j+1}. ${safeMd(r.title)}\n\n${safeMd(r.tag)} · ${states[r.status]} · ${new Date(r.saved).toISOString()}\n\n### 证据\n\n${safeMd(r.proof)}\n\n### 原因假设\n\n${safeMd(r.idea)}\n\n### 验证计划\n\n${safeMd(r.check)}\n\n${safeAnchor(r.hash)?`[打开分析](${urlFor('lab/',r.hash.slice(1))})`:''}`);
  download('TideLens-Review-'+now+'.md',`# 灯潮航线 · 评审记录\n\n本机导出 · ${rows.length} 项 · ${now}\n\n> LW-01 为成对脚本模拟。除非另附实验设计和真实样本，不据此推断用户行为或留存。\n\n${body.join('\n\n---\n\n')}\n`,'text/markdown;charset=utf-8');
}
export function review(){
  let st=-1,rows=[],view=[];
  function render(){
    rows=read();
    view=rows.filter(r=>st===-1||r.status===st);
    main.innerHTML=title('评审记录','保存对局和实验的判断，带着证据做下一轮验证。',button('export','FileDown','导出 Markdown','',view.length?'':'disabled')+button('new','Plus','新建记录','primary'))+
      `<div class="filters">${tab(st,[[-1,'全部 '+rows.length],...states.map((v,j)=>[j,v+' '+rows.filter(r=>r.status===j).length])],'filter','scroll')}</div>`+
      (!view.length?`<section class="panel">${empty('ClipboardCheck',rows.length?'暂无匹配的评审':'把第一条反例记在这里',rows.length?'试试其他状态。':'从两版结果不一致的一对回放开始，保存分歧步骤和验证计划。',rows.length?button('filter:-1',null,'查看全部'):link('#runs?kind=down','GitCompare','看转败样本','primary')+link('#tune','FlaskConical','试改参数'))}</section>`:
       `<div class="issue-list">${view.map((r,i)=>`<article class="panel issue">
         <div class="section-head"><div class="meta">${pill(states[r.status],tone[r.status])} <span>${E(r.tag)}</span> · ${stamp(r.saved)}</div><div class="tools">${ib('edit:'+i,'Pencil','编辑')+ib('one:'+i,'Download','导出单条')+ib('delete:'+i,'Trash2','删除')}</div></div>
         <h2>${E(r.title)}</h2><p class="evidence">${E(r.proof)}</p><div class="split2"><div><h3>原因假设</h3><p>${E(r.idea)||'待补充'}</p></div><div><h3>验证计划</h3><p>${E(r.check)||'待补充'}</p></div></div>
         ${safeAnchor(r.hash)?link(r.hash,'Locate','查看证据','text'):''}</article>`).join('')}</div>`)
      +note('评审保存在此浏览器，最多保留 120 条。Markdown 导出只包含当前筛选。','','CloudOff');
  }
  function action(a,[k]){
    const v=view[+k];
    if(a==='new')editorNote({},()=>{st=-1;render()});
    if(a==='filter'){st=+k;render()}
    if(a==='edit'&&v)editorNote(v,render);
    if(a==='export')report(view);
    if(a==='one'&&v)report([v]);
    if(a==='delete'&&v){
      popup('删除这条评审？',`<p>将从此设备永久删除「${E(v.title)}」。</p><div class="tools end">${button('shut','','取消')}${button('sure:'+k,'Trash2','确认删除','danger')}</div>`);
    }
    if(a==='sure'&&v){store(read().filter(q=>q.id!==v.id));close();render()}
  }
  return {render,action};
}
