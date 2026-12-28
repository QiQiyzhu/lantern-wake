"""Test alignment only where game footage is shared by both localized layouts."""
from __future__ import annotations
import argparse
import csv
import json
from pathlib import Path
import numpy as np
import av
import cv2
from render import HERE, TALES, FPS, FRAMES, packet_info, digest, require, write_json

BEG, END = 96,420             # Two concurrent matches from 4 to 17.5 seconds.
RADIUS, NEIGHBORS = 12,3
OFFSETS = [-10,-6,-3,-1,0,1,3,6,10]
CENTERS = np.arange(BEG+RADIUS+NEIGHBORS,END-RADIUS-NEIGHBORS)
ROIS = [(56,256,664,648),(56,762,664,1154)]
CONDITIONS=['release','reduced','contrast']
METHODS=['whole','play','context','fallback']

def features(y):
    full=cv2.resize(y,(90,160),interpolation=cv2.INTER_AREA)
    windows=cv2.vconcat([cv2.resize(y[y0:y1,x0:x1],(76,49),interpolation=cv2.INTER_AREA)
                        for x0,y0,x1,y1 in ROIS])
    return np.concatenate((full.reshape(-1),windows.reshape(-1)))

def prepare(frame,mode):
    if mode=='release':return frame
    if mode=='reduced':
        # An extra spatial downsample before feature extraction.
        tiny=cv2.resize(frame,(180,320),interpolation=cv2.INTER_AREA)
        return cv2.resize(tiny,(720,1280),interpolation=cv2.INTER_LINEAR)
    if mode=='contrast':
        return cv2.convertScaleAbs(frame,alpha=.78,beta=20)
    if mode=='crop':
        # Additional stress case: a small asymmetric crop with unchanged timing.
        return cv2.resize(frame[4:,6:],(720,1280),interpolation=cv2.INTER_LINEAR)
    raise ValueError(mode)

def read_features(path,modes):
    buf={k:[] for k in modes}
    with av.open(str(path)) as c:
        v=c.streams.video[0]
        v.thread_count=2
        require(v.width==720 and v.height==1280 and v.frames==FRAMES and v.average_rate==FPS,'wrong layout')
        previous=None
        count=0
        for i,f in enumerate(c.decode(v)):
            seconds=float(f.pts*f.time_base)
            require(abs(seconds-i/FPS)<1e-5 and (not i or seconds>previous),'presentation clock')
            previous=seconds
            count+=1
            if BEG<=i<END:
                # H.264 is YUV420P. Retain raw luma and drop padded row bytes.
                require(f.format.name=='yuv420p','unknown pixel format')
                p=f.planes[0]
                y=np.frombuffer(p,dtype=np.uint8).reshape(-1,p.line_size)[:1280,:720]
                for mode in modes:
                    buf[mode].append(features(prepare(y,mode)))
        require(count==FRAMES,'missing frame')
    return {k:np.stack(v).astype('float32')for k,v in buf.items()}

def distance(query,reference):
    # All pairwise mean squared pixel differences, on the same 324 frames.
    # Float64 keeps nearly static scenes comparable.
    q=np.mean(query.astype('float64')**2,axis=1)[:,None]
    r=np.mean(reference.astype('float64')**2,axis=1)[None,:]
    return np.maximum(q+r-2.*(query.astype('float64')@reference.astype('float64').T)/query.shape[1],0.)

def kernels(reference,query):
    pos=90*160
    whole=distance(query[:,:pos],reference[:,:pos])
    window=distance(query[:,pos:],reference[:,pos:])
    # Match a seven-frame neighborhood under a constant local shift.
    context=np.zeros_like(window)
    for delta in range(-NEIGHBORS,NEIGHBORS+1):
        context+=np.roll(window,(delta,delta),axis=(0,1))/(2*NEIGHBORS+1)
    return {'whole':whole,'play':window,'context':context}

def cases(kernels,name):
    # Break exact ties with the smallest absolute offset. Negative comes first.
    candidates=sorted(range(-RADIUS,RADIUS+1),key=lambda n:(abs(n),n))
    rows=[]
    for injected in OFFSETS:
        for center in CENTERS.tolist():
            q=center+injected-BEG
            indices=[center+d-BEG for d in candidates]
            require(min(indices)>=NEIGHBORS and max(indices)+NEIGHBORS<END-BEG,'edge leakage')
            require(NEIGHBORS<=q<END-BEG-NEIGHBORS,'query outside segment')
            stable=tuple(kernels[key][q,indices] for key in ('whole','play','context'))
            regular,play,ctx=stable
            for situation in (['series','flash'] if injected and name!='crop' else ['series']):
                # Simulate a single bad frame by substituting the shifted center into the
                # original, unshifted neighborhood. The matcher sees only the distance
                # to each candidate. The ground-truth shift is never an input to it.
                if situation=='flash':
                    z=center-BEG
                    ctx=(kernels['context'][z,indices]
                         +(play-kernels['play'][z,indices])/(2*NEIGHBORS+1))
                entry=dict(condition=name,pattern=situation,frame=center,offset=injected)
                for method,err in [('whole',regular),('play',play),('context',ctx)]:
                    entry[method]=candidates[int(np.argmin(err))]
                # Trust a seven-frame match for a one-frame disagreement. Larger
                # differences may mean that only the current frame was replaced.
                entry['fallback']=(entry['play'] if abs(entry['play']-entry['context'])>1
                                   else entry['context'])
                rows.append(entry)
    return rows

def stats(rows):
    info={}
    for method in METHODS:
        a=np.array([r['offset'] for r in rows])
        b=np.array([r[method] for r in rows])
        d=abs(b-a)
        alert=abs(b)>1
        info[method]=dict(n=len(rows),exact=int(np.sum(d==0)),withinOne=int(np.sum(d<=1)),
                          mae=round(float(np.mean(d)),4),worst=int(max(d)),
                          clean=int(np.sum(a==0)),falseAlerts=int(np.sum(alert&(a==0))),
                          shifted=int(np.sum(abs(a)>=3)),misses=int(np.sum((~alert)&(abs(a)>=3))))
    return info

def build(folder):
    cv2.setNumThreads(1)
    ref=TALES/'chest.mp4'
    published=folder/'voyage-en.mp4'
    require(packet_info(published,'video')==packet_info(TALES/'chest-en.mp4','video'),'delivery mismatch')
    a=read_features(ref,['release'])['release']
    b=read_features(published,[*CONDITIONS,'crop'])
    rows=[]
    chunks={}
    for k,v in b.items():
        part=cases(kernels(a,v),k)
        rows+=part
    groups={
        'series':[r for r in rows if r['pattern']=='series' and r['condition']!='crop'],
        'flash':[r for r in rows if r['pattern']=='flash'],
        'crop':[r for r in rows if r['condition']=='crop']}
    chunks={k:stats(group)for k,group in groups.items()}
    require(len(rows)==len(CENTERS)*(len(CONDITIONS)*(2*len(OFFSETS)-1)+len(OFFSETS)),'incomplete grid')
    require(len({(r['frame'],r['offset'],r['condition'],r['pattern']) for r in rows})==len(rows),'duplicate row')
    with (folder/'frames.csv').open('w',encoding='utf-8',newline='') as f:
        out=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        out.writeheader()
        out.writerows(rows)
    report=dict(format='LW-DUB-FRAMES-1',fps=FPS,rois=ROIS,conditions=[*CONDITIONS,'crop'],range=[BEG,END],
                centers=[int(CENTERS[0]),int(CENTERS[-1])],offsets=OFFSETS,methods=METHODS,byCase=chunks,
                total=stats(rows),csvSha256=digest(folder/'frames.csv'),source=digest(ref),dub=digest(published),
                opencv=cv2.__version__,av=av.__version__,numpy=np.__version__)
    write_json(folder/'frames.json',report)
    print(json.dumps(report['total']))
    for key,summary in chunks.items():
        print(key, {k:[m['n'],m['exact'],m['falseAlerts'],m['misses'],m['worst']] for k,m in summary.items()})
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input',type=Path,default=HERE/'rendered')
    build(parser.parse_args().input)
