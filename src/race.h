#pragma once
#include "track.h"

/* Race simulation. No rendering in here: fixed-step physics in track coordinates, so results are testable headlessly. */
constexpr float VTOP = 200 / MPH, VBOOST = 236 / MPH, HALF_W = 1.0f, HALF_L = 2.35f;
struct Input { float steer = 0, thr = 0, brk = 0; bool boost = false; };
struct Trait { float pace, corner, aggr, bias; };
struct Car {
  int i = 0, pos = 0, gear = 1, shift = 0; bool player = false, boosting = false, lockout = false, wantBoost = false, passing = false, active = true;
  double prog = 0; float d = 0, v = 0, psi = 0, phi = 0, steer = 0, thr = 0, brk = 0, boost = 0, draft = 0, slip = 0, hit = 0, scrape = 0, bump = 0, crash = 0, crashSide = 0, done = 0, rpm = .2f, dv = 0, laneT = 0, think = 0, bEnd = 0, susp = 0, suspV = 0, yv = 0, py = NAN, drift = 0, topMph = 0, grade = 0, spin = 0;
  Trait tr{};
};
struct RaceEvent { enum T { Wall, Bump, Barricade, Boost, Empty, Pos, Finish } type; int car = 0; float k = 0, side = 0, v = 0; bool up = false; int pos = 0; const Ramp* ramp = nullptr; };
struct Level { const char* name; float pace, band, corner; };
extern const Level LEVELS[3];
enum class RS { Idle, Grid, Race, Demo };

struct Race {
  const Track* tr = nullptr; vec<Car> cars; RS state = RS::Idle; float t = 0; int level = 1, passes = 0, contacts = 0, lastPos = 8; bool solo = false; double clock = 0;
  vec<int> order, results; vec<RaceEvent> events; vec<float> line, vmax;
  void init(const Track& t);
  void start(int level, bool solo = false); void go() { state = RS::Race; t = 0; }
  void step(float dt, const Input& in); void sort();
  void demo(float s, float spread = 1);
  float lineAt(float s) const { return tr->li(line, s); } float vmaxAt(float s) const { return tr->li(vmax, s); }
  static vec2 gridSlot(int i) { return {-9 - i * 7.5f, (i % 2 ? 1 : -1) * 2.9f}; }
private:
  void reset(Car& c, int slot, int trait); void air(Car& c, float dt); void drive(Car& c, float dt, const Input& in); void walls(Car& c, float dt); void ai(Car& c, float dt); void contact(float dt);
};
Input pilot(const Car& c, const Race& r, float skill = 1, bool useBoost = true); // reference driver for attract mode, tests and benchmarks
bool simulateReport(const Track& tr); // false if the course or the race rules are broken
