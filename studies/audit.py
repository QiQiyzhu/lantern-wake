"""Independent SQLite rollup, data checks and a second block bootstrap implementation.
From checkout root, run python studies/audit.py. Standard Python 3.10+ only.
"""
import json, sqlite3, csv, random, math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
data=root/'docs'/'data'
read=lambda name:json.loads((data/name).read_text(encoding='utf8'))
spec=read('scorecard.json')
r=read('paired.json')
db=sqlite3.connect(':memory:')
db.row_factory=sqlite3.Row
db.execute('CREATE TABLE pairs (level INT,policy INT,seed INT,a_win INT,b_win INT,a_reason INT,b_reason INT,a_turns INT,b_turns INT,a_blob TEXT,b_blob TEXT)')
def audit(d):
    for i,k,seed,a,b in d:
        assert 1<=i<=12 and k in (0,1,2) and 20261228<=seed<20261228+512
        for row in (a,b):
            assert len(row)==16 and all(isinstance(x,int) for x in row)
            why,turns,hp,stop,lights,first,all_at,hurt,exposure,boosts,block,hit,steps,loops,earned,chest=row
            assert why in (-2,-1,0,1) and 0<turns<=24 and 0<=hp<=8
            assert (why==-1)==(hp==0)
            assert 0<=stop<37 and 0<=lights<=5 and (lights>0)==(first>0)
            assert 0<=first<=turns and 0<=hurt<=turns and 0<=all_at<=turns
            assert all_at==0 or all_at>=first
            assert turns<=steps<=4*turns and 0<=loops<=turns and 0<=boosts<=turns
            assert chest in (0,1) and (why==1)==(earned>0)
        yield (i,k,seed,int(a[0]==1),int(b[0]==1),a[0],b[0],a[1],b[1],json.dumps(a),json.dumps(b))
db.executemany('INSERT INTO pairs VALUES (?,?,?,?,?,?,?,?,?,?,?)',audit(r))
db.executescript((root/'studies'/'audit.sql').read_text(encoding='utf8'))
def rows(sql):return [dict(x) for x in db.execute(sql)]
block=rows('select * from block_effects order by seed')
levels=rows('select * from guardrails order by level')
assert len(block)==512 and len(levels)==12
assert all((x['pairs'],x['charts'],x['scripts'])==(36,12,3) for x in block)
assert not rows('select * from outside_controls')
assert len(r)==18432
for a,b in zip(levels,spec['byLevel']):
    assert a['level']==b['id'] and a['total']==b['n']==1536
    for i in ('a','b'):
        for x,y in [('wins','wins'),('timeout','timeouts'),('sunk','sinks'),('mean','meanTurns')]:
            assert abs(a[x+'_'+i]-b[i][y])<1e-8
    assert a['gained']==b['gained'] and a['lost']==b['lost']
    assert abs(a['delta_pp']-b['delta']*100)<1e-8
def total(k):return sum(row[k] for row in levels)
assert total('wins_a')==9530 and total('wins_b')==11823
assert total('lost')==87 and total('gained')==2380
assert total('wins_b')-total('wins_a')==total('gained')-total('lost')
# Independent verification uses its own pseudorandom stream, hence no claim the CI is bit-identical.
rng=random.Random(449933)
pop=[x['delta'] for x in block]
assert abs(sum(pop)/len(pop)-spec['all']['delta'])<1e-10
resamples=sorted(sum(rng.choices(pop,k=512))/512 for _ in range(10000))
def percentile(values,p):
    i=(len(values)-1)*p
    return values[math.floor(i)]*(1-i%1)+values[math.ceil(i)]*(i%1)
ci=[percentile(resamples,p) for p in (.025,.975)]
assert max(abs(x-y) for x,y in zip(ci,spec['all']['ci']))<.001
report=dict(verified=len(r),blocks=len(block),controlMismatches=0,levels=levels,
    regressions=rows('select * from regression_share'),replicates=10000,replicateSeed=449933,ci=ci)
(data/'audit.json').write_text(json.dumps(report,separators=(',',':')),encoding='utf8')
print('SQL verified',len(r),'pairs;',len(block),'complete seed blocks. Independent CI (pp):',[round(x*100,3) for x in ci])
print('Regression counts by level and script:',[(x['level'],x['policy'],x['cases']) for x in report['regressions']])
