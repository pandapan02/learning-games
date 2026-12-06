/* ══════════ 验证：pvz 的尺寸单位（vmin → 容器基准 + clamp）══════════
   背景：games/memory.css 的修复提交说得很清楚——
     「两个新模式全用 vmin。手机上 1vmin≈3.9px 没事，但 1080p 白板上 1vmin=10.8px，
       整个布局放大 2.8 倍，字母键盘被挤出屏幕。」
   pvz 当时也是纯 vmin，同一类问题。改法不是照搬它的 clamp(3px,1vmin,7px)——
   那样只能压住「太大」，压不住「容器比视口小」（挂进玩法试验台时 header 占了高度）。
   改成「容器短边 ÷100 再夹上下界」，两个方向都管住。

   这个脚本做两件事：
     1. 静态断言：样式里没有裸 vmin、单位确实取自容器、上下界就是 3 / 7
     2. 尺寸模拟：按不同设备的容器尺寸真算一遍，看固定高度的几块加起来会不会超
   第二条是重点——没有浏览器也能说清「会不会挤出屏幕」。 */
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const js = fs.readFileSync(path.join(DIR, 'pvz.js'), 'utf8');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  ← ' + extra : '')); }
}

/* ── 1. 样式里不许再有裸 vmin ──
   注释里提到 vmin 是说明文字，先剥掉注释再查。 */
const code = js
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
const bare = (code.match(/[0-9.]vmin/g) || []);
ok('样式里没有裸 vmin 残留', bare.length === 0, bare.slice(0, 4).join(','));

const calcs = (code.match(/calc\([0-9.]+\*var\(--u\)\)/g) || []);
ok('全部尺寸改走 calc(N*var(--u))', calcs.length >= 40, calcs.length + ' 处');

ok('容器上定义了 --u', /id="pvWrap" style="--u:3\.9px;/.test(code));

/* ── 2. 单位取自容器，不是视口 ── */
ok('unit() 用 root.clientWidth/clientHeight（容器）',
   /function unit\(\)\s*\{[^}]*root\.clientWidth/.test(code) && /root\.clientHeight/.test(code));
ok('unit() 不再读 window.innerWidth / innerHeight',
   !/function unit\(\)[\s\S]{0,300}window\.inner(Width|Height)/.test(code));
ok('取短边 ÷100', /Math\.min\(w, h\) \/ 100/.test(code));
ok('下界 3px', /Math\.max\(3,/.test(code));
ok('上界 7px', /Math\.min\(7,/.test(code));
ok('measure() 里先更新单位再量格子', /function measure\(\)\s*\{\s*unit\(\);/.test(code));
ok('ResizeObserver 连容器本身也观察（试验台切玩法会改容器）',
   /ro\.observe\(root\)/.test(code));
ok('单位没变就不写 DOM（省掉无谓的重排）', /if \(Math\.abs\(v - U\) < 0\.02\) return/.test(code));

/* ── 3. 尺寸模拟：固定高度的几块加起来会不会超容器 ──
   按 pvz.js 里的定义逐项累加（单位 U）：
     gap 1U × 4 个间隙             = 4U
     pvStat  font 2.4U，行高按 1.2  = 2.88U  → 取 3U
     pvQuiz  min-height 15U        = 15U
     pvBelt  min-height 9U + padding 上下各 1U = 11U
     pvTip   height 4U             = 4U
     pvField min-height 24U        = 24U
                                 合计 61U */
const FIXED = 4 + 3 + 15 + 11 + 4;   // 37U（不含 field）
const FIELD_MIN = 24;
const TOTAL_U = FIXED + FIELD_MIN;   // 61U

function unit(containerW, containerH) {
  const v = Math.min(containerW, containerH) / 100;
  return Math.max(3, Math.min(7, v));
}

const SCENES = [
  /* 名字, 容器宽, 容器高, 场景说明 */
  ['手机 · 独立页 (390×844)',       390, 700, 'host 撑满，扣掉页头页脚'],
  ['手机 · 玩法试验台 (390×844)',   390, 600, '试验台 header 更高，容器更矮'],
  ['手机横屏 · 试验台 (844×390)',   844, 250, '最容易挤扁的一档'],
  ['平板 · 试验台 (768×1024)',      768, 790, ''],
  ['小窗 · 试验台 (1024×500)',     1024, 360, ''],
  ['1080p 白板 · 试验台 (1920×1080)', 1920, 930, '教室场景，旧版在这里放大 2.8 倍']
];

console.log('\n尺寸模拟（固定 37U + 场地最小 24U = 61U，要求 ≤ 容器高）');
const rows = [];
let overflow = 0;
SCENES.forEach(function (s) {
  const name = s[0], cw = s[1], ch = s[2];
  const u = unit(cw, ch);
  const need = TOTAL_U * u;                 // 整套最小高度
  const fieldGets = ch - FIXED * u;         // 场地实际能拿到的高度
  const fit = need <= ch;
  if (!fit) overflow++;
  /* 旧版（纯 vmin）：单位 = 视口短边/100，容器被页头压掉时就会挤 */
  const uOld = Math.min(cw, ch + 140) / 100;
  const needOld = TOTAL_U * uOld;
  rows.push({ name, u, need, ch, fit, uOld, needOld, fieldGets });
  console.log('  ' + name.padEnd(34) +
    'U=' + u.toFixed(2) + 'px  ' +
    '需要 ' + Math.round(need) + 'px / 容器 ' + ch + 'px  ' +
    (fit ? '✓ 场地还剩 ' + Math.round(fieldGets) + 'px'
         : '✗ 溢出 ' + Math.round(need - ch) + 'px'));
});

ok('六种场景都不溢出', overflow === 0, overflow + ' 个场景溢出');
ok('最挤的一档（手机横屏）也留出场地空间',
   rows[2].fieldGets >= FIELD_MIN * rows[2].u,
   Math.round(rows[2].fieldGets) + 'px vs 最小 ' + Math.round(FIELD_MIN * rows[2].u) + 'px');

/* ── 4. 手机不能变：这正是「改完不影响现有学生」的核心断言 ──
   手机独立页容器短边 = 390 → U = 3.90px，恰好等于原来的 1vmin。
   所以手机上每个尺寸数值完全相同，视觉零变化。 */
const phone = rows[0];
ok('手机上 U=3.90px，与原 1vmin 完全相等（视觉零变化）',
   Math.abs(phone.u - 3.9) < 0.001, phone.u.toFixed(3));
ok('手机上固定块总高不变（37×3.9=144px）',
   Math.abs(FIXED * phone.u - 144.3) < 0.5, (FIXED * phone.u).toFixed(1));

/* ── 5. 白板不再放大 2.8 倍 ── */
const board = rows[5];
const ratioOld = (board.uOld / phone.u);
const ratioNew = (board.u / phone.u);
ok('白板：改前放大约 2.7 倍（复现 memory 那个坑）',
   ratioOld > 2.4, ratioOld.toFixed(2) + 'x');
ok('白板：改后压到 1.8 倍以内', ratioNew <= 1.8, ratioNew.toFixed(2) + 'x');
ok('白板：整套需要的高度确实变小了',
   board.need < board.needOld,
   Math.round(board.needOld) + 'px → ' + Math.round(board.need) + 'px');

/* ── 6. 可读性：白板上题面字不能太小（教室远看）── */
/* 题干字号 6U，选项 2.6U，状态栏 2.4U */
ok('白板上题面 ≥ 40px（教室后排可读）', 6 * board.u >= 40, (6 * board.u).toFixed(1) + 'px');
ok('手机上题面 ≥ 20px',                  6 * phone.u >= 20, (6 * phone.u).toFixed(1) + 'px');
ok('手机上最小字号（2.1U）仍 ≥ 8px',     2.1 * phone.u >= 8, (2.1 * phone.u).toFixed(1) + 'px');

console.log('\n汇总 { pass: ' + pass + ' fail: ' + fail + ' }');
process.exit(fail ? 1 : 0);
