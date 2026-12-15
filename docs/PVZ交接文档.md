# 单词守卫（PVZ 传送带模式）· 开发交接文档

> 面向后续接手开发。所有内容来自 2026-12-04 ~ 2026-12-06 的实际开发与验证记录。
> 事实口径：不要求「全对必赢」，要求「会玩」与「乱种」的胜率有明显差距，关键看人的决策。
> **硬边界：根目录 `index.html`、`shell.js`、`games/` 未经明确授权一律不动。**

---

## 1. 它现在在哪、怎么打开

| 项 | 值 |
|---|---|
| 线上文件 | `demo/pvz.js`（玩法本体）、`demo/pvz.html`（独立试玩页）、`demo/audio.js`（SfxKit 音效） |
| 试验台入口 | `demo/index.html` 下拉选单「🌱 单词守卫」，或 `?g=pvz` 直达；只加了 `./audio.js`、`./pvz.js` 两行 |
| 数据依赖 | 词库 `tools/dict/g4-u1to9.json`，条目结构 `{name, trans:[中文释义]}` |
| 本地工作副本 | `tools/pvz_work/`（pvz.js / pvz.html / demo_index.html / assets / 验证脚本） |
| 本地调试 | 必须走 HTTP（`python -m http.server 8818`），`file://` 下 fetch 词库会被浏览器拦 |

**上线提交**：`691ef4cc54`（移动端防护 + 1.4 秒补怪 + __pvzQA 钩子）；
前序 `23f225f8aa` 同路排队、`62bfaf9410` 像素皮肤、`d362210ec1` 尺寸与音频兜底、`d30d0c29f9` 挂入试验台。

---

## 2. 玩法规则（当前生效）

- 题型三种：看义选词 / 看词选义 / 缺一字母。**不设题目计时**，僵尸本身就是压力。
- 答对推进传送带、出一张植物卡；答错不换题——同一题再给一次机会，第一次答错会随机划掉一个错项（不给答案），第二次还错才算这题结束（**仍不出植物**）。不把补偿带到下一题（2026-12-15 改，Panda 定的）。
- 不会做可跳过：跳过不出植物、直接下一题。
- 三波共 15 只（`WAVE_SIZE=5` × 3 波），处理数 `handled() = killed + mowed`，满 15 通关。
- **一命通 + 每路保底**：每路一台割草机（共 3 台）。某路被突破 → 清空该路全部僵尸 + 该保底作废，计入处理数；**同一路第二次突破直接判负**。
- 结算三问（Rovio L3 归因）：漏了哪几个词（带释义）、错在哪类题、卡有没有没种下去；通关页同样列错词。

---

## 3. 数值参数（当前值，全在 `pvz.js` 头部）

| 参数 | 值 | 说明 |
|---|---|---|
| 场地 | `LANES=3, COLS=5, MAXBELT=4` | 三路五列，传送带最多 4 张 |
| 波次 | `WAVES[{hp:5,speed:.24,spawn:4.2,'试探'},{hp:8,.30,3.6,'加压'},{hp:12,.36,3.0,'强攻'}]` | 每 5 只一档，血量/速度/间隔递增 |
| 射手射速 | `SHOOTER_CD=[1.1,.95,.80]` | 随波次提升 |
| 射程 | `RANGE=2.8` 格 | 不会隔屏秒杀 |
| 同路排队 | `Z_GAP=1.1` 格 | 后一只不贴前一只，避免像素图叠图；**只改站位**，不改血量/速度/射程/胜负 |
| 出货权重 | `POOL_BY_WAVE` 7:1 → 3:1 → 5:3（射手:坚果） | 开局几乎全射手（先能反抗），僵尸越厚坚果比例越高 |
| 补怪节奏 | `gap = zombies.length ? waveInfo().spawn : 1.4` | 场上清空 1.4 秒内必出下一只；首只从 2.2s 提前到 1.4s，治波间空档 |
| 植物 | 射手 `hp3 cd1.1`、坚果 `hp8 cd0` | |
| 尺寸单位 | `--u = clamp(3px, min(root.w,root.h)/100, 7px)`，所有 `calc(N*var(--u))` | 手机 U=3.90px 与原 1vmin 完全相等（视觉零变化）；白板不再放大 2.8 倍。`ResizeObserver` 观察格子与题目区 |
| 音效 | `audio.js` SfxKit，jsfxr 参数实时合成，零音频文件 | 微信下绕开 AudioContext，走 `<audio>` + WAV data URI + `WeixinJSBridge` 解锁 |

**验收基线（第八轮实测，会玩 4 秒/张）**：中位局 58.1 秒、15 只全清、零保底、种下约 17 株；
乱种 4 秒档胜率 58%，会玩 100%，**决策差距 42 个百分点**（改前只有 22）。曲线诊断首个强拍 10s（18% 位置，改前 35s/58%），`LATE_HOOK` 已消除。

---

## 4. 美术与素材

| 项 | 状态 |
|---|---|
| 当前皮肤 | CC0 真像素：`assets/pixel/plant_enemies.png`（576×384，射手取 144,144；坚果取 0,0）、`zombieA_walk.png`、`zombieB_walk.png`（4 帧） |
| 许可 | OpenGameArt CC0，来源与许可原文记在 `demo/assets/SOURCES.md`；下载时留许可页截图 |
| 草地底图 | `demo/assets/grass.svg`（2.8KB，DSH 俯视草地，四张里唯一名实相符） |
| 卡通方向 | 已选 B 方案，4+4 原创角色样图在 `tools/pvz_work/cartoon_samples/`；**未定稿** |
| 抠图产出 | `tools/localdev/out/plants_split/` 四张透明角色（shooter/shield/sunflower/ice，280–368×475–526），sprite-gen `--key auto` 抠图 + `split_alpha.py` 切片；**还没接进游戏** |
| 待办 | 卡通定稿时**锁一张母图**（Emberwick 第二招），不要每轮重画；逐帧生成要 codex/grok 付费订阅或 XAI_API_KEY，边界已知 |
| 缺图 | 割草机无图；僵尸血量无受击变白帧 |

**硬规矩**：不搬 PopCap/EA 的 PVZ 角色形象（版权）；海报/角色用真实插画或原创；不虚构事实。

---

## 5. 验收与工具链（改完必跑）

| 脚本 | 作用 | 现状 |
|---|---|---|
| `tools/pvz_work/verify_pvz_tuning.js` | 静态断言 + 真码帧级模拟（`dt=1/60`、LCG 随机、会玩/乱种两档） | 67 项全过 |
| `tools/pvz_work/verify_pvz_units.js` | vmin → `var(--u)` 改造 | 21 项全过 |
| `tools/pvz_work/verify_audio.js` / `verify_audio_wechat.js` | jsfxr 逐样本对比 / 微信兜底假浏览器验证 | 30 / 18 项全过 |
| `tools/pvz_work/verify_pixel_skin.js` | 素材尺寸、切图坐标、像素化、血条清理 | 23 项全过 |
| `tools/pvz_work/verify_demo_mount.js` | 挂入试验台（依赖 `LG_SNAP` 快照，过期会失败需更新） | 19 项全过 |
| `tools/localdev/smoke_pvz.mjs` | Playwright 真浏览器冒烟：自动答题跑完整局，读 `__pvzQA`，验移动端防护 | 通过（乱答 43 题输掉，stats 全字段正确、零 console 错误） |
| `tools/ref_batch6/probe_timeline.js` + `curve_check.py` | 从验证脚本打补丁生成探针采真实时间线，跑 7 条兴趣曲线规则 | 已用，改节奏后必重跑 |

**验收钩子**：`window.__pvzQA.errors`（帧循环被捕获的运行错）、`window.__pvzQA.stats`（每局结算：result/seconds/wave/killed/mowed/dropped/answered/right/skipped/wrong/fatalLane）。
命名必须是 `__pvzQA`——试玩壳 `pvz.html` 已用 `window.__pvz` 存游戏实例，不能撞。

---

## 6. 已知隐患 / 未做（按优先级）

1. **验证脚本照抄玩法逻辑**：`verify_pvz_tuning.js` 把 `pvz.js` 逻辑抄一份到 Node 跑。改了 `pvz.js` 忘改验证脚本 → 模拟结果是假的（旧断言残留已出现过一次）。根治要把波次/伤害/胜负抽成纯函数，浏览器和 Node 共用一份（工程量大，未授权不动）。
2. **数值全硬写在 `pvz.js`**：调平衡要改代码再推一次。需外置 `demo/pvz.config.json` + 内置默认回退（fetch 失败静默降级）。已定下来要做，未做。
3. **第三档验收 AI**：OpenGame 的「idle 必输」，我们只有会玩/乱种两档，可补。
4. **受击三件套**：僵尸受击闪白 80ms、后退 0.15 格、击杀/割草轻微震屏。纯 CSS，未做。
5. **规则状态持久化**：现在是单局内存，刷新即失。新功能，等授权。
6. **实时失败徽章**：Server Survival 的 failure-reason badges 已提出未实现。
7. **微信发音**：`speechSynthesis` 在微信不可用，外链会把学生词发第三方且网络不稳，尚无稳妥方案。
8. **真机微信音效**：SfxKit 微信兜底已实现并假浏览器验证，待刘老师真机实测。

**阶段三（进正式玩法区）未启动**：需新建 `games/pvz.js` + 根 `index.html` 加一行 + `docs/catalog.json` 补一条，必须用户明确授权。

---

## 7. 相关归档出处

- `docs/参考项目.md`：第七批（四个个人仓库实测与曲线诊断）、第八批（Emberwick 四招 + OpenGame/dsh/OhMyGame 实装）
- `docs/模板灵感库.md`：单词大战僵尸文章落地记录、第二轮/第四轮调整、试玩台、尺寸单位、音频兜底、像素皮肤、源码借鉴筛选
- `docs/素材库.md`：CC0 素材来源、sprite-gen/PixelFX/jsfxr 等工具口径
- `docs/仓库实读.md`、`docs/两版对照.md`：源码机制与版本对照

> 本文件是汇总，细节以原始归档与线上代码为准。所有链接与许可均经 GitHub API / 页面原文核对，无可靠来源的内容标「待核」或丢弃。
