import {compareDocks,cargo} from '../lib/docks.js';
import {orders} from '../lib/festival.js';
const $=id=>document.getElementById(id);
const boards=compareDocks();
const names=['空','灯纸','方灯','锦鲤灯','楼阁灯','扇贝','海螺','风铃','星盘'];
const pairText=items=>items[0]===items[1]?'两枚'+names[items[0]]:items.map(n=>names[n]).join('和');
const cargoText=a=>a[0]===a[1]?names[a[0]]+'×2':a.map(n=>names[n]).join('+');
const film=document.querySelector('video'),start=$('start');
film.controls=false;
start.hidden=false;
const showControls=()=>{film.controls=true;start.hidden=true};
film.addEventListener('play',showControls);
start.onclick=async()=>{showControls();film.focus({preventScroll:true});try{await film.play()}catch{film.controls=true}};
film.addEventListener('ended',()=>{film.controls=false;start.hidden=false});
let side=0,branch='koi',index=0;
const sync=(selector,active)=>document.querySelectorAll(selector).forEach(btn=>btn.setAttribute('aria-pressed',String(active(btn))));
function piece(id,pos,emphasis){
 const box=document.createElement('div');
 box.className='piece'+(id?(emphasis?' focus':''):' free');
 box.setAttribute('role','img');
 box.setAttribute('aria-label',`第 ${pos+1} 格，${names[id]}${emphasis?'，下一步要合成':''}`);
 if(id){
   const icon=document.createElement('i');
   icon.style.setProperty('--x',((id-1)%3)*50+'%');
   icon.style.setProperty('--y',Math.floor((id-1)/3)*50+'%');
   box.append(icon);
 }
 const tip=document.createElement('small');tip.textContent=names[id];box.append(tip);
 return box;
}
function stepName(t){
 const [action,x,y,z]=t.summary;
 if(action==='pair')return '合成'+names[x+1];
 if(action==='ship')return '接收'+(x?'东':'西')+'港的'+pairText([y,z]);
 if(action==='deliver')return `交付第 ${x} 单，交出${pairText([y,z])}`;
 return '拆开'+names[x]+'，得到两件'+names[x-1];
}
function draw(){
 const board=boards[side],track=board[branch],n=track.trail.length;
 const s=index?track.trail[index-1].after:board.s;
 const t=track.trail[index-1],next=track.trail[index];
 const used=s.spent-board.s.spent;
 const marked=next?.command[0]==='pair'?next.command.slice(1):[];
 $('rail').replaceChildren(...s.board.map((a,i)=>piece(a,i,marked.includes(i))));
 $('turn').textContent=`${side?'东港':'西港'}　 /　操作 ${index} / ${n}　 ·　已用 ${used} 步`;
 $('action').textContent=index?stepName(t):`先合${branch==='koi'?'锦鲤灯':'海螺'}，最少 ${track.total} 步`;
 let line=next?'下一步，'+stepName(next)+'。':'全部交付，来船也都卸空了。';
 if(index===0)line=branch==='koi'?`第 2 单会缺锦鲤灯。${side?'换个接货顺序就能补上。':'算上来船，全程至少多 1 步。'}`:'先做出第二笔委托要的风铃，锦鲤灯留在桌上。';
 if(index)line=(t.cost?'本次用 1 步。':'顺风接货，不计步。')+line;
 $('detail').textContent=line;
 const supplies=cargo(s);
 const manifest=[...supplies.map((items,i)=>[(i?'东':'西')+'港',items.length?items.map(cargoText).join(' → '):'已卸空']),['订单',orders[s.sent]?pairText(orders[s.sent]):'已完成']];
 $('supply').replaceChildren(...manifest.map(([port,text])=>{const e=document.createElement('div'),b=document.createElement('b');b.textContent=port;e.append(b,text);return e}));
 $('pos').max=n;$('pos').value=index;$('pos').setAttribute('aria-valuetext',$('turn').textContent);
 $('back').disabled=index===0;$('next').disabled=index===n;$('reset').disabled=index===0;
 $('readout').textContent=[$('turn').textContent,$('action').textContent,line].join('。');
 for(const [id,q] of [['kt','koi'],['ct','conch']]){
   $(id).textContent=board[q].total+' 步';
   $(id).nextElementSibling.style.setProperty('--bar',board[q].total/12*100+'%');
 }
 $('why').textContent=side?'东港可以先接西边的灯纸与扇贝，再接海螺，最后才接东边的方灯与海螺。三艘船都能免费接，合走锦鲤灯也能在 10 步内完成。':'西港的方灯与海螺排在队首，后面两艘船都要等它先卸货。先合锦鲤灯，这条最优路线中还要拆开楼阁灯。先合海螺可以少用 1 步。';
 sync('[data-side]',b=>Number(b.dataset.side)===side);sync('[data-start]',b=>b.dataset.start===branch);
}
const change=i=>{index=i;draw()};
document.querySelectorAll('[data-side]').forEach(btn=>btn.onclick=()=>{side=Number(btn.dataset.side);change(0)});
document.querySelectorAll('[data-start]').forEach(btn=>btn.onclick=()=>{branch=btn.dataset.start;change(0)});
$('back').onclick=()=>change(Math.max(0,index-1));
$('next').onclick=()=>change(Math.min(boards[side][branch].trail.length,index+1));
$('reset').onclick=()=>change(0);
$('pos').oninput=e=>change(Number(e.target.value));
draw();
function line(cells,note=''){
 const r=document.createElement('div');r.className='row';
 for(const value of cells){const c=document.createElement('span');c.textContent=value;if(value==='漏检')c.className='flag';if(value==='检出')c.className='pass';r.append(c)}
 if(note){const sub=document.createElement('small');sub.textContent=note;r.append(sub)}
 $('matrix').append(r);
}
async function evidence(){
 try{
   const res=await fetch('result.json');
   if(!res.ok)throw Error('missing data');
   const {initial,mutations,controls}=await res.json();
   line(['编号','改动','首轮','补测']);
   for(const row of [...mutations,...controls]){
     const first=initial.find(v=>v.id===row.id);
     const t=row.trigger;
     const text=t.where?`${t.where} · ${t.frame?'第 '+t.frame+' 帧':t.result}`:'';
     line([row.id,row.description,first?(first.detected?'检出':'漏检'):'—',row.detected?'检出':'通过'],text);
   }
 }catch{$('matrix').textContent='未能加载记录。请从页面下方下载源码，在 evidence 文件夹中打开 result.json。'}
}
evidence();
