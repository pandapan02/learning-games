/* 「今日5词」原型自检：逻辑断言 + Toy 上传合规检查
   用法：node toy/verify.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DIR = __dirname;
let pass = 0;
const fails = [];
function check(ok, label, detail) {
  if (ok) { pass++; console.log('  OK  ' + label); }
  else { fails.push(label + (detail ? ' → ' + detail : '')); console.log('  FAIL ' + label + (detail ? ' → ' + detail : '')); }
}
function section(t) { console.log('\n— ' + t + ' —'); }

/* 固定随机种子，结果可复现 */
let seed = 1234567;
const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const sandbox = { window: {}, console, Math, JSON };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(DIR, 'words.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(DIR, 'logic.js'), 'utf8'), sandbox);
const words = sandbox.window.TOY_WORDS;
const L = sandbox.window.TOY;

section('1. 词库与抽题');
check(words.length === 147, '内置 147 词', String(words.length));
const u1 = words.filter(w => w.u === 1);
check(u1.length === 24, 'Unit 1 有 24 词', String(u1.length));
let list = L.pickRound(words, 1, 5, rng);
check(list.length === 5 && list.every(w => w.u === 1), '选 Unit 1 只出本单元的词');
check(new Set(list.map(w => w.n)).size === 5, '一轮 5 词不重复');
list = L.pickRound(words, 8, 5, rng);
check(list.length === 5, 'Unit 8 只有 11 词，也能凑够 5 个');
check(L.pickRound(words, 'all', 5, rng).every(w => words.indexOf(w) >= 0), '全册抽题来自内置词库');

section('2. 四选一');
['t', 'n'].forEach(field => {
  const w = list[0];
  const opts = L.options(words, w, rng, field);
  check(opts.length === 4 && new Set(opts).size === 4, field === 't' ? '看词选意：4 个不同中文选项' : '看意选词：4 个不同英文选项');
  check(opts.indexOf(w[field]) >= 0, field === 't' ? '正确答案在中文选项里' : '正确答案在英文选项里');
});

section('3. 答题与错词留痕');
const history = {};
const st = L.newRound(list.slice(0, 5));
L.answer(st, false, history);
check(st.hearts === 2 && st.score === 0 && st.streak === 0, '答错掉一颗心，不得分');
L.answer(st, true, history);
L.answer(st, true, history);
check(st.streak === 2 && st.score > 0, '连对开始加分', 'score=' + st.score + ' streak=' + st.streak);
L.answer(st, false, history);
L.answer(st, true, history);
check(L.done(st) && st.i === 5, '5 题答完进入结算');
const s = L.summary(st, history);
check(s.total === 5 && s.right === 3 && s.wrongNow === 2, '结算统计正确', JSON.stringify({ total: s.total, right: s.right, wrong: s.wrongNow }));
check(s.rows[0].everWrong, '错过的词排在最前面');
const firstWord = st.list[0].w.n;
check(history[firstWord].wrong === 1 && history[firstWord].right === 0, '第一个词错了一次，历史记下了');

/* 同一个词先错后对（跨轮次）：历史里两种次数都要留着 */
const h2 = {};
const fixWord = list[0].n;
L.answer(L.newRound([list[0]]), false, h2);
L.answer(L.newRound([list[0]]), true, h2);
check(h2[fixWord].wrong === 1 && h2[fixWord].right === 1, '错词后来答对，历史仍保留「错过 1 次」');
const stFix = L.newRound(list.slice(0, 2));
L.answer(stFix, true, h2);
L.answer(stFix, true, h2);
check(L.summary(stFix, h2).rows.some(r => r.n === fixWord && r.everWrong && r.ok), '结算里订正过的词仍标记橙色');

const st2 = L.newRound(list.slice(0, 5));
for (let i = 0; i < 3; i++) L.answer(st2, false, history);
check(!L.alive(st2), '连错 3 次被错题怪打倒');
check(history[firstWord].wrong === 2, '打倒后错词次数继续累积');

section('4. Toy 上传合规');
const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
check(Buffer.byteLength(html) < 1024 * 1024, 'index.html 小于 1MB', Math.round(Buffer.byteLength(html) / 1024) + 'KB');
check(!/https?:\/\//.test(html), '页面内没有站外链接（Toy 禁止外链）');
check(!/<input|<textarea|contenteditable|prompt\(/.test(html), '没有自由文本输入框（Toy 的 UGC 安全红线）');
check(!/rankName|昵称|头像/.test(html), '不让用户自建昵称/头像');
check(!/<iframe/.test(html), '不内嵌外部网页（Toy 禁止 iframe 外链）');
const refs = [...html.matchAll(/src="([^"]+)"/g)].map(m => m[1]).filter(p => !/^data:/.test(p));
check(refs.every(r => fs.existsSync(path.join(DIR, r))), '所有本地引用都存在', refs.join(' '));
let total = 0;
(function walk(d) {
  fs.readdirSync(d).forEach(f => {
    const p = path.join(d, f), s = fs.statSync(p);
    if (s.isDirectory()) walk(p); else total += s.size;
  });
})(DIR);
check(total < 50 * 1024 * 1024, '整个包小于 50MB', Math.round(total / 1024) + 'KB');
check(fs.existsSync(path.join(DIR, 'index.html')), 'zip 根目录直接放 index.html（打包时选目录本身，不套文件夹）');

console.log('\n断言 ' + (pass + fails.length) + ' 条');
if (fails.length) {
  console.log('FAIL ' + fails.length + ' 项');
  fails.forEach(f => console.log('  - ' + f));
  process.exit(1);
} else {
  console.log('PASS 「今日5词」原型全部通过');
  process.exit(0);
}
