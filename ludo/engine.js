/* ==========================================================================
   Ludo engine — classic rules (Ludo King ruleset), geometry and computer
   opponent. Pure functions: works in the browser (window.LudoEngine) and in
   node (module.exports) so the rules can be tested without a DOM.

   Board: classic 15x15 cross. 52 track cells shared by everyone, clockwise.
   Each seat has a home column of 5 cells and a start square.
   A token position is one number:
       -1        in the yard
        0 .. 50  on the shared track (0 = own start square)
       51 .. 55  in the own home column
       56        home (the centre triangle) — finished
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LudoEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TRACK = 51;              // track cells a token walks from its start square
  var HOME_LEN = 5;            // home column cells
  var GOAL = TRACK + HOME_LEN; // 56 = finished
  var RING_LEN = 52;

  /* The 52 track cells, in clockwise order, starting at the gold start square. */
  var RING = [
    [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
    [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
    [7, 0],
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
    [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
    [14, 7],
    [14, 8], [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
    [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
    [7, 14],
    [6, 14], [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
    [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    [0, 7],
    [0, 6]
  ];

  /* Seats in clockwise play order. ringStart is the index in RING of the
     seat's start square; home is the five cells of its home column. */
  var SEATS = [
    { key: 'gold',   name: 'ذهب', ringStart: 0,  yard: [0, 0],
      home: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]] },
    { key: 'violet', name: 'بنفسج', ringStart: 13, yard: [9, 0],
      home: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]] },
    { key: 'teal',   name: 'فيروزي', ringStart: 26, yard: [9, 9],
      home: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]] },
    { key: 'copper', name: 'نحاسي', ringStart: 39, yard: [0, 9],
      home: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]] }
  ];

  /* The eight safe squares: the four start squares and the four stars,
     each eight cells on from a start square. */
  var SAFE = [0, 13, 26, 39, 8, 21, 34, 47];

  function isSafeRing(i) { return SAFE.indexOf(((i % RING_LEN) + RING_LEN) % RING_LEN) !== -1; }
  function ringOf(seat, pos) { return (SEATS[seat].ringStart + pos) % RING_LEN; }

  /* Cell of a position, in board units (0..14 on each axis).
     The centre is returned as [7, 7] for finished tokens. */
  function cellOf(seat, pos) {
    if (pos < 0) return null;
    if (pos < TRACK) return RING[ringOf(seat, pos)];
    if (pos < GOAL) return SEATS[seat].home[pos - TRACK];
    return [7, 7];
  }

  /* ---- moves ------------------------------------------------------------ */

  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  function newGame(opts) {
    opts = opts || {};
    var seats = opts.seats || [0, 1, 2, 3];
    var names = opts.names || {};
    var kinds = opts.kinds || {};
    var tokens = {};
    seats.forEach(function (s) {
      tokens[s] = [-1, -1, -1, -1];
    });
    return {
      seats: seats.slice(),
      tokens: tokens,
      names: names,
      kinds: kinds,
      turn: 0,
      dice: null,
      sixes: 0,
      phase: 'roll',   // roll | select | over
      moves: null,
      winner: null,
      last: null,
      turnNo: 0,
      started: Date.now()
    };
  }

  function currentSeat(s) { return s.seats[s.turn]; }

  /* Every legal move for a seat with a given roll. */
  function movesFor(s, seat, d) {
    var out = [];
    var mine = s.tokens[seat];
    if (!mine) return out;
    var outCount = 0;
    for (var i = 0; i < 4; i++) if (mine[i] >= 0) outCount++;

    for (var t = 0; t < 4; t++) {
      var pos = mine[t];
      if (pos === GOAL) continue;
      var to;
      if (pos === -1) {
        if (d !== 6) continue;         // a six is needed to leave the yard
        to = 0;
      } else {
        to = pos + d;
        if (to > GOAL) continue;       // an exact roll is needed to finish
      }
      var m = {
        seat: seat, token: t, from: pos, to: to, die: d,
        enters: pos === -1, finishes: to === GOAL,
        captures: [], safe: false, inHome: to >= TRACK && to < GOAL
      };
      if (to < TRACK) {
        var ri = ringOf(seat, to);
        m.ring = ri;
        m.safe = isSafeRing(ri);
        if (!m.safe) {
          for (var k = 0; k < s.seats.length; k++) {
            var os = s.seats[k];
            if (os === seat) continue;
            var ot = s.tokens[os];
            if (!ot) continue;
            for (var u = 0; u < 4; u++) {
              var op = ot[u];
              if (op >= 0 && op < TRACK && ringOf(os, op) === ri) {
                m.captures.push({ seat: os, token: u, pos: op });
              }
            }
          }
        }
      }
      out.push(m);
    }
    return out;
  }

  /* Roll. Returns the new state; sets s.last to say what happened so the UI
     can talk about it (forfeit / no move / moves to choose from). */
  function roll(s, d) {
    var n = clone(s);
    var seat = currentSeat(n);
    n.dice = d;
    n.turnNo++;

    if (d === 6) n.sixes += 1; else n.sixes = 0;

    if (d === 6 && n.sixes >= 3) {            // three sixes in a row: turn lost
      n.dice = null;
      n.sixes = 0;
      n.phase = 'roll';
      n.moves = null;
      n.last = { type: 'forfeit', seat: seat, die: d };
      n.turn = (n.turn + 1) % n.seats.length;
      return n;
    }

    var mv = movesFor(n, seat, d);
    if (!mv.length) {                          // nothing to move: turn passes
      n.dice = null;
      n.sixes = 0;
      n.phase = 'roll';
      n.moves = null;
      n.last = { type: 'nomove', seat: seat, die: d };
      n.turn = (n.turn + 1) % n.seats.length;
      return n;
    }

    n.phase = 'select';
    n.moves = mv;
    n.last = { type: 'rolled', seat: seat, die: d, count: mv.length };
    return n;
  }

  /* Play one move. Does not animate — the UI walks the token along. */
  function play(s, m) {
    var n = clone(s);
    var seat = m.seat;
    n.tokens[seat][m.token] = m.to;
    m.captures.forEach(function (c) { n.tokens[c.seat][c.token] = -1; });

    n.last = {
      type: 'moved', seat: seat, token: m.token, from: m.from, to: m.to,
      die: m.die, enters: m.enters, finishes: m.finishes,
      captures: m.captures.map(function (c) { return { seat: c.seat, token: c.token, pos: c.pos }; }),
      inHome: m.inHome
    };
    n.moves = null;

    var allHome = n.tokens[seat].every(function (p) { return p === GOAL; });
    if (allHome) {
      n.phase = 'over';
      n.winner = seat;
      n.dice = null;
      return n;
    }

    var extra = m.die === 6 || m.captures.length > 0 || m.finishes;
    if (extra) {
      n.phase = 'roll';
      n.dice = null;
      if (m.die !== 6) n.sixes = 0;
    } else {
      n.phase = 'roll';
      n.dice = null;
      n.sixes = 0;
      n.turn = (n.turn + 1) % n.seats.length;
    }
    return n;
  }

  /* ---- how exposed a position is ---------------------------------------- */

  /* Number of opponent tokens that could reach this cell with one roll. */
  function threatsAt(s, seat, pos) {
    if (pos < 0 || pos >= TRACK) return 0;
    var ri = ringOf(seat, pos);
    if (isSafeRing(ri)) return 0;
    var n = 0;
    for (var k = 0; k < s.seats.length; k++) {
      var os = s.seats[k];
      if (os === seat) continue;
      var ot = s.tokens[os];
      if (!ot) continue;
      for (var u = 0; u < 4; u++) {
        var op = ot[u];
        if (op < 0 || op >= TRACK) continue;
        var gap = ((ri - ringOf(os, op)) + RING_LEN) % RING_LEN;
        if (gap >= 1 && gap <= 6) n++;
      }
    }
    return n;
  }

  /* ---- computer opponent ------------------------------------------------- */

  /* Scores each legal move and picks one. Priorities, in order: finish a
     token, capture (the further along the better), bring a token out, get out
     of danger, take a safe square, keep pushing the token nearest home. A
     little noise keeps it from playing the same game every time. */
  function aiPick(s, moves, rand) {
    rand = rand || Math.random;
    var seat = moves[0].seat;
    var mine = s.tokens[seat];
    var outCount = mine.filter(function (p) { return p >= 0 && p < GOAL; }).length;
    var homeCount = mine.filter(function (p) { return p === GOAL; }).length;
    var best = null, bestScore = -1e9;

    moves.forEach(function (m) {
      var sc = 0;

      if (m.finishes) sc += 1200;

      m.captures.forEach(function (c) {
        sc += 520 + c.pos * 3.5;                 // catching a leader hurts more
        if (c.pos >= TRACK - 12) sc += 120;      // almost home: very valuable
      });

      if (m.enters) {
        sc += 300 + (4 - outCount - homeCount) * 45;
      }

      // escaping a square that an opponent can hit next turn
      var hereThreat = threatsAt(s, seat, m.from);
      if (hereThreat > 0) sc += 140 * Math.min(hereThreat, 2) + Math.max(0, m.from) * 1.5;

      // the destination
      if (m.to < TRACK) {
        var thereThreat = threatsAt(s, seat, m.to);
        if (m.safe) sc += 110;
        sc -= thereThreat * 95;
        if (thereThreat > 0 && hereThreat === 0) sc -= 40;
        if (m.ring === (SEATS[seat].ringStart + 0) % RING_LEN) sc += 30;
      } else if (m.inHome) {
        sc += 90;                                 // safe forever: worth pushing
      }

      // general progress, weighted toward the token that is closest to home
      if (m.from >= 0) sc += (m.to - m.from) * 0.9 + Math.min(m.to, GOAL) * 0.35;
      else sc += 12;

      sc += rand() * 14;
      if (sc > bestScore) { bestScore = sc; best = m; }
    });

    return best;
  }

  /* ---- a whole game with no UI (tests and self-play) -------------------- */

  function playOut(opts, rand) {
    rand = rand || Math.random;
    var s = newGame(opts);
    var guard = 0;
    while (s.phase !== 'over' && guard++ < 20000) {
      var d = 1 + Math.floor(rand() * 6);
      s = roll(s, d);
      if (s.phase === 'select') {
        var pick = aiPick(s, s.moves, rand);
        s = play(s, pick);
      }
    }
    return s;
  }

  return {
    TRACK: TRACK, HOME_LEN: HOME_LEN, GOAL: GOAL, RING: RING, SEATS: SEATS, SAFE: SAFE,
    isSafeRing: isSafeRing, ringOf: ringOf, cellOf: cellOf,
    newGame: newGame, movesFor: movesFor, roll: roll, play: play,
    threatsAt: threatsAt, aiPick: aiPick, playOut: playOut, clone: clone
  };
});
