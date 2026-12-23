/* Race simulation. No rendering in here: fixed-step physics in exact track coordinates (Frenet frame), so results are testable. */
(() => {
'use strict';
const TB = window.TB, tr = TB.track, { clamp, lerp, sstep } = TB, LEN = tr.LEN;
const MPH = 2.236936, VTOP = 200 / MPH, VBOOST = 236 / MPH, HALF_W = 1.0, HALF_L = 2.35;
const grip = v => 21 + .105 * v; // tyre + aero lateral limit, m/s^2
TB.MPH = MPH;
TB.gridSlot = i => ({ s: -9 - i * 7.5, d: (i % 2 ? 1 : -1) * 2.9 });

/* racing line + achievable speed, precomputed once per 4 m station */
const N = tr.N, DS = tr.DS, line = new Float32Array(N), vmax = new Float32Array(N);
{ const sm = (r, k) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) { let a = 0, w = 0; for (let j = -r; j <= r; j++) { const q = Math.exp(-((j / (r * .5)) ** 2)); a += k[(i + j + N) % N] * q; w += q; } o[i] = a / w; } return o; };
  const k1 = sm(16, tr.K), wide = sm(44, tr.K); for (let i = 0; i < N; i++) { const h = tr.hw(i * DS) - 3.0; line[i] = clamp((k1[i] * 1.6 - wide[i] * .95) * 520, -1, 1) * h; } const l2 = sm(14, line); line.set(l2);
  for (let i = 0; i < N; i++) { const k = Math.abs(k1[i]) * .90 + 1e-5; let v = 60; for (let q = 0; q < 6; q++) v = Math.sqrt(grip(v) / k); vmax[i] = Math.min(v, 130); }
  for (let p = 0; p < 2; p++) for (let i = N - 1; i >= 0; i--) { const n = vmax[(i + 1) % N]; vmax[i] = Math.min(vmax[i], Math.sqrt(n * n + 2 * 15 * DS)); } }
const at = (a, s) => { const f = tr.wrap(s) / DS, i = Math.floor(f) % N; return lerp(a[i], a[(i + 1) % N], f - Math.floor(f)); };
TB.lineAt = s => at(line, s); TB.vmaxAt = s => at(vmax, s);

const LEVELS = TB.LEVELS = [{ name: 'SUNDAY DRIVE', pace: .925, band: .020, corner: .86 }, { name: 'RUSH HOUR', pace: .946, band: .016, corner: .92 }, { name: 'LIGHTNING', pace: .976, band: .010, corner: .985 }];
const TRAITS = [ // pace offset, corner skill, aggression, preferred line bias
  [0, 0, .5, 0], [.014, .02, .9, .15], [.022, -.01, .8, -.2], [-.004, .06, .6, .3], [.004, -.03, .35, -.35], [-.010, .02, .4, .5], [.018, .03, .7, -.05], [-.018, .00, 1.0, .1]];

class Car {
  constructor(i, player) { this.i = i; this.player = player; this.reset(i, i); }
  reset(slot, trait) { const g = TB.gridSlot(slot); Object.assign(this, { prog: g.s, d: g.d, v: 0, psi: 0, phi: 0, steer: 0, thr: 0, brk: 0, boost: this.player ? .55 : .4, boosting: false, lockout: false, draft: 0, slip: 0, hit: 0, scrape: 0, bump: 0, crash: 0, done: 0, gear: 1, rpm: .2, dv: 0, tr: TRAITS[trait % 8], lane: 0, laneT: 0, think: 0, wantBoost: 0, airY: 0, susp: 0, suspV: 0, yv: 0, drift: 0, passT: {}, topMph: 0, clean: 0, grade: 0 }); }
  get s() { return tr.wrap(this.prog); }
}
const GEAR = [0, 17, 31, 46, 61, 76, 200];
const powertrain = (c, dt) => { const v = Math.abs(c.v); let g = 1; while (g < 6 && v > GEAR[g] + (c.gear > g ? -2.5 : 0)) g++; if (g !== c.gear) { c.shift = g > c.gear ? 1 : -1; c.gear = g; } const lo = g > 1 ? GEAR[g - 1] * .74 : 0, hi = g === 6 ? 96 : GEAR[g] * 1.02; const r = clamp(.22 + .78 * (v - lo) / (hi - lo), .18, 1.06); c.rpm = TB.damp(c.rpm, c.v < 3 && c.thr > .1 ? .75 : r, 14, dt); };

/* shared longitudinal model */
const longi = (c, dt, vt) => { const g = tr.g(c.s); c.grade = g; let a = 0; if (c.thr > 0) a += 13.2 * c.thr * (1 - Math.pow(Math.max(0, c.v) / vt, 1.9)); else a -= 1.6 + c.v * .035; if (c.v > vt && c.thr > 0) a -= (c.v - vt) * .35; if (c.boosting) a += 8.5 * Math.max(0, 1 - c.v / (VBOOST * 1.04)); if (c.brk > 0) a -= (c.v > .5 ? 25 : 6) * c.brk; a -= g * 9.81 * 1.75; if (c.v < .6 && c.thr < .05 && c.brk < .05) { a = 0; c.v *= .9; } c.v += a * dt; c.v = Math.max(c.brk > 0 && !c.thr ? -7 : 0, c.v); };

const R = TB.race = { cars: [], state: 'idle', t: 0, order: [], events: [], level: 1, results: [], Car,
  init() { this.cars = Array.from({ length: 8 }, (_, i) => new Car(i, i === 0)); },
  ev(type, o) { this.events.push(Object.assign({ type }, o)); if (this.events.length > 80) this.events.shift(); },
  start(level) { this.level = level; this.cars.forEach((c, i) => c.reset(i === 0 ? 7 : i - 1, i)); this.t = 0; this.state = 'grid'; this.results = []; this.events.length = 0; this.passes = 0; this.contacts = 0; this.lastPos = 8; this.sort(); },
  go() { this.state = 'race'; this.t = 0; },
  sort() { this.order = this.cars.slice().sort((a, b) => (a.done && b.done) ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.prog - a.prog); this.order.forEach((c, i) => c.pos = i + 1); },
  step(dt, inp) {
    if (this.state !== 'race' && this.state !== 'demo') { for (const c of this.cars) { c.thr = c.player && inp ? inp.thr : .0; powertrain(c, dt); if (c.thr > .1) c.rpm = TB.damp(c.rpm, .55 + .3 * Math.sin(performance.now() / 90), 8, dt); } return; }
    this.t += dt; const P = this.cars[0];
    for (const c of this.cars) { this.air(c, dt); if (c.player && !c.done && this.state === 'race') this.drive(c, dt, inp); else this.ai(c, dt); powertrain(c, dt); c.hit = Math.max(0, c.hit - dt * 2.5); c.bump = Math.max(0, c.bump - dt * 3);
      if (!c.done && c.prog >= LEN && this.state === 'race') { c.done = this.t - (c.prog - LEN) / Math.max(5, c.v); this.results.push(c); this.ev('finish', { c, pos: this.results.length }); }
      // suspension: vertical acceleration from the road profile, softened
      const y = tr.y(c.s), vy = (y - (c.py === undefined ? y : c.py)) / dt; c.py = y; const ay = clamp((vy - c.yv) / dt, -40, 40); c.yv = vy; c.suspV += (-c.susp * 160 - c.suspV * 17 - ay * .75) * dt; c.susp = clamp(c.susp + c.suspV * dt, -.09, .11); }
    this.contact(dt); this.sort(); if (this.state === 'race' && P.pos !== this.lastPos && !P.done) { if (P.pos < this.lastPos) { this.passes += this.lastPos - P.pos; if (this.t > 4) P.boost = Math.min(1, P.boost + .07); } this.ev('pos', { up: P.pos < this.lastPos, pos: P.pos }); this.lastPos = P.pos; }
  },
  /* slipstream and nitro reservoir */
  air(c, dt) { let q = 0; for (const o of this.cars) { if (o === c) continue; const ds = o.prog - c.prog; if (ds > 4 && ds < 46 && o.v > 35 && c.v > 35) { const dd = Math.abs(o.d - c.d); q = Math.max(q, (1 - sstep(1.3, 2.7, dd)) * (1 - sstep(24, 46, ds))); } } c.draft = TB.damp(c.draft, q, q > c.draft ? 5 : 3, dt);
    if (c.boosting) { c.boost -= dt * .30; if (c.boost <= 0) { c.boost = 0; c.boosting = false; c.lockout = true; if (c.player) this.ev('empty'); } } else c.boost = Math.min(1, c.boost + dt * (c.v > 20 ? .020 + c.draft * .115 + (c.drift > .5 ? .07 : 0) : 0)); if (c.lockout && c.boost > .16) c.lockout = false; },
  drive(c, dt, inp) {
    if (c.crash > 0) { c.crash -= dt; c.v = TB.damp(c.v, 0, 5, dt); const t = c.crashSide * (tr.hw(c.s) - 2.6); c.d = TB.damp(c.d, t, 3.4, dt); c.phi = c.psi = TB.damp(c.psi, 0, 5, dt); if (c.crash <= 0) c.v = 16; return; }
    const st = inp.steer, rate = Math.abs(st) > Math.abs(c.steer) && st * c.steer >= 0 ? 4.2 : 7.5; c.steer += clamp(st - c.steer, -rate * dt, rate * dt); c.thr = inp.thr; c.brk = inp.brk;
    if (inp.boost && !c.lockout && c.boost > (c.boosting ? 0 : .10) && c.v > 12) { if (!c.boosting) this.ev('boost', { c }); c.boosting = true; } else c.boosting = false;
    const vt = VTOP * (1 + .038 * c.draft) * (c.boosting ? VBOOST / VTOP : 1); longi(c, dt, vt);
    const v = Math.max(.1, Math.abs(c.v)), s = c.s, k = tr.k(s), g = grip(v) * (1 + Math.abs(tr.bank(s)) * 1.2) * (c.brk > .3 ? .90 : 1), ds = c.v * Math.cos(c.phi) / Math.max(.4, 1 - c.d * k);
    // steering demands yaw; tyres pull the velocity vector round after the nose. Trail-braking frees the rear a little
    const loose = c.brk > .3 && Math.abs(c.steer) > .5 && v > 26, ymax = Math.min(1.5, (g * (loose ? 1.32 : 1.07)) / v) * sstep(0, 9, v), assist = .30 * k * ds; let yaw = c.steer * ymax + assist; const slip = c.psi - c.phi;
    const alat = clamp(slip * (7.5 * v + 40), -g, g); c.psi += (yaw - k * ds) * dt; c.phi += (alat / v - k * ds) * dt; if (Math.abs(c.steer) < .05) { c.psi -= c.psi * .9 * dt; c.phi -= c.phi * .35 * dt; }
    if (Math.abs(slip) > .13) { const m = clamp(slip, -.42, .42); c.psi = c.phi + m; c.psi -= slip * 1.4 * dt; c.v -= Math.abs(slip) * 13 * dt; } c.drift = TB.damp(c.drift, Math.abs(slip) > .10 && v > 25 ? 1 : 0, 7, dt); c.slip = slip; c.psi = clamp(c.psi, -1.15, 1.15); c.phi = clamp(c.phi, -1.1, 1.1); c.v -= Math.abs(c.steer) * v * .012 * dt * 3;
    c.prog += ds * dt; c.d += c.v * Math.sin(c.phi) * dt; this.walls(c, dt, true);
    c.topMph = Math.max(c.topMph, c.v * MPH);
  },
  walls(c, dt, player) { const s = c.s; for (const sd of [-1, 1]) { const lim = (sd > 0 ? tr.limR(s) : -tr.limL(s)) - HALF_W, o = c.d * sd - lim; if (o <= 0) continue; const e = tr.blocked(tr.wrap(c.prog + HALF_L), sd) || tr.blocked(s, sd);
      if (player && e && c.d * sd > tr.hw(s) - .2 && c.v > 6) { c.hit = 1; this.contacts++; this.ev('barricade', { e, v: c.v, side: sd }); c.crash = .85; c.crashSide = sd; c.v = -c.v * .10; c.prog -= 1.5; c.boosting = false; return; }
      const vn = c.v * Math.sin(c.phi) * sd; c.d = sd * lim; if (vn > 0) { const k = clamp(vn / 22, 0, 1); if (vn > 2.2) { c.hit = Math.max(c.hit, Math.min(1, .25 + k)); this.ev('wall', { c, side: sd, k }); if (player) this.contacts++; } c.v *= 1 - .04 * (vn > 1.2) - .34 * k; c.phi = -sd * Math.min(.10, Math.abs(c.phi) * .22); c.psi = lerp(c.psi, c.phi, .55); } c.scrape = .12; c.v -= Math.min(c.v, 5.5 * dt); } c.scrape = Math.max(0, c.scrape - dt); },
  ai(c, dt) {
    const L = LEVELS[this.level], P = this.cars[0], T = c.tr, s = c.s, coast = !!c.done || c.player; const gap = c.player ? 0 : clamp((P.prog - c.prog) / 420, -1, 1); let pace = (L.pace + T[0]) * (1 + (this.state === 'race' && !P.done ? gap * L.band : 0)); if (coast) pace = .62; if (this.state === 'demo') pace = .93 + T[0] * 1.2;
    const cs = (L.corner + T[1]) * (coast ? .8 : 1), look = 6 + c.v * .32; let vt = Math.min(TB.vmaxAt(s + 4) * cs, TB.vmaxAt(s + look) * cs * 1.05);
    // situational awareness
    let block = null, bd = 60, left = true, right = true; for (const o of this.cars) { if (o === c) continue; const ds = o.prog - c.prog, dd = o.d - c.d; if (ds > 0 && ds < bd && Math.abs(dd) < 2.5) { bd = ds; block = o; } if (ds > -8 && ds < 9) { if (dd < 0 && dd > -4.6) left = false; if (dd > 0 && dd < 4.6) right = false; } }
    const w = tr.hw(s) - 1.7, ideal = clamp(TB.lineAt(s + c.v * .55) * (.85 + .1 * T[2]) + T[3] * 2.2, -w, w); c.think -= dt; if (c.think <= 0) { c.think = .22 + .1 * (c.i % 3); let tgt = ideal; const closing = block ? c.v - block.v : 0; if (block && (bd < 13 + closing * 1.6 || (bd < 26 && T[2] > .55 && closing > -1))) { const rl = block.d + 2.95, ll = block.d - 2.95, okR = right && rl < w, okL = left && ll > -w; const pref = Math.abs(rl - ideal) < Math.abs(ll - ideal); tgt = okR && (pref || !okL) ? rl : okL ? ll : c.d; c.passing = tgt !== c.d; } else c.passing = false; if (!left) tgt = Math.max(tgt, c.d); if (!right) tgt = Math.min(tgt, c.d); c.laneT = clamp(tgt, -w, w);
      const straight = TB.vmaxAt(s + 150) > 92 && TB.vmaxAt(s + 60) > 92; if (this.state === 'race' && !c.boosting && c.boost > .62 + .3 * (1 - T[2]) && straight && this.t > 6 && !coast && !(gap < -.6)) { c.boosting = true; c.bEnd = .1 + .25 * (1 - T[2]); } if (c.boosting && (c.boost < c.bEnd || !straight || block && bd < 9 && !c.passing)) c.boosting = false; if (coast) c.boosting = false; }
    if (block && bd < 9 && !c.passing) vt = Math.min(vt, block.v - .5 + (bd - 5.4) * .8); if (block && bd < 6.0) vt = Math.min(vt, block.v - 1.5);
    const cap = VTOP * pace * (1 + .038 * c.draft) * (c.boosting ? 1.13 : 1); c.brk = 0; c.thr = 1; if (c.v > vt + .6) { c.thr = 0; c.brk = clamp((c.v - vt) * .28, 0, .85); } longi(c, dt, cap);
    const e = c.laneT - c.d, dv = clamp(e * 1.05, -6.2, 6.2) * clamp(c.v / 30, .05, 1); c.dv += clamp(dv - c.dv, -11 * dt, 11 * dt); const k = tr.k(s); c.d += c.dv * dt; const lim = tr.hw(s) - HALF_W; if (Math.abs(c.d) > lim) { c.d = Math.sign(c.d) * lim; c.dv *= -.2; } c.phi = Math.atan2(c.dv, Math.max(8, c.v)); c.psi = TB.damp(c.psi, c.phi * 1.25 + clamp(k * c.v * .045, -.06, .06), 9, dt); c.steer = clamp(k * 90 + c.dv * .1, -1, 1); c.slip = 0; c.prog += c.v * Math.cos(c.phi) / Math.max(.4, 1 - c.d * k) * dt;
  },
  contact(dt) { const A = this.cars; for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) { const a = A[i], b = A[j], ds = b.prog - a.prog, dd = b.d - a.d, ox = 2 * HALF_L - Math.abs(ds), oy = 2 * HALF_W + .02 - Math.abs(dd); if (ox <= 0 || oy <= 0) continue; const pl = a.player || b.player, sg = dd >= 0 ? 1 : -1;
      if (oy < ox * .75) { a.d -= sg * oy * .52; b.d += sg * oy * .52; const va = a.player ? a.v * Math.sin(a.phi) : a.dv, vb = b.player ? b.v * Math.sin(b.phi) : b.dv, rel = (va - vb) * sg; if (rel > 0) { const imp = rel * .62; if (a.player) { a.phi -= sg * imp / Math.max(12, a.v); a.psi -= sg * imp * .4 / Math.max(12, a.v); } else a.dv -= sg * imp; if (b.player) { b.phi += sg * imp / Math.max(12, b.v); } else b.dv += sg * imp; const l = clamp(rel * .012, 0, .05); a.v *= 1 - l; b.v *= 1 - l; if (pl && rel > 1.2 && !a.bump) { this.ev('bump', { k: clamp(rel / 9, .15, 1), side: a.player ? sg : -sg }); this.contacts++; } a.bump = b.bump = .5; } }
      else { const f = ds > 0 ? b : a, r = ds > 0 ? a : b, rel = r.v - f.v; r.prog -= ox * .6; f.prog += ox * .4; if (rel > 0) { const m = (r.v + f.v) / 2; r.v = m - rel * .22; f.v = m + rel * .16; if (pl && rel > 2 && !a.bump) { this.ev('bump', { k: clamp(rel / 20, .2, 1), side: 0 }); this.contacts++; } a.bump = b.bump = .5; } } } },
  demo(s, spread = 1) { this.state = 'demo'; this.level = 1; this.t = 0; this.cars.forEach((c, i) => { c.reset(i, i); c.prog = s - i * 13 * spread; c.d = clamp((i % 2 ? 1 : -1) * 2.4, -4, 4); c.v = Math.min(80, TB.vmaxAt(c.prog)); c.laneT = c.d; c.py = undefined; c.boost = .5; }); this.sort(); }
};
/* headless race used for tuning and tests: `pilot(c, race)` returns the player's inputs */
TB.simulate = (level, pilot, maxT = 700) => { R.start(level); R.go(); const dt = 1 / 120, P = R.cars[0]; let t = 0; while (t < maxT && !P.done) { R.step(dt, pilot(P, R)); t += dt; } const r = { pos: P.pos, time: P.done, contacts: R.contacts, passes: R.passes, top: P.topMph, gaps: R.order.map(c => [c.i, +c.done.toFixed(1), Math.round(c.prog)]) }; return r; };
TB.pilot = (skill = 1, useBoost = true) => (c, race) => { const s = c.s, v = c.v, look = 10 + v * .42; let tgt = TB.lineAt(s + look * .8) * .9; const w = tr.hw(s) - 1.6; for (const o of race.cars) { if (o === c) continue; const ds = o.prog - c.prog; if (ds > 2 && ds < 30 && Math.abs(o.d - c.d) < 2.5 && v > o.v - 2) tgt = o.d + (o.d > 0 ? -3.1 : 3.1); } tgt = clamp(tgt, -w, w); const want = Math.atan2(tgt - c.d, look) , k = tr.k(s + v * .16), need = k * v * .70 + (want - c.phi) * 3.2, ym = Math.min(1.5, grip(v) * 1.07 / Math.max(5, v)); let lim = 1e9; for (const q of [0, 20, 45, 80, 120]) lim = Math.min(lim, Math.sqrt(TB.vmaxAt(s + q) ** 2 * skill * skill + 2 * 13 * q)); const over = v - lim; return { steer: clamp(need / ym, -1, 1), thr: over > .5 ? 0 : 1, brk: over > 1.5 ? clamp(over * .25, 0, 1) : 0, boost: useBoost && c.boost > (c.boosting ? .03 : .5) && TB.vmaxAt(s + 160) > 100 && TB.vmaxAt(s + 60) > 100 }; };
})();
