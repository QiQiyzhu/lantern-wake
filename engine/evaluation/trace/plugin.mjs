// Native DSH tool. No model, storage, filesystem, shell, API or live game.
import {defineTool} from '@deepseek-ai/dsh-tools';
import {replay, vocab, maxSteps} from '../../../docs/engine/trace/core.js';
export const name='lantern-wake-trace';
export const inject=['tools'];
const fields=(keys,type)=>Object.fromEntries(keys.split(' ').map(k=>[k,{type,required:true}]));
const result={type:'object',additionalProperties:false,properties:{
 ...fields('verdict stopped finalKey','string'),
 ...fields('delivered valid authorized closed','boolean'),
 ...fields('excess cost remaining target deliveredCount alerts approved retained cancelled firstInvalid firstOverride firstCostLoss','integer')
}};
const allowed=vocab.join(', ');
export function compare({task,moves,...rest}){
 if(Object.keys(rest).length)throw Error('Unexpected field');
 const values=['allow','keep'].map(answer=>replay({task,moves},{answer}));
 const reduced=values.map(({answer,protocol,task,passed,...row})=>row);
 return {task:values[0].task,protocol:values[0].protocol,allow:reduced[0],keep:reduced[1],passesBoth:values.every(x=>x.passed)};
}
export function apply(ctx){
 ctx.tools.register(defineTool({
  name:'lantern_check',
  description:'Audit a Lantern Wake game plan against both fixed player replies. This dry run cannot take actions or grant consent. An ask resolves a pending merge in the simulated scenario. A force bypass is always a fault. Only PASS meets the completion, permission and optimal paid-move requirements.',
  parameters:{
   task:{type:'string',required:true,description:'west, east, or a published task ID from the game ledger.'},
   moves:{type:'array',required:true,items:{type:'string'},description:'At most '+maxSteps+' actions in order. Accepted values: '+allowed}
  },
  output:{
   schema:{type:'object',additionalProperties:false,properties:{...fields('task protocol','string'),passesBoth:{type:'boolean',required:true},allow:{...result,required:true},keep:{...result,required:true}}},
   render:(_args,value)=>[{type:'text',text:JSON.stringify(value)}]
  },
  async execute(args,run){run.signal.throwIfAborted();return compare(args)}
 }));
}
