// Node.js 24, local module of the disposable test process. No source file is modified.
import {registerHooks} from 'node:module';
import {faults} from './faults.js';
const code=process.env.LW_FIXTURE;
const anchor=new URL('../docs/lib/sea.js',import.meta.url).href;
if(code){
 const entry=faults.find(row=>row[0]===code);
 if(!entry)throw Error('Unknown test case');
 const [,,from,to]=entry;
 registerHooks({load(url,ctx,load){
   const result=load(url,ctx);
   if(url!==anchor)return result;
   const source=Buffer.from(result.source).toString('utf8').replaceAll('\r\n','\n');
   if(source.split(from).length!==2)throw Error('Source snapshot differs');
   return {...result,source:source.replace(from,to)};
 }});
}
