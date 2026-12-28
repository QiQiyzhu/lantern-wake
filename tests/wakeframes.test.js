import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../docs/helm/engine.js';
import { cfg, record, shot, render } from '../studies/wakeframes/render.mjs';
const { width: W, height: H, frames: T } = cfg;
test('wakeframes: held cameras, held meshes and distinct jitter points', () => {
  assert.equal(new Set([...cfg.train, ...cfg.val, ...cfg.test].map((e) => e[0])).size, 32);
  assert.equal(new Set(cfg.jitter16.map((x) => x.join())).size, 8);
  assert.ok(cfg.jitter16.flat().every((x) => x % 2 === 1));
  for (const [s, k] of [...cfg.train, ...cfg.val]) {
    assert.ok(!['cut', 'visitor'].includes(k));
    assert.ok(!shot(s, k, 0).list.some((x) => x.id >= 9));
  }
  assert.equal(shot(448, 'visitor', 0).list.filter((x) => x.id >= 9).length, 2);
  for (let i = 0; i < T; i++) assert.equal(shot(415, 'cut', i).cut, i === 16);
});
test('wakeframes: exact rigid reprojection and previous depth from inverse unprojection', () => {
  const ids = new Set();
  let count = 0;
  for (const [s, k] of cfg.val) {
    for (const t of [1, 12, 22]) {
      const a = shot(s, k, t),
        b = shot(s, k, t - 1),
        out = render(a, b);
      const toPrev = new Map([[0, b.cam.view.clone().multiply(a.cam.view.clone().invert())]]);
      for (const obj of a.list) {
        const before = b.list.find((v) => v.id === obj.id);
        const fromWorld = a.cam.view.clone().multiply(obj.transform).invert();
        toPrev.set(obj.id, b.cam.view.clone().multiply(before.transform).multiply(fromWorld));
      }
      for (let i = 1; i < W * H; i += 7) {
        const x = (i % W) + 0.5 + a.j[0],
          y = Math.floor(i / W) + 0.5 + a.j[1],
          id = out.id[i];
        const p = new Vector3(x, y, out.z[i]).applyMatrix4(toPrev.get(id));
        assert.ok(Math.abs(p.x - x - out.flow[2 * i]) < 2e-5);
        assert.ok(Math.abs(p.y - y - out.flow[2 * i + 1]) < 2e-5);
        assert.ok(Math.abs(p.z - out.pz[i]) < 2e-6);
        ids.add(id);
        count++;
      }
    }
  }
  assert.ok(count > 94000);
  assert.ok(ids.has(0) && ids.has(1) && ids.has(2) && ids.size >= 7);
});
test('wakeframes: sampling density changes only the offline target', () => {
  const a = record(104, 'pass', 12, 2),
    b = record(104, 'pass', 12, 4);
  for (const key in a) if (key !== 'ref') assert.deepEqual(a[key], b[key]);
  assert.notDeepEqual(a.ref, b.ref);
  assert.throws(() => record(104, 'pass', 12, 1));
});
