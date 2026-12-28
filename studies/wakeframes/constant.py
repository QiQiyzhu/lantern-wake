"""Matched, constant gate with the same fallbacks, recurrence and sampled coordinates."""

import json
from itertools import combinations

import numpy as np
import torch

from learn import cfg, digest, init, preset, render_id, root, sample


def optimum(a, y):
    # Minimize ||Aw-y||^2 over the 5-simplex. Enumerate its 31 non-empty faces,
    # solve a tiny equality-constrained least squares problem on each, reject
    # negative coefficients. No unconstrained clipping of a global optimum.
    g = a.T @ a
    b = a.T @ y
    best = float("inf")
    answer = None
    for n in range(1, len(b) + 1):
        for face in combinations(range(len(b)), n):
            k = list(face)
            matrix = np.ones((n + 1, n + 1))
            matrix[-1, -1] = 0
            matrix[:-1, :-1] = g[np.ix_(k, k)]
            sol = np.linalg.lstsq(matrix, np.r_[b[k], 1.0], rcond=1e-13)[0][:-1]
            if min(sol) < -1.0e-8 or abs(sum(sol) - 1) > 1.0e-6:
                continue
            w = np.zeros_like(b)
            w[k] = np.maximum(0, sol)
            w /= w.sum()
            score = w @ g @ w - 2 * (w @ b)
            if score < best:
                answer = w
                best = score
    assert answer is not None
    return answer


def fit():
    init()
    path = []
    gate = None
    for stage in (0, 1):
        x, c, y = sample(gate, False, stage)
        a = c.numpy().transpose(0, 2, 1).reshape(-1, 5).astype("d")
        z = y.numpy().ravel().astype("d")
        w = optimum(a, z)
        record = dict(stage=stage + 1, weights=w.tolist(), sampledMSE=float(np.mean((a @ w - z) ** 2)))
        path.append(record)
        print(record, flush=True)

        def gate(x, data=w):
            return torch.tensor(data, dtype=torch.float32).expand(len(x), 5)

        del x, c, y, a, z
    return dict(
        mode="constant",
        id=render_id,
        train=path,
        weights=w.tolist(),
        clips=[i for i, _ in cfg["train"]],
        preset=preset,
    )


if __name__ == "__main__":
    root.mkdir(exist_ok=True)
    d = fit()
    (root / "constant.json").write_text(json.dumps(d, separators=(",", ":"), allow_nan=False))
    print("constant", digest(d)[:16])
