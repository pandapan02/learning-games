/* 单词跑酷 · Phaser 版
   答对跳过坑，答错掉下去。出题时整个人停住，想多久都行。
   依赖同目录上一级的 phaser.min.js（已在仓库里）。 */

/* ══════════ 整合版：跑酷（Phaser 挂进 #root）══════════
   和独立页面版的区别：不自己建 canvas，而是把 canvas 塞进 #root，
   退出时把 Phaser 实例整个销毁，避免和 DOM 玩法打架。 */
(function () {
  if (typeof Phaser === 'undefined') {
    LG.register({
      id: 'runner', name: '🏃 单词酷跑',
      goal: '答对跳过坑，答错掉下去',
      desc: '这个版本没有加载到 Phaser',
      subjects: ['en'],
      mount: function (root, ctx) {
        root.innerHTML = '<div style="padding:4vmin;color:#ff8fa0">跑酷需要 Phaser，当前没加载到。</div>';
        return { destroy: function () {} };
      }
    });
    return;
  }

  var GAME_INST = null;
  var STOPPED = false;   /* 出题时角色完全停住，答完才走 */
  var HITSTOP = 0;       /* 答对后的顿帧（秒），0.07 = 70 毫秒 */
  var ASKED = {};        /* 已经出过题的坑序号，每个坑只问一次 */
  var HEARTBEAT = null;  /* 悬停时的心跳定时器 */
  var NEXT_WORD = null;  /* 预读：下一个要考的词，落地就显示 */
  var CHARGE = 0;        /* 蓄力 0~1，悬停时 0.8 秒走满 */
  var CHARGE_OK = false; /* 答对那一刻闪一下 */
  var CHARGE_BAD = false;/* 答错那一刻断掉变红 */
  var PULSE = 0;         /* 红边脉动的相位 */

  /* ── 连对倍率（借鉴天天酷跑的多层得分）──
     答对不是 +1，是 +10 × 倍率。连对越多倍率越高，答错清零。 */
  var SCORE = 0;
  var STREAK = 0;
  function mult(s) {
    if (s >= 8) return 2.0;
    if (s >= 5) return 1.5;
    if (s >= 3) return 1.2;
    return 1.0;
  }
  function paintScore() {
    var el = document.getElementById('rnScore');
    if (!el) return;
    var m = mult(STREAK);
    if (STREAK >= 3) {
      el.innerHTML = '<span style="color:#ffc857">' + SCORE + '</span>' +
        ' <span style="font-size:2.2vmin;color:#ff9f43">×' + m.toFixed(1) +
        ' 连对' + STREAK + '</span>';
    } else {
      el.innerHTML = '<span style="color:#ffc857">' + SCORE + '</span>';
    }
  }

  /* ══════ 音效：Web Audio API 现场合成 ══════
     五个短音，零文件、零依赖。
     第一次调用时才创建 AudioContext（浏览器要求用户交互后才能发声）。 */
  var _ac = null;
  function sfx(kind) {
    try {
      var c = _ac || (_ac = new (window.AudioContext || window.webkitAudioContext)());
      if (c.state === 'suspended') c.resume();
      var o = c.createOscillator(), g = c.createGain();
      var t = c.currentTime;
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
        o.frequency.exponentialRampToValueAtTime(105, t + 0.24);
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.start(t); o.stop(t + 0.3);
      } else if (kind === 'fall') {
        o.type = 'sine';
        o.frequency.setValueAtTime(230, t);
        o.frequency.exponentialRampToValueAtTime(55, t + 0.48);
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
        o.start(t); o.stop(t + 0.55);
      } else if (kind === 'heartbeat') {
        /* 心跳：两下短促低音，悬停时每 0.55 秒来一次 */
        o.type = 'sine';
        o.frequency.setValueAtTime(78, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
        g.gain.setValueAtTime(0.13, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        o.start(t); o.stop(t + 0.15);
      } else if (kind === 'slow') {
        o.type = 'sine';
        o.frequency.setValueAtTime(540, t);
        o.frequency.exponentialRampToValueAtTime(380, t + 0.2);
        g.gain.setValueAtTime(0.045, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        o.start(t); o.stop(t + 0.26);
      }
    } catch (e) {}
  }

  LG.register({
    id: 'runner',
    name: '🏃 单词酷跑',
    goal: '答对跳过坑，答错掉下去；三条命',
    desc: '自动向前跑，答对跳过坑，答错掉下去',
    subjects: ['en'],

    mount: function (root, ctx) {
      root.innerHTML = '<div id="rnHost" style="position:relative;width:100%;height:100%;overflow:hidden">' +
        '<div id="rnHud" style="position:absolute;left:0;top:0;right:0;display:flex;' +
        'justify-content:space-between;padding:1.2vmin 2vmin;font-size:2.8vmin;' +
        'font-weight:900;pointer-events:none;z-index:2">' +
        '<div><div id="rnHearts" style="color:#ff5c6c">♥♥♥</div><div id="rnScore" style="color:#ffc857;font-size:3.4vmin;margin-top:0.6vmin"></div></div>' +
        '<div id="rnWord" style="color:#ffc857;text-align:right;line-height:1.3"></div></div>' +
        '<div id="rnPick" style="position:absolute;left:0;right:0;bottom:0;display:flex;' +
        'gap:1.2vmin;justify-content:center;padding:2vmin 2vmin 3vmin;flex-wrap:wrap;z-index:3"></div>' +
        '<div id="rnMsg" style="position:absolute;left:0;right:0;top:46%;text-align:center;' +
        'font-size:5vmin;font-weight:900;pointer-events:none;opacity:0;transition:.25s;z-index:3"></div>' +
        '</div>';

      var host = document.getElementById('rnHost');
      var hostW = host.clientWidth || 960;
      var hostH = host.clientHeight || 540;

      var GRAV_UP = 1500, GRAV_DOWN = 2700;
      var JUMP_H = 170, JUMP_V = -Math.sqrt(2 * GRAV_UP * JUMP_H);
      var SPEED = 165, PIT_W = 100, TAKE_OFF = 62;
      var LIVES = 3, lives = LIVES;
      var GROUND_Y = Math.round(hostH * 0.78);

      var PITS = [];
      var curWord = null, answered = true;
      var G = null;

      var MainScene = new Phaser.Class({
        Extends: Phaser.Scene,
        initialize: function () { Phaser.Scene.call(this, { key: 'rn' }); },

        preload: function () {
          var B = './runner-assets/';
          this.load.image('b_stand', B + 'players/bunny1_stand.png');
          this.load.image('b_walk1', B + 'players/bunny1_walk1.png');
          this.load.image('b_walk2', B + 'players/bunny1_walk2.png');
          this.load.image('b_jump',  B + 'players/bunny1_jump.png');
          this.load.image('coin',    B + 'icons/coin_gold.png');
          this.load.image('ground',  B + 'environment/ground_grass.png');
          /* bg_layer1..4 不加载：它们是俯视雪地图，横版用不了 */

        },

        create: function () {
          var self = this;
          PITS = []; lives = LIVES; this.falling = false; this.pass = 0; this.answered = true;
          SCORE = 0; STREAK = 0; ASKED = {}; NEXT_WORD = null;
          CHARGE = 0; CHARGE_OK = false; CHARGE_BAD = false;
          var _peek = this;
          setTimeout(function () { _peek.peekNext(); }, 300);
          document.getElementById('rnHearts').textContent = '♥♥♥';

          /* 天空：手画的渐变。bg_layer1..4 是俯视雪地图，横版拉伸会糊成一片灰，
             所以那四张贴图不用（素材留着，将来做俯视玩法再用）。 */
          var sky = this.add.graphics();
          sky.fillGradientStyle(0x0d1420, 0x0d1420, 0x1a2733, 0x1a2733, 1);
          sky.fillRect(0, 0, hostW, hostH);
          sky.setScrollFactor(0);

          /* 远山（两层，独立三角，带高度差）*/
          var far = this.add.graphics();
          far.fillStyle(0x16232f, 1);
          for (var fi = -2; fi < 16; fi++) {
            var fx = fi * 340, fh = 130 + ((fi * 37) % 60);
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
          for (var ni = -2; ni < 14; ni++) {
            var nx = ni * 290 + 150, nh = 90 + ((ni * 53) % 45);
            near.beginPath();
            near.moveTo(nx, GROUND_Y);
            near.lineTo(nx + 95, GROUND_Y - nh);
            near.lineTo(nx + 200, GROUND_Y);
            near.closePath();
            near.fillPath();
          }
          near.setScrollFactor(0.3);

          this.groundGroup = this.physics.add.staticGroup();
          var segs = [], x = -200;
          for (var k = 0; k < 22; k++) {
            var segW = 520 + Math.random() * 160;
            segs.push([x, segW]);
            PITS.push({ x: x + segW, w: PIT_W });
            x += segW + PIT_W;
          }
          segs.forEach(function (s) { self.makeGround(s[0], s[1]); });
          this.makeGround(x, 1200);

          /* 角色：bunny1（120×201，缩到约 48×80）*/
          var texKey = this.textures.exists('b_stand') ? 'b_stand' : null;
          if (texKey) {
            this.hero = this.physics.add.sprite(140, GROUND_Y - 44, texKey);
            this.hero.setScale(0.40);          /* 120×201 → 48×80 */
            this.hero.setSize(88, 190);        /* 用原图坐标设碰撞盒（比贴图小一圈）*/
            this.hero.body.setOffset(16, 8);
          } else {
            /* 贴图没加载到时退回到手画方块，保证能玩 */
            var pg = this.add.graphics();
            pg.fillStyle(0x3ddc97, 1);
            pg.fillRoundedRect(3, 0, 40, 54, 12);
            pg.fillStyle(0x0b0e14, 1);
            pg.fillCircle(34, 20, 4.6);
            pg.generateTexture('rhero', 46, 70);
            pg.destroy();
            this.hero = this.physics.add.sprite(140, GROUND_Y - 38, 'rhero');
          }
          this.hero.body.setGravityY(GRAV_UP);
          this.physics.add.collider(this.hero, this.groundGroup);

          this.physics.world.setBounds(0, -400, x + 1600, 1400);
          this.cameras.main.setBounds(0, 0, x + 1600, hostH);
          this.cameras.main.startFollow(this.hero, true, 0.12, 0.12, -hostW * 0.24, 0);

          this.time.addEvent({
            delay: 90, loop: true, callback: function () {
              if (self.hero.y > GROUND_Y + 160) { self.fallInPit(); return; }
              if (self.answered && !self.falling) {
                var cur = null;
                for (var i2 = 0; i2 < PITS.length; i2++) {
                  if (PITS[i2].x + PITS[i2].w > self.hero.x) { cur = PITS[i2]; break; }
                }
                if (cur) {
                  var dist = cur.x - self.hero.x;
                  var pitKey = PITS.indexOf(cur);
                  /* 每个坑只问一次：问过的不再问，否则答完会立刻重复出题，
                     角色就永远停在原地（这是之前"卡住"的真正原因）。 */
                  /* 收紧到「快到起跳点」才出题。
                     以前是 380px，角色一出发就在范围内，看起来像起跑就卡住。 */
                  if (dist <= TAKE_OFF + 18 && dist > 6 && !ASKED[pitKey] &&
                      !document.getElementById('rnPick').children.length) {
                    ASKED[pitKey] = true;
                    /* 先跳起来，再在空中停住出题 —— 比站在原地更有张力 */
                    if (self.hero.body && self.hero.body.enable) {
                      self.hero.setVelocityY(JUMP_V);
                      self.airHover = true;
                      self.hero.body.setAllowGravity(false);
                      self.hero.setVelocityY(0);
                      /* 悬停时的心跳：视听上的紧张感，不扣时间 */
                      if (!HEARTBEAT) {
                        HEARTBEAT = setInterval(function () { sfx('heartbeat'); }, 550);
                      }
                    }
                    self.askNext();
                  }
                }
              }
            }
          });

          this.hero.setVelocityX(SPEED);
        },

        makeGround: function (x, w) {
          var g = this.add.graphics();
          g.fillStyle(0x2b2418, 1);
          g.fillRect(x, GROUND_Y + 12, w, hostH - GROUND_Y + 200);
          g.fillStyle(0x3f6b3a, 1);
          g.fillRect(x, GROUND_Y, w, 12);
          g.fillStyle(0x57964d, 1);
          g.fillRect(x, GROUND_Y, w, 3);
          g.lineStyle(2, 0x6cb85e, 0.8);
          for (var gx = x + 6; gx < x + w - 4; gx += 18) {
            g.beginPath(); g.moveTo(gx, GROUND_Y); g.lineTo(gx + 2, GROUND_Y - 5); g.strokePath();
          }
          g.fillStyle(0x141d26, 1);
          g.fillRect(x, GROUND_Y, 2, hostH - GROUND_Y + 200);
          g.fillRect(x + w - 2, GROUND_Y, 2, hostH - GROUND_Y + 200);

          /* 用真实地面贴图平铺（ground_grass 380×94，横向重复）*/
          if (this.textures.exists('ground')) {
            var gh = 94, scale = 0.9;
            var tile = this.add.tileSprite(x, GROUND_Y, w, gh * scale, 'ground')
              .setOrigin(0, 0).setDepth(-5);
            tile.tileScaleX = scale;
            tile.tileScaleY = scale;
          }

          var body = this.add.rectangle(x + w / 2, GROUND_Y + (hostH - GROUND_Y + 200) / 2,
            w, hostH - GROUND_Y + 200, 0x000000, 0);
          this.physics.add.existing(body, true);
          this.groundGroup.add(body);
        },

        fallInPit: function () {
          if (this.falling) return;
          this.airHover = false;
          if (this.hero && this.hero.body) this.hero.body.setAllowGravity(true);
          if (this.pass > 0) {
            var pitNow = null;
            for (var i = 0; i < PITS.length; i++) {
              if (PITS[i].x + PITS[i].w > this.hero.x - 60) { pitNow = PITS[i]; break; }
            }
            if (pitNow) {
              this.hero.setPosition(pitNow.x + pitNow.w + 30, GROUND_Y - 40);
              this.hero.setVelocity(SPEED, 0);
              this.pass = 0;
              this.flash('跳过去了', '#3ddc97');
              return;
            }
          }
          this.falling = true;
          if (HEARTBEAT) { clearInterval(HEARTBEAT); HEARTBEAT = null; }

          /* 记下掉进的是哪个坑 —— 复活要放在它对面，不能回起点 */
          this.fellInto = -1;
          for (var fp = 0; fp < PITS.length; fp++) {
            var pp = PITS[fp];
            if (this.hero.x >= pp.x - 20 && this.hero.x <= pp.x + pp.w + 40) {
              this.fellInto = fp;
              break;
            }
          }

          lives--;
          var hh = '';
          for (var h2 = 0; h2 < LIVES; h2++) hh += (h2 < lives ? '♥' : '♡');
          document.getElementById('rnHearts').textContent = hh;
          /* 掉坑的震动比答对重一倍、长一倍 —— 失败该有失败的份量 */
          this.cameras.main.shake(260, 0.009);
          this.flash('掉下去了', '#ff5c6c');
          sfx('fall');
          this.hero.setVelocityX(0);
          this.hero.body.enable = false;
          var self = this;
          setTimeout(function () { self.respawn(); }, 800);
        },

        respawn: function () {
          var self = this;
          this.falling = false;
          if (lives <= 0) {
            this.flash('三条命用完了', '#ff5c6c');
            setTimeout(function () {
              if (ctx && ctx.finish) ctx.finish('酷跑：掉坑 3 次，得分 ' + SCORE);
            }, 1200);
            return;
          }
          /* 复活点：掉进去的那个坑的对面。
             以前是「找 hero 右边最近的坑」，但掉坑时 hero 在坑里面，
             条件不成立就退回起点 140，于是又跑向同一个坑。 */
          var target = 140;
          if (this.fellInto >= 0 && PITS[this.fellInto]) {
            target = PITS[this.fellInto].x + PITS[this.fellInto].w + 40;
          } else {
            var hx = this.hero.x;
            for (var rp = 0; rp < PITS.length; rp++) {
              if (PITS[rp].x + PITS[rp].w < hx) target = PITS[rp].x + PITS[rp].w + 40;
            }
          }
          this.fellInto = -1;
          this.hero.body.enable = true;
          this.hero.setPosition(target, GROUND_Y - 40);
          this.hero.setVelocity(SPEED, 0);
          this.answered = true;
          this.pass = 0;
          STOPPED = false;
          HITSTOP = 0;
          this.airHover = false;
          if (this.hero.body) this.hero.body.setAllowGravity(true);
          if (window.__dbg) console.log('[D] 复活到 x=' + target);
        },

        /* 悬停时的紧张感：四边红色脉动，越久越快 */
        drawHoverPulse: function () {
          if (!this.pulseFx) {
            this.pulseFx = this.add.graphics();
            this.pulseFx.setScrollFactor(0);
            this.pulseFx.setDepth(70);
          }
          var g = this.pulseFx;
          g.clear();
          if (!this.airHover) return;
          PULSE += 0.06;
          var a = 0.16 + Math.sin(PULSE) * 0.14;      /* 0.02 ~ 0.30 */
          if (a < 0.04) a = 0.04;
          g.lineStyle(6, 0xff5c6c, a);
          g.strokeRect(3, 3, hostW - 6, hostH - 6);
          g.lineStyle(2, 0xffc857, Math.max(0.05, a * 0.6));
          g.strokeRect(10, 10, hostW - 20, hostH - 20);
        },

        /* 头顶的蓄力条：走满就跳 */
        chargeFxClear: function () {
          CHARGE = 0; CHARGE_OK = false; CHARGE_BAD = false;
          if (this.chargeFx) this.chargeFx.clear();
        },

        drawCharge: function () {
          if (!this.chargeFx) {
            this.chargeFx = this.add.graphics();
            this.chargeFx.setDepth(80);
          }
          var g = this.chargeFx;
          g.clear();
          if (!this.airHover && !CHARGE_OK && !CHARGE_BAD) return;
          if (!this.hero) return;

          var cw = 54, ch = 8;
          var cx = this.hero.x - cw / 2;
          var cy = this.hero.y - 58;

          /* 外框 */
          g.lineStyle(2, 0xffffff, 0.55);
          g.strokeRect(cx - 2, cy - 2, cw + 4, ch + 4);

          /* 底色 */
          g.fillStyle(0x0b0e14, 0.75);
          g.fillRect(cx, cy, cw, ch);

          /* 填充 */
          var col = CHARGE_BAD ? 0xff5c6c : (CHARGE >= 1 ? 0xffc857 : 0x3ddc97);
          g.fillStyle(col, 1);
          g.fillRect(cx, cy, cw * Math.max(0, Math.min(1, CHARGE)), ch);

          /* 满了再加一道白光 */
          if (CHARGE >= 1 && !CHARGE_BAD) {
            g.lineStyle(2, 0xffffff, 0.9);
            g.strokeRect(cx - 4, cy - 4, cw + 8, ch + 8);
          }
        },

        slowTint: function () {
          if (!this.tintFx) {
            this.tintFx = this.add.graphics();
            this.tintFx.setScrollFactor(0);
            this.tintFx.setDepth(60);
          }
          var g = this.tintFx;
          g.clear();
          g.fillStyle(0x5bb8ff, 0.10);
          g.fillRect(0, 0, hostW, hostH);
          g.lineStyle(3, 0x8fd4ff, 0.45);
          g.strokeRect(2, 2, hostW - 4, hostH - 4);
        },

        clearTint: function () {
          if (this.tintFx) this.tintFx.clear();
        },

        flash: function (text, color) {
          var m = document.getElementById('rnMsg');
          if (!m) return;
          m.textContent = text;
          m.style.color = color;
          m.style.opacity = '1';
          setTimeout(function () { m.style.opacity = '0'; }, 700);
        },

        askNext: function () {
          var self = this;
          this.answered = false;
          if (window.__dbg) console.log('[D] 出题');
          var pool = (ctx.dict || []).filter(function (w) { return /^[A-Za-z]{3,10}$/.test(w.name); });
          if (!pool.length) return;
          /* 有预读的词就用它，没有才现抽 */
          curWord = NEXT_WORD || pool[Math.random() * pool.length | 0];
          NEXT_WORD = null;
          var name = curWord.name;
          var hi = 1 + (Math.random() * (name.length - 1) | 0);
          var blank = name[hi];

          var shown = name.split('').map(function (c, i) { return i === hi ? '_' : c; }).join('');
          document.getElementById('rnWord').innerHTML =
            '<div style="font-size:2.4vmin;color:#8794a7;font-weight:700">' +
            ((curWord.trans && curWord.trans[0]) || '') + '</div>' +
            '<div style="font-size:4.2vmin;letter-spacing:.3vmin">' + shown + '</div>';

          var opts = [blank.toLowerCase()];
          var alpha = 'abcdefghijklmnopqrstuvwxyz';
          var guard = 0;
          while (opts.length < 4 && guard++ < 60) {
            var c2 = alpha[Math.random() * 26 | 0];
            if (opts.indexOf(c2) < 0) opts.push(c2);
          }
          for (var i = opts.length - 1; i > 0; i--) {
            var j = Math.random() * (i + 1) | 0;
            var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
          }

          var box = document.getElementById('rnPick');
          box.innerHTML = '';
          opts.forEach(function (o) {
            var b = document.createElement('div');
            b.textContent = o;
            b.style.cssText = 'min-width:13vmin;height:13vmin;display:flex;align-items:center;' +
              'justify-content:center;border-radius:2.2vmin;background:rgba(29,36,46,.92);' +
              'border:2.5px solid #5bb8ff;font-size:6vmin;font-weight:900;color:#eef3f9';
            b.onclick = function () { self.answer(o === blank.toLowerCase(), blank, b); };
            box.appendChild(b);
          });
          this.pass = 0;
          paintScore();
          STOPPED = true;      /* 出题 → 整个人停住，想多久都行 */
          sfx('slow');
        },

        /* 预读：只显示词和释义，不出选项。
           调这个的时机是「答完一题、角色落地」之后。 */
        peekNext: function () {
          var pool = (ctx.dict || []).filter(function (w) { return /^[A-Za-z]{3,10}$/.test(w.name); });
          if (!pool.length) return;
          NEXT_WORD = pool[Math.random() * pool.length | 0];
          var w = NEXT_WORD;
          var box = document.getElementById('rnWord');
          if (!box) return;
          box.innerHTML =
            '<div style="font-size:2.4vmin;color:#8794a7;font-weight:700">' +
            ((w.trans && w.trans[0]) || '') + '</div>' +
            '<div style="font-size:4.2vmin;letter-spacing:.3vmin;color:#c9d4e2">' +
            w.name + '</div>';
          if (window.__dbg) console.log('[D] 预读 ' + w.name);
        },

        answer: function (ok, blank, el) {
          if (this.answered) return;
          this.answered = true;
          STOPPED = false;     /* 答完 → 恢复移动 */
          if (HEARTBEAT) { clearInterval(HEARTBEAT); HEARTBEAT = null; }

          /* 恢复重力：悬停结束，该飞过去就飞，该掉就掉 */
          if (this.airHover) {
            this.airHover = false;
            if (this.hero.body) this.hero.body.setAllowGravity(true);
          }

          /* 答完立刻预读下一个词：落地就能看到，不用等到坑前 */
          this.peekNext();

          /* 蓄力闪一下再清掉（答对金色、答错红色）*/
          var _cs = this;
          setTimeout(function () { _cs.chargeFxClear && _cs.chargeFxClear(); }, 220);
          if (window.__dbg) console.log('[D] 答完，恢复移动');

          if (ok) {
            el.style.borderColor = '#3ddc97';
            el.style.background = 'rgba(61,220,151,.3)';
            var nextIdx = -1;
            for (var i = 0; i < PITS.length; i++) {
              if (PITS[i].x + PITS[i].w > this.hero.x) { nextIdx = i; break; }
            }
            if (nextIdx >= 0) this.pass = 1;
            sfx('right');
            CHARGE = 1; CHARGE_OK = true;

            /* 连对倍率：答对就涨连对，分数按当前倍率加 */
            STREAK++;
            var gain = Math.round(10 * mult(STREAK));
            SCORE += gain;
            paintScore();
            this.flash('+' + gain + (STREAK >= 3 ? ' ×' + mult(STREAK).toFixed(1) : ''), '#3ddc97');

            /* ── hit stop：答对那一下，速度归零 70 毫秒 ──
               不用 physics.world.pause() —— 实测它不仅会卡住，
               还可能和慢放叠加，导致 resume 不生效。
               现在改成 HITSTOP 计时，每帧算速度，不存在忘了恢复的状态。 */
            this.cameras.main.shake(140, 0.004);
            HITSTOP = 0.07;
            if (curWord) ctx.onResult(curWord.name, true, 2);
            this.flash('✓', '#3ddc97');
          } else {
            el.style.borderColor = '#ff5c6c';
            el.style.background = 'rgba(255,92,108,.3)';
            this.pass = 0;
            sfx('wrong');
            CHARGE_BAD = true;
            STREAK = 0;          /* 答错清零，倍率归 1 */
            paintScore();
            if (curWord) ctx.onResult(curWord.name, false, 0);
            this.flash('✗ ' + blank.toUpperCase(), '#ff5c6c');
          }
          document.getElementById('rnPick').innerHTML = '';
        },

        update: function (time, delta) {
          var dt = Math.min(0.05, delta / 1000);
          if (this.falling || !this.hero.body || !this.hero.body.enable) return;

          if (HITSTOP > 0) HITSTOP = Math.max(0, HITSTOP - dt);

          /* 悬停时蓄力：0.8 秒走满，满了就停 */
          if (this.airHover && !CHARGE_OK && !CHARGE_BAD) {
            CHARGE = Math.min(1, CHARGE + dt / 0.8);
          }
          var wantSpeed = (STOPPED || HITSTOP > 0) ? 0
                        : (this.pass > 0 ? SPEED * 1.75 : SPEED);

          /* 跑动换帧：站着 → walk1/walk2 交替；跳起来 → jump */
          if (this.textures.exists('b_walk1')) {
            var onG = this.hero.body.blocked.down || this.hero.body.touching.down;
            if (!onG) {
              if (this.hero.texture.key !== 'b_jump') this.hero.setTexture('b_jump');
            } else if (wantSpeed === 0) {
              if (this.hero.texture.key !== 'b_stand') this.hero.setTexture('b_stand');
            } else {
              this.walkT = (this.walkT || 0) + dt;
              if (this.walkT > 0.14) {
                this.walkT = 0;
                this.hero.setTexture(this.hero.texture.key === 'b_walk1' ? 'b_walk2' : 'b_walk1');
              }
            }
          }
          if (this.hero.body.velocity.x < wantSpeed - 10) this.hero.setVelocityX(wantSpeed);
          else if (this.hero.body.velocity.x > wantSpeed + 10) this.hero.setVelocityX(wantSpeed);

          /* 固定起跳点 */
          if (this.pass > 0) {
            var nextIdx = -1;
            for (var i = 0; i < PITS.length; i++) {
              if (PITS[i].x + PITS[i].w > this.hero.x) { nextIdx = i; break; }
            }
            if (nextIdx >= 0) {
              var pit = PITS[nextIdx];
              var jumpX = pit.x - TAKE_OFF;
              if (this.hero.x >= jumpX && this.hero.x < jumpX + 26 &&
                  (this.hero.body.blocked.down || this.hero.body.touching.down)) {
                this.hero.setVelocityY(JUMP_V);
                sfx('jump');

                /* ── 起跳慢放（子弹时间）──
                   只对"答对后这一跳"生效。
                   physics.world.timeScale 值越大越慢：2.6 ≈ 慢 2.6 倍。 */
                /* 起跳的"慢放感"只用视觉做，不改物理时间。
                   改 physics.world.timeScale 实测会和 hit stop 打架。 */
                if (!this.slowed) {
                  this.slowed = true;
                  var _sc = this;
                  try {
                    this.cameras.main.zoomTo(1.07, 140, 'Sine.easeOut');
                    this.slowTint();
                  } catch (e) {}
                  setTimeout(function () {
                    try {
                      _sc.cameras.main.zoomTo(1.0, 300, 'Sine.easeOut');
                      _sc.clearTint();
                    } catch (e) {}
                    _sc.slowed = false;
                  }, 320);
                }
              }
            }
          }
          this.drawHoverPulse();
    this.drawCharge();
        }
      });

      GAME_INST = new Phaser.Game({
        type: Phaser.CANVAS,
        parent: 'rnHost',
        width: hostW,
        height: hostH,
        backgroundColor: '#0b0e14',
        physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
        /* 关掉 Phaser 自己的输入系统。
           它会全局监听 pointer 事件并可能阻止冒泡，
           导致外层的 DOM 答题按钮点不动 —— 这是整合版按键失效的原因。 */
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scene: [MainScene]
      });

      return {
        destroy: function () {
          try { if (GAME_INST) { GAME_INST.destroy(true); GAME_INST = null; } } catch (e) {}
        }
      };
    }
  });
})();
