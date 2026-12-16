/* ==========================================================================
   الضامة — Moroccan dama engine.
   8x8, dark squares, 12 pieces a side. Men step and capture diagonally
   forward only. Kings fly. Capture is compulsory and must be the longest
   chain. A man that stops on the far row crowns; if it lands there in the
   middle of a chain the chain ends and it crowns.
   Sources: checkersonline.io/rules/moroccan-checkers, rasderb.com rules/dames,
   gameplayset.com (Dam, Maghreb draughts).
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Dama = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var N = 8;
  var WHITE = 1, BLACK = -1;

  function empty() { var b = []; for (var r = 0; r < N; r++) { b.push([0,0,0,0,0,0,0,0]); } return b; }
  function dark(r, c) { return (r + c) % 2 === 1; }

  /* white sits at the bottom (rows 5-7), black at the top (rows 0-2) */
  function start() {
    var b = empty();
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      if (!dark(r, c)) continue;
      if (r <= 2) b[r][c] = BLACK;
      else if (r >= 5) b[r][c] = WHITE;
    }
    return b;
  }

  function clone(b) { return b.map(function (row) { return row.slice(); }); }
  function sideOf(v) { return v > 0 ? WHITE : (v < 0 ? BLACK : 0); }
  function isKing(v) { return v === 2 || v === -2; }

  var DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];

  /* --- quiet moves ------------------------------------------------------ */
  function quietFor(b, r, c, v) {
    var out = [], sd = sideOf(v), king = isKing(v);
    var dirs = king ? DIRS : (sd === WHITE ? [[-1,-1],[-1,1]] : [[1,-1],[1,1]]);
    for (var i = 0; i < dirs.length; i++) {
      var d = dirs[i];
      if (king) {
        var rr = r + d[0], cc = c + d[1];
        while (inB(rr, cc) && b[rr][cc] === 0) { out.push({ from:[r,c], to:[rr,cc], caps:[], path:[[rr,cc]], promote: false }); rr += d[0]; cc += d[1]; }
      } else {
        var r2 = r + d[0], c2 = c + d[1];
        if (inB(r2, c2) && b[r2][c2] === 0) out.push({ from:[r,c], to:[r2,c2], caps:[], path:[[r2,c2]], promote: false });
      }
    }
    return out;
  }

  function inB(r, c) { return r >= 0 && r < N && c >= 0 && c < N; }

  /* --- capture chains --------------------------------------------------- */
  function chains(b, r, c, v, taken, path) {
    var sd = sideOf(v), king = isKing(v), found = [];
    var dirs = king ? DIRS : (sd === WHITE ? [[-1,-1],[-1,1]] : [[1,-1],[1,1]]);
    for (var i = 0; i < dirs.length; i++) {
      var d = dirs[i];
      if (king) {
        var rr = r + d[0], cc = c + d[1];
        while (inB(rr, cc) && b[rr][cc] === 0) { rr += d[0]; cc += d[1]; }
        if (!inB(rr, cc) || sideOf(b[rr][cc]) === sd) continue;
        var key = rr + ':' + cc;
        if (taken.indexOf(key) >= 0) continue;
        var lr = rr + d[0], lc = cc + d[1];
        while (inB(lr, lc) && b[lr][lc] === 0) {
          found.push({ from: [r, c], to: [lr, lc], cap: [rr, cc], path: path.concat([[lr, lc]]) });
          lr += d[0]; lc += d[1];
        }
      } else {
        var mr = r + d[0], mc = c + d[1], lr2 = r + 2 * d[0], lc2 = c + 2 * d[1];
        if (!inB(lr2, lc2)) continue;
        if (sideOf(b[mr][mc]) !== -sd || b[mr][mc] === 0) continue;
        if (b[lr2][lc2] !== 0) continue;
        if (taken.indexOf(mr + ':' + mc) >= 0) continue;
        found.push({ from: [r, c], to: [lr2, lc2], cap: [mr, mc], path: path.concat([[lr2, lc2]]) });
      }
    }
    return found;
  }

  function farRow(v) { return sideOf(v) === WHITE ? 0 : N - 1; }

  function captureMoves(b, r, c, v) {
    var best = [];
    (function walk(brd, cr, cc, taken, path, caps) {
      var next = chains(brd, cr, cc, v, taken, path);
      if (!next.length) {
        if (caps.length) best.push({ from: [r, c], to: [cr, cc], caps: caps.slice(), path: path.slice() });
        return;
      }
      for (var i = 0; i < next.length; i++) {
        var m = next[i];
        var nb = clone(brd);
        nb[cr][cc] = 0;
        nb[m.to[0]][m.to[1]] = v;
        var nt = taken.concat([m.cap[0] + ':' + m.cap[1]]);
        var ncap = caps.concat([m.cap]);
        /* a man that lands on the far row stops there and crowns */
        if (!isKing(v) && m.to[0] === farRow(v)) {
          best.push({ from: [r, c], to: m.to, caps: ncap, path: path.concat([m.to]) });
          continue;
        }
        walk(nb, m.to[0], m.to[1], nt, path.concat([m.to]), ncap);
      }
    })(b, r, c, [], [], []);
    return best;
  }

  function allMoves(b, sd) {
    var caps = [], quiet = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var v = b[r][c];
      if (!v || sideOf(v) !== sd) continue;
      var cm = captureMoves(b, r, c, v);
      for (var i = 0; i < cm.length; i++) caps.push(cm[i]);
      if (!cm.length) quiet = quiet.concat(quietFor(b, r, c, v));
    }
    if (caps.length) {
      var max = 0;
      caps.forEach(function (m) { if (m.caps.length > max) max = m.caps.length; });
      return caps.filter(function (m) { return m.caps.length === max; });
    }
    return quiet;
  }

  function apply(b, mv) {
    var nb = clone(b);
    var v = nb[mv.from[0]][mv.from[1]];
    nb[mv.from[0]][mv.from[1]] = 0;
    nb[mv.to[0]][mv.to[1]] = v;
    (mv.caps || []).forEach(function (c) { nb[c[0]][c[1]] = 0; });
    if (!isKing(v) && mv.to[0] === farRow(v)) nb[mv.to[0]][mv.to[1]] = v * 2;
    return nb;
  }

  function count(b) {
    var w = 0, bl = 0, wk = 0, bk = 0;
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var v = b[r][c];
      if (v === 1) w++; else if (v === 2) { w++; wk++; }
      else if (v === -1) bl++; else if (v === -2) { bl++; bk++; }
    }
    return { white: w, black: bl, wKings: wk, bKings: bk };
  }

  function result(b, sd) {
    var c = count(b);
    if (!c.white) return { over: true, winner: BLACK };
    if (!c.black) return { over: true, winner: WHITE };
    if (!allMoves(b, sd).length) return { over: true, winner: -sd };
    return { over: false };
  }

  /* --- simple search ---------------------------------------------------- */
  function evaluate(b, sd) {
    var s = 0;
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var v = b[r][c]; if (!v) continue;
      var sign = sideOf(v) === sd ? 1 : -1;
      var val = isKing(v) ? 320 : 100;
      if (!isKing(v)) val += (sideOf(v) === WHITE ? (7 - r) : r) * 4;   /* advance */
      if (c === 0 || c === N - 1) val += 6;                             /* edge */
      s += sign * val;
    }
    return s;
  }

  function search(b, sd, depth, alpha, beta) {
    var res = result(b, sd);
    if (res.over) return res.winner === sd ? 100000 - (10 - depth) : -100000 + (10 - depth);
    if (depth <= 0) return evaluate(b, sd);
    var ms = allMoves(b, sd);
    ms.sort(function (x, y) { return y.caps.length - x.caps.length; });
    for (var i = 0; i < ms.length; i++) {
      var val = -search(apply(b, ms[i]), -sd, depth - 1, -beta, -alpha);
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    return alpha;
  }

  function bestMove(b, sd, depth) {
    depth = depth || 4;
    var ms = allMoves(b, sd);
    if (!ms.length) return null;
    var best = ms[0], bestVal = -1e9;
    for (var i = 0; i < ms.length; i++) {
      var val = -search(apply(b, ms[i]), -sd, depth - 1, -1e9, 1e9);
      val += Math.random() * 3;
      if (val > bestVal) { bestVal = val; best = ms[i]; }
    }
    return best;
  }

  return { N: N, WHITE: WHITE, BLACK: BLACK, start: start, clone: clone, dark: dark,
           allMoves: allMoves, apply: apply, count: count, result: result, bestMove: bestMove,
           isKing: isKing, sideOf: sideOf, farRow: farRow, evaluate: evaluate };
});
