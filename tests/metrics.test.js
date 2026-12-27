import {test} from 'node:test';
import A from 'node:assert/strict';
import fs from 'node:fs';
import {readCohorts,template,names,evaluate,validateRow} from '../docs/lib/groups.js';
import {independent,planSample,summarize,bootstrap,wilson} from '../docs/lib/stats.js';
import {compile,initial,run,solve,medals,RULES} from '../docs/lib/sea.js';
import {csv,trial,rawRecord} from '../docs/lib/records.js';
import {FIRST} from '../docs/lib/first.js';
import {LEVELS} from '../docs/lib/charts.js';
import {PROTOCOL} from '../docs/lib/protocol.js';
import {expand,digestRows,simulatePairs,compact,reproduce,features,predict} from '../docs/lib/compare.js';
import {simulate,stream,packResult} from '../docs/lib/pilot.js';
import {experiment,rank,inspectMap} from '../docs/lab/compute.js';
const data=k=>JSON.parse(fs.readFileSync(new URL('../docs/data/'+k+'.json',import.meta.url)));
const raw=data('paired'),all=expand(raw),summary=data('scorecard'),model=data('risk');
test('unique assignment, complete paired blocks, compact round-trip and unchanged controls',()=>{
  A.equal(all.length,18432);
  A.equal(new Set(all.map(r=>[r.id,r.brain,r.seed].join(':'))).size,18432);
  A.deepEqual(compact(all),raw);
  const controls=all.filter(r=>!PROTOCOL.changed.includes(r.id));A.equal(controls.length,9216);
  for(const r of controls)A.deepEqual(r.a,r.b);
  const d=digestRows(all);
  A.equal(d.all.blocks,512);A.deepEqual(d.all,summary.all);A.deepEqual(d.byLevel,summary.byLevel);A.deepEqual(d.byBrain,summary.byBrain);
  A.equal(d.all.gained,2380);A.equal(d.all.lost,87);
  A.equal(d.all.b.wins-d.all.a.wins,2380-87);
});
test('all 36,864 scripts regenerate from commands and match the frozen compact tables',()=>{
  let matches=0;
  for(const [arm,j] of [['a',0],['b',1]]){
    const levels=(j?LEVELS:FIRST).map(c=>compile(c.spec));
    for(const r of all){
      const L=levels[r.id-1],seed=stream(r.seed,r.id,r.brain),pass=simulate(L,r.brain,seed,true);
      const d=run(L,pass.commands),score=rawRecord({record:{id:'test',level:r.id},L,...d});
      A.deepEqual(packResult(score),packResult(r[arm]));A.deepEqual(d.end,pass.states.at(-1));matches++;
    }
  }
  A.equal(matches,36864);
});
test('first changed command of an audited counterexample remains reproducible',()=>{
  const r=all.find(t=>t.id===12&&t.brain===0&&t.seed===20261344);
  const a=reproduce(r,'a'),b=reproduce(r,'b');
  A.equal(a.end.status,'won');A.equal(a.end.turn,14);
  A.equal(b.end.status,'late');A.equal(b.end.turn,15);
  A.equal(a.commands[0],4);A.equal(b.commands[0],65);
  A.equal(b.events[0].chest,1);A.equal(b.events[0].kills,1);
});
test('zero-change placebo, single-variable treatment, and clamped parameter validation',()=>{
  const opts={lv:12,bot:-1,n:128,start:700100,source:'release'};
  const t=experiment({...opts,changes:{charge:-1}}).summary.all;
  A.deepEqual([t.n,t.gained,t.lost,t.a.wins,t.b.wins],[384,16,91,140,65]);
  const p=experiment({...opts,n:16,changes:{}}).summary.all;
  A.equal(p.delta,0);A.deepEqual(p.ci,[0,0]);A.equal(p.gained,0);A.equal(p.lost,0);
  for(const bad of [{n:513},{start:-1},{changes:{charge:3}},{bot:4},{lv:13}]){
    A.throws(()=>experiment({...opts,...bad}));
  }
});
test('diagnostics treat blocked start as trapped in all three scripts',()=>{
  const L=LEVELS[0].spec,d=inspectMap({...L,rocks:['D2','E1','C1']});
  A.equal(d.check[0].status,'impossible');A.ok(d.bench.every(r=>r.stuck===128));
});
test('bootstrap conditions and pairs without information',()=>{
  A.equal(bootstrap([3]),null);
  A.deepEqual(bootstrap([0,0,0],250),[0,0]);
  A.equal(summarize([],100).delta,null);
  A.equal(summarize(all.slice(0,513),500).ci,null);
  A.deepEqual(summarize(all.slice(0,512),500).ci,[0,0]);
});
test('independent model scores match training-runtime reference and cannot see future frames',()=>{
  const r=model.example,L=compile(LEVELS[r.level-1].spec);
  const result=simulate(L,r.policy,stream(r.seed,r.level,r.policy),true);
  const v=features(L,result.states);
  A.deepEqual(v,r.v);
  A.deepEqual(v,features(L,result.states.slice(0,4)));
  A.equal(features(L,result.states.slice(0,3)),null);
  A.ok(Math.abs(predict(model,v,r.level).p-r.p)<1e-10);
  A.equal(predict(model,v,0),null);
  A.equal(predict(model,null,r.level),null);
  A.equal(model.train,30852);A.equal(model.test,15425);
  A.equal(model.score.bins.reduce((n,x)=>n+x[0],0),model.test);
  const ranges=[[500,627],[20261228,20261739],[900100,901123],[910100,910611]];
  for(const a of ranges)for(const b of ranges)if(a!==b)A.ok(a[1]<b[0]||a[0]>b[1]);
});
test('independent calculator, SRM guard and boundary values',()=>{
  const d=evaluate(template,'returned');
  A.equal(d.gate,'uncertain');A.ok(Math.abs(d.test.p-.118922)<.00001);
  A.ok(d.test.ci[0]<0&&d.test.ci[1]>0);
  const large=independent(400,1000,600,1000);
  A.ok(large.p<1e-12);A.ok(large.ci[0]>.15);
  A.ok(independent(0,240,2,240).small);
  A.equal(independent(4,2,3,7),null);A.equal(independent(1,1,1,1,NaN),null);
  A.equal(independent(10,0,0,0),null);
  A.ok(evaluate([['summary','A',3000,1770,250],['summary','B',600,412,230]],'activated').gate==='srm');
  A.equal(planSample(1,.05),null);A.equal(planSample(.4,.6),null);A.equal(planSample(.3,NaN),null);
  A.ok(planSample(.2,.02)>planSample(.2,.04));A.equal(wilson(0,0),null);
});
test('aggregate import is all-or-nothing and rejects duplicate days, missing arms and invalid counts',()=>{
  const text=csv([names,...template]);A.deepEqual(readCohorts(text),template);
  for(const bad of [[...template,template[0]],template.slice(1),[template[0],['2026-05-01','B',-1,0,0]],[template[0],['2026-05-01','B',20,30,2]],
    [template[0],['2026-02-30','B',20,1,2]],[template[0],['2026-05-01','B',20,1,2]],[template[0],['2026-05-01','X',20,3,2]]]){
    A.throws(()=>readCohorts(csv([names,...bad])));
  }
  A.throws(()=>readCohorts(text.replace('cohort','uuid')));
  A.throws(()=>readCohorts(text.repeat(6500)));
});
