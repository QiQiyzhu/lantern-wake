import {Context} from '@deepseek-ai/cordis';
import SessionData from '@deepseek-ai/dsh-session-data-persisted';
import Projections from '@deepseek-ai/dsh-session-projection';
import SystemPrompt from '@deepseek-ai/dsh-system-prompt';
import Tools from '@deepseek-ai/dsh-tools';
import * as Native from '@deepseek-ai/dsh-tool-registry-native';
import * as ledger from './plugin.mjs';
export async function withLedger(run){
const root=new Context();
try {
 for(const service of [SessionData,Projections,SystemPrompt,Tools,Native])await root.plugin(service);

 const instance=await root.plugin(ledger);
 if(root.tools.getAll().length!==1||!root.tools.get('lantern_check'))throw Error('tool registration missing');
 const batch=async (calls,signal=new AbortController().signal)=>(await root.tools.execute({calls,signal,maxParallelToolCalls:4})).results;
 const answer=await run(batch);
 await instance.dispose();
 if(root.tools.get('lantern_check'))throw Error('leaked registration');
 return answer;
}finally{await root.fiber.dispose()}
}
export const call=(id,arg,name='lantern_check')=>({type:'tool-call',name,id:'lw-'+id,arguments:typeof arg==='string'?arg:JSON.stringify(arg)});
