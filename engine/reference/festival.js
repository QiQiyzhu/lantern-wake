// Lantern Fair. The same cost rules drive the screen, hint path and supply audit.
// IDs 1..4 paper, 5..8 shell. IDs 0 and 9 are an empty space and a cosmetic.
export const fairVersion='LF-1';
export const fairKey='lantern:fair:1',awardKey='lantern:whale:1';
export const orders=[[2,6],[3,7],[4,8]];
export const packs=[[1,2],[5,6],[1,6],[5,2],[1,1],[2,2],[5,5],[6,6],[1,5],[2,6]];
export const routes=['24056731','70463521','69875849','13023201','64557467','57644756','28991830'];
export const rank=x=>x?(x-1)%4+1:0;
export const material=x=>x?1<<(rank(x)-1):0;
export const fairDay=(timestamp=Date.now())=>((Math.floor((timestamp+28800000)/86400000)+3)%7+7)%7;
export const done=s=>s.sent===orders.length;
export const canDeliver=s=>!done(s)&&orders[s.sent].every(x=>s.board.includes(x));
export const spaces=s=>s.board.filter(x=>!x).length;
export function sailing(s,lane){
  if(!s.sent||done(s)||s.pier[lane]>=4)return null;
  return packs[+(s.schedule??routes[s.id])[lane*4+s.pier[lane]]];
}
export function isFairWind(s,lane){return !!sailing(s,lane)?.some(x=>s.board.includes(x))}
export function openFair(id=0,capacity=7){
  if(!Number.isInteger(id)||!routes[id]||!Number.isInteger(capacity)||capacity<4||capacity>16)throw Error('Bad schedule or bench size');
  const board=Array(capacity).fill(0);
  [0,capacity-1,1,capacity-2].forEach((k,i)=>board[k]=[1,5,1,5][i]);
  if(capacity===9){board[3]=board[0];board[0]=0;board[5]=board[8];board[8]=0}
  return {id,board,pier:[0,0],sent:0,spent:0,merged:0,split:0,wind:0};
}
export function craft(s,a){
  if(done(s)||!Array.isArray(a))return null;
  const [kind,i,j]=a,b=s.board.slice(),p=s.pier.slice(),x=b[i];
  const q={...s,board:b,pier:p,spent:s.spent+1};
  if(kind==='ship'){
    if(a.length!==2||(i!==0&&i!==1)||spaces(s)<2)return null;
    const pair=sailing(s,i);if(!pair)return null;
    if(isFairWind(s,i)){q.spent--;q.wind++}
    for(const n of pair)b[b.indexOf(0)]=n;
    p[i]++;
  }else if(kind==='deliver'){
    if(a.length!==1||!canDeliver(s))return null;
    for(const n of orders[s.sent])b[b.indexOf(n)]=0;
    q.sent++;
  }else{
    if(!Number.isInteger(i)||!x)return null;
    if(kind==='split'){
      if(a.length!==2||rank(x)<2||!spaces(s))return null;
      b[i]--;b[b.indexOf(0)]=x-1;q.split++;
    }else if(kind==='pair'){
      if(a.length!==3||!Number.isInteger(j)||i===j||b[j]!==x||rank(x)>=4)return null;
      b[j]=x+1;b[i]=0;q.merged++;
    }else if(kind==='slide'){
      if(a.length!==3||!Number.isInteger(j)||b[j]!==0)return null;
      b[j]=x;b[i]=0;q.spent--;
    }else return null;
  }
  return q;
}
// Quotient by permutation of occupied cells. A free move changes neither the
// cost nor the set of legal items. One representative of each move suffices.
export const keyOf=s=>s.sent+':'+s.pier.join('')+':'+s.board.filter(Boolean).sort().join('');
export function decisions(s,allowSplit=true){
  if(done(s))return [];
  const a=[],room=spaces(s);
  if(canDeliver(s))a.push(['deliver']);
  for(const x of new Set(s.board))if(x){
    const i=s.board.indexOf(x),j=s.board.lastIndexOf(x);
    if(i!==j&&rank(x)<4)a.push(['pair',i,j]);
  }
  if(room>=2)for(const l of [0,1])if(sailing(s,l))a.push(['ship',l]);
  if(allowSplit&&room)for(const x of new Set(s.board))if(rank(x)>1)a.push(['split',s.board.indexOf(x)]);
  return a;
}
export function manifest(s){
  const bag=[0,0],delivered=[0,0],sea=[0,0];
  const add=(arr,x)=>{if(x)arr[+(x>4)]+=material(x)};
  s.board.forEach(x=>add(bag,x));
  for(let j=0;j<s.sent;j++)orders[j].forEach(x=>add(delivered,x));
  for(const lane of [0,1])for(let i=s.pier[lane];i<4;i++)packs[+(s.schedule??routes[s.id])[4*lane+i]].forEach(x=>add(sea,x));
  return {bag,delivered,sea,total:bag.map((x,j)=>x+delivered[j]+sea[j])};
}
export function replayFair(id,history){
  if(!Array.isArray(history)||history.length>2048)throw Error('Invalid action list');
  let s=openFair(id);
  for(const step of history){s=craft(s,step);if(!s)throw Error('Invalid fair action')}
  return s;
}
// Directed graph including recoverable over-merges. A reverse 0/1 shortest
// path pass marks every reachable state that can still complete all orders.
// A workshop schedule may change order but never the cargo of either pier.
export function validSchedule(id,code){
  if(!Number.isInteger(id)||id<0||id>=routes.length||typeof code!=='string'||!/^\d{8}$/.test(code))return false;
  const bag=(s,i)=>s.slice(i,i+4).split('').sort().join('');
  return [0,4].every(i=>bag(code,i)===bag(routes[id],i));
}
export function fairGraph(id,capacity=7,allowSplit=true,schedule=null){
  const states=[],keys=new Map(),back=[],edges=[];
  function intern(s){
    const k=keyOf(s);if(keys.has(k))return keys.get(k);
    const j=states.length;keys.set(k,j);states.push(s);back.push([]);edges.push([]);return j;
  }
  const start=openFair(id,capacity);
  if(schedule!==null){
    if(!validSchedule(id,schedule))throw Error('Cargo does not match the selected piers');
    start.schedule=schedule;
  }
  intern(start);
  for(let i=0;i<states.length;i++){
    const s=states[i];
    for(const a of decisions(s,allowSplit)){
      const q=craft(s,a),j=intern(q),cost=q.spent-s.spent;
      back[j].push([i,cost]);edges[i].push({a,j,cost});
    }
  }
  const dist=new Float64Array(states.length).fill(Infinity),stack=[];
  let front=[],later=[];
  states.forEach((s,i)=>{if(done(s)){dist[i]=0;front.push(i)}});
  for(let d=0;front.length;d++){
    while(front.length){
      const u=front.pop();if(dist[u]!==d)continue;
      stack.push(u);
      for(const [v,c] of back[u])if(d+c<dist[v]){
        dist[v]=d+c;(c===0?front:later).push(v);
      }
    }
    front=later;later=[];
  }
  const dead=states.reduce((n,s,i)=>n+Number(!Number.isFinite(dist[i])),0);
  // Among equally short completions, minimise order warnings. A zero cost
  // shipment always advances a pier, so optimal edges form an acyclic graph.
  const leastWarnings=new Float64Array(states.length).fill(Infinity);
  const shipped=s=>s.pier[0]+s.pier[1];
  stack.sort((a,b)=>dist[a]-dist[b]||shipped(states[b])-shipped(states[a]));
  for(const i of stack){
    if(done(states[i])){leastWarnings[i]=0;continue}
    for(const {a,j,cost} of edges[i]){
      if(dist[i]!==dist[j]+cost)continue;
      const warns=Number(lostOrder(states[i],a,states[j])>=0);
      leastWarnings[i]=Math.min(leastWarnings[i],warns+leastWarnings[j]);
    }
  }
  return {keys,states,edges,dist,dead,opt:dist[0],max:dist[stack.at(-1)],leastWarnings,allowSplit};
}
export function nextWork(s,graph){
  const index=graph.keys.get(keyOf(s));
  if(index==null||!Number.isFinite(graph.dist[index])||done(s))return null;
  const D=graph.dist[index];
  for(const a of decisions(s,graph.allowSplit)){
    const v=craft(s,a),j=graph.keys.get(keyOf(v)),d=graph.dist[j];
    const cost=v.spent-s.spent;
    if(d+cost!==D)continue;
    const warns=Number(lostOrder(s,a,v)>=0);
    if(warns+graph.leastWarnings[j]===graph.leastWarnings[index])return {a,d,cost};
  }
  return null;
}

// A reversible decision exercise, with no write access to the player's route.
export const trialSteps=[['pair',0,1],['pair',5,6],['deliver'],['ship',0],['pair',0,1],['ship',0],['ship',0],['pair',0,4],['pair',2,4],['ship',1],['ship',1],['pair',2,6],['pair',4,6],['ship',0],['pair',0,4],['split',6]];
function lostOrder(s,a,after){
  if(a[0]!=='pair')return -1;
  const piece=s.board[a[1]];
  if(after.board.includes(piece))return -1;
  return orders.findIndex((row,i)=>i>=s.sent&&row.includes(piece));
}
export function orderImpact(s,a,graph){
  if(a?.[0]!=='pair')return null;
  const after=craft(s,a);if(!after)return null;
  const piece=s.board[a[1]];
  const n=lostOrder(s,a,after);
  if(n<0)return null;
  const remaining=graph.dist[graph.keys.get(keyOf(s))];
  const committed=1+graph.dist[graph.keys.get(keyOf(after))];
  return {order:n+1,piece,ready:n===s.sent&&canDeliver(s),remaining,committed,extra:committed-remaining};
}
