/* ==========================================================================
   لُودو — the screen, the dice, the tokens and the talking.
   Rules and geometry live in engine.js; this file only shows them.
   ========================================================================== */
(function () {
  'use strict';

  var E = window.LudoEngine;
  var NS = 'http://www.w3.org/2000/svg';
  var SEAT_COLOR = ['#D8B457', '#7A6BC0', '#3E9E96', '#B87333'];
  var SAVE = 'ludo.save.v1';
  var PREF = 'ludo.pref.v1';
  var SPEED = /[?&]fast=2/.test(location.search) ? 0.07 : /[?&]fast=1/.test(location.search) ? 0.28 : 1;
  var STEP = Math.round(105 * SPEED);   // ms per square while a token walks
  function T(ms) { return Math.round(ms * SPEED); }   // same game, shorter waits when testing

  var $ = function (id) { return document.getElementById(id); };
  var seatName = ['ذهب', 'بنفسج', 'فيروزي', 'نحاسي'];

  /* ---------------------------------------------------------------- state */
  var S = null;                // engine state
  var busy = false;            // something is moving; ignore taps
  var muted = false;
  var count = 4;
  var kinds = {};              // seat -> 'human' | 'ai'
  var labels = {};             // seat -> shown name
  var saved = null;
  var audio = null;
  var tokEls = {};             // "seat:token" -> element
  var lastReason = 'الهدف: 4 قطع فـ الدار قبل الجميع';

  /* ------------------------------------------------------------- geometry */
  var YARD_SLOTS = [[2, 2], [4, 2], [2, 4], [4, 4]];
  var HOME_SLOTS = [
    function (i) { return [6.35, 6.7 + i * 0.53]; },
    function (i) { return [6.7 + i * 0.53, 6.35]; },
    function (i) { return [8.65, 6.7 + i * 0.53]; },
    function (i) { return [6.7 + i * 0.53, 8.65]; }
  ];

  function yardCell(seat, i) {
    var y = E.SEATS[seat].yard, s = YARD_SLOTS[i];
    return [y[0] + s[0], y[1] + s[1]];
  }

  /* centre of a position, in board units (0..15) */
  function posCell(seat, tokenIdx, pos) {
    if (pos === -1) return yardCell(seat, i2(seat, tokenIdx));
    if (pos >= E.GOAL) return HOME_SLOTS[seat](tokenIdx);
    var c = E.cellOf(seat, pos);
    return [c[0] + 0.5, c[1] + 0.5];
  }
  function i2(seat, tokenIdx) { return tokenIdx; }

  /* ------------------------------------------------------------ the board */
  function el(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
    return n;
  }
  function star(cx, cy, r) {
    var p = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 ? r * 0.42 : r;
      p += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(3) + ' ' + (cy + Math.sin(a) * rr).toFixed(3);
    }
    return p + 'Z';
  }

  function buildBoard() {
    var svg = el('svg', { viewBox: '0 0 15 15', 'aria-hidden': 'true' });
    var defs = el('defs');
    var g1 = el('linearGradient', { id: 'ground', x1: '0', y1: '0', x2: '.4', y2: '1' });
    g1.appendChild(el('stop', { offset: '0', 'stop-color': '#141828' }));
    g1.appendChild(el('stop', { offset: '.55', 'stop-color': '#0D111C' }));
    g1.appendChild(el('stop', { offset: '1', 'stop-color': '#0A0D16' }));
    defs.appendChild(g1);
    var g2 = el('radialGradient', { id: 'centreGlow', cx: '.5', cy: '.5', r: '.5' });
    g2.appendChild(el('stop', { offset: '0', 'stop-color': 'rgba(216,180,87,.30)' }));
    g2.appendChild(el('stop', { offset: '1', 'stop-color': 'rgba(216,180,87,0)' }));
    defs.appendChild(g2);
    svg.appendChild(defs);

    /* ground */
    svg.appendChild(el('rect', { x: 0, y: 0, width: 15, height: 15, fill: 'url(#ground)' }));
    svg.appendChild(el('rect', { x: 0.05, y: 0.05, width: 14.9, height: 14.9, rx: 0.6,
      fill: 'none', stroke: 'rgba(216,180,87,.16)', 'stroke-width': 0.07 }));

    /* yards */
    E.SEATS.forEach(function (seat, si) {
      var x = seat.yard[0], y = seat.yard[1], col = SEAT_COLOR[si];
      svg.appendChild(el('rect', { x: x + 0.28, y: y + 0.28, width: 5.44, height: 5.44, rx: 1.15,
        fill: hexA(col, 0.12), stroke: hexA(col, 0.38), 'stroke-width': 0.045 }));
      svg.appendChild(el('rect', { x: x + 1.18, y: y + 1.18, width: 3.64, height: 3.64, rx: 0.9,
        fill: 'rgba(0,0,0,.26)', stroke: hexA(col, 0.2), 'stroke-width': 0.04 }));
      YARD_SLOTS.forEach(function (s) {
        svg.appendChild(el('circle', { cx: x + s[0], cy: y + s[1], r: 0.42,
          fill: 'none', stroke: hexA(col, 0.18), 'stroke-width': 0.035 }));
      });
    });

    /* the 52 track cells */
    E.RING.forEach(function (c, i) {
      var startSeat = -1;
      E.SEATS.forEach(function (s, si) { if (s.ringStart === i) startSeat = si; });
      var safe = E.isSafeRing(i);
      var fill = 'rgba(255,255,255,.062)', stroke = 'rgba(255,255,255,.11)';
      if (startSeat >= 0) {
        fill = hexA(SEAT_COLOR[startSeat], 0.24);
        stroke = hexA(SEAT_COLOR[startSeat], 0.55);
      }
      var r = el('rect', { x: c[0] + 0.07, y: c[1] + 0.07, width: 0.86, height: 0.86, rx: 0.17,
        fill: fill, stroke: stroke, 'stroke-width': 0.035 });
      svg.appendChild(r);
      if (safe) {
        var starCol = startSeat >= 0 ? SEAT_COLOR[startSeat] : '#D8B457';
        svg.appendChild(el('path', { d: star(c[0] + 0.5, c[1] + 0.52, 0.27), fill: hexA(starCol, startSeat >= 0 ? 0.9 : 0.62) }));
      }
    });

    /* home columns */
    E.SEATS.forEach(function (seat, si) {
      seat.home.forEach(function (c, k) {
        svg.appendChild(el('rect', { x: c[0] + 0.07, y: c[1] + 0.07, width: 0.86, height: 0.86, rx: 0.17,
          fill: hexA(SEAT_COLOR[si], 0.2 + k * 0.035), stroke: hexA(SEAT_COLOR[si], 0.42), 'stroke-width': 0.035 }));
      });
    });

    /* centre: four triangles + the badge */
    var mid = 7.5;
    svg.appendChild(el('circle', { cx: mid, cy: mid, r: 2.6, fill: 'url(#centreGlow)' }));
    var tri = [
      [[6, 6], [9, 6], [mid, mid]],   /* top  -> violet */
      [[9, 6], [9, 9], [mid, mid]],   /* right-> teal   */
      [[9, 9], [6, 9], [mid, mid]],   /* bottom-> copper*/
      [[6, 9], [6, 6], [mid, mid]]    /* left -> gold   */
    ];
    var triSeat = [1, 2, 3, 0];
    tri.forEach(function (t, i) {
      svg.appendChild(el('path', {
        d: 'M' + t[0][0] + ' ' + t[0][1] + 'L' + t[1][0] + ' ' + t[1][1] + 'L' + t[2][0] + ' ' + t[2][1] + 'Z',
        fill: hexA(SEAT_COLOR[triSeat[i]], 0.19), stroke: hexA(SEAT_COLOR[triSeat[i]], 0.34), 'stroke-width': 0.03
      }));
    });
    svg.appendChild(el('rect', { x: 6, y: 6, width: 3, height: 3, rx: 0.24, fill: 'rgba(10,13,22,.35)',
      stroke: 'rgba(216,180,87,.28)', 'stroke-width': 0.035 }));
    svg.appendChild(el('circle', { cx: mid, cy: mid, r: 0.66, fill: '#0A0D16', 'fill-opacity': 0.92,
      stroke: 'rgba(216,180,87,.45)', 'stroke-width': 0.045 }));
    svg.appendChild(el('image', { href: 'assets/mark.png', x: mid - 0.44, y: mid - 0.44, width: 0.88, height: 0.88 }));

    /* layer for the "where will it land" markers */
    svg.appendChild(el('g', { id: 'marks' }));

    $('board').insertBefore(svg, $('tokens'));
  }

  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ------------------------------------------------------------- tokens */
  function makeTokens() {
    var box = $('tokens');
    box.innerHTML = '';
    tokEls = {};
    S.seats.forEach(function (seat) {
      for (var t = 0; t < 4; t++) {
        var d = document.createElement('div');
        d.className = 'tok';
        d.dataset.seat = seat;
        d.dataset.token = t;
        box.appendChild(d);
        tokEls[seat + ':' + t] = d;
      }
    });
  }

  /* Where every token sits. Tokens that share a cell are spread a little so
     you can see all of them, whatever colour they are. */
  function cellKey(seat, t, pos) {
    if (pos < 0) return 'y' + seat + ':' + t;            /* yard: one slot each */
    if (pos >= E.GOAL) return 'h' + seat + ':' + t;      /* home: one pip each  */
    var c = E.cellOf(seat, pos);
    return 'c' + c[0] + ',' + c[1];
  }

  var SPREAD = {
    2: [[-0.2, 0], [0.2, 0]],
    3: [[0, -0.22], [-0.19, 0.14], [0.19, 0.14]],
    4: [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]
  };

  function layout() {
    var groups = {};
    S.seats.forEach(function (seat) {
      S.tokens[seat].forEach(function (pos, t) {
        var k = cellKey(seat, t, pos);
        (groups[k] = groups[k] || []).push(seat + ':' + t);
      });
    });
    var spots = {};
    S.seats.forEach(function (seat) {
      S.tokens[seat].forEach(function (pos, t) {
        var id = seat + ':' + t;
        var group = groups[cellKey(seat, t, pos)];
        var n = group.length, idx = group.indexOf(id);
        var base = posCell(seat, t, pos);
        var off = [0, 0];
        if (n > 1) {
          if (SPREAD[n]) off = SPREAD[n][idx];
          else {
            var a = (idx / n) * Math.PI * 2 - Math.PI / 2;
            off = [Math.cos(a) * 0.24, Math.sin(a) * 0.24];
          }
        }
        spots[id] = { c: [base[0] + off[0], base[1] + off[1]], stack: n, idx: idx };
      });
    });
    return spots;
  }

  function place(node, c) {
    node.style.left = (c[0] / 15 * 100) + '%';
    node.style.top = (c[1] / 15 * 100) + '%';
  }

  function renderTokens() {
    var spots = layout();
    var movable = {};
    if (S.phase === 'select' && S.moves && S.moves.length > 1 && !busy && isHuman(currentSeat())) {
      S.moves.forEach(function (m) { movable[m.seat + ':' + m.token] = m; });
    }
    S.seats.forEach(function (seat) {
      S.tokens[seat].forEach(function (pos, t) {
        var node = tokEls[seat + ':' + t];
        if (!node) return;
        var sp = spots[seat + ':' + t];
        place(node, sp.c);
        node.classList.toggle('home', pos >= E.GOAL);
        node.classList.toggle('stack', sp.stack > 1);
        var can = movable[seat + ':' + t];
        node.classList.toggle('movable', !!can);
        node.style.pointerEvents = can ? 'auto' : 'none';
        node.style.zIndex = can ? 20 : 2 + sp.idx;
      });
    });
  }

  /* destination markers: this is the "what can move, and why" layer */
  function renderMarks() {
    var g = document.getElementById('marks');
    if (!g) return;
    while (g.firstChild) g.removeChild(g.firstChild);
    if (S.phase !== 'select' || !S.moves || busy || !isHuman(currentSeat())) return;
    var drawn = {};
    S.moves.forEach(function (m) {
      var c = posCell(m.seat, m.token, m.to);
      var key = c.join(',');
      if (drawn[key]) return;
      drawn[key] = 1;
      var hot = m.captures.length > 0;
      g.appendChild(el('rect', { x: c[0] - 0.5 + 0.07, y: c[1] - 0.5 + 0.07, width: 0.86, height: 0.86, rx: 0.18,
        fill: hot ? 'rgba(216,120,87,.3)' : 'rgba(216,180,87,.26)',
        stroke: hot ? '#E8A07A' : '#F0D089', 'stroke-width': 0.06 }));
      var glyph = hot ? '✕' : m.finishes ? '⌂' : '';
      if (glyph) {
        var t = el('text', { x: c[0], y: c[1] + 0.03, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
          'font-size': 0.5, 'font-weight': 'bold', fill: hot ? '#FFD9C6' : '#FFF0C8', 'font-family': 'sans-serif' });
        t.textContent = glyph;
        g.appendChild(t);
      }
    });
  }

  /* ------------------------------------------------------------- helpers */
  function currentSeat() { return S.seats[S.turn]; }
  function isHuman(seat) { return S.kinds[seat] !== 'ai'; }
  function humanSeats() { return S.seats.filter(isHuman); }
  function firstHuman() { return humanSeats()[0]; }
  function nameOf(seat) { return S.names[seat] || seatName[seat]; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* --------------------------------------------------------------- sound */
  function ac() {
    if (!audio) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (C) audio = new C();
    }
    if (audio && audio.state === 'suspended') audio.resume();
    return audio;
  }
  function tone(freq, dur, type, gain, slideTo, delay) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function sfx(name) {
    if (muted) return;
    try {
      if (name === 'dice') {
        for (var i = 0; i < 5; i++) tone(180 + Math.random() * 260, 0.035, 'square', 0.035, 120, i * 0.055);
        tone(90, 0.12, 'sine', 0.07, 60, 0.3);
      } else if (name === 'step') {
        tone(560 + Math.random() * 40, 0.04, 'sine', 0.05, 470);
      } else if (name === 'capture') {
        tone(330, 0.2, 'sawtooth', 0.075, 70);
        tone(160, 0.24, 'square', 0.05, 50, 0.04);
      } else if (name === 'home') {
        tone(784, 0.1, 'sine', 0.075); tone(1046, 0.16, 'sine', 0.07, null, 0.1);
      } else if (name === 'win') {
        [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.08, null, i * 0.12); });
      } else if (name === 'tap') {
        tone(430, 0.05, 'sine', 0.05, 380);
      } else if (name === 'out') {
        tone(420, 0.08, 'triangle', 0.06, 620);
      }
    } catch (e) { /* sound is a bonus, never a blocker */ }
  }

  /* --------------------------------------------------------------- save */
  function save() {
    if (!S) return;
    try {
      localStorage.setItem(SAVE, JSON.stringify({ state: S, labels: labels, muted: muted, ts: Date.now() }));
    } catch (e) {}
  }
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !d.state || d.state.phase === 'over') return null;
      return d;
    } catch (e) { return null; }
  }
  function savePrefs() {
    try { localStorage.setItem(PREF, JSON.stringify({ muted: muted, count: count, kinds: kinds })); } catch (e) {}
  }
  function loadPrefs() {
    try {
      var d = JSON.parse(localStorage.getItem(PREF) || '{}');
      if (typeof d.muted === 'boolean') muted = d.muted;
      if (d.count) count = d.count;
      if (d.kinds) kinds = d.kinds;
    } catch (e) {}
  }

  /* ------------------------------------------------------------- screens */
  function show(id) {
    ['home', 'game'].forEach(function (s) { $(s).classList.toggle('hidden', s !== id); });
  }

  function defaultKinds(n) {
    var seats = pickSeats(n), k = {};
    seats.forEach(function (s, i) { k[s] = i === 0 ? 'human' : 'ai'; });
    return k;
  }
  function pickSeats(n) {
    if (n === 2) return [0, 2];
    if (n === 3) return [0, 1, 2];
    return [0, 1, 2, 3];
  }

  function buildHome() {
    $('countSeg').querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('on', +b.dataset.count === count);
    });
    var seats = pickSeats(count);
    var list = $('seatList');
    list.innerHTML = '';
    seats.forEach(function (seat, i) {
      if (!kinds[seat]) kinds[seat] = i === 0 ? 'human' : 'ai';
      var li = document.createElement('li');
      li.className = 'seat';
      li.dataset.seat = seat;
      li.innerHTML =
        '<span class="swatch"></span>' +
        '<span class="nm">' + escapeHtml(seatName[seat]) + '</span>' +
        '<span class="kind">' +
        '<button data-kind="human" class="' + (kinds[seat] === 'human' ? 'on' : '') + '">أنا</button>' +
        '<button data-kind="ai" class="' + (kinds[seat] === 'ai' ? 'on' : '') + '">الحاسوب</button>' +
        '</span>';
      li.querySelectorAll('.kind button').forEach(function (b) {
        b.addEventListener('click', function () {
          sfx('tap');
          kinds[seat] = b.dataset.kind;
          savePrefs();
          buildHome();
        });
      });
      list.appendChild(li);
    });
    var s = loadSave();
    saved = s;
    if (s) {
      $('resume').classList.remove('hidden');
      var st = s.state;
      var who = st.seats.map(function (x) { return (s.labels && s.labels[x]) || seatName[x]; }).join(' · ');
      $('resumeSub').textContent = who;
    } else {
      $('resume').classList.add('hidden');
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* ----------------------------------------------------------- game start */
  function startGame(seats, k) {
    labels = {};
    var h = 0, a = 0;
    seats.forEach(function (seat) {
      if (k[seat] === 'ai') { labels[seat] = a === 0 ? 'الحاسوب' : 'الحاسوب ' + (a + 1); a++; }
      else { labels[seat] = h === 0 ? 'أنت' : 'لاعب ' + (h + 1); h++; }
    });
    S = E.newGame({ seats: seats, kinds: k, names: labels });
    busy = false;
    lastReason = 'الهدف: 4 قطع فـ الدار قبل الجميع';
    show('game');
    makeTokens();
    renderAll();
    save();
    if (!isHuman(currentSeat())) scheduleAI(T(900));
  }

  function resumeGame(d) {
    S = d.state;
    labels = d.labels || {};
    muted = !!d.muted;
    applyMute();
    busy = false;
    show('game');
    makeTokens();
    renderAll();
    if (!isHuman(currentSeat())) scheduleAI(T(700));
  }

  /* -------------------------------------------------------------- render */
  function renderAll() {
    if (!S) return;
    renderChips();
    renderTokens();
    renderMarks();
    renderControls();
  }

  /* Four chips, one at each corner of the board, in the seat's own corner. */
  function renderChips() {
    var top = $('chipsTop'), bot = $('chipsBot');
    top.innerHTML = '';
    bot.innerHTML = '';

    function chip(seat) {
      var li = document.createElement('div');
      var on = currentSeat() === seat && S.phase !== 'over';
      li.className = 'pchip' + (on ? ' on' : '');
      li.dataset.seat = seat;
      var pips = S.tokens[seat].map(function (p) {
        return '<i class="' + (p >= E.GOAL ? 'h' : p >= 0 ? 't' : '') + '"></i>';
      }).join('');
      li.innerHTML = '<span class="top"><span class="dot" style="background:' + SEAT_COLOR[seat] + ';color:' + SEAT_COLOR[seat] + '"></span>' +
        '<span class="nm">' + escapeHtml(nameOf(seat)) + '</span></span>' +
        '<span class="pips">' + pips + '</span>';
      return li;
    }
    function slot(row, seat) {
      if (seat === null) {
        var sp = document.createElement('span');
        sp.className = 'spacer';
        row.appendChild(sp);
        return;
      }
      row.appendChild(chip(seat));
    }
    function has(seat) { return S.seats.indexOf(seat) >= 0; }
    slot(top, has(0) ? 0 : null);
    slot(top, has(1) ? 1 : null);
    slot(bot, has(3) ? 3 : null);
    slot(bot, has(2) ? 2 : null);
  }

  function renderControls() {
    var seat = currentSeat();
    var mine = isHuman(seat);
    var title, sub;

    if (S.phase === 'over') {
      title = nameOf(S.winner) + ' ربح';
      sub = 'كل القطع وصلو للدار';
    } else if (S.phase === 'select') {
      title = mine ? 'دورك' : 'دور ' + nameOf(seat);
      if (!mine) sub = 'الحاسوب كيلعب…';
      else sub = S.moves.length === 1 ? 'حركة وحدة — كتمشي بوحدها' : 'كليكي على القطعة اللي بغيتي تحركها';
    } else {
      title = mine ? 'دورك' : 'دور ' + nameOf(seat);
      sub = mine ? 'دق الزهر' : 'الحاسوب كيفكر…';
    }
    $('statusTitle').textContent = title;
    $('statusSub').textContent = sub;

    var dice = $('dice');
    var canTap = mine && S.phase === 'roll' && !busy;
    dice.classList.toggle('tapable', canTap);
    if (!canTap && S.dice) setFace(S.dice);
    if (S.dice === null) setFace(0);

    $('hint').textContent = lastReason;
  }

  function setFace(v) {
    var f = $('dice').querySelector('.face');
    f.dataset.face = String(v || 0);
  }

  /* ------------------------------------------------------------ the dice */
  function tapDice() {
    if (!S || busy || S.phase !== 'roll') return;
    if (!isHuman(currentSeat())) return;
    rollNow();
  }

  function rollNow(forced) {
    busy = true;
    renderControls();
    var d = forced || (1 + Math.floor(Math.random() * 6));
    var dice = $('dice');
    dice.classList.add('rolling');
    sfx('dice');
    var f = dice.querySelector('.face');
    var ticks = 0;
    var spin = setInterval(function () {
      f.dataset.face = String(1 + Math.floor(Math.random() * 6));
      if (++ticks > 6) clearInterval(spin);
    }, 55);
    setTimeout(function () {
      dice.classList.remove('rolling');
      setFace(d);
      dice.classList.add('landed');
      setTimeout(function () { dice.classList.remove('landed'); }, T(360));
      S = E.roll(S, d);
      afterRoll(d);
    }, T(430));
  }

  function afterRoll(d) {
    var last = S.last;
    if (last.type === 'forfeit') {
      lastReason = 'تلاتة ستات! الدور طار';
      busy = true;
      renderAll(); save();
      setTimeout(function () { busy = false; nextTurn(); }, T(950));
      return;
    }
    if (last.type === 'nomove') {
      lastReason = d + ' — ما كاين حتى حركة، الدور كيدوز';
      busy = true;
      renderAll(); save();
      setTimeout(function () { busy = false; nextTurn(); }, T(950));
      return;
    }
    /* a move exists */
    busy = false;
    var seat = currentSeat();
    if (S.moves.length === 1) {
      lastReason = 'حركة وحدة، كتمشي بوحدها';
      var only = S.moves[0];
      renderAll();
      setTimeout(function () {
        if (S.phase === 'select' && S.moves && S.moves.length === 1) performMove(only);
      }, T(460));
      return;
    }
    renderAll();
    if (!isHuman(seat)) {
      setTimeout(function () {
        if (S.phase !== 'select') return;
        performMove(E.aiPick(S, S.moves));
      }, T(620));
    }
  }

  /* --------------------------------------------------------- the walking */
  function performMove(m) {
    if (!m || S.phase !== 'select') return;
    busy = true;
    renderMarks();
    var node = tokEls[m.seat + ':' + m.token];
    var path = [];
    if (m.enters) path = [0];
    else for (var p = m.from + 1; p <= m.to; p++) path.push(p);

    var i = 0;
    function step() {
      if (i >= path.length) { finish(); return; }
      var c = posCell(m.seat, m.token, path[i]);
      place(node, c);
      node.classList.add('sel');
      sfx('step');
      i++;
      setTimeout(step, STEP);
    }
    function finish() {
      var captured = m.captures.slice();
      S = E.play(S, m);
      node.classList.remove('sel');
      /* send the caught tokens back to their yards */
      captured.forEach(function (c) {
        var n2 = tokEls[c.seat + ':' + c.token];
        if (!n2) return;
        n2.classList.add('fly');
        var yard = yardCell(c.seat, c.token);
        place(n2, yard);
        setTimeout(function () { n2.classList.remove('fly'); }, T(400));
      });
      if (captured.length) sfx('capture');
      if (m.finishes) sfx('home');

      var who = nameOf(m.seat);
      if (m.finishes) lastReason = who === 'أنت' ? 'قطعة وصلات للدار!' : 'قطعة ديال ' + who + ' وصلات للدار';
      else if (captured.length) lastReason = who === 'أنت' ? 'كليتي ' + (captured.length > 1 ? captured.length + ' قطع' : 'قطعة') + ' ديال ' + nameOf(captured[0].seat) : 'القطعة ديال ' + who + ' كلات ' + (captured.length > 1 ? captured.length + ' قطع' : 'قطعة');
      else if (m.enters) lastReason = who === 'أنت' ? 'خرجت قطعة جديدة' : who + ' خرج قطعة جديدة';
      else lastReason = '';

      setTimeout(function () {
        busy = false;
        renderAll();
        save();
        if (S.phase === 'over') { win(); return; }
        var extra = S.turn === m.seat;
        if (extra) lastReason = (lastReason ? lastReason + ' · ' : '') + 'دور زايد';
        nextTurn();
      }, T(captured.length ? 380 : 60));
    }
    step();
  }

  /* ------------------------------------------------------------ the turn */
  function nextTurn() {
    if (!S || S.phase === 'over') return;
    busy = false;
    renderAll();
    save();
    var seat = currentSeat();
    if (!isHuman(seat)) scheduleAI(T(780));
    else { lastReason = lastReason || ''; renderControls(); }
  }

  function scheduleAI(delay) {
    busy = true;
    renderControls();
    setTimeout(function () {
      if (!S || S.phase !== 'roll') { busy = false; return; }
      if (isHuman(currentSeat())) { busy = false; return; }
      rollNow();
    }, delay);
  }

  /* --------------------------------------------------------------- win */
  function win() {
    sfx('win');
    var seat = S.winner;
    var human = firstHuman();
    var mine = seat === human;
    $('winKicker').textContent = 'اللعبة سالات · ' + (S.turnNo || 0) + ' دورة';
    $('winTitle').textContent = mine ? 'ربحتي!' : 'ربح ' + nameOf(seat);
    $('winSub').textContent = mine ? 'أربع قطع ديالك فـ الدار' : 'أربع قطع ديال ' + nameOf(seat) + ' فـ الدار';
    var homeCounts = S.seats.map(function (s) {
      return '<div' + (s === seat ? ' class="w"' : '') + '><b>' +
        S.tokens[s].filter(function (p) { return p >= E.GOAL; }).length + '</b><i>' +
        escapeHtml(nameOf(s)) + '</i></div>';
    }).join('');
    $('winStats').innerHTML = homeCounts;
    $('win').classList.remove('hidden');
    busy = true;
    save();
    try { localStorage.removeItem(SAVE); } catch (e) {}
  }

  /* ------------------------------------------------------------- wiring */
  function applyMute() {
    document.body.classList.toggle('muted', muted);
  }

  function init() {
    /* a read-only handle for automated play-throughs (?debug=1) */
    if (/[?&]debug=1/.test(location.search)) {
      Object.defineProperty(window, '__ludo', {
        get: function () {
          return {
            state: S, engine: E,
            pick: function () { return S && S.moves ? E.aiPick(S, S.moves) : null; },
            roll: function (d) { if (S && S.phase === 'roll' && !busy) rollNow(d); }
          };
        }
      });
    }
    loadPrefs();
    applyMute();
    buildBoard();
    buildHome();

    $('countSeg').querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        sfx('tap');
        count = +b.dataset.count;
        kinds = defaultKinds(count);
        savePrefs();
        buildHome();
      });
    });

    $('start').addEventListener('click', function () {
      sfx('tap');
      ac();
      var seats = pickSeats(count), k = {};
      seats.forEach(function (s) { k[s] = kinds[s] || 'ai'; });
      startGame(seats, k);
    });

    $('resume').addEventListener('click', function () {
      sfx('tap');
      if (saved) resumeGame(saved);
    });

    $('dice').addEventListener('click', tapDice);

    $('tokens').addEventListener('click', function (ev) {
      var node = ev.target.closest ? ev.target.closest('.tok') : null;
      if (!node) return;
      if (!S || busy || S.phase !== 'select') return;
      if (!isHuman(currentSeat())) return;
      var seat = +node.dataset.seat, t = +node.dataset.token;
      if (seat !== currentSeat()) return;
      var m = (S.moves || []).filter(function (x) { return x.token === t; })[0];
      if (!m) return;
      sfx('tap');
      performMove(m);
    });

    function toggleMute(ev) {
      ev.stopPropagation();
      muted = !muted;
      applyMute();
      savePrefs();
      save();
      if (!muted) sfx('tap');
    }
    $('homeSound').addEventListener('click', toggleMute);
    $('gameSound').addEventListener('click', toggleMute);

    function openRules(ev) { ev.stopPropagation(); $('rules').classList.remove('hidden'); }
    $('homeRules').addEventListener('click', openRules);
    $('gameRules').addEventListener('click', openRules);
    $('rulesClose').addEventListener('click', function () { $('rules').classList.add('hidden'); });
    $('rules').addEventListener('click', function (ev) {
      if (ev.target === $('rules')) $('rules').classList.add('hidden');
    });

    $('gameBack').addEventListener('click', function () {
      save();
      show('home');
      buildHome();
    });

    $('againBtn').addEventListener('click', function () {
      $('win').classList.add('hidden');
      var seats = S.seats.slice(), k = {};
      seats.forEach(function (s) { k[s] = S.kinds[s]; });
      startGame(seats, k);
    });
    $('winHome').addEventListener('click', function () {
      $('win').classList.add('hidden');
      S = null;
      show('home');
      buildHome();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') save();
    });
    window.addEventListener('pagehide', save);

    /* the board and the tokens must not drag the page around */
    document.addEventListener('touchmove', function (ev) {
      if (ev.target.closest && ev.target.closest('.board')) ev.preventDefault();
    }, { passive: false });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
