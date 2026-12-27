import {RULES,cleanSpec,compile,run,int,medals,earnings,bitCount,initial} from './sea.js';
import {byId,LEVELS} from './charts.js';
import {FIRST} from './first.js';
export const keys={opts:'lantern:prefs:1',stage:'lantern:save:1',scores:'lantern:scores:1',log:'lantern:log:1:',draft:'lantern:chart:1',issues:'lantern:notes:1',lab:'lantern:lab:1'};
export function getStore(k,fallback=null){try{const v=localStorage.getItem(k);return v===null?fallback:JSON.parse(v)}catch{return fallback}}
export function setStore(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
export function drop(k){try{localStorage.removeItem(k)}catch{}}
export function localId(){
  const b=new Uint32Array(2);crypto.getRandomValues(b);
  return Date.now().toString(36)+'-'+b[0].toString(36)+b[1].toString(36);
}
export function equalSpec(a,b){return JSON.stringify(cleanSpec(a))===JSON.stringify(cleanSpec(b))}
export function trial(input,terminal=false) {
  if(!input||input.rules!==RULES)throw Error('版本不匹配 / Unsupported version');
  const id=int(input.level,0,LEVELS.length,'海图 / Chart');
  const spec=cleanSpec(input.spec),L=compile(spec);
  const kind=['story','daily','voyage','custom','sample','practice'].includes(input.kind)?input.kind:'custom';
  if(kind==='story'&&(!id||!equalSpec(spec,byId(id).spec)))throw Error('故事海图不符 / Wrong map');
  const v=run(L,input.commands);
  if(terminal&&v.end.status==='sailing')throw Error('未结算 / In progress');
  if(input.result&&input.result!==v.end.status)throw Error('结果不一致 / Result mismatch');
  const sk=typeof input.id==='string'&&/^[a-z0-9-]{3,46}$/i.test(input.id)?input.id:'single';
  const notes=Array.isArray(input.assists)?input.assists.filter(a=>Array.isArray(a)&&Number.isInteger(a[0])&&a[0]>=0&&a[0]<=24&&['undo','hint','restart','forecast'].includes(a[1])).slice(0,128).map(a=>[a[0],a[1]]):[];
  const par=int(input.par??spec.limit,1,spec.limit,'三星步数 / Par');
  const record={id:sk,rules:RULES,kind,level:id,spec,commands:[...input.commands],assists:notes,result:v.end.status,par,
    ended:Number.isSafeInteger(input.ended)&&input.ended>=0&&input.ended<4133980800000?input.ended:0};
  return {record,L,...v};
}
export function rawRecord(t){
  const {record:r,end:s,L,events}=t;
  return {id:r.id,level:r.level,result:s.status,won:+(s.status==='won'),turns:s.turn,hp:s.hp,at:s.at,lights:bitCount(s.lit),required:L.lights.length,
    first:events.find(x=>x.got)?.next.turn??null,collectedAt:events.find(x=>x.next.lit===L.all)?.next.turn??null,
    firstHarm:events.find(x=>x.harm)?.next.turn??null,damage:events.reduce((x,f)=>x+f.harm,0),boosts:events.filter(x=>x.boosted).length,
    blocked:events.reduce((x,f)=>x+f.shots-f.harm,0),hits:events.reduce((x,f)=>x+f.dealt,0),steps:events.reduce((x,f)=>x+f.path.length,0),
    revisited:s.turn+1-new Set(t.states.map(v=>v.at)).size,pearls:earnings(L,s),chest:s.loot};
}
export function listLog(){
  const records=[];
  try {
    const ks=Object.keys(localStorage).filter(k=>k.startsWith(keys.log)).sort().reverse().slice(0,150);
    for(const key of ks) {
      try{const r=trial(getStore(key),true);if(keys.log+r.record.id===key)records.push(r)}catch{}
    }
  }catch{}
  return records.sort((a,b)=>b.record.ended-a.record.ended);
}
export function storeLog(input){
  const {record}=trial(input,true);
  if(!setStore(keys.log+record.id,record))return false;
  try{
    const ks=Object.keys(localStorage).filter(k=>k.startsWith(keys.log)).sort().reverse();
    for(const k of ks.slice(120))drop(k);
  }catch{}
  return true;
}
export function removeLog(){try{Object.keys(localStorage).filter(k=>k.startsWith(keys.log)).forEach(drop)}catch{}}
export function publicPart(r) {
  const {rules,kind,level,spec,commands,par}=trial(r).record;
  return {rules,kind,level,spec,commands,par};
}
export function token(record){
  return btoa(JSON.stringify(publicPart(record))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function fromToken(s){
  if(!/^[a-z0-9_-]{1,2800}$/i.test(s))throw Error('分享码无效 / Invalid code');
  return trial(JSON.parse(atob(s.replace(/-/g,'+').replace(/_/g,'/')))).record;
}
export function urlFor(page='',hash='') {
  const link=new URL('../'+page,import.meta.url);
  if(hash)link.hash=hash;
  return link.href;
}
export function download(name,val,type='application/json;charset=utf-8'){
  const b=val instanceof Blob?val:new Blob([typeof val==='string'?val:JSON.stringify(val,null,2)],{type});
  const url=URL.createObjectURL(b),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function csvCell(v){
  if(v===undefined||v===null)return '';
  let s=String(v).replace(/\x00/g,'');
  if(typeof v==='string'&&/^[\s\u200B-\u200F\uFEFF]*[=+\-@]/.test(s))s="'"+s;
  return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
}
export const csv=rows=>'\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
export function safeText(v){
  return String(v??'').replace(/[<>&"']/g,r=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[r]));
}
export async function copyLink(text) {
  try{await navigator.clipboard.writeText(text);return true}catch{return false}
}
