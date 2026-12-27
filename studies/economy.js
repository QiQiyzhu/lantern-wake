// Check all paired outputs against first principles before building the balance workbook.
// Execute from a release checkout with docs/, or from the GitHub tree with docs/.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const base=fileURLToPath(new URL('../docs/',import.meta.url));
const load=name=>import(pathToFileURL(path.join(base,'lib',name+'.js')));
const data=name=>JSON.parse(fs.readFileSync(path.join(base,'data',name+'.json'),'utf8'));
const {compile,run,earnings,label,bitCount,COST}=await load('sea');
const {simulate,stream,packResult}=await load('pilot');
const {LEVELS}=await load('charts'),{FIRST}=await load('first');
const {variants,scene}=await load('diverge');
const {packs,orders,routes,material,openFair}=await load('festival');
const pairs=data('paired'),report=data('scorecard'),ais=data('audit'),fair=data('fair'),fork=data('fork');
const config=[3,5,2,5,1];
const lines=LEVELS.map((level,i)=>({
 id:level.id,name:level.name[0],n:0,winA:0,winB:0,up:0,down:0,sinkA:0,sinkB:0,turnA:0,turnB:0,pristineA:0,pristineB:0,
 lights:0,chest:0,normal:0,boss:0,early:0,pearls:0,trial:0
}));
const maps=LEVELS.map((l,i)=>[compile(FIRST[i].spec),compile(l.spec)]);
const keys=new Set();
for(const [id,bot,seed,pa,pb] of pairs){
 const key=[id,bot,seed].join('/');assert(!keys.has(key));keys.add(key);
 const [A,B]=maps[id-1],q=lines[id-1],rng=stream(seed,id,bot);
 const a=simulate(A,bot,rng,true),b=simulate(B,bot,rng,true);
 assert.deepEqual(pa,packResult(a));assert.deepEqual(pb,packResult(b));
 const ar=run(A,a.commands),br=run(B,b.commands);
 assert.deepEqual(ar.end,a.states.at(-1));assert.deepEqual(br.end,b.states.at(-1));
 q.n++;q.winA+=a.won;q.winB+=b.won;
 q.sinkA+=Number(a.result==='sunk');q.sinkB+=Number(b.result==='sunk');
 q.turnA+=a.turns;q.turnB+=b.turns;
 q.pristineA+=Number(a.won&&a.hp===A.hp);q.pristineB+=Number(b.won&&b.hp===B.hp);
 q.up+=Number(!a.won&&b.won);q.down+=Number(a.won&&!b.won);
 q.pearls+=b.pearls;
 if(!b.won){assert.equal(b.pearls,0);continue;}
 let killed=0,warden=0;
 for(const [j,hp] of br.end.health.entries()){
   if(!hp)B.enemies[j].boss?warden++:killed++;
 }
 const count=[bitCount(br.end.lit),br.end.loot,killed,warden,B.limit-br.end.turn];
 assert.equal(earnings(B,br.end),count.reduce((s,n,j)=>s+config[j]*n,0));
 const [lamps,chest,normal,boss,early]=count;
 q.lights+=lamps;q.chest+=chest;q.normal+=normal;q.boss+=boss;q.early+=early;
 q.trial+=b.pearls+chest;
}
for(const [i,q] of lines.entries()){
 const r=report.byLevel[i];
 assert.deepEqual([q.n,q.winA,q.winB,q.up,q.down,q.sinkA,q.sinkB,q.turnA,q.turnB,q.pristineA,q.pristineB,q.pearls],
 [r.n,r.a.wins,r.b.wins,r.gained,r.lost,r.a.sinks,r.b.sinks,r.a.turns,r.b.turns,r.a.pristine,r.b.pristine,r.b.pearls]);
 assert.equal(q.winB-q.winA,q.up-q.down);
 assert.equal(q.n,ais.levels[i].total);
}
const sc=scene({});
const options=variants(sc,0).map(({trace,won,turn,hp,lamps})=>{
 const e=trace.events[0],i=trace.events.findIndex(h=>h.chest>0);
 assert.deepEqual(run(sc.L,trace.commands).end,trace.end);
 return [label(e.at),e.boosted?'乘潮':'航行',e.path.length,e.strength,e.dealt,e.kills,e.next.energy,i>=0?i+1:'未取',lamps,hp,turn,({won:'通关',sunk:'沉没',late:'超时',trapped:'受困'})[trace.end.status]];
}).sort((a,b)=>a[0].localeCompare(b[0]));
const units=arr=>[0,1].map(n=>arr.reduce((s,x)=>s+(x&&Math.floor((x-1)/4)===n?material(x):0),0));
const programs=routes.map((s,i)=>{
 const start=units(openFair(i).board), incoming=units([...s].flatMap(n=>packs[Number(n)]));
 const wanted=units(orders.flat());
 assert.deepEqual(start.map((x,j)=>x+incoming[j]),wanted);
 return {id:i+1,start,incoming,wanted};
});
const out={version:'LW 1.2',cost:COST,config,lines,options,programs,orders:orders.map(units),ci:report.all.ci,
 check:{n:ais.verified,winA:ais.levels.reduce((n,l)=>n+l.wins_a,0),winB:ais.levels.reduce((n,l)=>n+l.wins_b,0),up:ais.levels.reduce((n,l)=>n+l.gained,0),down:ais.levels.reduce((n,l)=>n+l.lost,0),earnB:report.all.b.pearls},
 stress:[fork.audit,fork.replica].map(r=>[r.start,r.n,r.total,r.B,r.netPolicy,r.up,r.down,r.bag.lostWin.pairs,r.bag.lostWin.wonAfter]),fair:fair.rows};
process.stdout.write(JSON.stringify(out,null,2)+'\n');
