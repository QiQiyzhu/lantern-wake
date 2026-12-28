const $ = (id) => document.getElementById(id);
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(3);
const row = (label, n, scale, tag = '') =>
  '<div class="chartrow ' +
  tag +
  '"><span>' +
  label +
  '</span><em><b style="width:' +
  (n / scale) * 100 +
  '%"></b></em><output>' +
  n.toFixed(3) +
  '</output></div>';
const p = (s, x = '') => '<p class="' + x + '">' + s + '</p>';
export function report(doc, L, port) {
  const s = doc.score;
  const names = {
    raw: L('单次采样', 'Single sample'),
    still: L('原位累积', 'Unaligned'),
    warp: L('运动回投', 'Warped'),
    guard: L('回投加限幅', 'Guarded'),
    spatial: L('单帧滤波', 'Spatial'),
    blend: L('固定双滤波', 'Spatial + guard'),
    constant: L('固定权重', 'Fixed weights'),
    ablate: L('门控去几何', 'No geo in gate'),
    adaptive: L('像素模型', 'Pixel model'),
  };
  const shots = {
    cross: L('遮挡', 'Cross'),
    drift: L('漂移', 'Drift'),
    turn: L('转向', 'Orbit'),
    pass: L('掠过', 'Pass'),
    visitor: L('来客', 'Visitor'),
    cut: L('切镜', 'Cut'),
  };
  const link = (url, label) => '<a href="' + url + '">' + label + '</a>';
  const base = s.selection.best;
  const definition = {
    psnr: L(
      '按每段镜头内所有计分像素的 RGB 均方误差算 PSNR，再对 10 段镜头取平均。单位 dB，越高越好。',
      'PSNR from pooled RGB MSE within each clip. Average the ten clip scores. Higher is better, in dB.',
    ),
    temporal: L(
      '将上帧的带符号误差投到本帧，计算与当前误差的平均绝对差。只计能匹配的表面，跳过切镜，越小越好。',
      'Mean absolute difference between current error and motion-warped previous error. Matched surfaces only, excluding cuts. Lower is better.',
    ),
    visible: L(
      '在图像内，物体编号不符或深度差至少为 0.09 的像素。这里只能近似表示新露出的区域。计算平均绝对误差，越小越好。',
      'Mean absolute error where in-bounds object IDs disagree or depth differs by at least 0.09. This is a proxy for exposure. Lower is better.',
    ),
    mae: L(
      '每个 RGB 通道与参考值的绝对差，范围 0 至 255。每段镜头等权，越小越好。',
      'Mean absolute channel error on a 0–255 display scale. Clips have equal weight. Lower is better.',
    ),
  };
  const caveat = {
    psnr: L(
      '10 段均提升，但分开看有 302 帧更好、7 帧变差、1 帧持平。测试使用同一套合成场景和材质。',
      'Ten clip wins. Across frames there are 302 wins, seven losses and one tie. The synthetic scenes share assets and materials.',
    ),
    temporal: L(
      '此值测量误差的帧间变化。真实玩家是否觉得画面更稳，仍需做盲测。',
      'This measures changes in error over time. Subjective stability would need a blinded study.',
    ),
    visible: L(
      '这一项去掉门控中的几何通道反而略好。遮挡边缘的改善并不一致。',
      'Here the gate without explicit geometry does slightly better. Gains at disocclusions are uneven.',
    ),
    mae: L(
      '门控去几何仍会回投并检查表面，只屏蔽输入网络的 9 个几何通道。',
      'The ablation drops nine inputs to the network while retaining the warp and surface check.',
    ),
  };
  function set(key) {
    for (const b of $('metrics').querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(b.dataset.m === key));
    const a = s.mean.adaptive[key],
      c = s.mean[base][key],
      scale = Math.max(...s.methods.map((k) => s.mean[k][key]));
    $('chart').innerHTML = s.methods
      .map((k) =>
        row(names[k], s.mean[k][key], scale, k === base ? 'baseline' : k === 'adaptive' ? 'active' : ''),
      )
      .join('');
    $('stat').textContent = key === 'psnr' ? signed(a - c) + ' dB' : ((a / c - 1) * 100).toFixed(2) + '%';
    $('headline').textContent = L(
      '固定权重 ' + c.toFixed(3) + '，像素模型 ' + a.toFixed(3) + '。',
      'Fixed weights ' + c.toFixed(3) + ' · pixel model ' + a.toFixed(3) + '.',
    );
    $('definition').textContent = definition[key];
    $('caveat').textContent = caveat[key];
    $('pairs').innerHTML =
      p(
        L(
          '每行依次是镜头编号、固定权重、像素模型和两者的差。',
          'Clip ID, fixed weights, pixel model, and signed difference.',
        ),
        'small',
      ) +
      s.shots
        .map(([id, kind]) => {
          const find = (k) => s.clips.find((o) => o.method === k && o.clip === id)[key];
          const x = find(base),
            y = find('adaptive');
          return (
            '<div class="pair"><span>' +
            id +
            ' · ' +
            shots[kind] +
            '</span><b>' +
            x.toFixed(3) +
            '</b><b>→</b><b>' +
            y.toFixed(3) +
            '</b><output>' +
            signed(y - x) +
            '</output></div>'
          );
        })
        .join('');
  }
  set('psnr');
  $('metrics').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) set(b.dataset.m);
  };
  $('method').innerHTML =
    p(
      L(
        '用游戏里的船、灯塔等网格单独渲染正交镜头。单次采样在像素内做周期偏移，参考图独立取 16 个子样本。比较的是同分辨率时序抗锯齿，所有参考图仅用于训练目标或离线评分。',
        'An orthographic renderer uses meshes from the game. Each input has one jittered sample. Sixteen distinct reference samples supply labels or offline scores. The task is same-resolution temporal antialiasing.',
      ),
    ) +
    p(
      L(
        '16 段训练、6 段选参、10 段测试，按镜头划分。先比较 81 种固定参数，再加入同训练样本拟合的固定权重模型。用验证集 PSNR 选出的对照，将约 61.46% 分给中心校正、38.54% 分给限幅后的回投。',
        'Sixteen clips train, six select and ten test. We evaluate 81 fixed configurations plus a global five-way fit on the same training samples. Validation PSNR picks the latter, about 61.46% centered and 38.54% clipped history.',
      ),
    ) +
    p(
      L(
        '像素模型有 965 个参数，从 24 维输入预测 5 个非负、总和为 1 的权重。训练分两阶段，先用固定滤波产生历史，再使用第一阶段的模型滚动产生历史。测试全程只沿用自身上一帧输出。',
        'The 965-parameter network converts 24 inputs to five nonnegative weights summing to one. Training first uses a fixed filter for history and then the frozen first-stage model. At test time each method rolls out its own outputs.',
      ),
    ) +
    p(
      L(
        '摄像机切换和新网格只出现在主测试中。每类只有一个样本，不能据此推断真实游戏、摄影视频或其他模型的表现。',
        'A camera cut and unseen meshes appear only at test time in the primary split. One clip of each does not establish generalization to other assets, real footage or production games.',
      ),
      'small',
    );
  const follow = doc.follow[1],
    chosen = follow.choice,
    blocks = follow.scores,
    before = blocks.raw,
    after = blocks[chosen];
  const losses = L(
    '第一组有七个画面输给固定权重，全部发生在起播后的第一帧。初始帧的采样位置偏离像素中心，这个偏差可能传到下一帧。',
    'All seven losses occurred one step after playback began. A shifted initial sample can carry a bias into the next frame.',
  );
  $('cold').innerHTML =
    p(losses) +
    p(
      L(
        '保留主结果，再用原来的验证集比较四种初始化方式。按第一个后续帧的 PSNR 选择中心校正，冻结权重和初始化方式，另取 12 段新镜头，含 4 次切镜。',
        'We retained the first result and compared four starts on the original validation set. First-step PSNR selected recentering. With the weights and rule frozen, we tested twelve fresh clips with four cuts.',
      ),
    ) +
    p(
      L(
        '起播和切镜后共 16 个后续帧都提高了。整段均值从 ' +
          before.clip.toFixed(3) +
          ' 升至 ' +
          after.clip.toFixed(3) +
          ' dB。',
        'All sixteen transitions improved. Across entire clips the mean rose from ' +
          before.clip.toFixed(3) +
          ' to ' +
          after.clip.toFixed(3) +
          ' dB.',
      ),
    ) +
    p(
      L(
        '这是发现问题后的独立复测。上方播放器始终保留第一组的原始输出。',
        'This is a separate follow-up to an observed issue. The player preserves the original outputs.',
      ),
      'small',
    );
  $('coldChart').innerHTML =
    p(L('重置后的第一帧 · dB', 'First step after reset · dB')) +
    Object.keys(blocks)
      .map((k, i) =>
        row(
          [
            L('初始采样', 'Original'),
            L('中心校正', 'Centered'),
            L('单帧滤波', 'Spatial'),
            L('无历史门控', 'Gate only'),
          ][i],
          blocks[k].first,
          35,
          k === chosen ? 'active' : k === 'raw' ? 'baseline' : '',
        ),
      )
      .join('') +
    p(
      L(
        '每段镜头等权。含切镜的镜头先合并两次过渡。此处只和原像素模型对照。',
        'Each clip counts equally. Both transitions are pooled for a clip with a cut. Comparison is to the original pixel model.',
      ),
      'small',
    );
  $('how').innerHTML =
    p(
      L(
        '播放器使用无损图集，来自四段测试镜头。点选像素时，浏览器会读取模型权重，用压缩过的几何特征和保存的上一帧现场计算。重算按钮在后台线程执行整帧，只计推理和特征处理时间。',
        'The player shows lossless plates from four test clips. The probe uses the actual weights, packed geometric features and the saved previous frame. The button runs a whole frame in a worker, timing feature processing and inference.',
      ),
    ) +
    p(
      L(
        '用同一套 JavaScript 核对 ' +
          port.frames +
          ' 帧。固定上一帧时的平均通道差为 ' +
          port.one.toFixed(5) +
          '，连续递推为 ' +
          port.roll.toFixed(5) +
          '，最大差 ' +
          port.rollPeak +
          '（0–255）。播放速度只指回放。',
        'The same JavaScript was checked over ' +
          port.frames +
          ' frames. Mean channel difference is ' +
          port.one.toFixed(5) +
          ' with the original prior, ' +
          port.roll.toFixed(5) +
          ' with recurrent JS outputs. Peak ' +
          port.rollPeak +
          ' on a 0–255 scale. Playback rate describes the replay only.',
      ),
      'small',
    ) +
    p(
      L('方法背景见 ', 'For background, see ') +
        link('https://doi.org/10.1111/cgf.14018', 'Yang, Liu & Salvi (2020)') +
        L(' 和 ', ' and ') +
        link(
          'https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-temporal/',
          'AMD FidelityFX',
        ) +
        L(
          '。本实验独立实现。代码、素材和评测有 AI 协助。',
          '. Independent implementation. Code, art and evaluation were AI-assisted.',
        ),
      'small',
    );
  $('downloads').innerHTML = [
    ['grid.csv', L('81 组参数', 'Validation grid')],
    ['test-clips.csv', L('逐镜头结果', 'Clip results')],
    ['adaptive.json', L('模型权重', 'Weights')],
    ['ablate.json', L('消融权重', 'Ablation')],
    ['port.csv', L('移植误差', 'JS parity')],
    ['index-data.json', L('完整摘要', 'Full summary')],
  ]
    .map(([url, label]) => '<a href="' + url + '" download>' + label + ' ↓</a>')
    .join('');
}
