"""Run the locally built C++ library on the same inputs and compare raw logits."""
from pathlib import Path
from ctypes import CDLL,c_int,c_double,c_ubyte,POINTER,memmove,string_at,addressof
from time import perf_counter_ns
from statistics import median
from sys import platform,argv,byteorder
import json
out=Path(argv[1] if len(argv)>1 else 'build/relay').resolve()
if not __debug__:raise SystemExit("Run without -O to keep input and host checks active.")
assert byteorder=='little'
m=CDLL(str(out/('relay.dll' if platform=='win32' else 'relay.dylib' if platform=='darwin' else 'relay.so')))
m.inputs.restype=POINTER(c_ubyte)
m.outputs.restype=POINTER(c_double)
m.weights.restype=POINTER(c_double)
m.prepare.argtypes=[c_int]
m.run.argtypes=[c_int,c_int,c_int]
p=(out/'weights.bin').read_bytes()
x=(out/'features.bin').read_bytes()
n=19618
assert m.capacity()==20480 and len(p)==2529*8 and len(x)==n*44
assert m.run(1,0,1)<0
memmove(m.weights(),p,len(p))
memmove(m.inputs(),x,len(x))
assert m.prepare(n)==n
ptr=addressof(m.outputs().contents)
for k in range(5):
    ref=(out/f'values-{k}.bin').read_bytes()
    for b in [n,257,17,1]:
        for i in range(0,n,b):
            length=min(b,n-i)
            assert m.run(k,i,length)==length
        actual=string_at(ptr,8*n)
        if actual!=ref:raise AssertionError((k,b,'host vs. WebAssembly mismatch'))
assert m.run(2,n-1,2)<0 and m.run(3,-1,2)<0
timings=[[] for _ in range(4)]
for cycle in range(23):
    for j in range(4):
        k=(j+cycle)%4
        t=perf_counter_ns()
        r=m.run(k,0,n)
        elapsed=perf_counter_ns()-t
        assert r==n
        if cycle>=2:timings[k].append(elapsed/1.e6)
print(f'Host verified {n*5:,} logits x 4 chunk sizes. Median ms',*[round(median(t),3) for t in timings])
(out/'host-times.json').write_text(json.dumps(timings)+'\n',encoding='utf-8')
