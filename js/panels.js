/* Hawk-Eye Lab — the 2D panels: DRS decision, zone view at the stumps, path charts and physics readouts. */
(function (root) {
  'use strict';
  const HE = root.HE;
  const C = HE.C;
  const $ = id => document.getElementById(id);

  function fitCanvas(cv) {
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const w = cv.clientWidth || cv.width, h = Math.round(w * (cv.dataset.ratio ? +cv.dataset.ratio : cv.height / cv.width));
    if (!cv.dataset.ratio) cv.dataset.ratio = String(cv.height / cv.width);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w, h };
  }

  // ---------- DRS panel ----------
  const COL = { inline: 'g', hitting: 'g', full: 'n', off: 'r', leg: 'r', missing: 'r', uc: 'a' };
  HE.showDRS = function (D, steps) {
    const P = D.P;
    $('onfield').textContent = 'On-field: ' + (P.onField === 'out' ? 'OUT' : 'NOT OUT');
    const row = (id, res, n) => {
      const el = $(id);
      el.className = 'drs-row';
      if (!res || steps < n) { el.querySelector('b').textContent = steps < n && res && steps > 0 ? '…' : '—'; el.classList.add('n'); return; }
      let cls = COL[res.code] || 'n';
      // outside off with no shot is not a reason for not out
      if (id === 'r-impact' && res.code === 'off' && !P.shot) cls = 'a';
      if (id === 'r-impact' && res.code === 'uc' && !P.shot && res.side === 'off') cls = 'g';
      el.classList.add(cls);
      let txt = res.label;
      if (id === 'r-impact' && res.code === 'off' && !P.shot) txt = 'Outside off · no shot';
      el.querySelector('b').textContent = txt;
    };
    const v = $('verdict'), why = $('why');
    if (!D.struck) {
      ['r-edge', 'r-pitch', 'r-impact', 'r-wickets'].forEach(id => row(id, null, 9));
      v.className = 'drs-verdict ' + (D.verdict.out ? 'out' : 'notout');
      v.innerHTML = D.verdict.bowled ? 'BOWLED' : 'NO LBW<span class="sub">ball missed the batter</span>';
      why.textContent = D.verdict.why;
      return;
    }
    const edgeOut = D.edgeEval && D.edgeEval.code === 'bat';
    const er = $('r-edge');
    er.className = 'drs-row ' + (steps < 1 ? 'n' : edgeOut ? 'r' : 'g');
    er.querySelector('b').textContent = steps < 1 ? '…' : D.edgeEval.label;
    if (edgeOut) {
      ['r-pitch', 'r-impact', 'r-wickets'].forEach(id => row(id, null, 9));
      if (steps >= 2) steps = 5;
    } else {
      row('r-pitch', D.pitching, 2);
      row('r-impact', D.impactEval, 3);
      row('r-wickets', D.wickets, 4);
    }
    if (steps < 5) { v.className = 'drs-verdict'; v.textContent = steps > 0 ? 'Reviewing…' : '—'; why.textContent = ''; return; }
    const out = D.verdict.out;
    const changed = out !== (P.onField === 'out');
    v.className = 'drs-verdict ' + (out ? 'out' : 'notout');
    const sub = D.verdict.uc ? "Umpire's call · review retained" : changed ? 'Decision overturned' : 'Decision stands';
    v.innerHTML = (out ? 'OUT' : 'NOT OUT') + '<span class="sub">' + sub + '</span>';
    why.textContent = D.verdict.why;
  };

  // ---------- zones at the stumps ----------
  HE.drawZones = function (D, showCloud) {
    const cv = $('zones');
    const { g, w, h } = fitCanvas(cv);
    g.clearRect(0, 0, w, h);
    const off = D.off;
    const half = w / 2;
    const scale = Math.min((half - 16) / 0.62, (h - 40) / 1.0);
    const base = h - 18;
    const sub = (cx, title) => {
      g.fillStyle = '#93a1bd'; g.font = '600 11px system-ui'; g.textAlign = 'center';
      g.fillText(title, cx, 12);
      // off and leg labels, as seen from behind the bowler
      g.font = '10px system-ui';
      g.fillText(off < 0 ? 'off' : 'leg', cx - 0.27 * scale, base + 13);
      g.fillText(off < 0 ? 'leg' : 'off', cx + 0.27 * scale, base + 13);
      g.strokeStyle = '#3a4a6b'; g.beginPath(); g.moveTo(cx - 0.31 * scale, base); g.lineTo(cx + 0.31 * scale, base); g.stroke();
    };
    const X = (cx, x) => cx + x * scale, Y = y => base - y * scale;
    const ballCircle = (cx, p, col, alpha) => {
      g.globalAlpha = alpha || 1;
      g.fillStyle = col; g.beginPath(); g.arc(X(cx, p[0]), Y(p[1]), C.r * scale, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1; g.stroke();
    };
    const stumps = cx => {
      g.fillStyle = 'rgba(241,230,200,.9)';
      for (const x of [-C.stumpHalfW + C.stumpR, 0, C.stumpHalfW - C.stumpR]) g.fillRect(X(cx, x - C.stumpR), Y(C.stumpH), 2 * C.stumpR * scale, C.stumpH * scale);
      g.fillStyle = '#e8c766'; g.fillRect(X(cx, -C.stumpHalfW + 0.01), Y(C.bailTop), (2 * C.stumpHalfW - 0.02) * scale, (C.bailTop - C.stumpH) * scale);
    };
    // impact panel
    const c1 = half / 2;
    sub(c1, 'IMPACT');
    g.fillStyle = 'rgba(110,160,255,.22)';
    g.fillRect(X(c1, -C.stumpHalfW), Y(1.0), 2 * C.stumpHalfW * scale, 1.0 * scale);
    stumps(c1);
    // wickets panel
    const c2 = half + half / 2;
    sub(c2, 'WICKETS');
    stumps(c2);
    g.setLineDash([4, 3]); g.strokeStyle = 'rgba(255,255,255,.7)';
    g.strokeRect(X(c2, -C.stumpHalfW), Y(C.bailTop), 2 * C.stumpHalfW * scale, C.bailTop * scale);
    g.setLineDash([]);
    if (!D.struck) {
      if (D.atStumps) ballCircle(c2, D.atStumps.p, D.bowled ? '#e5483d' : '#22c06b');
      g.fillStyle = '#93a1bd'; g.font = '11px system-ui'; g.textAlign = 'center';
      g.fillText('missed batter', c1, Y(0.5));
      $('mcText').textContent = D.atStumps ? 'Where the ball actually passed the stumps.' : '';
      return;
    }
    const impCol = { inline: '#22c06b', uc: '#f2a531', off: '#e5483d', leg: '#e5483d' }[D.impactEval.code];
    ballCircle(c1, D.impact.p, impCol);
    if (D.mc && showCloud) {
      for (const q of D.mc.pts) {
        g.fillStyle = q[2] === 'hitting' ? 'rgba(255,90,74,.55)' : q[2] === 'uc' ? 'rgba(242,165,49,.6)' : 'rgba(80,220,140,.55)';
        g.fillRect(X(c2, q[0]) - 1, Y(q[1]) - 1, 2, 2);
      }
    }
    if (D._hide) {
      g.fillStyle = '#93a1bd'; g.font = '11px system-ui'; g.textAlign = 'center';
      g.fillText('?', c2, Y(0.35));
      return;
    }
    if (D.atStumps) {
      const wc = { hitting: '#e5483d', uc: '#f2a531', missing: '#22c06b' }[D.wickets.code];
      ballCircle(c2, D.atStumps.p, wc, 0.9);
    } else {
      g.fillStyle = '#93a1bd'; g.font = '11px system-ui'; g.textAlign = 'center';
      g.fillText('stopped short', c2, Y(0.3));
    }
    const mc = D.mc;
    if (!mc) return;
    const pct = n => Math.round(100 * n / mc.n);
    $('mcText').innerHTML = 'Impact ' + Math.round(D.impactEval.frac * 100) + '% in line · wickets ' + Math.round(D.wickets.frac * 100) +
      '% in zone.<br>Error cloud (σ = ' + D.P.trackErrMm + ' mm, tracked ' + D.trackLen.toFixed(2) + ' m after pitching): ' +
      pct(mc.hitting) + '% hitting, ' + pct(mc.uc) + '% umpire\'s call, ' + pct(mc.missing) + '% missing.';
  };

  // ---------- charts ----------
  HE.drawChart = function (D, kind) {
    const cv = $('chart');
    const { g, w, h } = fitCanvas(cv);
    g.clearRect(0, 0, w, h);
    const L = 34, R = 8, T = 10, B = 22;
    const real = D.actual.filter(q => !q.after);
    const pred = D.struck ? D.predicted : [];
    const val = q => kind === 'h' ? q.p[1] : kind === 'x' ? q.p[0] * D.off * 100 : Math.hypot(q.v[0], q.v[1], q.v[2]) * 3.6;
    const all = real.concat(pred);
    let lo = Infinity, hi = -Infinity;
    for (const q of all) { const v = val(q); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (kind === 'h') { lo = 0; hi = Math.max(hi, C.bailTop + 0.1); }
    if (kind === 'x') { lo = Math.min(lo, -C.stumpHalfW * 100 - 5); hi = Math.max(hi, C.stumpHalfW * 100 + 5); }
    if (kind === 'v') { lo = Math.floor(lo / 10) * 10 - 5; hi = Math.ceil(hi / 10) * 10 + 5; }
    const pad = (hi - lo) * 0.08 || 1; if (kind !== 'h') { lo -= pad; } hi += pad;
    const z0 = 0, z1 = C.zBat + 0.8;
    const X = z => L + (z - z0) / (z1 - z0) * (w - L - R);
    const Y = v => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
    // grid
    g.strokeStyle = '#24314f'; g.fillStyle = '#93a1bd'; g.font = '10px system-ui'; g.lineWidth = 1;
    g.textAlign = 'center';
    for (let z = 0; z <= 20; z += 5) { g.beginPath(); g.moveTo(X(z), T); g.lineTo(X(z), h - B); g.stroke(); g.fillText(z + ' m', X(z), h - 6); }
    g.textAlign = 'right';
    const step = niceStep((hi - lo) / 4);
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - R, Y(v)); g.stroke(); g.fillText(fmt(v), L - 4, Y(v) + 3); }
    // reference shapes
    if (kind === 'h') {
      g.fillStyle = 'rgba(241,230,200,.25)'; g.fillRect(X(C.zBat) - 2, Y(C.bailTop), 4, Y(0) - Y(C.bailTop));
    }
    if (kind === 'x') {
      g.fillStyle = 'rgba(110,160,255,.18)'; g.fillRect(L, Y(C.stumpHalfW * 100), w - L - R, Y(-C.stumpHalfW * 100) - Y(C.stumpHalfW * 100));
      g.fillStyle = '#93a1bd'; g.textAlign = 'left'; g.fillText('off ↑', L + 4, T + 10); g.fillText('leg ↓', L + 4, h - B - 4);
    }
    const draw = (pts, col, dash) => {
      if (pts.length < 2) return;
      g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(dash || []);
      g.beginPath();
      pts.forEach((q, i) => { const x = X(q.p[2]), y = Y(val(q)); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke(); g.setLineDash([]);
    };
    draw(real, '#ff5a4a');
    draw(pred.filter(q => q.p[2] <= C.zBat + 0.3), '#59a8ff', [5, 4]);
    g.fillStyle = '#93a1bd'; g.textAlign = 'left';
    g.fillText(kind === 'h' ? 'height (m)' : kind === 'x' ? 'line (cm from middle)' : 'speed (km/h)', L + 4, T + (kind === 'x' ? 22 : 10));
  };
  function niceStep(s) { const p = Math.pow(10, Math.floor(Math.log10(s))); const m = s / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
  function fmt(v) { return Math.abs(v) < 10 && v % 1 ? v.toFixed(1) : Math.round(v).toString(); }

  // ---------- physics readouts ----------
  HE.showStats = function (D) {
    const s = D.stats;
    const kmh = v => (v * 3.6).toFixed(1) + ' km/h';
    const rows = [];
    const sec = t => rows.push('<div class="sec">' + t + '</div>');
    const add = (k, v) => rows.push('<dt>' + k + '</dt><dd>' + v + '</dd>');
    sec('Release');
    add('Speed', kmh(s.release) + ' (' + s.release.toFixed(1) + ' m/s)');
    add('Release angle', s.releaseAngle.toFixed(1) + '°');
    add('Weight mg', s.weight.toFixed(2) + ' N');
    add('Drag ½ρC<sub>D</sub>Av²', s.dragN.toFixed(2) + ' N');
    if (s.swingN) add('Swing ½ρC<sub>S</sub>Av²', s.swingN.toFixed(2) + ' N' + (s.reverse ? ' (reverse)' : ''));
    if (s.magnusN) add('Magnus (rω/v = ' + s.spinParam.toFixed(2) + ')', s.magnusN.toFixed(2) + ' N');
    add('Highest point', s.maxH.toFixed(2) + ' m');
    if (s.airMoveCm != null) add('Movement in the air', mv(s.airMoveCm));
    if (s.bounceIn) {
      sec('Bounce');
      add('Pitched', s.lengthM.toFixed(2) + ' m from stumps, ' + s.bounceT.toFixed(3) + ' s');
      add('Speed in → out', kmh(s.bounceIn) + ' → ' + (s.bounceOut * 3.6).toFixed(1));
      add('v<sub>y</sub> in → out', s.vyIn.toFixed(2) + ' → ' + s.vyOut.toFixed(2) + ' m/s');
      add('Kinetic energy', s.keIn.toFixed(1) + ' → ' + s.keOut.toFixed(1) + ' J (' + Math.round(s.keLoss * 100) + '% lost)');
      add('Deviation off pitch', (s.deviationDeg >= 0 ? '+' : '') + s.deviationDeg.toFixed(2) + '° ' + (Math.abs(s.deviationDeg) < 0.05 ? '' : s.deviationDeg > 0 ? 'to off' : 'to leg'));
      if (s.pitchMoveCm != null) add('Movement off pitch', mv(s.pitchMoveCm));
    }
    if (s.arrive) {
      sec(D.struck ? 'At impact' : 'At the stumps');
      add('Speed', kmh(s.arrive));
      add('Time from release', s.tArrive.toFixed(3) + ' s');
      add('Height', s.arriveH.toFixed(2) + ' m');
      if (D.struck) add('Distance to stumps', (C.zBat - D.impact.p[2]).toFixed(2) + ' m');
    }
    $('stats').innerHTML = rows.join('');
  };
  function mv(cm) { return Math.abs(cm) < 0.5 ? 'none' : Math.abs(cm).toFixed(1) + ' cm to ' + (cm > 0 ? 'off' : 'leg'); }
})(window);
