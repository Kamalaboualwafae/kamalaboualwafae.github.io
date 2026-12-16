/* ==========================================================================
   بارشيسي — محرك اللعبة (Parchís engine)
   Classic Spanish Parchís on a 19x19 cross: 68 squares round the board, four
   corner yards, a 7-square home lane (pasillo) per colour, two dice, a 5 to
   leave the yard. Pure functions; runs in the browser and in node.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ParchisEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var RING_LEN = 68;
  var LANE = 7;                 // pasillo squares
  var PATH_LEN = 60 + LANE;     // 0..59 track, 60..66 lane, 67 = meta
  var META = 67;
  var BONUS = 20;               // squares won by eating a piece

  /* The 68 squares, counter-clockwise, starting at the red start square. */
  var RING = (function () {
    var out = [], i;
    for (i = 11; i <= 18; i++) out.push([8, i]);      /* 0-7  bottom arm, left lane */
    out.push([9, 18]);                                /* 8    bottom tip            */
    for (i = 18; i >= 11; i--) out.push([10, i]);     /* 9-16 bottom arm, right     */
    for (i = 11; i <= 18; i++) out.push([i, 10]);     /* 17-24 right arm, bottom    */
    out.push([18, 9]);                                /* 25   right tip             */
    for (i = 18; i >= 11; i--) out.push([i, 8]);      /* 26-33 right arm, top       */
    for (i = 7; i >= 0; i--) out.push([10, i]);       /* 34-41 top arm, right       */
    out.push([9, 0]);                                 /* 42   top tip               */
    for (i = 0; i <= 7; i++) out.push([8, i]);        /* 43-50 top arm, left        */
    for (i = 7; i >= 0; i--) out.push([i, 8]);        /* 51-58 left arm, top        */
    out.push([0, 9]);                                 /* 59   left tip              */
    for (i = 0; i <= 7; i++) out.push([i, 10]);       /* 60-67 left arm, bottom     */
    return out;
  })();

  /* Seats in play order (counter-clockwise round the board). */
  var SEATS = [
    { key: 'red', start: 0, yard: [0, 11],
      lane: [[1, 9], [2, 9], [3, 9], [4, 9], [5, 9], [6, 9], [7, 9]],
      meta: [8.55, 9.5], home: [3.5, 15.5] },
    { key: 'green', start: 17, yard: [11, 11],
      lane: [[9, 17], [9, 16], [9, 15], [9, 14], [9, 13], [9, 12], [9, 11]],
      meta: [9.5, 10.8], home: [15.5, 15.5] },
    { key: 'yellow', start: 34, yard: [11, 0],
      lane: [[17, 9], [16, 9], [15, 9], [14, 9], [13, 9], [12, 9], [11, 9]],
      meta: [10.8, 9.5], home: [15.5, 3.5] },
    { key: 'blue', start: 51, yard: [0, 0],
      lane: [[9, 1], [9, 2], [9, 3], [9, 4], [9, 5], [9, 6], [9, 7]],
      meta: [9.5, 8.55], home: [3.5, 3.5] }
  ];

  /* Safe squares: the four starts and one grey square twelve on from each. */
  var SAFE = [0, 17, 34, 51, 12, 29, 46, 63];

  function ringOf(seat, pos) { return (SEATS[seat].start + pos) % RING_LEN; }
  function isSafeRing(i) { return SAFE.indexOf(((i % RING_LEN) + RING_LEN) % RING_LEN) >= 0; }

  function cellOf(seat, pos) {
    if (pos < 0) return null;
    if (pos < 60) return RING[ringOf(seat, pos)];
    if (pos < META) return SEATS[seat].lane[pos - 60];
    return SEATS[seat].meta;
  }

  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  function newGame(opts) {
    opts = opts || {};
    var seats = opts.seats || [0, 1, 2, 3];
    var tokens = {};
    seats.forEach(function (s) { tokens[s] = [-1, -1, -1, -1]; });
    return {
      seats: seats.slice(),
      tokens: tokens,
      names: opts.names || {},
      kinds: opts.kinds || {},
      turn: 0,
      dice: null,        /* [d1, d2] once rolled */
      used: [false, false],
      phase: 'roll',     /* roll | select | over */
      moves: null,
      winner: null,
      last: null,
      turnNo: 0
    };
  }

  function currentSeat(s) { return s.seats[s.turn]; }

  /* how many of a colour stand on one ring square */
  function countOn(s, seat, pos) {
    if (pos < 0 || pos >= 60) return 0;
    var ri = ringOf(seat, pos), n = 0;
    for (var k = 0; k < s.seats.length; k++) {
      var os = s.seats[k];
      if (os === seat) continue;
      var ot = s.tokens[os];
      for (var u = 0; u < 4; u++) {
        var op = ot[u];
        if (op >= 0 && op < 60 && ringOf(os, op) === ri) n++;
      }
    }
    return n;
  }

  function ownOn(s, seat, pos) {
    if (pos < 0 || pos >= 60) return 0;
    var ri = ringOf(seat, pos), n = 0;
    s.tokens[seat].forEach(function (p) {
      if (p >= 0 && p < 60 && ringOf(seat, p) === ri) n++;
    });
    return n;
  }

  /* Is a step from a to b blocked by an opponent barrier? */
  function barrierBetween(s, seat, from, to) {
    for (var p = from + 1; p <= to; p++) {
      if (p >= 60) break;                 /* the lane is private */
      if (countOn(s, seat, p) >= 2) return p;
    }
    return -1;
  }

  /* All legal moves for the given dice. A move carries which dice it spends. */
  function movesFor(s, seat, dice, used) {
    var out = [];
    var mine = s.tokens[seat];
    if (!mine) return out;
    var live = [];
    dice.forEach(function (d, i) { if (!used[i]) live.push({ i: i, d: d }); });

    function add(m) { out.push(m); }

    live.forEach(function (die) {
      var d = die.d;
      /* leave the yard on a five */
      if (d === 5) {
        for (var t = 0; t < 4; t++) {
          if (mine[t] !== -1) continue;
          if (countOn(s, seat, 0) >= 2) continue;      /* start square walled */
          add({ seat: seat, token: t, from: -1, to: 0, dice: [die.i], enters: true, captures: [], finishes: false });
          break;                                        /* one release per five */
        }
      }
      for (var t2 = 0; t2 < 4; t2++) {
        var pos = mine[t2];
        if (pos < 0 || pos >= META) continue;
        var to = pos + d;
        if (to > META) continue;                        /* exact count to the meta */
        if (barrierBetween(s, seat, pos, to) >= 0) continue;
        var m = {
          seat: seat, token: t2, from: pos, to: to, dice: [die.i],
          enters: false, finishes: to === META, captures: []
        };
        if (to < 60) {
          var ri = ringOf(seat, to);
          m.ring = ri;
          m.safe = isSafeRing(ri);
          if (!m.safe && countOn(s, seat, to) === 1) {
            s.seats.forEach(function (os) {
              if (os === seat) return;
              s.tokens[os].forEach(function (op, u) {
                if (op >= 0 && op < 60 && ringOf(os, op) === ri) m.captures.push({ seat: os, token: u, pos: op });
              });
            });
          }
          if (!m.safe && countOn(s, seat, to) >= 2) continue;  /* walled */
          if (ownOn(s, seat, to) >= 2) continue;               /* own wall */
        }
        add(m);
      }
    });

    /* both dice on one piece */
    if (live.length === 2) {
      var sum = live[0].d + live[1].d;
      for (var t3 = 0; t3 < 4; t3++) {
        var p3 = mine[t3];
        if (p3 < 0 || p3 >= META) continue;
        var to3 = p3 + sum;
        if (to3 > META) continue;
        if (barrierBetween(s, seat, p3, to3) >= 0) continue;
        var m3 = {
          seat: seat, token: t3, from: p3, to: to3,
          dice: [live[0].i, live[1].i], enters: false, finishes: to3 === META, captures: [], sum: true
        };
        if (to3 < 60) {
          var ri3 = ringOf(seat, to3);
          m3.ring = ri3;
          m3.safe = isSafeRing(ri3);
          if (!m3.safe && countOn(s, seat, to3) === 1) {
            s.seats.forEach(function (os) {
              if (os === seat) return;
              s.tokens[os].forEach(function (op, u) {
                if (op >= 0 && op < 60 && ringOf(os, op) === ri3) m3.captures.push({ seat: os, token: u, pos: op });
              });
            });
          }
          if (!m3.safe && countOn(s, seat, to3) >= 2) continue;
          if (ownOn(s, seat, to3) >= 2) continue;
        }
        add(m3);
      }
    }
    return out;
  }

  /* Roll both dice and work out what can be played. */
  function roll(s, d1, d2) {
    var n = clone(s);
    var seat = currentSeat(n);
    n.dice = [d1, d2];
    n.used = [false, false];
    n.turnNo++;

    var mv = movesFor(n, seat, n.dice, n.used);
    if (!mv.length) {
      n.phase = 'roll';
      n.dice = null;
      n.moves = null;
      n.last = { type: 'nomove', seat: seat, dice: [d1, d2] };
      n.turn = (n.turn + 1) % n.seats.length;
      return n;
    }
    n.phase = 'select';
    n.moves = mv;
    n.last = { type: 'rolled', seat: seat, dice: [d1, d2] };
    return n;
  }

  /* Play one move, then decide whether the turn continues. */
  function play(s, m) {
    var n = clone(s);
    var seat = m.seat;
    n.tokens[seat][m.token] = m.to;
    var captured = [];
    m.captures.forEach(function (c) {
      n.tokens[c.seat][c.token] = -1;
      captured.push(c);
    });

    /* eating a piece wins a bonus twenty squares for the piece that ate */
    var bonus = 0;
    if (captured.length) {
      var from = n.tokens[seat][m.token];
      var to = Math.min(META, from + BONUS);
      var blocked = from < 60 ? barrierBetween(n, seat, from, to) : -1;
      if (blocked >= 0) to = blocked - 1;
      if (to > from) { n.tokens[seat][m.token] = to; bonus = to - from; }
    }

    m.dice.forEach(function (i) { n.used[i] = true; });
    n.last = {
      type: 'moved', seat: seat, token: m.token, from: m.from, to: n.tokens[seat][m.token],
      dice: m.dice, enters: m.enters, finishes: n.tokens[seat][m.token] === META,
      captures: captured, bonus: bonus
    };

    var allHome = n.tokens[seat].every(function (p) { return p === META; });
    if (allHome) {
      n.phase = 'over';
      n.winner = seat;
      n.dice = null;
      n.moves = null;
      return n;
    }

    var rest = n.dice ? movesFor(n, seat, n.dice, n.used) : [];
    if (rest.length) {
      n.phase = 'select';
      n.moves = rest;
      return n;
    }

    /* both dice spent, or nothing left to do with them */
    var doubled = !!n.dice && n.dice[0] === n.dice[1];
    n.phase = 'roll';
    n.dice = null;
    n.moves = null;
    n.used = [false, false];
    if (!doubled) n.turn = (n.turn + 1) % n.seats.length;
    return n;
  }

  /* Anything left for the current player with the dice they still hold? */
  function canContinue(s) {
    if (s.phase !== 'select' || !s.moves) return false;
    return s.moves.length > 0;
  }

  function threatsAt(s, seat, pos) {
    if (pos < 0 || pos >= 60) return 0;
    var ri = ringOf(seat, pos);
    if (isSafeRing(ri)) return 0;
    var n = 0;
    for (var k = 0; k < s.seats.length; k++) {
      var os = s.seats[k];
      if (os === seat) continue;
      for (var u = 0; u < 4; u++) {
        var op = s.tokens[os][u];
        if (op < 0 || op >= 60) continue;
        var gap = ((ri - ringOf(os, op)) + RING_LEN) % RING_LEN;
        if (gap >= 1 && gap <= 12) n++;
      }
    }
    return n;
  }

  /* ---- computer opponent ------------------------------------------------- */
  function aiPick(s, moves, rand) {
    rand = rand || Math.random;
    if (!moves || !moves.length) return null;
    var seat = moves[0].seat;
    var mine = s.tokens[seat];
    var inYard = mine.filter(function (p) { return p === -1; }).length;
    var onBoard = mine.filter(function (p) { return p >= 0 && p < META; }).length;
    var best = null, bestScore = -1e9;

    moves.forEach(function (m) {
      var sc = 0;
      if (m.finishes) sc += 900;
      if (m.captures && m.captures.length) {
        sc += 600 + m.captures[0].pos * 4;
        sc += 120;                       /* and the twenty-square bonus */
      }
      if (m.enters) sc += 260 + inYard * 40 + (4 - onBoard) * 30;
      if (m.to >= 60 && m.to < META) sc += 140;          /* safe in the lane */
      if (m.to < 60) {
        if (m.safe) sc += 90;
        sc -= threatsAt(s, seat, m.to) * 70;
        if (m.from >= 0 && m.from < 60) {
          var here = threatsAt(s, seat, m.from);
          if (here > 0) sc += 90 * Math.min(here, 2);
        }
      }
      if (m.from >= 0) sc += (m.to - m.from) * 1.2 + m.to * 0.5;
      sc += rand() * 12;
      if (sc > bestScore) { bestScore = sc; best = m; }
    });
    return best;
  }

  function playOut(opts, rand) {
    rand = rand || Math.random;
    var s = newGame(opts);
    var guard = 0;
    while (s.phase !== 'over' && guard++ < 20000) {
      var d1 = 1 + Math.floor(rand() * 6), d2 = 1 + Math.floor(rand() * 6);
      s = roll(s, d1, d2);
      var inner = 0;
      while (s.phase === 'select' && inner++ < 8) {
        var pick = aiPick(s, s.moves, rand);
        if (!pick) break;
        s = play(s, pick);
      }
      if (s.phase === 'select') { s.phase = 'roll'; s.turn = (s.turn + 1) % s.seats.length; }
    }
    return s;
  }

  return {
    RING: RING, SEATS: SEATS, SAFE: SAFE, META: META, LANE: LANE, BONUS: BONUS,
    ringOf: ringOf, isSafeRing: isSafeRing, cellOf: cellOf,
    newGame: newGame, movesFor: movesFor, roll: roll, play: play,
    threatsAt: threatsAt, aiPick: aiPick, playOut: playOut, clone: clone,
    countOn: countOn, ownOn: ownOn
  };
});
