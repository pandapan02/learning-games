/* 存档验证：确认 wx Storage 写入、SRS 排期、错题本、成绩码、宠物成长。
   用法：node tools/verify_store.js */
const fs = require('fs');
const path = require('path');

const PARENT = path.join(__dirname, '..');
const ROOT = fs.existsSync(path.join(PARENT, 'game.js'))
  ? PARENT : path.join(PARENT, 'wechat-minigame');

const storage = {};
const sandbox = {
  console, Date, Math, JSON, parseInt, parseFloat, isNaN,
  setTimeout, clearTimeout, setInterval, clearInterval,
  wx: {
    getSystemInfoSync() { return { pixelRatio: 1, windowWidth: 390, windowHeight: 844 }; },
    createCanvas() { return { width: 0, height: 0, getContext() { return new Proxy({}, { get: () => () => ({ addColorStop() {} }) }); } }; },
    onTouchStart() {},
    setStorageSync(k, v) { storage[k] = JSON.parse(JSON.stringify(v)); },
    getStorageSync(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''; }
  }
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;

const src = fs.readFileSync(path.join(ROOT, 'js', 'store.js'), 'utf8');
const factory = new Function('globalThis', 'wx', src);
factory(sandbox, sandbox.wx);
const LG = sandbox.LG;

const fails = [];
function ok(cond, msg) { console.log((cond ? '  OK  ' : ' FAIL ') + msg); if (!cond) fails.push(msg); }

console.log('=== 存档验证 ===');

// 1. SRS 三档 grade
LG.srs.grade('excited', 2);
let c = LG.srs.get('excited');
ok(c && c.lv === 1 && c.right === 1, 'grade=2 → lv=1, right=1');
const due1 = c.due;
ok(due1 > Date.now() && due1 < Date.now() + 2 * 86400000, 'grade=2 → due 约 1.9 天后');

LG.srs.grade('excited', 2);
ok(LG.srs.get('excited').lv === 2, '连续答对 → lv=2');
LG.srs.grade('excited', 1);
ok(LG.srs.get('excited').lv === 2, 'grade=1 → lv 不倒退');
LG.srs.grade('excited', 0);
c = LG.srs.get('excited');
ok(c.lv === 0 && c.wrong === 1 && c.due < Date.now() + 120000, 'grade=0 → lv归零、1分钟后再来');

// 2. wx Storage 真的写入了（键名 lg_srs）
ok(!!storage['lg_srs'], 'wx Storage 键 lg_srs 已写入');
ok(!!storage['lg_srs']['excited'], 'excited 的 SRS 记录落盘');

// 3. 今日队列：到期 + 新词交错
LG.srs.grade('come', 2);
// 把 excited 的 due 拨到过去，模拟"到期该复习"
const a = LG.srs.all();
a.excited.due = Date.now() - 1000;
LG.store.save('srs', a);
const dict = [{ n: 'excited' }, { n: 'come' }, { n: 'happy' }, { n: 'sad' }];
const q = LG.srs.queue(dict, 2);
ok(q.length === 3 && q[0].n === 'excited' && q[1].n === 'happy' && q[2].n === 'sad',
  'queue: 到期词 excited + 新词 happy/sad 交错（实际 ' + q.map(x => x.n).join(',') + '）');

// 4. 错题本：记错过或 lv<2
LG.dict = { words: dict };
const wrong = LG.wrongBook();
ok(wrong.some(w => w.word === 'excited'), '错题本含记错过的 excited');
ok(wrong.some(w => w.word === 'come'), '错题本含还没背熟的 come(lv=1)');

// 5. 成绩码：生成 + 校验 + 防篡改
const code = LG.makeCode({ name: '小明', right: 7, total: 7, sec: 10 });
ok(/^小明,7\/7,10,[0-9a-z]{2}$/.test(code), '成绩码格式：' + code);
const parsed = LG.parseCode(code);
ok(parsed && parsed.right === 7 && parsed.total === 7, '成绩码解析正确');
const tampered = LG.parseCode(code.replace('7/7', '3/7'));
ok(tampered && !!tampered.err, '改分数后校验不过');

// 6. 宠物成长：答对 +1，单局封顶 10
LG.roundBegin();
for (let i = 0; i < 15; i++) LG.record('w' + i, true, 2);
const out = LG.roundEnd('测试');
// 原版：min(round,10) 封顶 + 正确率≥80% 且题数≥3 额外 +3 → 13
ok(out.pet.total === 13, '答对15题 → 成长 10 封顶 + 全对奖励3 = 13（实际 ' + out.pet.total + '）');
ok(out.result.code && out.result.right === 15, 'roundEnd 生成成绩码');
ok(!!storage['lg_pet'] && !!storage['lg_history'], '宠物和成绩历史已落盘');
ok(storage['lg_history'][0].right === 15, '历史成绩写入 lg_history');

// 7. stats
const st = LG.srs.stats();
ok(st.seen >= 4 && st.master === 0, 'stats: 已学 ' + st.seen + ' 词，掌握 ' + st.master);

console.log(fails.length ? 'FAIL ' + fails.length + ' 项' : 'PASS 存档全部通过');
process.exit(fails.length ? 1 : 0);
