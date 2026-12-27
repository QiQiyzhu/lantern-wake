"""LF-H1. Independent Dijkstra using (cost, alerts) pairs, Python 3.11 and Node 24."""
from pathlib import Path
import subprocess,json
from fair_audit import heappop,heappush,step,START,END,CARGO,ORDERS,defaultdict

def key(s):
    pending,a,b,inventory = s
    items=''.join(str(i+1)*n for i,n in enumerate(inventory))
    return f'{pending}:{a}{b}:{items}'

def audit(deck):
    rev=defaultdict(list)
    expanded=set()
    queue=[START]
    while queue:
        s=queue.pop()
        if s in expanded:
            continue
        expanded.add(s)
        for t,c in step(s,deck,7,True):
            alert=0
            # No item can drop by 2 unless a pair was merged.
            for item in set(''.join(ORDERS[s[0]:])):
                ix=int(item)-1
                if s[3][ix]==2 and not t[3][ix]:
                    alert=1
            rev[t].append((s,c,alert))
            if t not in expanded:
                queue.append(t)
    best={END:(0,0)}
    heap=[((0,0),END)]
    while heap:
        pair,t=heappop(heap)
        if pair!=best[t]:
            continue
        for s,c,h in rev[t]:
            q=(pair[0]+c,pair[1]+h)
            if q<best.get(s,(10**9,0)):
                best[s]=q
                heappush(heap,(q,s))
    assert set(best)==expanded
    return {key(k):list(v) for k,v in best.items()}

if __name__=='__main__':
    p=Path(__file__).resolve().with_name('hints.js')
    browser=json.loads(subprocess.check_output(['node',str(p),'--dump']))
    n=0
    assert len(browser)==len(CARGO)
    for i,code in enumerate(CARGO):
        d=audit(code)
        assert browser[i]==d
        n+=len(d)
    assert n==3454
    print('LF-H1 / 3,454 of 3,454 state keys agree on both cost and fewest alerts.')
