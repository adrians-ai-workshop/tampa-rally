#pragma once
#include "common.h"
#include <mutex>

/* Everything you hear is synthesised, sample by sample, on SDL's audio thread. */
struct AudioFrame { // continuous state, sent once per rendered frame
  bool on = false, boost = false, scrape = false; float rpm = .2f, thr = 0, v = 0, draft = 0, skid = 0, night = 0, intensity = .3f, rain = 0, gear = 1; struct Near { float ds = 999, dd = 0, rpm = 0, rel = 0; } rivals[4];
};
enum class Sfx { Hit, Beep, Go, ShiftUp, ShiftDown, Boost, PosUp, PosDown, Empty, Boom, Thunder, Win, Lose, Click, Launch };
struct Audio {
  bool init(); void shutdown();
  void frame(const AudioFrame& f); void play(Sfx s, float k = .5f, float pan = 0);
  void setVolumes(float master, float music, float sfx); void suspend(bool p);
  void music(bool on, bool restart = false);
  bool renderWav(const str& path, float seconds); // offline check: a scripted run through the gears
  struct Impl; std::unique_ptr<Impl> I; Audio(); ~Audio();
};
