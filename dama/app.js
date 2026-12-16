/* ==========================================================================
   الضامة — the screen. Rules live in engine.js.
   ========================================================================== */
(function () {
  'use strict';
  var D = window.Dama, N = 8;
  var $ = function (id) { return document.getElementById(id); };

  var S = null, sel = null, busy = false, over = false;
  function sfx(n) { if (window.SFX) SFX.play(n); }
  var LEVELS = [{ n: 'ساهل', d: 2 }, { n: 'متوسط', d: 4 }, { n: 'صعيب', d: 6 }];
  var lvl = 1;
  var nodes = {}, marks = [];

  function dark(r, c) { return (r + c) % 2 === 1; }
  function pos(r, c) { return { left: ((c + 0.5) / N * 100) + '%', top: ((r + 0.5) / N * 100) + '%' }; }

  function newGame() {
    S = { pieces: [], turn: 1, hist: [], last: null };
    var id = 0;
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      if (!dark(r, c)) continue;
      var side = r <= 2 ? -1 : (r >= 5 ? 1 : 0);
      if (!side) continue;
      S.pieces.push({ id: 'p' + (id++), side: side, king: false, r: r, c: c, alive: true });
    }
    sel = null; busy = false; over = false;
    $('win').classList.add('hidden');
    buildBoard();
    buildPieces();
    render();
    say('اختار قطعة');
  }

  function boardOf() {
    var b = [];
    for (var r = 0; r < N; r++) { b.push([0,0,0,0,0,0,0,0]); }
    S.pieces.forEach(function (p) { if (p.alive) b[p.r][p.c] = p.side * (p.king ? 2 : 1); });
    return b;
  }

  function legal() { return D.allMoves(boardOf(), S.turn); }

  function buildBoard() {
    var g = $('grid'); g.innerHTML = '';
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var d = document.createElement('div');
      d.className = 'sq ' + (dark(r, c) ? 'd' : 'l');
      d.addEventListener('click', onSquare.bind(null, r, c));
      g.appendChild(d);
    }
  }

  function buildPieces() {
    var box = $('pieces'); box.innerHTML = ''; nodes = {};
    S.pieces.forEach(function (p) {
      var n = document.createElement('div');
      n.className = 'pc ' + (p.side === 1 ? 'w' : 'b');
      var q = pos(p.r, p.c);
      n.style.left = q.left; n.style.top = q.top;
      n.addEventListener('click', function (ev) { ev.stopPropagation(); onPiece(p); });
      box.appendChild(n);
      nodes[p.id] = n;
    });
  }

  function render() {
    var mv = legal(), canMove = {};
    mv.forEach(function (m) { canMove[m.from[0] + ':' + m.from[1]] = true; });
    S.pieces.forEach(function (p) {
      var n = nodes[p.id]; if (!n) return;
      var q = pos(p.r, p.c);
      n.style.left = q.left; n.style.top = q.top;
      n.classList.toggle('king', p.king);
      n.classList.toggle('sel', !!(sel && sel.id === p.id));
      var mine = p.alive && p.side === S.turn && !busy && !over && canMove[p.r + ':' + p.c] && S.turn === 1;
      n.classList.toggle('pick', !!mine);
    });
    drawMarks();
    var mine = S.turn === 1;
    $('turnText').textContent = over ? 'سالينا' : (mine ? 'دورك' : 'الحاسوب');
    $('turnDot').style.background = mine ? '#F2ECDD' : '#26231E';
    $('turnDot').style.boxShadow = mine ? 'inset 0 0 0 1px rgba(0,0,0,.35)'
                                        : 'inset 0 0 0 1px rgba(255,255,255,.35)';
  }

  function drawMarks() {
    var box = $('marks'); box.innerHTML = ''; marks = [];
    if (!sel || busy || over) return;
    legal().forEach(function (m) {
      if (m.from[0] !== sel.r || m.from[1] !== sel.c) return;
      var d = document.createElement('div');
      d.className = 'mk' + (m.caps.length ? ' take' : '');
      var q = pos(m.to[0], m.to[1]);
      d.style.left = q.left; d.style.top = q.top;
      box.appendChild(d);
      marks.push(m);
    });
  }

  function say(t) { $('hint').textContent = t; }

  function onPiece(p) {
    if (busy || over || S.turn !== 1 || !p.alive) return;
    var ok = legal().some(function (m) { return m.from[0] === p.r && m.from[1] === p.c; });
    if (!ok) { say('هاد القطعة ما عندهاش حركة'); return; }
    sel = p;
    say(p.king ? 'الدامة كتحرك بعيد' : 'اختار وين تحرك');
    render();
  }

  function onSquare(r, c) {
    if (busy || over || !sel) return;
    var pick = null;
    legal().forEach(function (m) {
      if (m.from[0] === sel.r && m.from[1] === sel.c && m.to[0] === r && m.to[1] === c) pick = m;
    });
    if (!pick) { sel = null; render(); return; }
    doMove(pick);
  }

  function snapshot() {
    return { pieces: S.pieces.map(function (p) { return { id: p.id, side: p.side, king: p.king, r: p.r, c: p.c, alive: p.alive }; }),
             turn: S.turn, last: S.last };
  }

  function doMove(mv) {
    busy = true; sel = null;
    S.hist.push(snapshot());
    var p = S.pieces.filter(function (q) { return q.alive && q.r === mv.from[0] && q.c === mv.from[1]; })[0];
    if (!p) { busy = false; return; }
    render();

    var path = mv.path.slice(), i = 0;
    (function step() {
      if (i >= path.length) { finish(); return; }
      p.r = path[i][0]; p.c = path[i][1];
      var q = pos(p.r, p.c), n = nodes[p.id];
      n.style.left = q.left; n.style.top = q.top;
      sfx('step');
      i++;
      setTimeout(step, 190);
    })();

    function finish() {
      if (mv.caps.length) sfx('capture');
      (mv.caps || []).forEach(function (c) {
        var t = S.pieces.filter(function (q) { return q.alive && q.r === c[0] && q.c === c[1]; })[0];
        if (!t) return;
        t.alive = false;
        var n = nodes[t.id];
        n.classList.add('dead');
        setTimeout(function () { n.style.display = 'none'; }, 240);
      });
      var far = D.farRow(p.side);
      if (!p.king && p.r === far) {
        p.king = true;
        sfx('dame');
        nodes[p.id].classList.add('crown');
        setTimeout(function () { nodes[p.id].classList.remove('crown'); }, 520);
        say('ولات دامة');
      } else if (mv.caps.length) {
        say('كليت ' + mv.caps.length + ' قطعة');
      } else {
        say('');
      }
      S.last = { to: [p.r, p.c] };
      S.turn = -S.turn;
      busy = false;
      render();
      var res = D.result(boardOf(), S.turn);
      if (res.over) { finishGame(res.winner); return; }
      if (S.turn === -1) setTimeout(aiMove, 340);
    }
  }

  function aiMove() {
    if (over) return;
    var mv = D.bestMove(boardOf(), -1, LEVELS[lvl].d);
    if (!mv) { finishGame(1); return; }
    doMove(mv);
  }

  function finishGame(winner) {
    over = true; busy = false;
    sfx('win');
    $('winMark').className = 'wmark' + (winner === -1 ? ' dark' : '');
    $('winTitle').textContent = winner === 1 ? 'ربحتي' : 'ربح الحاسوب';
    $('winSub').textContent = winner === 1 ? 'ما بقاتش للخصم حتى قطعة' : 'ما بقاتلك حتى قطعة';
    $('win').classList.remove('hidden');
    render();
  }

  function undo() {
    if (busy || !S.hist.length) return;
    var snap = S.hist.pop();
    while (snap && snap.turn !== 1 && S.hist.length) snap = S.hist.pop();
    if (!snap) return;
    S.pieces = snap.pieces; S.turn = snap.turn; S.last = snap.last;
    over = false; sel = null; busy = false;
    $('win').classList.add('hidden');
    buildPieces(); render();
    say('رجعنا خطوة');
  }

  $('newGame').addEventListener('click', newGame);
  $('again').addEventListener('click', newGame);
  $('undo').addEventListener('click', undo);
  $('level').addEventListener('click', function () {
    lvl = (lvl + 1) % LEVELS.length;
    $('level').textContent = LEVELS[lvl].n;
  $('muteBtn').addEventListener('click', function () { if (window.SFX) SFX.toggle(); });
  });
  $('level').textContent = LEVELS[lvl].n;
  $('muteBtn').addEventListener('click', function () { if (window.SFX) SFX.toggle(); });

  newGame();
})();
