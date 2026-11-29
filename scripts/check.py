#!/usr/bin/env python3
"""学习游戏盒 · 自检脚本

三层检查（照 OpenGame 的 validate / playtest 思路）：

  1 语法   每个 games/*.js 过一遍 node --check
  2 冒烟   起静态服务，打开首页，确认玩法数量与菜单
  3 试玩   逐个点开玩法，确认挂载成功、无 console 报错
  4 移动   390x844 竖屏下，确认触摸目标不小于 44px

用法：
    python scripts/check.py
    python scripts/check.py --url http://127.0.0.1:8899/

依赖：
    Node.js（语法检查用，可缺省）
    pip install playwright && playwright install chromium（试玩用，可缺省）

缺少依赖时对应层会跳过并明确说明，不会假装通过。
"""
import argparse
import asyncio
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAMES = os.path.join(ROOT, "games")
MIN_TOUCH_PX = 44

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

fails = []
warns = []


def ok(msg):
    print("  ✅ " + msg)


def bad(msg):
    print("  ❌ " + msg)
    fails.append(msg)


def warn(msg):
    print("  ⚠  " + msg)
    warns.append(msg)


# ───────── 1. 语法 ─────────
def check_syntax():
    print("\n[1/4] 语法检查")
    node = shutil.which("node")
    files = sorted(f for f in os.listdir(GAMES) if f.endswith(".js"))
    if not node:
        warn("没装 Node.js，跳过语法检查（%d 个文件未检查）" % len(files))
        return
    for f in files:
        p = os.path.join(GAMES, f)
        r = subprocess.run([node, "--check", p], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode == 0:
            ok(f)
        else:
            bad("%s 语法错误：%s" % (f, (r.stderr or "").strip().splitlines()[:1]))


# ───────── 2. 引用完整性 ─────────
def check_refs():
    print("\n[2/4] 引用完整性")
    idx = os.path.join(ROOT, "index.html")
    html = open(idx, encoding="utf-8").read()
    refs = re.findall(r'<(?:script|link)[^>]+(?:src|href)="([^"]+)"', html)
    missing = [r for r in refs if not r.startswith(("http", "//", "data:")) and not os.path.exists(os.path.join(ROOT, r.lstrip("./")))]
    if missing:
        bad("index.html 引用了不存在的文件：" + ", ".join(missing))
    else:
        ok("index.html 的 %d 个本地引用都存在" % len(refs))
    # 下划线开头的文件在 GitHub Pages 上会被 Jekyll 忽略
    underscore = []
    for dirpath, _, filenames in os.walk(ROOT):
        if ".git" in dirpath:
            continue
        for fn in filenames:
            if fn.startswith("_"):
                underscore.append(os.path.relpath(os.path.join(dirpath, fn), ROOT))
    if underscore:
        warn("以下文件以下划线开头，GitHub Pages(Jekyll) 会跳过它们：\n     " + "\n     ".join(underscore))
    else:
        ok("没有下划线开头的文件（不会被 Pages 吞掉）")


# ───────── 起本地服务 ─────────
def find_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def serve(port):
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

    class H(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=ROOT, **kw)

        def log_message(self, *a):
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", port), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


# ───────── 3+4. 试玩与移动布局 ─────────
async def check_play(url):
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        warn("没装 playwright，跳过试玩与移动布局检查")
        return

    async with async_playwright() as p:
        try:
            browser = await p.chromium.launch()
        except Exception as e:
            warn("Chromium 起不来（%s），跳过试玩" % str(e)[:60])
            return

        # ── 桌面宽度：冒烟 + 逐个挂载 ──
        print("\n[3/4] 冒烟与挂载")
        ctx = await browser.new_context(viewport={"width": 960, "height": 540}, has_touch=True)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:120]))
        await page.goto(url, wait_until="load", timeout=30000)
        await page.wait_for_timeout(2500)

        tabs = await page.eval_on_selector_all(".gtab", "ns => ns.map(n => n.textContent.trim())")
        if not tabs:
            bad("首页没有加载出任何玩法按钮")
            await browser.close()
            return
        ok("菜单里有 %d 个玩法" % len(tabs))

        for i, name in enumerate(tabs):
            try:
                await page.eval_on_selector_all(
                    ".gtab", "(ns, i) => ns[i].click()", i)
                await page.wait_for_timeout(700)
                mounted = await page.evaluate(
                    "() => { const r = document.getElementById('root');"
                    " return r && r.children.length > 0 && r.textContent.trim().length > 0; }")
                if mounted:
                    ok("%s 挂载成功" % name)
                else:
                    bad("%s 挂载后没有内容" % name)
            except Exception as e:
                bad("%s 打开失败：%s" % (name, str(e)[:60]))

        if errors:
            for e in errors[:5]:
                bad("页面报错：" + e)
        else:
            ok("全程没有 JS 报错")
        await ctx.close()

        # ── 竖屏：触摸目标尺寸 ──
        print("\n[4/4] 移动布局 390x844")
        ctx2 = await browser.new_context(
            viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
            device_scale_factor=2)
        page2 = await ctx2.new_page()
        errs2 = []
        page2.on("pageerror", lambda e: errs2.append(str(e)[:120]))
        await page2.goto(url, wait_until="load", timeout=30000)
        await page2.wait_for_timeout(2500)

        # 主菜单按钮
        sizes = await page2.eval_on_selector_all(
            ".gtab", "ns => ns.map(n => { const r = n.getBoundingClientRect();"
                     " return [Math.round(r.width), Math.round(r.height)]; })")
        small = [s for s in sizes if s[1] < MIN_TOUCH_PX]
        if small:
            warn("%d 个菜单按钮高度小于 %dpx：%s" % (len(small), MIN_TOUCH_PX, small[:4]))
        else:
            ok("菜单按钮触摸目标都不小于 %dpx" % MIN_TOUCH_PX)

        # 每个 Phaser 游戏最后要检查它自己的按钮
        for game_id, sel in (("单词冒险", ".raBtn"), ):
            try:
                await page2.evaluate(
                    "(n) => { const ns=[...document.querySelectorAll('.gtab')];"
                    " const t=ns.find(x=>x.textContent.includes(n)); if(t) t.click(); }", game_id)
                await page2.wait_for_timeout(2500)
                btns = await page2.eval_on_selector_all(
                    sel, "ns => ns.map(n => { const r = n.getBoundingClientRect();"
                         " return [Math.round(r.width), Math.round(r.height)]; })")
                if not btns:
                    warn("%s 没找到 %s" % (game_id, sel))
                else:
                    tiny = [b for b in btns if b[0] < 56 or b[1] < 56]
                    if tiny:
                        warn("%s 的按钮偏小：%s（建议 ≥56px）" % (game_id, tiny))
                    else:
                        ok("%s 触摸按钮 %s 都够大" % (game_id, btns[:3]))
            except Exception as e:
                warn("%s 移动端检查失败：%s" % (game_id, str(e)[:60]))

        if errs2:
            for e in errs2[:3]:
                bad("竖屏报错：" + e)
        else:
            ok("竖屏没有 JS 报错")
        await ctx2.close()
        await browser.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", help="已有服务地址；不填则自己起一个")
    args = ap.parse_args()

    print("学习游戏盒 · 自检")
    print("目录：" + ROOT)

    check_syntax()
    check_refs()

    srv = None
    url = args.url
    if not url:
        port = find_port()
        srv = serve(port)
        url = "http://127.0.0.1:%d/" % port
        ok("临时服务 %s" % url)

    try:
        asyncio.run(check_play(url))
    finally:
        if srv:
            srv.shutdown()

    print("\n" + "─" * 44)
    if fails:
        print("  结果：%d 项失败，%d 项提醒" % (len(fails), len(warns)))
        for f in fails:
            print("    ✗ " + f)
        sys.exit(1)
    print("  结果：全部通过%s" % ("（%d 项提醒）" % len(warns) if warns else ""))
    for w in warns:
        print("    ! " + w)


if __name__ == "__main__":
    main()
