"""重新生成 demo.html：把当前所有源码内联进 window.__SOURCES。
每次改完 js/*.js 后运行，保证 demo.html 的源码快照不过期。
"""
import os
import io
import json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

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

import base64
from pathlib import Path
root = Path(ROOT)
for png in (root / 'assets').rglob('*.png'):
    uri = 'data:image/png;base64,' + base64.b64encode(png.read_bytes()).decode('ascii')
    sources['./js/assets.js'] = sources['./js/assets.js'].replace(png.relative_to(root).as_posix(), uri)
# 音效同样内联成 data URI（9 个 mp3 合计约 32KB），离线 demo 也能出声
for mp3 in (root / 'assets' / 'audio').glob('*.mp3'):
    uri = 'data:audio/mpeg;base64,' + base64.b64encode(mp3.read_bytes()).decode('ascii')
    sources['./js/sfx.js'] = sources['./js/sfx.js'].replace(mp3.relative_to(root).as_posix(), uri)
mock = (root / 'mock-wx.js').read_text(encoding='utf-8')
payload = json.dumps(sources, ensure_ascii=False).replace("</script", "<\\/script")

html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>学习游戏盒 · 浏览器演示</title>
<style>
html,body{margin:0;padding:0;background:#142b30;font-family:-apple-system,"PingFang SC",sans-serif;}
body{display:grid;place-items:center;min-height:100vh;min-height:100dvh;background:radial-gradient(ellipse at top,#315b54,#101e2b)}
#wrap{width:min(100vw,46.2vh,460px);width:min(100vw,46.2dvh,460px);overflow:hidden;border-radius:18px;box-shadow:0 16px 64px #071e2677;}
#wrap #bar,#wrap #hint{display:none}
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
<script>__MOCK__</script>
<script>
require('./game.js');
document.getElementById('next').onclick = function () {
  window.__LG_TOUCH({ clientX: 266, clientY: 23 });   // 注意：game.js 里的 G 是函数内变量，页面层只能用 window.__LG_*
};
/* 直接跳到某个玩法：20 个玩法靠「下一玩法」翻太慢 */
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
""".replace("__MOCK__", mock).replace("__PAYLOAD__", payload)

with io.open(os.path.join(ROOT, "demo.html"), "w", encoding="utf-8") as f:
    f.write(html)

print("demo.html rebuilt:", len(sources), "sources")
for rel in files:
    print("  ", rel)
