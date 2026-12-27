import initSqlJs from './sqlite.js';
import {TASKS,checkRows,subset} from '../lib/query.js';
import {open,read,match,sqliteFile} from './engine.js';

let data,control,db,test;
self.onmessage=async ({data:msg})=>{
  try {
    if(msg.type==='init') {
      data=checkRows(msg.rows);
      control=subset(data);
      const SQL=await initSqlJs({ wasmBinary:new Uint8Array(msg.wasm) });
      db=open(SQL,data);
      test=open(SQL,control);
      self.postMessage({type:'ready',version:db.exec('SELECT sqlite_version()')[0].values[0][0]});
      return;
    }
    if(msg.type==='file') {
      const bytes=sqliteFile(db);
      self.postMessage({type:'file',bytes},[bytes.buffer]);
      return;
    }
    if(msg.type!=='query'||!Object.hasOwn(TASKS,msg.id))throw new Error('不支持这项操作。');
    const start=performance.now();
    const result=read(db,msg.query);
    const elapsed=performance.now()-start;
    let full=match(db,data,msg.id,msg.query,result), slice=null;
    if (!full) {
      try { slice=match(test,control,msg.id,msg.query); }
      catch(e) { slice=e.message; }
    }
    self.postMessage({type:'rows',result,elapsed,full,slice});
  } catch(e){
    self.postMessage({type:msg.type==='init'?'unavailable':'error',error:String(e.message||e).slice(0,320)});
  }
};
