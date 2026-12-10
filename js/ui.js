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
    { k: 'edge', type: 'seg', l: 'Bat contact', opts: [['none', 'None'], ['bat-first', 'Bat first'], ['pad-first', 'Pad first']], note: v => v === 'bat-first' ? 'inside edge onto the pad: not out' : v === 'pad-first' ? 'pad, then bat: still LBW' : 'ball passes the bat' },
    { h: 'Review' },
    { k: 'onField', type: 'seg', l: 'On-field call', opts: [['out', 'Out'], ['notout', 'Not out']] },
    { k: 'trackErrMm', l: 'Tracking error σ', min: 0, max: 10, step: 0.5, f: v => v + ' mm', note: () => 'for the error cloud only' }
  ];

  let P = Object.assign({}, HE.DEFAULTS);
  let D = null;
  const view = new HE.View3D($('view3d'));
  const STEPS = 5;
  const anim = { playing: false, t: Infinity, T: 0, T0: -1, speed: 0.25, hold: 0, steps: STEPS, stepTimer: 0, stopAt: null, played: new Set() };
  let chartKind = 'h';
  let mode = 'lab';
  let labView = 'hawk';
  let stage = 'umpire';
  let fielderId = 'keeper';
  const ctl = {};
  let matchHook = null, savedStage = null;
  function inCall() { return mode === 'challenge' || (mode === 'match' && !!matchHook); }
  function say(h) { if (matchHook) matchHook.say(h); else $('cResult').innerHTML = h; }

  // ---------- controls ----------
  function buildControls() {
    const host = $('sliders');
    host.innerHTML = '';
    for (const s of SPEC) {
      if (s.h) { const h = document.createElement('h3'); h.textContent = s.h; host.appendChild(h); continue; }
      const id = 'c_' + s.k;
      const wrap = document.createElement('div');
      wrap.className = 'ctl';
      if (s.type === 'seg') {
        wrap.innerHTML = '<div class="ctl inline" style="margin:0"><span id="' + id + '_l">' + s.l + '</span><div class="seg" role="group" aria-labelledby="' + id + '_l"></div></div><div class="note"></div>';
        const seg = wrap.querySelector('.seg');
        for (const [val, txt] of s.opts) {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = txt; b.dataset.val = JSON.stringify(val);
          b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', () => { P[s.k] = val; if (s.k === 'edge' && val !== 'none') P.shot = true; if (s.k === 'shot' && !val) P.edge = 'none'; syncControls(); recompute(); });
          seg.appendChild(b);
        }
      } else if (s.type === 'select') {
        wrap.innerHTML = '<div class="ctl inline" style="margin:0"><label for="' + id + '">' + s.l + '</label><select id="' + id + '"></select></div><div class="note"></div>';
        const sel = wrap.querySelector('select');
        for (const [val, txt] of s.opts) { const o = document.createElement('option'); o.value = val; o.textContent = txt; sel.appendChild(o); }
        sel.addEventListener('change', () => { P[s.k] = sel.value; if (sel.value !== 'none' && !P.spinRpm) P.spinRpm = 1800; syncControls(); recompute(); });
      } else {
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
        wrap.querySelectorAll('button').forEach(b => { const on = JSON.stringify(v) === b.dataset.val; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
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
    if (ctl.spinRpm) ctl.spinRpm.wrap.style.opacity = P.spinType === 'none' ? 0.45 : 1;
    if (ctl.swingDir) ctl.swingDir.wrap.style.opacity = P.swingCs === 0 ? 0.45 : 1;
    if (ctl.edge) ctl.edge.wrap.style.opacity = P.shot ? 1 : 0.45;
  }
  function buildPresets() {
    const sel = $('preset');
    sel.innerHTML = '<option value="">Custom</option>' + HE.PRESETS.map((p, i) => '<option value="' + i + '">' + p.name + '</option>').join('');
    sel.addEventListener('change', () => {
      if (sel.value === '') return;
      P = Object.assign({}, HE.DEFAULTS, HE.PRESETS[+sel.value].p);
      syncControls(); recompute(true, true);
    });
  }

  // ---------- compute ----------
  let pending = false, pendingPlay = false;
  function recompute(keepPreset, thenPlay) {
    if (!keepPreset) $('preset').value = '';
    pendingPlay = pendingPlay || !!thenPlay;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      setDelivery(HE.deliver(P));
      writeHash();
      if (pendingPlay) { pendingPlay = false; play(); }
    });
  }
  function endTime(d) {
    return d.struck ? Math.max(d.predicted[d.predicted.length - 1].t, d.actual[d.actual.length - 1].t) : d.actual[d.actual.length - 1].t;
  }
  function setDelivery(d) {
    D = d;
    view.setDelivery(D);
    anim.T = endTime(D);
    anim.T0 = -HE.preRoll(D);
    anim.playing = false; anim.t = anim.T; anim.steps = STEPS; anim.stopAt = null;
    view.cloudOn = true;
    view.umpOut = !!(D.verdict && D.verdict.out && mode === 'lab');
    HE.showStats(D);
    buildFielderLists();
    applyCamera(true);
    refreshPanels();
    $('banner').hidden = true;
    view.dirty = true;
  }

  // ---------- cameras ----------
  function inBlindStage() { return inCall() && !challenge.answered && stage !== 'drs'; }
  function applyCamera(instant) {
    let name = labView;
    if (inCall()) {
      if (challenge.answered || stage === 'drs') name = 'hawk';
      else name = stage === 'umpire' ? 'umpire' : 'f:' + fielderId;
    }
    view.hideId = null;
    if (name === 'umpire') { view.setEye(HE.eyeFor(D, 'umpire'), instant); view.hideId = 'umpire'; }
    else if (name.startsWith('f:')) {
      const id = name.slice(2);
      const e = HE.eyeFor(D, id) || HE.eyeFor(D, 'keeper');
      view.setEye(e, instant); view.hideId = HE.eyeFor(D, id) ? id : 'keeper';
    } else view.setView(name);
    const players = $('showPlayers').checked;
    view.people = !players ? 'none' : name === 'hawk' ? 'ghost' : 'full';
    const blind = inBlindStage();
    view.showTrack = !blind;
    view.showPred = !(inCall() && !challenge.answered);
    document.querySelectorAll('.viewbar button').forEach(b => b.classList.toggle('on', mode === 'lab' && b.dataset.view === name));
    $('fielderView').classList.toggle('on', mode === 'lab' && name.startsWith('f:'));
    if (!(mode === 'lab' && name.startsWith('f:'))) $('fielderView').value = '';
    $('soundCard').hidden = inCall() && !challenge.answered && stage === 'fielder';
  }
  function buildFielderLists() {
    const field = HE.fieldFor(D);
    const fill = (sel, first) => {
      const keep = sel.value;
      sel.innerHTML = (first ? '<option value="">' + first + '</option>' : '') + field.map(f => '<option value="' + f.id + '">' + f.name + '</option>').join('') +
        '<option value="sqlegUmp">Square-leg umpire</option>';
      if ([...sel.options].some(o => o.value === keep)) sel.value = keep;
    };
    fill($('fielderView'), "Fielder's view…");
    fill($('fielderPick'));
    if (![...$('fielderPick').options].some(o => o.value === fielderId)) fielderId = 'keeper';
    $('fielderPick').value = fielderId;
  }

  // ---------- panels ----------
  function refreshPanels() {
    if (!D) return;
    const hidden = inCall() && !challenge.answered;
    HE.showDRS(D, hidden ? 0 : anim.steps);
    const blind = hidden && stage !== 'drs';
    const hideD = Object.assign({}, D, { mc: null, atStumps: null, _hide: true });
    if (blind) hideD.impactEval = { code: 'uc', frac: 0 };
    HE.drawZones(hidden ? hideD : D, $('showCloud').checked && anim.steps >= STEPS);
    if (blind) {
      $('zones').getContext('2d').clearRect(0, 0, 9999, 9999);
      $('mcText').textContent = 'Hidden until you make your call.';
    } else if (hidden) $('mcText').textContent = 'Wickets hidden until you make your call.';
    HE.drawChart(hidden ? Object.assign({}, D, { struck: false, actual: blind ? [] : D.actual.filter(q => !q.after && (!D.struck || q.t <= D.impact.t)) }) : D, chartKind);
    if (blind) $('stats').innerHTML = '<dd style="grid-column:1/-1;text-align:left;color:var(--muted)">Readouts appear after your call.</dd>';
    else HE.showStats(D);
    const span = anim.T - anim.T0;
    $('scrub').value = span ? Math.round(1000 * Math.min(1, (Math.min(anim.t, anim.T) - anim.T0) / span)) : 1000;
    drawSoundPanel();
  }
  function drawSoundPanel() {
    if (!D || $('soundCard').hidden) return;
    const ti = D.struck ? D.impact.t : (D.atStumps ? D.atStumps.t : 0.5);
    const zoom = !anim.playing && anim.t >= anim.T && !(inCall() && !challenge.answered);
    if (zoom) HE.drawSound($('sound'), D, ti - 0.025, ti + 0.025, Infinity, { markImpact: true, label: 'Ultra-edge, zoomed: 50 ms around the ball reaching the batter' });
    else HE.drawSound($('sound'), D, ti - 0.45, ti + 0.2, anim.t, { label: 'Sound (stump microphone)' });
  }

  // ---------- playback ----------
  function play() {
    if (!D) return;
    HE.unlockAudio();
    anim.playing = true; anim.t = anim.T0; anim.hold = 0; anim.steps = 0; anim.stepTimer = 0; anim.played = new Set();
    view.cloudOn = false; view.umpOut = false;
    anim.stopAt = null;
    if (inCall() && !challenge.answered) {
      anim.stopAt = stage === 'drs' && D.struck ? D.impact.t + 1e-6 : D.actual[D.actual.length - 1].t;
      setCallButtons(false);
    }
    applyCamera(false);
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
      const blind = inBlindStage();
      if (anim.hold > 0) anim.hold -= dt;
      else if (anim.stopAt != null && anim.t >= anim.stopAt) {
        anim.playing = false;
        showBanner('YOUR CALL?');
        setCallButtons(true);
      } else if (anim.t < anim.T) {
        const before = anim.t;
        const rate = anim.t < 0 ? Math.max(anim.speed, 0.8) : anim.speed;
        anim.t = Math.min(anim.T, anim.t + dt * rate);
        if (anim.stopAt != null) anim.t = Math.min(anim.t, anim.stopAt);
        for (const e of (D._sound || (D._sound = HE.soundEvents(D)))) {
          if (before < e.t && anim.t >= e.t && !anim.played.has(e)) { anim.played.add(e); if ($('audioOn').checked) HE.playSound(e.kind); }
        }
        if (!blind && anim.stopAt == null && before < tImp && anim.t >= tImp) { anim.t = tImp + 1e-6; anim.hold = 0.6; }
        if (blind && before < tImp && anim.t >= tImp) setCallButtons(true);
      } else {
        anim.stepTimer -= dt;
        if (anim.stepTimer <= 0) {
          anim.steps++;
          anim.stepTimer = 0.55;
          if (!D.struck) anim.steps = STEPS;
          if (D.edgeEval && D.edgeEval.code === 'bat' && anim.steps >= 2) anim.steps = STEPS;
          if (anim.steps >= STEPS) finishReview();
        }
      }
      view.time = anim.t;
      refreshPanels();
      view.dirty = true;
    } else view.time = anim.t;
    if (view.dirty) view.render();
    requestAnimationFrame(frame);
  }
  function finishReview() {
    anim.playing = false;
    view.cloudOn = true;
    view.umpOut = !!D.verdict.out;
    if (D.struck) showBanner(D.verdict.out ? 'OUT' : 'NOT OUT', D.verdict.uc ? "UMPIRE'S CALL" : '');
    else showBanner(D.verdict.bowled ? 'BOWLED' : 'MISSED');
    if (inCall() && challenge.answered && !challenge.scored) scoreAnswer();
    refreshPanels();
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
    try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* file:// */ }
  }
  function readHash() {
    const h = location.hash.slice(1);
    if (!h) return;
    for (const [k, v] of new URLSearchParams(h)) {
      if (!(k in HE.DEFAULTS)) continue;
      const d = HE.DEFAULTS[k];
      if (typeof d === 'number') { const n = parseFloat(v); if (isFinite(n)) P[k] = n; }
      else if (typeof d === 'boolean') P[k] = v === 'true';
      else P[k] = v;
    }
    for (const s of SPEC) if (s.min != null && typeof P[s.k] === 'number') P[s.k] = Math.max(s.min, Math.min(s.max, P[s.k]));
  }

  // ---------- make the call ----------
  const blankScore = () => ({ n: 0, right: 0, streak: 0, best: 0 });
  const challenge = { answered: false, scored: false, call: null, scores: { umpire: blankScore(), fielder: blankScore(), drs: blankScore() } };
  try {
    const saved = JSON.parse(localStorage.getItem('hel-calls') || 'null');
    if (saved) for (const k of ['umpire', 'fielder', 'drs']) if (saved[k]) challenge.scores[k] = Object.assign(blankScore(), saved[k]);
  } catch (e) { /* storage unavailable */ }
  function saveScore() { try { localStorage.setItem('hel-calls', JSON.stringify(challenge.scores)); } catch (e) { /* ignore */ } }
  function scoreText() {
    const sc = challenge.scores[stage];
    $('cScore').textContent = 'Correct ' + sc.right + ' / ' + sc.n;
    $('cStreak').textContent = 'Streak ' + sc.streak + ' · best ' + sc.best;
  }
  function setCallButtons(on) {
    $('cBtns').querySelectorAll('button').forEach(b => { b.disabled = !on || challenge.answered; });
    if (matchHook && matchHook.enable) matchHook.enable(on && !challenge.answered);
  }
  function stageButtons() {
    document.querySelectorAll('[data-stage]').forEach(b => b.classList.toggle('on', b.dataset.stage === stage));
    $('fielderPick').hidden = stage !== 'fielder';
    const blind = stage !== 'drs';
    const [bo, bn, bu] = $('cBtns').querySelectorAll('button');
    bo.textContent = stage === 'fielder' ? 'HOWZAT! (OUT)' : 'OUT';
    bn.textContent = stage === 'fielder' ? 'NO APPEAL (NOT OUT)' : 'NOT OUT';
    bu.hidden = blind;
  }
  function newBall() {
    challenge.answered = false; challenge.scored = false; challenge.call = null;
    const d = HE.randomDelivery();
    $('cResult').textContent = '';
    $('btnNext').hidden = true;
    if (stage !== 'drs') {
      // the player makes the on-field decision; nobody has given one yet
      d.P.onField = 'notout';
      if (anim.speed < 0.5) { anim.speed = 0.5; $('speed').value = '0.5'; }
    }
    setDelivery(d);
    stageButtons();
    const p = d.P;
    const kind = p.spinType !== 'none' ? ({ off: 'off-break', leg: 'leg-break', googly: 'googly', top: 'top-spinner', back: 'back-spinner' })[p.spinType] : 'seam';
    const who = (p.handed === 'R' ? 'Right' : 'Left') + '-hander';
    const where = stage === 'umpire' ? 'You are the umpire at the bowler\'s end. Watch (and listen), then give your decision.'
      : stage === 'fielder' ? 'You are at ' + (HE.fieldFor(d).find(f => f.id === fielderId) || { name: 'square leg' }).name.toLowerCase() + '. Appeal or not? DRS will check you.'
      : 'On-field: <b>' + (p.onField === 'out' ? 'OUT' : 'NOT OUT') + '</b>. What will the review show?';
    $('cInfo').innerHTML = '<b>' + who + '</b> · ' + Math.round(p.speedKmh) + ' km/h ' + kind + ' · shot offered: <b>' + (p.shot ? 'yes' : 'no') + '</b>. ' + where;
    scoreText();
    play();
  }
  function answer(call) {
    if (challenge.answered || !D) return;
    challenge.answered = true;
    challenge.call = call;
    setCallButtons(false);
    if (stage !== 'drs') {
      // your call becomes the on-field decision, then DRS reviews it
      const t = anim.t;
      const d = HE.deliver(Object.assign({}, D.P, { onField: call }));
      D = d; view.setDelivery(D); anim.T = endTime(D);
      anim.t = Math.min(t, D.struck ? D.impact.t : t);
      say('You gave it <b>' + (call === 'out' ? 'OUT' : 'NOT OUT') + '</b>. Sending it to DRS…');
    } else say('Reviewing…');
    applyCamera(false);
    // replay the end of the delivery from impact with the prediction
    anim.t = D.struck ? Math.max(0, D.impact.t - 0.25) : anim.t;
    anim.stopAt = null; anim.playing = true; anim.hold = 0.5; anim.steps = 0; anim.stepTimer = 0;
    $('banner').hidden = true;
    refreshPanels();
  }
  function scoreAnswer() {
    challenge.scored = true;
    if (matchHook) {
      const v0 = D.verdict, yours = challenge.call === 'out', ok0 = v0.out === yours;
      const res0 = v0.uc ? "umpire's call, so your decision stands" : ok0 ? 'decision stands' : 'decision overturned';
      matchHook.done(ok0, 'You gave it ' + (yours ? 'OUT' : 'NOT OUT') + '. DRS: ' + (v0.out ? 'OUT' : 'NOT OUT') + ', ' + res0 + '. ' + v0.why, D);
      return;
    }
    const sc = challenge.scores[stage];
    const v = D.verdict;
    let ok, msg;
    if (stage === 'drs') {
      const truth = v.uc ? 'uc' : v.out ? 'out' : 'notout';
      ok = challenge.call === truth;
      const name = { out: 'OUT', notout: 'NOT OUT', uc: "UMPIRE'S CALL (" + (D.P.onField === 'out' ? 'out' : 'not out') + ' stands)' }[truth];
      msg = 'The review says ' + name + '. ' + v.why;
    } else {
      const yours = challenge.call === 'out';
      ok = v.out === yours;
      const res = v.uc ? 'umpire\'s call, so your decision stands' : ok ? 'decision stands' : 'decision overturned';
      msg = 'You gave it ' + (yours ? 'OUT' : 'NOT OUT') + '. DRS: ' + (v.out ? 'OUT' : 'NOT OUT') + ', ' + res + '. ' + v.why;
    }
    sc.n++;
    if (ok) { sc.right++; sc.streak++; sc.best = Math.max(sc.best, sc.streak); } else sc.streak = 0;
    saveScore(); scoreText();
    $('cResult').innerHTML = (ok ? '✅ ' : '❌ ') + msg;
    $('btnNext').hidden = false;
  }

  // ---------- modes ----------
  let labP = null;
  function setMode(m) {
    if (m === mode) return;
    if (mode === 'lab') labP = Object.assign({}, P);
    if (mode === 'match') { matchHook = null; if (savedStage) { stage = savedStage; savedStage = null; } if (HE.Match) HE.Match.leave(); }
    mode = m;
    document.body.classList.remove('mode-lab', 'mode-challenge', 'mode-how', 'mode-match');
    document.body.classList.add('mode-' + m);
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === m ? 'true' : 'false'));
    $('how').hidden = m !== 'how';
    $('challengeBar').hidden = m !== 'challenge';
    $('matchBar').hidden = m !== 'match';
    if (m === 'challenge') newBall();
    if (m === 'match' && HE.Match) HE.Match.enter();
    if (m === 'lab') { if (labP) P = labP; syncControls(); recompute(); }
    if (m !== 'how') requestAnimationFrame(() => { view.dirty = true; if (D) refreshPanels(); });
  }

  // ---------- wiring ----------
  buildControls();
  buildPresets();
  readHash();
  syncControls();
  document.body.classList.add('mode-lab');
  setDelivery(HE.deliver(P));

  $('btnPlay').addEventListener('click', play);
  $('btnReset').addEventListener('click', () => { P = Object.assign({}, HE.DEFAULTS); syncControls(); recompute(); });
  $('btnRandom').addEventListener('click', () => {
    const d = HE.randomDelivery();
    P = Object.assign({}, d.P); syncControls(); $('preset').value = ''; setDelivery(d); writeHash(); play();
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
    let t = anim.T0 + (anim.T - anim.T0) * e.target.value / 1000;
    if (inCall() && !challenge.answered && anim.stopAt != null) t = Math.min(t, anim.stopAt);
    anim.t = t;
    anim.steps = t >= anim.T ? STEPS : 0;
    view.cloudOn = anim.steps >= STEPS;
    view.time = t; view.dirty = true;
    $('banner').hidden = true;
    refreshPanels();
  });
  $('showPlayers').addEventListener('change', () => { applyCamera(false); view.dirty = true; });
  $('showCloud').addEventListener('change', e => { view.showCloud = e.target.checked; view.dirty = true; refreshPanels(); });
  $('audioOn').addEventListener('change', e => { HE.audioOn = e.target.checked; });
  document.querySelectorAll('.viewbar button').forEach(b => b.addEventListener('click', () => {
    if (mode !== 'lab') return;
    labView = b.dataset.view; applyCamera(false);
  }));
  $('fielderView').addEventListener('change', e => { if (e.target.value && mode === 'lab') { labView = 'f:' + e.target.value; applyCamera(false); } });
  view.onUserMove = () => { document.querySelectorAll('.viewbar button').forEach(b => b.classList.remove('on')); };
  document.querySelectorAll('[data-chart]').forEach(b => b.addEventListener('click', () => {
    chartKind = b.dataset.chart;
    document.querySelectorAll('[data-chart]').forEach(x => x.classList.toggle('on', x === b));
    refreshPanels();
  }));
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.querySelectorAll('[data-stage]').forEach(b => b.addEventListener('click', () => { stage = b.dataset.stage; stageButtons(); newBall(); }));
  $('fielderPick').addEventListener('change', e => { fielderId = e.target.value; if (!challenge.answered) { applyCamera(false); newBall(); } });
  $('cBtns').querySelectorAll('button').forEach(b => b.addEventListener('click', () => answer(b.dataset.call)));
  $('btnNext').addEventListener('click', newBall);
  window.addEventListener('resize', () => { view.dirty = true; if (D) refreshPanels(); });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input, select, textarea, button')) return;
    if (e.code === 'Space' && !(mode === 'match' && !matchHook)) { e.preventDefault(); play(); }
  });
  requestAnimationFrame(frame);
  // ---------- hooks for Match Day ----------
  function matchLBW(d, hook) {
    if (!savedStage) savedStage = stage;
    matchHook = hook; stage = 'umpire';
    challenge.answered = false; challenge.scored = false; challenge.call = null;
    d.P.onField = 'notout';
    if (anim.speed < 0.5) { anim.speed = 0.5; $('speed').value = '0.5'; }
    setDelivery(d);
    play();
  }
  function matchIdle(d) {
    matchHook = null;
    if (d) { D = d; view.setDelivery(D); anim.T = endTime(D); anim.T0 = -HE.preRoll(D); }
    anim.playing = false; anim.t = -0.9; view.time = -0.9;
    view.setView('ground'); view.hideId = null;
    view.people = $('showPlayers').checked ? 'full' : 'none';
    view.showTrack = false; view.showPred = false; view.umpOut = false; view.cloudOn = false;
    $('banner').hidden = true;
    view.dirty = true;
  }
  window.HEL = {
    matchLBW, matchIdle, get matchHook() { return matchHook; }, get mode() { return mode; }, get D() { return D; }, get P() { return P; }, anim, view, setMode, play, answer, get stage() { return stage; }, setStage: s => { stage = s; stageButtons(); newBall(); } };
})();
