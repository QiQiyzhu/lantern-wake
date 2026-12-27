"""Recount callback timestamps and pixel summaries using only the Python standard library."""
import json,math,statistics,sys
from pathlib import Path
from collections import Counter

home=Path(__file__).resolve().parent
def load(p):
    return json.loads(Path(p).read_text('utf-8-sig'))

def quantile(values,q):
    return sorted(values)[math.ceil(len(values)*q)-1]

def verify(source):
    x=load(source)
    pairs={}
    print(x['name'],x['browser'])
    for g in x['summaries']:
        label=g['label']
        observations=[r for r in x['data'] if r['layout']==label]
        gaps=[]
        for row in observations:
            v=row['callbacks']
            assert row['visible'] and len(v)>=2 and row['finish']>=v[-1]
            jumps=[round(b-a,3) for a,b in zip(v,v[1:])]
            assert min(jumps)>0
            gaps.extend(jumps)
            ident=row['round'],row['level'],row['turn'],row['button']
            assert label not in pairs.setdefault(ident,{})
            pairs[ident][label]=statistics.median(jumps)
        a=g['interval']
        assert len(observations)==g['n'] and len(gaps)==a['n']
        assert a['over34']==sum(t>34 for t in gaps)
        assert a['over50']==sum(t>50 for t in gaps)
        assert a['max']==max(gaps)
        assert all(quantile(gaps,i/100)==a['p'+str(i)] for i in (50,95,99))
        assert quantile([r['callbacks'][0] for r in observations],.95)==g['first']['p95']
        print(' ',label,'clicks',len(observations),'intervals',len(gaps),'p50/p95',a['p50'],a['p95'],'over 34 ms',a['over34'])
    if x['name'].startswith('LW-UI3'):
        assert len(pairs)==32 and {k[1] for k in pairs}=={2,3,4,7,8,9,10,11}
        assert all(Counter(k[0] for k in pairs)[i]==16 for i in (1,2))
        diff=[p['after']-p['before'] for p in pairs.values()]
        print('  shorter within-action median',sum(n<0 for n in diff),'of',len(diff),'median change',round(statistics.median(diff),3),'ms')

def pixels(name):
    rows=load(home/('motion-pixels-'+name+'.json'))
    assert {r['level'] for r in rows}==set(range(1,13))
    for r in rows:
        assert sum(r['hist'])==r['pixels']
        assert max(i for i,v in enumerate(r['hist']) if v)==r['max']
    print(name,sum(r['pixels'] for r in rows),'pixels, largest channel change',max(r['max'] for r in rows))

if __name__=='__main__':
    if len(sys.argv)>1:
        for p in sys.argv[1:]:
            verify(p)
    else:
        for k in ('baseline','layers','wide','compact'):
            verify(home/('motion-'+k+'.json'))
        pixels('wide')
        pixels('compact')
