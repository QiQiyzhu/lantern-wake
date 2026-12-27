/** Two independent paths over the same recorded synthetic voyage pairs.
 * SQLite (interactive) and a JavaScript reference (no SQL parser or pre-baked answer).
 * Portable to the small replication kit, which does not ship the WASM runtime. */
export const START = 20261228, WINDOW = 64, MAX_ROWS = 600, MAX_COLUMNS = 24, MAX_LENGTH = 8000;
export const TASKS = {
  levels: {
    name:'按关看转败', group:'难度验证',icon:'ChartColumn', title:'通关率上升，哪里仍会转败？',
    note:'固定关卡、脚本和种子，比较调整前 A 与调整后 B。分母是该关的全部配对，变化用百分点表示。',
    hint:'每关一行。分别统计转胜、转败，用净胜数除以配对数再乘 100。',
    fields:'level pairs gained lost delta_pp',
    sql:`SELECT level, COUNT(*) AS pairs,
  SUM(transition='gain') AS gained,
  SUM(transition='loss') AS lost,
  ROUND(AVG(lift)*100,2) AS delta_pp
FROM outcomes
GROUP BY level
ORDER BY lost DESC, level;`
  },
  losses: {
    name:'回放转败样本', group:'难度验证',icon:'Play',title:'先赢后输的对局，败在哪里？',
    note:'保留每组实验的三个定位字段，可以打开新旧规则的逐步回放。失败码 0 表示超时，−1 表示沉没。',
    hint:'筛出 A 通关而 B 未通关的行，保留回合数和失败原因。一组配对只能出现一次。',
    fields:'level policy seed a_turns b_turns b_reason',
    sql:`SELECT level, policy, seed,
  a_turns, b_turns, b_reason
FROM outcomes
WHERE transition = 'loss'
ORDER BY level DESC, policy, seed;`
  },
  policies: {
    name:'分脚本核算', group:'难度验证',icon:'Layers',title:'三种走法都从调整中受益吗？',
    note:'逐灯、避险、领航是预先编写的脚本。各自统计新旧胜场与转败次数，不能据此推断真人表现。',
    hint:'按 policy 分组。脚本种类相同才能直接对照，分母包括胜负都没变化的配对。',
    fields:'policy pairs a_wins b_wins lost delta_pp',
    sql:`SELECT policy, COUNT(*) AS pairs,
       SUM(a_win) AS a_wins, SUM(b_win) AS b_wins,
       SUM(lift = -1) AS lost,
       ROUND(100.0 * AVG(lift), 2) AS delta_pp
FROM outcomes
GROUP BY policy
ORDER BY policy;`
  },
  seeds: {
    name:'按种子看波动', group:'难度验证',icon:'ChartNoAxesCombined',title:'换一组随机种子，增益还在吗？',
    note:'同一种子会在 12 关、3 套脚本中复用。先把 36 次配对合成一组，再统计每组的净增胜场分布。',
    hint:'先按 seed 求 SUM(lift) 得到 net，再以 net 分组数出种子组数 blocks。',
    fields:'net blocks',
    sql:`WITH per_seed AS (
  SELECT seed, SUM(lift) AS net
  FROM outcomes
  GROUP BY seed
)
SELECT net, COUNT(*) AS blocks
FROM per_seed
GROUP BY net
ORDER BY net;`
  },
  payout: {
    name:'拆分奖励与入账', group:'经济设计',icon:'Database',title:'宝箱多给 1 珠，实际多入账多少？',
    note:'只改调整版 B 的通关宝箱奖励，从 5 调到 6。合成账本逐关保留最高得分，重复挑战只入差额。',
    hint:'先按关卡和账本聚合。每局分数求和，入账取同一账本同一关的最高分，再分关求差。',
    fields:'level awarded extra_paid extra_kept',
    sql:`WITH by_book AS (
  SELECT level, book, SUM(raw) AS points,
         SUM(alt - raw) AS paid,
         MAX(alt) - MAX(raw) AS kept
  FROM attempt
  GROUP BY level, book
)
SELECT level, SUM(points) AS awarded,
       SUM(paid) AS extra_paid, SUM(kept) AS extra_kept
FROM by_book
GROUP BY level
ORDER BY extra_kept DESC, level;`
  },
  unlock: {
    name:'比较解锁时点', group:'经济设计',icon:'GitCompare',title:'提早解锁，调奖励还是降门槛？',
    note:'用同一批走法比较两种单独改动。每本账共 48 次尝试，只比较能在原规则下达到 45 珠的账本。',
    hint:'对每个账本分别找出三种规则下首次达标的步次，再按脚本数出比原规则更早的账本。',
    fields:'policy books raise_earlier lower_earlier',
    sql:`WITH hit AS (
  SELECT policy, book,
         MIN(CASE WHEN balance >= 45 THEN t END) AS base_t,
         MIN(CASE WHEN bonus_balance >= 45 THEN t END) AS pay_t,
         MIN(CASE WHEN balance >= 44 THEN t END) AS cut_t
  FROM book_steps
  GROUP BY policy, book
)
SELECT policy, COUNT(*) AS books,
       SUM(pay_t < base_t) AS raise_earlier,
       SUM(cut_t < base_t) AS lower_earlier
FROM hit
WHERE base_t IS NOT NULL
GROUP BY policy
ORDER BY policy;`
  }
};
export const POSITION = {level:'关卡',policy:'脚本',seed:'种子',a_turns:'A 回合',b_turns:'B 回合',a_reason:'A 结局',b_reason:'B 结局',a_win:'A 胜',b_win:'B 胜',transition:'胜负变化',lift:'净胜',pairs:'配对',gained:'转胜',lost:'转败',delta_pp:'变化 / 百分点',a_wins:'A 胜场',b_wins:'B 胜场',net:'净增胜场',blocks:'种子组',awarded:'原始发放',extra_paid:'增发',extra_kept:'增收',books:'账本',raise_earlier:'涨奖励提前',lower_earlier:'降门槛提前',book:'账本编号',t:'第几局',chest:'宝箱',won:'B 胜',raw:'原分',alt:'新分',balance:'累计入账',bonus_balance:'涨价后入账'};
// Named columns make all stored examples portable to the SQLite shell.
export const SCHEMA = `
CREATE TABLE pairs (
  level INTEGER, policy INTEGER, seed INTEGER,
  a_win INTEGER, b_win INTEGER, a_reason INTEGER, b_reason INTEGER,
  a_turns INTEGER, b_turns INTEGER, raw INTEGER, chest INTEGER,
  PRIMARY KEY (level, policy, seed)
) WITHOUT ROWID;
CREATE VIEW outcomes AS
SELECT level, policy, seed, a_win, b_win, a_reason, b_reason, a_turns, b_turns,
       CASE WHEN b_win > a_win THEN 'gain' WHEN b_win < a_win THEN 'loss'
            WHEN b_win = 1 THEN 'both' ELSE 'neither' END AS transition,
       b_win - a_win AS lift
FROM pairs;
CREATE VIEW attempt AS
SELECT level, policy, seed, policy * 128 + (seed - ${START}) / 4 AS book,
       (level - 1)*4 + (seed - ${START}) % 4 + 1 AS t,
       b_win AS won, chest, raw, raw + b_win * chest AS alt
FROM pairs;
CREATE VIEW book_steps AS
WITH best AS (
  SELECT *, MAX(raw) OVER w AS a, MAX(alt) OVER w AS b
  FROM attempt WINDOW w AS (PARTITION BY book,level ORDER BY t ROWS UNBOUNDED PRECEDING)
), gains AS (
  SELECT *, a - LAG(a,1,0) OVER w AS da, b - LAG(b,1,0) OVER w AS db
  FROM best WINDOW w AS (PARTITION BY book,level ORDER BY t)
)
SELECT level, policy, seed, book, t, SUM(da) OVER w AS balance, SUM(db) OVER w AS bonus_balance
FROM gains WINDOW w AS (PARTITION BY book ORDER BY t ROWS UNBOUNDED PRECEDING);
`;
export function valueRow([level,policy,seed,a,b]) {
  return [level,policy,seed,+(a[0]===1),+(b[0]===1),a[0],b[0],a[1],b[1],b[14],b[15]];
}
export const subset = rows => rows.filter(x => x[2] >= START && x[2] < START + WINDOW);
export function checkRows(rows) {
  if (!Array.isArray(rows) || rows.length !== 12*3*512) throw new Error('需要完整的 18,432 组配对记录。');
  const unique = new Set();
  for (const [level,policy,seed,a,b] of rows) {
    if (![level,policy,seed].every(Number.isSafeInteger) ||
        level<1 || level>12 || policy<0 || policy>2 || seed<START || seed>=START+512 ||
        ![a,b].every(v=>Array.isArray(v) && v.length===16 && v.every(Number.isSafeInteger) &&
          [-1,0,1].includes(v[0]) && v[1]>0 && v[14]>=0 && [0,1].includes(v[15]))) {
      throw new Error('记录字段超出范围。请重新加载原始数据。');
    }
    unique.add(`${level}/${policy}/${seed}`);
  }
  if(unique.size!==rows.length)throw new Error('配对键重复，请检查数据。');
  return rows;
}

/** A grouped reference computed from the raw tuples, independently of SQLite. */
function buckets(rows,key) {
  const out = new Map();
  for (const row of rows) {
    const id=key(row);
    if(!out.has(id))out.set(id,[]);
    out.get(id).push(row);
  }
  return Array.from(out);
}
const sum=(rows,f)=>rows.reduce((s,r)=>s+Number(f(r)),0);
const A = x=>x[3][0]===1, B = x=>x[4][0]===1;
const lose = x=>A(x)&&!B(x), diff=x=>+B(x)-A(x);
const original=x=>x[4][14], raised=x=>original(x)+(B(x)?x[4][15]:0);
const book=x=>x[1]+'-'+Math.floor((x[2]-START)/4);
export function reference(rows,id) {
  if(id==='levels'||id==='policies')return buckets(rows,x=>x[id==='levels'?0:1]).map(([k,rs])=>{
    const delta=Math.sign(sum(rs,diff))*Math.round(Math.abs(sum(rs,diff))*10000/rs.length)/100;
    return id==='levels'?[k,rs.length,sum(rs,x=>diff(x)===1),sum(rs,lose),delta]:
      [k,rs.length,sum(rs,A),sum(rs,B),sum(rs,lose),delta];
  });
  if(id==='losses')return rows.filter(lose).map(([l,p,s,a,b])=>[l,p,s,a[1],b[1],b[0]]);
  if(id==='seeds'){
    const perSeed=buckets(rows,x=>x[2]).map(([,rs])=>sum(rs,diff));
    return buckets(perSeed,x=>x).map(([n,rs])=>[n,rs.length]);
  }
  if(id==='payout')return buckets(rows,r=>r[0]).map(([level,rs])=>{
    const books=buckets(rs,book);
    const kept=sum(books,([,xs])=>Math.max(...xs.map(raised))-Math.max(...xs.map(original)));
    return [level,sum(rs,original),sum(rs,raised)-sum(rs,original),kept];
  });
  if(id==='unlock')return buckets(rows,r=>r[1]).map(([policy,rs])=>{
    const books=buckets(rs,book);
    let n=0,pay=0,cut=0;
    for(const [,xs] of books){
      const best=new Map(),alt=new Map();
      let first=Infinity,early=Infinity,low=Infinity;
      xs.sort((x,y)=>x[0]-y[0]||x[2]-y[2]);
      for(let i=0;i<xs.length;i++){
        const x=xs[i],level=x[0];
        best.set(level,Math.max(original(x),best.get(level)||0));
        alt.set(level,Math.max(raised(x),alt.get(level)||0));
        const balance=Array.from(best.values()).reduce((x,y)=>x+y,0);
        if(balance>=45)first=Math.min(first,i+1);
        if(balance>=44)low=Math.min(low,i+1);
        if(Array.from(alt.values()).reduce((x,y)=>x+y,0)>=45)early=Math.min(early,i+1);
      }
      if(Number.isFinite(first)){n++;pay+=+(early<first);cut+=+(low<first);}
    }
    return [policy,n,pay,cut];
  }).filter(x=>x[1]>0);
  throw new RangeError('未知练习。');
}

/** Match on named projected columns, independent of row or column order.
 * Preserve bag semantics. Duplicate rows and numeric strings cannot pass. */
export function compare(id,{columns,values,truncated},expected) {
  const fields=TASKS[id].fields.split(' ');
  const names=columns.map(x=>x.toLowerCase());
  const missing=fields.filter(x=>!names.includes(x));
  if (missing.length) return '还缺 '+missing.join('、')+' 列，别名请与题目一致。';
  if (new Set(names).size!==columns.length) return '有重名的列，请设置不同别名。';
  if (truncated||values.length!==expected.length)return `预期 ${expected.length} 行，返回 ${values.length}${truncated?' 行以上':' 行'}。检查分组或过滤条件。`;
  const idx=fields.map(k=>names.indexOf(k));
  const actual=values.map(r=>idx.map(i=>r[i]));
  const sorted=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];return 0;};
  if(actual.some(r=>r.some(x=>!Number.isFinite(x))))return '核对列中有空值或非数字，请保留原始数值。';
  const right=expected.slice().sort(sorted);
  actual.sort(sorted);
  for(let i=0;i<actual.length;i++)for(let j=0;j<fields.length;j++){
    if(Math.abs(actual[i][j]-right[i][j])>(fields[j]==='delta_pp'?0.00500001:0))
      return `按键排序后第 ${i+1} 行的 ${fields[j]} 应为 ${right[i][j]}，实际为 ${actual[i][j]}。`;
  }
  return '';
}
