# 帆影逐帧 · A sail in motion

[拖动分界线](https://qiqiyzhu.github.io/lantern-wake/engine/frames/) · [退步样本](https://qiqiyzhu.github.io/lantern-wake/engine/frames/?example=loss) · [Inspect in English](https://qiqiyzhu.github.io/lantern-wake/engine/frames/?lang=en) · [All 2,880 rows](../../docs/engine/frames/test-frames.csv)

红帆从灯塔背后穿过，哪些像素可以沿用上一帧？实验把游戏中的网格放到独立的正交渲染器里，检查同分辨率抗锯齿。网页可以对照四段镜头、查看每个像素的五种候选颜色、在本机重算单帧，导出模型输入和权重。

在原始 10 段合成测试镜头中，逐像素门控比固定权重平均高 **0.817 dB**。但 310 帧里有 7 帧退步，全部出现在第一次沿用历史画面时。我们保留原始实验，再单独验证初始化修正。成绩只适用于这组镜头，尚无玩家盲测、实机帧率或真实视频质量结论。

## What the model sees

The renderer imports the game's [original meshes](../../docs/helm/craft.js). It creates new deterministic paths with moving boats, a foreground tower, animated glints and shadows. The orthographic CPU rasterizer interpolates previous vertex positions and depths with the current triangle's barycentric coordinates. Water is an analytic plane. Its brightness changes independently of geometric motion. All geometry is rigid. The reference averages a separate 4 × 4 grid of samples in display RGB. A repeating sequence of eight offsets supplies the single observed sample. No observation lies on that reference grid.

The task is **same-resolution temporal antialiasing at 256 × 144**. The [survey by Yang, Liu and Salvi](https://doi.org/10.1111/cgf.14018) discusses sample accumulation and history validation. The [AMD FSR 2 manual](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-temporal/) describes depth, motion and jitter in a temporal upscaler. These are background references. This study implements its own simpler renderer and filters.

* Motion is **previous minus current**, in pixels, excluding jitter. The previous output is sampled at the warped coordinate. For the previous G-buffer lookup add the current jitter and subtract the previous jitter. Both locations must be in bounds. Sample the previous object and depth at the nearest location. Accept the surface only when IDs agree and the absolute depth difference is below 0.09 world units.
* The network combines the observed RGB, a bilinearly recentered estimate, a Gaussian estimate, warped history and a version of that history clamped to a local 3 × 3 color box. If the guard fails, both history candidates become the recentered estimate. The two corresponding weights can remain positive while actual history contribution is zero.
* The network sees 15 photometric and jitter features and 9 geometric features. The latter include a normal dot product, depth difference, silhouette and fractional motion. The architecture is 24 → 24 → 12 → 5 with SiLU hidden layers and softmax. Its 965 parameters are [plain arrays](../../docs/engine/frames/adaptive.json). Each method feeds back its own rounded 8-bit outputs. The initial frame and the cut reset temporal methods to the current sample. The purely spatial method always processes a single frame.
* The two stages each use 507,904 training examples with replacement. Each eligible frame contributes 512 uniform locations plus 512 sampled from high-contrast, boundary or rejected in-bounds pixels. The first stage uses an untuned fixed initializer for preceding images. The second rolls out the frozen first-stage model and regenerates candidates. Optimize RGB MSE scaled by 1,000 with AdamW, weight decay 0.001. Reset optimizer state between stages. The seed, learning rates, training schedule, camera IDs and original comparison families are in [protocol.json](protocol.json).

## What changed

The split unit is a whole path. Sixteen training clips and six validation clips precede ten test clips. Frames from one path do not cross splits. Assets, shot families and the renderer are shared. Camera cut 415 and previously unseen meshes 448 are individual stress cases. Neither appears in the first 22 clips.

We select the best parameters for five fixed filter families using [81 validation configurations](../../docs/engine/frames/grid.csv). Two supplementary controls use the same sampled training positions as the full gate. The constant gate solves constrained least squares over 31 nonempty simplex faces twice. The ablation zeros the final nine input channels in both training and inference. It retains geometric reprojection and the guard. Before scoring test images, the validation winner among all non-adaptive filters was the constant gate with 61.46% recentered current color and 38.54% clamped history. The selection file records parameters and input hashes.

| Method | PSNR ↑ | MAE ↓ | Temporal ↓ | Exposed ↓ |
| --- | ---: | ---: | ---: | ---: |
| Single sample | 26.534 | 3.338 | 4.721 | 11.811 |
| Unaligned history | 27.040 | 4.218 | 4.385 | 14.215 |
| Reproject | 28.411 | 3.334 | 3.278 | 22.128 |
| Guard and clamp | 29.760 | 2.607 | 2.344 | 11.811 |
| Spatial only | 31.168 | 2.304 | 2.666 | 6.982 |
| Spatial plus guarded history | 31.583 | 2.290 | 2.313 | 6.982 |
| **Fixed weights** | **32.016** | **2.080** | **2.048** | **6.633** |
| Train without geometry in gate | 32.613 | 1.865 | 1.940 | 6.564 |
| **Full gate** | **32.832** | **1.802** | **1.851** | **6.592** |

Each clip contributes one equally weighted score. PSNR uses pooled MSE across frames 1–31 and all RGB channels within the clip, with peak 255. Frame 0 is recorded so the warm-up can be inspected. MAE uses the same display scale. Temporal error is the absolute change in signed reconstruction error after bilinear motion compensation on matching surfaces. Exposed error is MAE on in-bounds surface mismatches, a proxy affected by the depth threshold. Both masked metrics exclude cut transitions and pool by valid pixel count within each clip. Zero-count frame entries are blank. The gate without explicit geometry inputs wins narrowly on the exposure proxy. Differences under a single renderer do not predict a viewer's preferences.

All ten clip deltas are positive. [Clip scores](../../docs/engine/frames/test-clips.csv) and the [machine-readable report](../../docs/engine/frames/index-data.json) include the failures. On individual frames the full gate wins 302 times, loses seven and ties once. The largest gain is +1.339 dB on [316/09](https://qiqiyzhu.github.io/lantern-wake/engine/frames/?example=best&lang=en). The worst change is −0.291 dB on [301/01](https://qiqiyzhu.github.io/lantern-wake/engine/frames/?example=loss&lang=en).

### Follow-up after inspecting failures

All seven losses occurred one step after startup. We kept the original results and tested four reset rules on the original **validation** set. Selecting by PSNR one step after reset chose bilinear recentering over raw, a spatial blend and a gate with no valid history. We fixed that choice and reused the same trained weights. [Twelve additional seeds](reset.json) include four cuts. There are 16 transitions across the twelve new synthetic clips.

First-step PSNR improved in all 16 transitions. The clip-weighted value rose from 31.992 to 32.678 dB. The two transitions in a cut clip are pooled in MSE before calculating its PSNR. Whole-clip PSNR rose from 33.155 to 33.284 dB. The spatial blend nearly ties on that secondary metric. This is a post-hoc follow-up under the same scene generator. The [selection](../../docs/engine/frames/start-select.csv) and [repeat](../../docs/engine/frames/start-repeat.csv) tables remain separate from the primary comparison.

## Run from a checkout

Use a little-endian machine, Node 20+ and a local Python 3.11 environment. The recorded run used Node 24.16.0, NumPy 2.4.6, OpenCV 4.13.0.92 and PyTorch 2.7.1 on CPU. The installed torch build had CUDA support but this run never used a GPU. Reserve about 2 GB for the working buffers and generated data. No weights or training data are fetched by the scripts.

```sh
cd studies/wakeframes
python -m pip install -r requirements.txt
python reproduce.py
```

This generates train and validation clips, selects parameters, trains both gates and the global control, runs invariants and scores validation before generating test frames. It then runs the reset experiment and rebuilds published data, weights and WebP plates in `docs/engine/frames/`. Run in a clean checkout if preserving local changes. The scratch directories `.cache/` and `.runs/` stay untracked. Set `LW_FRAMES_CACHE` to relocate raw buffers. A new renderer or asset digest selects another cache. Small numeric changes across CPU kernels, JS engines or library versions can propagate through quantized history.

```sh
# Fast local checks from the repository root
node --test tests/wakeframes.test.js
node studies/serve.js 4328
# Open http://127.0.0.1:4328/engine/frames/
```

Run `python -m unittest -v test_frames` inside this folder to check the packed layout, masks, reset, loss definitions and output reconstruction. The intervention check requires fitted models. It inverts the reference while holding observations fixed and verifies identical inference outputs. A separate inverse projection test reconstructs previous coordinates from depth and rigid transforms.

## Browser path

Four selected clips are shown, including the largest positive and negative changes. They illustrate the aggregate result and are not an unbiased sample. The viewer loads lossless WebP atlases on demand and keeps at most two decoded clips cached. Colors are exact 8-bit exports. Motion is represented at the OpenCV interpolation resolution of 1/32 pixel. The acceptance bits are exact. Some normalized features use eight bits. The [JS model](../../docs/engine/frames/probe.js) runs on local inputs without the target. The frame button times a single worker computation using saved previous output. It excludes data transfer, fetching, decoding and display.

The [port check](../../docs/engine/frames/port.csv) spans 128 frames and 14,155,776 channel values. Against Python, mean absolute difference is 0.00132 with the saved predecessor and 0.00208 when JS feeds back its own output. The maximum channel difference is 1 in both. Discrepancies are visible in the report. The player runs at a nominal 12 frames/s from prerecorded plates. No live throughput claim is made.

Code, art and evaluation were developed with AI assistance. No player telemetry, personal records or external training images are included.
