"""LF-F1. Cross-check the JavaScript planner with count vectors and Dijkstra.
Run python studies/fog_audit.py. Standard library only.
"""
import json
from pathlib import Path
from collections import defaultdict, Counter
from heapq import heappop, heappush
from math import inf
from fair_audit import CARGO,step,END,ORDERS
from dispatch import schedules

DATA=Path(__file__).resolve().parents[1]/'docs'/'data'
AFTER=(1,0,0,(0,)*8)
NAMES=['front','second','ask','chart']

def reverse_chart(deck):
    discovered={AFTER}
    back=defaultdict(list)
    todo=[AFTER]
    for p in todo:
        for q,c in step(p,deck,7,True):
            if q not in discovered:
                todo.append(q)
                discovered.add(q)
            back[q].append((p,c))
    dist={END:0}
    heap=[(0,END)]
    while heap:
        v,q=heappop(heap)
        if v!=dist[q]:
            continue
        for p,c in back[q]:
            if v+c<dist.get(p,inf):
                dist[p]=v+c
                heappush(heap,(v+c,p))
    return dist

def move_key(p,q):
    if q[0]!=p[0]:
        return 0,0
    if q[1]!=p[1] or q[2]!=p[2]:
        return 0,20+int(q[2]!=p[2])
    if sum(q[3])>sum(p[3]):
        return 0,31+next(i for i,(a,b) in enumerate(zip(p[3],q[3])) if a>b)
    merged=next(i+1 for i,(a,b) in enumerate(zip(p[3],q[3])) if a==b+2)
    warn=not q[3][merged-1] and any(str(merged) in o for o in ORDERS[p[0]:])
    return int(warn),10+merged

def pick(p,belief):
    # The first remaining candidate suffices to generate all legal edges.
    # Every remaining candidate has the same front shipment at either pier.
    top=None
    for q,c in step(p,next(iter(belief)),7,True):
        diff=[c+t.get(q,inf)-t[p] for t in belief.values()]
        if max(diff)==inf:
            continue
        assert min(diff)>=0
        rank=(sum(diff),max(diff),*move_key(p,q))
        if top is None or rank<top[0]:
            top=rank,q,c
    return top

def rollout(actual,maps,policy):
    p=AFTER
    count=spent=asks=clicks=focus=shown=flags=0
    seen=set()
    belief=maps
    known=(0,0)
    while p!=END:
        assert p not in seen and count<120
        seen.add(p)
        d=[1,2,1,4][policy]
        initial=True
        while True:
            horizon=tuple(min(4,max(n+d,m)) for n,m in zip(p[1:3],known))
            left,right=horizon
            retained={k:v for k,v in belief.items()
                      if k[:left]==actual[:left] and k[4:4+right]==actual[4:4+right]}
            if not initial:
                shown+=sum(horizon)-sum(known)
            known=horizon
            belief=retained
            best=pick(p,belief)
            uncertain=not best or best[0][0]!=0
            if initial:
                flags+=int(uncertain)
            if not uncertain or policy!=2:
                break
            assert d<4
            asks+=1
            clicks+=int(initial)
            initial=False
            d+=1
        (loss,worst,warn,k),p,c=best
        spent+=c
        count+=1
        focus+=warn
    return spent-maps[actual][AFTER],clicks,asks,shown,count,flags

def check():
    src=json.loads((DATA/'fog.json').read_text(encoding='utf8'))
    all_rows=src['list']
    base=admitted=quarantine=0
    totals=[Counter() for _ in NAMES]
    hist=[Counter() for _ in NAMES]
    for idx,seed in enumerate(CARGO):
        batches=defaultdict(list)
        for code in schedules(seed):
            batches[code[0],code[4]].append(code)
        rows=[]
        for cohort in batches.values():
            maps={}
            for code in cohort:
                dist=reverse_chart(code)
                if AFTER in dist:
                    maps[code]=dist
                else:
                    quarantine+=1
            for code,dist in maps.items():
                admitted+=1
                base+=dist[AFTER]
                pair=[c+dist[q] for q,c in step(AFTER,code,7,True)]
                assert len(pair)==2 and min(pair)==dist[AFTER]
                row=[code,*pair]
                for i,name in enumerate(NAMES):
                    loss,prompts,asks,shown,count,flags=rollout(code,maps,i)
                    totals[i].update(dict(extra=loss,asks=asks,opened=shown,asked=prompts,
                                           unique=int(prompts>0),turns=count,flags=flags))
                    hist[i][str(loss)]+=1
                    if i!=3:
                        row.append(loss)
                    if i==2:
                        row.extend([prompts,asks,shown])
                    if i in (2,3):
                        assert loss==0
                rows.append(row)
        assert sorted(rows)==all_rows[idx],idx
        print('Verified shift',idx+1,len(rows),flush=True)
    assert (admitted,quarantine,base)==(3258,54,src['base'])
    for i,r in enumerate(src['totals']):
        assert r['losses']==dict(hist[i]) and r['states']=={'won':admitted}
        assert all(r[k]==v for k,v in totals[i].items())
    for entry in src['table']:
        vis=entry['k']
        classes=defaultdict(list)
        for i,rows in enumerate(all_rows):
            for s,w,e,*_ in rows:
                classes[i,s[:vis],s[4:4+vis]].append(w-e)
        conflicts=[v for v in classes.values() if min(v)<0<max(v)]
        bound=sum((sum(map(abs,v))-abs(sum(v)))//2 for v in classes.values())
        assert entry==dict(k=vis,classes=len(classes),conflicts=len(conflicts),
                           uncertain=sum(map(len,conflicts)),bound=bound,
                           ties=sum(len(v) for v in classes.values() if not any(v)),total=admitted)
    print('LF-F1 verified. Schedules',admitted,'excluded',quarantine,'runs',admitted*len(NAMES))

if __name__=='__main__':
    check()
