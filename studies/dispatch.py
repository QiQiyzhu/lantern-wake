"""LF-S1. Hold the inventory of each dock constant and reorder its four shipments.

A route is indexed by shift and the two four-digit pack strings. Each unique
permutation within a dock counts once. No behavioural probabilities are assigned.
"""
import json,sys
from collections import Counter
from itertools import permutations
from pathlib import Path
from fair_audit import CARGO,audit

HERE=Path(__file__).resolve().parent
DATA=HERE.parent/'docs'/'data'/'shipments.json'

def schedules(s):
    def options(x):
        return sorted(set(''.join(v) for v in permutations(x)))
    for west in options(s[:4]):
        for east in options(s[4:]):
            yield west+east

def run():
    groups=[]
    for shift,raw in enumerate(CARGO,1):
        rows=[]
        for seq in schedules(raw):
            r=audit(seq,7,True)
            n,c,dead,cost=[r[x] for x in ('states','edges','stuck','optimum')]
            assert (cost is None)==(dead==n)
            rows.append([seq,n,c,dead,cost])
        groups.append(rows)
        print(shift,len(rows),'orders,',sum(r[3]>0 for r in rows),'with at least one unreachable finish')
    return groups

def check(groups):
    assert len(groups)==7
    allrows=[x for g in groups for x in g]
    for seq,g in zip(CARGO,groups):
        assert list(schedules(seq))==[x[0] for x in g]
        assert next(x for x in g if x[0]==seq)[3]==0
    counts=Counter('none' if z[4] is None else 'some' if z[3] else 'all' for z in allrows)
    totals=tuple(sum(x[k] for x in allrows) for k in (1,2,3))
    assert len(allrows)==3312 and counts=={'none':54,'some':324,'all':2934}
    assert totals==(1628932,6004082,41256)
    print('LF-S1',counts,'states/edges/nonfinishable',totals)
    return counts

if __name__=='__main__':
    groups=run()
    check(groups)
    if '--write' in sys.argv:
        DATA.write_bytes((json.dumps(groups,separators=(',',':'))+'\n').encode('utf-8'))
    assert json.loads(DATA.read_text('utf-8'))==groups
    print('All 3,312 schedules match the reference.')
