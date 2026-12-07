'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/tetris.js');

function blankBoard() {
  return Array.from({ length: T.ROWS }, () => new Array(T.COLS).fill(null));
}

function startedGame(seed = 1) {
  const game = new T.Game({ seed });
  game.start();
  return game;
}

function rotateCW(matrix) {
  const n = matrix.length;
  const out = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) out[x][n - 1 - y] = matrix[y][x];
  }
  return out;
}

test('ships the seven tetrominoes with colours', () => {
  assert.equal(T.TYPES.length, 7);
  assert.deepEqual(T.TYPES.slice().sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
  for (const type of T.TYPES) {
    assert.match(T.COLORS[type], /^#[0-9a-f]{6}$/i);
  }
});

test('7-bag randomiser deals each piece exactly once per bag', () => {
  const game = new T.Game({ seed: 42 });
  for (let round = 0; round < 5; round++) {
    game.bag = [];
    const bag = [];
    for (let i = 0; i < 7; i++) bag.push(game.nextFromBag());
    assert.equal(new Set(bag).size, 7, `bag ${round} contains duplicates`);
    assert.deepEqual(bag.slice().sort(), T.TYPES.slice().sort());
  }
});

test('every piece has four 4-cell rotations consistent with a CW rotation', () => {
  for (const type of T.TYPES) {
    const meta = T.PIECES[type];
    assert.equal(meta.rotations.length, 4, `${type} has four states`);

    for (let i = 0; i < 4; i++) {
      assert.equal(meta.rotations[i].length, 4, `${type} state ${i} has 4 cells`);
      assert.deepEqual(meta.matrices[i], rotateCW(meta.matrices[(i + 3) % 4]));
    }
    assert.deepEqual(meta.matrices[0], rotateCW(meta.matrices[3]), `${type} loops back`);
  }
});

test('pieces spawn centred with their top row on row 0', () => {
  const game = startedGame(3);
  for (const type of T.TYPES) {
    game.board = blankBoard();
    game.state = 'playing';
    assert.equal(game.spawn(type), true, `${type} can spawn on an empty board`);
    const top = Math.min(...T.PIECES[type].rotations[0].map((c) => c[1]));
    assert.equal(game.current.y + top, 0, `${type} top row at 0`);
    assert.equal(game.current.x, 3, `${type} spawns centred`);
    assert.equal(game.current.rot, 0);
  }
});

test('movement respects the walls and the floor', () => {
  const game = startedGame(4);
  game.board = blankBoard();
  game.current = { type: 'T', rot: 0, x: 3, y: 0 };

  for (let i = 0; i < 20; i++) game.move(-1);
  assert.equal(game.current.x, 0, 'stops at the left wall');

  for (let i = 0; i < 20; i++) game.move(1);
  assert.equal(game.current.x, 7, 'stops at the right wall');
});

test('hard drop lands on the floor, scores and locks', () => {
  const game = startedGame(5);
  game.board = blankBoard();
  game.current = { type: 'O', rot: 0, x: 0, y: -1 };

  const dist = game.hardDrop();
  assert.equal(dist, 18);
  assert.equal(game.score, dist * 2);
  assert.equal(game.board[19][1], 'O');
  assert.equal(game.board[18][2], 'O');
  assert.equal(game.board[17][1], null);
});

test('ghost distance matches the hard-drop landing spot', () => {
  const game = startedGame(6);
  game.board = blankBoard();
  game.current = { type: 'L', rot: 0, x: 3, y: 0 };
  assert.equal(game.ghostY(), 18);
  assert.equal(game.hardDrop(), 18);
});

test('full rows clear and the stack above collapses', () => {
  const game = startedGame(7);
  game.board = blankBoard();
  game.board[18][0] = 'S';
  for (let x = 0; x < T.COLS; x++) game.board[19][x] = 'I';

  assert.equal(game.clearLines(), 1);
  assert.equal(game.board.length, T.ROWS);
  assert.equal(game.board[19][0], 'S', 'block above falls one row');
  assert.ok(game.board[0].every((cell) => cell === null));
});

test('clearing one line scores 100 at level 1', () => {
  const game = new T.Game({ seed: 8 });
  game.state = 'playing';
  game.board = blankBoard();
  for (let x = 1; x < T.COLS; x++) game.board[19][x] = 'T';
  game.current = { type: 'I', rot: 1, x: -2, y: 16 };

  game.lock();

  assert.equal(game.lines, 1);
  assert.equal(game.score, 100);
  assert.equal(game.level, 1);
  assert.equal(game.combo, 0);
});

test('a tetris scores 800 and keeps the multipliers in order', () => {
  const game = new T.Game({ seed: 9 });
  game.state = 'playing';
  game.board = blankBoard();
  for (let y = 16; y < 20; y++) {
    for (let x = 1; x < T.COLS; x++) game.board[y][x] = 'J';
  }
  game.current = { type: 'I', rot: 1, x: -2, y: 16 };

  game.lock();

  assert.equal(game.lines, 4);
  assert.equal(game.score, 800);
  assert.equal(game.board[19].every((cell) => cell === null), true);
});

test('back-to-back clears increase the combo bonus', () => {
  const game = new T.Game({ seed: 10 });
  game.state = 'playing';
  game.board = blankBoard();
  for (let x = 1; x < T.COLS; x++) game.board[19][x] = 'T';

  game.current = { type: 'I', rot: 1, x: -2, y: 16 };
  game.lock();
  assert.equal(game.score, 100);

  // Rebuild the same setup and clear again: combo 1 -> +50 * level.
  for (const row of [16, 17, 18, 19]) game.board[row] = new Array(T.COLS).fill(null);
  for (let x = 1; x < T.COLS; x++) game.board[19][x] = 'T';
  game.current = { type: 'I', rot: 1, x: -2, y: 16 };
  game.lock();

  assert.equal(game.score, 100 + 100 + 50);
});

test('level rises every ten cleared lines', () => {
  const game = new T.Game({ seed: 11 });
  game.state = 'playing';
  game.board = blankBoard();
  game.lines = 9;
  for (let x = 1; x < T.COLS; x++) game.board[19][x] = 'T';
  game.current = { type: 'I', rot: 1, x: -2, y: 16 };

  game.lock();

  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.equal(game.gravity(), T.GRAVITY[1]);
});

test('gravity accelerates with level and is capped', () => {
  const game = new T.Game({ seed: 12 });
  assert.equal(game.gravity(), T.GRAVITY[0]);
  game.level = 20;
  assert.equal(game.gravity(), T.GRAVITY[T.GRAVITY.length - 1]);
});

test('SRS wall kick slides a vertical I off the left wall', () => {
  const game = startedGame(13);
  game.board = blankBoard();
  game.current = { type: 'I', rot: 1, x: -2, y: 0 };
  assert.equal(game.collides('I', -2, 0, 1), false);

  assert.equal(game.rotate(-1), true);
  assert.equal(game.current.rot, 0);
  assert.equal(game.current.x, 0, 'kicked two columns to the right');
});

test('rotation is refused when no kick fits', () => {
  const game = startedGame(14);
  game.board = blankBoard();
  game.current = { type: 'I', rot: 0, x: 3, y: 17 }; // row 18, cols 3..6
  // Vertical rotations need rows 17..20 or 15..18; block the only kick that fits.
  for (const y of [15, 16, 17]) game.board[y][6] = 'Z';

  assert.equal(game.rotate(1), false);
  assert.equal(game.current.rot, 0);
  assert.equal(game.current.y, 17);
});

test('O piece rotates in place', () => {
  const game = startedGame(15);
  game.board = blankBoard();
  game.current = { type: 'O', rot: 0, x: 4, y: 4 };
  assert.equal(game.rotate(1), true);
  assert.deepEqual(game.current, { type: 'O', rot: 1, x: 4, y: 4 });
  assert.deepEqual(T.PIECES.O.rotations[0], T.PIECES.O.rotations[1]);
});

test('hold swaps the piece and is limited to once per drop', () => {
  const game = startedGame(16);
  const first = game.current.type;

  assert.equal(game.hold(), true);
  assert.equal(game.holdType, first);
  assert.equal(game.canHold, false);
  assert.equal(game.hold(), false, 'second hold is ignored');

  game.hardDrop();
  assert.equal(game.canHold, true, 'hold is available again after locking');
});

test('hold retrieves the stored piece on the next use', () => {
  const game = startedGame(17);
  const first = game.current.type;
  game.hold();
  const swappedIn = game.current.type;
  assert.notEqual(swappedIn, first);

  game.hardDrop();
  const falling = game.current.type;
  game.hold();

  assert.equal(game.current.type, first, 'the stored piece comes back');
  assert.equal(game.holdType, falling, 'the swapped-out piece goes to hold');
});

test('spawning into an occupied cell ends the game', () => {
  const game = startedGame(18);
  game.board = blankBoard();
  game.board[0][3] = 'T'; // blocks the I spawn footprint (row 0, cols 3..6)
  game.current = null;
  game.state = 'playing';

  assert.equal(game.spawn('I'), false);
  assert.equal(game.state, 'over');
  assert.equal(game.current, null);
});

test('lock delay holds a grounded piece before locking', () => {
  const game = startedGame(19);
  game.board = blankBoard();
  game.current = { type: 'O', rot: 0, x: 0, y: 17 };

  game.tick(16);
  assert.equal(game.board[19][1], null, 'not locked yet');

  game.tick(T.LOCK_DELAY - 10);
  assert.equal(game.board[19][1], 'O', 'locks after the delay');
  assert.equal(game.board[19][2], 'O');
});

test('tick drops the piece at the level speed', () => {
  const game = startedGame(20);
  game.board = blankBoard();
  game.current = { type: 'T', rot: 0, x: 3, y: 0 };
  game.tick(T.GRAVITY[0] - 1);
  assert.equal(game.current.y, 0);
  game.tick(1);
  assert.equal(game.current.y, 1);
});

test('pause and resume gate the simulation', () => {
  const game = startedGame(21);
  const y = game.current.y;
  game.pause();
  assert.equal(game.state, 'paused');
  game.tick(5000);
  assert.equal(game.current.y, y, 'paused game does not fall');
  game.resume();
  assert.equal(game.state, 'playing');
});

test('soft drop moves one row and scores one point', () => {
  const game = startedGame(22);
  game.board = blankBoard();
  game.current = { type: 'S', rot: 0, x: 3, y: 0 };
  assert.equal(game.softDrop(), true);
  assert.equal(game.current.y, 1);
  assert.equal(game.score, 1);
});
