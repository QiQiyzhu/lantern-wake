// Optional browser test. Run studies/serve.js 4328 from this checkout first.
// Only loopback requests are allowed. All files under test are created here.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';

const port=Number(process.argv[2]||4328);
assert(Number.isInteger(port)&&port>0&&port<65536);
const root='http://127.0.0.1:'+port;
// Set the device scale at the browser level too, so sandboxed frames use
// the same CSS pixel ratio as the outer viewport in Chromium.
const scale=Number(process.env.PW_SCALE||1);
assert([1,1.25,1.5,2,3].includes(scale));
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||undefined,headless:true,args:['--force-device-scale-factor='+scale]});
const tmp=await mkdtemp(join(tmpdir(),'lantern-fair-'));
const file=join(tmp,'demo.html');
try{
  const ctx=await browser.newContext({deviceScaleFactor:scale,viewport:{width:1366,height:842},acceptDownloads:true,reducedMotion:'reduce'});
  const leaks=[],errors=[];
  await ctx.route(/^https?:/i,route=>{
    const url=new URL(route.request().url());
    if(url.origin===root)return route.continue();
    leaks.push(url.origin);return route.abort();
  });
  ctx.on('weberror',err=>errors.push(err.error().message));
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  const ctl=what=>page.locator('[data-cmd="'+what+'"]');
  const take=async what=>{
    const [d]=await Promise.all([page.waitForEvent('download'),ctl(what).click()]);
    return readFile(await d.path());
  };
  const wait=()=>page.waitForFunction(()=>['检查通过','需要调整'].includes(document.querySelector('#gate').textContent),null,{timeout:50000});
  await page.goto(root+'/studio/');
  await page.locator('#cover').waitFor({state:'hidden'});
  await ctl('review').click();await wait();
  const receipt=JSON.parse(await take('receipt'));
  assert(receipt.build.pass,receipt.build.reason+' '+JSON.stringify(receipt.build.layouts.filter(r=>!r.pass)));
  assert.equal(receipt.build.rules.cases.length,12);
  assert.equal(receipt.build.layouts.length,8);
  const [exported]=await Promise.all([page.waitForEvent('download'),ctl('download').click()]);
  await exported.saveAs(file);
  const bytes=await readFile(file);
  assert.equal(receipt.build.self.bytes,bytes.length);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),receipt.build.sha256);
  // The last passing report must not follow an edit or a canceled check.
  await ctl('review').click();
  await page.locator('#title').fill('先合哪一对？');
  await page.locator('#cover').waitFor({state:'hidden'});
  assert(await ctl('receipt').isHidden());
  assert.equal(await page.frameLocator('#holder iframe').locator('h1').textContent(),'先合哪一对？');
  await ctx.setOffline(true);
  const game=await ctx.newPage();
  const outbound=[];
  game.on('request',req=>{if(/^https?:/.test(req.url()))outbound.push(req.resourceType())});
  await game.setViewportSize({width:320,height:568});
  await game.goto(pathToFileURL(file).href);
  const click=s=>game.locator(s).click();
  const act=a=>click('[data-run="'+a+'"]:not(.icon)');
  const tile=i=>click('[data-cell="'+i+'"]');
  await tile(2);await tile(5);
  await act('save');await tile(1);await tile(6);await act('deliver');
  assert.match(await game.locator('.receipt').innerText(),/2/);
  await act('proof');
  const cargo=await game.locator('.cargo i').evaluateAll(nodes=>nodes.map(n=>{
    const bounds=n.getBoundingClientRect();return bounds.width>0&&bounds.height>0&&getComputedStyle(n).display!=='none';
  }));
  assert.ok(cargo.length>0&&cargo.every(Boolean));
  assert.equal(await game.locator('.route').count(),4);
  assert.deepEqual(outbound,[]);
  assert.deepEqual(leaks,[]);
  assert.deepEqual(errors,[]);
  console.log('TL-QA-1 scale '+scale+' OK. Layouts 8/8. Scripts 12/12. Offline pass.',bytes.length,'bytes.',receipt.build.sha256);
}finally{
  await browser.close();
  try{await unlink(file)}catch(e){if(e.code!=='ENOENT')throw e}
  await rmdir(tmp);
}
