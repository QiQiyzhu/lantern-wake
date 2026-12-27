'use strict';
// Companion experiment for the local static build only. Requires Node 24,
// Playwright and a Chromium binary. The app is neither modified nor profiled via a remote service.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const url='http://127.0.0.1:4328/';
const home=__dirname;
const scores=JSON.parse(fs.readFileSync(path.join(home,'../docs/data/scorecard.json'),'utf8'));
const options={headless:true,executablePath:process.env.CHROME_BIN||(process.env.ProgramFiles?process.env.ProgramFiles+'/Google/Chrome/Application/chrome.exe':undefined),args:['--disable-gpu','--disable-webgl','--mute-audio','--disable-extensions']};
const compact=process.argv.includes('--compact');
const quant=(ns,q)=>[...ns].sort((a,b)=>a-b)[Math.max(0,Math.ceil(q*ns.length)-1)];
const summary=ns=>({n:ns.length,p50:quant(ns,.5),p95:quant(ns,.95),p99:quant(ns,.99),max:Math.max(...ns),over34:ns.filter(x=>x>34).length,over50:ns.filter(x=>x>50).length});
function results(data,label){
 const a=data.filter(v=>v.layout===label);
 const gaps=a.flatMap(v=>v.callbacks.slice(1).map((x,k)=>+(x-v.callbacks[k]).toFixed(3)));
 return {label,n:a.length,interval:summary(gaps),first:summary(a.map(v=>v.callbacks[0])),end:summary(a.map(v=>v.finish)),long:a.reduce((n,v)=>n+v.long.length,0),pixels:[...new Set(a.map(v=>v.raster.join('x')))]};
}
function measure(){
 // Capture click dispatch and successive animation callbacks until .moving disappears.
 const r=x=>Math.round(x*1000)/1000;
 let busy=null,longs=[];
 if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>{
   for(const t of list.getEntries())longs.push([t.startTime,t.duration]);
 }).observe({type:'longtask',buffered:true});
 window.addEventListener('click',event=>{
   const target=event.target.closest('[data-step]');
   if(!target||busy)return;
   const now=performance.now(),el=document.getElementById('tableau'),canvas=document.getElementById('board');
   busy={button:+target.dataset.step,callbacks:[],raster:[canvas.width,canvas.height],visible:!document.hidden};
   window.tick=null;
   const f=()=>{
     if(!busy)return;
     busy.visible=busy.visible&&!document.hidden;
     busy.callbacks.push(r(performance.now()-now));
     requestAnimationFrame(f);
   };
   requestAnimationFrame(f);
   const observer=new MutationObserver(()=>{
    if(el.classList.contains('moving'))return;
    observer.disconnect();
    const entry=busy;busy=null;
    const end=performance.now();entry.finish=r(end-now);
    setTimeout(()=>{
      entry.long=longs.filter(([x,d])=>x<end&&x+d>now).map(([x,d])=>[r(x-now),r(d)]);
      window.tick=entry;
    },90);
   });
   observer.observe(el,{attributes:true,attributeFilter:['class']});
 },true);
}
async function main(){
 const b=await chromium.launch(options),data=[];
 const rounds=[['before','after'],['after','before']];
 const touched={
   before:'#board{filter:drop-shadow(0 8px 22px #0114205c)} #boardShade{visibility:hidden}',
   after:'#boardShade{visibility:visible}'
 };
 try{
   const ctx=await b.newContext({hasTouch:true,viewport:compact?{width:390,height:844}:{width:1366,height:768},locale:'zh-CN',deviceScaleFactor:compact?2:1,reducedMotion:'no-preference'});
   await ctx.addInitScript(measure);
   await ctx.addInitScript(()=>{localStorage.removeItem('lantern:save:1');localStorage.setItem('lantern:prefs:1',JSON.stringify({reduce:false,sound:false}))});
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',x=>errors.push(x.message));page.setDefaultTimeout(14000);
   for(const [round,r] of rounds.entries()){
    for(const lv of (round===0?[0,2,3,4,7,8,9,10,11]:[11,10,9,8,7,4,3,2,0]))for(const layout of r){
    const ref=lv||6;
    await page.goto(url+'?level='+ref);
    await page.locator('#board').waitFor();
    if(touched[layout])await page.addStyleTag({content:touched[layout]});await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(405);
    const shadow=await page.locator('#boardShade').evaluate(e=>{
     const px=e.getContext('2d').getImageData(0,0,e.width,e.height).data;
     return {w:e.width,h:e.height,alpha:px[(Math.floor(e.height/2)*e.width+Math.floor(e.width/2))*4+3]};
    });
    A.ok(shadow.alpha>20&&shadow.alpha<114);
    for(const [j,a] of scores.proofs[ref-1].b.minSafe.slice(0,2).entries()){
      if(a>=37)await page.locator('[data-do=boost]').tap();
      const el=page.locator('[data-step="'+a+'"]');await el.waitFor();
      await page.evaluate(()=>{window.tick=null});
      await el.tap();
      await page.waitForFunction(()=>window.tick!=null,null,{polling:110});
      const item=await page.evaluate(()=>window.tick);
      A.equal(item.button,a);A.ok(item.visible);A.ok(item.callbacks.length>=2);
      A.ok(item.finish>=item.callbacks.at(-1));A.deepEqual(errors,[]);
      if(lv)data.push({round:round+1,level:lv,layout,turn:j+1,...item});
    }
   }
   console.log(round+1,data.length);
  }
  await ctx.close();
  const report={name:compact?'LW-UI3-Compact':'LW-UI3',alterations:touched,browser:b.version(),platform:process.platform,settings:options.args,order:rounds,summaries:Object.keys(touched).map(k=>results(data,k)),data};
  fs.writeFileSync(path.join(process.cwd(),compact?'retest-compact.json':'retest-wide.json'),JSON.stringify(report,null,1)+'\n');
  console.log(report.summaries.map(x=>[x.label,x.interval.n,x.interval.p50,x.interval.p95,x.interval.over34,x.interval.max,x.first.p95,x.long]));
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
