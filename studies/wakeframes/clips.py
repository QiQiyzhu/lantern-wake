"""Read the isolated mesh-rendering process. Cache keys include both renderer and assets."""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np

here = Path(__file__).resolve().parent
source = here / "render.mjs"
cfg = json.loads((here / "protocol.json").read_text(encoding="utf-8"))
W, H, T = cfg["width"], cfg["height"], cfg["frames"]
groups = {k: cfg[k] for k in ("train", "val", "test")}
catalog = {i: (g, kind) for g, rows in groups.items() for i, kind in rows}
assert len(catalog) == sum(map(len, groups.values()))
assert set(x for _, x in groups["train"]).isdisjoint({"visitor", "cut"})
assert len(set(map(tuple, cfg["jitter16"]))) == 8
assert (np.mean(cfg["jitter16"], axis=0) == 8).all()
assert (np.array(cfg["jitter16"]) % 2 == 1).all()  # Disjoint from centers of 4x4 reference.
inputs = (
    source,
    here / "protocol.json",
    here.parent.parent / "docs/helm/craft.js",
    here.parent.parent / "docs/helm/engine.js",
    here.parent.parent / "docs/lib/sea.js",
)
render_id = hashlib.sha256(b"".join(p.read_bytes() for p in inputs)).hexdigest()
cache = Path(os.environ.get("LW_FRAMES_CACHE", here / ".cache")) / render_id[:14]
layout = np.dtype(
    [
        ("header", "<f4", (6,)),
        ("obs", "u1", (H, W, 3)),
        ("ref", "u1", (H, W, 3)),
        ("id", "u1", (H, W)),
        ("normal", "u1", (H, W, 3)),
        ("z", "<f4", (H, W)),
        ("pz", "<f4", (H, W)),
        ("motion", "<f4", (H, W, 2)),
    ]
)


def generate(i: int, n=T, spp_side=None, first=0):
    assert i in catalog and n > 0 and first + n <= T
    args = ["node", str(source), str(i), str(n), str(spp_side or cfg["reference"]), str(first)]
    result = subprocess.run(args, cwd=here, check=True, capture_output=True)
    if len(result.stdout) != layout.itemsize * n:
        raise ValueError("Unexpected frame size")
    a = np.frombuffer(result.stdout, layout)
    verify(a, i, first)
    return a


def verify(v, i, first=0):
    n = len(v)
    assert v.dtype == layout
    assert np.array_equal(v["header"][:, 0], np.arange(first, first + n))
    assert np.count_nonzero(v["header"][:, 1]) == int(
        catalog[i][1] == "cut" and first <= T // 2 < first + n
    )
    for k in ("z", "pz", "motion", "header"):
        assert np.isfinite(v[k]).all()
    if first == 0:
        assert abs(v["motion"][0]).max() < 1e-4 and abs(v["z"][0] - v["pz"][0]).max() < 1e-4
    jitter = np.asarray(cfg["jitter16"]) / 16 - 0.5
    assert np.array_equal(v["header"][:, 2:4], jitter[(i + np.arange(first, first + n)) % len(jitter)])
    assert np.array_equal(
        v["header"][:, 4:6], jitter[(i + np.maximum(0, np.arange(first, first + n) - 1)) % len(jitter)]
    )
    assert (v["id"] <= 10).all() and v["obs"].std() > 8


def fetch(i: int):
    cache.mkdir(parents=True, exist_ok=True)
    p = cache / f"{i}.npy"
    if not p.is_file():
        data = generate(i)
        with tempfile.NamedTemporaryFile(dir=cache, suffix=".partial", delete=False) as f:
            np.save(f, data, allow_pickle=False)
        os.replace(f.name, p)
    v = np.load(p, mmap_mode="r", allow_pickle=False)
    if len(v) != T:
        raise ValueError("Incomplete clip")
    verify(v, i)
    return v


if __name__ == "__main__":
    import sys
    import time
    from concurrent.futures import ThreadPoolExecutor

    def check(i):
        s = time.time()
        q = fetch(i)
        return (i, catalog[i], round(time.time() - s, 1), int(np.mean(q["id"] == 1) * 10000))

    with ThreadPoolExecutor(max_workers=2) as pool:
        for result in pool.map(
            check, [i for part in (sys.argv[1:] or groups.keys()) for i, _ in groups[part]]
        ):
            print(result, flush=True)
