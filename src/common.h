#pragma once
#include <glm/glm.hpp>
#include <glm/gtc/matrix_transform.hpp>
#include <glm/gtc/quaternion.hpp>
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <string>
#include <thread>
#include <vector>
using glm::vec2; using glm::vec3; using glm::vec4; using glm::mat3; using glm::mat4; using glm::ivec2; using glm::ivec3; using glm::quat;
using u8 = uint8_t; using i8 = int8_t; using u16 = uint16_t; using u32 = uint32_t; using i32 = int32_t; using u64 = uint64_t;
template <class T> using vec = std::vector<T>;
using str = std::string;

constexpr float PI = 3.14159265358979f, TAU = 6.28318530717959f, MPH = 2.236936f;
template <class T> inline T clampv(T v, T a, T b) { return v < a ? a : v > b ? b : v; }
inline float sat(float v) { return clampv(v, 0.f, 1.f); }
inline float lerp(float a, float b, float t) { return a + (b - a) * t; }
inline float sstep(float a, float b, float v) { v = sat((v - a) / (b - a)); return v * v * (3 - 2 * v); }
inline float damp(float a, float b, float k, float dt) { return b + (a - b) * std::exp(-k * dt); }
inline float sgn(float v) { return v > 0 ? 1.f : v < 0 ? -1.f : 0.f; }

/* mulberry32: same sequence as the web version, so seeded content matches */
struct Rng { u32 a; explicit Rng(u32 s = 1) : a(s) {}
  float operator()() { a += 0x6D2B79F5u; u32 t = (a ^ a >> 15) * (1 | a); t = (t + (t ^ t >> 7) * (61 | t)) ^ t; return float((t ^ t >> 14) / 4294967296.0); }
  float operator()(float lo, float hi) { return lo + (hi - lo) * (*this)(); } };

void logf(const char* fmt, ...); void installCrashHandler();
[[noreturn]] void fatal(const char* fmt, ...); // message box + exit, so a failed start is never a silent blank window
str assetPath(const str& rel);
str savePath(const str& rel);
vec<u8> readFile(const str& path, bool must = true);
bool writeFile(const str& path, const void* d, size_t n);
template <class F> void parallelFor(size_t n, F f, size_t grain = 1) {
  std::atomic<size_t> i{0}; unsigned T = std::max(1u, std::thread::hardware_concurrency()); vec<std::thread> th;
  auto run = [&] { for (;;) { size_t a = i.fetch_add(grain); if (a >= n) return; for (size_t k = a; k < std::min(n, a + grain); k++) f(k); } };
  for (unsigned t = 1; t < T; t++) th.emplace_back(run); run(); for (auto& t : th) t.join();
}
