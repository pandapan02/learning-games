/* ══════════ 玩法：攻城（红蓝两队答题对战）══════════
   参考公众号文章《一节课，全班轮流冲上台——把英语复习玩成一场红蓝攻城大战》
   （只借机制；原版是夸克网盘的单 HTML 文件，没有开源许可，代码与素材不抄）

   规则：
     · 红蓝两队轮流答题（看词选义 / 看义选词 / 缺一个字母，三种轮换）
     · 答对：派 1 个兵往对方城堡走（伤害 4 + 己方时代）
             建设点 +8 / +10 / +12（难度）
             己方有塔时，同时炮塔齐射：对方 − 塔数 × 炮塔等级
             连对达到阈值 → 自动雷击：对方 −15
     · 答错 / 超时：连对清零，换队
     · 建设点可以花在：升时代（五档）/ 建塔位 / 升炮塔
     · 一方城堡 HP 归零 → 结束；到时长 / 到题数 → 比 HP
     · 「轮换上场」：每队 N 人、每几题换一位（界面提示第几位，不验证谁在按）

   五时代：石火营地 → 木垒聚落 → 齿轮堡 → 光能要塞 → 星港基地
   教师控制面板在开局前选：时长 / 题限 / 抽题数 / 连对阈值 / 难度 / 轮换
*/
LG.register({
  id: 'siege',
  kind: 'game',
  name: '攻城',
  icon: '🏰',
  goal: '答对派兵，打空对方城堡的血',
  desc: '红蓝两队轮流答题：答对派兵、攒建设点升时代建塔，连对触发雷击。先把对方城堡打空就赢',
  subjects: ['en'],

  mount: function (root, ctx) {
    var RED = '#ff5c6c', BLUE = '#5bb8ff';
    var MAXHP = 100;
    var LIGHTNING = 15;
    var ERA_NAMES = ['石火营地', '木垒聚落', '齿轮堡', '光能要塞', '星港基地'];
    var ERA_UP = [20, 30, 40, 50];        /* 升到下一时代要的建设点 */
    var TOWER_COST = 15, TOWER_LV_COST = 20;

    var DUR = [['45 秒', 45], ['90 秒', 90], ['3 分钟', 180], ['5 分钟', 300], ['不限', 0]];
    var PERQ = [['8 秒', 8], ['15 秒', 15], ['30 秒', 30]];
    var PICK = [['12 题', 12], ['18 题', 18], ['不限', 0]];
    var STREAK = [['3 题', 3], ['5 题', 5], ['关', 0]];
    var LV = [['基础', 0], ['进阶', 1], ['挑战', 2]];
    var ROSTER = [['1 人', 1], ['2 人', 2], ['3 人', 3], ['4 人', 4], ['6 人', 6]];
    var ROT = [['1 题', 1], ['2 题', 2], ['3 题', 3], ['4 题', 4]];

    var settings = { dur: 90, perQ: 15, pick: 12, streak: 3, lv: 1, roster: 2, rot: 2 };

    var teams = [], turn = 0, over = false, started = false;
    var cur = null, qtype = 'choice', rightT = '', qIndex = 0;
    var answered = true;
    var soldiers = [], raf = 0, lastTs = 0;
    var secTimer = 0, qTimer = 0, qLeft = 0, timeLeft = 0, turnTimer = 0;

    root.innerHTML =
      '<div id="sgWrap" style="display:flex;flex-direction:column;height:100%;width:100%;gap:.6vmin;' +
        'align-items:center;padding:0 1vmin .6vmin;box-sizing:border-box">' +
        '<div id="sgHud" style="display:flex;gap:1.4vmin;width:100%;flex:0 0 auto"></div>' +
        '<div id="sgField" style="position:relative;width:100%;flex:0 0 auto;height:10vmin;min-height:56px;' +
          'border:2px solid #2a3644;border-radius:1.2vmin;background:#101820;overflow:hidden">' +
          '<div style="position:absolute;left:1.4vmin;top:50%;transform:translateY(-50%);font-size:4.6vmin">🏰</div>' +
          '<div style="position:absolute;right:1.4vmin;top:50%;transform:translateY(-50%);font-size:4.6vmin">🏰</div>' +
          '<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#33455a;' +
            'font-size:1.7vmin;letter-spacing:.3vmin">—— 行军路 ——</div>' +
        '</div>' +
        '<div id="sgQuiz" style="width:100%;text-align:center;flex:0 0 auto"></div>' +
        '<div id="sgBuild" style="display:flex;gap:.7vmin;justify-content:center;align-items:center;' +
          'flex-wrap:wrap;min-height:3.2vmin;flex:0 0 auto"></div>' +
        '<div id="sgTip" style="font-size:2.1vmin;color:#8794a7;min-height:2.6vmin;text-align:center;' +
          'flex:0 0 auto"></div>' +
      '</div>';

    var elWrap = root.querySelector('#sgWrap');
    var elHud = root.querySelector('#sgHud');
    var elField = root.querySelector('#sgField');
    var elQuiz = root.querySelector('#sgQuiz');
    var elBuild = root.querySelector('#sgBuild');
    var elTip = root.querySelector('#sgTip');

    function setTip(txt, col) {
      elTip.textContent = txt || '';
      elTip.style.color = col || '#8794a7';
    }

    /* ── 教师控制面板 ── */
    function row(label, key, arr) {
      var s = '<div style="display:flex;align-items:center;gap:.7vmin;flex-wrap:wrap;justify-content:center">' +
        '<span style="font-size:2.2vmin;color:#8794a7;min-width:11vmin;text-align:right">' + label + '</span>';
      arr.forEach(function (it) {
        var on = settings[key] === it[1];
        s += '<span data-set="' + key + '" data-val="' + it[1] + '" style="cursor:pointer;padding:.5vmin 1.3vmin;' +
          'border-radius:1vmin;font-size:2.1vmin;font-weight:800;border:2px solid ' +
          (on ? '#ffc857' : '#2a3644') + ';color:' + (on ? '#ffc857' : '#cfd8e3') + ';background:' +
          (on ? 'rgba(255,200,87,.12)' : 'transparent') + '">' + it[0] + '</span>';
      });
      return s + '</div>';
    }

    function showSetup() {
      var box = document.createElement('div');
      box.id = 'sgSetup';
      box.style.cssText = 'position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:1vmin;padding:3vmin;box-sizing:border-box;' +
        'background:rgba(8,11,17,.96);overflow:auto';
      box.innerHTML =
        '<div style="font-size:4.4vmin;font-weight:900">🏰 攻城 · 教师控制</div>' +
        '<div style="font-size:2.2vmin;color:#8794a7">红蓝两队轮流答题：答对派兵、攒建设点；连对触发雷击</div>' +
        row('对战时长', 'dur', DUR) +
        row('每题时限', 'perQ', PERQ) +
        row('每队抽题', 'pick', PICK) +
        row('连对雷击', 'streak', STREAK) +
        row('难度', 'lv', LV) +
        row('每队人数', 'roster', ROSTER) +
        row('几题换人', 'rot', ROT) +
        '<div id="sgGo" style="margin-top:1.2vmin;font-size:3.2vmin;font-weight:900;padding:1.1vmin 5vmin;' +
          'border-radius:1.4vmin;background:#3ddc97;color:#08140e;cursor:pointer">开始 PK</div>';
      box.addEventListener('click', function (e) {
        var el = e.target.closest ? e.target.closest('[data-set]') : null;
        if (el) {
          settings[el.dataset.set] = Number(el.dataset.val);
          box.remove();
          showSetup();
          return;
        }
        if (e.target.closest && e.target.closest('#sgGo')) {
          box.remove();
          startGame();
        }
      });
      root.appendChild(box);
    }

    /* ── 渲染 ── */
    function slotOf(i) {
      var t = teams[i];
      var n = Math.floor(t.qn / settings.rot) % settings.roster;
      return n + 1;
    }

    function oneSide(i) {
      var t = teams[i], col = i === 0 ? RED : BLUE;
      return '<div style="flex:1;display:flex;flex-direction:column;gap:.2vmin">' +
        '<div style="display:flex;justify-content:space-between;width:100%;font-size:2vmin;font-weight:800;color:' + col + '">' +
          '<span>' + t.name + ' · ' + ERA_NAMES[t.era] + '</span>' +
          '<span>建设点 ' + t.pts + (t.towers ? ' · 塔' + t.towers + '×' + t.towerLv : '') + '</span>' +
        '</div>' +
        '<div style="width:100%;height:1.7vmin;border-radius:1vmin;background:#1a2230;border:1px solid #2a3644;overflow:hidden">' +
          '<div style="height:100%;width:' + (t.hp / MAXHP * 100) + '%;background:' + col + ';transition:width .25s"></div>' +
        '</div>' +
        '<div style="font-size:1.7vmin;color:#8794a7">HP ' + t.hp + '/100' +
          (t.streak >= 2 ? ' · 连对 ' + t.streak : '') + '</div>' +
      '</div>';
    }

    function renderHud() {
      if (!elHud || !teams.length) return;
      var curTeam = teams[turn] || teams[0];
      elHud.innerHTML =
        oneSide(0) +
        '<div style="flex:0 0 auto;text-align:center;min-width:17vmin">' +
          '<div style="font-size:1.9vmin;color:#8794a7">' +
            (settings.dur ? '⏱ ' + timeLeft + ' 秒' : '不限时') + '</div>' +
          '<div style="font-size:2.4vmin;font-weight:900;color:' + curTeam.color + '">' +
            '轮到 ' + curTeam.name + ' · 第 ' + slotOf(turn) + ' 位</div>' +
          '<div style="font-size:1.7vmin;color:#8794a7">本题 <span id="sgQTime">' + qLeft + '</span> 秒</div>' +
        '</div>' +
        oneSide(1);
    }

    function buildBtn(kind, label, can) {
      return '<span' + (can ? ' data-b="' + kind + '"' : '') + ' style="padding:.35vmin 1vmin;' +
        'border-radius:.9vmin;font-size:1.8vmin;font-weight:800;border:1.5px solid ' +
        (can ? '#2a3644' : '#1c2531') + ';color:' + (can ? '#cfd8e3' : '#4b5768') + ';background:#111925;' +
        'cursor:' + (can ? 'pointer' : 'default') + '">' + label + '</span>';
    }

    function renderBuild() {
      if (!elBuild) return;
      if (over || !started) { elBuild.innerHTML = ''; return; }
      var t = teams[turn];
      var canEra = t.era < 4 && t.pts >= ERA_UP[t.era];
      var canTower = t.towers < t.era + 1 && t.pts >= TOWER_COST;
      var canLv = t.towerLv < 3 && t.pts >= TOWER_LV_COST;
      elBuild.innerHTML =
        '<span style="font-size:1.9vmin;color:#8794a7">' + t.name + ' 建设点 ' + t.pts + '：</span>' +
        buildBtn('era', '升时代 ' + (t.era < 4 ? ERA_UP[t.era] : '—'), canEra) +
        buildBtn('tower', '建塔位 ' + TOWER_COST, canTower) +
        buildBtn('lv', '升炮塔 ' + TOWER_LV_COST, canLv);
    }

    elBuild.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-b]') : null;
      if (!b) return;
      buy(b.getAttribute('data-b'));
    });

    function buy(kind) {
      if (over || !started) return;
      var t = teams[turn];
      if (kind === 'era') {
        if (t.era >= 4 || t.pts < ERA_UP[t.era]) return;
        t.pts -= ERA_UP[t.era];
        t.era++;
        setTip(t.name + ' 升到「' + ERA_NAMES[t.era] + '」', '#ffc857');
      } else if (kind === 'tower') {
        if (t.towers >= t.era + 1 || t.pts < TOWER_COST) return;
        t.pts -= TOWER_COST;
        t.towers++;
        setTip(t.name + ' 建了一座塔（共 ' + t.towers + ' 座）', '#ffc857');
      } else if (kind === 'lv') {
        if (t.towerLv >= 3 || t.pts < TOWER_LV_COST) return;
        t.pts -= TOWER_LV_COST;
        t.towerLv++;
        setTip(t.name + ' 炮塔升到 ' + t.towerLv + ' 级', '#ffc857');
      }
      renderHud();
      renderBuild();
    }

    /* ── 士兵 ── */
    function spawnSoldier(team) {
      var el = document.createElement('div');
      el.textContent = '兵';
      el.style.cssText = 'position:absolute;top:50%;transform:translate(-50%,-50%);font-size:2.1vmin;' +
        'font-weight:900;color:' + (team === 0 ? RED : BLUE) + ';pointer-events:none';
      el.style.left = (team === 0 ? 6 : 94) + '%';
      elField.appendChild(el);
      soldiers.push({ team: team, pos: team === 0 ? 6 : 94, el: el, dmg: 4 + teams[team].era });
    }

    function loop(ts) {
      if (over) return;
      if (!lastTs) lastTs = ts;
      var dt = Math.min(.05, (ts - lastTs) / 1000);
      lastTs = ts;
      for (var i = soldiers.length - 1; i >= 0; i--) {
        var s = soldiers[i];
        s.pos += (s.team === 0 ? 1 : -1) * 44 * dt;
        s.el.style.left = s.pos + '%';
        if ((s.team === 0 && s.pos >= 94) || (s.team === 1 && s.pos <= 6)) {
          if (s.el.parentNode) s.el.parentNode.removeChild(s.el);
          soldiers.splice(i, 1);
          hit(1 - s.team, s.dmg);
          if (over) return;
        }
      }
      raf = requestAnimationFrame(loop);
    }

    function hit(teamIndex, dmg) {
      if (over) return;
      var t = teams[teamIndex];
      t.hp = Math.max(0, t.hp - dmg);
      renderHud();
      if (t.hp <= 0) endGame(1 - teamIndex);
    }

    /* ── 出题 ── */
    function clearQTimer() {
      if (qTimer) { clearInterval(qTimer); qTimer = 0; }
    }

    function paintQTime() {
      var el = document.getElementById('sgQTime');
      if (el) el.textContent = qLeft;
    }

    function startQTimer() {
      clearQTimer();
      qLeft = settings.perQ;
      paintQTime();
      qTimer = setInterval(function () {
        if (over) return;
        qLeft--;
        paintQTime();
        if (qLeft <= 0) {
          clearQTimer();
          if (!answered) answer(false, true);
        }
      }, 1000);
    }

    function ask() {
      if (over) return;
      clearQTimer();
      var d = (ctx.dict || []).filter(function (w) { return w.trans && w.trans.length; });
      if (!d.length) { elQuiz.textContent = '没有词库'; return; }
      cur = d[Math.random() * d.length | 0];
      qtype = ['choice', 'reverse', 'cloze'][qIndex % 3];
      if (qtype === 'cloze' && cur.name.replace(/[^a-zA-Z]/g, '').length < 3) qtype = 'choice';
      qIndex++;
      answered = false;
      rightT = '';

      var promptHTML = '', opts = [], correct = '';
      if (qtype === 'choice') {
        correct = cur.trans[0];
        promptHTML = '<div style="font-size:3.6vmin;font-weight:900;color:#eef3f9;line-height:1.2;' +
          'min-height:4.6vmin;display:flex;align-items:center;justify-content:center">' + cur.name + '</div>';
        var others = d.filter(function (x) { return x.trans[0] !== correct; });
        opts = [correct];
        while (opts.length < 4 && others.length) {
          opts.push(others.splice(Math.random() * others.length | 0, 1)[0].trans[0]);
        }
      } else if (qtype === 'reverse') {
        correct = cur.name;
        promptHTML = '<div style="font-size:3.6vmin;font-weight:900;color:#eef3f9;line-height:1.2;' +
          'min-height:4.6vmin;display:flex;align-items:center;justify-content:center">' + cur.trans[0] + '</div>';
        var pool = d.filter(function (x) { return x.name !== correct; });
        opts = [correct];
        while (opts.length < 4 && pool.length) {
          opts.push(pool.splice(Math.random() * pool.length | 0, 1)[0].name);
        }
      } else {
        var word = cur.name.toLowerCase().replace(/[^a-z]/g, '');
        var idx = word.length > 5 ? Math.floor(word.length / 2) : 0;
        correct = word.charAt(idx);
        var shown = word.slice(0, idx) + '_' + word.slice(idx + 1);
        promptHTML = '<div style="font-size:2.4vmin;font-weight:800;color:#ffc857">' + cur.trans[0] + '</div>' +
          '<div style="font-size:4.6vmin;font-weight:900;color:#3ddc97;letter-spacing:.5vmin;' +
          'min-height:5.4vmin">' + shown + '</div>';
        var letters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(function (c) { return c !== correct; });
        opts = [correct];
        while (opts.length < 4 && letters.length) {
          opts.push(letters.splice(Math.random() * letters.length | 0, 1)[0]);
        }
      }
      while (opts.length < 4) opts.push('—');
      /* 洗牌（固定用 Math.random） */
      for (var i = opts.length - 1; i > 0; i--) {
        var j = Math.random() * (i + 1) | 0;
        var tt = opts[i]; opts[i] = opts[j]; opts[j] = tt;
      }
      rightT = correct;

      var cols = qtype === 'cloze' ? 'repeat(4,1fr)' : '1fr 1fr';
      elQuiz.innerHTML = promptHTML +
        '<div id="sgOpts" style="display:grid;grid-template-columns:' + cols + ';gap:.7vmin;' +
        'max-width:70vmin;margin:.4vmin auto 0"></div>';
      var box = elQuiz.querySelector('#sgOpts');
      opts.forEach(function (o) {
        var b = document.createElement('div');
        b.textContent = o;
        b.setAttribute('data-ok', o === correct ? '1' : '0');
        b.style.cssText = 'display:flex;align-items:center;justify-content:center;text-align:center;' +
          'border-radius:1.1vmin;font-size:2.3vmin;font-weight:800;padding:.85vmin;' +
          'background:#1a2230;border:2px solid #2a3644;color:#eef3f9;cursor:pointer;user-select:none';
        b.onclick = function () { answer(o === correct, false); };
        box.appendChild(b);
      });
      renderHud();
      renderBuild();
      startQTimer();
    }

    /* ── 答题 ── */
    function answer(ok, timeout) {
      if (over || answered) return;
      answered = true;
      clearQTimer();
      var t = teams[turn];
      t.qn++;
      var word = cur ? cur.name : '';
      var box = elQuiz.querySelector('#sgOpts');
      if (box) {
        Array.prototype.forEach.call(box.children, function (b) {
          b.style.pointerEvents = 'none';
          if (b.getAttribute('data-ok') === '1') {
            b.style.borderColor = '#3ddc97';
            b.style.background = 'rgba(61,220,151,.2)';
          }
        });
        if (!ok) {
          Array.prototype.forEach.call(box.children, function (b) {
            if (b.getAttribute('data-ok') === '0') b.style.opacity = '.5';
          });
        }
      }

      if (ok) {
        var gain = [8, 10, 12][settings.lv] || 10;
        t.pts += gain;
        t.streak++;
        try { ctx.onResult(word, true, 2); } catch (e) {}
        spawnSoldier(turn);
        if (t.towers > 0) hit(1 - turn, t.towers * t.towerLv);
        if (over) return;
        if (settings.streak > 0 && t.streak % settings.streak === 0) {
          hit(1 - turn, LIGHTNING);
          if (over) return;
          setTip('⚡ ' + t.name + ' 连对 ' + t.streak + ' 题 · 雷击！对方 -' + LIGHTNING, '#ffc857');
        } else {
          setTip(t.name + ' 答对：派出一兵，建设点 +' + gain, t.color);
        }
      } else {
        t.streak = 0;
        try { ctx.onResult(word, false, 0); } catch (e) {}
        setTip(t.name + (timeout ? ' 超时' : ' 答错') + ' · 换队', '#ff8fa0');
      }
      renderHud();
      renderBuild();

      if (settings.pick > 0 && teams[0].qn >= settings.pick && teams[1].qn >= settings.pick) {
        return endByHp();
      }
      turnTimer = setTimeout(function () {
        if (over) return;
        turn = 1 - turn;
        ask();
      }, ok ? 700 : 1100);
    }

    function endByHp() {
      if (over) return;
      over = true;
      cleanup();
      var r = teams[0].hp, b = teams[1].hp;
      var txt = r > b ? '红队赢' : (b > r ? '蓝队赢' : '平局');
      elQuiz.innerHTML =
        '<div style="font-size:4.4vmin;font-weight:900;color:#ffc857">' + txt + '</div>' +
        '<div style="font-size:2.4vmin;color:#cfd8e3;margin-top:.6vmin">红队 HP ' + r +
        ' · 蓝队 HP ' + b + '</div>';
      elBuild.innerHTML = '';
      setTip('到点，这一局结束');
      try { ctx.finish('攻城：' + txt + '（红 ' + r + ' : 蓝 ' + b + '）'); } catch (e) {}
    }

    function endGame(winner) {
      if (over) return;
      over = true;
      cleanup();
      elQuiz.innerHTML =
        '<div style="font-size:4.2vmin;font-weight:900;color:' + teams[winner].color + '">' +
        '🏆 ' + teams[winner].name + ' 攻下对方城堡！</div>' +
        '<div style="font-size:2.4vmin;color:#cfd8e3;margin-top:.6vmin">红队 HP ' + teams[0].hp +
        ' · 蓝队 HP ' + teams[1].hp + '</div>';
      elBuild.innerHTML = '';
      setTip('一方城堡被攻破，这一局结束');
      try { ctx.finish('攻城：' + teams[winner].name + ' 胜'); } catch (e) {}
    }

    function cleanup() {
      if (secTimer) { clearInterval(secTimer); secTimer = 0; }
      clearQTimer();
      if (turnTimer) { clearTimeout(turnTimer); turnTimer = 0; }
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    function startGame() {
      teams = [
        { name: '红队', color: RED, hp: MAXHP, pts: 0, era: 0, towers: 0, towerLv: 1, streak: 0, qn: 0 },
        { name: '蓝队', color: BLUE, hp: MAXHP, pts: 0, era: 0, towers: 0, towerLv: 1, streak: 0, qn: 0 }
      ];
      turn = 0; over = false; started = true; qIndex = 0; answered = true;
      soldiers = [];
      lastTs = 0;
      timeLeft = settings.dur;
      elField.querySelectorAll('div').forEach(function (d) { if (d.textContent === '兵') d.remove(); });
      renderHud();
      if (settings.dur > 0) {
        secTimer = setInterval(function () {
          if (over) return;
          timeLeft--;
          renderHud();
          if (timeLeft <= 0) endByHp();
        }, 1000);
      }
      raf = requestAnimationFrame(loop);
      ask();
    }

    /* 测试钩子 */
    window.__sg = {
      get state() {
        return {
          teams: teams.map(function (t) {
            return { name: t.name, hp: t.hp, pts: t.pts, era: t.era, towers: t.towers,
                     towerLv: t.towerLv, streak: t.streak, qn: t.qn };
          }),
          turn: turn, over: over, soldiers: soldiers.length, answered: answered,
          qtype: qtype, cur: cur ? cur.name : '', qLeft: qLeft, timeLeft: timeLeft,
          settings: settings
        };
      }
    };

    showSetup();

    return {
      destroy: function () {
        over = true;
        cleanup();
        try { delete window.__sg; } catch (e) {}
      }
    };
  }
});
