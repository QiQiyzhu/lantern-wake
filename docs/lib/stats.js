import {seeded} from './sea.js';
export const div=(a,n)=>n>0?a/n:null;
export function percentile(sorted,p){
  if(!sorted.length)return null;
  const ix=(sorted.length-1)*p,lo=Math.floor(ix),hi=Math.ceil(ix);
  return sorted[lo]+(sorted[hi]-sorted[lo])*(ix-lo);
}
export function bootstrap(blocks,n=2000,seed=82147){
  if(blocks.length<2)return null;
  const rand=seeded(seed),m=blocks.length, b=[];
  for(let k=0;k<n;k++){
    let total=0;
    for(let i=0;i<m;i++)total+=blocks[Math.floor(rand()*m)];
    b.push(total/m);
  }
  b.sort((a,b)=>a-b);
  return [percentile(b,.025),percentile(b,.975)];
}
export function accumulator(){return {n:0,wins:0,sinks:0,timeouts:0,trapped:0,lights:0,ready:0,pristine:0,turns:0,visits:0,boosts:0,pearls:0,damage:0}}
export function inc(s,r) {
  s.n++;s.wins+=r.won;s.sinks+=+(r.result==='sunk');s.timeouts+=+(r.result==='late');s.trapped+=+(r.result==='trapped');
  s.lights+=+(r.lights>0);s.ready+=+(r.lights===r.required);s.pristine+=+(r.won&&r.damage===0);
  s.turns+=r.turns;s.visits+=r.revisited;s.boosts+=r.boosts;s.pearls+=r.pearls;s.damage+=r.damage;
  return s;
}
export function rates(a){
  return {...a,win:div(a.wins,a.n),sunk:div(a.sinks,a.n),late:div(a.timeouts,a.n),meanTurns:div(a.turns,a.n),
    loads:div(a.ready,a.n),meanEarn:div(a.pearls,a.n),flawless:div(a.pristine,a.n)};
}
export function summarize(pairs,reps=0,seed=82147) {
  const a=accumulator(),b=accumulator(),blocks=new Map();
  let gained=0,lost=0;
  for(const row of pairs){
    inc(a,row.a);inc(b,row.b);
    const delta=row.b.won-row.a.won;
    if(delta>0)gained++;if(delta<0)lost++;
    if(reps){
      let item=blocks.get(row.seed);
      if(!item){item=[0,0];blocks.set(row.seed,item)}
      item[0]+=delta;item[1]++;
    }
  }
  let ci=null;
  if(reps&&blocks.size>1){
    const ns=new Set([...blocks.values()].map(x=>x[1]));
    if(ns.size===1)ci=bootstrap([...blocks.values()].map(([d,n])=>d/n),reps,seed);
  }
  return {a:rates(a),b:rates(b),n:a.n,gained,lost,delta:div(gained-lost,a.n),ci,blocks:blocks.size};
}
export function groupSummaries(pairs,key,reps=0){
  const out=new Map();
  for(const row of pairs){
    const k=row[key];
    if(!out.has(k))out.set(k,[]);
    out.get(k).push(row);
  }
  return [...out].map(([k,rows])=>({[key]:k,...summarize(rows,reps)})).sort((a,b)=>a[key]-b[key]);
}
// Two-sided normal tail. Used in a separate, independent-arm sample calculator, never on the paired scripts.
export function cdf(x) {
  const sign=x<0?-1:1, u=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*u);
  const err=1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-u*u);
  return .5*(1+sign*err);
}
export function wilson(x,n,z=1.95996398454) {
  if(!n)return null;
  const p=x/n,k=z*z,den=1+k/n,mid=(p+k/(2*n))/den,d=z*Math.sqrt((p*(1-p)+k/(4*n))/n)/den;
  return [Math.max(0,mid-d),Math.min(1,mid+d)];
}
export function independent(a,n,b,m,expected=.5){
  if(![a,n,b,m].every(Number.isSafeInteger)||n<=0||m<=0||a<0||b<0||a>n||b>m||!Number.isFinite(expected)||expected<=0||expected>=1)return null;
  const x=a/n,y=b/m,p=(a+b)/(n+m),delta=y-x;
  const se=Math.sqrt(p*(1-p)*(1/n+1/m)),z=se?Math.abs(delta)/se:0;
  const srm=Math.abs(n-(m+n)*expected)/Math.sqrt((n+m)*expected*(1-expected));
  const ai=wilson(a,n),bi=wilson(b,m);
  const ci=[delta-Math.hypot(y-bi[0],ai[1]-x),delta+Math.hypot(bi[1]-y,x-ai[0])];
  return {delta,ci,p:Math.min(1,2*(1-cdf(z))),srm:Math.min(1,2*(1-cdf(srm))),small:Math.min(n*p,n*(1-p),m*p,m*(1-p))<5};
}
export function planSample(p,delta){
  const q=p+delta,m=(p+q)/2;
  if(!Number.isFinite(p)||!Number.isFinite(delta)||Math.min(p,q)<=0||Math.max(p,q)>=1||!delta)return null;
  return Math.ceil(((1.95996398454*Math.sqrt(2*m*(1-m))+.84162123357*Math.sqrt(p*(1-p)+q*(1-q)))/delta)**2);
}
