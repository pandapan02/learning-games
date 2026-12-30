/* ══════════ 玩法：看图记词（卡片式） ══════════
   流程参照「考研智学」的看图记单词：
     看图联想 → 先想词义 → 轻点揭晓 → 音标 + 释义 + 发音 → 自评
   和 picword 的区别：picword 是四选一；这个是主动回忆的卡片（没有选项）。
   图来自词库的 emoji 字段（没配图的词不参与）。
   布局按手机横屏（约 683×305 CSS px）也放得下按钮来定的。
*/
LG.register({
  id: 'piccard',
  name: '🃏 看图记词',
  goal: '看一张图先在心里想词义，揭晓后能马上对上（3 秒内）',
  desc: '看图 → 先想词义 → 轻点揭晓 → 音标、释义、发音 → 记住了 / 再看一次',
  subjects: ['en'],

  mount: function (root, ctx) {
    var pool = (ctx.dict || []).filter(function (w) { return w.emoji || w.pic; });

    root.innerHTML =
      '<div id="pcWrap" style="display:flex;flex-direction:column;height:100%;width:100%;' +
        'align-items:center;justify-content:space-between;gap:.6vmin;padding:.4vmin 2vmin;overflow:hidden">' +
        '<div id="pcTag" style="flex:0 0 auto;font-size:clamp(11px,2.2vmin,20px);font-weight:800;color:#ffc857"></div>' +
        '<div id="pcCard" style="flex:1 1 auto;min-height:0;width:100%;display:flex;flex-direction:column;' +
          'align-items:center;justify-content:center;gap:.4vmin;overflow:hidden">' +
          '<div id="pcPic" style="font-size:min(28vmin,30vh);line-height:1"></div>' +
          '<div id="pcWord" style="font-size:clamp(15px,4.2vmin,40px);font-weight:900;letter-spacing:.15vmin"></div>' +
          '<div id="pcPh" style="font-size:clamp(10px,2.2vmin,18px);color:#5bb8ff;min-height:2.4vmin"></div>' +
          '<div id="pcMean" style="font-size:clamp(12px,2.8vmin,26px);color:#eef3f9;text-align:center"></div>' +
        '</div>' +
        '<div id="pcActs" style="flex:0 0 auto;display:flex;gap:1vmin;flex-wrap:wrap;' +
          'justify-content:center;width:100%;padding-bottom:.6vmin"></div>' +
      '</div>';

    var picEl = root.querySelector('#pcPic');
    var wordEl = root.querySelector('#pcWord');
    var phEl = root.querySelector('#pcPh');
    var meanEl = root.querySelector('#pcMean');
    var actsEl = root.querySelector('#pcActs');
    var tagEl = root.querySelector('#pcTag');

    if (!pool.length) {
      picEl.textContent = '❓';
      wordEl.textContent = '';
      meanEl.textContent = '这个词库没有配图（emoji）——换个带图的词库试试';
      return { destroy: function () {} };
    }

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    var list = shuffle(pool.slice());
    var cfg = (typeof LG.roundSize === 'function') ? LG.roundSize() : 12;
    var n = (cfg && cfg > 0) ? Math.min(cfg, list.length) : list.length;
    list = list.slice(0, n);

    var idx = 0, remembered = 0;
    var cur = null, revealed = false, done = false;

    /* ── 跟读录音（零成本：只录 + 回放，不接云、不打分） ── */
    var rec = null, recChunks = [], recStream = null, recUrl = null, recTimer = null, recording = false, recGen = 0;

    function btn(label, style, fn) {
      var b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'font-size:clamp(12px,2.6vmin,26px);font-weight:900;' +
        'padding:clamp(6px,1.1vmin,14px) clamp(12px,2.6vmin,28px);border-radius:1.4vmin;' +
        'cursor:pointer;border:2px solid ' + (style.border || '#2a3442') + ';' +
        'background:' + (style.bg || '#161d27') + ';color:' + (style.color || '#eef3f9');
      b.onclick = fn;
      return b;
    }

    function setPic(w) {
      var base = (location.pathname.indexOf('/demo/') >= 0) ? '../' : '';
      if (w.pic) {
        picEl.innerHTML = '';
        var im = document.createElement('img');
        im.src = base + w.pic;
        im.alt = '';
        im.style.cssText = 'height:min(28vmin,30vh);width:auto;max-width:70vw;object-fit:contain;display:block';
        picEl.appendChild(im);
      } else {
        picEl.textContent = w.emoji || '';
      }
    }

    function speak() {
      try { if (LG.speech && cur) LG.speech.speak(cur.name); } catch (e) {}
    }

    function stopStream() {
      if (recStream) {
        try { recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        recStream = null;
      }
    }
    function cleanupRec() {
      recGen++;
      if (recTimer) { clearTimeout(recTimer); recTimer = null; }
      try { if (rec && rec.state && rec.state !== 'inactive') rec.stop(); } catch (e) {}
      rec = null; recording = false;
      stopStream();
    }
    function resetRec() {
      cleanupRec();
      if (recUrl) { try { URL.revokeObjectURL(recUrl); } catch (e) {} recUrl = null; }
      recChunks = [];
    }
    function toast(msg) { try { if (LG.toast) LG.toast(msg); } catch (e) {} }

    function startRec() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        toast('这个浏览器不支持录音');
        return;
      }
      resetRec();
      var myGen = recGen;
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        if (myGen !== recGen) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} return; }
        recStream = stream;
        rec = new MediaRecorder(stream);
        recChunks = [];
        rec.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
        rec.onstop = function () {
          stopStream();
          if (myGen !== recGen) return;
          recUrl = URL.createObjectURL(new Blob(recChunks, { type: (rec && rec.mimeType) || 'audio/webm' }));
          renderActs();
        };
        rec.start();
        recording = true;
        renderActs();
        recTimer = setTimeout(stopRec, 8000);
      }).catch(function () {
        recording = false;
        toast('麦克风没开（要允许麦克风权限）');
        renderActs();
      });
    }
    function stopRec() {
      if (recTimer) { clearTimeout(recTimer); recTimer = null; }
      recording = false;
      try { if (rec && rec.state && rec.state !== 'inactive') rec.stop(); } catch (e) {}
      renderActs();
    }
    function playRec() { if (recUrl) { try { new Audio(recUrl).play(); } catch (e) {} } }

    function renderActs() {
      actsEl.innerHTML = '';
      if (!revealed) {
        actsEl.appendChild(btn('轻点揭晓 👆', { bg: 'rgba(255,200,87,.12)', border: '#ffc857', color: '#ffc857' }, reveal));
        return;
      }
      actsEl.appendChild(btn('🔊 再听一遍', { bg: '#16222f', border: '#2c4a66', color: '#5bb8ff' }, speak));
      if (recording) {
        actsEl.appendChild(btn('⏺ 结束', { bg: 'rgba(255,92,108,.12)', border: '#ff5c6c', color: '#ff8fa0' }, stopRec));
      } else if (recUrl) {
        actsEl.appendChild(btn('▶ 听我读的', { bg: '#16222f', border: '#2c4a66', color: '#5bb8ff' }, playRec));
        actsEl.appendChild(btn('🎙 重录', { bg: '#161d27', border: '#2a3442', color: '#eef3f9' }, startRec));
      } else {
        actsEl.appendChild(btn('🎙 跟读', { bg: '#161d27', border: '#2a3442', color: '#eef3f9' }, startRec));
      }
      actsEl.appendChild(btn('✓ 记住了', { bg: 'rgba(61,220,151,.14)', border: '#3ddc97', color: '#3ddc97' }, function () { selfRate(true); }));
      actsEl.appendChild(btn('↻ 再看一次', { bg: 'rgba(255,92,108,.12)', border: '#ff5c6c', color: '#ff8fa0' }, function () { selfRate(false); }));
    }

    function showFace() { renderActs(); }

    function reveal() {
      if (revealed || done) return;
      revealed = true;
      meanEl.textContent = (cur.trans || []).join('；') || '（没有释义）';
      phEl.textContent = cur.usphone ? '/' + cur.usphone + '/' : '';
      renderActs();
      speak();
    }

    function next() {
      if (idx >= list.length) return finish();
      cur = list[idx++];
      revealed = false;
      resetRec();
      tagEl.textContent = '看图记词 · 第 ' + idx + ' / ' + list.length + ' 张';
      setPic(cur);
      wordEl.textContent = cur.name;
      phEl.textContent = '';
      meanEl.textContent = '';
      showFace();
    }

    function selfRate(ok) {
      if (done || !cur) return;
      ctx.onResult(cur.name, ok);
      if (ok) remembered++;
      next();
    }

    function finish() {
      done = true;
      resetRec();
      tagEl.textContent = '';
      picEl.textContent = remembered === list.length ? '🎉' : '💪';
      wordEl.textContent = '';
      phEl.textContent = '';
      meanEl.textContent = '这一局：记住 ' + remembered + ' / ' + list.length + ' 张';
      actsEl.innerHTML = '';
      actsEl.appendChild(btn('再来一局', { bg: '#161d27', border: '#2a3442', color: '#eef3f9' }, function () {
        done = false; idx = 0; remembered = 0;
        list = shuffle(pool.slice());
        list = (n > 0) ? list.slice(0, Math.min(n, list.length)) : list;
        next();
      }));
      ctx.finish('看图记词：记住 ' + remembered + '/' + list.length);
    }

    next();

    return {
      destroy: function () {
        try { LG.speech && LG.speech.cancel && LG.speech.cancel(); } catch (e) {}
        try { resetRec(); } catch (e) {}
        done = true;
      }
    };
  }
});
