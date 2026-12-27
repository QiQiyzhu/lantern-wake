// A campaign balance is the sum of per-chart records. Daily scores stay separate.
export const tails=[['gold','鎏金','Amber',18],['ice','星蓝','Starlit',45]];
export const chestCost=5;
export function credit(record,score){
  if(!Number.isSafeInteger(record)||record<0||!Number.isSafeInteger(score)||score<0)throw Error('Invalid reward');
  return Math.max(0,score-record);
}
export function balance(book){
  return Object.values(book).reduce((sum,v)=>sum+(Number.isSafeInteger(v?.earned)&&v.earned>=0?v.earned:0),0);
}
export function updateRecord(row,id,turn,stars,prize){
  const prev=row[id]||{};
  const old=Number.isSafeInteger(prev.earned)&&prev.earned>=0?prev.earned:0;
  const gain=credit(old,prize);
  row[id]={stars:Math.max(stars,prev.stars||0),best:Math.min(turn,prev.best||99),earned:old+gain};
  return {gain,best:row[id].earned};
}
