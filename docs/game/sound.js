import {CLIPS} from '../lib/clips.js';
const url=k=>new URL('../assets/'+k+'.mp3',import.meta.url).href;
let audio=null,track='',ctx=null,fx=null,downloading=false;
export function createSound(opts){
  let desired='harbour',awakened=false;
  const sync=()=>{
    if(!opts.sound||!awakened||document.hidden||!opts.music) {
      audio?.pause();return;
    }
    if(!audio||track!==desired){
      audio?.pause();
      track=desired;audio=new Audio(url(desired));audio.loop=true;audio.preload='auto';
    }
    audio.volume=opts.music/100*.42;
    if(audio.paused)audio.play().catch(()=>{});
  };
  const warm=async()=>{
    awakened=true;
    if(!opts.sound)return;
    try{
      if(!ctx)ctx=new(window.AudioContext||window.webkitAudioContext)();
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      if(!fx&&!downloading){
        downloading=true;
        fetch(url('fx')).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(v=>{fx=v}).catch(()=>{}).finally(()=>{downloading=false});
      }
    }catch{}
    sync();
  };
  function one(k,amp=1,rate=1,delay=0,pan=0){
    if(!opts.sound||!fx||!ctx||document.hidden||!opts.fx)return;
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=fx;src.playbackRate.value=rate;
    gain.gain.value=Math.min(.85,amp*.74*opts.fx/100);
    src.connect(gain);
    if(pan&&ctx.createStereoPanner){
      const stereo=ctx.createStereoPanner();stereo.pan.value=pan;gain.connect(stereo).connect(ctx.destination);
    }else gain.connect(ctx.destination);
    const [a,b]=CLIPS[k];
    src.start(ctx.currentTime+delay,a,b);
  }
  function cue(k) {
    if(k==='win'){[1,1.25,1.5].forEach((v,j)=>one('bright',.42,v,.09*j));one('lamp',.58,1,.3)}
    else if(k.startsWith('merge')){const j=Number(k.slice(5));one('pop',.32,.78);one('bright',.44,[1,1,.84,1,1.26][j],.045);if(j===4)one('lamp',.52,1.28,.14)}
    else if(k==='fail'){one('impact',.55,.7);one('pop',.35,.75,.26)}
    else if(k==='turn')one('ocean',.38,1.72);
    else if(k==='collect')one('lamp',.65,1.14,.16);
    else if(k==='shot')one('impact',.58,1.24,.24);
    else if(k==='hit')one('impact',.67,.73,.34);
    else if(k==='surge'){one('bright',.45,.67);one('ocean',.45,1.3)}
    else if(k==='undo')one('pop',.45,.72);
    else if(k==='page')one('open',.24,1.4);
    else if(k==='button')one('pop',.38,1.21);
  }
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>audio?.pause());
  window.addEventListener('pageshow',sync);
  window.addEventListener('pointerdown',warm,{passive:true});
  window.addEventListener('keydown',warm);
  return {warm,sync,cue,theme(v){desired=v;sync()}};
}
