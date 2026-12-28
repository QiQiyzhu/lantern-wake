"""Standard library test runner. No ASR model download or network required."""
from pathlib import Path
import copy
import unittest
import csv
import json
import numpy as np
import av
import render
import asr
import frames
import register

RELEASE=render.TALES/'dub'
load=lambda p: json.loads((RELEASE/p).read_text(encoding='utf8'))

class DubTests(unittest.TestCase):
    def test_captions(self):
        render.check_script()
        broken=copy.deepcopy(render.SPEC)
        broken['cues'][4]['start']=broken['cues'][3]['end']-1
        self.assertRaises(ValueError,render.check_script,broken)
        self.assertEqual(render.timestamp(816),'00:00:34.000')
        self.assertEqual(render.timestamp(6,True),'00:00:00,250')
        with av.open(str(RELEASE/'voyage-en.mp4'))as c:
            tracks=c.streams.subtitles
            self.assertEqual([s.metadata['language'] for s in tracks],['eng','zho'])
            packets={s.index:[]for s in tracks}
            for p in c.demux(*tracks):
                if p.size>2:
                    raw=bytes(p)
                    n=int.from_bytes(raw[:2],'big')
                    if n:
                        packets[p.stream.index].append((float(p.pts*p.time_base),
                             float((p.pts+p.duration)*p.time_base),raw[2:2+n].decode('utf8')))
            for stream,lang in zip(tracks,['en','zh']):
                rows=packets[stream.index]
                self.assertEqual(len(rows),10)
                for (start,end,s),cue in zip(rows,render.SPEC['cues']):
                    self.assertEqual(s,cue[lang])
                    self.assertAlmostEqual(start,cue['start']/24,delta=.002)
                    self.assertAlmostEqual(end,cue['end']/24,delta=.002)
    def test_delivery(self):
        info=load('mix.json')
        self.assertEqual(info['delivery']['sha256'],render.digest(RELEASE/'voyage-en.mp4'))
        for kind,original in [('video',render.TALES/'chest-en.mp4'),('audio',RELEASE/'ride.m4a')]:
            self.assertEqual(render.packet_info(RELEASE/'voyage-en.mp4',kind),render.packet_info(original,kind))
        # Confirm that a quiet readback is not the result of missing speech.
        for k,v in info['stems'].items():
            x=render.read_audio(RELEASE/(k+'.m4a'))
            self.assertEqual(x.shape,(1632000,2))
            self.assertAlmostEqual(render.level(x),v['lufs'],delta=.001)
            self.assertAlmostEqual(render.peak(x),v['peak4x'],delta=.001)
    def test_controls(self):
        src=render.read_audio(render.TALES/'chest-en.mp4')
        voice=render.read_audio(render.HERE/'narration.flac')
        stems,active,curve,_=render.plan(voice,src)
        self.assertAlmostEqual(render.rms(stems['fixed'][active]),render.rms(stems['ride'][active]),places=8)
        self.assertEqual(render.compare(voice,stems,active,curve),load('mix.json')['rows'])
        self.assertGreaterEqual(float(curve.min()),-23)
        self.assertLessEqual(float(curve.max()),-3)
        self.assertTrue(np.max(abs(np.diff(curve)))<.008)
        self.assertTrue(all(r['firstMs']>=r['start']/24*1000-1 and
                   r['lastMs']<=r['end']/24*1000+1 for r in load('mix.json')['rows']))
    def test_wer(self):
        self.assertEqual(asr.diff('15, turns!', 'fifteen TURNS')['errors'],0)
        self.assertEqual(asr.diff('a c d','a b c')['errors'],2)
        self.assertEqual(asr.diff('', 'a b c')['errors'],3)
        for r in load('asr.json')['rows']:
            d=asr.diff(r['transcript'])
            self.assertEqual(d,{k:r[k]for k in d})
    def test_neighborhoods(self):
        # Use direct pixel MSE over independent arrays to validate the fast diagonal sums.
        rng=np.random.default_rng(660)
        x,y=(rng.integers(0,256,size=(324,12)).astype('float64')for _ in range(2))
        k=frames.distance(x,y)
        ctx=sum(np.roll(k,(n,n),axis=(0,1))/7 for n in range(-3,4))
        scores={'whole':k,'play':k,'context':ctx}
        rows=frames.cases(scores,'release')
        candidates=sorted(range(-12,13),key=lambda n:(abs(n),n))
        for r in rows[::79]:
            base=r['frame']-frames.BEG
            q=base+r['offset']
            window=q if r['pattern']=='series' else base
            clip=x[window-3:window+4].copy()
            clip[3]=x[q]
            val=[np.mean((clip-y[base+d-3:base+d+4])**2)for d in candidates]
            self.assertEqual(r['context'],candidates[int(np.argmin(val))])
    def test_quarantine_bad_calibration(self):
        mono=np.zeros((1280,720),dtype=np.uint8)
        _,_,ok=register.fit(mono,mono)
        self.assertFalse(ok)
        self.assertGreaterEqual(min(register.CENTER)-register.R,register.CUT)
        self.assertLess(max(register.CENTER)+register.R,frames.END)
    def test_site_evidence(self):
        for name in ['frames','registration']:
            report=load(name+'.json')
            self.assertEqual(render.digest(RELEASE/(name+'.csv')),report['csvSha256'])
            self.assertEqual(render.digest(RELEASE/'voyage-en.mp4'),report['dub'])
        self.assertEqual(render.digest(render.HERE/'script.json'),load('asr.json')['script'])

if __name__=='__main__':
    unittest.main(verbosity=2)
