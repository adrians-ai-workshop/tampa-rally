/* Procedural race cars. Bodies are lofted from cross-sections with real wheel openings; -Z is forward. */
(() => {
'use strict';
const TB = window.TB, T = THREE, G = TB.G, { lerp, clamp } = TB;
/* monotone-ish cubic through [z, value] stations */
const crv = p => z => {
  const n = p.length; if (z <= p[0][0]) return p[0][1]; if (z >= p[n - 1][0]) return p[n - 1][1];
  let i = 0; while (z > p[i + 1][0]) i++; const [x0, y0] = p[i], [x1, y1] = p[i + 1], h = x1 - x0, t = (z - x0) / h;
  const sl = k => { if (k <= 0 || k >= n - 1) return 0; const a = (p[k][1] - p[k - 1][1]) / (p[k][0] - p[k - 1][0]), b = (p[k + 1][1] - p[k][1]) / (p[k + 1][0] - p[k][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * sl(i) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * sl(i + 1); };

const SHAPES = {
  gt: { L: 4.62, fa: -1.40, ra: 1.32, R: .345, W: 1.00,
    w: [[-2.31, .80], [-2.05, .905], [-1.4, .975], [-.6, .935], [.35, .945], [1.3, 1.03], [1.95, .995], [2.31, .93]],
    hood: [[-2.31, .50], [-2.0, .60], [-1.4, .725], [-.75, .815], [0, .84], [.9, .86], [1.6, .90], [2.12, .925], [2.31, .90]],
    sh: [[-2.31, .47], [-2.0, .60], [-1.4, .775], [-.8, .76], [.1, .775], [.8, .845], [1.35, .915], [2.0, .885], [2.31, .84]],
    roof: { z0: -.82, z1: 1.98, zp: .12, h: 1.215, base: .80, wb: .80, wr: .555, rw: [.03, .30], sw: [.17, .66], bw: [.62, .93], fade: .58 }, wing: { y: 1.17, z: 2.05, w: .93, c: .30 } },
  muscle: { L: 4.80, fa: -1.52, ra: 1.36, R: .36, W: 1.01,
    w: [[-2.40, .87], [-2.2, .955], [-1.5, .985], [-.5, .955], [.4, .965], [1.35, 1.03], [2.1, 1.0], [2.40, .95]],
    hood: [[-2.40, .68], [-2.2, .77], [-1.5, .86], [-.7, .905], [0, .91], [1.0, .93], [1.7, .97], [2.25, .985], [2.40, .95]],
    sh: [[-2.40, .66], [-2.2, .77], [-1.5, .855], [-.7, .84], [.2, .85], [.95, .925], [1.45, .96], [2.1, .94], [2.40, .90]],
    roof: { z0: -.62, z1: 1.92, zp: .32, h: 1.335, base: .88, wb: .81, wr: .58, rw: [.03, .27], sw: [.16, .62], bw: [.63, .93], fade: .56 }, wing: { y: 1.12, z: 2.18, w: .90, c: .24, duck: 1 } },
  wedge: { L: 4.50, fa: -1.36, ra: 1.34, R: .35, W: 1.02,
    w: [[-2.25, .84], [-2.0, .93], [-1.36, .98], [-.6, .92], [.3, .955], [1.25, 1.05], [1.9, 1.02], [2.25, .96]],
    hood: [[-2.25, .40], [-1.9, .50], [-1.36, .625], [-1.0, .70], [-.2, .76], [.7, .83], [1.5, .90], [2.05, .925], [2.25, .89]],
    sh: [[-2.25, .39], [-1.95, .53], [-1.36, .735], [-.8, .705], [.1, .76], [.7, .85], [1.34, .93], [1.95, .895], [2.25, .85]],
    roof: { z0: -1.18, z1: 1.85, zp: -.10, h: 1.135, base: .74, wb: .78, wr: .53, rw: [.03, .34], sw: [.20, .60], bw: [.66, .90], fade: .52 }, wing: { y: 1.22, z: 1.98, w: .98, c: .34 } },
  rally: { L: 4.18, fa: -1.30, ra: 1.24, R: .345, W: .98,
    w: [[-2.09, .84], [-1.88, .93], [-1.3, .985], [-.5, .925], [.4, .93], [1.24, 1.01], [1.8, .975], [2.09, .91]],
    hood: [[-2.09, .64], [-1.88, .74], [-1.3, .85], [-.75, .93], [0, .95], [1.0, .96], [1.7, .97], [2.09, .95]],
    sh: [[-2.09, .62], [-1.88, .73], [-1.3, .855], [-.7, .86], [.2, .89], [.8, .93], [1.3, .965], [1.8, .95], [2.09, .92]],
    roof: { z0: -.88, z1: 2.02, zp: .35, h: 1.415, base: .90, wb: .80, wr: .59, rw: [.03, .27], sw: [.16, .80], bw: [.80, .97], fade: .80 }, wing: { y: 1.45, z: 1.92, w: .72, c: .30, roof: 1 } }
};

const plate = (() => { let t; return () => t || (t = TB.tex(256, 128, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fffdf4'); g.addColorStop(1, '#f4f7ec'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#1c6b3a'; c.textAlign = 'center'; c.font = '800 22px "Saira XC",sans-serif'; c.fillText('MYFLORIDA.COM', w / 2, 22);
  c.fillStyle = '#f58a1f'; c.beginPath(); c.arc(w / 2 - 9, 66, 20, 0, 7); c.fill(); c.beginPath(); c.arc(w / 2 + 14, 72, 17, 0, 7); c.fill(); c.fillStyle = '#2f8a3c'; c.beginPath(); c.ellipse(w / 2 + 4, 46, 17, 6, -.4, 0, 7); c.fill();
  c.fillStyle = '#14532d'; c.font = '800 62px "Saira XC",sans-serif'; c.fillText('TPA', 58, 88); c.fillText('275', 200, 88); c.font = '800 20px "Saira XC",sans-serif'; c.fillText('SUNSHINE STATE', w / 2, 120); })); })();

/* paint with livery masks evaluated in object space so stripes run cleanly across every panel */
const paint = o => {
  const m = new T.MeshPhysicalMaterial({ color: o.c0, metalness: .28, roughness: .36, clearcoat: 1, clearcoatRoughness: .045, envMapIntensity: 1.5 });
  m.userData.u = { uC1: { value: new T.Color(o.c1) }, uC2: { value: new T.Color(o.c2 || o.c1) }, uPat: { value: o.pat } };
  return TB.mat(m, 'paint', sh => {
    sh.vertexShader = sh.vertexShader.replace('/*VP*/', 'varying vec3 vO;').replace('/*VM*/', 'vO=position;');
    sh.fragmentShader = sh.fragmentShader.replace('/*FP*/', 'varying vec3 vO; uniform vec3 uC1,uC2; uniform int uPat;')
      .replace('#include <color_fragment>', `
      vec3 p=vO; float ax=abs(p.x), a=0., b=0.; 
      #define E(v,e) smoothstep(e+fwidth(v)+1e-4,e-fwidth(v)-1e-4,v)
      if(uPat==0){ a=E(abs(ax-.235),.115); b=E(abs(ax-.385),.013); }
      else if(uPat==1){ float q=p.z*.62+p.y*1.15; a=step(.62,ax)*E(abs(q-.72),.20); b=step(.62,ax)*E(abs(q-1.04),.045); a=max(a,(1.-step(.62,ax))*E(abs(p.x+.32),.17)); }
      else if(uPat==2){ float q=(p.z+2.3)/4.6; a=smoothstep(.12,.85,q+.10*sin(p.y*9.)); b=E(abs(fract(q*9.)-.5),.5*smoothstep(.55,1.05,q))*step(p.y,.70)*step(.6,ax); }
      else if(uPat==3){ float q=step(.5,fract(p.z*3.2))+step(.5,fract((p.y+ax*step(ax,.6))*3.2)); a=step(q,1.5)*step(.5,q)*smoothstep(.35,1.5,p.z); b=E(abs(p.y-.36),.03)*step(.7,ax); }
      else if(uPat==4){ a=step(p.y,.30+.17*smoothstep(-2.4,2.2,p.z)); b=E(abs(p.y-(.33+.17*smoothstep(-2.4,2.2,p.z))),.016); a=max(a,E(ax,.20)*step(.6,p.y)); }
      else { float q=p.z*.8+p.y*.7; a=E(abs(fract(q*.95+.1)-.5),.23)*step(.55,ax)*smoothstep(-1.6,-.4,p.z); b=E(abs(ax-.10),.05); }
      diffuseColor.rgb=mix(diffuseColor.rgb,uC1,clamp(a,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,uC2,clamp(b,0.,1.));
      float fl=texture2D(uNoise,p.xz*7.+p.y*5.).a; diffuseColor.rgb*=.93+.14*fl;`); });
};
let shared;
const mats = () => shared || (shared = {
  glass: TB.mat(new T.MeshPhysicalMaterial({ color: 0x06090d, metalness: .1, roughness: .06, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 2.1 }), 'glass'),
  blk: TB.std({ color: 0x0b0c0e, roughness: .55, metalness: .2, side: T.DoubleSide }), sat: TB.std({ color: 0x17191d, roughness: .35, metalness: .55, side: T.DoubleSide }),
  chrome: TB.std({ color: 0xc9ced6, roughness: .18, metalness: 1 }), wheel: TB.std({ vertexColors: true, roughness: .38, metalness: .55 }, 'vc'), tire: TB.std({ color: 0x101113, roughness: .92 }),
  plate: TB.std({ map: plate(), roughness: .5 }, 'map'), shadow: new T.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    map: TB.tex(128, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); const im = c.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = Math.max(0, Math.abs(x / w - .5) * 2 - .52) / .48, dy = Math.max(0, Math.abs(y / h - .5) * 2 - .66) / .34, a = clamp(1 - Math.hypot(dx, dy), 0, 1); im.data[(y * w + x) * 4 + 3] = a * a * (3 - 2 * a) * 215; } c.putImageData(im, 0, 0); }) })
});

const wheelGeo = (R, wd, col, spokes) => {
  const rim = R * .735, parts = [], sil = col, dark = '#1b1d21', add = (g, c) => parts.push(G.col(g.index ? g.toNonIndexed() : g, c));
  const lathe = (pts, n = 88) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n).rotateZ(-Math.PI / 2); // axis -> +x is outboard
  const h = wd / 2; const tire = lathe([[rim, -h * .9], [R * .93, -h], [R * .99, -h * .82], [R, -h * .5], [R, h * .5], [R * .99, h * .82], [R * .93, h], [rim, h * .9]]);
  add(lathe([[rim * .98, -h], [rim * .93, -h * .5], [rim * .93, h * .55], [rim * .97, h * .9], [rim * 1.02, h * .98], [rim * 1.0, h * .84]]), sil);
  for (let i = 0; i < spokes; i++) for (const o of [-.10, .10]) { const a = i / spokes * Math.PI * 2, s = new T.BoxGeometry(.03, rim * .80, .030); s.translate(0, rim * .54, 0); s.rotateX(o * .9); s.rotateZ(.10); s.translate(h * .60, 0, 0); s.rotateX(a + o * .4); add(s, sil); }
  add(lathe([[0, h * .78], [.05, h * .78], [.065, h * .66], [.07, h * .3]], 20), dark); add(lathe([[rim * .80, h * .10], [.06, h * .12], [.06, -h * .05], [rim * .80, -h * .05]], 32), '#6d7278');
  return { rim: G.merge(parts), tire };
};

TB.buildCar = spec => {
  const S = SHAPES[spec.shape], M = mats(), L2 = S.L / 2, w = crv(S.w), hood = crv(S.hood), sh = crv(S.sh), g = new T.Group(), body = new T.Group(); g.add(body);
  const sill = z => .155 + .05 * TB.sstep(L2 - .75, L2, z) + .02 * TB.sstep(-L2 + .4, -L2, z), Ra = S.R + .062, cy = S.R;
  const arch = z => { let y = 0; for (const a of [S.fa, S.ra]) { const d = Math.abs(z - a); if (d < Ra) y = Math.max(y, cy + Math.sqrt(Ra * Ra - d * d)); } return y; };
  const flare = z => Math.exp(-(((z - S.fa) / .46) ** 2)) * .012 + Math.exp(-(((z - S.ra) / .50) ** 2)) * .014;
  const sweepF = .30, sweepR = .13;
  const prof = z => { // half section control points, bottom to centreline
    const W = w(z), a = sill(z), b = sh(z), h = hood(z), scoop = .055 * Math.exp(-(((z - (S.fa + S.ra) / 2 - .05) / .62) ** 2)), f = flare(z);
    return [[W * .84, a], [W * (.965 - scoop * .4), a + .018], [W * (.985 - scoop), lerp(a, b, .30)], [W * (.992 - scoop * .7) + f, lerp(a, b, .60)], [W * .985 + f, lerp(a, b, .86)], [W * .905, b + .004], [W * .74, lerp(b, h, .62) + .004], [W * .40, h], [0, h + .014]]; };
  const cat = (P, t) => { const n = P.length - 1, x = clamp(t, 0, .9999) * n, i = x | 0, f = x - i, p = k => P[clamp(k, 0, n)], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
  const plan = (x, z) => { const q = (x / w(z)) ** 2; return z + sweepF * q * TB.sstep(-L2 + 1.0, -L2, z) - sweepR * q * TB.sstep(L2 - .6, L2, z); };
  const surf = (z, v, side, off = 0) => { let [x, y] = cat(prof(z), v); const ar = arch(z); if (ar > y && v < .62) y = ar; 
    if (off) { const [x2, y2] = cat(prof(z), Math.min(1, v + .01)), [x1, y1] = cat(prof(z), Math.max(0, v - .01)), nx = y2 - y1, ny = x1 - x2, l = Math.hypot(nx, ny) || 1; x += nx / l * off; y += ny / l * off; }
    return [x * side, y, plan(x, z)]; };
  // stations: dense in the wheel arches
  const zs = []; for (let i = 0; i <= 120; i++) zs.push(-L2 + S.L * i / 120); for (const a of [S.fa, S.ra]) for (let i = 0; i <= 44; i++) zs.push(a - Math.cos(i / 44 * Math.PI) * Ra * .9995); [-L2 + .012, -L2 + .035, L2 - .012, L2 - .035].forEach(z => zs.push(z)); zs.sort((a, b) => a - b);
  const grid = (us, vs, fn, own) => { // winding is chosen so faces point away from the car (or from the part's own centroid)
    const p = [], id = [], nu = us.length, nv = vs.length; for (const a of us) for (const b of vs) p.push(...fn(a, b));
    let mx = 0, my = 0, mz = 0; const np = p.length / 3; for (let i = 0; i < p.length; i += 3) { mx += p[i] / np; my += p[i + 1] / np; mz += p[i + 2] / np; } const cx = own ? mx : 0, cyy = own ? my : .4, cz = own ? mz : mz * .55; let sum = 0;
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = (i * nv + j) * 3, b = a + 3, c = a + nv * 3, ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2], vx = p[b] - p[a], vy = p[b + 1] - p[a + 1], vz = p[b + 2] - p[a + 2]; sum += (uy * vz - uz * vy) * (p[a] - cx) + (uz * vx - ux * vz) * (p[a + 1] - cyy) + (ux * vy - uy * vx) * (p[a + 2] - cz); }
    const flip = sum < 0; for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j, b = a + 1, c = a + nv, d = c + 1; flip ? id.push(a, b, c, b, d, c) : id.push(a, c, b, b, c, d); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setIndex(id); q.computeVertexNormals(); return q; };
  const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  const round = (z, fn) => { const e = Math.min(z + L2, L2 - z), k = e < .05 ? 1 - .028 * (1 - e / .05) ** 2 : 1; const p = fn; p[0] *= k; p[1] = lerp(.5, p[1], k); return p; };
  // one shell across both sides so the centreline is smooth
  const vs = lin(0, 1, 54), full = vs.map(v => [v, 1]).concat(vs.slice(0, -1).reverse().map(v => [v, -1]));
  const shell = grid(zs, full, (z, [v, s]) => round(z, surf(z, v, s)));
  const cap = (z, rear) => grid(vs.filter((_, i) => i % 2 === 0), lin(-1, 1, 30), (v, s) => { const p = round(z, surf(z, v, 1)), x = p[0] * s, yy = p[1] - (v > .55 ? 0 : 0); return [x, yy, plan(x, z) + (rear ? 1 : -1) * .003 * (1 - Math.abs(v * 2 - 1))]; });
  const paints = [shell, cap(-L2, false), cap(L2, true)], blk = [], sat = [], glass = [], chrome = [], tail = [], head = [], amber = [];
  const at = (x, y, z) => plan(x, z);
  const patch = (z0, z1, v0, v1, off, s, nz = 8, nv = 6) => grid(lin(z0, z1, nz), lin(v0, v1, nv), (z, v) => surf(z, v, s, off));
  const face = (rear, x0, x1, y0, y1, off, n = 10) => grid(lin(x0, x1, n * 2), [y0, y1], (x, y) => { const z = rear ? L2 : -L2; return [x, y, at(x, y, z) + (rear ? off : -off)]; });
  /* greenhouse */
  const Rf = S.roof, ry = crv([[0, 0], [.10, .30], [.24, .76], [.34, .955], [.44, 1], [Rf.fade, .985], [lerp(Rf.fade, 1, .45), .68], [lerp(Rf.fade, 1, .8), .28], [1, 0]]), rz = u => lerp(Rf.z0, Rf.z1, u);
  const gh = (u, v, s, off = 0) => { const z = rz(u), base = Math.min(hood(z), sh(z)) - .03, h = ry(u), top = base + (Rf.h - base) * h, tb = lerp(Rf.wb * .93, Rf.wb, Math.sin(Math.min(1, u * 1.6) * 1.57)) * (u > .7 ? 1 - .20 * ((u - .7) / .3) ** 2 : 1), wr = lerp(tb, Rf.wr * (u > .6 ? 1 - .12 * (u - .6) : 1), Math.min(1, h * 1.02));
    let x, y; const k = .50; if (v < k) { const t = v / k; x = lerp(tb, wr, t ** 1.12); y = lerp(base, top - .055 * h, t); } else { const t = (v - k) / (1 - k); x = wr * Math.cos(t * 1.5708) ** .72; y = top - .055 * h * (1 - Math.sin(t * 1.5708) ** 1.3); if (t > .999) x = 0; }
    return [(x + off) * s, y + off * (v > k ? 1 : .25), z + (v > k ? 1 : v / k) * (u < .33 ? -.0 : 0) + .10 * (x / Rf.wb) ** 2 * (u < .4 ? 1 : 0)]; };
  const us = lin(0, 1, 100), gv = lin(0, 1, 40), gfull = gv.map(v => [v, 1]).concat(gv.slice(0, -1).reverse().map(v => [v, -1])); paints.push(grid(us, gfull, (u, [v, s]) => gh(u, v, s)));
  const gp = (u0, u1, v0, v1, sl0 = 0, sl1 = 0) => { for (const s of [1, -1]) glass.push(grid(lin(0, 1, 30), lin(v0, v1, 18), (a, v) => { const q = (v - v0) / (v1 - v0); return gh(lerp(lerp(u0, u0 + sl0, q), lerp(u1, u1 + sl1, q), a), v, s, .006); })); };
  gp(Rf.rw[0], Rf.rw[1], .535, 1); gp(Rf.bw[0], Rf.bw[1], .56, 1); gp(Rf.sw[0] - .07, Rf.sw[0] + (Rf.sw[1] - Rf.sw[0]) * .60, .10, .455, .13, 0); gp(Rf.sw[0] + (Rf.sw[1] - Rf.sw[0]) * .625, Rf.sw[1] + .05, .10, .455, 0, -.10);
  /* rear fascia, the view the player lives with */
  const yd = hood(L2), wt = w(L2), y0 = sill(L2);
  blk.push(face(true, -wt * .90, wt * .90, y0 + .015, y0 + .235, .016, 14));
  for (let i = -3; i <= 3; i++) sat.push(G.box(.016, .17, .42, i * .155, y0 + .035, L2 - .13, 0, .18)); sat.push(G.box(wt * 1.55, .018, .50, 0, y0 - .02, L2 - .16, 0, .14));
  blk.push(face(true, -wt * .865, wt * .865, yd - .245, yd - .055, .010, 16));
  const lampY = [yd - .20, yd - .095];
  if (spec.shape === 'muscle') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (wt * .80 - i * .125); tail.push(face(true, x - .043, x + .043, yd - .222, yd - .078, .024, 2)); }
  else if (spec.shape === 'gt') { for (const s of [-1, 1]) for (const [q, r] of [[.80, .072], [.585, .072]]) { const x = s * wt * q, z = at(x, 0, L2); tail.push(new T.TorusGeometry(r, .020, 8, 28).translate(x, yd - .15, z + .020), new T.CylinderGeometry(r * .42, r * .42, .02, 18).rotateX(Math.PI / 2).translate(x, yd - .15, z + .014)); } tail.push(face(true, -wt * .47, wt * .47, yd - .098, yd - .078, .022, 12)); }
  else if (spec.shape === 'wedge') { tail.push(face(true, -wt * .85, wt * .85, lampY[1] - .018, lampY[1] + .012, .022, 18)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tail.push(face(true, s * wt * (.80 - i * .14) - .042, s * wt * (.80 - i * .14) + .042, yd - .225, yd - .185, .022, 2)); }
  else for (const s of [-1, 1]) tail.push(face(true, s * wt * .73 - .095, s * wt * .73 + .095, yd - .225, yd - .075, .022, 4));
  const pl = new T.PlaneGeometry(.36, .17).translate(0, y0 + .30, L2 + .031); const plateM = new T.Mesh(pl, M.plate); body.add(plateM); sat.push(G.box(.40, .20, .015, 0, y0 + .30, L2 + .018));
  const ex = spec.shape === 'gt' ? [-.13, .13] : spec.shape === 'wedge' ? [-.09, .09] : [-.60, -.49, .49, .60]; const exY = spec.shape === 'wedge' ? y0 + .175 : y0 + .10;
  for (const x of ex) { chrome.push(new T.CylinderGeometry(.052, .052, .16, 20, 1, true).rotateX(Math.PI / 2).translate(x, exY, L2 + .015), new T.TorusGeometry(.052, .009, 8, 20).translate(x, exY, L2 + .095)); blk.push(new T.CircleGeometry(.047, 16).translate(x, exY, L2 + .03)); }
  tail.push(G.box(.05, .045, .01, 0, y0 + .055, L2 + .03));
  /* front fascia */
  const nh = hood(-L2), nw = w(-L2); blk.push(face(false, -nw * .60, nw * .60, .215, Math.max(.30, nh - .19), .016, 12)); for (const s of [-1, 1]) blk.push(face(false, s * nw * .78 - .11, s * nw * .78 + .11, .215, nh - .20, .016, 4));
  for (let i = 0; i < 4; i++) { const y = lerp(.235, Math.max(.29, nh - .21), i / 3); sat.push(face(false, -nw * .58, nw * .58, y - .006, y + .006, .024, 10)); }
  sat.push(grid(lin(-1, 1, 14), [0, 1], (a, b) => { const x = a * (nw + .035); return [x, .135, at(x, 0, -L2) - .10 + b * .5]; })); sat.push(grid(lin(-1, 1, 14), [0, 1], (a, b) => { const x = a * (nw + .035); return [x, .135 - b * .018, at(x, 0, -L2) - .10]; }));
  const hz = spec.shape === 'muscle' ? [-L2 + .02, -L2 + .16] : spec.shape === 'rally' ? [-L2 + .06, -L2 + .34] : [-L2 + .13, -L2 + .50], hv = spec.shape === 'muscle' ? [.42, .62] : [.60, .77];
  for (const s of [-1, 1]) { blk.push(patch(hz[0] - .02, hz[1] + .02, hv[0] - .02, hv[1] + .02, .004, s)); head.push(patch(lerp(...hz, .12), lerp(...hz, .82), lerp(...hv, .55), lerp(...hv, .88), .010, s)); head.push(patch(lerp(...hz, .08), lerp(...hz, .30), lerp(...hv, .12), lerp(...hv, .5), .010, s));
    amber.push(patch(-L2 + .42, -L2 + .56, .40, .455, .008, s)); }
  if (spec.shape === 'rally') for (const x of [-.36, -.13, .13, .36]) { sat.push(new T.CylinderGeometry(.095, .08, .09, 20).rotateX(Math.PI / 2).translate(x, .60, -L2 - .05)); head.push(new T.CircleGeometry(.078, 20).rotateY(Math.PI).translate(x, .60, -L2 - .098)); }
  /* flanks: skirts, vents, shut lines, mirrors, hood vents */
  for (const s of [-1, 1]) {
    sat.push(G.box(.07, .035, S.ra - S.fa - Ra * 2 - .06, s * (w(0) - .015), .15, (S.fa + S.ra) / 2)); blk.push(patch(S.fa + Ra + .07, S.fa + Ra + .30, .28, .45, .004, s, 4, 4)); if (spec.shape !== 'muscle') blk.push(patch(S.ra - Ra - .34, S.ra - Ra - .08, .33, .53, .004, s, 5, 5));
    const dz = lerp(S.fa, S.ra, .34), dz2 = lerp(S.fa, S.ra, .76); for (const z of [dz, dz2]) blk.push(patch(z, z + .010, .13, .60, .0025, s, 1, 14)); blk.push(patch(dz, dz2, .128, .136, .0025, s, 10, 1)); chrome.push(patch(dz2 - .20, dz2 - .07, .505, .522, .012, s, 3, 1));
    const mz = Rf.z0 + .46, mx = Rf.wb + .115; sat.push(G.beam(new T.Vector3(s * (Rf.wb - .06), sh(mz) + .02, mz), new T.Vector3(s * mx, sh(mz) + .115, mz + .02), .016)); paints.push(new T.SphereGeometry(1, 16, 10).scale(.105, .060, .075).translate(s * (mx + .05), sh(mz) + .145, mz + .01)); glass.push(new T.CircleGeometry(1, 18).scale(.088, .046, 1).translate(s * (mx + .05), sh(mz) + .145, mz + .083));
    blk.push(patch(S.fa + .18, S.fa + .50, .84, .925, .004, s, 4, 3));
    // number roundel
  }
  /* wing */
  const wg = S.wing, foil = (span, chord, y, z, inc) => { const P = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, x = .5 + .5 * Math.cos(a), th = .13 * (1.48 * Math.sqrt(x) - .63 * x - 1.76 * x * x + 1.42 * x ** 3 - .51 * x ** 4) * (a < Math.PI ? .55 : -1); P.push([x, th - .07 * Math.sin(Math.PI * x)]); } return grid(lin(-1, 1, 12), P, (s, [x, y1]) => { const c = Math.cos(inc), n = Math.sin(inc), X = (x - .5) * chord, Y = y1 * chord; return [s * span, y + X * n + Y * c - .02 * (1 - s * s), z + X * c - Y * n]; }, true); };
  if (wg.duck) { paints.push(grid(lin(-1, 1, 16), lin(0, 1, 6), (a, b) => { const x = a * wg.w, z = L2 - .36 + b * .40; return [x, hood(Math.min(z, L2)) - .012 + .115 * b * b, z - .08 * a * a * b]; })); blk.push(grid(lin(-1, 1, 16), [0, 1], (a, b) => { const x = a * wg.w; return [x, hood(L2) + .103 - b * .13, L2 + .04 - .08 * a * a - b * .01]; })); tail.push(face(true, -.26, .26, yd + .055, yd + .072, .046, 6)); }
  else { sat.push(foil(wg.w, wg.c, wg.y, wg.z, .16)); if (!wg.roof) { sat.push(foil(wg.w * .985, wg.c * .42, wg.y + .072, wg.z + wg.c * .50, .42));
      for (const s of [-1, 1]) { paints.push(G.box(.014, .19, wg.c * 1.35, s * wg.w, wg.y + .01, wg.z + .03)); for (const q of [0, .02]) sat.push(G.beam(new T.Vector3(s * .43, hood(wg.z - .18) - .03, wg.z - .16 + q), new T.Vector3(s * .43, wg.y - .01, wg.z + .02 + q), .014, 8)); } }
    else for (const s of [-1, 1]) sat.push(G.box(.02, .13, .30, s * wg.w, wg.y - .02, wg.z)); tail.push(G.box(.34, .016, .012, 0, wg.roof ? wg.y - .045 : yd + .012, wg.roof ? wg.z + .11 : L2 - .02)); }
  /* underbody + wheel tubs */
  blk.push(G.box(w(0) * 1.66, .03, S.L - .5, 0, .17, 0)); for (const a of [S.fa, S.ra]) for (const s of [-1, 1]) blk.push(new T.CylinderGeometry(Ra - .004, Ra - .004, .25, 26, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(0).translate(s * (w(a) - .165), cy, a), G.box(.02, .46, Ra * 2, s * (w(a) - .33), .40, a));
  const add = (list, mat, cast) => { if (!list.length) return null; const m = new T.Mesh(G.merge(list.map(q => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); return q; })), mat); m.castShadow = !!cast; m.receiveShadow = false; body.add(m); return m; };
  const pm = paint(spec), tm = TB.std({ color: 0x2a0305, emissive: 0xff1210, emissiveIntensity: .5, roughness: .3 }, 'tail'), hm = TB.std({ color: 0xdfe6ee, emissive: 0xfff2d8, emissiveIntensity: .6, roughness: .15, metalness: .3 }, 'head');
  add(paints, pm, true); add(glass, M.glass); add(blk, M.blk); add(sat, M.sat, true); add(chrome, M.chrome); add(tail, tm); add(head, hm); add(amber, TB._amb || (TB._amb = TB.std({ color: 0x3a1a02, emissive: 0xff8a1a, emissiveIntensity: .5 })));
  /* race number on doors and roof */
  const nt = TB.tex(128, 128, (c, W, H) => { c.fillStyle = '#fbf7ee'; c.beginPath(); c.arc(64, 64, 61, 0, 7); c.fill(); c.fillStyle = '#101318'; c.font = 'italic 900 78px "Barlow C",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(spec.num, 61, 69); }), nm = TB.std({ map: nt, transparent: true, roughness: .35, polygonOffset: true, polygonOffsetFactor: -2 }, 'map');
  for (const s of [-1, 1]) { const z0 = lerp(S.fa, S.ra, .47), q = grid(lin(-.23, .23, 6), lin(.16, .60, 6), (dz, v) => surf(z0 + dz, v, s, .006)), uv = []; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) uv.push(s > 0 ? 1 - i / 6 : i / 6, j / 6); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); body.add(new T.Mesh(q, nm)); }
  { const q = new T.PlaneGeometry(.52, .52).rotateX(-Math.PI / 2); q.rotateY(Math.PI * 0); body.add(Object.assign(new T.Mesh(q, nm), {})); body.children[body.children.length - 1].position.set(0, Rf.h + .004, rz(.47)); }
  /* wheels */
  const wheels = [], wgF = wheelGeo(S.R, .27, spec.rim || '#d6dae0', spec.shape === 'muscle' ? 5 : spec.shape === 'rally' ? 7 : 6);
  for (const [a, f] of [[S.fa, 1], [S.ra, 0]]) for (const s of [-1, 1]) { const st = new T.Group(), sp = new T.Group(), rim = new T.Mesh(wgF.rim, M.wheel), ti = new T.Mesh(wgF.tire, M.tire); sp.add(rim, ti); ti.castShadow = true; st.add(sp); if (s < 0) st.rotation.y = Math.PI; st.position.set(s * (w(a) - .135), S.R, a); st.userData = { front: f, side: s, spin: sp }; g.add(st); wheels.push(st);
    const cal = new T.Mesh(new T.BoxGeometry(.06, .16, .09), TB._cal || (TB._cal = TB.std({ color: 0xd9a514, roughness: .4 }))); cal.position.set(.03, S.R * .40, .06); st.add(cal); }
  /* contact shadow, boost flames, headlight spill */
  const shd = new T.Mesh(new T.PlaneGeometry(2.9, S.L + 1.0).rotateX(-Math.PI / 2), M.shadow); shd.position.y = .025; shd.renderOrder = 1; g.add(shd);
  const fl = new T.Group(); for (const x of ex) { const f = new T.Mesh(TB._fg || (TB._fg = new T.ConeGeometry(.075, 1, 14, 6, true).rotateX(Math.PI / 2).translate(0, 0, .5)), TB._fm || (TB._fm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: TB.U, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; uniform float uTime; void main(){ float t=clamp(p.z,0.,1.); float a=pow(1.-t,1.6)*(.72+.28*sin(uTime*90.+t*24.)); vec3 c=mix(vec3(1.4,2.6,6.),vec3(5.,1.5,.25),smoothstep(.05,.7,t)); gl_FragColor=vec4(c*a,a); }' }))); f.position.set(x, exY, L2 + .09); fl.add(f); } fl.visible = false; body.add(fl);
  const beam = new T.Mesh(TB._bg || (TB._bg = new T.PlaneGeometry(9, 34).rotateX(-Math.PI / 2).translate(0, 0, -19)), TB._bm || (TB._bm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: TB.U, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float uNight; void main(){ float t=clamp(u.y,0.,1.),x=(u.x-.5)*2.; float wd=mix(.22,.95,t); float a=(exp(-pow((x-.10*wd)/wd*1.7,2.)*2.)+exp(-pow((x+.10*wd)/wd*1.7,2.)*2.))*smoothstep(0.,.10,t)*pow(1.-t,1.5); gl_FragColor=vec4(vec3(1.,.92,.74)*a*.17*uNight,1.); }' }))); beam.position.y = .05; beam.renderOrder = 2; g.add(beam);
  return { ex, group: g, body, wheels, spec, S, flames: fl, beam, tail: tm, head: hm, paint: pm, half: L2, exY,
    setLights(brake, night) { tm.emissiveIntensity = brake ? 7.5 : lerp(.35, 2.6, night); hm.emissiveIntensity = lerp(.5, 7, night); } };
};
TB.CARS = [
  { name: 'SKYWAY GT', driver: 'YOU', shape: 'gt', num: '27', c0: '#ff5a12', c1: '#fbf4e4', c2: '#10151d', pat: 0, rim: '#e8e2d2' },
  { name: 'GASPARILLA 350', driver: 'J. GASPAR', shape: 'muscle', num: '13', c0: '#0b0c10', c1: '#c9a03a', c2: '#c9a03a', pat: 0, rim: '#c9a03a' },
  { name: 'BOLT RS', driver: 'V. HEDMARK', shape: 'wedge', num: '91', c0: '#0a3fb8', c1: '#f4f8ff', c2: '#7fc4ff', pat: 1, rim: '#eef3fa' },
  { name: 'YBOR RALLY', driver: 'M. CUBANO', shape: 'rally', num: '7', c0: '#c5161d', c1: '#fff3d6', c2: '#e9b949', pat: 4, rim: '#fff3d6' },
  { name: 'MANATEE V8', driver: 'SNOOTY JR.', shape: 'muscle', num: '64', c0: '#5f7f8c', c1: '#e7f1f0', c2: '#ff8a3c', pat: 4, rim: '#30363c' },
  { name: 'BAYWAY 19', driver: 'P. BEACH', shape: 'gt', num: '19', c0: '#0fb5a6', c1: '#ff6fa3', c2: '#fff4dc', pat: 2, rim: '#fff4dc' },
  { name: 'STINGRAY S', driver: 'R. TROPICANA', shape: 'wedge', num: '99', c0: '#f3c514', c1: '#12214a', c2: '#8fd6ff', pat: 3, rim: '#20242c' },
  { name: 'GATOR 4', driver: 'BIG BEND BILL', shape: 'rally', num: '52', c0: '#1f7a3a', c1: '#f07a1a', c2: '#f7f2df', pat: 5, rim: '#f07a1a' }
];
})();
