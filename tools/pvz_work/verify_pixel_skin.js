/* ══════════ 验证：像素皮肤接入（只换外观，不碰玩法）══════════
   核对三件事：
     1. 素材真在、尺寸与切图参数对得上
     2. 三处渲染（卡片/草地植物/僵尸）都换成像素图，文字版已移除
     3. 僵尸多出来的那条血条，在所有清理路径上都被移掉（不残留 DOM）
   玩法数值（波次/权重/保底/音效）由 verify_pvz_tuning.js 单独守着。 */
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const js = fs.readFileSync(path.join(DIR, 'pvz.js'), 'utf8');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  ← ' + extra : '')); }
}

/* ── 1. 素材与尺寸 ── */
function pngSize(file) {
  const b = fs.readFileSync(path.join(DIR, 'assets/pixel', file));
  if (b.slice(1, 4).toString() !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
}
const plant = pngSize('plant_enemies.png');
const za = pngSize('zombieA_walk.png');
const zb = pngSize('zombieB_walk.png');
ok('植物图集存在且是 576×384', plant && plant.w === 576 && plant.h === 384, plant);
ok('僵尸 A 序列帧是 4 帧宽（284≈4×71）', za && za.w === 284 && za.h === 138, za);
ok('僵尸 B 序列帧存在', zb && zb.w > 0, zb);
ok('素材总量可控（< 100KB，不撑爆微信 4MB 包）',
   plant.bytes + za.bytes + zb.bytes < 100000,
   Math.round((plant.bytes + za.bytes + zb.bytes) / 1024) + 'KB');

/* ── 2. 接入方式 ── */
ok('三张素材都从 assets/pixel/ 引用',
   /'\.\/assets\/pixel\/plant_enemies\.png'/.test(js) &&
   /'\.\/assets\/pixel\/zombieA_walk\.png'/.test(js) &&
   /'\.\/assets\/pixel\/zombieB_walk\.png'/.test(js));
ok('植物图集按 576×384 切 48×48 格',
   /background-size:576px 384px/.test(js) &&
   /width:48px;height:48px/.test(js));
ok('射手取 (144,144)、坚果取 (0,0)（沿用旧版验证过的坐标）',
   /shooter:\s*\{\s*sx:\s*144,\s*sy:\s*144\s*\}/.test(js) &&
   /wall:\s*\{\s*sx:\s*0,\s*sy:\s*0\s*\}/.test(js));
ok('开启了 image-rendering:pixelated（放大不糊）',
   (js.match(/image-rendering:pixelated/g) || []).length >= 3);
ok('僵尸走 4 帧序列（不是单张滑动）',
   /function zombieFrame\(z\)/.test(js) &&
   /background-size:400% 100%/.test(js) &&
   /backgroundPosition = \(-zombieFrame/.test(js));
ok('卡片不再写植物名文字，改成精灵图',
   /function cardOf\(t\)[\s\S]{0,400}appendChild\(plantSprite/.test(js) &&
   !/function cardOf\(t\)[\s\S]{0,200}b\.textContent = p\.name/.test(js));
ok('草地上的植物也不再是文字圆片',
   !/inner\.textContent = PLANT\[t\]\.name/.test(js));
ok('僵尸不再是「僵尸」两个字',
   !/font-size:calc\(2\.1\*var\(--u\)\);font-weight:900;line-height:1\.05">僵尸/.test(js));

/* ── 3. 血条清理：多出来一层 DOM，三条出口都要收 ── */
ok('僵尸带独立血条元素',
   /barEl:\s*bar/.test(js) && /class="hp"/.test(js));
ok('血条跟着僵尸走（placeZombie 里更新 left/top）',
   /if \(z\.barEl\)[\s\S]{0,200}z\.barEl\.style\.left/.test(js));
ok('统一清理函数同时移除图和血条',
   /function removeZombieEl\(z\)[\s\S]{0,300}z\.barEl\.parentNode\.removeChild\(z\.barEl\)/.test(js));
const directRemove = (js.match(/zombies\[i\]\.el\.parentNode|zz\.el\.parentNode/g) || []);
ok('没有绕过清理函数直接删僵尸图（否则血条残留）',
   directRemove.length === 0, directRemove.length + ' 处');
ok('击杀 / 割草 / 突破三条路径都走统一清理',
   (js.match(/removeZombieEl\(/g) || []).length >= 4,
   (js.match(/removeZombieEl\(/g) || []).length + ' 处调用');

/* ── 4. 玩法数值没被外观改动碰到 ── */
const pins = [
  ['三波血量 5/8/12', /hp:\s*5,\s*speed:\s*\.24[\s\S]{0,160}hp:\s*8[\s\S]{0,160}hp:\s*12/],
  ['通关数 15', /WIN_KILL\s*=\s*WAVE_SIZE\s*\*\s*WAVES\.length/],
  ['每路保底', /mowers\s*=\s*\[true,\s*true,\s*true\]/],
  ['按波次出货权重', /POOL_BY_WAVE\[waveIndex\(\)\]/],
  ['开局一射手一坚果', /belt\s*=\s*\['shooter',\s*'wall'\]/],
  ['容器尺寸单位', /var\(--u\)/]
];
pins.forEach(function (p) { ok('玩法未动：' + p[0], p[1].test(js)); });

console.log('\n汇总 { pass: ' + pass + ' fail: ' + fail + ' }');
process.exit(fail ? 1 : 0);
