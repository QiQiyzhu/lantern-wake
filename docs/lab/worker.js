import {jobs} from './compute.js';
self.onmessage=({data})=>{
  try{
    if(!Object.hasOwn(jobs,data.job))throw Error('Unknown job');
    const result=jobs[data.job](data.input,(at,of)=>postMessage({progress:[at,of]}));
    self.postMessage({result});
  }catch(err){self.postMessage({error:err.message})}
};
