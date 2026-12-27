# 灯潮航线 · Lantern Wake

一款可以从头玩到结局的六角格策略游戏，以及一套用来回答「为什么这关失败」的关卡分析工具 **潮镜 TideLens**。

**[立即试玩](https://qiqiyzhu.github.io/lantern-wake/)　[打开分析台](https://qiqiyzhu.github.io/lantern-wake/lab/)　[交互式复盘](https://qiqiyzhu.github.io/lantern-wake/study/)　[下载复现实验](https://qiqiyzhu.github.io/lantern-wake/data/research-kit.zip)**

![红帆船在海灯之间寻找返航的路线](preview/lantern-wake.webp)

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

## Quick start

Lantern Wake is a bilingual hex tactics game with deterministic simulation. TideLens is a local analytics and tuning workbench with an editor, a replay debugger, and reproducible model evaluation. All benchmark runs are synthetic. No account, backend or API key is required.

Use Node.js 24, run `node studies/serve.js 4328` and open [the English game](http://127.0.0.1:4328/?lang=en). Run `node --test tests/*.test.js` to verify the game and experiment suite.

---



## 本地运行

完整版使用 Node.js 24。在本目录执行 `node studies/serve.js 4328`，打开 `http://127.0.0.1:4328/`、`/lab/` 或 `/study/`。停止时在终端按 Ctrl+C。支持任何能正确返回 ES 模块 MIME 的静态服务器。可直接部署 docs，子目录保留尾斜杠和对应的 index.html。

研究包不含页面与媒体，只含重跑实验所需的最小目录。无需启动服务器。

## 看一条反例

在潮镜选择「对照回放」，关卡选 12，脚本选逐灯，结果选通关变失败。种子 20261344 对应第一条。初稿 14 步通关，发布版 15 步超时。使用「首个分歧」定位第一步，分歧是可核对的观察，不能单独证明因果。

回到数值实验，选择「开局潮能回调」。基线为发布版，偏移 −1，种子从 700100 开始，各策略 128 个。通关数从 140 到 65，转胜 16、转败 91。检查同一脚本下的改动后，在评审记录导出假设与验证计划。

## 复现实验

建议 Node.js 24、Python 3.11.0。回放模拟、统计与 SQLite 核对都不需要安装运行库。典型顺序如下。

```sh
node --test tests/*.test.js
node studies/tune.js
node studies/benchmark.js
python studies/audit.py
node studies/ablation.js
```

- `tune.js` 只在校准种子上探索配置，写入 studies/tuning.json，不自动改动锁定的版本。最终取舍还包含最短无伤路线、每关机制与关卡节奏的人工设计约束。第 11 关的一部分候选单独改动 E3 甲蟹，完整参数以每项的 c 字段为准。
- `benchmark.js` 从 docs/lib/first.js 和 charts.js 重跑两版，覆盖 18,432 个脚本配对。写入 docs/data/scorecard.json 与 paired.json。独立测试通过规则层逐命令核验全部 36,864 条脚本航迹。
- `audit.py` 用 Python 标准库与 SQLite 对照指标，按种子独立重复 10,000 次重采样，写入 docs/data/audit.json。
- `ablation.js` 从新种子复核第 11 关的时限与相位组合，以及第 12 关的单变量回调。
- 重训逻辑回归前在独立虚拟环境安装 `python -m pip install -r studies/requirements.txt`。运行 `node studies/features.js | python studies/fit.py`。特征提取输出为 ASCII 数值表，若终端自动使用非 UTF-8 编码，可分两步以 UTF-8 无 BOM 保存 CSV，并把内容传给 Python 标准输入。浮点优化结果随平台可能有末位差异。训练后重跑测试。

## 边界

脚本不代表玩家。没有实际用户量、留存、商业转化、生产服务承载或第三方认证数据。独立分流计算与关卡模拟是两种不同设计，严禁把两次关联的结果当作独立样本。地图和航迹完全在浏览器处理。通过链接分享只传递显式规则与操作序列。已保存的评审自由文本可能含用户输入，导出前需检查。

素材与实现采用 AI 辅助。字体子集与图标各遵守 docs/assets 内的许可。静态版本不提供账户、远程存储、云同步或多人共编。