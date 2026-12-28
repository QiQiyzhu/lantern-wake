# 灯潮航线 · 译制室 / Dubbing room

[看成片](https://qiqiyzhu.github.io/lantern-wake/tales/dub/) · [Blind listening](https://qiqiyzhu.github.io/lantern-wake/tales/dub/?lang=en&example=listen) · [错词](https://qiqiyzhu.github.io/lantern-wake/tales/dub/?example=boat) · [单帧跳变](https://qiqiyzhu.github.io/lantern-wake/tales/dub/?example=blink) · [Mid-shot crop](https://qiqiyzhu.github.io/lantern-wake/tales/dub/?lang=en&example=drift)

给 34 秒的双船复盘加上英文解说。观众可以听两种混音，查识别模型错在哪个词，逐帧对照中英文画面，修改字幕并下载新文件。所有选择只在本地保留。游戏使用脚本模拟。本片没有真人演员或访谈，配音是合成语音。AI 参与了文案、媒体制作、编程和评测。

做了三个可验证的取舍。

* 逐句调整配乐让每句人声相对配乐更均衡。两款识别模型合计需要 51 次词级编辑，固定音量需要 48 次。发布版选逐句处理，同时保留固定版供盲听，暂不推断真人偏好。
* 连续七帧适合稳定的时间差。只跳一帧时，相邻帧反而会让问题被忽略。检查闪帧应保留单帧分数和原始画面。
* 先用 12 帧估计画幅变化，能处理本片固定裁切。若裁切出现在片中，首段的估计就失效。需要重新分段校准。

## Scope and evidence

This is one original gameplay short with a fixed music and effects stem. The game renders Chinese and English titles separately. The adaptation and synthesis were prepared before this experiment. There are no faces to lip-sync. The pipeline starts with a supplied script, a processed synthetic narration and two localized renders. It does not perform automatic translation, OCR or speaker cloning.

* [Chinese cut](../../docs/tales/chest.mp4) and [English cut without voice](../../docs/tales/chest-en.mp4) share identical audio packets and timestamps.
* [Script](script.json) uses half-open frame intervals. One frame is 2,000 samples on the 48 kHz audio clock.
* [English master](../../docs/tales/dub/voyage-en.mp4) carries the original English H.264 stream, AAC narration mix and two switchable mov_text subtitle tracks. External [English](../../docs/tales/dub/en.vtt) and [Chinese](../../docs/tales/dub/zh.vtt) captions are also available. The web player keeps the transcript outside the gameplay region.
* [Playback receipts](../../docs/tales/dub/mix.json) include media SHA-256, length-prefixed elementary stream hashes and packet clocks. [Cue metrics](../../docs/tales/dub/cues.csv) use the original stems. The browser can export local edits but never changes the reference.
* [Game analysis](https://qiqiyzhu.github.io/lantern-wake/tales/#en) explains the two openings, seed 20261344, and the larger simulation behind the voice-over.

## Reproduce from the repository root

Use Python 3.11 and a recent Node.js with ES modules. Work inside a fresh environment. The static player requires no model or sign-in.

```sh
python -m venv .venv
# Linux or macOS
. .venv/bin/activate
# Windows PowerShell uses .\.venv\Scripts\Activate.ps1
python -m pip install -r studies/dub/requirements.txt
python studies/dub/render.py --out studies/dub/rendered
python studies/dub/frames.py --input studies/dub/rendered
python studies/dub/register.py --input studies/dub/rendered
python studies/dub/test_dub.py
node --test tests/dub.test.js
node studies/serve.js 4328
```

Open [the local player](http://127.0.0.1:4328/tales/dub/). The player and tests read the checked-in release. The first three scripts write into a separate output directory. Compare those artifacts with [the published files](../../docs/tales/dub/). The Python tests decode the embedded cues and compare the optimized seven-frame calculation to direct pixel errors on independent synthetic arrays. Node rebuilds the scorecards and uses a second edit-distance algorithm. The tests need no model weights.

For the optional English ASR rerun, fetch the two official [Whisper](https://github.com/openai/whisper) weights into a local cache once. Use a PyTorch wheel suitable for your CPU or GPU. The original evaluation ran on CPU with four threads and the 2.7.1+cu118 build. Weight files are not part of the repository.

```sh
python -m pip install -r studies/dub/recognition.txt
python -c "import whisper; [whisper.load_model(n, device='cpu') for n in ('tiny.en','base.en')]"
python studies/dub/asr.py --input studies/dub/rendered
```

The evaluator checks the model hashes against the installed Whisper package before inference. Supply `--weights PATH` for another cache. No speech or labels leave the device. Generated timings are machine-specific. Changes in FFT, video, model or encoder builds can affect bytes and small numerical differences.

## What was compared

### Sound

1. Add the prepared stems directly.
2. Use one fixed gain for the background.
3. Calculate background gain for each cue, aiming for a +8 dB voice margin during speech. Use 115 ms attack and 270 ms release ramps. Limit background gain to −23 through −3 dB.

Voice activity uses 20 ms windows of the isolated narration. Its threshold is the higher of −48 dBFS and 24 dB below the 95th percentile of window RMS in dB. The background combines music and effects. Both controlled variants match aggregate background RMS during speech. Three final mixes target −20 LUFS integrated. Fourfold oversampling estimates peaks after AAC decode. The measurements apply to this project only.

| Mix | LUFS | Estimated peak, dBFS | Lowest cue margin, dB | Cues below +6 dB |
| --- | ---: | ---: | ---: | ---: |
| Direct | −20.039 | −5.157 | −7.100 | 10 |
| Fixed | −20.031 | −1.938 | 5.141 | 2 |
| Adaptive | −20.034 | −1.724 | 8.000 | 0 |

The three repeat builds on a single Windows CPU host with FFmpeg 9.0.2 took 4.301, 4.421 and 4.206 seconds by summed stage timers. All ten rendered artifacts were byte-identical to the release. Timing excludes source generation, spatial analysis, recognition and application startup.

### Recognition

[All 40 decodes](../../docs/tales/dub/asr.csv) · [Normalized counts and individual edits](../../docs/tales/dub/asr.json)

Decode each of four versions with Whisper tiny.en and base.en, temperature zero, FP32, English transcription, no prompt and no previous text. Each version runs on five paths. These are the release waveform, 48 kbps mono AAC, a 300–3400 Hz bandpass through 8 kHz, two simulated echoes and playback at 95% speed with pitch following speed. Downmix to mono and resample to 16 kHz. Lowercase, split into alphanumeric words and normalize 15 to fifteen. Report unit-cost insertion, deletion and substitution counts.

| Version | tiny.en edits | base.en edits | Combined edits / 770 words | WER |
| --- | ---: | ---: | ---: | ---: |
| Dry narration | 10 | 3 | 13 | 1.69% |
| Direct | 131 | 82 | 213 | 27.66% |
| Fixed | 33 | 15 | 48 | 6.23% |
| Adaptive | 38 | 13 | 51 | 6.62% |

The denominator is ten readings of the same 77-word script. No independent listener sample, human rating or general model benchmark is implied. A pooled ranking hides disagreements. On the released waveform, base.en made one edit on fixed and none on adaptive. Tiny.en went from five to seven. A listening trial randomizes A/B order and waits for playback of both clips. One downloadable result records the line, hashes, mapping, preference and concern. Nothing is uploaded. A later human study would need independent raters and scripts, consent, a predeclared primary measure and reporting by clip and listener.

### Picture

[Frame rows](../../docs/tales/dub/frames.csv) · [Scorecards](../../docs/tales/dub/frames.json) · [Spatial control](../../docs/tales/dub/registration.csv) · [Estimated transforms](../../docs/tales/dub/registration.json)

Only frames 96–419 share the two-board composition. For each center 111–404, compare the English query to the Chinese reference over ±12 frames by luma mean squared error. Positive offsets take a later English frame. Search order resolves exact ties by magnitude, then negative first. Inject 0, ±1, ±3, ±6 and ±10 frame shifts. The single-frame test omits zero to avoid duplicate clean cases. The comparisons use the whole frame at 90 × 160, two fixed play areas at 76 × 49 each, or those areas over seven frames. Fallback uses the single-frame estimate when it differs by more than one frame from the seven-frame estimate. An alert means an estimated offset above one frame in magnitude. Count false alerts at zero and misses at absolute shifts of at least three.

| Test | Cases | Exact, full | Exact, areas | Exact, seven | Exact, fallback |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stable shift across three render conditions | 7,938 | 7,331 | 7,740 | 7,938 | 7,929 |
| One replaced frame across the same conditions | 7,056 | 6,520 | 6,880 | 117 | 5,272 |
| Small fixed crop with a stable shift | 2,646 | 1,096 | 1,191 | 1,791 | 1,353 |

The first three conditions are original, downsampled and contrast-reduced. These are correlated injected cases from one shot. The simple fallback reduces large misses on isolated jumps but loses exact matches versus single-frame scoring. Neither approach solves spatial misalignment.

The separate spatial study estimates one affine transform with masked enhanced correlation coefficient alignment on the average of frames 96–107. It scores disjoint frames 108–419 with centers 120–407 and no labels available to the estimator. Each of five variants has 2,592 tests. The original was already aligned. After correction the fixed upper-left crop, lower-right crop and black-border exports went from 117, 149 and 55 false alerts to zero out of 288 clean cases each. A crop introduced at frame 250 still produced 65 false alerts and 68 misses. Static calibration cannot anticipate mid-shot changes. Use per-shot review before release. Canvas previews are illustrative. The exported tables use the decoded Y plane, including source compression.

## Editorial checks

Keep the boat, chest and tide terminology consistent. Confirm the distinction between one example and the larger simulation. Listen for duplicated syllables or abrupt timbre changes across cue boundaries. Flag drift separately from spelling and balance. The two ASR systems serve as a screening aid. The published master keeps the written script even where a decoder disagrees. Revisit a mix when a listener cannot recover a critical word, and verify subtitles on a phone before distributing a new cut.
