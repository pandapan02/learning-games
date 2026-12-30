# 玩家投稿 · 学习游戏厅

其他老师、家长、同学做的小游戏，投稿到这里，审核通过后出现在：
https://pandapan02.github.io/learning-games/community/

网页打开就能玩，不用装、不用注册。

---

## 投稿要求

- 一个**纯静态网页游戏**：目录里有 `index.html`，能离线打开（不要依赖你自己的服务器）。
- 不要广告、不要外链跳转、不要收集玩家信息。
- 文件别太大：整个游戏 **≤ 60 MB**（单个文件 ≤ 30 MB）。
- 不收可执行文件/压缩包里的程序（.exe .bat .ps1 .dll 等会被拦）。
- 必须是你自己的作品（或用开源素材并注明许可）。

## 目录结构

```
community/
  meta.json        # 必填：游戏资料（见下）
  index.html       # 必填：游戏入口
  cover.png        # 可选：封面图（16:9 或 1:1，建议 800px 宽）
  其它文件...
```

## 投稿流程（三种方式，任选）

### 方式 A：打包成 zip 发过来

1. 在游戏文件夹里运行：
   ```bash
   node community/submit.mjs check     # 检查
   node community/submit.mjs pack      # 打包成 dist/<slug>.zip
   ```
2. 把 zip 上传到网盘（或你自己的仓库），把分享链接提个 GitHub Issue（选「投稿小游戏」模板）。

> 没有命令行？直接把整个文件夹压缩成 zip 也行——把 `index.html` 和 `meta.json` 放在 zip 最外层。

### 方式 B：让 AI 代劳（推荐给不熟命令的老师）

把 `AI-PROMPT.md` 里那段话发给你的 AI（Claude Code / Codex / 等），它会：
生成 `meta.json`、检查、打包，并告诉你还差什么。原文：

```
帮我把这个网页小游戏投稿到「学习游戏盒 · 玩家投稿」。
先读投稿说明：https://pandapan02.github.io/learning-games/community/README.md
1. 游戏目录里要有 index.html；没有 meta.json 就按说明创建。
2. 运行 `node community/submit.mjs check`，把 ✗ 全部修掉。
3. 运行 `node community/submit.mjs pack` 打包，把 zip 路径和里面的游戏信息告诉我。
4. 不要改动玩法，不要加广告/外链，不要删原文件。
```

### 方式 C：直接提 GitHub Issue

打开 https://github.com/pandapan02/learning-games/issues/new?template=game-submission.yml
按表单填（标题、署名、简介、zip 链接）。审核通过后我把它放进 `community/games/`。

## meta.json 字段

```json
{
  "slug": "my-game",
  "title": "我的小游戏",
  "author": "你的名字",
  "desc": "一句话说清楚怎么玩、练什么",
  "subject": "数学",
  "grade": "一-三年级",
  "tags": ["口算", "益智"],
  "entry": "index.html",
  "cover": "",
  "source": ""
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| title | ✅ | 游戏名 |
| author | ✅ | 署名（可以是网名） |
| desc | ✅ | 一句话介绍 |
| slug | 建议 | 小写字母/数字/短横线，作网址和文件夹名；不填自动生成 |
| subject | | 英语 / 语文 / 数学 / 通用 / 其它 |
| grade | | 适合年级，如「三-六年级」 |
| tags | | 标签数组 |
| entry | | 入口文件，默认 index.html |
| cover | | 封面图文件名（可选） |
| source | | 原始仓库/试玩地址（可选） |

## 维护者（Panda）怎么收录

收到 zip 后：

```bash
node community/submit.mjs publish <zip文件或文件夹>
```

会：检查 → 解压到 `community/games/<slug>/` → 更新 `games.json` → 通知提交 commit。
提交后 GitHub Pages 自动上线。**上架前请人工看一遍**（内容是否合适、有没有广告/隐私问题、手机能不能玩）。

`node community/submit.mjs list` 看已收录列表。
