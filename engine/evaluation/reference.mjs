// Build expected transitions from the shipped, unmodified browser rules.
// The native project is not allowed to read this file at run time.
import {createWriteStream} from 'node:fs';
import {once} from 'node:events';
import {fairGraph, routes, craft, orderImpact, nextWork, keyOf, canDeliver} from '../reference/festival.js';
import {startDock} from '../reference/docks.js';

const dest = createWriteStream(process.argv[2]);
let seed = Number(process.argv[3] ?? 281226) >>> 0;
const random = () => ((seed = (Math.imul(1664525, seed)+1013904223)>>>0)/4294967296);
const permute = s => {
  const board = [...s.board];
  for (let i = board.length-1; i>0; i--) {
    const j = Math.floor(random()*(i+1));
    [board[i],board[j]] = [board[j],board[i]];
  }
  return {...s,board};
};
const actions = [['deliver'],['ship',0],['ship',1]];
for (let i=0;i<7;i++){
  actions.push(['split',i]);
  for(let j=0;j<7;j++) actions.push(['pair',i,j],['slide',i,j]);
}
actions.push([],['skip'],['pair',-1,0],['pair',7,1],['pair',1,7],['pair','2',1],
  ['pair',0],['pair',0,1,2],['split',7],['split',0,0],['ship',-1],['ship',2],
  ['ship',0,0],['deliver',1],['slide',-1,1],['slide',2,7],['slide',0,1,2]);
const pack = s => [s.id,s.board.join(''),s.pier.join(''),s.sent,s.spent,s.merged,s.split,s.wind].join('/');
const summary = {routes:[],samples:0,legal:0,illegal:0,warnings:0,states:0,edges:0,perLayout:actions.length,seed};
async function write(x){
  if(!dest.write(JSON.stringify(x)+'\n')) await once(dest,'drain');
}
await write({actions,docks:[pack(startDock(0)),pack(startDock(1))]});
for(const id of routes.keys()){
  const g=fairGraph(id);
  const row={route:id+1,states:g.states.length,edges:g.edges.reduce((n,v)=>n+v.length,0),min:g.opt};
  summary.routes.push(row);
  summary.states+=row.states;
  summary.edges+=row.edges;
  for(const [i,origin] of g.states.entries()){
    const alt = permute(origin);
    const sample = [origin];
    if(alt.board.join('')!==origin.board.join(''))sample.push(alt);
    for(const s of sample){
      const positives={};
      const good = [];
      for(const [j,a] of actions.entries()){
        const t=craft(s,a);
        if(!t){summary.illegal++;continue;}
        const warn=orderImpact(s,a,g)?.order??0;
        positives[j]=[pack(t),warn];
        if(warn)summary.warnings++;
        const diff=t.spent-s.spent;
        const k=g.keys.get(keyOf(t));
        if(a[0]!=='slide' && diff+g.dist[k]===g.dist[i] && Number(warn>0)+g.leastWarnings[k]===g.leastWarnings[i])good.push(j);
        summary.legal++;
      }
      if(Boolean(nextWork(s,g))!==Boolean(good.length))throw Error('Inconsistent reference hints');
      await write({s,packed:pack(s),k:keyOf(s),cost:g.dist[i],warnings:g.leastWarnings[i],ready:canDeliver(s),positives,good});
      summary.samples++;
    }
  }
}
dest.end();
await once(dest,'finish');
console.log(JSON.stringify(summary));
