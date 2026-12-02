/* 单词跑酷 · Phaser 版
   答对跳过坑，答错掉下去。出题时整个人停住，想多久都行。
   依赖同目录上一级的 phaser.min.js（已在仓库里）。 */

/* ══════════ 单词酷跑 v2 ══════════
   节奏：落地就出题 → 跑的时候读 → 到坑边停住「该答了」→ 答对跳 / 答错掉

   状态只有三个：
     idle     题目已在屏幕上，在跑
     stopped  到坑边了，停住，必须答
     falling  答错了，正在掉

   转移（写死，不加别的）：
     idle     → 到坑前 90px          → stopped   速度归零
     idle     → 有 passing + 到起跳点 → idle      起跳
     idle     → 有 passing + 过了坑   → idle      清 passing，出下一题
     stopped  → 答对                 → idle      标 passing，1.8 倍速
     stopped  → 答错                 → falling   掉
     falling  → 落到底               → idle      扣命，复活到坑对面，出题
*/
(function () {
  if (typeof Phaser === 'undefined') {
    LG.register({
      id: 'runner',
      kind: 'game',   // 掉坑扣命，三条命
      name: '🏃 单词酷跑',
      goal: '答对跳过坑，答错掉下去',
      desc: '需要 Phaser，当前没加载到',
      subjects: ['en'],
      mount: function (root) {
        root.innerHTML = '<div style="padding:4vmin;color:#ff8fa0">跑酷需要 Phaser。</div>';
        return { destroy: function () {} };
      }
    });
    return;
  }

  var G = null;

  /* ── 音效：现场合成 ── */
  var AC = null;
  function sfx(kind) {
    try {
      var c = AC || (AC = new (window.AudioContext || window.webkitAudioContext)());
      if (c.state === 'suspended') c.resume();
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.connect(g); g.connect(c.destination);
      if (kind === 'jump') {
        o.type = 'square';
        o.frequency.setValueAtTime(300, t);
        o.frequency.exponentialRampToValueAtTime(780, t + 0.11);
        g.gain.setValueAtTime(0.085, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        o.start(t); o.stop(t + 0.17);
      } else if (kind === 'right') {
        o.type = 'triangle';
        o.frequency.setValueAtTime(660, t);
        o.frequency.setValueAtTime(880, t + 0.055);
        o.frequency.setValueAtTime(1120, t + 0.11);
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
        o.start(t); o.stop(t + 0.28);
      } else if (kind === 'wrong') {
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(310, t);
        o.frequency.exponentialRampToValueAtTime(90, t + 0.28);
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        o.start(t); o.stop(t + 0.34);
      } else if (kind === 'ask') {
        o.type = 'sine';
        o.frequency.setValueAtTime(520, t);
        o.frequency.exponentialRampToValueAtTime(400, t + 0.16);
        g.gain.setValueAtTime(0.05, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        o.start(t); o.stop(t + 0.22);
      }
    } catch (e) {}
  }

  LG.register({
    id: 'runner',
    kind: 'game',   // 掉坑扣命，三条命
    name: '🏃 单词酷跑',
    goal: '答对跳过坑，答错掉下去；三条命',
    desc: '落地出题，跑的时候读，到坑边停住答',
    subjects: ['en'],

    mount: function (root, ctx) {
      root.innerHTML =
        '<div id="rnHost" style="position:relative;width:100%;height:100%;overflow:hidden">' +
          '<div id="rnHud" style="position:absolute;left:0;top:0;right:0;display:flex;' +
            'justify-content:space-between;padding:1.2vmin 2vmin;font-size:2.8vmin;' +
            'font-weight:900;pointer-events:none;z-index:2">' +
            '<div><div id="rnHearts" style="color:#ff5c6c">♥♥♥</div>' +
            '<div id="rnScore" style="color:#ffc857;font-size:3.4vmin;margin-top:.6vmin"></div></div>' +
            '<div id="rnWord" style="color:#ffc857;text-align:right;line-height:1.3"></div>' +
          '</div>' +
          '<div id="rnPick" style="position:absolute;left:0;right:0;bottom:0;display:flex;' +
            'gap:1.2vmin;justify-content:center;padding:1.5vmin 2vmin;flex-wrap:wrap;z-index:3"></div>' +
          '<div id="rnMsg" style="position:absolute;left:0;right:0;top:42%;text-align:center;' +
            'font-size:5vmin;font-weight:900;pointer-events:none;opacity:0;transition:.25s;z-index:3"></div>' +
        '</div>';

      var host = document.getElementById('rnHost');
      var pick = document.getElementById('rnPick');
      var W = host.clientWidth || 960;
      var H0 = host.clientHeight || 540;
      /* 画布限 16:9；竖屏时选项紧跟在画布下面，不贴屏幕底 */
      var H = Math.min(H0, Math.round(W * 9 / 16));
      if (H < 200) H = Math.max(200, H0);
      if (H0 - H > 120) {
        pick.style.top = (H + 6) + 'px';
        pick.style.bottom = 'auto';
        var tip = document.createElement('div');
        tip.textContent = '↻ 横屏玩视野更好';
        tip.style.cssText = 'position:absolute;left:0;right:0;top:40%;text-align:center;' +
          'color:#5bb8ff;font-size:3.2vmin;font-weight:800;opacity:.75;pointer-events:none;z-index:4';
        host.appendChild(tip);
        setTimeout(function () { try { tip.remove(); } catch (e) {} }, 4000);
      }

      /* ── 常量 ── */
      var GROUND_Y = Math.round(H * 0.8);
      var GRAV = 1500;
      var JUMP_V = -Math.sqrt(2 * GRAV * 150);
      var SPEED = 190, SPRINT = SPEED * 1.8;
      var PIT_W = 100;
      var STOP_DIST = 90, TAKE_OFF = 62;
      var LIVES = 3;

      /* ── 状态 ── */
      var state = 'idle';           // idle | stopped | falling | over
      var passing = -1;             // 这个坑答对了，准备跳
      var stopPit = -1;             // 停在哪个坑前
      var fellPit = -1;             // 掉进哪个坑
      var PITS = [];
      var scene = null, curWord = null, curBlank = null;
      var score = 0, streak = 0, lives = LIVES;

      function mult(n) {
        if (n >= 8) return 2.0;
        if (n >= 5) return 1.5;
        if (n >= 3) return 1.2;
        return 1.0;
      }
      function paintScore() {
        var el = document.getElementById('rnScore');
        if (!el) return;
        el.innerHTML = streak >= 3
          ? '<span style="color:#ffc857">' + score + '</span> <span style="font-size:2.2vmin;color:#ff9f43">×' + mult(streak).toFixed(1) + ' 连对' + streak + '</span>'
          : '<span style="color:#ffc857">' + score + '</span>';
      }
      function paintHearts() {
        var el = document.getElementById('rnHearts');
        if (!el) return;
        var s = '';
        for (var i = 0; i < LIVES; i++) s += (i < lives ? '♥' : '♡');
        el.textContent = s;
      }
      function flash(text, color) {
        var m = document.getElementById('rnMsg');
        if (!m) return;
        m.textContent = text;
        m.style.color = color;
        m.style.opacity = '1';
        setTimeout(function () { m.style.opacity = '0'; }, 700);
      }
      function nextPitIndex() {
        var hx = scene && scene.hero ? scene.hero.x : 0;
        for (var i = 0; i < PITS.length; i++) {
          if (PITS[i].x > hx + 8) return i;
        }
        return -1;
      }
      function setOptionsActive(on) {
        var kids = pick.children;
        for (var i = 0; i < kids.length; i++) {
          kids[i].style.pointerEvents = on ? 'auto' : 'none';
          kids[i].style.opacity = on ? '1' : '0.45';
        }
      }

      /* ══ 出题：三个时机都走这里 ══ */
      function askQuestion() {
        var pool = (ctx.dict || []).filter(function (w) { return /^[A-Za-z]{3,10}$/.test(w.name); });
        if (!pool.length) return;
        curWord = pool[Math.random() * pool.length | 0];
        var name = curWord.name;
        var hole = 1 + (Math.random() * (name.length - 1) | 0);
        curBlank = name[hole];
        var shown = name.split('').map(function (c, i) { return i === hole ? '_' : c; }).join('');

        document.getElementById('rnWord').innerHTML =
          '<div style="font-size:2.4vmin;color:#8794a7;font-weight:700">' +
          ((curWord.trans && curWord.trans[0]) || '') + '</div>' +
          '<div style="font-size:4.2vmin;letter-spacing:.3vmin">' + shown + '</div>';

        var opts = [curBlank.toLowerCase()];
        var alpha = 'abcdefghijklmnopqrstuvwxyz', guard = 0;
        while (opts.length < 4 && guard++ < 60) {
          var c = alpha[Math.random() * 26 | 0];
          if (opts.indexOf(c) < 0) opts.push(c);
        }
        for (var i = opts.length - 1; i > 0; i--) {
          var j = Math.random() * (i + 1) | 0;
          var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
        }

        pick.innerHTML = '';
        opts.forEach(function (o) {
          var b = document.createElement('div');
          b.textContent = o;
          b.style.cssText = 'min-width:13vmin;height:13vmin;display:flex;align-items:center;' +
            'justify-content:center;border-radius:2.2vmin;background:rgba(29,36,46,.92);' +
            'border:2.5px solid #5bb8ff;font-size:6vmin;font-weight:900;color:#eef3f9;' +
            'transition:opacity .2s';
          b.onclick = function () { answer(o === curBlank.toLowerCase(), b); };
          pick.appendChild(b);
        });
        setOptionsActive(false);       // 题出来了，但还没到坑边，不能点
        sfx('ask');
      }

      /* ══ 答题：只在 stopped 状态接受 ══ */
      function answer(ok, el) {
        if (state !== 'stopped') return;
        pick.innerHTML = '';

        if (ok) {
          el.style.borderColor = '#3ddc97';
          streak++;
          var gain = Math.round(10 * mult(streak));
          score += gain;
          paintScore();
          flash('+' + gain, '#3ddc97');
          sfx('right');
          if (curWord) ctx.onResult(curWord.name, true, 2);
          passing = stopPit;
          stopPit = -1;
          state = 'idle';
        } else {
          streak = 0;
          paintScore();
          flash('✗ ' + (curBlank || '').toUpperCase(), '#ff5c6c');
          sfx('wrong');
          if (curWord) ctx.onResult(curWord.name, false, 0);
          fellPit = stopPit;
          stopPit = -1;
          passing = -1;
          state = 'falling';
        }
      }

      /* ══ 场景 ══ */
      var Main = new Phaser.Class({
        Extends: Phaser.Scene,
        initialize: function () { Phaser.Scene.call(this, { key: 'rn' }); },

        preload: function () {
          /* 资源根目录：默认 ./runner-assets/。试验台在子目录里，会先设好 LG.assetBase */
    var B = (typeof LG !== 'undefined' && LG.assetBase) ? LG.assetBase : './runner-assets/';
          this.load.image('b_stand', B + 'players/bunny1_stand.png');
          this.load.image('b_walk1', B + 'players/bunny1_walk1.png');
          this.load.image('b_walk2', B + 'players/bunny1_walk2.png');
          this.load.image('b_jump',  B + 'players/bunny1_jump.png');
          this.load.image('ground',  B + 'environment/ground_grass.png');
        },

        create: function () {
          var self = this;
          scene = this;
          PITS = []; passing = -1; stopPit = -1; fellPit = -1;
          state = 'idle';
          lives = LIVES; score = 0; streak = 0;
          paintHearts(); paintScore();

          var sky = this.add.graphics();
          sky.fillGradientStyle(0x0d1420, 0x0d1420, 0x1a2733, 0x1a2733, 1);
          sky.fillRect(0, 0, W, H).setScrollFactor(0);

          var far = this.add.graphics();
          far.fillStyle(0x16232f, 1);
          for (var i = -2; i < 16; i++) {
            var fx = i * 340, fh = 130 + ((i * 37) % 60);
            far.moveTo(fx, GROUND_Y); far.lineTo(fx + 120, GROUND_Y - fh); far.lineTo(fx + 250, GROUND_Y);
            far.fillPath();
          }
          far.setScrollFactor(0.12);

          var near = this.add.graphics();
          near.fillStyle(0x1f3040, 1);
          for (var k = -2; k < 14; k++) {
            var nx = k * 290 + 150, nh = 90 + ((k * 53) % 45);
            near.moveTo(nx, GROUND_Y); near.lineTo(nx + 95, GROUND_Y - nh); near.lineTo(nx + 200, GROUND_Y);
            near.fillPath();
          }
          near.setScrollFactor(0.3);

          this.grounds = this.physics.add.staticGroup();
          var x = -300;
          for (var s = 0; s < 24; s++) {
            var segW = 520 + Math.random() * 160;
            this.makeGround(x, segW);
            PITS.push({ x: x + segW, w: PIT_W });
            x += segW + PIT_W;
          }
          this.makeGround(x, 1400);

          if (this.textures.exists('b_stand')) {
            this.hero = this.physics.add.sprite(140, GROUND_Y - 44, 'b_stand');
            this.hero.setScale(0.40);
            this.hero.setSize(88, 190);
            this.hero.body.setOffset(16, 8);
          } else {
            var pg = this.add.graphics();
            pg.fillStyle(0x3ddc97, 1);
            pg.fillRoundedRect(0, 0, 40, 60, 8);
            pg.generateTexture('rhero', 40, 60);
            pg.destroy();
            this.hero = this.physics.add.sprite(140, GROUND_Y - 30, 'rhero');
          }
          this.hero.body.setGravityY(GRAV);
          this.physics.add.collider(this.hero, this.grounds);

          this.physics.world.setBounds(0, -600, x + 1800, 1800);
          this.cameras.main.setBounds(0, 0, x + 1800, H);
          this.cameras.main.startFollow(this.hero, true, 0.12, 0.12, -W * 0.24, 0);

          /* 开局出第一题，然后开始跑 */
          askQuestion();
          this.time.addEvent({ delay: 60, loop: true, callback: function () { self.tick(); } });
        },

        makeGround: function (x, w) {
          /* 贴图自带透明边距，先铺一层实色泥土打底，缝隙就不会露出黑 */
          var base = this.add.graphics().setDepth(-6);
          base.fillStyle(0x4a3520, 1);
          base.fillRect(x, GROUND_Y, w, H - GROUND_Y + 300);

          if (this.textures.exists('ground')) {
            /* 重叠摆放：贴图 380 宽，每 350 放一张，重叠 30 盖住左右留白 */
            for (var gx = x; gx < x + w; gx += 350) {
              this.add.image(gx, GROUND_Y, 'ground').setOrigin(0, 0).setDepth(-5);
            }
          } else {
            var g = this.add.graphics();
            g.fillStyle(0x3f6b3a, 1); g.fillRect(x, GROUND_Y, w, 12);
            g.fillStyle(0x2b2418, 1); g.fillRect(x, GROUND_Y + 12, w, H - GROUND_Y + 200);
          }
          var b = this.add.rectangle(x + w / 2, GROUND_Y + (H - GROUND_Y + 400) / 2,
            w, H - GROUND_Y + 400, 0x000000, 0);
          this.physics.add.existing(b, true);
          this.grounds.add(b);
        },

        /* ══ 每帧：速度只在这里改 ══ */
        tick: function () {
          if (state === 'over' || !this.hero.body) return;

          /* 掉到底（任何状态都检查）*/
          if (this.hero.y > GROUND_Y + 140) { this.doFall(); return; }

          var hx = this.hero.x;
          var onGround = this.hero.body.blocked.down || this.hero.body.touching.down;

          var want;
          if (state === 'stopped') want = 0;
          else if (state === 'falling') want = SPEED;
          else if (passing >= 0) want = SPRINT;
          else want = SPEED;
          if (Math.abs(this.hero.body.velocity.x - want) > 6) this.hero.setVelocityX(want);

          if (state === 'idle') {
            if (passing >= 0 && PITS[passing]) {
              var p = PITS[passing];
              var jumpX = p.x - TAKE_OFF;
              if (onGround && hx >= jumpX && hx < jumpX + 30) {
                this.hero.setVelocityY(JUMP_V);
                sfx('jump');
              }
              /* 落地且过了坑 → 清标记，出下一题 */
              if (onGround && hx > p.x + p.w + 20) {
                passing = -1;
                askQuestion();
              }
            } else if (passing < 0) {
              var pi = nextPitIndex();
              if (pi >= 0 && PITS[pi].x - hx <= STOP_DIST) {
                state = 'stopped';
                stopPit = pi;
                this.hero.setVelocityX(0);
                setOptionsActive(true);    // 该答了
              }
            }
          }

          /* 贴图换帧 */
          if (this.textures.exists('b_walk1')) {
            if (!onGround) {
              if (this.hero.texture.key !== 'b_jump') this.hero.setTexture('b_jump');
            } else if (want === 0) {
              if (this.hero.texture.key !== 'b_stand') this.hero.setTexture('b_stand');
            } else {
              this.walkT = (this.walkT || 0) + 0.06;
              if (this.walkT > 0.14) {
                this.walkT = 0;
                this.hero.setTexture(this.hero.texture.key === 'b_walk1' ? 'b_walk2' : 'b_walk1');
              }
            }
          }
        },

        doFall: function () {
          if (this._dying) return;
          this._dying = true;
          state = 'falling';
          lives--;
          paintHearts();
          sfx('wrong');
          flash('掉下去了', '#ff5c6c');
          this.cameras.main.shake(200, 0.006);
          this.hero.setVelocity(0, 0);
          this.hero.body.setAllowGravity(false);
          var self = this;
          setTimeout(function () { self._dying = false; self.revive(); }, 760);
        },

        revive: function () {
          if (lives <= 0) {
            state = 'over';
            flash('三条命用完了 · 得分 ' + score, '#ffc857');
            setTimeout(function () {
              if (ctx && ctx.finish) ctx.finish('酷跑：得分 ' + score);
            }, 1200);
            return;
          }
          var target = 140;
          if (fellPit >= 0 && PITS[fellPit]) {
            target = PITS[fellPit].x + PITS[fellPit].w + 90;
          } else {
            for (var i = 0; i < PITS.length; i++) {
              if (PITS[i].x + PITS[i].w < this.hero.x) target = PITS[i].x + PITS[i].w + 90;
            }
          }
          fellPit = -1; passing = -1; stopPit = -1;
          this.hero.body.setAllowGravity(true);
          this.hero.setPosition(target, GROUND_Y - 44);
          this.hero.setVelocity(SPEED, 0);
          state = 'idle';
          askQuestion();                  // 复活立刻出题
        }
      });

      window.__runnerState = function () {
        if (!scene || !scene.hero || !scene.hero.body) return null;
        var pi = nextPitIndex();
        return {
          state: state, passing: passing, stopPit: stopPit, fellPit: fellPit,
          x: Math.round(scene.hero.x), y: Math.round(scene.hero.y),
          vx: Math.round(scene.hero.body.velocity.x),
          lives: lives, score: score, streak: streak,
          options: pick.children.length,
          nextDist: pi >= 0 ? Math.round(PITS[pi].x - scene.hero.x) : null,
          word: curWord ? curWord.name : null
        };
      };

      G = new Phaser.Game({
        type: Phaser.CANVAS,
        parent: 'rnHost',
        width: W,
        height: H,
        backgroundColor: '#0b0e14',
        physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scene: [Main]
      });

      return {
        destroy: function () {
          try { if (G) { G.destroy(true); G = null; } } catch (e) {}
        }
      };
    }
  });
})();
