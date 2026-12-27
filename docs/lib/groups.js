import {independent,planSample} from './stats.js';
import {int} from './sea.js';
export const names=['cohort','arm','assigned','activated','returned'];
export const template=[
  ['2026-05-01','A',621,377,163],['2026-05-01','B',630,413,190],
  ['2026-05-02','A',714,425,192],['2026-05-02','B',696,424,188],
  ['2026-05-03','A',586,346,159],['2026-05-03','B',602,381,193],
  ['2026-05-04','A',714,444,197],['2026-05-04','B',679,448,204],
  ['2026-05-05','A',685,411,183],['2026-05-05','B',688,437,193],
  ['2026-05-06','A',749,466,224],['2026-05-06','B',757,490,212],
  ['2026-05-07','A',741,437,198],['2026-05-07','B',766,484,207]
];
export function validateRow(row){
  if(!Array.isArray(row)||row.length!==5)throw Error('需要 5 列');
  const [day,k,n,yes,vis]=row;
  if(day!=='summary'&&(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))throw Error('日期必须是有效的 YYYY-MM-DD');
  if(!['A','B'].includes(k))throw Error('分组应为 A 或 B');
  int(n,1,1e8,'分流人数');
  int(yes,0,n,'激活人数应在');
  int(vis,0,yes,'回访人数应在');
  return [...row];
}
const cells=s=>s.split(',').map(v=>v.trim().replace(/^"([^"]*)"$/,'$1').trim());
export function readCohorts(text){
  if(typeof text!=='string'||text.length>500000)throw Error('请选择小于 500 KB 的 CSV');
  const lines=text.replace(/^\ufeff/,'').trim().split(/\r\n|\r|\n/);
  if(lines.length<3||lines.length>2001)throw Error('请提供表头和 2 至 2,000 条记录');
  if(cells(lines[0]).join()!==names.join())throw Error('表头应为 '+names.join(','));
  const all=[],seen=new Set(),days=new Set();
  for(let i=1;i<lines.length;i++){
    if(!lines[i].trim())continue;
    const [day,ar,...vals]=cells(lines[i]),id=day+'_'+ar;
    try{
      if(vals.length!==3||vals.some(v=>!/^(0|[1-9]\d*)$/.test(v)))throw Error('需要 3 个十进制非负整数');
      if(day==='summary')throw Error('请提供分流日期');
      if(seen.has(id))throw Error('日期和分组重复');
      all.push(validateRow([day,ar,...vals.map(Number)]));seen.add(id);days.add(day);
    }catch(err){throw Error('第 '+(i+1)+' 行，'+err.message)}
  }
  if(!all.length)throw Error('文件中没有数据');
  for(const day of days)for(const k of ['A','B'])if(!seen.has(day+'_'+k))throw Error(day+' 缺少 '+k+' 组');
  return all.sort((x,y)=>x[0].localeCompare(y[0])||x[1].localeCompare(y[1]));
}
export function evaluate(rows,metric,allocation=.5){
  if(!['activated','returned'].includes(metric))throw Error('未知指标');
  if(!Number.isFinite(allocation)||allocation<.05||allocation>.95)throw Error('A 组预期分配需在 5% 到 95% 之间');
  const sums=['A','B'].map(arm=>{
    const records=rows.filter(x=>x[1]===arm);
    const sum=i=>records.reduce((n,v)=>n+v[i],0);
    const n=sum(2),act=sum(3),again=sum(4);
    if(!n)throw Error('两组都需要分流样本。');
    return {arm,n,act,again,x:metric==='activated'?act:again,rate:(metric==='activated'?act:again)/n};
  });
  const [a,b]=sums;
  const test=independent(a.x,a.n,b.x,b.n,allocation);
  const ratioSmall=(a.n+b.n)*Math.min(allocation,1-allocation)<5;
  const gate=ratioSmall?'allocation':test.srm<.001?'srm':test.small?'small':test.p<.05?(test.delta>0?'higher':'lower'):'uncertain';
  return {metric,a,b,test,gate,days:rows.length/2,allocation};
}
