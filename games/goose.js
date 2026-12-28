(function () {
    var currentInstance = null;

    function shuffle(arr) {
        var i, j, tmp;
        for (i = arr.length - 1; i > 0; i--) {
            j = Math.floor(Math.random() * (i + 1));
            tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }

    function pickWords(ctx, count) {
        var pool = [];
        var seenNames = {};
        var dict = ctx.dict || [];
        for (var i = 0; i < dict.length; i++) {
            var w = dict[i];
            if (!w.name || w.name.trim() === '') continue;
            if (!w.trans || !Array.isArray(w.trans) || w.trans.length === 0) continue;
            if (seenNames[w.name]) continue;
            seenNames[w.name] = true;
            pool.push(w);
        }
        if (pool.length < count) {
            count = Math.max(4, Math.min(pool.length, count));
        }
        shuffle(pool);
        return pool.slice(0, count);
    }

    function buildCards(words) {
        var cards = [];
        words.forEach(function (w) {
            cards.push({ word: w.name, label: w.name, type: 'en' });
            cards.push({ word: w.name, label: w.trans[0], type: 'zh' });
        });
        return shuffle(cards);
    }

    function randInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function randFloat(min, max) {
        return min + Math.random() * (max - min);
    }

    function injectStyle(id, css) {
        var style = document.createElement('style');
        style.id = id;
        style.textContent = css;
        document.head.appendChild(style);
        return style;
    }

    function removeStyle(id) {
        var el = document.getElementById(id);
        if (el && el.parentNode) {
            el.parentNode.removeChild(el);
        }
    }

    function createGame(root, ctx) {
        var state = {
            score: 0,
            timeLeft: 60,
            pairsCleared: 0,
            slotCards: [],
            fieldCards: [],
            shuffleUsed: false,
            timerId: null,
            destroyed: false
        };

        var words = pickWords(ctx, 10);
        var allCards = buildCards(words);
        state.fieldCards = allCards.slice();
        state.slotCards = [];

        /* ---- DOM refs ---- */
        var topBar = document.createElement('div');
        topBar.className = 'goose-top';

        var scoreEl = document.createElement('span');
        scoreEl.textContent = '得分 0';
        topBar.appendChild(scoreEl);

        var sep1 = document.createElement('span');
        sep1.className = 'goose-sep';
        sep1.textContent = '｜';
        topBar.appendChild(sep1);

        var timeEl = document.createElement('span');
        timeEl.className = 'goose-time';
        timeEl.textContent = '⏱ 60';
        topBar.appendChild(timeEl);

        var sep2 = document.createElement('span');
        sep2.className = 'goose-sep';
        sep2.textContent = '｜';
        topBar.appendChild(sep2);

        var pairsEl = document.createElement('span');
        pairsEl.textContent = '已清 0 对';
        topBar.appendChild(pairsEl);

        var battlefield = document.createElement('div');
        battlefield.className = 'goose-battlefield';

        var potBg = document.createElement('div');
        potBg.className = 'goose-pot-bg';
        battlefield.appendChild(potBg);

        var cardLayer = document.createElement('div');
        cardLayer.className = 'goose-card-layer';
        battlefield.appendChild(cardLayer);

        var bottomBar = document.createElement('div');
        bottomBar.className = 'goose-bottom';

        var slotArea = document.createElement('div');
        slotArea.className = 'goose-slot-area';

        var slotLabel = document.createElement('div');
        slotLabel.className = 'goose-slot-label';
        slotLabel.textContent = '槽位（7格）';
        slotArea.appendChild(slotLabel);

        var slotGrid = document.createElement('div');
        slotGrid.className = 'goose-slot-grid';
        slotArea.appendChild(slotGrid);

        var shuffleBtn = document.createElement('button');
        shuffleBtn.className = 'goose-shuffle-btn';
        shuffleBtn.textContent = '颠锅重排 1/1';
        shuffleBtn.addEventListener('click', function () {
            doShuffle();
        });

        bottomBar.appendChild(slotArea);
        bottomBar.appendChild(shuffleBtn);

        var overlay = document.createElement('div');
        overlay.className = 'goose-overlay';
        overlay.style.display = 'none';

        root.className = 'goose-root';
        root.appendChild(topBar);
        root.appendChild(battlefield);
        root.appendChild(bottomBar);
        root.appendChild(overlay);

        /* ---- Style injection ---- */
        var styleId = 'gooseStyle';
        var cssText = [
            '.goose-root {',
            '  display: flex;',
            '  flex-direction: column;',
            '  width: 100%;',
            '  height: 100vh;',
            '  font-family: "Segoe UI", Arial, sans-serif;',
            '  background: #f5f0e8;',
            '  user-select: none;',
            '}',
            '.goose-top {',
            '  display: flex;',
            '  align-items: center;',
            '  justify-content: center;',
            '  gap: 6px;',
            '  padding: 10px 16px;',
            '  background: linear-gradient(135deg, #ff6b35, #ff8c42);',
            '  color: #fff;',
            '  font-size: 16px;',
            '  font-weight: bold;',
            '  box-shadow: 0 2px 8px rgba(0,0,0,0.2);',
            '}',
            '.goose-sep { opacity: 0.5; }',
            '.goose-time { font-size: 18px; letter-spacing: 1px; }',
            '.goose-battlefield {',
            '  flex: 1;',
            '  position: relative;',
            '  overflow: hidden;',
            '  background: #e8ddd0;',
            '}',
            '.goose-pot-bg {',
            '  position: absolute;',
            '  top: 5%; left: 5%; right: 5%; bottom: 5%;',
            '  border-radius: 40px;',
            '  background: radial-gradient(ellipse at center, #d4a76a 0%, #b8956a 60%, #a07850 100%);',
            '  box-shadow: inset 0 4px 20px rgba(0,0,0,0.3), 0 4px 12px rgba(0,0,0,0.15);',
            '}',
            '.goose-card-layer {',
            '  position: absolute;',
            '  top: 0; left: 0; right: 0; bottom: 0;',
            '}',
            '.goose-card {',
            '  position: absolute;',
            '  width: 120px;',
            '  height: 70px;',
            '  border-radius: 10px;',
            '  display: flex;',
            '  align-items: center;',
            '  justify-content: center;',
            '  cursor: pointer;',
            '  transition: transform 0.15s ease, box-shadow 0.15s ease;',
            '  font-weight: bold;',
            '  text-align: center;',
            '  line-height: 1.2;',
            '  padding: 4px 6px;',
            '  word-break: break-all;',
            '}',
            '.goose-card:hover {',
            '  transform: scale(1.08) !important;',
            '  box-shadow: 0 6px 20px rgba(0,0,0,0.35) !important;',
            '}',
            '.goose-card:active {',
            '  transform: scale(0.95) !important;',
            '}',
            '.goose-card-en {',
            '  background: linear-gradient(145deg, #fff8dc, #ffeaa7);',
            '  border: 2px solid #d4a017;',
            '  color: #5a3e00;',
            '  box-shadow: 0 3px 10px rgba(0,0,0,0.2);',
            '}',
            '.goose-card-zh {',
            '  background: linear-gradient(145deg, #e8f5e9, #c8e6c9);',
            '  border: 2px solid #388e3c;',
            '  color: #1b5e20;',
            '  box-shadow: 0 3px 10px rgba(0,0,0,0.2);',
            '}',
            '.goose-bottom {',
            '  display: flex;',
            '  align-items: center;',
            '  justify-content: center;',
            '  gap: 20px;',
            '  padding: 12px 16px;',
            '  background: #fff;',
            '  border-top: 3px solid #ddd;',
            '  box-shadow: 0 -2px 8px rgba(0,0,0,0.1);',
            '}',
            '.goose-slot-area {',
            '  display: flex;',
            '  flex-direction: column;',
            '  align-items: center;',
            '}',
            '.goose-slot-label {',
            '  font-size: 13px;',
            '  color: #888;',
            '  margin-bottom: 6px;',
            '}',
            '.goose-slot-grid {',
            '  display: flex;',
            '  gap: 4px;',
            '}',
            '.goose-slot-cell {',
            '  width: 56px;',
            '  height: 38px;',
            '  border-radius: 6px;',
            '  border: 2px dashed #ccc;',
            '  display: flex;',
            '  align-items: center;',
            '  justify-content: center;',
            '  font-size: 12px;',
            '  background: #fafafa;',
            '  transition: all 0.2s ease;',
            '}',
            '.goose-slot-cell.filled {',
            '  border-style: solid;',
            '  border-color: #999;',
            '  background: #f0f0f0;',
            '}',
            '.goose-slot-cell.matched-en {',
            '  border-color: #d4a017;',
            '  background: #fff8dc;',
            '}',
            '.goose-slot-cell.matched-zh {',
            '  border-color: #388e3c;',
            '  background: #e8f5e9;',
            '}',
            '.goose-shuffle-btn {',
            '  padding: 10px 20px;',
            '  border-radius: 24px;',
            '  border: none;',
            '  background: linear-gradient(135deg, #6c5ce7, #a855f7);',
            '  color: #fff;',
            '  font-size: 15px;',
            '  font-weight: bold;',
            '  cursor: pointer;',
            '  transition: transform 0.15s, box-shadow 0.15s;',
            '  box-shadow: 0 3px 12px rgba(108,92,231,0.4);',
            '}',
            '.goose-shuffle-btn:hover {',
            '  transform: scale(1.05);',
            '  box-shadow: 0 5px 18px rgba(108,92,231,0.5);',
            '}',
            '.goose-shuffle-btn:disabled {',
            '  background: #bbb;',
            '  cursor: not-allowed;',
            '  box-shadow: none;',
            '}',
            '.goose-overlay {',
            '  position: absolute;',
            '  top: 0; left: 0; right: 0; bottom: 0;',
            '  display: flex;',
            '  flex-direction: column;',
            '  align-items: center;',
            '  justify-content: center;',
            '  background: rgba(0,0,0,0.65);',
            '  z-index: 9999;',
            '}',
            '.goose-overlay-box {',
            '  background: #fff;',
            '  border-radius: 16px;',
            '  padding: 30px 40px;',
            '  text-align: center;',
            '  box-shadow: 0 8px 32px rgba(0,0,0,0.3);',
            '}',
            '.goose-overlay-title {',
            '  font-size: 22px;',
            '  font-weight: bold;',
            '  margin-bottom: 12px;',
            '}',
            '.goose-overlay-info {',
            '  font-size: 18px;',
            '  color: #555;',
            '  margin-bottom: 20px;',
            '}',
            '.goose-replay-btn {',
            '  padding: 12px 30px;',
            '  border-radius: 24px;',
            '  border: none;',
            '  background: linear-gradient(135deg, #ff6b35, #ff8c42);',
            '  color: #fff;',
            '  font-size: 16px;',
            '  font-weight: bold;',
            '  cursor: pointer;',
            '  transition: transform 0.15s;',
            '}',
            '.goose-replay-btn:hover {',
            '  transform: scale(1.08);',
            '}'
        ].join('\n');

        var styleEl = injectStyle(styleId, cssText);

        /* ---- Render field cards ---- */
        function renderFieldCards() {
            cardLayer.innerHTML = '';
            state.fieldCards.forEach(function (card) {
                var el = document.createElement('div');
                el.className = 'goose-card goose-card-' + card.type;
                el.textContent = card.label;

                var xPct = randFloat(3, 85);
                var yPct = randFloat(5, 75);
                var rot = randInt(-12, 12);
                var zIdx = randInt(1, 50);

                el.style.left = xPct + '%';
                el.style.top = yPct + '%';
                el.style.transform = 'rotate(' + rot + 'deg)';
                el.style.zIndex = String(zIdx);

                el.addEventListener('click', function () {
                    if (state.destroyed) return;
                    pickCard(card);
                });

                cardLayer.appendChild(el);
            });
        }

        /* ---- Render slot grid ---- */
        function renderSlotGrid() {
            slotGrid.innerHTML = '';
            for (var i = 0; i < 7; i++) {
                var cell = document.createElement('div');
                cell.className = 'goose-slot-cell';
                if (i < state.slotCards.length) {
                    var sc = state.slotCards[i];
                    cell.classList.add('filled');
                    cell.textContent = sc.label;
                    cell.style.fontSize = '11px';
                    if (sc.type === 'en') {
                        cell.classList.add('matched-en');
                    } else {
                        cell.classList.add('matched-zh');
                    }
                }
                slotGrid.appendChild(cell);
            }
        }

        /* ---- Pick a card from field to slot ---- */
        function pickCard(card) {
            var idx = state.fieldCards.indexOf(card);
            if (idx === -1) return;

            state.fieldCards.splice(idx, 1);
            state.slotCards.push(card);

            renderFieldCards();
            renderSlotGrid();

            /* Check for match */
            checkMatch();

            /* Check slot full */
            if (!state.destroyed && state.slotCards.length >= 7) {
                var hasMatch = findMatchInSlot();
                if (!hasMatch) {
                    endGame('槽满了，没凑成一对');
                    return;
                }
            }

            /* Check all cleared */
            if (state.fieldCards.length === 0 && state.slotCards.length === 0) {
                endGame('全部清完！太棒了！', true);
            }
        }

        function findMatchInSlot() {
            var wordMap = {};
            state.slotCards.forEach(function (c, i) {
                if (!wordMap[c.word]) wordMap[c.word] = [];
                wordMap[c.word].push(i);
            });
            for (var key in wordMap) {
                if (wordMap[key].length >= 2) return true;
            }
            return false;
        }

        function checkMatch() {
            var wordMap = {};
            state.slotCards.forEach(function (c, i) {
                if (!wordMap[c.word]) wordMap[c.word] = [];
                wordMap[c.word].push(i);
            });

            for (var key in wordMap) {
                if (wordMap[key].length >= 2) {
                    var indices = wordMap[key];
                    /* Remove the pair */
                    state.slotCards.splice(indices[1], 1);
                    state.slotCards.splice(indices[0], 1);

                    state.score += 10;
                    state.pairsCleared++;

                    scoreEl.textContent = '得分 ' + state.score;
                    pairsEl.textContent = '已清 ' + state.pairsCleared + ' 对';

                    ctx.onResult(key, true);
                    renderSlotGrid();
                    break;
                }
            }
        }

        /* ---- Shuffle (颠锅重排) ---- */
        function doShuffle() {
            if (state.shuffleUsed || state.destroyed) return;

            state.shuffleUsed = true;
            shuffleBtn.textContent = '已重排';
            shuffleBtn.disabled = true;

            renderFieldCards();
        }

        /* ---- Timer ---- */
        function startTimer() {
            state.timerId = setInterval(function () {
                if (state.destroyed) return;

                state.timeLeft--;
                timeEl.textContent = '⏱ ' + state.timeLeft;

                if (state.timeLeft <= 10) {
                    timeEl.style.color = '#ff4444';
                }

                if (state.timeLeft <= 0) {
                    endGame('时间到！');
                }
            }, 1000);
        }

        /* ---- End game ---- */
        function endGame(message, isWin) {
            if (state.destroyed) return;
            state.destroyed = true;

            clearInterval(state.timerId);

            var summary = '清掉 ' + state.pairsCleared + ' 对，得分 ' + state.score;
            ctx.finish(summary);

            overlay.style.display = 'flex';
            overlay.innerHTML = '';

            var box = document.createElement('div');
            box.className = 'goose-overlay-box';

            var title = document.createElement('div');
            title.className = 'goose-overlay-title';
            if (isWin) {
                title.textContent = '🎉 全部清完！';
                title.style.color = '#388e3c';
            } else {
                title.textContent = '⏰ 游戏结束';
                title.style.color = '#ff6b35';
            }
            box.appendChild(title);

            var info = document.createElement('div');
            info.className = 'goose-overlay-info';
            info.textContent = summary;
            box.appendChild(info);

            var replayBtn = document.createElement('button');
            replayBtn.className = 'goose-replay-btn';
            replayBtn.textContent = '再来一次';
            replayBtn.addEventListener('click', function () {
                mount(root, ctx);
            });
            box.appendChild(replayBtn);

            overlay.appendChild(box);
        }

        /* ---- Destroy ---- */
        function destroy() {
            state.destroyed = true;
            clearInterval(state.timerId);
            removeStyle(styleId);
            root.innerHTML = '';
            root.className = '';
        }

        /* ---- Init ---- */
        renderFieldCards();
        renderSlotGrid();
        startTimer();

        return { destroy: destroy };
    }

    function mount(root, ctx) {
        if (currentInstance) {
            currentInstance.destroy();
        }
        currentInstance = createGame(root, ctx);
        return {
            destroy: function () {
                if (currentInstance) {
                    currentInstance.destroy();
                }
            }
        };
    }

    /* ---- Register ---- */
    if (typeof LG !== 'undefined' && typeof LG.register === 'function') {
        LG.register({
            id: 'goose',
            kind: 'game',
            name: '单词大鹅',
            icon: '🪿',
            goal: '倒计时结束前，把乱堆里的英文卡和中文卡一对对收进 7 格槽',
            desc: '乱堆找词：点卡片进槽，凑齐同词的一对就消；颠锅能重排一次',
            subjects: ['en'],
            mount: mount
        });
    }
})();
