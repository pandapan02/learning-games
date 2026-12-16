// 本地预览服务（给 learning-games 用）
// 用法：node serve.js [端口]
// 为什么要起服务而不是直接双击 index.html：
//   词库、音频清单都走 fetch，file:// 下会被 CORS 拦掉。
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.argv[2] || 8788);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const srv = http.createServer((req, res) => {
  let rel = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
  if (rel === '/') rel = '/index.html';
  // 只允许读仓库内的文件
  const fp = path.normalize(path.join(ROOT, rel));
  if (!fp.startsWith(ROOT)) {
    res.writeHead(403); return res.end('forbidden');
  }
  fs.stat(fp, (err, st) => {
    /* 目录没有默认页的话 /demo/ 会 404 —— 之前就是这样把「玩法试验台」弄丢的。
       补一条：目录自动找 index.html。 */
    if (!err && st.isDirectory()) {
      const idx = path.join(fp, 'index.html');
      return fs.stat(idx, (e2, s2) => {
        if (e2 || !s2.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end('404 ' + rel);
        }
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': s2.size,
          'Cache-Control': 'no-cache'
        });
        fs.createReadStream(idx).pipe(res);
      });
    }
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 ' + rel);
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(fp).pipe(res);
  });
});

srv.listen(PORT, '127.0.0.1', () => {
  console.log('  学习游戏本地预览');
  console.log('  http://127.0.0.1:' + PORT + '/');
  console.log('  目录 ' + ROOT);
});
