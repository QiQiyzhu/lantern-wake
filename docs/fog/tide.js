// The boats are built in local coordinates. Canvas draws the water only.
// Hull, sails and rigging move as one rigid body on the same travelling wave.
const rings=(cx,cy,ink)=>[42,35,11].map((r,i)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${i===2?ink:'none'}" stroke="${ink}" stroke-width="${i?1.5:2.8}" stroke-dasharray="${i===1?'2 4':'none'}"/>`).join('');
const pennants=c=>Array.from({length:8},(_,i)=>`<path transform="rotate(${45*i} 187 117)" fill="${c}" d="M187 87l3.7 13-3.7 3-3.7-3z"/>`).join('');
export function ship(i){
  const r='s'+i,fill=name=>`url(#${r}${name})`;
  const ink=i?'#fff4cc':'#ffe69d';
  const slots=Array.from({length:10},(_,j)=>`<path d="M${76+j*20} 234v-17" stroke="#452b23" stroke-width="2"/><rect x="${80+j*20}" y="220" width="11" height="8" rx="1.4" fill="${j%3===1?'#ffefa2':'#ffb14c'}"/>`).join('');
  const lantern=(x,y,v)=>`<g transform="translate(${x} ${y}) scale(${v})"><path d="M0 -18v36" stroke="#e9a851" stroke-width="2"/><circle r="29" fill="${fill('halo')}"/><path d="M-8 -9h16l2 9-4 9H-6l-4-9Z" fill="#ffae43" stroke="#79290d" stroke-width="1.4"/><rect x="-4" y="-8" width="8" height="15" rx="4" fill="#fff4ab"/><path d="M-8 -9h16M-6 9h12" stroke="#78351c" stroke-width="2.25"/></g>`;
  return `<svg class="skiff" viewBox="0 0 356 282" aria-hidden="true">
  <defs>
    <linearGradient id="${r}sail" x2="96%" y2="20%"><stop stop-color="${i?'#164e69':'#a43122'}"/><stop offset=".39" stop-color="${i?'#258fac':'#e54b23'}"/><stop offset=".78" stop-color="${i?'#62d8c1':'#ff8d39'}"/><stop offset="1" stop-color="${i?'#a6f9d8':'#ffc663'}"/></linearGradient>
    <linearGradient id="${r}aft" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#fff1be"/><stop offset=".78" stop-color="${i?'#70c9cc':'#f2aa50'}"/><stop offset="1" stop-color="${i?'#305770':'#be5831'}"/></linearGradient>
    <linearGradient id="${r}hull" x2="4%" y2="1"><stop stop-color="#b56536"/><stop offset=".19" stop-color="#733420"/><stop offset=".57" stop-color="#56301f"/><stop offset=".64" stop-color="#2a2223"/><stop offset="1" stop-color="#121f2b"/></linearGradient>
    <radialGradient id="${r}halo"><stop stop-color="#ffd763" stop-opacity=".96"/><stop offset="1" stop-color="#ffa330" stop-opacity="0"/></radialGradient>
  </defs>
  <g transform="${i?'translate(356 0) scale(-1 1)':''}" stroke-linecap="round" stroke-linejoin="round">
    <g fill="none" stroke="#d2ae79" stroke-width="1.6">
      <path d="M22 193Q83 146 132 22Q190 140 306 197M39 198L69 82l55 110M127 213L226 125l88 76M243 145L311 194"/>
      <path d="M70 83Q111 85 135 33M250 143L177 198" stroke-width="1"/>
    </g>
    <path d="M135 208L129 22M72 204L68 82" stroke="#45251c" stroke-width="7"/><path d="M136 205L130 22M73 204L69 82" stroke="#c7864c" stroke-width="2.6"/>
    <path d="M128 24Q108 12 100 22T58 25L77 31 69 40Q85 42 102 34Q115 26 128 37Z" fill="${i?'#43cab8':'#ff6335'}" stroke="#632e23" stroke-width="1.6"/>
    <path d="M70 86Q45 132 25 164L66 163Q57 134 70 86M72 96Q85 128 110 169L77 167Z" fill="${fill('aft')}" stroke="#783c29" stroke-width="2"/>
    <path d="M129 41L134 166Q183 157 277 171C275 112 221 56 129 38Z" fill="${fill('sail')}" stroke="#68371e" stroke-width="3"/>
    <path d="M129 43Q178 63 202 69M134 163Q190 155 271 167C265 143 266 102 187 58" stroke="#fff9c4" stroke-width="2" fill="none" opacity=".68"/>
    <path d="M131 61Q164 59 222 84L213 73Q179 52 131 56ZM134 144Q207 133 272 148L270 141Q215 126 134 140Z" fill="#2c2224" opacity=".18"/>
    <g stroke="#673824" stroke-width="2.3" opacity=".82" fill="none"><path d="M129 61Q173 56 220 79M132 84Q182 78 243 101M132 111Q177 100 260 120M134 138Q202 125 272 143M131 166Q201 153 280 172"/></g>
    <g transform="translate(36 13) scale(.85)" opacity=".93">${rings(187,117,ink)}${pennants(ink)}</g>
    <path d="M149 36Q147 115 156 159M219 81Q232 104 241 163" fill="none" stroke="#ffedc0" stroke-width="1" opacity=".53"/>
    <path d="M77 192L253 179 222 208H78Z" fill="#67371e"/>
    <path d="M58 178L121 176 130 188 49 193Z" fill="#24545a" stroke="#472616" stroke-width="2"/><rect x="67" y="191" width="52" height="15" fill="#4a2e22"/>
    <path d="M71 198h44" stroke="#ffcc57" stroke-width="9" stroke-dasharray="8 4"/>
    <path d="M249 203L272 174H296L309 198Z" fill="#623821"/><path d="M241 178Q269 179 279 164Q289 172 310 170L300 178 249 185Z" fill="#256669" stroke="#dda451" stroke-width="2"/>
    <path d="M266 187h31" stroke="#ffda73" stroke-dasharray="6 4" stroke-width="7"/>
    <path d="M28 180Q102 224 306 186L339 163Q324 222 277 245Q228 265 102 253Q57 251 28 180Z" fill="${fill('hull')}" stroke="#191c21" stroke-width="4"/>
    <path d="M45 203Q85 237 303 206L281 234Q136 252 65 231Z" fill="#12313a" stroke="#dd9750" stroke-width="2.4"/>
    <g transform="rotate(-1.6 200 224)">${slots}</g>
    <path d="M29 180Q138 232 339 165M49 204Q152 255 326 186" stroke="#ffcb75" stroke-width="3" fill="none"/>
    <path d="M77 237Q147 261 279 238M89 244Q170 265 274 245" stroke="#b96a38" stroke-width="1.6" fill="none"/>
    <path d="M17 166L72 215M289 211L339 157" fill="none" stroke="#ac673e" stroke-width="7"/>
    <path d="M16 164L72 212M289 208L340 155" fill="none" stroke="#ffdc88" stroke-width="2.6"/>
    <path d="M232 195Q233 183 245 185Q253 183 248 194M106 202l-16-45h15" fill="none" stroke="#70411f" stroke-width="3"/>
    ${lantern(104,171,.9)}${lantern(249,193,.78)}${lantern(41,178,1.06)}
  </g></svg>`;
}
export function sea(){
  return `<div aria-hidden="true" class="distance"><div class="disc"></div>
  <svg class="cape" viewBox="0 0 800 176" preserveAspectRatio="none"><path d="M0 32Q46 9 70 40T130 69L189 130Q209 110 228 125L269 152L328 155L374 131L409 116L443 139L480 148L511 131L540 128L584 98L600 44L637 10L664 37L705 24L729 37L753 20L800 0V176H0Z" fill="#16485b" opacity=".66"/><path d="M0 88L21 107L47 96L106 125L121 136L149 133L205 154L330 161L351 145L382 114L421 115L474 165L589 161L645 131L704 126L739 72L771 81L800 33V176H0Z" fill="#0a3141"/></svg>
  <div class="beacon"><div></div></div><div class="glow"></div><div class="mist"></div></div>
  <div class="surface" aria-hidden="true"></div>
  <canvas class="waves" aria-hidden="true"></canvas>`;
}
const wave=(x,t)=>Math.sin(x*.024-t*1.55)*2.55+Math.cos(x*.04+t*.83)*1.42;
const noise=i=>{const n=Math.sin(974.6+i*18.47)*4512.187;return n-Math.floor(n)};
export function startSea(stage){
  if(!stage)return ()=>{};
  const water=stage.querySelector('canvas'),ctx=water.getContext('2d');
  const boats=[...stage.querySelectorAll('.hull')],quiet=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=true,id=0,stop=false,stamp=-1,w=0,h=0;
  const render=t=>{
    const sw=water.clientWidth,sh=water.clientHeight;if(!sw||!sh)return;
    if(w!==sw||h!==sh){
      w=sw;h=sh;const d=Math.min(2,devicePixelRatio||1);
      water.width=Math.round(w*d);water.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);
    }
    ctx.clearRect(0,0,w,h);
    const scale=Math.min(1,w/540);
    ctx.lineCap='round';
    for(let j=1;j<=260;j++){
      const n=noise(j+521),x=(w*noise(j*3)+.04*w*Math.sin(j+1+t*.58))%w;
      const y=n*h+wave(x,t+j)*scale*.48;
      const moon=Math.max(0,1-Math.abs(x/w-.5)/(.04+.135*n));
      ctx.globalAlpha=(.08+.2*noise(j+32)+moon*.47)*(.7+.3*Math.cos(t*2+j));
      ctx.strokeStyle=moon>.35?'#ffdf96':'#73ebe0';ctx.lineWidth=.75+1.1*n;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+scale*(noise(j*2)*34+2)*(.48+n),y-.4);ctx.stroke();
    }
    boats.forEach((ship,n)=>{
      const x=w*(n ? .75 : .25),a=wave(x-42,t),b=wave(x+42,t);
      const y=scale*(a+b)*.68,rad=Math.atan((b-a)/220);
      ship.style.transform=`translate3d(0,${y.toFixed(2)}px,0) rotate(${rad.toFixed(4)}rad)`;
    });
  };
  function tick(ms){
    if(stop||quiet.matches||document.hidden||!visible)return;
    if(ms-stamp>=32){render(ms/1000);stamp=ms}
    id=requestAnimationFrame(tick);
  }
  function align(){
    const hull=boats[0],card=stage.querySelector('.bills');
    if(!hull||!card)return;
    const line=Math.max(86,hull.offsetTop+hull.offsetHeight*.674);
    const height=Math.min(line+5,hull.offsetHeight*.865+32);
    stage.style.setProperty('--water',line.toFixed(1)+'px');
    stage.style.setProperty('--sky',height.toFixed(1)+'px');
  }
  function resume(){
    cancelAnimationFrame(id);if(stop||document.hidden||!visible)return;
    align();
    if(quiet.matches)render(0);else id=requestAnimationFrame(tick);
  }
  const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;resume()});
  const ro=new ResizeObserver(resume);
  io.observe(stage);ro.observe(stage);ro.observe(boats[0]);ro.observe(stage.querySelector('.bills'));
  document.addEventListener('visibilitychange',resume);quiet.addEventListener('change',resume);
  resume();
  return ()=>{stop=true;cancelAnimationFrame(id);io.disconnect();ro.disconnect();
    document.removeEventListener('visibilitychange',resume);quiet.removeEventListener('change',resume)};
}
