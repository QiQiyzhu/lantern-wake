import * as T from './engine.js';
import {GRID,clamp,seeded} from '../lib/sea.js';
import * as craft from './craft.js';
import {sea,hextiles,glimmer} from './water.js';

const v=new T.Vector3(),ground=new T.Plane(new T.Vector3(0,1,0),0);
function put(mesh,id,height=0){
  const p=GRID[id];mesh.position.set(p.x,height,p.y);return mesh;
}
function disposeGroup(scene){
  const shapes=new Set(),materials=new Set();
  scene.traverse(a=>{if(a.geometry)shapes.add(a.geometry);if(a.material)materials.add(a.material)});
  for(let g of shapes)g.dispose();
  for(let m of materials)m.dispose();
}
export function start3D({canvas,reduced,lost}){
  const compact=matchMedia('(max-width: 720px)').matches;
  const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power',premultipliedAlpha:false,stencil:false});
  if(!context)throw new Error('No WebGL 2');
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.setClearColor(0x033541);
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-6,6,6,-6,.5,68),ray=new T.Raycaster();
  const warm=new T.DirectionalLight(0xffdfad,2.621);warm.position.set(-5,8,4);
  const rim=new T.DirectionalLight(0x94cdff,1.3);rim.position.set(2,4,-5);
  scene.add(new T.HemisphereLight(0xc5edff,0x3c7796,1.69),warm,rim);
  const material=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
  const seaSurface=sea(),tiles=hextiles(compact?800:1280),sun=glimmer();
  scene.add(seaSurface.plane,tiles.plane,craft.coves(material));
  const ship=craft.junk(material);
  ship.scale.setScalar(.998);scene.add(ship);
  const lamp=sun.make(0xffb24b,.63);lamp.position.set(.79,.41,.089);ship.add(lamp);
  const props=new T.Group(),cache=new Map();scene.add(props);
  let deck,lights=[],foes=[],box,tower,shipTween=null,angle=.021,pitch=.834,zoom=1;
  // Keep a small prototype for each kind of prop, sharing geometry across instances.
  function like(name,fn){
    if(!cache.has(name))cache.set(name,fn());
    const g=cache.get(name).clone();props.add(g);return g;
  }
  function install(L){
    props.clear();
    for(let i=0;i<L.rocks.length;i++)if(L.rocks[i]){
      let g=like('r'+i%6,()=>craft.reef(material,i%6));
      put(g,i);g.rotation.y=(i*2.04)%6;
    }
    tower=put(like('tower',()=>craft.tower(material)),L.port);
    const g=sun.make(0xffc569,1.89);
    tower.add(g);g.position.set(0,1.459,.132);
    box=put(like('box',()=>craft.coffer(material)),L.chest);box.rotation.y=-.426;
    lights=GRID.filter(p=>L.light[p.id]).map(p=>{
      const obj=put(like('light',()=>craft.lantern(material)),p.id);
      const glow=sun.make(0xff9421,1.702);
      glow.position.set(0,.525,.08);obj.add(glow);
      return {id:p.id,obj,glow};
    });
    foes=L.enemies.map((e,i)=>{
      const obj=put(like(e.kind,()=>craft.sentinel(material,e.kind)),e.at);obj.rotation.y=e.at===L.start?0:-.201;
      return {obj,id:e.at};
    });
    craft.clearSources();deck=L;
  }
  const random=seeded(879),flight=[];
  const drift=new T.BufferGeometry(),count=compact?40:82,positions=new Float32Array(3*count),colors=new Float32Array(3*count);
  for(let j=0;j<count;j++){
    flight.push([random()*20-10,.39+random()*1.7,random()*18-9,random()*4]);
    colors.set(j%3?[.93,.681,.224]:[.167,.841,1],j*3);
  }
  drift.setAttribute('position',new T.Float32BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
  drift.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const specks=new T.Points(drift,new T.PointsMaterial({vertexColors:true,size:compact?1.9:2.7,sizeAttenuation:false,opacity:.83,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  specks.frustumCulled=false;scene.add(specks);
  const spray=new T.Group(),gBase=new T.IcosahedronGeometry(1,0),foam=new T.MeshBasicMaterial({color:0xb7ffec}),flare=new T.MeshBasicMaterial({color:0xffdc65});
  scene.add(spray);
  for(let i=0;i<22;i++)spray.add(new T.Mesh(gBase,i%4?foam:flare));
  let W=0,H=0,params=null,removed=false;
  function camera(){
    const scale=Math.max(1,H),ratio=W/scale;
    const bounds=(12.97+Math.abs(Math.sin(angle*3))*.285);
    const wh=Math.max((bounds+.31)/Math.max(.1,ratio),Math.sin(pitch)*12.42+2.05)/(2*zoom);
    cam.left=-wh*ratio;cam.right=wh*ratio;cam.top=wh;cam.bottom=-wh;
    const r=22*Math.cos(pitch);
    cam.position.set(r*Math.sin(angle),22*Math.sin(pitch)+.312,r*Math.cos(angle));
    cam.lookAt(0,.312,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  }
  function resize(w,h){
    if(W===w&&H===h)return;
    W=Math.max(1,w);H=Math.max(1,h);
    const cap=Math.sqrt((compact?675000:1490000)/(W*H));
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.72,cap));
    renderer.setSize(W,H,false);camera();
  }
  function update(bundle,transition){
    params=bundle;
    const {L,s,face}=bundle;
    if(deck!==L){install(L);shipTween=null}
    tiles.draw(bundle);
    if(transition&&transition.from!==s.at&&!reduced)shipTween={...transition,start:performance.now()};
    else shipTween=null;
    if(face>=0&&face!==s.at){
      const a=GRID[s.at],b=GRID[face];ship.rotation.y=Math.atan2(a.y-b.y,b.x-a.x);
    }else ship.rotation.y=-.14;
    put(ship,s.at,.05);
    spray.visible=false;
  }
  function paint(ms){
    if(!params||removed||!W)return;
    const t=reduced?.654:ms/1000;
    const {L,s}=params;
    let active=s,flash=0,dock=Number(s.at===L.port);
    seaSurface.tick(t);
    if(shipTween){
      const {from,start,detail,prev}=shipTween;
      const p=clamp((ms-start)/505,0,1);
      const g=GRID[from],b=GRID[s.at],u=1-(1-Math.min(p/.81,1))**2.14;
      const dx=b.x-g.x,dz=b.y-g.y;
      dock=dock*u+Number(from===L.port)*(1-u);
      ship.position.set(g.x+dx*u,.041+.128*Math.sin(Math.PI*u),g.y+dz*u);
      ship.rotation.y=Math.atan2(-dz,dx);
      if(p<.61)active=prev;
      else flash=Math.sin((p-.61)/.39*Math.PI);
      spray.visible=p>.028&&p<.965;
      spray.children.forEach((spark,j)=>{
        const q=j/22,d=Math.max(.016,u-q*.424),k=q*22+2.7*t;
        const sz=(.013+.031*(1-q))*Math.sin(p*Math.PI);
        spark.position.set(g.x+dx*d+Math.cos(k*17.1)*(.098+q*.3),.06+.243*q*Math.sin(k)**2,g.y+dz*d+Math.sin(k*11.4)*(.098+q*.38));
        spark.scale.set(sz,sz*.85,sz);
      });
      if(p>=1)shipTween=null;
    }else put(ship,s.at,.041);
    // Moor at the near side of the lighthouse instead of drawing through it.
    if(dock>0){
      ship.position.x+=dock*(-.23*Math.cos(angle)+.735*Math.sin(angle));
      ship.position.z+=dock*(.735*Math.cos(angle)+.23*Math.sin(angle));
      if(s.at===L.port)ship.rotation.y+=(angle-.28-ship.rotation.y)*dock;
    }
    ship.position.y+=.043*Math.sin(2.48*t);
    ship.rotation.z=.038*Math.sin(2.48*t)+flash*.121;
    ship.rotation.x=.062*Math.sin(t*1.95+.465);
    box.visible=!active.loot;
    box.position.y=.021+.035*Math.sin(2.173*t);
    for(let {obj,id,glow} of lights){
      obj.visible=!(L.light[id]&active.lit);
      if(obj.visible){obj.position.y=.07+.066*Math.sin(t*2+id);glow.scale.setScalar(1.612+.149*Math.sin(3.79*t+id))}
    }
    for(let j=0;j<foes.length;j++){
      const {obj,id}=foes[j];
      obj.visible=active.health[j]>0;
      obj.position.y=.046+.078*Math.sin(t*1.974+j*1.984);
      obj.rotation.y=Math.sin(t*.926+j)*.214+angle-.122;
      obj.rotation.x=-.12+.05*Math.sin(2.42*t+j);
      obj.scale.setScalar(1+flash*(shipTween?.detail.hits.some(h=>h.at===id)?.208:0));
    }
    let a=drift.getAttribute('position');
    for(let i=0;i<count;i++){
      let [x,y,z,k]=flight[i];a.setXYZ(i,x+.32*Math.sin(k*t*.25+i),y+.37*Math.sin(1.23*t+i*242.62),z+.37*Math.cos(t*.585+i));
    }
    a.needsUpdate=true;
    renderer.render(scene,cam);
  }
  function hit(x,y){
    ray.setFromCamera({x:x/W*2-1,y:1-y/H*2},cam);
    if(!ray.ray.intersectPlane(ground,v))return -1;
    let id=-1,best=.924;
    for(const p of GRID){
      const d=Math.hypot(v.x-p.x,v.z-p.y);
      if(d<best){id=p.id;best=d}
    }
    return id;
  }
  function locate(id,height=.1){
    const p=GRID[id];
    v.set(p.x,height,p.y).project(cam);
    return {x:(v.x+1)*W/2,y:(1-v.y)*H/2};
  }
  function orient(c){
    if(c.reset){angle=.021;pitch=.834;zoom=1}
    else{
      angle+=c.dx||0;
      pitch=clamp(pitch+(c.dy||0),.51,1.454);
      zoom=clamp(zoom+(c.dz||0),.73,1.79);
    }
    camera();
  }
  function dispose(){
    if(removed)return;removed=true;
    canvas.removeEventListener('webglcontextlost',onLoss);
    for(let obj of cache.values())obj.geometry.dispose();
    tiles.dispose();sun.dispose();disposeGroup(scene);renderer.dispose();
    if(!context.isContextLost())context.getExtension('WEBGL_lose_context')?.loseContext();
  }
  function onLoss(e){e.preventDefault();if(!removed)lost()}
  canvas.addEventListener('webglcontextlost',onLoss);
  return {resize,update,paint,hit,locate,orient,dispose,flat:false};
}
