/* 词库加载器：预览服务的根目录不一定是仓库根，../dict 可能 404 或返回
   一段文本页（如 "Preview file not found"），直接 r.json() 就炸 SyntaxError。
   这里按候选顺序尝试，谁解析出 JSON 就用谁。
   注意：demo/dict/g4-u1to9.json 是根目录 dict/ 的副本（预览兜底用），
   词库有改动两处要同步。 */
(function () {
  var CANDIDATES = ['../dict/g4-u1to9.json', './dict/g4-u1to9.json'];

  window.loadDict = function () {
    return CANDIDATES.reduce(function (p, url) {
      return p.catch(function () {
        return fetch(url).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
          return r.json();
        });
      });
    }, Promise.reject());
  };
})();
