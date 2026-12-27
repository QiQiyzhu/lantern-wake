import {paint,spritesLoaded} from '../lib/board.js';
import {compile,initial,legal,preview} from '../lib/sea.js';
import {LEVELS} from '../lib/charts.js';

// Same rendering code and time, one difference: static shelf reuse.
// Every run has one invalidation and seven subsequent paints per benchmark block.
// 1 x 1 readback is included as an explicit synchronization point. Compare full
// frames after measurement to avoid giving either path a readback advantage.
const width=512,height=480,frames=8;
function surface(){
  const el=document.createElement('canvas');
  el.width=width;el.height=height;
  const ctx=el.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('浏览器不支持画布');
  return ctx;
}
function percentile(x,n){return x.slice().sort((a,b)=>a-b)[Math.ceil(n*x.length)-1]}
function metrics(t){return {p50:percentile(t,.50),p95:percentile(t,.95),max:Math.max(...t),n:t.length}}
function delta(a,b){
  let mismatch=0,peak=0,diff=0;
  for(let i=0;i<a.length;i+=4){
    let m=0;
    for(let j=i;j<i+4;j++){
      const d=Math.abs(a[j]-b[j]);if(d>m)m=d;diff+=d;
    }
    if(m){mismatch++;if(m>peak)peak=m}
  }
  return {mismatch,peak,diff};
}
function stimulus(r){
  const id=r%12,L=compile(LEVELS[id].spec),s=initial(L),turn=Math.floor(r/12);
  const move=legal(L,s)[0],detail=preview(L,s,move);
  const scene=turn%4;
  const opts=Array.from({length:frames},(_,j)=>({
    hover:scene===1?move:null,
    boost:scene===2&&s.energy===2,forecast:scene===2,ink:scene===2,
    move:scene===3?{p:(j+1)/frames,detail,a:move}:null
  }));
  return {id:id+1,L,s,opts,turn};
}
export async function renderCheck({cycles=1,progress=()=>{},aborted=()=>false}={}){
  if(await spritesLoaded===false)throw Error('绘制素材尚未加载，请联网刷新或使用离线包后重试。');
  if(!Number.isInteger(cycles)||cycles<1||cycles>6)throw Error('超出测试长度');
  const ctx=[surface(),surface()],raw=[],n=48*cycles;
  const tally={pixels:0,mismatch:0,maxDelta:0,abs:0,verified:0},timeline=[[],[]],cold=[[],[]],warm=[[],[]];
  for(let j=-8;j<n;j++){
    if(aborted())throw Error('已停止本轮测试。');
    const index=j<0?-j-1:j;
    const {id,L,s,opts,turn}=stimulus(index%48);
    const order=(index+Math.floor(index/12)+Math.floor(index/48))%2?[1,0]:[0,1];
    const elapsed=[[],[]];
    for(const side of order){
      const c=ctx[side];
      for(let k=0;k<frames;k++){
        const o={...opts[k],cacheTiles:!!side};
        const t=performance.now();
        paint(c,width,height,L,s,o,1+k/17);
        c.getImageData(width>>1,height>>1,1,1);
        elapsed[side].push(performance.now()-t);
      }
    }
    if(j<0)continue;
    // Compare each terminal image, including frames after cache invalidation.
    const diff=delta(...ctx.map(c=>c.getImageData(0,0,width,height).data));
    tally.pixels+=width*height;tally.mismatch+=diff.mismatch;tally.abs+=diff.diff;
    tally.maxDelta=Math.max(tally.maxDelta,diff.peak);tally.verified++;
    for(const side of [0,1]){
      timeline[side].push(...elapsed[side]);cold[side].push(elapsed[side][0]);warm[side].push(...elapsed[side].slice(1))
    }
    raw.push({id,scene:turn,first:order[0]?'layer':'direct',direct:elapsed[0],layer:elapsed[1],mismatch:diff.mismatch,peak:diff.peak});
    progress(j+1,n);
    if(j%2===1)await new Promise(resolve=>setTimeout(resolve,0));
  }
  return {spec:'LW-R1',width,height,frames,blocks:n,summary:timeline.map((a,i)=>({mode:i?'layer':'direct',all:metrics(a),cold:metrics(cold[i]),warm:metrics(warm[i])})),tally,raw};
}
