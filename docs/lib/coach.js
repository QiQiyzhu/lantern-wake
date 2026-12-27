import {openFair,craft,decisions,orderImpact,nextWork,done,keyOf} from './festival.js';

// Reproduce the original shortest-path tie rule for comparison on the study page.
export function earlierHint(s,g){
  const i=g.keys.get(keyOf(s));
  if(done(s)||i===undefined||!Number.isFinite(g.dist[i]))return null;
  return decisions(s,g.allowSplit).find(a=>{
    const v=craft(s,a),j=g.keys.get(keyOf(v));
    return v.spent-s.spent+g.dist[j]===g.dist[i];
  });
}
export function coachReplay(id,g,old=false){
  let s=openFair(id),warnings=0;
  const frames=[{s,a:null,hit:null,warnings}];
  while(!done(s)&&frames.length<64){
    const a=old?earlierHint(s,g):nextWork(s,g).a;
    const hit=orderImpact(s,a,g),piece=s.board[a[1]];
    if(hit)warnings++;
    const before=s;
    s=craft(s,a);frames.push({s,a,piece,hit,warnings,before});
  }
  if(!done(s))throw Error('Hint replay did not finish');
  return frames;
}
