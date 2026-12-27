# When should a lantern hint defer to search?

**Scope.** This is a supervised approximation of the game's shortest-path calculation. The levels, movements and costs are synthetic. The experiment uses no player data and does not estimate frustration or retention. The live game keeps its exact check, all seven spaces and the choice to continue. AI assisted with implementation and testing.

## Protocol

The choices below are fixed before training. For each of the seven existing families we shuffle cargo *within* the two piers independently, then draw 64 distinct schedules without replacement (deterministic xorshift seed 40321 plus family). The rules, cargo and board capacity stay fixed. Enumerate reachable board multisets after the first delivery, with one example per legal merge type. Keep a move only when both the original position and the position after the merge admit a completion. An extra step is an energy unit. A matching delivery of cargo can be free.

For each eligible move from s to t, the solver supplies an extra cost of 1 + D(t) − D(s), where D is minimum remaining energy. The target is whether this difference is strictly positive. This is **different** from the existing rule that warns when a merge removes the last copy needed by any pending order. The same order can be affected without increasing minimum cost. A different merge can lose a free shipment without directly consuming an order item.

* Split by **original** family, zero-based. Train on 0, 1, 3, 5, tune on 2 and report on 4 and 6. The split is intentionally small. The two test families are not a representative player population.
* Canonicalize exchanges of piers, switch the selected material family to the front, and ignore position permutations. The 44-value vector contains delivery stage, selected rank, 8 counts and two ordered future manifests. The server can see the full manifest. A 12-input ablation keeps only the stage, rank and board. No solution costs, labels, moves already spent or IDs enter the model.
* Keep one example per full vector. Resolve duplicate ownership in test, validation, train order, then by first encounter within that split. Verify that exact labels, rule flags and distances agree on all duplicates. The ablation can see the same **partial** board across splits by design. Check those collisions separately.
* Fit two ReLU layers of 32 units each in PyTorch for 24 epochs. Use AdamW with LR 0.003, weight decay 0.01, batch size 256 and unweighted binary cross-entropy. Run seeds 28 (primary), 91 and 137 using deterministic CPU kernels. The final epoch is the checkpoint. Export the primary weights rounded to eight decimal places. Recompute predictions with those exported constants, double precision, then quantize the sigmoid score to the nearest 1/10000 for display and decisions. Scores are not calibrated probabilities.
* Compare no warning, always warning, last-copy rule, board-only network, full network and exact search. Count a miss as three false alarms, a design choice and not a measured player preference. On validation choose the score threshold that minimizes that loss over 0.01 to 0.99 in 0.01 steps, breaking ties by fewer misses, then proximity to 0.50, then lower threshold. Route the nearest 20% to the threshold on validation to exact search, including boundary ties. Freeze this absolute margin before testing. Actual test referral rate can differ. The interactive slider is exploratory and does not replace the frozen result.
* Report confusion counts, precision, recall, F1, PR average precision with ties, Brier loss, weighted errors per 100 and routed counts. Show both test families for the primary run. The solver comparison reuses the labeling algorithm as an oracle, so zero error is by construction. Routing counts are not a latency or compute benchmark.

## Reproduce locally

Use the directory containing `native/` as the working directory. Node 24 and Python 3.11 with NumPy 2.4.6 and PyTorch 2.7.1 were used. A GPU is not needed. The built-in Godot regression checks do not require either ML library.

```sh
node evaluation/merge-rows.mjs merge-run
python evaluation/merge-train.py merge-run
node evaluation/merge-check.mjs merge-run
```

The first command creates `moves.csv` and `routes.json`. The trainer emits `merge-model.json`, `merge-report.json` and `merge-cases.csv`. The JavaScript check reconstructs the observations and solves the test levels again. Library versions or CPU kernels may slightly change a retrained model. To check the shipped checkpoint without retraining, run `node evaluation/merge-check.mjs evidence`.

### Reading a row

`family,schedule,sent,west,east,board,merge,remaining,extra,rule,score,partial`. Schedule and board are digit strings, not integers. West and east count ships already taken. Board omits empty cells. Merge is the piece ID to combine. Inputs map to the IDs in `reference/festival.js`. Remaining and extra are exact costs. Score and partial are integers between 0 and 10000. Only the first seven columns are available to the full model. The board-only model also ignores schedule and pier history.

## Observations from the frozen split

The generator examined 224,181 state instances across 448 schedules. Five starting layouts were unsolvable. It excluded 7,487 moves without two finite distances. Of 324,835 comparable examples, 59,451 remained after canonicalization. Cross-split duplicate removal dropped 749 validation rows and 5,331 training rows. No full input overlapped two splits. The test set contained 3,015 positive actions out of 19,618 unique examples.

| Primary run | Misses | False alarms | Search calls by policy | Weighted errors per 100 |
| --- | ---: | ---: | ---: | ---: |
| Never warn | 3,015 | 0 | 0 | 46.11 |
| Warn on loss of last order item | 2,908 | 1,285 | 0 | 51.02 |
| Board only | 321 | 4,938 | 0 | 30.08 |
| Board and manifest | 468 | 2,884 | 0 | 21.86 |
| Full model with referral | 98 | 2,374 | 4,473 | 13.60 |
| Exact labels | 0 | 0 | 19,618 | 0 |

**Release decision.** The primary full network had AP 0.715 versus 0.470 on board-only inputs. This is a ranking result. It made more misses at its validation-selected threshold than the board model. The frozen full referral policy routed 22.8% of held-out cases, with recall of 96.7% and precision of 55.1%. The low-prevalence test family (ID 6) had only 422 positive cases in 11,039 examples. The policy missed five but generated 1,769 false alarms, costing 16.16 per 100 versus 11.47 for never warning. This is a poor fit for a frequent in-game interruption. We retain exact advisory hints in the game. The learned policy stays in the evaluation tool.

Seed 28 was kept as the primary run even though 91 and 137 gave lower referral losses (10.87 and 10.93). All six fits were repeated locally. The environment produced identical files on both runs. The test set spans only two families and many cases share trajectories. The curated six puzzles are post-hoc illustrations, not an additional test.

## Integration guide

Use the browser's exported model without an ML runtime. From the containing engine directory, launch a Node REPL in module mode or save the following as a local .mjs file. The model interface takes a seven-piece board padded with zeros, a legal merge piece, a delivery stage, pier progress and an eight-character manifest. Validate the schedule with validSchedule before evaluation. The learner is not designed for unreachable or already terminal positions.

```js
import {readFileSync} from 'node:fs';
import {input,predict,readCases,verifyMove} from './evaluation/merge-predict.mjs';
import {packs,fairGraph,keyOf,validSchedule} from './reference/festival.js';
const load = name => readFileSync('evidence/'+name,'utf8');
const row = readCases(load('merge-cases.csv'))[2170];
if (!validSchedule(row.id,row.schedule)) throw Error('Check the two piers');
const {full} = JSON.parse(load('merge-model.json'));
const {cut,margin} = JSON.parse(load('merge-report.json')).runs[0].params.full;
const value = predict(full,input(row,packs));
const refer = Math.abs(value-cut) <= margin;
const graph = fairGraph(row.id,7,true,row.schedule);
const {before,after} = verifyMove(row,graph,keyOf);
console.log({value,refer,warn:refer ? after>before : value>=cut,before,after});
// Expected: { value: 3367, refer: false, warn: true, before: 11, after: 12 }
```

An unreachable sample, missing weights, invalid manifest or label mismatch should halt the evaluation. Do not turn an exception into an automatic "safe to merge" result. Replay a known fixture and check that the model and label files belong to the same release before resuming.
