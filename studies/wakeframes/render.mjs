/* A deterministic test rig using the production faceted meshes.
   Node 20+. Units are the model coordinates in docs/helm/craft.js.
   Ortho projection permits affine interpolation of depth and previous position.
   No browser globals, external models, graphics drivers or network needed. */
import * as T from '../../docs/helm/engine.js';
import * as craft from '../../docs/helm/craft.js';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { endianness } from 'node:os';
export const cfg = JSON.parse(readFileSync(new URL('./protocol.json', import.meta.url)));
const { width: W, height: H } = cfg,
  M = () => new T.Matrix4();
const { sin, cos, PI, max, min, abs, round, sqrt } = Math;
const rnd = (s) => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const byte = (x) => min(255, max(0, round(x)));
const meshes = new Map();
export function mesh(k) {
  if (!meshes.has(k)) {
    const [name, id] = k.split(':');
    const m = craft[name](undefined, name === 'reef' ? Number(id) : id);
    const a = m.geometry.attributes,
      p = a.position.array,
      n = a.normal.array;
    const color = new Uint8Array(p.length / 3);
    for (let t = 0; t < p.length; t += 9)
      for (let c = 0; c < 3; c++) {
        const u = a.color.array[t + c];
        color[t / 3 + c] = byte(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055));
      }
    m.geometry.dispose();
    m.material.dispose();
    meshes.set(k, { p, n, color });
  }
  return meshes.get(k);
}
export function camera(az, el, cx, cy, cz, span) {
  const a = cos(az),
    b = sin(az),
    c = cos(el),
    d = sin(el),
    r = W / span;
  const view = M().set(
    r * a,
    0,
    -r * b,
    W * 0.5,
    r * b * d,
    -r * c,
    r * a * d,
    H * 0.5,
    b * c,
    d,
    a * c,
    0,
    0,
    0,
    0,
    1,
  );
  view.multiply(M().makeTranslation(-cx, -cy, -cz));
  return { view, r, a, b, c, d, cx, cy, cz };
}
export function item(id, key, x, y, z, yaw, s = 1, roll = 0, pitch = 0) {
  const transform = M().makeRotationFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'));
  transform.scale(new T.Vector3(s, s, s));
  transform.setPosition(x, y, z);
  return { id, key, x, y, z, yaw, s, transform };
}
export function shot(seed, kind, t) {
  const f = rnd(Math.imul(seed + cfg.seed, 0x9e3779b1) >>> 0),
    u = t / (cfg.frames - 1),
    v = 2 * u - 1,
    clock = t / 12;
  const sl = f() > 0.5 ? 1 : -1,
    phase = (seed % 13) * 0.43,
    K = phase + clock;
  const lag = 0.1 + f() * 0.22,
    offset = f() * 0.38 - 0.19;
  let az = sl * (0.12 + f() * 0.48),
    el = 0.31 + f() * 0.18,
    span = 5.1 + f() * 0.6;
  let bx = sl * (2.55 * v + 0.13 * sin(2.8 * v)),
    bz = -0.4 + 0.31 * sin(K),
    by = 0.052 + 0.035 * sin(K * 2.7);
  let angle = (sl < 0 ? PI : 0) - sl * 0.14 * cos(K);
  let cx = bx * lag,
    cy = 0.805,
    cz = 0.02,
    tx = 0.53 * sl,
    tz = 1.12 + offset;
  if (kind === 'turn') {
    const a = u * 1.41 - 0.77;
    bx = sl * 2 * sin(a);
    bz = 0.7 - 1.4 * cos(a);
    angle -= 0.65 * sl * a;
    az += sl * 0.89 * v;
    el += 0.051 * cos(2.7 * u);
    span -= u * 0.63;
    tx = -1.02 * sl;
  }
  if (kind === 'drift') {
    bx *= 0.32;
    bz = 0.25 + 0.09 * sin(K);
    az += v * 0.12;
    cx = bx * 0.4;
    el += v * 0.026;
    tx = 1.93 * sl;
    tz = 0.735;
  }
  if (kind === 'pass') {
    bx = sl * 3.31 * v;
    bz = -0.12 + 0.18 * sin(K);
    cx = bx * 0.66;
    tz = 1.25;
    tx = 0.27 * sl;
    span -= 0.61;
  }
  if (kind === 'cut' && t >= cfg.frames / 2) {
    az += 1.62;
    el += 0.19;
    cx -= 0.5;
    cz += 0.29;
  }
  // Follow the flag loosely rather than clipping its tip in high-elevation orbits.
  const head = ((bx - cx) * sin(az) + (bz - cz) * cos(az)) * sin(el) - (by + 1.9 - cy) * cos(el);
  cy += max(0, ((6 - H * 0.5) * span) / W - head) / cos(el);
  const cam = camera(az, el, cx, cy, cz, span);
  const list = [
    item(1, 'junk', bx, by, bz, angle, 1.02, 0.037 * sin(K * 2.8), 0.061 * sin(K * 1.91)),
    item(2, 'tower', tx, 0.02, tz, 0.22 + phase, 0.82 + 0.15 * f()),
    item(3, 'reef:' + (seed % 8), -1.98 * sl, -0.08, -1.94, 0.51 + phase, 1.08),
    item(4, 'reef:' + ((seed + 3) % 8), 1.95 * sl, -0.07, -2.4, phase, 1.15),
    item(5, 'reef:' + ((seed + 5) % 8), -0.24 * sl, -0.11, -3.39, 0.62 + phase, 0.71),
    item(6, 'lantern', -1.43 * sl, 0.025 + 0.028 * sin(K * 3), 1.3, clock * 0.62, 0.56, 0.057 * sin(K * 2)),
    item(7, 'lantern', 1.5 * sl, 0.06 + 0.018 * sin(K * 2.9), -1.62, clock * 0.41, 0.44),
    item(8, 'reef:' + (seed % 3), -3.29 * sl, -0.13, 1.8, phase, 0.92),
  ];
  // The large creature and chest are withheld from training and tuning.
  if (kind === 'visitor') {
    list[1] = item(
      9,
      'sentinel:boss',
      -sl * 1.32 * v,
      0.11 + 0.17 * abs(sin(K * 2.1)),
      1.21,
      0.34 * sin(K),
      1.46,
      0.1 * sin(K),
    );
    list[5] = item(10, 'coffer', -1.55 * sl, 0.026 + 0.017 * sin(K), 1.25, clock * 0.64, 0.66);
  }
  const j = cfg.jitter16[(t + seed) % cfg.jitter16.length].map((x) => x / 16 - 0.5);
  return { list, cam, j, clock, phase, seed, kind, t, cut: kind === 'cut' && t === cfg.frames / 2 };
}
const near = [1, 2, 6, 7, 9, 10];
function buffers(k) {
  const N = W * k * H * k,
    g = k === 1;
  return {
    w: W * k,
    h: H * k,
    k,
    rgb: new Uint8Array(3 * N),
    z: new Float32Array(N),
    id: g ? new Uint8Array(N) : null,
    n: g ? new Uint8Array(3 * N) : null,
    pz: g ? new Float32Array(N) : null,
    flow: g ? new Float32Array(2 * N) : null,
  };
}
const wave = new Float32Array(128 * 128),
  lit = new Float32Array(128 * 128);
for (let i = 0; i < wave.length; i++) {
  const x = (2 * PI * (i % 128)) / 128,
    z = (2 * PI * (i >> 7)) / 128;
  const q = cos(3 * z + 0.86 * sin(2 * x + z)) + sin(7 * z - x + 0.45 * sin(4 * x)) + cos(z + x) * 0.4;
  wave[i] = q;
  lit[i] = max(0, (q - 1.76) * 1.93);
}
function water(buf, a, b) {
  const { k, w, h, rgb, z, id, n, pz, flow } = buf;
  const { cam: m, clock } = a,
    { a: s, b: t, c, d, cx, cz, cy, r } = m,
    pr = b.cam.view.elements;
  const jx = k === 1 ? a.j[0] : 0,
    jy = k === 1 ? a.j[1] : 0,
    ph = clock * 0.69 + a.phase;
  const df = -cy * d,
    L = Math.floor(4.5 * ph),
    mask = id !== null;
  const shade = new Float32Array(w * h);
  // Orthographic cast ellipses and rings on the water. They change with motion.
  for (let o of a.list) {
    const lx = o.x + o.s * 0.28,
      lz = o.z + o.s * 0.07,
      S = o.s * (o.id === 1 ? 0.93 : 0.89);
    const h1 = (lx - cx) * s - (lz - cz) * t,
      h2 = (lx - cx) * t + (lz - cz) * s;
    const X = (W * 0.5 + r * h1 - jx) * k - 0.5,
      Y = (H * 0.5 + r * (h2 * d + cy * c) - jy) * k - 0.5;
    const rx = S * r * k,
      ry = rx * d,
      limit = 1.22;
    for (let y = max(0, Math.floor(Y - ry * limit)); y < min(h, Math.ceil(Y + ry * limit)); y++) {
      const y2 = ((y - Y) / ry) ** 2;
      for (let x = max(0, Math.floor(X - rx * limit)); x < min(w, Math.ceil(X + rx * limit)); x++) {
        const q = y2 + ((x - X) / rx) ** 2,
          base = near.includes(o.id) ? 0.65 : 1;
        if (q < 1) shade[y * w + x] -= base * (0.3 + 0.68 * (1 - q));
        else if (q > 1.06 && q < 1.13 && sin(((x - X) / rx) * 5 + o.id + clock * 1.6) > -0.55)
          shade[y * w + x] += 0.49;
      }
    }
  }
  for (let y = 0, i = 0; y < h; y++) {
    const sy = (y + 0.5) / k + jy,
      h2 = ((sy - H * 0.5) / r - cy * c) / d,
      zz = h2 * c + df;
    const x1 = cx + t * h2,
      z1 = cz + s * h2,
      g = y / h,
      light = 1.05 - g * 0.3;
    for (let x = 0; x < w; x++, i++) {
      const sx = (x + 0.5) / k + jx,
        h1 = (sx - W * 0.5) / r,
        px = x1 + s * h1,
        pw = z1 - t * h1;
      const at = ((Math.floor(px * 21) + L) & 127) + 128 * ((Math.floor(pw * 32) - L) & 127);
      const q = wave[at],
        foam = lit[at],
        sh = shade[i],
        spec = max(0, 1 - abs(px + 1.65) * 0.68) * foam;
      const add = sh * (sh > 0 ? 119 : 47) + q * 4.3 + spec * 63 + foam * 12;
      rgb[3 * i] = byte(26 + add * 0.79 + (1 - g) * 20);
      rgb[3 * i + 1] = byte((135 + q * 5) * light + add);
      rgb[3 * i + 2] = byte((151 - g * 10) * light + add * 0.65);
      z[i] = zz;
      if (mask) {
        id[i] = 0;
        n[3 * i] = 128;
        n[3 * i + 1] = 255;
        n[3 * i + 2] = 128;
        flow[2 * i] = pr[0] * px + pr[8] * pw + pr[12] - sx;
        flow[2 * i + 1] = pr[1] * px + pr[9] * pw + pr[13] - sy;
        pz[i] = pr[2] * px + pr[10] * pw + pr[14];
      }
    }
  }
}

function draw(buf, cur, prev, object, past) {
  const { w, h, k, z, rgb, id, n: bn, pz, flow } = buf,
    rigid = object.transform,
    { p, n, color } = mesh(object.key),
    a = M().multiplyMatrices(cur.cam.view, rigid).elements,
    old = M().multiplyMatrices(prev.cam.view, past.transform).elements;
  const g = !!id,
    jx = g ? cur.j[0] : 0,
    jy = g ? cur.j[1] : 0,
    ro = rigid.elements;
  const v = new Float64Array(18);
  for (let i = 0; i < p.length; i += 9) {
    for (let j = 0; j < 3; j++) {
      const t = i + 3 * j,
        x = p[t],
        y = p[t + 1],
        zz = p[t + 2];
      const l = 6 * j;
      v[l] = (a[0] * x + a[4] * y + a[8] * zz + a[12] - jx) * k - 0.5;
      v[l + 1] = (a[1] * x + a[5] * y + a[9] * zz + a[13] - jy) * k - 0.5;
      v[l + 2] = a[2] * x + a[6] * y + a[10] * zz + a[14];
      if (g) {
        v[l + 3] = old[0] * x + old[4] * y + old[8] * zz + old[12];
        v[l + 4] = old[1] * x + old[5] * y + old[9] * zz + old[13];
        v[l + 5] = old[2] * x + old[6] * y + old[10] * zz + old[14];
      }
    }
    const x0 = v[0],
      y0 = v[1],
      x1 = v[6],
      y1 = v[7],
      x2 = v[12],
      y2 = v[13];
    const loX = max(0, Math.ceil(min(x0, x1, x2))),
      hiX = min(w - 1, Math.floor(max(x0, x1, x2))),
      loY = max(0, Math.ceil(min(y0, y1, y2))),
      hiY = min(h - 1, Math.floor(max(y0, y1, y2)));
    if (loX > hiX || loY > hiY) continue;
    const ax = x1 - x0,
      ay = y1 - y0,
      bx = x2 - x0,
      by = y2 - y0,
      d = ax * by - ay * bx;
    if (abs(d) < 1e-8) continue;
    const it = 1 / d,
      s = (d < 0 ? 1 : -1) / object.s;
    const nx = (ro[0] * n[i] + ro[4] * n[i + 1] + ro[8] * n[i + 2]) * s;
    const ny = (ro[1] * n[i] + ro[5] * n[i + 1] + ro[9] * n[i + 2]) * s;
    const nz = (ro[2] * n[i] + ro[6] * n[i + 1] + ro[10] * n[i + 2]) * s;
    const key = max(-0.12, -nx * 0.43 + ny * 0.79 + nz * 0.425);
    const brightness = 0.73 + key * 0.44,
      sheen = max(0, ny) * 6;
    const r = byte(color[i / 3] * brightness + key * 13 + sheen + 6),
      green = byte(color[i / 3 + 1] * brightness + 14 + key * 1.1 + sheen),
      blue = byte(color[i / 3 + 2] * brightness + 24 - key * 16 + sheen);
    for (let y = loY; y <= hiY; y++)
      for (let x = loX; x <= hiX; x++) {
        const f = ((x - x0) * by - (y - y0) * bx) * it;
        if (f < -1e-8 || f > 1.00000001) continue;
        const m = (ax * (y - y0) - ay * (x - x0)) * it,
          l = 1 - f - m;
        if (m < -1e-8 || l < -1e-8) continue;
        const q = y * w + x,
          depth = v[2] * l + v[8] * f + v[14] * m;
        if (depth <= z[q]) continue;
        z[q] = depth;
        rgb[3 * q] = r;
        rgb[3 * q + 1] = green;
        rgb[3 * q + 2] = blue;
        if (!g) continue;
        id[q] = object.id;
        bn[3 * q] = byte(127.5 * (1 + nx));
        bn[3 * q + 1] = byte(127.5 * (1 + ny));
        bn[3 * q + 2] = byte(127.5 * (1 + nz));
        pz[q] = v[5] * l + v[11] * f + v[17] * m;
        flow[2 * q] = v[3] * l + v[9] * f + v[15] * m - (x + 0.5 + jx);
        flow[2 * q + 1] = v[4] * l + v[10] * f + v[16] * m - (y + 0.5 + jy);
      }
  }
}
export function render(cur, prev, k = 1) {
  const buf = buffers(k);
  water(buf, cur, prev);
  for (const obj of cur.list) {
    const old = prev.list.find((m) => m.id === obj.id);
    if (!old || old.key !== obj.key) throw Error('Rigid surface identity mismatch');
    draw(buf, cur, prev, obj, old);
  }
  return buf;
}
function down(src, k) {
  const out = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0,
        g = 0,
        b = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          const q = 3 * ((y * k + j) * k * W + x * k + i);
          r += src[q];
          g += src[q + 1];
          b += src[q + 2];
        }
      const q = 3 * (y * W + x);
      out[q] = round(r / (k * k));
      out[q + 1] = round(g / (k * k));
      out[q + 2] = round(b / (k * k));
    }
  return out;
}
export function record(seed, kind, t, factor = cfg.reference) {
  if (![2, 4, 8].includes(factor)) throw Error('invalid reference sampling');
  const a = shot(seed, kind, t),
    b = shot(seed, kind, max(0, t - 1)),
    single = render(a, b);
  const ref = down(render(a, b, factor).rgb, factor);
  return {
    header: new Float32Array([t, a.cut ? 1 : 0, ...a.j, ...b.j]),
    obs: single.rgb,
    ref,
    id: single.id,
    normal: single.n,
    z: single.z,
    pz: single.pz,
    motion: single.flow,
  };
}
async function streamFrame(seed, kind, i, k) {
  const data = record(seed, kind, i, k);
  for (let buf of Object.values(data)) {
    if (!process.stdout.write(Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength)))
      await once(process.stdout, 'drain');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, howMany, aa, f0] = process.argv.slice(2).map(Number);
  const key = [...cfg.train, ...cfg.val, ...cfg.test].find((a) => a[0] === id);
  if (endianness() !== 'LE' || !key) throw Error('Use a registered scene on a little-endian system');
  const count = howMany || cfg.frames,
    start = f0 || 0;
  if (!Number.isInteger(count) || count < 1 || start < 0 || start + count > cfg.frames)
    throw Error('invalid range');
  for (let i = start; i < start + count; i++) await streamFrame(id, key[1], i, aa || cfg.reference);
}
