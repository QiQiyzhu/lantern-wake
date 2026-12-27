"""Pipe check_fork.js here, or pass its CSV file as the first argument."""
import csv,json,sqlite3,sys
from pathlib import Path
src=Path(__file__).resolve().parents[1]/'docs'/'data'/'fork.json'
data=json.loads(src.read_text(encoding='utf8'))
file=open(sys.argv[1],encoding='utf-8-sig',newline='') if len(sys.argv)>1 else sys.stdin
it=csv.reader(file)
assert next(it)[0].lstrip('\ufeff')=='sample'
con=sqlite3.connect(':memory:')
con.execute("""CREATE TABLE run(
    sample TEXT NOT NULL, chart INT CHECK(chart BETWEEN 1 AND 12),
    pilot INT CHECK(pilot BETWEEN 0 AND 2),seed INT,
    a INT,b INT,c INT, step INT,forced INT, action_a INT, action_b INT, same_route INT,
    turns_b INT, turns_c INT, hull_c INT, chest_c INT,
    PRIMARY KEY(sample,chart,pilot,seed)
)""")
con.executemany('INSERT INTO run VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',it)
assert con.execute('SELECT COUNT(*) FROM run').fetchone()[0]==36864
assert con.execute('SELECT COUNT(*) FROM run WHERE (b<>c AND NOT forced) OR (forced AND (action_a=action_b OR step=0))').fetchone()[0]==0
for group in ('audit','replica'):
    expected=data[group]
    q="""SELECT COUNT(*),MIN(seed),MAX(seed),SUM(a),SUM(b),SUM(c),SUM(c>b),SUM(c<b),SUM(c-b),SUM(forced)
        FROM run WHERE sample=?"""
    n,lo,hi,a,b,c,up,down,net,changed=con.execute(q,(group,)).fetchone()
    assert (lo,hi,n)==(expected['start'],expected['start']+511,18432)
    assert (a,b,c,up,down)==tuple(expected[key] for key in ('A','B','netPolicy','up','down'))
    codes={(1,1):'keptWin',(1,0):'lostWin',(0,1):'gainedWin',(0,0):'keptLoss'}
    for key,dimension in [('byLevel','chart'),('byPilot','pilot'),('bag','NULL')]:
        q=f"""SELECT {dimension} AS strata,a,b,COUNT(*),SUM(step=0),SUM(step>0 AND NOT forced),SUM(forced),
               SUM(c*forced),SUM((1-c)*forced),SUM(same_route)
        FROM run WHERE sample=? GROUP BY strata,a,b"""
        for k,l,r,*values in con.execute(q,(group,)):
            stats=expected[key] if k is None else expected[key][str(k)]
            expected_stats=stats[codes[l,r]]
            cols=['pairs','sameOrPrefix','illegal','forced','wonAfter','stillLost','identicalRouteToA']
            assert [expected_stats[v] for v in cols]==values,(group,key,k,l,r)
    assert changed==sum(s['forced'] for s in expected['bag'].values())
    print(group,n,lo,hi,a,b,c,up,down,net,changed)
con.close()
