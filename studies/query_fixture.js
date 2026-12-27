// Used by sql_audit.py to load the exact exercises and the JS reference.
// Never repeat the browser's SQL in the independent checker.
import { readFileSync } from 'node:fs';
import { checkRows, SCHEMA, TASKS, reference, subset } from '../docs/lib/query.js';

const rows=checkRows(JSON.parse(readFileSync(new URL('../docs/data/paired.json',import.meta.url),'utf8')));
const tasks=Object.fromEntries(Object.entries(TASKS).map(([k,t])=>[k,{
  sql:t.sql, cols:t.fields.split(' '), full:reference(rows,k), subset:reference(subset(rows),k)
}]));
process.stdout.write(JSON.stringify({schema:SCHEMA,tasks}));
