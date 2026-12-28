import test from 'node:test';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { compile, W, H, N, compare, estimator } from '../docs/engine/frames/probe.js';

const dir = new URL('../docs/engine/frames/', import.meta.url);
const raw = (k) => readFileSync(new URL(k, dir));
const read = (k) => JSON.parse(raw(k));
const { plates, score: s, follow } = read('index-data.json');
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const rows = (name) => {
  const [header, ...lines] = raw(name)
    .toString()
    .trim()
    .split(/\r?\n/)
    .map((x) => x.split(','));
  return lines.map((r) => Object.fromEntries(header.map((key, i) => [key, r[i]])));
};
test('frames release: fresh assets, independent reference and post-hoc split', () => {
  const list = [
    'render.mjs',
    'protocol.json',
    '../../docs/helm/craft.js',
    '../../docs/helm/engine.js',
    '../../docs/lib/sea.js',
  ];
  assert.equal(
    s.renderer,
    digest(
      Buffer.concat(list.map((k) => readFileSync(new URL('../studies/wakeframes/' + k, import.meta.url)))),
    ),
  );
  for (const p of Object.values(plates)) {
    assert.equal(p.series.length, 32);
    for (const { file, bytes, sha256 } of Object.values(p.images)) {
      const q = raw(file);
      assert.equal(q.byteLength, bytes);
      assert.equal(digest(q), sha256);
    }
  }
  assert.equal(s.selection.best, 'constant');
  assert.equal(s.methods.length, 9);
  assert.equal(follow[0].choice, follow[1].choice);
  assert.equal(follow[0].choice, 'center');
  assert.equal(follow[1].frozen.fit, digest(raw('adaptive.json')));
  assert.equal(follow[1].transitions.length, 16);
  assert.ok(follow[1].transitions.every((v) => v.change > 0));
  const ids = [...s.train, ...s.validation, ...s.shots, ...follow[1].fresh].map((a) => a[0]);
  assert.equal(ids.length, 44);
  assert.equal(new Set(ids).size, 44);
});
test('frames release: every paired score can be traced to a row including resets and losses', () => {
  const all = rows('test-frames.csv');
  assert.equal(all.length, 10 * 32 * 9);
  assert.equal(rows('grid.csv').length, 81);
  assert.equal(rows('val-clips.csv').length, 54);
  assert.equal(rows('test-clips.csv').length, 90);
  assert.equal(rows('port.csv').length, 128);
  const d = [];
  for (const [id] of s.shots) {
    const paired = {};
    for (const k of s.methods) {
      const group = all.filter((x) => +x.clip === id && x.method === k);
      assert.deepEqual(
        group.map((v) => +v.frame),
        Array.from({ length: 32 }, (_, i) => i),
      );
      assert.ok(!group[0].temporal && !group[0].visible);
      if (id === 415) assert.ok(!group[16].temporal && !group[16].visible && group[16].cut === 'True');
      const a = group.slice(1);
      const rec = s.clips.find((x) => x.clip === id && x.method === k);
      const sum = (key, weight) => a.reduce((n, r) => n + +r[key] * (weight ? +r[weight] : 1), 0);
      near(10 * Math.log10(255 ** 2 / (sum('mse') / a.length)), rec.psnr);
      near(sum('mae') / a.length, rec.mae);
      near(sum('temporal', 'tracked') / sum('tracked'), rec.temporal);
      near(sum('visible', 'exposed') / sum('exposed'), rec.visible);
      if (plates[id] && k in plates[id].series[0])
        group.forEach((v, i) => near(plates[id].series[i][k], +v.psnr));
      paired[k] = a.map((v) => +v.psnr);
    }
    paired.adaptive.forEach((v, i) => d.push({ id, frame: i + 1, delta: v - paired.constant[i] }));
  }
  assert.equal(d.length, 310);
  assert.equal(d.filter((r) => r.delta > 0).length, 302);
  assert.equal(d.filter((r) => r.delta === 0).length, 1);
  assert.equal(d.filter((r) => r.delta < 0 && r.frame === 1).length, 7);
  assert.equal(d.filter((r) => r.delta < 0).length, 7);
  for (const k of s.methods)
    for (const m of Object.keys(s.mean[k])) {
      const a = s.clips.filter((c) => c.method === k);
      near(s.mean[k][m], a.reduce((z, c) => z + c[m], 0) / 10);
    }
  near(s.mean.adaptive.psnr - s.mean.constant.psnr, 0.816745637);
  near(s.mean.adaptive.temporal / s.mean.constant.temporal, 0.903692631);
});
test('frames release: bootstrap path, weight checks and browser port', () => {
  const m = read('adaptive.json'),
    a = compile(m)(new Float64Array(24));
  near(
    a.reduce((n, v) => n + v, 0),
    1,
  );
  assert.throws(() => compile({ ...m, output: 'unknown' }));
  const x = new Uint8ClampedArray(3 * N);
  x[0] = 201;
  const p = estimator({ model: m, raw: x, isStart: true, jitter: [0, 0] });
  assert.deepEqual(p(0, true).pixel, [201, 0, 0]);
  assert.throws(() => p(W * H));
  assert.equal(compare(x, x).mae, 0);
  assert.throws(() => compare(x, x.subarray(0, 42)));
  const pr = read('port.json');
  assert.equal(pr.channels, 3 * N * 128);
  assert.ok(pr.weights < 0.00001 && pr.one < 0.003 && pr.roll < 0.005 && pr.peak <= 1 && pr.rollPeak <= 1);
});
