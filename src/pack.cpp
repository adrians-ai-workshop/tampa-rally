#include "pack.h"
#include <meshoptimizer.h>
#include <map>
#include <memory>

/* ---------------- one archive type for both directions ---------------- */
struct Ar {
  bool w; vec<u8> b; size_t at = 0;
  void raw(void* d, size_t n) { if (w) b.insert(b.end(), (u8*)d, (u8*)d + n); else { if (at + n > b.size()) fatal("assets/world.bin is truncated. Run TampaRally.exe --cook again."); memcpy(d, &b[at], n); at += n; } }
  template <class T> void pod(T& v) { static_assert(std::is_trivially_copyable_v<T>); raw(&v, sizeof v); }
  template <class T> void arr(vec<T>& v) { u64 n = v.size(); pod(n); if (!w) v.resize(n); if (n) raw(v.data(), n * sizeof(T)); }
  void s(str& v) { u64 n = v.size(); pod(n); if (!w) v.resize(n); if (n) raw(v.data(), n); }
  template <class T, class F> void each(vec<T>& v, F f) { u64 n = v.size(); pod(n); if (!w) v.resize(n); for (auto& x : v) f(x); }
};
static void serial(Ar& a, World& w) {
  u32 magic = 0x54425233; a.pod(magic); if (magic != 0x54425233) fatal("assets/world.bin is from another version. Run TampaRally.exe --cook.");
  auto& t = w.track; a.pod(t.n); a.pod(t.ds); a.pod(t.len); a.pod(t.turn); a.raw(t.sky, 12); a.raw(t.hfb, 8); for (auto* v : {&t.x, &t.z, &t.y, &t.h, &t.k, &t.g, &t.bank, &t.lanes, &t.gap}) a.arr(*v); a.arr(t.kind); a.raw(t.grid, 24);
  a.each(t.ramps, [&](Ramp& r) { a.s(r.id); a.pod(r.s); a.pod(r.side); a.pod(r.w); a.pod(r.tp); a.pod(r.main); });
  a.pod(w.sdfW); a.pod(w.sdfH); a.arr(w.sdf); a.pod(w.noiseN); a.arr(w.noise);
  a.each(w.tex, [&](TexSrc& x) { a.pod(x.flags); a.pod(x.rep); a.arr(x.png); });
  a.arr(w.mats); a.arr(w.vtx); a.arr(w.ext); a.arr(w.idx); a.arr(w.geos); a.arr(w.items); a.arr(w.inst); a.arr(w.dyn);
  a.each(w.flocks, [&](Flock& f) { a.pod(f.kind); a.pod(f.geo); a.pod(f.mat); a.pod(f.s0); a.pod(f.s1); a.arr(f.b); });
  a.each(w.cars, [&](CarModel& c) { a.s(c.name); a.s(c.driver); a.s(c.num); a.pod(c.color); a.pod(c.R); a.pod(c.half); a.pod(c.exY); a.arr(c.ex); a.raw(c.wheel, sizeof c.wheel); a.raw(c.side, 16); a.raw(c.front, 16); a.arr(c.parts); });
  a.arr(w.lamps); a.arr(w.city); a.arr(w.cityCol); a.pod(w.plume); a.pod(w.truist);
}
bool loadWorld(World& w, const str& bin) { Ar a{false, readFile(bin, false)}; if (a.b.empty()) return false; serial(a, w); return true; }
float World::sd(float x, float z) const { auto& g = track.grid; int u = clampv(int((x - g[0]) / g[2] * sdfW), 0, sdfW - 1), v = clampv(int((z - g[1]) / g[3] * sdfH), 0, sdfH - 1); return (sdf[v * sdfW + u] - 128) / 127.f * 128.f; }

/* ---------------- reader for the exporter's world.pak ---------------- */
struct Rd { vec<u8> b; size_t at = 4;
  template <class T> T get() { T v; memcpy(&v, &b[at], sizeof v); at += sizeof v; return v; } i32 I() { return get<i32>(); } float F() { return get<float>(); } vec3 V() { return get<vec3>(); } mat4 M() { return get<mat4>(); }
  template <class T> vec<T> arr(size_t n) { vec<T> v(n); if (n) memcpy(v.data(), &b[at], n * sizeof(T)); at += n * sizeof(T); return v; } str S() { int n = I(); str s((char*)&b[at], n); at += n; return s; } };

/* ---------------- tiny binned BVH for the AO bake ---------------- */
struct Bvh {
  struct Tri { vec3 a, e1, e2; }; struct Node { vec3 lo; u32 first; vec3 hi; u32 n; }; vec<Tri> t; vec<Node> nd;
  void add(vec3 a, vec3 b, vec3 c) { t.push_back({a, b - a, c - a}); }
  void build() {
    if (t.empty()) return; size_t N = t.size(); vec<u32> id(N); vec<vec3> lo(N), hi(N), c(N);
    for (size_t i = 0; i < N; i++) { id[i] = u32(i); vec3 p = t[i].a, q = p + t[i].e1, r = p + t[i].e2; lo[i] = min(p, min(q, r)); hi[i] = max(p, max(q, r)); c[i] = (lo[i] + hi[i]) * .5f; }
    nd.reserve(N * 2); nd.push_back({vec3(0), 0, vec3(0), u32(N)}); vec<u32> st{0};
    while (!st.empty()) { u32 k = st.back(); st.pop_back(); u32 f = nd[k].first, n = nd[k].n; vec3 L(1e9f), H(-1e9f), cl(1e9f), ch(-1e9f); for (u32 i = f; i < f + n; i++) { L = min(L, lo[id[i]]); H = max(H, hi[id[i]]); cl = min(cl, c[id[i]]); ch = max(ch, c[id[i]]); }
      nd[k].lo = L; nd[k].hi = H; if (n <= 4) continue; vec3 e = ch - cl; int ax = e.x > e.y && e.x > e.z ? 0 : e.y > e.z ? 1 : 2; if (e[ax] < 1e-6f) continue;
      constexpr int B = 16; struct { vec3 l{1e9f}, h{-1e9f}; u32 n = 0; } b[B]; float sc = B * .9999f / e[ax]; for (u32 i = f; i < f + n; i++) { auto& q = b[int((c[id[i]][ax] - cl[ax]) * sc)]; q.l = min(q.l, lo[id[i]]); q.h = max(q.h, hi[id[i]]); q.n++; }
      auto area = [](vec3 l, vec3 h) { vec3 d = max(h - l, vec3(0)); return d.x * d.y + d.y * d.z + d.z * d.x; }; float best = 1e30f; int cut = -1; for (int s = 1; s < B; s++) { vec3 l0(1e9f), h0(-1e9f), l1(1e9f), h1(-1e9f); u32 n0 = 0, n1 = 0; for (int i = 0; i < B; i++) if (b[i].n) { if (i < s) { l0 = min(l0, b[i].l); h0 = max(h0, b[i].h); n0 += b[i].n; } else { l1 = min(l1, b[i].l); h1 = max(h1, b[i].h); n1 += b[i].n; } } if (!n0 || !n1) continue; float q = area(l0, h0) * n0 + area(l1, h1) * n1; if (q < best) { best = q; cut = s; } }
      if (cut < 0) continue; auto m = std::partition(id.begin() + f, id.begin() + f + n, [&](u32 i) { return int((c[i][ax] - cl[ax]) * sc) < cut; }); u32 nl = u32(m - (id.begin() + f)); u32 ch0 = u32(nd.size()); nd.push_back({vec3(0), f, vec3(0), nl}); nd.push_back({vec3(0), f + nl, vec3(0), n - nl}); nd[k].first = ch0; nd[k].n = 0; st.push_back(ch0); st.push_back(ch0 + 1); }
    vec<Tri> o(N); for (size_t i = 0; i < N; i++) o[i] = t[id[i]]; t.swap(o);
  }
  float hit(vec3 o, vec3 d, float tm) const { // nearest hit distance, or tm
    if (nd.empty()) return tm; vec3 inv = 1.f / d; u32 st[64]; int sp = 0; st[sp++] = 0;
    while (sp) { const Node& k = nd[st[--sp]]; vec3 a = (k.lo - o) * inv, b = (k.hi - o) * inv, mn = min(a, b), mx = max(a, b); float t0 = std::max({mn.x, mn.y, mn.z, 0.f}), t1 = std::min({mx.x, mx.y, mx.z, tm}); if (!(t0 <= t1)) continue;
      if (!k.n) { if (sp < 62) { st[sp++] = k.first; st[sp++] = k.first + 1; } continue; }
      for (u32 i = k.first; i < k.first + k.n; i++) { const Tri& q = t[i]; vec3 p = cross(d, q.e2); float det = dot(q.e1, p); if (std::fabs(det) < 1e-9f) continue; float id = 1 / det; vec3 s = o - q.a; float u = dot(s, p) * id; if (u < 0 || u > 1) continue; vec3 r = cross(s, q.e1); float v = dot(d, r) * id; if (v < 0 || u + v > 1) continue; float h = dot(q.e2, r) * id; if (h > 1e-3f && h < tm) tm = h; } }
    return tm;
  }
};
static float aoAt(const Bvh& b, vec3 p, vec3 n, float far, float off, u32 seed) {
  constexpr int N = 56; n = normalize(n); vec3 t = normalize(std::fabs(n.y) < .9f ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0))), bt = cross(n, t); p += n * off; float s = 0; Rng r(seed); float j = r();
  for (int i = 0; i < N; i++) { float u = (i + .5f) / N, a = i * 2.39996f + j * TAU, q = std::sqrt(u); vec3 d = t * (std::cos(a) * q) + bt * (std::sin(a) * q) + n * std::sqrt(1 - u); float h = b.hit(p, d, far) / far; s += std::sqrt(h); } // sqrt: near occluders matter most
  return s / N;
}

void cookWorld(const str& pak, const str& bin) {
  World w; Rd r{readFile(pak)}; if (memcmp(r.b.data(), "TBR2", 4)) fatal("world.pak has the wrong header");
  auto& t = w.track; int n = t.n = r.I(); t.ds = r.F(); t.len = r.F(); t.turn = r.F(); for (float& v : t.sky) v = r.F(); for (float& v : t.hfb) v = r.F();
  for (auto* v : {&t.x, &t.z, &t.y, &t.h, &t.k, &t.g, &t.bank, &t.lanes, &t.gap}) *v = r.arr<float>(n); t.kind = r.arr<u8>(n);
  t.ramps.resize(r.I()); for (auto& e : t.ramps) { e.id = r.S(); e.s = r.F(); e.side = r.F(); e.w = r.F(); e.tp = r.F(); e.main = r.I(); } for (float& v : t.grid) v = r.F();
  w.sdfW = r.I(); w.sdfH = r.I(); w.sdf = r.arr<u8>(size_t(w.sdfW) * w.sdfH); w.noiseN = r.I(); w.noise = r.arr<u8>(size_t(w.noiseN) * w.noiseN * 4);
  w.tex.resize(r.I()); for (auto& x : w.tex) { x.flags = r.I(); x.rep = r.get<vec2>(); int m = r.I(); x.png = r.arr<u8>(m); }
  std::map<str, i32> KM{{"road", K_ROAD}, {"conc", K_CONC}, {"grass", K_GRASS}, {"glow", K_GLOW}, {"glowm", K_GLOW}, {"glowe", K_GLOW}, {"glowme", K_GLOW}, {"sign", K_SIGN}, {"ltext", K_LTEXT}, {"stay", K_STAY}, {"pylon", K_PYLON}, {"trop", K_TROP}, {"bolt", K_BOLT}, {"house", K_HOUSE}, {"fac", K_FAC}, {"bark", K_BARK}, {"net", K_NET}, {"tent", K_TENT}, {"wheelL", K_WHEELL}, {"coaster", K_COASTER}, {"flag", K_FLAG}, {"paint", K_PAINT}, {"glass", K_GLASS}, {"tail", K_TAIL}, {"head", K_HEAD}};
  w.mats.resize(r.I()); for (auto& m : w.mats) { str k = r.S(); m.kind = KM.count(k) ? KM[k] : k.starts_with("leaf") ? K_LEAF : k.starts_with("bird") ? K_BIRD : K_STD; m.flags = r.I(); m.color = r.V(); m.op = r.F(); m.rough = r.F(); m.metal = r.F(); m.emis = r.V(); m.ei = r.F(); m.alphaTest = r.F(); m.envI = r.F(); m.day = r.F(); m.pulse = r.F(); m.tex = r.I(); m.etex = r.I(); m.c1 = r.V(); m.c2 = r.V(); m.pat = r.I(); m.rep = m.tex >= 0 ? w.tex[m.tex].rep : vec2(1); if (k == "leafgrass") m.pat = 1; if (k == "leafmoss") m.pat = 2; }

  struct G { vec<Vtx> v; vec<vec4> x; vec<u32> i; vec<u32> lod[2]; int role = 0; }; vec<G> gs(r.I()); // role: 1 car, 2 leaf, 3 bark
  for (auto& g : gs) { int nv = r.I(), ni = r.I(), ex = r.I(); auto p = r.arr<vec3>(nv); auto nn = r.arr<i8>(nv * 4); auto c = r.arr<u8>(nv * 4); auto uv = r.arr<vec2>(nv); if (ex) g.x = r.arr<vec4>(nv); g.i = r.arr<u32>(ni); g.v.resize(nv); for (int i = 0; i < nv; i++) { g.v[i].p = p[i]; memcpy(g.v[i].n, &nn[i * 4], 4); memcpy(g.v[i].c, &c[i * 4], 4); g.v[i].c[3] = 255; g.v[i].uv = uv[i]; } }
  auto addInst = [&](const mat4& m, u32 col) { Inst q; mat4 T = transpose(m); for (int i = 0; i < 3; i++) q.r[i] = T[i]; q.col = col; w.inst.push_back(q); }; addInst(mat4(1), 0xffd5d5d5); // slot 0: identity, colour 1.0
  auto item = [&] { Item it{}; it.geo = r.I(); it.mat = r.I(); it.cast = r.I(); it.s = r.F(); it.far = r.F(); it.inst0 = i32(w.inst.size()); return it; };
  vec<mat4> first(gs.size(), mat4(0)); int ns = r.I(); for (int i = 0; i < ns; i++) { Item it = item(); mat4 m = r.M(); addInst(m, 0xffd5d5d5); it.instN = 1; if (first[it.geo][3][3] == 0) first[it.geo] = m; w.items.push_back(it); }
  int nin = r.I(); for (int i = 0; i < nin; i++) { Item it = item(); int c = it.instN = r.I(); auto m = r.arr<mat4>(c); auto k = r.arr<u32>(c); for (int j = 0; j < c; j++) addInst(m[j], k[j]); int kd = w.mats[it.mat].kind; gs[it.geo].role = kd == K_LEAF ? 2 : kd == K_BARK ? 3 : 0; w.items.push_back(it); }
  w.dyn.resize(r.I()); for (auto& d : w.dyn) { str k = r.S(); d.tag = k == "ship" ? 0 : k == "jet" ? 1 : k == "wheel" ? 2 : 3; d.idx = r.I(); d.geo = r.I(); d.mat = r.I(); r.I(); r.F(); r.F(); d.local = r.M(); d.parent = r.M(); d.scale = r.F(); }
  w.flocks.resize(r.I()); for (auto& f : w.flocks) { str k = r.S(); f.kind = k == "pel" ? 0 : k == "gull" ? 1 : 2; f.geo = r.I(); f.mat = r.I(); f.s0 = r.F(); f.s1 = r.F(); int m = r.I(); f.b = r.arr<Bird>(m); }
  w.cars.resize(r.I()); for (auto& c : w.cars) { c.name = r.S(); c.driver = r.S(); c.num = r.S(); c.color = r.V(); c.R = r.F(); c.half = r.F(); c.exY = r.F(); int m = r.I(); c.ex = r.arr<float>(m); for (int i = 0; i < 4; i++) { c.wheel[i] = r.V(); c.side[i] = r.F(); c.front[i] = r.F(); } c.parts.resize(r.I()); for (auto& p : c.parts) { p.wheel = r.I(); p.spin = r.I(); p.geo = r.I(); p.mat = r.I(); p.local = r.M(); gs[p.geo].role = 1; } }
  int nl = r.I(); w.lamps = r.arr<vec3>(nl); nl = r.I(); w.city = r.arr<vec3>(nl); w.cityCol = r.arr<vec3>(nl); w.plume = r.get<vec4>(); w.truist = r.V(); if (r.I() != 0x454e4421) fatal("world.pak: end marker missing, exporter and reader disagree");
  logf("read pak: %zu geometries", gs.size());

  /* weld identical vertices, optimise for the vertex cache, build LODs */
  parallelFor(gs.size(), [&](size_t k) { G& g = gs[k]; vec<u32> rm(g.v.size()); meshopt_Stream st[2] = {{g.v.data(), sizeof(Vtx), sizeof(Vtx)}, {g.x.data(), 16, 16}};
    size_t nv = meshopt_generateVertexRemapMulti(rm.data(), g.i.data(), g.i.size(), g.v.size(), st, g.x.empty() ? 1 : 2); vec<u32> I(g.i.size()); meshopt_remapIndexBuffer(I.data(), g.i.data(), g.i.size(), rm.data()); vec<Vtx> V(nv); meshopt_remapVertexBuffer(V.data(), g.v.data(), g.v.size(), sizeof(Vtx), rm.data()); if (!g.x.empty()) { vec<vec4> X(nv); meshopt_remapVertexBuffer(X.data(), g.x.data(), g.x.size(), 16, rm.data()); g.x.swap(X); } g.v.swap(V); g.i.swap(I);
    if (g.role == 2) { // foliage: drop whole cards and enlarge the survivors so the crown keeps its coverage
      vec<u32> par(g.v.size()); for (u32 i = 0; i < par.size(); i++) par[i] = i; std::function<u32(u32)> fd = [&](u32 a) { while (par[a] != a) a = par[a] = par[par[a]]; return a; }; for (size_t i = 0; i < g.i.size(); i += 3) { par[fd(g.i[i])] = fd(g.i[i + 1]); par[fd(g.i[i + 1])] = fd(g.i[i + 2]); }
      std::map<u32, vec<u32>> comp; for (size_t i = 0; i < g.i.size(); i += 3) for (int j = 0; j < 3; j++) comp[fd(g.i[i])].push_back(g.i[i + j]); vec<vec<u32>> C; for (auto& [a, b] : comp) C.push_back(b); Rng q(7); for (size_t i = C.size() - 1; i > 0; i--) std::swap(C[i], C[size_t(q() * (i + 1))]);
      for (int L = 0; L < 2; L++) { size_t kp = std::max<size_t>(3, size_t(C.size() * (L ? .2f : .45f))); kp = std::min(kp, C.size()); float sc = std::sqrt(float(C.size()) / kp) * .92f; for (size_t i = 0; i < kp; i++) { vec3 m(0); for (u32 v : C[i]) m += g.v[v].p / float(C[i].size()); std::map<u32, u32> mp; for (u32 v : C[i]) { if (!mp.count(v)) { Vtx nw = g.v[v]; nw.p = m + (nw.p - m) * sc; mp[v] = u32(g.v.size()); g.v.push_back(nw); } g.lod[L].push_back(mp[v]); } } } }
    else if (g.i.size() > 600 && g.x.empty()) for (int L = 0; L < 2; L++) { auto& o = g.lod[L]; o.resize(g.i.size()); size_t tgt = size_t(g.i.size() * (g.role == 1 ? (L ? .06f : .28f) : (L ? .15f : .4f))) / 3 * 3; float er = 0; o.resize(meshopt_simplify(o.data(), g.i.data(), g.i.size(), &g.v[0].p.x, g.v.size(), sizeof(Vtx), tgt, L ? .03f : .008f, 0, &er)); if (o.size() > g.i.size() * .85f) o.clear(); }
    meshopt_optimizeVertexCache(g.i.data(), g.i.data(), g.i.size(), g.v.size()); for (auto& o : g.lod) if (!o.empty()) meshopt_optimizeVertexCache(o.data(), o.data(), o.size(), g.v.size()); });

  /* ray-traced ambient occlusion: the static world as one scene, every car on its own patch of road */
  Bvh sc; for (auto& it : w.items) { int k = w.mats[it.mat].kind; if (it.instN != 1 || k == K_LEAF || k == K_NET || k == K_SIGN || k == K_LTEXT || k == K_GLOW || k == K_WHEELL) continue; auto& g = gs[it.geo]; const Inst& q = w.inst[it.inst0]; auto X = [&](u32 i) { vec4 p(g.v[g.i[i]].p, 1); return vec3(dot(q.r[0], p), dot(q.r[1], p), dot(q.r[2], p)); }; for (size_t i = 0; i < g.i.size(); i += 3) sc.add(X(u32(i)), X(u32(i + 1)), X(u32(i + 2))); }
  logf("AO scene: %zu triangles", sc.t.size()); sc.build();
  vec<char> isStat(gs.size(), 0); for (auto& it : w.items) if (it.instN == 1 && !isStat[it.geo] && gs[it.geo].role == 0) isStat[it.geo] = 1;
  parallelFor(gs.size(), [&](size_t k) { G& g = gs[k]; if (g.role == 2 || g.role == 1) return; mat4 m = first[k]; if (isStat[k] && m[3][3] != 0) { mat3 R(m); for (size_t i = 0; i < g.v.size(); i++) { auto& v = g.v[i]; vec3 N = R * vec3(v.n[0], v.n[1], v.n[2]); if (dot(N, N) < 1e-3f) continue; vec3 P = vec3(m * vec4(v.p, 1)); float a = aoAt(sc, P, N, 26, .09f, u32(i)); v.c[3] = u8(255 * clampv(a * 1.18f, .22f, 1.f)); } }
    else { Bvh b; for (size_t i = 0; i < g.i.size(); i += 3) b.add(g.v[g.i[i]].p, g.v[g.i[i + 1]].p, g.v[g.i[i + 2]].p); vec3 q(400, 0, 0), z(0, 0, 400); b.add(-q - z, q - z, q + z); b.add(-q - z, q + z, z - q); b.build(); for (size_t i = 0; i < g.v.size(); i++) { auto& v = g.v[i]; vec3 N(v.n[0], v.n[1], v.n[2]); if (dot(N, N) < 1) continue; v.c[3] = u8(255 * clampv(aoAt(b, v.p, N, 14, .06f, u32(i)) * 1.15f, .2f, 1.f)); } } });
  parallelFor(w.cars.size(), [&](size_t c) { auto& C = w.cars[c]; Bvh b; auto M = [&](const CarPart& p) { return p.wheel < 0 ? p.local : glm::translate(mat4(1), C.wheel[p.wheel]) * glm::rotate(mat4(1), C.side[p.wheel] < 0 ? PI : 0.f, vec3(0, 1, 0)) * p.local; };
    for (auto& p : C.parts) { int kd = w.mats[p.mat].kind; if (kd == K_GLASS) continue; mat4 m = M(p); auto& g = gs[p.geo]; auto& I = g.lod[0].empty() ? g.i : g.lod[0]; for (size_t i = 0; i < I.size(); i += 3) b.add(vec3(m * vec4(g.v[I[i]].p, 1)), vec3(m * vec4(g.v[I[i + 1]].p, 1)), vec3(m * vec4(g.v[I[i + 2]].p, 1))); } vec3 q(6, 0, 0), z(0, 0, 6); b.add(-q - z, q - z, q + z); b.add(-q - z, q + z, z - q); b.build();
    std::map<i32, bool> done; for (auto& p : C.parts) { if (done[p.geo] || gs[p.geo].v.empty()) continue; done[p.geo] = true; mat4 m = M(p); auto& g = gs[p.geo]; for (size_t i = 0; i < g.v.size(); i++) { auto& v = g.v[i]; vec3 N = mat3(m) * vec3(v.n[0], v.n[1], v.n[2]); if (dot(N, N) < 1) continue; v.c[3] = u8(255 * clampv(aoAt(b, vec3(m * vec4(v.p, 1)), N, 1.6f, .012f, u32(i)) * 1.12f, .12f, 1.f)); } } });
  logf("AO done");

  /* pack: geometry with extra attributes first, so the ext stream stays short */
  w.geos.resize(gs.size()); for (int pass = 0; pass < 2; pass++) for (size_t k = 0; k < gs.size(); k++) { G& g = gs[k]; if (g.x.empty() == (pass == 0)) continue; Geo& o = w.geos[k]; o.ext = !g.x.empty(); o.vbase = u32(w.vtx.size()); o.nv = u32(g.v.size()); vec3 lo(1e9f), hi(-1e9f); for (auto& v : g.v) { lo = min(lo, v.p); hi = max(hi, v.p); } o.c = (lo + hi) * .5f; o.r = 0; for (auto& v : g.v) o.r = std::max(o.r, length(v.p - o.c)); w.vtx.insert(w.vtx.end(), g.v.begin(), g.v.end()); w.ext.insert(w.ext.end(), g.x.begin(), g.x.end());
      auto put = [&](vec<u32>& I) { Lod l{u32(w.idx.size()), u32(I.size())}; w.idx.insert(w.idx.end(), I.begin(), I.end()); return l; }; o.lod[0] = put(g.i); o.lod[1] = g.lod[0].empty() ? o.lod[0] : put(g.lod[0]); o.lod[2] = g.lod[1].empty() ? o.lod[1] : put(g.lod[1]); }
  for (auto& it : w.items) { auto& g = w.geos[it.geo]; vec3 lo(1e9f), hi(-1e9f); for (int i = 0; i < it.instN; i++) { auto& q = w.inst[it.inst0 + i]; vec4 c(g.c, 1); vec3 p(dot(q.r[0], c), dot(q.r[1], c), dot(q.r[2], c)); float s = std::max({length(vec3(q.r[0])), length(vec3(q.r[1])), length(vec3(q.r[2]))}); lo = min(lo, p - g.r * s); hi = max(hi, p + g.r * s); } it.c = (lo + hi) * .5f; it.r = it.instN == 1 ? (hi.x - lo.x) * .5f : length(hi - lo) * .5f; }
  Ar a{true}; serial(a, w); if (!writeFile(bin, a.b.data(), a.b.size())) fatal("could not write %s", bin.c_str());
  size_t l0 = 0, l1 = 0, l2 = 0; for (auto& p : w.cars[0].parts) { auto& g = w.geos[p.geo]; l0 += g.lod[0].count / 3; l1 += g.lod[1].count / 3; l2 += g.lod[2].count / 3; }
  logf("cooked %s: %zu MB, %zu verts, %zu indices, car LODs %zu/%zu/%zu", bin.c_str(), a.b.size() >> 20, w.vtx.size(), w.idx.size(), l0, l1, l2);
}
