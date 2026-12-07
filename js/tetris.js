/*!
 * Tetris — core game logic.
 *
 * Pure, DOM-free and deterministic (seeded RNG), so the rules can be unit
 * tested under Node while the same file drives the browser game.
 *
 * Works both as a classic <script> (exposes `window.Tetris`) and CommonJS.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Tetris = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var COLS = 10;
  var ROWS = 20;

  /** Spawn orientation (SRS state 0). 1 = filled cell. */
  var SHAPES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
    O: [
      [0, 0, 0, 0],
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
  };

  var COLORS = {
    I: '#2dd4ff',
    J: '#4a7dff',
    L: '#ff9f43',
    O: '#ffd93d',
    S: '#34d399',
    T: '#b47cff',
    Z: '#ff5c7a',
  };

  var TYPES = Object.keys(SHAPES);

  function rotateCW(matrix) {
    var n = matrix.length;
    var out = [];
    for (var y = 0; y < n; y++) out.push(new Array(n).fill(0));
    for (var y2 = 0; y2 < n; y2++) {
      for (var x = 0; x < n; x++) out[x][n - 1 - y2] = matrix[y2][x];
    }
    return out;
  }

  /**
   * Pre-compute the four rotation states of every piece plus its spawn offset.
   * Rotating the spawn matrix clockwise reproduces the SRS rotation states.
   */
  var PIECES = {};
  TYPES.forEach(function (type) {
    var states = [SHAPES[type]];
    for (var i = 1; i < 4; i++) states.push(rotateCW(states[i - 1]));

    var cells = states.map(function (m) {
      var list = [];
      for (var y = 0; y < m.length; y++) {
        for (var x = 0; x < m.length; x++) if (m[y][x]) list.push([x, y]);
      }
      return list;
    });

    var minY = Math.min.apply(
      null,
      cells[0].map(function (c) {
        return c[1];
      })
    );

    PIECES[type] = {
      type: type,
      color: COLORS[type],
      size: states[0].length,
      matrices: states,
      rotations: cells,
      spawnX: Math.floor((COLS - states[0].length) / 2),
      spawnY: -minY,
    };
  });

  /**
   * SRS wall kicks. Offsets are [dx, dy] with y pointing DOWN (screen space);
   * the classic tables use y-up, so the sign of dy is flipped here.
   */
  var JLSTZ_KICKS = {
    '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  };

  var I_KICKS = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  };

  var O_KICKS = { '0>0': [[0, 0]] };

  /** Milliseconds per gravity step, indexed by level - 1. */
  var GRAVITY = [
    800, 717, 633, 550, 467, 383, 300, 217, 133, 100,
    83, 67, 50, 42, 33, 28, 23, 18, 15, 12,
  ];

  var LOCK_DELAY = 500;
  var MAX_LOCK_RESETS = 15;
  var MAX_LEVEL = GRAVITY.length;
  var LINE_SCORES = [0, 100, 300, 500, 800];

  /** Small, fast, seedable PRNG (mulberry32). */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rng) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function emptyRow() {
    return new Array(COLS).fill(null);
  }

  function Game(options) {
    options = options || {};
    this.startLevel = Math.max(1, Math.min(MAX_LEVEL, options.startLevel || 1));
    this.rng = options.rng || mulberry32(options.seed != null ? options.seed : (Date.now() >>> 0));
    this.reset();
  }

  Game.prototype.reset = function () {
    this.board = [];
    for (var y = 0; y < ROWS; y++) this.board.push(emptyRow());

    this.bag = [];
    this.queue = [];
    for (var i = 0; i < 5; i++) this.queue.push(this.nextFromBag());

    this.current = null;
    this.holdType = null;
    this.canHold = true;

    this.score = 0;
    this.lines = 0;
    this.level = this.startLevel;
    this.combo = -1;

    this.state = 'ready'; // ready | playing | paused | over
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.stats = { pieces: 0, lines: 0 };
  };

  Game.prototype.start = function () {
    this.reset();
    this.state = 'playing';
    this.spawn();
    return this;
  };

  Game.prototype.nextFromBag = function () {
    if (this.bag.length === 0) this.bag = shuffle(TYPES, this.rng);
    return this.bag.pop();
  };

  /**
   * Activate the next piece. Returns false (and ends the game) when the spawn
   * position is already blocked — the standard top-out condition.
   */
  Game.prototype.spawn = function (forcedType) {
    var type = forcedType || this.queue.shift();
    if (!forcedType) this.queue.push(this.nextFromBag());

    var meta = PIECES[type];
    this.current = { type: type, rot: 0, x: meta.spawnX, y: meta.spawnY };
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.canHold = true;
    this.stats.pieces += 1;

    if (this.collides(type, meta.spawnX, meta.spawnY, 0)) {
      this.current = null;
      this.state = 'over';
      return false;
    }
    return true;
  };

  Game.prototype.collides = function (type, x, y, rot) {
    var cells = PIECES[type].rotations[rot];
    for (var i = 0; i < cells.length; i++) {
      var bx = x + cells[i][0];
      var by = y + cells[i][1];
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && this.board[by][bx]) return true;
    }
    return false;
  };

  Game.prototype.canMoveDown = function () {
    var p = this.current;
    return !!p && !this.collides(p.type, p.x, p.y + 1, p.rot);
  };

  Game.prototype.ghostY = function () {
    var p = this.current;
    if (!p) return 0;
    var y = p.y;
    while (!this.collides(p.type, p.x, y + 1, p.rot)) y++;
    return y;
  };

  /** Restart the lock-delay countdown after a move while resting on the stack. */
  Game.prototype.touchGround = function () {
    if (!this.current) return;
    if (!this.canMoveDown() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets += 1;
    }
  };

  Game.prototype.move = function (dx) {
    if (this.state !== 'playing' || !this.current) return false;
    var p = this.current;
    if (this.collides(p.type, p.x + dx, p.y, p.rot)) return false;
    p.x += dx;
    this.touchGround();
    return true;
  };

  Game.prototype.rotate = function (dir) {
    if (this.state !== 'playing' || !this.current) return false;
    var p = this.current;
    var from = p.rot;
    var to = (from + (dir > 0 ? 1 : 3)) % 4;

    var table;
    if (p.type === 'O') table = O_KICKS['0>0'];
    else if (p.type === 'I') table = I_KICKS[from + '>' + to];
    else table = JLSTZ_KICKS[from + '>' + to];
    if (!table) table = [[0, 0]];

    for (var i = 0; i < table.length; i++) {
      var dx = table[i][0];
      var dy = table[i][1];
      if (!this.collides(p.type, p.x + dx, p.y + dy, to)) {
        p.rot = to;
        p.x += dx;
        p.y += dy;
        this.touchGround();
        return true;
      }
    }
    return false;
  };

  Game.prototype.softDrop = function () {
    if (this.state !== 'playing' || !this.current) return false;
    var p = this.current;
    if (this.collides(p.type, p.x, p.y + 1, p.rot)) return false;
    p.y += 1;
    this.score += 1;
    this.dropTimer = 0;
    this.touchGround();
    return true;
  };

  Game.prototype.hardDrop = function () {
    if (this.state !== 'playing' || !this.current) return 0;
    var p = this.current;
    var target = this.ghostY();
    var dist = target - p.y;
    p.y = target;
    this.score += dist * 2;
    this.lock();
    return dist;
  };

  /** Swap the falling piece with the hold slot (once per piece). */
  Game.prototype.hold = function () {
    if (this.state !== 'playing' || !this.current || !this.canHold) return false;
    var falling = this.current.type;
    var swapped = this.holdType;
    this.holdType = falling;
    var ok = swapped ? this.spawn(swapped) : this.spawn();
    this.canHold = false;
    return ok;
  };

  Game.prototype.clearLines = function () {
    var cleared = 0;
    for (var y = ROWS - 1; y >= 0; y--) {
      var row = this.board[y];
      var full = true;
      for (var x = 0; x < COLS; x++) {
        if (!row[x]) {
          full = false;
          break;
        }
      }
      if (full) {
        this.board.splice(y, 1);
        this.board.unshift(emptyRow());
        cleared += 1;
        y += 1; // re-check the row that just moved down
      }
    }
    return cleared;
  };

  /** Merge the current piece into the board, clear lines, spawn the next. */
  Game.prototype.lock = function () {
    if (!this.current || this.state !== 'playing') return;
    var p = this.current;
    var cells = PIECES[p.type].rotations[p.rot];
    var topOut = false;

    for (var i = 0; i < cells.length; i++) {
      var bx = p.x + cells[i][0];
      var by = p.y + cells[i][1];
      if (by < 0) {
        topOut = true;
        continue;
      }
      if (by < ROWS && bx >= 0 && bx < COLS) this.board[by][bx] = p.type;
    }

    this.current = null;

    var cleared = this.clearLines();
    if (cleared > 0) {
      this.lines += cleared;
      this.stats.lines += cleared;
      this.combo += 1;
      this.score += LINE_SCORES[cleared] * this.level;
      if (this.combo > 0) this.score += 50 * this.combo * this.level;
      this.level = Math.min(MAX_LEVEL, this.startLevel + Math.floor(this.lines / 10));
    } else {
      this.combo = -1;
    }

    if (topOut) {
      this.state = 'over';
      return;
    }
    this.spawn();
  };

  Game.prototype.gravity = function () {
    return GRAVITY[Math.min(this.level, MAX_LEVEL) - 1];
  };

  /** Advance the simulation by `dt` milliseconds. */
  Game.prototype.tick = function (dt) {
    if (this.state !== 'playing' || !this.current) return;

    var g = this.gravity();
    this.dropTimer += dt;

    while (this.dropTimer >= g && this.canMoveDown()) {
      this.dropTimer -= g;
      this.current.y += 1;
      this.lockTimer = 0;
      this.lockResets = 0;
    }
    if (this.dropTimer >= g) this.dropTimer = g;

    if (!this.canMoveDown()) {
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY) {
        this.lockTimer = 0;
        this.lock();
      }
    } else {
      this.lockTimer = 0;
    }
  };

  Game.prototype.pause = function () {
    if (this.state === 'playing') {
      this.state = 'paused';
      return true;
    }
    return false;
  };

  Game.prototype.resume = function () {
    if (this.state === 'paused') {
      this.state = 'playing';
      return true;
    }
    return false;
  };

  Game.prototype.togglePause = function () {
    return this.state === 'playing' ? this.pause() : this.resume();
  };

  return {
    COLS: COLS,
    ROWS: ROWS,
    TYPES: TYPES,
    SHAPES: SHAPES,
    COLORS: COLORS,
    PIECES: PIECES,
    LINE_SCORES: LINE_SCORES,
    LOCK_DELAY: LOCK_DELAY,
    GRAVITY: GRAVITY,
    Game: Game,
    createGame: function (options) {
      return new Game(options);
    },
  };
});
