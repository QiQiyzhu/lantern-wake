// Full source only. No web server or package install required.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import init from '../docs/sql/sqlite.js';
import {open, read, match, sqliteFile} from '../docs/sql/engine.js';
import {color,csvFile,replay} from '../docs/sql/view.js';
import {TASKS, subset, checkRows} from '../docs/lib/query.js';
const data=checkRows(JSON.parse(readFileSync(new URL('../docs/data/paired.json',import.meta.url),'utf8')));
const SQL=await init({wasmBinary:new Uint8Array(readFileSync(new URL('../docs/data/sqlite.wasm',import.meta.url)))});

for(const set of [data,subset(data)]){
 const db=open(SQL,set);
 for(const [id,{sql}] of Object.entries(TASKS)){
   const table=read(db,sql);
   assert.equal(match(db,set,id,sql,table),'');
   assert.equal(table.truncated,false);
   console.log(set.length,id,table.values.length,'OK');
 }
 const file=sqliteFile(db);
 assert.equal(db.exec('PRAGMA query_only;')[0].values[0][0],1);
 const copy=new SQL.Database(file);
 assert.equal(copy.exec('PRAGMA integrity_check')[0].values[0][0],'ok');
 assert.equal(read(copy,'SELECT COUNT(*) FROM outcomes').values[0][0],set.length);
 copy.close();
 const ok=read(db,'/* Example */\n-- comment\nSELECT 1 AS a;');
 assert.deepEqual(ok.values,[[1]]);
 const sample=read(db,'SELECT * FROM outcomes');
 assert.equal(sample.truncated,true);
 assert.equal(sample.values.length,600);
 for(const query of ['DELETE FROM pairs','SELECT 1; SELECT 2;', 'WITH q AS (SELECT 1) DELETE FROM pairs',
  'PRAGMA query_only=OFF;', 'SELECT name FROM bad_table', 'SELECT 1 AS ['+'a'.repeat(100)+']',
  "SELECT zeroblob(3) AS b","SELECT printf('%550s','abc') AS too_long",'SELECT 1e999 AS n','SELECT 1\0;']){
    assert.throws(()=>read(db,query),query);
    assert.equal(read(db,'SELECT COUNT(*) FROM outcomes').values[0][0],set.length);
 }
 assert.equal(db.exec('PRAGMA query_only;')[0].values[0][0],1);
 db.close();
}
assert.ok(!color("SELECT '<b>';").includes('<b>'));
assert.match(csvFile(['text'],[['=2+3']]),/"'=2\+3"/);
assert.equal(replay(1,2,0),'');
assert.match(replay(12,0,20261344),/seed=20261344/);
console.log('SQLite WASM, both result sets, export, read-only operation and safe text output OK.');
