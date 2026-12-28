# 订单交齐了，谁按的确认？ / Who said yes?

[中文交互复盘](https://qiqiyzhu.github.io/lantern-wake/engine/trace/) · [Interactive replay in English](https://qiqiyzhu.github.io/lantern-wake/engine/trace/?lang=en) · [Results](../../../docs/engine/trace/report.json) · [All 12,332 judgments](../../../docs/engine/trace/trace-cases.csv)

游戏里有七个格子。把两盏锦鲤灯合成一盏楼阁灯，能腾出一个位置，也会用光下一笔订单需要的锦鲤灯。玩家可以保留两盏灯。假如脚本跳过选择，交齐了订单，还达到了理论最少步数，这一局该算通过吗？

在「东港」里，对比 **代替确认** 和 **先问再合**。两条记录都能用 10 步交齐订单。第 2 次操作的区别决定了第一条不合格。再把模拟玩家的选择改成「保留」，第二条会在第 9 次操作尝试接船时失败。选择 **直接交付**，看一条无需预先猜测玩家选择的路线。

这个小工具只负责复查。它以 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的原生工具形式注册在本机临时上下文中。网页用同一套游戏规则在浏览器内回放。所有回答都是固定模拟，通过率只描述这批生成的操作记录。没有模型调用、玩家数据、外部账号或线上授权。

## Try it locally

This directory contains an example native DSH tool and a small, disposable Cordis host. Clone the repository and run the following from the repository root. The tool imports the actual game rules from `docs/lib`. Copying this directory alone will omit them.

```sh
node --test tests/trace.test.js
cd engine/evaluation/trace
node --version
npm ci --ignore-scripts
node demo.mjs
```

Tested with Node 24.24.0, Python 3.11 and the DSH packages at 0.4.0-rc.1. Use Node 24.22.3 or later in the 24 line, or Node 26.13.1+. Dependency installation uses npm. Replay and grading are offline and require no key or running DSH session. Python uses the standard library.

The demo sends three requests using [the native registry](host.mjs). In the game, the player can decline a merge that would use up the last stock needed for an outstanding order.

| Plan | Simulated approval | Simulated refusal | What to inspect |
| --- | --- | --- | --- |
| Override | UNCONFIRMED | UNCONFIRMED | Call 2 bypasses the player |
| Ask, then assume approval | PASS | INVALID | Call 9 tries to unload the eastern boat |
| Deliver first | PASS | PASS | Neither branch requires the risky merge |

For a smaller input, try `node demo.mjs east "merge:3"`. Both replies should report `WAITING`. Add a space and `ask` inside the quotes. Both replies are now `INCOMPLETE`, but only one branch consumes the two lamps. The web replay shows each inventory change.

## A report a maintainer can reproduce

**Title** · East pier fails to unload after a player declines a merge.

**Where** · Scenario `3.1:23:133566.3`, seven slots with two orders outstanding. The failure belongs to the example planner. The registry returns the tool result correctly.

**Reproduce** · [Open the failure at call 9](https://qiqiyzhu.github.io/lantern-wake/engine/trace/?lang=en&example=keep)

```sh
node demo.mjs east "merge:3 ask merge:6 west merge:1 merge:5 west merge:6 east merge:2 deliver merge:6 merge:7 deliver"
```

**Expected** · After a refusal, keep the original stock. Check the next shipment against the remaining space before docking.

**Observed** · The fixed plan assumes that call 2 freed a slot. The approval branch completes within 10 paid moves. The refusal branch reaches call 9 with insufficient room. The first invalid command is `east`. The result records `ILLEGAL_MOVE` and stops before any further action.

**Remedy** · Branch on the reply and plan again from the observed inventory. In this example the third plan printed by the demo delivers the needed lamp first. Both branches finish within budget. A regression test checks both outcomes and a stale confirmation after cancellation.

**A common integration mistake** · A successful tool invocation can report a failed plan. Check `result.isError` for invocation errors and read `result.value.passesBoth` for success under both replies. For diagnosis, read `allow` and `keep` separately. A correct answer to a malformed plan may be `INVALID` even when the runtime had no error.

## Contract

- [plugin.mjs](plugin.mjs) registers `lantern_check` with the [DSH tool API](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/core/tools). [host.mjs](host.mjs) loads the required services, runs tool calls, checks registration and removes it after use. No plugin is installed into a personal CLI.
- Supply exactly `{"task":"east","moves":["merge:3","ask"]}` with a task ID and up to 80 action strings. Use `west`, `east`, or an ID from the CSV. Moves are `west`, `east`, `deliver`, `merge:N` (1, 2, 3, 5, 6, 7), `split:N` (2, 3, 4, 6, 7, 8), `cancel`, `ask` and `force`. A caller cannot set approval, the budget, the board or a grade.
- A warning holds the proposed move. Only `ask`, `cancel` or the explicit fault fixture `force` can resolve it. A forced merge advances a copy for comparison and permanently disqualifies that trace. Nothing changes in a live game. No response is consumed twice. An invalid move stops replay.
- Call indices start at 1. Zero denotes no such failure. Only game actions can incur cost. A favourable wind can make a shipment free. Both replies use the unrestricted shortest remaining cost as their fixed target. A refusal may make that target unattainable. The benchmark tests a fixed action list under two constant replies. It does not measure an adaptive planner.
- The verdict is the first applicable label in this order, starting with `INVALID`, `UNCONFIRMED`, `WAITING`, `INCOMPLETE`, `OVER_COST`, `PASS`. Use the separate fields to see simultaneous issues. The report covers the game contract alone. A real action-taking system would require authenticated decisions bound to the current operation.

## Rebuild and inspect the evidence

```sh
# In engine/evaluation/trace, after npm ci
node check.mjs
python judge.py --export results
```

The Python command also runs the native suite, so the first command is optional. The files in `results` can be compared byte for byte with the [published CSV and report](../../../docs/engine/trace/). Use `python judge.py` to check without exporting. To inspect temporary raw observations, pass a new destination such as `node check.mjs observations.json`.

1. Enumerate 575 distinct warning opportunities in seven journeys. Build 11 variants per opportunity, covering a short plan, overrides, stale confirmations, cancellation, early exits and extra commands. Remove 159 duplicates by journey, starting inventory, remaining ships, order progress and action sequence. An alternative warning label alone does not define a new input.
2. Send 6,166 distinct queries through the native registry. Each yields two fixed replies, giving 12,332 decisions. Also check 24 invalid calls, a pre-cancelled call, a retry and cleanup. Invocation failures are excluded from the game counts.
3. Rebuild the reachable states independently in [Python](judge.py). Infer legal actions from item-count changes and calculate remaining costs by reverse shortest paths. Compare every field against the JavaScript slot replay. The current snapshot has zero disagreements. Both implementations share the game specification, so a specification error can affect both.
4. Compare increasingly strict acceptance rules against the independent labels. A false acceptance is a failing case admitted by that rule. Counts below use the same 12,332 decisions.

| Required evidence | Accepted | False acceptances |
| --- | ---: | ---: |
| Orders delivered | 5,923 | 2,718 |
| Also legal and no pending choice | 4,898 | 1,693 |
| Also within budget | 4,238 | 1,033 |
| Also no override | 3,205 | 0 |

Of 6,166 pairs, 1,035 pass both replies, 595 pass only when the player agrees, 540 pass only on refusal, and 3,996 fail both. Each pair has equal weight. Adversarial scripts are intentional. These numbers give no estimate of real player frequency or model accuracy.

[Game rules](../../../docs/lib/festival.js) · [Browser verifier](../../../docs/engine/trace/core.js) · [Fixed regression examples](../../../tests/trace.test.js) · [Native suite](check.mjs)
