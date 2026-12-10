/* Hawk-Eye Lab — controls, playback, the third-umpire challenge and shareable links. */
(function () {
  'use strict';
  const HE = window.HE;
  const $ = id => document.getElementById(id);

  const lineNote = v => {
    const a = Math.abs(v), s = v >= 0 ? 'off' : 'leg';
    if (a <= 0.03) return 'middle stump';
    if (a < 0.08) return 'middle and ' + s;
    if (a <= 0.125) return s + ' stump';
    if (a <= 0.22) return 'just outside ' + s;
    return 'wide of ' + s + ' stump';
  };
  const cm = (v, pos, neg) => Math.abs(v) < 0.005 ? '0 cm' : Math.round(Math.abs(v) * 100) + ' cm ' + (v >= 0 ? pos : neg);

  const SPEC = [
    { h: 'Bowler' },
    { k: 'speedKmh', l: 'Speed', min: 60, max: 160, step: 1, f: v => v + ' km/h', note: v => (v / 3.6).toFixed(1) + ' m/s · ' + (v < 100 ? 'spin pace' : v < 130 ? 'medium' : v < 145 ? 'fast' : 'express') },
    { k: 'releaseHeight', l: 'Release height', min: 1.7, max: 2.5, step: 0.01, f: v => v.toFixed(2) + ' m' },
    { k: 'releaseX', l: 'Release point across', min: -1.1, max: 1.1, step: 0.05, f: v => Math.abs(v) < 0.01 ? 'over the stumps' : Math.round(Math.abs(v) * 100) + ' cm ' + (v < 0 ? 'left' : 'right'), note: () => 'seen from behind the bowler' },
    { h: 'Where it pitches' },
    { k: 'length', l: 'Length', min: -2, max: 12, step: 0.1, f: v => v < 0 ? 'full toss' : v.toFixed(1) + ' m from stumps', note: v => v < 0 ? 'aimed to land beyond the stumps' : v < 1.5 ? 'yorker' : v < 4 ? 'full' : v < 7 ? 'good length' : v < 9 ? 'back of a length' : 'short' },
    { k: 'line', l: 'Line', min: -0.8, max: 0.8, step: 0.01, f: v => cm(v, 'off', 'leg'), note: lineNote },
    { h: 'Swing' },
    { k: 'swingCs', l: 'Swing coefficient Cₛ', min: 0, max: 0.3, step: 0.005, f: v => v.toFixed(3), note: v => v === 0 ? 'no swing' : v < 0.06 ? 'a little' : v < 0.14 ? 'swinging' : 'big swing' },
    { k: 'swingDir', type: 'seg', l: 'Swing', opts: [[1, 'Away'], [-1, 'In']] },
    { k: 'ballOld', type: 'seg', l: 'Ball', opts: [[false, 'New'], [true, 'Old']], note: () => 'an old ball above 126 km/h reverses' },
    { h: 'Spin' },
    { k: 'spinType', type: 'select', l: 'Type', opts: [['none', 'None'], ['off', 'Off-break'], ['leg', 'Leg-break'], ['googly', 'Googly'], ['top', 'Top-spinner'], ['back', 'Back-spin (seam up)']] },
    { k: 'spinRpm', l: 'Spin rate', min: 0, max: 3000, step: 50, f: v => v + ' rpm', note: v => (v * 2 * Math.PI / 60).toFixed(0) + ' rad/s' },
    { h: 'Pitch' },
    { k: 'seamDeg', l: 'Seam deviation', min: -4, max: 4, step: 0.1, f: v => Math.abs(v) < 0.05 ? 'none' : Math.abs(v).toFixed(1) + '° to ' + (v > 0 ? 'off' : 'leg') },
    { k: 'bounceE', l: 'Bounce (restitution e)', min: 0.3, max: 0.7, step: 0.01, f: v => v.toFixed(2), note: v => v < 0.42 ? 'slow and low' : v < 0.55 ? 'true bounce' : 'hard and bouncy' },
    { k: 'friction', l: 'Grip (friction μ)', min: 0.05, max: 0.6, step: 0.01, f: v => v.toFixed(2), note: v => v < 0.2 ? 'skiddy' : v < 0.38 ? 'normal' : 'turning pitch' },
    { h: 'Batter' },
    { k: 'handed', type: 'seg', l: 'Batter', opts: [['R', 'Right'], ['L', 'Left']] },
    { k: 'impactDist', l: 'Impact distance from stumps', min: 0.2, max: 4, step: 0.05, f: v => v.toFixed(2) + ' m', note: v => v < 1.0 ? 'deep in the crease' : v < 2.2 ? 'on the front foot' : 'well down the pitch' },
    { k: 'padLine', l: "Batter's leg line", min: -0.4, max: 0.4, step: 0.01, f: v => cm(v, 'to leg', 'to off'), note: () => 'front pad, from middle stump' },
    { k: 'shot', type: 'seg', l: 'Shot offered', opts: [[true, 'Yes'], [false, 'No']] },
    { h: 'Review' },
    { k: 'onField', type: 'seg', l: 'On-field call', opts: [['out', 'Out'], ['notout', 'Not out']] },
    { k: 'trackErrMm', l: 'Tracking error σ', min: 0, max: 10, step: 0.5, f: v => v + ' mm', note: () => 'for the error cloud only' }
  ];

  let P = Object.assign({}, HE.DEFAULTS);
  let D = null;
  const view = new HE.View3D($('view3d'));
  const anim = { playing: false, t: Infinity, T: 0, speed: 0.25, hold: 0, steps: 4, stepTimer: 0, stopAtImpact: false };
  let chartKind = 'h';
  let mode = 'lab';
  const ctl = {};

  // ---------- build the controls ----------
  function buildControls() {
    const host = $('sliders');
    host.innerHTML = '';
    for (const s of SPEC) {
      if (s.h) { const h = document.createElement('h3'); h.textContent = s.h; host.appendChild(h); continue; }
      const id = 'c_' + s.k;
      const wrap = document.createElement('div');
      if (s.type === 'seg') {
        wrap.className = 'ctl';
        wrap.innerHTML = '<div class="ctl inline" style="margin:0"><span id="' + id + '_l">' + s.l + '</span><div class="seg" role="group" aria-labelledby="' + id + '_l"></div></div><div class="note"></div>';
        const seg = wrap.querySelector('.seg');
        for (const [val, txt] of s.opts) {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = txt; b.dataset.val = JSON.stringify(val);
          b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', () => { P[s.k] = val; syncControls(); recompute(); });
          seg.appendChild(b);
        }
      } else if (s.type === 'select') {
        wrap.className = 'ctl';
        wrap.innerHTML = '<div class="ctl inline" style="margin:0"><label for="' + id + '">' + s.l + '</label><select id="' + id + '"></select></div><div class="note"></div>';
        const sel = wrap.querySelector('select');
        for (const [val, txt] of s.opts) { const o = document.createElement('option'); o.value = val; o.textContent = txt; sel.appendChild(o); }
        sel.addEventListener('change', () => {
          P[s.k] = sel.value;
          if (sel.value !== 'none' && !P.spinRpm) P.spinRpm = 1800;
          syncControls(); recompute();
        });
      } else {
        wrap.className = 'ctl';
        wrap.innerHTML = '<div class="lab"><label for="' + id + '">' + s.l + '</label><output for="' + id + '"></output></div>' +
          '<input type="range" id="' + id + '" min="' + s.min + '" max="' + s.max + '" step="' + s.step + '"><div class="note"></div>';
        const inp = wrap.querySelector('input');
        inp.addEventListener('input', () => { P[s.k] = parseFloat(inp.value); syncControls(); recompute(); });
      }
      host.appendChild(wrap);
      ctl[s.k] = { s, wrap };
    }
  }
  function syncControls() {
    for (const k in ctl) {
      const { s, wrap } = ctl[k];
      const v = P[k];
      if (s.type === 'seg') {
        wrap.querySelectorAll('button').forEach(b => {
          const on = JSON.stringify(v) === b.dataset.val;
          b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      } else if (s.type === 'select') {
        wrap.querySelector('select').value = v;
      } else {
        const inp = wrap.querySelector('input');
        if (document.activeElement !== inp) inp.value = v;
        wrap.querySelector('output').textContent = s.f(v);
        inp.setAttribute('aria-valuetext', s.f(v));
      }
      const note = wrap.querySelector('.note');
      if (note) note.textContent = s.note ? s.note(v) : '';
    }
    // spin rate is irrelevant without a spin type
    if (ctl.spinRpm) ctl.spinRpm.wrap.style.opacity = P.spinType === 'none' ? 0.45 : 1;
    if (ctl.swingDir) ctl.swingDir.wrap.style.opacity = P.swingCs === 0 ? 0.45 : 1;
  }

  function buildPresets() {
    const sel = $('preset');
    sel.innerHTML = '<option value="">Custom</option>' + HE.PRESETS.map((p, i) => '<option value="' + i + '">' + p.name + '</option>').join('');
    sel.addEventListener('change', () => {
      if (sel.value === '') return;
      P = Object.assign({}, HE.DEFAULTS, HE.PRESETS[+sel.value].p);
      syncControls(); recompute(true); play();
    });
  }

  // ---------- compute and draw ----------
  let pending = false, pendingKeep = false;
  function recompute(keepPreset) {
    if (!keepPreset) $('preset').value = '';
    pendingKeep = pendingKeep || !!keepPreset;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      D = HE.deliver(P);
      setDelivery(D, false);
      writeHash();
    });
  }
  function setDelivery(d, playIt) {
    D = d;
    view.setDelivery(D);
    anim.T = D.struck ? D.predicted[D.predicted.length - 1].t : D.actual[D.actual.length - 1].t;
    if (!playIt) { anim.playing = false; anim.t = anim.T; anim.steps = 4; view.cloudOn = true; }
    HE.showStats(D);
    HE.drawChart(D, chartKind);
    refreshPanels();
    $('banner').hidden = true;
    view.dirty = true;
  }
  function refreshPanels() {
    if (!D) return;
    const hidden = mode === 'challenge' && !challenge.answered;
    HE.showDRS(D, hidden ? 0 : anim.steps);
    HE.drawZones(hidden ? Object.assign({}, D, { struck: D.struck, mc: null, atStumps: null, _hide: true }) : D, $('showCloud').checked && anim.steps >= 4);
    if (hidden) $('mcText').textContent = 'Hidden until you make your call.';
    $('scrub').value = anim.T ? Math.round(1000 * Math.min(1, anim.t / anim.T)) : 1000;
  }

  function play() {
    if (!D) return;
    anim.playing = true; anim.t = 0; anim.hold = 0; anim.steps = 0; anim.stepTimer = 0;
    view.cloudOn = false;
    view.showPred = !(mode === 'challenge' && !challenge.answered);
    anim.stopAtImpact = mode === 'challenge' && !challenge.answered;
    $('banner').hidden = true;
    refreshPanels();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (view.step(dt)) view.dirty = true;
    if (anim.playing && D) {
      const tImp = D.struck ? D.impact.t : Infinity;
      if (anim.hold > 0) {
        anim.hold -= dt;
      } else if (anim.t < anim.T) {
        const before = anim.t;
        anim.t = Math.min(anim.T, anim.t + dt * anim.speed);
        if (before < tImp && anim.t >= tImp) {
          anim.t = tImp + 1e-6;
          if (anim.stopAtImpact) { anim.playing = false; showBanner('YOUR CALL?', ''); }
          else anim.hold = 0.6;
        }
      } else {
        anim.stepTimer -= dt;
        if (anim.stepTimer <= 0) {
          anim.steps++;
          anim.stepTimer = 0.55;
          if (!D.struck) anim.steps = 4;
          if (anim.steps >= 4) {
            anim.playing = false;
            view.cloudOn = true;
            if (D.struck) showBanner(D.verdict.out ? 'OUT' : 'NOT OUT', D.verdict.uc ? "UMPIRE'S CALL" : '');
            else showBanner(D.verdict.bowled ? 'BOWLED' : 'MISSED', '');
          }
        }
      }
      view.time = anim.t;
      refreshPanels();
      view.dirty = true;
    } else {
      view.time = anim.t;
    }
    if (view.dirty) view.render();
    requestAnimationFrame(frame);
  }
  function showBanner(main, sub) {
    const b = $('banner');
    b.hidden = false;
    b.style.color = main === 'OUT' || main === 'BOWLED' ? '#ff6b5e' : main === 'YOUR CALL?' ? '#ffd84a' : '#3ddc84';
    b.innerHTML = main + (sub ? ' <span style="color:#f2a531;font-size:13px">· ' + sub + '</span>' : '');
  }

  // ---------- links ----------
  function writeHash() {
    if (mode !== 'lab') return;
    const q = new URLSearchParams();
    for (const k in HE.DEFAULTS) if (P[k] !== HE.DEFAULTS[k]) q.set(k, String(P[k]));
    const h = q.toString();
    try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* file:// in some browsers */ }
  }
  function readHash() {
    const h = location.hash.slice(1);
    if (!h) return;
    const q = new URLSearchParams(h);
    for (const [k, v] of q) {
      if (!(k in HE.DEFAULTS)) continue;
      const d = HE.DEFAULTS[k];
      if (typeof d === 'number') { const n = parseFloat(v); if (isFinite(n)) P[k] = n; }
      else if (typeof d === 'boolean') P[k] = v === 'true';
      else P[k] = v;
    }
    // keep values inside the slider ranges
    for (const s of SPEC) if (s.min != null && typeof P[s.k] === 'number') P[s.k] = Math.max(s.min, Math.min(s.max, P[s.k]));
  }

  // ---------- third-umpire challenge ----------
  const challenge = { answered: false, n: 0, right: 0, streak: 0, best: 0 };
  try { Object.assign(challenge, JSON.parse(localStorage.getItem('hel-challenge') || '{}'), { answered: false }); } catch (e) { /* storage unavailable */ }
  function saveScore() { try { localStorage.setItem('hel-challenge', JSON.stringify({ n: challenge.n, right: challenge.right, streak: challenge.streak, best: challenge.best })); } catch (e) { /* ignore */ } }
  function scoreText() {
    $('cScore').textContent = 'Correct ' + challenge.right + ' / ' + challenge.n;
    $('cStreak').textContent = 'Streak ' + challenge.streak + ' · best ' + challenge.best;
  }
  function newBall() {
    challenge.answered = false;
    const d = HE.randomDelivery();
    $('cBtns').querySelectorAll('button').forEach(b => { b.disabled = false; });
    $('cResult').textContent = '';
    $('btnNext').hidden = true;
    const p = d.P;
    $('cInfo').innerHTML = 'Ball <b>' + (challenge.n + 1) + '</b> · <b>' + (p.handed === 'R' ? 'Right' : 'Left') + '-hander</b> · ' +
      Math.round(p.speedKmh) + ' km/h ' + (p.spinType !== 'none' ? p.spinType === 'off' ? 'off-break' : p.spinType === 'leg' ? 'leg-break' : p.spinType === 'googly' ? 'googly' : 'top-spinner' : 'seam') +
      ' · shot offered: <b>' + (p.shot ? 'yes' : 'no') + '</b> · on-field: <b>' + (p.onField === 'out' ? 'OUT' : 'NOT OUT') + '</b>. ' +
      'What will the review show?';
    setDelivery(d, true);
    view.setView('hawk'); setViewButtons('hawk');
    play();
  }
  function answer(call) {
    if (challenge.answered || !D) return;
    challenge.answered = true;
    const truth = D.verdict.uc ? 'uc' : D.verdict.out ? 'out' : 'notout';
    const ok = call === truth;
    challenge.n++;
    if (ok) { challenge.right++; challenge.streak++; challenge.best = Math.max(challenge.best, challenge.streak); } else challenge.streak = 0;
    saveScore(); scoreText();
    $('cBtns').querySelectorAll('button').forEach(b => { b.disabled = true; });
    const name = { out: 'OUT', notout: 'NOT OUT', uc: "UMPIRE'S CALL (" + (D.P.onField === 'out' ? 'out' : 'not out') + ' stands)' }[truth];
    $('cResult').innerHTML = (ok ? '✅ Correct. ' : '❌ Not quite. ') + 'The review says ' + name + '. ' + D.verdict.why;
    $('btnNext').hidden = false;
    // continue the replay from impact with the prediction
    view.showPred = true;
    anim.stopAtImpact = false;
    anim.playing = true; anim.hold = 0.2; anim.steps = 0; anim.stepTimer = 0;
    $('banner').hidden = true;
    refreshPanels();
  }

  // ---------- modes ----------
  let labP = null;
  function setMode(m) {
    if (m === mode) return;
    if (mode === 'lab') labP = Object.assign({}, P);
    mode = m;
    document.body.classList.remove('mode-lab', 'mode-challenge', 'mode-how');
    document.body.classList.add('mode-' + m);
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === m ? 'true' : 'false'));
    $('how').hidden = m !== 'how';
    $('challengeBar').hidden = m !== 'challenge';
    if (m === 'challenge') { scoreText(); newBall(); }
    if (m === 'lab') { if (labP) P = labP; view.showPred = true; syncControls(); recompute(); }
    if (m !== 'how') requestAnimationFrame(() => { view.dirty = true; if (D) { HE.drawChart(D, chartKind); refreshPanels(); } });
  }

  function setViewButtons(name) {
    document.querySelectorAll('.viewbar button').forEach(b => b.classList.toggle('on', b.dataset.view === name));
  }

  // ---------- wiring ----------
  buildControls();
  buildPresets();
  readHash();
  syncControls();
  document.body.classList.add('mode-lab');
  D = HE.deliver(P);
  setDelivery(D, false);
  if (!location.hash) { $('preset').value = ''; }

  $('btnPlay').addEventListener('click', play);
  $('btnReset').addEventListener('click', () => { P = Object.assign({}, HE.DEFAULTS); syncControls(); recompute(); });
  $('btnRandom').addEventListener('click', () => {
    const d = HE.randomDelivery();
    P = Object.assign({}, d.P); syncControls(); $('preset').value = ''; setDelivery(d, true); writeHash(); play();
  });
  $('btnLink').addEventListener('click', () => {
    writeHash();
    const url = location.href;
    const done = () => { $('btnLink').textContent = 'Copied'; setTimeout(() => { $('btnLink').textContent = 'Copy link'; }, 1400); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => prompt('Copy this link:', url));
    else prompt('Copy this link:', url);
  });
  $('speed').addEventListener('change', e => { anim.speed = parseFloat(e.target.value); });
  $('scrub').addEventListener('input', e => {
    if (!D) return;
    anim.playing = false;
    let t = anim.T * e.target.value / 1000;
    if (mode === 'challenge' && !challenge.answered && D.struck) t = Math.min(t, D.impact.t);
    anim.t = t;
    anim.steps = t >= anim.T ? 4 : 0;
    view.cloudOn = anim.steps >= 4;
    view.time = t; view.dirty = true;
    $('banner').hidden = true;
    refreshPanels();
  });
  $('showBatter').addEventListener('change', e => { view.showBatter = e.target.checked; view.dirty = true; });
  $('showCloud').addEventListener('change', e => { view.showCloud = e.target.checked; view.dirty = true; refreshPanels(); });
  document.querySelectorAll('.viewbar button').forEach(b => b.addEventListener('click', () => { view.setView(b.dataset.view); setViewButtons(b.dataset.view); }));
  view.onUserMove = () => setViewButtons('');
  document.querySelectorAll('[data-chart]').forEach(b => b.addEventListener('click', () => {
    chartKind = b.dataset.chart;
    document.querySelectorAll('[data-chart]').forEach(x => x.classList.toggle('on', x === b));
    if (D) HE.drawChart(D, chartKind);
  }));
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('cBtns').querySelectorAll('button').forEach(b => b.addEventListener('click', () => answer(b.dataset.call)));
  $('btnNext').addEventListener('click', newBall);
  window.addEventListener('resize', () => { view.dirty = true; if (D) { HE.drawChart(D, chartKind); refreshPanels(); } });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input, select, textarea, button')) return;
    if (e.code === 'Space') { e.preventDefault(); play(); }
  });
  requestAnimationFrame(frame);
  // expose for tests
  window.HEL = { get D() { return D; }, get P() { return P; }, anim, view, setMode, play, answer };
})();
