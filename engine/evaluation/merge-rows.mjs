// Derive labels from the *shipped* solver. No network, game saves or user events.
import {routes,orders,packs,fairGraph,validSchedule} from '../reference/festival.js';
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const dir=process.argv[2]||'merge-run';
mkdirSync(dir,{recursive:true});
const limit=64, salt=40321;
function perm(s){
 if(!s.length)return [''];
 return [...new Set([...s].flatMap((v,i)=>perm(s.slice(0,i)+s.slice(i+1)).map(x=>v+x)))].sort();
}
function sample(route,k){
 const list=perm(route.slice(0,4)).flatMap(w=>perm(route.slice(4)).map(e=>w+e));
 const total=list.length;
 let seed=salt+k;
 for(let i=list.length-1;i>0;i--){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const j=Math.floor((seed>>>0)/4294967296*(i+1));
  [list[i],list[j]]=[list[j],list[i]];
 }
 assert(total>=limit);
 return {k,route,total,codes:list.slice(0,limit)};
}
// Rotate the chosen material family to the front. Swap the two piers by their
// remaining manifests. The resulting integers encode all future information
// except costs. Neither a level ID nor a solved distance is an input.
export function encode(sent,board,x,lanes){
 const id=v=>x>4?(v>4?v-4:v+4):v;
 const count=(xs,n)=>Array.from({length:n},(_,i)=>xs.filter(v=>v&&id(v)===i+1).length);
 const base=[sent-1,...[1,2,3].map(v=>Number(v===id(x))),...count(board,8)];
 const ships=lanes.map(lane=>{
  const out=[...lane].flatMap(j=>{
   const c=count(packs[+j],8);
   return [c[0],c[1],c[4],c[5]];
  });
  while(out.length<16)out.push(0);
  return out;
 });
 ships.sort((a,b)=>a.join('')<b.join('')?-1:a.join('')>b.join('')?1:0);
 return [...base,...ships.flat()];
}
const manifest=routes.map(sample);
let rows=[],conflicts=new Map();
for(const part of manifest){
 const {k,codes}=part;
 part.states=part.skipped=part.decisions=part.unsolved=part.dead=0;
 for(const code of codes){
  assert(validSchedule(k,code));
  const g=fairGraph(k,7,true,code);
  part.unsolved+=Number(!Number.isFinite(g.opt));part.dead+=g.dead;part.states+=g.states.length;
  for(let i=0;i<g.states.length;i++){
   const s=g.states[i],d=g.dist[i],moves=g.edges[i];
   if(s.sent===3){assert.equal(d,0);continue}
   // Every legal transition is nonnegative. Zero-cost transitions move a
   // pier forward, so a zero-cost cycle cannot manufacture a solution.
   assert.equal(d,Math.min(...moves.map(m=>m.cost+g.dist[m.j])));
   if(!s.sent)continue;
   for(const {a,j,cost} of moves){
    if(a[0]!=='pair')continue;
    if(!Number.isFinite(d+g.dist[j])){part.skipped++;continue}
    const x=s.board[a[1]],board=s.board.filter(Boolean).slice().sort().join('');
    assert.equal(cost,1);assert.equal(x,s.board[a[2]]);
    const delta=cost+g.dist[j]-d;
    const rule=Number(orders.slice(s.sent).some(r=>r.includes(x))&&!g.states[j].board.includes(x));
    const lanes=[code.slice(s.pier[0],4),code.slice(4+s.pier[1])];
    const features=encode(s.sent,s.board,x,lanes).join('');
    assert.equal(features.length,44);assert(delta>=0);assert(/^[0-7]+$/.test(features));
    if(conflicts.has(features))assert.equal(conflicts.get(features),d+'-'+delta+'-'+rule);
    conflicts.set(features,d+'-'+delta+'-'+rule);
    rows.push([k,code,s.sent,...s.pier,board,x,d,delta,rule,features].join(','));
    part.decisions++;
   }
  }
 }
}
const header='family,schedule,sent,west,east,board,merge,remaining,extra,rule,features';
writeFileSync(join(dir,'moves.csv'),[header,...rows].join('\n')+'\n');
writeFileSync(join(dir,'routes.json'),JSON.stringify({salt,limit,manifest},null,2)+'\n');
console.log('Schedules',routes.length*limit,'merges',rows.length,'unique inputs',conflicts.size);
