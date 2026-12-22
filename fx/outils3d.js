// Outils 3D des animations : maths, textures dessinées en code, géométries, particules, essaim, post-traitement.
// Aucune image ni modèle importé : tout est fabriqué ici.
import * as THREE from './three.min.js';
export { THREE };

export const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const ss = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const lin = (a, b, v) => cl((v - a) / (b - a));
export const lerp = (a, b, k) => a + (b - a) * k;
export const eo = v => 1 - Math.pow(1 - cl(v), 3);
export const eox = v => v >= 1 ? 1 : v <= 0 ? 0 : 1 - Math.pow(2, -9 * v);
export const eio = v => { v = cl(v); return v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
export const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hs = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
// bruit doux à une dimension, pour les lampes qui faiblissent
export const n1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hs(i), hs(i + 1), u); };
// dernier événement passé d'une liste triée : [indice, temps écoulé]
export const last = (L, t) => { let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m] <= t) a = m + 1; else b = m; } return a - 1; };
export const pulse = (L, t, d) => { const i = last(L, t); return i < 0 ? 0 : Math.exp(-(t - L[i]) / d); };
// ressort amorti : 0 -> 1 avec l'inertie d'un objet lourd
export const spring = (x, w = 15, z = 9) => x <= 0 ? 0 : 1 - Math.exp(-z * x) * (Math.cos(w * x) + z / w * Math.sin(w * x));
export const C = h => new THREE.Color(h);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- textures
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
export const ctex = (w, h, f, o = {}) => { const t = new THREE.CanvasTexture(canvas(w, h, f)); t.anisotropy = 8; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; if (o.rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.rep); } return t; };
export function noiseTex() {
  const S = 256, d = new Uint8Array(S * S * 4), R = rng(7);
  const lay = (P, seed) => { const g = new Float32Array(P * P), q = rng(seed); for (let i = 0; i < g.length; i++) g[i] = q(); return (x, y) => { const fx = x / S * P, fy = y / S * P, i = Math.floor(fx), j = Math.floor(fy), u = ((fx - i) ** 2) * (3 - 2 * (fx - i)), v = ((fy - j) ** 2) * (3 - 2 * (fy - j)), G = (a, b) => g[((b % P + P) % P) * P + (a % P + P) % P]; return lerp(lerp(G(i, j), G(i + 1, j), u), lerp(G(i, j + 1), G(i + 1, j + 1), u), v); }; };
  const F = [0, 1, 2].map(k => [4, 8, 16, 32, 64].map((p, i) => [lay(p, 11 + k * 17 + i), Math.pow(.5, i + 1)]));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; for (let k = 0; k < 3; k++) { let v = 0; for (const [f, a] of F[k]) v += f(x, y) * a; d[o + k] = cl((v - .485) * 1.9 + .5) * 255; } d[o + 3] = R() * 255; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// métal brossé et rayé (rugosité)
export const brushTex = () => ctex(512, 512, (x, w, h) => { const R = rng(3); x.fillStyle = '#6a6a6a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 70 + R() * 120 | 0; x.strokeStyle = `rgba(${v},${v},${v},${.05 + R() * .16})`; x.lineWidth = .5 + R(); const y = R() * h, a = R() * w, l = 30 + R() * 300; x.beginPath(); x.moveTo(a, y); x.lineTo(a + l, y + (R() - .5) * 3); x.stroke(); } for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(230,230,230,${.1 + R() * .4})`; x.lineWidth = .6; const a = R() * w, b = R() * h; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (R() - .5) * 160, b + (R() - .5) * 120); x.stroke(); } }, { rep: [1, 1] });
// plume d'aigle : rachis, barbes, quelques fentes, duvet à la base
export const featherTex = () => ctex(256, 1024, (x, w, h) => {
  const R = rng(5), wd = v => { const u = v; return w * .46 * Math.pow(Math.sin(Math.PI * Math.min(1, .06 + u * .97)), .62) * (u < .8 ? 1 : 1 - (u - .8) * 1.6); };
  x.clearRect(0, 0, w, h); x.lineCap = 'round';
  const gaps = [[.3, 1], [.52, -1], [.7, 1], [.83, -1]];
  for (let i = 0; i < 1500; i++) {
    const v = .10 + .88 * (i / 1500), sd = i % 2 ? 1 : -1; let g = 0; for (const [q, s] of gaps) if (s === sd) g = Math.max(g, 1 - Math.abs(v - q) / .012);
    const L = wd(1 - v) * (sd > 0 ? .8 : 1) * (1 - .55 * cl(g)) * (.94 + R() * .06), y = h * v, cx = w / 2 + Math.sin(v * 2.2) * 7, up = 60 * (1 - v * .5); if (L < 3) continue;
    const l = 232 + R() * 23 | 0; x.strokeStyle = `rgba(${l},${l - 4},${l - 14},${.55 + R() * .35})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx, y); x.quadraticCurveTo(cx + sd * L * .5, y - up * .32, cx + sd * L, y - up); x.stroke();
  }
  for (let i = 0; i < 170; i++) { const v = .86 + R() * .09, sd = R() < .5 ? -1 : 1, cx = w / 2 + Math.sin(v * 2.2) * 7, y = h * v, L = 18 + R() * 46; x.strokeStyle = `rgba(250,248,240,${.2 + R() * .35})`; x.lineWidth = .9; x.beginPath(); x.moveTo(cx, y); x.bezierCurveTo(cx + sd * L * .3, y + 10, cx + sd * L * .8, y - 14 + R() * 30, cx + sd * L, y + (R() - .5) * 46); x.stroke(); }
  x.strokeStyle = '#d9cfb8'; for (let k = 0; k < 40; k++) { const v = k / 40; x.lineWidth = lerp(1.4, 6.5, v); x.beginPath(); x.moveTo(w / 2 + Math.sin(v * 2.2) * 7, h * lerp(.05, .995, v)); x.lineTo(w / 2 + Math.sin((v + .026) * 2.2) * 7, h * lerp(.05, .995, v + .026)); x.stroke(); }
}, { srgb: true });
// aile de papillon biomécanique : R = nervures et circuits, G = cellules de la membrane, A = découpe
export const wingTex = (S = 1024) => {
  const t = ctex(S, S, (x) => {
    const R = rng(9); x.scale(S, S); x.lineCap = 'round'; x.lineJoin = 'round';
    const fore = () => { x.beginPath(); x.moveTo(.01, .52); x.bezierCurveTo(.14, .28, .42, .05, .80, .035); x.bezierCurveTo(.93, .03, .985, .08, .955, .17); x.bezierCurveTo(.93, .25, .90, .27, .885, .35); x.bezierCurveTo(.86, .44, .74, .50, .58, .535); x.bezierCurveTo(.38, .57, .16, .57, .01, .54); x.closePath(); };
    const hind = () => { x.beginPath(); x.moveTo(.01, .53); x.bezierCurveTo(.22, .53, .50, .55, .68, .60); x.bezierCurveTo(.80, .64, .80, .74, .715, .80); x.bezierCurveTo(.68, .83, .69, .88, .66, .95); x.bezierCurveTo(.63, .99, .59, .96, .565, .90); x.bezierCurveTo(.50, .95, .38, .97, .27, .86); x.bezierCurveTo(.16, .76, .06, .62, .01, .55); x.closePath(); };
    for (const f of [hind, fore]) { f(); x.fillStyle = 'rgb(0,60,0)'; x.fill(); x.save(); f(); x.clip();
      for (let i = 0; i < 420; i++) { const a = R(), b = R(), r = .006 + R() * .02; x.fillStyle = `rgb(0,${30 + R() * 150 | 0},0)`; x.beginPath(); for (let k = 0; k < 6; k++) x.lineTo(a + Math.cos(k * 1.047) * r, b + Math.sin(k * 1.047) * r); x.fill(); } x.restore(); }
    const vein = (pts, w) => { x.strokeStyle = 'rgb(255,60,0)'; x.lineWidth = w; x.beginPath(); x.moveTo(pts[0], pts[1]); x.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); x.stroke(); };
    const FV = [[.80, .04, .36, .16], [.95, .13, .42, .22], [.91, .27, .44, .30], [.87, .40, .44, .37], [.72, .49, .40, .43], [.52, .545, .3, .5]], HV = [[.72, .62, .4, .56], [.75, .73, .42, .62], [.66, .88, .38, .68], [.5, .93, .3, .72], [.3, .87, .18, .7]];
    x.save(); fore(); x.clip(); FV.forEach(v => vein([.01, .53, v[2], v[3], v[0], v[1]], .0085)); x.strokeStyle = 'rgb(210,60,0)'; x.lineWidth = .0036;
    const Q = (v, y0, u) => [(1 - u) ** 2 * .01 + 2 * (1 - u) * u * v[2] + u * u * v[0], (1 - u) ** 2 * y0 + 2 * (1 - u) * u * v[3] + u * u * v[1]];
    const cross = (VV) => { for (let i = 0; i < VV.length - 1; i++) for (let k = 0; k < 6; k++) { const u = .3 + k * .11 + R() * .05, a = Q(VV[i], .53, u), b = Q(VV[i + 1], .53, u + (R() - .5) * .06), mx = lerp(a[0], b[0], .5); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(mx, a[1] + (b[1] - a[1]) * .25); x.lineTo(mx, a[1] + (b[1] - a[1]) * .75); x.lineTo(b[0], b[1]); x.stroke(); if (R() < .45) { x.fillStyle = 'rgb(255,90,0)'; x.beginPath(); x.arc(mx, (a[1] + b[1]) / 2, .0062, 0, 6.3); x.fill(); } } };
    cross(FV); x.restore(); x.save(); hind(); x.clip(); HV.forEach(v => vein([.01, .54, v[2], v[3], v[0], v[1]], .0075)); x.strokeStyle = 'rgb(210,60,0)'; x.lineWidth = .0034; cross(HV); x.restore();
    for (const f of [hind, fore]) { f(); x.strokeStyle = 'rgb(120,90,0)'; x.lineWidth = .011; x.stroke(); f(); x.strokeStyle = 'rgb(255,60,0)'; x.lineWidth = .0035; x.stroke(); }
  }); t.anisotropy = 16; return t;
};
export const grilleTex = () => ctex(512, 512, (x, w, h) => {      // façade d'ampli : tissu, liseré, plaque chromée
  const R = rng(4); x.fillStyle = '#0b0b0d'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let a = 0; a < w; a += 4) { const v = 16 + ((a + y) / 4 % 2) * 16 + R() * 10 | 0; x.fillStyle = `rgb(${v},${v},${v + 2})`; x.fillRect(a, y, 3, 3); }
  x.strokeStyle = '#e8e4d8'; x.lineWidth = 7; x.strokeRect(16, 16, w - 32, h - 32); x.strokeStyle = '#b8bcc4'; x.lineWidth = 2; x.strokeRect(27, 27, w - 54, h - 54);
}, { srgb: true });
export const panelTex = () => ctex(512, 96, (x, w, h) => {        // panneau de réglages, sans texte
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d9dde2'); g.addColorStop(.5, '#8f959d'); g.addColorStop(1, '#c4c8ce'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const a = 60 + i * 44; x.fillStyle = '#15161a'; x.beginPath(); x.arc(a, h / 2, 15, 0, 6.3); x.fill(); x.strokeStyle = '#f0f0f0'; x.lineWidth = 3; const q = -2 + hs(i) * 4; x.beginPath(); x.moveTo(a, h / 2); x.lineTo(a + Math.sin(q) * 13, h / 2 - Math.cos(q) * 13); x.stroke(); } x.fillStyle = '#22252b'; x.fillRect(458, 26, 26, 44);
}, { srgb: true });
export const flagTex = () => ctex(768, 512, (x, w, h) => {        // drapeau stylisé : sept bandes et une seule grande étoile
  for (let i = 0; i < 7; i++) { x.fillStyle = i % 2 ? '#F5F2E8' : '#C8102E'; x.fillRect(0, i * h / 7, w, h / 7 + 1); } x.fillStyle = '#1748B5'; x.fillRect(0, 0, w * .42, h * 4 / 7); x.fillStyle = '#F5F2E8'; const cx = w * .21, cy = h * 2 / 7 + 4, r = h * .22; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .4 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.fill();
}, { srgb: true });

// ---------------------------------------------------------------- géométries
export function merge(list) {     // [géométrie, matrice?]…
  const P = [], N = [], U = []; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [g0, m] of list) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; if (m) nm.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
}
export const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(sx, sy, sz));
const UP = V3(0, 1, 0);
export const strut = (a, b, r = .03, seg = 8, r2 = r) => { const A = V3(...a), B = V3(...b), d = B.clone().sub(A), L = d.length(); return [new THREE.CylinderGeometry(r2, r, L, seg), new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V3(1, 1, 1))]; };
export const starShape = (r, k = .4, hole = 0) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * k : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); if (hole) { const h = new THREE.Path(); for (let i = 9; i >= 0; i--) { const a = Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? r * k : r) * hole; h[i < 9 ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } h.closePath(); s.holes.push(h); } return s; };
export const starPts = (r, n, k = .4) => { const V = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * k : r; V.push([Math.cos(a) * q, Math.sin(a) * q]); } const out = []; for (let i = 0; i < n; i++) { const f = i / n * 10, a = Math.floor(f), b = f - a, p = V[a % 10], q = V[(a + 1) % 10]; out.push([lerp(p[0], q[0], b), lerp(p[1], q[1], b)]); } return out; };
export const extr = (shape, depth, bevel = .03, seg = 2) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 10 }); g.translate(0, 0, -depth / 2); return g; };
export const rrect = (w, h, r) => { const s = new THREE.Shape(), a = -w / 2, b = -h / 2; s.moveTo(a + r, b); s.lineTo(a + w - r, b); s.quadraticCurveTo(a + w, b, a + w, b + r); s.lineTo(a + w, b + h - r); s.quadraticCurveTo(a + w, b + h, a + w - r, b + h); s.lineTo(a + r, b + h); s.quadraticCurveTo(a, b + h, a, b + h - r); s.lineTo(a, b + r); s.quadraticCurveTo(a, b, a + r, b); return s; };
export function inst(geo, mat, n, scene) { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) m.setMatrixAt(i, z); if (scene) scene.add(m); return m; }

// ---------------------------------------------------------------- matières maison
const SH = (vs, fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, ...o });
export { SH };
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
// faisceaux volumétriques : cône d'apex à l'origine, vers -Y, longueur 1 ; couleur et intensité par instance
export function beams(n, G, scene) {
  const g = new THREE.CylinderGeometry(.045, 1, 1, 28, 1, true); g.translate(0, -.5, 0); const m = inst(g, null, n, scene);
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  m.material = SH(`attribute vec3 aC; varying vec3 vC,vN,vV,vW; varying float vY; void main(){ vC=aC; vY=-position.y; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vec4 v=viewMatrix*w; vV=-v.xyz; vec3 nn=normalize(vec3(position.x,0.,position.z)); vN=mat3(viewMatrix)*mat3(modelMatrix)*mat3(instanceMatrix)*nn; gl_Position=projectionMatrix*v; }`,
    `uniform sampler2D uN; uniform float uT; varying vec3 vC,vN,vV,vW; varying float vY; void main(){ float e=abs(dot(normalize(vN),normalize(vV))); e=pow(e,2.2); float nz=texture2D(uN,vW.xy*.09+vec2(uT*.02,-uT*.035)).r*texture2D(uN,vW.zy*.17+vec2(-uT*.03,uT*.02)).g*2.6; float f=(pow(max(0.,1.-vY),1.35)+.16*(1.-smoothstep(.90,1.,vY)))*(1.+3.*exp(-vY*14.)); gl_FragColor=vec4(vC*e*f*(.35+nz),1.); }`,
    { uN: G.uN, uT: G.uT }, { ...ADD, side: THREE.DoubleSide });
  const q = new THREE.Quaternion(), dn = V3(0, -1, 0), M = new THREE.Matrix4(), p = V3(), d = V3(), s = V3();
  m.set = (i, x, y, z, tx, ty, tz, spread, len, r, gg, b, I) => { p.set(x, y, z); d.set(tx - x, ty - y, tz - z).normalize(); q.setFromUnitVectors(dn, d); if (I <= .002) len = 0; s.set(spread * len, len, spread * len); m.setMatrixAt(i, M.compose(p, q, s)); const a = g.attributes.aC.array; a[i * 3] = r * I; a[i * 3 + 1] = gg * I; a[i * 3 + 2] = b * I; };
  m.done = () => { m.instanceMatrix.needsUpdate = true; g.attributes.aC.needsUpdate = true; }; m.renderOrder = 5; return m;
}
// fumée : grands panneaux face caméra, bruit animé, éclairés de deux couleurs (gauche, droite)
export function smoke(n, P, G, U, scene) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  const a = new Float32Array(n * 4), b = new Float32Array(n * 2), R = rng(P.seed || 21); for (let i = 0; i < n; i++) { a[i * 4] = lerp(P.x[0], P.x[1], R()); a[i * 4 + 1] = lerp(P.y[0], P.y[1], R() * R()); a[i * 4 + 2] = lerp(P.z[0], P.z[1], (i + R()) / n); a[i * 4 + 3] = lerp(P.s[0], P.s[1], R()); b[i * 2] = R(); b[i * 2 + 1] = R(); }
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(b, 2));
  const m = new THREE.Mesh(g, SH(`attribute vec4 aP; attribute vec2 aS; uniform float uT,uWind; varying vec2 vU; varying vec2 vS; varying float vX,vZ; void main(){ vU=position.xy; vS=aS; vec3 c=aP.xyz; c.x+=sin(uT*.13+aS.x*6.3)*1.2+uWind*fract(uT*.02+aS.y); vec4 v=viewMatrix*vec4(c,1.); float an=aS.x*6.28+uT*(aS.y-.5)*.12; vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xy; v.xy+=q*aP.w*vec2(1.,.72); vX=c.x; vZ=-v.z; gl_Position=projectionMatrix*v; }`,
    `uniform sampler2D uN; uniform float uT,uD,uW; uniform vec3 uA,uB,uM; varying vec2 vU,vS; varying float vX,vZ; void main(){ float r=dot(vU,vU); if(r>1.)discard; vec2 u=vU*.32+vS*7.; float n=texture2D(uN,u+vec2(uT*.012,-uT*.02)).r; n=mix(n,texture2D(uN,u*2.3-vec2(uT*.02,uT*.03)).g,.42); float a=pow(1.-r,1.4)*smoothstep(.28,.82,n)*uD*smoothstep(.4,3.2,vZ); vec3 c=mix(uA,uB,smoothstep(-uW,uW,vX))+uM*exp(-vX*vX*.10); gl_FragColor=vec4(c*a*(.55+n*.9),a*.55); }`,
    { uN: G.uN, uT: G.uT, uWind: { value: P.wind || 0 }, uW: { value: P.w || 6 }, ...U }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return m;
}
// étincelles : trajectoires calculées sur la carte graphique, traits étirés selon la vitesse (flou de mouvement)
export class Sparks {
  constructor(max) { this.A = new Float32Array(max * 4); this.V = new Float32Array(max * 4); this.K = new Float32Array(max * 4); this.D = new Float32Array(max * 3); this.n = 0; this.max = max; }
  add(t0, x, y, z, vx, vy, vz, life, r, g, b, size, grav = 4, drag = 1, tw = 0) { const i = this.n++; if (i >= this.max) { this.n = this.max; return; } this.A.set([x, y, z, t0], i * 4); this.V.set([vx, vy, vz, life], i * 4); this.K.set([r, g, b, size], i * 4); this.D.set([grav, drag, tw], i * 3); }
  mesh(G, scene) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = this.n;
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(this.A.slice(0, this.n * 4), 4)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(this.V.slice(0, this.n * 4), 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(this.K.slice(0, this.n * 4), 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(this.D.slice(0, this.n * 3), 3));
    const m = new THREE.Mesh(g, SH(`attribute vec4 aA,aV,aK; attribute vec3 aD; uniform float uT,uAsp; varying vec2 vU; varying vec3 vC; vec3 P(float a){ float k=max(aD.y,.001),e=(1.-exp(-k*a))/k; return aA.xyz+aV.xyz*e-vec3(0.,aD.x,0.)*(a-e)/k; }
      void main(){ float a=uT-aA.w; vU=position.xy; vC=vec3(0.); if(a<0.||a>aV.w){ gl_Position=vec4(3.,3.,3.,1.); return; } mat4 vp=projectionMatrix*viewMatrix; vec4 c0=vp*vec4(P(a),1.),c1=vp*vec4(P(max(0.,a-.04)),1.); if(c0.w<.1||c1.w<.1){ gl_Position=vec4(3.,3.,3.,1.); return; }
      vec2 s0=c0.xy/c0.w,s1=c1.xy/c1.w,d=(s0-s1)*vec2(uAsp,1.); float L=length(d); d=L>1e-5?d/L:vec2(0.,1.); vec2 n=vec2(-d.y,d.x); float z=max(aK.w*projectionMatrix[1][1]/c0.w,.0016); vec2 b=position.y>0.?s0:s1; b+=(n*position.x*z+d*position.y*z)/vec2(uAsp,1.); float q=a/aV.w; vC=aK.rgb*pow(1.-q,1.2)*(1.-aD.z*step(.5,fract(uT*13.+aA.x*31.+aV.x*17.))); vec4 c=position.y>0.?c0:c1; gl_Position=vec4(b*c.w,c.z,c.w); }`,
      `varying vec2 vU; varying vec3 vC; void main(){ float x=1.-abs(vU.x); float y=smoothstep(1.,.2,abs(vU.y)); gl_FragColor=vec4(vC*x*x*y,1.); }`, { uT: G.uT, uAsp: G.uAsp }, { ...ADD, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 8; scene.add(m); return m;
  }
}
// confettis métalliques : petites plaques qui tournoient et accrochent la lumière
export function confetti(list, G, U, scene) {      // liste : [t0, x,y,z, vx,vy,vz, vie, r,g,b, taille]
  const n = list.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -.6, 0, 1, -.6, 0, 1, .6, 0, -1, .6, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  const A = new Float32Array(n * 4), V = new Float32Array(n * 4), K = new Float32Array(n * 4); list.forEach((q, i) => { A.set([q[1], q[2], q[3], q[0]], i * 4); V.set([q[4], q[5], q[6], q[7]], i * 4); K.set([q[8], q[9], q[10], q[11]], i * 4); });
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(V, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 4));
  const m = new THREE.Mesh(g, SH(`attribute vec4 aA,aV,aK; uniform float uT; varying vec3 vC,vN,vW; void main(){ float a=uT-aA.w; if(a<0.||a>aV.w){ gl_Position=vec4(3.,3.,3.,1.); return; } float k=1.6,e=(1.-exp(-k*a))/k; vec3 p=aA.xyz+aV.xyz*e-vec3(0.,1.5,0.)*(a-e); float s=aA.x*13.7+aA.z*7.1+aV.y*3.; p.x+=sin(a*2.3+s)*.22; p.z+=cos(a*1.9+s)*.18; float r=a*(3.+3.*fract(s))+s, q=a*(2.+4.*fract(s*1.7))+s*2.; mat3 X=mat3(1.,0.,0.,0.,cos(r),sin(r),0.,-sin(r),cos(r)),Y=mat3(cos(q),0.,-sin(q),0.,1.,0.,sin(q),0.,cos(q)); mat3 M=Y*X; vN=M*vec3(0.,0.,1.); vec3 w=p+M*(position*aK.w); vW=w; vC=aK.rgb*smoothstep(0.,.15,aV.w-a); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    `uniform vec3 uLa,uLb; varying vec3 vC,vN,vW; void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vW); if(dot(N,V)<0.)N=-N; vec3 A=normalize(vec3(-.6,.7,.4)),B=normalize(vec3(.6,.6,.5)); float sa=pow(max(0.,dot(N,normalize(A+V))),36.),sb=pow(max(0.,dot(N,normalize(B+V))),36.); vec3 c=vC*(uLa*(.25+max(0.,dot(N,A)))+uLb*(.25+max(0.,dot(N,B))))+(uLa*sa+uLb*sb)*1.6; gl_FragColor=vec4(c,1.); }`, { uT: G.uT, ...U }, { side: THREE.DoubleSide }));
  m.frustumCulled = false; scene.add(m); return m;
}
// tissus au vent : bandes et drapeaux
export function cloth(w, h, sx, sy, G, U, map) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h, sx, sy), SH(`uniform float uT,uDep,uPh,uAmp; varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec3 p=position; float v=uv.${map ? 'x' : 'y'}; ${map
      ? 'float a=uAmp*v; p.z+=sin(v*7.-uT*4.2+uPh)*.34*a+sin(v*13.+uv.y*4.-uT*6.1+uPh)*.11*a; p.y+=sin(v*5.-uT*3.1+uPh)*.12*a-v*v*.35; p.x*=1.-.08*v;'
      : 'v*=uDep; float a=uAmp*v, u=uv.x-.5, tw=sin(v*3.4-uT*1.7+uPh)*1.25*a+u*.0; float X=p.x*cos(tw), Z=p.x*sin(tw); p.y=v*' + h.toFixed(2) + '; p.z=Z+sin(u*19.+v*5.+uPh)*.055*(.5+v)+sin(u*8.+v*11.-uT*7.)*.10*a; p.x=X; p.x+=sin(v*5.2-uT*3.6+uPh)*.62*a+sin(v*11.5-uT*6.6+uPh*2.)*.20*a*v+a*v*1.5; p.z+=cos(v*6.3-uT*4.1+uPh*1.7)*.62*a+v*v*1.4; p.y-=v*v*1.9+sin(v*8.-uT*5.)*.18*a;'} vec4 q=modelMatrix*vec4(p,1.); vW=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }`,
    `uniform vec3 uCol,uLa,uLb,uLc; uniform sampler2D uMap; varying vec2 vU; varying vec3 vW; void main(){ vec3 N=normalize(cross(dFdx(vW),dFdy(vW))),V=normalize(cameraPosition-vW); if(dot(N,V)<0.)N=-N; vec3 b=${map ? 'texture2D(uMap,vU).rgb' : 'uCol'}; float a=max(0.,dot(N,normalize(vec3(-.8,.35,.5)))),c=max(0.,dot(N,normalize(vec3(.8,.35,.5)))),k=max(0.,dot(N,normalize(vec3(0.,.8,.6)))); float rim=pow(max(0.,1.-abs(dot(N,V))),2.); float sh=pow(max(0.,dot(reflect(-V,N),normalize(vec3(0.,.7,.7)))),18.); gl_FragColor=vec4(b*(uLa*(a+.12)+uLb*(c+.12)+uLc*(k+.1))+b*rim*(uLa+uLb)*.35+sh*(uLa+uLb+uLc)*.12,1.); }`,
    { uT: G.uT, uDep: { value: 1 }, uPh: { value: 0 }, uAmp: { value: 1 }, uCol: { value: C('#C8102E') }, uMap: { value: map || null }, ...U }, { side: THREE.DoubleSide }));
}
// aile de papillon : nervures lumineuses parcourues d'impulsions, membrane irisée
export const wingMat = (map, G, U, hero) => SH(`attribute float aSide; ${hero ? 'uniform float uFlap;' : 'attribute vec3 aB;'} uniform float uT; varying vec2 vU; varying vec3 vW; varying float vB,vG;
  void main(){ vU=uv; vB=abs(aSide)<.5?1.:0.; vec3 p=position; float fl; ${hero ? 'fl=uFlap; vG=1.;' : 'fl=.15+sin(uT*aB.y+aB.x)*1.05; vG=aB.z;'} float bend=${hero ? 'p.x*p.x*sin(fl*1.3)*.16*sign(aSide)' : '0.'}; if(vB<.5){ float a=fl*aSide; float x=p.x; p.x=cos(fl)*x; p.y+=sin(fl)*abs(x)+bend*sign(x); } ${hero ? 'vec4 w=modelMatrix*vec4(p,1.);' : 'vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);'} vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  `uniform sampler2D uMap; uniform float uT,uGl; uniform vec3 uCol,uCol2; varying vec2 vU; varying vec3 vW; varying float vB,vG; void main(){ vec3 N=normalize(cross(dFdx(vW),dFdy(vW))),V=normalize(cameraPosition-vW); float f=abs(dot(N,V));
  if(vB>.5){ gl_FragColor=vec4(vec3(.012,.02,.018)+uCol*.35*pow(max(0.,1.-f),2.)*uGl,1.); return; } vec4 x=texture2D(uMap,vU); if(x.a<.45)discard; float d=length(vU-vec2(0.,.47)); float pu=pow(.5+.5*sin(d*16.-uT*8.),8.); vec3 ir=.5+.5*cos(6.283*(vec3(.02,.36,.68)+f*1.25+d*.7)); vec3 col=mix(uCol,uCol2,vG<0.?1.:0.);
  vec3 c=col*x.r*(1.1+3.4*pu)*uGl+ir*(.02+.10*(1.-f))*(.35+x.g)*(.25+uGl*.75)+col*x.g*.10*uGl; ${hero ? 'float al=clamp(.30+x.r*.7+(1.-f)*.3,0.,1.); gl_FragColor=vec4(c*al,al);' : 'gl_FragColor=vec4(c,1.);'} }`,
  { uMap: { value: map }, uT: G.uT, uGl: { value: 1 }, uCol: { value: C('#A6FF42') }, uCol2: { value: C('#59ffd0') }, ...(hero ? { uFlap: { value: 0 } } : {}), ...U }, { side: THREE.DoubleSide, ...(hero ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false } : {}) });
export function wingGeo(seg = 1) {     // corps le long de +Z, ailes en ±X
  const P = [], U = [], S = []; const q = (a, b, c, d, u, s) => { [a, b, c, a, c, d].forEach((k, i) => P.push(...k)); [u[0], u[1], u[2], u[0], u[2], u[3]].forEach(k => U.push(...k)); for (let i = 0; i < 6; i++) S.push(s); };
  for (const sd of [1, -1]) for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) { const u0 = i / seg, u1 = (i + 1) / seg, v0 = j / seg, v1 = (j + 1) / seg, X = (u, v) => [sd * u, 0, (v - .45) * 1.0]; q(X(u0, v0), X(u1, v0), X(u1, v1), X(u0, v1), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], sd); }
  if (seg === 1) { const b = [[0, .05, .0], [.05, 0, 0], [0, -.05, 0], [-.05, 0, 0]], h = [0, 0, .42], t = [0, 0, -.40]; for (let i = 0; i < 4; i++) { const a = b[i], c = b[(i + 1) % 4]; for (const e of [h, t]) { P.push(...a, ...c, ...e); U.push(0, 0, 0, 0, 0, 0); S.push(0, 0, 0); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(S, 1)); return g;
}

// ---------------------------------------------------------------- essaim (boids : séparation, alignement, cohésion par la cible)
export class Swarm {
  constructor(n, map, G, size = .3) {
    this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.on = new Float32Array(n); this.t = -1; this.key = ''; this.R = rng(77);
    const g = wingGeo(1), b = new Float32Array(n * 3); for (let i = 0; i < n; i++) { b[i * 3] = hs(i) * 6.28; b[i * 3 + 1] = 22 + hs(i + 9) * 16; b[i * 3 + 2] = hs(i + 5) < .18 ? -1 : 1; }
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 3)); this.mat = wingMat(map, G, {}, false); this.mesh = inst(g, this.mat, n); this.size = size; this.head = new Int32Array(4096); this.nx = new Int32Array(n); this.tg = [0, 0, 0];
  }
  // target(i, t, out) : cible ; init(i, out) : départ ; rel(i) : instant de sortie ; kick(t) : dispersion
  run(key, t, o) {
    if (this.key !== key || t < this.t - .02 || t - this.t > 9) { this.key = key; this.t = o.t0; for (let i = 0; i < this.n; i++) { o.init(i, this.tg); this.p.set(this.tg, i * 3); this.v[i * 3] = hs(i) - .5; this.v[i * 3 + 1] = hs(i + 1) - .5; this.v[i * 3 + 2] = hs(i + 2) - .5; } }
    const H = 1 / 40; let guard = 0; while (this.t + H <= t && guard++ < 420) { this.step(H, o); this.t += H; } this.draw(t, o);
  }
  step(h, o) {
    const { p, v, n, head, nx, tg } = this, cs = o.cell || 1.1, t = this.t, kk = o.kick ? o.kick(t) : 0, sp = o.speed || 5, ac = o.acc || 5; head.fill(-1);
    const key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 4095;
    for (let i = 0; i < n; i++) { const k = key(Math.floor(p[i * 3] / cs), Math.floor(p[i * 3 + 1] / cs), Math.floor(p[i * 3 + 2] / cs)); nx[i] = head[k]; head[k] = i; }
    for (let i = 0; i < n; i++) {
      if (o.rel && t < o.rel(i)) continue; const a = i * 3, X = p[a], Y = p[a + 1], Z = p[a + 2]; let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, c = 0; const ix = Math.floor(X / cs), iy = Math.floor(Y / cs), iz = Math.floor(Z / cs);
      for (let d = 0; d < 7 && c < 7; d++) { let j = head[key(ix + (d === 1) - (d === 2), iy + (d === 3) - (d === 4), iz + (d === 5) - (d === 6))], g = 0; while (j >= 0 && c < 7 && g++ < 12) { if (j !== i) { const b = j * 3, dx = X - p[b], dy = Y - p[b + 1], dz = Z - p[b + 2], q = dx * dx + dy * dy + dz * dz; if (q < cs * cs && q > 1e-6) { const f = 1 / (q + .05); sx += dx * f; sy += dy * f; sz += dz * f; ax += v[b]; ay += v[b + 1]; az += v[b + 2]; c++; } } j = nx[j]; } }
      o.target(i, t, tg); let dx = tg[0] - X, dy = tg[1] - Y, dz = tg[2] - Z; const L = Math.hypot(dx, dy, dz) + 1e-4, g = Math.min(1, L / 1.2) * sp / L; dx *= g; dy *= g; dz *= g;
      let fx = (dx - v[a]) * ac, fy = (dy - v[a + 1]) * ac, fz = (dz - v[a + 2]) * ac; if (c) { fx += sx * 1.5 + (ax / c - v[a]) * 1.2; fy += sy * 1.5 + (ay / c - v[a + 1]) * 1.2; fz += sz * 1.5 + (az / c - v[a + 2]) * 1.2; }
      const w = 3.5; fx += Math.sin(t * 5.3 + i * 1.7) * w; fy += Math.sin(t * 6.1 + i * 2.3) * w; fz += Math.cos(t * 4.7 + i * .9) * w;
      if (kk > .01) { const r = o.kc || [0, 0, 0], ex = X - r[0], ey = Y - r[1], ez = Z - r[2], q = kk * 34 / (1 + Math.hypot(ex, ey, ez) * .12) / (Math.hypot(ex, ey, ez) + .3); fx += ex * q; fy += ey * q; fz += ez * q; }
      v[a] += fx * h; v[a + 1] += fy * h; v[a + 2] += fz * h; const s = Math.hypot(v[a], v[a + 1], v[a + 2]), mx = sp * 2.2; if (s > mx) { v[a] *= mx / s; v[a + 1] *= mx / s; v[a + 2] *= mx / s; } p[a] += v[a] * h; p[a + 1] += v[a + 1] * h; p[a + 2] += v[a + 2] * h; if (o.floor != null && p[a + 1] < o.floor) { p[a + 1] = o.floor; v[a + 1] = Math.abs(v[a + 1]); }
    }
  }
  draw(t, o) {
    const e = this.mesh.instanceMatrix.array, { p, v } = this, S = o.size || this.size; for (let i = 0; i < this.n; i++) { const a = i * 3, s = (o.rel ? ss(o.rel(i), o.rel(i) + .25, t) : 1) * (o.hide && o.hide(i, t) ? 0 : 1) * S * (.75 + hs(i + 3) * .55), k = i * 16; let fx = v[a], fy = v[a + 1] * .7, fz = v[a + 2], L = Math.hypot(fx, fy, fz) + 1e-5; fx /= L; fy /= L; fz /= L; let rx = fz, rz = -fx, q = Math.hypot(rx, rz) + 1e-5; rx /= q; rz /= q; const ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx; e[k] = rx * s; e[k + 1] = 0; e[k + 2] = rz * s; e[k + 3] = 0; e[k + 4] = ux * s; e[k + 5] = uy * s; e[k + 6] = uz * s; e[k + 7] = 0; e[k + 8] = fx * s; e[k + 9] = fy * s; e[k + 10] = fz * s; e[k + 11] = 0; e[k + 12] = p[a]; e[k + 13] = p[a + 1]; e[k + 14] = p[a + 2]; e[k + 15] = 1; } this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- sol noir laqué : vraie réflexion (la scène est rendue une seconde fois, en miroir)
export class Mirror {
  constructor(G) { this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: true }); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false; this.R = new THREE.Matrix4().makeScale(1, -1, 1); this.X = new THREE.Matrix4().makeScale(-1, 1, 1);
    this.u = { tR: { value: this.rt.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uN: G.uN, uT: G.uT, uPool: { value: new THREE.Vector4(0, 0, 1.6, 0) }, uTint: { value: C('#05060a') }, uK: { value: 1 }, uFog: { value: C('#000') } };
    this.mat = SH(`varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      `uniform sampler2D tR,uN; uniform vec2 uRes; uniform vec4 uPool; uniform vec3 uTint,uFog; uniform float uK,uT; varying vec3 vW; void main(){ vec2 s=gl_FragCoord.xy/uRes; s.x=1.-s.x; vec3 V=normalize(cameraPosition-vW); float ds=length(cameraPosition-vW); float r=texture2D(uN,vW.xz*.11).r, r2=texture2D(uN,vW.xz*.9).g; float b=(.0015+.010*r*r+.004*r2)*clamp(ds*.16,.4,1.6); vec2 j=(vec2(r2,texture2D(uN,vW.xz*.9+.5).b)-.5)*.004; vec3 c=vec3(0.); float w=0.; for(int i=0;i<9;i++){ float f=float(i)/8.; float k=1.-f*.75; vec2 o=vec2((mod(float(i),2.)-.5)*b*.7*f,-b*f*3.2+b*.5); c+=texture2D(tR,clamp(s+j+o,0.,1.)).rgb*k; w+=k; } c/=w; float F=mix(.20,.95,pow(1.-max(0.,V.y),3.)); float sc=smoothstep(.62,.75,texture2D(uN,vec2(vW.x*.03,vW.z*1.4)).b)*.35; vec2 d=vW.xz-uPool.xy; float pr=length(d)/uPool.z; float pool=uPool.w*(1.-smoothstep(.55,1.04,pr))*(.45+.8*r)*(1.-.35*pr); vec3 col=uTint*(1.+r)+c*F*uK*(1.-sc*.6)+pool*vec3(.062,.066,.076)*(1.+sc*.35); float fg=smoothstep(14.,34.,length(vW.xz)); gl_FragColor=vec4(mix(col,uFog,fg),1.); }`, this.u); }
  size(w, h, W, H) { this.rt.setSize(Math.max(2, w | 0), Math.max(2, h | 0)); this.u.uRes.value.set(W, H); }
  render(rd, scene, cam, floor, hide) { const c = this.cam; c.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, this.R); c.matrixWorld.copy(c.matrixWorldInverse).invert(); c.projectionMatrix.multiplyMatrices(this.X, cam.projectionMatrix); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); floor.visible = false; const v = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); rd.setRenderTarget(this.rt); rd.clear(); rd.render(scene, c); floor.visible = true; hide.forEach((o, i) => { o.visible = v[i]; }); }
}

// ---------------------------------------------------------------- post-traitement : bloom, profondeur de champ, distorsions, ACES, grain
export class Post {
  constructor(rd, G, samples) {
    this.rd = rd; const hf = THREE.HalfFloatType; this.scene = new THREE.WebGLRenderTarget(8, 8, { type: hf, samples, depthTexture: new THREE.DepthTexture(8, 8) }); this.scene.depthTexture.type = THREE.UnsignedIntType;
    this.mip = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(8, 8, { type: hf, depthBuffer: false })); this.up = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(8, 8, { type: hf, depthBuffer: false })); this.dof = new THREE.WebGLRenderTarget(8, 8, { type: hf, depthBuffer: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.BufferGeometry(), null); this.quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad);
    const vs = `varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`, NB = { depthTest: false, depthWrite: false, blending: THREE.NoBlending };
    this.mBr = SH(vs, `uniform sampler2D t; uniform vec2 px; uniform float th; varying vec2 vU; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)<.5?-1.:1.); vec3 s=min(texture2D(t,vU+o*px).rgb,vec3(9.)); float k=1./(1.+max(s.r,max(s.g,s.b))); c+=s*k; w+=k; } c/=w; float l=max(c.r,max(c.g,c.b)); float q=clamp(l-th+.35,0.,.7); q=q*q/1.4; c*=max(q,l-th)/max(l,1e-4); gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: .85 } }, NB);
    this.mDn = SH(vs, `uniform sampler2D t; uniform vec2 px; varying vec2 vU; void main(){ vec3 c=texture2D(t,vU).rgb*4.; c+=texture2D(t,vU+px).rgb+texture2D(t,vU-px).rgb+texture2D(t,vU+vec2(px.x,-px.y)).rgb+texture2D(t,vU+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(c/8.,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, NB);
    this.mUp = SH(vs, `uniform sampler2D t,b; uniform vec2 px; uniform float k; varying vec2 vU; void main(){ vec3 c=vec3(0.); c+=texture2D(t,vU+vec2(-2.,0.)*px).rgb+texture2D(t,vU+vec2(2.,0.)*px).rgb+texture2D(t,vU+vec2(0.,2.)*px).rgb+texture2D(t,vU+vec2(0.,-2.)*px).rgb; c+=2.*(texture2D(t,vU+px).rgb+texture2D(t,vU-px).rgb+texture2D(t,vU+vec2(px.x,-px.y)).rgb+texture2D(t,vU+vec2(-px.x,px.y)).rgb); gl_FragColor=vec4(texture2D(b,vU).rgb+c/12.*k,1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, NB);
    const dz = `float lz(float d,vec2 nf){ return nf.x*nf.y/(nf.y-d*(nf.y-nf.x)); }`;
    this.mDf = SH(vs, `uniform sampler2D t,tD; uniform vec2 nf; uniform float asp,fo,ap; uniform int nT; varying vec2 vU; ${dz} float coc(vec2 u){ float z=lz(texture2D(tD,u).r,nf); return clamp(abs(z-fo)/z*ap,0.,1.); } void main(){ float c0=coc(vU); vec3 c=texture2D(t,vU).rgb; float w=1.; for(int i=0;i<nT;i++){ float r=sqrt((float(i)+.5)/float(nT)),a=float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*r*.022; o.x/=asp; vec2 u=vU+o; float ci=coc(u); float k=smoothstep(r-.12,r+.05,max(ci,c0*.0+ci)); k=max(k,smoothstep(r-.1,r+.05,c0)*step(ci,1.)*ci); vec3 s=min(texture2D(t,u).rgb,vec3(18.)); c+=s*k; w+=k; } gl_FragColor=vec4(c/w,1.); }`, { t: { value: null }, tD: { value: null }, nf: { value: new THREE.Vector2(.1, 200) }, asp: G.uAsp, fo: { value: 4 }, ap: { value: 0 }, nT: { value: 30 } }, NB);
    this.f = { t: { value: this.scene.texture }, tB: { value: null }, tF: { value: null }, tD: { value: this.scene.depthTexture }, uN: G.uN, uT: G.uT, asp: G.uAsp, nf: this.mDf.uniforms.nf, fo: this.mDf.uniforms.fo, ap: this.mDf.uniforms.ap, bloom: { value: .8 }, ca: { value: .002 }, expo: { value: 1 }, sat: { value: 1.05 }, vig: { value: .5 }, grain: { value: .045 }, zoom: { value: 0 }, veil: { value: 0 }, veilC: { value: C('#334') }, flash: { value: new THREE.Color(0, 0, 0) }, fade: { value: 1 }, rip: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, shift: { value: 0 } };
    this.mFi = SH(vs, `uniform sampler2D t,tB,tF,tD,uN; uniform float uT,asp,fo,ap,bloom,ca,expo,sat,vig,grain,zoom,veil,fade,shift; uniform vec2 nf; uniform vec3 veilC,flash; uniform vec4 rip[3]; varying vec2 vU; ${dz}
      vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      vec3 S(vec2 u){ vec3 c=texture2D(t,u).rgb; if(ap>.001){ float z=lz(texture2D(tD,u).r,nf),k=clamp(abs(z-fo)/z*ap,0.,1.); c=mix(c,texture2D(tF,u).rgb,smoothstep(.04,.28,k)); } return c; }
      void main(){ vec2 u=vU; for(int i=0;i<3;i++){ if(rip[i].w>.0001){ vec2 d=(u-rip[i].xy)*vec2(asp,1.); float l=length(d)+1e-4; float q=(l-rip[i].z)*7.; float w=rip[i].w*sin((l-rip[i].z)*55.)*exp(-q*q); u+=d/l*w/vec2(asp,1.); } }
      if(shift>.001){ float b=floor(u.y*34.+uT*3.); u.x+=(fract(sin(b*91.7+floor(uT*9.))*4375.)-.5)*shift*.03*step(.72,fract(sin(b*17.3+floor(uT*7.))*915.)); }
      vec2 d=u-.5; float r2=dot(d,d); vec3 c; if(zoom>.002){ c=vec3(0.); float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.); for(int i=0;i<12;i++){ float f=(float(i)+n)/12.; vec2 q=.5+d*(1.-zoom*f); vec2 o=d*ca*r2*4.; c+=vec3(texture2D(t,q+o).r,texture2D(t,q).g,texture2D(t,q-o).b); } c/=12.; } else { vec2 o=d*ca*(.35+r2*4.); vec3 m=S(u); c=vec3(S(u+o).r,m.g,S(u-o).b); }
      c+=texture2D(tB,u).rgb*bloom; if(veil>.002){ float n=texture2D(uN,vU*vec2(asp,1.)*.55+vec2(uT*.05,-uT*.16)).r*.6+texture2D(uN,vU*vec2(asp,1.)*1.4+vec2(-uT*.09,-uT*.22)).g*.4; float k=smoothstep(1.-veil*1.25,1.45-veil*1.1,n); c=mix(c,veilC*(.35+n*1.1),k); }
      c+=flash; c*=expo; c=aces(c*1.35); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=pow(max(c,0.),vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.22); c*=1.-vig*smoothstep(.12,.62,r2*1.15); float g=fract(sin(dot(gl_FragCoord.xy+fract(uT*7.13)*811.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*grain*(1.-.5*l); gl_FragColor=vec4(clamp(c*fade,0.,1.),1.); }`, this.f, NB);
  }
  size(W, H) { this.W = W; this.H = H; this.scene.setSize(W, H); let w = W, h = H; for (let i = 0; i < 5; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.mip[i].setSize(w, h); if (i < 4) this.up[i].setSize(w, h); } this.dof.setSize(Math.max(2, W >> 1), Math.max(2, H >> 1)); }
  // niveau d'allègement (0 : tout, 5 : l'essentiel) : anticrénelage, puis nombre de points du flou
  niveau(n, base) { const s = base ? [4, 2, 0, 0, 0, 0][n] : 0; if (this.scene.samples !== s) { this.scene.dispose(); this.scene.samples = s; } this.mDf.uniforms.nT.value = [30, 22, 16, 12, 9, 7][n]; }
  pass(m, rt) { this.quad.material = m; this.rd.setRenderTarget(rt); this.rd.render(this.qs, this.cam); }
  end(cam) {
    const px = (u, r) => u.px.value.set(1 / r.width, 1 / r.height); let m = this.mBr.uniforms; m.t.value = this.scene.texture; px(m, this.scene); this.pass(this.mBr, this.mip[0]); for (let i = 1; i < 5; i++) { m = this.mDn.uniforms; m.t.value = this.mip[i - 1].texture; px(m, this.mip[i - 1]); this.pass(this.mDn, this.mip[i]); }
    let src = this.mip[4]; for (let i = 3; i >= 0; i--) { m = this.mUp.uniforms; m.t.value = src.texture; m.b.value = this.mip[i].texture; px(m, src); m.k.value = 1.0; this.pass(this.mUp, this.up[i]); src = this.up[i]; }
    this.f.nf.value.set(cam.near, cam.far); if (this.f.ap.value > .001) { m = this.mDf.uniforms; m.t.value = this.scene.texture; m.tD.value = this.scene.depthTexture; this.pass(this.mDf, this.dof); this.f.tF.value = this.dof.texture; } else this.f.tF.value = this.scene.texture; this.f.tB.value = this.up[0].texture; this.pass(this.mFi, null);
  }
}
// le navigateur dessine-t-il sans carte graphique ? Dans ce cas la 3D ramerait quoi qu'on fasse
export function sansGPU(rd) { try { const g = rd.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER))); } catch (x) { return false; } }
// temps réel d'une image sur cet appareil (ms), carte graphique comprise : on attend qu'elle ait fini avant de lire le chronomètre
export function chrono(rd, image, T) { const g = rd.getContext(), px = new Uint8Array(4), fin = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); let pire = 0; for (const t of T) { image(t); fin(); const a = performance.now(); image(t + .017); image(t + .034); fin(); pire = Math.max(pire, (performance.now() - a) / 2); if (pire > 120) break; } return pire; }
// environnement lumineux pour les reflets du chrome : des panneaux de lumière dans le noir
export function envMap(rd, panels, base = 0x05060a) { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.MeshBasicMaterial({ color: base, side: THREE.BackSide }))); for (const [x, y, z, w, h, col, I] of panels) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(col).multiplyScalar(I), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); } const p = new THREE.PMREMGenerator(rd), t = p.fromScene(s, .02, .1, 100).texture; p.dispose(); return t; }
