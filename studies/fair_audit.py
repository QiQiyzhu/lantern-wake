"""Independent Python check of all LF-1 configurations. Standard library only."""
from collections import defaultdict, deque
from heapq import heappop, heappush
from pathlib import Path
import json

# Different representation from the app. Counts indexed by chain + item tier.
# Cell positions may be ignored because moving to an empty cell is always free.
PAIRS = ['12','56','16','52','11','22','55','66','15','26']
ORDERS = ['26','37','48']
CARGO = ['24056731','70463521','69875849','13023201','64557467','57644756','28991830']
START = (0,0,0,(2,0,0,0,2,0,0,0))
END = (3,4,4,(0,)*8)

def step(row, deck, cap, split):
    stage,west,east,b = row
    size=sum(b)
    if stage==3:
        assert row==END
        return
    # Send exact quantities instead of consuming the first matching slot.
    ids=[int(x)-1 for x in ORDERS[stage]]
    if all(b[k] for k in ids):
        a=list(b)
        for k in ids:
            a[k]-=1
        yield (stage+1,west,east,tuple(a)), 1
    if stage and size<=cap-2:
        for lane,idx in enumerate([west,east]):
            if idx==4:
                continue
            pair=[int(x)-1 for x in PAIRS[int(deck[4*lane+idx])]]
            a=list(b)
            cost=int(not any(b[k] for k in pair))
            for k in pair:
                a[k]+=1
            yield (stage,west+int(lane==0),east+lane,tuple(a)), cost
    for j in [0,1,2,4,5,6]:
        if b[j]>=2:
            a=list(b);a[j]-=2;a[j+1]+=1
            yield (stage,west,east,tuple(a)),1
        if split and b[j+1] and size<cap:
            a=list(b);a[j+1]-=1;a[j]+=2
            yield (stage,west,east,tuple(a)),1

def audit(deck,cap,split):
    # Enumerate reachable bags once with a heap-based forward Dijkstra pass.
    best={START:0}
    reverse=defaultdict(set)
    heap=[(0,START)]
    edges=0
    while heap:
        n,row=heappop(heap)
        if best[row]!=n:
            continue
        for q,c in step(row,deck,cap,split):
            reverse[q].add(row)
            edges+=1
            if n+c<best.get(q,10**9):
                best[q]=n+c
                heappush(heap,(n+c,q))
    # The size of the complement of the reverse closure is an independent
    # measure of non-completable states. The catchment is NOT a player share.
    seen=set()
    queue=deque([END])
    while queue:
        q=queue.popleft()
        if q in seen:
            continue
        seen.add(q)
        queue.extend(reverse[q]-seen)
    return dict(states=len(best),edges=edges,stuck=len(set(best)-seen),optimum=best.get(END))

if __name__=='__main__':
    source=Path(__file__).resolve().parent/'..'/'docs'/'data'/'fair.json'
    data=json.loads(source.read_text(encoding='utf8'))
    assert len(data['rows'])==56
    visited=set()
    for row in data['rows']:
        deck=CARGO[row['route']-1]
        assert deck==row['code']
        visited.add((deck,row['capacity'],row['split']))
        reference=audit(deck,row['capacity'],row['split'])
        for k,v in reference.items():
            assert v==row[k],(row,k,v)
    assert len(visited)==56
    print('LF-1 / 56 configurations match. States, edges, reverse closure and initial least cost verified.')
