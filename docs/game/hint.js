import {compile,run,solve} from '../lib/sea.js';
self.onmessage=({data})=>{
  try{
    const L=compile(data.spec),from=run(L,data.commands).end;
    const r=solve(L,from,250000,true);
    const ans=r.status==='solved'?r:solve(L,from,300000);
    self.postMessage({a:ans.route[0]??null,status:ans.status,steps:ans.route.length});
  }catch{self.postMessage({status:'error'})}
};
