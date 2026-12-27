"""Reproducible CPU distillation study. See MERGE-STUDY.md for the protocol."""
from collections import Counter, defaultdict
from pathlib import Path
import csv, json, os, platform, sys, time
for name in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):
    os.environ[name]='1'
import numpy as np
import torch as th
from torch import nn

root=Path(sys.argv[1] if len(sys.argv)>1 else 'merge-run')
seed_list=[28,91,137]
families={'train':[0,1,3,5], 'valid':[2], 'test':[4,6]}
th.set_num_threads(1)
th.use_deterministic_algorithms(True)

def dump(name,d):
    (root/name).write_bytes((json.dumps(d,ensure_ascii=True,allow_nan=False,sort_keys=True,
        separators=(',',':'))+'\n').encode('utf-8'))

def read_data():
    records={k:{} for k in families}
    raw=Counter()
    with (root/'moves.csv').open(encoding='utf8')as f:
        table=csv.reader(f)
        header=next(table)
        for row in table:
            group=next(k for k,ids in families.items() if int(row[0]) in ids)
            raw[group]+=1
            vector=row[-1]
            assert len(vector)==44 and len(row)==11
            first=records[group].setdefault(vector,row)
            assert first[7:10]==row[7:10]
    keep,stats={},{}
    seen={}
    for label in ['test','valid','train']:
        unique=records[label]
        keep[label]=[row for key,row in unique.items() if key not in seen]
        for key,row in unique.items():
            assert seen.setdefault(key,row)[7:10]==row[7:10]
        retained=len(keep[label])
        stats[label]={'raw':raw[label],'uniqueWithin':len(unique),'withinRemoved':raw[label]-len(unique),
           'crossRemoved':len(unique)-retained,'n':retained,'positive':sum(int(r[8])>0 for r in keep[label]),
           'schedules':len({(r[0],r[1]) for r in keep[label]})}
    assert len(seen)==sum(len(v) for v in keep.values())
    for a,b in [('train','valid'),('train','test'),('valid','test')]:
        assert not set(r[-1] for r in keep[a]).intersection(r[-1] for r in keep[b])
    return header,keep,stats

def matrix(rows):
    x=np.frombuffer(''.join(r[-1] for r in rows).encode('ascii'),np.uint8).reshape(-1,44).astype(np.float64)-48
    y=np.array([int(r[8])>0 for r in rows],dtype=np.int64)
    return x,y

def train(x,y,width,seed):
    th.manual_seed(seed)
    rng=th.Generator().manual_seed(seed+858)
    model=nn.Sequential(nn.Linear(width,32),nn.ReLU(),nn.Linear(32,32),nn.ReLU(),nn.Linear(32,1))
    solver=th.optim.AdamW(model.parameters(),lr=.003,weight_decay=.01,foreach=False)
    fn=nn.BCEWithLogitsLoss()
    xt=th.from_numpy(x[:,:width]).float().contiguous()
    yt=th.from_numpy(y).float()
    losses=[]
    model.train()
    for epoch in range(24):
        orders=th.randperm(len(y),generator=rng)
        total=0
        for idx in orders.split(256):
            solver.zero_grad(set_to_none=True)
            out=model(xt[idx]).squeeze(1)
            loss=fn(out,yt[idx])
            loss.backward()
            solver.step()
            total+=loss.item()*len(idx)
        losses.append(round(total/len(y),7))
    def export(tensor):return np.round(tensor.detach().numpy().astype(float),8).tolist()
    return {'width':width,'layers':[{'w':export(m.weight),'b':export(m.bias)}for m in model if isinstance(m,nn.Linear)],
            'parameters':sum(w.numel() for w in model.parameters()),'loss':losses}

def predict(net,x):
    z=x[:,:net['width']]
    for k,l in enumerate(net['layers']):
        z=z @ np.asarray(l['w']).T+np.asarray(l['b'])
        if k<2:z=np.maximum(0,z)
    prob=1/(1+np.exp(-np.clip(z[:,0],-80,80)))
    return np.floor(prob*10000+0.5).astype(np.int64)

def tune(y,p):
    def criterion(t):
        fn=int(np.sum((p<t)&(y==1)))
        fp=int(np.sum((p>=t)&(y==0)))
        return 3*fn+fp,fn,abs(t-5000),t
    t=min(range(100,10000,100),key=criterion)
    widths=[-1]+[int(v) for v in np.sort(abs(p-t))[np.ceil(np.arange(1,21)*len(y)/20).astype(int)-1]]
    return {'cut':t,'margin':widths[4],'bandBy5':widths}

def ap(y,p):
    # Average precision is measured once per score tie, not after every row.
    order=np.argsort(-p,kind='stable')
    last=np.r_[np.diff(p[order])!=0,True]
    tp=np.cumsum(y[order])[last]
    ranks=(np.flatnonzero(last)+1)
    return float(np.sum(np.diff(np.r_[0,tp])*tp/ranks)/np.sum(y)) if y.sum() else None

def rat(a,b):return round(float(a/b),7) if b else None
def count(y,mask,route=None):
    if route is not None:mask=np.where(route,y,mask)
    tn,fp,fn,tp=[int(z)for z in np.bincount(y*2+mask.astype(int),minlength=4)]
    return {'tp':tp,'fp':fp,'fn':fn,'tn':tn,'n':len(y),'cost100':rat(100*(3*fn+fp),len(y)),
            'precision':rat(tp,tp+fp),'recall':rat(tp,tp+fn),'f1':rat(2*tp,2*tp+fp+fn),
            'routed':int(route.sum()) if route is not None else 0}

def score(y,p,params):
    t=params['cut']
    return {'ap':round(ap(y,p),7),'brier':round(float(np.mean((p/10000-y)**2)),7),
            'solo':count(y,p>=t),'defer':count(y,p>=t,abs(p-t)<=params['margin'])}

def evaluate(y,rows,models):
    result={'never':count(y,y<0),'always':count(y,y>=0),
            'order':count(y,np.array([int(r[9])for r in rows])),
            'oracle':count(y,y,np.ones(len(y),bool))}
    for name,(p,params) in models.items():result[name]=score(y,p,params)
    return result

def main():
    header,data,summary=read_data()
    matrices={k:matrix(v)for k,v in data.items()}
    routes=json.loads((root/'routes.json').read_text(encoding='utf8'))
    report={'protocol':1,'python':platform.python_version(),'numpy':np.__version__,'torch':str(th.__version__),
        'families':families,'sets':summary,'routes':routes,'runs':[]}
    candidates=[r for r in data['test']]
    groups=defaultdict(Counter)
    for r in candidates:groups[r[-1][:12]][int(r[8])>0]+=1
    boards={r[-1][:12] for r in data['train']}
    report['boardOnly']={'testObservations':len(groups),'alsoInTrain':len(boards&set(groups)),
        'ambiguous':sum(len(v)>1 for v in groups.values()),
        'minTestMistakesWithHindsight':sum(min(v[True],v[False])for v in groups.values())}
    print('Split sizes',[(k,v['n'])for k,v in summary.items()],flush=True)
    test_models={}
    for seed in seed_list:
        run={'seed':seed,'params':{}}
        nets={}
        predictions={k:{}for k in ('valid','test')}
        for name,width in [('partial',12),('full',44)]:
            stamp=time.monotonic()
            net=train(*matrices['train'],width,seed)
            vp=predict(net,matrices['valid'][0])
            params=tune(matrices['valid'][1],vp)
            predictions['valid'][name]=vp,params
            predictions['test'][name]=predict(net,matrices['test'][0]),params
            run['params'][name]={**params,'trainLoss':net.pop('loss'),'parameters':net['parameters']}
            nets[name]=net
            print('Completed',seed,name,round(time.monotonic()-stamp,1),'s',flush=True)
        for k in ('valid','test'):
            run[k]=evaluate(matrices[k][1],data[k],predictions[k])
        if seed==seed_list[0]:
            dump('merge-model.json',nets)
            test_models=predictions['test']
            run['byFamily']={}
            for i in families['test']:
                match=np.array([int(r[0])==i for r in candidates])
                run['byFamily'][i]=evaluate(matrices['test'][1][match],[r for r,m in zip(candidates,match)if m],
                    {k:(p[match],params) for k,(p,params)in test_models.items()})
        report['runs'].append(run)
    with (root/'merge-cases.csv').open('w',encoding='ascii',newline='')as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(header[:-1]+['score','partial'])
        for r,p,q in zip(candidates,test_models['full'][0],test_models['partial'][0]):
            writer.writerow(r[:-1]+[int(p),int(q)])
    dump('merge-report.json',report)
    print('All three seeds complete.',flush=True)
if __name__=='__main__':main()
