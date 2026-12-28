"""Reference-free frame operations. The held supersample is never passed to this module."""

from __future__ import annotations

import cv2
import numpy as np

from clips import H, W

cv2.setNumThreads(1)
cv2.ocl.setUseOpenCL(False)
G = np.stack(np.meshgrid(np.arange(W, dtype="f"), np.arange(H, dtype="f")), axis=-1)
Y, X = np.mgrid[:H, :W]


def observation(a):
    return {k: a[k] for k in ("header", "obs", "motion", "id", "normal", "z", "pz")}


def require(x):
    assert "ref" not in x


def remap(v, p, near=False):
    return cv2.remap(
        v, p, None, cv2.INTER_NEAREST if near else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE
    )


def as_byte(a):
    return np.rint(a.clip(0, 1) * 255).astype("u1")


def quant(a):
    return as_byte(a).astype("f") / 255


def avg(a):
    return (a[..., 0] + a[..., 1] + a[..., 2]) / 3


def l1(a, b):
    return avg(abs(a - b))


def luma(a):
    return a[..., 0] * 0.22 + a[..., 1] * 0.71 + a[..., 2] * 0.07


def collect(i):
    return i.reshape(-1, *i.shape[2:])


def grad(v):
    return cv2.dilate(v, None) - cv2.erode(v, None)


def inf(a):
    return np.clip(a, 0, 1)


class Frame:
    """All reconstruction inputs, in the current frame's pixel coordinate system."""

    def __init__(self, a, old):
        require(a)
        require(old)
        t, cut, *_ = a["header"]
        self.t = int(t)
        self.cut = bool(cut)
        self.restart = self.cut or self.t == 0
        self.frac = a["header"][2:4]
        pj = a["header"][4:6]
        self.rgb = a["obs"].astype("f") / 255
        self.motion = a["motion"]
        self.map = G + a["motion"]
        # Map current jittered geometry to previous jittered center samples.
        center = self.map + (self.frac - pj)

        def active(p):
            return (p[..., 0] >= 0) & (p[..., 0] <= W - 1) & (p[..., 1] >= 0) & (p[..., 1] <= H - 1)

        self.in_bounds = active(center) & active(self.map)
        self.identical = remap(old["id"], center, True) == a["id"]
        self.dz = abs(remap(old["z"], center, True) - a["pz"])
        self.normal = a["normal"].astype("f") / 127.5 - 1
        self.oldn = remap(old["normal"], center, True).astype("f") / 127.5 - 1
        self.aligned = inf((self.normal * self.oldn).sum(axis=-1))
        self.edgeid = grad(a["id"]) != 0
        self.depth_range = grad(a["z"])
        self.now = a["id"]
        self.valid = self.allow(0.09)
        self.new = self.in_bounds & ~self.valid
        self.center = remap(self.rgb, G - self.frac)
        self.smooth = cv2.GaussianBlur(self.rgb, (3, 3), 0.665, borderType=cv2.BORDER_REPLICATE)
        self.min = cv2.erode(self.rgb, None)
        self.max = cv2.dilate(self.rgb, None)
        self.rng = avg(self.max - self.min)
        self.soft = self.center * 0.65 + self.smooth * 0.35

    def allow(self, threshold):
        return self.in_bounds & self.identical & (self.dz < threshold)

    def bound(self, h, r):
        return np.minimum(self.max + r, np.maximum(self.min - r, h))

    def predict(self, old):
        return remap(old, self.map)

    def fixed(self, method, old, params):
        if method == "raw":
            return self.rgb
        if method == "spatial":
            return mix(self.rgb, self.soft, params["spatial"])
        if self.restart:
            return self.rgb
        if method == "still":
            return mix(self.rgb, old, params["mix"])
        warped = self.predict(old)
        if method == "warp":
            return mix(self.rgb, warped, self.in_bounds * params["mix"])
        if method == "guard":
            valid = self.allow(params["threshold"])
            return mix(self.rgb, self.bound(warped, params["limit"]), valid * params["mix"])
        if method == "blend":
            x = mix(self.rgb, self.soft, params["spatial"])
            return mix(
                x, self.bound(warped, params["limit"]), self.allow(params["threshold"]) * params["mix"]
            )
        raise KeyError(method)

    def features(self, old, ablate=False):
        """Per-pixel, five RGB candidates. A guard substitutes the bilinear estimate for invalid history."""
        h = self.predict(old)
        c = self.bound(h, 0)
        v = self.valid[..., None]
        hp = np.where(v, h, self.center)
        cp = np.where(v, c, self.center)
        candidates = np.stack((self.rgb, self.center, self.smooth, hp, cp), axis=2)

        def dot(w):
            return abs(luma(self.rgb) - luma(w))

        jx, jy = map(float, self.frac)
        u, w = self.motion[..., 0], self.motion[..., 1]
        intensity = luma(self.rgb)
        xgrad = np.abs(cv2.Sobel(intensity, -1, 1, 0, ksize=1))
        ygrad = np.abs(cv2.Sobel(intensity, -1, 0, 1, ksize=1))
        core = [
            inf(self.rng * 3),
            inf(l1(hp, cp) * 6),
            inf(l1(self.rgb, self.center) * 6),
            inf(l1(self.rgb, self.smooth) * 6),
            inf(l1(self.rgb, hp) * 5),
            inf(l1(self.center, hp) * 5),
            inf(l1(self.smooth, hp) * 5),
            inf(l1(self.center, self.smooth) * 7),
            inf(dot(cp) * 5),
            inf(xgrad * 3),
            inf(ygrad * 3),
            np.full_like(u, abs(jx) * 2),
            np.full_like(u, abs(jy) * 2),
            inf(l1(self.rgb, self.max) * 3),
            inf(l1(self.rgb, self.min) * 3),
        ]
        geo = [
            inf(self.dz * 10),
            self.identical,
            self.in_bounds,
            self.aligned,
            self.edgeid,
            inf(self.depth_range * 5),
            inf(np.hypot(u, w) / 10),
            abs(u - np.rint(u)) * 2,
            abs(w - np.rint(w)) * 2,
        ]
        # Identical layer sizes and initialization in the ablation.
        a = np.stack(core + geo, axis=-1).astype("f")
        if ablate:
            a[..., len(core) :] = 0
        return collect(a), collect(candidates)


def mix(a, b, r):
    w = np.asarray(r, dtype=np.float32)
    if w.ndim == 2:
        w = w[..., None]
    return a + (b - a) * w


def roll(clip):
    for t in range(len(clip)):
        yield Frame(observation(clip[t]), observation(clip[max(t - 1, 0)]))


names = [
    "range RGB",
    "history clamp delta",
    "sample vs centered",
    "sample vs smooth",
    "sample vs history",
    "centered vs history",
    "smooth vs history",
    "centered vs smooth",
    "luma vs clipped",
    "gradient X",
    "gradient Y",
    "abs jitter X",
    "abs jitter Y",
    "to local max",
    "to local min",
    "depth mismatch",
    "same object",
    "in frame",
    "normal cosine",
    "silhouette",
    "depth span",
    "speed",
    "fractional dx",
    "fractional dy",
]
