import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {FRAMES,FPS,numbers,clock,timecode,here,issue,subtitles,drawPair,trial,segment,comparisons,readGrid} from '../docs/tales/dub/review.js';
const root=new URL('../docs/tales/dub/',import.meta.url);
const read=(p,fmt='utf8')=>readFileSync(new URL(p,root),fmt);
const json=p=>JSON.parse(read(p+'.json'));
const sha=p=>createHash('sha256').update(read(p,null)).digest('hex');
const mix=json('mix'),rows=mix.rows,asr=json('asr'),frames=json('frames'),reg=json('registration');

test('track clocks and caption files agree on all four deliveries',()=>{
 assert.equal(issue(rows),null);
 for(const lang of ['zh','en'])for(const ext of ['srt','vtt'])assert.equal(subtitles(rows,lang,ext),read(lang+'.'+ext));
 assert.equal(clock(816),'00:00:34.000');assert.equal(clock(1,true),'00:00:00,042');
 assert.equal(timecode(815),'00:33:23');assert.throws(()=>clock(-1));
 for(const [i,row] of rows.entries()){
  assert.equal(here(rows,row.start),i);assert.equal(here(rows,row.end-1),i);assert.notEqual(here(rows,row.end),i);
  const [start,end]=segment(row);
  assert.ok(start>=0&&end<=34&&start<row.start/FPS&&end>row.end/FPS);
 }
});
test('a damaged cue blocks export for the whole draft',()=>{
 for(const [key,value,expected]of [['start',90,'overlap'],['end',109,'time'],['start',NaN,'time'],['start',null,'time'],['zh','x\n\nx','shape'],['en','<i>','shape'],['en','x'.repeat(42)+'\n'+'y'.repeat(42),'speed']]){
  const broken=structuredClone(rows);broken[1][key]=value;
  assert.equal(issue(broken)[1],expected);assert.throws(()=>subtitles(broken,'en','vtt'));
 }
 assert.throws(()=>subtitles(rows,'en','html'));
});
test('the film, two sources and three tracks match the release receipts',()=>{
 assert.equal(mix.sourceChinese,sha('../chest.mp4'));
 assert.equal(mix.sourceEnglish,sha('../chest-en.mp4'));
 assert.equal(mix.narration,sha('../../../studies/dub/narration.flac'));
 assert.equal(mix.script,sha('../../../studies/dub/script.json'));
 assert.equal(mix.delivery.sha256,sha('voyage-en.mp4'));
 assert.equal(mix.delivery.video.frames,FRAMES);
 assert.equal(mix.delivery.audio.rate,48000);
 assert.deepEqual(mix.delivery.subtitleTracks,['eng','zho']);
 for(const [key,s] of Object.entries(mix.stems)){
  assert.equal(s.sha256,sha(key+'.m4a'));
  assert.ok(Math.abs(s.lufs+20)<.3&&s.peak4x<-1);
  assert.equal(s.below6,rows.filter(r=>r[key]<6).length);
 }
 for(const list of Object.values(mix.levels))assert.equal(list.length,FRAMES);
 assert.equal(mix.stems.fixed.wholeDb,mix.stems.ride.wholeDb);
});
test('a blind trial needs both listens and an explicit choice',()=>{
 for(const v of ['fixed','sum'])for(const coin of [0,1]){
  const pair=drawPair(v,coin);
  assert.equal(pair[coin],'ride');
  for(const choice of ['A','B','tie','uncertain']){
   assert.throws(()=>trial(pair,1,choice,'music',[false,true]));
   const kept=trial(pair,1,choice,'music',[true,true]);
   assert.equal(kept.selected,kept.pair[choice]||null);
  }
  assert.throws(()=>trial(pair,1,'','none',[true,true]));
  assert.throws(()=>trial(pair,0,'A','none',[true,true]));
 }
});
test('each word edit count also matches an independent shortest path over tokens',()=>{
 // Traverse the edit graph in increasing edit distance with zero-cost matches.
 const norm=s=>s.toLowerCase().replace(/\b15\b/g,'fifteen').match(/[a-z0-9]+/g)||[];
 function distance(a,b){
  const w=b.length+1,seen=new Set();let frontier=[[0,0]];
  for(let d=0;frontier.length;d++){
   const next=[];
   for(const [i,j]of frontier){
    const key=i*w+j;if(seen.has(key))continue;seen.add(key);
    if(i===a.length&&j===b.length)return d;
    if(i<a.length)next.push([i+1,j]);
    if(j<b.length)next.push([i,j+1]);
    if(i<a.length&&j<b.length)(a[i]===b[j]?frontier:next).push([i+1,j+1]);
   }
   frontier=next;
  }
 }
 const ref=norm(rows.map(r=>r.en).join(' '));assert.equal(ref.length,77);
 assert.equal(asr.script,mix.script);assert.equal(asr.rows.length,40);
 for(const r of asr.rows){
  assert.equal(distance(ref,norm(r.transcript)),r.errors);
  assert.ok(Math.abs(r.wer-100*r.errors/r.words)<.00051);
 }
 assert.deepEqual(comparisons(asr).map(r=>r[1]),[13,213,48,51]);
 const damaged=structuredClone(asr);damaged.rows.pop();assert.throws(()=>comparisons(damaged));
});
function verify(data,metrics){
 for(const [name,score]of Object.entries(metrics)){
  assert.equal(score.n||score.total,data.length);
  assert.equal(score.exact,data.filter(x=>x[name]===x.offset).length);
  assert.equal(score.withinOne,data.filter(x=>Math.abs(x[name]-x.offset)<=1).length);
  assert.equal(score.falseAlerts,data.filter(x=>!x.offset&&Math.abs(x[name])>1).length);
  assert.equal(score.misses,data.filter(x=>Math.abs(x.offset)>=3&&Math.abs(x[name])<=1).length);
 }
}
test('frame estimator scorecards can be rebuilt from exported rows',()=>{
 const grid=readGrid(read('frames.csv'),'frames'),a=[...grid.values()];
 assert.equal(frames.csvSha256,sha('frames.csv'));assert.equal(frames.dub,mix.delivery.sha256);
 assert.equal(a.length,17640);assert.deepEqual(numbers,frames.offsets);
 verify(a,frames.total);
 for(const k of ['series','flash','crop'])verify(a.filter(r=>(r.condition==='crop'?'crop':r.pattern)===k),frames.byCase[k]);
 assert.equal(grid.get('release/series/167/0').whole,7);
 const jump=grid.get('release/flash/259/10');
 assert.equal(jump.context,0);assert.equal(jump.play,10);
 assert.throws(()=>readGrid(read('frames.csv').replace('111,-10','111,-11'),'frames'));
});
test('affine leader and performance intervals do not overlap',()=>{
 assert.equal(reg.csvSha256,sha('registration.csv'));assert.equal(reg.dub,mix.delivery.sha256);
 const grid=readGrid(read('registration.csv'),'registration'),a=[...grid.values()];
 assert.equal(a.length,12960);assert.equal(reg.calibrate[1],reg.validate[0]);
 for(const row of a){assert.ok(row.frame-12>=reg.validate[0]);assert.ok(row.frame+12<reg.validate[1])}
 for(const k of reg.conditions){
  const {raw,corrected}=reg.report[k];verify(a.filter(r=>r.condition===k),{raw,corrected});
 }
 assert.equal(reg.report.crop.corrected.falseAlerts,0);
 assert.ok(reg.report.drift.corrected.falseAlerts>0);
});
