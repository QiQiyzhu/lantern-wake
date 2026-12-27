import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {balance,credit,updateRecord} from '../docs/lib/bounty.js';
import {attempts,inputs,indexPairs,projection,readBook,limits} from '../docs/lib/ledger.js';
import {expand} from '../docs/lib/compare.js';
const data=name=>JSON.parse(readFileSync(new URL('../docs/data/'+name+'.json',import.meta.url),'utf8'));
const rows=expand(data('paired')),index=indexPairs(rows);
test('Repeated victories only credit improvements. Stars, steps and currency have separate records',()=>{
 const row={};
 assert.deepEqual(updateRecord(row,1,5,2,10),{gain:10,best:10});
 assert.equal(updateRecord(row,1,5,2,10).gain,0);
 assert.equal(updateRecord(row,1,4,3,8).gain,0);
 assert.equal(updateRecord(row,1,7,1,15).gain,5);
 assert.deepEqual(row[1],{earned:15,best:4,stars:3});
 updateRecord(row,2,6,3,12);
 assert.equal(balance(row),27);
 assert.throws(()=>credit(-1,4));assert.throws(()=>credit(0,.2))
});
test('Missing and duplicate events, illegal prices and overlapping books are rejected',()=>{
 assert.throws(()=>indexPairs(rows.slice(1)));
 assert.throws(()=>indexPairs([rows[1],...rows.slice(1)]));
 for(const bad of [{k:3},{k:0},{brain:3},{cost:-1},{cost:13},{target:0},{threshold:Infinity}])assert.throws(()=>inputs(bad));
 assert.throws(()=>readBook(index,{k:4},0,limits.offset+3));
 assert.throws(()=>readBook(index,{brain:1},0,limits.offset))
});
test('All adjacent-seed summaries match separate SQL windows and classify every unlock exactly once',()=>{
 const models=data('payout').results.filter(r=>!r.alternate);
 assert.equal(models.length,16);
 for(const x of models){
   const result=projection(index,x);
   for(const k of ['raw','price','base','proposal','changed','hitA','hitB'])assert.equal(result[k],x[k],k);
   for(const k of Object.keys(result.count))assert.equal(result.count[k],x[k],k);
   assert.equal(result.n,x.books);
   assert.equal(result.total,18432);
   assert.equal(Object.values(result.count).reduce((a,b)=>a+b),x.books)
 }
});
test('All chest prices are monotone even when a replay becomes the new best',()=>{
 for(const k of attempts){
  let previous=null;
  for(let cost=0;cost<=12;cost++){
   const s=projection(index,{k,cost});
   assert.equal(s.price-s.raw,2134*(cost-5));
   if(k===1)assert.equal(s.proposal,s.price);
   if(cost===5)assert.equal(s.base,s.proposal);
   if(previous)for(let i=0;i<s.n;i++){
     const a=previous.groups[i],b=s.groups[i];
     assert(b.proposal>=a.proposal);
     if(a.after)assert(b.after>0&&b.after<=a.after)
   }
   previous=s
  }
 }
});
test('One concrete chart sequence explains the timing difference without attributing it to the last chest',()=>{
 const v=readBook(index,{},0,20261244,true);
 assert.equal(v.when,16);assert.equal(v.after,13);
 assert.equal(v.lines[11].inA,1);assert.equal(v.lines[11].inB,2);
 assert.equal(v.lines[12].box,0);assert.equal(v.lines[12].base,44);assert.equal(v.lines[12].proposal,45);
 assert.equal(v.lines[12].inA,v.lines[12].inB);
 assert.equal(v.lines.reduce((n,r)=>n+r.inB,0),v.proposal);
 assert.equal(v.lines.reduce((n,r)=>n+r.inA,0),v.base)
});
test('Per-pilot results partition totals. Equality at the gate counts. Negative and zero effects remain visible.',()=>{
 for(const opt of [{cost:0,k:1},{cost:12,k:4,target:81},{cost:6,k:8,target:1},{cost:5,k:4,target:44}]){
   const a=projection(index,opt),b=[0,1,2].map(brain=>projection(index,{...opt,brain}));
   for(const k of ['raw','price','base','proposal','n','changed','hitA','hitB'])assert.equal(a[k],b.reduce((n,s)=>n+s[k],0))
 }
 assert.equal(projection(index,{k:1,cost:0}).count.lost,16);
 assert.equal(projection(index,{cost:5,target:44}).count.earlier,7)
});
