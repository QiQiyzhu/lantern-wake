import { W, H, N, estimator } from './probe.js';
import { report } from './report.js';
const $ = (id) => document.getElementById(id);
const params = new URL(location.href).searchParams;
const english = params.get('lang') === 'en',
  L = (zh, en) => (english ? en : zh);
const number = (n) => String(n).padStart(2, '0'),
  level = (n) => (n == null ? '—' : n.toFixed(2));
const sign = (n) => (Math.abs(n) < 0.00001 ? '' : n < 0 ? '−' : '+');
const svg = (d) =>
  '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="' +
  d +
  '"/></svg>';
const presets = {
  301: [6, 149, 39],
  316: [9, 108, 44],
  415: [16, 144, 78],
  448: [14, 65, 62],
};
const stories = {
  loss: [301, 1, 159, 46],
  best: [316, ...presets[316]],
  cut: [415, ...presets[415]],
  guest: [448, ...presets[448]],
};
const modes = {
  raw: L('单次采样', 'One sample'),
  constant: L('固定权重', 'Fixed mix'),
  adaptive: L('像素模型', 'Pixel model'),
  ref: L('16 次参考', '16× reference'),
  mask: L('历史遮罩', 'Reuse mask'),
  error: L('固定误差', 'Fixed error'),
};
const labels = [
  L('当前采样', 'Sample'),
  L('中心校正', 'Centered'),
  L('邻域平滑', 'Smoothed'),
  L('上帧回投', 'Reprojected'),
  L('回投限幅', 'Clamped'),
];
const captions = {
  raw: L(
    '左侧每像素只取一次带偏移的颜色，右侧由五种候选颜色加权得到。',
    'Left uses one shifted sample. Right blends five candidate colors.',
  ),
  constant: L(
    '两侧使用相同的历史筛选规则。左侧对整幅画面用同一组权重，右侧逐像素决定。',
    'Both use the same history check. The left weights are constant. The right weights vary by pixel.',
  ),
  ref: L(
    '左侧每像素取 16 个子样本求平均，只用来评分，不进入模型。',
    'The 16 subpixel samples on the left are for scoring only. The model never sees them.',
  ),
  error: L(
    '两侧都是相对参考图的逐通道绝对误差，亮度放大 6 倍。越暗越接近参考。',
    'Per-channel absolute error against the reference, amplified 6×. Darker means closer.',
  ),
  mask: L(
    '青色可沿用，橙色表示物体或深度不匹配，深蓝表示越界或清空。',
    'Teal accepts history, amber rejects a different object or depth. Navy means outside the view or reset.',
  ),
};
if (english) {
  document.documentElement.lang = 'en';
  document.title = 'A sail in motion · Lantern Wake';
  for (const el of document.querySelectorAll('[data-en]')) el.textContent = el.dataset.en;
  $('lang').textContent = '中文';
  $('lang').lang = 'zh-CN';
  for (const [id, name] of Object.entries({
    studio: 'Image comparison',
    sea: 'Pick a pixel or use arrow keys. Space plays or pauses.',
    divider: 'Comparison divider',
    prev: 'Previous frame',
    next: 'Next frame',
    scrub: 'Frame index',
    pace: 'Playback speed',
    export: 'Download the pixel record',
  })) {
    $(id).setAttribute('aria-label', name);
    $(id).title = name;
  }
  for (const a of document.querySelectorAll('[data-story]')) {
    const u = new URL(a.href);
    u.searchParams.set('lang', 'en');
    a.href = u;
  }
}
$('lang').onclick = () => {
  const u = new URL(location.href);
  if (english) u.searchParams.delete('lang');
  else u.searchParams.set('lang', 'en');
  if (loaded) u.searchParams.set('view', [scene, t, px, py, mode].join('-'));
  location.assign(u);
};
function mark(group, key, value) {
  for (const b of $(group).querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(b.dataset[key] === String(value)));
}
function onButtons(id, action) {
  $(id).onclick = (e) => {
    const b = e.target.closest('button');
    if (b && !b.disabled) action(b.dataset);
  };
}
const job = new Map(),
  cache = new Map();
let doc,
  model,
  info,
  data,
  scene = 301,
  px = 149,
  py = 39,
  t = 6,
  mode = 'raw',
  generation = 0,
  probe,
  loaded = false;
let playing = false,
  watch = 0,
  pace = 1,
  worker,
  probeArgs,
  point;
const bitmap = $('sea').getContext('2d', { alpha: false });
const image = bitmap.createImageData(W, H);
const small = [$('leftZoom'), $('rightZoom')].map((c) => [
  c.getContext('2d', { alpha: false }),
  new ImageData(23, 17),
]);
const left = new Uint8ClampedArray(N * 3),
  right = new Uint8ClampedArray(N * 3);
function json(name) {
  return fetch(name + '.json').then((x) => {
    if (x.ok) return x.json();
    throw Error('Missing ' + name);
  });
}
async function plate(meta) {
  const file = await fetch(meta.file);
  if (!file.ok) throw Error('Plate unavailable');
  const buf = await file.arrayBuffer();
  if (buf.byteLength !== meta.bytes) throw Error('Unexpected size');
  if (globalThis.crypto?.subtle) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('');
    if (hash !== meta.sha256) throw Error('Incorrect plate');
  }
  const blob = new Blob([buf], { type: 'image/webp' });
  let b;
  try {
    b = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
  } catch {
    const url = URL.createObjectURL(blob);
    b = new Image();
    try {
      b.src = url;
      await b.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (b.width !== 4 * W || b.height !== 8 * H) throw Error('Bad dimensions');
  const c = document.createElement('canvas');
  c.width = b.width;
  c.height = b.height;
  const g = c.getContext('2d', { willReadFrequently: true, alpha: false });
  g.drawImage(b, 0, 0);
  b.close?.();
  const a = g.getImageData(0, 0, c.width, c.height).data;
  const stack = Array.from({ length: 32 }, () => new Uint8ClampedArray(3 * N));
  for (let f = 0; f < 32; f++) {
    const row = stack[f];
    for (let y = 0, j = 0; y < H; y++) {
      let q = 4 * (((f >> 2) * H + y) * 4 * W + (f % 4) * W);
      for (let x = 0; x < W; x++, q += 4) {
        row[j++] = a[q];
        row[j++] = a[q + 1];
        row[j++] = a[q + 2];
      }
    }
  }
  c.width = c.height = 1;
  return stack;
}
async function getScene(id) {
  if (cache.has(id)) return cache.get(id);
  if (!job.has(id)) {
    const list = Object.entries(doc.plates[id].images);
    const promise = Promise.all(list.map(async ([k, v]) => [k, await plate(v)]))
      .then((rows) => {
        const value = Object.fromEntries(rows);
        if (cache.size >= 2) cache.delete(cache.keys().next().value);
        cache.set(id, value);
        return value;
      })
      .finally(() => job.delete(id));
    job.set(id, promise);
  }
  return job.get(id);
}
function fail() {
  $('studio').setAttribute('aria-busy', 'false');
  $('busy').textContent = L('载入中断', 'Load interrupted');
  $('error').hidden = false;
  $('error').innerHTML =
    L('画面未能完整载入。', 'Could not load a complete set of images. ') +
    '<a href="">' +
    L('重新载入', 'Retry') +
    '</a>　<a href="test-clips.csv" download>' +
    L('下载结果', 'Download results') +
    '</a>';
}
async function open(id, at = presets[id], base = 'raw') {
  if (!doc || !Object.hasOwn(presets, id)) return;
  const token = ++generation;
  stop();
  stopWork();
  loaded = false;
  $('error').hidden = true;
  $('studio').setAttribute('aria-busy', 'true');
  $('busy').textContent = L('正在载入', 'Loading') + ' · ' + id;
  $('port').textContent = '';
  mark('tabs', 'id', id);
  for (const k of ['play', 'compute', 'export', 'scrub', 'next', 'prev']) $(k).disabled = true;
  $('view').style.opacity = '.72';
  try {
    const raw = await getScene(id);
    if (token !== generation) return;
    scene = id;
    data = raw;
    [t, px, py] = at;
    info = doc.plates[id].series;
    mark('mode', 'base', (mode = base));
    loaded = true;
    $('busy').textContent = id + '　/　256 × 144　/　12 fps';
    $('studio').setAttribute('aria-busy', 'false');
    $('view').style.opacity = '';
    for (const k of ['play', 'compute', 'export', 'scrub', 'next', 'prev']) $(k).disabled = false;
    $('divider').value = 50;
    repaint();
  } catch (e) {
    if (token === generation) fail();
  }
}
function paint() {
  if (!loaded) return;
  if (mode === 'error') {
    const a = data.constant[t],
      b = data.adaptive[t],
      r = data.ref[t];
    for (let i = 0; i < a.length; i++) {
      left[i] = 6 * Math.abs(a[i] - r[i]);
      right[i] = 6 * Math.abs(b[i] - r[i]);
    }
  } else if (mode === 'mask') {
    right.set(data.adaptive[t]);
    const flags = data.flags[t];
    const colors = [
      [10, 31, 49],
      [103, 220, 188],
      [250, 161, 76],
    ];
    for (let i = 0; i < left.length; i += 3) {
      const c = colors[flags[i] & 1 ? 1 : flags[i] & 2 ? 2 : 0];
      left[i] = c[0];
      left[i + 1] = c[1];
      left[i + 2] = c[2];
    }
  } else {
    left.set(data[mode][t]);
    right.set(data.adaptive[t]);
  }
  $('labelL').textContent = modes[mode];
  $('labelR').textContent = mode === 'error' ? L('模型误差', 'Model error') : modes.adaptive;
  $('tip').textContent = captions[mode];
  split();
}
function split() {
  const pct = +$('divider').value;
  $('view').style.setProperty('--split', pct + '%');
  if (!loaded) return;
  const end = Math.round((W * pct) / 100),
    a = image.data;
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const rgb = i % W < end ? left : right,
      src = i * 3;
    a[j] = rgb[src];
    a[j + 1] = rgb[src + 1];
    a[j + 2] = rgb[src + 2];
    a[j + 3] = 255;
  }
  bitmap.putImageData(image, 0, 0);
}
function zoom() {
  for (let side = 0; side < 2; side++) {
    const [ctx, im] = small[side],
      v = side ? right : left;
    const a = im.data;
    for (let y = -8, j = 0; y <= 8; y++)
      for (let x = -11; x <= 11; x++, j += 4) {
        const c = px + x,
          d = py + y,
          u = (d * W + c) * 3;
        const valid = c >= 0 && c < W && d >= 0 && d < H;
        for (let k = 0; k < 3; k++) a[j + k] = valid ? v[u + k] : 10;
        if (Math.abs(x) + Math.abs(y) === 2 && (!x || !y)) {
          a[j] = 255;
          a[j + 1] = 246;
          a[j + 2] = 194;
        }
        a[j + 3] = 255;
      }
    ctx.putImageData(im, 0, 0);
  }
}
function inspect() {
  if (!loaded) return;
  $('xy').textContent = 'x ' + px + '  y ' + py;
  $('aim').style.left = ((px + 0.5) / W) * 100 + '%';
  $('aim').style.top = ((py + 0.5) / H) * 100 + '%';
  zoom();
  const p = (point = probe(py * W + px, true)),
    a = info[t];
  const ok = p.history;
  $('motion').textContent = p.reset ? '' : Math.hypot(p.u, p.v).toFixed(2) + ' px';
  $('decision').textContent = p.reset
    ? L('清空历史', 'Reset history')
    : ok
      ? L('允许参考上一帧', 'History allowed')
      : L('拒绝上一帧', 'History rejected');
  $('decision').style.color = ok ? 'var(--aqua)' : 'var(--gold)';
  $('explainer').textContent = p.reset
    ? a.cut
      ? L(
          '镜头突变。沿用旧视角会引入错误，当前帧直接使用原始采样。',
          'A camera cut. Both filters start over with the current sample.',
        )
      : L(
          '还没有上一帧。当前帧只初始化历史，不参与主评分。',
          'No previous frame. This warm-up frame is not scored.',
        )
    : ok
      ? L(
          '物体和深度匹配。下面是本机重算的颜色与权重，金色取自上一帧。',
          'Same surface and similar depth. Gold weights use history. Recomputed locally.',
        )
      : (!p.inside
          ? L('位置越界。', 'Outside the image. ')
          : !p.same
            ? L('前后物体不同。', 'Different object. ')
            : L('表面深度差过大。', 'Depth mismatch. ')) +
        L(
          '最后两项都换成中心校正色，不会混入旧画面。',
          'Both history colors are replaced by the centered sample.',
        );
  $('bars').innerHTML = p.reset
    ? '<p class="small">' +
      L('向前走一帧，查看模型如何分配权重。', 'Step forward once to see the model weights.') +
      '</p>'
    : p.weights
        .map((w, i) => {
          const pc = (w * 100).toFixed(1),
            color = p.candidates[i].map((v) => Math.round(v * 255)).join(',');
          const title = !ok && i > 2 ? L('校正替代', 'Fallback') : labels[i];
          return (
            '<div class="bar"><i style="background:rgb(' +
            color +
            ')" title="RGB ' +
            color +
            '"></i><span>' +
            title +
            '</span><em><b style="width:' +
            pc +
            '%"></b></em><output>' +
            pc +
            '%</output></div>'
          );
        })
        .join('');
}
function scores() {
  const a = info[t],
    key = mode === 'raw' ? 'raw' : 'constant',
    delta = a.adaptive - a[key];
  $('readout').innerHTML =
    '<span>' +
    modes[key] +
    ' ' +
    level(a[key]) +
    ' dB</span><strong>' +
    modes.adaptive +
    ' ' +
    level(a.adaptive) +
    ' dB</strong><span>' +
    (t === 0
      ? L('预热', 'Warm-up')
      : a.cut
        ? L('切镜', 'Cut')
        : sign(delta) + Math.abs(delta).toFixed(3) + ' dB') +
    '</span>';
}
function repaint() {
  if (!loaded) return;
  stopWork();
  $('port').textContent = '';
  const a = info[t];
  probeArgs = {
    model,
    gauss: doc.gauss,
    raw: data.raw[t],
    prior: data.adaptive[t - 1],
    flags: data.flags[t],
    delta: data.delta[t],
    shape: data.shape[t],
    jitter: a.jitter,
    isStart: !t || a.cut,
  };
  probe = estimator(probeArgs);
  $('scrub').value = t;
  $('frame').textContent = number(t) + ' / 31';
  scores();
  $('compute').disabled = probeArgs.isStart;
  paint();
  inspect();
}
function playState() {
  const name = playing ? L('暂停', 'Pause') : L('播放', 'Play');
  $('play').innerHTML = svg(playing ? 'M5 4H10V20H5Z M14 4H19V20H14Z' : 'M6 3 21 12 6 21Z');
  $('play').title = name;
  $('play').setAttribute('aria-label', name);
}
function stop() {
  playing = false;
  clearTimeout(watch);
  playState();
}
function tick() {
  if (!playing || !loaded) return;
  t = (t + 1) % 32;
  repaint();
  watch = setTimeout(tick, 1000 / (12 * pace));
}
function toggle() {
  if (!loaded) return;
  if (playing) stop();
  else {
    if (t === 31) t = -1;
    playing = true;
    playState();
    tick();
  }
}
function jump(i) {
  if (!loaded) return;
  stop();
  t = (i + 32) % 32;
  repaint();
}
function pick(x, y) {
  stop();
  px = Math.max(0, Math.min(W - 1, x));
  py = Math.max(0, Math.min(H - 1, y));
  inspect();
}
function stopWork() {
  worker?.terminate();
  worker = null;
}
function compute() {
  if (!loaded || probeArgs.isStart) return;
  stop();
  stopWork();
  $('compute').disabled = true;
  $('port').textContent = L('正在本机计算…', 'Computing locally…');
  const fail = () => {
    stopWork();
    $('compute').disabled = false;
    $('port').textContent = L(
      '设备无法运行后台计算。仍可下载逐帧记录。',
      'Worker unavailable here. Frame records remain available.',
    );
  };
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onerror = fail;
    worker.onmessage = (e) => {
      const { elapsed, delta, error } = e.data;
      if (error) return fail();
      stopWork();
      $('compute').disabled = false;
      const a = elapsed.toFixed(1) + ' ms',
        b = delta.mae.toFixed(4);
      $('port').textContent = L(
        '使用已保存的上一帧。单帧计算 ' +
          a +
          '，与 Python 输出的通道平均差 ' +
          b +
          '，最大差 ' +
          delta.peak +
          '（0–255）。',
        'Stored previous frame. Compute ' +
          a +
          '. Mean channel difference vs Python ' +
          b +
          ', max ' +
          delta.peak +
          ' (0–255).',
      );
    };
    worker.postMessage({ args: probeArgs, rendered: data.adaptive[t] });
  } catch {
    fail();
  }
}
function download() {
  if (!loaded) return;
  stop();
  const sample = {
    clip: scene,
    frame: t,
    coords: '0-based, +x right, +y down',
    pythonOutputRGB: Array.from(data.adaptive[t].subarray(point.index * 3, point.index * 3 + 3)),
    jsModel: point,
    featureNames: model.names,
    candidateNames: ['sample', 'center', 'gaussian', 'history', 'clamped'],
    reconstruction:
      'Packed features, full precision previous output. Weights are recomputed in this browser.',
  };
  const u = URL.createObjectURL(new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = u;
  a.download = 'wake-' + scene + '-' + t + '-' + px + '-' + py + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
let sliding = null;
$('divider').onpointerdown = (e) => {
  sliding = e.pointerId;
  $('divider').setPointerCapture(sliding);
  e.preventDefault();
  $('divider').focus({ preventScroll: true });
};
$('divider').onpointermove = (e) => {
  if (sliding !== e.pointerId) return;
  const box = $('view').getBoundingClientRect();
  $('divider').value = Math.round(((e.clientX - box.left) * 100) / box.width);
  split();
};
$('divider').onlostpointercapture = () => {
  sliding = null;
};
$('divider').oninput = split;
$('sea').onclick = (e) => {
  if (!loaded) return;
  const box = $('sea').getBoundingClientRect();
  pick(
    Math.floor(((e.clientX - box.left) * W) / box.width),
    Math.floor(((e.clientY - box.top) * H) / box.height),
  );
};
$('sea').onkeydown = (e) => {
  if (!loaded) return;
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (move) {
    e.preventDefault();
    pick(px + move[0], py + move[1]);
  }
  if (e.key === ' ') {
    e.preventDefault();
    toggle();
  }
};
$('play').onclick = toggle;
$('prev').onclick = () => jump(t - 1);
$('next').onclick = () => jump(t + 1);
$('scrub').oninput = () => jump(+$('scrub').value);
$('compute').onclick = compute;
$('export').onclick = download;
$('pace').onclick = () => {
  pace = pace === 1 ? 0.5 : pace === 0.5 ? 0.25 : 1;
  $('pace').textContent = pace + '×';
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
new IntersectionObserver((rows) => {
  if (!rows[0].isIntersecting) stop();
}).observe($('studio'));
onButtons('tabs', (v) => open(+v.id));
onButtons('mode', (v) => {
  if (!loaded) return;
  mark('mode', 'base', (mode = v.base));
  scores();
  paint();
  zoom();
});
function story(key) {
  if (!Object.hasOwn(stories, key) || !doc) return;
  const [s, ...p] = stories[key];
  open(s, p, 'constant');
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-story]');
  if (!a || !doc || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  story(a.dataset.story);
  history.replaceState(null, '', a.href);
  $('studio').scrollIntoView({ block: 'start' });
});
async function setup() {
  playState();
  $('busy').textContent = L('正在载入…', 'Loading…');
  [doc, model] = await Promise.all([json('index-data'), json('adaptive')]);
  report(doc, L, await json('port'));
  const [id, f, x, y, m] = String(params.get('view') || '').split('-');
  if (
    Object.hasOwn(presets, id) &&
    [f, x, y].every((k) => /^\d+$/.test(k)) &&
    +f < 32 &&
    +x < W &&
    +y < H &&
    Object.hasOwn(captions, m)
  ) {
    await open(+id, [+f, +x, +y], m);
  } else if (Object.hasOwn(stories, params.get('example'))) story(params.get('example'));
  else await open(301);
}
setup().catch(fail);
