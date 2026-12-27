"""Twin Harbours: compare frames rendered by real builds, never by editing screenshots.
Python >=3.10, Pillow >=10, Godot 4.6 with a working display. No network calls.
Run: python evaluation/screen_review.py --godot godot --out screen-review.json
"""
from pathlib import Path
import argparse, json, hashlib, os, platform, shutil, subprocess, tempfile, math
from PIL import Image, ImageChops, __version__ as PIL_VERSION

BASE=Path(__file__).resolve().parents[1]
FRAMES="west pick warn ready delivered map free tip guide english".split()
PROFILES={"wide":(1440,900,False),"compact":(1008,630,True)}
# Reference and changes are rendered in the same session on the same machine.
# One code change per build. The rule engine, input routing and assertions do not change.
EDITS=[
 ("V01","第六格把锦鲤灯画成楼阁灯","icon(obj,mid+Vector2","icon(4 if idx == 5 and obj == 3 else obj,mid+Vector2"),
 ("V02","预警标题显示为第三单","item\") % n,403","item\") % (n+1),403"),
 ("V03","选中物品的高亮边框消失","var border = GOLD if lit","var border = Color(\"345967\") if lit"),
 ("V04","订单上第二件物品丢失名称","ctr(title_of(n),x-67","ctr(title_of(n) if j == 0 else \"\",x-67"),
 ("V05","已用步数显示多一步","[w.used(),w.graph.left(w.s)]","[w.used()+1,w.graph.left(w.s)]"),
 ("N01","标题上方金线延长","Vector2(99,131)","Vector2(162,131)"),
 ("N02","背景海湾向下平移五个像素","Rect2(0, -56, 1440, 811)","Rect2(0, -51, 1440, 811)"),
 ("N03","页面右下角品牌文字改为金色","Color(\"86abb1\")","GOLD"),
 ("V06","已备齐时交付按钮丢失金色可用提示","1 if deliverable else -1","0 if deliverable else -1"),
 ("V07","提示动作文字没有画出","label(status(),65,722","label(\"\" if w.tip else status(),65,722"),
 ("V08","合成预览仍显示旧材料","icon(info.item + 1,Vector2(923","icon(info.item,Vector2(923"),
 ("V09","空位数错误地包含一个占用格"," % w.s.board.count(0),1160"," % (w.s.board.count(0) + 1),1160"),
 ("V10","确认键的文字错误地写成撤销",'tr2("继续合成    Enter","Merge     Enter")','tr2("撤销合成    Enter","Undo      Enter")'),
 ("N04","订单卡分隔线换色",'Color("5c796d")','Color("b1905c")'),
 ("N05","天空的暗色蒙层变浅",'Color("0215223a")','Color("02152218")'),
 ("N06","空位装饰圆环加大","draw_arc(mid,24,0,TAU","draw_arc(mid,30,0,TAU"),
]
CALIBRATION="V01 V02 V03 V04 V05 N01 N02 N03".split()
TRIAL="V06 V07 V08 V09 V10 N04 N05 N06".split()
# The two sets of edits were specified together before the captures.
# Scope: visible gameplay cues. The brand, sky, ornament and decorative separators
# are allowed to change. This scope is not a measure of aesthetic preference.
PIXEL_LIMIT=32
FRACTIONS=[0.00005,0.0001,0.0002,0.0004,0.0008,0.0016,0.0032,0.0064,0.0128,0.0256,0.0512,0.1024,0.2048,0.4096]
def areas(name):
 # Boxes use an external 1440x900 design grid. No game coordinates are read.
 if name in ('warn','free'):
  return [
   ("预警标题",(395,220,1040,282)),("订单名称",(390,284,1050,323)),
   ("材料一",(487,330,625,455)),("材料二",(657,330,785,455)),("生成物",(854,330,998,455)),
   ("材料说明",(389,459,1051,507)),("额外步数",(395,508,1045,565)),
   ("取消按钮",(411,583,707,661)),("确认按钮",(733,583,1030,661))]
 if name=='map':return [("双港选项",(343,287,1099,385)),("航程选项",(340,462,1103,649))]
 if name=='guide':return [("操作说明",(400,235,1040,650))]
 r=[("订单编号",(1224,131,1360,178)),("委托名称",(1060,172,1367,217)),
    ("步数",(259,430,672,477)),("动作说明",(60,690,1060,735)),("空位",(1160,689,1385,735)),
    ("西港",(60,749,385,840)),("东港",(400,749,720,840)),("拆开",(739,748,967,840)),
    ("交付按钮",(980,748,1381,841)),("工具按钮",(862,421,1384,481))]
 for i in range(2):
  x=1137+i*153
  r += [(f"委托图标{i+1}",(x-54,230,x+54,328)),(f"委托物名{i+1}",(x-65,328,x+65,355)),
        (f"备齐状态{i+1}",(x-64,356,x+64,388))]
 for i in range(7):
  x=150+190*i
  r += [(f"第{i+1}格边框",(x-89,501,x+89,512)),(f"第{i+1}格图标",(x-61,518,x+61,639)),
        (f"第{i+1}格名称",(x-78,638,x+78,674))]
 return r

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def execute(cmd):
 opt={}
 if os.name=='nt':
  info=subprocess.STARTUPINFO()
  info.dwFlags |= subprocess.STARTF_USESHOWWINDOW
  info.wShowWindow=0
  opt.update(startupinfo=info,creationflags=subprocess.CREATE_NO_WINDOW)
 ret=subprocess.run([str(x) for x in cmd],timeout=120,encoding='utf8',errors='replace',stdout=subprocess.PIPE,stderr=subprocess.STDOUT,**opt)
 if ret.returncode or 'ERROR:' in ret.stdout: raise RuntimeError(ret.stdout[-1700:])
 return ret.stdout
def frames(exe,target,quality,change):
 label,old,new=change
 width,height,eng=PROFILES[quality]
 out=target/quality/label
 out.mkdir(parents=True,exist_ok=False)
 with tempfile.TemporaryDirectory(prefix="twin-still-") as tmp:
  f=Path(tmp)/"native"
  shutil.copytree(BASE/'native',f,ignore=shutil.ignore_patterns('.godot','*.uid','*.tmp','*.import'))
  s=f/'harbour.gd'
  if old:
   text=s.read_text(encoding='utf8')
   if text.count(old)!=1:raise ValueError((label,'edit site is not unique',text.count(old)))
   s.write_text(text.replace(old,new),encoding='utf8',newline='\n')
  args=[exe,'--path',f,'--audio-driver','Dummy','--rendering-driver','opengl3','--rendering-method','gl_compatibility',
        '--resolution',f'{width}x{height}','--fixed-fps','24','--disable-vsync','--quit-after','220','--','--reduced','--stills',out]
  if eng:args.append('--english')
  logs=execute(args)
  record=next((v[len("Scene result "):]for v in logs.splitlines() if v.startswith('Scene result ')),None)
  if not record:raise RuntimeError(f'{label}: missing capture receipt. '+logs[-500:])
  diag=json.loads(record)
  if diag['mode']!='stills' or diag['overflow_px']>0.1 or not diag['checks']:raise ValueError(diag)
  if sorted(t.stem for t in out.glob('*.png'))!=sorted(FRAMES):raise ValueError('Missing frame. No decision.')
  for name in FRAMES:
   with Image.open(out/(name+'.png'))as pic:
    if pic.size!=(width,height):raise ValueError((quality,pic.size,'Unexpected dimensions'))
  return {'checks':diag['checks'],'frames':diag['frames'],'build':sha(s)}
def diff(reference,trial,loc):
 with Image.open(reference)as a,Image.open(trial)as b:
  if a.size!=b.size:raise ValueError("Run both captures again at the same size")
  w,h=a.size
  d=ImageChops.difference(a.convert('RGB'),b.convert('RGB'))
  r,g,blue=d.split()
  mask=ImageChops.lighter(ImageChops.lighter(r,g),blue).point(lambda t:int(t>PIXEL_LIMIT)*255)
  rate=mask.histogram()[255]/(w*h)
  maximum,zone,box=0,'',None
  for label,coords in areas(loc):
   scope=mask.crop(tuple(round(z*(w/1440 if i%2==0 else h/900)) for i,z in enumerate(coords)))
   v=scope.histogram()[255]/(scope.width*scope.height)
   if v>maximum:maximum,zone,box=v,label,coords
  return {'frame':loc,'all':round(rate,8),'focus':round(maximum,8),'zone':zone,'box':box}
def sample(folder,group,k):
 a=folder/group/'original';b=folder/group/k
 q=[diff(a/(name+'.png'),b/(name+'.png'),name) for name in FRAMES]
 best=max(q,key=lambda x:x['focus'])
 any_best=max(q,key=lambda x:x['all'])
 return {'id':k,'all':any_best['all'],'focus':best['focus'],'peak':best['frame'] if best['focus'] else any_best['frame'],
  'zone':best['zone'],'box':best['box'],'perFrame':q}
def table(rows,field,threshold):
 tp=tn=fp=fn=0
 for v in rows:
  y=v['id'].startswith('V'); flagged=v[field]>threshold
  if y and flagged:tp+=1
  elif y:fn+=1
  elif flagged:fp+=1
  else:tn+=1
 return dict(tp=tp,tn=tn,fp=fp,fn=fn,n=len(rows))
def tune(rows,field):
 # Same penalty for false alarms and misses, prefer fewer false alarms then the highest limit.
 def penalty(t):
  c=table(rows,field,t)
  return (c['fp']+c['fn'],c['fp'],-t)
 return min(FRACTIONS,key=penalty)
def evaluate(out,folder,receipts):
 expected={p+'/'+k for p in PROFILES for k in ['original','repeat']+[v[0] for v in EDITS]}
 if set(receipts)!=expected or any(not v['checks'] for v in receipts.values()):
  raise ValueError('Incomplete run log.')
 hashes={key:{name:sha(folder/key/(name+'.png')) for name in FRAMES} for key in sorted(receipts)}
 samples={profile:[sample(folder,profile,k)for k,*_ in EDITS] for profile in PROFILES}
 repeat={profile:sample(folder,profile,'repeat')for profile in PROFILES}
 train=[row for row in samples['wide']if row['id'] in CALIBRATION]
 thresholds={key:tune(train,key) for key in ('all','focus')}
 methods={'any':('all',0),'full':('all',thresholds['all']),'zones':('focus',thresholds['focus'])}
 splits={'calibration':train,'wide':[r for r in samples['wide'] if r['id']in TRIAL],
  'compact':[r for r in samples['compact'] if r['id']in TRIAL],
  'repeat':[r for r in samples['compact'] if r['id']in CALIBRATION]}
 summary={k:{method:table(rows,fs,limit)for method,(fs,limit)in methods.items()}for k,rows in splits.items()}
 for key,groups in summary.items():print(key,groups,flush=True)
 print('limits',thresholds)
 for p,rr in samples.items():
  print(p,[(r['id'],round(100*r['focus'],3),r['zone'],r['peak'])for r in rr],flush=True)
 proof=dict(schema="TwinHarbours-Screen-1",initial=CALIBRATION,trial=TRIAL,logicalSize=[1440,900],
  pixel=PIXEL_LIMIT,grid=FRACTIONS,limits=thresholds,profiles=PROFILES,shots=FRAMES,runs=receipts,pngSHA256=hashes,framesPerRun=len(FRAMES),
  samples=samples,repeat=repeat,summary=summary,labels={tag:label for tag,label,_,_ in EDITS},
  camera={'backend':'OpenGL 3.3 compatibility','motion':False,'timeStep':'1/24 s','language':'wide zh, compact en. Last capture switches language.'},
  renderer='Godot 4.6',library=PIL_VERSION,system=platform.system())
 out.write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def main():
 cli=argparse.ArgumentParser()
 cli.add_argument('--godot',default=os.environ.get('GODOT','godot'))
 cli.add_argument('--captures',type=Path,help="Optional new empty directory to keep the raw captures")
 cli.add_argument('--out',type=Path,default=Path('screen-review.json'))
 cli.add_argument('--score',action='store_true',help='Skip capture. Score the existing --captures directory.')
 args=cli.parse_args()
 if args.score:
  if not args.captures:cli.error('--score needs --captures')
  evaluate(args.out,args.captures,json.loads((args.captures/'runs.json').read_text(encoding='utf8')))
  return
 version=execute([args.godot,'--version']).strip().splitlines()[-1]
 if not version.startswith('4.6.'):raise RuntimeError("Use Godot 4.6")
 with tempfile.TemporaryDirectory(prefix='twin-frames-')as tmp:
  out=(args.captures or Path(tmp)).resolve()
  out.mkdir(parents=True,exist_ok=True)
  if any(out.iterdir()):raise RuntimeError('Supply a fresh empty folder for --captures')
  receipts={}
  for profile in PROFILES:
   for spec in [('original',None,None),('repeat',None,None)]+[(k,old,new)for k,_,old,new in EDITS]:
    receipts[profile+'/'+spec[0]]=frames(args.godot,out,profile,spec)
    print(profile,spec[0],receipts[profile+'/'+spec[0]]['checks'],'checks',flush=True)
  (out/'runs.json').write_text(json.dumps(receipts,indent=2),encoding='utf8')
  evaluate(args.out,out,receipts)
if __name__=='__main__':main()
