#pragma once
#include "track.h"
#include <glad/gl.h>
#include <map>
#include <memory>

enum class Tier { Eco, High, Ultra }; // Eco is art-directed for integrated GPUs
struct CarView { int model = 0; vec3 pos{0}; float yaw = 0, pitch = 0, roll = 0, bPitch = 0, bRoll = 0, bY = 0, spin = 0, steer = 0; bool visible = true, boost = false, ghost = false; float brake = 0; };
struct Light { vec4 pos, col, dir; };
struct Sprite { vec4 p, c, d{0}, k{0}; };
struct Tod { float p = -1, el = 13, exposure = 1, night = 0; vec3 sunDir, sunCol, moonDir, zen, mid, hor, glow, light, lightCol, hemiS, hemiG; float glowAmt = 0, haze = 0; void set(float progress); };
struct View {
  vec3 eye{0}, target{0}; mat4 view{1}; float fov = 62, time = 0, dt = 0, p = 0, focusS = 0; bool cut = false;
  vec<CarView> cars; vec<Light> lights; vec<Sprite> sprites; float shipX = 0; bool jetOn = false; mat4 jet{1};
  float flash = 0, flashAz = 0, boost = 0, fade = 1, white = 0, radial = 0, wet = 0, rain = 0; vec3 vel{0}; int player = 0;
};
struct GpuTimes { float frame = 0; };

struct Renderer {
  Tier tier = Tier::High; float scale = 1; int W = 0, H = 0, iw = 0, ih = 0; Tod tod; float gpuMs = 0; int drawCalls = 0, tris = 0; str gpu; bool integrated = false, debugTimers = false;
  void init(const World& w, const Track& t, std::function<void(float, const char*)> progress);
  bool setTier(Tier t); void resize(int w, int h); void setScale(float s);
  void render(const View& v);
  void skidQuad(const vec3 (&q)[6], const float (&a)[6]); void clearSkids();
  bool reloadShaders();
  struct Impl; std::unique_ptr<Impl> I; Renderer(); ~Renderer();
};
