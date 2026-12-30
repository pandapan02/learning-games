# 让 AI 替你投稿（一段话）

把下面的话发给你的 AI（Claude Code、Codex、DSH、WorkBuddy 等），它会帮你检查、打包：

```
帮我把这个网页小游戏投稿到「学习游戏盒 · 玩家投稿」。
先读投稿说明：https://pandapan02.github.io/learning-games/community/README.md

1. 游戏目录里要有 index.html；没有 meta.json 就按说明创建（标题、署名、简介、学科、年级）。
2. 下载工具：curl -fsSLO https://pandapan02.github.io/learning-games/community/submit.mjs
   然后在游戏目录运行：node submit.mjs check   —— 把 ✗ 全部修掉、! 告诉我。
3. 运行：node submit.mjs pack  —— 得到 dist/<slug>.zip。
4. 把 zip 路径、游戏标题/署名/简介告诉我；我去提 GitHub Issue：
   https://github.com/pandapan02/learning-games/issues/new?template=game-submission.yml

不要改动游戏玩法；不要加广告或外链；不要删原文件。
```
