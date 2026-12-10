/* Hawk-Eye Lab unit tests. Run with: node tests/run.js */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const ctx = { console, Math };
ctx.globalThis = ctx;
vm.createContext(ctx);
ctx.window = ctx;
for (const f of ['physics', 'drs', 'players', 'scenes', 'match']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), ctx);
const HE = ctx.HE, C = HE.C;

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (info !== undefined ? '  (' + info + ')' : '')); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const env0 = { Cs: 0, swingSign: 1, ballOld: false, e: 0.5, mu: 0.3, seamRad: 0, offSignV: -1 };

console.log('Flight');
{
  // no drag: compare with the projectile equations
  const Cd = C.Cd; C.Cd = 0;
  const f = HE.fly([0, 2, 0], [0, 3, 30], [0, 0, 0], env0, { maxZ: 15, every: 1 });
  const q = f.pts.find(p => p.t >= 0.3);
  const yTheory = 2 + 3 * q.t - 0.5 * C.g * q.t * q.t;
  check('no drag matches y = y0 + uy t - g t^2 / 2', near(q.p[1], yTheory, 1e-6), q.p[1] + ' vs ' + yTheory);
  check('no drag keeps horizontal speed', near(q.v[2], 30, 1e-9));
  C.Cd = Cd;
}
{
  const f = HE.fly([0, 2, 0], [0, 1, 38], [0, 0, 0], env0, { maxZ: 12, every: 1 });
  let ok = true, prev = Infinity;
  for (const p of f.pts) { if (p.bounce) break; const E = 0.5 * C.m * HE.vec.dot(p.v, p.v) + C.m * C.g * p.p[1]; if (E > prev + 1e-9) ok = false; prev = E; }
  check('drag only ever removes mechanical energy in flight', ok);
  const a0 = HE.accel([0, 0, 38], [0, 0, 0], env0);
  const expect = 0.5 * C.rho * C.Cd * C.A * 38 * 38 / C.m;
  check('drag deceleration is 1/2 rho Cd A v^2 / m', near(-a0[2], expect, 1e-9));
}
{
  // swing pushes the ball sideways; reverse swing flips it for an old ball above 35 m/s
  const e = Object.assign({}, env0, { Cs: 0.2, swingSign: 1 });
  check('swing force is along +x for swingSign +1', HE.accel([0, 0, 30], [0, 0, 0], e)[0] > 0);
  check('old ball at 30 m/s swings conventionally', HE.accel([0, 0, 30], [0, 0, 0], Object.assign({}, e, { ballOld: true }))[0] > 0);
  check('old ball at 40 m/s reverses', HE.accel([0, 0, 40], [0, 0, 0], Object.assign({}, e, { ballOld: true }))[0] < 0);
  // Magnus: top-spin dips, sidespin about the flight line gives no Magnus force
  const top = HE.accel([0, 0, 25], [200, 0, 0], env0), none = HE.accel([0, 0, 25], [0, 0, 0], env0);
  check('top-spin makes the ball dip (Magnus downwards)', top[1] < none[1]);
  const side = HE.accel([0, 0, 25], [0, 0, 200], env0);
  check('spin about the line of flight gives no Magnus force', near(side[0], none[0], 1e-12) && near(side[1], none[1], 1e-12));
}

console.log('Bounce');
{
  const b = HE.bounce([0, -6, 30], [0, 0, 0], Object.assign({}, env0, { mu: 0 }));
  check('frictionless bounce: vy\' = -e vy', near(b.v[1], 3, 1e-12) && near(b.v[2], 30, 1e-12));
  const g = HE.bounce([0, -6, 30], [0, 0, 0], Object.assign({}, env0, { mu: 5 }));
  const u = HE.vec.add(g.v, HE.vec.cross(g.w, [0, -C.r, 0]));
  check('very high grip: contact point stops slipping (rolling)', near(Math.hypot(u[0], u[2]), 0, 1e-9));
  check('rolling from no spin keeps 5/7 of the horizontal speed', near(g.v[2], 30 * 5 / 7, 1e-9));
  const m = HE.bounce([0, -6, 30], [0, 0, 0], Object.assign({}, env0, { mu: 0.3 }));
  check('friction impulse limited to mu Jn', near(m.Jt, 0.3 * m.Jn, 1e-12));
}

console.log('Spin and seam direction (right-hander: off side is -x)');
{
  const base = { speedKmh: 85, swingCs: 0, length: 3.5, line: 0, impactDist: 0.3, padLine: 0.9, spinRpm: 2000, friction: 0.4 };
  const off = HE.deliver(Object.assign({}, base, { spinType: 'off' })).stats;
  const leg = HE.deliver(Object.assign({}, base, { spinType: 'leg' })).stats;
  check('off-break turns to leg', off.deviationDeg < -1, off.deviationDeg);
  check('leg-break turns to off', leg.deviationDeg > 1, leg.deviationDeg);
  const seam = HE.deliver({ swingCs: 0, seamDeg: 2, line: 0, impactDist: 0.3, padLine: 0.9 }).stats;
  check('seam +2 degrees moves the ball 2 degrees to off', near(seam.deviationDeg, 2, 0.01), seam.deviationDeg);
  const out = HE.deliver({ swingCs: 0.15, swingDir: 1 }).stats;
  const inn = HE.deliver({ swingCs: 0.15, swingDir: -1 }).stats;
  check('away swing moves to off in the air', out.airMoveCm > 5, out.airMoveCm);
  check('in swing moves to leg in the air', inn.airMoveCm < -5, inn.airMoveCm);
}

console.log('Aiming');
{
  for (const [len, line] of [[0.8, 0.1], [4.5, 0], [8, -0.2], [-1, 0.05]]) {
    const D = HE.deliver({ length: len, line, swingCs: 0.12, impactDist: 0.2, padLine: 0.9 });
    const b = D.bouncesAll[0];
    const zb = C.zBat - len, xb = line * D.off;
    check('lands on the chosen spot (length ' + len + ' m)', b && near(b.p[2], zb, 0.002) && near(b.p[0], xb, 0.002), b && (b.p[0].toFixed(4) + ',' + b.p[2].toFixed(4)));
  }
}

console.log('Left-hander mirror');
{
  const R = HE.deliver({ handed: 'R', releaseX: -0.4, swingCs: 0.1, spinType: 'off', spinRpm: 1500 });
  const L = HE.deliver({ handed: 'L', releaseX: 0.4, swingCs: 0.1, spinType: 'off', spinRpm: 1500 });
  check('left-hander path is the mirror image', R.atStumps && L.atStumps && near(R.atStumps.p[0], -L.atStumps.p[0], 1e-6) && near(R.atStumps.p[1], L.atStumps.p[1], 1e-6));
  check('and the same verdict', R.verdict.out === L.verdict.out && R.verdict.uc === L.verdict.uc);
}

console.log('Zone geometry');
{
  const G = HE.geom;
  check('circle centred on the strip is fully inside', near(G.stripFrac(0, C.r, -C.stumpHalfW, C.stumpHalfW), 1, 1e-12));
  check('circle centred on the edge is half inside', near(G.stripFrac(C.stumpHalfW, C.r, -C.stumpHalfW, C.stumpHalfW), 0.5, 1e-12));
  check('circle clear of the strip is outside', G.stripFrac(C.stumpHalfW + C.r + 0.001, C.r, -C.stumpHalfW, C.stumpHalfW) === 0);
  const w = HE.evalWickets;
  check('ball at middle stump is hitting', w(0, 0.4).code === 'hitting');
  check('ball centre just outside off stump edge is umpire\'s call', w(C.stumpHalfW + 0.01, 0.4).code === 'uc');
  check('ball centre just inside the edge is hitting', w(C.stumpHalfW - 0.002, 0.4).code === 'hitting');
  check('ball clear of the stumps is missing', w(C.stumpHalfW + C.r + 0.002, 0.4).code === 'missing');
  check('ball just clipping the top of the bails is umpire\'s call', w(0, C.bailTop + 0.02).code === 'uc');
  check('ball centred on the top of the bails is hitting (zone goes to the top of the bails)', w(0, C.bailTop - 0.001).code === 'hitting');
}

console.log('LBW decisions');
{
  const P = HE.PRESETS.reduce((m, p) => (m[p.name] = p.p, m), {});
  const leg = HE.deliver(P['Leg-break from round the wicket']);
  check('pitched outside leg is not out', leg.pitching.code === 'leg' && !leg.verdict.out && !leg.verdict.uc);
  const os = HE.deliver(P['Outswinger, full on off stump']);
  check('umpire\'s call keeps a not out', os.verdict.uc && !os.verdict.out);
  const os2 = HE.deliver(Object.assign({}, P['Outswinger, full on off stump'], { onField: 'out' }));
  check('umpire\'s call keeps an out', os2.verdict.uc && os2.verdict.out);
  const ob = HE.deliver(P['Off-break turning in']);
  check('struck outside off, no shot, hitting: out', ob.impactEval.code === 'off' && ob.verdict.out);
  const ob2 = HE.deliver(Object.assign({}, P['Off-break turning in'], { shot: true }));
  check('struck outside off playing a shot: not out', !ob2.verdict.out && !ob2.verdict.uc);
  const sb = HE.deliver(P['Short ball, over the top']);
  check('short ball going over the stumps is missing', sb.wickets.code === 'missing' && !sb.verdict.out);
  const yk = HE.deliver(P['Inswinging yorker']);
  check('inswinging yorker on the toes is out', yk.struck && yk.verdict.out && !yk.verdict.uc);
}

console.log('Every preset and random deliveries');
{
  for (const p of HE.PRESETS) {
    const D = HE.deliver(p.p);
    check(p.name + ' runs and strikes the batter', D.struck && D.atStumps && isFinite(D.stats.release));
  }
  const r = HE.rng(42);
  let ok = 0;
  for (let i = 0; i < 25; i++) { const D = HE.randomDelivery(r); if (D.struck && D.verdict && D.mc) ok++; }
  check('25 random challenge balls all strike the batter', ok === 25, ok);
  const a = HE.deliver(HE.PRESETS[0].p), b = HE.deliver(HE.PRESETS[0].p);
  check('deliveries are deterministic', a.atStumps.p[0] === b.atStumps.p[0] && a.mc.hitting === b.mc.hitting);
}

console.log('Match Day scenes');
{
  const grad = { addColorStop() {} };
  const g = new Proxy({}, { get: (o, k) => k === 'measureText' ? () => ({ width: 40 }) : k === 'createLinearGradient' ? () => grad : (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const r = HE.rng(11);
  for (const [k, sc] of Object.entries(HE.SCENES)) {
    let truthOk = true, drawOk = true, kinds = new Set();
    for (let i = 0; i < 120; i++) {
      const d = sc.gen(r);
      kinds.add(d.truth);
      if (!sc.opts(d).some(o => o.id === d.truth) || !sc.explain(d)) truthOk = false;
      try { for (const f of [0, 0.5, 1]) sc.draw(g, 800, 450, d, d.dur * f, f === 1); } catch (e) { drawOk = false; }
    }
    check(k + ': correct answer is always one of the buttons', truthOk);
    check(k + ': draws at every stage without errors', drawOk);
    check(k + ': both kinds of answer come up', kinds.size >= 2, [...kinds].join(','));
  }
  // rule edge cases
  const nb = HE.SCENES.noball;
  check('heel on the line is a no-ball', nb.explain({ v: 'foot', hx: 0.02, truth: 'nb' }).startsWith('No-ball'));
  const ro = HE.SCENES.runout;
  check('bat bouncing up after grounding is not out', ro.explain({ v: 'bounce', m: 0, truth: 'notout' }).startsWith('Not out'));
  check('foot in the air when stumped is out', ro.explain({ v: 'lift', m: 0, truth: 'out' }).startsWith('Out'));
}
console.log('Match Day engine');
{
  const T = HE.Match._test;
  let allKinds = true, finishes = true, balls = true;
  for (let m = 0; m < 20; m++) {
    const st = T.newMatch(2 + (m % 4), 500 + m);
    if (new Set(st.plan.values()).size < 8) allKinds = false;
    let guard = 0;
    while (!st.done && guard++ < 400) {
      const kind = st.plan.get(st.balls);
      if (kind) { st.plan.delete(st.balls); T.applyTruth(st, T.makeIncident(st, kind)); } else T.routine(st);
    }
    if (!st.done) finishes = false;
    if (st.balls > st.legal || (st.wkts < 10 && st.balls !== st.legal)) balls = false;
  }
  check('every match schedules all eight decision types', allKinds);
  check('every innings finishes', finishes);
  check('innings length matches the overs chosen', balls);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
