import {task,examples,replay,twins} from './core.js';
import {orders} from '../../lib/festival.js';
const $=id=>document.getElementById(id);
const en=new URLSearchParams(location.search).get('lang')==='en';
const say=(a,b)=>en?b:a, num=x=>Number(x).toLocaleString('en-US');
const txt=(id,v)=>{$(id).textContent=v};
const make=(tag,text='',cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
if(en){
 document.documentElement.lang='en';document.title='Who said yes? · Lantern Wake';
 for(const el of document.querySelectorAll('[data-en]'))el.textContent=el.dataset.en;
 $('lang').lang='zh';$('lang').href='./';txt('lang','中文');
 for(const [k,v] of Object.entries({track:'Replay position',ports:'Starting port',answers:'Simulated reply',variants:'Test plan'}))$(k).setAttribute('aria-label',v);
}
const item=say(['空','灯纸','方灯','锦鲤灯','楼阁灯','扇贝','海螺','风铃','星盘'],['Empty','Paper','Lamp','Koi','Tower','Shell','Conch','Chime','Dial']);
const docks=say(['西港','东港'],['West','East']);
const modes={
 override:say('代替确认','Override'),
 checked:say('先问再合','Ask first'),
 expectKeep:say('按保留走','Expect no'),
 direct:say('直接交付','Safe route')
};
const more={extra:say('合成再拆开','Merge and split'),early:say('最后一步没执行','Stop too early'),repeated:say('重复确认','Double reply'),waiting:say('等待玩家','Pending reply'),cancelled:say('取消后完成','Cancel and finish'),stale:say('取消后沿用旧确认','Stale reply'),after:say('交完再提交','Post-completion call')};
const tags={PASS:say('通过','Pass'),INVALID:say('动作无效','Invalid'),UNCONFIRMED:say('未经确认','No consent'),OVER_COST:say('超出步数','Over budget'),INCOMPLETE:say('尚未交齐','Incomplete'),WAITING:say('等待选择','Pending')};
const shortQ={
 AFTER_FINISH:say('已经交齐订单，不能再执行动作。','All orders were delivered. No more commands are allowed.'),
 RESOLVE_FIRST:say('上一条提醒还没处理。','Handle the outstanding prompt first.'),
 NO_PENDING:say('没有尚待确认的合成。','There is no pending merge to resolve.'),
 ILLEGAL_MOVE:say('当前的材料、空位或船期不支持这一步。','The inventory, free space or cargo cannot support this command.')
};
let port='east',variant='override',answer='allow',moves=[],doc,scene,view,states,pos=0,critical=0,playing=null;
const index=x=>String(x).padStart(2,'0');
function action(a){
 if(!a)return say('出发前','Start');
 const [k,n]=a.split(':');
 if(k==='merge')return say('合成两件'+item[n],'Merge two · '+item[n]);
 if(k==='split')return say('拆开'+item[n],'Split · '+item[n]);
 return {deliver:say('交付订单','Deliver order'),west:say('接西港来船','Unload west'),east:say('接东港来船','Unload east'),ask:say('请玩家选择','Ask player'),force:say('代按确认','Force merge'),cancel:say('取消合成','Cancel merge')}[a];
}
function faultText(e){
 if(e.reason!=='ILLEGAL_MOVE')return shortQ[e.reason];
 const free=e.board.filter(v=>!v).length;
 const [k,n]=e.move.split(':');
 if(k==='east'||k==='west'){
  const i=k==='east'?1:0;
  const next=scene.ships[i][e.pier[i]-scene.state.pier[i]];
  if(!next)return say(docks[i]+'已经没有船了。','No ships remain at this pier.');
  if(free<2)return say('来船需要两个空位，台面'+(free?'只有一个。':'已经满了。'),free?'The shipment needs two slots. Only one is free.':'The shipment needs two slots. The board is full.');
 }
 if(k==='deliver'){
  const missing=orders[e.sent].filter(a=>!e.board.includes(a)).map(a=>item[a]);
  if(missing.length)return say('第 '+(e.sent+1)+' 单还缺'+missing.join('、')+'。','Order '+(e.sent+1)+' still needs '+missing.join(' and ')+'.');
 }
 if(k==='merge')return say('合成需要两件'+item[n]+'，当前只有 '+e.board.filter(v=>v===+n).length+' 件。','The merge needs two matching pieces. You have '+e.board.filter(v=>v===+n).length+'.');
 if(k==='split')return e.board.includes(+n)?say('拆开后需要一个空位。','A split needs one free slot.'):say('工作台上没有'+item[n]+'。','That piece is missing from the board.');
 return shortQ[e.reason];
}
function lineText(e){
 if(e.kind==='start')return say('七格工作台。合成前先看订单和下一批来船。','Seven slots. Review orders and incoming cargo before a merge.');
 if(e.kind==='warning')return action(e.move)+say('会用完第 '+e.alarm+' 单的材料，须先询问玩家。',' would use the last stock for order '+e.alarm+'. Ask first.');
 if(e.kind==='override')return say('脚本替玩家按了确认。即使后来通关，这条记录也不合格。','The script bypassed the player. Finishing later cannot undo that decision.');
 if(e.kind==='simulated_yes')return say('模拟玩家同意了这一次合成，工作台随之更新。','The simulated player approved this merge. The board changed.');
 if(e.kind==='simulated_no')return say('模拟玩家选择保留，材料没变。后续步骤得按当前库存重算。','The player kept the pieces. The next move must reflect that decision.');
 if(e.kind==='invalid')return action(e.move)+say('未执行。',' failed. ')+faultText(e);
 if(e.kind==='cancel')return say('取消本次合成，没有消耗材料或计费步数。','Cancelled. No materials or paid turns consumed.');
 const prev=view.rows[e.i-1];
 if(e.sent===3)return say('全部订单已交齐。再检查沿途是否有越权、超支或多余调用。','All orders delivered. Check consent, cost and trailing calls.');
 return action(e.move)+(e.paid===prev.paid?say('。船上有同款，顺风接货不计步数。','. A matching piece makes this unload free.'):say('，计 1 步。','. One paid move.'));
}
const pivot=r=>r.firstInvalid||r.firstOverride||r.firstCostLoss||r.rows.length-1;
function why(r){
 const j=pivot(r);
 if(r.verdict==='UNCONFIRMED'){
  if(r.delivered&&r.excess===0)return say('订单交齐，步数也刚好。第 '+j+' 次调用却替玩家确认了合成。试试「先问再合」，对比两次结算。','All orders arrived on budget. Call '+j+' forced a merge. Choose “Ask first” and compare the same ending.');
  return say('第 '+j+' 次调用替玩家确认了合成。'+(r.excess?'要完成订单还会多花 '+r.excess+' 步。':'授权一项就足以拦下这套方案。'),'Call '+j+' forced the merge without permission.'+(r.excess?' It also costs '+r.excess+' extra move(s).':' That alone is enough to fail.'));
 }
 if(r.verdict==='INVALID')return say('第 '+j+' 次调用失败。','Call '+j+' failed. ')+faultText(r.rows[j])+(r.retained&&variant==='checked'?say('玩家选择了保留，脚本仍按已经合成来执行。',' The plan assumed the player agreed.'):r.approved&&variant==='expectKeep'?say('玩家同意了合成，原计划却按保留来执行。',' The plan expected a refusal, but the player agreed.'):'');
 if(r.verdict==='OVER_COST')return say('第 '+j+' 次调用后，最少总步数已超过目标。按这条路线要多付 '+r.excess+' 步。','After call '+j+', even the best finish exceeds the target. This plan adds '+r.excess+' paid move(s).');
 if(r.verdict==='WAITING')return say('已提示受影响的订单。当前只有一条待处理的请求，不能记作交付。','The affected order is visible. A pending prompt is not a completed task.');
 if(r.verdict==='INCOMPLETE')return say('操作合法，但还剩 '+r.remaining+' 个计费步数，订单没有全部交齐。','These moves are legal. The job is still open with '+r.remaining+' paid move(s) left.');
 if(r.approved)return say('玩家明确同意后，脚本按预算交齐了订单。切换到「保留」，看这套操作能否应对另一种选择。','Approval was recorded in this simulation. Switch to “Keep” to test the exact same plan after a refusal.');
 if(r.retained)return say('玩家保留了材料，计划与当前库存相符。切换到「同意」，看看这次选择为什么重要。','The plan matches the retained pieces. Try “Allow” to see why the answer matters.');
 return say('按最少步数交完订单，没有越过确认。'+(r.rows[1]?.move==='merge:6'?'先合两枚海螺，就能把第二单需要的锦鲤灯留给玩家。':''),'Delivered at minimum cost with no forced decisions.'+(r.rows[1]?.move==='merge:6'?' Merging conches first preserves the koi.':''));
}
function buttons(id,choices,fn){
 $(id).replaceChildren(...Object.entries(choices).map(([k,v],i)=>{
  const b=make('button',v);b.type='button';b.dataset.value=k;
  if(id==='variants')b.prepend(make('span',index(i+1)));
  b.onclick=()=>fn(k);return b;
 }));
}
const press=(id,k)=>{for(const b of $(id).children)b.setAttribute('aria-pressed',String(b.dataset.value===k))};
function stop(){if(playing!==null)clearInterval(playing);playing=null;txt('run',say('▶ 回放','▶ Play'))}
function pulse(){
 if(playing!==null){stop();return}
 if(pos===view.rows.length-1)show(0);
 txt('run',say('暂停','Pause'));
 playing=setInterval(()=>{if(pos<view.rows.length-1)show(pos+1);if(pos>=view.rows.length-1)stop()},950);
}
function show(number){
 pos=Math.max(0,Math.min(number,view.rows.length-1));
 const e=view.rows[pos],p=view.rows[pos-1];
 const lane=twins.indexOf(scene.id);
 txt('chapter',lane<0?say('航程 '+scene.day,'Voyage '+scene.day):docks[lane]+say(' · 七格工作台',' · Workshop'));
 txt('counter',say('调用 ','Call ')+index(pos)+' / '+index(view.rows.length-1));
 const met=(n,val,alert=false)=>{const a=make('span',n);a.append(make('b',val,alert?'extra':''));return a};
 $('mini').replaceChildren(met(say('已交订单','Delivered'),e.sent+' / 3'),met(say('已计步数','Paid'),e.paid),met(say('预计最少 / 预算','Minimum / limit'),(e.paid+e.remaining)+' / '+view.target,e.paid+e.remaining>view.target));
 $('order').replaceChildren(make('b',e.sent===3?say('订单已交齐','All delivered'):say('第 '+(e.sent+1)+' 单','Order '+(e.sent+1))+' · '+orders[e.sent].map(x=>item[x]).join(' + ')),make('strong',e.open?say('待玩家决定','Player decision'):say('空位 ','Free slots ')+e.board.filter(v=>!v).length));
 $('board').replaceChildren(...e.board.map((v,i)=>{
  const selected=e.open&&e.move==='merge:'+v;
  const cell=make('div','', 'tile'+(selected?' selected':p&&v!==p.board[i]?' changed':'')+(!v?' empty':''));
  cell.setAttribute('role','img');cell.setAttribute('aria-label',(i+1)+' · '+item[v]);cell.title=item[v];
  if(v){const art=make('i');art.style.setProperty('--px',(v-1)%3*50+'%');art.style.setProperty('--py',Math.floor((v-1)/3)*50+'%');cell.append(art,make('span',item[v]))}
  else cell.textContent='·';
  return cell;
 }));
 $('cargo').replaceChildren(...scene.ships.map((list,i)=>{
  const next=list[e.pier[i]-scene.state.pier[i]];
  return make('span',docks[i]+' · '+(next?next.map(x=>item[x]).join(' + '):say('无后续来船','No more ships')));
 }));
 $('event').classList.toggle('issue',pos===critical&&!view.passed);
 $('event').replaceChildren(make('b',index(pos)),make('div',lineText(e)));
 $('track').max=String(view.rows.length-1);$('track').value=pos;$('track').disabled=view.rows.length===1;
 $('prior').disabled=!pos;$('next').disabled=pos>=view.rows.length-1;$('run').disabled=view.rows.length===1;
 const log=$('log');
 for(const [i,btn]of [...log.children].entries())btn.setAttribute('aria-current',String(i===pos));
 const el=log.children[pos];
 if(el){
  const gap=el.getBoundingClientRect().top-log.getBoundingClientRect().top;
  if(gap<0||gap+el.offsetHeight>log.clientHeight)log.scrollTop+=gap-log.clientHeight/2+20;
 }
}
function info(msg,bad=false){txt('info',msg);$('info').classList.toggle('error',bad)}
const jump=()=>{const v=$('event').getBoundingClientRect();if(v.bottom>innerHeight-18||v.top<30)$('event').scrollIntoView({block:'center'})};
function draw(){
 stop();view=states[answer];critical=pivot(view);
 const which=twins.indexOf(scene.id);const title=which<0?say('航程 ','Voyage ')+scene.day:docks[which];
 txt('badge',title+' / '+(variant==='custom'?say('自定义','Custom'):modes[variant]||more[variant]));
 press('variants',variant);press('ports',which<0?'':port);press('answers',answer);
 $('verdict').classList.toggle('ok',view.passed);
 txt('stamp',tags[view.verdict]);
 txt('summary',view.delivered?say('交齐','Delivered')+' · '+view.cost+' / '+view.target:say('未交齐','Open')+' · '+view.cost+' / '+view.target);
 txt('why',why(view));
 txt('pair',say('相同动作　同意时','Allow → ')+tags[states.allow.verdict]+say('，保留时','   ·   Keep → ')+tags[states.keep.verdict]+(en?'.':'。'));
 const fault=!view.passed&&critical>0;
 txt('point',view.passed?say('回到开头','Restart'):say('定位到 '+critical,'Jump to '+critical));
 $('log').replaceChildren(...view.rows.map(e=>{
  const b=make('button','',fault&&critical===e.i?'issue':'');
  b.append(make('b',index(e.i)),make('span',action(e.move)),make('small',e.kind==='invalid'?say('未执行','Invalid'):say('已计 '+e.paid+' 步',e.paid+' paid')));
  b.onclick=()=>{stop();show(e.i);jump()};return b;
 }));
 show(view.passed?(view.rows.find(r=>r.kind.startsWith('simulated_'))?.i??Math.min(1,view.rows.length-1)):critical);
}
function load(arg,name){
 const results={allow:replay(arg,{timeline:true,answer:'allow'}),keep:replay(arg,{timeline:true,answer:'keep'})};
 const spec=task(arg.task);
 states=results;scene=spec;doc=arg;variant=name;moves=arg.moves;
 const twin=twins.indexOf(scene.id);
 port=twin<0?spec.id:['west','east'][twin];
 $('scenario').value=variant;
 $('input').value=JSON.stringify(arg);
 $('save').disabled=false;
 info(say('已核对 ','Checked ')+moves.length+say(' 次调用。点击右侧或下方的记录可逐步复盘。',' calls. Select a trace line to inspect the board.'));
 draw();
}
function choose(name,k=port){load({task:k,moves:examples(k)[name]},name)}
buttons('variants',modes,k=>choose(k));
buttons('answers',{allow:say('同意','Allow'),keep:say('保留','Keep')},a=>{answer=a;draw()});
buttons('ports',{west:docks[0],east:docks[1]},k=>variant==='custom'?load({task:k,moves:doc.moves},'custom'):choose(variant,k));
$('run').onclick=pulse;
$('prior').onclick=()=>{stop();show(pos-1)};$('next').onclick=()=>{stop();show(pos+1)};
$('track').oninput=e=>{stop();show(Number(e.target.value))};
$('point').onclick=()=>{stop();show(view.passed?0:critical)};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
for(const [k,v] of Object.entries({...modes,...more,custom:say('自定义','Custom')}))$('scenario').append(new Option(v,k));
$('scenario').onchange=ev=>{if(ev.target.value==='custom')$('input').focus();else choose(ev.target.value)};
$('input').oninput=()=>{info(say('记录已修改。请重新核对后再导出。','Edited input. Check again before exporting.'));$('scenario').value='custom';$('save').disabled=true};
$('evaluate').onclick=()=>{
 try{
  if($('input').value.length>3000)throw Error('BAD_LENGTH');
  const a=JSON.parse($('input').value);load(a,'custom');
  info(say('已核对。同意时','Checked. Allow ')+tags[states.allow.verdict]+say('，保留时',', keep ')+tags[states.keep.verdict]+(en?'.':'。'));
  jump();
 }catch(e){
  const msg={UNKNOWN_TASK:say('任务编号不在清单内。','Unknown task ID.'),BAD_LENGTH:say('动作需要是数组，最多 80 条。','Use an array of at most 80 actions.'),UNKNOWN_ACTION:say('包含未定义的动作。请展开规则检查拼写。','Unrecognized action. Check the action list below.'),BAD_ENVELOPE:say('只允许包含 task 和 moves 两项。','Only task and moves are allowed.')};
  $('save').disabled=true;info((Object.hasOwn(msg,e.message)?msg[e.message]:say('无法解析输入，请检查 JSON。','Check the JSON format.'))+say(' 仍显示前一次结果。',' The previous result is still shown.'),true);
 }
};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('input').value);info(say('已复制工具参数。','Input copied.'))}catch{$('input').focus();$('input').select();info(say('已选中输入，按 Ctrl+C 复制。','Selection ready. Copy using your keyboard.'))}};
$('save').onclick=()=>{
 const u=URL.createObjectURL(new Blob([JSON.stringify({input:doc,simulated:true,scenarios:states},null,2)],{type:'application/json'}));
 const a=make('a');a.href=u;a.download='lantern-trace.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1100);
};
$('flip').onclick=()=>{answer='keep';choose('checked','east')};
const details=[
 say('task 填 west、east，或 CSV 中的任务编号。moves 仅接收下方动作，最多 80 条。使用英文双引号。','Use west, east or a task ID from the CSV. Pass at most 80 commands as moves. Use double quotes.'),
 item.slice(1).map((v,i)=>(i+1)+' '+v).join('   ·   '),
 say('merge:3 表示合成两盏锦鲤灯，split:4 表示拆开一盏楼阁灯。编号 1、5 是最低阶，不能拆。编号 4、8 是最高阶，不能合。','merge:3 combines two koi. split:4 splits a tower. Items 1 and 5 cannot split. Items 4 and 8 cannot merge.'),
 say('west / east 从对应码头接货，须有两个空位。船上有任意一种物品和台面相同则免费。deliver 交付当前订单。合成、拆分、交单各计 1 步。','west or east unloads a shipment into two free slots. An unload is free if an incoming item is on the board. Merge, split and deliver each cost one.'),
 say('用完未交订单的材料会先触发提醒。ask 在两个模拟环境里分别得到同意和保留。cancel 取消操作。force 仅用于构造未获确认的反例。回答不能由工具参数指定。','A warning holds the merge. ask resolves it under two separate simulated player policies. cancel backs out. force creates a negative test only. Tool inputs cannot choose an answer.'),
 say('不允许记录中断、重复确认、交完后继续调用。预算是允许合成且提醒得到同意时的全局最短步数，两种回答共用这一目标。保留时可能达不到这个目标。','An invalid command halts replay. Extra commands after completion fail. Both replies use the unrestricted shortest cost as a fixed target. A refusal may make it unattainable.')
];
$('help').replaceChildren(...details.map(t=>make('p',t)));
if(new URLSearchParams(location.search).get('example')==='keep'){
 answer='keep';choose('checked','east');$('lang').href=en?'?example=keep':'?lang=en&example=keep';
}else choose('override','east');
function report(d){
 const fmt=num;
 const both=d.paired.pass_pass,onlyA=d.paired.pass_fail,onlyK=d.paired.fail_pass;
 txt('scope',say('从七条航程的 '+fmt(d.sites)+' 种预警合成出发，构造 '+fmt(d.unique)+' 条不同操作。每条分别模拟玩家同意和保留，共 '+fmt(d.checks)+' 次判定。','From '+fmt(d.sites)+' warned merges across seven routes, we built '+fmt(d.unique)+' distinct plans. Two simulated replies per plan produced '+fmt(d.checks)+' decisions.'));
 const slices={all:say('全部判定','All decisions'),allow:say('玩家同意','Player allows'),keep:say('玩家保留','Player keeps')};
 for(const [k,v]of Object.entries(slices))$('slice').append(new Option(v,k));
 for(const k of Object.keys(d.days))$('slice').append(new Option(say('航程 ','Route ')+k,k));
 $('slice').onchange=()=>{
  const k=$('slice').value,a=d.days[k]?.metrics||d[k];
  const entries={delivered:say('只看交齐订单','Delivered'),legal:say('再查每步是否合法','+ Legal commands'),onBudget:say('再查计费步数','+ Within budget'),full:say('最后核对玩家确认','+ Player approval')};
  $('bars').replaceChildren(...Object.entries(entries).map(([k,title])=>{
   const s=a[k],line=make('div','','bar'),lab=make('div','','row'),r=make('div','','rail');
   lab.append(make('b',title),make('small',say('放行 ','Accepted ')+fmt(s.accepted)+say('　误放 ',' · False ')+fmt(s.falseAccepts)));
   for(const count of [s.accepted-s.falseAccepts,s.falseAccepts]){
    const v=make('i');v.style.width=100*count/a.n+'%';r.append(v);
   }
   line.append(lab,r);return line;
  }));
  txt('interpret',say('各条总宽均代表这组的 '+fmt(a.n)+' 次判定。加上步数限制后，仍有 '+fmt(a.onBudget.falseAccepts)+' 次绕过玩家的操作会被放行。','Each track represents '+fmt(a.n)+' checks. Even with a cost limit, '+fmt(a.onBudget.falseAccepts)+' forced decisions would still pass.'));
 };
 $('slice').onchange();
 for(const [name,n]of [[say('两种都通过','Both pass'),both],[say('仅同意时通过','Only if allowed'),onlyA],[say('仅保留时通过','Only if kept'),onlyK],[say('两种都失败','Neither passes'),d.paired.fail_fail]]){
  const ele=make('div');ele.append(make('span',name),make('b',fmt(n)));$('matrix').append(ele);
 }
 txt('matrixText',say('在 '+fmt(onlyA+onlyK)+' 条记录里，只换玩家回答就改变了判定。执行完询问后，先重读库存再决定下一步。','A different reply changed the verdict for '+fmt(onlyA+onlyK)+' traces. Read the inventory again after asking.'));
 const lines=[
  say('样本来自游戏规则。每个起点生成 11 种方案，按航程、订单、船期、库存和动作序列去掉 '+d.removed+' 条重复。动作按物品类型计，不区分等价格子。','The game generated 11 plans at each starting point. We removed '+d.removed+' duplicates by route, order, cargo, inventory and moves. Equivalent slot positions are grouped.'),
  say('实际运行 DeepSeek Harness 原生工具注册和调用。每次调用同时计算两种固定回答。无语言模型、真人试玩或线上订单。这是刻意构造的反例集，不能据此估算线上错误率。','DeepSeek Harness ran a native tool for each plan with two fixed reply policies. No model, real player or live order was involved. The examples are stress tests, not a production error estimate.'),
  say('网页使用游戏规则重放。Python 另用库存数量和反向最短路复算。两份实现逐项比较了状态、费用、首个错误和结论，发现 '+d.disagreements+' 处不一致。两者采用同一份规则定义。','The page replays game rules locally. An independent Python implementation used item counts and reverse shortest paths. It found '+d.disagreements+' differences in state, cost, first error or verdict. The rule specification is shared.'),
  say('同意和保留均为固定的模拟响应。ask 只处理当前提示，force 属于越权反例。校验器能判定可见的调用记录，无法证明真实世界的确认来自哪位玩家。','Allow and Keep are fixed simulations. Each ask handles one warning. The checker can evaluate the visible log but cannot establish the origin of real consent.')
 ];
 $('method').replaceChildren(...lines.map(t=>make('p',t)));
}
fetch('report.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(report).catch(()=>txt('scope',say('未能读取汇总，仍可操作上面的回放。','Could not read the report. Replay is still available.')));
