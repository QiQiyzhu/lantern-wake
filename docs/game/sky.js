import {seeded} from '../lib/sea.js';
export function createSky(canvas,opts){
  const ctx=canvas.getContext('2d');const f=seeded(51553);
  let w=1,h=1,stamp=0,mode='home',raf;
  const dots=Array.from({length:84},()=>[f(),f(),.4+f(),f()*6,.55+f()*1.2]);
  function resize(){
    const scale=Math.min(1.5,devicePixelRatio||1);
    w=canvas.clientWidth;h=canvas.clientHeight;
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
  }
  function tick(time){
    if(opts.reduce||document.hidden){ctx.clearRect(0,0,w,h);raf=0;return}
    raf=requestAnimationFrame(tick);
    if(time-stamp<40)return;
    stamp=time;let t=time*.001;
    ctx.clearRect(0,0,w,h);
    for(let j=0;j<dots.length;j++){
      let [x,y,s,a,speed]=dots[j];
      if(mode==='play'&&j>=27)break;
      const X=(x+.011*Math.sin(t*.6+a))*w,Y=((y+2-(t*speed*.018)%1)%1)*h;
      ctx.globalAlpha=.37+.29*Math.sin(a+t*1.1);
      if(j<8&&mode==='home'&&x>.35){
        const r=s*(w>800?5:3);
        const g=ctx.createRadialGradient(X,Y,0,X,Y,r*2.6);
        g.addColorStop(0,'rgba(255,216,124,.5)');g.addColorStop(1,'rgba(255,118,12,0)');
        ctx.fillStyle=g;ctx.fillRect(X-r*3,Y-r*3,r*6,r*6);
        ctx.save();ctx.translate(X,Y);ctx.rotate(.18*Math.sin(t*.48+1.1*j));
        ctx.fillStyle='#ffd77a';ctx.beginPath();ctx.moveTo(-r*.68,-r*.82);ctx.lineTo(r*.68,-r*.82);ctx.lineTo(r*.44,r*.71);ctx.lineTo(-r*.42,r*.71);ctx.fill();ctx.restore();
      }else{
        ctx.fillStyle=j%3===0?'#85ffff':'#ffe8a3';ctx.beginPath();ctx.arc(X,Y,s*(mode==='home'?1.38:1),0,2*Math.PI);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
  }
  function run(next=mode) {mode=next;if(!raf&&!opts.reduce)raf=requestAnimationFrame(tick)}
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>run());
  resize();run();
  return {run};
}
