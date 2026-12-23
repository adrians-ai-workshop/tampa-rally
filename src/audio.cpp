#include <memory>
#include "audio.h"
#include <SDL3/SDL.h>
static constexpr float SR = 48000, DT = 1 / SR;

struct Noise { u32 s = 0x9E3779B9; float operator()() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return float(i32(s)) * 4.6566e-10f; } };
struct Svf { float a = 0, b = 0, lp = 0, bp = 0, hp = 0; void run(float x, float f, float q) { float g = std::tan(PI * std::min(f, SR * .45f) * DT), k = 1 / q, h = 1 / (1 + g * (g + k)); hp = (x - (g + k) * a - b) * h; float v = g * hp; bp = v + a; a = bp + v; v = g * bp; lp = v + b; b = lp + v; } };
struct Slew { float v = 0; float to(float t, float ms) { v += (t - v) * std::min(1.f, DT * 1000 / ms); return v; } };
struct Delay { vec<float> d; size_t i = 0; void init(int n) { d.assign(n, 0); } float read(float n) const { float p = float(i) - n; while (p < 0) p += d.size(); size_t a = size_t(p); float f = p - a; return d[a % d.size()] * (1 - f) + d[(a + 1) % d.size()] * f; } void write(float x) { d[i] = x; i = (i + 1) % d.size(); } };
static float blep(float t, float dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }

/* Cross-plane V8: every firing sends a pressure pulse down its own bank's pipe. The uneven bank order gives the burble,
   the pipes and collector give the formants, and lifting off lets unburnt fuel crackle. */
struct Engine {
  Delay pipe[2]; float ph = 0, env[2]{}, pos[2]{}, lp[2]{}, jit = 1, hpz = 0, pop = 0, popT = 0, wob = 0; int cyl = 0; Svf form, body, intake; Noise n; float dcx = 0, dcy = 0; Slew thr, load;
  Engine() { for (auto& p : pipe) p.init(2048); }
  float run(float rpm01, float throttle, bool boost) {
    static const u8 bank[8] = {0, 1, 1, 0, 1, 0, 0, 1}; float th = thr.to(throttle, 45), rpm = 850 + rpm01 * 7400, fire = rpm / 60 * 4; wob += (n() * .5f - wob) * .0004f; ph += fire * DT * (1 + wob * .06f);
    if (ph >= 1) { ph -= 1; cyl = (cyl + 1) & 7; int b = bank[cyl]; jit = .88f + .12f * (n() * .5f + .5f) + (cyl == 3 ? .05f : 0); env[b] = jit * (.30f + .70f * th); pos[b] = 0; if (th < .12f && rpm01 > .45f && n() > .72f) { pop = 1.5f + n(); popT = 0; } }
    float ex[2]; for (int b = 0; b < 2; b++) { pos[b] += DT; float t = pos[b] * fire; float p = env[b] * std::exp(-t * 2.3f) * (std::sin(TAU * std::min(t * .93f, 6.f)) + .42f * std::sin(TAU * t * 2.05f + .5f)); p += env[b] * std::exp(-t * 7) * n() * (.20f + .5f * th); ex[b] = p; }
    if (pop > .001f) { popT += DT; float q = pop * std::exp(-popT * 160); ex[cyl & 1] += n() * q * 1.3f; if (q < .002f) pop = 0; }
    float o = 0; for (int b = 0; b < 2; b++) { float len = b ? 236.f : 204.f, r = pipe[b].read(len); lp[b] += (r - lp[b]) * (.30f + .28f * th); float y = ex[b] - lp[b] * .56f; pipe[b].write(y); o += y; }
    form.run(o, 520 + 900 * rpm01 + (boost ? 260 : 0), 1.1f); body.run(o, 115 + 60 * rpm01, 1.2f); intake.run(n() * (.25f + .75f * std::fabs(std::sin(PI * ph))), 900 + 2300 * rpm01, 1.6f);
    float y = body.lp * 1.05f + form.bp * (.55f + .55f * th) + o * .16f * (.3f + th) + intake.bp * .22f * th * (.3f + rpm01); y = std::tanh(y * (1.25f + .8f * th)); dcy = y - dcx + .996f * dcy; dcx = y; return dcy;
  }
};

struct Voice { enum K { Tone, Crash, Bass, Sub, Pad, Lead, Drum } k = Tone; bool on = false; float t = 0, d = 0, g = 0, f = 0, f2 = 0, atk = .003f, det = 0, ph = 0, ph2 = 0, pan = 0, x = 0; int wave = 0, smp = 0; float at = 0, rate = 1; Svf flt; };

struct Music {
  static constexpr double STEP = 60.0 / 132 / 4; bool on = false; double next = 0; int step = 0; float inten = .3f, duck = 1, night = 0, fEnv = 0; vec<float> drum[5]; vec<Voice> v{96}; Svf bassL, padL, padR; Delay dl[2]; Noise n; Slew vol;
  static float hz(float m) { return 440 * std::pow(2.f, (m - 69) / 12); }
  void init() {
    auto mk = [&](float s, auto f) { vec<float> b(size_t(s * SR)); for (size_t i = 0; i < b.size(); i++) b[i] = f(i / SR); return b; }; float p = 0; double kp = 0;
    drum[0] = mk(.38f, [&](float t) { kp += (44 + 150 * std::exp(-t * 42) + 320 * std::exp(-t * 260)) * DT; return std::tanh(1.6f * float(std::sin(TAU * kp)) * std::exp(-t * 9.5f) + (t < .003f ? n() * .5f : 0)) * .95f; });
    drum[1] = mk(.28f, [&](float t) { float x = n(), h = x - p; p = x; return std::tanh((h * .55f + x * .28f) * std::exp(-t * 15) * 1.4f + std::sin(TAU * 196 * t) * std::exp(-t * 28) * .7f + std::sin(TAU * 331 * t) * std::exp(-t * 40) * .3f); });
    drum[2] = mk(.06f, [&](float t) { float x = n(), h = x - p; p = x; return h * std::exp(-t * 90) * .8f; }); drum[3] = mk(.22f, [&](float t) { float x = n(), h = x - p; p = x; return h * std::exp(-t * 17) * .65f; }); drum[4] = mk(1.9f, [&](float t) { float x = n(), h = x - p; p = x; return (h * .7f + x * .1f) * std::exp(-t * 2.5f) * .7f; }); for (auto& q : dl) q.init(48000);
  }
  Voice& get() { Voice* o = &v[0]; for (auto& q : v) { if (!q.on) return q; if (q.d - q.t < o->d - o->t) o = &q; } return *o; }
  void hit(int s, float g, float rate = 1, float pan = 0) { Voice& q = get(); q = Voice(); q.on = true; q.k = Voice::Drum; q.smp = s; q.g = g; q.rate = rate; q.pan = pan; q.d = 9; }
  void note(Voice::K k, float m, float d, float g, int wave, float det = 0, float atk = .004f, float pan = 0) { Voice& q = get(); q = Voice(); q.on = true; q.k = k; q.f = hz(m) * std::pow(2.f, det / 1200); q.d = d; q.g = g; q.wave = wave; q.atk = atk; q.pan = pan; q.ph = n() * .5f + .5f; }
  void tick() {
    struct Ch { int b; int c[4]; }; static const Ch CH[8] = {{41, {56, 60, 63, 67}}, {37, {56, 60, 61, 65}}, {44, {55, 60, 63, 68}}, {39, {55, 58, 63, 65}}, {41, {56, 60, 63, 67}}, {37, {53, 60, 61, 68}}, {46, {53, 58, 61, 65}}, {36, {52, 55, 58, 64}}};
    static const char *K = "x.........x.....x.........x..x..", *SN = "....x..g.g..x..g....x..g.g..x.gg", *HH = "x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xx", *BL = "x..x..x...x.x...x..x..x..x..x.x."; static const int LEAD[32] = {72, 0, 0, 75, 0, 0, 77, 0, 79, 0, 77, 0, 75, 0, 72, 0, 70, 0, 0, 72, 0, 0, 75, 0, 72, 0, 0, 0, 68, 0, 70, 0}, ARP[8] = {0, 2, 1, 3, 2, 1, 3, 0};
    int i = step % 32, bar = step / 16; const Ch& c = CH[bar % 8]; int sec = bar / 8 % 4; bool brk = bar % 16 == 15 && i % 16 >= 8, hi = inten > .55f, vv = sec || bar > 7; float S = float(STEP);
    if (K[i] == 'x' && !brk) { hit(0, .95f); duck = .40f; } if (SN[i] == 'x') hit(1, .62f); if (SN[i] == 'g' && vv) hit(1, .13f, 1.15f); if (brk && i % 2 == 0) hit(1, .20f + (i % 16) * .025f, 1 + (i % 16) * .02f, (i % 4 ? .3f : -.3f)); if (HH[i] == 'x' && vv) i % 4 == 2 ? hit(3, .17f, 1, .25f) : hit(2, .13f, 1, i % 2 ? -.3f : .3f); if (hi && i % 4 == 2) hit(2, .10f, 1.4f, -.5f); if (step % 128 == 0) hit(4, .30f);
    if (BL[i] == 'x') { float m = c.b + (i % 8 == 6 ? 12 : 0); note(Voice::Bass, m, S * 1.7f, .34f, 0, -6); note(Voice::Bass, m, S * 1.7f, .26f, 1, 6); note(Voice::Sub, m - 12, S * 1.9f, .36f, 2); fEnv = 1; }
    if (i % 16 == 0) for (int k = 0; k < 4; k++) for (int d : {-11, -4, 5, 12}) note(Voice::Pad, c.c[k], S * 16.4f, .020f + night * .010f, 0, d, .12f, d / 14.f); if (hi || sec % 2) note(Voice::Lead, c.c[ARP[i % 8]] + 12, S * .9f, .046f + .028f * inten, 1, 0, .003f, i % 2 ? .45f : -.45f);
    if (LEAD[i] && ((sec >= 2 && bar % 2 == 0) || sec == 3)) { note(Voice::Lead, LEAD[i], S * 2.4f, .080f, 0, 5, .006f, .1f); note(Voice::Lead, LEAD[i], S * 2.4f, .060f, 0, -8, .006f, -.1f); } if (i % 16 == 6 && sec) for (int k = 0; k < 4; k++) note(Voice::Lead, c.c[k] + 12, S * 1.1f, .032f, 0, 4, .004f, (k - 1.5f) * .4f); step++;
  }
  void run(double now, float& L, float& R, float level) {
    float g = vol.to(on ? level : 0, 180); if (on) { if (next < now - .25) next = now; while (next <= now) { tick(); next += STEP; } } if (g < 1e-4f) { L = R = 0; return; }
    duck += (1 - duck) * DT * 9; fEnv *= std::exp(-DT * 11); float bs = 0, sub = 0, pl = 0, pr = 0, ll = 0, lr = 0, dr0 = 0, dr1 = 0;
    for (auto& q : v) { if (!q.on) continue; if (q.k == Voice::Drum) { auto& b = drum[q.smp]; size_t k = size_t(q.at); if (k + 1 >= b.size()) { q.on = false; continue; } float f = q.at - k, s = (b[k] * (1 - f) + b[k + 1] * f) * q.g; q.at += q.rate; dr0 += s * (1 - std::max(0.f, q.pan)); dr1 += s * (1 + std::min(0.f, q.pan)); continue; }
      if (q.t >= q.d) { q.on = false; continue; } float e = std::min(1.f, q.t / q.atk) * (q.t > q.d * .6f ? 1 - (q.t - q.d * .6f) / (q.d * .4f) : 1), dt = q.f * DT; q.t += DT; q.ph += dt; if (q.ph >= 1) q.ph -= 1; float s = q.wave == 2 ? std::sin(TAU * q.ph) : q.wave == 0 ? 2 * q.ph - 1 - blep(q.ph, dt) : (q.ph < .5f ? 1.f : -1.f) + blep(q.ph, dt) - blep(std::fmod(q.ph + .5f, 1.f), dt); s *= e * q.g; float a = 1 - std::max(0.f, q.pan), b = 1 + std::min(0.f, q.pan); if (q.k == Voice::Bass) bs += s; else if (q.k == Voice::Sub) sub += s; else if (q.k == Voice::Pad) { pl += s * a; pr += s * b; } else { ll += s * a; lr += s * b; } }
    bassL.run(std::tanh(bs * 1.6f), 170 + fEnv * (420 + inten * 1900), 2.6f); padL.run(pl, 1300 + 1500 * inten, .8f); padR.run(pr, 1300 + 1500 * inten, .8f); float n3 = float(STEP * 3 * SR), a = dl[0].read(n3), b = dl[1].read(n3); dl[0].write(ll + b * .38f); dl[1].write(lr + a * .38f);
    L = (dr0 * .9f + (bassL.lp * .95f + sub + padL.lp + ll * .9f + a * .32f) * duck) * g; R = (dr1 * .9f + (bassL.lp * .95f + sub + padR.lp + lr * .9f + b * .32f) * duck) * g;
  }
};

struct Reverb { Delay d[8]; float lp[8]{}; void init() { const int n[8] = {1423, 1777, 2137, 2521, 2903, 3331, 3697, 4177}; for (int i = 0; i < 8; i++) d[i].init(n[i]); }
  void run(float x, float& L, float& R) { float o[8], s = 0; for (int i = 0; i < 8; i++) { o[i] = d[i].d[d[i].i]; lp[i] += (o[i] - lp[i]) * .42f; s += lp[i]; } s *= .25f; for (int i = 0; i < 8; i++) d[i].write(x + (lp[i] - s) * .80f); L = o[0] + o[2] - o[4] + o[6]; R = o[1] - o[3] + o[5] + o[7]; } };

struct Audio::Impl {
  std::mutex mx; AudioFrame tgt, cur; struct Ev { Sfx s; float k, pan; }; vec<Ev> q; bool mReset = false, mOn = false; float master = .85f, musicV = .5f, sfxV = .85f; SDL_AudioStream* st = nullptr; double now = 0;
  Engine me, riv[3]; Music mus; Reverb rev; vec<Voice> v{64}; Noise n; Svf wind, windR, tyre, nitro, scr, rum, rainF, hiss; Slew sOn, sBoost, sSkid, sScr, sWind, sRain, sWh, gm, gMus, rp, rG[3], rP[3], rR[3]; float whine = 0, cut = 1, lim = 1, turbo = 0; float rel[3]{}; struct Late { float t; Voice v; }; vec<Late> late;
  Voice& get() { Voice* o = &v[0]; for (auto& x : v) { if (!x.on) return x; if (x.d - x.t < o->d - o->t) o = &x; } return *o; }
  void tone(float f, float d, float g, int w = 1, float f2 = 0, float pan = 0, float delay = 0) { Voice x; x.on = true; x.k = Voice::Tone; x.f = f; x.f2 = f2 > 0 ? f2 : f; x.d = d; x.g = g; x.wave = w; x.pan = pan; if (delay > 0) late.push_back({delay, x}); else get() = x; }
  void crash(float d, float g, float f, float pan = 0, float delay = 0, float atk = .001f) { Voice x; x.on = true; x.k = Voice::Crash; x.d = d; x.g = g; x.f = f; x.pan = pan; x.atk = atk; if (delay > 0) late.push_back({delay, x}); else get() = x; }
  void event(const Ev& e) {
    float k = e.k, p = e.pan; auto r = [&] { return n() * .5f + .5f; };
    switch (e.s) {
      case Sfx::Hit: crash(.18f + .35f * k, .55f * k + .14f, 900 + 2600 * k, p); tone(95, .18f + .1f * k, .5f * k + .12f, 2, 42, p); for (float f : {417.f, 911.f, 1533.f}) tone(f * (.9f + .2f * r()), .12f + .2f * k, .05f * k, 3, 0, p); break;
      case Sfx::Beep: tone(587, .22f, .22f); tone(880, .22f, .10f, 3); break; case Sfx::Go: tone(1174, .7f, .22f); tone(1760, .7f, .10f, 3); break;
      case Sfx::ShiftUp: cut = .12f; tone(150, .05f, .12f); crash(.05f, .10f, 2200); break; case Sfx::ShiftDown: cut = .3f; tone(120, .05f, .08f); break;
      case Sfx::Boost: tone(190, .45f, .15f, 0, 900); crash(.5f, .20f, 2600, 0, 0, .04f); break; case Sfx::PosUp: tone(659, .1f, .09f, 3); tone(880, .14f, .10f, 3, 0, 0, .07f); break; case Sfx::PosDown: tone(523, .1f, .09f, 3); tone(392, .14f, .10f, 3, 0, 0, .07f); break;
      case Sfx::Empty: tone(220, .2f, .09f, 0, 90); break; case Sfx::Boom: crash(1.1f, .5f, 420, p, .15f + .25f * r()); tone(70, .5f, .3f, 2, 34, p, .2f); break;
      case Sfx::Thunder: { float t = .5f + 1.8f * r(); crash(.25f, .30f * k, 2600, p, t); for (int i = 0; i < 6; i++) crash(1.2f + r(), .6f * k * (1 - i * .12f), 210 - i * 18, p * r(), t + i * (.2f + .3f * r()), .05f); break; }
      case Sfx::Win: case Sfx::Lose: { static const float W[5] = {523, 659, 784, 1047, 1319}, L[4] = {440, 523, 587, 659}; bool w = e.s == Sfx::Win; for (int i = 0; i < (w ? 5 : 4); i++) { float f = w ? W[i] : L[i]; tone(f, .55f, .13f, 0, 0, 0, .001f + i * .13f); tone(f / 2, .55f, .10f, 1, 0, 0, .001f + i * .13f); tone(f * 1.005f, .55f, .09f, 0, 0, .3f, .001f + i * .13f); } break; }
      case Sfx::Click: tone(700, .06f, .07f); break; case Sfx::Launch: tone(784, .1f, .09f, 3); tone(1175, .2f, .11f, 3, 0, 0, .08f); break;
    }
  }
  void fill(float* out, int frames) {
    { std::lock_guard<std::mutex> g(mx); cur = tgt; for (auto& e : q) event(e); q.clear(); if (mReset) { mus.step = 0; mus.next = now; mReset = false; for (auto& x : mus.v) x.on = false; } mus.on = mOn; } const AudioFrame& a = cur; mus.inten = lerp(mus.inten, a.intensity, .03f); mus.night = a.night;
    for (int i = 0; i < frames; i++) {
      now += DT; float on = sOn.to(a.on, 60), L = 0, Rr = 0, send = 0, sp = clampv(a.v / 95, 0.f, 1.2f), r = rp.to(a.rpm, 22); cut += (1 - cut) * DT * 26;
      float bo = sBoost.to(a.boost, 70), en = me.run(r, a.thr * cut, a.boost) * on * (.24f + .14f * a.thr + .06f * r) * (1 + .22f * bo) * (.35f + .65f * cut); L += en; Rr += en; send += en * .10f;
      whine += (240 + r * 1500 + bo * 500) * DT; whine -= std::floor(whine); float wh = std::sin(TAU * whine) + .4f * std::sin(TAU * whine * 2.01f); wh *= on * .011f * r * (.4f + a.thr); L += wh; Rr += wh;
      for (int k = 0; k < 3; k++) { auto& q2 = a.rivals[k]; float g = rG[k].to(q2.ds < 90 ? .30f * std::exp(-std::fabs(q2.ds) / 17) * on : 0, 60); if (g < 5e-4f) continue; float pn = rP[k].to(clampv(q2.dd / 5, -.9f, .9f), 50), e2 = riv[k].run(rR[k].to(q2.rpm, 60) * clampv(1 + q2.rel * .004f, .78f, 1.3f), 1, false) * g; L += e2 * std::sqrt(.5f * (1 - pn)) * 1.3f; Rr += e2 * std::sqrt(.5f * (1 + pn)) * 1.3f; }
      float w1 = n(), w2 = n(), wg = sWind.to(on * sp * sp * .26f * (1 - .45f * a.draft), 80); wind.run(w1, 280 + sp * 900, .5f); windR.run(w2, 250 + sp * 980, .5f); L += wind.bp * wg; Rr += windR.bp * wg; rum.run(w1, 120, .8f); float ru = rum.lp * on * sp * .55f; L += ru; Rr += ru;
      float sk = sSkid.to(on * a.skid, 45); if (sk > .001f) { tyre.run(w1 + .6f * std::sin(TAU * std::fmod(float(now) * (820 + sp * 260), 1.f)), 1250 + sp * 700, 5); float y = tyre.bp * sk * .20f; L += y; Rr += y; } float sc = sScr.to(on * a.scrape, 20); if (sc > .001f) { scr.run(w2, 3100, 1.4f); L += scr.bp * sc * .3f; Rr += scr.bp * sc * .3f; }
      if (bo > .002f) { nitro.run(w1, 1100 + 500 * bo, .8f); hiss.run(w2, 5200, .7f); float y = (nitro.bp * .42f + hiss.bp * .10f) * bo * on; L += y; Rr += y; } float ra = sRain.to(a.rain, 400); if (ra > .001f) { rainF.run(w1, 3600, .5f); L += rainF.bp * ra * .10f + w2 * ra * .012f; Rr += rainF.bp * ra * .10f + n() * ra * .012f; }
      for (auto& x : v) { if (!x.on) continue; if (x.t >= x.d) { x.on = false; continue; } float t = x.t / x.d, s; x.t += DT; if (x.k == Voice::Crash) { x.flt.run(n(), x.f * (1 - .5f * t), .8f); s = x.flt.lp * x.g * std::exp(-t * 5.2f) * std::min(1.f, x.t / x.atk) * 1.5f; } else { float f = x.f * std::pow(x.f2 / x.f, t), dt = f * DT; x.ph += dt; if (x.ph >= 1) x.ph -= 1; s = x.wave == 2 ? std::sin(TAU * x.ph) : x.wave == 3 ? 4 * std::fabs(x.ph - .5f) - 1 : x.wave == 0 ? 2 * x.ph - 1 - blep(x.ph, dt) : (x.ph < .5f ? 1.f : -1.f) + blep(x.ph, dt) - blep(std::fmod(x.ph + .5f, 1.f), dt); s *= x.g * std::min(1.f, x.t / .003f) * std::exp(-t * 3.2f) * (1 - t * t); } L += s * (1 - std::max(0.f, x.pan)); Rr += s * (1 + std::min(0.f, x.pan)); send += s * .35f; }
      for (size_t k = 0; k < late.size();) { late[k].t -= DT; if (late[k].t <= 0) { get() = late[k].v; late[k] = late.back(); late.pop_back(); } else k++; }
      float a0, b0; rev.run(send, a0, b0); L += a0 * .22f; Rr += b0 * .22f; float ml, mr; mus.run(now, ml, mr, 1); float mg = gMus.to(musicV, 40); L = L * sfxV + ml * mg; Rr = Rr * sfxV + mr * mg; float g = gm.to(master, 30); L *= g; Rr *= g;
      float pk = std::max(std::fabs(L), std::fabs(Rr)); float want = pk > .88f ? .88f / pk : 1; lim = want < lim ? want : lim + (1 - lim) * DT * 5; out[i * 2] = std::tanh(L * lim * 1.02f); out[i * 2 + 1] = std::tanh(Rr * lim * 1.02f);
    }
  }
  static void SDLCALL cb(void* u, SDL_AudioStream* s, int add, int) { auto* I = (Impl*)u; float b[512]; while (add > 0) { int n = std::min(256, add / 8 + 1); I->fill(b, n); SDL_PutAudioStreamData(s, b, n * 8); add -= n * 8; } }
};
Audio::Audio() : I(new Impl) { I->mus.init(); I->rev.init(); for (int i = 0; i < 3; i++) I->riv[i].n.s = 77 + i * 991; } Audio::~Audio() { shutdown(); }
bool Audio::init() { SDL_AudioSpec sp{SDL_AUDIO_F32, 2, int(SR)}; SDL_SetHint(SDL_HINT_AUDIO_DEVICE_SAMPLE_FRAMES, "512"); I->st = SDL_OpenAudioDeviceStream(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK, &sp, Impl::cb, I.get()); if (!I->st) { logf("audio unavailable: %s", SDL_GetError()); return false; } SDL_ResumeAudioStreamDevice(I->st); return true; }
void Audio::shutdown() { if (I && I->st) { SDL_DestroyAudioStream(I->st); I->st = nullptr; } }
void Audio::frame(const AudioFrame& f) { std::lock_guard<std::mutex> g(I->mx); I->tgt = f; }
void Audio::play(Sfx s, float k, float p) { std::lock_guard<std::mutex> g(I->mx); if (I->q.size() < 32) I->q.push_back({s, k, p}); }
void Audio::setVolumes(float m, float mu, float sf) { std::lock_guard<std::mutex> g(I->mx); I->master = m; I->musicV = mu; I->sfxV = sf; }
void Audio::suspend(bool p) { if (I->st) p ? SDL_PauseAudioStreamDevice(I->st) : SDL_ResumeAudioStreamDevice(I->st); }
void Audio::music(bool on, bool rs) { std::lock_guard<std::mutex> g(I->mx); I->mOn = on; if (rs) I->mReset = true; }
bool Audio::renderWav(const str& path, float sec) {
  music(true, true); vec<float> o(size_t(sec * SR) * 2); AudioFrame f; f.on = true; size_t bl = 512; float v = 0; static const float G[7] = {0, 17, 31, 46, 61, 76, 96}; int gear = 1;
  for (size_t i = 0; i + bl <= o.size() / 2; i += bl) { float t = i / SR; f.thr = std::fmod(t, 12.f) < 9.5f ? 1.f : 0.f; v = std::max(0.f, v + (f.thr ? 13.2f * (1 - std::pow(v / 90, 1.9f)) : -14) * bl / SR); int g = 1; while (g < 6 && v > G[g]) g++; if (g > gear) play(Sfx::ShiftUp); gear = g; float lo = g > 1 ? G[g - 1] * .74f : 0; f.v = v; f.rpm = clampv(.22f + .78f * (v - lo) / (G[g] * 1.02f - lo), .18f, 1.06f); f.boost = t > 6 && t < 9; f.rivals[0] = {(t - 5) * 14, 3, .8f, 14}; f.intensity = .7f; f.rain = t > 10; if (i % (bl * 280) == 0 && i) play(Sfx::Hit, .6f, .4f); frame(f); I->fill(&o[i * 2], int(bl)); }
  double e = 0; float pk = 0; int clip = 0, bad = 0; for (float x : o) { if (!std::isfinite(x)) bad++; e += double(x) * x; pk = std::max(pk, std::fabs(x)); clip += std::fabs(x) > .99f; } logf("audio: %.0f s, RMS %.1f dBFS, peak %.2f, samples near clipping %d, non-finite %d", sec, 10 * std::log10(e / o.size()), pk, clip, bad);
  vec<int16_t> s(o.size()); for (size_t i = 0; i < o.size(); i++) s[i] = int16_t(clampv(o[i], -1.f, 1.f) * 32767); vec<u8> w(44 + s.size() * 2); auto p32 = [&](int at, u32 x) { memcpy(&w[at], &x, 4); }; memcpy(&w[0], "RIFF", 4); p32(4, u32(w.size() - 8)); memcpy(&w[8], "WAVEfmt ", 8); p32(16, 16); p32(20, 1 | 2 << 16); p32(24, u32(SR)); p32(28, u32(SR) * 4); p32(32, 4 | 16 << 16); memcpy(&w[36], "data", 4); p32(40, u32(s.size() * 2)); memcpy(&w[44], s.data(), s.size() * 2); return writeFile(path, w.data(), w.size());
}
