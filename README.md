# 灯潮航线 · Lantern Wake

一款可以从头玩到结局的六角格策略游戏，以及一套用来回答「为什么这关失败」的关卡分析工具 **潮镜 TideLens**。

**[立即试玩](https://qiqiyzhu.github.io/lantern-wake/)　[一手之差 · 3D 航路推演](https://qiqiyzhu.github.io/lantern-wake/helm/)　[打开分析台](https://qiqiyzhu.github.io/lantern-wake/lab/)　[34 秒同屏录像](https://qiqiyzhu.github.io/lantern-wake/tales/)　[交互式复盘](https://qiqiyzhu.github.io/lantern-wake/study/)　[下载复现实验](https://qiqiyzhu.github.io/lantern-wake/data/research-kit.zip)**

[两步交单 · 轻量试玩](https://qiqiyzhu.github.io/lantern-wake/play/)　[试玩工坊 · 编辑与导出](https://qiqiyzhu.github.io/lantern-wake/studio/)　[四条航路复盘](https://qiqiyzhu.github.io/lantern-wake/play/#proof)

[双港之夜 · Godot 4.6 实录和逐步复盘](https://qiqiyzhu.github.io/lantern-wake/engine/)　[原生源码](engine/)　[23 个故障验证记录](engine/evidence/result.json)

[模型在哪些局面会猜错？](https://qiqiyzhu.github.io/lantern-wake/engine/learner/)　[在浏览器跑 C++ 推理，重放 71 次改判](https://qiqiyzhu.github.io/lantern-wake/engine/relay/)　[复现实验 / English](engine/evaluation/relay/)

[帆影逐帧 · 比较时序抗锯齿](https://qiqiyzhu.github.io/lantern-wake/engine/frames/)　[测试集退步样本](https://qiqiyzhu.github.io/lantern-wake/engine/frames/?example=loss)　[English](https://qiqiyzhu.github.io/lantern-wake/engine/frames/?lang=en)　[重跑渲染、训练与逐帧验证](studies/wakeframes/)

[译制室 · 试听英文配音](https://qiqiyzhu.github.io/lantern-wake/tales/dub/)　[看一次短暂的跳帧](https://qiqiyzhu.github.io/lantern-wake/tales/dub/?example=blink)　[English](https://qiqiyzhu.github.io/lantern-wake/tales/dub/?lang=en)　[复现混音、识别和对帧实验](studies/dub/)

[订单交齐了，谁按的确认？](https://qiqiyzhu.github.io/lantern-wake/engine/trace/)　[Agent replay in English](https://qiqiyzhu.github.io/lantern-wake/engine/trace/?lang=en)　[DSH 原生工具与复现步骤](engine/evaluation/trace/)

在仓库根目录运行 `node --test tests/trace.test.js` 检查游戏规则。进入 `engine/evaluation/trace` 后运行 `npm ci --ignore-scripts` 和 `node demo.mjs`，比较同一条操作记录在两种模拟回答下的结果。

![红帆船在海灯之间寻找返航的路线](preview/lantern-wake.webp)

![同一版海图固定随机种子，替换第一步](preview/one-move.webp)

[SQL 工作台](https://qiqiyzhu.github.io/lantern-wake/sql/) · [沿转败明细回放](https://qiqiyzhu.github.io/lantern-wake/sql/#losses) · [查询提早解锁的账本](https://qiqiyzhu.github.io/lantern-wake/sql/#unlock) · [如何复查](studies/SQL.md)

[下一班 · 订单判断练习](https://qiqiyzhu.github.io/lantern-wake/transfer/) · [两种教学方案与回执复核](https://qiqiyzhu.github.io/lantern-wake/transfer/#desk) · [实验说明](studies/TRANSFER.md)

**LW 1.8.0** · 主线与研究工具均可离线重放。立体推演使用 Three.js 0.188.0，随包保留 [MIT 许可](docs/helm/LICENSE.txt)。不支持 WebGL 2 时保留二维推演和接手操作。

[雾港试航](https://qiqiyzhu.github.io/lantern-wake/fog/) · [接手一次 Codex 实录](https://qiqiyzhu.github.io/lantern-wake/fog/#pilot) · [看 30 秒短片](https://qiqiyzhu.github.io/lantern-wake/fog/#film) · [13,032 局规划实验](https://qiqiyzhu.github.io/lantern-wake/fog/#report) · [复算方法](studies/FOG.md)

[第三班换船实验](https://qiqiyzhu.github.io/lantern-wake/lab/#dispatch) · [64 秒产品演示](https://qiqiyzhu.github.io/lantern-wake/lab/#tour) · [造灯铺的一个选择](https://qiqiyzhu.github.io/lantern-wake/#choice) · [合成前的订单提示如何验证](https://qiqiyzhu.github.io/lantern-wake/study/#choice)

[珍珠与解锁](https://qiqiyzhu.github.io/lantern-wake/lab/#pearl)可以改宝箱奖励和尾迹门槛，对照逐局计分与存档余额，再从任意一次入账跳回录像。[下载 Excel 数值表](https://qiqiyzhu.github.io/lantern-wake/data/balance.xlsx)，可修改撞击、奖励和订单参数，并用固定模拟记录检查结果。

[![试着选一艘船，看相同第一手在不同船序下的代价](preview/fog-harbor.webp)](https://qiqiyzhu.github.io/lantern-wake/fog/)

[两条同样短的提示路线](https://qiqiyzhu.github.io/lantern-wake/study/#coach)在第 14 次操作分开。同样 18 步交完三单，先帮玩家留住订单材料，少弹两次提醒。

复现 [12 个错误版本的检出结果](studies/QUALITY.md)，或查看 [海图动画回调的前后对照](studies/MOTION.md)。

## 用一分钟检查作品

1. 打开[第一关](https://qiqiyzhu.github.io/lantern-wake/?level=1)。点两盏灯，停在灯塔。结算后按「复盘」就能看到这一局的每一步。
2. 看一条[通关变失败的路径](https://qiqiyzhu.github.io/lantern-wake/lab/#runs?lv=12&bot=0&kind=down&seed=20261344&step=1)。第 12 关起始潮能从 1 变为 2，同一个策略首步转向 F1 拾取宝箱并击破守卫，最终超时。
3. 打开[单变量实验](https://qiqiyzhu.github.io/lantern-wake/lab/#tune?lv=12&charge=-1&start=700100&n=128)。把潮能调回 1 后，384 对脚本模拟里 16 对转胜、91 对转败。只看一个反例不足以决定回退。
4. 进入[海图编辑器](https://qiqiyzhu.github.io/lantern-wake/lab/#editor?lv=11)，修改守卫位置或相位，试试能否保留三星路线。可把自己设计的海图分享给朋友。

![潮镜逐关对照与转败样本](preview/tidelens.webp)

## 实现

| 功能 | 入口 | 实现与边界 |
| --- | --- | --- |
| 12 张主线海图、每日挑战、五岛远航 | [游戏控制器](docs/game/main.js) | Canvas 2D、Web Audio、键盘与触屏、双语、局内保存与回放 |
| 37 格海图和回合结算 | [规则层](docs/lib/sea.js) | 轴坐标、转向攻击、路径拾取、行动合法性与最短路径搜索 |
| 模拟评测 | [评测脚本](studies/benchmark.js) | 同种子配对、三种启发式策略、整块重采样、版本对账 |
| 统计与模型 | [SQL](studies/audit.sql) / [Python](studies/fit.py) | 独立核验、第三回合风险排序、策略留出与校准 |
| 地图与数据工具 | [分析台](docs/lab/) | Web Worker、轨迹联查、编辑与验证、成对参数实验、独立样本 CSV 检查、评审导出 |

## 有哪些证据

| 观察量 | 初稿 | 发布版 |
| --- | ---: | ---: |
| 存在三星路线 | 5 / 12 关 | 12 / 12 关 |
| 模拟通关率 | 51.70% | 64.14% |
| 模拟超时数 | 6,318 | 4,142 |
| 模拟平均回合 | 8.145 | 8.693 |

12 关 × 3 种脚本 × 512 个种子，共 18,432 对。配对差值为 +12.44 个百分点，按种子块重抽 2,000 次的 95% 区间为 +12.04 至 +12.86 个百分点。平均对局更长，87 对从成功转为失败。所有这些数字都来自程序模拟，没有真实用户转化或留存数据。

风险模型只评价固定脚本。测试集中 15,425 局在第三步结束时仍在航行，加入局面后，ROC AUC 由仅关卡均值的 0.712 提升至 0.868。排除领航策略再训练并在该策略上测试时，AUC 为 0.775。详见[数据字典和评测说明](studies/METHOD.md)。

![发布前后同一随机流的对照回放](preview/replay.webp)

[![用本地 SQL 拆分转胜与转败，点击第 12 关可逐局复查](preview/sql-desk.webp)](https://qiqiyzhu.github.io/lantern-wake/sql/)

## 二合活动与自愿试玩

[造灯铺](https://qiqiyzhu.github.io/lantern-wake/#fair)有七套供货顺序。用两条合成链完成三份委托，完成后可为主线船只装备「鲸光」。[切换工作台规则](https://qiqiyzhu.github.io/lantern-wake/study/#festival)可以看到哪些局面会卡住。[试玩研究](https://qiqiyzhu.github.io/lantern-wake/lab/#field)提供不生成回执的 A、B 预览，以及供组织者在本机发放邀请、验证回执、核算未知项范围和复看操作的工具。

![造灯铺的七格工作台与三份委托](preview/lantern-fair.webp)

## Quick start

Lantern Wake is a bilingual hex tactics game with deterministic simulation. TideLens is a local analytics and tuning workbench with an editor, a replay debugger, and reproducible model evaluation. The [Lantern Fair](https://qiqiyzhu.github.io/lantern-wake/?lang=en#fair) adds two merge chains and seven solvable manifests. [Watch the synchronized replay](https://qiqiyzhu.github.io/lantern-wake/tales/#en) or [take the helm](https://qiqiyzhu.github.io/lantern-wake/helm/?lang=en) to change a move. All published benchmark runs are synthetic. No account, backend or API key is required.

Use Node.js 24, run `node studies/serve.js 4328` and open [the English game](http://127.0.0.1:4328/?lang=en). Run `node --test tests/*.test.js` to verify the game and experiment suite.

---



## 本地运行

完整版使用 Node.js 24。在本目录执行 `node studies/serve.js 4328`，打开 `http://127.0.0.1:4328/`、`/lab/`、`/study/`、`/helm/`、`/tales/`、`/fog/`、`/play/`、`/studio/`、`/sql/` 或 `/transfer/`。停止时在终端按 Ctrl+C。支持任何能正确返回 ES 模块 MIME 的静态服务器。可直接部署 docs，子目录保留尾斜杠和对应的 index.html。

研究包不含页面与媒体，只含重跑实验所需的最小目录。无需启动服务器。

在 `/lab/#tour` 播放 64 秒实机演示，点击章节可以定位到一次具体入账，或把两组参数带回计算页。`/#choice` 是不存档的造灯铺练习，含一个可立即交单的局面。可保留锦鲤灯或合成楼阁灯，确认前会比较剩余最少步数。七班 5,154 种合成选择中，575 种会耗尽未交委托需要的台面物品，其中 545 种仍能沿最短路线完成。按状态与合成种类计数，非玩家触发频率。

## 下一班 · 两种教学方式

`/transfer/` 可直接练习，在 `/transfer/#A` 和 `/transfer/#B` 切换示范方式。`/transfer/#desk` 包含名额分配、回执导入、逐步复核和缺失结果的上下界。只在 5 个正式局面中检查即时判断与选材。样例为合成数据，尚无真人结论。见 [研究说明](studies/TRANSFER.md)。

## SQL 工作台

在 `/sql/` 改查询、核对结果或下载数据库。关卡汇总中点击转败数字可打开相应的明细，再从明细跳到回放的首个分歧。引擎为 sql.js 1.17.0，随包提供 [MIT 许可](docs/sql/LICENSE.txt)。

运行 `python studies/sql_audit.py` 在原生 SQLite 重建数据，核对六道题的全量和子集输出。可在命令后添加浏览器下载的 `Lantern-Wake.sqlite` 路径复查导出文件。在完整源码中另可运行 `node studies/wasm_smoke.js` 测试浏览器使用的引擎。详见 [复核记录](studies/SQL.md)。

## 看一条反例

在潮镜选择「对照回放」，关卡选 12，脚本选逐灯，结果选通关变失败。种子 20261344 对应第一条。初稿 14 步通关，发布版 15 步超时。使用「首个分歧」定位第一步，分歧是可核对的观察，不能单独证明因果。

回到数值实验，选择「开局潮能回调」。基线为发布版，偏移 −1，种子从 700100 开始，各策略 128 个。通关数从 140 到 65，转胜 16、转败 91。检查同一脚本下的改动后，在评审记录导出假设与验证计划。

## 珍珠计分与存档

游戏结算区同时显示本局得分、该关最高和累计余额。主线只加上超过旧纪录的部分。多次通关仍可提高星级和最少步数。每日挑战不增加主线珍珠。

在 `/lab/#pearl` 里先比较「宝箱加一」与「门槛减一」，点开某一份模拟存档，选第 13 次尝试，再从余额回看对局。Excel 数值表也能从这里下载。表内原始计分数据来自 LW 1.2，至 1.4 均未改动关卡和计分标准。发布版的星蓝解锁仍为 45，宝箱仍为 5 颗。模拟结论只用于确定下一次试玩要比较的方案。

## 一手之差

观看 /tales/ 中的 34 秒同屏短片，点击时间点可以跳到试验与反例。另有英文版 /tales/#en。短片由游戏引擎按固定时间步生成，画面内的倍速剪辑不能用于估算实际帧率。

访问 /helm/，在发布版固定海图、脚本和随机种子，强制替换某一个决策后放手。保留替换点前的所有历史，后续访问次数沿新路径累积。海图支持 WebGL 2 拖动旋转和滚轮缩放，无法启用时使用 Canvas 平面视图。可从任意在航步骤接手练习，练习结果不会写进故事存档。

在 /helm/#lv=12&bot=0&seed=20261344，先试 B1 普通航行与 B1 乘潮。前者 14 步通关，后者 15 步超时。再看 /helm/#lv=11&bot=1&seed=20261246 的反例。脚本不是玩家，选择个例不能说明平均效果。复查组的种子未参与原校准，同样的地图与脚本仍限制外推范围。

## 三条可操作的验证路径

- 在游戏首页打开「造灯铺」，或访问 `/#fair`。将两卷灯纸合成方灯，把两枚扇贝合成海螺。交付第一单后选船补货。有同款时顺风靠岸不计步数。物品合过头可以拆分，日程与主线存档分开。全部七套排程都能自由选择。
- 在开发手记的「合成活动」中复现第二单无法继续的情形。切换七格、禁用拆分时，2,438 个可达局面中有 20 个无法交齐。允许拆分后，3,454 个可达局面中全部有解。两组分母不同。局面由供货班次、订单阶段、两船进度和物品数量定义。
- 在潮镜的「试玩研究」预览两组开局提示，先不创建邀请也能体验。创建后请先保存备份，再为每位参与者分配一条链接。回执仅在参与者主动下载并自行交回后由发起人导入。回执会按规则复算，无法证明真人身份。缺失项使用可能范围，不能当作置信区间。

## 复现实验

建议 Node.js 24、Python 3.11.0。回放模拟、统计与 SQLite 核对都不需要安装运行库。典型顺序如下。

```sh
node --test tests/*.test.js
node studies/tune.js
node studies/benchmark.js
python studies/audit.py
python studies/payout.py
node studies/ablation.js
node studies/fork.js
node studies/check_fork.js | python studies/check_fork.py
node studies/fair.js
python studies/fair_audit.py
node studies/hints.js
node studies/mutation.js
python studies/motion.py
python studies/hints_audit.py
```

- `tune.js` 只在校准种子上探索配置，写入 studies/tuning.json，不自动改动锁定的版本。最终取舍还包含最短无伤路线、每关机制与关卡节奏的人工设计约束。第 11 关的一部分候选单独改动 E3 甲蟹，完整参数以每项的 c 字段为准。
- `benchmark.js` 从 docs/lib/first.js 和 charts.js 重跑两版，覆盖 18,432 个脚本配对。写入 docs/data/scorecard.json 与 paired.json。独立测试通过规则层逐命令核验全部 36,864 条脚本航迹。
- `audit.py` 用 Python 标准库与 SQLite 对照指标，按种子独立重复 10,000 次重采样，写入 docs/data/audit.json。
- `ablation.js` 从新种子复核第 11 关的时限与相位组合，以及第 12 关的单变量回调。
- `hints.js` 复测最短路线上的确认次数，`python studies/hints_audit.py` 用独立的优先队列实现逐状态核对全部 3,454 个成本对。可在 `/study/#coach` 对照第 1 班的第 14 次操作。
- `fair.js` 校验七套供货在 56 组规则下的局面和最短解。独立的 `fair_audit.py` 用物品计数、堆搜索和反向可达性复算。浏览器内可在 `/study/#performance` 复测底图缓存，或直接核查 `docs/data/render.json` 的分位数和末帧差异。
- 重训逻辑回归前在独立虚拟环境安装 `python -m pip install -r studies/requirements.txt`。运行 `node studies/features.js | python studies/fit.py`。特征提取输出为 ASCII 数值表，若终端自动使用非 UTF-8 编码，可分两步以 UTF-8 无 BOM 保存 CSV，并把内容传给 Python 标准输入。浮点优化结果随平台可能有末位差异。训练后重跑测试。

## 边界

脚本不代表玩家。没有实际用户量、留存、商业转化、生产服务承载或第三方认证数据。独立分流计算与关卡模拟是两种不同设计，严禁把两次关联的结果当作独立样本。地图和航迹完全在浏览器处理。对局分享只传递显式规则与操作序列。试玩邀请链接另含随机编号及分组。已保存的评审自由文本可能含用户输入，导出前需检查。

素材与实现采用 AI 辅助。字体子集与图标各遵守 docs/assets 内的许可。静态版本不提供账户、远程存储、云同步或多人共编。

## 换船实验 LF-S1

在 `/lab/#dispatch` 复查第三班。西渡只交换一对船次，原本全程可解的班表仍能在 19 步完成，却出现 45 个无法继续交单的局面。选择“同局复测”保留进入死局之前和当时的八次操作，再看恢复后的最短路线。

[数据、约束与推导](studies/DISPATCH.md) 说明如何分别用 Python 和游戏引擎复算 3,312 份排班。两种检查不依赖网络或数据库。可选的线性规划例子使用 SciPy / HiGHS。网页的提示与试排不依赖该求解器。

```sh
python studies/dispatch.py
node studies/dispatch.js
```

## 雾港试航 LF-F1

[选一艘船](https://qiqiyzhu.github.io/lantern-wake/fog/) · [接手一次模型操作](https://qiqiyzhu.github.io/lantern-wake/fog/#pilot) · [看 30 秒短片](https://qiqiyzhu.github.io/lantern-wake/fog/#film) · [试算提示成本](https://qiqiyzhu.github.io/lantern-wake/fog/#report) · [实验方法](studies/FOG.md)

同一份可见货物，换一下雾中还没到港的船序，最优的第一手就会反过来。两道可交互的问题、逐步重放和随时接手都在 `/fog/`。`/fog/#en/start` 切换到英文。独立游戏内记录和研究台不受试航影响。

共 3,258 份可解排班、4 种信息条件、13,032 局规则规划。`node studies/fog.js` 逐份复核选择。`python studies/fog_audit.py` 用独立计数表示复算每一局。另附一次 Codex 通过文本选择动作的单局记录。每次输入都能同游戏引擎逐项核对。浏览器只重放记录，无须模型服务。

## 两步交单与试玩工坊 LF-D1

[守塔人的委托](https://qiqiyzhu.github.io/lantern-wake/play/) · [四条完整路线](https://qiqiyzhu.github.io/lantern-wake/play/#proof) · [潮镜试玩工坊](https://qiqiyzhu.github.io/lantern-wake/studio/) · [设计与交付记录](studies/CREATIVE.md)

七格、同一订单，为什么先合锦鲤灯有时会多花一步，有时却没有影响？先自己交单，再逐步重放第三班的两种船序。`node studies/dock_pairs.js` 枚举 575 个触发提醒的选择，`python studies/dock_audit.py` 用独立算法逐一复核。548 组中，23 组有不同的码头进度，3 组会改变该手的额外步数。

在工坊修改双语开场，复核十二条动作序列、两种语言和四种首屏尺寸。验收后可下载独立 HTML 与对应记录，接手方可在本机核对文件是否一致。完整版也可执行 `node studies/playable.js fair-en.html en 1 question` 导出预设。独立试玩没有外部数据上报或渠道 SDK。