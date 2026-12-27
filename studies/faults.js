// Twelve concrete changes to this game's own pure rules, one change per process.
// A test counts only if a named assertion fails, never for a loader error.
export const faults=[
 ['E01','途经海灯抵付本次乘潮','(go&&s.energy<COST)','(go&&s.energy+row.filter(i=>L.light[i]&&!(s.lit&L.light[i])).length<COST)'],
 ['E02','已击破的守卫仍能反击','if(!health[j]){kills++;continue}','if(!health[j]){kills++}'],
 ['E03','只挡住第一道反击','shots++;if(!boosted)harm++;','shots++;if(!boosted||shots>1)harm++;'],
 ['E04','同一盏灯重复充能','if(L.light[i]&&!(lit&L.light[i]))','if(L.light[i])'],
 ['E05','途经宝箱时未拾取','if(i===L.chest)loot=1','if(i===L.chest&&at===i)loot=1'],
 ['E06','撞击可计入过量伤害','const d=Math.min(health[j],strength);','const d=strength;'],
 ['E07','最后一步抵港仍判超时',"lit===L.all&&!boss&&at===L.port?'won':turn>=L.limit?'late'","turn>=L.limit?'late':lit===L.all&&!boss&&at===L.port?'won'"],
 ['E08','耐久为零时先判断抵港',"hp<=0?'sunk':lit===L.all&&!boss&&at===L.port?'won'","lit===L.all&&!boss&&at===L.port?'won':hp<=0?'sunk'"],
 ['E09','失败后宝箱仍入账',"Math.max(0,L.limit-s.turn):0;","Math.max(0,L.limit-s.turn):5*s.loot;"],
 ['E10','受损通关也给满血星','Number(s.hp===L.hp)','Number(s.hp>0)'],
 ['E11','海眼计分与普通守卫相同','e.boss?5:2','e.boss?2:2'],
 ['E12','三格航行错误多算一点冲击力','(path.length>1?2:1)+Number(boosted)','path.length+Number(boosted)']
];
