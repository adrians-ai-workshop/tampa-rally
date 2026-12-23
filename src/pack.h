#pragma once
#include "common.h"
#pragma pack(push, 1)
struct Vtx { vec3 p; i8 n[4]; u8 c[4]; vec2 uv; }; // c.a = baked ambient occlusion
#pragma pack(pop)
static_assert(sizeof(Vtx) == 28);

/* material kinds; keep in step with assets/shaders/scene.frag */
enum Kind : i32 { K_STD, K_ROAD, K_CONC, K_GRASS, K_GLOW, K_SIGN, K_LTEXT, K_STAY, K_PYLON, K_TROP, K_BOLT, K_HOUSE, K_FAC, K_LEAF, K_BARK, K_NET, K_TENT, K_WHEELL, K_COASTER, K_FLAG, K_BIRD, K_PAINT, K_GLASS, K_LAND, K_TAIL, K_HEAD };
enum MatFlag { MF_TRANS = 1, MF_DOUBLE = 2, MF_OFFSET = 4, MF_LAMBERT = 8, MF_VCOL = 16, MF_PHYS = 32 };
struct Mat { i32 kind, flags; vec3 color; float op, rough, metal; vec3 emis; float ei, alphaTest, envI, day, pulse; i32 tex, etex; vec3 c1, c2; i32 pat; vec2 rep; };
struct Lod { u32 first = 0, count = 0; };
struct Geo { u32 vbase, nv; Lod lod[3]; vec3 c; float r; i32 ext; };
struct Inst { vec4 r[3]; u32 col; }; // 3x4 row-major + sqrt-encoded colour (x0.7)
struct Item { i32 geo, mat, inst0, instN; vec3 c; float r, s, far; i32 cast; };
struct DynPart { i32 tag, idx, geo, mat; mat4 local, parent; float scale; }; // tag: 0 ship, 1 jet, 2 wheel, 3 cab
struct Bird { float s, d, y, v, ph; };
struct Flock { i32 kind, geo, mat; float s0, s1; vec<Bird> b; }; // kind: 0 pelican, 1 gull, 2 egret
struct CarPart { i32 wheel, spin, geo, mat; mat4 local; };
struct CarModel { str name, driver, num; vec3 color; float R, half, exY; vec<float> ex; vec3 wheel[4]; float side[4], front[4]; vec<CarPart> parts; };
struct TexSrc { i32 flags; vec2 rep; vec<u8> png; };
struct Ramp { str id; float s, side, w, tp; i32 main; };
struct TrackData { i32 n = 0; float ds, len, turn, sky[3], hfb[2]; vec<float> x, z, y, h, k, g, bank, lanes, gap; vec<u8> kind; vec<Ramp> ramps; float grid[6]; };
struct World {
  TrackData track; i32 sdfW = 0, sdfH = 0; vec<u8> sdf; i32 noiseN = 0; vec<u8> noise;
  vec<TexSrc> tex; vec<Mat> mats; vec<Vtx> vtx; vec<vec4> ext; vec<u32> idx; vec<Geo> geos; // geometry using ext comes first in vtx
  vec<Item> items; vec<Inst> inst; vec<DynPart> dyn; vec<Flock> flocks; vec<CarModel> cars; vec<vec3> lamps, city, cityCol; vec4 plume; vec3 truist;
  float sd(float x, float z) const; // signed distance to the coastline in metres, + on land
};
bool loadWorld(World& w, const str& bin);
void cookWorld(const str& pak, const str& bin); // reindex, build LODs, ray-trace AO
