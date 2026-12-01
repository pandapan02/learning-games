/* 下拉 + 导入验证器（Node，无需 Chromium）
   覆盖：表头下拉的打开/选词库/点遮罩/拖动滚动、换词库不清 SRS、
        JSON 校验报第几条、文件导入落盘、粘贴文本解析、导入后重开玩法、删除私有词库。
   用法：node tools/verify_dicts.js */
const { boot } = require('./harness.js');

const H = boot();
const { LG, errors, stats, tap, draw, drag } = H;

const fails = [];
function ok(cond, msg) {
  console.log((cond ? '  OK  ' : ' FAIL ') + msg);
  if (!cond) fails.push(msg);
}
function sec(t) { console.log('\n— ' + t + ' —'); }
/* 存档键：mock 层加 wx_，store 层加 lg_ → wx_lg_xxx */
const S = n => H.storage['wx_lg_' + n];

console.log('=== 下拉 + 导入验证 ===');
console.log('项目根:', H.ROOT);

const W = LG.ui.W;
const P = LG.dd.panel();          // 同一对象引用，layout() 会就地改

/* ══ 1. 内置词库切片 ══ */
sec('1. 词库切片');
const all = LG.dicts.all();
ok(all.length >= 10, '内置词库切片数 ' + all.length + '（全册 + Unit1-9）');
ok(all[0].id === 'all' && all[0].count === 147, '全册 147 词');
ok(all.slice(1).every(d => d.count > 0), '每个 Unit 都有词');
const sum = all.slice(1).reduce((n, d) => n + d.count, 0);
ok(sum === 147, 'Unit 词数合计 = 147（实际 ' + sum + '）');
ok(LG.dicts.curId() === 'all', '默认词库是全册');

/* ══ 2. 打开下拉 ══ */
sec('2. 表头下拉');
draw();
ok(H.hitId(130, 63) === '__dd', '表头「词库 · 全册 147 词」按钮命中 __dd');
ok(!LG.dd.isOpen(), '初始是收起的');

const opsBefore = stats.ops;
tap(130, 63);
ok(LG.dd.isOpen(), '点词库按钮 → 列表展开');
ok(stats.ops > opsBefore, '展开后有绘制（遮罩 + 面板）');
ok(H.hitId(10, 500) === '__dd_mask', '面板左边命中半透明遮罩');
ok(H.hitId(W / 2, 700) === '__dd_mask', '面板下方也还是遮罩');
ok(P.x === 20 && P.w === 352, '面板与词库按钮同宽同左（x=20 w=352）');
ok(P.y === 90, '面板紧贴表头下方：y=' + P.y);
ok(LG.dd.rowH === 44, '每行 44px');
ok(H.hitId(P.x + 20, P.y + 34 + 22) === '__dd_r0', '第一行命中 __dd_r0');

/* 列表必须真的画出来了（之前 clip 是空实现，被裁掉了也看不出） */
const rowTexts = stats.texts;
ok(rowTexts.indexOf('全册') >= 0, '面板里画出了「全册」');
ok(rowTexts.indexOf('Unit 1') >= 0 && rowTexts.indexOf('Unit 9') >= 0, '9 个 Unit 都画出来了');
ok(rowTexts.some(t => t.indexOf('导入词库') >= 0), '最后一行「＋ 导入词库…」画出来了');
ok(rowTexts.indexOf('切换词库') >= 0, '面板标题「切换词库」画出来了');

/* 真机上 onTouchStart 可能重复/错位触发：只要有按压在跟就不重置。
   没有这个保护的话，抬手会被当成「点遮罩」，面板刚打开就自己关掉。 */
H.down(200, 110);            // 按在面板标题上
H.down(10, 600);             // 重复的按下事件（落在遮罩位置）
H.up();
ok(LG.dd.isOpen(), '★ 重复的按下事件不会让面板自己关掉');

/* ══ 3. 拖动滚动（先塞 8 本假词库让列表超一屏） ══ */
sec('3. 拖动滚动');
const fake = [];
for (let i = 0; i < 8; i++) {
  fake.push({ id: 'fake' + i, name: '测试词库 ' + i, short: '测试词库 ' + i, count: 3, user: true, words: [] });
}
LG.dicts.setUser(fake);
LG.dd.open(); draw();
ok(LG.dd.maxOffset() > 0, '列表超过一屏（maxOffset=' + LG.dd.maxOffset() + '）');
const off0 = LG.dd.offset();
const rowY0 = P.y + 34 + 22;
const under1 = H.hitId(P.x + 20, rowY0);
drag(P.x + 90, rowY0 + 100, P.x + 90, rowY0 - 60);   // 往上拖
const off1 = LG.dd.offset();
ok(off1 > off0, '往上拖 → 内容上移（off ' + off0 + ' → ' + off1 + '）');
draw();
const under2 = H.hitId(P.x + 20, rowY0);
ok(under1 !== under2, '滚动后同一坐标落到别的行（' + under1 + ' → ' + under2 + '）');
ok(LG.dicts.curId() === 'all', '★ 拖动不算点击，词库没被误切（仍是 ' + LG.dicts.curId() + '）');

/* ══ 4. 点遮罩只收起 ══ */
sec('4. 点遮罩');
ok(LG.dd.isOpen(), '此刻列表是展开的');
tap(10, 600);
ok(!LG.dd.isOpen(), '点遮罩 → 收起');
ok(LG.dicts.curId() === 'all', '点遮罩不换词库');

LG.dicts.setUser([]);        // 清掉假词库，回到真实列表

/* ══ 5. 选词库：切词库 + 重开玩法，SRS 不动 ══ */
sec('5. 换词库不清 SRS');
LG.record('excited', true, 2);
LG.record('happy', true, 2);
const srsBefore = S('srs');
ok(!!srsBefore && Object.keys(JSON.parse(srsBefore)).length >= 2, '先答两题，lg_srs 有 2 条记录');

LG.dd.open(); draw();
const rowUnit1 = P.y + 34 + 1 * 44 + 22;         // 第 2 行 = Unit 1
ok(H.hitId(P.x + 20, rowUnit1) === '__dd_r1', '第 2 行是 Unit 1');
const ops5 = stats.ops;
tap(P.x + 20, rowUnit1);
ok(LG.dicts.curId() === 'u1', '选中 Unit 1（当前 ' + LG.dicts.curId() + '）');
ok(!LG.dd.isOpen(), '选完自动收起');
ok(stats.ops > ops5, '选完重开当前玩法（重新 mount + 重绘）');
ok(LG.dicts.count() < 147, '当前词库只剩 ' + LG.dicts.count() + ' 词');
ok(S('srs') === srsBefore, '★ SRS 记录一字未变（按词名存，换词库不清档）');
ok(!!LG.games[0], '玩法还在：' + LG.games[0].name);

LG.dicts.setId('all');
ok(LG.srs.get('excited') && LG.srs.get('excited').lv >= 1, '切回全册，excited 的进度还在');
ok(JSON.parse(S('dictId') || '""') === 'all', '选择写进 lg_dictId，下次启动能记住');

/* ══ 6. JSON 校验 ══ */
sec('6. JSON 校验');
const v = LG.dictfile.validate;
ok(/缺 words/.test(v({ words: 1 }).err || ''), '缺 words 数组 → ' + v({ words: 1 }).err);
const e1 = v([{ t: '呀' }]).err;
ok(/第 1 条.*name/.test(e1), '缺 name 报第 1 条 → ' + e1);
const e2 = v([{ name: 'a', trans: '甲' }, { name: 'b' }]).err;
ok(/第 2 条.*trans/.test(e2), '第 2 条缺 trans → ' + e2);
const e3 = v([{ n: 'a', t: '甲' }, { n: 'b', t: '乙' }, { n: '', t: '丙' }]).err;
ok(/第 3 条/.test(e3), '空字符串也算缺 → ' + e3);
ok(!!v('{不是json}').err, '坏 JSON → ' + String(v('{不是json}').err).slice(0, 34));
ok(!!v([]).err, '空数组 → ' + v([]).err);
const vok = v({ name: '我的词', words: [{ name: 'apple', trans: '苹果' }, { n: 'pear', t: '梨' }] });
ok(!vok.err && vok.words.length === 2 && vok.words[0].n === 'apple' && vok.words[1].t === '梨',
  'name/trans 与 n/t 两种写法都认');
ok(vok.name === '我的词', '顶层 name 被读出来');

/* ══ 7. 从聊天选文件导入 ══ */
sec('7. 文件导入');
const json = JSON.stringify({ name: 'Unit10 自编', words: [{ n: 'rocket', t: '火箭' }, { n: 'planet', t: '行星' }] });
H.pickFile({ name: 'unit10.json', content: json });
let got = null;
LG.dictfile.pickFile(r => { got = r; });
ok(got && got.dict, '选文件 → 导入成功（' + (got && got.dict && got.dict.name) + '）');
const userFiles = () => Object.keys(H.files).filter(p => p.indexOf('/user_dicts/') >= 0);
ok(userFiles().length === 1, '落在 USER_DATA_PATH/user_dicts/ 下：' + userFiles().join(','));
ok(!!H.dirs[H.DATA + '/user_dicts'], 'user_dicts 目录自动建好（首次导入）');
const idx = JSON.parse(S('userdicts') || '[]');
ok(idx.length === 1 && idx[0].count === 2, '索引 lg_userdicts 写入 1 条');
ok(LG.dicts.all().some(d => d.id === got.dict.id), '新词库出现在下拉列表里');

H.pickFile(null);                     // 用户取消
let cancel = null;
LG.dictfile.pickFile(r => { cancel = r; });
ok(cancel && cancel.cancel === true, '用户取消不算错误（{cancel:true}）');

H.pickFile({ name: 'bad.json', content: '{"words":[{"name":"x"}]}' });
let bad = null;
LG.dictfile.pickFile(r => { bad = r; });
ok(bad && /第 1 条.*trans/.test(bad.err), '坏文件被拦下：' + (bad && bad.err));
ok(userFiles().length === 1, '坏文件没写进 user_dicts/');

/* ══ 8. 粘贴文本 ══ */
sec('8. 粘贴文本解析');
const pt = LG.dictfile.parseText;
const r1 = pt('excited 兴奋的\nworried,担忧的\nTake it easy. 放轻松。\n\n# 注释行');
ok(r1.words && r1.words.length === 3, '3 行有效（空行和 # 注释被跳过）');
ok(r1.words[0].n === 'excited' && r1.words[0].t === '兴奋的', '空格分隔：excited / 兴奋的');
ok(r1.words[1].n === 'worried' && r1.words[1].t === '担忧的', '逗号分隔：worried / 担忧的');
ok(r1.words[2].n === 'Take it easy.' && r1.words[2].t === '放轻松。', '多词短语没被劈开：' + r1.words[2].n);
const r2 = pt('excited 兴奋的\n这一行没有英文\n还是没有英文');
ok(r2.bad && r2.bad.length === 2, '认不出的行被抓出来：第 ' + r2.bad.join('、') + ' 行');
ok(!!pt('').err && !!pt('   ').err, '空文本 → 报错不崩');
ok(!!pt('全部中文没有英文').err, '全中文行 → ' + pt('全部中文没有英文').err.slice(0, 20));

/* ══ 9. 粘贴导入走完界面流程 ══ */
sec('9. 粘贴导入（界面流程）');
draw();
tap(130, 63);
const impRow = P.y + 34 + LG.dicts.all().length * 44 + 22;
ok(H.hitId(P.x + 20, impRow) === '__dd_imp', '列表最后一行是「导入词库」');
tap(P.x + 20, impRow);
ok(!LG.dd.isOpen() && LG.imp.isOpen(), '点导入 → 下拉收起、导入面板打开');
ok(LG.imp.mode() === 'menu', '先进菜单页');

tap(195, 371);                       // 「② 粘贴文本」按钮（菜单 y+164..218）
ok(LG.imp.mode() === 'paste', '切到粘贴页');
LG.imp.setText('rocket 火箭\nplanet,行星\nstar 星星');
draw();

const before3 = LG.dicts.all().length;
tap(99, 477);                        // 「导入」按钮（BOX.y+BOX.h+82..+132）
ok(!LG.imp.isOpen(), '导入后面板关闭');
ok(LG.dicts.all().length === before3 + 1, '下拉多了一本词库（' + before3 + ' → ' + LG.dicts.all().length + '）');
const curNow = LG.dicts.get(LG.dicts.curId());
ok(!!curNow && curNow.user === true, '导入后自动切到新词库：' + (curNow && curNow.short));
ok(curNow && curNow.count === 3, '新词库 3 词');
ok(userFiles().length === 2, '新词库也落在 user_dicts/');

const ops2 = stats.ops;
H.sandbox.__LG_START();
draw();
ok(stats.ops > ops2, '用导入的词库能正常开局重绘');

LG.record('rocket', true, 2);
ok(!!LG.srs.get('rocket'), '导入词库的词也能写进 SRS（rocket）');

/* ══ 10. 删除自己导入的词库 ══ */
sec('10. 删除导入的词库');
H.modal(true);
const delId = curNow.id;
const cntBefore = LG.dicts.all().length;
LG.dd.open(); draw();
const rowsNow = LG.dicts.all();
const di = rowsNow.findIndex(d => d.id === delId);
ok(di >= 0, '能在列表里定位到要删的词库（第 ' + di + ' 行）');
tap(P.x + P.w - 26, P.y + 34 + di * 44 + 22);    // 点这一行的 ×
ok(H.modalLog.length === 1, '删除前弹了确认框：' + H.modalLog[0]);
ok(LG.dicts.all().length === cntBefore - 1, '词库已删（' + cntBefore + ' → ' + LG.dicts.all().length + '）');
ok(!!LG.srs.get('rocket'), '删词库不动 SRS（rocket 记录还在）');
ok(userFiles().length === 1, '文件也删了');

/* ══ 11. 排版：文字不许跑出画布 ══ */
sec('11. 排版');
const origText = LG.ui.text;
const outOfBounds = [];
LG.ui.text = function (s, x, y, size, color, align) {
  const w = LG.ui.measure(s, size);
  const left = (align === 'left') ? x : x - w / 2;
  if (left < -0.5 || left + w > LG.ui.W + 0.5) {
    outOfBounds.push(Math.round(left) + '..' + Math.round(left + w) + ' 「' + s + '」');
  }
  return origText.apply(LG.ui, arguments);
};
draw();
LG.dd.open(); draw();
LG.dicts.setUser([{ id: 'long', name: '一个特别特别长的私立词库名字', short: '一个特别特别长的私立词库名字', count: 88, user: true, words: [] }]);
draw();
const longName = LG.ui.fit('一个特别特别长的私立词库名字', 252 - 22 - 45 - 18, 15);
ok(LG.ui.measure(longName, 15) <= 252 - 22 - 45 - 18, '超长词库名被截断到 ' + Math.round(LG.ui.measure(longName, 15)) + 'px（上限 167）');
LG.dicts.setUser([]);
LG.dd.close(); draw();
LG.imp.open(); draw();
LG.imp.tap(195, 371);
LG.imp.setText('excited 兴奋的\nworried,担忧的');
draw();
LG.imp.close(); draw();
ok(outOfBounds.length === 0,
  '主界面 / 下拉 / 导入菜单 / 粘贴页，没有文字跑出画布' +
  (outOfBounds.length ? '：' + outOfBounds.slice(0, 3).join(' | ') : ''));
LG.ui.text = origText;

/* ══ 12. 收尾 ══ */
sec('12. 收尾');
ok(errors.length === 0, '全程零报错' + (errors.length ? '：' + errors.slice(0, 3).join(' | ') : ''));
ok(LG.dicts.all().filter(d => d.id === 'all')[0].count === 147, '内置词库没被改动');

console.log('\n绘制调用 ' + stats.ops + '，点击 ' + stats.touches + '，文件 ' + Object.keys(H.files).length);
if (fails.length) {
  console.log('FAIL ' + fails.length + ' 项');
  process.exit(1);
} else {
  console.log('PASS 下拉 + 导入全部通过');
  process.exit(0);
}
