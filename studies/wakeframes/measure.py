"""Score complete, open-loop clips. The reference is available only to the scorer."""

import csv
import hashlib
import io
import json
import sys

import numpy as np

from clips import H, T, W, cfg, fetch, here, render_id
from learn import digest, forward, init, modes, preset, restore, root
from resample import as_byte, remap, roll

methods = tuple(cfg["compare"][:-1] + ["constant", "ablate", "adaptive"])
fixed = methods[:-2]
public = here.parents[1] / "docs/engine/frames"


def read(p):
    return json.loads(p.read_text(encoding="utf8"))


def save(p, a):
    p.parent.mkdir(exist_ok=True, parents=True)
    p.write_bytes(
        json.dumps(a, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf8")
    )


def table(p, rows):
    f = io.StringIO()
    w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
    w.writeheader()
    for item in rows:
        w.writerow({k: round(v, 8) if isinstance(v, float) else v for k, v in item.items()})
    p.write_bytes(f.getvalue().encode())


def checksum(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def inputs():
    init()
    src = {k: read(root / (k + ".json")) for k in ("tuned", "constant", *modes)}
    assert all(c["id"] == render_id for c in src.values())
    assert src["tuned"]["val"] == [i for i, _ in cfg["val"]]
    assert all(
        d["clips"] == [i for i, _ in cfg["train"]] and d["preset"] == preset
        for k, d in src.items()
        if k != "tuned"
    )
    assert src["adaptive"]["zeroLast"] == 0 and src["ablate"]["zeroLast"] == 9
    models = {k: restore(src[k]) for k in modes}
    return src, models


def process(video, src, models, how=methods):
    previous = {name: None for name in how}
    for f in roll(video):
        result = {}
        info = {}
        for name, old in previous.items():
            if name in modes or name == "constant":
                y = f.rgb
                if not f.restart:
                    x, cin = f.features(old, ablate=name == "ablate")
                    if name == "constant":
                        v = np.array(src["constant"]["weights"], dtype="f")
                        y = (cin * v[None, :, None]).sum(axis=1).reshape(H, W, 3)
                    else:
                        y, weights = forward(models[name], x, cin)
                        if name == "adaptive":
                            info = dict(x=x, cin=cin, weights=weights)
            else:
                params = {} if name == "raw" else src["tuned"]["models"][name]["params"]
                y = f.fixed(name, old, params)
            result[name] = as_byte(y)
            previous[name] = result[name].astype("f") / 255
        yield f, result, info


def db(mse):
    return float(10 * np.log10(255**2 / mse))


def diff(old, err, f):
    if f.restart:
        return dict(tracked=0, temporal=None, exposed=0, visible=None)
    e = np.abs(err - remap(old, f.map))
    n = int(f.valid.sum())
    m = int(f.new.sum())
    return dict(
        tracked=n,
        temporal=float(e[f.valid].mean(dtype="d")) if n else None,
        exposed=m,
        visible=float(abs(err[f.new]).mean(dtype="d")) if m else None,
    )


def metrics(cid, kind, src, models):
    old = {}
    video = fetch(cid)
    for f, res, info in process(video, src, models):
        target = video[f.t]["ref"].astype("f")
        for name, x in res.items():
            err = x - target
            mse = float((err**2).mean(dtype="d"))
            vals = diff(old.get(name), err, f)
            old[name] = err
            yield dict(
                clip=cid,
                scene=kind,
                frame=f.t,
                cut=f.cut,
                method=name,
                mse=mse,
                psnr=db(mse),
                mae=float(np.abs(err).mean(dtype="d")),
                **vals,
            )


def pooled(rows, key, count):
    n = sum(r[count] for r in rows)
    return sum(r[count] * (r[key] or 0.0) for r in rows) / n if n else None


def by_clip(rows):
    examples = [r for r in rows if r["frame"] > 0]
    assert len(examples) == T - 1
    mse = float(np.mean([r["mse"] for r in examples]))
    return dict(
        clip=rows[0]["clip"],
        scene=rows[0]["scene"],
        method=rows[0]["method"],
        psnr=db(mse),
        mae=float(np.mean([r["mae"] for r in examples])),
        temporal=pooled(examples, "temporal", "tracked"),
        visible=pooled(examples, "visible", "exposed"),
        tracked=sum(r["tracked"] for r in examples),
        exposed=sum(r["exposed"] for r in examples),
    )


def mean_scores(rows):
    return {
        k: {
            metric: float(np.mean([r[metric] for r in rows if r["method"] == k]))
            for metric in ("psnr", "mae", "temporal", "visible")
        }
        for k in methods
    }


def compare(rows, rival, metric="psnr"):
    a = [r for r in rows if r["method"] == "adaptive"]
    b = [r for r in rows if r["method"] == rival]
    out = []
    for x, y in zip(a, b, strict=True):
        assert x["clip"] == y["clip"] and x.get("frame") == y.get("frame")
        if x.get("frame") == 0 or x.get(metric) is None:
            continue
        d = x[metric] - y[metric]
        out.append(dict(clip=x["clip"], scene=x["scene"], frame=x.get("frame"), delta=d))
    return out


def report(group):
    if group not in ("val", "test"):
        raise ValueError("Use val or test")
    src, models = inputs()
    lock = {k: digest(d) for k, d in src.items()}
    proof = root / "selection.json"
    if group == "test":
        picked = read(proof)
        if picked["inputs"] != lock:
            raise RuntimeError("Rerun validation on these outputs")
    frames = []
    clips = []
    for cid, kind in cfg[group]:
        rows = list(metrics(cid, kind, src, models))
        frames.extend(rows)
        clips.extend(by_clip([r for r in rows if r["method"] == k]) for k in methods)
        print(
            group, cid, kind, " ".join("%5.2f" % r["psnr"] for r in clips[-len(methods) :]), flush=True
        )
    results = mean_scores(clips)
    if group == "val":
        for k, tune in src["tuned"]["models"].items():
            assert abs(results[k]["psnr"] - tune["mean"]) < 1e-5
        winner = max(fixed, key=lambda k: results[k]["psnr"])
        picked = dict(inputs=lock, fixed=list(fixed), best=winner, mean=results)
        save(proof, picked)
    champ = picked["best"]
    allScores = {
        k: mean_scores(
            [r for r in clips if (r["scene"] if r["scene"] in ("visitor", "cut") else "standard") == k]
        )
        for k in ("standard", "cut", "visitor")
        if (k == "standard" or group == "test")
    }
    summary = dict(
        split=group,
        renderer=render_id,
        train=cfg["train"],
        validation=cfg["val"],
        shots=cfg[group],
        width=W,
        height=H,
        length=T,
        methods=list(methods),
        selection=picked,
        mean=results,
        groups=allScores,
        clips=clips,
        fixed={k: d["params"] for k, d in src["tuned"]["models"].items()},
        constant=src["constant"]["weights"],
        params=src["adaptive"]["parameters"],
        history={k: d["train"] for k, d in src.items() if k != "tuned"},
    )
    deltas = compare(frames, champ)
    summary["worst"] = min(deltas, key=lambda o: o["delta"])
    summary["best"] = max(deltas, key=lambda o: o["delta"])
    summary["frameWins"] = sum(1 for r in deltas if r["delta"] > 1e-7)
    summary["frameLosses"] = sum(1 for r in deltas if r["delta"] < -1e-7)
    summary["pairs"] = {k: compare(clips, k) for k in methods if k != "adaptive"}
    save(root / (group + ".json"), summary)
    table(root / (group + "-clips.csv"), clips)
    table(root / (group + "-frames.csv"), frames)
    print("Fixed comparator selected on validation:", champ)
    print("8-bit RGB \tPSNR\tMAE\tTemporal\tExposed")
    for k, r in results.items():
        print(k.ljust(12), " ".join("%8.5f" % v for v in r.values()))
    print(
        "Worst and best delta:",
        summary["worst"],
        summary["best"],
        "wins/losses",
        summary["frameWins"],
        summary["frameLosses"],
    )
    return frames, summary


if __name__ == "__main__":
    report(sys.argv[1])
