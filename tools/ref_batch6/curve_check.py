#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""用 ai-game-designer 的 interest_curve 规则诊断本项目 PVZ 的波次节奏。

规则原样搬自 bunhine0452/ai-game-designer 的 plugins/game-design-charts/server/server.py
（MIT，纯标准库，7 条结构检查）。这里只替换输入数据，规则一字未改。

输入 intensity 是人工标注（0-10），不是引擎输出：
  以当前 demo/pvz.js 的三波参数为准——
    WAVES = [hp 5/spawn 4.2, hp 8/spawn 3.6, hp 12/spawn 3.0]
    POOL_BY_WAVE 7:1 → 3:1 → 5:3，WAVE_SIZE=5，三波共 15 只
  标注口径：intensity ≈ 该时刻「同屏僵尸压力 × 玩家反击能力」的粗估。
  这是设计方案的自检，不是实测数据；实测要靠真机录屏再标。
"""
import json
import math


def diagnose_curve(beats):
    pts = sorted(({"t": float(b["t"]), "intensity": max(0.0, min(10.0, float(b["intensity"]))),
                   "label": str(b.get("label", ""))} for b in beats), key=lambda b: b["t"])
    if len(pts) < 3:
        raise ValueError("give at least 3 beats")
    t0, t1 = pts[0]["t"], pts[-1]["t"]
    span = (t1 - t0) or 1.0
    ys = [p["intensity"] for p in pts]
    peak_i = max(range(len(ys)), key=lambda i: ys[i])
    issues = []
    hook = next((p for p in pts if p["intensity"] >= 6), None)
    hook_at = (hook["t"] - t0) / span if hook else None
    if hook is None or hook_at > 0.15:
        issues.append({"kind": "LATE_HOOK", "text": "No strong beat (6+) in the first 15% of the session." if hook is None else "First strong beat arrives at %.0f%% of the session; aim for the first 10-15%%." % (hook_at * 100)})
    peak_pos = (pts[peak_i]["t"] - t0) / span
    if peak_pos < 0.6:
        issues.append({"kind": "EARLY_PEAK", "text": "The highest point is at %.0f%%; later beats can't top it, so the end may feel flat." % (peak_pos * 100)})
    run_start, longest = None, (0.0, None, None)
    for p in pts:
        if p["intensity"] <= 3:
            run_start = p["t"] if run_start is None else run_start
            if p["t"] - run_start > longest[0]:
                longest = (p["t"] - run_start, run_start, p["t"])
        else:
            run_start = None
    if longest[0] / span > 0.2:
        issues.append({"kind": "LONG_LULL", "text": "Intensity stays at 3 or below from %g to %g (%.0f%% of the session)." % (longest[1], longest[2], longest[0] / span * 100)})
    flat_start, flat = 0, (0.0, None, None)
    for i in range(1, len(pts)):
        if abs(ys[i] - ys[i - 1]) >= 1.0:
            flat_start = i
        dur = pts[i]["t"] - pts[flat_start]["t"]
        if dur > flat[0]:
            flat = (dur, pts[flat_start]["t"], pts[i]["t"])
    if flat[0] / span > 0.25:
        issues.append({"kind": "FLAT_STRETCH", "text": "Almost no change from %g to %g (%.0f%% of the session). Add a spike or a rest." % (flat[1], flat[2], flat[0] / span * 100)})
    peaks = sum(1 for i in range(1, len(ys) - 1) if ys[i] > ys[i - 1] and ys[i] >= ys[i + 1])
    if len(pts) >= 6 and peaks < 2:
        issues.append({"kind": "NO_RHYTHM", "text": "Fewer than 2 peaks: tension needs release-and-rise cycles (a sawtooth)."})
    if peak_i == len(pts) - 1 and len(pts) >= 5:
        issues.append({"kind": "NO_RESOLUTION", "text": "The session ends on its peak with no wind-down. Add a short release beat after the climax."})
    mean = sum(ys) / len(ys)
    sd = math.sqrt(sum((y - mean) ** 2 for y in ys) / len(ys))
    if sd < 1.2:
        issues.append({"kind": "MONOTONE", "text": "Intensity barely varies (standard deviation %.1f). Contrast drives interest." % sd})
    return {"beats": pts, "duration": span, "peak": {"t": pts[peak_i]["t"], "intensity": ys[peak_i], "position": peak_pos},
            "hook_position": hook_at, "peaks": peaks, "mean": round(mean, 2), "sd": round(sd, 2), "issues": issues}


# 当前实现（一波 5 只，三波递增；时间按 4.2/3.6/3.0 秒出怪 + 打怪耗时粗估，一波约 30 秒）
NOW = [
    {"t": 0,  "intensity": 4, "label": "开局：1 射手 + 1 坚果，第一只僵尸进场"},
    {"t": 10, "intensity": 5, "label": "第一波中段（spawn 4.2s，7:1 几乎全射手）"},
    {"t": 30, "intensity": 5, "label": "第一波结束、第二波起（hp 5→8）"},
    {"t": 45, "intensity": 7, "label": "第二波中段（spawn 3.6s，3:1）"},
    {"t": 60, "intensity": 7, "label": "第三波起（hp 8→12）"},
    {"t": 80, "intensity": 9, "label": "第三波中段（spawn 3.0s，5:3，僵尸最厚）"},
    {"t": 95, "intensity": 9, "label": "最后几只清完 → 直接跳结算"},
]

# 对照：给第一波加 grace（借 zombies 的 ease）+ 结尾加收尾段
TUNED = [
    {"t": 0,  "intensity": 3, "label": "开局宽限：第一只僵尸晚 6 秒出，先看题"},
    {"t": 8,  "intensity": 6, "label": "第一只立刻可打（强拍提前到前 15%）"},
    {"t": 30, "intensity": 5, "label": "第一波结束、第二波起"},
    {"t": 45, "intensity": 7, "label": "第二波中段"},
    {"t": 60, "intensity": 6, "label": "第三波起（先松一下，再压）"},
    {"t": 80, "intensity": 9, "label": "第三波中段（峰值）"},
    {"t": 95, "intensity": 5, "label": "通关页：报错词、给结论（收尾）"},
]


def text(d, title):
    lines = ["兴趣曲线：%s" % title,
             "%d 个节拍 / 跨度 %g；峰值 %g 在 %g（%.0f%% 位置）；局部峰 %d 个；均值 %s，标准差 %s。"
             % (len(d["beats"]), d["duration"], d["peak"]["intensity"], d["peak"]["t"],
                d["peak"]["position"] * 100, d["peaks"], d["mean"], d["sd"])]
    lines += ["  - %s：%s" % (i["kind"], i["text"]) for i in d["issues"]] or ["  - 未发现结构问题。"]
    return "\n".join(lines)


if __name__ == "__main__":
    a, b = diagnose_curve(NOW), diagnose_curve(TUNED)
    print(text(a, "现在的 PVZ 三波"))
    print()
    print(text(b, "加首波宽限 + 结尾收尾后"))
    print()
    print("问题项对比：现在 %d 条 → 调整后 %d 条" % (len(a["issues"]), len(b["issues"])))
    print(json.dumps([i["kind"] for i in a["issues"]]), "→", json.dumps([i["kind"] for i in b["issues"]]))
