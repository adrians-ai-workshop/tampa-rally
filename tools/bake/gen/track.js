/* Track: arc-length sampling of the real centreline, road surface, barriers, bridges, exits. Distances in metres. */
(() => {
'use strict';
const TB = window.TB, T = THREE, G = TB.G, D = TB.D, { lerp, clamp, sstep } = TB, N = D.n, DS = D.ds, LEN = D.len, LW = 3.65;
const mod = (a, n) => ((a % n) + n) % n, wrap = s => mod(s, LEN);
const rel = (a, b) => { const d = mod(a - b, LEN); return d > LEN / 2 ? d - LEN : d; }; // signed distance a-b along the loop
/* headings + curvature from the shipped centreline */
const X = D.x, Z = D.z, Y = D.y, H = new Float64Array(N), K = new Float64Array(N), GR = new Float64Array(N), BK = new Float64Array(N);
for (let i = 0; i < N; i++) { const a = mod(i - 1, N), b = (i + 1) % N; let h = Math.atan2(X[b] - X[a], -(Z[b] - Z[a])); if (i) { while (h - H[i - 1] > Math.PI) h -= 2 * Math.PI; while (h - H[i - 1] < -Math.PI) h += 2 * Math.PI; } H[i] = h; GR[i] = (Y[b] - Y[a]) / (2 * DS); }
const TURN = Math.round((Math.atan2(X[1] - X[N - 1], -(Z[1] - Z[N - 1])) - H[N - 1]) / (2 * Math.PI)) * -2 * Math.PI; // total turning over the lap
{ const raw = new Float64Array(N); for (let i = 0; i < N; i++) { const a = H[mod(i - 1, N)] - (i === 0 ? TURN : 0), b = H[(i + 1) % N] + (i === N - 1 ? TURN : 0); raw[i] = (b - a) / (2 * DS); }
  const hf0 = Math.ceil(D.hfb[0] / DS), hf1 = Math.floor(D.hfb[1] / DS), W = 5; for (let i = 0; i < N; i++) { let s = 0; for (let j = -W; j <= W; j++) s += raw[mod(i + j, N)]; K[i] = i >= hf0 && i <= hf1 ? 0 : s / (2 * W + 1); }
  // the Howard Frankland is ruler-straight: one constant heading from abutment to abutment
  const hs = Math.atan2(X[hf1] - X[hf0], -(Z[hf1] - Z[hf0])); for (let i = hf0; i <= hf1; i++) H[i] = hs + Math.round((H[i] - hs) / (2 * Math.PI)) * 2 * Math.PI;
  for (let i = 0; i < N; i++) { let s = 0; for (let j = -8; j <= 8; j++) s += K[mod(i + j, N)]; BK[i] = clamp(s / 17 * 13, -.075, .075); } }
const li = (A, s) => { const f = wrap(s) / DS, i = Math.floor(f) % N, j = (i + 1) % N; return A[i] + (A[j] - A[i]) * (f - Math.floor(f)); };

/* exit ramps you can see and hit. left:true exits really are left exits (OSM geometry + AARoads) */
const EX = [ // match by position in the data so numbering follows FDOT's directional tables
  ['pierS', 0], ['pierN', 1], ['16', 3], ['17', 4], ['18', 5], ['20', 6], ['22', 7], ['23', 8], ['24', 9], ['25', 10], ['26A', 11], ['26B', 12], ['28', 13], ['30', 14], ['39', 15], ['39B', 16], ['40B', 17], ['41A', 18], ['42', 19], ['44', 20], ['45B', 21],
  ['4-1', 22], ['4-2', 23], ['4-3', 24], ['4-5', 25], ['4-6', 26], ['4-7', 27], ['4-9', 28], ['260', 29], ['257', 30], ['256', 31], ['254', 33], ['250', 34], ['246', 35], ['240B', 36], ['240A', 37], ['rest', 38], ['229', 39], ['228', 40], ['2', 41]]
  .map(([id, i]) => ({ id, s: D.exits[i].s, side: D.exits[i].side, main: id === '45B' || id === '4-9' || id === '228' }));
const ramps = []; for (const e of EX) { const p = ramps[ramps.length - 1]; e.ramp = !(p && p.side === e.side && e.s - p.s < 150) || e.main; if (e.ramp) ramps.push(e); }
const TAPER = 105, STOP = 15, WIDE = 5.6;
ramps.forEach(e => { e.w = e.main ? 9.5 : WIDE; e.tp = e.main ? 130 : TAPER; });
const extra = (s, side) => { let m = 0; for (const e of ramps) { if (e.side !== side) continue; const d = rel(s, e.s); if (d > -e.tp && d < STOP) m = Math.max(m, e.w * sstep(-e.tp, -22, d)); } return m; };
const blocked = (s, side) => { for (const e of ramps) if (e.side === side) { const d = rel(s, e.s); if (d >= STOP - .5 && d < STOP + 6) return e; } return null; };

const laneN = s => li(D.lanes, s), hw = s => { const n = laneN(s); return n * LW / 2 + lerp(3.4, 2.9, clamp((n - 2) / 2, 0, 1)); };
/* the opposing roadway: true centre-to-centre offset, pushed out only where our widened deck needs it. + = on our left */
const gapAt = (() => { const a = new Float64Array(N); for (let i = 0; i < N; i++) { const s = i * DS; let m = D.med[i]; const need = 2 * hw(s) + 1.7; if (Math.abs(m) > 26 || !(s > 3700 && s < 4020)) m = Math.max(Math.abs(m), need) * (m < 0 ? -1 : 1);
    for (const e of ramps) if (e.side < 0 && e.id !== '17') { const d = rel(s, e.s), q = sstep(-230, -90, d) * (1 - sstep(170, 380, d)); m = lerp(m, Math.max(m, e.main ? 74 : 46), q); } a[i] = m; }
  const b = new Float64Array(N); for (let i = 0; i < N; i++) { let t = 0; for (let j = -7; j <= 7; j++) t += a[mod(i + j, N)]; b[i] = t / 15; } return s => li(b, s); })();
const oppLift = s => { const g = Math.abs(gapAt(s)); return s > 3650 && s < 4080 ? 7.6 * (1 - sstep(16, 27, g)) : 0; };

const tr = TB.track = { LEN, N, DS, LW, mod, wrap, rel, ramps, EX, extra, blocked, laneN, hw, gapAt, oppLift, TAPER, STOP, sky: D.sky, hfb: D.hfb, K, H, TURN,
  h: s => { const f = wrap(s) / DS, i = Math.floor(f) % N, t = f - Math.floor(f); return i === N - 1 ? lerp(H[i], H[0] + TURN, t) : lerp(H[i], H[i + 1], t); },
  k: s => li(K, s), g: s => li(GR, s), y: s => li(Y, s), bank: s => li(BK, s), x: s => li(X, s), z: s => li(Z, s), kind: s => D.bridge[Math.floor(wrap(s) / DS) % N],
  limL: s => -(hw(s) + extra(s, -1)), limR: s => hw(s) + extra(s, 1),
  pos(s, d, up = 0, o = new T.Vector3()) { const h = this.h(s); return o.set(this.x(s) + Math.cos(h) * d, this.y(s) - (Math.abs(d) < 26 ? d : Math.sign(d) * 26) * this.bank(s) + up, this.z(s) + Math.sin(h) * d); } };
tr.sm = D.sky[1]; // mid main span

/* region character: used by scenery, lighting and signs. */
tr.zone = s => s < 560 ? 'manatee' : s < 2692 ? 'skyway' : s < 3420 ? 'causeway' : s < 4700 ? 'southstpete' : s < 5700 ? 'dtstpete' : s < 6700 ? 'stpete' : s < 7900 ? 'gateway' : s < 8516 ? 'causeway' : s < D.hfb[1] ? 'hfb' : s < 10900 ? 'westshore' : s < 11750 ? 'dttampa' : s < 12700 ? 'ybor' : s < 13450 ? 'eastampa' : s < 14900 ? 'fairgrounds' : s < 16300 ? 'brandon' : s < 18900 ? 'riverview' : s < 21000 ? 'southshore' : s < 23700 ? 'rural' : 'manatee';
tr.lit = s => { const z = tr.zone(wrap(s)); return z === 'rural' ? 0 : z === 'southshore' || z === 'riverview' ? .55 : 1; };
tr.urban = s => ['dtstpete', 'dttampa', 'westshore', 'ybor', 'stpete', 'southstpete'].includes(tr.zone(wrap(s)));

/* ---------------- materials ---------------- */
const roadMat = TB.std({ color: 0xffffff, roughness: .82, metalness: 0, envMapIntensity: .75 }, 'road', sh => {
  sh.vertexShader = sh.vertexShader.replace('/*VP*/', 'attribute vec4 aR; attribute vec2 aS; varying vec4 vR; varying vec2 vS;').replace('/*VM*/', 'vR=aR; vS=aS;');
  sh.fragmentShader = sh.fragmentShader.replace('/*FP*/', `varying vec4 vR; varying vec2 vS; float gW; float gWear;
    float ln(float d,float w){ float f=fwidth(vS.x); return smoothstep(w*.5+f*.8,w*.5-f*.5,abs(d))*clamp(w/(f*1.1),.35,1.); }`)
   .replace('#include <color_fragment>', `
    float d=vS.x, s=vS.y, lN=vR.x, conc=step(.5,vR.y), lit=vR.z, race=vR.w; float L0=-lN*${LW}*.5, R0=-L0; float x=(d-L0)/${LW};
    vec4 n1=texture2D(uNoise,vec2(d,s)*.021), n2=texture2D(uNoise,vec2(d*.23,s*.031)), n3=texture2D(uNoise,vec2(d,s)*.31);
    vec3 asp=mix(vec3(.082,.083,.087),vec3(.115,.114,.114),n1.r); asp*=.86+.30*n3.a; vec3 con=mix(vec3(.30,.29,.27),vec3(.37,.355,.33),n1.g)*(.86+.24*n3.a);
    vec3 c=mix(asp,con,conc);
    // wheel paths, oil line, transverse joints, longitudinal seams, repairs
    float inl=step(0.,x)*step(x,lN); float fx=fract(x); float wp=exp(-pow((abs(fx-.5)-.24)*8.,2.)); c*=1.-inl*wp*(.13+.17*n2.r); c*=1.-inl*exp(-pow((fx-.5)*9.,2.))*.10;
    { float g1=texture2D(uNoise,vec2(d,s)*1.9).a, g2=texture2D(uNoise,vec2(d*1.3,s)*.83).a; float nr=exp(-length(vWP-cameraPosition)/26.); c*=1.+(g1*.75+g2*.55-.62)*.55*nr; }
    float jt=mix(0.,1.,conc); float js=mod(s,mix(12.2,18.3,race)); float fs=fwidth(s); c*=1.-jt*.55*smoothstep(.07+fs,.0,min(js,abs(js-mix(12.2,18.3,race))))*clamp(.14/fs,0.,1.);
    float patchy=step(.80,texture2D(uNoise,floor(vec2(x*1.,s/17.))*.137).a)*(1.-conc)*inl; c*=1.-patchy*.20;
    float rub=smoothstep(.60,.9,texture2D(uNoise,vec2(d*.16+3.3,s*.0045)).b)*inl; c*=1.-rub*.30*smoothstep(.30,.7,n2.g);
    // markings
    float white=0., yel=0.; float dash=mod(s,12.19); float dm=smoothstep(-fs,fs,dash)*smoothstep(3.05+fs,3.05-fs,dash);
    float k=floor(x+.5); float isL=step(.5,k)*step(k,lN-.5); white=ln((x-k)*${LW},.15)*isL*dm;
    white=max(white,ln(d-R0,.17)); yel=ln(d-L0,.17);
    float worn=.70+.30*smoothstep(.18,.5,n3.g+n1.b*.4); c=mix(c,vec3(.80,.79,.75),white*worn); c=mix(c,vec3(.80,.50,.05),yel*worn);
    float sh=max(-x*${LW},(x-lN)*${LW}); float rs=mod(s,.30)/.30; c*=1.-.30*step(.25,sh)*step(sh,.66)*step(.45,rs)*clamp(.3/fs-.6,0.,1.)*(1.-conc);
    c=mix(c,c*vec3(.90,.88,.84),step(0.,sh)*.55);
    // raised pavement markers glow in the headlights
    float rp=mod(s+6.,12.19); float dotm=smoothstep(.075+fs*.55,.0,length(vec2((x-k)*${LW},rp-.1)*vec2(1.,.8)))*step(-.5,k)*step(k,lN+.5); vec3 rc=k<.5?vec3(1.,.62,.08):vec3(.95,.97,1.); c=mix(c,rc*.8,dotm*.8); gW=dotm; gWear=max(white,yel)*worn;
    diffuseColor.rgb=c;`)
   .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*mix(.86,1.08,texture2D(uNoise,vS*.05).g)-gWear*.18;')
   .replace('#include <emissivemap_fragment>', `
    float sp=mod(vS.y+27.5,55.)-27.5; float side=vS.x-(vR.x*${LW}*.5+4.); float pool=exp(-(sp*sp)/210.-pow((side+7.)/9.5,2.)); 
    vec3 lamp=mix(vec3(1.,.93,.80),vec3(1.,.72,.38),step(.5,vR.w-.0)*0.); totalEmissiveRadiance+=diffuseColor.rgb*lamp*pool*uNight*vR.z*1.25;
    float hd=length(vWP-cameraPosition); totalEmissiveRadiance+=(gW*(k<.5?vec3(1.,.55,.05):vec3(1.))*1.5+gWear*diffuseColor.rgb*.8)*uNight*exp(-hd/70.);`);
});
const conMat = TB.std({ color: 0xffffff, vertexColors: true, roughness: .86, side: T.DoubleSide }, 'conc', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float n=texture2D(uNoise,vec2(vWP.x+vWP.z,vWP.y*1.7)*.055).r, m=texture2D(uNoise,vec2(vWP.x-vWP.z,vWP.y*.35)*.17).g; diffuseColor.rgb*=.76+.34*n; diffuseColor.rgb*=1.-.16*smoothstep(.55,.85,m); }'); });
const steel = TB.std({ color: 0xa9b0b5, roughness: .42, metalness: .75, side: T.DoubleSide }), vc = TB.std({ vertexColors: true, roughness: .7 }, 'vc');
Object.assign(TB, { conMat, steel, vc, roadMat });
/* grass embankments share the terrain look */
TB.groundFrag = `
  vec2 q=vWP.xz; vec4 a=texture2D(uNoise,q*.0031), b=texture2D(uNoise,q*.037), e=texture2D(uNoise,q*.21);
  vec3 g=mix(vec3(.105,.150,.042),vec3(.205,.215,.075),smoothstep(.25,.75,a.r*.5+b.g*.5)); g=mix(g,vec3(.30,.26,.15),smoothstep(.62,.86,b.r)*.55); g*=.70+.55*e.a;`;
const grassMat = TB.lam({ color: 0xffffff, side: T.DoubleSide }, 'grass', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '{' + TB.groundFrag + ' diffuseColor.rgb=g; }'); });
TB.grassMat = grassMat;

/* ---------------- strip builder: sweep a cross-section along the track ---------------- */
const CH = 256; tr.CH = CH; tr.chunks = Math.ceil(LEN / CH);
class Acc { constructor() { this.p = []; this.n = []; this.i = []; this.c = []; this.r = []; this.s = []; this.v = 0; }
  sweep(s0, s1, prof, o = {}) { // prof(s) -> [[d,y,(r,g,b)|colour]...]; y relative to deck unless o.abs
    const st = o.step || DS, n = Math.max(1, Math.round((s1 - s0) / st)); const col = new T.Color(o.color || '#ffffff'); let m = 0;
    for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), P = prof(s), h = tr.h(s), cx = tr.x(s), cz = tr.z(s), by = tr.y(s), bk = o.flat ? 0 : tr.bank(s), ca = Math.cos(h), sa = Math.sin(h); m = P.length;
      for (let j = 0; j < m; j++) { const [d, y] = P[j]; this.p.push(cx + ca * d, o.abs && P[j][2] ? y : by + y - clamp(d, -26, 26) * bk, cz + sa * d); const q = P[Math.min(j + 1, m - 1)], w = P[Math.max(j - 1, 0)]; let nx = -(q[1] - w[1]), ny = q[0] - w[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (o.flip) { nx = -nx; ny = -ny; } this.n.push(ca * nx, ny, sa * nx); this.c.push(col.r, col.g, col.b);
        if (o.road) { const R = o.road(s); this.r.push(...R); this.s.push(o.lat ? o.lat(s, d) : d, s); } } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = this.v + i * m + j, b = a + 1, c = a + m, d = c + 1; o.flip ? this.i.push(a, c, b, b, c, d) : this.i.push(a, b, c, b, d, c); }
    this.v += (n + 1) * m; return this; }
  add(g) { g = g.index ? g : g; const P = g.attributes.position, N2 = g.attributes.normal, C = g.attributes.color, idx = g.index; for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N2.getX(i), N2.getY(i), N2.getZ(i)); C ? this.c.push(C.getX(i), C.getY(i), C.getZ(i)) : this.c.push(.62, .60, .56); } if (idx) for (let i = 0; i < idx.count; i++) this.i.push(this.v + idx.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(this.v + i); this.v += P.count; return this; }
  mesh(mat, cast, recv = true) { if (!this.v) return null; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); if (this.r.length) { g.setAttribute('aR', new T.Float32BufferAttribute(this.r, 4)); g.setAttribute('aS', new T.Float32BufferAttribute(this.s, 2)); } else g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); const m = new T.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = recv; return m; } }
TB.Acc = Acc;
/* place a local geometry (x right, y up, -z forward) at track coordinates */
tr.put = (g, s, d, y = 0, yaw = 0, abs = false) => { const p = tr.pos(s, d); return g.rotateY(-(tr.h(s) + yaw)).translate(p.x, (abs ? 0 : p.y) + y, p.z); };
tr.mat4 = (s, d, y = 0, yaw = 0, sc = 1, abs = false, o = new T.Matrix4()) => { const p = tr.pos(s, d); return o.compose(new T.Vector3(p.x, (abs ? 0 : p.y) + y, p.z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -(tr.h(s) + yaw)), new T.Vector3(sc, sc, sc)); };

const GND = 2.2, WATER = 0; tr.GND = GND;
const isSky = s => s > D.sky[0] - 40 && s < D.sky[2] + 40, mainSpan = s => Math.abs(rel(s, tr.sm)) < 372; tr.mainSpan = mainSpan;

tr.build = scene => {
  const root = tr.root = []; const con1 = '#b9b2a3', con2 = '#a59e90';
  for (let c = 0; c < tr.chunks; c++) {
    const s0 = c * CH, s1 = Math.min(LEN, s0 + CH), grp = new T.Group(), road = new Acc(), con = new Acc(), gr = new Acc(), st = new Acc();
    const cols = s => { const L = tr.limL(s), R = tr.limR(s); return [L - .05, lerp(L, R, .25), lerp(L, R, .5), lerp(L, R, .75), R + .05].map(d => [d, 0]); };
    const rd = race => s => [Math.round(laneN(s) * 2) / 2 >= 0 ? laneN(s) : 2, tr.kind(s) !== '0' ? 1 : 0, tr.lit(s), race];
    road.sweep(s0, s1, cols, { road: rd(1), flip: false });
    // opposing roadway (closed for the race)
    const ohw = s => hw(s); road.sweep(s0, s1, s => { const g = gapAt(s), w = ohw(s), l = oppLift(s); return [[-g - w, l], [-g, l + .02], [-g + w, l]]; }, { road: rd(0), lat: (s, d) => -(d + gapAt(s)), flat: true });
    // split the chunk into runs of deck / on-grade
    let a = s0; const runs = []; for (let s = s0 + DS; s <= s1 + .01; s += DS) if (s >= s1 - .01 || tr.kind(s) !== tr.kind(a + .1)) { runs.push([a, Math.min(s, s1), tr.kind(a + .1)]); a = s; }
    for (const [u, v, k] of runs) {
      if (v - u < .5) continue; const deck = k !== '0', parap = (sd, inner, off) => s => { const e = off ? off(s) : sd > 0 ? tr.limR(s) : -tr.limL(s); const o = sd * e; return inner ? [[o, 0], [o + sd * .06, .28], [o + sd * .17, .42], [o + sd * .22, 1.02], [o + sd * .42, 1.02], [o + sd * .42, -.05]] : [[o, 0], [o + sd * .05, .26], [o + sd * .16, .40], [o + sd * .20, .98], [o + sd * .42, .98], [o + sd * .42, -1.0], [o - sd * 1.6, -1.35]]; };
      if (deck) {
        con.sweep(u, v, parap(1, false), { color: con1, flip: true }); con.sweep(u, v, parap(-1, isSky((u + v) / 2) && mainSpan((u + v) / 2)), { color: con1 });
        // box girder soffits (single wide box on the Skyway main unit, twin decks elsewhere)
        if (mainSpan(u) && isSky(u)) con.sweep(u, v, s => { const g = gapAt(s), w = hw(s); return [[w + .1, -.7], [w - 2.6, -1.35], [w - 6.5, -4.3], [-g - w + 6.5, -4.3], [-g - w + 2.6, -1.35], [-g - w - .1, -.7]]; }, { color: con2, flat: true });
        else { con.sweep(u, v, s => { const w = hw(s); return [[tr.limR(s) + .1, -.7], [w - 2.2, -1.2], [w - 3.8, -2.7], [-w + 3.8, -2.7], [-w + 2.2, -1.2], [tr.limL(s) - .1, -.7]]; }, { color: con2, flat: true });
          con.sweep(u, v, s => { const w = hw(s), g = -gapAt(s), l = oppLift(s); return [[g + w + .1, l - .7], [g + w - 2.2, l - 1.2], [g + w - 3.8, l - 2.7], [g - w + 3.8, l - 2.7], [g - w + 2.2, l - 1.2], [g - w - .1, l - .7]]; }, { color: con2, flat: true }); }
        for (const q of [-1, 1]) con.sweep(u, v, s => { const o = -gapAt(s) + q * hw(s), l = oppLift(s); return [[o, l], [o + q * .16, l + .4], [o + q * .20, l + .98], [o + q * .42, l + .98], [o + q * .42, l - 1]]; }, { color: con1, flip: q > 0, flat: true });
      } else {
        // median barrier or wide grass median
        const wide = Math.abs(gapAt((u + v) / 2)) - 2 * hw((u + v) / 2) > 5, sg = gapAt((u + v) / 2) < 0 ? 1 : -1;
        const mid = s => { const g = -gapAt(s), l = oppLift(s); return sg < 0 ? [tr.limL(s), g + hw(s), l] : [tr.limR(s), g - hw(s), l]; };
        if (!wide) { con.sweep(u, v, s => { const o = (sg < 0 ? tr.limL(s) : tr.limR(s)); return [[o, 0], [o + sg * .06, .26], [o + sg * .20, .40], [o + sg * .24, 1.06], [o + sg * .46, 1.06], [o + sg * .50, .40], [o + sg * .66, .26], [o + sg * .70, 0]]; }, { color: con1, flip: sg > 0 }); gr.sweep(u, v, s => { const [p, q, l] = mid(s); return [[p, -.03], [q, l * 0 - .03]]; }, { flat: true, flip: sg < 0 }); }
        else { gr.sweep(u, v, s => { const [p, q] = mid(s), y = tr.y(s) - GND; return [[p, -.04], [p + sg * 2, -.10], [lerp(p, q, .5), -Math.min(1.1, y * .4)], [q - sg * 2, -.10], [q, -.04]]; }, { flip: sg < 0 }); }
        // outer slopes, both sides
        const outs = sg < 0 ? [[1, s => tr.limR(s)], [-1, s => gapAt(s) + hw(s)]] : [[-1, s => -tr.limL(s)], [1, s => -gapAt(s) + hw(s)]];
        for (const [sd, f] of outs) gr.sweep(u, v, s => { const o = f(s), y = Math.max(.2, tr.y(s) - GND + .15), l = Math.abs(oppLift(s)); return [[sd * o, -.04], [sd * (o + 1.6), -.10], [sd * (o + 2 + y * 2.1), -y], [sd * (o + 5 + y * 2.1), -y - .25]]; }, { flip: sd < 0 });
        // rails: concrete in the city, W-beam elsewhere
        const urb = tr.urban((u + v) / 2) && tr.zone(u) !== 'stpete';
        for (const sd of wide || sg > 0 ? [1, -1] : [1]) { if (!wide && sd === sg) continue; const lim = s => sd > 0 ? tr.limR(s) : -tr.limL(s);
          if (urb && sd > 0) con.sweep(u, v, s => { const o = sd * lim(s); return [[o, 0], [o + sd * .06, .28], [o + sd * .18, .42], [o + sd * .22, 1.02], [o + sd * .42, 1.02], [o + sd * .42, -.4]]; }, { color: con1, flip: sd > 0 });
          else { st.sweep(u, v, s => { const o = sd * (lim(s) + .12); return [[o, .46], [o - sd * .07, .52], [o - sd * .07, .56], [o, .61], [o, .65], [o - sd * .07, .70], [o - sd * .07, .74], [o, .80]]; }, { flip: sd > 0 }); for (let s = Math.ceil(u / 4) * 4; s < v; s += 4) st.add(tr.put(G.box(.10, .85, .14), s, sd * (lim(s) + .22), .36)); } }
      }
      // piers under decks
      if (deck) { const pitch = isSky(u) ? 44 : k === '2' ? 30 : 34; for (let s = Math.ceil(u / pitch) * pitch; s < v; s += pitch) {
        if (isSky(s) && Math.abs(rel(s, tr.sm)) < 300) continue; const base = k === '2' ? -3 : 1.5;
        for (const side of [0, 1]) { const d = side ? -gapAt(s) : 0, w = hw(s), top = tr.y(s) - 2.6 + (side ? oppLift(s) : 0), h = top - base; if (h < 1.5) continue;
          if (isSky(s)) { con.add(G.col(tr.put(G.box(3.4, h - 1.6, 2.6, 0, base + (h - 1.6) / 2, 0), s, d, 0, 0, true), con2)); con.add(G.col(tr.put(G.box(7.2, 1.7, 2.8, 0, top - .85, 0), s, d, 0, 0, true), con1)); con.add(G.col(tr.put(G.box(8.5, 2.6, 7, 0, .5, 0), s, d, 0, 0, true), '#8d877b')); }
          else { const n = w > 9 ? 3 : 2; for (let i = 0; i < n; i++) con.add(G.col(tr.put(G.cyl(.62, .62, h - 1.0, 10, (i - (n - 1) / 2) * (w * 1.25 / (n - .4)), base, 0), s, d, 0, 0, true), con2)); con.add(G.col(tr.put(G.box(w * 1.75, 1.2, 1.5, 0, top - .55, 0), s, d, 0, 0, true), con1)); } } } }
    }
    const shoot = [road.mesh(roadMat), con.mesh(conMat, true), gr.mesh(grassMat), st.mesh(steel, true)]; shoot.forEach(m => m && grp.add(m)); scene.add(grp); root.push(grp);
  }
  tr.buildRamps(scene);
};
/* ---------------- diverging ramps, gores, barricades ---------------- */
const barr = TB.tex(256, 64, (c, w, h) => { c.fillStyle = '#f5f2ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8501a'; for (let x = -64; x < w + 64; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 32, h); c.lineTo(x + 64, 0); c.lineTo(x + 32, 0); c.fill(); } });
tr.buildRamps = scene => {
  const bm = TB.std({ map: barr, roughness: .5, emissive: 0xffffff, emissiveMap: barr, emissiveIntensity: .10 }, 'mapem'), amber = TB.glow(0xff9a1a, 9, { day: .5 }), cone = TB.std({ vertexColors: true, roughness: .6 }, 'vc');
  tr.barriers = [];
  for (const e of ramps) { const grp = new T.Group(), sd = e.side, w = e.w - .6, L = e.main ? 330 : 150, rate = e.main ? 1 / 1500 : 1 / 620, road = new Acc(), con = new Acc(), gr = new Acc(), f = [], bx = [], am = [];
    // ramp centreline drifts away from the mainline, then settles to grade
    const s1 = e.s, off = s => { const t = Math.max(0, s - s1); return hw(s1) + .6 + w / 2 + .10 * t + t * t * rate; }, dk = tr.kind(s1 + 30) !== '0', drop = s => e.main ? 0 : -(tr.y(s) - GND - .4) * sstep(s1 + 10, s1 + L, s) * (dk ? .85 : 1);
    road.sweep(s1 + STOP - 1, s1 + L, s => { const o = off(s), y = drop(s); return [[sd * o - w / 2, y + .01], [sd * o, y + .02], [sd * o + w / 2, y + .01]]; }, { road: s => [e.main ? 2 : 1, dk ? 1 : 0, .8, 0], lat: (s, d) => d - sd * off(s), flat: true });
    for (const q of [-1, 1]) con.sweep(s1 + (q === sd ? STOP - 2 : 34), s1 + L, s => { const o = sd * off(s) + q * w / 2, y = drop(s); return [[o, y], [o + q * .16, y + .4], [o + q * .2, y + .95], [o + q * .4, y + .95], [o + q * .4, y - (dk ? 1.3 : .5)]]; }, { color: '#b9b2a3', flip: q > 0, flat: true });
    if (dk) { con.sweep(s1 + 12, s1 + L, s => { const o = sd * off(s), y = drop(s); return [[o + w / 2, y - .7], [o + w / 2 - 1.5, y - 1.9], [o - w / 2 + 1.5, y - 1.9], [o - w / 2, y - .7]]; }, { color: '#a59e90', flat: true });
      for (let s = s1 + 40; s < s1 + L; s += 34) { const top = tr.y(s) + drop(s) - 1.8; if (top > 3) con.add(G.col(tr.put(G.box(1.8, top + 1, 1.5, 0, top / 2 - .5, 0), s, sd * off(s), 0, 0, true), '#a59e90')); }
      con.sweep(s1 + 8, s1 + 36, s => { const a = sd * (hw(s) + .1), b = sd * (off(s) - w / 2 + .1); return [[Math.min(a, b), .015], [Math.max(a, b), .015]]; }, { color: '#8f8a7e', flat: true }); }
    else gr.sweep(s1 + 8, s1 + L, s => { const o = off(s), y = drop(s), a = sd * (hw(s) + .4), b = sd * (o - w / 2 - .2); return [[Math.min(a, b), (sd > 0 ? 0 : y) - .02], [Math.max(a, b), (sd > 0 ? y : 0) - .02]]; }, { flat: true }), gr.sweep(s1 + 8, s1 + L, s => { const o = off(s) + w / 2, y = drop(s), g = tr.y(s) - GND + y; return [[sd * (o + .3), y - .05], [sd * (o + 2 + g * 2), y - g - .05]]; }, { flat: true, flip: sd < 0 });
    // striped barricades, water barrels and flashing lamps fully across the closed pavement
    const S = s1 + STOP, x0 = hw(S) + .3, x1 = hw(S) + e.w + .1, wB = x1 - x0; tr.barriers.push({ e, S });
    for (const [ds, yy] of [[0, .55], [0, .92], [0, 1.29]]) bx.push(tr.put(new T.BoxGeometry(wB, .26, .06), S + ds, sd * (x0 + wB / 2), yy)); for (let x = x0 + .3; x < x1; x += 1.55) { f.push(G.col(tr.put(G.box(.09, 1.5, .09, 0, .75, 0), S + .07, sd * x), '#d9d5cb')); f.push(G.col(tr.put(G.box(.09, .09, 1.4, 0, .05, 0), S, sd * x), '#777')); am.push(tr.put(new T.SphereGeometry(.13, 10, 8), S, sd * x, 1.58)); }
    for (let i = 0; i < 9; i++) { const t = i / 8, s = lerp(s1 - 78, S - 8, t), d = lerp(hw(s) + .25, hw(s) + .5, t); const a = [G.col(G.cyl(.20, .035, .72, 10, 0, .04, 0), '#ff5a14'), G.col(G.cyl(.128, .09, .16, 10, 0, .34, 0), '#f6f3ea'), G.col(G.box(.42, .05, .42, 0, .025, 0), '#22252a')]; f.push(tr.put(G.merge(a), s, sd * d)); }
    // gore nose with impact attenuator
    for (let i = 0; i < 6; i++) { const row = i < 2 ? 1 : 2; for (let j = 0; j < row; j++) f.push(tr.put(G.merge([G.col(G.cyl(.42, .42, .95, 14), i % 2 ? '#e9b400' : '#1a1a1a'), G.col(G.cyl(.44, .44, .12, 14, 0, .5, 0), '#f2efe6')]), s1 + STOP + 6 + i * 1.05, sd * (hw(s1) + .75 + (j - (row - 1) / 2) * .95))); }
    [road.mesh(roadMat), con.mesh(conMat, true), gr.mesh(grassMat), new T.Mesh(G.merge(f), cone), new T.Mesh(G.merge(bx), bm), new T.Mesh(G.merge(am), amber)].forEach(m => { if (m) { m.receiveShadow = true; grp.add(m); } }); grp.children[3].castShadow = grp.children[4].castShadow = true;
    grp.userData.s = e.s; scene.add(grp); tr.root[Math.floor(e.s / CH)].userData.ramp = 1; e.grp = grp; }
};
/* distance-based chunk culling: everything registered with a track position is hidden when far away */
tr.reg = []; tr.addAt = (o, s, far = 2600) => { TB.scene.add(o); tr.reg.push({ o, s, far }); return o; };
tr.cull = (s, back = 420) => { const q = TB.lite ? .62 : 1; for (let i = 0; i < tr.root.length; i++) { const d = rel(i * CH + CH / 2, s); tr.root[i].visible = d > -back - 200 && d < 3000 * q || Math.abs(d) < 900; } for (const e of ramps) { const d = rel(e.s, s); e.grp.visible = d > -500 && d < 1500; } for (const r of tr.reg) { const d = rel(r.s, s); r.o.visible = d > -back - (r.far > 2700 ? r.far : 0) && d < (r.far > 2300 ? r.far : r.far * q); } };
})();
