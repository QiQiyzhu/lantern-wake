export const FPS=24, FRAMES=816, DURATION=FRAMES/FPS;
export const numbers=[-10,-6,-3,-1,0,1,3,6,10];
export function pad(x,w=2){return String(x).padStart(w,'0')}
export function clock(frame,srt=false){
  if(!Number.isInteger(frame)||frame<0||frame>FRAMES)throw RangeError('frame');
  const n=Math.round(1000*frame/FPS);
  return '00:'+pad(Math.floor(n/60000))+':'+pad(Math.floor(n/1000)%60)+(srt?',':'.')+pad(n%1000,3);
}
export function timecode(frame){return '00:'+pad(Math.floor(frame/FPS))+':'+pad(frame%FPS)}
export function here(rows,frame){return rows.findIndex(c=>frame>=c.start&&frame<c.end)}
export function signed(n){return n>0?'+'+n:String(n)}
export function issue(rows){
  if(rows.length!==10)return [0,'missing'];
  let end=0;
  for(let j=0;j<rows.length;j++){
    const c=rows[j],n=c.end-c.start;
    if(c.id!==j+1||![c.start,c.end].every(Number.isInteger)||c.start<0||c.end>FRAMES||n<FPS)return [j,'time'];
    if(c.start<end)return [j,'overlap'];
    end=c.end;
    for(const lang of ['en','zh']){
      const lines=c[lang].split('\n');
      if(lines.length>2||lines.some(l=>!l.trim()||[...l].length>(lang==='en'?42:24)||/[<>&\x00-\x1f\x7f]/.test(l)))return [j,'shape',lang];
      if([...lines.join('')].length*FPS/n>(lang==='en'?20:12))return [j,'speed',lang];
    }
  }
  return null;
}
export function subtitles(rows,lang,ext){
  if(!['vtt','srt'].includes(ext)||!['zh','en'].includes(lang)||issue(rows))throw Error('Invalid subtitle draft');
  const s=ext==='srt',lines=s?[]:['WEBVTT',''];
  for(const c of rows)lines.push(String(c.id),clock(c.start,s)+' --> '+clock(c.end,s),c[lang],'');
  return lines.join('\n')+'\n';
}
export function drawPair(variant,coin){
  if(!['sum','fixed'].includes(variant)||![0,1].includes(coin))throw Error('Unknown pair');
  return coin?[variant,'ride']:['ride',variant];
}
export function trial(pair,cue,decision,issueName,heard){
  if(![0,1].every(i=>heard[i])||!['A','B','tie','uncertain'].includes(decision)||!Number.isInteger(cue)||cue<1||cue>10||
     !['none','voice','music','pump','pace','other'].includes(issueName)||pair.length!==2||!pair.includes('ride')||!pair.some(m=>['sum','fixed'].includes(m)))throw Error('Incomplete trial');
  return {format:'LW-LISTEN-1',cue,pair:{A:pair[0],B:pair[1]},decision,
    selected:decision==='A'?pair[0]:decision==='B'?pair[1]:null,concern:issueName};
}
export function readGrid(text,scheme){
  const first=scheme==='frames'?'condition,pattern,frame,offset,whole,play,context,fallback':'condition,frame,offset,raw,corrected';
  const lines=text.trim().split(/\r?\n/),cols=first.split(','),grid=new Map(),main=scheme==='frames';
  if(!['frames','registration'].includes(scheme)||lines.shift()!==first)throw Error('Schema');
  for(const l of lines){
    const v=l.split(','),item={};
    if(v.length!==cols.length)throw Error('Shape');
    for(let i=0;i<cols.length;i++)item[cols[i]]=i<(main?2:1)?v[i]:Number(v[i]);
    const key=[item.condition,item.pattern||'series',item.frame,item.offset].join('/');
    if(grid.has(key)||!numbers.includes(item.offset)||
      !Number.isInteger(item.frame)||item.frame<(main?111:120)||item.frame>(main?404:407)||
      !cols.slice(main?4:3).every(f=>Number.isInteger(item[f])&&Math.abs(item[f])<=12))throw Error('Cell');
    grid.set(key,item);
  }
  if(grid.size!==(main?17640:12960))throw Error('Coverage');
  return grid;
}
export function segment(row){
  return [Math.max(0,(row.start-3)/FPS),Math.min(DURATION,(row.end+3)/FPS)];
}
export function comparisons(asr){
  const n=asr.models.length*asr.conditions.length;
  return asr.mixes.map(m=>{
    let total=0;
    for(const name of asr.models)for(const k of asr.conditions){
      const rows=asr.rows.filter(x=>x.mix===m&&x.condition===k&&x.model===name);
      if(rows.length!==1||rows[0].words!==asr.words||rows[0].errors!==rows[0].edits.length)throw Error('ASR grid');
      total+=rows[0].errors;
    }
    if(asr.summary[m].total!==total)throw Error('ASR totals');
    return [m,total,total/(n*asr.words)*100];
  });
}
