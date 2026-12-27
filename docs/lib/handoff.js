// Local comparison for a binary hand-off. The selected playable is never rendered.
export const reportKind='TL-QA-1';
export const uploadLimit=2000000;
export const screens=[[320,568],[390,844],[568,320],[844,390]];
export async function fingerprint(data){
  if(!globalThis.crypto?.subtle)throw Error('此浏览器无法计算文件摘要，请用本机文件或 HTTPS 版本。');
  const a=await globalThis.crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join('');
}
export function recordStatus(rec){
  if(rec?.kind!==reportKind||rec?.build?.scope!=='TL-PLAY-1 / local preview')return '请选择工坊下载的验收记录 JSON。';
  const g=rec.build;
  if(!g.sha256||typeof g.sha256!=='string'||!/^[0-9a-f]{64}$/.test(g.sha256))return '记录没有完整的文件摘要，请重新检查并下载。';
  if(g.pass!==true)return '这份记录显示检查未通过，请修正后再导出。';
  const counts=g.self,rules=g.rules?.cases,ls=g.layouts;
  const goodSize=counts?.pass===true&&Number.isSafeInteger(counts.bytes)&&counts.bytes>0&&counts.bytes<=uploadLimit;
  const goodRules=g.rules?.pass===true&&Array.isArray(rules)&&rules.length===12&&rules.every(x=>x?.ok===true)&&
    [0,1].every(n=>new Set(rules.filter(x=>x.scene===n&&x.name).map(x=>x.name)).size===6);
  const goodLayout=Array.isArray(ls)&&ls.length===2*screens.length&&['zh','en'].every(lang=>screens.every(
    ([w,h])=>ls.some(x=>x?.lang===lang&&x.w===w&&x.h===h&&x.pass===true)));
  if(!goodSize||!goodRules||!goodLayout||!['zh','en'].includes(g.defaultLanguage))return '检查项缺失或不一致，请重新运行检查。';
  return '';
}
export async function compareFiles(files){
  const docs=Array.from(files);
  const report=docs.find(f=>/\.json$/i.test(f.name)),copy=docs.find(f=>/\.html$/i.test(f.name));
  if(docs.length!==2||!report||!copy)throw Error('请同时选择一个 HTML 和一份验收记录 JSON。');
  if(report.size>50000||copy.size>uploadLimit)throw Error('文件超过工坊的交付大小限制。');
  let rec;
  try{rec=JSON.parse(await report.text())}catch{throw Error('验收记录无法读取。请重新选择 JSON 文件。')}
  const error=recordStatus(rec);
  if(error)throw Error(error);
  const digest=await fingerprint(await copy.arrayBuffer());
  const b=rec.build;
  return {ok:copy.size===b.self.bytes&&digest===b.sha256,bytes:copy.size,expected:b.self.bytes,digest,stamp:b.sha256};
}
