import test from 'node:test';
import assert from 'node:assert/strict';
import {freshDraft,checked,assemble,prepareBuild,sourceFiles,presets} from '../docs/lib/creative.js';

test('TL-PLAY-1 creator presets validate in both locales and both scenarios',()=>{
  for(const lang of ['en','zh'])for(const scene of [0,1])for(const k of Object.keys(presets)){
    const d=freshDraft(lang,scene,k);
    assert.deepEqual(d,checked(d));
    assert.equal(checked({...d,unknown:{extra:8}}).unknown,undefined);
  }
});
test('TL-PLAY-1 drafts reject invalid states, overlong labels and unsupported inputs',()=>{
  const start=freshDraft();
  for(const patch of [{scene:3},{scene:'0'},{title:''},{hint:' '},{lang:'fr'},{title:'海'.repeat(13)},{hint:'a'.repeat(23)},{title:'\n'},{title:'问\u202e题'},{hint:'<p>文字</p>'},{hint:null},{hint:3}]){
    assert.throws(()=>checked({...start,...patch}));
  }
});
test('TL-PLAY-1 message data is serialized as text, even when it contains replacement patterns',()=>{
  const a=freshDraft(),b=freshDraft('en');
  a.title='$&$$ 短句';
  const out=assemble('%%%CONFIG%%%',a,b);
  assert.deepEqual(JSON.parse(out),{...a,alt:b});assert.ok(!out.includes('&'));
  assert.throws(()=>assemble('%%%CONFIG%%%',a,a));
  assert.throws(()=>assemble('%%%CONFIG%%%',a,{...b,scene:1}));
});
test('TL-PLAY-1 build stops on absent sources and external CSS dependencies',()=>{
  assert.throws(()=>prepareBuild({},{}));
  const t=Object.fromEntries(sourceFiles.map(n=>[n,'// Fixture']));
  t['play/index.html']='<html><head></head><body><script type="module" src="game.js"></script></body></html>';
  t['play/stage.css']='body{background:url(remote.webp)}';
  assert.throws(()=>prepareBuild(t,{}));
});
