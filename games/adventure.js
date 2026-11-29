
/* ══════════ 单词冒险 v1.0 ══════════
   自己走 → 碰金币出题 → 答对吃到 / 答错留下 → 走到终点结算

   状态只有三个：
     walk      自由走动
     question  答题中，锁移动
     done      终点结算

   素材：Kenney CC0（bunny / coin / ground）
*/
(function () {
  if (typeof Phaser === 'undefined') {
    LG.register({
      id: 'adventure', name: '🗺️ 单词冒险',
      goal: '走到终点，路上碰金币答题',
      desc: '需要 Phaser，当前没加载到',
      subjects: ['en'],
      mount: function (root) {
        root.innerHTML = '<div style="padding:4vmin;color:#ff8fa0">冒险需要 Phaser。</div>';
        return { destroy: function () {} };
      }
    });
    return;
  }

  var G = null, AC = null;

  function sfx(kind) {
    try {
      var c = AC || (AC = new (window.AudioContext || window.webkitAudioContext)());
      if (c.state === 'suspended') c.resume();
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.connect(g); g.connect(c.destination);
      if (kind === 'jump') {
        o.type = 'square';
        o.frequency.setValueAtTime(320, t);
        o.frequency.exponentialRampToValueAtTime(720, t + 0.12);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        o.start(t); o.stop(t + 0.18);
      } else if (kind === 'coin') {
        o.type = 'triangle';
        o.frequency.setValueAtTime(880, t);
        o.frequency.setValueAtTime(1320, t + 0.08);
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.start(t); o.stop(t + 0.32);
      } else if (kind === 'right') {
        o.type = 'triangle';
        o.frequency.setValueAtTime(660, t);
        o.frequency.setValueAtTime(990, t + 0.06);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.start(t); o.stop(t + 0.24);
      } else if (kind === 'wrong') {
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(260, t);
        o.frequency.exponentialRampToValueAtTime(120, t + 0.2);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        o.start(t); o.stop(t + 0.26);
      }
    } catch (e) {}
  }

  LG.register({
    id: 'adventure',
    name: '🗺️ 单词冒险',
    goal: '走到终点，路上碰金币答题',
    desc: '自己走，碰金币答题，答对吃到金币',
    subjects: ['en'],

    mount: function (root, ctx) {
      root.innerHTML =
        '<style>' +
          '.raBtn{min-width:16vmin;min-height:16vmin;width:16vmin;height:16vmin;' +
            'display:flex;align-items:center;justify-content:center;' +
            'border-radius:3vmin;background:rgba(29,36,46,.82);border:2.5px solid #5bb8ff;' +
            'color:#eef3f9;font-size:6vmin;font-weight:900;user-select:none;' +
            '-webkit-user-select:none;-webkit-tap-highlight-color:transparent;' +
            'touch-action:none;cursor:pointer;transition:background .08s,transform .08s}' +
          '.raBtn:active{transform:scale(.94)}' +
          '@media (min-width:700px){.raBtn{min-width:74px;min-height:74px;width:74px;height:74px;font-size:30px;border-radius:16px}}' +
        '</style>' +
        '<div id="raHost" style="position:relative;width:100%;height:100%;overflow:hidden">' +
          '<div id="raHud" style="position:absolute;left:0;top:0;right:0;display:flex;' +
            'justify-content:space-between;align-items:flex-start;padding:1.2vmin 2vmin;' +
            'font-size:2.8vmin;font-weight:900;pointer-events:none;z-index:2">' +
            '<div><div id="raCoins" style="color:#ffc857;font-size:3.4vmin">金币 0 / 12</div>' +
            '<div id="raScore" style="font-size:4vmin;margin-top:.6vmin;color:#eef3f9"></div></div>' +
            '<div id="raTip" style="font-size:2vmin;color:#8794a7;text-align:right;line-height:1.4">' +
            '← → 走 · 空格跳</div>' +
          '</div>' +
          '<div id="raPick" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);' +
            'display:none;flex-direction:column;align-items:center;gap:2vmin;' +
            'padding:3vmin 4vmin;background:rgba(11,14,20,.94);border:2px solid #5bb8ff;' +
            'border-radius:2vmin;z-index:6;max-width:92%">' +
            '<div id="raWord" style="color:#ffc857;text-align:center;line-height:1.4"></div>' +
            '<div id="raOpts" style="display:flex;gap:1.5vmin;flex-wrap:wrap;justify-content:center"></div>' +
          '</div>' +
          '<div id="raPad" style="position:absolute;left:0;right:0;bottom:0;display:flex;' +
            'justify-content:space-between;padding:2vmin 3vmin;z-index:4;pointer-events:none">' +
            '<div style="display:flex;gap:1.5vmin">' +
              '<div class="raBtn" data-k="left" style="pointer-events:auto">◀</div>' +
              '<div class="raBtn" data-k="right" style="pointer-events:auto">▶</div>' +
            '</div>' +
            '<div class="raBtn" data-k="jump" style="pointer-events:auto;background:rgba(61,220,151,.22);' +
              'border-color:#3ddc97">跳</div>' +
          '</div>' +
          '<div id="raMsg" style="position:absolute;left:0;right:0;top:38%;text-align:center;' +
            'font-size:4.5vmin;font-weight:900;pointer-events:none;opacity:0;transition:.25s;z-index:5"></div>' +
        '</div>';

      var host = document.getElementById('raHost');
      var pick = document.getElementById('raPick');
      var W = host.clientWidth || 960;
      var H0 = host.clientHeight || 540;
      /* 横屏 16:9；竖屏 4:3（16:9 在手机上只有一条缝） */
      var portrait = H0 > W * 1.1;
      var H = Math.min(H0, Math.round(W * (portrait ? 0.78 : 9 / 16)));
      if (H < 200) H = Math.max(200, H0);
      /* 操作键一律压在画布内下沿 —— 竖屏下也离拇指近，不用伸到屏幕最底 */
      var padEl = document.getElementById('raPad');
      var btnPx = Math.max(68, Math.round(Math.min(W, H) * 0.16));
      /* 画布垂直居中：把上方多出来的空白分一半 */
      var OFF = Math.max(0, Math.round((H0 - H - btnPx - 16) / 2));
      var hasRoom = H0 - H > btnPx + 40;
      if (hasRoom) {
        padEl.style.top = (OFF + H + 10) + 'px';
      } else {
        padEl.style.top = (OFF + H - btnPx - 10) + 'px';
      }
      padEl.style.bottom = 'auto';
      padEl.style.padding = '0 3vmin';
      pick.style.top = Math.round(OFF + H * 0.5) + 'px';

      var GROUND_Y = Math.round(H * 0.82);
      var GRAV = 1500;
      var JUMP_V = -Math.sqrt(2 * GRAV * 150);
      var SPEED = 200;
      var COIN_GAP = 300, COIN_COUNT = 12;
      var FLAG_X = 200 + COIN_COUNT * COIN_GAP + 200;

      var state = 'walk';
      var keys = { left: false, right: false };
      var jumpQueued = false;   /* 按下就排队，tick 里消费 —— 快按一下也能跳 */
      var coins = [], scene = null;
      var curCoin = null, curWord = null, curBlank = null;
      var got = 0, score = 0, streak = 0, wrong = 0;

      function mult(n) {
        if (n >= 8) return 2.0;
        if (n >= 5) return 1.5;
        if (n >= 3) return 1.2;
        return 1.0;
      }
      function paintHUD() {
        var c = document.getElementById('raCoins');
        var s = document.getElementById('raScore');
        if (c) c.textContent = '金币 ' + got + ' / ' + COIN_COUNT;
        if (s) {
          s.innerHTML = streak >= 3
            ? '<span style="color:#ffc857">' + score + '</span> <span style="font-size:2.2vmin;color:#ff9f43">×' + mult(streak).toFixed(1) + '</span>'
            : '<span style="color:#eef3f9">' + score + '</span>';
        }
      }
      function flash(text, color) {
        var m = document.getElementById('raMsg');
        if (!m) return;
        m.textContent = text;
        m.style.color = color;
        m.style.opacity = '1';
        setTimeout(function () { m.style.opacity = '0'; }, 700);
      }

      /* ══ 出题（唯一入口）══ */
      function askQuestion(coin) {
        var pool = (ctx.dict || []).filter(function (w) { return /^[A-Za-z]{3,10}$/.test(w.name); });
        if (!pool.length) return;
        curCoin = coin;
        curWord = pool[Math.random() * pool.length | 0];
        var name = curWord.name;
        var hole = 1 + (Math.random() * (name.length - 1) | 0);
        curBlank = name[hole];
        var shown = name.split('').map(function (c, i) { return i === hole ? '_' : c; }).join('');

        document.getElementById('raWord').innerHTML =
          '<div style="font-size:3.2vmin;color:#a8b6c8;font-weight:700">' +
          ((curWord.trans && curWord.trans[0]) || '') + '</div>' +
          '<div style="font-size:7.5vmin;font-weight:900;letter-spacing:.6vmin;margin-top:1.2vmin">' + shown + '</div>';

        var opts = [curBlank.toLowerCase()];
        var alpha = 'abcdefghijklmnopqrstuvwxyz', guard = 0;
        while (opts.length < 4 && guard++ < 60) {
          var ch = alpha[Math.random() * 26 | 0];
          if (opts.indexOf(ch) < 0) opts.push(ch);
        }
        for (var i = opts.length - 1; i > 0; i--) {
          var j = Math.random() * (i + 1) | 0;
          var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
        }
        var box = document.getElementById('raOpts');
        box.innerHTML = '';
        opts.forEach(function (o) {
          var b = document.createElement('div');
          b.textContent = o;
          b.style.cssText = 'min-width:14vmin;height:14vmin;display:flex;align-items:center;' +
            'justify-content:center;border-radius:1.8vmin;background:#1c2635;' +
            'border:2.5px solid #5bb8ff;font-size:6.5vmin;font-weight:900;color:#eef3f9;' +
            'cursor:pointer';
          b.onclick = function () { answer(o === curBlank.toLowerCase(), b); };
          box.appendChild(b);
        });

        pick.style.display = 'flex';
        state = 'question';
        if (scene && scene.hero) scene.hero.setVelocityX(0);
      }

      function answer(ok, el) {
        if (state !== 'question') return;
        if (ok) {
          el.style.borderColor = '#3ddc97';
          streak++;
          var gain = Math.round(10 * mult(streak));
          score += gain;
          got++;
          if (curCoin) { curCoin.eaten = true; if (curCoin.img) curCoin.img.destroy(); }
          if (curWord) ctx.onResult(curWord.name, true, 2);
          sfx('coin');
          flash('+' + gain + '  ' + ((curWord && curWord.trans && curWord.trans[0]) || ''), '#3ddc97');
        } else {
          el.style.borderColor = '#ff5c6c';
          streak = 0;
          wrong++;
          if (curCoin) curCoin.cooldown = true;   /* 走开才能再碰 */
          if (curWord) ctx.onResult(curWord.name, false, 0);
          sfx('wrong');
          flash('再想想', '#ff5c6c');
        }
        paintHUD();
        pick.style.display = 'none';
        curCoin = null;
        state = 'walk';
      }

      /* ══ 键盘 ══ */
      function onDown(e) {
        var k = e.key.toLowerCase();
        if (k === 'arrowleft' || k === 'a') keys.left = true;
        if (k === 'arrowright' || k === 'd') keys.right = true;
        if (k === ' ' || k === 'arrowup' || k === 'w') { jumpQueued = true; e.preventDefault(); }
        if (k === 'arrowleft' || k === 'arrowright' || k === ' ') e.preventDefault();
      }
      function onUp(e) {
        var k = e.key.toLowerCase();
        if (k === 'arrowleft' || k === 'a') keys.left = false;
        if (k === 'arrowright' || k === 'd') keys.right = false;
      }
      window.addEventListener('keydown', onDown);
      window.addEventListener('keyup', onUp);

      /* ══ 触屏 ══ */
      var pads = root.querySelectorAll('.raBtn');
      var padHandlers = [];
      pads.forEach(function (btn) {
        var k = btn.getAttribute('data-k');
        var down = function (e) {
          e.preventDefault();
          if (k === 'jump') jumpQueued = true;
          else keys[k] = true;
          btn.style.background = 'rgba(91,184,255,.4)';
        };
        var up = function (e) {
          e.preventDefault();
          if (k !== 'jump') keys[k] = false;
          btn.style.background = k === 'jump' ? 'rgba(61,220,151,.22)' : 'rgba(29,36,46,.8)';
        };
        btn.addEventListener('pointerdown', down);
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
        btn.addEventListener('pointerleave', up);
        padHandlers.push([btn, down, up]);
      });

      var Main = new Phaser.Class({
        Extends: Phaser.Scene,
        initialize: function () { Phaser.Scene.call(this, { key: 'ra' }); },

        preload: function () {
          var B = './runner-assets/';
          this.load.image('b_stand', B + 'players/bunny1_stand.png');
          this.load.image('b_walk1', B + 'players/bunny1_walk1.png');
          this.load.image('b_walk2', B + 'players/bunny1_walk2.png');
          this.load.image('b_jump',  B + 'players/bunny1_jump.png');
          this.load.image('coin',    B + 'icons/coin_gold.png');
          this.load.image('ground',  B + 'environment/ground_grass.png');
        },

        create: function () {
          var self = this;
          scene = this;
          state = 'walk'; got = 0; score = 0; streak = 0; wrong = 0;
          paintHUD();

          var sky = this.add.graphics();
          sky.fillGradientStyle(0x14233a, 0x14233a, 0x24425e, 0x24425e, 1);
          sky.fillRect(0, 0, W, H).setScrollFactor(0);

          var hills = this.add.graphics();
          hills.fillStyle(0x1c3446, 1);
          for (var i = -2; i < 30; i++) {
            var hx = i * 260, hh = 90 + ((i * 41) % 50);
            hills.moveTo(hx, GROUND_Y);
            hills.lineTo(hx + 100, GROUND_Y - hh);
            hills.lineTo(hx + 210, GROUND_Y);
            hills.fillPath();
          }
          hills.setScrollFactor(0.2);

          var total = FLAG_X + 500;
          /* 贴图自带透明边距，先铺实色泥土打底 */
          var base = this.add.graphics().setDepth(-6);
          base.fillStyle(0x4a3520, 1);
          base.fillRect(0, GROUND_Y, total, H - GROUND_Y + 300);

          if (this.textures.exists('ground')) {
            for (var gx = 0; gx < total; gx += 350) {
              this.add.image(gx, GROUND_Y, 'ground').setOrigin(0, 0).setDepth(-5);
            }
          } else {
            var gg = this.add.graphics();
            gg.fillStyle(0x3f6b3a, 1); gg.fillRect(0, GROUND_Y, total, 12);
            gg.fillStyle(0x2b2418, 1); gg.fillRect(0, GROUND_Y + 12, total, H);
          }
          var gbody = this.add.rectangle(total / 2, GROUND_Y + H / 2, total, H, 0x000000, 0);
          this.physics.add.existing(gbody, true);

          this.hero = this.physics.add.sprite(120, GROUND_Y - 44,
            this.textures.exists('b_stand') ? 'b_stand' : 'rhero');
          if (!this.textures.exists('b_stand')) {
            var pg = this.add.graphics();
            pg.fillStyle(0x3ddc97, 1); pg.fillRoundedRect(0, 0, 40, 60, 8);
            pg.generateTexture('rhero', 40, 60); pg.destroy();
            this.hero.setTexture('rhero');
          } else {
            this.hero.setScale(0.4).setSize(88, 190);
            this.hero.body.setOffset(16, 8);
          }
          this.hero.body.setGravityY(GRAV);
          this.physics.add.collider(this.hero, gbody);
          this.hero.setCollideWorldBounds(true);
          this.physics.world.setBounds(0, -400, total, 1200);
          this.cameras.main.setBounds(0, 0, total, H);
          this.cameras.main.startFollow(this.hero, true, 0.1, 0.1, -W * 0.2, 0);

          /* 金币 */
          coins = [];
          /* 金币：比原来小一圈，位置抬高到跳起来才够得着 */
          var COIN_Y = GROUND_Y - 135;
          for (var c = 0; c < COIN_COUNT; c++) {
            var cx = 200 + c * COIN_GAP;
            var img = this.add.image(cx, COIN_Y, this.textures.exists('coin') ? 'coin' : 'rhero');
            if (this.textures.exists('coin')) {
              img.setScale(0.62);          /* 61px → 38px */
            } else {
              img.setTint(0xffc857).setScale(0.18);
            }
            coins.push({ x: cx, y: COIN_Y, img: img, eaten: false, cooldown: false });
          }

          /* 终点旗 */
          this.add.rectangle(FLAG_X, GROUND_Y - 90, 6, 180, 0xffffff, 0.9);
          var flag = this.add.graphics();
          flag.fillStyle(0xffc857, 1);
          flag.fillTriangle(FLAG_X + 3, GROUND_Y - 180, FLAG_X + 90, GROUND_Y - 150, FLAG_X + 3, GROUND_Y - 120);

          this.time.addEvent({ delay: 50, loop: true, callback: function () { self.tick(); } });
        },

        tick: function () {
          if (state === 'done' || !this.hero.body) return;
          var hero = this.hero;
          var onGround = hero.body.blocked.down || hero.body.touching.down;

          /* 移动：只有 walk 能走 */
          if (state === 'walk') {
            var vx = 0;
            if (keys.left) vx = -SPEED;
            if (keys.right) vx = SPEED;
            hero.setVelocityX(vx);
            if (jumpQueued && onGround) {
              hero.setVelocityY(JUMP_V);
              sfx('jump');
            }
            if (onGround) jumpQueued = false;   /* 落地后才清，空中按下的留给下一次落地 */
          } else {
            hero.setVelocityX(0);
          }

          /* 碰金币 */
          if (state === 'walk') {
            for (var i = 0; i < coins.length; i++) {
              var c = coins[i];
              if (c.eaten) continue;
              if (c.cooldown) {
                if (Math.abs(hero.x - c.x) > 90) c.cooldown = false;
                else continue;
              }
              /* 站立时 hero.y ≈ GROUND_Y-44，金币在 -128，dy ≈ 84 > 58 → 走得过去碰不到
                 跳起来 hero.y 下降 150，dy 变小，才会命中 */
              var dx = Math.abs(hero.x - c.x), dy = Math.abs(hero.y - c.y);
              if (dx < 28 && dy < 70) {
                askQuestion(c);
                break;
              }
            }
          }

          /* 终点 */
          if (state === 'walk' && hero.x >= FLAG_X - 10) {
            state = 'done';
            hero.setVelocityX(0);
            var rate = COIN_COUNT ? Math.round(got / COIN_COUNT * 100) : 0;
            flash('到达终点！', '#ffc857');
            setTimeout(function () {
              if (ctx && ctx.finish) {
                ctx.finish('单词冒险：吃 ' + got + '/' + COIN_COUNT + ' 金币 · 得分 ' + score + ' · ' + rate + '%');
              }
            }, 1100);
          }

          /* 换帧 */
          if (this.textures.exists('b_walk1')) {
            if (!onGround) {
              if (hero.texture.key !== 'b_jump') hero.setTexture('b_jump');
            } else if (Math.abs(hero.body.velocity.x) < 10) {
              if (hero.texture.key !== 'b_stand') hero.setTexture('b_stand');
            } else {
              this.walkT = (this.walkT || 0) + 0.05;
              if (this.walkT > 0.14) {
                this.walkT = 0;
                hero.setTexture(hero.texture.key === 'b_walk1' ? 'b_walk2' : 'b_walk1');
              }
            }
          }
        }
      });

      window.__advState = function () {
        if (!scene || !scene.hero) return null;
        return {
          state: state,
          x: Math.round(scene.hero.x),
          y: Math.round(scene.hero.y),
          vx: Math.round(scene.hero.body.velocity.x),
          got: got, score: score, streak: streak, wrong: wrong,
          coinsLeft: coins.filter(function (c) { return !c.eaten; }).length,
          word: curWord ? curWord.name : null,
          flagX: FLAG_X
        };
      };

      if (OFF > 0) {
        setTimeout(function () {
          var cv = host.querySelector('canvas');
          if (cv) cv.style.marginTop = OFF + 'px';
        }, 0);
      }

      G = new Phaser.Game({
        type: Phaser.CANVAS,
        parent: 'raHost',
        width: W, height: H,
        backgroundColor: '#0b0e14',
        physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scene: [Main]
      });

      return {
        destroy: function () {
          window.removeEventListener('keydown', onDown);
          window.removeEventListener('keyup', onUp);
          try { if (G) { G.destroy(true); G = null; } } catch (e) {}
        }
      };
    }
  });
})();
