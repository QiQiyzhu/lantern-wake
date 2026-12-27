// Build an offline HTML from the exact CSS, rules and artwork used on the site.
// Usage from project root: node studies/playable.js [out.html] [zh|en] [0|1] [goal|question]
import {readFileSync,writeFileSync} from 'node:fs';
import {sourceFiles,artFiles,freshDraft,prepareBuild,assemble} from '../docs/lib/creative.js';
import {resolve} from 'node:path';
export function build(lang='zh',scene=0,key='goal'){
  const root=new URL('../docs/',import.meta.url);
  const raw=Object.fromEntries(sourceFiles.map(n=>[n,readFileSync(new URL(n,root),'utf8')]));
  const media=Object.fromEntries(artFiles.map(n=>[n,'data:image/webp;base64,'+readFileSync(new URL(n,root)).toString('base64')]));
  if(!['zh','en'].includes(lang)||![0,1].includes(scene)||!['goal','question'].includes(key))throw Error('Expected zh|en 0|1 goal|question');
  return assemble(prepareBuild(raw,media),freshDraft(lang,scene,key),freshDraft(lang==='zh'?'en':'zh',scene,key));
}
if(import.meta.main){
  const [out='lantern-fair.html',lang='zh',scene='0',key='goal']=process.argv.slice(2);
  if(!/\.html$/i.test(out))throw Error('Use an .html output');
  const html=build(lang,+scene,key),bytes=Buffer.byteLength(html);
  if(bytes>2000000)throw Error('Build larger than internal budget');
  writeFileSync(resolve(out),html,{flag:'wx'});
  console.log(lang,scene,key,bytes,'bytes');
}
