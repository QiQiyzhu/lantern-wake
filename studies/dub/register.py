"""Estimate one spatial correction per export from separate, unordered leader frames.
No access to temporal labels, audio, or samples from the evaluation interval.
"""
from __future__ import annotations
import argparse
import csv
from pathlib import Path
import numpy as np
import cv2
import av
from frames import BEG, END, ROIS, OFFSETS, distance, features, prepare
from render import HERE, TALES, digest, require, write_json

# 4.0–4.5 s for calibration. Score centers 4.5 s + 12 frames to 17.5 s - 12 frames.
CUT=BEG+12
R=12
CENTER=range(CUT+R,END-R)
CASES=['release','crop','reverse','border','drift']

def change(frame,mode,i):
    if mode in ['release','crop']: return prepare(frame,mode)
    if mode=='reverse': return cv2.resize(frame[:-6,:-4],(720,1280),interpolation=cv2.INTER_LINEAR)
    if mode=='border':
        return cv2.copyMakeBorder(cv2.resize(frame,(710,1264),interpolation=cv2.INTER_AREA),
                                  8,8,5,5,cv2.BORDER_CONSTANT,value=16)
    if mode=='drift' and i<250:return frame
    if mode=='drift':return prepare(frame,'crop')
    raise ValueError(mode)

def movie(source):
    with av.open(str(source)) as c:
        v=c.streams.video[0]
        v.thread_count=2
        for i,f in enumerate(c.decode(v)):
            if i>=END:break
            if i<BEG:continue
            p=f.planes[0]
            yield i,np.frombuffer(p,dtype=np.uint8).reshape(-1,p.line_size)[:1280,:720]

def fit(left,right):
    # Estimate affine warp from low-pass views. Discard time order before fitting.
    low=lambda x:cv2.resize(x.astype('float32')/255,(360,640),interpolation=cv2.INTER_AREA)
    a,b=low(left),low(right)
    roi=np.zeros_like(a,dtype=np.uint8)
    for x0,y0,x1,y1 in ROIS:
        roi[y0//2:y1//2,x0//2:x1//2]=255
    identity=np.eye(2,3,dtype=np.float32)
    try:
        rho,matrix=cv2.findTransformECC(a,b,identity.copy(),cv2.MOTION_AFFINE,
                    (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT,60,0.0000005),roi,5)
        matrix[:,2]*=2
        # Out-of-family exports are held for review, never silently warped.
        ok=bool(rho>.70 and abs(matrix[:,2]).max()<28 and
                abs(matrix[:,:2]-identity[:,:2]).max()<.04)
        if ok:
            # Ignore subpixel noise when no measurable correction is needed.
            corners=np.array([[0,0,1],[720,0,1],[0,1280,1],[720,1280,1]])
            if abs(corners@(matrix-identity).T).max()<.35:matrix=identity
            return matrix,round(float(rho),7),True
        return identity,round(float(rho),7),False
    except cv2.error:
        return identity,None,False

def warp(x,m):
    if np.array_equal(m,np.eye(2,3)):return x
    return cv2.warpAffine(x,m,(720,1280),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,
                          borderMode=cv2.BORDER_REPLICATE)

def score(a,b):
    kernel=distance(np.stack(b),np.stack(a))
    offsets=np.asarray(sorted(range(-R,R+1),key=lambda i:(abs(i),i)))
    result=[]
    for center in CENTER:
        candidates=center+offsets-CUT
        require(0<=min(candidates) and max(candidates)<END-CUT,'reference leakage')
        for d in OFFSETS:
            j=center+d-CUT
            require(0<=j<END-CUT,'query leakage')
            result.append((center,d,int(offsets[np.argmin(kernel[j,candidates])])))
    return result

def roi(frame):return features(frame)[90*160:]
def metrics(rows):
    errors=np.array([abs(d-p) for _,d,p in rows])
    return dict(exact=int(sum(errors==0)),withinOne=int(sum(errors<=1)),total=len(rows),
        clean=sum(d==0 for _,d,p in rows),falseAlerts=sum(d==0 and abs(p)>1 for _,d,p in rows),
        shifted=sum(abs(d)>=3 for _,d,p in rows),misses=sum(abs(d)>=3 and abs(p)<=1 for _,d,p in rows))
def build(folder):
    cv2.setNumThreads(1)
    src=TALES/'chest.mp4'
    target=folder/'voyage-en.mp4'
    reference=[]
    anchor=np.zeros((1280,720),dtype=np.float32)
    leader={k:anchor.copy() for k in CASES}
    for i,x in movie(src):
        if i<CUT:anchor+=x/(CUT-BEG)
        else:reference.append(roi(x))
    for i,x in movie(target):
        if i==CUT:break
        for k in CASES:
            leader[k]+=change(x,k,i)/(CUT-BEG)
    assert len(reference)==END-CUT
    audit={}
    data=[]
    for k in CASES:
        matrix,corr,ok=fit(anchor,leader[k])
        raw,fixed=[],[]
        for i,x in movie(target):
            if i<CUT:continue
            y=change(x,k,i)
            raw.append(roi(y))
            fixed.append(roi(warp(y,matrix)))
        a=score(reference,raw)
        b=score(reference,fixed)
        audit[k]=dict(raw=metrics(a),corrected=metrics(b),matrix=matrix.tolist(),correlation=corr,accepted=ok)
        for (center,d,p),(cb,db,q) in zip(a,b,strict=True):
            require(center==cb and d==db,'mismatched samples')
            data.append([k,center,d,p,q])
        print(k,corr,ok,audit[k]['raw'],audit[k]['corrected'],flush=True)
    path=folder/'registration.csv'
    with path.open('w',encoding='utf8',newline='') as f:
        out=csv.writer(f,lineterminator='\n')
        out.writerow(['condition','frame','offset','raw','corrected'])
        out.writerows(data)
    report=dict(format='LW-DUB-REG-1',calibrate=[BEG,CUT],validate=[CUT,END],
        centers=[CENTER[0],CENTER[-1]],offsets=OFFSETS,conditions=CASES,
        source=digest(src),dub=digest(target),report=audit,csvSha256=digest(path))
    write_json(folder/'registration.json',report)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input',type=Path,default=HERE/'rendered')
    build(p.parse_args().input)
