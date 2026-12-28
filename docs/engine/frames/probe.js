/* Recompute a pixel from the published observation, previous output and packed inputs.
   This module deliberately never sees the supersampled target. Pure JS, no tracking. */
export const W = 256,
  H = 144,
  N = W * H;
const { max, min, exp, floor, abs, round, hypot } = Math;
const sat = (x) => max(0, min(1, x)),
  clip = (x, y) => 3 * (max(0, min(W - 1, x)) + W * max(0, min(H - 1, y)));
const rgb = () => new Float64Array(3);
const vec = (n) => new Float64Array(n);
function interp(v, x, y, out) {
  const i = floor(x),
    j = floor(y),
    u = x - i,
    w = y - j;
  const a = clip(i, j),
    b = clip(i + 1, j),
    c = clip(i, j + 1),
    d = clip(i + 1, j + 1);
  for (let k = 0; k < 3; k++)
    out[k] =
      ((v[a + k] * (1 - u) + v[b + k] * u) * (1 - w) + (v[c + k] * (1 - u) + v[d + k] * u) * w) / 255;
}
const luma = (c) => 0.22 * c[0] + 0.71 * c[1] + 0.07 * c[2];
const l1 = (a, b) => (abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])) / 3;
const lumAt = (v, q) => (0.22 * v[q] + 0.71 * v[q + 1] + 0.07 * v[q + 2]) / 255;
const silu = (x) => x / (1 + exp(-x));
const nearestEven = (x) => (x % 1 === 0.5 ? 2 * round((x - 0.5) / 2) : round(x));
export function compile(model) {
  const dims = [24, 24, 12, 5];
  const layers = model.layers.map(({ weight, bias }, i) => {
    const n = dims[i],
      m = dims[i + 1];
    if (weight.length !== m || bias.length !== m || !weight.every((r) => r.length === n))
      throw Error('Bad layer shape');
    const a = Float64Array.from(weight.flat()),
      b = Float64Array.from(bias);
    if (!a.every(Number.isFinite) || !b.every(Number.isFinite)) throw Error('Bad weights');
    return { n, m, a, b, d: vec(m) };
  });
  if (layers.length !== 3 || model.activation !== 'SiLU' || model.output !== 'softmax')
    throw Error('Bad architecture');
  return function compute(input) {
    let src = input;
    for (let i = 0; i < 3; i++) {
      const { a, b, n, m, d } = layers[i];
      for (let j = 0, r = 0; j < m; j++) {
        let u = b[j];
        for (let k = 0; k < n; k++) u += src[k] * a[r++];
        d[j] = i === 2 ? u : silu(u);
      }
      src = d;
    }
    const top = max(src[0], src[1], src[2], src[3], src[4]);
    let sum = 0;
    for (let k = 0; k < 5; k++) {
      src[k] = exp(src[k] - top);
      sum += src[k];
    }
    for (let k = 0; k < 5; k++) src[k] /= sum;
    return src;
  };
}
export function unpack(delta, i) {
  const q = 3 * i,
    z = delta[q + 2];
  return [(delta[q] + 256 * (z >> 4) - 2048) / 32, (delta[q + 1] + 256 * (z & 15) - 2048) / 32];
}
export function estimator({ raw, prior, flags, delta, shape, jitter, gauss, model, isStart }) {
  const [jx, jy] = jitter;
  const features = vec(24),
    out = rgb(),
    pixel = new Uint8ClampedArray(3);
  const inputs = [rgb(), rgb(), rgb(), rgb(), rgb()];
  const [sample, center, blur, h, adjust] = inputs,
    low = rgb(),
    high = rgb();
  const solve = compile(model);
  if (raw.length !== 3 * N || (!isStart && [prior, flags, delta, shape].some((a) => a.length !== 3 * N)))
    throw Error('Bad plate size');
  function run(index, detail = false) {
    if (!Number.isInteger(index) || index < 0 || index >= N) throw Error('Bad pixel');
    const x = index % W,
      y = floor(index / W),
      q = 3 * index;
    if (isStart) {
      pixel.set(raw.subarray(q, q + 3));
      if (!detail) return pixel;
      return { index, x, y, history: false, reset: true, pixel: Array.from(pixel) };
    }
    const code = flags[q],
      history = !!(code & 1),
      [u, v] = unpack(delta, index);
    for (let k = 0; k < 3; k++) {
      sample[k] = raw[q + k] / 255;
      blur[k] = 0;
      low[k] = 1;
      high[k] = 0;
    }
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const r = clip(x + i, y + j),
          kernel = gauss[i + 1] * gauss[j + 1];
        for (let k = 0; k < 3; k++) {
          const a = raw[r + k] / 255;
          low[k] = min(low[k], a);
          high[k] = max(high[k], a);
          blur[k] += kernel * a;
        }
      }
    interp(raw, x - jx, y - jy, center);
    if (history) {
      interp(prior, x + u, y + v, h);
      for (let k = 0; k < 3; k++) adjust[k] = min(high[k], max(low[k], h[k]));
    } else {
      h.set(center);
      adjust.set(center);
    }
    const z = features;
    z[0] = sat(l1(high, low) * 3);
    z[1] = sat(l1(h, adjust) * 6);
    z[2] = sat(l1(sample, center) * 6);
    z[3] = sat(l1(sample, blur) * 6);
    z[4] = sat(l1(sample, h) * 5);
    z[5] = sat(l1(center, h) * 5);
    z[6] = sat(l1(blur, h) * 5);
    z[7] = sat(l1(center, blur) * 7);
    z[8] = sat(abs(luma(sample) - luma(adjust)) * 5);
    z[9] = x === 0 || x === W - 1 ? 0 : sat(abs(lumAt(raw, q + 3) - lumAt(raw, q - 3)) * 3);
    z[10] = y === 0 || y === H - 1 ? 0 : sat(abs(lumAt(raw, q + 3 * W) - lumAt(raw, q - 3 * W)) * 3);
    z[11] = abs(jx) * 2;
    z[12] = abs(jy) * 2;
    z[13] = sat(l1(sample, high) * 3);
    z[14] = sat(l1(sample, low) * 3);
    z[15] = flags[q + 1] / 255;
    z[16] = (code >> 2) & 1;
    z[17] = (code >> 1) & 1;
    z[18] = flags[q + 2] / 255;
    z[19] = (code >> 3) & 1;
    z[20] = shape[q] / 255;
    z[21] = sat(hypot(u, v) / 10);
    z[22] = shape[q + 1] / 255;
    z[23] = shape[q + 2] / 255;
    const weights = solve(z);
    for (let k = 0; k < 3; k++) {
      let a = 0;
      for (let i = 0; i < 5; i++) a += weights[i] * inputs[i][k];
      out[k] = a;
      pixel[k] = nearestEven(a * 255);
    }
    if (!detail) return pixel;
    return {
      index,
      x,
      y,
      reset: false,
      history,
      id: code >> 4,
      inside: !!(code & 2),
      same: !!(code & 4),
      edge: !!(code & 8),
      u,
      v,
      weights: Array.from(weights),
      features: Array.from(features),
      candidates: inputs.map((a) => Array.from(a)),
      prediction: Array.from(out),
      pixel: Array.from(pixel),
    };
  }
  return run;
}
export function runFrame(args) {
  const out = new Uint8ClampedArray(N * 3),
    run = estimator(args);
  for (let i = 0; i < N; i++) out.set(run(i), i * 3);
  return out;
}
export function compare(a, b) {
  if (!a || !b || a.length !== b.length || a.length !== 3 * N) throw Error('Bad pair');
  let squared = 0,
    peak = 0,
    diff = 0,
    count = 0;
  for (let q = 0; q < a.length; q++) {
    const e = abs(a[q] - b[q]);
    squared += e * e;
    peak = max(peak, e);
    diff += e;
    if (e) count++;
  }
  return {
    psnr: squared ? 10 * Math.log10((255 ** 2 * a.length) / squared) : null,
    mae: diff / a.length,
    peak,
    count,
  };
}
