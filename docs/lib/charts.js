import {compile,cleanSpec,adjust,seeded,GRID,cell} from './sea.js';
export const CHAPTERS=[['浅灯湾','Lantern Bay'],['回旋海峡','The Narrows'],['深蓝之眼','The Deep Eye']];
const e=(tag,hp=2,phase=0)=>['squid',tag,hp,phase];
const c=(tag,hp=3,phase=0)=>['crab',tag,hp,phase];
const w=(tag,hp=5,phase=0)=>['warden',tag,hp,phase];
function define(id,cn,en,start,port,lights,rocks,chest,enemies,cap,hp,energy,par,story,storyEn,tip,tipEn){
  const spec=cleanSpec({start,port,lights:lights.split(' '),rocks:rocks.split(' ').filter(Boolean),chest,enemies,limit:cap,hp,energy});
  return {id,name:[cn,en],chapter:Math.floor((id-1)/4),spec,par,story:[story,storyEn],tip:[tip,tipEn]};
}
export const LEVELS=[
  define(1,'潮起','First Light','D1','D7','D3 D5','B2 B4 C5 E2 F4 G2','E4',[],7,3,0,4,
    '入夜前，一艘小船送来最后的口信。沿湾捡起两盏灯，送回对岸。','Two lights slipped their moorings at dusk. Bring them to the far beacon.',
    '每次沿直线走一到两格，沿途收灯。集齐后停在灯塔。','Sail one or two cells in a line. Collect both lights and stop at the tower.'),
  define(2,'绕过松礁','Pine Pass','F1','B5','D3 B3','A1 C2 C5 D4 E5 F4','A3',[],8,3,0,5,
    '松针被风吹向北方。渔民把宝箱系在了北岸。','Northbound needles point to a chest, tethered off the fishing pier.',
    '礁石挡航线。两点潮能可乘潮，多走一格并抵挡本回合全部反击。','Reefs block your way. Spend two charge for an extra cell of reach and a turn of immunity.'),
  define(3,'墨影','The Lookout','E1','B5','E3 C4','A3 B2 C5 D1 D6 F2 G3','C2',[e('D4',2,2)],8,3,0,5,
    '巡夜的墨哨闯进了灯队。看清它下一次扫过的水域。','An ink scout has joined the night watch. Keep an eye on the moving beam.',
    '墨哨每回合转向。只要停在它旁边就会自动开炮，先击破就不会被反击。','Scouts rotate every turn. Stop beside one to fire first. A defeated scout cannot retaliate.'),
  define(4,'潮汐门','The Tidal Gate','D1','F5','B2 C4 F3','A3 C2 D3 D6 E2 G1','E6',[c('D4',3,0),e('B4',2,2)],9,3,0,7,
    '蟹甲壳下传来两种鼓声，一近一远。港门落下之前穿过去。','A shell beats two rhythms, near and far. Slip through before the gates close.',
    '甲蟹的攻击圈在一格与两格间交替。航行两格以上，火力从 1 提高到 2。','Crabs alternate between rings one and two cells away. Sail at least two cells to deal 2 instead of 1.'),
  define(5,'弦月湾','Crescent','G1','A4','F3 D2 B4','E2 D4 B2 C5 E6 G4','C3',[e('E4',3,2),c('C4',3,1)],11,3,0,9,
    '一盏灯漂回内湾，另两盏却在外海。风里传来第一声鲸鸣。','One light slipped inside the bay and two escaped. A whale calls out to sea.',
    '红纹格表示这回合结算时会受击。经过红纹格没有伤害，停下才有。','Crossing red water is safe. Only the final cell takes a hit.'),
  define(6,'双生涡','Twin Eddies','D1','D7','A2 G3 C5','C2 E2 B4 D4 F2 E5','B1',[c('C3',3,1),c('E4',3,0),e('B5',2,3)],13,3,0,10,
    '海峡的两端在相互拉扯。船上只够多带一份行李，别在漩涡里耽搁。','Two opposing tides pull the strait apart. Do not lose your route chasing pearls.',
    '潮能满后先用再收灯，能给下一段长航线留下新的潮能。','Use full charge before crossing another light to start recharging immediately.'),
  define(7,'哑礁讯号','Silent Relay','B1','G4','D2 B4 E5 F2','A2 B3 C5 D3 D6 G1','A4',[e('C3',3,5),c('E3',3,0),e('C6',3,3)],11,3,1,8,
    '远处三艘船用短笛互报平安。一盏灯正漂往南端的礁群。','Three distant ships exchange whistle calls. One lantern drifts south toward the rocks.',
    '夹在两名守卫之间能同时击中它们。先规划落点，再看会受几次反击。','Landing next to two sentinels hits both. Check how many will still fire back.'),
  define(8,'守夜人','Watch Below','E1','B5','F3 B2 D6','A2 C4 D2 E5 F1 G4','A4',[w('D4',5,0),e('C2',2,2)],11,3,1,8,
    '深处的螺壳睁开一只眼。守夜人认得灯塔的光，却忘记了怎样回家。','An ancient eye opens below. The warden remembers the tower, but not the way home.',
    '先击破海眼，再送灯靠岸。乘潮的一炮额外造成 1 点伤害。','Defeat the eye before docking. Surge adds one extra damage to your shot.'),
  define(9,'断桥','Broken Spans','A1','G4','D1 B5 F5 G1','C2 E2 E4 B3 D5 F3 A4','D6',[e('D2',2,1),c('D4',4,1),e('E6',3,4)],14,3,0,11,
    '北面的廊桥沉进水里。桥两端的人点亮了四盏灯，等着渡船。','The north bridge is gone. Four lights still mark the crossings.',
    '只需击破海眼。普通守卫可以绕行，宝箱也不会影响通关。','Scouts, crabs and chests are optional. Prioritize the lights and the eye.'),
  define(10,'赤潮集市','Redwater Market','B1','F5','A4 D2 G2 D6','B3 E2 C4 D5 G3 F1','D4',[c('B4',3,0),c('E5',4,1),e('E3',3,2),e('C2',3,5)],16,3,0,13,
    '商贩收了摊，四盏旧灯躲在海市的四角。最后一班船就要离开。','The market is closing. Four forgotten lamps remain at its corners.',
    '多重威胁会叠加。乘潮能同时挡下所有攻击，哪怕只航行一格。','Threats stack. Surge blocks every incoming attack, even on a short move.'),
  define(11,'北斗尽头','Last Bearing','G1','A4','C1 A2 E6 F3','B2 C3 D2 D5 F2 F4 G4','C5',[w('D4',6,1),c('E3',3,0),e('C6',3,4)],13,3,1,11,
    '星图上只剩一条细线。你听见海眼在模仿船头的铃声。','One thin line remains on the star chart. The eye mimics the little bell at the prow.',
    '海眼在三条射线与环形波纹之间切换。向它靠近之前，先看本回合的红纹。','The eye alternates three rays and a ring. Read the warning pattern before approaching.'),
  define(12,'长夜归航','Homeward','D1','D7','A1 A4 G1 G4 D4','B2 C5 D3 E2 F4 B5','F1',[w('C3',6,2),c('E4',3,0),e('C6',3,3),e('F2',2,4)],15,3,2,13,
    '最后一片海雾背后，鲸群从云层跃出。把灯全部送到，点亮回家的路。','A shoal of whales rises beyond the last bank of fog. Carry every light home.',
    '先拿边缘的灯，借转向贴近海眼。回合数归零前的最后一步也能靠岸。','Turn around the outer lights to strike the eye. Docking on your very last move still counts.')
];
export const byId=id=>LEVELS.find(t=>t.id===id);
export const rowFor=(id,patch={})=>compile(adjust(byId(id).spec,patch));
export const TERRAIN=['#267973','#255b76','#4d4568'];
export const RELICS=[
  {id:'hull',name:['琥珀船骨','Amber Keel'],text:['新海图多 1 点耐久','+1 hull on later charts'],delta:{hull:1}},
  {id:'charge',name:['听潮铃','Tide Bell'],text:['新海图多 1 点初始潮能','Start later charts with +1 charge'],delta:{charge:1}},
  {id:'tide',name:['余晖沙漏','Sunset Glass'],text:['新海图多 2 个回合','Two extra turns on later charts'],delta:{tide:2}},
  {id:'power',name:['星火弹','Star Shot'],text:['每次开炮多 1 点伤害','+1 damage on every shot'],delta:{power:1}},
  {id:'reach',name:['鲸羽帆','Whale Sail'],text:['直航距离多 1 格','Sail one cell farther'],delta:{reach:1}}
];
export function expedition(seed){
  const rand=seeded(seed),ids=[2,4,6,8,11].map((a,i)=>a+(rand()<.5?0:1));
  const choices=[];
  for(let j=0;j<ids.length-1;j++){
    const options=[0,1,2,3,4];const pair=[];
    for(let k=0;k<3;k++)pair.push(options.splice(Math.floor(rand()*options.length),1)[0]);
    choices.push(pair);
  }
  return {ids,choices};
}
export function kit(loot) {
  const p={};
  for(const i of loot){
    const relic=RELICS[i]; if(!relic)throw new Error('Relic');
    for(const [key,value] of Object.entries(relic.delta))p[key]=Math.min((p[key]||0)+value,{hull:3,charge:2,tide:5,power:2,reach:1}[key]);
  }
  return p;
}
export function chinaDay(now=Date.now()){
  return Number(new Date(now+28800000).toISOString().slice(0,10).replace(/-/g,''));
}
// Rotations preserve reachability. A reflection would reverse the beam direction.
export function rotated(spec,n){
  const t=((n%6)+6)%6;
  function spin(tag){
    let {q,r}=GRID[cell(tag)];
    for(let i=0;i<t;i++)[q,r]=[-r,q+r];
    return GRID.find(x=>x.q===q&&x.r===r).tag;
  }
  // A warden's alternating ring clock is tied to its phase. Rotation by multiples
  // of three would change the clock, so keep daily boss charts at their authored orientation.
  if(spec.enemies.some(x=>x[0]==='warden'))return cleanSpec(spec);
  return cleanSpec({...spec,start:spin(spec.start),port:spin(spec.port),lights:spec.lights.map(spin),rocks:spec.rocks.map(spin),chest:spec.chest&&spin(spec.chest),enemies:spec.enemies.map(([k,p,h,d])=>[k,spin(p),h,k==='squid'?(d+t)%6:d])});
}
export function daily(seed=chinaDay()){
  const rand=seeded(seed),src=byId([3,4,5,6,7,9,10][Math.floor(rand()*7)]);
  return {...src,spec:rotated(src.spec,Math.floor(rand()*6)),day:seed};
}
