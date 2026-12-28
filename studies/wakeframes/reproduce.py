"""Build the full Wake Frames study and overwrite the generated study data in docs/engine/frames."""
from pathlib import Path
import subprocess
import sys
import time

here = Path(__file__).resolve().parent


def run(*args):
    print('> ', *args, flush=True)
    t = time.monotonic()
    cmd = list(args) if args[0] == 'node' else [sys.executable, *args]
    subprocess.run(cmd, cwd=here, check=True)
    print('Finished in %.1fs' % (time.monotonic() - t), flush=True)


if __name__ == '__main__':
    run('node', '--test', '../../tests/wakeframes.test.js')
    run('clips.py', 'train', 'val')
    run('tune.py')
    run('learn.py')
    run('constant.py')
    run('-m', 'unittest', '-v', 'test_frames')
    run('measure.py', 'val')
    run('clips.py', 'test')
    run('measure.py', 'test')
    run('start.py', 'select')
    run('start.py', 'repeat')
    run('pack.py')
    run('check.py')
