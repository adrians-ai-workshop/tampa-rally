#pragma once
#include "pack.h"

/* Arc-length sampling of the real centreline. s = metres along the lap, d = metres right of the centreline. */
struct Track {
  static constexpr float LW = 3.65f, STOP = 15.f, GND = 2.2f;
  const TrackData* t = nullptr; float LEN = 0, DS = 4; int N = 0; float skyMid = 0;
  void init(const TrackData& d) { t = &d; LEN = d.len; DS = d.ds; N = d.n; skyMid = d.sky[1]; }
  float wrap(double s) const { double r = std::fmod(s, (double)LEN); return float(r < 0 ? r + LEN : r); }
  float rel(double a, double b) const { float d = wrap(a - b); return d > LEN / 2 ? d - LEN : d; } // signed distance a-b round the loop
  float li(const vec<float>& A, float s) const { float f = wrap(s) / DS; int i = int(f) % N; float q = f - std::floor(f); return A[i] + (A[(i + 1) % N] - A[i]) * q; }
  float x(float s) const { return li(t->x, s); } float z(float s) const { return li(t->z, s); } float y(float s) const { return li(t->y, s); } float k(float s) const { return li(t->k, s); } float g(float s) const { return li(t->g, s); } float bank(float s) const { return li(t->bank, s); } float gap(float s) const { return li(t->gap, s); }
  float h(float s) const { float f = wrap(s) / DS; int i = int(f) % N; float q = f - std::floor(f); return i == N - 1 ? lerp(t->h[i], t->h[0] + t->turn, q) : lerp(t->h[i], t->h[i + 1], q); }
  int kind(float s) const { return t->kind[int(wrap(s) / DS) % N]; }
  float lanes(float s) const { return li(t->lanes, s); }
  float hw(float s) const { float n = lanes(s); return n * LW / 2 + lerp(3.4f, 2.9f, sat((n - 2) / 2)); }
  float extra(float s, int side) const { float m = 0; for (auto& e : t->ramps) if (e.side == side) { float d = rel(s, e.s); if (d > -e.tp && d < STOP) m = std::max(m, e.w * sstep(-e.tp, -22, d)); } return m; }
  const Ramp* blocked(float s, int side) const { for (auto& e : t->ramps) if (e.side == side) { float d = rel(s, e.s); if (d >= STOP - .5f && d < STOP + 6) return &e; } return nullptr; }
  float limL(float s) const { return -(hw(s) + extra(s, -1)); } float limR(float s) const { return hw(s) + extra(s, 1); }
  vec3 pos(float s, float d, float up = 0) const { float a = h(s); return {x(s) + std::cos(a) * d, y(s) - clampv(d, -26.f, 26.f) * bank(s) + up, z(s) + std::sin(a) * d}; }
  vec3 fwd(float s) const { float a = h(s); return {std::sin(a), 0, -std::cos(a)}; }
};
