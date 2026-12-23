/* Tampa Bay Sundown Rally: shared engine core. Sky, time of day, atmosphere, materials, post-processing. */
(() => {
'use strict';
const TB = window.TB = { D: window.TBDATA };
const T = THREE;
TB.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
TB.lerp = (a, b, t) => a + (b - a) * t;
TB.sstep = (a, b, v) => { v = TB.clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
TB.damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
TB.rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
TB.canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
TB.tex = (w, h, draw, o = {}) => { const t = new T.CanvasTexture(TB.canvas(w, h, draw)); t.colorSpace = o.data ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = o.aniso || 8; if (o.repeat) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

/* tileable value-noise fbm, 4 independent channels; shared by sky, water, road and ground shaders */
TB.noiseTex = (() => {
  const N = 256, data = new Uint8Array(N * N * 4), R = TB.rng(77);
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(N * N); let amp = 1, tot = 0;
    for (let f = c === 3 ? 32 : 4; f <= 128; f *= 2) {
      const g = new Float32Array(f * f).map(() => R());
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x * f / N, v = y * f / N, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const i1 = (i + 1) % f, j1 = (j + 1) % f;
        acc[y * N + x] += amp * ((g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b);
      }
      tot += amp; amp *= .55;
    }
    let lo = 9, hi = -9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < N * N; i++) data[i * 4 + c] = (acc[i] - lo) / (hi - lo) * 255;
  }
  const t = new T.DataTexture(data, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
})();

const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const U = TB.U = {
  uTime: { value: 0 }, uSunDir: { value: V3(0, 1, 0) }, uSunCol: { value: V3(1, 1, 1) }, uMoonDir: { value: V3(1, 0, 0) },
  uZen: { value: V3() }, uMid: { value: V3() }, uHor: { value: V3() }, uGlow: { value: V3() }, uGlowAmt: { value: 0 },
  uNight: { value: 0 }, uLite: { value: 0 }, uHaze: { value: 1 / 2600 }, uFlash: { value: 0 }, uFlashAz: { value: 0 }, uNoise: { value: TB.noiseTex }, uLed: { value: V3(.2, .5, 1) }
};
TB.SKY = `
uniform vec3 uSunDir,uSunCol,uMoonDir,uZen,uMid,uHor,uGlow; uniform float uLite,uGlowAmt,uNight,uHaze,uFlash,uFlashAz,uTime;
vec3 skyCol(vec3 d){
  float h=max(d.y,0.); vec3 c=mix(uHor,uMid,smoothstep(0.,.20,h)); c=mix(c,uZen,smoothstep(.10,.80,h));
  vec2 sd=normalize(uSunDir.xz+1e-5), dd=normalize(d.xz+1e-5); float s=clamp(dot(sd,dd)*.5+.5,0.,1.);
  c=mix(c,uGlow,clamp(uGlowAmt*exp(-h*5.)*pow(s,3.2),0.,1.));
  float k=max(dot(d,uSunDir),0.); c+=uSunCol*(pow(k,10.)*.02+pow(k,140.)*.09);
  return c;
}
vec3 aerial(vec3 col,vec3 wp,vec3 cam){
  vec3 v=wp-cam; float D=length(v); v/=D; float f=1.-exp(-pow(D*uHaze,1.25)); f*=mix(1.,.55,smoothstep(60.,260.,wp.y));
  return mix(col,skyCol(normalize(vec3(v.x,max(v.y,.012),v.z)))*mix(1.,.92,uNight),f);
}`;

/* every scene material goes through here so distant geometry dissolves into the actual sky colour behind it */
TB.mat = (m, key, hook) => {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, m.userData.u || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n/*VP*/')
      .replace('#include <fog_vertex>', `vec4 wpq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wpq=instanceMatrix*wpq;
#endif
vWP=(modelMatrix*wpq).xyz;\n/*VM*/`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D uNoise;\n' + TB.SKY + '\n/*FP*/')
      .replace('#include <fog_fragment>', '/*FE*/\ngl_FragColor.rgb=aerial(gl_FragColor.rgb,vWP,cameraPosition);');
    if (hook) hook(sh);
  };
  m.customProgramCacheKey = () => 'tb' + (key || m.type); m.userData.key = key || m.type;
  return m;
};
TB.std = (o, key, hook) => TB.mat(new T.MeshStandardMaterial(Object.assign({ roughness: .8, metalness: 0 }, o)), key || 'std', hook);
TB.lam = (o, key, hook) => TB.mat(new T.MeshLambertMaterial(o), key || 'lam', hook);
/* emissive that switches on at dusk */
TB.glow = (color, k = 1, { day = .08, ...o } = {}) => { const m = TB.std(Object.assign({ color: 0x111111, emissive: color, emissiveIntensity: k, roughness: .5 }, o), 'glow' + (o.map ? 'm' : '') + (o.emissiveMap ? 'e' : ''), sh => { sh.uniforms.uDay = m.userData.day; sh.fragmentShader = sh.fragmentShader.replace('/*FP*/', 'uniform float uDay;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=mix(uDay,1.,uNight);'); }); m.userData.day = { value: day }; return m; };

/* ---------------- time of day, driven by race progress ---------------- */
const KEY = [ // sun elevation, zenith, mid, horizon, glow, glowAmt, sunColour*intensity, hemi sky, hemi ground, exposure
  [14, [.085, .235, .58], [.30, .50, .80], [.80, .84, .86], [1.35, 1.02, .66], .45, [7.4, 5.8, 3.9], [.62, .72, .92], [.42, .36, .27], 1.0],
  [6, [.075, .18, .47], [.34, .43, .66], [.98, .76, .58], [1.75, .95, .42], .72, [8.4, 4.9, 2.2], [.56, .60, .80], [.42, .32, .24], 1.02],
  [1, [.05, .105, .33], [.30, .27, .47], [.86, .46, .40], [2.0, .70, .22], .9, [5.6, 2.1, .66], [.46, .46, .74], [.34, .22, .22], 1.1],
  [-3, [.022, .05, .19], [.12, .125, .31], [.42, .24, .35], [1.35, .40, .17], .9, [0, 0, 0], [.28, .32, .62], [.15, .12, .17], 1.22],
  [-8, [.009, .021, .085], [.030, .05, .145], [.105, .10, .22], [.52, .19, .16], .8, [0, 0, 0], [.17, .22, .48], [.08, .08, .13], 1.36],
  [-18, [.0045, .0105, .040], [.012, .023, .07], [.040, .053, .115], [.09, .07, .11], .4, [0, 0, 0], [.12, .165, .38], [.055, .06, .10], 1.45]];
const EL = [[0, 13], [.10, 10], [.25, 5.6], [.34, 2.6], [.395, .25], [.455, -2.6], [.52, -5.2], [.60, -8], [.75, -13], [1, -18], [1.1, -18]];
const ME = [[0, -20], [.40, -5], [.445, -.5], [.50, 5], [.58, 10], [.7, 18], [1, 33], [1.1, 34]];
const tab = (t, x) => { for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const f = (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return TB.lerp(t[i - 1][1], t[i][1], Math.max(0, f)); } return t[t.length - 1][1]; };
const dirOf = (az, el, v) => { az *= Math.PI / 180; el *= Math.PI / 180; return v.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); };
TB.tod = { p: 0, el: 13, exposure: 1, sunI: 0, light: V3(0, 1, 0) };
TB.setTime = p => {
  const o = TB.tod; o.p = p; const el = o.el = tab(EL, p), me = tab(ME, p);
  dirOf(262 + p * 22, el, U.uSunDir.value); dirOf(82 + p * 26, me, U.uMoonDir.value);
  let i = 0; while (i < KEY.length - 2 && el < KEY[i + 1][0]) i++;
  const a = KEY[i], b = KEY[i + 1], f = TB.clamp((a[0] - el) / (a[0] - b[0]), 0, 1), mix = (k, v) => v.set(...[0, 1, 2].map(j => TB.lerp(a[k][j], b[k][j], f)));
  mix(1, U.uZen.value); mix(2, U.uMid.value); mix(3, U.uHor.value); mix(4, U.uGlow.value); U.uGlowAmt.value = TB.lerp(a[5], b[5], f); mix(6, U.uSunCol.value);
  U.uNight.value = 1 - TB.sstep(-3.4, 1.6, el); o.exposure = TB.lerp(a[9], b[9], f); U.uHaze.value = 1 / TB.lerp(3300, 2500, U.uNight.value);
  const sunOn = TB.sstep(-1.2, 1.2, el), moonOn = TB.sstep(1, 9, me) * (1 - sunOn);
  if (TB.sun) {
    TB.sun.color.setRGB(1, 1, 1); const c = U.uSunCol.value;
    if (sunOn > .001) { o.light.copy(U.uSunDir.value); o.light.y = Math.max(o.light.y, .055); TB.sun.color.setRGB(c.x, c.y, c.z); TB.sun.intensity = sunOn; }
    else { o.light.copy(U.uMoonDir.value); o.light.y = Math.max(o.light.y, .12); TB.sun.color.setRGB(.36, .47, .80); TB.sun.intensity = moonOn * 1.15; }
    o.light.normalize(); const hs = [0, 1, 2].map(j => TB.lerp(a[7][j], b[7][j], f)), hg = [0, 1, 2].map(j => TB.lerp(a[8][j], b[8][j], f));
    TB.hemi.color.setRGB(...hs); TB.hemi.groundColor.setRGB(...hg); TB.hemi.intensity = TB.lite ? 1.62 : 1.05;
  }
};

/* ---------------- sky dome ---------------- */
TB.skyMat = env => new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, depthTest: !env, uniforms: Object.assign({}, U),
  vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); ${env ? '' : 'gl_Position.z=gl_Position.w*.999999;'} }`,
  fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; ${TB.SKY}
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){
    vec3 d=normalize(vD); ${env ? `if(d.y<0.){ gl_FragColor=vec4(mix(vec3(.10,.10,.095),vec3(.5),.12)*(uHor*.55+uMid*.3)+uHor*.35*exp(d.y*9.),1.); return; }` : ''}
    float hh=max(d.y,0.); vec3 c=skyCol(vec3(d.x,hh,d.z)); float az=atan(d.x,-d.z);
    float mu=dot(d,uSunDir), day=1.-uNight, moonV=1.;
    ${env ? '' : `
    // stars and moon
    vec2 sp=vec2(az*34.,asin(clamp(d.y,-1.,1.))*42.); vec2 id=floor(sp); float h1=hash(id); vec2 q=fract(sp)-.5-(vec2(hash(id+3.1),hash(id+7.7))-.5)*.7;
    c+=smoothstep(.055,.0,length(q))*step(.80,h1)*1.3*(.35+.65*sin(uTime*(1.5+h1*3.)+h1*50.)*.5+.3)*pow(uNight,3.)*smoothstep(.02,.35,d.y)*.9*vec3(.8,.9,1.);
    // sun disc
    c+=uSunCol*smoothstep(.99965,.99985,mu)*5.*smoothstep(-.012,.004,d.y);`}
    // high cirrus + cumulus deck
    if(d.y>.005){
      vec2 cp=d.xz/(d.y+.10); float n=texture2D(uNoise,cp*.055+uTime*.0004).r*.62+texture2D(uNoise,cp*.19-uTime*.0007).g*.38;
      float ci=smoothstep(.50,.86,n)*smoothstep(.03,.22,d.y);
      vec3 lit=mix(uHor*1.05,uSunCol*.17+uGlow*.62,pow(clamp(mu*.5+.5,0.,1.),2.)); lit=mix(lit,uMid*1.7+vec3(.01,.012,.02),uNight*.75);
      c=mix(c,lit,ci*.62);
      // towering Gulf cumulus on the horizon, tallest inland to the east
      float east=.5+.5*cos(az-1.75); float tall=mix(.055,.23,pow(east,2.5));
      float a=az/6.2831853; float b1=textureLod(uNoise,vec2(a*3.+.1,.13),0.).b; float top=tall*(.25+1.15*smoothstep(.30,.78,b1));
      vec2 k1=vec2(5.,6.2832*.245*1.0),k2=vec2(17.,6.2832*.84); vec2 cq=vec2(a,d.y); float e=textureLod(uNoise,cq*k1+vec2(uTime*.00015,0.),0.).r*.6+textureLod(uNoise,cq*k2,0.).g*.4;
      float cu=smoothstep(.0,.030,top*(.50+.78*e)-d.y)*smoothstep(-.005,.02,d.y);
      vec2 so=vec2(sin(atan(uSunDir.x,-uSunDir.z)-az)*.0036,.012); float e2=textureLod(uNoise,(cq+so*2.4)*k1+vec2(uTime*.00015,0.),0.).r*.6+textureLod(uNoise,(cq+so)*k2,0.).g*.4;
      float rim=clamp((e-e2)*4.6+.46+d.y*1.1,0.,1.);
      vec3 sh=mix(uMid*.95+uHor*.16,uHor*.55,.4), hi=mix(uHor*1.05,uSunCol*.155+uGlow*.52,pow(clamp(mu*.5+.62,0.,1.),1.5)); hi=mix(hi,uMid*2.0+vec3(.012,.014,.022),uNight*.85); sh=mix(sh,uHor*.5,uNight*.6);
      vec3 cc=mix(sh,hi,rim); float fl=uFlash*exp(-pow((abs(mod(az-uFlashAz+3.1416,6.2832)-3.1416))*3.2,2.)); cc+=vec3(.75,.8,1.25)*fl*(.25+e*e*2.6);
      c=mix(c,cc,cu*mix(.93,.80,exp(-d.y*22.))); moonV=1.-cu*.38; c+=vec3(.12,.13,.22)*fl*.35*exp(-d.y*3.);
    }
    ${env ? '' : `
    float mm=dot(d,uMoonDir); vec3 mu1=normalize(cross(uMoonDir,vec3(0.,1.,0.))), mv=cross(mu1,uMoonDir); vec2 mp=vec2(dot(d,mu1),dot(d,mv))/.040; float ml=length(mp);
    float moonT=smoothstep(.0,.12,uMoonDir.y); vec3 mc=mix(vec3(1.5,.72,.34),vec3(1.25,1.3,1.4),moonT);
    if(mm>0.){ float cr=texture2D(uNoise,mp*.13+.3).r; c=mix(c,mc*(.55+.85*smoothstep(.70,.36,cr))*uNight*1.35,smoothstep(1.,.965,ml)*uNight*moonV); c+=mc*uNight*moonV*smoothstep(0.,.45,mm)*(.16*exp(-ml*.42)+.035*exp(-ml*.07)); }
`}
    gl_FragColor=vec4(c,1.);
  }`
});

/* ---------------- renderer + HDR post chain ---------------- */
TB.initGfx = canvas => {
  const r = TB.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false;
  const sc = TB.scene = new T.Scene(), cam = TB.cam = new T.PerspectiveCamera(62, 1, .35, 14000);
  TB.hemi = new T.HemisphereLight(0xffffff, 0x888888, 1); sc.add(TB.hemi);
  const sun = TB.sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0009; sun.shadow.normalBias = .12; sun.shadow.radius = 2.2;
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 900 }); sc.add(sun, sun.target);
  TB.placeSun = (x, y, z, hx, hz) => { // snap the shadow frustum to texels so edges don't crawl
    const L = TB.tod.light, st = 190 / 4096 * 4; x = Math.round((x + hx * 62) / st) * st; z = Math.round((z + hz * 62) / st) * st; y = Math.round(y / 2) * 2;
    sun.target.position.set(x, y, z); sun.position.set(x + L.x * 420, y + L.y * 420, z + L.z * 420); };
  const dome = TB.dome = new T.Mesh(new T.SphereGeometry(1000, 48, 32), TB.skyMat(false)); dome.frustumCulled = false; dome.renderOrder = -10; sc.add(dome);
  const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), TB.skyMat(true))); const pm = new T.PMREMGenerator(r); let envRT = null, envP = -9;
  TB.updateEnv = force => { if (!force && Math.abs(TB.tod.p - envP) < (TB.lite ? .07 : .018)) return; envP = TB.tod.p; const n = pm.fromScene(es, .02, .1, 50, { size: 128 }); TB.envTex = n.texture; TB.applyEnv(); if (envRT) envRT.dispose(); envRT = n; };
  /* High: sky reflections on every surface. Lite: only on car bodies, glass and metal; everything else gets plain ambient light */
  TB.applyEnv = () => { sc.environmentIntensity = .62; sc.environment = TB.lite ? null : TB.envTex; for (const [m] of shiny) m.envMap = TB.lite ? TB.envTex : null; }; const shiny = new Map(), thin = TB.thin = [];
  TB.setQuality = lite => { TB.lite = lite; U.uLite.value = lite ? 1 : 0; TB.ratio = lite ? .68 : 1;
    sc.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && (m.isMeshPhysicalMaterial || m.metalness > .3) && !shiny.has(m)) shiny.set(m, { cc: m.clearcoat, ei: m.envMapIntensity }); });
    for (const [m, o] of shiny) { m.envMapIntensity = lite ? o.ei * .62 : o.ei; if (m.isMeshPhysicalMaterial) m.clearcoat = lite ? 0 : o.cc; m.needsUpdate = true; }
    for (const [im, n, sh] of thin) { im.count = lite ? Math.ceil(n * .6) : n; im.castShadow = sh && !lite; } const q = lite ? 1024 : 4096; if (sun.shadow.mapSize.x !== q) { sun.shadow.mapSize.set(q, q); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    fin.uniforms.bk.value = lite ? 0 : .085; TB.applyEnv(); TB.setTime(TB.tod.p); TB.resize(); };

  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const pass = (fs, u) => new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v; ' + fs });
  const down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec3 s=texture2D(t,v+vec2(i,j)*px).rgb; s=(s.r+s.g+s.b<1e4)?clamp(s,0.,24.):vec3(0.); float k=(i==0?2.:1.)*(j==0?2.:1.); if(first>.5){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(1.7,3.4,l); k/=1.+l*.35; } c+=s*k; w+=k; } gl_FragColor=vec4(c/w,1.); }`, { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
  const up = pass(`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,v).rgb*4.; c+=(texture2D(t,v+px*vec2(1,0)).rgb+texture2D(t,v-px*vec2(1,0)).rgb+texture2D(t,v+px*vec2(0,1)).rgb+texture2D(t,v-px*vec2(0,1)).rgb)*2.; c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb; gl_FragColor=vec4(c/16.*k,1.); }`, { t: { value: null }, px: { value: new T.Vector2() }, k: { value: 1 } }); up.blending = T.AdditiveBlending; up.transparent = true;
  const fin = TB.fin = pass(`uniform sampler2D t,b; uniform float bk,ex,asp,flash,boost,fade,tm; uniform vec2 ctr;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 d=v-ctr; float r=length(d*vec2(asp,1.)); vec3 c;
      c=texture2D(t,v).rgb;
      c+=(bk>0.?texture2D(b,v).rgb*bk:vec3(0.)); c*=ex; c+=vec3(.02,.05,.09)*boost*smoothstep(.45,1.1,r);
      c=aces(c*.78); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.14); c=mix(c,c*c*(3.-2.*c),.16);
      c*=1.-.30*smoothstep(.45,1.15,length((v-.5)*vec2(asp*.72,1.1))); c=mix(c,vec3(1.),flash); c*=fade;
      c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy+tm,vec2(12.9898,78.233)))*43758.5453)-.5)*.012; gl_FragColor=vec4(c,1.); }`,
    { t: { value: null }, b: { value: null }, bk: { value: .085 }, ex: { value: 1 }, asp: { value: 1 }, flash: { value: 0 }, boost: { value: 0 }, fade: { value: 1 }, tm: { value: 0 }, ctr: { value: new T.Vector2(.5, .5) } });
  let main, mips = [];
  TB.ratio = 1;
  TB.resize = () => {
    const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 1.5) * TB.ratio; r.setPixelRatio(pr); r.setSize(w, h, false); const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    if (main) { main.dispose(); mips.forEach(m => m.dispose()); }
    main = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: TB.lite ? 2 : 4 }); mips = [];
    for (let i = 1; i <= (TB.lite ? 1 : 6); i++) mips.push(new T.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), { type: T.HalfFloatType, depthBuffer: false }));
    cam.aspect = w / h; cam.updateProjectionMatrix(); fin.uniforms.asp.value = w / h; };
  const blit = (m, to) => { quad.material = m; r.setRenderTarget(to); r.render(qs, qc); };
  TB.render = () => {
    r.info.reset(); dome.position.copy(cam.position); r.setRenderTarget(main); r.render(sc, cam); r.autoClear = false; r.shadowMap.autoUpdate = false;
    if (!TB.lite) { let src = main; mips.forEach((m, i) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; blit(down, m); src = m; });
    for (let i = mips.length - 1; i > 0; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.k.value = 1.05; blit(up, mips[i - 1]); } }
    fin.uniforms.t.value = main.texture; fin.uniforms.b.value = mips[0].texture; fin.uniforms.ex.value = TB.tod.exposure; fin.uniforms.tm.value = U.uTime.value % 10; blit(fin, null); r.autoClear = true; r.shadowMap.autoUpdate = true; };
  /* upload every texture and mesh while the loading screen is up, so nothing stalls the first time it comes into view */
  TB.prewarm = async step => { const tex = new Set(), objs = []; sc.traverse(o => { if (!o.isMesh && !o.isPoints) return; objs.push([o, o.visible, o.frustumCulled]); for (const m of [].concat(o.material)) for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]); });
    for (const t of tex) if (t.image) r.initTexture(t); await step(); const rt = new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType }), hid = []; sc.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } }); const su = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    for (let i = 0; i < objs.length; i += 160) { objs.forEach(([o], j) => { const on = j >= i && j < i + 160; o.visible = on; o.frustumCulled = !on; }); r.setRenderTarget(rt); r.render(sc, cam); await step(); }
    objs.forEach(([o, v, f]) => { o.visible = v; o.frustumCulled = f; }); hid.forEach(o => { o.visible = false; }); r.shadowMap.autoUpdate = su; r.setRenderTarget(null); rt.dispose(); };
  TB.resize(); addEventListener('resize', TB.resize);
};

/* geometry helpers */
TB.G = {
  box: (w, h, d, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return g.translate(x, y, z); },
  cyl: (r0, r1, h, n, x = 0, y = 0, z = 0) => new T.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z),
  col: (g, c) => { const k = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; },
  merge: a => { a = a.filter(Boolean).map(g => g.index ? g.toNonIndexed() : g); const keys = Object.keys(a[0].attributes).filter(k => a.every(g => g.attributes[k])); a.forEach(g => Object.keys(g.attributes).forEach(k => keys.includes(k) || g.deleteAttribute(k))); return T.mergeGeometries(a, false); },
  beam: (a, b, r, n = 6) => { const d = new T.Vector3().subVectors(b, a), L = d.length(), g = new T.CylinderGeometry(r, r, L, n, 1, true); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); }
};
})();
