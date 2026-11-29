/* 单词跑酷 · Phaser 版
   答对跳过坑，答错掉下去。出题时整个人停住，想多久都行。
   依赖同目录上一级的 phaser.min.js（已在仓库里）。 */

/* ══════════ 单词酷跑（简单版）══════════
   跑到坑边停住出题 → 答对跳过去 / 答错掉下去 → 三条命

   只有三个状态：STOPPED（停住）、pass（这个坑答对了）、falling（在掉）
   素材：Kenney 平台包（CC0），bunny + 草地
*/
(function () {
  if (typeof Phaser === 'undefined') {
    LG.register({
      id: 'runner', name: '🏃 单词酷跑',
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

  /* ── 音效：现场合成，零文件 ── */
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
      } else if (kind === 'wrong' || kind === 'fall') {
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
    name: '🏃 单词酷跑',
    goal: '答对跳过坑，答错掉下去；三条命',
    desc: '自动向前跑，到坑边停住出题',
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
            'gap:1.2vmin;justify-content:center;padding:2vmin 2vmin 3vmin;flex-wrap:wrap;z-index:3"></div>' +
          '<div id="rnMsg" style="position:absolute;left:0;right:0;top:42%;text-align:center;' +
            'font-size:5vmin;font-weight:900;pointer-events:none;opacity:0;transition:.25s;z-index:3"></div>' +
        '</div>';

      var host = document.getElementById('rnHost');
      var W = host.clientWidth || 960;
      var H0 = host.clientHeight || 540;
      /* 限成 16:9，竖屏不拉成一条 */
      var H = Math.min(H0, Math.round(W * 16 / 9));
      if (H < 200) H = Math.max(200, H0);

      var GROUND_Y = Math.round(H * 0.8);
      var GRAV = 1500;
      var JUMP_V = -Math.sqrt(2 * GRAV * 150);   /* 跳 150px 高 */
      var SPEED = 190;
      var PIT_W = 100;
      var STOP_DIST = 90;        /* 离坑这么远就停住出题 */
      var LIVES = 3;

      var PITS = [], ASKED = {}, passing = -1, falling = false;
      var fellPit = -1;      /* 掉进去的是哪个坑 */
      var stopped = false, answered = true, curWord = null, curBlank = null;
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
        if (streak >= 3) {
          el.innerHTML = '<span style="color:#ffc857">' + score + '</span>' +
            ' <span style="font-size:2.2vmin;color:#ff9f43">×' + mult(streak).toFixed(1) +
            ' 连对' + streak + '</span>';
        } else {
          el.innerHTML = '<span style="color:#ffc857">' + score + '</span>';
        }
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

      function askQuestion() {
        var pool = (ctx.dict || []).filter(function (w) {
          return /^[A-Za-z]{3,10}$/.test(w.name);
        });
        if (!pool.length) return;
        curWord = pool[Math.random() * pool.length | 0];
        var name = curWord.name;
        var hole = 1 + (Math.random() * (name.length - 1) | 0);
        curBlank = name[hole];

        var shown = name.split('').map(function (c, i) {
          return i === hole ? '_' : c;
        }).join('');

        var box = document.getElementById('rnWord');
        box.innerHTML =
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

        var pick = document.getElementById('rnPick');
        pick.innerHTML = '';
        opts.forEach(function (o) {
          var b = document.createElement('div');
          b.textContent = o;
          b.style.cssText = 'min-width:13vmin;height:13vmin;display:flex;align-items:center;' +
            'justify-content:center;border-radius:2.2vmin;background:rgba(29,36,46,.92);' +
            'border:2.5px solid #5bb8ff;font-size:6vmin;font-weight:900;color:#eef3f9';
          b.onclick = function () { answer(o === curBlank.toLowerCase(), b); };
          pick.appendChild(b);
        });

        answered = false;
        sfx('ask');
      }

      function answer(ok, el) {
        if (answered) return;
        answered = true;
        document.getElementById('rnPick').innerHTML = '';

        if (ok) {
          el.style.borderColor = '#3ddc97';
          el.style.background = 'rgba(61,220,151,.3)';
          streak++;
          var gain = Math.round(10 * mult(streak));
          score += gain;
          paintScore();
          flash('+' + gain, '#3ddc97');
          sfx('right');
          var pi = nextPitIndex();
          if (pi >= 0) passing = pi;
          if (curWord) ctx.onResult(curWord.name, true, 2);
        } else {
          el.style.borderColor = '#ff5c6c';
          el.style.background = 'rgba(255,92,108,.3)';
          streak = 0;
          paintScore();
          flash('✗ ' + (curBlank || '').toUpperCase(), '#ff5c6c');
          sfx('wrong');
          passing = -1;
          if (curWord) ctx.onResult(curWord.name, false, 0);
        }
        stopped = false;
      }

      var scene = null;

      var Main = new Phaser.Class({
        Extends: Phaser.Scene,
        initialize: function () { Phaser.Scene.call(this, { key: 'rn' }); },

        preload: function () {
          var B = './runner-assets/';
          this.load.image('b_stand', B + 'players/bunny1_stand.png');
          this.load.image('b_walk1', B + 'players/bunny1_walk1.png');
          this.load.image('b_walk2', B + 'players/bunny1_walk2.png');
          this.load.image('b_jump',  B + 'players/bunny1_jump.png');
          this.load.image('ground',  B + 'environment/ground_grass.png');
        },

        create: function () {
          var self = this;
          scene = this;
          PITS = []; ASKED = {}; passing = -1; falling = false;
          stopped = false; answered = true; lives = LIVES;
          score = 0; streak = 0;
          paintHearts(); paintScore();

          /* 天空 */
          var sky = this.add.graphics();
          sky.fillGradientStyle(0x0d1420, 0x0d1420, 0x1a2733, 0x1a2733, 1);
          sky.fillRect(0, 0, W, H).setScrollFactor(0);

          /* 远山两层 */
          var far = this.add.graphics();
          far.fillStyle(0x16232f, 1);
          for (var i = -2; i < 16; i++) {
            var fx = i * 340, fh = 130 + ((i * 37) % 60);
            far.beginPath();
            far.moveTo(fx, GROUND_Y);
            far.lineTo(fx + 120, GROUND_Y - fh);
            far.lineTo(fx + 250, GROUND_Y);
            far.closePath();
            far.fillPath();
          }
          far.setScrollFactor(0.12);

          var near = this.add.graphics();
          near.fillStyle(0x1f3040, 1);
          for (var k = -2; k < 14; k++) {
            var nx = k * 290 + 150, nh = 90 + ((k * 53) % 45);
            near.beginPath();
            near.moveTo(nx, GROUND_Y);
            near.lineTo(nx + 95, GROUND_Y - nh);
            near.lineTo(nx + 200, GROUND_Y);
            near.closePath();
            near.fillPath();
          }
          near.setScrollFactor(0.3);

          /* 地面 + 坑 */
          this.grounds = this.physics.add.staticGroup();
          var segs = [], x = -300;
          for (var s2 = 0; s2 < 24; s2++) {
            var segW = 520 + Math.random() * 160;
            segs.push([x, segW]);
            PITS.push({ x: x + segW, w: PIT_W });
            x += segW + PIT_W;
          }
          segs.forEach(function (sg) { self.makeGround(sg[0], sg[1]); });
          this.makeGround(x, 1400);

          /* 角色 */
          var key = this.textures.exists('b_stand') ? 'b_stand' : null;
          if (key) {
            this.hero = this.physics.add.sprite(140, GROUND_Y - 44, key);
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
          this.hero.setVelocityX(SPEED);

          /* 开局先出一题，走的是和后续完全相同的路径 */
          answered = false;
          askQuestion();

          /* 主循环检查：每 60ms 一次 */
          this.time.addEvent({
            delay: 60, loop: true, callback: function () { self.tick(); }
          });
        },

        makeGround: function (x, w) {
          if (this.textures.exists('ground')) {
            var gh = 94, sc = 0.9;
            var tile = this.add.tileSprite(x, GROUND_Y, w, gh * sc, 'ground')
              .setOrigin(0, 0).setDepth(-5);
            tile.tileScaleX = sc; tile.tileScaleY = sc;
          } else {
            var g = this.add.graphics();
            g.fillStyle(0x3f6b3a, 1);
            g.fillRect(x, GROUND_Y, w, 12);
            g.fillStyle(0x2b2418, 1);
            g.fillRect(x, GROUND_Y + 12, w, H - GROUND_Y + 200);
          }
          var b = this.add.rectangle(x + w / 2, GROUND_Y + (H - GROUND_Y + 400) / 2,
            w, H - GROUND_Y + 400, 0x000000, 0);
          this.physics.add.existing(b, true);
          this.grounds.add(b);
        },

        tick: function () {
          if (falling) return;

          var hx = this.hero.x, hy = this.hero.y;

          /* 掉下去 */
          if (hy > GROUND_Y + 140) { this.doFall(); return; }

          var onGround = this.hero.body.blocked.down || this.hero.body.touching.down;

          /* 答对了，并且跨过了那个坑 → 消掉 pass 标记 */
          if (passing >= 0 && PITS[passing] && hx > PITS[passing].x + PITS[passing].w + 20) {
            passing = -1;
          }

          /* 到坑边停住出题。
             条件是「还没答」（!answered）—— 以前写成 answered，
             所以只有开局那一次能停，后面答完就再也不停了。 */
          if (!stopped && !answered) {
            var pi = nextPitIndex();
            if (pi >= 0) {
              var d = PITS[pi].x - hx;
              if (d <= STOP_DIST && d > 4 && !ASKED[pi]) {
                ASKED[pi] = true;
                stopped = true;
                this.hero.setVelocityX(0);
                askQuestion();
              }
            }
          }

          /* 答完恢复跑；答对时加速冲过坑 */
          if (!stopped) {
            var want = passing >= 0 ? SPEED * 1.8 : SPEED;
            if (Math.abs(this.hero.body.velocity.x - want) > 12) {
              this.hero.setVelocityX(want);
            }
          }

          /* 答对之后到起跳点 → 跳 */
          if (passing >= 0 && onGround && PITS[passing]) {
            var jumpX = PITS[passing].x - 62;
            if (hx >= jumpX && hx < jumpX + 28) {
              this.hero.setVelocityY(JUMP_V);
              sfx('jump');
            }
          }

          /* 贴图换帧 */
          if (this.textures.exists('b_walk1')) {
            if (!onGround) {
              if (this.hero.texture.key !== 'b_jump') this.hero.setTexture('b_jump');
            } else if (this.hero.body.velocity.x < 10) {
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
          if (falling) return;
          falling = true;

          /* 趁现在还在坑上方，记下是哪个坑。
             等落到底再找就晚了 —— 那时角色已经飞出坑的横向范围。 */
          fellPit = -1;
          for (var fp = 0; fp < PITS.length; fp++) {
            if (this.hero.x >= PITS[fp].x - 60 &&
                this.hero.x <= PITS[fp].x + PITS[fp].w + 60) {
              fellPit = fp;
              break;
            }
          }
          lives--;
          paintHearts();
          sfx('wrong');
          flash('掉下去了', '#ff5c6c');
          this.cameras.main.shake(200, 0.006);
          this.hero.setVelocity(0, 0);
          this.hero.body.setAllowGravity(false);

          var self = this;
          setTimeout(function () { self.revive(); }, 760);
        },

        revive: function () {
          falling = false;
          stopped = false;
          answered = true;
          passing = -1;

          if (lives <= 0) {
            flash('三条命用完了', '#ff5c6c');
            setTimeout(function () {
              if (ctx && ctx.finish) ctx.finish('酷跑：掉坑 3 次，得分 ' + score);
            }, 1000);
            return;
          }

          /* 复活到「掉进去的那个坑」对面。
             以前是复活时现场找坑，但那时角色已经飞出范围，找不到就回起点，
             然后撞上 ASKED 已为 true 的第一个坑，一直掉。 */
          var target = 140;
          if (fellPit >= 0 && PITS[fellPit]) {
            target = PITS[fellPit].x + PITS[fellPit].w + 90;
          } else {
            for (var i = 0; i < PITS.length; i++) {
              if (PITS[i].x + PITS[i].w < this.hero.x) {
                target = PITS[i].x + PITS[i].w + 90;
              }
            }
          }
          fellPit = -1;
          this.hero.body.setAllowGravity(true);
          this.hero.setPosition(target, GROUND_Y - 44);
          this.hero.setVelocity(SPEED, 0);

          var self = this;
          setTimeout(function () {
            answered = false;
            askQuestion();
          }, 150);
        }
      });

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
