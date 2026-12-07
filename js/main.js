/* global Tetris */
/**
 * Tetris — browser shell: canvas rendering, input, audio and UI state.
 * All rules live in js/tetris.js; this file only talks to the DOM.
 */
(function () {
  'use strict';

  var T = window.Tetris;
  var COLS = T.COLS;
  var ROWS = T.ROWS;
  var CELL = 30;
  var W = COLS * CELL;
  var H = ROWS * CELL;

  var NEXT_W = 120;
  var NEXT_H = 300;
  var HOLD_W = 120;
  var HOLD_H = 110;

  var boardCanvas = document.getElementById('board');
  var nextCanvas = document.getElementById('next');
  var holdCanvas = document.getElementById('hold');
  var boardCtx = boardCanvas.getContext('2d');
  var nextCtx = nextCanvas.getContext('2d');
  var holdCtx = holdCanvas.getContext('2d');

  var el = {
    score: document.getElementById('score'),
    best: document.getElementById('best'),
    lines: document.getElementById('lines'),
    level: document.getElementById('level'),
    overlay: document.getElementById('overlay'),
    overlaySub: document.getElementById('overlay-sub'),
    overlayTitle: document.getElementById('overlay-title'),
    overlayText: document.getElementById('overlay-text'),
    overlayBtn: document.getElementById('overlay-btn'),
    soundBtn: document.getElementById('sound-btn'),
    pauseBtn: document.getElementById('pause-btn'),
    touch: document.getElementById('touch'),
  };

  /* ------------------------------------------------------------------ */
  /* Canvas setup                                                        */
  /* ------------------------------------------------------------------ */

  function setupCanvas(canvas, ctx, w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setupCanvas(boardCanvas, boardCtx, W, H);
  setupCanvas(nextCanvas, nextCtx, NEXT_W, NEXT_H);
  setupCanvas(holdCanvas, holdCtx, HOLD_W, HOLD_H);

  /* ------------------------------------------------------------------ */
  /* Drawing helpers                                                     */
  /* ------------------------------------------------------------------ */

  function clampByte(v) {
    return Math.max(0, Math.min(255, v));
  }

  /** Lighten (amount > 0) or darken (amount < 0) a #rrggbb colour. */
  function adjust(hex, amount) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255;
    var g = (n >> 8) & 255;
    var b = n & 255;
    if (amount >= 0) {
      r += (255 - r) * amount;
      g += (255 - g) * amount;
      b += (255 - b) * amount;
    } else {
      r *= 1 + amount;
      g *= 1 + amount;
      b *= 1 + amount;
    }
    return (
      'rgb(' + Math.round(clampByte(r)) + ',' + Math.round(clampByte(g)) + ',' + Math.round(clampByte(b)) + ')'
    );
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBlock(ctx, px, py, size, color, options) {
    options = options || {};
    var gap = Math.max(1, size * 0.06);
    var x = px + gap;
    var y = py + gap;
    var s = size - gap * 2;
    var r = Math.max(3, size * 0.18);

    if (options.ghost) {
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = color;
      roundRect(ctx, x, y, s, s, r);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      roundRect(ctx, x + 1, y + 1, s - 2, s - 2, r);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.save();
    if (options.glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = size * 0.45;
    }
    var grad = ctx.createLinearGradient(x, y, x + s, y + s);
    grad.addColorStop(0, adjust(color, 0.5));
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, adjust(color, -0.3));
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, s, s, r);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, x + s * 0.14, y + s * 0.12, s * 0.72, s * 0.22, r * 0.7);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1;
    roundRect(ctx, x + 0.5, y + 0.5, s - 1, s - 1, r);
    ctx.stroke();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Renderers                                                           */
  /* ------------------------------------------------------------------ */

  function drawGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 160, 255, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = 1; x < COLS; x++) {
      ctx.moveTo(x * CELL + 0.5, 0);
      ctx.lineTo(x * CELL + 0.5, H);
    }
    for (var y = 1; y < ROWS; y++) {
      ctx.moveTo(0, y * CELL + 0.5);
      ctx.lineTo(W, y * CELL + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  }

  function renderBoard() {
    var ctx = boardCtx;
    ctx.clearRect(0, 0, W, H);

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(10, 16, 34, 0.96)');
    bg.addColorStop(1, 'rgba(6, 10, 22, 0.96)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawGrid(ctx);

    var board = game.board;
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var type = board[y][x];
        if (type) drawBlock(ctx, x * CELL, y * CELL, CELL, T.COLORS[type]);
      }
    }

    var cur = game.current;
    if (!cur) return;

    var meta = T.PIECES[cur.type];
    var cells = meta.rotations[cur.rot];
    var ghost = game.ghostY();

    if (ghost > cur.y) {
      for (var i = 0; i < cells.length; i++) {
        var gy = ghost + cells[i][1];
        if (gy < 0) continue;
        drawBlock(ctx, (cur.x + cells[i][0]) * CELL, gy * CELL, CELL, meta.color, { ghost: true });
      }
    }

    for (var j = 0; j < cells.length; j++) {
      var py = cur.y + cells[j][1];
      if (py < 0) continue;
      drawBlock(ctx, (cur.x + cells[j][0]) * CELL, py * CELL, CELL, meta.color, { glow: true });
    }
  }

  /** Draw one piece centred inside the rect (x, y, w, h). */
  function drawPreview(ctx, x, y, w, h, type) {
    ctx.clearRect(x, y, w, h);
    if (!type) return;

    var cells = T.PIECES[type].rotations[0];
    var minX = Infinity;
    var maxX = -Infinity;
    var minY = Infinity;
    var maxY = -Infinity;
    var i;
    for (i = 0; i < cells.length; i++) {
      minX = Math.min(minX, cells[i][0]);
      maxX = Math.max(maxX, cells[i][0]);
      minY = Math.min(minY, cells[i][1]);
      maxY = Math.max(maxY, cells[i][1]);
    }

    var bw = maxX - minX + 1;
    var bh = maxY - minY + 1;
    var size = Math.min(22, (w - 18) / bw, (h - 18) / bh);
    var ox = x + (w - bw * size) / 2 - minX * size;
    var oy = y + (h - bh * size) / 2 - minY * size;

    for (i = 0; i < cells.length; i++) {
      drawBlock(ctx, ox + cells[i][0] * size, oy + cells[i][1] * size, size, T.COLORS[type]);
    }
  }

  function renderPreviews() {
    holdCtx.clearRect(0, 0, HOLD_W, HOLD_H);
    if (game.holdType) {
      holdCtx.save();
      if (!game.canHold) holdCtx.globalAlpha = 0.45;
      drawPreview(holdCtx, 0, 0, HOLD_W, HOLD_H, game.holdType);
      holdCtx.restore();
    }

    nextCtx.clearRect(0, 0, NEXT_W, NEXT_H);
    for (var i = 0; i < 3; i++) {
      drawPreview(nextCtx, 0, i * (NEXT_H / 3), NEXT_W, NEXT_H / 3, game.queue[i]);
    }
  }

  /* ------------------------------------------------------------------ */
  /* HUD + overlay                                                       */
  /* ------------------------------------------------------------------ */

  var BEST_KEY = 'tetris.best.v1';
  var MUTE_KEY = 'tetris.muted.v1';

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (err) {
      /* private mode / disabled storage — ignore */
    }
  }

  var best = Number(readStorage(BEST_KEY)) || 0;
  var hud = { score: -1, best: -1, lines: -1, level: -1 };

  function renderHud() {
    if (hud.score !== game.score) {
      hud.score = game.score;
      el.score.textContent = String(game.score);
    }
    var bestShown = Math.max(best, game.score);
    if (hud.best !== bestShown) {
      hud.best = bestShown;
      el.best.textContent = String(bestShown);
    }
    if (hud.lines !== game.lines) {
      hud.lines = game.lines;
      el.lines.textContent = String(game.lines);
    }
    if (hud.level !== game.level) {
      hud.level = game.level;
      el.level.textContent = String(game.level);
    }
  }

  var overlayKind = null;

  function showOverlay(kind) {
    overlayKind = kind;
    el.overlay.classList.remove('is-hidden');

    if (kind === 'ready') {
      el.overlaySub.textContent = '准备好了吗';
      el.overlayTitle.textContent = '俄罗斯方块';
      el.overlayText.innerHTML = '← → 移动 · ↑ 旋转 · 空格 瞬降<br>C 暂存 · P 暂停';
      el.overlayBtn.textContent = '开始游戏';
    } else if (kind === 'paused') {
      el.overlaySub.textContent = 'PAUSED';
      el.overlayTitle.textContent = '已暂停';
      el.overlayText.textContent = '按 P 或点击下方按钮继续';
      el.overlayBtn.textContent = '继续游戏';
    } else if (kind === 'over') {
      el.overlaySub.textContent = 'GAME OVER';
      el.overlayTitle.textContent = '游戏结束';
      el.overlayText.innerHTML = '本局得分 <b>' + game.score + '</b>';
      el.overlayBtn.textContent = '再来一局';
    }
  }

  function hideOverlay() {
    overlayKind = null;
    el.overlay.classList.add('is-hidden');
  }

  function updatePauseButton() {
    var paused = game.state === 'paused';
    el.pauseBtn.textContent = paused ? '▶' : '⏸';
    el.pauseBtn.setAttribute('aria-label', paused ? '继续' : '暂停');
    el.pauseBtn.setAttribute('title', paused ? '继续 (P)' : '暂停 (P)');
  }

  /* ------------------------------------------------------------------ */
  /* Sound                                                               */
  /* ------------------------------------------------------------------ */

  var Sound = (function () {
    var ctx = null;
    var muted = readStorage(MUTE_KEY) === '1';

    function audio() {
      if (muted) return null;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        if (!ctx) ctx = new AC();
        if (ctx.state === 'suspended' && ctx.resume) {
          var resuming = ctx.resume();
          if (resuming && resuming.catch) resuming.catch(function () {});
        }
      } catch (err) {
        return null;
      }
      return ctx;
    }

    function tone(freq, duration, type, volume, delay) {
      var ac = audio();
      if (!ac) return;
      var t0 = ac.currentTime + (delay || 0);
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume || 0.04, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    }

    return {
      move: function () {
        tone(220, 0.05, 'square', 0.025);
      },
      rotate: function () {
        tone(400, 0.06, 'triangle', 0.03);
      },
      lock: function () {
        tone(140, 0.08, 'sawtooth', 0.035);
      },
      clear: function (count) {
        for (var i = 0; i < count; i++) tone(520 + i * 130, 0.14, 'square', 0.035, i * 0.055);
      },
      over: function () {
        for (var i = 0; i < 4; i++) tone(420 - i * 80, 0.24, 'sawtooth', 0.04, i * 0.14);
      },
      isMuted: function () {
        return muted;
      },
      toggle: function () {
        muted = !muted;
        writeStorage(MUTE_KEY, muted ? '1' : '0');
        return muted;
      },
    };
  })();

  function renderSoundButton() {
    var muted = Sound.isMuted();
    el.soundBtn.textContent = muted ? '🔇' : '🔊';
    el.soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    el.soundBtn.setAttribute('aria-label', muted ? '开启音效' : '关闭音效');
    el.soundBtn.setAttribute('title', muted ? '开启音效' : '关闭音效');
  }

  /* ------------------------------------------------------------------ */
  /* Game state                                                          */
  /* ------------------------------------------------------------------ */

  var game = new T.Game();

  function startGame() {
    game.start();
    hud.score = -1;
    hideOverlay();
    updatePauseButton();
  }

  function togglePause() {
    if (game.state === 'playing') {
      game.pause();
      showOverlay('paused');
    } else if (game.state === 'paused') {
      game.resume();
      hideOverlay();
    }
    updatePauseButton();
  }

  function handleGameOver() {
    if (game.score > best) {
      best = game.score;
      writeStorage(BEST_KEY, String(best));
    }
    Sound.over();
    showOverlay('over');
    updatePauseButton();
  }

  function action(name) {
    if (game.state === 'ready' || game.state === 'over') {
      if (name === 'start' || name === 'drop') startGame();
      return;
    }
    if (name === 'restart') {
      startGame();
      return;
    }
    if (name === 'pause') {
      togglePause();
      return;
    }
    if (game.state !== 'playing') return;

    switch (name) {
      case 'left':
        if (game.move(-1)) Sound.move();
        break;
      case 'right':
        if (game.move(1)) Sound.move();
        break;
      case 'down':
        if (game.softDrop()) Sound.move();
        break;
      case 'cw':
        if (game.rotate(1)) Sound.rotate();
        break;
      case 'ccw':
        if (game.rotate(-1)) Sound.rotate();
        break;
      case 'drop':
        Sound.lock();
        game.hardDrop();
        break;
      case 'hold':
        if (game.hold()) Sound.rotate();
        break;
      default:
        break;
    }
  }

  var KEY_ACTIONS = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowDown: 'down',
    ArrowUp: 'cw',
    ' ': 'drop',
    Enter: 'start',
    x: 'cw',
    X: 'cw',
    z: 'ccw',
    Z: 'ccw',
    Control: 'ccw',
    c: 'hold',
    C: 'hold',
    Shift: 'hold',
    p: 'pause',
    P: 'pause',
    Escape: 'pause',
    r: 'restart',
    R: 'restart',
  };

  var NO_REPEAT = { start: 1, drop: 1, hold: 1, pause: 1, restart: 1 };

  window.addEventListener('keydown', function (e) {
    var target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    var name = KEY_ACTIONS[e.key];
    if (!name) return;

    if (e.key === ' ' || e.key.indexOf('Arrow') === 0 || e.key === 'Enter') e.preventDefault();
    if (e.repeat && NO_REPEAT[name]) return;
    action(name);
  });

  /* --- touch / pointer buttons ------------------------------------- */

  function bindTouchButtons() {
    var buttons = el.touch.querySelectorAll('[data-action]');
    for (var i = 0; i < buttons.length; i++) {
      (function (btn) {
        btn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          action(btn.getAttribute('data-action'));
        });
        btn.addEventListener('contextmenu', function (e) {
          e.preventDefault();
        });
      })(buttons[i]);
    }
  }

  /* --- chrome buttons ---------------------------------------------- */

  el.overlayBtn.addEventListener('click', function () {
    if (overlayKind === 'paused') togglePause();
    else startGame();
  });

  el.pauseBtn.addEventListener('click', togglePause);

  el.soundBtn.addEventListener('click', function () {
    Sound.toggle();
    renderSoundButton();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && game.state === 'playing') togglePause();
  });

  /* ------------------------------------------------------------------ */
  /* Main loop                                                           */
  /* ------------------------------------------------------------------ */

  var lastTime = 0;

  function frame(now) {
    var dt = lastTime ? Math.min(now - lastTime, 100) : 16;
    lastTime = now;

    if (game.state === 'playing') {
      var linesBefore = game.lines;
      game.tick(dt);
      if (game.lines > linesBefore) Sound.clear(game.lines - linesBefore);
      if (game.state === 'over') handleGameOver();
    }

    renderBoard();
    renderPreviews();
    renderHud();
    requestAnimationFrame(frame);
  }

  function init() {
    bindTouchButtons();
    renderSoundButton();
    updatePauseButton();
    showOverlay('ready');
    requestAnimationFrame(frame);
  }

  init();
})();
