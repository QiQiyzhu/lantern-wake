import {compile,initial,run,adjust,cell,DIST,bitCount,danger,bounds,legal} from './sea.js';
import {LEVELS,byId} from './charts.js';
import {FIRST} from './first.js';
import {simulate,stream,unpackResult,packResult} from './pilot.js';
import {PROTOCOL} from './protocol.js';
import {summarize,groupSummaries} from './stats.js';
export function armSpec(id,arm='b'){
  return arm==='a'?FIRST[id-1].spec:byId(id).spec;
}
export function mapPair(id,source='release',changes={}){
  const spec=byId(id).spec;
  if(source==='first')return [compile(FIRST[id-1].spec),compile(spec)];
  const start=source==='edit-first'?FIRST[id-1].spec:spec;
  return [compile(start),compile(adjust(start,changes))];
}
export function simulatePairs({ids=LEVELS.map(l=>l.id),brains=[0,1,2],start=PROTOCOL.offset,n=PROTOCOL.blocks,source='first',changes={}},onGroup=null) {
  const rows=[];
  for(const id of ids){
    const [A,B]=mapPair(id,source,changes);
    for(const brain of brains){
      for(let i=0;i<n;i++){
        const seed=start+i, r=stream(seed,id,brain);
        const a=simulate(A,brain,r),b=simulate(B,brain,r);
        rows.push({id,brain,seed,a,b});
      }
      if(onGroup)onGroup(rows.length);
    }
  }
  return rows;
}
export function compact(rows) {
  return rows.map(({id,brain,seed,a,b})=>[id,brain,seed,packResult(a),packResult(b)]);
}
export function expand(rows) {
  return rows.map(([id,brain,seed,a,b])=>{
    const n=byId(id).spec.lights.length;
    return {id,brain,seed,a:unpackResult(a,n),b:unpackResult(b,n)};
  });
}
export function reproduce(row,arm,source='first',changes={}) {
  const [A,B]=mapPair(row.id,source,changes),L=arm==='a'?A:B;
  const pilot=simulate(L,row.brain,stream(row.seed,row.id,row.brain),true);
  if(JSON.stringify(packResult(pilot))!==JSON.stringify(packResult(row[arm])))throw new Error('航迹与指标不符 / Replay mismatch');
  const frames=run(L,pilot.commands);
  return {L,...frames,commands:pilot.commands,pilot};
}
export function digestRows(pairs,boot=PROTOCOL.resamples){
  return {all:summarize(pairs,boot),byLevel:groupSummaries(pairs,'id',boot),byBrain:groupSummaries(pairs,'brain',boot),target:summarize(pairs.filter(r=>PROTOCOL.changed.includes(r.id)),boot)};
}
export const featureLabels=[
 ['已收灯比例','Lights found'],['耐久占比','Hull left'],['当前潮能','Charge'],['与终点的距离','Port distance'],
 ['剩余回合','Turns left'],['最短余步下界','Relaxed distance'],['重复落点数','Revisited'],['累计命中','Damage dealt'],
 ['守卫剩余耐久','Guard HP'],['下步可选航点','Reachable cells'],['落点受威胁','Threats'],['余步裕量','Turn margin'],
];
export function features(L,states,landmark=3){
  if(states.length<=landmark||states[landmark].status!=='sailing')return null;
  const s=states[landmark],prefix=states.slice(0,landmark+1),pre=prefix.slice(1);
  const hp=s.health.reduce((a,b)=>a+b,0);
  const cap=L.enemies.reduce((n,e)=>n+e.hp,0);
  const near=Math.min(25,bounds(L)(s));
  return [bitCount(s.lit)/L.lights.length,s.hp/L.hp,s.energy,DIST[s.at][L.port],L.limit-s.turn,near,prefix.length-new Set(prefix.map(x=>x.at)).size,cap-hp,hp,legal(L,s,'normal').length,danger(L,s)[s.at],L.limit-s.turn-near];
}
export function predict(model,vector,level) {
  if(!vector||!model||!model.center[level-1])return null;
  const impact=model.col.map((k,i)=>(vector[k]-model.center[level-1][i])/model.scale[i]*model.coef[i]);
  const raw=impact.reduce((a,b)=>a+b,model.intercept[level-1]);
  return {p:1/(1+Math.exp(-raw)),impact};
}
