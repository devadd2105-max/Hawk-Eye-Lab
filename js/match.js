/* Hawk-Eye Lab · Match Day.
   A short innings is simulated ball by ball. Every decision comes to you as the umpire;
   the scorecard follows the correct ruling, and you get a report at the end. */
(function (root) {
  'use strict';
  const HE = root.HE;
  const $ = id => document.getElementById(id);

  const BATTERS = ['R. Menon', 'J. Tan', 'A. Khan', 'S. Lim', 'D. Roy', 'K. Nair', 'M. Ong', 'T. Shah', 'P. Das', 'L. Goh', 'V. Rao'];
  const BOWLERS = ['H. Ali', 'C. Wong', 'N. Pillai', 'B. Teo', 'F. Iqbal'];
  const TEAMS = [['Marina Mariners', 'Kranji Kites'], ['Bukit Bears', 'Changi Comets'], ['Seletar Swifts', 'Punggol Pumas']];
  const KINDS = ['lbw', 'noball', 'wide', 'catch', 'runout', 'tamper', 'fielding', 'boundary'];

  const M = { st: null, clip: null };
  HE.Match = M;

  // ---------- match state ----------
  function newMatch(overs, seed) {
    const r = HE.rng(seed);
    const teams = TEAMS[Math.floor(r() * TEAMS.length)];
    const legal = overs * 6;
    // incident schedule: every kind at least once, then extra picks; spread over deliveries
    const n = Math.max(KINDS.length, Math.round(legal * 0.6));
    const kinds = KINDS.slice();
    while (kinds.length < n) kinds.push(r() < 0.3 ? 'lbw' : KINDS[Math.floor(r() * KINDS.length)]);
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    const slots = new Set();
    while (slots.size < n) slots.add(Math.floor(r() * legal));
    const sched = [...slots].sort((a, b) => a - b);
    const plan = new Map(sched.map((s, i) => [s, kinds[i]]));
    return {
      r, seed, overs, legal, teams, plan,
      runs: 0, wkts: 0, balls: 0, extras: 0, pen: 0, deliveries: 0,
      curOver: 0, striker: 0, non: 1, nextBat: 2, bowler: 0, overBalls: [],
      bat: BATTERS.map(n => ({ n, r: 0, b: 0, out: '' })),
      log: [], decisions: [], done: false, waiting: false, inc: null
    };
  }
  const ov = st => Math.floor(st.balls / 6) + '.' + (st.balls % 6);
  const bowlerName = st => BOWLERS[Math.floor(st.balls / 6) % 3];
  const batter = st => st.bat[st.striker];

  function addRuns(st, k, toBatter) {
    st.runs += k;
    if (toBatter) batter(st).r += k;
    if (k % 2 === 1) [st.striker, st.non] = [st.non, st.striker];
  }
  function wicket(st, how) {
    st.wkts++;
    batter(st).out = how;
    if (st.nextBat < st.bat.length) st.striker = st.nextBat++;
    if (st.wkts >= 10) st.done = true;
  }
  function tagBall(st, tag) {
    const o = Math.floor(st.balls / 6);
    if (o !== st.curOver) { st.curOver = o; st.overBalls = []; }
    st.overBalls.push(tag);
  }
  function legalBall(st, tag) {
    batter(st).b++;
    tagBall(st, tag);
    st.balls++;
    if (st.balls % 6 === 0) { [st.striker, st.non] = [st.non, st.striker]; }
    if (st.balls >= st.legal) st.done = true;
  }
  function say(st, html, cls) { st.log.push({ html, cls }); renderLog(); }

  // a routine delivery with no decision to make
  function routine(st) {
    const r = st.r(), who = bowlerName(st) + ' to ' + batter(st).n;
    const pre = '<b>' + ov(st) + '</b> ' + who + ', ';
    if (r < 0.34) { legalBall(st, '·'); say(st, pre + pick(st, ['defended back to the bowler.', 'left alone outside off.', 'beaten! Plays and misses.', 'blocked into the off side.']) + ' No run.'); }
    else if (r < 0.64) { addRuns(st, 1, true); legalBall(st, '1'); say(st, pre + pick(st, ['nudged to square leg for one.', 'worked off the pads, a single.', 'dabbed to point, quick single.']) ); }
    else if (r < 0.75) { addRuns(st, 2, true); legalBall(st, '2'); say(st, pre + 'driven into the gap, they come back for two.'); }
    else if (r < 0.88) { addRuns(st, 4, true); legalBall(st, '4'); say(st, pre + pick(st, ['cracking cover drive, FOUR.', 'pulled hard, races away for FOUR.', 'edged past slip for FOUR.']), 'four'); }
    else if (r < 0.94) { addRuns(st, 6, true); legalBall(st, '6'); say(st, pre + 'launched into the stands, SIX!', 'six'); }
    else if (r < 0.97) { const n = batter(st).n; wicket(st, 'b ' + bowlerName(st)); legalBall(st, 'W'); say(st, pre + 'BOWLED! Middle stump cartwheeling. ' + n + ' has to go.', 'wkt'); }
    else { const n = batter(st).n; wicket(st, 'c deep b ' + bowlerName(st)); legalBall(st, 'W'); say(st, pre + 'skied to long-on, taken easily. ' + n + ' is out.', 'wkt'); }
  }
  function pick(st, a) { return a[Math.floor(st.r() * a.length)]; }

  // ---------- incidents ----------
  function makeIncident(st, kind) {
    if (kind === 'lbw') {
      const d = HE.randomDelivery(st.r);
      return { kind, d, truth: d.verdict.out ? 'out' : 'notout', title: 'LBW appeal', prompt: 'Huge appeal for LBW! You\'re the umpire at the bowler\'s end. Watch and listen, then give your decision. DRS will check it.' };
    }
    const sc = HE.SCENES[kind];
    const data = sc.gen(st.r);
    return { kind, sc, data, truth: data.truth, title: sc.title(data), prompt: sc.prompt(data), opts: sc.opts(data) };
  }
  function applyTruth(st, inc) {
    const n = batter(st).n, b = bowlerName(st);
    const t = inc.truth;
    switch (inc.kind) {
      case 'lbw': if (t === 'out') { wicket(st, 'lbw b ' + b); legalBall(st, 'W'); return n + ' is out LBW.'; } legalBall(st, '·'); return 'Not out: no run.';
      case 'noball': if (t === 'nb') { st.runs++; st.extras++; tagBall(st, 'nb'); return 'No-ball: one extra, and the ball is bowled again.'; } addRuns(st, 1, true); legalBall(st, '1'); return 'Fair delivery: they take a single.';
      case 'wide': if (t === 'wide') { st.runs++; st.extras++; tagBall(st, 'wd'); return 'Wide: one extra, and the ball is bowled again.'; } legalBall(st, '·'); return 'Fair ball, no run.';
      case 'catch': if (t === 'out') { wicket(st, 'c †keeper b ' + b); legalBall(st, 'W'); return n + ' is caught behind.'; } legalBall(st, '·'); return 'Not out: no run.';
      case 'runout': if (t === 'out') { wicket(st, inc.data.v === 'run' || inc.data.v === 'bounce' ? 'run out' : 'st †keeper b ' + b); legalBall(st, 'W'); return n + ' has to go.'; } addRuns(st, 1, true); legalBall(st, '1'); return 'Safe: the run counts.';
      case 'tamper': if (t === 'pen') { st.runs += 5; st.pen += 5; } routine(st); return t === 'pen' ? 'Five penalty runs to the batting side.' : 'Play on.';
      case 'fielding':
        if (t === 'pen') { st.runs += 5; st.pen += 5; addRuns(st, 1, true); legalBall(st, '1+5'); return 'Five penalty runs, plus the single they ran.'; }
        if (t === 'out') { wicket(st, 'obstructing the field'); legalBall(st, 'W'); return n + ' is out, obstructing the field.'; }
        if (inc.data.v === 'batsave') { legalBall(st, '·'); return 'Not out: no run.'; }
        addRuns(st, 1, true); legalBall(st, '1'); return 'Good fielding: they get one.';
      case 'boundary':
        if (t === 'out') { wicket(st, 'c deep b ' + b); legalBall(st, 'W'); return n + ' is caught on the boundary.'; }
        if (t === 'six') { addRuns(st, 6, true); legalBall(st, '6'); return 'Six runs.'; }
        addRuns(st, 4, true); legalBall(st, '4'); return 'Four runs.';
    }
    return '';
  }
  const LABEL = { out: 'OUT', notout: 'NOT OUT', nb: 'NO-BALL', legal: 'FAIR', fair: 'FAIR', wide: 'WIDE', pen: '5 PENALTY RUNS', six: 'SIX', four: 'FOUR' };

  // ---------- flow ----------
  let timer = null;
  function step() {
    const st = M.st;
    clearTimeout(timer);
    if (!st || st.waiting) return;
    if (st.done) return finish();
    const slot = st.balls;
    const kind = st.plan.get(slot);
    if (kind) { st.plan.delete(slot); present(makeIncident(st, kind)); return; }
    routine(st); renderScore();
    timer = setTimeout(step, $('mFast').checked ? 180 : 900);
  }
  function present(inc) {
    const st = M.st;
    st.waiting = true; st.inc = inc; inc.t0 = performance.now();
    say(st, '<b>' + ov(st) + '</b> ' + bowlerName(st) + ' to ' + batter(st).n + '… <span class="tag">' + inc.title + '</span>', 'inc');
    $('mTitle').textContent = inc.title;
    $('mPrompt').textContent = inc.prompt;
    $('mResult').innerHTML = ''; $('mNext').hidden = true;
    $('tuText').textContent = 'Waiting for your decision.';
    const btns = $('mBtns'); btns.innerHTML = '';
    const opts = inc.kind === 'lbw' ? [{ id: 'out', label: 'OUT', cls: 'out' }, { id: 'notout', label: 'NOT OUT', cls: 'notout' }] : inc.opts;
    for (const o of opts) {
      const b = document.createElement('button');
      b.className = 'call ' + (o.cls || 'neutral'); b.textContent = o.label; b.dataset.id = o.id;
      b.disabled = true;
      b.addEventListener('click', () => decide(o.id));
      btns.appendChild(b);
    }
    document.body.classList.toggle('m-lbw', inc.kind === 'lbw');
    document.body.classList.toggle('m-inc', inc.kind !== 'lbw');
    $('incident').hidden = inc.kind === 'lbw';
    $('mClip').hidden = inc.kind === 'lbw';
    if (inc.kind === 'lbw') {
      HEL.matchLBW(inc.d, {
        enable: on => btns.querySelectorAll('button').forEach(b => { b.disabled = !on || !!inc.call; }),
        say: h => { $('mResult').innerHTML = h; },
        done: (ok, msg) => reveal(ok, msg)
      });
    } else {
      HEL.matchIdle();
      startClip(inc);
    }
  }
  function decide(id) {
    const st = M.st, inc = st && st.inc;
    if (!inc || inc.call) return;
    inc.call = id; inc.ms = performance.now() - inc.t0;
    $('mBtns').querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('picked', b.dataset.id === id); });
    if (inc.kind === 'lbw') { HEL.answer(id); return; }
    const ok = id === inc.truth;
    reveal(ok, 'You said <b>' + LABEL[id] + '</b>. Third umpire: <b>' + LABEL[inc.truth] + '</b>. ' + inc.sc.explain(inc.data));
    M.clip.reveal = true; M.clip.t = Math.min(M.clip.t, M.clip.dur); drawClip();
  }
  function reveal(ok, msg) {
    const st = M.st, inc = st.inc;
    const rec = { kind: inc.kind, ok, call: inc.call, truth: inc.truth, ms: inc.ms || 0, over: ov(st), title: inc.title, why: msg.replace(/<[^>]+>/g, '') };
    st.decisions.push(rec);
    const outcome = applyTruth(st, inc);
    $('mResult').innerHTML = (ok ? '✅ ' : '❌ ') + msg;
    $('tuText').innerHTML = (ok ? '<b class="ok">Correct call.</b> ' : '<b class="bad">Wrong call.</b> ') + (inc.kind === 'lbw' ? 'See the DRS panel.' : inc.sc.explain(inc.data));
    say(st, (ok ? '✅ ' : '❌ ') + 'Umpire: ' + LABEL[inc.call] + ' · correct: ' + LABEL[inc.truth] + '. ' + outcome, ok ? 'ok' : 'bad');
    renderScore();
    $('mNext').hidden = false;
    $('mNext').textContent = st.done ? 'See your umpiring report ▸' : 'Next ball ▸';
    $('mNext').focus({ preventScroll: true });
  }
  function next() {
    const st = M.st; if (!st) return;
    st.waiting = false; st.inc = null;
    stopClip();
    document.body.classList.remove('m-lbw', 'm-inc');
    $('incident').hidden = true; $('mClip').hidden = true;
    $('mTitle').textContent = 'Play';
    $('mPrompt').textContent = 'Watching the next deliveries…';
    $('mBtns').innerHTML = ''; $('mResult').innerHTML = ''; $('mNext').hidden = true;
    $('tuText').textContent = 'No decision pending.';
    HEL.matchIdle(HE.randomDelivery(st.r));
    step();
  }

  // ---------- incident clip player ----------
  function startClip(inc) {
    stopClip();
    const sp = parseFloat($('mSpeed').value) || 0.5;
    M.clip = { inc, t: 0, dur: inc.data.dur, playing: true, speed: sp, reveal: false, seen: false, last: performance.now() };
    $('mSpeed').onchange = () => { if (M.clip) M.clip.speed = parseFloat($('mSpeed').value); };
    tick();
  }
  function stopClip() { if (M.clip) { M.clip.playing = false; cancelAnimationFrame(M.clip.raf); } M.clip = null; }
  function tick() {
    const c = M.clip; if (!c) return;
    const now = performance.now(), dt = Math.min(0.05, (now - c.last) / 1000); c.last = now;
    if (c.playing) {
      c.t += dt * c.speed;
      if (c.t >= c.dur) { c.t = c.dur; c.playing = false; if (!c.seen) { c.seen = true; enableCalls(); } }
    }
    drawClip();
    c.raf = requestAnimationFrame(tick);
  }
  function enableCalls() { const inc = M.st && M.st.inc; if (inc && !inc.call) $('mBtns').querySelectorAll('button').forEach(b => { b.disabled = false; }); }
  function drawClip() {
    const c = M.clip; if (!c) return;
    const cv = $('incident');
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const w = cv.clientWidth || 800, h = cv.clientHeight || 450;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    c.inc.sc.draw(g, w, h, c.inc.data, c.t, c.reveal);
    $('mScrub').value = Math.round(1000 * c.t / c.dur);
    $('mPlay').textContent = c.playing ? '❚❚' : '▶';
  }
  function frameStep(k) {
    const c = M.clip; if (!c) return;
    c.playing = false;
    c.t = Math.max(0, Math.min(c.dur, c.t + k / c.inc.data.fps));
    if (c.t >= c.dur && !c.seen) { c.seen = true; enableCalls(); }
  }

  // ---------- rendering ----------
  function renderScore() {
    const st = M.st; if (!st) return;
    $('mTeams').textContent = st.teams[0] + ' v ' + st.teams[1];
    $('mScore').textContent = st.runs + '/' + st.wkts;
    $('mOvers').textContent = ov(st) + ' / ' + st.overs + ' ov';
    const rr = st.balls ? (st.runs / (st.balls / 6)).toFixed(2) : '0.00';
    $('mRR').textContent = 'RR ' + rr + ' · extras ' + st.extras + (st.pen ? ' · penalty ' + st.pen : '');
    $('mBatters').innerHTML = [st.striker, st.non].map((i, k) => '<span>' + st.bat[i].n + (k === 0 ? '*' : '') + ' <b>' + st.bat[i].r + '</b> (' + st.bat[i].b + ')</span>').join('');
    $('mBowler').textContent = 'Bowling: ' + bowlerName(st);
    $('mOver').innerHTML = st.overBalls.map(b => '<i class="' + (b === 'W' ? 'w' : b === '4' || b === '6' ? 'b' : /nb|wd|\+/.test(b) ? 'x' : '') + '">' + b + '</i>').join('');
    const n = st.decisions.length, ok = st.decisions.filter(d => d.ok).length;
    $('mUmp').textContent = n ? ok + ' / ' + n + ' correct' : 'No decisions yet';
  }
  function renderLog() {
    const st = M.st; if (!st) return;
    const el = $('mLog');
    el.innerHTML = st.log.slice(-60).map(l => '<li class="' + (l.cls || '') + '">' + l.html + '</li>').join('');
    el.scrollTop = el.scrollHeight;
  }

  // ---------- report ----------
  function rating(p) {
    if (p >= 0.9) return ['Elite Panel', 'Top-level umpiring. You would be trusted with a World Cup final.'];
    if (p >= 0.75) return ['International Panel', 'Solid and reliable. A couple of tight calls got away.'];
    if (p >= 0.6) return ['First-class umpire', 'Good instincts. Work on the marginal calls.'];
    if (p >= 0.4) return ['Club umpire', 'Getting there. Read the explanations and go again.'];
    return ['Umpiring school', 'Plenty to learn. The How it works tab is a good place to start.'];
  }
  function finish() {
    const st = M.st; if (!st) return;
    clearTimeout(timer);
    st.finished = true;
    const D = st.decisions, n = D.length, ok = D.filter(d => d.ok).length, p = n ? ok / n : 0;
    const [title, blurb] = rating(p);
    const avg = n ? D.reduce((a, d) => a + d.ms, 0) / n / 1000 : 0;
    const rows = Object.keys(HE.CATS).map(k => {
      const ds = D.filter(d => d.kind === k); if (!ds.length) return '';
      const c = ds.filter(d => d.ok).length, pc = Math.round(100 * c / ds.length);
      return '<tr><td>' + HE.CATS[k] + '</td><td>' + c + ' / ' + ds.length + '</td><td><span class="bar"><i style="width:' + pc + '%;background:' + (pc >= 75 ? 'var(--green)' : pc >= 50 ? '#f2a531' : 'var(--red)') + '"></i></span> ' + pc + '%</td></tr>';
    }).join('');
    const wrong = D.filter(d => !d.ok).map(d => '<li><b>' + d.over + ' · ' + d.title + '</b>: you gave ' + LABEL[d.call] + ', correct was ' + LABEL[d.truth] + '. ' + d.why.replace(/^You (said|gave it) [^.]*\.\s*/, '') + '</li>').join('');
    let best = null;
    try { best = JSON.parse(localStorage.getItem('hel-match-best') || 'null'); if (!best || p > best.p) localStorage.setItem('hel-match-best', JSON.stringify({ p, n, date: new Date().toISOString().slice(0, 10) })); } catch (e) { /* storage off */ }
    $('report').innerHTML =
      '<div class="rep">' +
      '<p class="kicker">Umpiring report · ' + st.teams[0] + ' ' + st.runs + '/' + st.wkts + ' (' + ov(st) + ' ov)</p>' +
      '<h2>' + title + '</h2><p class="blurb">' + blurb + '</p>' +
      '<div class="big"><div><b>' + Math.round(100 * p) + '%</b><span>decisions correct</span></div><div><b>' + ok + ' / ' + n + '</b><span>calls</span></div><div><b>' + avg.toFixed(1) + ' s</b><span>average time to decide</span></div>' +
      (best ? '<div><b>' + Math.round(100 * best.p) + '%</b><span>previous best</span></div>' : '') + '</div>' +
      '<h3>By decision type</h3><table class="cats"><tbody>' + rows + '</tbody></table>' +
      (wrong ? '<h3>Calls to learn from</h3><ul class="wrong">' + wrong + '</ul>' : '<h3>No mistakes</h3><p>Every call was right.</p>') +
      '<div class="repbtns"><button class="primary" id="mAgain">Umpire another match</button></div></div>';
    $('report').hidden = false;
    $('mAgain').onclick = () => { $('report').hidden = true; showSetup(); };
    stopClip(); $('mClip').hidden = true; $('incident').hidden = true; $('mBtns').innerHTML = ''; $('mResult').innerHTML = '';
    document.body.classList.remove('m-lbw', 'm-inc');
    $('mTitle').textContent = 'Match over';
    $('mPrompt').textContent = 'Your umpiring report is on screen.';
    $('mNext').hidden = true;
    say(st, '<b>Innings over.</b> ' + st.teams[0] + ' finish on ' + st.runs + '/' + st.wkts + '. You got ' + ok + ' of ' + n + ' decisions right.', 'inc');
  }

  // ---------- setup / mode switching ----------
  function showSetup() {
    M.st = null; stopClip(); clearTimeout(timer);
    document.body.classList.remove('m-lbw', 'm-inc');
    $('mSetup').hidden = false; $('mLive').hidden = true;
    $('incident').hidden = true; $('mClip').hidden = true; $('report').hidden = true;
    $('mTitle').textContent = 'Match Day';
    $('mPrompt').textContent = 'Choose a match length on the left and start. Every decision in the innings comes to you.';
    $('mBtns').innerHTML = ''; $('mResult').innerHTML = ''; $('mNext').hidden = true;
    $('tuText').textContent = 'No decision pending.';
    HEL.matchIdle(HE.randomDelivery());
  }
  function start() {
    const overs = parseInt($('mOversSel').value, 10) || 2;
    M.st = newMatch(overs, (Date.now() ^ (Math.random() * 1e9)) >>> 0);
    $('mSetup').hidden = true; $('mLive').hidden = false; $('report').hidden = true;
    say(M.st, '<b>' + M.st.teams[0] + '</b> bat first against <b>' + M.st.teams[1] + '</b>. ' + overs + ' overs. You\'re the umpire: every decision is yours.', 'inc');
    renderScore();
    next();
  }
  M.enter = function () { if (!M.st) showSetup(); else if (M.st.inc && M.st.inc.call) next(); else if (M.st.inc) present(M.st.inc); else if (!M.st.finished) next(); };
  M.leave = function () { clearTimeout(timer); stopClip(); document.body.classList.remove('m-lbw', 'm-inc'); };
  M._test = { newMatch, makeIncident, applyTruth, routine };

  if (typeof document !== 'undefined' && $('mStart')) {
    $('mStart').addEventListener('click', start);
    $('mNext').addEventListener('click', () => { if (M.st && M.st.done) finish(); else next(); });
    $('mPlay').addEventListener('click', () => { const c = M.clip; if (!c) return; if (c.t >= c.dur) c.t = 0; c.playing = !c.playing; c.last = performance.now(); });
    $('mReplay').addEventListener('click', () => { const c = M.clip; if (!c) return; c.t = 0; c.playing = true; c.last = performance.now(); });
    $('mBack').addEventListener('click', () => frameStep(-1));
    $('mFwd').addEventListener('click', () => frameStep(1));
    $('mScrub').addEventListener('input', e => { const c = M.clip; if (!c) return; c.playing = false; c.t = c.dur * e.target.value / 1000; if (c.t >= c.dur && !c.seen) { c.seen = true; enableCalls(); } });
    $('mEnd').addEventListener('click', () => { if (M.st && !M.st.waiting) { M.st.done = true; finish(); } });
    document.addEventListener('keydown', e => {
      if (!document.body.classList.contains('m-inc') || e.target.matches('input, select, textarea')) return;
      if (e.key === ',') frameStep(-1); else if (e.key === '.') frameStep(1);
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
