// Petites animations dessinées en 2D : outils communs. Tout est tracé en code, sans image.
// Repère : (0,0) au centre de l'écran, 1000 unités de haut en paysage, au moins 900 de large en portrait.
export const TAU = Math.PI * 2;
export const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lin = (a, b, t) => cl((t - a) / (b - a));
export const ss = (a, b, t) => { t = lin(a, b, t); return t * t * (3 - 2 * t); };
export const lerp = (a, b, k) => a + (b - a) * k;
export const eo = v => 1 - Math.pow(1 - cl(v), 3);
export const ei = v => cl(v) ** 3;
export const rebond = v => { v = cl(v); return v >= 1 ? 1 : 1 - Math.exp(-6 * v) * Math.cos(11 * v) * (1 - v); };
export const dec = (t, a, d) => t < a ? 0 : Math.exp(-(t - a) / d);
export const fen = (t, a, b, m = .3) => ss(a, a + m, t) * (1 - ss(b - m, b, t));
export const hs = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
export const bruit = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hs(i), hs(i + 1), u); };

export class Crayon {
  constructor(c) { this.c = c; this.halos = {}; }
  cadre(w, h) { this.u = Math.min(h / 1000, w / 900); this.W = w / 2 / this.u; this.H = h / 2 / this.u; this.port = h > w; }
  remplit(f, p) { const c = this.c, a = p ? [p] : []; if (typeof f !== 'object' || !('f' in f || 't' in f)) { c.fillStyle = f; c.fill(...a); return; } if (f.f) { c.fillStyle = f.f; c.fill(...a); } if (f.t) { c.strokeStyle = f.t; c.lineWidth = f.e || 4; c.lineJoin = c.lineCap = 'round'; c.stroke(...a); } }
  poly(P, f, ouvert) { const c = this.c; c.beginPath(); for (let i = 0; i < P.length; i += 2) c[i ? 'lineTo' : 'moveTo'](P[i], P[i + 1]); if (!ouvert) c.closePath(); this.remplit(f); }
  rect(x, y, w, h, f, r = 0) { if (w < 0) { x += w; w = -w; } const c = this.c; c.beginPath(); if (r) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); this.remplit(f); }
  rond(x, y, r, f, ry = r, a = 0) { const c = this.c; c.beginPath(); c.ellipse(x, y, Math.max(0, r), Math.max(0, ry), a, 0, TAU); this.remplit(f); }
  trait(P, col, e) { this.poly(P, { t: col, e }, true); }
  chemin(d, f) { this.remplit(f, new Path2D(d)); }
  degrade(cols, y0 = -this.H, y1 = this.H) { const c = this.c, g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((k, i) => Array.isArray(k) ? g.addColorStop(k[0], k[1]) : g.addColorStop(i / (cols.length - 1), k)); c.fillStyle = g; c.fillRect(-this.W * 1.3, -this.H * 1.3, this.W * 2.6, this.H * 2.6); }
  // halo de lumière : une image préparée par couleur (« r,v,b »)
  halo(x, y, r, col, a = 1, ry = r) { if (a < .005 || r < .5) return; const c = this.c; let s = this.halos[col]; if (!s) { s = document.createElement('canvas'); s.width = s.height = 128; const g = s.getContext('2d'), d = g.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [.15, .62], [.4, .22], [.7, .05], [1, 0]].forEach(([k, v]) => d.addColorStop(k, `rgba(${col},${v})`)); g.fillStyle = d; g.fillRect(0, 0, 128, 128); this.halos[col] = s; } c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, a); c.drawImage(s, x - r, y - ry, r * 2, ry * 2); c.restore(); }
  dans(x, y, k, a, f) { const c = this.c; c.save(); c.translate(x, y); if (a) c.rotate(a); if (k !== 1) Array.isArray(k) ? c.scale(k[0], k[1]) : c.scale(k, k); f(); c.restore(); }
  voile(col, a) { if (a < .004) return; const c = this.c; c.save(); c.globalAlpha = Math.min(1, a); c.fillStyle = col; c.fillRect(-this.W * 1.3, -this.H * 1.3, this.W * 2.6, this.H * 2.6); c.restore(); }
  ecrit(s, x, y, t, col, o = {}) { const c = this.c, P = o.p || '"Big Shoulders Display", Impact, "Arial Narrow", sans-serif', G = o.g || 900; c.font = `${G} ${t}px ${P}`; c.textAlign = o.al || 'center'; c.textBaseline = 'middle'; c.letterSpacing = (o.ls || 0) + 'px'; if (o.max) { const w = c.measureText(s).width; if (w > o.max) c.font = `${G} ${t * o.max / w}px ${P}`; } if (o.cont) { c.lineJoin = 'round'; c.lineWidth = o.e || 8; c.strokeStyle = o.cont; c.strokeText(s, x, y); } c.fillStyle = col; c.fillText(s, x, y); c.letterSpacing = '0px'; }
  // éclair brisé, le même tant que la graine ne change pas
  eclair(x0, y0, x1, y1, g, col, e, amp = .13) { const n = 11, P = [], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1; for (let i = 0; i <= n; i++) { const k = i / n, d = (hs(g * 31 + i * 7.3) - .5) * 2 * amp * l * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))); P.push(x0 + dx * k - dy / l * d, y0 + dy * k + dx / l * d); } this.trait(P, `rgba(${col},.35)`, e * 3.4); this.trait(P, `rgba(${col},.8)`, e * 1.6); this.trait(P, '#fff', e * .7); }
  // légende : un titre, une phrase
  legende(t, a, b, titre, phrase, col) {
    const k = fen(t, a, b, .28); if (k <= 0) return; const c = this.c, x = -Math.min(this.W * .9, 820), y = this.H - (this.port ? this.H * .24 : 118), m = Math.min(this.W * 1.8, 1500), g = eo(lin(a, a + .4, t)); c.save(); c.globalAlpha = k;
    const f = c.createLinearGradient(0, y - 170, 0, this.H); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(.6, 'rgba(0,0,0,.62)'); f.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = f; c.fillRect(-this.W, y - 170, this.W * 2, this.H - y + 170);
    c.fillStyle = col; c.fillRect(x, y - 38, 9, 106 * g); c.translate((1 - g) * -30, 0); this.ecrit(titre, x + 30, y - 4, 72, '#fff', { al: 'left', max: m - 40, ls: 1 }); this.ecrit(phrase, x + 31, y + 50, 34, 'rgba(255,255,255,.94)', { al: 'left', g: 600, p: 'Inter, system-ui, sans-serif', max: m - 40 }); c.restore();
  }
}
// un film : dessine(D, t) trace l'image à l'instant t, et ne dépend que de t
export function film(duree, dessine, temoins) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d', { alpha: false }), D = new Crayon(c); let grain = null, W = 0, H = 0;
  const tuile = () => { const s = document.createElement('canvas'); s.width = s.height = 256; const g = s.getContext('2d'), d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() < .5 ? 0 : 255; d.data[i + 3] = Math.random() * 17; } g.putImageData(d, 0, 0); return s; };
  const vers = (c, D, w, h, t) => {
    t = ((t % duree) + duree) % duree; D.cadre(w, h); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.setTransform(D.u, 0, 0, D.u, w / 2, h / 2); c.save(); dessine(D, t); c.restore();
    // vignette, puis grain de papier
    const v = c.createRadialGradient(0, 0, Math.min(D.W, D.H) * .7, 0, 0, Math.hypot(D.W, D.H)); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); c.fillStyle = v; c.fillRect(-D.W, -D.H, D.W * 2, D.H * 2);
    if (!grain) grain = tuile(); const k = Math.floor(t * 12), ox = hs(k) * 256 | 0, oy = hs(k + 9) * 256 | 0; c.setTransform(1, 0, 0, 1, -ox, -oy); c.fillStyle = c.createPattern(grain, 'repeat'); c.fillRect(0, 0, w + 256, h + 256); c.setTransform(1, 0, 0, 1, 0, 0);
  };
  return {
    canvas: cv, duree, taille(w, h) { w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h)); if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; } }, image(t) { vers(c, D, W, H, t); },
    // temps de tracé d'une image, sans relire les pixels (la relecture ferait quitter la carte graphique au calque) ; le reste se règle en route, selon la cadence réelle
    mesure() { const m = document.createElement('canvas'); m.width = W; m.height = H; const x = m.getContext('2d', { alpha: false }), E = new Crayon(x); let pire = 0; for (const t of temoins) { vers(x, E, W, H, t); const a = performance.now(); for (let i = 1; i < 4; i++) vers(x, E, W, H, t + i / 60); pire = Math.max(pire, (performance.now() - a) / 3); } return pire; }
  };
}
