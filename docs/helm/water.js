// Shallow water around the chart. All geometry above y=0 shares the exact
// axial map. No moving projection is used when resolving a tap.
import * as T from './engine.js';
import {GRID,seeded} from '../lib/sea.js';
export function sea(){
  const uniforms={uTime:{value:0}};
  const material=new T.ShaderMaterial({uniforms,
    vertexShader:`varying vec2 at;
    uniform float uTime;
    void main(){
      at=position.xy; vec3 p=position;
      p.z=.014*sin(2.1*p.x+uTime*1.45+p.y*.7)+.016*cos(4.7*p.y+p.x*1.1+uTime);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    varying vec2 at;
    uniform float uTime;
    float hash(vec2 p){
      vec3 p3 = fract(vec3(p.xyx)*vec3(.1013,.1031,.0961));
      p3 += dot(p3,p3.yzx+32.33); return fract((p3.x+p3.y)*p3.z);
    }
    float field(vec2 p){
      vec2 v=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(v),hash(v+vec2(1.,0.)),f.x),mix(hash(v+vec2(0.,1.)),hash(v+1.),f.x),f.y);
    }
    void main(){
      vec2 p=at; float t=uTime;
      float f=field(p*.64+vec2(.05*t,-.028*t));
      float d=length(p*vec2(.95,1.06));
      float c=.88-smoothstep(2.,10.,d+.72*f);
      vec3 deep=vec3(.013,.115,.166);
      vec3 col=mix(deep,vec3(.018,.266,.369),.47+.55*c+.16*f);
      float cloud=field(p*vec2(.48,.77)+t*.046);
      col+=vec3(.0,.081,.069)*(cloud-.36);
      float swell=field(p*vec2(1.85,6.72)+vec2(.145*t,.55*t)+f*2.946);
      float m=sin(p.y*14.77+2.3*f+2.1*t+.93*p.x+sin(5.*p.y+p.x));
      float a=smoothstep(.814,.922,swell+.073*m);
      float b=1.-smoothstep(.0,.09,abs(swell-.626));
      col+=vec3(.065,.18,.138)*swell*.16;
      col+=vec3(.055,.178,.159)*b*.12;
      col+=mix(vec3(.132,.338,.309),vec3(.822,.673,.409),smoothstep(.714,1.,cloud))*a;
      float fine=field(p*vec2(3.1,18.2)+vec2(.15*t,t*.73)+swell*.6);
      col+=vec3(.41,.56,.46)*smoothstep(.845,.932,fine)*(.42+cloud);
      col=mix(col,deep,smoothstep(8.4,13.45,d));
      gl_FragColor=vec4(col,1.);
    }`});
  const plane=new T.Mesh(new T.PlaneGeometry(58,58,120,120),material);plane.rotation.x=-Math.PI/2;plane.position.y=-.079;
  return {plane,tick(t){uniforms.uTime.value=t}};
}
const ink='#79ffe1',gold='#ffd881',rose='#ff9284';
function poly(c,x,z,r){
  c.beginPath();
  for(let k=0;k<6;k++){let a=Math.PI*k/3;c.lineTo(x+r*Math.sin(a),z+r*Math.cos(a))}
  c.closePath();
}
function spot(c,x,z,r,color){
  const g=c.createRadialGradient(x,z,0,x,z,r);
  g.addColorStop(0,color);g.addColorStop(1,'transparent');
  c.fillStyle=g;c.fillRect(x-r,z-r,2*r,2*r);
}
function track(c,ids,color,dotted,width){
  if(!ids||ids.length<2)return;
  c.save();c.strokeStyle='#03222faa';c.lineWidth=width*2.1;c.lineJoin='round';c.lineCap='round';c.beginPath();
  for(let i of ids){let p=GRID[i];c.lineTo(p.x,p.y)}
  c.stroke();c.lineWidth=width;c.strokeStyle=color;c.setLineDash(dotted?[.131,.09]:[]);c.stroke();
  c.fillStyle=color;
  for(let i of ids){let p=GRID[i];c.beginPath();c.arc(p.x,p.y,width*1.29,0,6.284);c.fill()}
  c.restore();
}
export function hextiles(detail=1024){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=detail;
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=2;
  const c=canvas.getContext('2d');
  const plane=new T.Mesh(new T.PlaneGeometry(16,16),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
  plane.rotation.x=-Math.PI/2;plane.position.y=-.016;plane.renderOrder=1;
  function draw({L,s,threat,mark,second,hover,moves,trail,compare,draft,pointTo,choice}){
    c.setTransform(detail/16,0,0,detail/16,detail/2,detail/2);c.clearRect(-8,-8,16,16);
    let r=seeded(7897);
    for(const {x,y,id} of GRID){
      const chosen=id===mark,from=id===s.at,fork=id===second,hot=id===hover,yes=moves.includes(id),alert=threat[id]>0;
      const line=hot?'#ffffff':chosen?gold:fork?rose:from?'#feffcc':yes?ink:alert?'#ff9474c5':'#8bebe881';
      const fill=chosen?'#eea63873':fork?'#fa775161':from?'#00515a8d':yes?'#69f7d341':alert?'#a526427a':'#01263964';
      poly(c,x,y,.958);c.fillStyle=fill;c.fill();
      c.lineWidth=hot?.066:chosen||fork||from?.053:yes?.028:.014;c.strokeStyle=line;c.stroke();
      if(alert&&!L.rocks[id]){
        c.save();c.clip();
        c.strokeStyle='#ffada143';c.lineWidth=.019;
        c.beginPath();for(let i=-6;i<=6;i++){let t=x+i*.272;c.moveTo(t-1,y+1.08);c.lineTo(t+1,y-1.08)}
        c.stroke();c.restore();
      }
      if(yes&&!hot&&!chosen&&!fork&&!from){
        c.beginPath();c.arc(x,y,.129,0,6.284);c.lineWidth=.039;c.strokeStyle=ink;c.stroke();
        spot(c,x,y,.47,'#3dffbb69');
      }
      const island=L.rocks[id]||L.port===id;
      const enemy=L.foe[id]>=0&&s.health[L.foe[id]];
      const glow=(L.light[id]&&!(L.light[id]&s.lit))||id===L.chest&&!s.loot;
      const occupied=from||island||enemy||glow;
      if(occupied){
        spot(c,x+.092,y+.092,island?.99:.817,'#001221d9');
        if(glow)spot(c,x,y,.773,'#ffc643a2');
        if(occupied){
          const distance=island?.669:glow?.352:enemy?.517:.613;
          for(let j=0;j<(island?7:4);j++){
            let a0=j*1.573+r()*.272;
            c.beginPath();c.arc(x,y,distance+r()*.145,a0,a0+.322+r()*.824);
            c.lineWidth=.013+r()*.021;c.strokeStyle=glow?'#ffcb70cb':island?'#a0ffe48e':'#88f6e8c6';c.stroke();
          }
        }
      }
    }
    track(c,compare,'#f6a096b8',true,.039);
    track(c,trail,choice?gold:ink,false,.052);
    if(draft>=0&&mark>=0)track(c,[draft,mark],gold,true,.065);
    if(draft>=0&&second>=0&&second!==mark)track(c,[draft,second],rose,true,.058);
    if(hover>=0&&pointTo>=0)track(c,[pointTo,hover],'#ffffff',true,.045);
    texture.needsUpdate=true;
  }
  return {plane,draw,dispose:()=>texture.dispose()};
}
export function glimmer(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48);
  for(let [step,alpha] of [[0,.99],[.092,.95],[.26,.58],[.49,.22],[.8,.038],[1,0]])g.addColorStop(step,'rgba(255,255,255,'+alpha+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
  const tex=new T.CanvasTexture(c);
  const mats=new Map();
  return {make(color=0xffad36,size=1.36){
    let m=mats.get(color);
    if(!m){m=new T.SpriteMaterial({map:tex,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending});mats.set(color,m)}
    const sprite=new T.Sprite(m);sprite.scale.setScalar(size);sprite.renderOrder=3;
    return sprite;
  },dispose(){for(let m of mats.values())m.dispose();tex.dispose()}};
}
