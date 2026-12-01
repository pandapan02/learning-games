"""重新生成 demo.html：把当前所有源码内联进 window.__SOURCES。
每次改完 js/*.js 后运行，保证 demo.html 的源码快照不过期。
"""
import os
import io
import json

ROOT = r"C:\Users\panda-pan\WorkBuddy\2026-12-02-00-56-45\wechat-minigame"

files = ["./game.js"]
# js 根目录全部模块（dict / ui / store / dicts / dictfile / dropdown / dictimport…自动纳入）
js_dir = os.path.join(ROOT, "js")
for fn in sorted(os.listdir(js_dir)):
    if fn.endswith(".js"):
        files.append("./js/" + fn)
games_dir = os.path.join(ROOT, "js", "games")
for fn in sorted(os.listdir(games_dir)):
    if fn.endswith(".js"):
        files.append("./js/games/" + fn)

sources = {}
for rel in files:
    disk = os.path.join(ROOT, rel[2:].replace("/", os.sep))
    with io.open(disk, "r", encoding="utf-8") as f:
        sources[rel] = f.read()

payload = json.dumps(sources, ensure_ascii=False).replace("</script", "<\\/script")

html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>学习游戏盒 · 浏览器演示</title>
<style>
html,body{margin:0;padding:0;background:#0b0e14;font-family:-apple-system,"PingFang SC",sans-serif;}
#wrap{max-width:430px;margin:0 auto;}
#game{width:100%;height:auto;aspect-ratio:390/844;display:block;background:#0b0e14;touch-action:none;box-shadow:0 4px 20px rgba(0,0,0,.15);}
#bar{padding:10px 14px;font-size:13px;color:#eef3f9;display:flex;justify-content:space-between;align-items:center;}
#bar b{font-size:15px;}
button{background:#1d242e;color:#fff;border:0;border-radius:8px;padding:6px 12px;font-size:13px;}
#hint{padding:0 14px 16px;font-size:12px;color:#8794a7;line-height:1.6;}
</style>
</head>
<body>
<div id="wrap">
  <div id="bar"><b>学习游戏盒 · 浏览器演示</b>
    <span><select id="pick"></select> <button id="next">下一玩法 ›</button></span>
  </div>
  <canvas id="game"></canvas>
  <div id="hint">点画面里的按钮切换玩法；点左上角词库名可以切 Unit 或导入自己的词库。
  这是浏览器 mock 演示（选文件走系统文件框、键盘走 prompt），不是微信小游戏上线版。</div>
</div>
<script>
window.__SOURCES = __PAYLOAD__;
</script>
<script src="mock-wx.js"></script>
<script>
require('./game.js');
document.getElementById('next').onclick = function () {
  window.__LG_TOUCH({ clientX: 266, clientY: 23 });   // 注意：game.js 里的 G 是函数内变量，页面层只能用 window.__LG_*
};
/* 直接跳到某个玩法：11 个玩法靠「下一玩法」翻太慢 */
(function () {
  var sel = document.getElementById('pick');
  var games = (window.LG && window.LG.games) || [];
  games.forEach(function (g, i) {
    var o = document.createElement('option');
    o.value = i;
    o.textContent = (i + 1) + '. ' + g.name;
    sel.appendChild(o);
  });
  sel.onchange = function () {
    if (window.LG && window.LG.goto) window.LG.goto(parseInt(sel.value, 10));
  };
})();
</script>
</body>
</html>
""".replace("__PAYLOAD__", payload)

with io.open(os.path.join(ROOT, "demo.html"), "w", encoding="utf-8") as f:
    f.write(html)

print("demo.html rebuilt:", len(sources), "sources")
for rel in files:
    print("  ", rel)
