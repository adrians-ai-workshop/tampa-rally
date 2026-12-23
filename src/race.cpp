#include "race.h"
const Level LEVELS[3] = {{"SUNDAY DRIVE", .925f, .020f, .86f}, {"RUSH HOUR", .946f, .016f, .92f}, {"LIGHTNING", .976f, .010f, .985f}};
static const Trait TRAITS[8] = {{0, 0, .5f, 0}, {.014f, .02f, .9f, .15f}, {.022f, -.01f, .8f, -.2f}, {-.004f, .06f, .6f, .3f}, {.004f, -.03f, .35f, -.35f}, {-.010f, .02f, .4f, .5f}, {.018f, .03f, .7f, -.05f}, {-.018f, .00f, 1.0f, .1f}};
static float grip(float v) { return 21 + .105f * v; } // tyre + aero lateral limit, m/s^2

void Race::init(const Track& T) {
  tr = &T; int N = T.N; cars.resize(8); for (int i = 0; i < 8; i++) { cars[i].i = i; cars[i].player = i == 0; reset(cars[i], i, i); }
  auto sm = [&](int r, const vec<float>& k) { vec<float> o(N); for (int i = 0; i < N; i++) { float a = 0, w = 0; for (int j = -r; j <= r; j++) { float q = std::exp(-(j / (r * .5f)) * (j / (r * .5f))); a += k[(i + j + N) % N] * q; w += q; } o[i] = a / w; } return o; };
  auto k1 = sm(16, T.t->k), wide = sm(44, T.t->k); line.resize(N); vmax.resize(N);
  for (int i = 0; i < N; i++) line[i] = clampv((k1[i] * 1.6f - wide[i] * .95f) * 520, -1.f, 1.f) * (T.hw(i * T.DS) - 3); line = sm(14, line);
  for (int i = 0; i < N; i++) { float k = std::fabs(k1[i]) * .90f + 1e-5f, v = 60; for (int q = 0; q < 6; q++) v = std::sqrt(grip(v) / k); vmax[i] = std::min(v, 130.f); }
  for (int p = 0; p < 2; p++) for (int i = N - 1; i >= 0; i--) { float n = vmax[(i + 1) % N]; vmax[i] = std::min(vmax[i], std::sqrt(n * n + 2 * 15 * T.DS)); }
}
void Race::reset(Car& c, int slot, int trait) { int i = c.i; bool p = c.player; c = Car(); c.i = i; c.player = p; vec2 g = gridSlot(slot); c.prog = g.x; c.d = g.y; c.boost = p ? .55f : .4f; c.tr = TRAITS[trait % 8]; }
void Race::start(int lv, bool so) { level = lv; solo = so; for (int i = 0; i < 8; i++) { reset(cars[i], i == 0 ? (so ? 0 : 7) : i - 1, i); cars[i].active = !so || i == 0; if (!cars[i].active) cars[i].prog = -400 - i * 30; } t = 0; state = RS::Grid; results.clear(); events.clear(); passes = contacts = 0; lastPos = so ? 1 : 8; sort(); }
void Race::sort() { order.resize(8); for (int i = 0; i < 8; i++) order[i] = i; std::stable_sort(order.begin(), order.end(), [&](int a, int b) { const Car &A = cars[a], &B = cars[b]; if (A.done && B.done) return A.done < B.done; if (A.done || B.done) return A.done > 0; return A.prog > B.prog; }); for (int i = 0; i < 8; i++) cars[order[i]].pos = i + 1; }

static const float GEAR[7] = {0, 17, 31, 46, 61, 76, 200};
static void powertrain(Car& c, float dt) { float v = std::fabs(c.v); int g = 1; while (g < 6 && v > GEAR[g] + (c.gear > g ? -2.5f : 0)) g++; if (g != c.gear) { c.shift = g > c.gear ? 1 : -1; c.gear = g; } float lo = g > 1 ? GEAR[g - 1] * .74f : 0, hi = g == 6 ? 96 : GEAR[g] * 1.02f, r = clampv(.22f + .78f * (v - lo) / (hi - lo), .18f, 1.06f); c.rpm = damp(c.rpm, c.v < 3 && c.thr > .1f ? .75f : r, 14, dt); }
static void longi(const Track& tr, Car& c, float dt, float vt) {
  float g = tr.g(tr.wrap(c.prog)), a = 0; c.grade = g; if (c.thr > 0) a += 13.2f * c.thr * (1 - std::pow(std::max(0.f, c.v) / vt, 1.9f)); else a -= 1.6f + c.v * .035f; if (c.v > vt && c.thr > 0) a -= (c.v - vt) * .35f; if (c.boosting) a += 8.5f * std::max(0.f, 1 - c.v / (VBOOST * 1.04f)); if (c.brk > 0) a -= (c.v > .5f ? 25 : 6) * c.brk; a -= g * 9.81f * 1.75f;
  if (c.v < .6f && c.thr < .05f && c.brk < .05f) { a = 0; c.v *= .9f; } c.v = std::max(c.brk > 0 && !c.thr ? -7.f : 0.f, c.v + a * dt);
}
void Race::step(float dt, const Input& in) {
  clock += dt;
  if (state != RS::Race && state != RS::Demo) { for (auto& c : cars) { c.thr = c.player ? in.thr : 0; powertrain(c, dt); if (c.thr > .1f) c.rpm = damp(c.rpm, .55f + .3f * std::sin(clock * 11), 8, dt); } return; }
  t += dt; Car& P = cars[0];
  for (auto& c : cars) { if (!c.active) continue; air(c, dt); if (c.player && !c.done && state == RS::Race) drive(c, dt, in); else ai(c, dt); powertrain(c, dt); c.hit = std::max(0.f, c.hit - dt * 2.5f); c.bump = std::max(0.f, c.bump - dt * 3);
    if (!c.done && c.prog >= tr->LEN && state == RS::Race) { c.done = t - float(c.prog - tr->LEN) / std::max(5.f, c.v); results.push_back(c.i); RaceEvent e{RaceEvent::Finish}; e.car = c.i; e.pos = int(results.size()); events.push_back(e); }
    // suspension: vertical acceleration from the road profile, softened
    float y = tr->y(tr->wrap(c.prog)), vy = (y - (std::isnan(c.py) ? y : c.py)) / dt; c.py = y; float ay = clampv((vy - c.yv) / dt, -40.f, 40.f); c.yv = vy; c.suspV += (-c.susp * 160 - c.suspV * 17 - ay * .75f) * dt; c.susp = clampv(c.susp + c.suspV * dt, -.09f, .11f); }
  contact(dt); sort();
  if (state == RS::Race && P.pos != lastPos && !P.done) { if (P.pos < lastPos) { passes += lastPos - P.pos; if (t > 4) P.boost = std::min(1.f, P.boost + .07f); } RaceEvent e{RaceEvent::Pos}; e.up = P.pos < lastPos; e.pos = P.pos; events.push_back(e); lastPos = P.pos; }
  if (events.size() > 80) events.erase(events.begin(), events.end() - 80);
}
/* slipstream and nitro reservoir */
void Race::air(Car& c, float dt) {
  float q = 0; for (auto& o : cars) { if (o.i == c.i || !o.active) continue; float ds = float(o.prog - c.prog); if (ds > 4 && ds < 46 && o.v > 35 && c.v > 35) q = std::max(q, (1 - sstep(1.3f, 2.7f, std::fabs(o.d - c.d))) * (1 - sstep(24, 46, ds))); } c.draft = damp(c.draft, q, q > c.draft ? 5 : 3, dt);
  if (c.boosting) { c.boost -= dt * .30f; if (c.boost <= 0) { c.boost = 0; c.boosting = false; c.lockout = true; if (c.player) events.push_back({RaceEvent::Empty}); } } else c.boost = std::min(1.f, c.boost + dt * (c.v > 20 ? (solo ? .032f : .020f) + c.draft * .115f + (c.drift > .5f ? .07f : 0) : 0)); if (c.lockout && c.boost > .16f) c.lockout = false;
}
void Race::drive(Car& c, float dt, const Input& in) {
  if (c.crash > 0) { c.crash -= dt; c.v = damp(c.v, 0, 5, dt); c.d = damp(c.d, c.crashSide * (tr->hw(tr->wrap(c.prog)) - 2.6f), 3.4f, dt); c.phi = c.psi = damp(c.psi, 0, 5, dt); if (c.crash <= 0) c.v = 16; return; }
  float st = in.steer, rate = std::fabs(st) > std::fabs(c.steer) && st * c.steer >= 0 ? 4.2f : 7.5f; c.steer += clampv(st - c.steer, -rate * dt, rate * dt); c.thr = in.thr; c.brk = in.brk;
  if (in.boost && !c.lockout && c.boost > (c.boosting ? 0 : .10f) && c.v > 12) { if (!c.boosting) { RaceEvent e{RaceEvent::Boost}; events.push_back(e); } c.boosting = true; } else c.boosting = false;
  longi(*tr, c, dt, VTOP * (1 + .038f * c.draft) * (c.boosting ? VBOOST / VTOP : 1));
  float v = std::max(.1f, std::fabs(c.v)), s = tr->wrap(c.prog), k = tr->k(s), g = grip(v) * (1 + std::fabs(tr->bank(s)) * 1.2f) * (c.brk > .3f ? .90f : 1), ds = c.v * std::cos(c.phi) / std::max(.4f, 1 - c.d * k);
  // steering demands yaw; tyres pull the velocity vector round after the nose. Trail-braking frees the rear a little
  bool loose = c.brk > .3f && std::fabs(c.steer) > .5f && v > 26; float ymax = std::min(1.5f, g * (loose ? 1.32f : 1.07f) / v) * sstep(0, 9, v), yaw = c.steer * ymax + .30f * k * ds, slip = c.psi - c.phi, alat = clampv(slip * (7.5f * v + 40), -g, g);
  c.psi += (yaw - k * ds) * dt; c.phi += (alat / v - k * ds) * dt; if (std::fabs(c.steer) < .05f) { c.psi -= c.psi * .9f * dt; c.phi -= c.phi * .35f * dt; }
  if (std::fabs(slip) > .13f) { c.psi = c.phi + clampv(slip, -.42f, .42f); c.psi -= slip * 1.4f * dt; c.v -= std::fabs(slip) * 13 * dt; } c.drift = damp(c.drift, std::fabs(slip) > .10f && v > 25 ? 1 : 0, 7, dt); c.slip = slip; c.psi = clampv(c.psi, -1.15f, 1.15f); c.phi = clampv(c.phi, -1.1f, 1.1f); c.v -= std::fabs(c.steer) * v * .036f * dt;
  c.prog += ds * dt; c.d += c.v * std::sin(c.phi) * dt; walls(c, dt); c.topMph = std::max(c.topMph, c.v * MPH);
}
void Race::walls(Car& c, float dt) {
  float s = tr->wrap(c.prog); for (int sd : {-1, 1}) {
    float lim = (sd > 0 ? tr->limR(s) : -tr->limL(s)) - HALF_W; if (c.d * sd <= lim) continue; const Ramp* e = tr->blocked(tr->wrap(c.prog + HALF_L), sd); if (!e) e = tr->blocked(s, sd);
    if (e && c.d * sd > tr->hw(s) - .2f && c.v > 6) { c.hit = 1; contacts++; RaceEvent q{RaceEvent::Barricade}; q.ramp = e; q.v = c.v; q.side = sd; events.push_back(q); c.crash = .85f; c.crashSide = sd; c.v = -c.v * .10f; c.prog -= 1.5; c.boosting = false; return; }
    float vn = c.v * std::sin(c.phi) * sd; c.d = sd * lim; if (vn > 0) { float k = clampv(vn / 22, 0.f, 1.f); if (vn > 2.2f) { c.hit = std::max(c.hit, std::min(1.f, .25f + k)); RaceEvent q{RaceEvent::Wall}; q.car = c.i; q.side = sd; q.k = k; events.push_back(q); contacts++; } c.v *= 1 - .04f * (vn > 1.2f) - .34f * k; c.phi = -sd * std::min(.10f, std::fabs(c.phi) * .22f); c.psi = lerp(c.psi, c.phi, .55f); } c.scrape = .12f; c.v -= std::min(c.v, 5.5f * dt); }
  c.scrape = std::max(0.f, c.scrape - dt);
}
void Race::ai(Car& c, float dt) {
  const Level& L = LEVELS[level]; const Car& P = cars[0]; const Trait& T = c.tr; float s = tr->wrap(c.prog); bool coast = c.done || c.player; float gp = c.player ? 0 : clampv(float(P.prog - c.prog) / 420, -1.f, 1.f), pace = (L.pace + T.pace) * (1 + (state == RS::Race && !P.done ? gp * L.band : 0)); if (coast) pace = .62f; if (state == RS::Demo) pace = .93f + T.pace * 1.2f;
  float cs = (L.corner + T.corner) * (coast ? .8f : 1), look = 6 + c.v * .32f, vt = std::min(vmaxAt(s + 4) * cs, vmaxAt(s + look) * cs * 1.05f);
  // situational awareness
  const Car* block = nullptr; float bd = 60; bool left = true, right = true; for (auto& o : cars) { if (o.i == c.i || !o.active) continue; float ds = float(o.prog - c.prog), dd = o.d - c.d; if (ds > 0 && ds < bd && std::fabs(dd) < 2.5f) { bd = ds; block = &o; } if (ds > -8 && ds < 9) { if (dd < 0 && dd > -4.6f) left = false; if (dd > 0 && dd < 4.6f) right = false; } }
  float w = tr->hw(s) - 1.7f, ideal = clampv(lineAt(s + c.v * .55f) * (.85f + .1f * T.aggr) + T.bias * 2.2f, -w, w); c.think -= dt;
  if (c.think <= 0) { c.think = .22f + .1f * (c.i % 3); float tgt = ideal, closing = block ? c.v - block->v : 0;
    if (block && (bd < 13 + closing * 1.6f || (bd < 26 && T.aggr > .55f && closing > -1))) { float rl = block->d + 2.95f, ll = block->d - 2.95f; bool okR = right && rl < w, okL = left && ll > -w, pref = std::fabs(rl - ideal) < std::fabs(ll - ideal); tgt = okR && (pref || !okL) ? rl : okL ? ll : c.d; c.passing = tgt != c.d; } else c.passing = false; if (!left) tgt = std::max(tgt, c.d); if (!right) tgt = std::min(tgt, c.d); c.laneT = clampv(tgt, -w, w);
    bool straight = vmaxAt(s + 150) > 92 && vmaxAt(s + 60) > 92; if (state == RS::Race && !c.boosting && c.boost > .62f + .3f * (1 - T.aggr) && straight && t > 6 && !coast && !(gp < -.6f)) { c.boosting = true; c.bEnd = .1f + .25f * (1 - T.aggr); } if (c.boosting && (c.boost < c.bEnd || !straight || (block && bd < 9 && !c.passing))) c.boosting = false; if (coast) c.boosting = false; }
  if (block && bd < 9 && !c.passing) vt = std::min(vt, block->v - .5f + (bd - 5.4f) * .8f); if (block && bd < 6) vt = std::min(vt, block->v - 1.5f);
  float cap = VTOP * pace * (1 + .038f * c.draft) * (c.boosting ? 1.13f : 1); c.brk = 0; c.thr = 1; if (c.v > vt + .6f) { c.thr = 0; c.brk = clampv((c.v - vt) * .28f, 0.f, .85f); } longi(*tr, c, dt, cap);
  float dv = clampv((c.laneT - c.d) * 1.05f, -6.2f, 6.2f) * clampv(c.v / 30, .05f, 1.f); c.dv += clampv(dv - c.dv, -11 * dt, 11 * dt); float k = tr->k(s); c.d += c.dv * dt; float lim = tr->hw(s) - HALF_W; if (std::fabs(c.d) > lim) { c.d = sgn(c.d) * lim; c.dv *= -.2f; } c.phi = std::atan2(c.dv, std::max(8.f, c.v)); c.psi = damp(c.psi, c.phi * 1.25f + clampv(k * c.v * .045f, -.06f, .06f), 9, dt); c.steer = clampv(k * 90 + c.dv * .1f, -1.f, 1.f); c.slip = 0; c.prog += c.v * std::cos(c.phi) / std::max(.4f, 1 - c.d * k) * dt;
}
void Race::contact(float dt) {
  for (int i = 0; i < 8; i++) for (int j = i + 1; j < 8; j++) { Car &a = cars[i], &b = cars[j]; if (!a.active || !b.active) continue; float ds = float(b.prog - a.prog), dd = b.d - a.d, ox = 2 * HALF_L - std::fabs(ds), oy = 2 * HALF_W + .02f - std::fabs(dd); if (ox <= 0 || oy <= 0) continue; bool pl = a.player || b.player; float sg = dd >= 0 ? 1.f : -1.f;
    if (oy < ox * .75f) { a.d -= sg * oy * .52f; b.d += sg * oy * .52f; float va = a.player ? a.v * std::sin(a.phi) : a.dv, vb = b.player ? b.v * std::sin(b.phi) : b.dv, rl = (va - vb) * sg;
      if (rl > 0) { float imp = rl * .62f; if (a.player) { a.phi -= sg * imp / std::max(12.f, a.v); a.psi -= sg * imp * .4f / std::max(12.f, a.v); } else a.dv -= sg * imp; if (b.player) b.phi += sg * imp / std::max(12.f, b.v); else b.dv += sg * imp; float l = clampv(rl * .012f, 0.f, .05f); a.v *= 1 - l; b.v *= 1 - l; if (pl && rl > 1.2f && !a.bump) { RaceEvent e{RaceEvent::Bump}; e.k = clampv(rl / 9, .15f, 1.f); e.side = a.player ? sg : -sg; events.push_back(e); contacts++; } a.bump = b.bump = .5f; } }
    else { Car &f = ds > 0 ? b : a, &r = ds > 0 ? a : b; float rl = r.v - f.v; r.prog -= ox * .6f; f.prog += ox * .4f; if (rl > 0) { float m = (r.v + f.v) / 2; r.v = m - rl * .22f; f.v = m + rl * .16f; if (pl && rl > 2 && !a.bump) { RaceEvent e{RaceEvent::Bump}; e.k = clampv(rl / 20, .2f, 1.f); events.push_back(e); contacts++; } a.bump = b.bump = .5f; } } }
}
void Race::demo(float s, float spread) { solo = false; state = RS::Demo; level = 1; t = 0; for (auto& c : cars) { int i = c.i; reset(c, i, i); c.prog = s - i * 13 * spread; c.d = (i % 2 ? 1 : -1) * 2.4f; c.v = std::min(80.f, vmaxAt(tr->wrap(c.prog))); c.laneT = c.d; c.boost = .5f; } sort(); }

Input pilot(const Car& c, const Race& R, float skill, bool useBoost) {
  const Track& tr = *R.tr; float s = tr.wrap(c.prog), v = c.v, look = 10 + v * .42f, tgt = R.lineAt(s + look * .8f) * .9f, w = tr.hw(s) - 1.6f; for (auto& o : R.cars) { if (o.i == c.i || !o.active) continue; float ds = float(o.prog - c.prog); if (ds > 2 && ds < 30 && std::fabs(o.d - c.d) < 2.5f && v > o.v - 2) tgt = o.d + (o.d > 0 ? -3.1f : 3.1f); } tgt = clampv(tgt, -w, w);
  float want = std::atan2(tgt - c.d, look), k = tr.k(s + v * .16f), need = k * v * .70f + (want - c.phi) * 3.2f, ym = std::min(1.5f, grip(v) * 1.07f / std::max(5.f, v)), lim = 1e9f; for (float q : {0.f, 20.f, 45.f, 80.f, 120.f}) { float m = R.vmaxAt(s + q); lim = std::min(lim, std::sqrt(m * m * skill * skill + 2 * 13 * q)); } float over = v - lim;
  Input o; o.steer = clampv(need / ym, -1.f, 1.f); o.thr = over > .5f ? 0.f : 1.f; o.brk = over > 1.5f ? clampv(over * .25f, 0.f, 1.f) : 0.f; o.boost = useBoost && c.boost > (c.boosting ? .03f : .5f) && R.vmaxAt(s + 160) > 100 && R.vmaxAt(s + 60) > 100; return o;
}
bool simulateReport(const Track& tr) {
  bool ok = true; auto need = [&](bool c, const char* what) { if (!c) { logf("FAILED: %s", what); ok = false; } };
  logf("lap %.1f m; Skyway crest %.1f m, max grade %.2f%%", tr.LEN, *std::max_element(tr.t->y.begin(), tr.t->y.end()), *std::max_element(tr.t->g.begin(), tr.t->g.end()) * 100);
  { float a = tr.t->hfb[0], b = tr.t->hfb[1]; vec3 A = tr.pos(a, 0), B = tr.pos(b, 0); A.y = B.y = 0; vec3 e = normalize(B - A); float m = 0; for (float s = a; s < b; s += 4) { vec3 p = tr.pos(s, 0); p.y = 0; m = std::max(m, std::fabs(cross(p - A, e).y)); } logf("Howard Frankland: %.0f m, max deviation from a straight line %.3f m", length(B - A), m); need(m < .1f, "the Howard Frankland is not straight");
    Race R; R.init(tr); R.start(1, true); R.go(); Car& c = R.cars[0]; c.prog = a + 5; c.d = 0; c.v = 80; Input in; in.thr = 1; float dm = 0; while (c.prog < b - 5) { R.step(1 / 120.f, in); dm = std::max(dm, std::fabs(c.d)); } logf("  hands-off crossing: max sideways drift %.4f m", dm); need(dm < .01f, "a hands-off car drifts on the Howard Frankland"); }
  struct Q { const char* n; int lv; float skill; bool boost; } qs[] = {{"quick driver, nitro", 0, 1.f, true}, {"quick driver, nitro", 1, 1.f, true}, {"quick driver, nitro", 2, 1.f, true}, {"tidy driver, no nitro", 1, .93f, false}, {"cautious driver", 2, .85f, false}};
  for (auto& q : qs) { Race R; R.init(tr); R.start(q.lv); R.go(); Car& P = R.cars[0]; while (R.t < 700 && !P.done) R.step(1 / 120.f, pilot(P, R, q.skill, q.boost)); logf("%-13s %-22s P%d  %.2f s  top %.0f mph  passes %d  contacts %d", LEVELS[q.lv].name, q.n, P.pos, P.done, P.topMph, R.passes, R.contacts); need(P.done > 240 && P.done < 400, "lap time out of range"); need(!(q.lv < 2 && q.boost) || P.pos == 1, "a quick driver should win on this level"); need(q.lv < 2 || P.pos > 1, "the top level should be hard to win"); }
  { Race R; R.init(tr); R.start(1); R.go(); Car& P = R.cars[0]; const Ramp* e = nullptr; for (auto& r : tr.t->ramps) if (r.id == "45B") e = &r; P.prog = e->s - 60; P.d = e->side * (tr.hw(e->s) + 1); P.v = 60; Input in; in.thr = 1; in.steer = float(e->side) * .1f; bool hit = false; float far = 0; for (int i = 0; i < 600; i++) { R.step(1 / 120.f, in); for (auto& v : R.events) hit |= v.type == RaceEvent::Barricade; R.events.clear(); far = std::max(far, std::fabs(P.d)); } logf("blocked I-275 ramp: barricade hit=%d, back on the race road=%d", hit, std::fabs(P.d) < tr.hw(tr.wrap(P.prog))); need(hit, "the closed ramp let a car through"); }
  return ok;
}
