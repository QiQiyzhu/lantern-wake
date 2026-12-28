"""Offline ASR sanity check for one known script. Run after render.py.
The same ten sentences reappear in every condition. Never treat rows as independent speakers.
"""
from __future__ import annotations
import argparse
import csv
import hashlib
from importlib.metadata import version
import json
from pathlib import Path
import re
import tempfile
import time
import numpy as np
import scipy.signal as signal
import scipy.io.wavfile as wav
from render import HERE, ORDER, RATE, SPEC, digest, require, run, read_audio, write_json

MODELS=['tiny.en','base.en']
CASES=['release','mono48','phone','room','slower']
MIXES=['dry',*ORDER]
REFERENCE=' '.join(c['en'].replace('\n',' ') for c in SPEC['cues'])

def normalize(s):
    return re.findall('[a-z0-9]+', re.sub(r'\b15\b','fifteen',s.lower()))

def diff(text, ref=REFERENCE):
    # Unit-cost Levenshtein distance, then traceback with a stable tie break.
    x,y=normalize(ref),normalize(text)
    a=[list(range(len(y)+1))]
    for i,u in enumerate(x,1):
        row=[i]
        for j,v in enumerate(y,1):
            row.append(min(row[-1]+1,a[-1][j]+1,a[-1][j-1]+int(u!=v)))
        a.append(row)
    i,j=len(x),len(y)
    edits=[]
    while i or j:
        if i and j and x[i-1]==y[j-1]:
            i,j=i-1,j-1
            continue
        if i and j and a[i][j]==a[i-1][j-1]+1:
            edits.append(['sub',i,x[i-1],y[j-1]])
            i,j=i-1,j-1
        elif i and a[i][j]==a[i-1][j]+1:
            edits.append(['del',i,x[i-1],''])
            i-=1
        else:
            edits.append(['ins',i,'',y[j-1]])
            j-=1
    require(len(edits)==a[-1][-1], 'traceback mismatch')
    return dict(words=len(x),errors=len(edits),wer=round(100*len(edits)/max(1,len(x)),3),edits=edits[::-1])

def convert(master, name, mode, scratch):
    x=master.mean(axis=1)
    if mode=='mono48':
        file=scratch/(name+'-source.wav')
        wav.write(file,RATE,master.astype('float32'))
        out=scratch/(name+'.m4a')
        run('-i',file,'-map_metadata','-1','-ac',1,'-c:a','aac','-b:a','48k',out)
        x=read_audio(out).mean(axis=1)
    elif mode=='phone':
        # Approximate a narrowband path. No claim of device equivalence.
        x=signal.sosfilt(signal.butter(5,(300,3400),fs=RATE,btype='bandpass',output='sos'),x)
        x=signal.resample_poly(signal.resample_poly(x,1,6),2,1)
        return x.astype('float32')
    elif mode=='room':
        # Two deterministic echoes and mild low-pass filtering.
        y=x.copy()
        for delay,amplitude in [(0.067,.37),(.153,.24)]:
            n=int(RATE*delay)
            y[n:]+=amplitude*x[:-n]
        x=signal.sosfilt(signal.butter(2,6300,fs=RATE,output='sos'),y/1.61)
    elif mode=='slower':
        # A playback-rate stress case with pitch following speed, at 95%.
        x=signal.resample_poly(x,20,19)
    else:
        require(mode=='release','unknown case')
    return signal.resample_poly(x,1,3).astype('float32')

def run_asr(model,x):
    result=model.transcribe(x,language='en',task='transcribe',temperature=0.0,fp16=False,
            condition_on_previous_text=False,word_timestamps=False,verbose=None)
    return result['text'].strip()

def evaluate(folder,weights,export,device='cpu'):
    import torch,whisper
    torch.set_num_threads(4)
    torch.manual_seed(44)
    if device=='cuda':
        require(torch.cuda.is_available(),'CUDA unavailable')
    # Require the weights to already be cached. Never send audio or answers to a service.
    for name in MODELS:
        path=weights/(name+'.pt')
        require(path.is_file(),f'cache {name} first')
        require(digest(path)==whisper._MODELS[name].split('/')[-2],f'check {name} weights')
    report=json.loads((folder/'mix.json').read_text(encoding='utf-8'))
    require(digest(HERE/'script.json')==report['script'],'reference changed')
    require(digest(HERE/'narration.flac')==report['narration'],'narration changed')
    audio={}
    with tempfile.TemporaryDirectory(prefix='lantern-audio-') as name:
        for mix in MIXES:
            file=HERE/'narration.flac' if mix=='dry' else folder/(mix+'.m4a')
            if mix!='dry':
                require(digest(file)==report['stems'][mix]['sha256'],'mix changed')
            data=read_audio(file)
            for case in CASES:
                audio[mix,case]=convert(data,mix,case,Path(name))
    results=[]
    for model_name in MODELS:
        model=whisper.load_model(model_name,device=device,download_root=str(weights))
        run_asr(model,np.zeros(16000,dtype='float32'))
        for case in CASES:
            for mix in MIXES:
                x=audio[mix,case]
                start=time.perf_counter()
                transcript=run_asr(model,x)
                elapsed=round(time.perf_counter()-start,3)
                d=diff(transcript)
                results.append(dict(mix=mix,condition=case,model=model_name,seconds=elapsed,
                      transcript=transcript,samples=len(x),inputSha256=hashlib.sha256(x.astype('<f4').tobytes()).hexdigest(),**d))
                print(model_name,case,mix,d['errors'],elapsed,flush=True)
        del model
    require(len(results)==len(CASES)*len(MODELS)*len(MIXES),'matrix incomplete')
    export.mkdir(parents=True,exist_ok=True)
    summary={k:{'wordErrors':[r['errors']for r in results if r['mix']==k],
                'total':sum(r['errors'] for r in results if r['mix']==k)} for k in MIXES}
    print(summary)
    z=dict(format='LW-DUB-ASR-1',script=report['script'],reference=REFERENCE,words=len(normalize(REFERENCE)),
           conditions=CASES,models=MODELS,mixes=MIXES,rows=results,summary=summary,device=device,threads=4,
           packages={p:version(p)for p in ['av','imageio-ffmpeg','numpy','scipy','openai-whisper','torch','tiktoken','pyloudnorm']})
    write_json(export/'asr.json',z)
    fields=['mix','condition','model','words','errors','wer','seconds','samples','inputSha256','transcript']
    with (export/'asr.csv').open('w',encoding='utf8',newline='')as f:
        out=csv.DictWriter(f,fieldnames=fields,lineterminator='\n',extrasaction='ignore')
        out.writeheader()
        for r in results:
            # Keep spreadsheet software from interpreting a transcript as a formula.
            if re.match(r'^[=+@-]',r['transcript']): r={**r,'transcript':"'"+r['transcript']}
            out.writerow(r)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--input',type=Path,default=HERE/'rendered')
    cli.add_argument('--out',type=Path)
    cli.add_argument('--weights',type=Path,default=Path.home()/'.cache/whisper')
    cli.add_argument('--device',choices=['cpu','cuda'],default='cpu')
    opts=cli.parse_args()
    evaluate(opts.input,opts.weights,opts.out or opts.input,opts.device)
