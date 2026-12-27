import {test} from 'node:test';
import A from 'node:assert/strict';
import fs from 'node:fs';
const report=JSON.parse(fs.readFileSync(new URL('../docs/data/render.json',import.meta.url),'utf8'));
const stats=a=>{
  const sorted=[...a].sort((x,y)=>x-y),n=a.length,q=p=>sorted[Math.ceil(p*n)-1];
  return {p50:q(.50),p95:q(.95),max:sorted.at(-1),n};
};
test('LW-R1 recomputes the frozen raster comparison from balanced raw samples',()=>{
  const {raw,tally,summary,width,height,frames,blocks}=report;
  A.equal(raw.length,192);A.equal(raw.length,blocks);A.equal(tally.verified,blocks);
  A.equal(tally.pixels,width*height*blocks);
  A.equal(raw.reduce((n,o)=>n+o.mismatch,0),tally.mismatch);A.equal(tally.mismatch,0);
  for(const mode of ['layer','direct']){
    const seen=new Map();
    for(const r of raw){
      A.equal(r[mode].length,frames);A.ok(r[mode].every(n=>n>=0));
      if(r.first!==mode)continue;
      const key=[r.id,r.scene].join('/');seen.set(key,1+(seen.get(key)||0));
    }
    A.equal(seen.size,48);A.ok([...seen.values()].every(x=>x===2));
    const m=summary.find(s=>s.mode===mode);
    A.deepEqual(m.all,stats(raw.flatMap(r=>r[mode])));
    A.deepEqual(m.cold,stats(raw.map(r=>r[mode][0])));
    A.deepEqual(m.warm,stats(raw.flatMap(r=>r[mode].slice(1))));
  }
});
