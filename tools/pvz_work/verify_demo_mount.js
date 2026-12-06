/* ══════════ 验证：pvz 装进「玩法试验台」(demo/index.html) 之后不会翻车 ══════════
   试验台跟 pvz.html 的差别：
     1. 它自己定义了一份最小壳 LG（games 数组 + register）
     2. 它先加载 18 个 games/*.js，最后才轮到我们
     3. 它的 host 是 flex:1 + overflow:auto（不是 pvz.html 里那个纯 flex host）
     4. 它用 select 选玩法，URL 参数 ?g=pvz 定位
   这里只验「加载 + 注册」这一层：pvz.js 的顶层代码不许碰 DOM（碰了就在这炸），
   mount 里的事交给真人测。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/* 快照目录：优先 LG_SNAP；没给就用脚本上两级的仓库根（tools/pvz_work/ → 仓库根）。
   这样从仓库 clone 下来直接 `node tools/pvz_work/verify_demo_mount.js` 就能跑，
   不必先手动准备 /tmp/lgsnap 快照。 */
const REPO = process.env.LG_SNAP || path.resolve(__dirname, '..', '..');
const BASE = path.resolve(REPO);
const DEMO = path.join(BASE, 'demo');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? '  ← ' + extra : '')); }
}

const idx = fs.readFileSync(path.join(DEMO, 'index.html'), 'utf8');

/* ── 1. 试验台里的加载顺序 ── */
const order = [];
idx.replace(/<script src="([^"]+)"><\/script>/g, function (_, s) { order.push(s); return _; });
const iPvz = order.indexOf('./pvz.js');
const iAudio = order.indexOf('./audio.js');
const iMatchup = order.indexOf('../games/matchup.js');
ok('试验台加载了 pvz.js', iPvz >= 0);
ok('audio.js 在 pvz.js 之前（否则音效静默）', iAudio >= 0 && iAudio < iPvz, 'audio@' + iAudio + ' pvz@' + iPvz);
ok('pvz 排在 18 个旧玩法之后（下拉框里落最后）', iPvz > iMatchup, 'pvz@' + iPvz + ' matchup@' + iMatchup);
ok('没有把 pvz 塞进 games/ 目录（学生端不受影响）',
   !order.some(function (s) { return s === '../games/pvz.js'; }));

/* ── 2. 路径真的存在 ── */
[['./audio.js', 'demo/audio.js'], ['./pvz.js', 'demo/pvz.js']].forEach(function (p) {
  ok('文件存在 ' + p[1], fs.existsSync(path.join(DEMO, path.basename(p[0]))));
});
ok('草地贴图存在 demo/assets/grass.svg', fs.existsSync(path.join(DEMO, 'assets/grass.svg')));

/* ── 3. 在假壳里按试验台的顺序加载 ── */
const shell = fs.readFileSync(path.join(DEMO, 'index.html'), 'utf8')
  .match(/var LG = \{[\s\S]*?\};/)[0];       // 试验台自己那份最小壳

const sandbox = { console: console, Math: Math, Date: Date, setTimeout: setTimeout };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(shell, sandbox);
ok('试验台的壳能被抽出来复用', typeof sandbox.LG === 'object' && Array.isArray(sandbox.LG.games));

/* audio.js 顶层会挂 window.SfxKit（不碰 DOM），先加载 */
try {
  vm.runInContext(fs.readFileSync(path.join(DEMO, 'audio.js'), 'utf8'), sandbox);
  ok('audio.js 在试玩台壳里加载不报错', !!sandbox.SfxKit);
} catch (e) {
  ok('audio.js 在试玩台壳里加载不报错', false, e.message);
}

/* 再加载 pvz.js：顶层必须只做 LG.register，不碰 document */
let pvzErr = null;
try {
  vm.runInContext(fs.readFileSync(path.join(DEMO, 'pvz.js'), 'utf8'), sandbox);
} catch (e) { pvzErr = e; }
ok('pvz.js 顶层不碰 DOM（试玩台能安全加载）', !pvzErr, pvzErr && pvzErr.message);

const def = sandbox.LG.games[sandbox.LG.games.length - 1] || {};
ok('注册进 LG.games', sandbox.LG.games.length === 1 && !!def.mount);
ok('id 是 pvz（?g=pvz 能定位）', def.id === 'pvz', def.id);
ok('kind 是 game（下拉框标「游戏」）', def.kind === 'game', def.kind);
ok('有 name / goal / desc（试验台三行都要用）',
   !!(def.name && def.goal && def.desc));
ok('desc 已改成新口径（不再写「3 次突破就输」）',
   /同一路被突破两次才输/.test(def.desc || ''), def.desc);
ok('subjects 标了 en', Array.isArray(def.subjects) && def.subjects.indexOf('en') >= 0);

/* ── 4. 草地贴图路径：试验台在 /demo/ 下，相对路径要指得对 ── */
const pvzJs = fs.readFileSync(path.join(DEMO, 'pvz.js'), 'utf8');
const grass = (pvzJs.match(/GRASS_URL\s*=\s*'([^']+)'/) || [])[1];
ok('草地用的是相对 demo 的路径', grass === 'assets/grass.svg', grass);
ok('该路径从 /demo/index.html 解析后存在',
   fs.existsSync(path.join(DEMO, grass)));

/* ── 5. 试验台会 host.innerHTML='' 清场，玩法必须能拆干净 ── */
ok('mount 返回了 destroy（试验台切玩法时要用）',
   /destroy\s*:/.test(pvzJs));

console.log('\n汇总 { pass: ' + pass + ' fail: ' + fail + ' }');
process.exit(fail ? 1 : 0);
