import {GRID,N,cell,label,DIST,RAYS,legal,aim,preview,ready,danger,clamp} from './sea.js';
const TAU=Math.PI*2, PI=Math.PI,cos=Math.cos,sin=Math.sin;
const BASE=new URL('../assets/',import.meta.url);
let whaleArt;
const atlas=new Image();
atlas.src=new URL('atlas.webp',BASE).href;
export const spritesLoaded=atlas.decode().catch(()=>false);
// Artist's atlas, unmodified. Each box is specified in source pixels, never stretched.
export const SPRITES={
  ship:[42,29,366,380],port:[458,11,341,402],lamp:[892,37,286,369],
  tree:[62,434,329,381],rock:[424,439,400,365],chest:[872,431,343,385],
  squid:[32,848,342,370],crab:[419,865,390,340],warden:[831,824,404,411]
};
export function stamp(ctx,name,x,y,size,alpha=1,flip=false) {
  if(!atlas.complete||!atlas.naturalWidth)return;
  const box=SPRITES[name],k=size/Math.max(box[2],box[3]);
  ctx.save();ctx.globalAlpha*=alpha;ctx.translate(x,y);if(flip)ctx.scale(-1,1);
  ctx.drawImage(atlas,...box,-box[2]*k*.5,-box[3]*k*.5,box[2]*k,box[3]*k);ctx.restore();
}
export function iconCanvas(el,name) {
  const c=el.getContext('2d');const put=()=>{c.clearRect(0,0,el.width,el.height);stamp(c,name,el.width/2,el.height/2,el.width)};
  put();if(!atlas.complete)spritesLoaded.then(put);
}
function hex(c,x,y,r) {
  c.beginPath();
  for(let j=0;j<6;j++){
    const a=j*PI/3-PI/2,px=x+cos(a)*r,py=y+sin(a)*r;
    if(!j)c.moveTo(px,py);else c.lineTo(px,py);
  }
  c.closePath();
}
function dot(c,x,y,r,fill) {
  c.beginPath();c.arc(x,y,Math.max(.1,r),0,TAU);c.fillStyle=fill;c.fill();
}
function halo(c,x,y,r,rgb,power) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba('+rgb+','+power+')');g.addColorStop(.45,'rgba('+rgb+','+power*.52+')');g.addColorStop(1,'rgba('+rgb+',0)');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function line(c,from,to,color,width,dash=null){
  c.beginPath();c.moveTo(from.x,from.y);c.lineTo(to.x,to.y);
  c.strokeStyle=color;c.lineWidth=width;if(dash)c.setLineDash(dash);c.stroke();if(dash)c.setLineDash([]);
}
function oval(c,x,y,rx,ry,fill,stroke='',width=1) {
  c.beginPath();c.ellipse(x,y,Math.max(.25,rx),Math.max(.25,ry),0,0,TAU);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function roundBox(c,x,y,w,h,r,color) {
  c.fillStyle=color;c.beginPath();
  if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
  c.fill();
}
const scriptFont='system-ui,"Microsoft YaHei",sans-serif';
function caption(c,txt,x,y,pix,color,back='rgba(3,25,37,.92)') {
  c.save();c.font='700 '+pix+'px '+scriptFont;c.textAlign='center';c.textBaseline='middle';
  const pad=pix*.47,w=c.measureText(txt).width+pad*2,h=pix*1.46;
  if(back)roundBox(c,x-w/2,y-h/2,w,h,h*.37,back);
  c.fillStyle=color;c.fillText(txt,x,y+.25);c.restore();
}
export function boardLayout(w,h) {
  const u=Math.min(w/12.48,h/11.55);
  const points=GRID.map(z=>({x:w/2+u*z.x,y:h/2+u*(z.y+.12)}));
  return {u,points};
}
export function nearest(x,y,layout) {
  let ix=-1,best=layout.u*.98;
  layout.points.forEach((p,j)=>{const d=Math.hypot(x-p.x,y-p.y);if(d<best){best=d;ix=j}});
  return ix;
}
const lerp=(a,b,p)=>a+(b-a)*p,ease=x=>1-(1-x)**2.7;
function burst(c,p,u,time,col,n=22) {
  if(time<0||time>1)return;
  for(let j=0;j<n;j++) {
    const angle=j*2.39994,k=(.42+((j*97)%11)/10)*u,d=ease(time)*k;
    const x=p.x+cos(angle)*d, y=p.y+sin(angle)*d+u*.57*time*time;
    const r=clamp(u*.055,1.7,4)*(1-time*.91);
    c.globalAlpha=(1-time)**.6;
    dot(c,x,y,r,j%4===0?'#fff':col);
  }
  c.globalAlpha=1;
}
function drawRing(c,p,r,f,col,stroke=1.8) {
  c.lineWidth=stroke;c.strokeStyle=col;c.beginPath();c.arc(p.x,p.y,r,0,TAU*f);c.stroke();
}
// Only the current board gets a backing surface. In the shell all accepted
// moves return a new immutable state. Heatmaps and editors always use direct paint.
const waterLayers=new WeakMap();
function shelves(c,u,ps,avail,hazard,ink,opts){
  // Shallow tidal shelves, one per tile. Hatch and a warning marker remain in monochrome.
  for(const p of GRID){
    const i=p.id,{x,y}=ps[i],can=avail.includes(i),count=hazard[i];
    const fade=.5+.5*Math.sin(.48+p.q+p.r*.35), hot=opts.heat?.[i]||0;
    const accent=opts.boost?'#86ddff':'#85fbe5';
    hex(c,x,y,u*.965);c.fillStyle='rgba(0,11,20,.36)';c.fill();c.save();c.clip();
    const g=c.createLinearGradient(x,y-u,x,y+u);
    if(count&&!opts.heat){
      g.addColorStop(0,ink?'#874542':'rgba(190,55,71,.69)');g.addColorStop(1,'rgba(100,21,55,.81)');
    }else if(can){
      g.addColorStop(0,opts.boost?'rgba(64,174,219,.67)':'rgba(37,193,178,.58)');g.addColorStop(1,opts.boost?'rgba(16,69,120,.86)':'rgba(9,85,101,.9)');
    }else{
      g.addColorStop(0,'rgba(48,130,152,'+(.18+fade*.16)+')');
      g.addColorStop(1,'rgba(1,34,56,.66)');
    }
    c.fillStyle=g;c.fillRect(x-u,y-u,2*u,2*u);
    if(hot){c.fillStyle='rgba(255,110,57,'+(.16+.8*Math.sqrt(hot))+')';c.fillRect(x-u,y-u,2*u,2*u)}
    if(count&&!opts.heat){
      const gap=u*.30;
      for(let z=-6;z<6;z++)line(c,{x:x+z*gap-u,y:y+u},{x:x+z*gap+u,y:y-u},ink?'rgba(255,223,199,.33)':'rgba(255,179,158,.16)',u*.062);
    }
    c.restore();
    hex(c,x,y,u*.948);
    c.lineWidth=can?Math.max(1.3,u*.035):Math.max(1,u*.022);
    c.strokeStyle=count&&!opts.heat?can?'#ffb799':'rgba(248,126,127,.95)':can?accent:ink?'#78a9bd':'rgba(132,206,224,.43)';
    c.stroke();
    if(can&&count&&!opts.boost){hex(c,x,y,u*.861);c.setLineDash([3,4]);c.strokeStyle='rgba(255,238,192,.8)';c.stroke();c.setLineDash([])}
  }
}
function shore(c,w,h,L,s,opts,u,ps,avail,hazard,ink,time,playable){
  const cache=opts.cacheTiles&&!opts.edit&&!opts.heat;
  const scale=c.getTransform();
  const W=c.canvas.width,H=c.canvas.height;
  if(cache&&scale.a===scale.d&&!scale.e&&!scale.f&&!scale.b&&!scale.c&&W*H<=4800000){
    const last=waterLayers.get(c);
    const same=last&&last.L===L&&last.s===s&&last.ink===ink&&last.boost===!!opts.boost&&last.playable===playable&&
      last.w===w&&last.h===h&&last.W===W&&last.H===H&&last.scale===scale.a;
    const sheet=last?.sheet||document.createElement('canvas');
    if(!same){
      if(sheet.width!==W)sheet.width=W;
      if(sheet.height!==H)sheet.height=H;
      const b=sheet.getContext('2d',{willReadFrequently:!!c.getContextAttributes?.().willReadFrequently});
      b.setTransform(1,0,0,1,0,0);b.clearRect(0,0,W,H);
      b.setTransform(scale.a,0,0,scale.a,0,0);b.lineCap='round';b.lineJoin='round';
      shelves(b,u,ps,avail,hazard,ink,opts);
      waterLayers.set(c,{sheet,L,s,ink,boost:!!opts.boost,playable,w,h,W,H,scale:scale.a});
    }
    c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(sheet,0,0);c.restore();
  }else shelves(c,u,ps,avail,hazard,ink,opts);
  // These short ripples stay inside the inscribed circle. Lighting, ship,
  // attacks and tide remain animated independently of the cached layer.
  for(const p of GRID){
    const i=p.id,{x,y}=ps[i];
    if((hazard[i]&&!opts.heat)||opts.heat?.[i])continue;
    for(let j=0;j<3;j++){
      const phase=i*2.56+time*(.5+j*.22)+j;
      const a=(j-1)*.3;
      const px=x+cos(phase)*.37*u,py=y+(a+.08*sin(phase*1.14))*u;
      line(c,{x:px-u*.095,y:py},{x:px+u*.06,y:py},'rgba(135,240,255,'+(.055+.085*(.5+.5*sin(phase)))+')',Math.max(.65,u*.024));
    }

  }
}
export function paint(c,w,h,L,s,opts={},time=0) {
  if(w<5||h<5)return;
  c.clearRect(0,0,w,h);
  const {u,points:ps}=boardLayout(w,h),sm=u<32,tiny=u<21;
  const pulse=.5+.5*Math.cos(time*3.1), bob=Math.sin(time*2.6);
  const edit=!!opts.edit, mode=opts.boost?'boost':'normal', playable=opts.play!==false&&!edit&&s.status==='sailing'&&!opts.move;
  const avail=playable?legal(L,s,mode).map(aim):[],guide=opts.guide??-1;
  const d=opts.hover==null?null:preview(L,s,opts.hover);
  const hazard=danger(L,s),m=opts.move,route=opts.path||[];
  const at=ps[s.at];
  let sail={x:at.x,y:at.y},progress=0,active=s;
  if(m){
    progress=clamp(m.p,0,1);
    if(progress>.59)active=m.detail.next;
    sail.x=lerp(at.x,ps[m.detail.at].x,ease(Math.min(1,progress/.59)));
    sail.y=lerp(at.y,ps[m.detail.at].y,ease(Math.min(1,progress/.59)));
  }
  const goalReady=ready(L,active),ink=opts.ink||false;
  c.save();c.lineJoin='round';c.lineCap='round';
  shore(c,w,h,L,s,opts,u,ps,avail,hazard,ink,time,playable);
  if(route.length>1) {
    for(let i=1;i<route.length;i++){
      const a=ps[route[i-1]],b=ps[route[i]];
      if(!a||!b)continue;
      line(c,a,b,'rgba(131,241,235,.62)',Math.max(1.8,u*.042),[u*.10,u*.09]);
      dot(c,a.x,a.y,u*.056,'#7ae6d8');
    }
  }
  if(d) {
    const p=ps[d.at],shade=d.harm?'#ff9e85':'#ffedbb';
    hex(c,p.x,p.y,u*.925);c.fillStyle='rgba(255,228,165,.26)';c.fill();
    c.lineWidth=2.6;c.strokeStyle=shade;c.stroke();
    c.lineDashOffset=-time*u*.33;line(c,at,p,shade,Math.max(2,u*.045),[u*.13,u*.13]);c.lineDashOffset=0;
    for(const h of d.hits)line(c,p,ps[h.at],'#ffc67e',Math.max(1.75,u*.038),[u*.08,u*.1]);
  }
  if(opts.highlight!=null&&ps[opts.highlight]) {
    const p=ps[opts.highlight];hex(c,p.x,p.y,u*.91);
    c.lineWidth=2.2;c.strokeStyle='#fce795';c.stroke();
  }
  const port=ps[L.port];
  if(goalReady)halo(c,port.x,port.y,u*1.51,'255,216,115',.38+pulse*.2);
  if(playable&&avail.includes(guide)) {
    const p=ps[guide];
    halo(c,p.x,p.y,u*1.16,'236,228,148',.26);
    hex(c,p.x,p.y,u*(.82+(.04*pulse)));c.lineWidth=Math.max(1.8,u*.055);c.strokeStyle='#ffda82';c.stroke();
  }
  for(const p of GRID) {
    const i=p.id,{x,y}=ps[i],k=L.foe[i],enemy=k>=0&&active.health[k]>0;
    const can=avail.includes(i),mine=i===s.at,rock=L.rocks[i],light=!!(L.light[i]&~active.lit);
    const chest=i===L.chest&&!active.loot;
    let sprite='',size=1,offset=0;
    const wave=sin(time*2.2+p.x+p.y*.75);
    if(rock) {sprite=i%3===0?'rock':'tree';size=1.62;offset=-.12}
    if(i===L.port){sprite='port';size=1.97;offset=-.23}
    if(enemy){sprite=L.enemies[k].kind;size=sprite==='warden'?1.84:1.38;offset=wave*.038-.12}
    if(chest){sprite='chest';size=1.07;offset=wave*.048}
    if(light){
      sprite='lamp';size=1.28;offset=wave*.095-.08;
      halo(c,x,y-.12*u,1.03*u,'255,168,40',.5+.19*pulse);
      for(let j=0;j<3&&!tiny;j++){
        const z=(time*.27+i+j/3)%1;
        dot(c,x+u*(.52+.13*cos(j*2+i))*(j===1?-1:1),y+(1-z*2)*u,.65+.028*u*sin(PI*z),'rgba(255,219,121,'+sin(z*PI)+')');
      }
    }
    if(enemy)halo(c,x,y,.95*u,'219,70,112',.3);
    if(sprite){
      oval(c,x,y+u*.40,u*.58,u*.19,'rgba(1,12,26,.52)','rgba(167,237,238,.36)',.8);
      if(!light&&!chest)oval(c,x,y+u*.36,u*.73,u*.22,'','rgba(148,246,240,'+(.33+.11*wave)+')',1);
      stamp(c,sprite,x,y+offset*u,size*u,(i===L.port&&!goalReady?.79:1));
      if(enemy&&!opts.heat){
        const count=active.health[k],hit=d?.hits.find(t=>t.k===k);
        const gap=Math.min(u*.205,u*1.37/count),s0=x-gap*count*.5;
        roundBox(c,s0-1,y+.44*u,count*gap+2,Math.max(4,u*.185),2,'#122233');
        for(let j=0;j<count;j++){
          roundBox(c,s0+j*gap+.5,y+.44*u+1,gap-1,Math.max(2,u*.185-2),1.3,hit&&j>=hit.left?'#fff2b4':'#fa778c');
        }
      }
    }
    if(can&&!mine&&!sprite){
      const color=hazard[i]&&!opts.boost?'#ffddb1':opts.boost?'#c9f4ff':'#a3ffec';
      dot(c,x,y,u*.125,'#0f424c');
      dot(c,x,y,u*.084,color);drawRing(c,{x,y},u*(.17+.02*pulse),1,color,Math.max(1,u*.022));
    }
    if(can&&sprite) {
      const fill=guide===i?'#ffdf89':'#91ffeb';
      oval(c,x,y+u*.55,u*.48,u*.12,'','rgba(184,255,226,.88)',1.5);
      dot(c,x,y+u*.58,u*.076,fill);
    }
    if((opts.labels||edit)&&!tiny&&!mine){
      caption(c,label(i),x,y+u*.53,clamp(u*.275,8,12),'#e0fbff','rgba(0,25,42,.83)');
    }
    if(hazard[i]&&!opts.heat&&!mine&&!tiny){
      const q=hazard[i]>1?'×'+hazard[i]:'!';
      caption(c,q,x+.48*u,y-.46*u,clamp(u*.30,10,15),opts.boost?'#ccfcff':'#fff3d8',opts.boost?'#205770':'#a63242');
    }
    if(opts.heat&&opts.values?.[i]>0)caption(c,String(opts.values[i]),x,y+.22*u,clamp(u*.4,9,15),'#fff');
  }
  if(m){
    const scale=Math.min(1,progress/.45);
    for(let j=0;j<10;j++){
      const k=1-j/11,y=lerp(at.y,sail.y,k),x=lerp(at.x,sail.x,k);
      oval(c,x,y+u*.4, (.62-k*.32)*u*scale,(.23-k*.15)*u*scale,'','rgba(172,254,246,'+Math.max(0,(1-progress)*k)+')',u*.05);
    }
    if(progress>.47) {
      const travel=clamp((progress-.47)*4,0,1);
      for(const hit of m.detail.hits){
        const target=ps[hit.at],x=lerp(sail.x,target.x,travel),y=lerp(sail.y,target.y,travel);
        line(c,sail,{x,y},'rgba(255,185,81,'+(1-progress)+')',u*.098);
        dot(c,x,y,u*.105,'#fff2ac');
        burst(c,target,u,(progress-.66)/.34,'#ff9974',hit.left?12:28);
      }
      for(const spot of m.detail.path){
        if(L.light[spot]&&!(s.lit&L.light[spot]))burst(c,ps[spot],u,(progress-.48)/.52,'#ffda5c');
      }
    }
    if(progress>.68){
      for(const j of m.detail.src){
        const p=ps[L.enemies[j].at];
        line(c,p,sail,'rgba(255,117,136,'+((1-progress)*2.6)+')',u*.081);
      }
      if(m.detail.harm)burst(c,sail,u,(progress-.69)/.31,'#ff836f');
    }
  }
  if(!opts.noShip){
    const flip=m?ps[m.detail.at].x<at.x:opts.flip;
    const x=sail.x,y=sail.y;
    if(opts.boost||m?.detail.boosted){
      halo(c,x,y,1.30*u,'89,204,255',.52);
      drawRing(c,sail,u*.86,1,'#86eaff',2);
    }
    oval(c,x,y+u*.39,u*.83,u*.26,'rgba(0,26,42,.61)','#96f3e6',Math.max(1,u*.04));
    halo(c,x,y+.13*u,.84*u,'52,238,194',.18);
    if(opts.tail==='whale'){
      if(!whaleArt){whaleArt=new Image();whaleArt.src=new URL('festival.webp',BASE).href}
      const sgn=flip?1:-1;
      c.save();c.translate(x,y);
      for(let j=0;j<7;j++){
        const phase=(time*.77+j/7)%1,r=(.06+phase*.06)*u;
        c.globalAlpha=.9*(1-phase);dot(c,sgn*u*(.32+phase*1.23),u*(.30+sin(time*4+phase*7)*.14),r,j%2?'#7efde7':'#ffd996')
      }
      if(whaleArt.complete&&whaleArt.naturalWidth){
        c.globalAlpha=.97;c.translate(sgn*.94*u,(.30+.12*bob)*u);
        if(flip)c.scale(-1,1);
        c.drawImage(whaleArt,834,838,419,414,-.45*u,-.45*u,.9*u,.89*u)
      }
      c.restore()
    }
    stamp(c,'ship',x,y+(-.23+bob*.046)*u,u*1.83,1,flip);
    if(opts.tail==='gold'||opts.tail==='ice')oval(c,x,y+.39*u,u*(.81+pulse*.21),u*(.27+pulse*.1),'',opts.tail==='gold'?'#ffd185':'#82c3ff',1.6);
  }
  if(!tiny&&playable&&avail.includes(guide)){
    const p=ps[guide],x=p.x,y=p.y-u*(.91+.08*pulse);
    c.fillStyle='#ffe59c';c.beginPath();c.moveTo(x-u*.13,y-u*.12);c.lineTo(x+u*.13,y-u*.12);c.lineTo(x,y+.02*u);c.closePath();c.fill();
  }
  if(opts.forecast){
    for(const e of L.enemies){
      const k=L.foe[e.at];if(!s.health[k])continue;
      for(const z of e.attacks[(s.turn+1)%6]){const p=ps[z];hex(c,p.x,p.y,u*.72);c.setLineDash([3,3]);c.lineWidth=1.45;c.strokeStyle='#ffe0a3';c.stroke();c.setLineDash([])}
    }
  }
  c.restore();
}
export function surface(canvas,quality=2){
  const r=canvas.getBoundingClientRect(),dpr=Math.min(quality,window.devicePixelRatio||1);
  const w=Math.max(1,r.width),h=Math.max(1,r.height);
  const X=Math.round(w*dpr),Y=Math.round(h*dpr);
  if(canvas.width!==X||canvas.height!==Y){canvas.width=X;canvas.height=Y}
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
  return {ctx,w,h,layout:boardLayout(w,h)};
}
export function still(canvas,L,s,opts={}){
  const draw=()=>{if(!canvas.isConnected)return;const {ctx,w,h}=surface(canvas);paint(ctx,w,h,L,s,{play:false,...opts},.7)};
  draw();if(!atlas.complete)spritesLoaded.then(draw);
}
