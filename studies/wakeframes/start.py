"""A second, explicitly post-hoc experiment on starting and resetting the stream.
No changes to the first table. Pick the warm start on the original validation clips,
freeze the choice, then use twelve fresh seeds. The fitted network is unchanged.
"""

import subprocess
import sys

import numpy as np

from clips import T, catalog, cfg, fetch, here, layout, render_id, verify
from learn import forward
from measure import checksum, db, inputs, read, root, save, table
from resample import as_byte, roll

rules = ("raw", "center", "soft", "spatialGate")

fresh = read(here / "reset.json")


def follow_clip(cid):
    args = ["node", str(here / "repeat.mjs"), str(cid)]
    q = subprocess.run(args, capture_output=True, check=True)
    v = np.frombuffer(q.stdout, dtype=layout)
    assert len(v) == T
    verify(v, cid)
    return v


def score(cid, kind, gate):
    v = follow_clip(cid) if catalog[cid][0] == "repeat" else fetch(cid)
    old = {}
    rows = []
    start = None
    for f in roll(v):
        if f.restart:
            start = f.t
        for k in rules:
            if f.restart:
                if k == "raw":
                    y = f.rgb
                elif k == "center":
                    y = f.center
                elif k == "soft":
                    y = f.soft
                elif k == "spatialGate":
                    # No history is ever imported across a cut. Simulate absent history
                    # and neutral features for the current sample.
                    exists = f.valid
                    f.valid = np.zeros_like(exists)
                    x, c = f.features(f.rgb)
                    f.valid = exists
                    x[:, 15:19] = 0
                    x[:, 21:] = 0
                    y = forward(gate, x, c)[0]
            else:
                y = forward(gate, *f.features(old[k]))[0]
            out = as_byte(y)
            old[k] = out.astype("f") / 255
            mse = float(np.mean((out.astype("f") - v["ref"][f.t]) ** 2, dtype="d"))
            rows.append(
                dict(clip=cid, scene=kind, frame=f.t, age=f.t - start, rule=k, mse=mse, psnr=db(mse))
            )
    return rows


def summarize(rows, k):
    lines = [r for r in rows if r["rule"] == k]
    cids = sorted({r["clip"] for r in lines})

    def mean(f):
        return float(
            np.mean(
                [db(np.mean([r["mse"] for r in lines if r["clip"] == cid and f(r)])) for cid in cids]
            )
        )

    return dict(
        first=mean(lambda r: r["age"] == 1),
        reset=mean(lambda r: r["age"] == 0),
        clip=mean(lambda r: r["frame"] > 0),
        later=mean(lambda r: r["age"] > 1),
    )


def main(which):
    assert which in ("select", "repeat")
    assert not set(catalog) & {k for k, _ in fresh}
    assert len(set(k for k, _ in fresh)) == 12
    src, models = inputs()
    hashes = dict(
        render=render_id,
        fit=checksum(root / "adaptive.json"),
        first_test=checksum(root / "test.json"),
        repeat=checksum(here / "repeat.mjs"),
        rules=checksum(here / "start.py"),
    )
    if which == "select":
        setlist = cfg["val"]
    else:
        pick = read(root / "start-select.json")
        assert pick["frozen"] == hashes and list(map(list, fresh)) == pick["fresh"]
        setlist = fresh
        catalog.update({i: ("repeat", k) for i, k in fresh})
    rows = []
    for cid, kind in setlist:
        rows += score(cid, kind, models["adaptive"])
        print(which, cid, flush=True)
    by = {k: summarize(rows, k) for k in rules}
    choice = max(rules, key=lambda k: by[k]["first"]) if which == "select" else pick["choice"]
    paired = []
    for base, alt in zip(
        *([r for r in rows if r["rule"] == k and r["age"] == 1] for k in ("raw", choice)), strict=True
    ):
        paired.append(
            dict(
                clip=base["clip"],
                scene=base["scene"],
                frame=base["frame"],
                change=alt["psnr"] - base["psnr"],
            )
        )
    summary = dict(
        frozen=hashes, source=which, fresh=fresh, choice=choice, scores=by, transitions=paired
    )
    for k, x in by.items():
        print(k, x)
    print("choice", choice, "wins", sum(r["change"] > 0 for r in paired), "/", len(paired))
    save(root / ("start-" + which + ".json"), summary)
    table(root / ("start-" + which + ".csv"), rows)


if __name__ == "__main__":
    main(sys.argv[1])
