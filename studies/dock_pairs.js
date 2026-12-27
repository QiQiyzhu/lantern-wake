// Census, not a sample of users. No traffic or human choices in this report.
import {routes,fairGraph,keyOf,orderImpact} from '../docs/lib/festival.js';
import {compareDocks} from '../docs/lib/docks.js';
import assert from 'node:assert/strict';
export function enumerate(){
  const rows=[];
  for(let id=0;id<routes.length;id++){
    const g=fairGraph(id);
    for(let i=0;i<g.states.length;i++){
      const s=g.states[i];
      for(const {a,j} of g.edges[i]){
        const impact=orderImpact(s,a,g);if(!impact)continue;
        assert.equal(impact.committed,g.dist[j]+1);
        rows.push([id+1,keyOf(s),impact.piece,impact.remaining,impact.committed]);
      }
    }
  }
  return rows.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1],'en')||a[2]-b[2]);
}
export function classify(rows){
  const buckets=new Map();
  for(const [route,key,piece,min,after] of rows){
    const [stage,pier,items]=key.split(':');
    const k=[route,stage,items,piece].join('/');
    if(!buckets.has(k))buckets.set(k,[]);
    buckets.get(k).push({pier,min,after,extra:after-min});
  }
  const pairs=[...buckets].filter(([,rows])=>rows.length>1);
  const vary=pairs.filter(([,v])=>new Set(v.map(x=>x.extra)).size>1);
  const change=vary.filter(([,v])=>v.some(x=>!x.extra)&&v.some(x=>x.extra>0));
  return {total:rows.length,groups:buckets.size,multiple:pairs.length,different:vary.length,
    binary:change.length,binaryRows:change.reduce((s,[,v])=>s+v.length,0),flips:Object.fromEntries(change)};
}
if(import.meta.main){
  const data=enumerate();
  if(process.argv.includes('--dump'))console.log(JSON.stringify(data));
  else{
    const r=classify(data);
    console.log(JSON.stringify(r,null,1).slice(0,2200));
    for(const c of compareDocks())console.log(c.s.board.join(''),c.s.pier,c.conch.total,c.koi.total);
  }
}
