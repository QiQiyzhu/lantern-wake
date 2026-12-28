"""Checks that do not consume test labels."""

import unittest as u

import numpy as np

from clips import H, W, catalog, cfg, fetch, generate
from constant import optimum
from learn import archive, forward, init, make, restore
from measure import db, diff, inputs, process, root
from resample import Frame, names, observation, quant, remap, roll
from tune import grid


class GuardTests(u.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.v = fetch(103)

    def test_disjoint(self):
        self.assertEqual(len(catalog), 32)
        self.assertEqual(len(list(grid())), 81)
        self.assertEqual([len(cfg[k]) for k in ("train", "val", "test")], [16, 6, 10])
        self.assertTrue(
            all(name not in ("cut", "visitor") for s in ("train", "val") for _, name in cfg[s])
        )

    def test_replay(self):
        a = self.v[2:4]
        self.assertEqual(a.tobytes(), generate(103, 2, first=2).tobytes())
        b = generate(103, 2, spp_side=2, first=2)
        for k in observation(a):
            self.assertTrue(np.array_equal(a[k], b[k]))
        self.assertFalse(np.array_equal(a["ref"], b["ref"]))

    def test_no_labels(self):
        a = observation(self.v[2])
        with self.assertRaises(AssertionError):
            Frame(dict(a, ref=self.v["ref"][2]), a)
        with self.assertRaises(AssertionError):
            Frame(a, dict(a, ref=None))

    def test_surface_guard(self):
        a = {k: np.array(v) for k, v in observation(self.v[0]).items()}
        b = {k: v.copy() for k, v in a.items()}
        # Frame 0 is never reprojected. Floating-point roundoff on a border
        # (e.g. -1e-14) can fall outside, so build an exact stationary fixture.
        self.assertLess(float(abs(a["motion"]).max()), 1.0e-7)
        self.assertTrue(Frame(a, b).valid[1:-1, 1:-1].all())
        a["motion"].fill(0)
        a["header"][0] = 1
        self.assertTrue(Frame(a, b).valid.all())
        b["id"][7, 18] = 127
        b["z"][10, 12] += 0.11
        b["z"][45, 20] += 0.03
        b["normal"][42, 20] = 255 - b["normal"][42, 20]
        a["motion"][45, 3] = [-5, 0]
        f = Frame(a, b)
        self.assertFalse(f.identical[7, 18])
        self.assertFalse(f.valid[10, 12])
        self.assertTrue(f.valid[45, 20])
        self.assertFalse(f.allow(0.025)[45, 20])
        self.assertAlmostEqual(f.aligned[42, 20], 0.0)
        self.assertFalse(f.valid[45, 3])
        self.assertEqual(int(f.new.sum()), 2)
        x, c = f.features(np.zeros_like(f.rgb))
        self.assertTrue(np.array_equal(c[~f.valid.ravel(), 3], c[~f.valid.ravel(), 1]))
        self.assertTrue(np.array_equal(c[~f.valid.ravel(), 4], c[~f.valid.ravel(), 1]))

    def test_features(self):
        a, b = iter(list(roll(self.v[:2])))
        x, c = b.features(a.rgb)
        blank, d = b.features(a.rgb, ablate=True)
        self.assertTrue(np.array_equal(c, d))
        self.assertTrue(np.array_equal(x[:, :15], blank[:, :15]))
        self.assertFalse(blank[:, 15:].any())
        self.assertEqual(x.shape, (W * H, len(names)))
        self.assertTrue(x.min() >= 0 and x.max() <= 1)
        self.assertTrue(c.min() >= 0 and c.max() <= 1)

    def test_solve(self):
        np.testing.assert_allclose(
            optimum(np.eye(5), np.array([2.0, 0.2, 0.5, 0.1, 0.2])), [1, 0, 0, 0, 0], atol=1e-10
        )
        np.testing.assert_allclose(
            optimum(np.eye(5), np.array([0.2, 0.3, 0, 0.2, 0.3])), [0.2, 0.3, 0, 0.2, 0.3], atol=1e-10
        )

    def test_transport(self):
        self.assertAlmostEqual(db(255**2), 0)
        self.assertAlmostEqual(db(25.5**2), 20)
        z = np.zeros((H, W, 3), "f")
        f = next(roll(self.v))
        self.assertIsNone(diff(None, z, f)["temporal"])
        f = Frame(observation(self.v[3]), observation(self.v[2]))
        same = diff(z + 11, z + 11, f)
        self.assertAlmostEqual(same["temporal"], 0, 5)
        self.assertAlmostEqual(same["visible"], 11, 5)
        self.assertAlmostEqual(diff(z + 11, z + 8, f)["temporal"], 3, 5)
        old = self.v["obs"][3].astype("f")
        self.assertAlmostEqual(diff(old, remap(old, f.map), f)["temporal"], 0, 6)

    def test_network(self):
        init()
        a = make().eval()
        state = archive(a)
        self.assertEqual(state["parameters"], 965)
        b = restore(state)
        f, g = iter(list(roll(self.v[:2])))
        x, c = g.features(f.rgb)
        yy, w = forward(a, x, c)
        y2, w2 = forward(b, x, c)
        self.assertTrue(np.array_equal(y2, yy))
        self.assertTrue(np.array_equal(w2, w))
        np.testing.assert_allclose(w.sum(axis=1), 1.0, atol=1e-6)
        self.assertLessEqual(float((yy.reshape(-1, 3) - c.max(axis=1)).max()), 1e-6)
        self.assertLessEqual(float((c.min(axis=1) - yy.reshape(-1, 3)).max()), 1e-6)
        self.assertTrue(np.array_equal(quant(yy), quant(quant(yy))))

    @u.skipUnless((root / "ablate.json").is_file(), "first run the training steps")
    def test_cut_and_intervention(self):
        src, models = inputs()
        q = self.v[:5].copy()
        q["header"][3, 1] = 1
        original = list(process(q, src, models))
        q["ref"][:] = 255 - q["ref"]
        changed = list(process(q, src, models))
        for (_, r, _), (_, s, _) in zip(original, changed, strict=True):
            for k in r:
                self.assertTrue(np.array_equal(r[k], s[k]))
        q["obs"][:3] = 255 - q["obs"][:3]
        changed = list(process(q, src, models))
        for t in (3, 4):
            for k, r in original[t][1].items():
                self.assertTrue(np.array_equal(r, changed[t][1][k]))
        self.assertTrue(np.array_equal(original[3][1]["adaptive"], q["obs"][3]))
        self.assertEqual(original[3][2], {})


if __name__ == "__main__":
    u.main()
