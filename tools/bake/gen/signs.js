/* Guide signs. Exit numbers, side, order and destinations follow FDOT's directional exit tables + OSM; lettering is Overpass (FHWA-style). */
(() => {
'use strict';
const TB = window.TB, T = THREE, G = TB.G, tr = TB.track, { lerp } = TB;
const F = (px, w = 700) => `${w} ${px}px Overpass,"Arial Narrow",Arial,sans-serif`;
/* ---- shields ---- */
const SH = {
  I(c, x, y, h, n) { const w = h * (n.length > 2 ? 1.18 : 1); c.save(); c.translate(x, y); c.scale(w / 100, h / 100); const p = () => { c.beginPath(); c.moveTo(50, 98); c.bezierCurveTo(18, 84, 4, 62, 4, 38); c.bezierCurveTo(4, 26, 7, 16, 11, 7); c.bezierCurveTo(24, 13, 38, 11, 50, 4); c.bezierCurveTo(62, 11, 76, 13, 89, 7); c.bezierCurveTo(93, 16, 96, 26, 96, 38); c.bezierCurveTo(96, 62, 82, 84, 50, 98); c.closePath(); };
    p(); c.fillStyle = '#fff'; c.fill(); c.save(); c.translate(50, 50); c.scale(.93, .93); c.translate(-50, -50); p(); c.clip(); c.fillStyle = '#17479e'; c.fillRect(0, 0, 100, 100); c.fillStyle = '#b5202e'; c.fillRect(0, 0, 100, 27); c.fillStyle = '#fff'; c.fillRect(0, 27, 100, 3.5); c.restore();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = F(12); c.fillText('INTERSTATE', 50, 22); c.font = F(n.length > 2 ? 44 : 54); c.fillText(n, 50, 76); c.restore(); return w; },
  U(c, x, y, h, n) { const w = h * (n.length > 2 ? 1.2 : 1); c.save(); c.translate(x, y); c.fillStyle = '#111'; c.beginPath(); c.roundRect(0, 0, w, h, 6); c.fill(); c.scale(w / 100, h / 100); c.beginPath(); c.moveTo(50, 95); c.bezierCurveTo(28, 86, 6, 84, 7, 58); c.bezierCurveTo(8, 42, 16, 34, 7, 20); c.lineTo(20, 6); c.bezierCurveTo(30, 14, 42, 12, 50, 6); c.bezierCurveTo(58, 12, 70, 14, 80, 6); c.lineTo(93, 20); c.bezierCurveTo(84, 34, 92, 42, 93, 58); c.bezierCurveTo(94, 84, 72, 86, 50, 95); c.fillStyle = '#fff'; c.fill(); c.fillStyle = '#111'; c.textAlign = 'center'; c.font = F(n.length > 2 ? 44 : 54); c.fillText(n, 50, 70); c.restore(); return w; },
  S(c, x, y, h, n) { const w = h * 1.12; c.save(); c.translate(x, y); c.fillStyle = '#111'; c.beginPath(); c.roundRect(0, 0, w, h, 5); c.fill(); c.scale(w / 112, h / 100); c.fillStyle = '#fff'; c.beginPath(); /* Florida outline */ c.moveTo(6, 16); c.lineTo(46, 15); c.lineTo(49, 21); c.lineTo(78, 21); c.lineTo(84, 15); c.lineTo(90, 30); c.lineTo(102, 56); c.lineTo(105, 76); c.lineTo(98, 90); c.lineTo(90, 90); c.lineTo(78, 68); c.lineTo(70, 56); c.lineTo(66, 40); c.lineTo(52, 30); c.lineTo(38, 36); c.lineTo(26, 27); c.lineTo(8, 27); c.fill(); c.beginPath(); c.roundRect(14, 38, 84, 38, 6); c.fill(); c.fillStyle = '#111'; c.textAlign = 'center'; c.font = F(n.length > 2 ? 40 : 46); c.fillText(n, 56, 73); c.restore(); return w; },
  T(c, x, y, h, n) { const w = h * 1.05; c.save(); c.translate(x, y); c.fillStyle = '#1b4fa0'; c.beginPath(); c.roundRect(0, 0, w, h, 8); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#f5c518'; c.fillRect(4, 4, w - 8, h * .26); c.fillStyle = '#111'; c.textAlign = 'center'; c.font = F(h * .24); c.fillText('TOLL', w / 2, h * .24); c.fillStyle = '#fff'; c.font = F(h * .44); c.fillText(n, w / 2, h * .74); c.restore(); return w; },
  P(c, x, y, h) { c.save(); c.translate(x + h / 2, y + h / 2); c.rotate(.0); c.scale(h / 100, h / 100); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -48); c.bezierCurveTo(8, -44, 8, -30, 8, -16); c.lineTo(46, 12); c.lineTo(46, 22); c.lineTo(8, 10); c.lineTo(6, 32); c.lineTo(18, 42); c.lineTo(18, 48); c.lineTo(0, 43); c.lineTo(-18, 48); c.lineTo(-18, 42); c.lineTo(-6, 32); c.lineTo(-8, 10); c.lineTo(-46, 22); c.lineTo(-46, 12); c.lineTo(-8, -16); c.bezierCurveTo(-8, -30, -8, -44, 0, -48); c.fill(); c.restore(); return h; }
};
const arrow = (c, x, y, r, a) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -r); c.lineTo(r * .78, -r * .12); c.lineTo(r * .36, -r * .12); c.lineTo(r * .30, r); c.lineTo(-r * .30, r); c.lineTo(-r * .36, -r * .12); c.lineTo(-r * .78, -r * .12); c.fill(); c.restore(); };
/* rows: strings, or arrays of tokens like 'I:275', 'U:19', 'S:60', 'T:618', 'P:', 'EAST' */
const PX = 82; // canvas pixels per metre
const panel = o => {
  const c0 = TB.canvas(8, 8, () => {}).getContext('2d'), rowH = o.rows.map(r => Array.isArray(r) ? 104 : 74), tok = t => /^[IUSTP]:/.test(t); const wOf = r => { if (!Array.isArray(r)) { c0.font = F(66); return c0.measureText(r).width; } let w = 0; for (const t of r) { if (tok(t)) w += (t[0] === 'I' || t[0] === 'U' ? (t.length > 4 ? 1.19 : 1) : 1.1) * 98 + 20; else { c0.font = F(60); w += c0.measureText(t).width + 20; } } return w - 20; };
  const foot = o.foot ? 66 : 0, side = o.arrow && !o.down ? 104 : 0, W = Math.max(330, Math.max(...o.rows.map(wOf), o.foot ? (c0.font = F(48), c0.measureText(o.foot).width) : 0) + 64 + side), down = o.down ? 86 : 0, Hh = 40 + rowH.reduce((a, b) => a + b, 0) + foot + down, tab = o.tab ? 74 : 0;
  const Q = 1.6, cv = TB.canvas(Math.ceil(W * Q), Math.ceil((Hh + tab) * Q), (c, w0, h0) => { const w = w0 / Q, h = h0 / Q; c.scale(Q, Q); const bg = o.bg || '#00693e', fg = o.fg || '#fff';
    if (o.tab) { c.font = F(50); const tw = c.measureText(o.tab).width + 40 + (o.left ? 118 : 0), tx = o.left ? 0 : w - tw; c.fillStyle = bg; c.beginPath(); c.roundRect(tx, 0, tw, tab + 14, 12); c.fill(); c.strokeStyle = fg; c.lineWidth = 5; c.beginPath(); c.roundRect(tx + 4, 4, tw - 8, tab + 6, 10); c.stroke(); let x = tx + 20; if (o.left) { c.fillStyle = '#f7c600'; c.fillRect(x - 6, 13, 112, 50); c.fillStyle = '#111'; c.font = F(42); c.fillText('LEFT', x, 54); x += 118; } c.fillStyle = fg; c.font = F(50); c.fillText(o.tab, x, 57); }
    c.save(); c.translate(0, tab); c.fillStyle = bg; c.beginPath(); c.roundRect(0, 0, w, Hh, 20); c.fill(); c.strokeStyle = fg; c.lineWidth = 6; c.beginPath(); c.roundRect(5, 5, w - 10, Hh - 10, 16); c.stroke();
    let y = 20; const iw = w - side; o.rows.forEach((r, i) => { const rw = wOf(r); let x = (iw - rw) / 2; if (Array.isArray(r)) for (const t of r) { if (tok(t)) x += SH[t[0]](c, x, y + 3, 98, t.slice(2)) + 20; else { c.fillStyle = fg; c.font = F(60); c.fillText(t, x, y + 74); x += c.measureText(t).width + 20; } } else { c.fillStyle = fg; c.font = F(66); c.fillText(r, x, y + 59); } y += rowH[i]; });
    if (o.foot) { c.fillStyle = fg; c.font = F(48); c.textAlign = 'center'; c.fillText(o.foot, iw / 2, y + 46); c.textAlign = 'left'; }
    if (side) arrow(c, w - 62, Hh / 2, 46, o.arrow); if (o.down) for (let i = 0; i < o.down; i++) arrow(c, w * (i + .5) / o.down, Hh - 52, 36, Math.PI);
    c.restore(); });
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; const k = (o.k || 1) / PX; return { t, w: cv.width / Q * k, h: cv.height / Q * k, tab: tab * k };
};
TB.signPanel = panel;
const signMat = t => TB.std({ map: t, transparent: true, alphaTest: .4, roughness: .55, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .30 }, 'sign', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=mix(.10,1.25,uNight)*(.55+.9*exp(-length(vWP-cameraPosition)/90.));'); });
const galv = TB.std({ color: 0x8e979c, roughness: .45, metalness: .7 }), back = TB.std({ color: 0x70787c, roughness: .6, metalness: .5 });
/* a truss gantry spanning our roadway, or a cantilever */
TB.gantry = (s, items, o = {}) => {
  const g = new T.Group(), L = tr.limL(s) - .9, R = tr.limR(s) + 1.0, top = o.h || 9.4, parts = [], x0 = o.cant ? (o.cant > 0 ? 0 : L) : L, x1 = o.cant ? (o.cant > 0 ? R : 0) : R;
  for (const x of o.cant ? [o.cant > 0 ? R : L] : [L, R]) { parts.push(G.cyl(.24, .20, top + 1.1, 12, x, -.6, 0)); parts.push(G.box(.9, .5, .9, x, -.35, 0)); }
  for (const [dy, dz] of [[0, -.55], [0, .55], [1.15, -.55], [1.15, .55]]) parts.push(G.beam(new T.Vector3(x0, top - .6 + dy, dz), new T.Vector3(x1, top - .6 + dy, dz), .065, 6));
  const n = Math.ceil((x1 - x0) / 1.7); for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n), V = (x, y, z) => new T.Vector3(x, top - .6 + y, z); for (const z of [-.55, .55]) parts.push(G.beam(V(a, i % 2 ? 1.15 : 0, z), V(b, i % 2 ? 0 : 1.15, z), .032, 4)); parts.push(G.beam(V(a, 0, -.55), V(a, 0, .55), .03, 4), G.beam(V(a, 1.15, -.55), V(b, 1.15, .55), .03, 4)); }
  const truss = new T.Mesh(G.merge(parts), galv); truss.castShadow = true; g.add(truss);
  for (const it of items) { const P = panel(it), m = new T.Mesh(new T.PlaneGeometry(P.w, P.h), signMat(P.t)); let x = it.x; if (x === undefined) x = it.al === 'l' ? L + 1.2 + P.w / 2 : it.al === 'c' ? 0 : R - 1.2 - P.w / 2; x = Math.max(L + .4 + P.w / 2, Math.min(R - .4 - P.w / 2 + (it.over || 0), x)); m.position.set(x, top - 1.1 + (P.h - P.tab) / 2 - .9 + P.tab / 2, .72); m.renderOrder = 3; g.add(m); const b = new T.Mesh(new T.PlaneGeometry(P.w, P.h - P.tab).rotateY(Math.PI), back); b.position.set(x, m.position.y - P.tab / 2, .66); g.add(b); }
  const p = tr.pos(s, 0); g.position.copy(p); g.rotation.y = -tr.h(s); tr.addAt(g, s, 1500); return g;
};
TB.ground = (s, d, spec, o = {}) => { const g = new T.Group(), P = panel(spec), y0 = o.y === undefined ? 2.2 : o.y, m = new T.Mesh(new T.PlaneGeometry(P.w, P.h), signMat(P.t)); m.position.set(0, y0 + P.h / 2, .10); m.renderOrder = 3; const px = o.posts === 1 ? [0] : [-P.w * .32, P.w * .32]; const q = new T.Mesh(G.merge([...px.map(x => G.box(.16, y0 + P.h + 3, .12, x, (y0 + P.h) / 2 - 1.5, 0)), G.box(P.w - .1, P.h - P.tab - .1, .05, 0, y0 + (P.h - P.tab) / 2, .04)]), back); q.castShadow = true; g.add(m, q); g.position.copy(tr.pos(s, d)); g.rotation.y = -tr.h(s) + (o.yaw || 0); tr.addAt(g, s, o.far || 1100); return g; };

const UR = .78, UL = -.78;
const S = TB.SIGNS = { // [tab, rows]
  pierS: ['EXIT', ['S Skyway Fishing Pier', 'Rest Area'], '#1b4fa0'], pierN: ['EXIT', ['N Skyway Fishing Pier', 'Rest Area'], '#1b4fa0'],
  16: ['EXIT 16', ['Pinellas Pt Dr', 'Skyway Lane']], 17: ['EXIT 17', [['U:19', 'NORTH', 'S:682', 'WEST'], '54th Ave South', 'St Pete Beach']], 18: ['EXIT 18', ['26th Ave South']], 20: ['EXIT 20', ['31st St South']],
  22: ['EXIT 22', [['I:175', 'EAST'], 'Tropicana Field']], 23: ['EXIT 23', [['I:375', 'EAST'], 'The Pier']], 24: ['EXIT 24', ['22nd Ave North']], 25: ['EXIT 25', ['38th Ave North']], '26A': ['EXITS 26 A-B', ['54th Ave North', 'EAST \u2022 WEST']], '26B': ['EXIT 26B', ['54th Ave N', 'WEST']],
  28: ['EXIT 28', [['S:694'], 'Gandy Blvd', 'Pinellas Park']], 30: ['EXIT 30', [['S:686', 'S:690', 'WEST'], 'Roosevelt Blvd', 'Gateway Expwy']], 39: ['EXIT 39', [['S:60', 'P:'], 'Kennedy Blvd', 'Tampa Int\'l Airport', 'Clearwater']], '39B': ['EXIT 39', [['S:60', 'WEST', 'P:'], 'Airport', 'Clearwater']],
  '40B': ['EXIT 40B', ['Lois Ave']], '41A': ['EXIT 41A', [['U:92', 'EAST'], 'Dale Mabry Hwy']], 42: ['EXIT 42', ['Howard Ave', 'Armenia Ave']], 44: ['EXIT 44', ['Ashley Dr', 'Tampa St', 'Downtown']],
  '4-1': ['EXIT 1', ['21st St', '22nd St', 'Ybor City']], '4-2': ['EXIT 2', [['T:618'], 'Selmon Expwy', 'Port Tampa Bay']], '4-3': ['EXIT 3', [['U:41'], '50th St', 'Columbus Dr']], '4-5': ['EXIT 5', [['S:574'], 'M L King Jr Blvd']], '4-6': ['EXIT 6', ['Orient Rd']], '4-7': ['EXIT 7', [['U:301', 'U:92', 'EAST'], 'Riverview', 'Zephyrhills']],
  260: ['EXIT 260', [['S:574'], 'M L King Jr Blvd']], 257: ['EXIT 257', [['S:60'], 'Brandon']], 256: ['EXIT 256', [['T:618', 'WEST'], 'Selmon Expwy', 'Tampa']], 254: ['EXIT 254', [['U:301'], 'Riverview']], 250: ['EXIT 250', ['Gibsonton Dr', 'Riverview']], 246: ['EXIT 246', ['Big Bend Rd', 'Apollo Beach']],
  '240B': ['EXIT 240B', [['S:674', 'WEST'], 'Ruskin']], '240A': ['EXIT 240A', [['S:674', 'EAST'], 'Sun City Center']], rest: ['EXIT', ['Rest Area'], '#1b4fa0'], 229: ['EXIT 229', ['Moccasin', 'Wallow Rd', 'Parrish']], 2: ['EXIT 2', [['U:41'], 'Palmetto', 'Bradenton']] };
const pull = s => s < 11600 ? { rows: [['I:275', 'NORTH'], s < 9900 ? 'Tampa' : 'Ocala'] } : s < 14200 ? { rows: [['I:4', 'EAST'], 'Orlando'] } : s < 23700 ? { rows: [['I:75', 'SOUTH'], s < 16000 ? 'Naples' : 'Bradenton'] } : { rows: [['I:275', 'NORTH'], 'St Petersburg'] };

TB.buildSigns = () => {
  const ex = tr.EX.filter(e => S[e.id]);
  ex.forEach((e, i) => { const [tab, rows, bg] = S[e.id], left = e.side < 0, nx = ex[i + 1], room = i ? tr.rel(e.s, ex[i - 1].s) : 900;
    if (e.id === '39B' || e.id === '26B') { return; }
    if (/pier|rest/.test(e.id)) { TB.ground(e.s - 90, tr.limR(e.s - 90) + 5.4, { bg, rows, arrow: UR, k: .95 }); return; }
    if (room > 430 && !e.main) TB.ground(e.s - 330, tr.limR(e.s - 330) + 5.6, { tab, left, rows, foot: left ? 'LEFT EXIT \u00BD MILE' : '\u00BD MILE', k: 1.0 });
    const items = [{ tab, left, rows, arrow: left ? UL : UR, al: left ? 'l' : 'r', bg, k: 1.12 }]; if (tr.hw(e.s) > 8.6) items.push(Object.assign(pull(e.s), { al: left ? 'r' : 'l', k: .98 }));
    TB.gantry(e.s - 62, items, tr.hw(e.s) > 8.6 ? {} : { cant: left ? -1 : 1 });
  });
  const gore = (s, side, id) => TB.ground(s + tr.STOP + 3.2, side * (tr.hw(s) + .8), { rows: ['EXIT', id.replace(/^4-/, '')], arrow: side < 0 ? UL : UR, k: .62 }, { y: 1.5, posts: 1, far: 420 }); for (const e of tr.ramps) if (!e.main && !/pier|rest/.test(e.id)) gore(e.s, e.side, e.id.replace(/B$/, m => e.id === '39B' ? '' : m));
  /* the three big decisions, signed twice, with the rally's own orange route markers */
  const RALLY = (t, k = 1) => ({ bg: '#f27a12', fg: '#17120a', rows: [t], k }), big = (s, live, dead, sideLive) => { const far = [290, 125]; far.forEach((d, i) => { const a = Object.assign({}, live, i ? { down: 2 } : { foot: '\u00BC MILE' }, { al: sideLive > 0 ? 'r' : 'l', k: 1.12 }), b = Object.assign({}, dead, i ? { arrow: sideLive > 0 ? UL : UR } : { foot: '\u00BC MILE' }, { al: sideLive > 0 ? 'l' : 'r', k: 1.02 }); TB.gantry(s - d, [a, b]); }); };
  const m = id => tr.EX.find(e => e.id === id).s;
  big(m('45B'), { tab: 'EXIT 45B', rows: [['I:4', 'EAST'], 'Orlando'] }, { rows: [['I:275', 'NORTH'], 'Ocala'] }, 1);
  big(m('4-9'), { tab: 'EXIT 9', rows: [['I:75', 'SOUTH'], 'Naples'] }, { rows: [['I:4', 'EAST'], 'Orlando'] }, 1);
  big(m('228'), { tab: 'EXIT 228', rows: [['I:275', 'NORTH'], 'St Petersburg'] }, { rows: [['I:75', 'SOUTH'], 'Naples'] }, 1);
  for (const id of ['45B', '4-9', '228']) { const s = m(id); TB.ground(s - 205, tr.limR(s - 205) + 5, RALLY('RALLY ROUTE KEEP RIGHT', .9)); TB.ground(s + tr.STOP + 7, -(tr.hw(s) + 5.4), RALLY('CLOSED FOR RALLY', .74), { y: 2.0 }); }
  TB.ground(m('4-9') + 260, tr.limR(m('4-9') + 260) + 5, { rows: [['I:75', 'NORTH'], 'Ocala'], foot: 'CLOSED FOR RALLY', k: .85 });
  /* chevrons on real curves */
  const ct = TB.tex(128, 160, (c, w, h) => { c.fillStyle = '#ffd400'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#111'; c.beginPath(); c.moveTo(24, 14); c.lineTo(66, 14); c.lineTo(108, 80); c.lineTo(66, 146); c.lineTo(24, 146); c.lineTo(66, 80); c.fill(); }), cm = signMat(ct), cg = new T.PlaneGeometry(1.25, 1.55), pg = G.box(.09, 3.4, .06, 0, -.9, -.05); const spots = [];
  for (let s = 0; s < tr.LEN; s += 26) { const k = tr.k(s + 24); if (Math.abs(k) > 1 / 330) spots.push([s, -Math.sign(k)]); }
  const by = {}; spots.forEach(q => (by[Math.floor(q[0] / 512)] = by[Math.floor(q[0] / 512)] || []).push(q));
  for (const k in by) { const a = [], b = []; for (const [s, sd] of by[k]) { const d = sd < 0 ? tr.limL(s) - .75 : tr.limR(s) + .75; if (Math.abs(tr.extra(s, sd)) > .1) continue; const g = cg.clone(); if (sd > 0) g.scale(-1, 1, 1), g.index.array.reverse(); a.push(tr.put(g, s, d, 2.05)); b.push(tr.put(pg.clone(), s, d, 1.6)); } if (a.length) { tr.addAt(new T.Mesh(G.merge(a), cm), +k * 512 + 256, 1100); tr.addAt(new T.Mesh(G.merge(b), galv), +k * 512 + 256, 900); } }
  /* reassurance shields + county lines + local colour */
  const re = (s, sh, dir) => TB.ground(s, tr.limR(s) + 2.6, { rows: [[sh]], foot: dir, k: .62 }, { posts: 1 });
  [[3300, 'I:275', 'NORTH'], [6500, 'I:275', 'NORTH'], [9950, 'I:275', 'NORTH'], [12240, 'I:4', 'EAST'], [13120, 'I:4', 'EAST'], [14800, 'I:75', 'SOUTH'], [17000, 'I:75', 'SOUTH'], [19600, 'I:75', 'SOUTH'], [22400, 'I:75', 'SOUTH'], [24150, 'I:275', 'NORTH']].forEach(a => re(...a));
  const mid = (D => (D[0] + D[1]) / 2)(tr.hfb), info = (s, rows, k = .8) => TB.ground(s, tr.limR(s) + 1.9 + rows[0].length * .13, { rows, k });
  info(560, ['Sunshine Skyway Bridge', 'Bob Graham'], .72); TB.ground(tr.sm - 420, tr.limR(tr.sm) + 2.3, { rows: ['Pinellas County'], k: .7 }); TB.ground(mid, tr.limR(mid) + 2.4, { rows: ['Hillsborough County'], k: .72 }); TB.ground(tr.hfb[0] - 60, tr.limR(tr.hfb[0]) + 3, { rows: ['W Howard Frankland', 'Bridge'], k: .7 }); info(11205, ['Hillsborough River'], .66); info(17465, ['Alafia River'], .7); info(21695, ['Little Manatee River'], .7); TB.ground(22700, tr.limR(22700) + 3.4, { rows: ['Manatee County'], k: .75 });
  TB.ground(250, tr.limR(250) + 3.6, { bg: '#ffd400', fg: '#111', rows: ['HIGH WIND', 'WARNING', 'WHEN FLASHING'], k: .7 });
};
})();
