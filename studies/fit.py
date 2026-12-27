"""Step-three, scripted-run failure model. Only for a diagnostic replay queue.
In the same directory as package.json, run
    node studies/features.js | python studies/fit.py
Recommended reproducibility environment: scikit-learn==1.8.0 and numpy 2.x.
"""
import json,sys
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score,average_precision_score,brier_score_loss,log_loss
from sklearn.preprocessing import StandardScaler

out=Path(__file__).resolve().parents[1]/'docs'/'data'
a=np.loadtxt(sys.stdin,skiprows=1,delimiter=',')
split,seed,levels,scripts,y=a[:,:5].astype(int).T
assert np.unique(a[:,1:4],axis=0).shape[0]==len(y)
tr=split==0
te=split==1
assert not (set(seed[tr]) & set(seed[te]))
assert all(np.isfinite(a).flat)
assert (seed[te].min(),seed[te].max())==(910100,910611)
# chart intercepts absorb pure difficulty; also center dynamic values within a map.
# 'remaining' is a constant for a map at t=3. 'lower' is collinear with 'slack'.
col=[0,1,2,3,6,7,8,9,10,11]
X=a[:,5:][:,col]
cent=np.stack([X[tr&(levels==l)].mean(0) for l in range(1,13)])
xc=X-cent[levels-1]
norm=StandardScaler(with_mean=False).fit(xc[tr])
xx=norm.transform(xc)
design=np.column_stack([xx,np.eye(12)[levels-1]])
clf=LogisticRegression(C=1.0,max_iter=1200,tol=1e-10,solver='lbfgs').fit(design[tr],y[tr])
P=clf.predict_proba(design)[:,1]
base=np.array([y[tr&(levels==l)].mean() for l in range(1,13)])[levels-1]
def rounded(n):
    return round(float(n),8)
def report(rows,p):
    real,est=y[rows],p[rows]
    bins=[]
    for j in range(10):
        k=(est>=j/10)&(est<(j+1)/10 if j<9 else est<=1)
        bins.append([int(k.sum()),rounded(est[k].mean()) if k.any() else None,rounded(real[k].mean()) if k.any() else None])
    count=len(real)
    # Include all ties at the decile boundary, avoiding an arbitrary script ordering.
    cut=float(np.quantile(est,.9,method='higher')); sample=est>=cut
    return dict(n=count,rate=rounded(real.mean()),auc=rounded(roc_auc_score(real,est)) if len(set(real))==2 else None,
        ap=rounded(average_precision_score(real,est)) if any(real) else None,brier=rounded(brier_score_loss(real,est)),
        logloss=rounded(log_loss(real,est,labels=[0,1])),bins=bins,
        high=dict(n=int(sample.sum()),threshold=rounded(cut),rate=rounded(real[sample].mean())))
assert set(levels[tr])==set(range(1,13))
# Unexpected action policies: refit after removing each pilot in turn, then score that pilot only.
def omitted(k):
    use=tr & (scripts!=k)
    check=te & (scripts==k)
    f=StandardScaler().fit(X[use])
    d=np.column_stack([f.transform(X),np.eye(12)[levels-1]])
    cl=LogisticRegression(C=1,max_iter=1200,tol=1e-10).fit(d[use],y[use])
    ref=np.array([y[use&(levels==l)].mean() for l in range(1,13)])[levels-1]
    return dict(policy=k,base=report(check,ref),test=report(check,cl.predict_proba(d)[:,1]))
example=np.where(te&(levels==11))[0][71]
m=dict(version='LW-F3.1',layer=3,train=int(tr.sum()),test=int(te.sum()),seeds=[[900100,1024],[910100,512]],
    col=col,center=cent.tolist(),scale=norm.scale_.tolist(),coef=clf.coef_[0,:len(col)].tolist(),
    intercept=(clf.intercept_[0]+clf.coef_[0,len(col):]).tolist(),
    baseline=report(te,base),score=report(te,P),byLevel=[report(te&(levels==l),P) for l in range(1,13)],
    leavePolicyOut=[omitted(k) for k in range(3)],
    example=dict(seed=int(seed[example]),level=int(levels[example]),policy=int(scripts[example]),v=a[example,5:].tolist(),p=float(P[example])))
(out/'risk.json').write_text(json.dumps(m,separators=(',',':'),allow_nan=False),encoding='utf8')
print('eligible train/test',m['train'],m['test'])
for item in ['baseline','score']:
    print(item,{k:v for k,v in m[item].items() if k!='bins'})
for v in m['leavePolicyOut']:
    print('Unseen script',v['policy'],v['base']['auc'],v['test']['auc'],v['test']['brier'])
