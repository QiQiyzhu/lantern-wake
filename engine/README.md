# 双港之夜 · 造灯铺的 Godot 实现

[看 23 秒引擎实录与测试记录](https://qiqiyzhu.github.io/lantern-wake/engine/) · [浏览器轻量试玩](https://qiqiyzhu.github.io/lantern-wake/play/) · [原始测试结果](evidence/result.json)

工作台有两盏锦鲤灯，第二笔委托只要一盏。合掉这两盏灯一定会多花一步吗？西港要，东港不用。两座港的七格工作台和订单完全相同，只变动一艘来船的归属。一个合理的选择提示需要说清影响哪笔订单，还要留给玩家继续合成的权利。

这是《灯潮航线》中的造灯铺玩法。Godot 版含两个半程谜题和七个完整航程。网页的轻量试玩只演示第二单，两个入口的范围有所不同。引擎端重新实现了接货、合成、拆分、交单、空格移动、撤销、成本与路径搜索，可以离线玩。只在内存中保存本局，退出后清空。

## 启动

使用 [Godot 4.6 标准版](https://godotengine.org/download/archive/4.6-stable/)，导入 native/project.godot 后按 F5，或在当前文件夹直接运行以下命令。无需安装第三方插件。中英文使用系统字体，Linux 无中文字库时可安装 Noto CJK 或改用英文。

```sh
godot --path native
godot --path native -- --english --reduced
```

鼠标点两件相同物品合成，点选中的格子取消，点空格移动。也可用数字 1 到 7。Q / E 接两座码头的船，S 拆开，空格键交单，H 给出一步提示，Z 撤销，R 重来，Tab 换航程，F1 帮助。M 控制声音，T 控制动态效果，L 切换语言。预警弹出后按 Esc 保留，按 Enter 继续。声音默认关闭。

## 复查结果

已在 Windows 及 Godot 4.6.stable.official.89cea1439、Python 3.11、Node 24.16 实测。命令只用 Python 标准库。可给 --godot 传引擎可执行文件的完整路径，也可设置 GODOT 环境变量。Windows 可使用带 console 后缀的程序。

```sh
python evaluation/run.py --godot godot --mutations --out local-result.json
python evaluation/run.py --godot godot --seed 94171 --out second-layouts.json
```

第一条命令重新生成参考输入，检查规则和场景，随后在独立临时副本中逐个注入 23 种故障，同时验证两种等价改写。第二条仅换棋子排列的种子。不要用带有 -O 的 Python 运行验证。复测输出可能因引擎版本、字体和环境换行符不同而有不同摘要。

- **参考答案**　reference/festival.js 和 docks.js 来自同一仓库已发布的网页规则。为消除循环自证，另用 Python 记录两种材料的数量，反向 Dijkstra 独立求最少步数与同成本下的最少预警次数。GDScript 使用队列松弛法，两项合为整数权重。步数的权重大于该图状态总数，任何最短简单路径上少一次操作都比减少全部预警划算。
- **状态与动作**　七条航程遍历 3,454 个忽略空格位置的可达状态。每个状态取一份固定布局，再按公开种子重排，完全相同时只验一次。共 6,858 份布局，每份尝试 125 种输入，包括所有实际格子对、拆分、接船、交单及越界、畸形命令。逐项检查下一状态、输入未变、操作成本、预警单号和提示是否为最优解之一。没有穷举所有棋子排列。
- **实际场景**　原生场景接收合成的鼠标事件和按键事件，检查待确认时的状态隔离、撤销、交单、重新开始与胜利。按提示走完两个谜题和七条完整航程。用固定的虚拟画布坐标检查七格的命中位置，另以 Movie Maker 录制输入和画面。画面录制含脚本指针，未招募真实玩家。
- **首轮漏检**　固定返回第二单在常规航程中恰好总是对的。额外构造第一单前多一盏方灯的库存样例，单独检查第一单预警。这一例不计入可达状态。另一个漏检是鼠标映射偏移，首轮测试用错位后的命中区反推点击位置。增补独立坐标检查后，两份错版都被检出。保留第一轮与更新后的检查开关，便于重跑同一批故障。
- **证据边界**　这里只报告对预先构造的错误和两种等价实现的检出情况。测试集依据漏检结果修改过，结果不能用来推断未知错误的检出率、模型能力、真实玩家偏好或留存。没有训练模型，也没有比较商业模型的输赢。

## 从规则回归到画面验收

[八组实录交互式复查](https://qiqiyzhu.github.io/lantern-wake/engine/scope/)可以直接对比相同进度的原版与改版，并调整报警阈值。八个例子取自复查组，每题只显示一个时刻。下方的测量表独立汇总每项改动十帧的峰值。

画面验证是独立实验。游戏本身无须安装 Python 依赖。测量需要带显示环境的 Godot 4.6、Python 3.10 或更新版本和 Pillow 10 或更新版本。使用同一台机器生成原版、原版重复和改动版。在本目录运行以下命令。保留原始图片时请给出一个新的空目录，约需几百 MB。省去 `--captures frames` 会在完成后清理原始图。

```sh
python -m pip install "Pillow>=10"
python evaluation/screen_review.py --godot godot --out screen-review.json --captures frames
python evaluation/screen_review.py --score --captures frames --out repeated-score.json
```

`evidence/screen-review.json` 包含每次运行的 PNG 文件 SHA-256、场景脚本哈希、实测结果和阈值。哈希用于核对同一批文件。每张图以 RGB 任一通道差异大于 32 计变化。整屏法取整张图的变化像素比，分区法取预先指定矩形中的最大变化比例。每个改动跨十帧取峰值，严格超过阈值报警。V 表示影响玩法信息，N 表示允许的装饰变化。阈值仅用 1440 × 900 中文开场的 V01–05、N01–03 选取。另八个改动作为复查组，两种设置均复用相同阈值。两个设置的最后一帧都切换了语言。

| 设置 | 方法 | 发现 / 应报 | 误报 / 允许 |
| --- | --- | --- | --- |
| 大图复查 | 全图 0.01% | 4 / 5 | 3 / 3 |
| 大图复查 | 分区 0.32% | 5 / 5 | 1 / 3 |
| 小图英文开场，重复复查 | 全图 0.01% | 4 / 5 | 3 / 3 |
| 小图英文开场，重复复查 | 分区 0.32% | 5 / 5 | 1 / 3 |

整屏法漏掉了 V09 的空位数字错误。分区法捕获它，也将空位圆环变大 N06 误报。相同作者设定改动和区域，样本小，设置同时改变语言和分辨率。跨设备字体和驱动会影响像素差异，请按本机原版重新对照。这里没有进行视觉模型测试或真实玩家实验。

## 文件与贡献

native/rules.gd 为纯规则，workshop.gd 只管理玩家选择、确认和历史，harbour.gd 绘制场景和反馈。native/tests 存放对照与引擎输入脚本。项目发起者给出目标和验收要求，提出保留七格、合成前指出受影响订单、由玩家决定。AI 协助实现代码、界面、测试、图像与声音。图像和音频沿用本项目资产。源包不包含引擎、第三方账号、个人简历或分析追踪。Godot 由其开发者以 [MIT 许可](https://godotengine.org/license/)提供。

### English

Twin Harbours is a standalone Godot implementation of the seven-slot crafting game in Lantern Wake. It contains two mid-game puzzles and seven full routes. Import native/project.godot and press F5. Press L to switch languages. Select equal pieces to merge. Press Escape to keep an item or Enter to confirm a warned merge. A free shipment can offset a costly choice. Compare the same seven pieces at the two docks.

The shipped browser implementation supplies position-specific transitions. An independent Python count model verifies both optimal cost and the minimum number of warnings. All results describe synthetic input, authored faults and recorded runs. They do not measure player behaviour. The project owner proposed the seven-slot warning and final player choice. AI assisted with implementation, testing and assets.

## 合成前，再想一步

[切换船期，找一个模型猜错的局面](https://qiqiyzhu.github.io/lantern-wake/engine/learner/) · [复现训练与接入示例 / English](evaluation/MERGE-STUDY.md) · [测试记录 CSV](evidence/merge-cases.csv) · [三个种子完整结果](evidence/merge-report.json)

从七条原始航线分别打乱同港到货顺序，得到 448 种船期。对 324,835 个可比合成动作按对称关系去重，按原始航线隔离训练、验证和测试。用精确搜索生成标签，训练两个小型全连接网络，检验未来船期能否弥补只看工作台时的信息缺口。

在 19,618 个留出样本上，主实验将 4,473 个交给精确搜索，漏报从 468 降到 98，误报从 2,884 降到 2,374。单独看第七条航线，复核后仍有 1,769 次误报，按漏报权重为三计算，每百例失误高于从不提示。正式游戏保留精确搜索、订单影响说明和玩家决定权。结果只反映模拟局面。

## 速度和判断一起测

[在浏览器运行 C++ 推理实验](https://qiqiyzhu.github.io/lantern-wake/engine/relay/) · [选择一例改判，重算最短路径](https://qiqiyzhu.github.io/lantern-wake/engine/relay/#inspect-74) · [复现说明 / English](evaluation/relay/README.md) · [每轮耗时](evidence/timings.json)

固定模型、19,618 个模拟样本和搜索复核区间。在同一台机器的 Node.js 环境里，转置权重再跳过零值，将 SIMD 版双精度整批计算的中位数从 22.86 毫秒降到 5.78 毫秒，所有分数一致。权重压到 8 位后多出 25 次净误报，所以保留双精度方案作为基准。以上只测推理内核。游戏继续使用精确规则，玩家自己决定是否合成。
