"""Numerical comparison using the shipping packs. The JS process has no supersample input."""

import json
import subprocess

import cv2
import numpy as np

from clips import H, T, W, here
from measure import checksum, public, read, save, table


def decoded(fn):
    a = cv2.imdecode(np.frombuffer(fn.read_bytes(), dtype="u1"), cv2.IMREAD_COLOR)
    return a[..., ::-1].reshape(8, H, 4, W, 3).transpose(0, 2, 1, 3, 4).reshape(T, H, W, 3)


def validate():
    rows = []
    docs = read(public / "index-data.json")
    for cid, item in docs["plates"].items():
        files = item["images"]
        assert all(checksum(public / f["file"]) == f["sha256"] for f in files.values())
        buff = b"".join(
            decoded(public / files[k]["file"]).tobytes()
            for k in ("raw", "adaptive", "delta", "flags", "shape")
        )
        proc = subprocess.run(["node", str(here / "check.mjs"), cid], input=buff, capture_output=True)
        if proc.returncode:
            raise RuntimeError(proc.stderr.decode("utf8", "replace"))
        stats = json.loads(proc.stdout)
        rows += stats["rows"]
        print(cid, len(rows), flush=True)
    info = dict(
        frames=len(rows), channels=len(rows) * W * H * 3, compared=stats["count"], weights=stats["peak"]
    )
    for key in ("one", "roll"):
        info[key] = float(np.mean([r[key] for r in rows]))
        info[key + "Worst"] = max(r[key] for r in rows)
    for key in ("peak", "rollPeak"):
        info[key] = max(r[key] for r in rows)
    for key in ("different", "rollDifferent"):
        info[key] = sum(r[key] for r in rows)
    print(info)
    if info["oneWorst"] > 0.02 or info["rollWorst"] > 0.05:
        raise RuntimeError("Error budget exceeded")
    table(public / "port.csv", rows)
    save(public / "port.json", info)


if __name__ == "__main__":
    validate()
