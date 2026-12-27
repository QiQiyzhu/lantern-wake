import { SCHEMA, MAX_LENGTH, MAX_COLUMNS, MAX_ROWS, valueRow, compare, reference } from '../lib/query.js';

export function open(SQL, rows) {
  const db = new SQL.Database();
  try {
    db.run(SCHEMA);
    db.run('BEGIN;');
    const insert = db.prepare('INSERT INTO pairs VALUES (?,?,?,?,?,?,?,?,?,?,?);');
    try { for (const r of rows) insert.run(valueRow(r)); }
    finally { insert.free(); }
    db.run('COMMIT;');
    db.run('PRAGMA query_only=ON;');
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}

// This is a local scratchpad for the bundled fixture only. Never accept a
// query from a URL, cross-window message, remote snippet or external file.
export function read(db, query) {
  const text = query.trim();
  if (text.length > MAX_LENGTH) throw new Error('最多输入 8,000 个字符。');
  if (text.includes('\0') || !/^(?:(?:\s+|--[^\r\n]*(?:\r?\n|$)|\/\*[\s\S]*?\*\/))*(select|with)\b/i.test(text))
    throw new Error('请以 SELECT 或 WITH 开始，只运行一条查询。');
  const iter = db.iterateStatements(text);
  let stmt, found=false, many=false, cols=[], values=[], truncated=false;
  let budget=600000;
  try {
    for (stmt of iter) {
      if (found) { many=true; continue; }
      found=true;
      cols=stmt.getColumnNames();
      if (cols.length===0 || cols.length>MAX_COLUMNS || cols.some(x=>x.length>88))
        throw new Error('结果限 1 到 24 列，列名最长 88 字符。请使用 AS 设置短列名。');
      while (stmt.step()) {
        if (values.length === MAX_ROWS) { truncated=true; break; }
        const row=stmt.get();
        for(const x of row) {
          if (x instanceof Uint8Array || (typeof x==='number'&&!Number.isFinite(x))) throw new Error('请返回文本、有限数值或空值。');
          if (typeof x==='string' && x.length>500)throw new Error('单个文本值最长 500 字符，请先截取。');
          budget -= typeof x==='string'?x.length:12;
        }
        if (budget<0) {truncated=true; break;}
        values.push(row);
      }
    }
  } finally {
    // Exhaust the parser on an early exit so its temporary SQL buffer is freed.
    try { while (!iter.next().done) { /* prepare only, never step */ } }
    catch { /* preserve the first error */ }
  }
  if(!found || many)throw new Error('一次只执行一条只读查询。');
  return {columns:cols,values,truncated};
}

export function match(db,rows,id,query,result) {
  const sample=result || read(db,query);
  return compare(id,sample,reference(rows,id));
}

export function sqliteFile(db) {
  try { return db.export(); }
  finally { db.run('PRAGMA query_only=ON;'); }
}
