"""Package the English version of One Move Apart. No model calls or account required."""
from __future__ import annotations
import argparse
import csv
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time

import av
import imageio_ffmpeg
import numpy as np
import pyloudnorm as pyln
import scipy.signal as signal
import scipy.io.wavfile as wav

HERE = Path(__file__).resolve().parent
TALES = HERE.parents[1] / 'docs/tales'
SPEC = json.loads((HERE/'script.json').read_text(encoding='utf-8'))
FPS, RATE, FRAMES = SPEC['fps'], SPEC['rate'], SPEC['frames']
N = FRAMES * RATE // FPS
HOP = RATE // 50
SECS = FRAMES / FPS
ORDER = ['sum', 'fixed', 'ride']
TARGET = -20.0
FF = imageio_ffmpeg.get_ffmpeg_exe()

def require(ok, message):
    if not ok:
        raise ValueError(message)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def write_json(path, obj):
    path.write_bytes((json.dumps(obj, sort_keys=True, ensure_ascii=False, indent=2)+'\n').encode())

def db(x):
    return 20*np.log10(np.maximum(x, 1e-10))

def gain(x):
    return 10.**(x/20.)

def rms(x):
    return np.sqrt(np.mean(x*x))

def run(*args):
    subprocess.run([FF, '-nostdin', '-v', 'error', '-y', *map(str, args)], check=True, timeout=120)

def read_audio(file):
    with av.open(str(file)) as c:
        a = c.streams.audio[0]
        require(a.rate==RATE, 'wrong sample rate')
        convert = av.AudioResampler(format='fltp', layout=a.layout, rate=RATE)
        frames = [g.to_ndarray().T for f in c.decode(a) for g in convert.resample(f)]
        frames.extend(g.to_ndarray().T for g in convert.resample(None))
    y = np.concatenate(frames, axis=0).astype(np.float64)
    require(N<=len(y)<N+1024 and np.isfinite(y).all(), 'duration or sample error')
    return y[:N]

def check_script(spec=SPEC):
    require((spec['fps'],spec['frames'],spec['rate'])==(24,816,48000), 'wrong clock')
    require(len(spec['cues'])==10, 'missing cue')
    end = 0
    for i, c in enumerate(spec['cues'], 1):
        lo, hi = c['start'], c['end']
        require(c['id']==i and type(lo)==type(hi)==int, 'order or tick error')
        require(0<=end<=lo<hi<=FRAMES and hi-lo>=FPS, 'overlap, out of range or too short')
        end = hi
        for lang in ('zh','en'):
            lines=c[lang].split('\n')
            require(0<len(lines)<=2 and all(0<len(l.strip())<=(24 if lang=='zh' else 42)
                                                and '-->' not in l for l in lines), 'caption shape')
            require(sum(map(len,lines))*FPS/(hi-lo) <= (12 if lang=='zh' else 20), 'caption reading speed')

def timestamp(frame, srt=False):
    ms = round(frame*1000/FPS)
    return '00:%02d:%02d%s%03d' % (ms//60000,(ms//1000)%60,',' if srt else '.',ms%1000)

def caption_pack(path):
    for ext in ('vtt','srt'):
        for lang in ('en','zh'):
            buf = ['WEBVTT',''] if ext=='vtt' else []
            for c in SPEC['cues']:
                lo,hi = (timestamp(c[k],ext=='srt') for k in ('start','end'))
                buf.extend([str(c['id']),f'{lo} --> {hi}',c[lang],''])
            (path/f'{lang}.{ext}').write_bytes(('\n'.join(buf)+'\n').encode('utf-8'))

def section(c):
    return slice(c['start']*RATE//FPS,c['end']*RATE//FPS)

def active_mask(narration):
    # One threshold for all three strategies. Never derive speech activity from the mix.
    r = np.sqrt(np.mean(narration.reshape(-1,HOP)**2,axis=-1))
    return np.repeat(db(r)>=max(-48.,float(np.percentile(db(r),95))-24.),HOP)

def margin(vo, bed, active):
    require(active.any(), 'empty speech window')
    return float(db(rms(vo[active]))-db(rms(bed[active])))

def plan(narration, bed):
    """Compare a direct sum, an energy-matched fixed fader and smooth cue-level control."""
    active = active_mask(narration)
    duck = np.full(N, -3.)
    idx = np.arange(N)
    for c in SPEC['cues']:
        p = section(c)
        offset = margin(narration[p], bed[p], active[p])
        # Aim for +8 dB foreground margin. Do not chase transient peaks.
        depth = np.clip(8.-offset, 3., 23.)
        env = np.minimum((idx-p.start+RATE*.115)/(RATE*.115), (p.stop+RATE*.270-idx)/(RATE*.270))
        t = np.clip(env, 0., 1.)
        duck = np.minimum(duck, -3. - (depth-3.)*t*t*(3.-2.*t))
    ride = bed*gain(duck[:,None])
    coefficient = rms(ride[active])/rms(bed[active])
    fixed = bed*coefficient
    # Control the total background energy during speech, so ducking is not
    # compared only against an obviously louder bed.
    require(abs(rms(ride[active])-rms(fixed[active]))<1e-8, 'unbalanced control')
    return {'sum':bed,'fixed':fixed,'ride':ride},active,duck,float(db(coefficient))

def level(x):
    return float(pyln.Meter(RATE).integrated_loudness(x))

def peak(x):
    return float(db(np.max(np.abs(signal.resample_poly(x,4,1,axis=0)))))

def encode(bed, voice, out, work, name):
    mixed = voice+bed
    pre = level(mixed)
    increase = TARGET-pre
    x = mixed*gain(increase)
    # One ceiling and a shared target for all three releases.
    require(peak(x)<-1.2, 'headroom too small for release')
    source = work/(name+'.wav')
    wav.write(source,RATE,x.astype(np.float32))
    track = out/(name+'.m4a')
    run('-i',source,'-map_metadata','-1','-ac','2','-ar',RATE,'-c:a','aac','-b:a','160k','-movflags','+faststart',track)
    decoded=read_audio(track)
    loud, ceiling = level(decoded), peak(decoded)
    require(abs(loud-TARGET)<.3 and ceiling<-1.,'unexpected AAC loudness or peak')
    return dict(lufs=round(loud,3), peak4x=round(ceiling,3), gainDb=round(increase,3),
                bytes=track.stat().st_size, sha256=digest(track))

def packet_info(file,typ):
    packets, ticks = hashlib.sha256(), []
    with av.open(str(file)) as c:
        stream = (c.streams.video if typ=='video' else c.streams.audio)[0]
        props = dict(codec=stream.codec_context.name,seconds=float(stream.duration*stream.time_base))
        if typ=='video':
            props.update(width=stream.width,height=stream.height,frames=stream.frames,fps=float(stream.average_rate))
        else:
            props.update(rate=stream.rate,channels=stream.channels)
        for p in c.demux(stream):
            if p.size:
                packets.update(p.size.to_bytes(4,'big'))
                packets.update(bytes(p))
                ticks.append([float(v*p.time_base) for v in [p.pts,p.dts,p.duration]])
    props.update(packetSha256=packets.hexdigest(),packets=len(ticks),
                 clockSha256=hashlib.sha256(json.dumps(ticks).encode()).hexdigest())
    return props

def mux(path):
    # Preserve the H.264 elementary stream. Replace the soundtrack and add two switchable tracks.
    video = TALES/'chest-en.mp4'
    out = path/'voyage-en.mp4'
    run('-i',video,'-i',path/'ride.m4a','-i',path/'en.srt','-i',path/'zh.srt',
        '-map','0:v:0','-map','1:a:0','-map','2:s:0','-map','3:s:0',
        '-c:v','copy','-c:a','copy','-c:s','mov_text','-map_metadata','-1',
        '-metadata:s:a:0','language=eng','-metadata:s:s:0','language=eng','-metadata:s:s:1','language=zho',
        '-disposition:s:0','0','-disposition:s:1','0','-movflags','+faststart',out)
    a=packet_info(video,'video')
    b=packet_info(out,'audio')
    require(a==packet_info(out,'video') and a['frames']==FRAMES and a['fps']==FPS, 'video changed')
    require(b==packet_info(path/'ride.m4a','audio') and b['seconds']==SECS,'audio changed')
    require(packet_info(TALES/'chest.mp4','audio')==packet_info(video,'audio'),'original audio mismatch')
    with av.open(str(out)) as c:
        tracks=[s.metadata.get('language') for s in c.streams.subtitles]
        require(tracks==['eng','zho'],'missing subtitles')
    return dict(video=a,audio=b,subtitleTracks=tracks,bytes=out.stat().st_size,sha256=digest(out))

def compare(narration, stems, active, duck):
    rows=[]
    for cue in SPEC['cues']:
        p=section(cue)
        activity=np.flatnonzero(active[p])
        require(len(activity)>RATE*.15,'missing line')
        s={k:round(margin(narration[p],stem[p],active[p]),3) for k,stem in stems.items()}
        rows.append({**cue, **s,'speechMs':int(len(activity)*1000/RATE),
                     'firstMs':round((p.start+int(activity[0]))*1000/RATE),
                     'lastMs':round((p.start+int(activity[-1])+1)*1000/RATE),
                     'duckDb':round(float(np.median(duck[p])),3)})
    return rows

def plot(x):
    y=x.reshape(FRAMES,-1)
    return [round(float(v),2) for v in db(np.sqrt(np.mean(y*y,axis=1))).clip(-70.,0.)]

def build(path):
    start=time.perf_counter()
    path.mkdir(exist_ok=True,parents=True)
    require(path.resolve()!=TALES.resolve() and path.resolve()!=HERE, 'choose a dedicated output directory')
    check_script()
    caption_pack(path)
    voice=read_audio(HERE/'narration.flac')
    original=read_audio(TALES/'chest-en.mp4')
    require(voice.shape==(N,1) and original.shape==(N,2),'unexpected source layout')
    stems,active,duck,fixed=plan(voice,original)
    rows=compare(voice,stems,active,duck)
    pre=time.perf_counter()
    with tempfile.TemporaryDirectory(prefix='lantern-dub-') as temp:
        tracks={k:encode(stems[k],voice,path,Path(temp),k) for k in ORDER}
    packed=time.perf_counter()
    video=mux(path)
    stop=time.perf_counter()
    for k in ORDER:
        z=[c[k] for c in rows]
        tracks[k].update(minimum=min(z),maximum=max(z),below6=sum(x<6 for x in z),
                         wholeDb=round(margin(voice,stems[k],active),3))
    report=dict(format=SPEC['format'],fps=FPS,rate=RATE,frames=FRAMES,target=TARGET,rows=rows,
                stems=tracks,fixedDb=round(fixed,3),delivery=video,
                sourceEnglish=digest(TALES/'chest-en.mp4'),sourceChinese=digest(TALES/'chest.mp4'),
                narration=digest(HERE/'narration.flac'),script=digest(HERE/'script.json'),
                levels=dict(voice=plot(voice),bed=plot(original),duck=plot(gain(duck))))
    write_json(path/'mix.json',report)
    with (path/'cues.csv').open('w',encoding='utf8',newline='')as f:
        cols=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        cols.writeheader()
        for r in rows:cols.writerow({k:v.replace('\n',' ') if isinstance(v,str)else v for k,v in r.items()})
    print('Preflight, mix & AAC, package & check (s)',[round(x,3) for x in (pre-start,packed-pre,stop-packed)])
    for k,t in tracks.items():print(k,{a:t[a] for a in ['lufs','peak4x','minimum','maximum','below6','wholeDb']})
    print('Frames copied',video['video']['frames'],'bytes',video['bytes'])
    return report

if __name__=='__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('--out',type=Path,default=HERE/'rendered')
    build(args.parse_args().out)
