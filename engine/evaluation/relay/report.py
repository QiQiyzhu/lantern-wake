"""Combine three separate process runs without selecting the fastest trial."""
from pathlib import Path
import json,sys,math,platform,subprocess,os
if not __debug__:raise SystemExit("Run without -O to keep the evidence checks active.")
from statistics import median
src=Path(sys.argv[1] if len(sys.argv)>1 else 'build/relay')
load=lambda f: json.loads((src/f).read_bytes())
baseline=load('1-checks.json')
for i in [2,3]: assert load(f'{i}-checks.json')==baseline
assert len(baseline['scores'])==5 and baseline['scores'][2]['changed']==0
times={}
for mode in ('core','lanes','host'):
    for size in ([19618] if mode=='host' else [19618,1]):
        key=mode+'-'+str(size)
        series=[]
        for rep in range(1,4):
            if mode=='host':
                t=load(f'{rep}-host-times.json')
            else:
                trial=next(x for x in load(f'{rep}-node-{mode}.wasm.json') if x['batch']==size)
                t=trial['times']
            assert len(t)==4 and all(len(v)==21 and all(math.isfinite(x) and 0<=x<60000 for x in v)for v in t)
            series.append([[round(x,6)for x in v] for v in t])
        times[key]=series
        f=[[x for rd in series for x in rd[a]]for a in range(4)]
        print(key,[round(median(x),3)for x in f],[round(sorted(x)[59],3)for x in f],round(median(f[0])/median(f[2]),3))
version=lambda *args:subprocess.check_output(args,text=True).strip()
arch=platform.machine()
platform_name=platform.system()+' '+('x64' if arch.lower() in ('amd64','x86_64') else arch)
blob=dict(checks=baseline,measurements=times,host=platform_name,compiler='Zig '+version(os.environ.get('ZIG','zig'),'version')+', C++17, -O3, contraction off',runtime='Node.js '+version('node','--version'),units='ms per 19618 rows',rounds=21,processes=3,warmup=2)
(src/'timings.json').write_text(json.dumps(blob,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
