# 「小竹」品牌素材 · 头像 & 吉祥物

2026-12-23。和 `wechat-minigame/js/art.js` 里的 `panda()` 用同一套坐标与配色（圆润矢量 + 柔和明暗）。

## 文件

| 文件 | 用途 |
|---|---|
| `avatar-512.svg` / `avatar-512.png` | 小游戏头像原图（512×512，1:1） |
| `avatar-144.png` | 上传用（144×144） |
| `avatar-512-circle.png` | 圆形裁剪预览（微信里头像显示为圆形） |
| `mascot-xiaozhu.svg` / `mascot-xiaozhu.png` | 吉祥物「小竹」全身（透明底，1024×1195） |
| `gen_brand.py` | 生成上面 SVG 的脚本（改色改形状就改它） |

## 头像设计

- 绿底：`#3AA47E → #1E7057` 渐变（和词林大厅的竹青一致）
- 中心：小竹半身 —— 奶白大圆脸、黑眼圈、**暖金圆框眼镜**、青绿围巾、摊开的书（琥珀书签）
- 底下：山影 + 竹叶（切「词林 / 山景」的题）
- 内容都落在半径约 210px 的圆内 → 微信圆形裁剪 **不切脸**

## 色板（来自 art.js）

| 名称 | 值 |
|---|---|
| 墨（眼圈 / 鼻 / 轮廓） | `#2B303E` |
| 墨 2 | `#444A5C` |
| 毛色 / 下颌阴影 | `#FFFBF3` / `#ECE4D4` |
| 口鼻 | `#FFFDF8` |
| 腮红 | `rgba(246,148,138,.55)` |
| 竹青 / 深 / 浅 | `#2F9774` / `#1E7057` / `#6EC9A8` |
| 琥珀（镜框 / 书签） | `#F7BE5C` / `#684418` |
| 书页 / 书页线 | `#FFF9E4` / `rgba(150,128,86,.45)` |

## 怎么用

- 微信公众平台 → 设置 → 基本信息 → 头像：上传 `avatar-512.png`（1:1 PNG）
- 小程序内：头像出现在大厅、引导、分享处；`mascot-xiaozhu.png` 是透明底，可直接叠在场景上
- 改尺寸：直接缩 `avatar-512.png`；改形状：编辑 `avatar-512.svg` 或改 `gen_brand.py` 重跑

## 开源参考（做头像 / 吉祥物 / 图标时可看，均已核 GitHub license 字段）

| 项目 | 星 | 许可 | 能干什么 |
|---|---|---|---|
| [dicebear/dicebear](https://github.com/dicebear/dicebear) | 10.3k | MIT | 头像生成库，30+ 风格（adventurer / bottts / Avataaars / Notionists…），可自托管 API，出 SVG/PNG |
| [boringdesigners/boring-avatars](https://github.com/boringdesigners/boring-avatars) | 6.5k | MIT | 几何风程序生成头像 |
| [elizabetdev/react-kawaii](https://github.com/elizabetdev/react-kawaii) | 3.0k | MIT | 卡哇伊吉祥物插画组件（幽灵 / 猫 / 星球…） |
| [iconify/iconify](https://github.com/iconify/iconify) | 6.5k | MIT | 统一图标框架，20 万+ 开放图标（一个语法调各家） |
| [tabler/tabler-icons](https://github.com/tabler/tabler-icons) | 23.1k | MIT | 7000+ SVG 线性图标 |
| [phosphor-icons/core](https://github.com/phosphor-icons/core) | 435 | MIT | 6 个字重，线性风格最接近「小竹」那套图标 |
| [Remix-Design/RemixIcon](https://github.com/Remix-Design/RemixIcon) | 8.5k | 见仓库 LICENSE | 中性风格图标系统（API 识别为 NOASSERTION，没细读原文） |
| [jdecked/twemoji](https://github.com/jdecked/twemoji) | 2.0k | MIT（图形 CC-BY 4.0） | emoji 风格图标 |
| [hfg-gmuend/openmoji](https://github.com/hfg-gmuend/openmoji) | 4.6k | CC-BY-SA 4.0 | 开源 emoji（SA 有传染性，注意） |
| [Open Peeps](https://www.openpeeps.com/) | — | CC0 | 手绘人物插画，组合出吉祥物姿势 |
| [Humaaans](https://www.humaaans.com/) | — | CC-BY 4.0 | 混搭人物插画 |
| [unDraw](https://undraw.co/) | — | 免费商用 | 场景插画 |

**一句话**：头像/吉祥物不走现成生成器 —— 小竹已经和 `art.js` 长在一起了；生成器留给「玩家头像」和「线性图标」。
