(function () {
    'use strict';

    var styleId = 'slStyle';

    function ensureStyle() {
        if (document.getElementById(styleId)) return;
        var s = document.createElement('style');
        s.id = styleId;
        s.textContent = [
            '#slWrap{display:flex;flex-direction:column;height:100%;width:100%;font-family:system-ui,sans-serif;color:#fff;background:#1a1a2e}',
            '#slTop{padding:8px 12px;background:#16213e;display:flex;align-items:center;gap:8px;font-size:14px;flex-shrink:0;flex-wrap:wrap}',
            '#slExpWrap{width:100%;height:6px;background:#333;border-radius:3px;margin-top:2px}',
            '#slExpBar{height:100%;background:#e94560;border-radius:3px;transition:width .3s}',
            '#slField{flex:1;position:relative;overflow:hidden;background:#0f3460}',
            '.slEnemy{position:absolute;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;font-size:28px;user-select:none;transition:top .05s linear}',
            '.slEnemy.hit{filter:brightness(1.5) drop-shadow(0 0 4px red)}',
            '.slHpBar{width:30px;height:4px;background:#555;border-radius:2px;margin-top:2px;overflow:hidden}',
            '.slHpFill{height:100%;background:#e94560;transition:width .1s}',
            '#slTower{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);font-size:32px}',
            '#slQuiz{padding:10px 12px;background:#16213e;display:flex;flex-direction:column;align-items:center;gap:6px;flex-shrink:0}',
            '#slWord{font-size:22px;font-weight:bold;color:#e94560}',
            '#slOpts{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}',
            '.slOpt{padding:8px 14px;border:none;border-radius:6px;background:#0f3460;color:#fff;font-size:15px;cursor:pointer;transition:background .2s}',
            '.slOpt:hover{background:#e94560}',
            '.slOpt:disabled{opacity:.6;cursor:not-allowed}',
            '#slMsg{font-size:16px;min-height:22px;text-align:center}',
            '#slOverlay{position:absolute;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:10}',
            '.slCard{padding:16px 24px;border:2px solid #e94560;border-radius:10px;background:#1a1a2e;color:#fff;font-size:16px;cursor:pointer;text-align:center;margin:8px;transition:transform .15s,background .15s}',
            '.slCard:hover{transform:scale(1.05);background:#e94560}',
            '#slEndBox{text-align:center;font-size:20px;line-height:1.8}',
            '#slRestart{padding:10px 24px;border:none;border-radius:8px;background:#e94560;color:#fff;font-size:18px;cursor:pointer;margin-top:12px}'
        ].join('\n');
        document.head.appendChild(s);
    }

    function shuffle(arr) {
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    function pickWords(dict, count, exclude) {
        var pool = [];
        for (var i = 0; i < dict.length; i++) {
            if (exclude.indexOf(dict[i].name) === -1) pool.push(dict[i]);
        }
        if (pool.length < count && dict.length >= count) {
            pool = shuffle(dict).slice(0, count);
        } else if (pool.length < count) {
            var shuffled = shuffle(pool);
            while (shuffled.length < count && dict.length > 0) {
                var extra = shuffle(dict)[0];
                if (exclude.indexOf(extra.name) === -1) shuffled.push(extra);
            }
            pool = shuffled;
        }
        return shuffle(pool).slice(0, count);
    }

    function mount(root, ctx) {
        ensureStyle();

        var dict = ctx.dict || [];
        if (dict.length < 4) {
            root.innerHTML = '<div style="padding:20px;color:#fff">词库不足，无法启动。</div>';
            return { destroy: function () {} };
        }

        // --- State ---
        var hp, score, wave, level, exp, dmg, fireMs, expNeeded;
        var enemySpeedMul, globalSpeedMul;
        var rAFId = null;
        var lastTime = 0;
        var paused = false;
        var gameOver = false;
        var enemies = [];
        var spawnTimer = 0;
        var fireTimer = 0;
        var waveEnemyCount, waveSpawnInterval, waveSpeed;
        var quizLocked = false;
        var recentWords = [];
        var upgradePool = [
            { label: '伤害 +1', apply: function () { dmg += 1; } },
            { label: '开火间隔 ×0.75', apply: function () { fireMs = Math.max(100, Math.round(fireMs * 0.75)); } },
            { label: '生命 +1', apply: function () { hp += 1; } },
            { label: '升级经验 -1（最低1）', apply: function () { expNeeded = Math.max(1, expNeeded - 1); } },
            { label: '敌方速度 ×0.8（永久）', apply: function () { globalSpeedMul *= 0.8; } }
        ];

        // --- DOM ---
        root.innerHTML = '';
        var wrap = document.createElement('div');
        wrap.id = 'slWrap';

        var top = document.createElement('div');
        top.id = 'slTop';
        var infoSpan = document.createElement('span');
        var expWrap = document.createElement('div');
        expWrap.id = 'slExpWrap';
        var expBar = document.createElement('div');
        expBar.id = 'slExpBar';
        expWrap.appendChild(expBar);

        top.appendChild(infoSpan);
        top.appendChild(expWrap);

        var field = document.createElement('div');
        field.id = 'slField';
        var tower = document.createElement('div');
        tower.id = 'slTower';
        tower.textContent = '🏰';
        field.appendChild(tower);

        var quiz = document.createElement('div');
        quiz.id = 'slQuiz';
        var wordEl = document.createElement('div');
        wordEl.id = 'slWord';
        var optsEl = document.createElement('div');
        optsEl.id = 'slOpts';
        var msgEl = document.createElement('div');
        msgEl.id = 'slMsg';

        quiz.appendChild(wordEl);
        quiz.appendChild(optsEl);
        quiz.appendChild(msgEl);

        wrap.appendChild(top);
        wrap.appendChild(field);
        wrap.appendChild(quiz);
        root.appendChild(wrap);

        function updateTop() {
            infoSpan.textContent = '第 ' + wave + ' 波 ｜ 得分 ' + score + ' ｜ ' + '❤'.repeat(Math.max(0, hp)) + ' ｜ Lv.' + level;
            expBar.style.width = (expNeeded > 0 ? Math.min(100, (exp / expNeeded) * 100) : 0) + '%';
        }

        // --- Quiz ---
        function nextQuiz() {
            quizLocked = false;
            msgEl.textContent = '';
            optsEl.innerHTML = '';
            var w = pickWords(dict, 1, recentWords)[0];
            if (!w) return;
            recentWords.push(w.name);
            if (recentWords.length > 3) recentWords.shift();

            wordEl.textContent = w.name;

            var correct = (w.trans && w.trans[0]) || w.name;
            var others = pickWords(dict, 3, [w.name]).map(function (o) { return (o.trans && o.trans[0]) || o.name; });
            // deduplicate
            var seen = {};
            seen[correct] = true;
            var filtered = [];
            for (var i = 0; i < others.length && filtered.length < 3; i++) {
                if (!seen[others[i]]) { seen[others[i]] = true; filtered.push(others[i]); }
            }
            while (filtered.length < 3) {
                var r = dict[Math.floor(Math.random() * dict.length)];
                var rText = (r.trans && r.trans[0]) || r.name;
                if (!seen[rText]) { seen[rText] = true; filtered.push(rText); }
            }

            var options = shuffle([correct].concat(filtered));
            var btns = [];
            for (var j = 0; j < options.length; j++) {
                var btn = document.createElement('button');
                btn.className = 'slOpt';
                btn.textContent = options[j];
                btn.dataset.correct = (options[j] === correct) ? '1' : '0';
                btn.addEventListener('click', handleAnswer);
                optsEl.appendChild(btn);
                btns.push(btn);
            }

            function handleAnswer(e) {
                if (quizLocked || paused || gameOver) return;
                quizLocked = true;
                var isCorrect = e.target.dataset.correct === '1';
                ctx.onResult(w.name, isCorrect);

                for (var k = 0; k < btns.length; k++) btns[k].disabled = true;

                if (isCorrect) {
                    msgEl.textContent = '✓';
                    msgEl.style.color = '#4caf50';
                    exp += 1;
                    updateTop();
                    checkLevelUp();
                    setTimeout(function () { if (!gameOver) nextQuiz(); }, 400);
                } else {
                    msgEl.textContent = '✗ 正确答案：' + correct;
                    msgEl.style.color = '#ff6b6b';
                    setTimeout(function () { if (!gameOver) nextQuiz(); }, 800);
                }
            }
        }

        // --- Level Up ---
        function checkLevelUp() {
            if (exp >= expNeeded && !paused && !gameOver) {
                paused = true;
                level += 1;
                updateTop();
                showUpgradeCards();
            }
        }

        function showUpgradeCards() {
            var overlay = document.createElement('div');
            overlay.id = 'slOverlay';
            overlay.style.position = 'absolute';
            overlay.style.top = '0';
            overlay.style.left = '0';
            overlay.style.right = '0';
            overlay.style.bottom = '0';

            var title = document.createElement('div');
            title.textContent = '⬆ 升级！选一个词条';
            title.style.fontSize = '20px';
            title.style.fontWeight = 'bold';
            title.style.marginBottom = '12px';
            overlay.appendChild(title);

            var pool = shuffle(upgradePool).slice(0, 3);
            for (var i = 0; i < pool.length; i++) {
                var card = document.createElement('div');
                card.className = 'slCard';
                card.textContent = pool[i].label;
                (function (chosen) {
                    card.addEventListener('click', function () {
                        chosen.apply();
                        paused = false;
                        overlay.remove();
                        updateTop();
                        nextQuiz();
                    });
                })(pool[i]);
                overlay.appendChild(card);
            }

            field.appendChild(overlay);
        }

        // --- Enemies ---
        function spawnEnemy() {
            var el = document.createElement('div');
            el.className = 'slEnemy';
            el.innerHTML = '<span>👾</span><div class="slHpBar"><div class="slHpFill" style="width:100%"></div></div>';
            el.style.top = '-30px';
            field.appendChild(el);

            var maxHp = 3 + (wave - 1) * 2;
            enemies.push({ el: el, hp: maxHp, maxHp: maxHp, y: -30 });
        }

        function removeEnemy(e) {
            if (e.el && e.el.parentNode) e.el.parentNode.removeChild(e.el);
            var idx = enemies.indexOf(e);
            if (idx !== -1) enemies.splice(idx, 1);
        }

        // --- Main Loop ---
        function loop(ts) {
            if (paused || gameOver) { rAFId = requestAnimationFrame(loop); return; }

            var dt = ts - lastTime;
            lastTime = ts;
            if (dt > 200) dt = 200; // cap large gaps

            // Spawn enemies
            spawnTimer += dt;
            if (spawnTimer >= waveSpawnInterval && spawnedCount < waveEnemyCount) {
                spawnEnemy();
                spawnedCount++;
                spawnTimer = 0;
            }

            // Move enemies
            var towerLine = field.clientHeight - 40;
            for (var i = enemies.length - 1; i >= 0; i--) {
                var e = enemies[i];
                e.y += waveSpeed * globalSpeedMul * (dt / 1000);
                e.el.style.top = e.y + 'px';

                if (e.y >= towerLine) {
                    hp -= 1;
                    updateTop();
                    removeEnemy(e);
                    if (hp <= 0) { endGame(); return; }
                }
            }

            // Fire at lowest enemy
            fireTimer += dt;
            if (fireTimer >= fireMs) {
                fireTimer = 0;
                var target = null;
                var maxY = -Infinity;
                for (var j = 0; j < enemies.length; j++) {
                    if (enemies[j].y > maxY) { maxY = enemies[j].y; target = enemies[j]; }
                }
                if (target) {
                    target.hp -= dmg;
                    target.el.classList.add('hit');
                    var fill = target.el.querySelector('.slHpFill');
                    if (fill) fill.style.width = Math.max(0, (target.hp / target.maxHp) * 100) + '%';
                    setTimeout(function () {
                        if (target && target.el) target.el.classList.remove('hit');
                    }, 120);

                    if (target.hp <= 0) {
                        score += 10;
                        updateTop();
                        removeEnemy(target);
                    }
                }
            }

            // Check wave complete: all enemies spawned AND field is clear
            if (spawnedCount >= waveEnemyCount && enemies.length === 0) {
                nextWave();
            }

            rAFId = requestAnimationFrame(loop);
        }

        function nextWave() {
            wave += 1;
            waveEnemyCount = Math.min(12, wave + 5); // wave 1→6, wave 2→7, ... wave 7+→12
            waveSpeed *= 1.15;
            waveSpawnInterval *= 0.9;
            spawnTimer = 0;
            spawnedCount = 0;
            updateTop();
        }

        function endGame() {
            gameOver = true;
            if (rAFId) { cancelAnimationFrame(rAFId); rAFId = null; }

            var overlay = document.createElement('div');
            overlay.id = 'slOverlay';
            overlay.style.position = 'absolute';
            overlay.style.top = '0';
            overlay.style.left = '0';
            overlay.style.right = '0';
            overlay.style.bottom = '0';

            var box = document.createElement('div');
            box.id = 'slEndBox';
            box.innerHTML = '撑到第 ' + wave + ' 波，得分 ' + score + '<br><br>';
            var btn = document.createElement('button');
            btn.id = 'slRestart';
            btn.textContent = '再来一次';
            btn.addEventListener('click', function () {
                overlay.remove();
                init();
            });
            box.appendChild(btn);
            overlay.appendChild(box);
            field.appendChild(overlay);

            ctx.finish('撑到第' + wave + '波，得分' + score);
        }

        var spawnedCount = 0;

        // --- Init ---
        function init() {
            hp = 3;
            score = 0;
            wave = 1;
            level = 1;
            exp = 0;
            dmg = 1;
            fireMs = 900;
            expNeeded = 3;
            enemySpeedMul = 1;
            globalSpeedMul = 1;
            gameOver = false;
            paused = false;
            enemies = [];
            spawnTimer = 0;
            fireTimer = 0;
            recentWords = [];

            waveEnemyCount = 6;
            waveSpawnInterval = 1600;
            waveSpeed = 18;
            spawnedCount = 0;

            updateTop();
            nextQuiz();

            lastTime = performance.now();
            rAFId = requestAnimationFrame(loop);
        }

        init();

        return {
            destroy: function () {
                if (rAFId) { cancelAnimationFrame(rAFId); rAFId = null; }
                gameOver = true;
                paused = false;
                enemies.length = 0;
                var s = document.getElementById(styleId);
                if (s && s.parentNode) s.parentNode.removeChild(s);
            }
        };
    }

    // Register
    if (typeof LG !== 'undefined' && LG.register) {
        LG.register({
            id: 'slash',
            kind: 'game',
            name: '单词割草',
            icon: '⚡',
            goal: '答对单词攒经验，升级三选一；撑过一波又一波，活得越久分越高',
            desc: '答对给经验，升级抽三选一词条，炮台自动打怪',
            subjects: ['en'],
            mount: mount
        });
    }
})();
