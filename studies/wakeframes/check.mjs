/* Run the shipping JS network independently of browser layout. No test target input. */
import { readFileSync } from 'node:fs';
import { runFrame, compile, compare, N } from '../../docs/engine/frames/probe.js';
import { strict as assert } from 'node:assert';
const dir = new URL('../../docs/engine/frames/', import.meta.url);
const json = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const { plates, gauss } = json('index-data.json'),
  model = json('adaptive.json'),
  solve = compile(model);
const [se] = process.argv.slice(2);
const series = plates[se].series;
const test = JSON.parse(readFileSync(new URL('./.runs/probes.json', import.meta.url)));
let peak = 0;
for (const p of test) {
  const v = solve(p.x);
  for (let k = 0; k < 5; k++) peak = Math.max(peak, Math.abs(v[k] - p.weights[k]));
}
assert.ok(peak < 0.00001);
const data = readFileSync(0);
const size = N * 3;
let cursor = 0;
const take = () => data.subarray(cursor, (cursor += size));
const plate = Object.fromEntries(
  ['raw', 'adaptive', 'delta', 'flags', 'shape'].map((k) => [
    k,
    Array.from({ length: series.length }, take),
  ]),
);
assert.equal(cursor, data.byteLength);
let previous;
const rows = [];
for (const [i, s] of series.entries()) {
  const reset = i === 0 || s.cut;
  const args = {
    raw: plate.raw[i],
    prior: plate.adaptive[i - 1],
    delta: plate.delta[i],
    flags: plate.flags[i],
    shape: plate.shape[i],
    gauss,
    model,
    isStart: reset,
    jitter: s.jitter,
  };
  const out = runFrame(args);
  const reference = plate.adaptive[i],
    one = compare(out, reference);
  previous = runFrame({ ...args, prior: previous });
  const full = compare(previous, reference);
  if (reset) assert.equal(full.peak, 0);
  rows.push({
    clip: +se,
    frame: i,
    reset,
    one: one.mae,
    peak: one.peak,
    different: one.count,
    roll: full.mae,
    rollPeak: full.peak,
    rollDifferent: full.count,
  });
}
console.log(JSON.stringify({ count: test.length, peak, rows }));
