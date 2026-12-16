/* ==========================================================================
   الصوت — a small warm synth, no files, works offline inside the APK.
   Short, quiet, wooden rather than arcade. Unlocked on the first tap
   because a WebView will not start audio without a gesture.
   ========================================================================== */
(function () {
  'use strict';
  var KEY = 'sfx.muted.v1';
  var ctx = null, master = null, unlocked = false;
  var muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

  function ensure() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ctx = new C(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function unlock() {
    var c = ensure(); if (!c) return;
    if (unlocked) return;
    unlocked = true;
    try {
      var o = c.createOscillator(), g = c.createGain();
      g.gain.value = 0.0001;
      o.connect(g); g.connect(master);
      o.start(); o.stop(c.currentTime + 0.02);
    } catch (e) {}
  }

  function tone(c, dest, freq, dur, type, gain, glide, delay) {
    if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (glide) { try { o.frequency.exponentialRampToValueAtTime(Math.max(45, glide), t0 + dur); } catch (e) {} }
    f.type = 'lowpass'; f.frequency.value = 2400; f.Q.value = 0.5;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(f); f.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function knock(c, dest, delay, gain, centre) {
    if (!c) return;
    var len = Math.max(1, Math.floor(c.sampleRate * 0.055));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) { var k = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 7); }
    var src = c.createBufferSource(); src.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.value = centre || 900; f.Q.value = 1.1;
    var g = c.createGain(); g.gain.value = gain || 0.10;
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(c.currentTime + (delay || 0));
  }

  function emit(c, dest, name) {
    switch (name) {
      case 'tap':      tone(c, dest, 600, 0.05, 'sine', 0.03, 540); break;
      case 'dice':     knock(c, dest, 0, 0.09, 950); knock(c, dest, 0.09, 0.08, 1050);
                       knock(c, dest, 0.18, 0.07, 850); knock(c, dest, 0.27, 0.06, 1100);
                       tone(c, dest, 92, 0.20, 'sine', 0.05, 68, 0.36); break;
      case 'step':     tone(c, dest, 545 + Math.random() * 45, 0.07, 'triangle', 0.04, 505); break;
      case 'capture':  tone(c, dest, 300, 0.16, 'triangle', 0.055, 175);
                       tone(c, dest, 165, 0.22, 'sine', 0.045, 105, 0.05); break;
      case 'dame':     tone(c, dest, 660, 0.12, 'triangle', 0.05);
                       tone(c, dest, 880, 0.18, 'triangle', 0.045, null, 0.10); break;
      case 'home':     tone(c, dest, 784, 0.10, 'sine', 0.05);
                       tone(c, dest, 1046, 0.16, 'sine', 0.045, null, 0.09); break;
      case 'win':      [523, 659, 784, 1046].forEach(function (f, i) { tone(c, dest, f, 0.22, 'triangle', 0.045, null, i * 0.12); }); break;
    }
  }

  var log = [];
  function play(name) {
    log.push(name); if (log.length > 60) log.shift();
    if (muted) return;
    try { emit(ensure(), master, name); } catch (e) {}
  }

  function measure(name) {
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC) return Promise.resolve(null);
    if (muted) return Promise.resolve({ name: name, peak: 0, rms: 0, ms: 0 });
    var c = new OC(1, Math.floor(44100 * 1.2), 44100);
    emit(c, c.destination, name);
    return c.startRendering().then(function (buf) {
      var d = buf.getChannelData(0), peak = 0, sum = 0, last = 0;
      for (var i = 0; i < d.length; i++) {
        var a = Math.abs(d[i]);
        if (a > peak) peak = a;
        sum += d[i] * d[i];
        if (a > 0.001) last = i;
      }
      return { name: name, peak: +peak.toFixed(4), rms: +Math.sqrt(sum / d.length).toFixed(5),
               ms: Math.round(last / 44.1) };
    });
  }

  function setMuted(v) {
    muted = !!v;
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
    paint();
  }
  function paint() {
    var b = document.getElementById('muteBtn');
    if (b) {
      b.classList.toggle('off', muted);
      b.setAttribute('aria-label', muted ? 'شعل الصوت' : 'طفي الصوت');
    }
  }

  window.SFX = {
    play: play, unlock: unlock, setMuted: setMuted,
    isMuted: function () { return muted; },
    toggle: function () { setMuted(!muted); },
    log: function () { return log.slice(); },
    measure: measure,
    state: function () { return ctx ? ctx.state : 'none'; }
  };

  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () { unlock(); }, { passive: true });
  });
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('button');
    if (t && t.id !== 'muteBtn') play('tap');
  });
  document.addEventListener('DOMContentLoaded', paint);
  if (document.readyState !== 'loading') paint();
})();
