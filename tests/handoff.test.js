import test from 'node:test';
import assert from 'node:assert/strict';
import {screens,fingerprint,recordStatus,reportKind,compareFiles,uploadLimit} from '../docs/lib/handoff.js';
const data='龙船上的灯';
const playable=(text=data,name='one.html')=>new File([text],name,{type:'text/html'});
const stamp=await fingerprint(await playable().arrayBuffer());
function fixture(){
  const self={pass:true,bytes:playable().size};
  const cases=[0,1].flatMap(scene=>Array.from({length:6},(_,i)=>({ok:true,name:'case-'+i,scene})));
  const layouts=['zh','en'].flatMap(lang=>screens.map(([w,h])=>({w,h,lang,pass:true})));
  return {kind:reportKind,build:{scope:'TL-PLAY-1 / local preview',defaultLanguage:'zh',pass:true,self,rules:{pass:true,cases},layouts,sha256:stamp}};
}
const proof=(r=fixture())=>new File([JSON.stringify(r)],'receipt.json');
test('TL-QA-1 compares exact UTF-8 bytes even after renaming or reversing selection',async()=>{
  const doc=playable(data,'another.HTML');
  const r=await compareFiles([proof(),doc]);
  assert.equal(r.ok,true);assert.equal(r.digest,stamp);assert.equal(r.expected,doc.size);
});
test('TL-QA-1 marks same-size edits as different',async()=>{
  const r=await compareFiles([playable('龙船上的船'),proof()]);
  assert.equal(r.ok,false);assert.equal(r.bytes,r.expected);assert.notEqual(r.digest,stamp);
});
test('TL-QA-1 rejects malformed, failed and incomplete records',()=>{
  assert.equal(recordStatus(fixture()),'');
  for(const mutate of [
    g=>g.pass=false,g=>g.layouts.pop(),g=>g.layouts[4]=g.layouts[0],g=>g.layouts[0].pass=false,
    g=>g.self.bytes=-2,g=>g.rules.cases.pop(),g=>g.rules.cases[3].ok=false,g=>g.rules.cases[2]=g.rules.cases[0],
    g=>g.sha256=null,g=>g.self.pass=false,g=>g.defaultLanguage='unknown'
  ]){
    const rec=fixture();mutate(rec.build);assert.ok(recordStatus(rec));
  }
});
test('TL-QA-1 rejects missing files, wrong formats and oversized files before reading',async()=>{
  for(const files of [[],[proof(),proof()],[proof(),playable(),'oops'],[proof(),{name:'a.html',size:uploadLimit+1}],
    [new File(['{'],'unknown.json'),playable()],[playable(),new File(['x'],'no.log')]]){
    await assert.rejects(compareFiles(files));
  }
});
