import {surface,nearest,paint,spritesLoaded} from '../lib/board.js';
import {aim,danger,chargeMove,label} from '../lib/sea.js';

function start2D({canvas}){
  const c=canvas.getContext('2d');
  if(!c)throw new Error('Canvas unavailable');
  let params,box;
  return {
    resize(){box=surface(canvas)},
    update(b){params=b},
    paint(ms){if(!params||!box)return;const {L,s,trail,mark,display,track}=params;paint(box.ctx,box.w,box.h,L,s,{play:false,path:trail,highlight:mark>=0?mark:null,labels:display,hover:track},ms/1000)},
    locate(id){return box.layout.points[id]},
    hit(x,y){return nearest(x,y,box.layout)},
    flat:true,dispose(){},orient(){}
  };
}
export function startView({onCell,onFallback,onReady,t,reduced,flatOnly}){
  const world=document.querySelector('.world'),pins=document.querySelector('#tags'),sea=document.querySelector('#sea');
  let canvas=world.querySelector('canvas'),view=null,params=null,removed=false;
  let active=-1,drag=null,last=-999,frame=0,visible=true,next=true,marker=[];
  const title=()=>{canvas.setAttribute('aria-label',t('推演海图。也可使用旁边的落点按钮。','Chart. All actions are available as buttons.'))};
  title();
  function pin(id,height,txt,style){
    if(id<0)return;
    let element=document.createElement('span');element.className=style;element.textContent=txt;
    pins.appendChild(element);marker.push({id,height,element});
  }
  function align(){
    if(!view||!params)return;
    for(const {id,height,element} of marker){
      const {x,y}=view.locate(id,height);
      element.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)';
    }
  }
  function point(e){
    const r=canvas.getBoundingClientRect();
    return view?view.hit(e.clientX-r.left,e.clientY-r.top):-1;
  }
  function hover(id){
    id=params?.moves.includes(id)?id:-1;
    if(id===active)return;
    active=id;canvas.style.cursor=id>=0?'pointer':view?.flat?'default':'grab';
    if(params&&view){params.hover=id;view.update(params);next=true}
  }
  world.addEventListener('pointerdown',e=>{
    if(!view||!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false,id:e.pointerId};
    world.setPointerCapture(e.pointerId);
  });
  world.addEventListener('pointermove',e=>{
    if(!view)return;
    if(!drag){
      if(e.pointerType==='mouse')hover(point(e));
      return;
    }
    if(drag.id!==e.pointerId||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6&&!drag.moved)return;
    drag.moved=true;
    if(view.flat)return;
    const dx=(drag.lastX-e.clientX)*.0073,dy=(e.clientY-drag.lastY)*.0062;
    orient({dx,dy});drag.lastX=e.clientX;drag.lastY=e.clientY;
    canvas.style.cursor='grabbing';
  });
  world.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const moved=drag.moved;drag=null;
    const id=point(e);
    if(!moved&&id>=0)onCell(id);
    hover(-1);canvas.style.cursor=view?.flat?'default':'grab';
  });
  world.addEventListener('pointercancel',()=>{drag=null;hover(-1)});
  world.addEventListener('pointerleave',()=>{if(!drag)hover(-1)});
  world.addEventListener('wheel',e=>{
    if(e.ctrlKey||!view||view.flat||matchMedia('(max-width: 865px)').matches)return;
    e.preventDefault();orient({dz:-Math.sign(e.deltaY)*.09});
  },{passive:false});
  function orient(change){if(view){view.orient(change);align();next=true}}
  function resize(){
    if(!view)return;
    const {width,height}=world.getBoundingClientRect();
    if(!width||!height)return;
    view.resize(width,height);align();next=true;
  }
  const observer=new ResizeObserver(resize);observer.observe(world);
  const vis=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;next=true;schedule()});vis.observe(world);
  function update(state,transition){
    active=-1;
    params=state;state.threat=danger(state.L,state.s);
    state.hover=-1;state.moves=state.actions.map(aim);
    marker=[];pins.replaceChildren();
    if(!view)return;
    view.update(state,transition);
    const {L,s,mark,second,action,original}=state;
    function y(i){
      return L.port===i?2.32:L.light[i]&&!(s.lit&L.light[i])?1.29:i===L.chest&&!s.loot?.966:.324;
    }
    if(mark>=0){
      pin(mark,y(mark),(chargeMove(action)?'✦ ':'')+label(mark),'chosen');
      if(second===mark)marker.at(-1).element.textContent=(chargeMove(original)?'✦ ':'')+label(mark)+' / '+(chargeMove(action)?'✦ ':'')+label(mark);
      else if(second>=0)pin(second,y(second),(chargeMove(original)?'✦ ':'')+label(second),'old');
    }
    if(state.display&&!view.flat){
      for(let i=0;i<L.rocks.length;i++){
        if(i===mark||i===second||i===s.at||L.rocks[i]||L.foe[i]>=0&&s.health[L.foe[i]])continue;
        if(state.moves.includes(i)||L.light[i]&&!(s.lit&L.light[i])||L.chest===i&&!s.loot||i===L.port)pin(i,y(i),label(i),'minor');
      }
    }
    align();next=true;schedule();
  }
  function draw(now){
    frame=0;
    if(!removed&&view&&visible&&!document.hidden){
      if(next||(!reduced&&now-last>1000/(view.flat?24:42)-.88)){
        view.paint(now);last=now;next=false;
      }
      if(!reduced)schedule();
    }
  }
  function schedule(){if(!removed&&visible&&view&&!frame&&!document.hidden)frame=requestAnimationFrame(draw)}
  function revive(){next=true;schedule()}
  document.addEventListener('visibilitychange',revive);
  async function attach(flat=false){
    if(removed)return;
    if(view){view.dispose();view=null}
    const nextCanvas=canvas.cloneNode(false);canvas.replaceWith(nextCanvas);canvas=nextCanvas;title();
    if(!flat){
      try{
        const lib=await import('./stage.js');
        if(removed)return;
        view=lib.start3D({canvas,reduced,lost(){attach(true);onFallback()}});
      }catch{
        await attach(true);onFallback();return;
      }
    }else{
      view=start2D({canvas});spritesLoaded.then(revive);
    }
    sea.classList.toggle('flat',view.flat);
    resize();
    if(params)update(params);
    view.paint(performance.now());onReady(view.flat);revive();
  }
  attach(flatOnly);
  return {orient,update,hover,swap(){if(view)attach(!view.flat)},resize,
    dispose(){removed=true;observer.disconnect();vis.disconnect();document.removeEventListener('visibilitychange',revive);cancelAnimationFrame(frame);view?.dispose()}};
}
