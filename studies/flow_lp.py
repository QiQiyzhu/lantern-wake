"""LF-S1 tutorial. Two LP passes for the shortest route and its tie breaker.

Uses SciPy with its bundled HiGHS solver. No model account, licence or website.
These are state potentials on a small finite graph, not a time benchmark.
"""
import numpy as np
from scipy.optimize import linprog
from scipy.sparse import coo_matrix
from fair_audit import START,END,CARGO,ORDERS,step
from hints_audit import audit,key

def graph(code):
    states=[START]
    ids={START:0}
    arcs=[]
    for u,s in enumerate(states):
        for t,cost in step(s,code,7,True):
            if t not in ids:
                ids[t]=len(states)
                states.append(t)
            pending=set(''.join(ORDERS[s[0]:]))
            alarm=any(s[3][int(j)-1]==2 and not t[3][int(j)-1] for j in pending)
            arcs.append((u,ids[t],cost,int(alarm)))
    return states,arcs

def potentials(states,arcs,weight):
    # Maximise the sum of v over all reachable states. For each arc s -> t,
    # v(s) - v(t) <= cost(s,t). Ground the terminal potential at zero.
    n,m=len(states),len(arcs)
    pairs=np.array([(a[0],a[1]) for a in arcs],dtype=int).reshape(-1)
    mat=coo_matrix((np.tile([1.,-1.],m),(np.repeat(np.arange(m),2),pairs)),shape=(m,n)).tocsr()
    bounds=[(0,0 if s==END else None) for s in states]
    rhs=np.array([a[weight] for a in arcs],dtype=float)
    r=linprog(-np.ones(n),A_ub=mat,b_ub=rhs,bounds=bounds,method='highs-ds')
    if r.status==3:
        return None
    assert r.success,r.message
    v=np.rint(r.x).astype(int)
    assert np.max(np.abs(v-r.x))<1e-7
    assert np.all(mat@v<=rhs)
    return v

def check(code):
    states,arcs=graph(code)
    dist=potentials(states,arcs,2)
    if dist is None:
        # This cannot establish whether the START can finish. A single
        # unsolvable branch is enough. Use reverse reachability for that.
        return dict(schedule=code,states=len(states),arcs=len(arcs),status='unbounded',finish=END in states)
    shortest=[e for e in arcs if dist[e[0]]==e[2]+dist[e[1]]]
    alarms=potentials(states,shortest,3)
    assert alarms is not None
    reference=audit(code)
    assert len(reference)==len(states)
    for i,s in enumerate(states):
        assert [int(dist[i]),int(alarms[i])]==reference[key(s)]
    return dict(schedule=code,states=len(states),arcs=len(arcs),status='optimal',
                kept=len(shortest),cost=int(dist[0]),alerts=int(alarms[0]))

if __name__=='__main__':
    rows=[check(s) for s in [*CARGO,'69785849','69785498']]
    for row in rows:print(row)
    assert sum(x['states'] for x in rows if x['status']=='optimal')==3454
    assert rows[7]['status']==rows[8]['status']=='unbounded'
    assert rows[7]['finish'] and not rows[8]['finish']
    print('LF-S1: 3,454 optima agree for both objectives, 2 counterexamples are unbounded.')
