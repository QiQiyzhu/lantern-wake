"""Lossless 8-bit plates + deliberately quantized geometric inputs for the in-browser probe."""

import csv
import shutil

import cv2
import numpy as np

from clips import H, W, fetch, render_id
from measure import checksum, db, inputs, process, public, read, root, save, table
from resample import G, as_byte

examples = [301, 316, 415, 448]


def pack(f, info):
    if not info:
        return {k: np.zeros((H, W, 3), dtype="u1") for k in ("delta", "flags", "shape")}
    # u,v exact to OpenCV's 1/32-pixel lookup. Signed 12-bit bias 2048.
    vec = (np.rint(f.map * 32) - G * 32).astype("i") + 2048
    assert vec.min() >= 0 and vec.max() < 4096
    u, v = vec[..., 0], vec[..., 1]
    delta = np.stack([u & 255, v & 255, ((u >> 8) << 4) | (v >> 8)], -1).astype("u1")
    # The validity decision is computed before quantization.
    code = f.valid.astype("u1") + 2 * f.in_bounds + 4 * f.identical + 8 * f.edgeid + 16 * f.now
    x = info["x"].reshape(H, W, -1)
    flags = np.stack([code, as_byte(x[..., 15]), as_byte(x[..., 18])], -1).astype("u1")
    shape = as_byte(x[..., [20, 22, 23]])
    return dict(delta=delta, flags=flags, shape=shape)


def webp(p, mosaic):
    ok, blob = cv2.imencode(".webp", mosaic[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 101])
    assert ok and np.array_equal(cv2.imdecode(blob, cv2.IMREAD_COLOR)[..., ::-1], mosaic)
    p.write_bytes(blob.tobytes())


def atlas(name, arr):
    p = public / (name + ".webp")
    q = np.stack(arr).reshape(8, 4, H, W, 3).transpose(0, 2, 1, 3, 4).reshape(8 * H, 4 * W, 3)
    webp(p, q)
    return dict(file=p.name, bytes=p.stat().st_size, sha256=checksum(p))


def main():
    public.mkdir(exist_ok=True, parents=True)
    src, nets = inputs()
    summary = read(root / "test.json")
    assert summary["renderer"] == render_id
    with (root / "test-frames.csv").open() as f:
        lines = list(csv.DictReader(f))
    by = {(int(x["clip"]), int(x["frame"]), x["method"]): x for x in lines}
    info = {}
    probes = []
    for cid in examples:
        v = fetch(cid)
        maps = {k: [] for k in ("raw", "constant", "adaptive", "ref", "delta", "flags", "shape")}
        series = []
        for f, results, aux in process(v, src, nets, ("raw", "constant", "adaptive")):
            target = v[f.t]["ref"]
            row = dict(cut=f.cut, jitter=f.frac.tolist())
            for k, values in results.items():
                q = by[cid, f.t, k]
                psnr = db(np.mean((values.astype("f") - target) ** 2, dtype="d"))
                assert abs(psnr - float(q["psnr"])) < 1.0e-6
                row[k] = round(psnr, 6)
            series.append(row)
            for k, a in dict(**results, ref=target, **pack(f, aux)).items():
                maps[k].append(a)
            if cid == 301 and f.t == 12:
                webp(public / "poster.webp", results["adaptive"])
            if aux:
                for j in (1011, 13751, 18719, 23700, 27821):
                    probes.append(
                        dict(
                            clip=cid,
                            t=f.t,
                            index=j,
                            x=aux["x"][j].tolist(),
                            weights=aux["weights"][j].tolist(),
                            candidates=aux["cin"][j].tolist(),
                            y=results["adaptive"].reshape(-1, 3)[j].tolist(),
                        )
                    )
        records = {k: atlas(str(cid) + "-" + k, a) for k, a in maps.items()}
        info[cid] = dict(series=series, images=records)
        print(cid, sum(r["bytes"] for r in records.values()), flush=True)
    save(root / "probes.json", probes)
    save(
        public / "index-data.json",
        dict(
            plates=info,
            score=summary,
            gauss=cv2.getGaussianKernel(3, 0.665).ravel().tolist(),
            follow=[read(root / ("start-" + k + ".json")) for k in ("select", "repeat")],
        ),
    )
    for k in (
        "adaptive.json",
        "ablate.json",
        "test-frames.csv",
        "test-clips.csv",
        "val-clips.csv",
        "constant.json",
        "start-repeat.csv",
        "start-select.csv",
    ):
        shutil.copyfile(root / k, public / k)
    g = src["tuned"]
    rows = [
        dict(
            method=r["method"],
            **{k: r["params"].get(k, "") for k in ("mix", "limit", "threshold", "spatial")},
            **{"shot" + str(i): v for i, v in zip(g["val"], r["scores"], strict=True)},
            meanPSNR=r["mean"],
        )
        for r in g["grid"]
    ]
    table(public / "grid.csv", rows)


if __name__ == "__main__":
    main()
