# When a faster warning changes the answer

[Try the C++ kernel in a browser](https://qiqiyzhu.github.io/lantern-wake/engine/relay/) · [The original training split](../MERGE-STUDY.md) · [Every recorded sweep](../../evidence/timings.json)

A player can merge two items now or leave them for a later ship. For each candidate, the target is whether committing that merge increases the shortest path cost. The game keeps its deterministic hints and never plays on the player's behalf. This is an offline implementation study using simulated states. It measures neither player outcomes nor frame rate.

## Decision and counterexample

Keep FP64, store each source neuron's outgoing weights together and skip exactly zero activations. The inner loop then updates independent outputs in contiguous memory while preserving the addition order within each output. Out of 863,192 input entries, 653,301 are zero. Dropping these multiplies is safe here because inputs and bounded weights must be finite. Both hidden layers have 32 units. The full model has 44 inputs and one output, 2,529 parameters in total. The C++ implementation is freestanding and uses no imported Wasm functions.

For the SIMD-enabled WebAssembly build processing all 19,618 rows per call in Node.js, pooled median sweep times were 22.862 ms (dense), 7.029 ms (transposed), 5.784 ms (also skipping zeros) and 4.565 ms (FP32 with the same layout and skipping). The ratio of the first and third medians was 3.95 on the recorded host. The native x64 medians for the same comparison were 13.977 and 4.610 ms. A different machine, background load, runtime or batch size can change this comparison. The generic Wasm target does not require SIMD. A SIMD-enabled build allows vectorization without claiming how many lanes the runtime uses.

- Each of the first three FP64 implementations matched every stored four-decimal score. The preflight also compares their unrounded outputs. FP32 changed three stored scores by a single unit with no final decision changes.
- The fifth implementation quantizes weights per output channel with signed symmetric levels from −127 to 127, then dequantizes before FP32 accumulation. Biases stay floating point. This probes the effect of weight precision only. It makes no INT8 throughput or memory claim.
- Keep the original threshold of 0.0300 and review band of ±0.0298, inclusive. A review substitutes the precomputed exact-search label. Across the same cases, quantization changed 8,042 rounded scores, 90 raw threshold decisions, and 159 review assignments. These sets overlap. 71 final warnings changed, of which 48 became wrong and 23 became correct. False positives rose from 2,374 to 2,399, with 98 misses in both cases.
- [Sample 74](https://qiqiyzhu.github.io/lantern-wake/engine/relay/#inspect-74) scored 0.0554 and received a search review. With quantized weights its score became 0.0628, above the review ceiling. The extra warning is wrong because merging the two paper pieces still allows an optimal route. This explains why comparing only raw threshold decisions misses the regression.

A new production proposal would need to reselect any routing policy on validation data and evaluate once on fresh held-out routes. These correlated, fixed test cases should not be used to tune that policy.

## Repeat from the engine directory

Use Node 24, Python 3.11+ (without `-O`), and Zig 0.13.0 as the C++17 compiler. Set `ZIG` to its executable or put `zig` on PATH. Use a little-endian host. The recorded native target was Windows x64. Linux and macOS flags are included for local comparison but have not been benchmarked in this report. Run from a clean working directory of the engine archive. The source archive contains no native library. Only load libraries built locally from the inspected source.

```sh
python evaluation/relay/build.py build/relay --native
node evaluation/relay/check.mjs build/relay evidence --time
python evaluation/relay/host_check.py build/relay
```

Omit `--native` and the final command for the WebAssembly-only check. Omitting `--time` still runs score checks, chunk and boundary tests and emits the binary arrays for native comparison. `host_check.py` expects those arrays. The JS runner checks all rows against the original scorer, validates exports, rejects extra imports, checks invalid inputs, and compares raw outputs across two targets and eight call sizes. For each of five implementations the native runner checks the same 19,618 binary64 output slots against the Wasm bytes using four chunk sizes, including a partial tail. That is 98,090 distinct output positions across the five variants.

For three independent process runs after compilation, save this as a temporary Python script in the engine directory and run it. It creates only local measurements under `build/relay`.

```python
from pathlib import Path
import shutil, subprocess, sys

p = Path("build/relay")
for rep in range(1, 4):
    subprocess.run(["node", "evaluation/relay/check.mjs", p, "evidence", "--time"], check=True)
    subprocess.run([sys.executable, "evaluation/relay/host_check.py", p], check=True)
    for f in ["host-times.json", "node-core.wasm.json", "node-lanes.wasm.json", "checks.json"]:
        shutil.copyfile(p/f, p/f"{rep}-{f}")
subprocess.run([sys.executable, "evaluation/relay/report.py", p], check=True)
```

Each process performs two warm-up sweeps per timed implementation, then 21 sweeps with rotating order. A sweep visits every row exactly once. The two Wasm call sizes are 1 (19,618 calls) and 19,618 (one call). The host library uses one call. The timer includes calls into the kernel and writes to preallocated output memory. It excludes compilation, feature packing, model preparation, sigmoid conversion, route search, rendering and I/O. Report the median and nearest-rank p95 of all 63 measurements per configuration. For 63 values the p95 is sorted value 60. No outliers are removed.

In the web interface, the saved series and the local 21-round single-process run are separate. The worker must reproduce the stored score checks first. Stopping a run or hiding the page keeps the previous complete result. You can export the raw series. WebAssembly and the data files are served from the site origin and no benchmark result is uploaded.
