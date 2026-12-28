import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {join,resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../docs/',import.meta.url));
const MIME={'.wasm':'application/wasm','.mp3':'audio/mpeg','.js':'text/javascript;charset=utf-8','.html':'text/html;charset=utf-8','.json':'application/json','.css':'text/css;charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.ico':'image/x-icon','.txt':'text/plain;charset=utf-8','.zip':'application/zip','.csv':'text/csv;charset=utf-8','.pdf':'application/pdf','.png':'image/png','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.mp4':'video/mp4','.m4a':'audio/mp4','.vtt':'text/vtt;charset=utf-8','.srt':'application/x-subrip','.flac':'audio/flac'};
const server=createServer((req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-cache');
  try{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    let file=resolve(root,'.'+name);if(!file.startsWith(root)&&file!==resolve(root))throw Error();
    let st=statSync(file);
    if(st.isDirectory()){
      if(!name.endsWith('/')){res.writeHead(308,{Location:'/'+name.replace(/^\/+/,'')+'/'});return res.end()}
      file=join(file,'index.html');st=statSync(file);
    }
    if(!st.isFile())throw Error();
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    const start=range?Number(range[1]):0,end=range?.[2]?Math.min(st.size-1,Number(range[2])):st.size-1;
    if(start>end||start>=st.size){res.writeHead(416);return res.end()}
    res.setHeader('Content-Type',MIME[extname(file)]||'application/octet-stream');
    res.setHeader('Content-Length',end-start+1);res.setHeader('Accept-Ranges','bytes');
    if(range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+st.size);
    res.writeHead(range?206:200);
    if(req.method==='HEAD')return res.end();
    const f=createReadStream(file,{start,end});
    res.once('close',()=>f.destroy());
    f.on('error',()=>res.destroy());f.pipe(res);
  }catch{res.writeHead(404);res.end('Page not found')}
});
server.listen(+(process.argv[2]||4328),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'));
