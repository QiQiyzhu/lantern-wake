"""LF-D1. Verify each warning independently by enumerating bag transitions."""
from pathlib import Path
from collections import defaultdict
from hints_audit import audit, key
from fair_audit import CARGO, ORDERS, step, START
import json
import subprocess

def census():
    rows, groups = [], defaultdict(list)
    for i, deck in enumerate(CARGO, 1):
        best = audit(deck)
        seen, queue = set(), [START]
        while queue:
            s = queue.pop()
            if s in seen:
                continue
            seen.add(s)
            stage, west, east, bag = s
            for t, cost in step(s, deck, 7, True):
                if t not in seen:
                    queue.append(t)
                if s[:3] != t[:3]:
                    continue
                for x in ''.join(ORDERS[stage:]):
                    pos = int(x) - 1
                    if bag[pos] != 2 or t[3][pos] or t[3][pos+1] != bag[pos+1] + 1:
                        continue
                    left, forced = best[key(s)][0], cost+best[key(t)][0]
                    groups[(i, stage, bag, x)].append((west, east, forced-left))
                    rows.append([i, key(s), int(x), left, forced])
    assert len(rows) == 575
    assert len(groups) == 548
    assert sum(len(v)>1 for v in groups.values()) == 23
    cost_changes = {k:v for k,v in groups.items() if len({d for _,_,d in v})>1}
    assert len(cost_changes)==3
    for (route,stage,bag,piece), options in cost_changes.items():
        assert (route, stage, piece) == (3, 1, '3')
        assert {(west,east) for west,east,_ in options} == {(1,4),(2,3)}
        assert all((west==2)==(extra==0) for west,_,extra in options)
    assert sum(len(v) for v in cost_changes.values()) == 6
    return sorted(rows)

if __name__=='__main__':
    out = subprocess.check_output(['node',str(Path(__file__).with_name('dock_pairs.js')),'--dump'])
    assert sorted(json.loads(out)) == census()
    print('LF-D1 verified: 575/575 warnings, 548 groups, 23 with multiple dock states, 3 with different penalties.')
