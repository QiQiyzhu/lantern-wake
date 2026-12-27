// Plain text only. A full branch code always identifies an actual fixture.
export const draftVersion='TL-PLAY-1';
export const presets={
  goal:{zh:'两步，点亮灯塔',en:'Deliver in two moves'},
  question:{zh:'先合哪一对？',en:'Which pair goes first?'}
};
export const defaults={
  zh:'点选或拖动两个相同物品合成',
  en:'Tap two matching items or drag them together.'
};
export function freshDraft(lang='zh',scene=0,key='goal'){
  return {version:draftVersion,lang,scene,title:presets[key][lang],hint:defaults[lang]};
}
export function validateDraft(d){
  if(!d||d.version!==draftVersion||!['zh','en'].includes(d.lang)||![0,1].includes(d.scene))return '版本、语言或到船方案无效';
  for(const [key,label,zh,en] of [['title','开场标题',12,28],['hint','操作提示',22,52]]){
    let text=d[key];
    if(typeof text!=='string'||!text.trim())return label+'不能为空';
    const limit=d.lang==='en'?en:zh;
    if(Array.from(text).length>limit)return label+'最多 '+limit+' 个字符';
    if(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069<>]/.test(text))return label+'含有无法展示的字符';
  }
  return '';
}
export function checked(incoming){
  const err=validateDraft(incoming);
  if(err)throw Error(err);
  const {version,lang,scene,title,hint}=incoming;
  return {version,lang,scene,title:title.trim(),hint:hint.trim()};
}
export const scripts=['lib/festival.js','lib/docks.js','lib/creative.js','play/game.js'];
export const sourceFiles=['play/index.html','play/stage.css',...scripts];
export const artFiles=['assets/hero.webp','assets/festival.webp'];
// The inputs are files delivered with this app. Draft text is never code.
// Wrap each module in an isolated scope, exporting only its declared names.
export function prepareBuild(files,art){
  const script=scripts.map((name,i)=>{
    const source=files[name];
    if(!source)throw Error('缺少游戏文件 '+name);
    const exports=[...source.matchAll(/^export\s+(?:function|const|let)\s+(\w+)/gm)].map(x=>x[1]);
    const body=source.replace(/^import\s*\{([^}]+)\}\s*from\s*['"]((?:\.\/|\.\.\/lib\/)[^'"]+)['"];?\s*$/gm,(_,names,path)=>{
      const idx=scripts.indexOf(path.replace(/^(?:\.\/|\.\.\/lib\/)/,'lib/'));
      if(idx<0||idx>=i)throw Error('Unresolved module');
      if(!/^[\w,\s]+$/.test(names))throw Error('Unsupported bindings');
      return 'const {'+names+'}=M'+idx+';';
    }).replace(/^export\s+(?=function|const|let)/gm,'');
    // The builder itself is not part of the playable; trim it at the marker.
    const executable=name==='lib/creative.js'?body.split('// The inputs are')[0]:body;
    if(/^\s*(import|export)\s+/m.test(executable))throw Error('Unexpected module');
    return 'const M'+i+'=(()=>{\n'+executable+'\nreturn {'+exports.filter(n=>n!=='prepareBuild'&&n!=='assemble').join(',')+'};\n})();';
  }).join('\n');
  const style=files['play/stage.css'].replace(/url\(\.\.\/(assets\/(?:hero|festival)\.webp)\)/g,(_,k)=>{
    if(!/^data:image\/webp;base64,[a-zA-Z\d+/]+=*$/.test(art[k]))throw Error('缺少图集');
    return 'url('+art[k]+')';
  });
  if(/(url\((?!data:)|@import)/i.test(style))throw Error('有外部样式依赖');
  const shell=files['play/index.html'].replace(/<link [^>]*>/g,'')
    .replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; media-src data:; connect-src \'none\'; object-src \'none\'; form-action \'none\'; base-uri \'none\'">')
    .replace('<meta name="description" content="两盏锦鲤灯，两枚海螺。合哪一对，能用两步交单？完成这笔委托，再看剩下三艘船如何改变答案。">','')
    .replace('</head>',()=>'<style>\n'+style+'\n</style></head>')
    .replace('<script type="module" src="game.js"></script>',()=>'<script id="workorder" type="application/json">%%%CONFIG%%%</script><script>(()=>{\n"use strict";\n'+script.replace(/<\/script/gi,'<\\/script')+'\n})();</script>');
  if(!shell.includes('%%%CONFIG%%%')||/<script[^>]+\bsrc=|<link\s/i.test(shell))throw Error('无法封装试玩');
  return shell;
}
export function assemble(shell,d,other=null){
  const config=checked(d);
  if(other){
    const alternate=checked(other);
    if(alternate.scene!==config.scene||alternate.lang===config.lang)throw Error('双语内容与场景不匹配');
    config.alt=alternate;
  }
  const escaped=JSON.stringify(config).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
  const input=config.lang==='en'?shell.replace('<html lang="zh-CN">','<html lang="en">').replace('守塔人的委托 · 灯潮航线','Lantern Fair · Lantern Wake'):shell;
  return input.replace('%%%CONFIG%%%',()=>escaped);
}
