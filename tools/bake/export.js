/* Runs the content generators and serialises everything into world.pak. Layout mirrors src/pack.cpp; keep them in step. */
window.bakeWorld = async () => {
  const TB = window.TB, T = THREE, D = TB.D, tr = TB.track;
  await Promise.all(['800 40px "Saira XC"', '600 40px "Saira XC"', 'italic 900 40px "Barlow C"', '700 40px Overpass'].map(f => document.fonts.load(f)));
  TB.scene = new T.Scene(); TB.thin = [];
  await TB.loadMap(); tr.build(TB.scene);
  TB.initPlants(); TB.buildLandmarks(); TB.buildSigns(); TB.overpasses(); TB.lamps(); TB.scatter(); TB.cityLights(); TB.scene.updateMatrixWorld(true);

  /* ---- byte writer ---- */
  let buf = new ArrayBuffer(1 << 26), dv = new DataView(buf), u8 = new Uint8Array(buf), at = 0;
  const need = n => { if (at + n <= buf.byteLength) return; const b = new ArrayBuffer(Math.max(buf.byteLength * 2, at + n)); new Uint8Array(b).set(u8); buf = b; dv = new DataView(b); u8 = new Uint8Array(b); };
  const I = v => { need(4); dv.setInt32(at, v, true); at += 4; }, F = (...v) => { need(4 * v.length); for (const x of v) { dv.setFloat32(at, x, true); at += 4; } };
  const raw = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); need(b.length); u8.set(b, at); at += b.length; };
  const blob = b => { I(b.length); raw(b); }, str = s => blob(new TextEncoder().encode(s));
  const f32 = a => raw(new Float32Array(a));

  /* ---- registries ---- */
  const tex = [], texId = new Map(), mats = [], matId = new Map(), geos = [], geoId = new Map();
  const TX = t => { if (!t || !t.image) return -1; if (!texId.has(t)) { texId.set(t, tex.length); tex.push(t); } return texId.get(t); };
  const MT = m => { if (!matId.has(m)) { TX(m.map); TX(m.emissiveMap); matId.set(m, mats.length); mats.push(m); } return matId.get(m); };
  const GE = g => { if (!geoId.has(g)) { geoId.set(g, geos.length); geos.push(g); } return geoId.get(g); };

  /* ---- classify the scene ---- */
  const reg = new Map(); for (const r of tr.reg) reg.set(r.o, r);
  const up = (o, f) => { for (let p = o; p; p = p.parent) { const v = f(p); if (v !== undefined) return v; } };
  const stat = [], inst = [], dyn = [];
  TB.scene.traverse(o => {
    if (!o.isMesh || !o.material || o.material.isShaderMaterial) return;
    const r = up(o, p => reg.get(p)), d = up(o, p => p.userData.dyn ? p : undefined), e = { o, g: GE(o.geometry), m: MT(o.material), s: r ? r.s : -1, far: r ? r.far : 1e6, cast: o.castShadow };
    if (o.isInstancedMesh) inst.push(e); else if (d) { e.root = d; dyn.push(e); } else stat.push(e);
  });
  const cars = TB.CARS.map(TB.buildCar);
  for (const c of cars) {
    c.group.updateMatrixWorld(true); c.parts = [];
    c.group.traverse(o => {
      if (!o.isMesh || o.material.isShaderMaterial || o.material.isMeshBasicMaterial) return;
      const w = c.wheels.findIndex(q => up(o, p => p === q ? true : undefined)), spin = w >= 0 && up(o, p => p === c.wheels[w].userData.spin ? true : undefined) ? 1 : 0, M = new T.Matrix4();
      if (w >= 0) { for (let p = o; p !== c.wheels[w]; p = p.parent) M.premultiply(p.matrix); } else M.copy(o.matrixWorld);
      c.parts.push({ w, spin, g: GE(o.geometry), m: MT(o.material), M: M.elements.slice() });
    });
  }
  TB.flocks.forEach(f => { f.g = GE(f.geo); f.m = MT(f.mat); });

  /* ---- write ---- */
  u8.set(new TextEncoder().encode('TBR2'), 0); at = 4;
  const N = tr.N, ar = f => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = f(i); raw(a); };
  I(N); F(tr.DS, tr.LEN, tr.TURN, ...D.sky, ...D.hfb);
  ar(i => D.x[i]); ar(i => D.z[i]); ar(i => D.y[i]); ar(i => tr.H[i]); ar(i => tr.K[i]); ar(i => tr.g(i * tr.DS)); ar(i => tr.bank(i * tr.DS)); ar(i => D.lanes[i]); ar(i => tr.gapAt(i * tr.DS));
  raw(new Uint8Array(N).map((_, i) => +D.bridge[i]));
  I(tr.ramps.length); for (const e of tr.ramps) { str(e.id); F(e.s, e.side, e.w, e.tp); I(e.main ? 1 : 0); }
  F(...D.grid); const png = async c => new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
  { const im = TB.mapImg, d = im.getContext('2d').getImageData(0, 0, im.width, im.height).data, g = new Uint8Array(im.width * im.height); for (let i = 0; i < g.length; i++) g[i] = d[i * 4]; I(im.width); I(im.height); raw(g); }
  { const im = TB.noiseTex.image; I(im.width); raw(im.data); } // the shared tileable noise, so native shaders sample exactly the same field
  I(tex.length); for (const t of tex) { I((t.colorSpace === T.SRGBColorSpace ? 1 : 0) | (t.wrapS === T.RepeatWrapping ? 2 : 0)); F(t.repeat.x, t.repeat.y); blob(await png(t.image)); }
  const flag = (...b) => b.reduce((a, v, i) => a | (v ? 1 << i : 0), 0), or = (v, d) => v === undefined ? d : v;
  I(mats.length); for (const m of mats) {
    const c = m.color || new T.Color(1, 1, 1), e = m.emissive || new T.Color(0, 0, 0), u = m.userData.u || {}, z = new T.Color(1, 1, 1), a = u.uC1 ? u.uC1.value : z, b = u.uC2 ? u.uC2.value : z;
    str(m.userData.key || m.type); I(flag(m.transparent, m.side === T.DoubleSide, m.polygonOffset, m.isMeshLambertMaterial, m.vertexColors, m.isMeshPhysicalMaterial));
    F(c.r, c.g, c.b, or(m.opacity, 1), or(m.roughness, 1), m.metalness || 0, e.r, e.g, e.b, or(m.emissiveIntensity, 1), m.alphaTest || 0, or(m.envMapIntensity, 1), m.userData.day ? m.userData.day.value : 1, m.userData.pulse || 0);
    I(TX(m.map)); I(TX(m.emissiveMap)); F(a.r, a.g, a.b, b.r, b.g, b.b); I(u.uPat ? u.uPat.value : 0);
  }
  let nv = 0, ni = 0; const enc = v => Math.round(Math.sqrt(TB.clamp(v, 0, 1)) * 255);
  I(geos.length); for (const g of geos) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const A = g.attributes, n = A.position.count, ext = A.aS || A.aF || A.aW, idx = g.index ? g.index.count : n; nv += n; ni += idx;
    I(n); I(idx); I(ext ? 1 : 0); f32(A.position.array);
    const q = new Int8Array(n * 4), k = new Uint8Array(n * 4).fill(255), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) q[i * 4 + j] = Math.round(A.normal.getComponent(i, j) * 127); raw(q);
    if (A.aR) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) k[i * 4 + j] = enc(A.aR.getComponent(i, j + 1)); // road: concrete, lit, race side
    else if (A.color) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) k[i * 4 + j] = enc(A.color.getComponent(i, j) * .7); // stored x0.7 so leaf shading above 1 survives
    raw(k); if (A.uv) for (let i = 0; i < n; i++) { uv[i * 2] = A.uv.getX(i); uv[i * 2 + 1] = A.uv.getY(i); } raw(uv);
    if (ext) { const x = new Float32Array(n * 4); for (let i = 0; i < n; i++) { if (A.aS) { x[i * 4] = A.aS.getX(i); x[i * 4 + 1] = A.aS.getY(i); x[i * 4 + 2] = A.aR.getX(i); } else if (A.aF) for (let j = 0; j < 4; j++) x[i * 4 + j] = A.aF.getComponent(i, j); else x[i * 4] = A.aW.getX(i); } raw(x); }
    raw(g.index ? new Uint32Array(g.index.array) : new Uint32Array(n).map((_, i) => i));
  }
  const head = e => { I(e.g); I(e.m); I(e.cast ? 1 : 0); F(e.s, e.far); };
  I(stat.length); for (const e of stat) { head(e); F(...e.o.matrixWorld.elements); }
  let nI = 0; I(inst.length); for (const e of inst) {
    head(e); const n = e.o.count, M = e.o.instanceMatrix.array, m = new T.Matrix4(), o = new Float32Array(n * 16), c = new Uint8Array(n * 4).fill(255), C = e.o.instanceColor; nI += n; I(n);
    for (let i = 0; i < n; i++) { m.fromArray(M, i * 16).premultiply(e.o.matrixWorld).toArray(o, i * 16); if (C) for (let j = 0; j < 3; j++) c[i * 4 + j] = enc(C.getComponent(i, j) * .7); else for (let j = 0; j < 3; j++) c[i * 4 + j] = enc(.7); } raw(o); raw(c);
  }
  I(dyn.length); for (const e of dyn) { const R = e.root, L = new T.Matrix4().copy(R.matrixWorld).invert().multiply(e.o.matrixWorld); str(R.userData.dyn); I(R.userData.idx || 0); head(e); F(...L.elements, ...R.parent.matrixWorld.elements, R.scale.x); }
  I(TB.flocks.length); for (const f of TB.flocks) { str(f.kind); I(f.g); I(f.m); F(f.s0, f.s1); I(f.a.length); for (const b of f.a) F(b.s, b.d, b.y, b.v, b.ph); }
  I(cars.length); cars.forEach((c, i) => {
    const q = TB.CARS[i], k = new T.Color(q.c0); str(q.name); str(i ? q.driver : 'A. SKYWAY'); str(q.num); F(k.r, k.g, k.b, c.S.R, c.half, c.exY); I(c.ex.length); F(...c.ex);
    for (const w of c.wheels) F(w.position.x, w.position.y, w.position.z, w.userData.side, w.userData.front); I(c.parts.length); for (const p of c.parts) { I(p.w); I(p.spin); I(p.g); I(p.m); F(...p.M); }
  });
  const L = [], v = new T.Vector3(); for (const k in TB.lampM) for (const m of TB.lampM[k]) { v.set(-3.2, 11.0, 0).applyMatrix4(m); L.push(v.x, v.y, v.z); } I(L.length / 3); f32(L);
  I(TB.city.p.length / 3); f32(TB.city.p); f32(TB.city.c);
  F(...TB.plumeAt.position.toArray(), TB.plumeAt.rotation.y, ...TB.truist.g.position.toArray()); I(0x454e4421);
  window.pak = u8.subarray(0, at);
  const keys = {}, tris = {}; for (const e of [...stat, ...inst]) { const k = mats[e.m].userData.key || mats[e.m].type, g = geos[e.g], n = (g.index ? g.index.count : g.attributes.position.count) / 3; keys[k] = (keys[k] || 0) + 1; tris[k] = Math.round((tris[k] || 0) + n * (e.o.isInstancedMesh ? e.o.count : 1)); }
  const carTris = cars.map(c => Math.round(c.parts.reduce((a, p) => a + (geos[p.g].index ? geos[p.g].index.count : geos[p.g].attributes.position.count) / 3, 0)));
  return { bytes: at, tex: tex.length, mats: mats.length, geos: geos.length, verts: nv, idx: ni, stat: stat.length, inst: inst.length, instances: nI, dyn: dyn.length, carTris, lamps: L.length / 3, keys, tris };
};
window.pakChunk = (o, n) => { const b = window.pak.subarray(o, o + n); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
