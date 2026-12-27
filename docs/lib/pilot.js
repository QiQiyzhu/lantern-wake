/** Reproducible scripted pilots. None of the labels represents a human or a skill estimate. */
import { N,ALL,cell,DIST,seeded,initial,bounds,bitCount,legal,preview,aim,chargeMove,earnings } from './sea.js';
export const PILOTS=[
  {id:'light',name:['逐灯','Collector'],detail:['追最近的灯，偶尔探索，不主动避开攻击。','Chases nearby lights. Sometimes explores and ignores incoming shots.']},
  {id:'safe',name:['避险','Cautious'],detail:['同样追灯，但会计入落点风险和重复路径。','Pursues lights while penalizing damage and loops.']},
  {id:'plot',name:['领航','Navigator'],detail:['参考移除敌人、始终可乘潮时的最少余步，估计路线代价。','Estimates distance with an optimistic route through the reefs.']}
];
// Pre-index static locations. The random stream is keyed by (seed, turn, action) so that
// changing one arm's legal move count does not consume a different stream for the next turn.
function noise(seed,turn,x) {
  let a=(seed^Math.imul(turn+1,0x9e3779b1)^Math.imul(x+991,0x7feb352d))>>>0;
  a=Math.imul(a^a>>>16,0x21f0aaad);
  a=Math.imul(a^a>>>15,0x735a2d97);
  return ((a^a>>>15)>>>0)/4294967296;
}
const caches=new WeakMap();
function context(L){
  if(caches.has(L))return caches.get(L);
  const lamps=L.lights.map(cell),boss=L.enemies.findIndex(x=>x.boss),lower=bounds(L);
  const nearest=Array.from({length:L.all+1},(_,mask)=>Array.from({length:N},(_,pos)=>{
    let near=20;
    for(let j=0;j<lamps.length;j++)if(!(mask&(1<<j)))near=Math.min(near,DIST[pos][lamps[j]]);
    return near===20?DIST[pos][L.port]:near;
  }));
  const ctx={lamps,boss,nearest,lower}; caches.set(L,ctx);return ctx;
}
export function stream(seed,id,k) {
  const x=seeded(seed^Math.imul(id+37,613566757)^Math.imul(k+1,0x7fffffed));
  return Math.floor(x()*4294967296);
}
export function choose(L,s,brain,seed,visits) {
  const {boss,nearest,lower}=context(L);
  const idx=brain,epsilon=[.095,.052,.029][idx],temp=[1.3,.98,.68][idx];
  const exploring=noise(seed,s.turn,ALL)<epsilon;
  let high=-Infinity,best=null;
  for(const a of legal(L,s)){
    const d=preview(L,s,a),n=d.next;
    if(n.status==='won')return a;
    const bossHealth=boss>=0?n.health[boss]:0, bossDelta=boss>=0?s.health[boss]-bossHealth:0;
    const target=(bossHealth&&n.lit===L.all)?DIST[n.at][L.enemies[boss].at]:nearest[n.lit][n.at];
    let value=-1.6*target+d.got*7+d.chest*.64+d.kills*.24+d.dealt*.21+3.8*bossDelta;
    if(idx===2){
      // The relaxed chart can sail through a guard. A small destruction bonus helps
      // open that corridor without giving this policy the exact solver's next move.
      value=-4.4*lower(n)-.82*target+3*d.got+.8*d.chest+.95*d.kills+.55*d.dealt+3.8*bossDelta;
      if(bossHealth>0)value-=.70*DIST[n.at][L.enemies[boss].at];
    }
    value-=visits[n.at]*[.63,1.1,.92][idx];
    if(idx>0)value-=[0,3.05,2.65][idx]*d.harm+(n.hp===0?60:0);
    if(chargeMove(a))value-= .72+(d.path.length<=L.reach&&!d.shots&&!d.got&&d.dealt===0?.85:0);
    if(n.at===L.port&&(n.lit!==L.all||bossHealth))value-=.4;
    const u=noise(seed,s.turn,a);
    const score=exploring?u:value-temp*Math.log(-Math.log(Math.max(u,1e-9)));
    if(score>high){high=score;best=a}
  }
  return best;
}
export function simulate(L,brain,seed,trace=false) {
  const visited=new Uint8Array(N), commands=[],states=trace?[]:null;
  let s=initial(L),blocked=0,boosts=0,hits=0,first=null,firstHarm=null,damage=0,steps=0,miss=0;
  let collectedAt=null;
  if(trace)states.push(s);
  while(s.status==='sailing'){
    visited[s.at]++;
    const a=choose(L,s,brain,seed,visited);
    if(a==null){s={...s,status:'trapped'};break}
    const d=preview(L,s,a);s=d.next;
    if(trace){commands.push(a);states.push(s)}
    if(s.lit&&first===null)first=s.turn;
    if(d.harm&&firstHarm===null)firstHarm=s.turn;
    if(s.lit===L.all&&collectedAt===null)collectedAt=s.turn;
    damage+=d.harm;boosts+=Number(d.boosted);blocked+=d.shots-d.harm;hits+=d.dealt;steps+=d.path.length;
    if(visited[s.at])miss++;
  }
  const r={won:Number(s.status==='won'),result:s.status,turns:s.turn,at:s.at,hp:s.hp,lights:bitCount(s.lit),required:L.lights.length,first,
    collectedAt,firstHarm,damage,boosts,blocked,hits,steps,revisited:miss,pearls:earnings(L,s),chest:s.loot};
  if(trace)Object.assign(r,{commands,states});
  return r;
}
export function packResult(r) {
  return [r.result==='won'?1:r.result==='late'?0:r.result==='sunk'?-1:-2,r.turns,r.hp,r.at,r.lights,r.first??0,r.collectedAt??0,r.firstHarm??0,r.damage,r.boosts,r.blocked,r.hits,r.steps,r.revisited,r.pearls,r.chest];
}
export function unpackResult(t,required){
  const [why,turns,hp,at,lights,first,collectedAt,firstHarm,damage,boosts,blocked,hits,steps,revisited,pearls,chest]=t;
  return {won:Number(why===1),result:why===1?'won':why===0?'late':why===-1?'sunk':'trapped',turns,hp,at,lights,required,first:first||null,collectedAt:collectedAt||null,firstHarm:firstHarm||null,damage,boosts,blocked,hits,steps,revisited,pearls,chest};
}
