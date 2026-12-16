/* ==========================================================================
   بارشيسي — the screen, the dice, the pieces.
   Rules live in engine.js. This file only draws them and lets you play.
   ========================================================================== */
(function () {
  'use strict';
  var E = window.ParchisEngine;
  var NS = 'http://www.w3.org/2000/svg';
  var COLOR = ['#E03A2F', '#2FA05A', '#F2B21B', '#2E74C9'];
  var DARK = ['#A81E16', '#1B6E3B', '#B87F06', '#1B4F92'];
  var NAMES = ['حمر', 'خضر', 'صفر', 'زرق'];
  var SAVE = 'parchis.save.v1';
  var SPEED = /[?&]fast=/.test(location.search) ? 0.3 : 1;
  var STEP = Math.round(105 * SPEED);
  function T(ms) { return Math.round(ms * SPEED); }

  var $ = function (id) { return document.getElementById(id); };
  var S = null, busy = false, armed = null, saved = null, count = 4, kinds = {}, labels = {};
  var tokEls = {}, audio = null, muted = false, lastMsg = '';

  /* ------------------------------------------------------------ geometry */
  var SOCK = [[2.75, 2.75], [5.25, 2.75], [2.75, 5.25], [5.25, 5.25]];
  /* red comes in from the left lane, green from the bottom, yellow from the
     right, blue from the top — so each one's triangle is on that side. */
  var META_SPOT = [
    [[8.35, 9.2], [8.35, 9.8], [8.75, 9.2], [8.75, 9.8]],
    [[9.2, 10.65], [9.8, 10.65], [9.2, 10.95], [9.8, 10.95]],
    [[10.65, 9.2], [10.65, 9.8], [10.95, 9.2], [10.95, 9.8]],
    [[9.2, 8.35], [9.8, 8.35], [9.2, 8.75], [9.8, 8.75]]
  ];

  function posCell(seat, t, pos) {
    if (pos < 0) {
      var y = E.SEATS[seat].yard, s = SOCK[t];
      return [y[0] + s[0], y[1] + s[1]];
    }
    if (pos >= E.META) return META_SPOT[seat][t];
    var c = E.cellOf(seat, pos);
    return [c[0] + 0.5, c[1] + 0.5];
  }

  /* --------------------------------------------------------------- board */
  function el(tag, a) {
    var n = document.createElementNS(NS, tag);
    for (var k in a) if (a[k] !== undefined) n.setAttribute(k, a[k]);
    return n;
  }

  function buildBoard() {
    var svg = el('svg', { viewBox: '0 0 21 21' });
    var defs = el('defs');

    function lin(id, stops, x1, y1, x2, y2) {
      var g = el('linearGradient', { id: id, x1: x1 || '0', y1: y1 || '0', x2: x2 || '0', y2: y2 || '1' });
      stops.forEach(function (st) { g.appendChild(el('stop', { offset: st[0], 'stop-color': st[1] })); });
      defs.appendChild(g);
    }
    function rad(id, stops, cx, cy, r) {
      var g = el('radialGradient', { id: id, cx: cx || '50%', cy: cy || '40%', r: r || '70%' });
      stops.forEach(function (st) { g.appendChild(el('stop', { offset: st[0], 'stop-color': st[1], 'stop-opacity': st[2] })); });
      defs.appendChild(g);
    }

    lin('wood', [['0', '#B07A43'], ['.35', '#96602F'], ['.62', '#7A4B22'], ['1', '#5A3416']], '0', '0', '.8', '1');
    var grain = el('filter', { id: 'grain', x: '0', y: '0', width: '100%', height: '100%' });
    grain.appendChild(el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.012 0.55', numOctaves: '4', seed: '7' }));
    grain.appendChild(el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 0.18  0 0 0 0 0.10  0 0 0 0 0.04  0 0 0 -0.35 0.28' }));
    defs.appendChild(grain);

    lin('paper', [['0', '#FDF6E4'], ['.55', '#F8EED6'], ['1', '#EFE1BF']], '0', '0', '.25', '1');
    var tooth = el('filter', { id: 'tooth', x: '0', y: '0', width: '100%', height: '100%' });
    tooth.appendChild(el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9', numOctaves: '2', seed: '3' }));
    tooth.appendChild(el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.16  0 0 0 -0.6 0.30' }));
    defs.appendChild(tooth);

    var YARD_STOPS = [
      [['0', '#F2665A'], ['.55', '#DC3527'], ['1', '#A81E16']],
      [['0', '#5FC183'], ['.55', '#2E9E58'], ['1', '#186B39']],
      [['0', '#FFD65C'], ['.55', '#F0B01A'], ['1', '#B87F06']],
      [['0', '#6FA8EC'], ['.55', '#2E74C9'], ['1', '#1B4F92']]
    ];
    YARD_STOPS.forEach(function (st, i) { lin('yard' + i, st, '0', '0', '.2', '1'); });
    rad('gloss', [['0', 'rgba(255,255,255,.55)'], ['.55', 'rgba(255,255,255,.10)'], ['1', 'rgba(255,255,255,0)']], '30%', '18%', '80%');
    rad('socket', [['0', 'rgba(0,0,0,.34)'], ['.7', 'rgba(0,0,0,.18)'], ['1', 'rgba(0,0,0,.06)']], '50%', '42%', '70%');
    svg.appendChild(defs);

    var W = el('g');
    svg.appendChild(W);

    W.appendChild(el('rect', { x: 0, y: 0, width: 21, height: 21, fill: 'url(#wood)' }));
    W.appendChild(el('rect', { x: 0, y: 0, width: 21, height: 21, filter: 'url(#grain)', opacity: '0.9' }));
    W.appendChild(el('rect', { x: 0.08, y: 0.08, width: 20.84, height: 20.84, rx: 0.4,
      fill: 'none', stroke: 'rgba(255,255,255,.22)', 'stroke-width': 0.09 }));
    W.appendChild(el('rect', { x: 0.62, y: 0.62, width: 19.76, height: 19.76, rx: 0.2,
      fill: 'none', stroke: 'rgba(0,0,0,.55)', 'stroke-width': 0.18 }));

    var P = el('g', { transform: 'translate(1,1)' });
    W.appendChild(P);
    P.appendChild(el('rect', { x: 0, y: 0, width: 19, height: 19, fill: 'url(#paper)' }));
    P.appendChild(el('rect', { x: 0, y: 0, width: 19, height: 19, filter: 'url(#tooth)', opacity: '0.85' }));
    P.appendChild(el('rect', { x: 0, y: 0, width: 19, height: 19, fill: 'none',
      stroke: 'rgba(120,95,60,.35)', 'stroke-width': 0.07 }));
    P.appendChild(el('rect', { x: 0.1, y: 0.1, width: 18.8, height: 18.8, fill: 'none',
      stroke: 'rgba(90,60,20,.16)', 'stroke-width': 0.45 }));

    E.SEATS.forEach(function (seat, si) {
      var x = seat.yard[0], y = seat.yard[1];
      P.appendChild(el('rect', { x: x + 0.72, y: y + 0.72, width: 6.56, height: 6.56, rx: 0.5,
        fill: 'rgba(0,0,0,.16)' }));
      P.appendChild(el('rect', { x: x + 0.72, y: y + 0.72, width: 6.56, height: 6.56, rx: 0.5,
        fill: 'url(#yard' + si + ')', stroke: 'rgba(0,0,0,.38)', 'stroke-width': 0.08 }));
      P.appendChild(el('rect', { x: x + 0.72, y: y + 0.72, width: 6.56, height: 6.56, rx: 0.5,
        fill: 'url(#gloss)' }));
      P.appendChild(el('rect', { x: x + 0.8, y: y + 0.8, width: 6.4, height: 6.4, rx: 0.45,
        fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 0.07 }));
      SOCK.forEach(function (s) {
        P.appendChild(el('circle', { cx: x + s[0], cy: y + s[1], r: 0.7, fill: 'url(#socket)' }));
        P.appendChild(el('circle', { cx: x + s[0], cy: y + s[1], r: 0.7, fill: 'none',
          stroke: 'rgba(0,0,0,.32)', 'stroke-width': 0.05 }));
        P.appendChild(el('circle', { cx: x + s[0], cy: y + s[1] - 0.1, r: 0.56, fill: 'none',
          stroke: 'rgba(255,255,255,.24)', 'stroke-width': 0.05 }));
      });
    });

    var startSeat = {};
    E.SEATS.forEach(function (s, i) { startSeat[s.start] = i; });
    E.RING.forEach(function (c, i) {
      var owner = startSeat[i];
      var safe = E.isSafeRing(i);
      var fill = '#FFFDF4', stroke = '#B39B72';
      if (owner !== undefined) { fill = COLOR[owner]; stroke = DARK[owner]; }
      P.appendChild(el('rect', { x: c[0] + 0.012, y: c[1] + 0.012, width: 0.976, height: 0.976, rx: 0.05,
        fill: fill, stroke: stroke, 'stroke-width': 0.05 }));
      if (owner === undefined) {
        P.appendChild(el('rect', { x: c[0] + 0.07, y: c[1] + 0.07, width: 0.86, height: 0.86, rx: 0.04,
          fill: 'none', stroke: 'rgba(255,255,255,.8)', 'stroke-width': 0.035 }));
      }
      var num = el('text', {
        x: c[0] + 0.5, y: c[1] + 0.69, 'text-anchor': 'middle',
        'font-size': 0.33, 'font-family': 'Georgia,"Times New Roman",serif', 'font-weight': '700',
        fill: owner !== undefined ? 'rgba(255,255,255,.92)' : '#8A7754'
      });
      num.textContent = String(i + 1);
      P.appendChild(num);
      if (safe) {
        var st = el('text', { x: c[0] + 0.5, y: c[1] + 0.32, 'text-anchor': 'middle',
          'font-size': 0.24, fill: '#B99A4A' });
        st.textContent = '\u2605';
        P.appendChild(st);
      }
    });

    E.SEATS.forEach(function (seat, si) {
      seat.lane.forEach(function (c, k) {
        P.appendChild(el('rect', { x: c[0] + 0.012, y: c[1] + 0.012, width: 0.976, height: 0.976, rx: 0.05,
          fill: COLOR[si], stroke: DARK[si], 'stroke-width': 0.05, opacity: (0.82 + k * 0.025).toFixed(3) }));
      });
    });

    var m = 9.5;
    var tri = [
      [[8, 11], [11, 11], [m, m]],
      [[11, 11], [11, 8], [m, m]],
      [[11, 8], [8, 8], [m, m]],
      [[8, 8], [8, 11], [m, m]]
    ];
    var triSeat = [1, 2, 3, 0];
    tri.forEach(function (t, i) {
      P.appendChild(el('path', {
        d: 'M' + t[0][0] + ' ' + t[0][1] + 'L' + t[1][0] + ' ' + t[1][1] + 'L' + t[2][0] + ' ' + t[2][1] + 'Z',
        fill: COLOR[triSeat[i]], stroke: DARK[triSeat[i]], 'stroke-width': 0.06
      }));
    });
    P.appendChild(el('path', { d: 'M8 11L11 11L11 8L8 8Z', fill: 'url(#gloss)', opacity: '0.7' }));
    P.appendChild(el('rect', { x: 8, y: 8, width: 3, height: 3, fill: 'none',
      stroke: 'rgba(255,255,255,.75)', 'stroke-width': 0.08 }));
    P.appendChild(el('circle', { cx: m, cy: m, r: 0.62, fill: '#FFFDF7', stroke: '#C9A64E', 'stroke-width': 0.11 }));
    P.appendChild(el('circle', { cx: m, cy: m, r: 0.5, fill: 'none', stroke: 'rgba(180,150,90,.45)', 'stroke-width': 0.05 }));
    var star = el('text', { x: m, y: m + 0.16, 'text-anchor': 'middle', 'font-size': 0.62, fill: '#D9B463' });
    star.textContent = '★';
    P.appendChild(star);

    P.appendChild(el('g', { id: 'marks' }));

    $('board').insertBefore(svg, $('tokens'));
  }

  /* -------------------------------------------------------------- tokens */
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

  function cellKey(seat, t, pos) {
    if (pos < 0) return 'y' + seat + ':' + t;
    if (pos >= E.META) return 'm' + seat + ':' + t;
    if (pos < 60) return 'c' + E.ringOf(seat, pos);
    return 'l' + seat + ':' + pos;      /* the lane is private */
  }

  function layout() {
    var groups = {}, spots = {};
    S.seats.forEach(function (seat) {
      S.tokens[seat].forEach(function (pos, t) {
        var key = cellKey(seat, t, pos);
        (groups[key] = groups[key] || []).push(seat + ':' + t);
      });
    });
    var SPREAD = { 2: [[-0.19, 0], [0.19, 0]], 3: [[0, -0.2], [-0.17, 0.13], [0.17, 0.13]],
                   4: [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]] };
    S.seats.forEach(function (seat) {
      S.tokens[seat].forEach(function (pos, t) {
        var id = seat + ':' + t;
        var grp = groups[cellKey(seat, t, pos)] || [id];
        var n = grp.length, idx = grp.indexOf(id);
        var base = posCell(seat, t, pos), off = [0, 0];
        if (n > 1 && SPREAD[n]) off = SPREAD[n][idx];
        spots[id] = { c: [base[0] + off[0], base[1] + off[1]], stack: n, idx: idx };
      });
    });
    return spots;
  }

  function place(node, c) {
    node.style.left = ((c[0] + 1) / 21 * 100) + '%';
    node.style.top = ((c[1] + 1) / 21 * 100) + '%';
  }

  function renderTokens() {
    var spots = layout();
    var movable = {};
    if (S.phase === 'select' && !busy && isHuman(currentSeat()) && armed) {
      movesForArmed().forEach(function (m) { movable[m.seat + ':' + m.token] = m; });
    }
    S.seats.forEach(function (seat) {
      S.tokens[seat].forEach(function (pos, t) {
        var node = tokEls[seat + ':' + t];
        if (!node) return;
        var sp = spots[seat + ':' + t];
        place(node, sp.c);
        node.classList.toggle('meta', pos >= E.META);
        node.classList.toggle('stack', sp.stack > 1);
        var can = movable[seat + ':' + t];
        node.classList.toggle('movable', !!can);
        node.style.pointerEvents = can ? 'auto' : 'none';
        node.style.zIndex = can ? 30 : 5 + sp.idx;
      });
    });
  }

  /* landing markers for the armed die */
  function renderMarks() {
    var g = document.getElementById('marks');
    if (!g) return;
    while (g.firstChild) g.removeChild(g.firstChild);
    if (S.phase !== 'select' || busy || !armed || !isHuman(currentSeat())) return;
    var drawn = {};
    movesForArmed().forEach(function (m) {
      var c = posCell(m.seat, m.token, m.to);
      var key = c.join(',');
      if (drawn[key]) return;
      drawn[key] = 1;
      var hot = m.captures && m.captures.length;
      g.appendChild(el('rect', { x: c[0] - 0.5 + 0.05, y: c[1] - 0.5 + 0.05, width: 0.9, height: 0.9, rx: 0.12,
        fill: hot ? 'rgba(224,58,47,.35)' : 'rgba(255,255,255,.42)',
        stroke: hot ? '#B0211A' : '#FFF8E7', 'stroke-width': 0.09 }));
      var glyph = hot ? '✕' : m.finishes ? '★' : '';
      if (glyph) {
        var tx = el('text', { x: c[0], y: c[1] + 0.02, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
          'font-size': 0.5, 'font-weight': 'bold', fill: hot ? '#8E1610' : '#8A6A16', 'font-family': 'sans-serif' });
        tx.textContent = glyph;
        g.appendChild(tx);
      }
    });
  }

  /* --------------------------------------------------------------- sound */
  function ac() {
    if (!audio) { var C = window.AudioContext || window.webkitAudioContext; if (C) audio = new C(); }
    if (audio && audio.state === 'suspended') audio.resume();
    return audio;
  }
  function tone(f, dur, type, gain, slide, delay) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function sfx(n) {
    if (muted) return;
    try {
      if (n === 'dice') { for (var i = 0; i < 6; i++) tone(200 + Math.random() * 280, 0.03, 'square', 0.03, 140, i * 0.05); tone(110, 0.1, 'sine', 0.06, 70, 0.32); }
      else if (n === 'step') tone(620 + Math.random() * 60, 0.035, 'sine', 0.045, 520);
      else if (n === 'eat') { tone(300, 0.18, 'sawtooth', 0.07, 70); tone(150, 0.22, 'square', 0.045, 50, 0.03); }
      else if (n === 'home') { tone(784, 0.09, 'sine', 0.07); tone(1046, 0.15, 'sine', 0.065, null, 0.09); }
      else if (n === 'win') { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.075, null, i * 0.11); }); }
      else if (n === 'tap') tone(440, 0.04, 'sine', 0.05, 380);
    } catch (e) {}
  }

  /* ---------------------------------------------------------------- save */
  function save() {
    if (!S) return;
    try { localStorage.setItem(SAVE, JSON.stringify({ state: S, labels: labels, muted: muted, ts: Date.now() })); } catch (e) {}
  }
  function loadSave() {
    try {
      var d = JSON.parse(localStorage.getItem(SAVE) || 'null');
      if (!d || !d.state || d.state.phase === 'over') return null;
      return d;
    } catch (e) { return null; }
  }

  /* --------------------------------------------------------------- turns */
  function currentSeat() { return S.seats[S.turn]; }
  function isHuman(seat) { return S.kinds[seat] !== 'ai'; }
  function firstHuman() { return S.seats.filter(isHuman)[0]; }
  function nameOf(seat) { return S.names[seat] || NAMES[seat]; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function movesForArmed() {
    if (!S.moves || !armed) return [];
    if (armed.kind === 'sum') return S.moves.filter(function (m) { return m.sum; });
    return S.moves.filter(function (m) { return m.dice.length === 1 && m.dice[0] === armed.i; });
  }

  function autoArm() {
    if (S.phase !== 'select' || !S.moves || !S.moves.length) { armed = null; return; }
    var unused = [0, 1].filter(function (i) { return !S.used[i]; });
    for (var k = 0; k < unused.length; k++) {
      var i = unused[k];
      if (S.moves.some(function (m) { return m.dice.length === 1 && m.dice[0] === i; })) {
        armed = { kind: 'die', i: i };
        return;
      }
    }
    if (S.moves.some(function (m) { return m.sum; })) { armed = { kind: 'sum' }; return; }
    armed = null;
  }

  function rollDice(forced) {
    if (!S || busy || S.phase !== 'roll') return;
    busy = true;
    armed = null;
    renderControls();
    var d1 = forced ? forced[0] : 1 + Math.floor(Math.random() * 6);
    var d2 = forced ? forced[1] : 1 + Math.floor(Math.random() * 6);
    sfx('dice');
    [$('die1'), $('die2')].forEach(function (el, k) {
      el.classList.add('rolling');
      var spin = setInterval(function () { setFace(el, 1 + Math.floor(Math.random() * 6)); }, 55);
      setTimeout(function () { clearInterval(spin); el.classList.remove('rolling'); }, T(420));
    });
    setTimeout(function () {
      setFace($('die1'), d1); setFace($('die2'), d2);
      S = E.roll(S, d1, d2);
      busy = false;
      if (S.last.type === 'nomove') {
        lastMsg = 'ما كاين حتى حركة بهاد الزهر';
        renderAll();
        setTimeout(nextTurn, T(850));
        return;
      }
      autoArm();
      renderAll();
      save();
      if (!isHuman(currentSeat())) aiTurn();
    }, T(440));
  }

  function setFace(el, v) { el.querySelector('.face').dataset.face = String(v || 0); }

  function tapDie(i) {
    if (!S || busy || S.phase !== 'select' || !isHuman(currentSeat())) return;
    if (S.used[i]) return;
    var has = S.moves.some(function (m) { return m.dice.length === 1 && m.dice[0] === i; });
    if (!has) return;
    sfx('tap');
    armed = { kind: 'die', i: i };
    renderAll();
  }

  function tapSum() {
    if (!S || busy || S.phase !== 'select' || !isHuman(currentSeat())) return;
    if (!S.moves.some(function (m) { return m.sum; })) return;
    sfx('tap');
    armed = { kind: 'sum' };
    renderAll();
  }

  function performMove(m) {
    if (!m || S.phase !== 'select' || busy) return;
    busy = true;
    renderMarks();
    var node = tokEls[m.seat + ':' + m.token];
    var path = [];
    if (m.enters) path = [0];
    else for (var p = m.from + 1; p <= m.to; p++) path.push(p);

    var i = 0;
    (function step() {
      if (i >= path.length) { finish(); return; }
      place(node, posCell(m.seat, m.token, path[i]));
      node.classList.remove('hop'); void node.offsetWidth; node.classList.add('hop');
      sfx('step');
      i++;
      setTimeout(step, STEP);
    })();

    function finish() {
      var captured = (m.captures || []).slice();
      S = E.play(S, m);
      node.classList.remove('sel');
      captured.forEach(function (c) {
        var n2 = tokEls[c.seat + ':' + c.token];
        if (!n2) return;
        burst(posCell(c.seat, c.token, c.pos), COLOR[c.seat]);
        n2.classList.add('fly');
        place(n2, posCell(c.seat, c.token, -1));
        setTimeout(function () { n2.classList.remove('fly'); }, T(480));
      });
      if (captured.length) sfx('eat');
      if (m.finishes || (S.last && S.last.finishes)) {
        sfx('home');
        burst(posCell(m.seat, m.token, E.META), '#FFD65C');
      }

      var who = nameOf(m.seat), me = who === nameOf(firstHuman());
      if (S.last && S.last.captures && S.last.captures.length) {
        lastMsg = me ? 'كليتي قطعة ديال ' + nameOf(S.last.captures[0].seat) + ' · +20'
                     : nameOf(m.seat) + ' كلا قطعة · +20';
      } else if (S.last && S.last.finishes) {
        lastMsg = me ? 'قطعة وصلات للدار!' : 'قطعة ديال ' + who + ' وصلات للدار';
      } else if (m.enters) {
        lastMsg = me ? 'خرجت قطعة جديدة' : who + ' خرج قطعة';
      } else lastMsg = '';

      setTimeout(function () {
        busy = false;
        if (S.phase === 'over') { renderAll(); save(); win(); return; }
        if (S.phase === 'select') {
          autoArm();
          renderAll(); save();
          if (!isHuman(currentSeat())) aiTurn();
          return;
        }
        renderAll(); save();
        nextTurn();
      }, T(captured.length ? 360 : 70));
    }
  }

  function nextTurn() {
    if (!S || S.phase === 'over') return;
    busy = false;
    armed = null;
    renderAll();
    save();
    if (!isHuman(currentSeat())) aiTurn();
  }

  function aiTurn() {
    if (!S || busy) return;
    setTimeout(function () {
      if (!S || S.phase === 'over' || isHuman(currentSeat())) return;
      if (S.phase === 'roll') { rollDice(); return; }
      if (S.phase === 'select') {
        var m = E.aiPick(S, S.moves);
        if (m) performMove(m);
      }
    }, T(620));
  }

  /* --------------------------------------------------------------- render */
  function renderAll() { if (!S) return; renderPlates(); renderTokens(); renderMarks(); renderControls(); }

  function renderPlates() {
    var box = $('plates');
    box.innerHTML = '';
    S.seats.forEach(function (seat) {
      var d = document.createElement('div');
      d.className = 'plate' + (currentSeat() === seat && S.phase !== 'over' ? ' on' : '');
      d.dataset.seat = seat;
      d.style.color = COLOR[seat];
      var pips = S.tokens[seat].map(function (p) {
        return '<i class="' + (p >= E.META ? 'home' : p >= 0 ? 'on' : '') + '"></i>';
      }).join('');
      d.innerHTML = '<span class="row"><span class="dot" style="background:' + COLOR[seat] + '"></span>' +
        '<span class="nm">' + esc(nameOf(seat)) + '</span></span><span class="pips">' + pips + '</span>';
      box.appendChild(d);
    });
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function renderControls() {
    var seat = currentSeat(), mine = isHuman(seat), title, sub;
    if (S.phase === 'over') { title = nameOf(S.winner) + ' ربح'; sub = 'كل القطع فـ الدار'; }
    else if (S.phase === 'select') {
      title = mine ? 'دورك' : 'دور ' + nameOf(seat);
      sub = mine ? (armed && armed.kind === 'sum' ? 'المجموع ' + (S.dice[0] + S.dice[1]) : 'كليكي على قطعة') : 'كيلعب…';
    } else {
      title = mine ? 'دورك' : 'دور ' + nameOf(seat);
      sub = mine ? 'دق الزهر' : 'كيفكر…';
    }
    $('statusTitle').textContent = title;
    $('statusSub').textContent = sub;

    var bn = $('bannerName'), bh = $('bannerHint'), bd = $('bannerDot');
    bn.textContent = S.phase === 'over' ? nameOf(S.winner) + ' ربح' : (mine ? 'دورك' : 'دور ' + nameOf(seat));
    bh.textContent = S.phase === 'select' ? (armed && armed.kind === 'sum' ? 'المجموع ' + (S.dice[0] + S.dice[1]) : 'اختار قطعة') : (mine ? 'دق الزهر' : 'كيلعب…');
    bd.style.background = COLOR[seat];
    bd.style.color = COLOR[seat];

    var canRoll = mine && S.phase === 'roll' && !busy;
    [$('die1'), $('die2')].forEach(function (el, i) {
      el.classList.toggle('tapable', canRoll);
      el.classList.toggle('used', !!S.used[i]);
      el.classList.toggle('armed', !!(armed && armed.kind === 'die' && armed.i === i));
    });
    var sumOk = mine && S.phase === 'select' && !busy && S.moves && S.moves.some(function (m) { return m.sum; });
    $('sumBtn').classList.toggle('hidden', !sumOk);
    if (sumOk) $('sumVal').textContent = String(S.dice[0] + S.dice[1]);
    $('sumBtn').classList.toggle('armed', !!(armed && armed.kind === 'sum'));
    $('rollBtn').classList.toggle('hidden', !canRoll);
    $('hint').textContent = lastMsg;
  }

  /* ----------------------------------------------------------------- boot */
  function pickSeats(n) { return n === 2 ? [0, 1] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3]; }
  function defaultKinds(n) {
    var k = {};
    pickSeats(n).forEach(function (s, i) { k[s] = i === 0 ? 'human' : 'ai'; });
    return k;
  }

  function buildHome() {
    $('countSeg').querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('on', +b.dataset.count === count);
    });
    var list = $('seatList');
    list.innerHTML = '';
    pickSeats(count).forEach(function (seat, i) {
      if (!kinds[seat]) kinds[seat] = i === 0 ? 'human' : 'ai';
      var li = document.createElement('li');
      li.className = 'seat';
      li.dataset.seat = seat;
      li.innerHTML = '<span class="swatch"></span><span class="nm">' + esc(NAMES[seat]) + '</span>' +
        '<span class="kind"><button data-kind="human" class="' + (kinds[seat] === 'human' ? 'on' : '') + '">أنا</button>' +
        '<button data-kind="ai" class="' + (kinds[seat] === 'ai' ? 'on' : '') + '">الحاسوب</button></span>';
      li.querySelectorAll('.kind button').forEach(function (b) {
        b.addEventListener('click', function () {
          sfx('tap'); kinds[seat] = b.dataset.kind; buildHome();
        });
      });
      list.appendChild(li);
    });
  }

  function startGame(seats, k) {
    labels = {};
    var h = 0, a = 0;
    seats.forEach(function (s) {
      if (k[s] === 'ai') { labels[s] = a === 0 ? 'الحاسوب' : 'الحاسوب ' + (a + 1); a++; }
      else { labels[s] = h === 0 ? 'أنت' : 'لاعب ' + (h + 1); h++; }
    });
    S = E.newGame({ seats: seats, kinds: k, names: labels });
    busy = false; armed = null; lastMsg = 'الهدف: 4 قطع فـ الدار قبل الجميع';
    show('game');
    makeTokens();
    renderAll();
    save();
    if (!isHuman(currentSeat())) aiTurn();
  }

  function show(id) {
    ['home', 'game'].forEach(function (s) { $(s).classList.toggle('hidden', s !== id); });
  }

  function burst(at, color) {
    var box = $('tokens'); if (!box || !at) return;
    var d = document.createElement('div');
    d.className = 'burst';
    d.style.left = ((at[0] + 1) / 21 * 100) + '%';
    d.style.top = ((at[1] + 1) / 21 * 100) + '%';
    if (color) d.style.borderColor = color;
    box.appendChild(d);
    setTimeout(function () { d.parentNode && d.parentNode.removeChild(d); }, 620);
  }

  function confetti() {
    var box = $('win'); if (!box) return;
    var COLS = ['#E03A2F', '#2FA05A', '#F2B21B', '#2E74C9', '#FFF3D2'];
    for (var i = 0; i < 44; i++) {
      var p = document.createElement('span');
      p.className = 'confetti';
      p.style.left = (Math.random() * 100) + '%';
      p.style.background = COLS[i % COLS.length];
      p.style.animationDuration = (1.5 + Math.random() * 1.6).toFixed(2) + 's';
      p.style.animationDelay = (Math.random() * 0.9).toFixed(2) + 's';
      p.style.transform = 'rotate(' + Math.floor(Math.random() * 360) + 'deg)';
      box.appendChild(p);
      (function (n) { setTimeout(function () { n.parentNode && n.parentNode.removeChild(n); }, 3400); })(p);
    }
  }

  function win() {
    sfx('win');
    confetti();
    var seat = S.winner, me = seat === firstHuman();
    $('winMedal').style.background = 'radial-gradient(circle at 40% 32%, #FFF,#E8E8E8 60%,#B9B9B9)';
    $('winMedal').style.background = 'radial-gradient(circle at 40% 32%,' + COLOR[seat] + 'ee,' + DARK[seat] + ')';
    $('winTitle').textContent = me ? 'ربحتي!' : 'ربح ' + nameOf(seat);
    $('winSub').textContent = me ? 'أربع قطع ديالك فـ الدار' : 'أربع قطع ديال ' + nameOf(seat) + ' فـ الدار';
    $('win').classList.remove('hidden');
    busy = true;
    try { localStorage.removeItem(SAVE); } catch (e) {}
  }

  function init() {
    buildBoard();
    buildHome();
    $('countSeg').querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        sfx('tap'); count = +b.dataset.count; kinds = defaultKinds(count); buildHome();
      });
    });
    $('start').addEventListener('click', function () {
      sfx('tap'); ac();
      var seats = pickSeats(count), k = {};
      seats.forEach(function (s) { k[s] = kinds[s] || 'ai'; });
      startGame(seats, k);
    });
    $('die1').addEventListener('click', function () {
      if (S && S.phase === 'roll') rollDice(); else tapDie(0);
    });
    $('die2').addEventListener('click', function () {
      if (S && S.phase === 'roll') rollDice(); else tapDie(1);
    });
    $('sumBtn').addEventListener('click', tapSum);
    $('rollBtn').addEventListener('click', function () { if (S && S.phase === 'roll') rollDice(); });

    $('tokens').addEventListener('click', function (ev) {
      var node = ev.target.closest ? ev.target.closest('.tok') : null;
      if (!node || !S || busy || S.phase !== 'select' || !isHuman(currentSeat())) return;
      var seat = +node.dataset.seat, t = +node.dataset.token;
      if (seat !== currentSeat()) return;
      var m = movesForArmed().filter(function (x) { return x.token === t; })[0];
      if (!m) return;
      sfx('tap');
      performMove(m);
    });

    $('gameBack').addEventListener('click', function () { save(); show('home'); buildHome(); });
    function openRules(e) { if (e) e.stopPropagation(); $('rules').classList.remove('hidden'); }
    $('homeRules').addEventListener('click', openRules);
    $('gameRules').addEventListener('click', openRules);
    $('rulesClose').addEventListener('click', function () { $('rules').classList.add('hidden'); });
    $('rules').addEventListener('click', function (e) { if (e.target === $('rules')) $('rules').classList.add('hidden'); });
    $('againBtn').addEventListener('click', function () {
      $('win').classList.add('hidden');
      var seats = S.seats.slice(), k = {};
      seats.forEach(function (s) { k[s] = S.kinds[s]; });
      startGame(seats, k);
    });
    $('winHome').addEventListener('click', function () {
      $('win').classList.add('hidden'); S = null; show('home'); buildHome();
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);
    document.addEventListener('touchmove', function (e) {
      if (e.target.closest && e.target.closest('.board')) e.preventDefault();
    }, { passive: false });

    if (/[?&]debug=1/.test(location.search)) {
      Object.defineProperty(window, '__parchis', {
        get: function () {
          return { state: S, engine: E,
            roll: function (a, b) { if (S && S.phase === 'roll' && !busy) rollDice([a, b]); },
            move: function (m) { performMove(m); },
            armed: function () { return armed; },
            pick: function () { return S && S.moves ? E.aiPick(S, S.moves) : null; } };
        }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
