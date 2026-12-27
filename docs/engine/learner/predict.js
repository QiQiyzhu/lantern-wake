// Standalone inference, shared by Node verification and the browser.
export function readCases(csv){
 const [head,...lines]=csv.trim().split(/\r?\n/);
 if(head!=='family,schedule,sent,west,east,board,merge,remaining,extra,rule,score,partial')throw Error('Unexpected column order');
 return lines.map((line,i)=>{
  const [family,schedule,sent,w,e,board,merge,d,extra,rule,score,partial]=line.split(',');
  if(!/^\d{8}$/.test(schedule)||!/^[1-8]{2,7}$/.test(board))throw Error('Invalid case');
  return {index:i,id:+family,schedule,sent:+sent,pier:[+w,+e],board:[...board.padEnd(7,'0')].map(Number),
    x:+merge,d:+d,extra:+extra,rule:+rule,score:+score,partial:+partial};
 });
}
export const pending=r=>[r.schedule.slice(r.pier[0],4),r.schedule.slice(4+r.pier[1])];
export function input(r,packs){
 const v=Array(12).fill(0);
 v[0]=r.sent-1;
 v[1+(r.x-1)%4]=1;
 const pos=x=>r.x<=4?x-1:(x+3)%8;
 for(const x of r.board)if(x)v[4+pos(x)]++;
 const rem=pending(r).map(part=>{
  const lane=Array(16).fill(0);
  for(let i=0;i<part.length;i++){
   for(const piece of packs[+part[i]]){
    const idx=pos(piece);
    lane[i*4+(idx>=4?idx-2:idx)]++;
   }
  }
  return lane;
 });
 if(rem[0].join('')>rem[1].join(''))rem.reverse();
 return v.concat(...rem);
}
export function predict(net,v){
 let a=v.slice(0,net.width);
 for(const layer of net.layers){
  a=layer.w.map((w,i)=>{
   let sum=layer.b[i];
   for(let j=0;j<w.length;j++)sum+=w[j]*a[j];
   return layer.w.length===1?sum:Math.max(0,sum);
  });
 }
 return Math.round(10000/(1+Math.exp(-a[0])));
}
export function calculate(rows,field,cut,margin){
 let tp=0,fp=0,tn=0,fn=0,routed=0;
 for(const r of rows){
  const y=r.extra>0;
  const go=field==='oracle'||((field==='score'||field==='partial')&&Math.abs(r[field]-cut)<=margin);
  if(go)routed++;
  const warn=go?y:field==='order'?!!r.rule:field==='never'?false:field==='always'?true:r[field]>=cut;
  if(warn){if(y)tp++;else fp++}else if(y)fn++;else tn++;
 }
 const n=rows.length;
 return {tp,fp,tn,fn,n,routed,cost100:(3*fn+fp)*100/n};
}
export function verifyMove(row,g,keyOf){
 const i=g.keys.get(keyOf(row));
 if(i===undefined)throw Error('Unreachable case');
 const e=g.edges[i].find(e=>e.a[0]==='pair'&&g.states[i].board[e.a[1]]===row.x);
 if(!e)throw Error('Invalid move');
 const before=g.dist[i],after=e.cost+g.dist[e.j];
 if(before!==row.d||after-before!==row.extra)throw Error('Search result differs from dataset');
 return {i,j:e.j,before,after};
}
