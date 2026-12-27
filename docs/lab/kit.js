
import {icon as I} from '../lib/icons.js';
import {expand} from '../lib/compare.js';
import {LEVELS,byId} from '../lib/charts.js';
import {PILOTS} from '../lib/pilot.js';
import {safeText as E,keys,getStore,setStore,download,copyLink,localId,urlFor,csv} from '../lib/records.js';
import {clamp} from '../lib/sea.js';
export {I,E,keys,getStore,setStore,download,copyLink,localId,urlFor,csv,LEVELS,byId,PILOTS,clamp};
export const $=(s,p=document)=>p.querySelector(s),$$=(s,p=document)=>Array.from(p.querySelectorAll(s));
export const main=$('#content'),root=$('#pop');
export const p2=n=>String(n).padStart(2,'0'),fmt=n=>n==null?'—':Number(n).toLocaleString('en-US'),dec=(n,k=2)=>n==null?'—':(+n).toFixed(k);
export const sign=(v,k=2)=>v==null?'—':(v>0?'+':v<0?'−':'')+dec(Math.abs(v),k);
export const pct=(n,k=2)=>n==null?'—':dec(n*100,k)+'%',pp=(n,k=2)=>n==null?'—':sign(n*100,k)+' pp';
export const interval=(ci,k=2)=>ci?ci.map(v=>sign(v*100,k)).join(' 至 ')+' pp':'—';
export const status=k=>({sailing:'进行中',late:'超时',sunk:'沉没',won:'通关',trapped:'被困'})[k]||'未知';
export const statusColor=k=>({sailing:'blue',late:'orange',sunk:'red',won:'green',trapped:'red'})[k]||'';
export const nameOf=id=>byId(+id)?.name[0]||'自制海图';
export const chartName=id=>+id?p2(id)+' '+nameOf(id):'自制海图';
export const policyName=b=>PILOTS[b]?.name[0]||'未知';
export const stamp=ts=>ts?new Date(ts).toLocaleString('zh-CN',{hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'本地';
export const pill=(text,css='')=>`<span class="pill ${css}">${text}</span>`;
export const icon=(n,z=17)=>n?I(n,z):'';
export const button=(act,ico,txt,css='',attrs='')=>`<button type="button" data-a="${act}" class="btn ${css}" ${attrs}>${icon(ico)}${txt?`<span>${txt}</span>`:''}</button>`;
export const ib=(act,ico,title,attrs='')=>button(act,ico,'','square',`title="${title}" aria-label="${title}" ${attrs}`);
export const link=(href,ico,txt,css='',attrs='')=>`<a class="btn ${css}" href="${E(href)}" ${attrs}>${icon(ico)}<span>${txt}</span></a>`;
export const tab=(v,items,key,cls='')=>`<div class="seg ${cls}">${items.map(([n,l])=>`<button type="button" data-a="${key}:${n}" aria-pressed="${String(n)===String(v)}">${l}</button>`).join('')}</div>`;
export const option=(v,t,sel=false)=>`<option value="${E(v)}" ${sel?'selected':''}>${E(t)}</option>`;
export const select=(key,v,items,title,css='')=>`<select class="${css}" name="${key}" data-input="${key}" aria-label="${title}" title="${title}">${items.map(([n,l])=>option(n,l,String(n)===String(v))).join('')}</select>`;
export const maps=(all='全部关卡')=>[...all?[[0,all]]:[],...LEVELS.map(x=>[x.id,chartName(x.id)])];
export const bots=(all='全部策略')=>[...all?[[-1,all]]:[],...PILOTS.map((p,j)=>[j,p.name[0]+'脚本'])];
export const title=(name,deck,tools='',over='')=>`<div class="heading"><div>${over?`<div class="eyebrow">${over}</div>`:''}<h1>${name}</h1>${deck?`<p>${deck}</p>`:''}</div>${tools?`<div class="tools">${tools}</div>`:''}</div>`;
export const head=(name,desc='',tools='')=>`<header class="section-head"><div><h2>${name}</h2>${desc?`<p>${desc}</p>`:''}</div>${tools}</header>`;
export const note=(msg,kind='',ico='Info')=>`<div class="note ${kind}">${I(ico,18)}<div>${msg}</div></div>`;
export const empty=(ico,h,p,tools='')=>`<div class="empty">${I(ico,31)}<h3>${h}</h3><p>${p}</p>${tools?`<div class="tools">${tools}</div>`:''}</div>`;
export const kpi=(title,v,under,cls='',ico='')=>`<div class="kpi ${cls}"><div class="metric-name">${icon(ico,17)} ${title}</div><strong>${v}</strong><div class="kpi-sub">${under}</div></div>`;
export const meter=(f,c='')=>`<div class="meter ${c}"><i style="--w:${clamp(100*f,0,100)}%"></i></div>`;
export const classDir=(x,up=1)=>x*up>0?'plus':x*up<0?'minus':'muted';
export const withClass=(x,txt,up=1)=>`<span class="${classDir(x,up)}">${txt}</span>`;
export const badge=(n,ico='Circle')=>`<span class="tagline">${I(ico,16)} ${n}</span>`;
let toastTimer=0;
export function toast(msg,ms=3000){
  const v=$('#toast');v.className='show';v.textContent=msg;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>v.className='',ms);
}
export function close(){if(root.open)root.close();root.innerHTML='';root.className=''}
export function popup(title,body,css=''){
  root.className=css;root.innerHTML=`<header class="pop-head"><h2 id="popup-name">${title}</h2>${ib('shut','X','关闭')}</header><div class="pop-body">${body}</div>`;
  if(!root.open)root.showModal();root.scrollTop=0;
}
export async function share(url){
  if(await copyLink(url))return toast('已复制链接');
  popup('复制链接',`<p>当前浏览器不允许自动复制。选中下面的地址即可手动复制。</p><input id="copyBox" readonly value="${E(url)}">`);$('#copyBox').select();
}
export const state={pairs:null,score:null,risk:null,last:null,revision:0,filter:{level:0,brain:-1},dataError:null};
const fetchCache=new Map();
async function asset(name){
  if(!fetchCache.has(name)){
    const task=fetch(new URL('../data/'+name+'.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('数据读取失败');return r.json()}).catch(e=>{fetchCache.delete(name);throw e});
    fetchCache.set(name,task);
  }
  return await fetchCache.get(name);
}
export async function loadData(scope){
  if(scope==='light')return;
  if(scope==='shipments'){state.shipments??=await asset('shipments');return}
  state.score??=await asset('scorecard');
  if(scope==='score')return;
  state.pairs??=expand(await asset('paired'));
  if(scope==='risk')state.risk??=await asset('risk');
}
export const getPairKey=r=>[r.id,r.brain,r.seed].join('-');
export const validNum=(s,lo,hi,fallback)=>Number.isInteger(+s)&&s!=null&&s!==''&&+s>=lo&&+s<=hi?+s:fallback;
export const crit={down:'通关变失败',up:'失败变通关',both:'两版通关',neither:'两版失败',late:'新版超时',sunk:'新版沉没',all:'全部结果'};
export function matches(r,m='all'){
  const {a,b}=r;
  return m==='down'?a.won&&!b.won:m==='up'?!a.won&&b.won:m==='both'?a.won&&b.won:m==='neither'?!a.won&&!b.won:m==='late'||m==='sunk'?b.result===m:true;
}
export const filterRows=(a,l,b,m='all')=>a.filter(r=>(!l||r.id===l)&&(b<0||r.brain===b)&&matches(r,m));
const fields='result won turns hp at lights required first collectedAt firstHarm damage boosts blocked hits steps revisited pearls chest'.split(' ');
export function exportPairs(rows,name='LW-01'){
  const head=['level','policy_id','seed',...['a','b'].flatMap(v=>fields.map(k=>v+'_'+k))];
  const a=rows.map(r=>[r.id,r.brain,r.seed,...[r.a,r.b].flatMap(v=>fields.map(k=>v[k]))]);
  download(name+'-'+rows.length+'-pairs.csv',csv([head,...a]),'text/csv;charset=utf-8');
  toast('已导出 '+fmt(rows.length)+' 对模拟结果');
}
export function compareNote(rows,agg,old='初稿',next='发布版'){
  const d=agg;
  const out=[`${old} → ${next}，${fmt(rows.length)} 对脚本模拟`,`通关率 ${pct(d.a.win)} → ${pct(d.b.win)}（${pp(d.delta)}）。95% 按种子整块重采样区间 ${interval(d.ci)}。`,
    `转胜 ${fmt(d.gained)}、转败 ${fmt(d.lost)}。超时 ${fmt(d.a.timeouts)} → ${fmt(d.b.timeouts)}，沉没 ${fmt(d.a.sinks)} → ${fmt(d.b.sinks)}。平均回合 ${dec(d.a.meanTurns)} → ${dec(d.b.meanTurns)}。`,
    '仅覆盖指定关卡、策略和随机种子。需人工试玩验证，不能推断玩家留存。'];
  return out.join('\n');
}
export function plans(x){
  const out=[];
  if(x.level)out.push(chartName(x.level));else out.push('全部关卡');
  if(x.brain>=0)out.push(policyName(x.brain)+'脚本');else out.push('全部策略');
  return out.join(' · ');
}
export function setFragment(name,fields={},replace=true){
  const qs=new URLSearchParams();
  for(const [k,v] of Object.entries(fields))if(v!=null&&v!=='')qs.set(k,v);
  const s='#'+name+(qs.size?'?'+qs.toString():'');
  if(replace)history.replaceState(null,'',s);else location.hash=s;
}
export function readFile(file,max=2000000){
  if(file.size>max)throw Error('文件超过 '+dec(max/1000000,1)+' MB，请先精简内容');
  return file.text();
}
export const flag=(v,char,txt='')=>`<div class="flag ${v}">${I(char,16)}${txt}</div>`;
export const deltaSpec=(a,b)=>{
  const x=[];
  for(const [k,l] of Object.entries({limit:'回合',hp:'耐久',energy:'初始潮能',reach:'航距',power:'炮力'})){
    if(a[k]!==b[k])x.push(l+' '+a[k]+' → '+b[k]);
  }
  for(let j=0;j<a.enemies.length;j++)if(a.enemies[j][3]!==b.enemies[j]?.[3])x.push(a.enemies[j][1]+' 相位 '+a.enemies[j][3]+' → '+b.enemies[j]?.[3]);
  return x.join('，')||'规则未改';
};
