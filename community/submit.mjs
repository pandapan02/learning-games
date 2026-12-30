#!/usr/bin/env node
/**
 * 学习游戏盒 · 社区投稿工具（零依赖，Node 18+）
 *
 * 作者用：
 *   node submit.mjs check [目录]    检查游戏是否合规
 *   node submit.mjs pack  [目录]    检查并打包成 dist/<slug>.zip
 *   node submit.mjs init  [目录]    生成 meta.json 模板（已有则不动）
 *
 * 维护者用：
 *   node submit.mjs publish <zip|目录>   收录到 community/games/<slug>/ 并更新 games.json
 *   node submit.mjs list                 看已收录的游戏
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const GAMES_DIR = path.join(HERE, 'games');
const INDEX_FILE = path.join(HERE, 'games.json');

const MAX_TOTAL = 60 * 1024 * 1024;   // 整个游戏 ≤ 60 MB
const MAX_FILE = 30 * 1024 * 1024;    // 单个文件 ≤ 30 MB
const BANNED_EXT = new Set(['.exe', '.msi', '.bat', '.cmd', '.ps1', '.psm1', '.dll', '.com', '.scr', '.pif', '.lnk', '.vbs', '.vbe', '.wsf', '.jar', '.apk', '.dmg', '.sh', '.app']);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', '.idea', '.vscode']);
const SKIP_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

const args = process.argv.slice(2);
const cmd = args[0] || 'help';

function die(msg, code = 1) {
  console.error(msg);
  process.exit(code);
}

function slugify(s) {
  const t = String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (t) return t.slice(0, 40);
  return 'game-' + Date.now().toString(36);
}

function readMeta(dir) {
  const f = path.join(dir, 'meta.json');
  if (!fs.existsSync(f)) return null;
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    return { __error: e.message };
  }
}

function walk(dir, base = dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const st = fs.lstatSync(abs);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) {
      if (SKIP_DIRS.has(name)) continue;
      walk(abs, base, out);
    } else {
      if (SKIP_FILES.has(name)) continue;
      out.push({ rel: path.relative(base, abs).replace(/\\/g, '/'), abs, size: st.size });
    }
  }
  return out;
}

function humanSize(n) {
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
  if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
  return n + ' B';
}

/** 检查一个游戏目录。返回 { errors, warns, meta, files } */
function checkDir(dir) {
  const errors = [];
  const warns = [];
  const files = walk(dir);
  const meta = readMeta(dir);

  if (!meta) errors.push('没有 meta.json（可运行 `node submit.mjs init` 生成模板，再填好）');
  else if (meta.__error) errors.push('meta.json 不是合法 JSON：' + meta.__error);

  const m = meta && !meta.__error ? meta : {};
  for (const k of ['title', 'author', 'desc']) {
    if (!m[k] || !String(m[k]).trim()) errors.push(`meta.json 缺少必填字段：${k}`);
  }

  const entry = String(m.entry || 'index.html');
  if (!fs.existsSync(path.join(dir, entry))) {
    errors.push(`入口文件不存在：${entry}（默认 index.html）`);
  }

  if (m.cover) {
    if (!fs.existsSync(path.join(dir, m.cover))) errors.push(`封面图不存在：${m.cover}`);
  } else {
    warns.push('没有配封面图 cover（列表会用占位图）');
  }

  if (m.slug && !/^[a-z0-9][a-z0-9-]{1,39}$/.test(String(m.slug))) {
    errors.push(`slug 只能用小写字母、数字、短横线，2~40 位：${m.slug}`);
  }

  let total = 0;
  for (const f of files) {
    total += f.size;
    const ext = path.extname(f.rel).toLowerCase();
    if (BANNED_EXT.has(ext)) errors.push(`不允许的文件类型：${f.rel}`);
    if (f.size > MAX_FILE) errors.push(`单个文件超过 30 MB：${f.rel}（${humanSize(f.size)}）`);
  }
  if (total > MAX_TOTAL) errors.push(`整个游戏超过 60 MB（当前 ${humanSize(total)}）`);

  // 外链 / 外部资源：只警告
  const htmlExts = new Set(['.html', '.htm', '.js', '.css']);
  const extUrls = new Set();
  for (const f of files) {
    if (!htmlExts.has(path.extname(f.rel).toLowerCase())) continue;
    if (f.size > 2 * 1024 * 1024) continue;
    let txt = '';
    try { txt = fs.readFileSync(f.abs, 'utf8'); } catch { continue; }
    const re = /https?:\/\/[^\s"'<>)[\]]+/g;
    let mm;
    while ((mm = re.exec(txt))) {
      const u = mm[0].replace(/[.,;]+$/, '');
      if (u) extUrls.add(u);
    }
  }
  if (extUrls.size) {
    warns.push(`引用了外部网址 ${extUrls.size} 个（离线会打不开，确认是必要的，别做跳转/广告）：`);
    [...extUrls].slice(0, 8).forEach(u => warns.push('    ' + (u.length > 90 ? u.slice(0, 90) + '…' : u)));
    if (extUrls.size > 8) warns.push(`    …还有 ${extUrls.size - 8} 个`);
  }

  return { errors, warns, meta: m, files, total, entry };
}

function printCheck(r) {
  console.log(`\n检查：${r.files.length} 个文件，共 ${humanSize(r.total)}，入口 ${r.entry}`);
  if (r.errors.length) {
    console.log('\n✗ 必须修：');
    r.errors.forEach(e => console.log('  ✗ ' + e));
  }
  if (r.warns.length) {
    console.log('\n! 提醒（能改就改）：');
    r.warns.forEach(w => console.log('  ! ' + w));
  }
  if (!r.errors.length && !r.warns.length) console.log('\n✓ 全部通过');
  console.log('');
}

function targetDir(arg) {
  const d = path.resolve(arg || process.cwd());
  if (!fs.existsSync(d)) die('目录不存在：' + d);
  if (!fs.statSync(d).isDirectory()) die('不是目录：' + d);
  return d;
}

function cmdInit() {
  const dir = targetDir(args[1]);
  const f = path.join(dir, 'meta.json');
  if (fs.existsSync(f)) { console.log('已有 meta.json，不动它：' + f); return; }
  const tpl = {
    slug: slugify(path.basename(dir)),
    title: path.basename(dir),
    author: '',
    desc: '',
    subject: '通用',
    grade: '',
    tags: [],
    entry: 'index.html',
    cover: '',
    source: ''
  };
  fs.writeFileSync(f, JSON.stringify(tpl, null, 2) + '\n');
  console.log('已生成 meta.json 模板，请填好：' + f);
}

function cmdCheck() {
  const dir = targetDir(args[1]);
  const r = checkDir(dir);
  printCheck(r);
  process.exit(r.errors.length ? 1 : 0);
}

function makeZip(srcDir, zipPath) {
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  if (process.platform === 'win32') {
    const ps = `$ErrorActionPreference='Stop'; Compress-Archive -Path '${srcDir.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`;
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
    if (r.status !== 0) die('打包失败（Compress-Archive 返回 ' + r.status + '）');
  } else {
    const r = spawnSync('zip', ['-r', '-q', zipPath, '.', '-x', 'dist/*', '-x', '.git/*', '-x', 'node_modules/*'], { cwd: srcDir, stdio: 'inherit' });
    if (r.status !== 0) die('打包失败（zip 返回 ' + r.status + '，请确认已安装 zip 命令）');
  }
}

function cmdPack() {
  const dir = targetDir(args[1]);
  const r = checkDir(dir);
  printCheck(r);
  if (r.errors.length) die('有 ✗ 项，先修好再打包。');

  const m = r.meta;
  const slug = m.slug ? String(m.slug) : slugify(m.title);
  const f = path.join(dir, 'meta.json');
  m.slug = slug;
  fs.writeFileSync(f, JSON.stringify(m, null, 2) + '\n');

  const zip = path.join(dir, 'dist', slug + '.zip');
  makeZip(dir, zip);
  const st = fs.statSync(zip);
  console.log('打包完成：' + zip);
  console.log('大小：' + humanSize(st.size));
  console.log('\n下一步：把 zip 传到网盘或你的仓库，然后提 Issue（选「投稿小游戏」模板）：');
  console.log('  https://github.com/pandapan02/learning-games/issues/new?template=game-submission.yml');
  console.log('标题：' + m.title + '   作者：' + m.author);
}

function copyGame(src, dest) {
  const filter = (s) => {
    const b = path.basename(s);
    if (b === 'dist' || b === '.git' || b === 'node_modules') return false;
    if (SKIP_FILES.has(b)) return false;
    return true;
  };
  fs.cpSync(src, dest, { recursive: true, filter });
}

function cmdPublish() {
  const t = args[1];
  if (!t) die('用法：node submit.mjs publish <zip文件或游戏目录>');
  const src = path.resolve(t);
  if (!fs.existsSync(src)) die('找不到：' + src);

  let root = src;
  let tmp = null;
  if (fs.statSync(src).isFile() && /\.zip$/i.test(src)) {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lgh-'));
    const ps = `$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath '${src.replace(/'/g, "''")}' -DestinationPath '${tmp.replace(/'/g, "''")}' -Force`;
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
    if (r.status !== 0) die('解压失败（' + r.status + '）');
    root = tmp;
    if (!fs.existsSync(path.join(root, 'meta.json'))) {
      const subs = fs.readdirSync(root).map(n => path.join(root, n)).filter(p => fs.statSync(p).isDirectory() && fs.existsSync(path.join(p, 'meta.json')));
      if (subs.length === 1) root = subs[0];
      else if (subs.length === 0) die('zip 里找不到 meta.json。');
    }
  } else if (!fs.statSync(src).isDirectory()) {
    die('不支持的文件类型：只接受文件夹或 .zip');
  }

  const r = checkDir(root);
  printCheck(r);
  if (r.errors.length) die('有 ✗ 项，不收。');

  const m = r.meta;
  const slug = m.slug ? String(m.slug) : slugify(m.title);
  const dest = path.join(GAMES_DIR, slug);
  // 安全：dest 必须在 GAMES_DIR 里
  if (!path.resolve(dest).startsWith(GAMES_DIR + path.sep)) die('非法 slug：' + slug);
  fs.mkdirSync(GAMES_DIR, { recursive: true });
  if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
  copyGame(root, dest);
  m.slug = slug;
  fs.writeFileSync(path.join(dest, 'meta.json'), JSON.stringify(m, null, 2) + '\n');
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });

  // 更新 games.json
  let idx = { updated: '', games: [] };
  if (fs.existsSync(INDEX_FILE)) {
    try { idx = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8')); } catch { /* keep default */ }
  }
  if (!Array.isArray(idx.games)) idx.games = [];
  idx.games = idx.games.filter(g => g && g.slug !== slug);
  idx.games.push({
    slug,
    title: m.title,
    author: m.author,
    desc: m.desc,
    subject: m.subject || '',
    grade: m.grade || '',
    tags: Array.isArray(m.tags) ? m.tags : [],
    cover: m.cover || '',
    entry: m.entry || 'index.html',
    path: 'community/games/' + slug + '/',
    source: m.source || ''
  });
  idx.updated = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(INDEX_FILE, JSON.stringify(idx, null, 2) + '\n');

  console.log('✓ 已收录：' + dest);
  console.log('页面：community/games/' + slug + '/' + (m.entry || 'index.html'));
  console.log('更新了：' + INDEX_FILE);
  console.log('接下来：git add community && git commit → 推送，GitHub Pages 会上线。');
}

function cmdList() {
  if (!fs.existsSync(INDEX_FILE)) die('没有 games.json');
  const idx = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
  console.log(`已收录 ${idx.games.length} 款（更新 ${idx.updated || '—'}）：`);
  for (const g of idx.games) console.log(`  - ${g.slug} | ${g.title} | ${g.author}`);
}

function help() {
  console.log(`学习游戏盒 · 社区投稿工具

作者用：
  node submit.mjs init  [目录]            生成 meta.json 模板
  node submit.mjs check [目录]            检查是否合规
  node submit.mjs pack  [目录]            检查并打包成 dist/<slug>.zip

维护者用：
  node submit.mjs publish <zip|目录>      收录进 community/games/ 并更新 games.json
  node submit.mjs list                    列出已收录游戏

投稿说明：community/README.md`);
}

switch (cmd) {
  case 'init': cmdInit(); break;
  case 'check': cmdCheck(); break;
  case 'pack': cmdPack(); break;
  case 'publish': cmdPublish(); break;
  case 'list': cmdList(); break;
  default: help();
}
