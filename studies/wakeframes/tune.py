"""Select fixed filters on validation only. See protocol.json for the complete grid."""

import itertools
import json

import numpy as np

from clips import cfg, fetch, here, render_id
from resample import quant, roll

root = here / ".runs"


def grid():
    g = cfg["grid"]
    for method in ("still", "warp"):
        for m in g["mix"]:
            yield method, dict(mix=m)
    for m, r, d in itertools.product(g["mix"], g["limit"], g["threshold"]):
        yield "guard", dict(mix=m, threshold=d, limit=r)
    for a in g["spatial"]:
        yield "spatial", dict(spatial=a)
    for a, b in itertools.product(g["fixedPair"], g["fixedPair"]):
        # Ratio 1.0 never uses a new accepted sample. Keep it as a negative control.
        yield "blend", dict(spatial=a, mix=b, threshold=0.09, limit=0.035)


def tune():
    rows = [{"method": name, "params": p, "scores": []} for name, p in grid()]
    for seed, _ in cfg["val"]:
        v = fetch(seed)
        old = [None] * len(rows)
        s = np.zeros(len(rows))
        for f in roll(v):
            gt = v["ref"][f.t].astype("f") / 255
            for i, row in enumerate(rows):
                x = quant(f.fixed(row["method"], old[i], row["params"]))
                if f.t:
                    s[i] += np.mean((x - gt) ** 2, dtype="d")
                old[i] = x
        for r, score in zip(rows, -10 * np.log10(s / (len(v) - 1)), strict=True):
            r["scores"].append(float(score))
        print("validation", seed, flush=True)
    out = {}
    for row in rows:
        row["mean"] = float(np.mean(row["scores"]))
        k = row["method"]
        if k not in out or row["mean"] > out[k]["mean"]:
            out[k] = row
    return {"id": render_id, "val": [i for i, _ in cfg["val"]], "models": out, "grid": rows}


if __name__ == "__main__":
    root.mkdir(exist_ok=True)
    a = tune()
    (root / "tuned.json").write_text(json.dumps(a, indent=1))
    for k, r in a["models"].items():
        print(k, r["params"], round(r["mean"], 4))
