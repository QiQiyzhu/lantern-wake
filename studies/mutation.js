import {faults} from './faults.js';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {strict as A} from 'node:assert';
const dir=fileURLToPath(new URL('../',import.meta.url));
const src=new URL('../docs/lib/sea.js',import.meta.url);
const bytes=()=>createHash('sha256').update(readFileSync(src)).digest('hex');
const signature=bytes();
const tests=[process.argv.includes('--core')?'core':'batch','edges'];
function run(id,suite){
 const check=spawnSync(process.execPath,['--import','./studies/mutation-load.js','--test','--test-concurrency=1','--test-reporter=tap',...(suite==='batch'?['core','diverge','fair','field','ledger','metrics','render']:[suite]).map(x=>'./tests/'+x+'.test.js')],{cwd:dir,encoding:'utf8',timeout:150000,env:{...process.env,LW_FIXTURE:id}});
 if(check.error)throw check.error;
 const output=check.stdout.replaceAll('\r\n','\n');
 const failed=[...output.matchAll(/^not ok \d+ - ([^\n]+)/gm)].map(m=>m[1]);
 const n=+(output.match(/^# tests (\d+)$/m)?.[1]||0);
 if(!n||n!==(suite==='batch'?53:suite==='core'?16:12)||![0,1].includes(check.status)||check.status!==Number(failed.length>0)||failed.some(t=>t.includes('test.js'))||check.stderr)throw Error(output.slice(-1300)+'\n'+check.stderr);
 A.equal(+(output.match(/^# fail (\d+)$/m)?.[1]||0),failed.length);
 return {n,failed};
}
const baseline=Object.fromEntries(tests.map(s=>[s,run('',s)]));
for(const s of tests)A.equal(baseline[s].failed.length,0);
const trials=[];
for(const [id,name] of faults){
 const data={id,name};
 for(const s of tests)data[s]=run(id,s);
 console.log(id,name,tests.map(s=>s+' '+data[s].failed.length).join('  '));
 trials.push(data);
}
A.equal(bytes(),signature);
const totals=Object.fromEntries(tests.map(s=>[s,trials.filter(x=>x[s].failed.length).length]));
const total=trials.filter(x=>tests.some(s=>x[s].failed.length)).length;
console.log('Detection',totals,'combined',total+'/12','unmodified source',bytes().slice(0,12));
const report={node:process.version,sha256:signature,baseline,trials,totals,total};
if(process.argv.includes('--save'))writeFileSync(new URL(tests[0]==='core'?'./core-check.json':'./mutations.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
