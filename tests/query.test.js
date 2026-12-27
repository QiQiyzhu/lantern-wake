import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TASKS, START, WINDOW, MAX_ROWS, valueRow, checkRows, subset, reference, compare } from '../docs/lib/query.js';

const rows=JSON.parse(readFileSync(new URL('../docs/data/paired.json',import.meta.url),'utf8'));
const small=subset(rows);
const sums=(id,...js)=>js.map(j=>reference(rows,id).reduce((n,r)=>n+r[j],0));
const cols=id=>TASKS[id].fields.split(' ');

test('query fixture covers the 12 × 3 × 512 paired keys exactly once',()=>{
  assert.equal(checkRows(rows).length,18432);
  assert.deepEqual(valueRow(rows[0]),[1,0,START,1,1,1,1,3,3,10,0]);
  const bad=rows.slice();bad[0]=bad[1];
  assert.throws(()=>checkRows(bad),/重复/);
  assert.throws(()=>checkRows(rows.slice(0,-1)),/18,432/);
  bad[0]=[1,0,START+512,...rows[0].slice(3)];
  assert.throws(()=>checkRows(bad),/范围/);
});
test('sensitivity subset keeps complete seed blocks and four-seed books',()=>{
  assert.equal(small.length,WINDOW*36);
  assert.equal(new Set(small.map(r=>r[2])).size,64);
  assert.deepEqual(reference(small,'unlock').map(r=>r[1]),[16,16,16]);
  assert.equal(reference(small,'losses').length,4);
});
test('gains are distinct from net wins and regressions have two level IDs',()=>{
  assert.deepEqual(sums('levels',1,2,3),[18432,2380,87]);
  assert.deepEqual(reference(rows,'levels').filter(r=>r[3]>0),[[11,1536,307,19,18.75],[12,1536,343,68,17.9]]);
  assert.deepEqual(reference(rows,'levels').filter(r=>r[2]===0&&r[3]===0).map(r=>r[0]),[1,2,3,4,7,8]);
});
test('all 87 regressions retain both turn counts and the original terminal code',()=>{
  const rs=reference(rows,'losses');
  assert.equal(rs.length,87);
  assert.equal(rs.filter(r=>r[5]===0).length,70);
  assert.equal(rs.filter(r=>r[5]===-1).length,17);
  assert.deepEqual(rs.find(x=>x[0]===12&&x[1]===0),[12,0,20261344,14,15,0]);
  assert.equal(new Set(rs.map(x=>x.slice(0,3).join('/'))).size,87);
});
test('policy and common-random-number aggregation agree on absolute effects',()=>{
  const bins=reference(rows,'seeds');
  assert.deepEqual(sums('policies',1,2,3,4),[18432,9530,11823,87]);
  assert.equal(bins.reduce((n,[,count])=>n+count,0),512);
  assert.equal(bins.reduce((n,[gain,count])=>n+gain*count,0),2293);
  assert.equal(bins.find(r=>r[0]===0)[1],1);
  assert.equal(bins.filter(r=>r[0]<0).length,0);
});
test('a bonus on a failed chest does not pay and repeated rewards are not double counted',()=>{
  assert.ok(rows.find(r=>r[4][0]!==1&&r[4][15]===1));
  assert.deepEqual(sums('payout',1,2,3),[189151,2134,1172]);
  assert.deepEqual(reference(rows,'payout').find(r=>r[0]===9),[9,17729,745,307]);
});
test('earlier unlock counts remain unchanged after row reordering',()=>{
  assert.deepEqual(reference(rows,'unlock'),[[0,128,2,4],[1,128,0,3],[2,128,0,0]]);
  assert.deepEqual(reference(rows.slice().reverse(),'unlock').sort((a,b)=>a[0]-b[0]),reference(rows,'unlock'));
});
test('answer checks ignore column and row order and allow additional evidence',()=>{
  for (const [id,task] of Object.entries(TASKS)) {
    assert.match(task.sql,/^(WITH|SELECT)/i);
    for (const xs of [rows,small]) {
      const expected=reference(xs,id);
      assert.ok(expected.length>0&&expected.length<=MAX_ROWS);
      const res={columns:[...cols(id).reverse().map(k=>k.toUpperCase()),'example'],
                 values:expected.map(r=>[...r.slice().reverse(),null]).reverse()};
      assert.equal(compare(id,res,expected),'');
    }
  }
});
test('answer check rejects missing, duplicate, wrong or truncated observations',()=>{
  const id='levels',expected=reference(rows,id);
  const result=(k=cols(id),v=expected)=>({columns:k,values:v});
  assert.match(compare(id,result(['level']),expected),/缺/);
  assert.match(compare(id,result([...cols(id),'LEVEL']),expected),/重名/);
  assert.match(compare(id,{...result(),truncated:true},expected),/行/);
  const bad=expected.map(r=>r.slice());bad[2]=bad[1];
  assert.ok(compare(id,result(undefined,bad),expected));
  assert.ok(compare(id,result(undefined,expected.map(r=>r.map(String))),expected));
  assert.ok(compare(id,result(),reference(small,id)));
  const near=expected.map(r=>r.slice());near[4][4]+=0.004;
  assert.equal(compare(id,result(undefined,near),expected),'');
  near[4][4]+=0.002;
  assert.ok(compare(id,result(undefined,near),expected));
});
