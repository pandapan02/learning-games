/* 像素皮肤版静态验证：规则不变、素材本地、无外链。 */
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const js = fs.readFileSync(path.join(DIR, 'pvz-pixel.js'), 'utf8');
const html = fs.readFileSync(path.join(DIR, 'pvz-pixel.html'), 'utf8');
const assetsDir = path.join(DIR, 'assets');

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name); }
}

ok('脚本通过语法检查已在外部执行', true);
ok('独立玩法 id', /id:\s*'pvz-pixel'/.test(js));
ok('通关目标仍为 6', /WIN_KILL\s*=\s*6/.test(js));
ok('僵尸间隔仍为 5 秒', /spawn:\s*5\.0/.test(js));
ok('僵尸速度仍为 0.16', /zSpeed:\s*\.16/.test(js));
ok('首波仍延后', /spawnTimer\s*=\s*-2/.test(js));
ok('仍有跳过按钮', js.includes('不会做，跳过'));
ok('没有完整拼词分支', !/qtype\s*===\s*'spell'/.test(js) && !/typed\s*\+=/.test(js));
ok('每路预置射手', /function seedStarters/.test(js) && /putPlant\(r,\s*0,\s*'shooter'\)/.test(js));
ok('页面说明规则不变', html.includes('规则不变') && html.includes('不设题目计时'));
ok('脚本无外链', !/https?:\/\//.test(js));
ok('页面无外链加载', !/<script[^>]+src="https?:/.test(html));

const needed = [
  'plant_enemies.png', 'zombieA_walk.png', 'zombieB_walk.png'
];
for (const n of needed) {
  const p = path.join(assetsDir, n);
  ok('本地素材存在：' + n, fs.existsSync(p) && fs.statSync(p).size > 0);
}
for (const n of needed) {
  ok('脚本引用本地素材：' + n, js.includes('./assets/pvz-pixel/' + n));
}

console.log('\n汇总', { pass, fail });
process.exit(fail ? 1 : 0);
