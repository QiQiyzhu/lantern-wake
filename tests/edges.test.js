// One executable specification per failure. No assets, network or external libraries.
import { test } from 'node:test';
import A from 'node:assert/strict';
import {compile,cell,code,initial,valid,advance,run,medals,earnings,preview} from '../docs/lib/sea.js';
const map=(patch={})=>compile({start:'D1',port:'D7',limit:7,hp:3,energy:0,reach:2,power:0,lights:['D3','D5'],rocks:[],chest:null,enemies:[],...patch});
const surge=to=>code(cell(to),true);
const trace=(L,moves=['D3','D5','D7'])=>run(L,moves.map(cell)).end;
test('E01 当步拾灯不能预付消耗',()=>{
 const L=map({energy:1}),s=initial(L);
 A.equal(valid(L,s,surge('D3')),false);
 A.equal(preview(L,s,surge('D3')),null);
 A.throws(()=>advance(L,s,surge('D3')));
});
test('E02 撞毁守卫后本回合不能再受它的伤害',()=>{
 const L=map({enemies:[['crab','C3',2,0]]});
 const x=preview(L,initial(L),cell('D3'));
 A.deepEqual([x.dealt,x.kills,x.shots,x.next.hp],[2,1,0,3]);
});
test('E03 两道反击叠加时乘潮格挡两次',()=>{
 const L=map({energy:2,enemies:[['crab','C3',6,0],['crab','E2',5,0]]});
 const x=preview(L,initial(L),surge('D3'));
 A.deepEqual([x.shots,x.harm,x.next.hp],[2,0,3]);
});
test('E04 原路拾同一盏灯不得重复充能',()=>{
 const L=map(),s=trace(L,['D3','D2','D3']);
 A.equal(s.energy,1);
});
test('E05 宝箱位于路过格也要拾取',()=>{
 const L=map({chest:'D2'});
 A.equal(trace(L,['D3']).loot,1);
});
test('E06 守卫仅余一点耐久，伤害上限为一',()=>{
 const L=map({enemies:[['crab','C3',1,0]]});
 const x=preview(L,initial(L),cell('D3'));
 A.deepEqual([x.strength,x.dealt,x.next.health[0]],[2,1,0]);
});
test('E07 最后一个回合允许顺利抵达',()=>{
 A.equal(trace(map({limit:3})).status,'won');
});
test('E08 抵港和耐久归零同时发生，以沉没为准',()=>{
 const L=map({limit:3,hp:2,enemies:[['crab','C6',9,0]]});
 const end=trace(L);A.equal(end.hp,0);A.equal(end.status,'sunk');
});
test('E09 中途已取宝箱，随后超时，奖励归零',()=>{
 const L=map({chest:'D2',limit:3});
 const s=trace(L,['D3','D1','D3']);
 A.equal(s.loot,1);A.equal(s.status,'late');A.equal(earnings(L,s),0);
});
test('E10 满足回合目标但受损，只给两颗星',()=>{
 const L=map({limit:3,hp:3,enemies:[['crab','C6',9,0]]});
 const s=trace(L);
 A.equal(s.status,'won');A.ok(s.hp>0&&s.hp<L.hp);A.equal(medals(L,s,3),2);
});
test('E11 击破海眼计五颗，不能套用普通守卫的两颗',()=>{
 const L=map({enemies:[['warden','C3',2,0]]});
 const s=trace(L);A.equal(s.status,'won');A.equal(s.health[0],0);A.equal(earnings(L,s),6+5+4);
});
test('E12 三格乘潮冲击力仍为三',()=>{
 const L=map({energy:2,enemies:[['crab','C4',5,0]]});
 const x=preview(L,initial(L),surge('D4'));A.equal(x.path.length,3);
 A.deepEqual([x.strength,x.dealt],[3,3]);
});
