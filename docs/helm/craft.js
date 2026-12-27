// Handmade faceted miniatures. Bake the pieces of each rigid object into a single
// colored mesh. No texture downloads, external models, or physics dependencies.
import * as T from './engine.js';
import {seeded} from '../lib/sea.js';
const library=new Map(),v=new T.Vector3(),mat=new T.Matrix4(),tint=new T.Color();
function source(key,create){
  let geo=library.get(key);
  if(!geo){let g=create();geo=g.index?g.toNonIndexed():g;library.set(key,geo);if(g!==geo)g.dispose()}
  return geo.attributes.position;
}
export function clearSources(){for(const g of library.values())g.dispose();library.clear()}
class Parts {
  points=[];colors=[];
  piece(geo,color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
    mat.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
    mat.scale(v.set(sx,sy,sz));mat.setPosition(x,y,z);
    tint.set(color);
    for(let i=0;i<geo.count;i++){
      v.fromBufferAttribute(geo,i).applyMatrix4(mat);this.points.push(v.x,v.y,v.z);
      this.colors.push(tint.r,tint.g,tint.b);
    }
  }
  tri(c,a,b,d){
    this.points.push(...a,...b,...d);
    tint.set(c);for(let i=0;i<3;i++)this.colors.push(tint.r,tint.g,tint.b);
  }
  quad(c,a,b,d,e){this.tri(c,a,b,d);this.tri(c,a,d,e)}
  box(c,x,y,z,w,h,d,...rot){this.piece(source('cube',()=>new T.BoxGeometry()),c,x,y,z,w,h,d,...rot)}
  gem(c,x,y,z,w,h,d,...rot){this.piece(source('gem',()=>new T.DodecahedronGeometry(1,0)),c,x,y,z,w,h,d,...rot)}
  orb(c,x,y,z,w,h,d,...rot){this.piece(source('orb',()=>new T.IcosahedronGeometry(1,1)),c,x,y,z,w,h,d,...rot)}
  tube(c,x,y,z,rt,rb,h,sides=10,...rot){
    const ratio=rt/rb;
    this.piece(source('tube'+sides+'/'+ratio,()=>new T.CylinderGeometry(ratio,1,1,sides)),c,x,y,z,rb,h,rb,...rot);
  }
  rod(c,a,b,r=.018,n=6){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=Math.hypot(dx,dy,dz);
    if(!d)return;
    this.tube(c,(b[0]+a[0])/2,(b[1]+a[1])/2,(b[2]+a[2])/2,r,r,d,n,Math.acos(Math.max(-1,Math.min(1,dy/d))),Math.atan2(dx,dz));
  }
  ring(c,x,y,z,r,girth,rx=Math.PI/2,ry=0,rz=0,n=18){
    this.piece(source('ring'+n+'/'+girth/r,()=>new T.TorusGeometry(1,girth/r,5,n)),c,x,y,z,r,r,r,rx,ry,rz);
  }
  bake(material){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.points,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));g.computeVertexNormals();g.computeBoundingSphere();
    return new T.Mesh(g,material);
  }
}
const oak=0x65362a,beam=0x482732,rope=0xffcb76,sun=0xffdf75,gold=0xe69939,red=0xb5281a,ink=0x122a41;
export function junk(mat){
  const o=new Parts();
  // Raised bow and stern. Each waterline has its own beam.
  const xs=[-.72,-.57,-.33,.1,.43,.66,.87],ws=[.11,.235,.29,.295,.235,.13,0],ds=[.12,.063,.005,0,.018,.087,.22];
  for(let s of [-1,1]){
    const p=(i,h,w)=>[xs[i]*(.89+.11*w),h+ds[i]*w,ws[i]*s*w];
    for(let j=0;j<xs.length-1;j++){
      const k=j+1;
      for(const [lo,hi,lw,hw,c] of [[-.05,.08,.54,.83,0x1b2b38],[.08,.23,.83,.98,oak],[.23,.254,.98,1,rope],[.254,.308,1,1.04,0x853321],[.308,.34,1.04,1.08,gold]]){
        o.quad(c,p(j,lo,lw),p(k,lo,lw),p(k,hi,hw),p(j,hi,hw));
      }
      o.quad(0xbf703c,p(j,.306,1),p(k,.306,1),[xs[k],.306+ds[k],0],[xs[j],.306+ds[j],0]);
      if(j>0)o.rod(oak,p(j,.075,.83),p(j,.34,1.08),.015);
    }
  }
  o.box(oak,-.506,.405,0,.29,.154,.42);o.box(0x254754,-.5,.51,0,.365,.07,.46);
  for(let s of [-1,1])for(let i=0;i<3;i++)o.box(sun,-.61+i*.102,.415,.218*s,.066,.084,.015);
  o.rod(beam,[0,.28,0],[-.15,1.72,0],.038);
  o.rod(gold,[.55,.41,0],[.99,.63,0],.026);
  o.rod(rope,[.96,.63,0],[-.14,1.66,0],.007);
  o.rod(rope,[-.62,.4,0],[-.15,1.66,0],.007);
  // Cambered, battened scarlet sails with warm stitched trim.
  for(const side of [0,1]){
    const pt=(t,u)=>{
      const height=side?.79:1.09,mid=Math.sin(Math.PI*t);
      const x=(side?.63:-.492)+t*(side?-.522:.068)+u*((side?-.49:.792)*(1-t*.64))+mid*(side?.10:.01);
      return [x,(side?.535:.526)+height*t+.10*(u-.6)*t-.099*Math.sin(Math.PI*u),side?-.046+.10*Math.sin(Math.PI*u):.09+.204*Math.sin(Math.PI*u)-.27*(u-.5)];
    };
    const n=side?4:6;
    for(let j=0;j<n;j++){
      let t0=j/n,t1=(j+1)/n;
      for(let k=0;k<5;k++){
        const a=k/5,b=(k+1)/5;
        o.quad(side?0xff8835:[0xc42415,0xe23b19,0xff5a20,0xfd641e,0xf94912,0xd82715][j],pt(t0,a),pt(t0,b),pt(t1,b),pt(t1,a));
        o.rod(j===0?sun:0x922923,pt(t0,a),pt(t0,b),.012);
        if(j===n-1)o.rod(rope,pt(t1,a),pt(t1,b),.012);
      }
      o.rod(rope,pt(t0,0),pt(t1,0),.014);
      o.rod(rope,pt(t0,1),pt(t1,1),.014);
    }
  }
  o.ring(sun,-.139,1.013,.313,.117,.024,0);
  o.gem(sun,-.139,1.013,.321,.072,.072,.026);
  o.quad(red,[-.13,1.7,0],[-.49,1.75,.012],[-.34,1.69,.03],[-.13,1.596,.02]);
  o.gem(gold,-.16,1.734,0,.042,.062,.042);
  o.rod(oak,[.832,.523,.01],[.81,.453,.06],.017);
  o.orb(sun,.806,.419,.061,.075,.092,.075);
  return o.bake(mat);
}
function tree(o,x,y,z,h,seed=0){
  let color=[0x0e7266,0x09625e,0x189071][seed%3];
  o.tube(0x744430,x,y+h*.23,z,.04*h,.056*h,h*.51,5);
  o.tube(0x144749,x,y+h*.48,z,.02*h,.339*h,h*.49,6);
  o.tube(color,x,y+h*.679,z,.01*h,.293*h,h*.515,6,0,.45);
  o.tube(0x45ac78,x,y+h*.857,z,0,.189*h,h*.39,6);
}
function rock(o,x,y,z,w,h,angle,green=true){
  o.gem(0x30465b,x,y+h*.08,z,.53*w,.20*h,.505*w,0,angle);
  o.gem(0x556780,x,y+h*.41,z,.46*w,.51*h,.39*w,.11,angle,.18);
  o.gem(0x859398,x-.049*w,y+h*.63,z,.41*w,.32*h,.35*w,.11,angle,.19);
  if(green)o.gem(0x739749,x-.11*w,y+h*.822,z,.367*w,.157*h,.27*w,.13,angle,.17);
}
export function reef(mat,kind=0){
  const o=new Parts(),r=seeded(3021+kind*37);
  const h=.68+r()*.26;
  rock(o,-.088,-.04,-.079,1.22,h,r()*4);
  rock(o,.28,-.035,.21,.63,.38,r()*6,false);
  rock(o,-.389,-.037,.192,.44,.30,r()*5,false);
  tree(o,-.183,h*.86,-.12,.55+r()*.33,kind);
  tree(o,.14,h*.675,-.171,.44+r()*.15,kind+1);
  for(let i=0;i<5;i++){let a=i*1.25;o.gem(0x61758b,Math.sin(a)*.553,.016,Math.cos(a)*.493,.115,.113,.105,0,a)}
  return o.bake(mat);
}
export function coves(mat){
  const o=new Parts(),r=seeded(349012);
  for(const [x,z,h] of [[-7.48,-4.36,1.6],[-8.07,3.89,2.02],[7.97,3.9,1.53],[7.32,-5.15,2.35],[-3.95,-7.9,.97],[4.11,-7.95,.91],[-8.7,.15,.74],[8.88,-.88,.6],[.6,8.44,.54],[-.4,-9.53,1.62]]){
    rock(o,x,-.22,z,2.94,h,r()*4);
    for(let j=0;j<10;j++){
      let a=r()*6.28,f=.86+r()*.96,b=.34+r()*.85;
      rock(o,x+Math.sin(a)*f,-.06,z+Math.cos(a)*f,b,.11+b*.459,r()*6,j%3!==2);
    }
    for(let j=0;j<4;j++)tree(o,x-1.1+r()*1.1,.55*h,z-.54+r()*.78,h*(.5+r()*.34),j);
  }
  return o.bake(mat);
}
export function tower(mat){
  const o=new Parts();
  o.tube(0x354d60,0,.095,0,.598,.72,.31,8);
  o.tube(0x96b4ae,0,.245,0,.591,.63,.094,8);
  o.tube(0xffdb9c,0,.712,0,.229,.34,.937,8);
  for(let i=0;i<8;i++){
    let a=Math.PI*i/4;
    o.rod(red,[Math.sin(a)*.324,.253,Math.cos(a)*.324],[Math.sin(a)*.251,1.197,Math.cos(a)*.251],.041);
    o.rod(beam,[Math.sin(a)*.238,1.124,Math.cos(a)*.238],[Math.sin(a)*.238,1.748,Math.cos(a)*.238],.025);
    o.rod(oak,[Math.sin(a)*.399,1.12,Math.cos(a)*.399],[Math.sin(a)*.399,1.31,Math.cos(a)*.399],.02);
  }
  o.box(oak,0,.468,.312,.174,.358,.068);
  o.box(ink,0,.874,.29,.119,.197,.045);
  o.box(sun,0,.878,.322,.063,.15,.023);
  o.tube(red,0,1.086,0,.45,.322,.18,8);o.tube(gold,0,1.189,0,.465,.475,.052,8);
  o.ring(red,0,1.323,0,.4,.019,Math.PI/2,0,0,8);
  o.tube(0xffed9e,0,1.46,0,.213,.213,.459,8);
  o.tube(0x13414a,0,1.75,0,.219,.466,.22,8);
  o.tube(0x2b8074,0,1.91,0,.035,.26,.25,8);
  o.tube(gold,0,2.05,0,.018,.06,.27,7);o.gem(sun,0,2.178,0,.046,.068,.046);
  o.ring(gold,0,1.65,0,.46,.021,Math.PI/2,0,0,8);
  tree(o,.394,.199,-.121,.725);
  return o.bake(mat);
}
export function lantern(mat){
  const o=new Parts();
  o.tube(oak,0,.065,0,.296,.228,.117,8);
  o.ring(rope,0,.125,0,.289,.024);
  o.tube(0xe94812,0,.232,0,.217,.12,.19,10);
  o.tube(0xff9022,0,.466,0,.266,.211,.32,10);
  o.tube(0xffdb63,0,.665,0,.186,.261,.124,10);
  for(let i=0;i<8;i++){
    let a=i*.7854,b=Math.sin(a),c=Math.cos(a);
    o.rod(0xffda58,[.129*b,.197,.129*c],[.263*b,.55,.263*c],.011,4);
    o.rod(rope,[.263*b,.55,.263*c],[.18*b,.71,.18*c],.011,4);
  }
  o.tube(0x9d3928,0,.747,0,.202,.222,.071,8);
  o.tube(sun,0,.81,0,.06,.114,.106,8);
  return o.bake(mat);
}
export function coffer(mat){
  const o=new Parts();
  o.box(oak,0,.201,0,.73,.368,.478);
  o.box(0xc95f29,0,.23,.006,.59,.255,.486);
  o.tube(red,0,.436,0,.248,.248,.689,10,0,0,Math.PI/2);
  for(let x of [-.286,.286]){
    o.box(gold,x,.166,0,.066,.325,.514);
    o.tube(gold,x,.435,0,.258,.258,.075,10,0,0,Math.PI/2);
  }
  o.box(gold,0,.372,0,.739,.046,.539);
  o.box(sun,0,.341,.279,.152,.179,.042);
  o.box(beam,0,.334,.308,.033,.06,.013);
  return o.bake(mat);
}
export function sentinel(mat,kind='squid'){
  const o=new Parts(),crab=kind==='crab',boss=kind==='warden',base=crab?0xd73728:boss?0x472796:0x743da3;
  if(crab){
    o.orb(base,0,.407,0,.447,.32,.332);
    o.orb(0xff8032,0,.55,-.04,.364,.213,.286);
    for(let s of [-1,1]){
      for(let k=0;k<3;k++){
        o.rod(0xe8310e,[s*.227,.35,k*.189-.214],[s*(.534+k*.034),.159,k*.244-.267],.068);
        o.rod(0xff8727,[s*(.534+k*.034),.159,k*.244-.267],[s*(.543+k*.034),.05,k*.25-.24],.036);
      }
      o.rod(red,[s*.291,.412,.036],[s*.561,.597,.114],.086);
      o.gem(0xef4324,s*.548,.69,.11,.164,.148,.156);
      for(let k of [-1,1])o.gem(0xff7142,s*(.555+k*.111),.813,.116,.073,.164,.091,0,0,k*.23*s);
      o.orb(0xfff9c7,s*.167,.609,.236,.093,.109,.088);o.orb(ink,s*.16,.623,.306,.048,.069,.039);
    }
  }else{
    const count=boss?8:6;
    for(let j=0;j<count;j++){
      const a=j/count*Math.PI*2,x=Math.sin(a),z=Math.cos(a),r0=boss?.645:.453;
      o.rod(base,[.177*x,.315,.177*z],[r0*x,.142,r0*z],.125);
      o.gem(0xb373d0,r0*x,.149,r0*z,.095,.119,.094,0,a);
      if(boss)o.rod(0xe48cbe,[r0*x,.161,r0*z],[r0*x*1.068,.318,r0*z*1.068],.048);
    }
    o.orb(base,0,.553,0,.455,.488,.42);
    o.gem(boss?0x7050cf:0xc377d9,0,.817,-.05,.369,.341,.315);
    if(boss){
      o.ring(0xff9d3e,0,.682,.383,.231,.037,0);
      o.orb(0xffb030,0,.692,.389,.211,.207,.097);
      o.orb(0x421846,0,.703,.482,.08,.14,.033);
      o.gem(0xfffdc9,-.035,.764,.505,.035,.049,.019);
      for(let i=-2;i<=2;i++){
        let a=i*1.11;
        o.tube(gold,.341*Math.sin(a),1.057,.331*Math.cos(a),0,.097,i===0?.429:.339,5,.271,a);
      }
      o.ring(gold,0,.951,0,.349,.043);
    }else for(let s of [-1,1]){
      o.orb(ink,s*.162,.635,.359,.088,.124,.068);
      o.orb(0xffdd99,s*.173,.673,.422,.039,.069,.033);
    }
  }
  return o.bake(mat);
}
