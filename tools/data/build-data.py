"""Builds ../data.js from OpenStreetMap extracts (Overpass JSON) in the folder given as argv[1].

Real lat/lon -> local metres -> cartogram (1:5 base scale, smoothly magnified around the Skyway,
downtown St. Pete, downtown Tampa and the two big interchanges) -> smoothed arc-length centreline.
Every landmark, exit, overpass, coastline and building goes through the same warp.
Game axes: +x east, +z south, y up. Map data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, sys, os, collections, base64, io
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw

SRC = sys.argv[1]; OUT = sys.argv[2]
load = lambda n: json.load(open(os.path.join(SRC, n), encoding="utf8"))
LA0, LO0 = 27.80, -82.50
MX, MY = 111320 * math.cos(math.radians(LA0)), 110850
real = lambda lat, lon: np.array([(lon - LO0) * MX, -(lat - LA0) * MY])
BASE = 0.176
#        lat      lon       a    R(m)   what
LENS = [(27.6209, -82.6555, 4.7, 1500), # Skyway main span -> 1:1
        (27.9292, -82.5842, 1.2, 2600), # Howard Frankland
        (27.7690, -82.6560, 1.9, 1500), # Tropicana Field / I-175 / I-375
        (27.9590, -82.4570, 2.3, 1500), # downtown Tampa / Malfunction Junction
        (27.9960, -82.3310, 1.2, 1300), # I-4 / I-75
        (27.5900, -82.5170, 0.8, 1200)] # I-75 / I-275
LC = [(real(a, b), k, r) for a, b, k, r in LENS]
def warp(p):
    p = np.asarray(p, float); q = p.copy()
    for c, k, r in LC:
        d = p - c; q = q + k * d / (1 + (d ** 2).sum(-1, keepdims=True) / r ** 2)
    return q * BASE
ll = lambda lat, lon: warp(real(lat, lon))

# ---------------------------------------------------------------- centreline
roads = load("roads.json")["elements"]; route = load("route.json")
W = {e["id"]: e for e in roads if e["type"] == "way"}; J = {e["id"]: e for e in roads if e["type"] == "node"}
pos = {}
for w in W.values():
    for n, g in zip(w["nodes"], w["geometry"]): pos[n] = real(g["lat"], g["lon"])
start = next(i for i, (n, w) in enumerate(route) if "toll_gantry" in str(J.get(n, {}).get("tags", "")))
route = route[start:] + route[:start]
RP = np.array([pos[n] for n, w in route]); RT = [W[w]["tags"] for n, w in route]
GP = warp(RP); n = len(GP)
def lanes_of(t):
    v = t.get("lanes"); return int(v) if v else (2 if t["highway"] == "motorway_link" else 3)
seg = np.linalg.norm(np.roll(GP, -1, 0) - GP, axis=1); cum = np.concatenate([[0], np.cumsum(seg)]); L0 = cum[-1]
DS = 4.0; M = int(L0 / DS); u = np.arange(M) * L0 / M
wrap = np.vstack([GP, GP[:1]])
C = np.stack([np.interp(u, cum, wrap[:, k]) for k in (0, 1)], 1)
# tag i describes the edge i -> i+1
idx = np.clip(np.searchsorted(cum, u, "right") - 1, 0, n - 1)
bridge = np.array([RT[i].get("bridge", "no") != "no" for i in idx]); link = np.array([RT[i]["highway"] == "motorway_link" for i in idx])
lanes = np.array([lanes_of(RT[i]) for i in idx], float)

def near_i(P, lat, lon): return int(np.argmin(((P - ll(lat, lon)) ** 2).sum(1)))
def straighten(P, a, b, ext):
    """collinear samples between two lat/lon anchors (circular index range)"""
    i, j = near_i(P, *a), near_i(P, *b); A, B = P[i].copy(), P[j].copy(); e = (B - A) / np.linalg.norm(B - A) * ext
    A, B = A - e, B + e; i = int(np.argmin(((P - A) ** 2).sum(1))); j = int(np.argmin(((P - B) ** 2).sum(1)))
    k = (j - i) % len(P); f = np.linspace(0, 1, k + 1)[:, None]; P[(i + np.arange(k + 1)) % len(P)] = A * (1 - f) + B * f
HFB = ((27.9217, -82.6055), (27.9365, -82.5632)); SKY = ((27.6085, -82.6441), (27.6330, -82.6644))   # real abutments / cable-stayed unit
straighten(C, *SKY, 0); straighten(C, *HFB, 200)
def smooth(a, m): return nd.gaussian_filter1d(a, m / DS, axis=0, mode="wrap")
C = smooth(C, 62)
def resample(P, *cols):
    d = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1); c = np.concatenate([[0], np.cumsum(d)]); m = round(c[-1] / DS); uu = np.arange(m) * c[-1] / m
    f = lambda a: np.interp(uu, c, np.append(a, a[0]))
    return np.stack([f(P[:, 0]), f(P[:, 1])], 1), [f(np.asarray(k, float)) for k in cols], c[-1] / m, m
C, (bridge, link, lanes), DS2, M = resample(C, bridge, link, lanes)
S = np.arange(M) * DS2; LEN = M * DS2
bridge = bridge > .5; link = link > .5
T = np.roll(C, -1, 0) - np.roll(C, 1, 0); HD = np.unwrap(np.arctan2(T[:, 0], -T[:, 1]))
K = (np.roll(HD, -1) - np.roll(HD, 1)); K = (K + math.pi) % (2 * math.pi) - math.pi; K = K / (2 * DS2)
sof = lambda p: S[int(np.argmin(((C - p) ** 2).sum(1)))]
def sl(lat, lon): return float(sof(ll(lat, lon)))
def lat_off(p):
    i = int(np.argmin(((C - p) ** 2).sum(1))); d = p - C[i]; h = HD[i]; return S[i], float(d[0] * math.cos(h) + d[1] * math.sin(h)), i
print("lap", LEN, "min radius", 1 / np.abs(K).max(), "real km", np.linalg.norm(np.roll(RP, -1, 0) - RP, axis=1).sum() / 1000)

# ---------------------------------------------------------------- real median width (carriageway centre to centre)
same = {"I 275": [], "I 4": [], "I 75": []}
used = {w for _, w in route}
for w in W.values():
    r = w["tags"].get("ref", "")
    if w["id"] in used or w["tags"]["highway"] != "motorway" or "xpress" in w["tags"].get("name", ""): continue
    for k in same:
        if r.split(";")[0] == k: same[k] += [pos[x] for x in w["nodes"]] + [(pos[a] + pos[b]) / 2 for a, b in zip(w["nodes"], w["nodes"][1:])]
same = {k: np.array(v) for k, v in same.items()}
med_n = []
for i, (nn, w) in enumerate(route):
    k = RT[i].get("ref", "").split(";")[0]; h = RP[(i + 1) % n] - RP[i - 1]; h = h / np.linalg.norm(h); left = np.array([h[1], -h[0]]); m = np.nan
    if k in same:
        d = same[k] - RP[i]; al = d @ h; la = d @ left; ok = (np.abs(al) < 80) & (np.abs(la) > 8) & (np.abs(la) < 160)
        if ok.any(): m = la[ok][np.abs(la[ok]).argmin()]   # negative: the other roadway runs on our right (Exit 17 to 47th Ave S)
    med_n.append(m)
med_n = np.array(med_n); good = ~np.isnan(med_n)
sn = np.array([sof(p) for p in GP]); o = np.argsort(sn[good]); med = np.interp(S, sn[good][o], med_n[good][o]); swap = nd.median_filter((med < 0).astype(float), 21, mode="wrap") > .5; swap &= (S > sl(27.700, -82.6792)) & (S < sl(27.745, -82.6764))
med = np.clip(np.abs(med), 17, 62) * np.where(swap, -1, 1); med = smooth(nd.median_filter(med, 25, mode="wrap"), 34)
print("roadways swapped", S[swap][[0, -1]] if swap.any() else None)

# ---------------------------------------------------------------- elevation
over = load("over.json")["elements"] if os.path.exists(os.path.join(SRC, "over.json")) else []
crossings = []
for w in over:
    if w["id"] in used: continue
    P = np.array([real(g["lat"], g["lon"]) for g in w["geometry"]]); t = w["tags"]
    for a, b in zip(P, P[1:]):
        c = (a + b) / 2; 
        near = np.where(((RP - c) ** 2).sum(1) < 900 ** 2)[0]
        for i in near:
            p, q = RP[i], RP[(i + 1) % n]; r = b - a; s = q - p; den = r[0] * s[1] - r[1] * s[0]
            if abs(den) < 1e-6: continue
            tt = ((p - a)[0] * s[1] - (p - a)[1] * s[0]) / den; uu = ((p - a)[0] * r[1] - (p - a)[1] * r[0]) / den
            if 0 <= tt <= 1 and 0 <= uu < 1:
                x = a + r * tt; ang = math.atan2(r[0], -r[1]) - math.atan2(s[0], -s[1]); ang = (ang + math.pi / 2) % math.pi - math.pi / 2
                if abs(ang) < .35: continue
                crossings.append(dict(s=float(sof(warp(x))), name=t.get("name") or t.get("ref") or "", ang=ang, hw=t["highway"], ref=t.get("ref", ""), lanes=int(t.get("lanes", 2)), layer=int(t.get("layer", 1)), rl=int(RT[i].get("layer", 0) or 0), rb=RT[i].get("bridge", "no") != "no"))
over_x = [c for c in crossings if c["layer"] > c["rl"]]
over_x.sort(key=lambda c: c["s"]); keep = []
for c in over_x:
    if keep and c["s"] - keep[-1]["s"] < 30:
        if (c["lanes"], len(c["name"])) > (keep[-1]["lanes"], len(keep[-1]["name"])): keep[-1] = c
        continue
    keep.append(c)
over_x = keep
# coastline mask first: which bridge stations sit over open water
GX0, GX1, GZ0, GZ1 = None, None, None, None
lo = C.min(0) - 1500; hi = C.max(0) + 1500; PX = 8.0
gw, gh = int((hi[0] - lo[0]) / PX), int((hi[1] - lo[1]) / PX)
SS = 2; im = Image.new("L", (gw * SS, gh * SS), 0); dr = ImageDraw.Draw(im); lines = []
tp = lambda P: [tuple(v) for v in ((P - lo) / PX * SS)]
for w in load("coast.json")["elements"]:
    P = np.array([real(g["lat"], g["lon"]) for g in w["geometry"]]); Q = warp(P); lines.append(Q); dr.line(tp(Q), fill=255, width=1)
A = np.array(im) > 0; lab, nl = nd.label(~A); vote = collections.Counter(); H, Wd = A.shape
for Q in lines:
    q = (Q - lo) / PX * SS; d = np.diff(q, axis=0); m = (q[1:] + q[:-1]) / 2; ln = np.hypot(*d.T) + 1e-9
    nx, ny = d[:, 1] / ln, -d[:, 0] / ln   # left of travel in image space (y down) = land
    for sg in (1, -1):
        x = (m[:, 0] + sg * nx * 2.2).round().astype(int); y = (m[:, 1] + sg * ny * 2.2).round().astype(int); ok = (x >= 0) & (y >= 0) & (x < Wd) & (y < H)
        for l, wt in zip(lab[y[ok], x[ok]], ln[ok]): vote[l] += sg * wt
land = np.zeros(nl + 1, bool)
for l in range(1, nl + 1): land[l] = vote.get(l, 0) > 0
LM = land[lab]; LM[A] = nd.binary_dilation(LM, iterations=1)[A]
if os.path.exists(os.path.join(SRC, "rivers.json")):
    im2 = Image.new("L", (gw * SS, gh * SS), 0); d2 = ImageDraw.Draw(im2)
    for e in load("rivers.json")["elements"]:
        t = e["tags"]
        if e["type"] == "way" and "waterway" in t:
            Q = warp(np.array([real(g["lat"], g["lon"]) for g in e["geometry"]])); d2.line(tp(Q), fill=255, width=6 if t["waterway"] == "river" else 4, joint="curve")
        geos = [e["geometry"]] if e["type"] == "way" and "natural" in t else [m["geometry"] for m in e.get("members", []) if m.get("role") == "outer" and "geometry" in m]
        for g in geos:
            Q = warp(np.array([real(x["lat"], x["lon"]) for x in g]))
            if len(Q) > 3 and np.allclose(Q[0], Q[-1]): d2.polygon(tp(Q), fill=255)
            elif len(Q) > 1: d2.line(tp(Q), fill=255, width=4)
    LM &= ~(np.array(im2) > 0)
def sample(mask, P):
    q = ((P - lo) / PX * SS).round().astype(int); return mask[np.clip(q[:, 1], 0, H - 1), np.clip(q[:, 0], 0, Wd - 1)]
wet = (~sample(LM, C)) & bridge
wet = nd.binary_closing(np.tile(wet, 3), iterations=6)[M:2 * M]; bridge |= wet
riv = (~sample(LM, C)) & (S > 11000); wet |= nd.binary_dilation(riv, iterations=14); bridge |= wet   # river crossings always get a bridge
sHF = (sl(*HFB[0]), sl(*HFB[1])); hf = (S > sHF[0]) & (S < sHF[1]); wet |= hf; bridge |= hf
sk = (S > sl(27.5985, -82.6352)) & (S < sl(27.6424, -82.6712)); wet |= sk; bridge |= sk
sky0, sky1 = sl(27.5985, -82.6352), sl(27.6424, -82.6712)
GROUND = 2.6
el = np.where(bridge & ~wet, 8.6, GROUND); el[wet] = 6.2
short = nd.label(bridge)[0]
# short overpass decks still need a real hump
el = np.maximum(el, nd.maximum_filter1d(np.where(bridge & ~wet, 8.6, 0), 3, mode="wrap"))
sm = sl(27.6209, -82.6555)      # mid main span
def bump(s0, h, half, crest):    # constant-grade ramps with a parabolic crest
    d = np.abs((S - s0 + LEN / 2) % LEN - LEN / 2); g = h / (half - crest / 2)
    return np.where(d < crest, h - g * d ** 2 / (2 * crest), np.maximum(0, h - g * (d - crest / 2)))
el = smooth(el, 34)
skyb = (S > sky0 - 60) & (S < sky1 + 60)
half = 1060
el = np.maximum(el, smooth(7 + bump(sm, 57.5, half, 170), 24) * (np.abs(S - sm) < half + 80))
mid = sum(sHF) / 2
el = np.maximum(el, (6.2 + smooth(bump(mid, 10.5, 420, 160), 20)) * hf)
el = smooth(el, 16)
gr = np.gradient(el, DS2)
print("skyway crest", el.max(), "at", S[el.argmax()], "span", sky0, sky1, "half", half, "peak grade %.2f%%" % (np.abs(gr).max() * 100))
hfC = C[hf]; a, b = hfC[0], hfC[-1]; nrm = np.array([-(b - a)[1], (b - a)[0]]) / np.linalg.norm(b - a)
for i in np.where(np.abs(gr) > .062)[0][::6]: print("   steep", round(S[i]), round(gr[i] * 100, 1), round(el[i], 1))
print("HFB length", np.linalg.norm(b - a), "max deviation from chord (m)", np.abs((hfC - a) @ nrm).max(), "max |k|", np.abs(K[hf]).max())

# ---------------------------------------------------------------- lanes
lanes = np.clip(lanes, 2, 5); lanes = nd.median_filter(lanes, 21, mode="wrap"); lanes[(S > sky0 - 200) & (S < sky1)] = 2; lanes[hf] = 4
lanes = smooth(np.where(link, np.maximum(lanes, 2), lanes), 14)

# ---------------------------------------------------------------- exits
exits = []; seen = set()
for i, (nn, w) in enumerate(route):
    t = J.get(nn, {}).get("tags", {})
    if t.get("highway") != "motorway_junction": continue
    # leaving ramp geometry decides the side
    side = 1; dest = ""; br = [x for x in W.values() if nn in x["nodes"][:-1] and x["id"] not in used]
    if br:
        x = br[0]; dn = lambda P: np.vstack([np.linspace(p, q, max(2, int(np.linalg.norm(q - p) / 4))) for p, q in zip(P, P[1:])])
        rp = dn(RP[np.arange(i, i + 40) % n]); lp = dn(np.array([pos[q] for q in x["nodes"][x["nodes"].index(nn):]])); lp = lp[np.linalg.norm(lp - lp[0], axis=1) < 110][3:]
        o = [np.cross(np.append(rp[min(k + 2, len(rp) - 1)] - rp[max(k - 2, 0)], 0), np.append(p - rp[k], 0))[2] for p in lp for k in [int(((rp - p) ** 2).sum(1).argmin())]]
        side = 1 if np.sum(o) > 0 else -1; dest = x["tags"].get("destination", "") + "|" + x["tags"].get("destination:ref", "")
    s, _, _ = lat_off(GP[i]); exits.append(dict(s=round(float(s), 1), ref=t.get("ref", ""), side=side, dest=dest))
for e in exits: print("  exit", e)

# ---------------------------------------------------------------- write land mask as an 8-bit signed distance field
keepland = ~wet
yy = ((C[keepland] - lo) / PX * SS)
rm = Image.new("L", (gw * SS, gh * SS), 0); d3 = ImageDraw.Draw(rm)
for x, y in yy: r = 34 / PX * SS; d3.ellipse((x - r, y - r, x + r, y + r), fill=255)
RL = np.array(rm) > 0
# keep natural water visible right beside bridges, but give every on-grade station real ground
LM = LM | RL
sq = (C[sk] - lo) / PX * SS; isl = Image.new("L", LM.shape[::-1], 0); d4 = ImageDraw.Draw(isl)
for x, y in sq[25:-25]: r = 90 / PX * SS; d4.ellipse((x - r, y - r, x + r, y + r), fill=255)
LM &= ~(np.array(isl) > 0)
sd = (nd.distance_transform_edt(LM) - nd.distance_transform_edt(~LM)) * PX / SS
sd = nd.zoom(sd, 1 / SS, order=1)[:gh, :gw]; enc = np.clip(sd / 128 * 127 + 128, 0, 255).astype(np.uint8)
buf = io.BytesIO(); Image.fromarray(enc).save(buf, "PNG", optimize=True); sdf = base64.b64encode(buf.getvalue()).decode()
vis = np.stack([enc] * 3, -1); vis[enc < 128] = (30, 90, 140); vis[enc >= 128] = (150, 170, 120); vi = Image.fromarray(vis); dv = ImageDraw.Draw(vi)
for i in range(M): x, y = (C[i] - lo) / PX; c = (255, 60, 0) if not bridge[i] else (0, 255, 255) if wet[i] else (255, 230, 0); dv.ellipse((x - 1.5, y - 1.5, x + 1.5, y + 1.5), fill=c)
vi.save(os.path.join(SRC, "map.png"))

# ---------------------------------------------------------------- landmarks
P = dict(trop=(27.7682, -82.6534), truist=(27.9474, -82.4571), rayjay=(27.9759, -82.5033), tpa=(27.9775, -82.5340), hardrock=(27.9936, -82.3710), amph=(27.9893, -82.3625), pier=(27.7735, -82.6218),
  busch=(28.0370, -82.4195), bigbend=(27.7950, -82.4030), ybor=(27.9606, -82.4383), brandonmall=(27.9330, -82.3270), arena=(27.9427, -82.4519), minaret=(27.9459, -82.4645), port=(27.9440, -82.4450), skypierN=(27.6560, -82.6800), skypierS=(27.5900, -82.6240), stpdt=(27.7715, -82.6370), tampadt=(27.9480, -82.4585), westshore=(27.9510, -82.5230), ikea=(27.9525, -82.4335))
lm = {}
for k, (a, b) in P.items():
    p = ll(a, b); s, d, i = lat_off(p); lm[k] = [round(float(p[0]), 1), round(float(p[1]), 1), round(float(s), 1), round(d, 1)]
    rp = real(a, b); lm[k] += [round(float(np.linalg.norm(RP - rp, axis=1).min()), 0)]
for k, v in lm.items(): print("  lm", k, v)

# ---------------------------------------------------------------- downtown buildings, real footprints and heights (metres, local to an anchor)
def num(v):
    try: return float(str(v).split()[0].replace("'", "").split(";")[0]) * (0.3048 if ("'" in str(v) or "ft" in str(v)) else 1)
    except Exception: return 0
clusters = {}
def cluster(name, box, anchor, hmin, maxn):
    out = []
    ax = real(*anchor)
    for e in load("bld.json")["elements"]:
        if e["type"] != "way": continue
        g = e["geometry"]; la = sum(p["lat"] for p in g) / len(g); lo_ = sum(p["lon"] for p in g) / len(g)
        if not (box[0] < la < box[2] and box[1] < lo_ < box[3]): continue
        t = e["tags"]; h = num(t.get("height", 0)) or num(t.get("building:levels", 0)) * 3.6
        if h < hmin: continue
        Q = np.array([real(p["lat"], p["lon"]) for p in g[:-1]]) - ax
        keep = [Q[0]]
        for q in Q[1:]:
            if np.linalg.norm(q - keep[-1]) > 3: keep.append(q)
        if len(keep) > 3:   # drop near-collinear points
            k2 = []
            for i in range(len(keep)):
                a, b, c = keep[i - 1], keep[i], keep[(i + 1) % len(keep)]; cr = abs((b - a)[0] * (c - b)[1] - (b - a)[1] * (c - b)[0]) / (np.linalg.norm(c - a) + 1e-6)
                if cr > .8: k2.append(b)
            keep = k2
        if len(keep) < 3: continue
        out.append((h, t.get("name", ""), [round(float(v), 1) for q in keep for v in q]))
    out.sort(key=lambda x: -x[0]); clusters[name] = dict(anchor=[round(float(v), 1) for v in warp(ax)], b=[[round(h, 1), nm, pts] for h, nm, pts in out[:maxn]])
    print(name, len(out), [(round(h), nm) for h, nm, _ in out[:26]])
cluster("tampa", (27.935, -82.472, 27.962, -82.437), (27.9560, -82.4600), 14, 230)
cluster("stpete", (27.762, -82.660, 27.782, -82.622), (27.7700, -82.6480), 14, 190)
cluster("westshore", (27.940, -82.545, 27.968, -82.500), (27.9500, -82.5230), 14, 90)

q = lambda a, k: [round(float(v), k) for v in a]
D = dict(len=round(LEN, 3), n=M, ds=DS2, x=q(C[:, 0], 2), z=q(C[:, 1], 2), y=q(el, 2), lanes=q(lanes, 2), med=q(med, 1), bridge="".join("2" if w else "1" if b else "0" for w, b in zip(wet, bridge)),
  sky=[sky0, sm, sky1], hfb=[float(v) for v in sHF], exits=exits, over=[dict(s=round(c["s"], 1), name=c["name"], ang=round(c["ang"], 2), hw=c["hw"], ref=c["ref"], lanes=c["lanes"]) for c in over_x],
  lm=lm, clusters=clusters, grid=[float(lo[0]), float(lo[1]), gw * PX, gh * PX, gw, gh])
js = "// Generated by tools/build-data.py. Map data (c) OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright)\nwindow.TBDATA=" + json.dumps(D, separators=(",", ":")) + ";\nwindow.TBDATA.sdf='data:image/png;base64," + sdf + "';\n"
open(OUT, "w", encoding="utf8").write(js); print("wrote", len(js) // 1024, "KB", "overpasses", len(over_x), [(round(c["s"]), c["name"]) for c in over_x])
