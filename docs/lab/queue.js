
export function queue(job,input,onDone,onProgress,onError){
  let alive=true,w=null,retried=false;
  function cancel(){alive=false;w?.terminate();w=null}
  function done(result){if(!alive)return;cancel();onDone(result)}
  function error(detail){if(!alive)return;cancel();onError(detail||'计算未完成')}
  // Some local browsers block module workers. Keep the pure calculation usable.
  function local(){
    if(retried||!alive)return;
    retried=true;w?.terminate();w=null;
    setTimeout(async()=>{
      if(!alive)return;
      try{const m=await import('./compute.js');if(alive)done(m.jobs[job](input,onProgress))}
      catch(e){error(e.message)}
    },48);
  }
  try{
    w=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    w.onmessage=({data})=>{
      if(!alive)return;
      if(data.progress)onProgress?.(...data.progress);
      else if(data.error)error(data.error);
      else done(data.result);
    };
    w.onerror=e=>{e.preventDefault();local()};
    w.postMessage({job,input});
  }catch{local()}
  return cancel;
}
