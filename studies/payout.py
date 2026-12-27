"""Independent audit of fixed-path payout and unlock sensitivity, LW-P1."""
import json,sqlite3
from pathlib import Path
base=Path(__file__).resolve().parent
data=base.parent/'docs'/'data'
rows=json.loads((data/'paired.json').read_text('utf8'))
score=json.loads((data/'scorecard.json').read_text('utf8'))
pr=score['protocol']
db=sqlite3.connect(':memory:')
db.row_factory=sqlite3.Row
db.execute('''CREATE TABLE attempt(level INT,bot INT,seed INT,won INT CHECK(won IN(0,1)),
 chest INT CHECK(chest IN(0,1)),raw INT CHECK(raw>=0),PRIMARY KEY(level,bot,seed))''')
db.executemany('INSERT INTO attempt VALUES(?,?,?,?,?,?)',
  [(x,y,z,int(b[0]==1),b[15],b[14]) for x,y,z,_,b in rows])
n=pr['blocks']
assert len(rows)==pr['roles']*pr['boards']*n
assert not db.execute('SELECT * FROM attempt WHERE won=0 AND raw<>0').fetchone()
sql=(base/'payout.sql').read_text('utf8')
out={'method':'LW-P1','start':pr['offset'],'seeds':n,'results':[]}
for alt in [0,1]:
 for k in [1,2,4,8]:
  for price,threshold,target in [(6,45,45),(5,45,44),(0,45,45),(6,18,18)]:
   p=dict(alt=alt,k=k,price=price,threshold=threshold,target=target,start=pr['offset'],n=n)
   r=dict(db.execute(sql,p).fetchone())
   assert not r.pop('errors')
   assert r['raw']==score['all']['b']['pearls'] and r['books']==n*pr['roles']//k
   assert r['books']==sum(r[x] for x in ['earlier','later','same','added','lost','neither'])
   assert r['price']-r['raw']==(price-5)*db.execute('SELECT SUM(chest) FROM attempt WHERE won=1').fetchone()[0]
   if k==1:assert r['base']==r['raw'] and r['proposal']==r['price']
   if price==5:assert r['base']==r['proposal'] and r['changed']==0
   if price>=5 and target<=threshold:assert r['later']==r['lost']==0
   if price<=5 and target>=threshold:assert r['earlier']==r['added']==0
   out['results'].append(dict(k=k,cost=price,threshold=threshold,target=target,alternate=bool(alt),**r))
   if k==4:print(alt,price,threshold,target,r['base'],r['proposal'],r['earlier'],r['later'])
(data/'payout.json').write_bytes((json.dumps(out,indent=2)+'\n').encode())
db.close()
