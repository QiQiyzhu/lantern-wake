"""CPU-only training of two matched pixel gates. No pretraining. No optimizer state download."""

import hashlib
import json
import math

import numpy as np
import torch
from torch import nn

from clips import H, T, W, cfg, fetch, render_id
from resample import names, quant, roll
from tune import root

tc = cfg["trainConfig"]
modes = ("adaptive", "ablate")
preset = dict(spatial=0.65, mix=0.4, threshold=0.09, limit=0.035)


def init():
    torch.use_deterministic_algorithms(True)
    torch.set_num_threads(1)
    torch.manual_seed(tc["seed"])


def make():
    w = tc["width"]
    return nn.Sequential(
        nn.Linear(len(names), w),
        nn.SiLU(),
        nn.Linear(w, w // 2),
        nn.SiLU(),
        nn.Linear(w // 2, 5),
        nn.Softmax(dim=-1),
    )


def archive(model):
    layers = []
    for p in model:
        if not isinstance(p, nn.Linear):
            continue
        layers.append(dict(weight=p.weight.detach().tolist(), bias=p.bias.detach().tolist()))
    return dict(
        layers=layers,
        names=names,
        activation="SiLU",
        output="softmax",
        parameters=sum(x.numel() for x in model.parameters()),
    )


@torch.no_grad()
def restore(data):
    assert data["names"] == names and data["activation"] == "SiLU" and data["output"] == "softmax"
    model = make()
    expected = [x for x in model if isinstance(x, nn.Linear)]
    assert len(data["layers"]) == len(expected)
    for layer, p in zip(expected, data["layers"], strict=True):
        for key in ("weight", "bias"):
            m = getattr(layer, key)
            a = torch.tensor(p[key], dtype=m.dtype)
            if not torch.isfinite(a).all() or a.shape != m.shape:
                raise ValueError("Invalid weights")
            m.copy_(a)
    assert archive(model) == {k: data[k] for k in archive(model)}
    return model.eval()


def combine(weights, images):
    return (weights.unsqueeze(-1) * images).sum(dim=1)


@torch.no_grad()
def forward(model, x, candidates):
    weights = model(torch.from_numpy(x))
    return combine(weights, torch.from_numpy(candidates)).numpy().reshape(H, W, 3), weights.numpy()


def indices(f, rng):
    n = tc["samplesPerFrame"] // 2
    hard = np.flatnonzero((f.rng > 0.12) | f.edgeid | f.new)
    return np.concatenate([rng.integers(0, W * H, n), rng.choice(hard, n, replace=True)])


def sample(model, ablate, stage):
    # Same training coordinates, order and initial weights in both runs.
    rng = np.random.default_rng(tc["seed"] + stage)
    n = len(cfg["train"]) * (T - 1) * tc["samplesPerFrame"]
    xs = np.empty((n, len(names)), dtype="f")
    cs = np.empty((n, 5, 3), dtype="f")
    ys = np.empty((n, 3), dtype="f")
    r = 0
    for cid, _ in cfg["train"]:
        video = fetch(cid)
        old = None
        for f in roll(video):
            if f.restart:
                assert f.t == 0
                old = f.rgb
                continue
            x, cin = f.features(old, ablate=ablate)
            ids = indices(f, rng)
            t = slice(r, r + len(ids))
            xs[t] = x[ids]
            cs[t] = cin[ids]
            ys[t] = video["ref"][f.t].reshape(-1, 3)[ids].astype("f") / 255
            r += len(ids)
            # Reference samples are targets only. Stage 2 rolls out its own frozen stage-1 gate.
            pred = f.fixed("blend", old, preset) if stage == 0 else forward(model, x, cin)[0]
            old = quant(pred)
    assert r == n
    if ablate:
        assert not xs[:, 15:].any()
    return tuple(map(torch.from_numpy, (xs, cs, ys)))


def fit(ablate):
    init()
    model = make()
    track = []
    g = torch.Generator(device="cpu").manual_seed(tc["seed"] + 23)
    for stage, (epochs, lr) in enumerate(zip(tc["epochs"], tc["lr"], strict=True)):
        model.eval()
        x, c, y = sample(model, ablate, stage)
        n = len(y)
        print("Preparing", "ablate" if ablate else "adaptive", stage + 1, n, flush=True)
        model.train()
        optim = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.001)
        for e in range(epochs):
            total = 0.0
            for ids in torch.randperm(n, generator=g).split(tc["batch"]):
                optim.zero_grad(set_to_none=True)
                out = combine(model(x[ids]), c[ids])
                loss = 1000.0 * torch.mean((out - y[ids]).square())
                loss.backward()
                optim.step()
                total += float(loss.detach()) * len(ids)
            value = total / (n * 1000)
            if not math.isfinite(value):
                raise ValueError("non-finite loss")
            track.append(dict(stage=stage + 1, epoch=e + 1, samples=n, sampledMSE=value))
            print("epoch", e + 1, "sampled mse", round(value * 255**2, 3), flush=True)
        del x, c, y
    return dict(**archive(model), train=track, zeroLast=9 if ablate else 0)


def digest(d):
    return hashlib.sha256(json.dumps(d, separators=(",", ":"), sort_keys=True).encode()).hexdigest()


def train():
    root.mkdir(exist_ok=True)
    for name in modes:
        d = fit(ablate=name == "ablate")
        d.update(id=render_id, mode=name, config=tc, preset=preset, clips=[i for i, _ in cfg["train"]])
        restore(d)
        p = root / (name + ".json")
        p.write_text(json.dumps(d, separators=(",", ":"), allow_nan=False))
        print(name, d["parameters"], digest(d)[:16], flush=True)


if __name__ == "__main__":
    train()
