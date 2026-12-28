"""Build both WebAssembly targets. Optionally build a host library for the cross-check."""
from pathlib import Path
from subprocess import run
from sys import argv,platform
from hashlib import sha256
import os
here=Path(__file__).resolve().parent
out=Path(argv[1] if len(argv)>1 else 'build/relay').resolve()
out.mkdir(exist_ok=True,parents=True)
cc=[os.environ.get('ZIG','zig'),'c++']
common=['-std=c++17','-O3','-fno-exceptions','-fno-rtti','-ffp-contract=off','-ffreestanding','-nostdlib','-fno-stack-protector','-Wall','-Wextra','-Werror','-fno-builtin','-g0']
for vector in (False,True):
    obj=out/('lanes.wasm' if vector else 'core.wasm')
    flags=['-msimd128'] if vector else []
    args=cc+['-target','wasm32-freestanding']+common+flags+['-Wl,--no-entry','-Wl,--export-memory','-Wl,--strip-all','kernel.cpp','-o',str(obj)]
    run(args,cwd=here,check=True)
    print(obj.name,obj.stat().st_size,sha256(obj.read_bytes()).hexdigest())
if '--native' in argv:
    if platform=='win32':
        lib=out/'relay.dll'
        flags=['-target','x86_64-windows-msvc','-shared','-DRELAY_STANDALONE_DLL']
    elif platform=='darwin':
        lib=out/'relay.dylib'
        flags=['-shared','-fPIC']
    else:
        lib=out/'relay.so'
        flags=['-shared','-fPIC']
    run(cc+flags+common+['-Wno-unused-command-line-argument','kernel.cpp','-o',str(lib)],cwd=here,check=True)
    print(lib.name,lib.stat().st_size)
