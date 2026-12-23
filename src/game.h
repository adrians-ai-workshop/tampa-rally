#pragma once
#include "audio.h"
#include "race.h"
#include "renderer.h"
#include <SDL3/SDL.h>
struct NVGcontext;

struct Save { int car = 0, level = 1, cam = 0, tier = -1, tierInt = -1; /* discrete and integrated GPUs remember their own quality */ bool full = true, vsync = true; float master = .85f, music = .5f, sfx = .85f, best = 0; vec<float> splits; float ttBest = 0; void load(); void store() const; };
enum class GS { Attract, Grid, Race, Finish, Replay };
struct Snap { double prog; float d, psi, phi, v, steer, susp, rpm, brk, thr; bool boost; }; // what the renderer needs to know about one car
struct RecCar { float prog; int16_t d, psi, phi, v, steer, susp; u8 rpm, flags; }; // 30 Hz replay sample
struct Toast { str a, b; float t = 9; vec3 col{1}; bool big = false; };

struct Game {
  World world; Track tr; Race race; Renderer gfx; Audio audio; Save save; SDL_Window* win = nullptr; SDL_GLContext gl = nullptr; NVGcontext* vg = nullptr; SDL_Gamepad* pad = nullptr;
  GS st = GS::Attract; bool paused = false, quit = false, solo = false; int W = 0, H = 0; float time = 0, fade = 0, fadeT = 1, cd = 0, flash = 0, shake = 0, finT = 0, launchHold = 0; int cdN = 9, area = -1, split = 0, finalPos = 0; bool newBest = false; float areaT = 9, splitT = 9, splitD = 0; bool splitHas = false; vec<float> splits; Toast toast; float goT = 9, countT = 9;
  Input in; bool keys[SDL_SCANCODE_COUNT]{}; double acc = 0; vec<Snap> prev, cur; vec<int> ids; // ids: car model driven by each racer
  int shot = -1; float shotT = 0; int menuRow = 0, pauseRow = 0; float shipX = 215, jetT = 0; vec3 jetP{0}; float rainAmt = 0, wetAmt = 0, bolt = 0, nextBolt = 6, boltAz = 0; bool cut = true;
  vec<vec<RecCar>> rec; float recAcc = 0; double repT = 0; int repCam = 0; float repCamT = 0; vec3 repEye{0}; vec<RecCar> ghost; float ghostTime = 0; float fps = 60, slow = 0, fast = 0, perfT = 0; int perfN = 0; float cpuMs = 0; bool showFps = false; int resultsN = 0;
  struct Cam { float yaw = 0, dist = 6, fov = 62, roll = 0, look = 0, height = 0; bool init = false; } cm; vec3 eye{0}; mat4 view{1}; float fov = 62;
  struct Part { vec3 p, v; float life, max, size; vec4 c; int kind; float seed; }; vec<Part> parts; struct Firework { vec3 p, v; float life; vec3 c; }; vec<Firework> fw; float fwOn = 0, fwNext = 0; struct SkPrev { bool on = false; vec3 l, r; float a = 0, s = 0; } sk[2];
  bool autop = false; float autoSkill = 1; int shots = 0; Rng rng{12345}; float rumbleT = 0;

  // game.cpp
  int run(int argc, char** argv); void boot(); void loadScreen(float k, const char* msg); void event(const SDL_Event& e); void key(SDL_Scancode k); void menuMove(int dx, int dy); void frame(float dt); void tick(float dt); void readInput(); void begin(bool solo); void attract(); void nextShot(); void pause(bool p); void finish(); void events(); void assign(); void setTier(Tier t); void toggleFull(); void applyVolumes(); void adaptScale(float raw);
  void fitScale(); Snap snapOf(const Car& c) const; Snap shown(int i) const; void capture(); void record(); void saveGhost(); void loadGhost(); void rumble(float lo, float hi, int ms);
  // view.cpp
  void buildView(View& v, float dt); void cameras(float dt); void chase(const Snap& c, float dt, int mode); void look(vec3 e, vec3 t, float fovDeg, float roll = 0); void camAt(float s, float d, float y, float ls, float ld, float ly, float f); void replayCam(float dt); void effects(View& v, float dt); void sparks(const Snap& c, float side, int n, float k); void emit(int kind, vec3 p, vec3 v, float life, float size, vec4 c); void skids(const Snap& c);
  // hud.cpp
  void hudInit(); void hudDraw(float dt); void hudRace(float u); void hudTitle(float u); void hudPause(float u); void hudResults(float u); void hudReplay(float u); void drawMap(float x, float y, float w, float h, float u);
  float progress() const; const char* driver(int i) const;
};
struct Area { float s; const char *name, *sub, *num, *dir; }; extern const Area AREAS[20]; struct SplitPt { float s; const char* name; }; extern const SplitPt SPLITS[7];
Snap unpackGhost(const vec<RecCar>& g, size_t k, float t); str fmtTime(float t); const char* ord(int n);
