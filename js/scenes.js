/* Hawk-Eye Lab · Match Day decision scenes.
   Each scene makes a random incident (gen), draws it at clip time t (draw), and explains the correct ruling.
   Drawing is plain Canvas 2D in metres, scaled to the canvas. */
(function (root) {
  'use strict';
  const HE = root.HE = root.HE || {};

  const K = {
    sky: '#0d1a2b', grass: '#1f6b3a', grass2: '#257a43', grassD: '#185a30', pitch: '#cdb47c', pitchD: '#b89c62',
    chalk: '#f5f5f0', whites: '#f1f1ec', shade: '#c9ced6', skin: '#c58a5c', skinD: '#9c6844',
    ball: '#c3242c', ballD: '#8e161c', seam: '#f4e6c4', bat: '#dcb66d', batD: '#a9823f', pad: '#fafaf5',
    navy: '#1c3061', boot: '#f4f4f4', sole: '#20242c', ink: '#0b111c', text: '#e9eef7', muted: '#9fb0c8',
    yellow: '#ffd84a', red: '#ff5f52', green: '#3ddc84', blue: '#5aa9ff', led: '#ff3b2f'
  };
  HE.SCENE_COLOURS = K;

  // ---------- small drawing kit ----------
  function limb(g, x1, y1, x2, y2, r, fill) {
    g.lineCap = 'round';
    g.strokeStyle = K.ink; g.lineWidth = 2 * r + 2.5;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = fill; g.lineWidth = 2 * r;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  function disc(g, x, y, r, fill, stroke) {
    g.beginPath(); g.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
    g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); }
  }
  function rrect(g, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function ballAt(g, x, y, r, shine) {
    disc(g, x, y, r, K.ball, K.ballD);
    g.strokeStyle = K.seam; g.lineWidth = Math.max(1, r * 0.18);
    g.beginPath(); g.arc(x - r * 0.15, y, r * 0.85, -1.1, 1.1); g.stroke();
    if (shine) { g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.18, -0.6, 0, 7); g.fill(); }
  }
  function label(g, txt, x, y, opts) {
    opts = opts || {};
    g.font = (opts.bold ? '700 ' : '600 ') + (opts.size || 12) + 'px system-ui, sans-serif';
    const w = g.measureText(txt).width + 12, h = (opts.size || 12) + 9;
    const ax = opts.align === 'right' ? x - w : opts.align === 'center' ? x - w / 2 : x;
    g.fillStyle = opts.bg || 'rgba(6,12,22,.78)'; rrect(g, ax, y, w, h, 6); g.fill();
    g.fillStyle = opts.color || K.text; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(txt, ax + 6, y + h / 2 + 0.5);
    g.textBaseline = 'alphabetic';
  }
  function hud(g, w, cam, frame, fps) {
    label(g, cam, 10, 10);
    label(g, 'Frame ' + frame + (fps ? ' · ' + fps + ' fps' : ''), w - 10, 10, { align: 'right', color: K.yellow });
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = k => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
  const cm = m => Math.round(Math.abs(m) * 100) + ' cm';

  /** A side-on person from joints given in metres (x right, y up). front/back limbs shaded differently. */
  function body(g, J, X, Y, s, kit) {
    kit = kit || {};
    const P = k => [X(J[k][0]), Y(J[k][1])];
    const L = (a, b, r, c) => { const p = P(a), q = P(b); limb(g, p[0], p[1], q[0], q[1], r * s, c); };
    const back = kit.back || K.shade, front = kit.front || K.whites;
    if (J.kB) { L('hip', 'kB', 0.075, back); L('kB', 'aB', 0.065, kit.padB || back); }
    if (J.eB) { L('sh', 'eB', 0.05, back); L('eB', 'hB', 0.045, back); }
    L('hip', 'sh', 0.12, front);
    if (J.kF) { L('hip', 'kF', 0.08, front); L('kF', 'aF', 0.07, kit.padF || front); }
    if (J.aF && kit.shoes !== false) { const a = P('aF'); disc(g, a[0] + 0.05 * s * (kit.face || 1), a[1] + 0.02 * s, 0.05 * s, K.boot, K.ink); }
    if (J.aB && kit.shoes !== false) { const a = P('aB'); disc(g, a[0] + 0.05 * s * (kit.face || 1), a[1] + 0.02 * s, 0.045 * s, K.shade, K.ink); }
    const hd = P('head');
    disc(g, hd[0], hd[1], 0.11 * s, kit.helmet || K.skin, K.ink);
    if (kit.cap !== false) { g.fillStyle = kit.helmet ? kit.helmet : K.navy; g.beginPath(); g.arc(hd[0], hd[1], 0.112 * s, Math.PI, 0); g.fill(); g.fillRect(hd[0] + (kit.face || 1) * 0.02 * s - 0.08 * s, hd[1] - 0.02 * s, 0.16 * s, 0.025 * s); }
    if (J.eF) { L('sh', 'eF', 0.055, front); L('eF', 'hF', 0.05, front); const h = P('hF'); disc(g, h[0], h[1], 0.045 * s, kit.glove || K.skin, K.ink); }
  }

  // ---------- 1. No-ball: front foot ----------
  const noball = {
    cat: 'noball',
    gen(r) {
      const height = r() < 0.3;
      if (height) {
        const waist = 1.0 + r() * 0.08;
        const m = (r() < 0.5 ? -1 : 1) * (0.035 + r() * 0.12);
        return { v: 'height', waist, yb: waist + m, truth: m > 0 ? 'nb' : 'legal', dur: 1.1, fps: 50 };
      }
      let hx = (r() < 0.5 ? -1 : 1) * (0.006 + r() * 0.06);
      if (r() < 0.25) hx = 0.005 + r() * 0.04; // heel lands on the white line
      return { v: 'foot', hx, truth: hx < 0 ? 'legal' : 'nb', dur: 1.2, fps: 50 };
    },
    title: d => d.v === 'foot' ? 'Front-foot check' : 'Full toss at the batter',
    prompt: d => d.v === 'foot' ? 'Watch the bowler\'s front foot land. Fair delivery or no-ball?' : 'A full toss reaches the batter without bouncing. Fair, or a no-ball for height?',
    opts: () => [{ id: 'legal', label: 'Fair delivery' }, { id: 'nb', label: 'NO-BALL', cls: 'out' }],
    explain(d) {
      if (d.v === 'foot') {
        if (d.hx < 0) return 'Fair. The heel landed ' + cm(d.hx) + ' behind the popping crease (the back edge of the white line). Some part of the front foot only has to be behind that edge (Law 21.5).';
        if (d.hx < 0.05) return 'No-ball. The heel landed on the white line, but no part of the foot was behind its back edge, which is the popping crease. On the line is not behind it (Law 21.5).';
        return 'No-ball. The heel landed ' + cm(d.hx) + ' beyond the popping crease, so no part of the front foot was behind it (Law 21.5).';
      }
      return d.truth === 'nb'
        ? 'No-ball. The ball passed the batter at ' + d.yb.toFixed(2) + ' m without bouncing, above their waist height (' + d.waist.toFixed(2) + ' m standing upright). Law 41.7.'
        : 'Fair. The full toss passed at ' + d.yb.toFixed(2) + ' m, below the batter\'s waist (' + d.waist.toFixed(2) + ' m standing upright).';
    },
    draw(g, w, h, d, t, reveal) {
      if (d.v === 'height') return drawHeight(g, w, h, d, t, reveal);
      const s = w / 0.85, gy = h * 0.74, X = m => w * 0.5 + m * s, Y = m => gy - m * s;
      g.fillStyle = K.pitchD; g.fillRect(0, 0, w, h);
      const grd = g.createLinearGradient(0, 0, 0, gy); grd.addColorStop(0, '#6b5a3a'); grd.addColorStop(1, K.pitch);
      g.fillStyle = grd; g.fillRect(0, 0, w, gy);
      g.fillStyle = K.pitch; g.fillRect(0, gy, w, h - gy);
      for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(80,60,30,' + (0.05 + (i * 37 % 10) / 100) + ')'; g.fillRect((i * 97) % w, gy + ((i * 53) % (h - gy)), 3, 2); }
      // crease marking on the ground plane (seen in perspective as a band)
      g.fillStyle = K.chalk;
      g.beginPath(); g.moveTo(X(0), gy - 6); g.lineTo(X(0.05), gy - 6); g.lineTo(X(0.05) + 18, h); g.lineTo(X(0) - 18, h); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '600 12px system-ui'; g.textAlign = 'left';
      g.fillText('◀ bowler\'s stumps', 10, h - 12); g.textAlign = 'right'; g.fillText('towards batter ▶', w - 10, h - 12);
      // foot
      const tl = 0.55 * d.dur, p = clamp(t / tl, 0, 1);
      const air = 1 - ease(p);
      const hx = d.hx - 0.55 * air, hy = 0.22 * Math.pow(air, 1.4), ang = 0.45 * air;
      const L = 0.29;
      const loc = (u, v) => [hx + u * Math.cos(ang) - v * Math.sin(ang), hy + u * Math.sin(ang) + v * Math.cos(ang)];
      if (hy > 0.004) { g.fillStyle = 'rgba(0,0,0,' + (0.35 - hy) + ')'; g.beginPath(); g.ellipse(X(hx + L / 2), gy + 3, L * s * 0.5, 6, 0, 0, 7); g.fill(); }
      const ank = loc(0.06, 0.09);
      limb(g, X(ank[0]), Y(ank[1]), X(ank[0] - 0.22), Y(ank[1] + 0.75), 0.07 * s, K.whites);
      const shoe = [[0, 0], [L, 0], [L + 0.01, 0.03], [L - 0.04, 0.07], [0.12, 0.1], [0.02, 0.11], [-0.01, 0.06]].map(q => loc(q[0], q[1]));
      g.beginPath(); shoe.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath();
      g.fillStyle = K.boot; g.fill(); g.strokeStyle = K.ink; g.lineWidth = 2; g.stroke();
      const s0 = loc(0, 0), s1 = loc(L, 0), s2 = loc(L, 0.018), s3 = loc(0, 0.018);
      g.beginPath(); [s0, s1, s2, s3].forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.fillStyle = K.sole; g.fill();
      g.strokeStyle = '#3d6fd8'; g.lineWidth = 3; const a1 = loc(0.1, 0.05), a2 = loc(0.2, 0.06); g.beginPath(); g.moveTo(X(a1[0]), Y(a1[1])); g.lineTo(X(a2[0]), Y(a2[1])); g.stroke();
      hud(g, w, 'FRONT-FOOT CAM', Math.floor(t * d.fps) + 1, d.fps);
      if (reveal) {
        g.strokeStyle = K.yellow; g.lineWidth = 2; g.setLineDash([6, 4]);
        g.beginPath(); g.moveTo(X(0), 30); g.lineTo(X(0), h); g.stroke(); g.setLineDash([]);
        label(g, 'popping crease (back edge)', X(0) - 6, 40, { align: 'right', color: K.yellow });
        g.strokeStyle = d.truth === 'nb' ? K.red : K.green; g.lineWidth = 3;
        g.beginPath(); g.moveTo(X(d.hx), gy - 30); g.lineTo(X(d.hx), gy + 4); g.stroke();
        label(g, 'heel ' + cm(d.hx) + (d.hx < 0 ? ' behind' : ' over'), X(d.hx), gy - 60, { align: 'center', color: d.truth === 'nb' ? K.red : K.green });
      }
    }
  };
  function drawHeight(g, w, h, d, t, reveal) {
    const s = h / 2.3, gy = h * 0.86, X = m => w * 0.7 + m * s, Y = m => gy - m * s;
    skyGrass(g, w, h, gy);
    g.fillStyle = K.pitch; g.fillRect(0, gy, w, h - gy);
    g.fillStyle = K.chalk; g.fillRect(X(-0.25), gy, 4, h - gy);
    // batter, upright, side-on facing left (towards the bowler)
    const J = { aF: [-0.18, 0.05], kF: [-0.12, 0.5], aB: [0.12, 0.05], kB: [0.08, 0.5], hip: [0, d.waist - 0.05], sh: [-0.02, 1.45], head: [-0.05, 1.68], eF: [-0.2, 1.3], hF: [-0.12, 1.55], eB: [0.15, 1.25], hB: [-0.05, 1.5] };
    body(g, J, X, Y, s, { padF: K.pad, padB: '#e6e6df', helmet: K.navy, face: -1, glove: '#f4f4f4' });
    limb(g, X(-0.08), Y(1.55), X(0.25), Y(2.15), 0.035 * s, K.bat);
    // ball
    const tc = 0.6 * d.dur, vx = 26;
    const bx = (t - tc) * vx, by = d.yb - (t - tc) * 2.6 - 0.5 * 4 * (t - tc) * (t - tc) * 0;
    for (let k = 1; k <= 5; k++) { const tb = t - k * 0.012; disc(g, X((tb - tc) * vx), Y(d.yb - (tb - tc) * 2.6), 0.036 * s * Math.max(2.2, 1), 'rgba(195,36,44,' + (0.18 - k * 0.03) + ')'); }
    ballAt(g, X(bx), Y(by), Math.max(5, 0.036 * s * 1.6));
    hud(g, w, 'SIDE-ON CAM · BATTER\'S END', Math.floor(t * d.fps) + 1, d.fps);
    if (reveal) {
      g.strokeStyle = K.yellow; g.lineWidth = 2; g.setLineDash([7, 5]);
      g.beginPath(); g.moveTo(0, Y(d.waist)); g.lineTo(w, Y(d.waist)); g.stroke(); g.setLineDash([]);
      label(g, 'waist height ' + d.waist.toFixed(2) + ' m', 10, Y(d.waist) - 30, { color: K.yellow });
      g.strokeStyle = d.truth === 'nb' ? K.red : K.green; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(X(0), Y(d.yb)); g.lineTo(X(-0.9), Y(d.yb)); g.stroke();
      label(g, 'ball ' + d.yb.toFixed(2) + ' m', X(-0.9), Y(d.yb) + 6, { align: 'right', color: d.truth === 'nb' ? K.red : K.green });
    }
  }
  function skyGrass(g, w, h, gy) {
    const grd = g.createLinearGradient(0, 0, 0, gy); grd.addColorStop(0, '#0f2236'); grd.addColorStop(0.55, '#1c3a2c'); grd.addColorStop(1, K.grass);
    g.fillStyle = grd; g.fillRect(0, 0, w, gy);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 6; i++) g.fillRect(0, gy * (0.55 + i * 0.07), w, 2);
  }

  // ---------- 2. Wide ----------
  const wide = {
    cat: 'wide',
    gen(r) {
      const handed = r() < 0.25 ? 'L' : 'R', off = handed === 'L' ? 1 : -1;
      const u = r();
      if (u < 0.5) {
        const m = r() < 0.5 ? -(0.03 + r() * 0.15) : 0.06 + r() * 0.16;
        return { v: 'off', handed, off, xc: off * (0.9 + m), m, truth: m > 0.036 ? 'wide' : 'fair', dur: 1.3, fps: 50 };
      }
      if (u < 0.7) return { v: 'leg', handed, off, xc: -off * (0.5 + r() * 0.3), truth: 'wide', dur: 1.3, fps: 50 };
      if (u < 0.85) return { v: 'legpad', handed, off, xc: -off * (0.22 + r() * 0.08), truth: 'fair', dur: 1.3, fps: 50 };
      return { v: 'moved', handed, off, xc: off * (0.96 + r() * 0.12), truth: 'fair', dur: 1.3, fps: 50 };
    },
    title: () => 'Wide call',
    prompt: d => (d.handed === 'R' ? 'Right' : 'Left') + '-hander, one-day playing conditions. Fair ball or wide?',
    opts: () => [{ id: 'fair', label: 'Fair ball' }, { id: 'wide', label: 'WIDE', cls: 'out' }],
    explain(d) {
      if (d.v === 'off') return d.truth === 'wide'
        ? 'Wide. The ball passed completely outside the off-side wide guideline (about 0.9 m from middle stump), out of reach of a normal shot (Law 22).'
        : 'Fair. Part of the ball was on or inside the off-side wide guideline, within reach of a normal shot.';
      if (d.v === 'leg') return 'Wide. In limited-overs cricket, a ball that passes down the leg side without touching the batter or bat is a wide.';
      if (d.v === 'legpad') return 'Fair ball. It came down the leg side but struck the pad, so it can\'t be a wide. Any runs would be leg byes, and only if a shot was tried or the batter tried to avoid being hit.';
      return 'Fair ball. The batter backed away to the leg side, and that movement is what took the ball out of their reach. A ball is not a wide if the striker\'s own movement causes it to pass wide of them (Law 22.1.2).';
    },
    draw(g, w, h, d, t, reveal) {
      const camY = 2.5, camZ = -1.5, tz = 20.12, ty = 0.55;
      const th = Math.atan2(camY - ty, tz - camZ), f = w * 4.6, cx = w / 2, cy = h * 0.52;
      const P = (x, y, z) => { const dz = z - camZ, dy = y - camY; const y2 = dy * Math.cos(th) + dz * Math.sin(th); const z2 = -dy * Math.sin(th) + dz * Math.cos(th); return [cx + f * x / z2, cy - f * y2 / z2, z2]; };
      const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1], p[2]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fillStyle = fill; g.fill(); };
      const line = (a, b, col, lw) => { const p = P(a[0], a[1], a[2]), q = P(b[0], b[1], b[2]); g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); };
      g.fillStyle = K.grass; g.fillRect(0, 0, w, h);
      for (let z = 8; z < 40; z += 2) poly([[-30, 0, z], [30, 0, z], [30, 0, z + 1], [-30, 0, z + 1]], K.grass2);
      poly([[-1.525, 0, 8], [1.525, 0, 8], [1.525, 0, 24], [-1.525, 0, 24]], K.pitch);
      const zp = tz - 1.22;
      line([-3, 0, zp], [3, 0, zp], K.chalk, 3); line([-1.32, 0, zp - 1], [-1.32, 0, tz + 1], K.chalk, 2.5); line([1.32, 0, zp - 1], [1.32, 0, tz + 1], K.chalk, 2.5);
      line([-1.32, 0, tz], [1.32, 0, tz], K.chalk, 2);
      // wide guidelines (off side for this batter)
      const gx = d.off * 0.9;
      line([gx, 0, zp - 0.2], [gx, 0, tz + 0.4], K.chalk, 2.5);
      line([-gx, 0, zp - 0.2], [-gx, 0, zp + 0.3], 'rgba(245,245,240,.5)', 2);
      // stumps
      for (const sx of [-0.1143, 0, 0.1143]) line([sx, 0, tz], [sx, 0.711, tz], '#e9dcc0', Math.max(2, f * 0.03 / 22));
      line([-0.12, 0.72, tz], [0.12, 0.72, tz], '#e9dcc0', 2);
      // batter (front-on)
      const T = d.dur, tc = 0.62 * T;
      let bxc = -d.off * 0.12;
      if (d.v === 'moved') bxc -= d.off * 0.55 * ease((t - 0.2 * T) / (0.35 * T));
      const bz = zp + 0.15, sc = f / P(0, 0, bz)[2];
      const B = (x, y) => P(bxc + x, y, bz);
      const fl = (a, b, r, c) => { const p = B(a[0], a[1]), q = B(b[0], b[1]); limb(g, p[0], p[1], q[0], q[1], r * sc, c); };
      // ball (drawn behind the batter once it is past him)
      const vz = 33, zb = tz - 0.9 + (t - tc) * vz;
      const xb = lerp(d.off * -0.35, d.xc, clamp((zb - 2) / (bz - 2), 0, 2));
      let yb = zb < 15 ? 0.04 + (15 - zb) * 0.14 : 0.04 + (zb - 15) * 0.09;
      let xbb = xb, zbb = zb;
      if (d.v === 'legpad' && zb > bz) { const k = zb - bz; zbb = bz + k * 0.3; xbb = d.xc - d.off * k * 0.6; yb = Math.max(0.04, 0.45 - k * 0.2); }
      const drawBall = () => { if (zbb < 9) return; const q = P(xbb, yb, zbb); disc(g, q[0], q[1], Math.max(3, 0.036 * f / q[2]), K.ball, K.ballD); };
      const behind = zbb > bz;
      if (behind) drawBall();
      fl([-0.13, 0.03], [-0.12, 0.5], 0.075, K.pad); fl([0.13, 0.03], [0.12, 0.5], 0.075, K.pad);
      fl([0, 0.55], [0, 1.4], 0.17, K.whites);
      fl([-0.22, 1.35], [-0.05, 0.95], 0.05, K.whites); fl([0.22, 1.35], [0.05, 0.95], 0.05, K.whites);
      fl([d.off * 0.02, 0.95], [d.off * 0.12, 0.08], 0.04, K.bat);
      const hd = B(0, 1.6); disc(g, hd[0], hd[1], 0.12 * sc, K.navy, K.ink);
      g.fillStyle = '#9aa3ad'; g.fillRect(hd[0] - 0.08 * sc, hd[1] - 0.01 * sc, 0.16 * sc, 0.07 * sc);
      if (!behind) drawBall();
      hud(g, w, 'BEHIND THE BOWLER', Math.floor(t * d.fps) + 1, d.fps);
      label(g, d.handed === 'R' ? 'off side ◀' : '▶ off side', d.handed === 'R' ? 10 : w - 10, h - 34, { align: d.handed === 'R' ? 'left' : 'right' });
      if (reveal) {
        const q = P(d.xc, 0.02, zp + 0.05), gq = P(gx, 0.02, zp + 0.05);
        disc(g, q[0], q[1], 7, 'rgba(0,0,0,0)', d.truth === 'wide' ? K.red : K.green);
        g.strokeStyle = K.yellow; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(gq[0], gq[1] - 60); g.lineTo(gq[0], gq[1] + 10); g.stroke(); g.setLineDash([]);
        label(g, 'wide guideline', gq[0], gq[1] - 84, { align: 'center', color: K.yellow });
        label(g, 'ball passed here', q[0], q[1] + 12, { align: 'center', color: d.truth === 'wide' ? K.red : K.green });
      }
    }
  };

  // ---------- 3. Caught behind (Ultra-edge + clean catch) ----------
  const catchB = {
    cat: 'catch',
    gen(r) {
      const u = r();
      const v = u < 0.35 ? 'edge' : u < 0.6 ? 'batpad' : u < 0.78 ? 'gap' : 'ground';
      const gap = v === 'edge' || v === 'ground' ? -(0.004 + r() * 0.008) : 0.012 + r() * 0.03;
      return { v, gap, hc: 0.12 + r() * 0.35, truth: v === 'edge' ? 'out' : 'notout', dur: 1.6, fps: 60, seed: Math.floor(r() * 1e6) };
    },
    title: () => 'Appeal: caught behind',
    prompt: () => 'Big appeal as the keeper takes it. Did the ball touch the bat, and was the catch clean? Watch the overhead view, the keeper\'s gloves and the Ultra-edge trace.',
    opts: () => [{ id: 'out', label: 'OUT · caught', cls: 'out' }, { id: 'notout', label: 'NOT OUT', cls: 'notout' }],
    explain(d) {
      if (d.v === 'edge') return 'Out. Ultra-edge spikes in the same frame the ball passes the edge, the ball changes direction slightly, and the keeper catches it cleanly off the ground.';
      if (d.v === 'batpad') return 'Not out. The ball passed ' + cm(d.gap) + ' from the edge. The spike comes later, when the bat brushes the pad, and its broad, low shape is the sound of bat on pad, not bat on ball.';
      if (d.v === 'gap') return 'Not out. There\'s daylight between bat and ball (' + cm(d.gap) + ') and no spike as it passes.';
      return 'Not out. It was edged, but the ball touched the turf just before it reached the gloves, so it isn\'t a fair catch (Law 33.2). The second spike is the ball hitting the ground.';
    },
    events(d) {
      const tb = 0.42 * d.dur, tk = 0.86 * d.dur;
      const ev = [];
      if (d.v === 'edge' || d.v === 'ground') ev.push({ t: tb, a: 1, k: 'sharp' });
      if (d.v === 'batpad') ev.push({ t: tb + 0.13 * d.dur, a: 0.75, k: 'broad' });
      if (d.v === 'ground') ev.push({ t: tk - 0.05 * d.dur, a: 0.55, k: 'broad' });
      ev.push({ t: tk, a: 0.4, k: 'broad' });
      return { tb, tk, ev };
    },
    draw(g, w, h, d, t, reveal) {
      const { tb, tk, ev } = this.events(d);
      g.fillStyle = '#081320'; g.fillRect(0, 0, w, h);
      const sh = Math.round(h * 0.26), ph = h - sh - 6, lw = Math.round(w * 0.58);
      // --- overhead pane ---
      g.save(); g.beginPath(); g.rect(0, 0, lw - 3, ph); g.clip();
      g.fillStyle = K.pitch; g.fillRect(0, 0, lw, ph);
      const s = ph / 1.5, cx = lw * 0.5, cz = ph * 0.45;
      const X = x => cx + x * s, Z = z => cz + z * s;
      g.fillStyle = K.chalk; g.fillRect(0, Z(-0.02), lw, 0.05 * s);
      // pads (leg side = +x here) and bat
      const swing = d.v === 'batpad' ? ease((t - tb) / (0.13 * d.dur)) : 0;
      g.fillStyle = K.pad; g.strokeStyle = K.ink; g.lineWidth = 2;
      rrect(g, X(0.16), Z(0.1), 0.14 * s, 0.22 * s, 10); g.fill(); g.stroke();
      rrect(g, X(0.33), Z(0.32), 0.14 * s, 0.22 * s, 10); g.fill(); g.stroke();
      const edge = 0, bw = 0.108, bd = 0.055;
      const bx = edge + swing * 0.05, bz = -0.03 + swing * 0.11;
      g.save(); g.translate(X(bx), Z(bz)); g.rotate(-0.1 + swing * 0.5);
      g.fillStyle = K.bat; g.fillRect(0, -bd * s / 2, bw * s, bd * s); g.strokeStyle = K.batD; g.strokeRect(0, -bd * s / 2, bw * s, bd * s);
      g.restore();
      disc(g, X(0.2), Z(-0.05), 0.07 * s, '#f4f4f4', K.ink); disc(g, X(0.12), Z(-0.12), 0.07 * s, '#f4f4f4', K.ink);
      // ball path
      const r = 0.036, xp = edge - r - d.gap, vz = 1.3 / (tk - tb + 0.2);
      const zt = tt => -0.75 + (tt - tb + 0.58) * vz - 0.0;
      const dev = (d.v === 'edge' || d.v === 'ground') ? -0.12 : 0;
      const xt = tt => xp + (tt > tb ? (tt - tb) * vz * dev : 0);
      for (let k = 8; k >= 1; k--) { const tt = t - k * 0.02; if (tt < 0) continue; disc(g, X(xt(tt)), Z(zt(tt) - 0.2 + 0.2), r * s, 'rgba(195,36,44,' + (0.05 + 0.02 * (8 - k)) + ')'); }
      ballAt(g, X(xt(t)), Z(zt(t)), r * s, false);
      g.restore();
      label(g, 'SPIDERCAM · OVERHEAD', 10, 10);
      // --- gloves pane ---
      const gx0 = lw + 3, gw = w - gx0;
      g.save(); g.beginPath(); g.rect(gx0, 0, gw, ph); g.clip();
      const gy = ph * 0.84, s2 = ph / 1.3, GX = m => gx0 + gw * 0.62 + m * s2, GY = m => gy - m * s2;
      skyGrass(g, w, ph, gy); g.fillStyle = K.grassD; g.fillRect(gx0, gy, gw, ph - gy);
      const cT = tk - 0.05 * d.dur;
      const p = clamp((t - (tk - 0.4 * d.dur)) / (0.4 * d.dur), 0, 1);
      let bx2, by2;
      if (d.v === 'ground') {
        if (t < cT) { const k = clamp((t - (cT - 0.35 * d.dur)) / (0.35 * d.dur), 0, 1); bx2 = lerp(-1.4, -0.07, k); by2 = lerp(0.55, 0.036, k); }
        else { const k = clamp((t - cT) / (tk - cT), 0, 1); bx2 = lerp(-0.07, 0, k); by2 = 0.036 + Math.sin(k * Math.PI) * 0.03 + k * 0.02; }
      } else { bx2 = lerp(-1.4, 0, p); by2 = lerp(d.hc + 0.4, d.hc, p); }
      if (t > tk) { bx2 = 0; by2 = d.v === 'ground' ? 0.056 : d.hc; }
      if (d.v === 'ground' && t > cT && t < cT + 0.25) { const k = (t - cT) / 0.25; g.fillStyle = 'rgba(190,170,120,' + (0.6 - k * 0.6) + ')'; g.beginPath(); g.ellipse(GX(-0.07), gy - 4, 10 + k * 26, 5 + k * 6, 0, 0, 7); g.fill(); }
      const gyc = d.v === 'ground' ? 0.06 : d.hc;
      limb(g, GX(0.3), GY(gyc + 0.42), GX(0.08), GY(gyc + 0.1), 0.03 * s2, K.whites);
      ballAt(g, GX(bx2), GY(by2), Math.max(4, 0.036 * s2 * 1.4), false);
      for (const dx of [0, 0.07]) { g.fillStyle = '#f3f3ee'; g.strokeStyle = K.ink; g.lineWidth = 2; rrect(g, GX(0.02 + dx) - 0.05 * s2, GY(gyc + 0.12), 0.11 * s2, 0.16 * s2, 8); g.fill(); g.stroke(); }
      g.restore();
      label(g, 'KEEPER CAM', gx0 + 8, 10);
      // --- Ultra-edge strip ---
      const y0 = ph + 6;
      g.fillStyle = '#05101d'; g.fillRect(0, y0, w, sh);
      const mid = y0 + sh / 2, rnd = HE.rng(d.seed);
      g.strokeStyle = '#173052'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
      const sig = tt => { let v = 0; for (const e of ev) { const dt = tt - e.t; const width = e.k === 'sharp' ? 0.008 : 0.03; if (Math.abs(dt) < width * 5 && dt > -width) v += e.a * Math.exp(-Math.max(0, dt) / width) * Math.sin(dt * (e.k === 'sharp' ? 900 : 260)); } return v; };
      g.strokeStyle = K.green; g.lineWidth = 1.2; g.beginPath();
      const endX = Math.floor(clamp(t / d.dur, 0, 1) * w);
      for (let x = 0; x <= endX; x++) { const tt = x / w * d.dur; const v = sig(tt) + (rnd() - 0.5) * 0.06; const y = mid - v * sh * 0.45; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      if (reveal || t >= tb) {
        const xb = tb / d.dur * w; g.strokeStyle = 'rgba(255,216,74,.7)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(xb, y0); g.lineTo(xb, y0 + sh); g.stroke(); g.setLineDash([]);
        g.fillStyle = K.yellow; g.font = '600 11px system-ui'; g.textAlign = 'left'; g.fillText('ball passes bat', xb + 4, y0 + 13);
      }
      g.fillStyle = K.muted; g.font = '600 11px system-ui'; g.textAlign = 'right'; g.fillText('ULTRA-EDGE · frame ' + (Math.floor(t * d.fps) + 1), w - 8, y0 + sh - 6);
      if (reveal) label(g, d.v === 'edge' ? 'Edge + clean catch' : d.v === 'ground' ? 'Edge, but the ball hit the ground first' : 'Gap ' + cm(d.gap) + ', no edge', 10, ph - 34, { color: d.truth === 'out' ? K.red : K.green });
    }
  };

  // ---------- 4. Run out / stumping ----------
  const runout = {
    cat: 'runout',
    gen(r) {
      const u = r(), fr = 0.02;
      const m = [-3, -2, -1, 1, 2, 3][Math.floor(r() * 6)];
      if (u < 0.55) return { v: 'run', m, truth: m < 0 ? 'out' : 'notout', dur: 1.1, fps: 50, tCross: 0.62, tOff: 0.62 + m * fr };
      if (u < 0.72) return { v: 'bounce', m: 0, truth: 'notout', dur: 1.1, fps: 50, tCross: 0.5, tOff: 0.64 };
      if (u < 0.86) return { v: 'stump', m, truth: m < 0 ? 'out' : 'notout', dur: 1.1, fps: 50, tCross: 0.62, tOff: 0.62 + m * fr };
      return { v: 'lift', m: 0, truth: 'out', dur: 1.1, fps: 50, tCross: 0.4, tOff: 0.66 };
    },
    title: d => d.v === 'run' || d.v === 'bounce' ? 'Run-out referral' : 'Stumping referral',
    prompt: d => d.v === 'run' || d.v === 'bounce' ? 'Direct hit as the batter dives for the crease. Step through frame by frame: was the bat grounded behind the popping crease when the wicket was broken?' : 'Keeper whips the bails off. Was the batter\'s back foot grounded behind the popping crease in time?',
    opts: () => [{ id: 'out', label: 'OUT', cls: 'out' }, { id: 'notout', label: 'NOT OUT', cls: 'notout' }],
    explain(d) {
      const f = Math.abs(d.m);
      if (d.v === 'run') return d.truth === 'out'
        ? 'Out. The wicket was broken ' + f + ' frame' + (f > 1 ? 's' : '') + ' (' + f * 20 + ' ms) before the bat was grounded beyond the back edge of the crease. On the line is out (Law 30.1).'
        : 'Not out. The bat was grounded behind the popping crease ' + f + ' frame' + (f > 1 ? 's' : '') + ' before the wicket was broken.';
      if (d.v === 'bounce') return 'Not out. The bat was grounded behind the crease, then bounced up as the bails came off. A batter who is running or diving and has grounded the bat beyond the crease is protected if it then loses contact (Law 30.1.2).';
      if (d.v === 'stump') return d.truth === 'out'
        ? 'Out, stumped. The back foot was still on the line, not behind it, when the bails came off (Law 39).'
        : 'Not out. The back foot was grounded behind the popping crease ' + f + ' frame' + (f > 1 ? 's' : '') + ' before the bails were removed.';
      return 'Out, stumped. The foot was behind the line but in the air when the bails came off. It has to be grounded, and the running-and-diving protection doesn\'t apply to a batter who isn\'t attempting a run (Law 39).';
    },
    draw(g, w, h, d, t, reveal) {
      const s = Math.min(w / 3.6, h / 2.5), gy = h * 0.82, xc = w * 0.5, X = m => xc + m * s, Y = m => gy - m * s;
      skyGrass(g, w, h, gy);
      g.fillStyle = K.pitch; g.fillRect(0, gy, w, h - gy);
      // crease band: back edge at x = 0, front edge at +0.05
      g.fillStyle = K.chalk; g.beginPath(); g.moveTo(X(0), gy); g.lineTo(X(0.05), gy); g.lineTo(X(0.05) + 14, h); g.lineTo(X(0) - 14, h); g.closePath(); g.fill();
      const xs = -1.22;
      const broken = t >= d.tOff, hitT = d.tOff - 0.02;
      // stump + bail
      const stumpCol = broken ? K.led : '#e8dcc0';
      g.fillStyle = stumpCol; g.fillRect(X(xs) - 0.018 * s, Y(0.711), 0.036 * s, 0.711 * s);
      if (broken) { g.fillStyle = 'rgba(255,59,47,.22)'; g.beginPath(); g.arc(X(xs), Y(0.65), 0.14 * s, 0, 7); g.fill(); }
      const bl = clamp((t - hitT) / 0.25, 0, 1);
      g.save(); g.translate(X(xs) + bl * 0.15 * s * (d.v === 'run' || d.v === 'bounce' ? 1 : -1), Y(0.725 + bl * 0.25 - bl * bl * 0.2)); g.rotate(bl * 2.2);
      g.fillStyle = broken ? K.led : '#e8dcc0'; g.fillRect(-0.055 * s, -0.008 * s, 0.11 * s, 0.016 * s); g.restore();
      const isRun = d.v === 'run' || d.v === 'bounce';
      if (isRun) {
        // ball: direct hit from the left
        if (t < hitT + 0.02) { const k = clamp((t - (hitT - 0.35)) / 0.35, 0, 1); ballAt(g, X(xs - 1.1 + k * 1.1), Y(1.1 - k * 0.65), Math.max(4, 0.036 * s * 1.3)); }
        else { const k = t - hitT; ballAt(g, X(xs - 0.1 - k * 1.2), Y(0.45 + k * 0.4 - k * k * 2), Math.max(4, 0.036 * s * 1.3)); }
        // batter diving from the right; the bat toe leads
        const v = 6;
        let tip = (d.tCross - t) * v; // metres beyond the back edge (positive = still short of it)
        let lift = 0;
        if (t > d.tCross) tip = -(1 - Math.exp(-(t - d.tCross) * 5)) * 0.45;
        if (d.v === 'bounce' && t > d.tCross + 0.06) lift = Math.max(0, Math.sin((t - d.tCross - 0.06) / 0.28 * Math.PI)) * 0.16;
        const hx = tip + 0.78, hy = lift + 0.42;
        limb(g, X(tip), Y(lift + 0.01), X(hx), Y(hy), 0.03 * s, K.bat);
        const J = { hF: [hx, hy], eF: [hx + 0.25, hy + 0.12], sh: [hx + 0.48, hy + 0.32], hip: [hx + 1.0, hy + 0.15], head: [hx + 0.35, hy + 0.48], kF: [hx + 1.35, hy - 0.05], aF: [hx + 1.75, Math.max(0.05, hy - 0.3)], kB: [hx + 1.4, hy + 0.2], aB: [hx + 1.85, hy + 0.15], eB: [hx + 0.3, hy + 0.05], hB: [hx + 0.05, hy + 0.02] };
        body(g, J, X, Y, s, { padF: K.pad, padB: '#e8e8e0', helmet: K.navy, face: -1, glove: '#f4f4f4' });
      } else {
        // keeper's gloves come in from the left with the ball
        const k = clamp((t - (hitT - 0.25)) / 0.25, 0, 1);
        const gxp = xs - 0.6 + k * 0.58;
        limb(g, X(gxp - 0.5), Y(0.9), X(gxp), Y(0.55), 0.05 * s, K.whites);
        g.fillStyle = '#f3f3ee'; g.strokeStyle = K.ink; g.lineWidth = 2; rrect(g, X(gxp) - 0.06 * s, Y(0.63), 0.13 * s, 0.17 * s, 8); g.fill(); g.stroke();
        ballAt(g, X(gxp + 0.05), Y(0.55), Math.max(4, 0.036 * s * 1.3));
        // batter's back foot sliding back towards the crease
        let toe, fy = 0;
        if (d.v === 'stump') { toe = t < d.tCross ? (d.tCross - t) * 1.6 : -(1 - Math.exp(-(t - d.tCross) * 6)) * 0.08; }
        else { toe = t < d.tCross ? (d.tCross - t) * 1.6 : -0.07; fy = t > d.tCross + 0.08 ? Math.min(0.06, (t - d.tCross - 0.08) * 0.6) : 0; }
        const heel = toe + 0.28;
        const J = { aB: [heel - 0.04, fy + 0.08], kB: [heel + 0.2, fy + 0.48], hip: [heel + 0.55, 0.88], kF: [heel + 0.85, 0.48], aF: [heel + 1.05, 0.08], sh: [heel + 0.85, 1.36], head: [heel + 0.86, 1.6], eF: [heel + 1.08, 1.1], hF: [heel + 1.2, 0.95], eB: [heel + 1.0, 1.15], hB: [heel + 1.16, 0.97] };
        body(g, J, X, Y, s, { padF: K.pad, padB: '#e8e8e0', helmet: K.navy, face: 1, glove: '#f4f4f4', shoes: false });
        // the back shoe, drawn as a sole so the toe line is clear
        g.fillStyle = K.boot; g.strokeStyle = K.ink; g.lineWidth = 2; rrect(g, X(toe), Y(fy + 0.1), 0.29 * s, 0.1 * s, 6); g.fill(); g.stroke();
        g.fillStyle = K.sole; g.fillRect(X(toe), Y(fy + 0.02), 0.29 * s, 0.02 * s);
        limb(g, X(heel + 1.18), Y(0.96), X(heel + 1.75), Y(0.2), 0.03 * s, K.bat);
      }
      hud(g, w, 'SIDE-ON · ' + (isRun ? 'RUN-OUT CAM' : 'STUMPING CAM'), Math.floor(t * d.fps) + 1, d.fps);
      if (broken) label(g, 'wicket broken', X(xs), Y(1.05), { align: 'center', color: K.led });
      if (reveal) {
        g.strokeStyle = K.yellow; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(X(0), 40); g.lineTo(X(0), h); g.stroke(); g.setLineDash([]);
        label(g, 'popping crease (back edge)', X(0) + 6, 44, { color: K.yellow });
        label(g, 'Bails off: frame ' + (Math.floor(d.tOff * d.fps) + 1) + ' · grounded behind: ' + (d.v === 'lift' ? 'no, foot in the air' : 'frame ' + (Math.floor(d.tCross * d.fps) + 1)), 10, h - 34, { color: d.truth === 'out' ? K.red : K.green });
      }
    }
  };

  // ---------- 5. Ball tampering ----------
  const TAMPER = {
    sweat: { legal: true, why: 'Legal. Wiping sweat off the brow and polishing the ball on the trousers is allowed, as long as no artificial substance is used (Law 41.3.2).' },
    polish: { legal: true, why: 'Legal. Polishing the ball on clothing is allowed, as long as no artificial substance is used and no time is wasted (Law 41.3.2).' },
    saliva: { legal: false, why: 'Unfair. Applying saliva to the ball is banned under ICC playing conditions (permanently since 2022). Five penalty runs to the batting side, and the umpires decide whether to change the ball.' },
    nail: { legal: false, why: 'Ball tampering. Lifting the seam or scratching the surface with a fingernail changes the condition of the ball (Law 41.3). Five penalty runs, the ball is replaced and the captain is told.' },
    ground: { legal: false, why: 'Ball tampering. Deliberately rubbing the ball on the ground to rough it up changes its condition (Law 41.3). Five penalty runs and the ball is replaced.' },
    substance: { legal: false, why: 'Ball tampering. Using an artificial substance or object (here, abrasive tape from the pocket) on the ball (Law 41.3). Five penalty runs, ball replaced, and the incident is reported.' }
  };
  const tamper = {
    cat: 'tamper',
    gen(r) { const keys = Object.keys(TAMPER), legalBias = r() < 0.4; const pool = keys.filter(k => TAMPER[k].legal === legalBias); const a = pool[Math.floor(r() * pool.length)]; return { v: a, truth: TAMPER[a].legal ? 'legal' : 'pen', dur: 3.2, fps: 25 }; },
    title: () => 'Watch the ball',
    prompt: () => 'Close-up camera on a fielder between deliveries. Fair maintenance of the ball, or unfair play?',
    opts: () => [{ id: 'legal', label: 'Legal · play on' }, { id: 'pen', label: '5 PENALTY RUNS', cls: 'out' }],
    explain: d => TAMPER[d.v].why,
    draw(g, w, h, d, t, reveal) {
      const m = Math.min(w, h);
      g.fillStyle = '#16301f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.015 + i * 0.004) + ')'; g.beginPath(); g.arc(w * (0.1 + i * 0.11), h * (0.2 + (i % 3) * 0.25), m * (0.12 + (i % 4) * 0.04), 0, 7); g.fill(); }
      const T = d.dur, a = d.v;
      const trouser = { x: w * 0.05, y: h * 0.62, w: w * 0.5, h: h * 0.38 };
      const face = { x: w * 0.78, y: h * 0.2, r: m * 0.2 };
      const groundY = h * 0.72;
      // scenery for each action
      if (a === 'ground') { g.fillStyle = K.pitch; g.fillRect(0, groundY, w, h - groundY); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(90,70,40,.3)'; g.fillRect((i * 131) % w, groundY + (i * 37) % (h - groundY), 4, 3); } }
      else {
        g.fillStyle = K.whites; rrect(g, trouser.x, trouser.y, trouser.w, trouser.h + 20, 20); g.fill();
        g.strokeStyle = '#c9ccd2'; g.lineWidth = 2; g.beginPath(); g.moveTo(trouser.x + trouser.w * 0.55, trouser.y + 10); g.lineTo(trouser.x + trouser.w * 0.6, h); g.stroke();
        if (a === 'substance') { g.strokeStyle = '#b8bcc4'; g.lineWidth = 3; g.beginPath(); g.moveTo(trouser.x + trouser.w * 0.62, trouser.y + 30); g.quadraticCurveTo(trouser.x + trouser.w * 0.8, trouser.y + 18, trouser.x + trouser.w * 0.95, trouser.y + 34); g.stroke(); }
        // red polish streak
        const streak = a === 'polish' ? ease(t / T) : (a === 'sweat' || a === 'saliva') ? ease((t - 0.62 * T) / (0.38 * T)) : 0;
        if (streak > 0) { g.strokeStyle = 'rgba(190,40,48,.55)'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(trouser.x + 40, trouser.y + 50); g.lineTo(trouser.x + 40 + streak * trouser.w * 0.4, trouser.y + 60 + streak * 30); g.stroke(); }
      }
      if (a === 'sweat' || a === 'saliva') {
        disc(g, face.x, face.y, face.r, K.skin, K.ink);
        g.fillStyle = K.navy; g.beginPath(); g.arc(face.x, face.y, face.r * 1.02, Math.PI * 1.05, Math.PI * 1.95); g.fill();
        g.fillRect(face.x - face.r * 1.3, face.y - face.r * 0.42, face.r * 1.2, face.r * 0.14);
        g.strokeStyle = K.skinD; g.lineWidth = 4; g.beginPath(); g.moveTo(face.x - face.r * 0.7, face.y - face.r * 0.12); g.lineTo(face.x - face.r * 0.2, face.y - face.r * 0.16); g.stroke();
        const mouthOpen = a === 'saliva' && t > 0.18 * T && t < 0.45 * T;
        g.fillStyle = '#6b2b2b'; g.beginPath(); g.ellipse(face.x - face.r * 0.5, face.y + face.r * 0.45, face.r * 0.22, mouthOpen ? face.r * 0.12 : face.r * 0.03, 0, 0, 7); g.fill();
        if (mouthOpen) { g.fillStyle = '#e07a86'; g.beginPath(); g.ellipse(face.x - face.r * 0.52, face.y + face.r * 0.5, face.r * 0.12, face.r * 0.05, 0, 0, 7); g.fill(); }
        if (a === 'sweat') for (let i = 0; i < 4; i++) { const k = ((t * 0.7 + i * 0.25) % 1); disc(g, face.x - face.r * (0.1 + i * 0.18), face.y - face.r * 0.3 + k * face.r * 0.4, 3.5, 'rgba(190,225,255,.9)'); }
      }
      // ball + hand path
      let bx = w * 0.42, by = h * 0.42, hx = bx, hy = by, rub = 0;
      const toward = (px, py, k) => { hx = lerp(bx, px, k); hy = lerp(by, py, k); };
      if (a === 'sweat' || a === 'saliva') {
        const tgt = a === 'sweat' ? [face.x - face.r * 0.4, face.y - face.r * 0.25] : [face.x - face.r * 0.5, face.y + face.r * 0.42];
        if (t < 0.18 * T) toward(tgt[0], tgt[1], ease(t / (0.18 * T)));
        else if (t < 0.45 * T) { hx = tgt[0] + Math.sin(t * 18) * 6; hy = tgt[1]; }
        else if (t < 0.62 * T) toward(tgt[0], tgt[1], 1 - ease((t - 0.45 * T) / (0.17 * T)));
        else { const k = ease((t - 0.62 * T) / (0.1 * T)); bx = lerp(w * 0.42, trouser.x + 60, k); by = lerp(h * 0.42, trouser.y + 60, k); hx = bx; hy = by; rub = 1; }
      } else if (a === 'polish') { bx = trouser.x + 60 + Math.sin(t * 9) * 40; by = trouser.y + 60; hx = bx; hy = by; rub = 1; }
      else if (a === 'ground') { const k = ease(t / (0.25 * T)); bx = w * 0.42; by = lerp(h * 0.42, groundY - m * 0.05, k); if (t > 0.25 * T) bx += Math.sin(t * 14) * 30; hx = bx; hy = by; }
      else if (a === 'substance') {
        const pk = [trouser.x + trouser.w * 0.78, trouser.y + 30];
        if (t < 0.25 * T) toward(pk[0], pk[1], ease(t / (0.25 * T)));
        else if (t < 0.4 * T) { hx = pk[0]; hy = pk[1] + Math.sin(t * 20) * 3; }
        else { toward(pk[0], pk[1], 1 - ease((t - 0.4 * T) / (0.15 * T))); }
      }
      const R = m * 0.1;
      // dust
      if (a === 'ground' && t > 0.25 * T) for (let i = 0; i < 6; i++) { const k = (t * 1.3 + i / 6) % 1; g.fillStyle = 'rgba(200,180,130,' + (0.5 - k * 0.5) + ')'; g.beginPath(); g.arc(bx + (i - 3) * 14 * (1 + k), groundY - k * 40, 6 + k * 14, 0, 7); g.fill(); }
      ballAt(g, bx, by, R, a === 'polish' || a === 'sweat');
      // damage marks
      const dmg = a === 'nail' ? ease((t - 0.3 * T) / (0.6 * T)) : a === 'ground' ? ease((t - 0.3 * T) / (0.6 * T)) : a === 'substance' ? ease((t - 0.6 * T) / (0.35 * T)) : 0;
      if (dmg > 0) {
        g.strokeStyle = 'rgba(250,230,200,' + (0.85 * dmg) + ')'; g.lineWidth = 1.6;
        for (let i = 0; i < 9 * dmg; i++) { const ang = i * 0.7 + 0.4; g.beginPath(); g.moveTo(bx + Math.cos(ang) * R * 0.3, by + Math.sin(ang) * R * 0.5); g.lineTo(bx + Math.cos(ang) * R * 0.75, by + Math.sin(ang) * R * 0.75 + 4); g.stroke(); }
        if (a === 'substance') { g.fillStyle = 'rgba(120,80,70,' + (0.5 * dmg) + ')'; g.beginPath(); g.arc(bx + R * 0.3, by + R * 0.1, R * 0.45, 0, 7); g.fill(); }
      }
      // hand (a stylised glove-less right hand)
      drawHand(g, hx, hy, R, a, t, T);
      if (a === 'substance' && t > 0.38 * T) { g.fillStyle = '#d9c27a'; g.strokeStyle = '#8a7438'; g.lineWidth = 1.5; const px = t > 0.55 * T ? bx + R * 0.2 + Math.sin(t * 16) * R * 0.3 : hx; const py = t > 0.55 * T ? by - R * 0.2 : hy - 10; g.save(); g.translate(px, py); g.rotate(0.4); g.fillRect(-R * 0.35, -R * 0.12, R * 0.7, R * 0.24); g.strokeRect(-R * 0.35, -R * 0.12, R * 0.7, R * 0.24); g.restore(); if (t > 0.55 * T) { /* hand follows ball */ } }
      hud(g, w, 'CLOSE-UP CAM', Math.floor(t * d.fps) + 1, d.fps);
      if (reveal) label(g, { sweat: 'Sweat + polish on trousers', polish: 'Polish on clothing', saliva: 'Saliva applied', nail: 'Fingernail on the seam', ground: 'Rubbed on the ground', substance: 'Abrasive tape from pocket' }[a], 10, h - 34, { color: TAMPER[a].legal ? K.green : K.red });
    }
  };
  function drawHand(g, x, y, R, a, t, T) {
    const nail = a === 'nail';
    g.save(); g.translate(x + R * 0.6, y + R * 0.75); g.rotate(-0.5);
    g.fillStyle = K.skin; g.strokeStyle = K.ink; g.lineWidth = 2;
    rrect(g, -R * 0.55, -R * 0.2, R * 1.2, R * 1.0, R * 0.35); g.fill(); g.stroke();
    for (let i = 0; i < 4; i++) { const fx = -R * 0.45 + i * R * 0.3; limb(g, fx, -R * 0.1, fx - R * 0.15, -R * (0.95 - i * 0.05), R * 0.11, K.skin); }
    const thumbOff = nail ? Math.sin(t * 22) * R * 0.18 : 0;
    limb(g, -R * 0.5, R * 0.3, -R * 1.1 + thumbOff, -R * 0.35, R * 0.13, K.skin);
    if (nail) { disc(g, -R * 1.1 + thumbOff, -R * 0.38, R * 0.08, '#f2d6c4', K.ink); }
    g.restore();
  }

  // ---------- 6. Fielding & handling ----------
  const fielding = {
    cat: 'fielding',
    gen(r) {
      const u = r();
      const v = u < 0.2 ? 'cap' : u < 0.38 ? 'helmet' : u < 0.52 ? 'hands' : u < 0.64 ? 'boot' : u < 0.84 ? 'handled' : 'batsave';
      const truth = { cap: 'pen', helmet: 'pen', hands: 'fair', boot: 'fair', handled: 'out', batsave: 'notout' }[v];
      return { v, truth, dur: 2.6, fps: 25, side: r() < 0.5 ? 1 : -1 };
    },
    title: d => d.v === 'handled' || d.v === 'batsave' ? 'Ball rolling at the stumps' : 'Watch the fielding',
    prompt: d => d.v === 'handled' || d.v === 'batsave' ? 'The batter blocks it and the ball rolls back towards the stumps. How did they stop it, and is that out?' : 'Overhead view as the ball is fielded. Fair fielding, or penalty runs?',
    opts: d => d.v === 'handled' || d.v === 'batsave' ? [{ id: 'out', label: 'OUT · obstructing', cls: 'out' }, { id: 'notout', label: 'NOT OUT', cls: 'notout' }] : [{ id: 'fair', label: 'Fair fielding' }, { id: 'pen', label: '5 PENALTY RUNS', cls: 'out' }],
    explain(d) {
      return {
        cap: 'Five penalty runs. The fielder took off their cap and used it to stop the ball. Fielding the ball with anything other than your person is illegal (Law 28.2).',
        helmet: 'Five penalty runs. The ball hit a fielder\'s helmet lying on the ground behind the keeper (Law 28.3). The ball is dead.',
        hands: 'Fair. A diving stop with the hands is fine.',
        boot: 'Fair. Stopping the ball with the foot is fielding with the body, which is allowed.',
        handled: 'Out, obstructing the field. After playing the ball, the batter wilfully knocked it away with a hand that wasn\'t holding the bat (Law 37.1). The old "handled the ball" dismissal now comes under this law.',
        batsave: 'Not out. The batter may hit the ball a second time with the bat, or with a hand holding the bat, purely to protect their wicket (Law 34.1).'
      }[d.v];
    },
    draw(g, w, h, d, t, reveal) {
      const batV = d.v === 'handled' || d.v === 'batsave';
      const s = batV ? Math.min(w / 4.2, h / 3.2) : Math.min(w / 5.5, h / 3.6), cx = batV ? w / 2 : w * 0.45, cy = batV ? h * 0.2 : h * 0.45, X = x => cx + x * s, Y = y => cy + y * s;
      g.fillStyle = K.grass; g.fillRect(0, 0, w, h);
      for (let i = -6; i < 7; i++) { g.fillStyle = i % 2 ? K.grass2 : K.grass; g.fillRect(0, Y(i), w, s); }
      const T = d.dur, a = d.v;
      const top = (x, y, ang, kit) => { // a player seen from above
        g.save(); g.translate(X(x), Y(y)); g.rotate(ang);
        g.fillStyle = kit.body || K.whites; g.strokeStyle = K.ink; g.lineWidth = 2;
        g.beginPath(); g.ellipse(0, 0, 0.28 * s, 0.14 * s, 0, 0, 7); g.fill(); g.stroke();
        disc(g, 0, 0, 0.11 * s, kit.head || K.navy, K.ink);
        g.restore();
      };
      if (a === 'handled' || a === 'batsave') {
        g.fillStyle = K.pitch; g.fillRect(X(-1.5), 0, 3 * s, h);
        g.fillStyle = K.chalk; g.fillRect(X(-2.5), Y(0.6), 5 * s, 0.05 * s);
        for (const sx of [-0.1143, 0, 0.1143]) disc(g, X(sx), Y(1.82), 0.02 * s, '#e8dcc0', K.ink);
        label(g, 'stumps', X(0), Y(1.82) + 10, { align: 'center' });
        const k = clamp((t - 0.2 * T) / (0.45 * T), 0, 1);
        let bx = 0.05, by = lerp(-0.2, 1.3, k);
        const saveT = 0.65 * T;
        if (t > saveT) { const q = clamp((t - saveT) / (0.3 * T), 0, 1); bx = 0.05 + q * 1.6 * d.side; by = 1.3 + q * 0.3; }
        top(0.35 * d.side, 0.9, Math.PI / 2, { head: K.navy });
        const reach = ease((t - 0.45 * T) / (0.2 * T));
        if (a === 'handled') {
          limb(g, X(0.45 * d.side), Y(0.9), X(lerp(0.45 * d.side, 0.1, reach)), Y(lerp(0.9, 1.3, reach)), 0.05 * s, K.whites);
          disc(g, X(lerp(0.45 * d.side, 0.1, reach)), Y(lerp(0.9, 1.3, reach)), 0.07 * s, '#f6f6f6', K.ink);
          limb(g, X(0.3 * d.side), Y(0.95), X(0.8 * d.side), Y(1.5), 0.04 * s, K.bat);
        } else {
          const bxp = lerp(0.6 * d.side, 0.1, reach), byp = lerp(1.0, 1.32, reach);
          limb(g, X(0.35 * d.side), Y(0.9), X(bxp), Y(byp), 0.045 * s, K.bat);
          disc(g, X(0.35 * d.side), Y(0.9), 0.07 * s, '#f6f6f6', K.ink);
        }
        ballAt(g, X(bx), Y(by), Math.max(4, 0.036 * s * 2));
        hud(g, w, 'OVERHEAD · BATTER\'S END', Math.floor(t * d.fps) + 1, d.fps);
        if (reveal) label(g, a === 'handled' ? 'Glove hand, off the bat' : 'Bat used to protect the wicket', 10, h - 34, { color: a === 'handled' ? K.red : K.green });
        return;
      }
      // fielding near the ball's path
      const k = clamp(t / (0.7 * T), 0, 1);
      let bx = lerp(-4, 0.2, k), by = lerp(-1.6, 0.2, k);
      if (a === 'helmet') {
        const hx0 = 0.4, hy0 = 0.3;
        g.fillStyle = K.navy; g.strokeStyle = K.ink; g.lineWidth = 2; g.beginPath(); g.ellipse(X(hx0), Y(hy0), 0.16 * s, 0.13 * s, 0.3, 0, 7); g.fill(); g.stroke();
        g.strokeStyle = '#9aa3ad'; g.lineWidth = 2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(X(hx0 + 0.1), Y(hy0 + i * 0.04)); g.lineTo(X(hx0 + 0.2), Y(hy0 + i * 0.04)); g.stroke(); }
        top(-2.6, 2.0, 0.4, { head: K.navy });
        if (t > 0.7 * T) { const q = (t - 0.7 * T); bx = 0.2 - q * 0.8; by = 0.2 + q * 2.5; }
        label(g, 'keeper standing up ▲', X(-0.5), Y(-2.4), { align: 'center' });
      } else {
        const fx = 0.5, fy = 0.4;
        if (t > 0.7 * T) { bx = 0.2; by = 0.2; }
        top(fx, fy, -2.4, { head: a === 'cap' && t > 0.35 * T ? '#2b1d14' : K.navy });
        if (a === 'cap') {
          const c = ease((t - 0.35 * T) / (0.3 * T));
          const cx2 = lerp(fx, 0.25, c), cy2 = lerp(fy, 0.25, c);
          limb(g, X(fx), Y(fy), X(cx2), Y(cy2), 0.05 * s, K.whites);
          if (t > 0.35 * T) { g.fillStyle = K.navy; g.strokeStyle = K.ink; g.lineWidth = 2; g.beginPath(); g.ellipse(X(cx2), Y(cy2), 0.15 * s, 0.12 * s, 0.6, 0, 7); g.fill(); g.stroke(); g.fillRect(X(cx2) - 0.02 * s, Y(cy2) + 0.06 * s, 0.14 * s, 0.06 * s); }
        } else if (a === 'hands') {
          const c = ease((t - 0.4 * T) / (0.3 * T));
          limb(g, X(fx), Y(fy), X(lerp(fx, 0.22, c)), Y(lerp(fy, 0.22, c)), 0.05 * s, K.whites);
          disc(g, X(lerp(fx, 0.22, c)), Y(lerp(fy, 0.22, c)), 0.06 * s, K.skin, K.ink);
        } else {
          const c = ease((t - 0.4 * T) / (0.3 * T));
          limb(g, X(fx), Y(fy), X(lerp(fx + 0.1, 0.24, c)), Y(lerp(fy + 0.2, 0.26, c)), 0.06 * s, K.whites);
          g.fillStyle = K.boot; g.strokeStyle = K.ink; g.lineWidth = 2; g.save(); g.translate(X(lerp(fx + 0.1, 0.24, c)), Y(lerp(fy + 0.2, 0.26, c))); g.rotate(-0.8); rrect(g, -0.07 * s, -0.04 * s, 0.17 * s, 0.08 * s, 4); g.fill(); g.stroke(); g.restore();
        }
      }
      ballAt(g, X(bx), Y(by), Math.max(4, 0.036 * s * 2));
      hud(g, w, 'OVERHEAD CAM', Math.floor(t * d.fps) + 1, d.fps);
      if (reveal) label(g, { cap: 'Stopped with the cap', helmet: 'Hit the helmet on the ground', hands: 'Stopped with the hands', boot: 'Stopped with the boot' }[a], 10, h - 34, { color: d.truth === 'pen' ? K.red : K.green });
    }
  };

  // ---------- 7. Boundary ----------
  const boundary = {
    cat: 'boundary',
    gen(r) {
      const u = r();
      const v = u < 0.25 ? 'clean' : u < 0.48 ? 'rope' : u < 0.66 ? 'relay' : u < 0.84 ? 'four' : 'six';
      const truth = { clean: 'out', rope: 'six', relay: 'out', four: 'four', six: 'six' }[v];
      return { v, truth, dur: 3.0, fps: 25, m: 0.08 + r() * 0.3 };
    },
    title: d => d.v === 'four' || d.v === 'six' ? 'Four or six?' : 'Catch on the boundary',
    prompt: d => d.v === 'four' || d.v === 'six' ? 'Big hit towards the rope. Did it clear the boundary on the full?' : 'Skied towards the rope and the fielder goes for it. Out, or six?',
    opts: d => d.v === 'four' || d.v === 'six' ? [{ id: 'four', label: 'FOUR' }, { id: 'six', label: 'SIX' }] : [{ id: 'out', label: 'OUT · caught', cls: 'out' }, { id: 'six', label: 'SIX' }],
    explain(d) {
      return {
        clean: 'Out. Caught cleanly with both feet inside the rope, and the fielder stayed inside.',
        rope: 'Six. The fielder\'s heel touched the boundary rope while they were holding the ball (Law 19.5).',
        relay: 'Out. The fielder tossed the ball up while still inside, stepped over the rope, came back and was grounded inside the boundary before catching it again.',
        four: 'Four. The ball landed ' + cm(d.m) + ' inside the rope before crossing it, so it didn\'t clear the boundary on the full.',
        six: 'Six. The ball landed ' + cm(d.m) + ' beyond the rope, so it cleared the boundary on the full.'
      }[d.v];
    },
    draw(g, w, h, d, t, reveal) {
      const s = w / 7, gy = h * 0.8, xr = w * 0.62, X = m => xr + m * s, Y = m => gy - m * s;
      skyGrass(g, w, h, gy);
      g.fillStyle = K.grass; g.fillRect(0, gy, w, h - gy);
      g.fillStyle = '#0f1d33'; g.fillRect(X(1.6), Y(0.9), w, 0.9 * s); g.fillStyle = K.blue; g.font = '800 ' + Math.round(0.16 * s) + 'px system-ui'; g.textAlign = 'left'; g.fillText('HAWK-EYE', X(1.7), Y(0.36));
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(X(0), gy, w, h - gy);
      g.fillStyle = '#e04b3f'; g.strokeStyle = K.ink; g.lineWidth = 1.5; rrect(g, X(-0.07), Y(0.14), 0.14 * s, 0.14 * s, 0.07 * s); g.fill(); g.stroke(); g.fillStyle = '#ffd84a'; g.fillRect(X(-0.07), Y(0.085), 0.14 * s, 0.025 * s);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '600 11px system-ui'; g.textAlign = 'center'; g.fillText('boundary rope', X(0), gy + 18); g.textAlign = 'left'; g.fillText('◀ inside the field', 10, h - 12);
      const T = d.dur, a = d.v;
      if (a === 'four' || a === 'six') {
        const land = a === 'four' ? -d.m : d.m, tl = 0.6 * T;
        let bx, by;
        if (t < tl) { const k = t / tl; bx = lerp(-4.5, land, k); by = 0.036 + Math.sin(k * Math.PI * 0.5 + Math.PI * 0.5) * 2.4 * (1 - k) + (1 - k) * 0.2; by = 0.036 + (1 - k) * (0.6 + 1.6 * k); }
        else { const k = t - tl; bx = land + k * 2.2; by = 0.036 + Math.abs(Math.sin(k * 5)) * 0.25 * Math.exp(-k * 2); }
        ballAt(g, X(bx), Y(by), Math.max(5, 0.036 * s * 2.2));
        if (t > tl && t < tl + 0.3) { const k = (t - tl) / 0.3; g.fillStyle = 'rgba(255,255,255,' + (0.4 - k * 0.4) + ')'; g.beginPath(); g.ellipse(X(land), gy, 8 + k * 20, 3 + k * 4, 0, 0, 7); g.fill(); }
        hud(g, w, 'BOUNDARY CAM', Math.floor(t * d.fps) + 1, d.fps);
        if (reveal) { g.strokeStyle = d.truth === 'six' ? K.green : K.yellow; g.lineWidth = 3; g.beginPath(); g.moveTo(X(land), gy - 20); g.lineTo(X(land), gy + 8); g.stroke(); label(g, 'landed ' + cm(d.m) + (a === 'four' ? ' inside' : ' beyond') + ' the rope', X(land), gy + 12, { align: 'center', color: K.yellow }); }
        return;
      }
      // catch variants: ball drops in an arc to the fielder
      const tc = 0.42 * T;
      let fx = -0.6, airborne = 0, holding = t >= tc, ballX, ballY;
      if (a === 'clean') fx = -0.6 + ease((t - tc) / (0.3 * T)) * 0.15;
      if (a === 'rope') fx = -0.55 + ease((t - tc) / (0.35 * T)) * 0.6;
      if (a === 'relay') {
        const t1 = tc + 0.12 * T, t2 = t1 + 0.18 * T, t3 = t2 + 0.15 * T;
        fx = t < t1 ? -0.4 + (t - tc > 0 ? (t - tc) * 0.8 : 0) : t < t2 ? lerp(-0.25, 0.6, ease((t - t1) / (t2 - t1))) : t < t3 ? lerp(0.6, -0.4, ease((t - t2) / (t3 - t2))) : -0.4;
        airborne = t > t2 && t < t3 ? Math.sin((t - t2) / (t3 - t2) * Math.PI) * 0.35 : 0;
        holding = t >= tc && t < t1 || t >= t3 + 0.04;
        if (t >= t1 && t < t3 + 0.04) { const k = (t - t1) / (t3 + 0.04 - t1); ballX = lerp(-0.2, -0.38, k); ballY = 2.0 + Math.sin(k * Math.PI) * 1.4 - k * 0.0; }
      }
      const hands = [fx - 0.1, 2.0 + airborne];
      if (!holding && ballX === undefined) { const k = clamp(t / tc, 0, 1); ballX = lerp(-5, hands[0], k); ballY = lerp(5.5, hands[1], k) + Math.sin(k * Math.PI) * 0.8; }
      if (holding) { ballX = hands[0]; ballY = hands[1]; }
      const lean = a === 'rope' ? ease((t - tc) / (0.35 * T)) * 0.25 : 0;
      const heelX = fx + 0.15 + lean * 0.4;
      const J = { aF: [fx - 0.12, 0.06 + airborne], kF: [fx - 0.08, 0.5 + airborne], aB: [heelX, 0.06 + airborne], kB: [fx + 0.1, 0.5 + airborne], hip: [fx + lean * 0.2, 0.95 + airborne], sh: [fx - 0.02 + lean * 0.3, 1.45 + airborne], head: [fx - 0.05 + lean * 0.3, 1.68 + airborne], eF: [fx - 0.2, 1.75 + airborne], hF: [hands[0], hands[1]], eB: [fx + 0.05, 1.75 + airborne], hB: [hands[0] + 0.05, hands[1] - 0.02] };
      body(g, J, X, Y, s, { face: -1 });
      ballAt(g, X(ballX), Y(ballY), Math.max(5, 0.036 * s * 2.2));
      hud(g, w, 'BOUNDARY CAM', Math.floor(t * d.fps) + 1, d.fps);
      if (reveal) label(g, { clean: 'Feet inside the rope throughout', rope: 'Heel on the rope while holding the ball', relay: 'Ball released inside, regathered inside' }[a], 10, h - 34, { color: d.truth === 'out' ? K.red : K.green });
    }
  };

  HE.SCENES = { noball, wide, catch: catchB, runout, tamper, fielding, boundary };
  HE.CATS = {
    lbw: 'LBW', noball: 'No-balls', wide: 'Wides', catch: 'Caught behind', runout: 'Run outs & stumpings',
    tamper: 'Ball tampering', fielding: 'Fielding & handling', boundary: 'Boundary calls'
  };
})(typeof window !== 'undefined' ? window : globalThis);
