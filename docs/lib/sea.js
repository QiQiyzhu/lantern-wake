/**
 * Lantern Wake | axial, pointy-top, radius-three hexagon.
 * The deterministic rules are shared by the player, replay inspector, solver and workers.
 * No DOM, time, network or random reads in this module.
 */
export const RULES = 'lw.1.0';
export const R = 3, N = 37;
export const DIRS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
export const GRID = [];
const byAxial = new Map(), byLabel = new Map();
for (let r=-R;r<=R;r++) {
  let col=1;
  for (let q=Math.max(-R,-r-R); q<=Math.min(R,-r+R);q++,col++) {
    const id=GRID.length, tag=String.fromCharCode(65+r+R)+col;
    GRID.push({q,r,id,tag,x:(q+r/2)*Math.sqrt(3),y:r*1.5});
    byAxial.set(q+','+r,id); byLabel.set(tag,id);
  }
}
export const cell = tag=>byLabel.get(tag) ?? -1;
export const label = i=>GRID[i]?.tag || '—';
export function distance(a,b) {
  const x=GRID[a],y=GRID[b],u=x.q-y.q,v=x.r-y.r;
  return Math.max(Math.abs(u),Math.abs(v),Math.abs(u+v));
}
export const DIST=GRID.map(a=>GRID.map(b=>distance(a.id,b.id)));
export const RAYS = GRID.map(p=>DIRS.map(([a,b])=>{
  const list=[];
  for(let d=1;d<=2*R;d++){
    const next=byAxial.get((p.q+a*d)+','+(p.r+b*d));
    if(next===undefined)break;
    list.push(next);
  }
  return list;
}));
export const PATH = GRID.map(p=>{
  const out=Array(N).fill(null);
  for(const ray of RAYS[p.id])ray.forEach((id,j)=>out[id]=ray.slice(0,j+1));
  return out;
});
export const ALL=N*2;
export const COST=2;
export const KINDS=['squid','crab','warden'];
export const bitCount = n=>{let i=0;while(n){n&=n-1;i++}return i};
export const chargeMove=u=>u>=N;
export const aim=u=>u%N;
export const code=(at,boost=false)=>at+(boost?N:0);
export const commandText=u=>(chargeMove(u)?'✦ ':'')+label(aim(u));
export function seeded(seed) {
  let a=seed>>>0;
  return ()=>{a=(a+0x6D2B79F5)|0;let z=a;
    z=Math.imul(z^z>>>15,z|1);z^=z+Math.imul(z^z>>>7,z|61);
    return ((z^z>>>14)>>>0)/4294967296;
  };
}
export function int(x,min,max,key){
  if(!Number.isSafeInteger(x)||x<min||x>max)throw new Error(key+' '+min+'–'+max);
  return x;
}
function position(x){
  if(typeof x!=='string'||cell(x)<0)throw new Error('海格坐标无效 / Invalid cell');
  return x;
}
function positions(x,min,max,tag) {
  if(!Array.isArray(x))throw new Error(tag);
  int(x.length,min,max,tag);return x.map(position);
}
export function cleanSpec(s) {
  if(!s||typeof s!=='object'||!Array.isArray(s.enemies))throw new Error('缺少海图 / Missing chart');
  int(s.enemies.length,0,5,'守卫数量 / Enemies');
  const c={
    start:position(s.start),port:position(s.port),
    lights:positions(s.lights,1,5,'灯数 / Lanterns'),rocks:positions(s.rocks,0,12,'礁石 / Reefs'),
    chest:s.chest==null?null:position(s.chest),
    enemies:s.enemies.map(e=>{
      if(!Array.isArray(e)||e.length!==4||!KINDS.includes(e[0]))throw new Error('守卫配置无效 / Enemy');
      return [e[0],position(e[1]),int(e[2],1,9,'守卫耐久 / Health'),int(e[3],0,5,'相位 / Phase')];
    }),
    limit:int(s.limit,3,24,'潮时 / Turn cap'),hp:int(s.hp,1,8,'耐久 / Hull'),
    energy:int(s.energy,0,COST,'潮能 / Charge'),reach:int(s.reach??2,1,3,'航程 / Reach'),
    power:int(s.power??0,0,2,'炮力 / Power'),
  };
  const tiles=[c.start,c.port,...c.lights,...c.rocks,...c.enemies.map(e=>e[1])];
  if(c.chest)tiles.push(c.chest);
  if(new Set(tiles).size!==tiles.length)throw new Error('同一格有两个物件 / Overlapping objects');
  return c;
}
// Only the enumerated numeric adjustments may enter experimental runs.
export function tuning(input={}) {
  const limits={tide:[-3,5],hull:[-2,3],charge:[-2,2],phase:[-2,3],power:[0,2],reach:[-1,1]};
  const b={};
  for(const k of Object.keys(limits)) b[k]=int(input[k]??0,...limits[k],k);
  return b;
}
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function adjust(spec,params={}){
  const s=cleanSpec(spec),p=tuning(params);
  s.limit=clamp(s.limit+p.tide,3,24);
  s.hp=clamp(s.hp+p.hull,1,8);
  s.energy=clamp(s.energy+p.charge,0,COST);
  s.power=clamp(s.power+p.power,0,2);
  s.reach=clamp(s.reach+p.reach,1,3);
  for(const row of s.enemies)row[3]=(row[3]+6+p.phase)%6;
  return s;
}
// An attack is telegraphed BEFORE sailing. Reefs block rays; rings travel under them.
function sector(kind,at,phase,turn,rock){
  const d=(phase+turn)%6;
  const ray=k=>{
    const out=[];
    for(const x of RAYS[at][k%6]){if(rock[x])break;out.push(x)}
    return out;
  };
  const ring=n=>GRID.filter(t=>DIST[t.id][at]===n&&!rock[t.id]).map(p=>p.id);
  if(kind==='crab')return ring(1+d%2);
  if(kind==='warden')return d%2===0?[...ray(d),...ray(d+2),...ray(d+4)]:ring(d===3?2:1);
  return ray(d);
}
export function compile(spec) {
  const s=cleanSpec(spec), rocks=new Uint8Array(N), light=new Uint8Array(N), foe=new Int8Array(N).fill(-1);
  s.rocks.forEach(tag=>rocks[cell(tag)]=1);
  s.lights.forEach((tag,i)=>light[cell(tag)]=1<<i);
  const enemies=s.enemies.map(([kind,t,hp,phase],j)=>{
    const at=cell(t);foe[at]=j;
    const attacks=Array.from({length:6},(_,turn)=>sector(kind,at,phase,turn,rocks));
    const mask=attacks.map(a=>{const b=new Uint8Array(N);a.forEach(i=>b[i]=1);return b});
    return {kind,at,hp,phase,attacks,mask,boss:kind==='warden'};
  });
  const L={...s,spec:s,start:cell(s.start),port:cell(s.port),chest:cell(s.chest),rocks,light,foe,enemies,all:(1<<s.lights.length)-1};
  L.options=GRID.map(p=>RAYS[p.id].map(row=>{
    const a=[];for(const t of row){if(rocks[t]||a.length>=L.reach+1)break;a.push(t)}
    return a;
  }));
  return L;
}
export function initial(L) {
  return {at:L.start,turn:0,hp:L.hp,energy:L.energy,lit:0,loot:0,health:L.enemies.map(x=>x.hp),status:'sailing'};
}
export function ready(L,s) {
  return s.lit===L.all&&L.enemies.every((e,k)=>!e.boss||!s.health[k]);
}
export function danger(L,s) {
  const counts=new Uint8Array(N);
  for(let j=0;j<L.enemies.length;j++){
    if(s.health[j]<=0)continue;
    for(const i of L.enemies[j].attacks[s.turn%6])counts[i]++;
  }
  return counts;
}
export function legal(L,s,mode='both'){
  if(s.status!=='sailing')return [];
  const a=[],normal=mode!=='boost',boost=s.energy>=COST&&mode!=='normal';
  for(const ray of L.options[s.at]) {
    for(let j=0;j<ray.length;j++){
      const p=ray[j],k=L.foe[p];
      if(k>=0&&s.health[k])break;
      if(normal&&j<L.reach)a.push(p);
      if(boost)a.push(p+N);
    }
  }
  return a;
}
export function valid(L,s,a){
  if(!Number.isSafeInteger(a)||a<0||a>=ALL||s.status!=='sailing')return false;
  const go=a>=N, row=PATH[s.at][aim(a)];
  if(!row||(go&&s.energy<COST)||row.length>L.reach+(go?1:0))return false;
  for(const id of row)if(L.rocks[id]||(L.foe[id]>=0&&s.health[L.foe[id]]))return false;
  return true;
}
// Deliberate order: charge cost -> pick up along route -> ram at destination ->
// surviving sentinels resolve -> hull -> beacon -> clock -> trapped. The last turn counts.
function step(L,s,a,detail) {
  const boosted=a>=N, at=a%N, path=PATH[s.at][at],turn=s.turn+1;
  let lit=s.lit,loot=s.loot,energy=s.energy-(boosted?COST:0);
  for(const i of path){
    if(L.light[i]&&!(lit&L.light[i])){lit|=L.light[i];energy=Math.min(COST,energy+1)}
    if(i===L.chest)loot=1;
  }
  const strength=(path.length>1?2:1)+Number(boosted)+L.power;
  let harm=0,boss=false,dealt=0,kills=0,shots=0;
  const health=s.health.slice();
  for(let j=0;j<L.enemies.length;j++){
    if(!health[j])continue;
    const e=L.enemies[j];
    if(DIST[e.at][at]===1) {
      const d=Math.min(health[j],strength);
      dealt+=d;health[j]-=d;
      if(detail)detail.hits.push({at:e.at,k:j,d,left:health[j]});
      if(!health[j]){kills++;continue}
    }
    if(e.boss)boss=true;
    if(e.mask[s.turn%6][at]){
      shots++;if(!boosted)harm++;
      if(detail)detail.src.push(j);
    }
  }
  const hp=Math.max(0,s.hp-harm);
  const status=hp<=0?'sunk':lit===L.all&&!boss&&at===L.port?'won':turn>=L.limit?'late':'sailing';
  const next={at,turn,hp,energy,lit,loot,health,status};
  if(status==='sailing'&&!L.options[at].some(r=>r.length&&(L.foe[r[0]]===-1||!health[L.foe[r[0]]])))next.status='trapped';
  if(detail)Object.assign(detail,{at,path,boosted,strength,dealt,kills,shots,harm,got:bitCount(lit)-bitCount(s.lit),chest:loot-s.loot,next});
  return next;
}
export function advance(L,s,a){
  if(!valid(L,s,a))throw new Error('非法航行 / Illegal move at step '+(s.turn+1));
  return step(L,s,a,null);
}
export function preview(L,s,a){
  if(!valid(L,s,a))return null;
  const detail={hits:[],src:[]};step(L,s,a,detail);return detail;
}
export function medals(L,s,par) {
  if(s.status!=='won')return 0;
  return 1+Number(s.hp===L.hp)+Number(s.turn<=par);
}
export function earnings(L,s) {
  const enemies=L.enemies.reduce((n,e,i)=>n+(!s.health[i]?e.boss?5:2:0),0);
  return s.status==='won'?bitCount(s.lit)*3+s.loot*5+enemies+Math.max(0,L.limit-s.turn):0;
}
export function run(L,commands) {
  if(!Array.isArray(commands)||commands.length>L.limit)throw new Error('航迹过长 / Replay length');
  const states=[initial(L)],events=[];
  for(const a of commands) {
    const frame=preview(L,states.at(-1),a);
    if(!frame)throw new Error('第 '+states.length+' 步与海图冲突 / Invalid replay');
    states.push(frame.next);events.push(frame);
  }
  return {states,events,end:states.at(-1)};
}
export function stateKey(s){
  return [s.turn%6,s.at,s.hp,s.energy,s.lit,s.loot,...s.health].join('');
}
// Reverse BFS of the relaxed problem. Rocks remain, guards disappear and tide is
// always available. Distances are lower bounds, never a promise of a legal route.
const boundsCache=new WeakMap();
export function bounds(L) {
  if(boundsCache.has(L))return boundsCache.get(L);
  const n=L.all+1,keys=N*n,rev=Array.from({length:keys},()=>[]);
  for(let start=0;start<N;start++) {
    if(L.rocks[start])continue;
    for(const ray of L.options[start]){
      let pass=0;
      for(const at of ray){
        pass|=L.light[at];
        for(let mask=0;mask<n;mask++)rev[at*n+(mask|pass)].push(start*n+mask);
      }
    }
  }
  const goal=L.port*n+L.all, q=[goal], d=new Uint8Array(keys).fill(255);d[goal]=0;
  for(let i=0;i<q.length;i++){
    const k=q[i];for(const j of rev[k])if(d[j]===255){d[j]=d[k]+1;q.push(j)}
  }
  const fn=s=>d[s.at*n+s.lit];boundsCache.set(L,fn);return fn;
}
// Breadth-first search over playable state. The first finishing layer proves a shortest
// route. Optional cap keeps editor feedback bounded, "budget" never means unsolvable.
export function solve(L,from=initial(L),budget=85000,flawless=false){
  if(from.status!=='sailing')return {status:from.status==='won'?'solved':'impossible',route:[],visited:0};
  const lower=bounds(L);
  if(lower(from)+from.turn>L.limit)return {status:'impossible',route:[],visited:0};
  const nodes=[{s:from,a:-1,parent:-1}];
  const id=s=>s.at+'|'+s.turn%6+'|'+s.lit+'|'+s.energy+'|'+s.health.join('');
  const best=new Map([[id(from),from.hp]]);
  let head=0,finish=-1,quality=-Infinity;
  while(head<nodes.length){
    const {s}=nodes[head];
    if(finish>=0&&s.turn>=nodes[finish].s.turn)break;
    if(head>=budget&&finish<0)return {status:'budget',route:[],visited:head};
    for(const a of legal(L,s)){
      const n=step(L,s,a,null);
      if((flawless&&n.hp<from.hp)||n.turn+lower(n)>L.limit)continue;
      if(n.status==='won'){
        const q=100*n.hp+earnings(L,n);
        if(q>quality){
          quality=q;finish=nodes.length;nodes.push({s:n,a,parent:head});
        }
      }else if(n.status==='sailing'&&finish<0){
        const k=id(n); if((best.get(k)||0)>=n.hp)continue;
        best.set(k,n.hp);nodes.push({s:n,a,parent:head});
      }
    }
    head++;
  }
  const route=[];
  for(let p=finish;p>0;p=nodes[p].parent)route.push(nodes[p].a);
  return {status:finish>=0?'solved':'impossible',route:route.reverse(),visited:head};
}
