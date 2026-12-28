// Standalone model binding. Browser workers and the Node test use identical code.
export const slots=2529, width=44, names=['dense','transpose','skip','float','quant'];
export function pack(net,rows,encode){
  if(!net||net.width!==width||!Array.isArray(net.layers)||net.layers.length!==3)throw Error('shape');
  const params=[];
  for(const [i,l] of net.layers.entries()){
    const m=i===2?1:32,n=i===0?width:32;
    if(l.b.length!==m||l.w.length!==m||!l.w.every(a=>a.length===n))throw Error('layer shape');
    for(const a of l.w)params.push(...a);
    params.push(...l.b);
  }
  if(params.length!==slots||!params.every(v=>Number.isFinite(v)&&Math.abs(v)<=100))throw Error('invalid model');
  if(!rows.length||rows.length>20480)throw Error('size');
  const x=new Uint8Array(width*rows.length);
  let zeros=0;
  rows.forEach((r,i)=>{
    const a=encode(r);
    if(a.length!==width)throw Error('input width');
    for(let j=0;j<width;j++){
      if(!Number.isInteger(a[j])||a[j]<0||a[j]>7)throw Error('bad input');
      if(!a[j])zeros++;
      x[width*i+j]=a[j];
    }
  });
  return {params:new Float64Array(params),x,n:rows.length,zeros};
}
export async function bind(bytes,p){
  const module=await WebAssembly.compile(bytes);
  if(WebAssembly.Module.imports(module).length)throw Error('unexpected dependency');
  const m=(await WebAssembly.instantiate(module)).exports;
  if(m.capacity()!==20480||!p.n||p.n>m.capacity()||p.params.length!==slots||p.x.length!==p.n*width)
    throw Error('unsupported dataset');
  const buf=m.memory.buffer, params=new Float64Array(buf,m.weights(),slots);
  const x=new Uint8Array(buf,m.inputs(),p.x.length),out=new Float64Array(buf,m.outputs(),p.n);
  params.set(p.params); x.set(p.x);
  if(m.prepare(p.n)!==p.n)throw Error('prepare');
  function sweep(mode,batch=p.n){
    if(!Number.isInteger(batch)||batch<1||batch>p.n||!Number.isInteger(mode)||!names[mode])throw Error('batch');
    const n=p.n;
    for(let i=0;i<n;i+=batch){
      const r=Math.min(n-i,batch);
      if(m.run(mode,i,r)!==r)throw Error('kernel rejected request');
    }
    return out;
  }
  return {sweep,out,m,x,params};
}
export const score=z=>Math.round(10000/(1+Math.exp(-z)));
export function compare(rows,values,cut,margin){
  if(values.length!==rows.length)throw Error('output length');
  const report={changed:0,max:0,total:0,warnFlips:0,routeFlips:0,decisionFlips:0,harmed:0,helped:0,routed:0,fn:0,fp:0,examples:[]};
  const triage=s=>Math.abs(s-cut)<=margin;
  const examples=[];
  rows.forEach((r,i)=>{
    if(!Number.isFinite(values[i]))throw Error('nonfinite');
    const ref=r.score,s=score(values[i]),d=Math.abs(ref-s),y=r.extra>0;
    if(!Number.isInteger(ref)||ref<0||ref>10000)throw Error('reference score');
    const w=s>=cut,wr=ref>=cut,g=triage(s),gr=triage(ref),final=g?y:w,prior=gr?y:wr;
    report.changed+=+(d>0);report.max=Math.max(report.max,d);report.total+=d;
    report.warnFlips+=+(w!==wr);report.routeFlips+=+(g!==gr);report.decisionFlips+=+(final!==prior);
    report.harmed+=+(prior===y&&final!==y);report.helped+=+(prior!==y&&final===y);
    report.routed+=+g;report.fp+=+(final&&!y);report.fn+=+(!final&&y);
    if(w!==wr||g!==gr||final!==prior)examples.push({i,ref,s,wr,w,gr,g,prior,final,y});
  });
  const pick=(identify)=>{const a=examples.find(v=>!report.examples.includes(v)&&identify(v));if(a)report.examples.push(a)};
  pick(v=>v.final!==v.prior&&v.final!==v.y);
  pick(v=>v.final!==v.prior&&v.final===v.y);
  pick(v=>v.wr!==v.w&&v.prior===v.final);
  pick(v=>v.gr!==v.g&&v.prior===v.final);
  return report;
}
export function preflight(api,rows,cut,margin){
  const all=names.map((_,k)=>{
    const logits=api.sweep(k).slice(),report=compare(rows,logits,cut,margin);
    if(k<3&&report.changed)throw Error('score mismatch');
    return {logits,report};
  });
  for(const k of [1,2])if(all[k].logits.some((v,i)=>v!==all[0].logits[i]))throw Error('arithmetic mismatch');
  return all;
}
export function stats(v){
  if(v.length===0||!v.every(t=>Number.isFinite(t)&&t>=0))throw Error('timings');
  const a=v.slice().sort((x,y)=>x-y);
  return {median:a[Math.floor(a.length/2)],p95:a[Math.ceil(.95*a.length)-1],lo:a[0],hi:a.at(-1)};
}
// One sample covers every case once. Interleave variants; rotate the starting order.
export function measure(api,batch,rounds,emit=()=>{},clock=()=>performance.now()){
  if(!Number.isInteger(rounds)||rounds<5||rounds>51)throw Error('rounds');
  const times=Array.from({length:4},()=>[]);
  let check=0;
  const total=4*(rounds+2);
  for(let cycle=0;cycle<rounds+2;cycle++)for(let i=0;i<4;i++){
    const mode=(cycle+i)%4,start=clock(),out=api.sweep(mode,batch),delta=clock()-start;
    if(cycle>=2)times[mode].push(delta);
    check+=out[(cycle*563+i*127)%out.length];
    emit(4*cycle+i+1,total);
  }
  if(!Number.isFinite(check))throw Error('invalid sample');
  return {rounds,batch,times,summary:times.map(stats)};
}
