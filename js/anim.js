/* Animations de fond des fiches. Une boucle dure 10 secondes.
   Chaque image se calcule à partir du temps seul : on peut couper et reprendre sans décalage. */
(function () {
  "use strict";
  const LOOP = 10;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ramp = (t, a, b) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const mix = (a, b, x) => a + (b - a) * x;
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  /* unité de taille : tient aussi bien dans un bandeau que sur un téléphone en hauteur */
  const unit = (w, h) => Math.min(h / 520, w / 676);

  /* « forge » : le métal battu dans une grotte, puis un envol au-dessus d'une ville la nuit. */
  const HITS = [0.9, 1.9, 2.9, 3.9];

  function glow(c, x, y, r, rgb, a) {
    if (a <= 0 || r <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.2, `rgba(${rgb},${a * 0.5})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.16})`); g.addColorStop(0.72, `rgba(${rgb},${a * 0.035})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function cave(c, w, h, t, full) {
    const u = unit(w, h), ax = w * (full ? (w > h ? 0.56 : 0.5) : w / h < 1.8 ? 0.68 : 0.84), ay = h * 0.53;
    let heat = 0;
    for (const k of HITS) if (t >= k) heat = Math.max(heat, Math.exp(-(t - k) * 4));
    const flick = 0.8 + 0.12 * Math.sin(t * 11) + 0.08 * Math.sin(t * 23.7);
    c.fillStyle = "#100b0d"; c.fillRect(0, 0, w, h);
    glow(c, ax + 250 * u, h * 0.72, 520 * u, "214,84,24", 0.5 * flick);
    glow(c, ax, ay, 420 * u, "255,150,60", 0.22 + heat * 0.5);

    /* parois : trois plans de roche */
    for (let p = 0; p < 3; p++) {
      c.fillStyle = ["#2a1713", "#1b1012", "#0d090c"][p];
      c.beginPath(); c.moveTo(0, 0);
      const n = 16;
      for (let i = 0; i <= n; i++) {
        const x = (i / n) * w, edge = Math.abs(i / n - 0.76) * 1.35;
        c.lineTo(x, h * (0.05 + 0.1 * (2 - p) * 0.6 + edge * edge * (0.3 + p * 0.12)) + rnd(i + p * 40) * 46 * u * (1.2 - p * 0.2));
      }
      c.lineTo(w, 0); c.fill();
    }
    /* sol */
    const fy = ay + 118 * u;
    c.fillStyle = "#0b080b"; c.fillRect(0, fy, w, h - fy);
    glow(c, ax, fy + 6 * u, 260 * u, "255,120,40", 0.16 + heat * 0.35);

    /* enclume */
    c.fillStyle = "#070608";
    c.beginPath();
    c.moveTo(ax - 128 * u, ay + 6 * u); c.quadraticCurveTo(ax - 82 * u, ay + 2 * u, ax - 62 * u, ay); c.lineTo(ax + 84 * u, ay); c.lineTo(ax + 84 * u, ay + 26 * u);
    c.quadraticCurveTo(ax + 34 * u, ay + 34 * u, ax + 28 * u, ay + 70 * u); c.lineTo(ax + 56 * u, ay + 118 * u); c.lineTo(ax - 56 * u, ay + 118 * u);
    c.lineTo(ax - 28 * u, ay + 70 * u); c.quadraticCurveTo(ax - 40 * u, ay + 30 * u, ax - 128 * u, ay + 6 * u); c.fill();
    c.strokeStyle = `rgba(255,160,80,${0.35 + heat * 0.6})`; c.lineWidth = 2 * u;
    c.beginPath(); c.moveTo(ax - 62 * u, ay); c.lineTo(ax + 84 * u, ay); c.stroke();

    /* barre de métal : elle s'aplatit et chauffe à chaque coup */
    const done = HITS.filter((k) => t >= k).length, bh = (17 - done * 2.4) * u, bw = (78 + done * 13) * u;
    const lit = clamp(0.55 + heat * 0.6 + done * 0.05, 0, 1);
    glow(c, ax, ay - bh / 2, 120 * u, "255,170,70", 0.35 + heat * 0.5);
    c.fillStyle = `rgb(255,${Math.round(mix(110, 240, lit))},${Math.round(mix(30, 190, lit))})`;
    c.fillRect(ax - bw / 2, ay - bh, bw, bh);

    /* marteau : lève lentement, retombe vite */
    let up = 1;
    for (const k of HITS) {
      if (t > k - 0.16 && t <= k) up = 1 - Math.pow((t - k + 0.16) / 0.16, 2);
      else if (t > k && t < k + 0.6) up = ramp(t, k + 0.05, k + 0.6);
    }
    c.save(); c.translate(ax + 236 * u, ay - 34 * u); c.rotate(up * 0.72);
    c.fillStyle = "#1a1113"; c.fillRect(-236 * u, -7 * u, 250 * u, 13 * u);
    c.fillStyle = "#2b2023"; c.fillRect(-262 * u, -32 * u, 50 * u, 66 * u - (17 - done * 2.4) * u + 2 * u);
    c.fillStyle = `rgba(255,150,70,${0.25 + heat * 0.6})`; c.fillRect(-262 * u, (34 - 17 + done * 2.4 - 1) * u, 50 * u, 3 * u);
    c.restore();

    /* étincelles */
    c.globalCompositeOperation = "lighter"; c.lineCap = "round";
    HITS.forEach((k, j) => {
      const d = t - k; if (d < 0 || d > 1.5) return;
      const n = 60 + j * 22;
      for (let i = 0; i < n; i++) {
        const s = i + j * 200, life = 0.45 + rnd(s) * 1.0; if (d > life) continue;
        const a = -Math.PI * (0.04 + rnd(s + 0.3) * 0.92), v = (150 + rnd(s + 0.6) * 560) * u, G = 780 * u;
        const at = (q) => {
          const x = ax + Math.cos(a) * v * q; let y = ay - 8 * u + Math.sin(a) * v * q + 0.5 * G * q * q;
          if (y > fy) y = fy - Math.abs(Math.sin(q * 16)) * 10 * u; return [x, y];
        };
        const [x1, y1] = at(d), [x0, y0] = at(Math.max(0, d - 0.028));
        c.strokeStyle = `rgba(255,${Math.round(mix(235, 110, d / life))},${Math.round(mix(180, 30, d / life))},${1 - d / life})`;
        c.lineWidth = (1 + rnd(s + 0.9) * 1.8) * u; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      }
    });
    /* braises */
    for (let i = 0; i < 34; i++) {
      const sp = 0.1 + rnd(i) * 0.14, y = 1 - ((rnd(i + 50) + t * sp) % 1), x = ax + 250 * u + (rnd(i + 90) - 0.6) * 620 * u + Math.sin(t * 1.3 + i) * 16 * u;
      c.fillStyle = `rgba(255,${120 + (i % 5) * 18},50,${0.6 * Math.sin(y * Math.PI)})`;
      c.beginPath(); c.arc(x, y * h, (0.9 + rnd(i + 7) * 1.5) * u, 0, 7); c.fill();
    }
    c.globalCompositeOperation = "source-over";
  }

  /* trajectoire : décollage à la verticale, puis grande courbe vers le haut à gauche */
  function path(q, w, h) {
    const P = [[0.8, 1.02], [0.82, 0.42], [0.66, 0.5], [0.3, -0.16]], m = 1 - q;
    const f = (i) => m * m * m * P[0][i] + 3 * m * m * q * P[1][i] + 3 * m * q * q * P[2][i] + q * q * q * P[3][i];
    return [f(0) * w, f(1) * h];
  }

  function city(c, w, h, t) {
    const u = unit(w, h), s = t - 4.1, q = Math.pow(clamp((s - 0.5) / 4.1, 0, 1), 1.55), tilt = ramp(t, 4.6, 9.4) * 70 * u;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#0a0f22"); sky.addColorStop(0.55, "#2a2440"); sky.addColorStop(0.86, "#8a4338"); sky.addColorStop(1, "#c9703a");
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(240,232,255,${(0.25 + 0.5 * rnd(i + 3)) * (0.75 + 0.25 * Math.sin(t * 2 + i))})`;
      const z = (0.7 + rnd(i + 9)) * u; c.fillRect(rnd(i) * w, rnd(i + 400) * h * 0.6 + tilt * 0.12, z, z);
    }
    /* nuages */
    for (let i = 0; i < 9; i++) {
      const cx = ((rnd(i + 21) * 1.7 + s * 0.012 * (1 + (i % 3))) % 1.7 - 0.35) * w, cy = h * (0.2 + rnd(i + 31) * 0.34) + tilt * 0.35;
      c.save(); c.translate(cx, cy); c.scale(1, 0.17); glow(c, 0, 0, (170 + rnd(i + 41) * 190) * u, "196,150,170", 0.2); c.restore();
    }
    /* trois rangées d'immeubles */
    for (let p = 0; p < 3; p++) {
      const base = h * 1.02 + tilt * (0.5 + p * 0.45), bw = (30 + p * 16) * u, n = Math.ceil(w / bw) + 2;
      for (let i = 0; i < n; i++) {
        const k = i + p * 131, bh = (58 + rnd(k) * (120 + p * 26) - p * 16) * u * (0.72 + 0.4 * Math.sin((i / n) * Math.PI)), x = i * bw - (s * (2 + p * 3) * u) % bw, y = base - bh, ww = bw * (0.78 + rnd(k + 5) * 0.2);
        c.fillStyle = ["#40263a", "#251a2c", "#120e1a"][p]; c.fillRect(x, y, ww, bh + 200 * u);
        if (rnd(k + 8) > 0.72) c.fillRect(x + ww * 0.46, y - 22 * u, 2 * u, 24 * u);
        const st = (7 + p * 2) * u;
        for (let a = x + 4 * u, ci = 0; a < x + ww - 5 * u; a += st, ci++) for (let b = y + 7 * u, ri = 0; b < h; b += st * 1.25, ri++) {
          if (rnd(k * 17 + ci * 5.3 + ri * 2.1) > 0.7) { c.fillStyle = `rgba(255,${190 + (ci % 3) * 18},120,${0.35 + p * 0.18})`; c.fillRect(a, b, 2.4 * u, 3.4 * u); }
        }
      }
    }
    /* l'envol : un point de lumière et sa traînée, qui s'élargit et refroidit */
    if (q > 0) {
      c.globalCompositeOperation = "lighter"; c.lineCap = "butt";
      const N = 70, from = Math.max(0, q - 0.62), sz = mix(1.15, 0.55, q);
      let prev = path(from, w, h);
      for (let i = 1; i <= N; i++) {
        const e = i / N, now = path(mix(from, q, e), w, h), hot = Math.pow(e, 3);
        c.strokeStyle = `rgba(255,${Math.round(mix(120, 225, hot))},${Math.round(mix(70, 170, hot))},${0.03 + 0.5 * hot})`;
        c.lineWidth = mix(17, 5, e) * u * sz; c.beginPath(); c.moveTo(prev[0], prev[1]); c.lineTo(now[0], now[1]); c.stroke(); prev = now;
      }
      const [x, y] = path(q, w, h);
      for (let i = 0; i < 46; i++) {
        const age = (rnd(i + 60) + t * 1.7) % 1, b = path(Math.max(0, q - age * 0.12), w, h);
        c.fillStyle = `rgba(255,190,90,${(1 - age) * 0.8})`; c.beginPath();
        c.arc(b[0] + (rnd(i + 70) - 0.5) * 44 * u * age, b[1] + (rnd(i + 80) - 0.2) * 40 * u * age, (0.7 + rnd(i) * 1.4) * u, 0, 7); c.fill();
      }
      glow(c, x, y, 150 * u * sz, "255,176,90", 0.65); glow(c, x, y, 34 * u * sz, "255,250,235", 1);
      glow(c, path(0, w, h)[0], h, 330 * u, "255,150,70", 0.55 * (1 - ramp(q, 0, 0.35)));
      c.globalCompositeOperation = "source-over";
    }
  }

  /* voile à gauche, sous le texte de la fiche */
  function veil(c, w, h, k = 1) {
    if (w / h <= 1.8) return;
    const g = c.createLinearGradient(0, 0, w * 0.8, 0);
    g.addColorStop(0, `rgba(18,16,22,${0.72 * k})`); g.addColorStop(0.6, `rgba(18,16,22,${0.5 * k})`); g.addColorStop(1, "rgba(18,16,22,0)");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }

  function forge(c, w, h, t, full) {
    if (t < 4.35) cave(c, w, h, t, full); else city(c, w, h, t);
    const flash = t < 4.35 ? ramp(t, 3.98, 4.33) : 1 - ramp(t, 4.35, 5.0);
    if (flash > 0) { c.fillStyle = `rgba(236,140,66,${flash * 0.72})`; c.fillRect(0, 0, w, h); }
    if (!full) veil(c, w, h);
    const dark = Math.max(1 - ramp(t, 0, 0.6), ramp(t, 9.35, 10)); // le noir relie la fin au début
    if (dark > 0) { c.fillStyle = `rgba(18,16,22,${dark})`; c.fillRect(0, 0, w, h); }
  }

  /* « ecrans » : un mur de surveillance perd ses signaux, puis les machines se lèvent sur la ville. */
  const CY = "110,205,255", AL = "255,112,74";

  function tripod(c, x, ground, H, t, u, seed, near) {
    const sway = Math.sin(t * 0.9 + seed) * H * 0.02, hx = x + sway, hy = ground - H, body = near ? "#060b14" : "#15293c";
    c.strokeStyle = body; c.lineJoin = "round"; c.lineCap = "round";
    [-1, 0.25, 1].forEach((s, i) => {
      const step = Math.max(0, Math.sin(t * 1.5 + seed + i * 2.1)), fx = x + s * H * 0.3 + Math.sin(t * 1.5 + seed + i * 2.1 + 1.6) * H * 0.03;
      const kx = hx + s * H * 0.24, ky = hy + H * (0.34 - step * 0.05);
      c.lineWidth = H * 0.03; c.beginPath(); c.moveTo(hx + s * H * 0.05, hy + H * 0.05); c.lineTo(kx, ky); c.stroke();
      c.lineWidth = H * 0.02; c.beginPath(); c.moveTo(kx, ky); c.lineTo(fx, ground + H * 0.2 - step * H * 0.05); c.stroke();
    });
    c.fillStyle = body;
    c.beginPath(); c.moveTo(hx - H * 0.15, hy + H * 0.03); c.quadraticCurveTo(hx - H * 0.09, hy - H * 0.1, hx + H * 0.03, hy - H * 0.1);
    c.quadraticCurveTo(hx + H * 0.15, hy - H * 0.07, hx + H * 0.17, hy + H * 0.02); c.lineTo(hx + H * 0.06, hy + H * 0.08); c.lineTo(hx - H * 0.07, hy + H * 0.08); c.fill();
    return [hx - H * 0.07, hy + H * 0.015];
  }

  const drops = [[3.0, 0.9], [4.7, 0.6], [5.3, 0.97], [5.9, 0.76], [6.4, 0.42]]; // météores : départ, position

  function invasion(c, w, h, t) {
    const u = unit(w, h), ground = h * 0.84;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#0a1730"); sky.addColorStop(0.45, "#1d4163"); sky.addColorStop(0.8, "#4f8098"); sky.addColorStop(1, "#6f9aa6");
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(200,225,255,${0.15 + 0.4 * rnd(i + 2)})`; c.fillRect(rnd(i + 11) * w, rnd(i + 77) * h * 0.55, 1.2 * u, 1.2 * u); }
    /* lueurs d'impact, derrière les immeubles */
    for (const [k, px] of drops) { const d = t - k - 0.7; if (d > 0) glow(c, px * w, ground - 40 * u, 330 * u, "255,128,70", 0.95 * ramp(d, 0, 0.3) * Math.exp(-d * 0.38)); }
    const skyline = (p) => {
      const bw = (34 + p * 20) * u, n = Math.ceil(w / bw) + 1;
      for (let i = 0; i < n; i++) {
        const k = i + p * 97 + 500, bh = (60 + rnd(k) * (130 - p * 40)) * u, x = i * bw, y = ground + 45 * u * p - bh, ww = bw * (0.8 + rnd(k + 5) * 0.18);
        c.fillStyle = ["#1b3147", "#0a1320"][p]; c.fillRect(x, y, ww, h);
        const off = 6.7 + rnd(k + 9) * 1.7, on = 1 - ramp(t, off, off + 0.25), st = (8 + p * 2) * u;
        if (on > 0) for (let a = x + 4 * u, ci = 0; a < x + ww - 5 * u; a += st, ci++) for (let b = y + 7 * u, ri = 0; b < h; b += st * 1.3, ri++)
          if (rnd(k * 13 + ci * 5.3 + ri * 2.1) > 0.62) { c.fillStyle = `rgba(255,214,150,${(0.35 + p * 0.25) * on})`; c.fillRect(a, b, 2.6 * u, 3.4 * u); }
      }
    };
    skyline(0);
    /* machines */
    const eyes = [];
    [[0.6, 210, 6.3, 1, 0], [0.93, 250, 6.6, 4, 0], [0.77, 350, 5.9, 2, 1]].forEach(([px, H, k, seed, near]) => {
      const r = ramp(t, k, k + 1.5); if (r <= 0) return;
      const e = tripod(c, px * w, ground + (1 - r) * H * u * 1.15 + 14 * u, H * u, t, u, seed, near); if (r > 0.85) eyes.push([e, H * u, seed, (r - 0.85) / 0.15]);
    });
    skyline(1);
    c.globalCompositeOperation = "lighter";
    for (const [[x, y], H, seed, a] of eyes) {
      const ang = Math.PI * 0.62 + Math.sin(t * 1.1 + seed) * 0.32, L = H * 1.5, g = c.createRadialGradient(x, y, 0, x, y, L);
      g.addColorStop(0, `rgba(${CY},${0.4 * a})`); g.addColorStop(1, `rgba(${CY},0)`);
      c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(ang - 0.13) * L, y + Math.sin(ang - 0.13) * L); c.lineTo(x + Math.cos(ang + 0.13) * L, y + Math.sin(ang + 0.13) * L); c.fill();
      glow(c, x, y, H * 0.13, "200,240,255", 0.95 * a);
    }
    /* les lumières de la ville montent vers les machines */
    if (eyes.length) for (let i = 0; i < 150; i++) {
      const [[ex, ey]] = eyes[i % eyes.length], life = 1.3, born = 7.2 + rnd(i + 5) * 1.6, q = (t - born) / life; if (q < 0 || q > 1) continue;
      const sx = ex + (rnd(i + 31) - 0.5) * 420 * u, sy = ground - rnd(i + 41) * 90 * u, e = q * q, z = (3.2 - q * 1.6) * u;
      c.fillStyle = `rgba(${i % 3 ? "255,214,150" : CY},${Math.sin(q * Math.PI) * 0.95})`; c.fillRect(mix(sx, ex, e) + Math.sin(q * 6 + i) * 8 * u * (1 - q), mix(sy, ey, e), z, z);
    }
    /* météores */
    c.lineCap = "round";
    for (const [k, px] of drops) {
      const q = (t - k) / 0.75; if (q < 0 || q > 1) continue;
      const tx = px * w, ty = ground - 30 * u, X = (e) => tx + (1 - e) * 330 * u, Y = (e) => mix(-60 * u, ty, e), b = Math.max(0, q - 0.4);
      const g = c.createLinearGradient(X(b), Y(b), X(q), Y(q)); g.addColorStop(0, `rgba(${AL},0)`); g.addColorStop(1, "rgba(255,226,190,.95)");
      c.strokeStyle = g; c.lineWidth = 4 * u; c.beginPath(); c.moveTo(X(b), Y(b)); c.lineTo(X(q), Y(q)); c.stroke(); glow(c, X(q), Y(q), 46 * u, "255,190,130", 0.9);
    }
    c.globalCompositeOperation = "source-over";
  }

  /* contenus des petits écrans */
  const land = { key: "", pts: [] };
  const FEEDS = [
    function crossing(c, w, h, t, u, seed) {
      c.fillStyle = "#1a2735"; c.fillRect(0, 0, w, h);
      c.save(); c.translate(w / 2, h / 2); c.rotate(-0.42); c.fillStyle = "rgba(190,215,235,.34)";
      for (let i = -9; i < 9; i++) c.fillRect(i * 25 * u, -h * 0.4, 13 * u, h * 0.8); c.restore();
      for (let i = 0; i < 15; i++) {
        const s = i + seed * 30, dir = i % 2 ? 1 : -1, q = (rnd(s) + dir * t * (0.05 + rnd(s + 3) * 0.05) + 2) % 1, x = q * w, y = h * (0.18 + rnd(s + 7) * 0.66) + (q - 0.5) * h * 0.24;
        c.fillStyle = "rgba(3,7,13,.4)"; c.fillRect(x, y + 5 * u, 11 * u, 3 * u);
        c.fillStyle = "#050a11"; c.beginPath(); c.ellipse(x, y, 3.4 * u, 7 * u, 0, 0, 7); c.fill();
        if (i % 4 === 0) { const z = 13 * u + 26 * u * (1 - ramp(t, 0.5 + i * 0.09, 1.1 + i * 0.09)); c.strokeStyle = `rgba(${CY},.95)`; c.lineWidth = 1.4 * u; c.strokeRect(x - z * 0.7, y - z, z * 1.4, z * 2); }
      }
    },
    function map(c, w, h, t, u) {
      c.fillStyle = "#08131f"; c.fillRect(0, 0, w, h);
      const st = 8 * u;
      if (land.key !== w + "|" + h) {
        land.key = w + "|" + h; land.pts = [];
        for (let x = st; x < w; x += st) for (let y = st; y < h; y += st) {
          const a = x / w * 7, b = y / h * 4, v = Math.sin(a * 1.3 + 0.6) * Math.cos(b * 1.1 - 0.7) + 0.55 * Math.sin(a * 2.3 - b * 1.7) + 0.3 * Math.cos(a * 4.1 + b * 2.9);
          if (v > 0.18) land.pts.push([x, y]);
        }
      }
      c.fillStyle = `rgba(${CY},.5)`; c.beginPath(); for (const [x, y] of land.pts) c.rect(x, y, 3 * u, 3 * u); c.fill();
      for (let i = 0; i < 9; i++) { const d = t - 1.5 - i * 0.24; if (d < 0) continue; const x = w * (0.1 + rnd(i + 61) * 0.8), y = h * (0.15 + rnd(i + 71) * 0.7);
        c.fillStyle = `rgba(${AL},1)`; c.beginPath(); c.arc(x, y, 3 * u, 0, 7); c.fill(); c.strokeStyle = `rgba(${AL},${Math.max(0, 1 - (d % 1.2) / 1.2)})`; c.lineWidth = 1.5 * u; c.beginPath(); c.arc(x, y, (d % 1.2) * 26 * u, 0, 7); c.stroke(); }
    },
    function wave(c, w, h, t, u) {
      c.fillStyle = "#07111b"; c.fillRect(0, 0, w, h); c.strokeStyle = `rgba(${CY},.16)`; c.lineWidth = u;
      for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, h * i / 6); c.lineTo(w, h * i / 6); c.stroke(); }
      const amp = mix(0.07, 0.36, ramp(t, 1.4, 3)); c.strokeStyle = `rgba(${CY},.95)`; c.lineWidth = 1.8 * u; c.beginPath();
      for (let x = 0; x <= w; x += 3 * u) { const q = x / w * 24 - t * 7, y = h / 2 + (Math.sin(q) * 0.5 + Math.sin(q * 2.7 + 1) * 0.35 + Math.sin(q * 6.1) * 0.25) * amp * h * Math.sin(x / w * Math.PI); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    },
    function road(c, w, h, t, u) {
      c.fillStyle = "#0c1622"; c.fillRect(0, 0, w, h); const vx = w * 0.52, vy = h * 0.3;
      c.fillStyle = "#1a2a3a"; c.beginPath(); c.moveTo(vx - 6 * u, vy); c.lineTo(vx + 6 * u, vy); c.lineTo(w * 1.05, h); c.lineTo(-w * 0.05, h); c.fill();
      for (let i = 0; i < 16; i++) { const out = i % 2, q = Math.pow((rnd(i + 91) + t * 0.22) % 1, 2), e = out ? q : 1 - q, x = mix(vx, w * (out ? 0.78 - (i % 4) * 0.05 : 0.24 + (i % 4) * 0.05), e), y = mix(vy, h, e), z = (1 + e * 5) * u;
        c.fillStyle = out ? `rgba(${AL},.85)` : "rgba(235,245,255,.9)"; c.fillRect(x - z * 1.7, y, z, z * 0.8); c.fillRect(x + z * 0.8, y, z, z * 0.8); }
    },
    function radar(c, w, h, t, u) {
      c.fillStyle = "#07121a"; c.fillRect(0, 0, w, h); const x = w / 2, y = h / 2, R = Math.min(w, h) * 0.42, a = t * 2.1;
      c.strokeStyle = `rgba(${CY},.32)`; c.lineWidth = 1.2 * u; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(x, y, R * i / 3, 0, 7); c.stroke(); }
      for (let i = 0; i < 22; i++) { c.strokeStyle = `rgba(${CY},${0.5 * (1 - i / 22)})`; c.lineWidth = 2.6 * u; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a - i * 0.035) * R, y + Math.sin(a - i * 0.035) * R); c.stroke(); }
      for (let i = 0; i < 7; i++) if (t > 1.2 + i * 0.3) { const b = rnd(i + 15) * 6.3, r = R * (0.95 - 0.13 * (t - 1.2 - i * 0.3)); c.fillStyle = `rgba(${AL},1)`; c.beginPath(); c.arc(x + Math.cos(b) * r, y + Math.sin(b) * r, 3 * u, 0, 7); c.fill(); }
    },
    function log(c, w, h, t, u) {
      c.fillStyle = "#070f18"; c.fillRect(0, 0, w, h); const st = 14 * u, off = (t * 26 * u) % st, base = Math.floor(t * 26 * u / st);
      for (let i = 0; i * st < h + st; i++) { const k = i + base; let x = 12 * u; const hot = t > 1.8 && rnd(k + 300) > 0.7; for (let j = 0; j < 5; j++) { const l = (14 + rnd(k * 7 + j) * 52) * u; if (x + l > w - 10 * u) break; c.fillStyle = hot ? `rgba(${AL},.85)` : `rgba(${CY},${j ? 0.32 : 0.7})`; c.fillRect(x, i * st - off, l, 4 * u); x += l + 8 * u; } }
    }
  ];

  const lostAt = (i) => 2.35 + rnd(i + 210) * 1.75; // instant où l'écran i s'éteint

  function wall(c, w, h, t, full) {
    const wide = w / h > (full ? 1.2 : 1.8), cols = wide ? 5 : 2, rows = wide ? 3 : full && h > w ? 6 : 3, u = unit(w, h), gap = 9 * u, cw = (w - gap * (cols + 1)) / cols, ch = (h - gap * (rows + 1)) / rows, big = wide ? 8 : 3;
    c.fillStyle = "#04070c"; c.fillRect(0, 0, w, h);
    const cell = (i) => [gap + (i % cols) * (cw + gap), gap + Math.floor(i / cols) * (ch + gap)];
    for (let i = 0; i < cols * rows; i++) {
      if (i === big) continue;
      const [x, y] = cell(i), dead = lostAt(i), lost = ramp(t, dead, dead + 0.18);
      c.save(); c.beginPath(); c.rect(x, y, cw, ch); c.clip(); c.translate(x, y);
      const jolt = lost > 0 && lost < 1 ? (rnd(i + Math.floor(t * 20)) - 0.5) * 22 * u : 0;
      c.save(); c.translate(jolt, 0); FEEDS[[0, 1, 2, 3, 4, 5, 0, 3, 5, 4, 1, 2, 5, 1, 0][i % 15]](c, cw, ch, Math.min(t, dead + 0.1), u * 0.9, i); c.restore();
      /* météore qui traverse l'image juste avant la coupure */
      const q = (t - dead + 0.5) / 0.5;
      if (q > 0 && q < 1) { c.strokeStyle = "rgba(255,226,190,.95)"; c.lineWidth = 3 * u; c.lineCap = "round"; c.beginPath(); c.moveTo(cw * (1 - q * 0.8 + 0.18), ch * (q * 1.1 - 0.3)); c.lineTo(cw * (1 - q * 0.8), ch * q * 1.1); c.stroke(); }
      if (lost > 0) {
        c.fillStyle = `rgba(6,9,14,${0.86 * lost})`; c.fillRect(0, 0, cw, ch);
        for (let k = 0; k < 26; k++) { c.fillStyle = `rgba(150,185,210,${0.1 * lost})`; c.fillRect(0, ((rnd(k + i * 9) + t * 0.12) % 1) * ch, cw, (1 + rnd(k) * 2) * u); }
        c.fillStyle = `rgba(${AL},${lost})`; c.font = `600 ${15 * u}px "Instrument Sans", sans-serif`; c.textAlign = "center"; if (full || !wide || i < cols || i % cols === cols - 1) c.fillText("Signal perdu", cw / 2, ch / 2 + 5 * u);
      }
      c.restore();
      c.strokeStyle = lost > 0.5 ? `rgba(${AL},.55)` : `rgba(${CY},.28)`; c.lineWidth = 1.4 * u; c.strokeRect(x, y, cw, ch);
    }
    /* le dernier écran encore actif grandit jusqu'à tout remplir */
    const z = ramp(t, 4.15, 4.95), [bx, by] = cell(big), X = mix(bx, 0, z), Y = mix(by, 0, z), W = mix(cw, w, z), H = mix(ch, h, z);
    c.save(); c.beginPath(); c.rect(X, Y, W, H); c.clip(); c.translate(X, Y); invasion(c, W, H, t); c.restore();
    if (z < 1) { c.strokeStyle = `rgba(${CY},.9)`; c.lineWidth = 2 * u; c.strokeRect(X, Y, W, H); }
  }

  function ecrans(c, w, h, t, full) {
    if (t < 4.95) wall(c, w, h, t, full); else invasion(c, w, h, t);
    /* lignes d'écran */
    c.fillStyle = "rgba(0,0,0,.13)"; const s = Math.max(3, h / 170); for (let y = 0; y < h; y += s) c.fillRect(0, y, w, s * 0.4);
    if (!full) veil(c, w, h, mix(1.28, 1, ramp(t, 4.2, 5)));
    /* l'écran s'éteint : l'image se referme en une ligne */
    const shut = ramp(t, 9.05, 9.5), line = 1 - ramp(t, 9.45, 9.85);
    if (shut > 0) {
      const half = (h / 2) * (1 - shut); c.fillStyle = "#121016"; c.fillRect(0, 0, w, h / 2 - half); c.fillRect(0, h / 2 + half, w, h);
      c.fillStyle = `rgba(200,235,255,${0.75 * shut * line})`; c.fillRect(w / 2 - (w / 2) * line, h / 2 - 1.2, w * line, 2.4);
    }
    const dark = 1 - ramp(t, 0, 0.6); if (dark > 0) { c.fillStyle = `rgba(18,16,22,${dark})`; c.fillRect(0, 0, w, h); }
  }

  /* « aube » : une plaine de glace, un départ vers le ciel, la montée dans les nuages, le soleil derrière la Terre. */
  const lerp3 = (a, b, x) => a.map((v, i) => Math.round(mix(v, b[i], x)));
  const css = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;

  function plain(c, w, h, t, full, down) {
    const u = unit(w, h), hz = h * 0.66 + down, bx = w * (full ? 0.5 : w / h < 1.8 ? 0.68 : 0.84);
    /* aurore : bandes verticales qui ondulent */
    c.globalCompositeOperation = "lighter";
    const n = 150;
    for (let i = 0; i < n; i++) {
      const x = (i / n) * w, k = i / n, a = 0.5 + 0.5 * Math.sin(k * 9 + t * 0.9), b = 0.5 + 0.5 * Math.sin(k * 23 - t * 1.6 + 2);
      const top = h * (0.05 + 0.13 * Math.sin(k * 5 + t * 0.5)) + down * 0.5, len = h * (0.2 + 0.24 * b), al = 0.32 * a * (0.4 + 0.6 * b);
      const g = c.createLinearGradient(0, top, 0, top + len); g.addColorStop(0, "rgba(90,120,255,0)"); g.addColorStop(0.6, `rgba(70,190,220,${al})`); g.addColorStop(1, "rgba(90,235,190,0)");
      c.fillStyle = g; c.fillRect(Math.round(x), top, Math.round((i + 1) / n * w) - Math.round(x), len);
    }
    c.globalCompositeOperation = "source-over";
    /* montagnes de glace */
    for (let p = 0; p < 2; p++) {
      c.fillStyle = ["#29466c", "#3b6189"][p]; c.beginPath(); c.moveTo(0, hz + 4);
      const m = 18 + p * 8;
      for (let i = 0; i <= m; i++) c.lineTo((i / m) * w, hz - (i % 2 ? 18 : 52 + rnd(i + p * 60) * (110 - p * 50)) * u * (0.45 + 0.55 * rnd(i + p * 31)));
      c.lineTo(w, hz + 4); c.fill();
    }
    const snow = c.createLinearGradient(0, hz, 0, hz + h * 0.4); snow.addColorStop(0, "#a9c8e4"); snow.addColorStop(0.25, "#6f97bf"); snow.addColorStop(1, "#1d3558");
    c.fillStyle = snow; c.fillRect(0, hz, w, h);
    for (let i = 0; i < 16; i++) { c.fillStyle = `rgba(215,234,250,${0.1 + rnd(i) * 0.14})`; c.beginPath(); c.ellipse(rnd(i + 5) * w, hz + (12 + rnd(i + 9) * 150) * u, (70 + rnd(i + 2) * 150) * u, (2 + rnd(i + 4) * 5) * u, 0, 0, 7); c.fill(); }
    /* la neige se met à vibrer, puis tout part vers le haut */
    const by = hz + 62 * u, pre = ramp(t, 1.5, 2.5) * (t < 2.5 ? 1 : 0), d = t - 2.5;
    glow(c, bx, by, (60 + 150 * pre) * u, "255,240,205", 0.85 * pre);
    for (let i = 0; i < 40 * pre; i++) { const q = (rnd(i + 3) + t * 1.4) % 1; c.fillStyle = `rgba(255,255,255,${0.8 * (1 - q)})`; c.fillRect(bx + (rnd(i + 13) - 0.5) * 210 * u, by - q * 46 * u, 2.4 * u, 2.4 * u); }
    if (d > 0 && d < 2.2) {
      const e = 1 - Math.pow(1 - clamp(d / 1.5, 0, 1), 3), fade = 1 - clamp(d / 1.7, 0, 1);
      c.strokeStyle = `rgba(255,255,255,${0.85 * fade})`; c.lineWidth = (16 * fade + 1) * u; c.beginPath(); c.ellipse(bx, by, 760 * u * e, 116 * u * e, 0, 0, 7); c.stroke();
      const beam = c.createLinearGradient(bx - 40 * u, 0, bx + 40 * u, 0); beam.addColorStop(0, "rgba(255,240,205,0)"); beam.addColorStop(0.5, `rgba(255,248,228,${0.9 * Math.exp(-d * 3.4)})`); beam.addColorStop(1, "rgba(255,240,205,0)");
      c.fillStyle = beam; c.fillRect(bx - 40 * u, 0, 80 * u, by);
      for (let i = 0; i < 150; i++) {
        const a = -Math.PI * (0.03 + rnd(i + 200) * 0.94), v = (160 + rnd(i + 210) * 640) * u, x = bx + Math.cos(a) * v * d * 1.2, y = by + Math.sin(a) * v * d * 0.8 + 330 * u * d * d;
        c.fillStyle = `rgba(240,248,255,${0.9 * fade})`; const z = (1.5 + rnd(i + 220) * 4.5) * u; c.beginPath(); c.arc(x, y, z, 0, 7); c.fill();
      }
      glow(c, bx, by, 340 * u, "215,234,255", 0.75 * fade);
    }
    /* neige portée par le vent */
    for (let i = 0; i < 130; i++) {
      const s = 0.1 + rnd(i + 300) * 0.24, x = (1 - ((rnd(i + 310) + t * s) % 1)) * (w + 40 * u) - 20 * u, y = ((rnd(i + 320) + t * 0.05) % 1) * h + Math.sin(t * 2 + i) * 7 * u + down * 0.8;
      c.fillStyle = `rgba(235,245,255,${0.25 + rnd(i + 330) * 0.5})`; const z = (1 + rnd(i + 340) * 2) * u; c.fillRect(x, y, z * 2.4, z);
    }
  }

  function stars(c, w, h, a) {
    const u = unit(w, h);
    for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(225,235,255,${a * (0.25 + rnd(i + 401) * 0.7)})`; const z = (0.8 + rnd(i + 402) * 1.5) * u; c.fillRect(rnd(i + 403) * w, rnd(i + 404) * h, z, z); }
  }

  function climb(c, w, h, t) {
    const u = unit(w, h), v = Math.max(0, t - 2.5), run = v * v * 0.42, warm = ramp(t, 3.6, 5.8);
    c.lineCap = "round";
    for (let i = 0; i < 46; i++) {
      const y = ((rnd(i + 501) + run * (0.7 + rnd(i + 502) * 0.9)) % 1.4 - 0.2) * h, x = rnd(i + 503) * w, l = v * (16 + rnd(i + 504) * 44) * u;
      c.strokeStyle = `rgba(${lerp3([205, 230, 255], [255, 226, 180], warm)},${0.34 * ramp(t, 2.6, 3.4)})`; c.lineWidth = (1 + rnd(i + 505)) * u; c.beginPath(); c.moveTo(x, y - l); c.lineTo(x, y); c.stroke();
    }
    /* couches de nuages traversées de plus en plus vite */
    for (let i = 0; i < 34; i++) {
      const tc = 3.0 + (i / 34) * 3.1, sp = 0.75 + (tc - 2.5) * 0.42, y = h * 0.5 + (t - tc) * sp * h; if (y < -h * 0.5 || y > h * 1.5) continue;
      const near = 0.7 + rnd(i + 520) * 0.9, col = lerp3([150, 180, 220], [255, 214, 176], ramp(tc, 3.6, 5.6));
      c.save(); c.translate(rnd(i + 510) * w, y); c.scale(1, 0.44);
      for (let j = 0; j < 8; j++) glow(c, (j - 3.5) * 92 * u * near, (rnd(i * 9 + j) - 0.5) * 170 * u, (110 + rnd(i * 7 + j) * 170) * u * near, col, 0.42); c.restore();
    }
  }

  function orbit(c, w, h, t, full) {
    const u = unit(w, h), up = ramp(t, 5.9, 7.7), sun = ramp(t, 6.7, 8.5), px = w * (full ? 0.62 : w / h < 1.8 ? 0.72 : 0.82);
    stars(c, w, h, 0.9 * ramp(t, 6.0, 6.7) * (1 - sun * 0.45));
    const R = Math.max(w * 1.15, h * 1.1), cx = w * 0.5, cy = mix(h * 1.45, h * (full ? 0.62 : 0.5), up) + R, ly = cy - Math.sqrt(Math.max(0, R * R - (px - cx) * (px - cx)));
    /* le soleil monte derrière le bord du monde */
    const sy = ly + mix(60, -30, sun) * u;
    c.globalCompositeOperation = "lighter";
    glow(c, px, sy, (140 + 480 * sun) * u, "255,176,92", 0.2 + 0.6 * sun); glow(c, px, sy, (30 + 120 * sun) * u, "255,246,222", sun);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + t * 0.05, L = (170 + rnd(i + 601) * 330) * u * sun, g = c.createLinearGradient(px, sy, px + Math.cos(a) * L, sy + Math.sin(a) * L);
      g.addColorStop(0, `rgba(255,232,190,${0.3 * sun})`); g.addColorStop(1, "rgba(255,200,130,0)"); c.strokeStyle = g; c.lineWidth = (2 + rnd(i + 602) * 7) * u; c.beginPath(); c.moveTo(px, sy); c.lineTo(px + Math.cos(a) * L, sy + Math.sin(a) * L); c.stroke();
    }
    c.globalCompositeOperation = "source-over";
    /* la Terre */
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
    const e = c.createLinearGradient(0, cy - R, 0, cy - R + h * 0.55); e.addColorStop(0, "#1f5d9e"); e.addColorStop(0.3, "#0f2f5c"); e.addColorStop(1, "#060d1d"); c.fillStyle = e; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = rnd(i + 610) * w, y = cy - Math.sqrt(Math.max(0, R * R - (x - cx) * (x - cx))) + (16 + rnd(i + 611) * 200) * u; c.save(); c.translate(x, y); c.rotate((x - cx) / R); c.scale(1, 0.12); glow(c, 0, 0, (50 + rnd(i + 612) * 150) * u, "190,220,245", 0.3); c.restore(); }
    for (let i = 0; i < 170; i++) { // villes encore dans la nuit
      const g = Math.floor(i / 17), x = (rnd(g + 620) * 0.8 + 0.02 + (rnd(i + 621) - 0.5) * 0.12) * w, y = cy - Math.sqrt(Math.max(0, R * R - (x - cx) * (x - cx))) + (60 + rnd(g + 623) * 130 + (rnd(i + 622) - 0.5) * 34) * u;
      c.fillStyle = `rgba(255,206,130,${0.75 * (1 - sun * 0.6) * clamp(Math.abs(x - px) / (w * 0.3), 0, 1)})`; c.fillRect(x, y, 1.9 * u, 1.9 * u);
    }
    glow(c, px, ly, 420 * u, "255,190,120", 0.5 * sun); c.restore();
    /* atmosphère : un liseré bleu, blanc près du soleil */
    c.globalCompositeOperation = "lighter";
    const rim = c.createRadialGradient(px, ly, 0, px, ly, w * 0.75); rim.addColorStop(0, `rgba(255,240,214,${0.35 + 0.65 * sun})`); rim.addColorStop(0.25, `rgba(120,190,255,${0.4 + 0.4 * sun})`); rim.addColorStop(1, "rgba(70,140,255,.16)");
    c.strokeStyle = rim; [[22, 0.16], [9, 0.35], [2.6, 1]].forEach(([l, a]) => { c.globalAlpha = a; c.lineWidth = l * u; c.beginPath(); c.arc(cx, cy, R + l * u * 0.4, Math.PI, Math.PI * 2); c.stroke(); });
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
  }

  function aube(c, w, h, t, full) {
    /* le ciel passe de la nuit polaire à l'aube, puis à l'espace */
    const a = ramp(t, 2.8, 5.0), b = ramp(t, 5.6, 6.8), sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, css(lerp3(lerp3([7, 14, 38], [44, 86, 160], a), [3, 5, 14], b))); sky.addColorStop(1, css(lerp3(lerp3([38, 74, 122], [240, 170, 128], a), [8, 16, 36], b)));
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    if (t < 4.4) { if (t < 3.6) stars(c, w, h * 0.6, 0.8 * (1 - ramp(t, 2.6, 3.4))); plain(c, w, h, t, full, Math.pow(Math.max(0, t - 2.55), 2) * h * 0.9); }
    if (t > 2.5 && t < 7) climb(c, w, h, t);
    if (t > 5.8) orbit(c, w, h, t, full);
    /* on crève la dernière couche de nuages */
    const burst = ramp(t, 5.35, 5.95) * (1 - ramp(t, 5.95, 6.75)); if (burst > 0) { c.fillStyle = `rgba(250,206,160,${0.62 * burst})`; c.fillRect(0, 0, w, h); }
    if (!full) veil(c, w, h, 1.15);
    const dark = Math.max(1 - ramp(t, 0, 0.6), ramp(t, 9.35, 10)); if (dark > 0) { c.fillStyle = `rgba(18,16,22,${dark})`; c.fillRect(0, 0, w, h); }
  }

  /* « gene » : un gène s'allume dans une spirale d'ADN, puis le métal obéit à un champ magnétique sous l'orage. */
  const GOLD = [255, 196, 92], STEEL = [96, 156, 214];

  function helix(c, w, h, t, full) {
    const u = unit(w, h), bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#060d1c"); bg.addColorStop(0.5, "#0d2440"); bg.addColorStop(1, "#050a15");
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    const X = w * (full ? 0.5 : w / h < 1.8 ? 0.68 : 0.82), Y = h * (full ? 0.5 : 0.44), out = Math.max(0, t - 3.55), zoom = 1 + t * 0.07 + out * out * 0.7;
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 26; i++) { // cellules floues en profondeur
      const x = ((rnd(i + 700) + t * 0.012 * (1 + (i % 3))) % 1.1 - 0.05) * w, y = (rnd(i + 710) + Math.sin(t * 0.4 + i) * 0.03) * h, r = (26 + rnd(i + 720) * 74) * u;
      c.strokeStyle = `rgba(110,180,230,${0.05 + rnd(i + 730) * 0.09})`; c.lineWidth = 3 * u; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); glow(c, x, y, r * 1.1, "70,140,210", 0.1);
    }
    c.save(); c.translate(X, Y); c.rotate(0.34); c.scale(zoom, zoom);
    const N = full && h > w ? 60 : 38, gap = 17 * u, R = 82 * u, mid = (N - 1) / 2, lit = (i) => clamp((ramp(t, 1.45, 3.5) * (N * 0.62) - Math.abs(i - mid)) / 2.2, 0, 1);
    glow(c, 0, 0, (90 + 330 * ramp(t, 1.4, 3.6)) * u, "255,176,80", 0.5 * ramp(t, 1.3, 1.7));
    c.globalCompositeOperation = "source-over"; c.lineCap = "round";
    const bits = [];
    for (let i = 0; i < N; i++) {
      const a = i * 0.36 + t * 1.25, y = (i - mid) * gap, k = lit(i), s = Math.cos(a), z = Math.sin(a);
      const fly = out * (60 + rnd(i + 740) * 420) * u, dir = rnd(i + 750) * 6.28; // les barreaux se détachent à la fin
      bits.push([-Math.abs(z), () => {
        c.save(); c.translate(Math.cos(dir) * fly, Math.sin(dir) * fly); c.rotate(out * (rnd(i + 760) - 0.5) * 7);
        [[-1, "120,205,225"], [1, "88,130,214"]].forEach(([d, rgb]) => { c.strokeStyle = k > 0 ? css(lerp3(rgb.split(",").map(Number), GOLD, k)) : `rgb(${rgb})`; c.globalAlpha = 0.55 + 0.45 * k; c.lineWidth = (3.4 + 1.4 * k) * u; c.beginPath(); c.moveTo(d * 2.5 * u, y); c.lineTo(d * s * R, y); c.stroke(); });
        c.restore(); c.globalAlpha = 1;
      }]);
      for (const d of [-1, 1]) {
        const depth = d * z, x = d * s * R, near = 0.5 + 0.5 * depth;
        if (i < N - 1) { const b = a + 0.36, x2 = d * Math.cos(b) * R; bits.push([depth, () => { c.globalAlpha = (0.35 + 0.65 * near) * (1 - Math.min(1, out * 2.6)); c.strokeStyle = css(lerp3([64 + 60 * near, 120 + 70 * near, 176 + 60 * near], GOLD, k)); c.lineWidth = (5 + 6 * near) * u; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y + gap); c.stroke(); c.globalAlpha = 1; }]); }
        bits.push([depth + 0.01, () => { c.globalAlpha = 1 - Math.min(1, out * 2.4); c.fillStyle = css(lerp3([120 + 90 * near, 180 + 55 * near, 225 + 25 * near], [255, 232, 170], k)); c.beginPath(); c.arc(x + Math.cos(dir) * fly, y + Math.sin(dir) * fly, (4.5 + 5 * near) * u, 0, 7); c.fill(); c.globalAlpha = 1; }]);
      }
    }
    bits.sort((p, q) => p[0] - q[0]).forEach((b) => b[1]());
    c.restore(); c.globalCompositeOperation = "source-over";
  }

  function bolt(c, x, y, L, u, seed, a) {
    c.strokeStyle = `rgba(215,230,255,${a})`; c.lineJoin = "round";
    const go = (px, py, len, wd, s, sl) => { c.lineWidth = wd * u; c.beginPath(); c.moveTo(px, py); for (let i = 1; i <= 11; i++) { px += ((rnd(s + i * 3.1) - 0.5) * 62 + sl) * u; py += len / 11; c.lineTo(px, py); if (wd > 2 && (i === 4 || i === 7)) { c.stroke(); go(px, py, len * 0.34, 1.2, s + i * 17, i === 4 ? 24 : -24); c.lineWidth = wd * u; c.beginPath(); c.moveTo(px, py); } } c.stroke(); };
    go(x, y, L, 3.2, seed, 0);
  }

  function magnet(c, w, h, t, full) {
    const u = unit(w, h), X = w * (full ? 0.5 : w / h < 1.8 ? 0.66 : 0.82), Y = h * (full ? 0.48 : 0.42);
    const flash = [5, 7].reduce((m, k) => Math.max(m, t >= k ? Math.exp(-(t - k) * 5.5) : 0), 0);
    const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, css(lerp3([14, 22, 38], [70, 96, 142], flash))); bg.addColorStop(0.6, css(lerp3([24, 44, 72], [92, 124, 172], flash))); bg.addColorStop(1, "#0a1120");
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { c.save(); c.translate(((rnd(i + 800) + t * 0.01) % 1.2 - 0.1) * w, rnd(i + 810) * h * 0.4); c.scale(1, 0.34); glow(c, 0, 0, (150 + rnd(i + 820) * 230) * u, flash > 0.05 ? "150,180,225" : "70,98,140", 0.26 + flash * 0.3); c.restore(); }
    if (t >= 5 && t < 5.6) bolt(c, X - 210 * u, -10, h * 0.72, u, 31, Math.exp(-(t - 5) * 6)); if (t >= 7 && t < 7.6) bolt(c, X + 190 * u, -10, h * 0.66, u, 77, Math.exp(-(t - 7) * 6));

    /* deux pôles qui tournent autour du centre */
    const on = ramp(t, 4.1, 4.7) * (1 - ramp(t, 8.45, 8.75)), an = -0.5 + (t - 4) * 0.5 + 1.1 * ramp(t, 6.8, 8.2), sep = 118 * u, px = Math.cos(an) * sep, py = Math.sin(an) * sep * 0.8;
    const P = [[X + px, Y + py, 1], [X - px, Y - py, -1]];
    c.globalCompositeOperation = "lighter"; glow(c, X, Y, 330 * u, "90,150,230", 0.32 * on); P.forEach(([x, y], i) => glow(c, x, y, 105 * u, i ? "120,190,255" : "255,186,96", 0.75 * on)); c.globalCompositeOperation = "source-over";

    /* limaille : chaque éclat s'oriente selon le champ, en partant du centre */
    const st = Math.max(17 * u, Math.sqrt((w * h) / 1750)), bins = Array.from({ length: 9 }, () => []), hot = [], fall = t - 8.5;
    for (let gx = 0, i = 0; gx < w + st; gx += st) for (let gy = 0; gy < h + st; gy += st, i++) {
      let x = gx + (rnd(i + 900) - 0.5) * st * 1.1, y = gy + (rnd(i * 1.7 + 910) - 0.5) * st * 1.1;
      const dist = Math.hypot(x - X, y - Y) / (520 * u), al = ramp(t, 4.15 + dist * 1.15, 4.75 + dist * 1.15), free = rnd(i + 920) * 6.28 + t * (rnd(i + 930) - 0.5) * 7 * (1 - al);
      let bx = 0, bY = 0; for (const [qx, qy, q] of P) { const dx = x - qx, dy = y - qy, r2 = dx * dx + dy * dy + 90 * u * u; bx += q * dx / r2; bY += q * dy / r2; }
      const f = Math.atan2(bY, bx), pull = clamp(Math.hypot(bx, bY) * 70 * u, 0, 1);
      let ang = al >= 1 ? f : Math.atan2(mix(Math.sin(free), Math.sin(f), al), mix(Math.cos(free), Math.cos(f), al)), L = (5 + 7.5 * al * (0.45 + pull)) * u;
      const rise = 1 - ramp(t, 3.9 + rnd(i + 940) * 0.5, 4.5 + rnd(i + 940) * 0.7); y += rise * (60 + rnd(i + 950) * 260) * u;
      if (fall > dist * 0.35) { const q = fall - dist * 0.35; y += 900 * u * q * q; ang += q * (rnd(i + 960) - 0.5) * 16; }
      if (y > h + 10) continue;
      const wob = al * Math.sin(t * 9 + i) * 0.05, cs = Math.cos(ang + wob) * L, sn = Math.sin(ang + wob) * L, shine = Math.abs(Math.cos(ang * 1 - 0.7 - t * 0.35));
      (al > 0.7 && pull > 0.72 && on > 0.4 ? hot : bins[Math.min(8, Math.floor((0.12 + 0.88 * shine * (0.45 + 0.55 * al) + flash * 0.3) * 8.99))]).push(x - cs, y - sn, x + cs, y + sn);
    }
    c.lineCap = "round"; c.lineWidth = 2.3 * u;
    const lines = (a) => { c.beginPath(); for (let i = 0; i < a.length; i += 4) { c.moveTo(a[i], a[i + 1]); c.lineTo(a[i + 2], a[i + 3]); } c.stroke(); };
    bins.forEach((b, i) => { c.strokeStyle = css(lerp3([44, 62, 88], [222, 234, 248], i / 8)); lines(b); }); c.strokeStyle = "rgb(255,214,140)"; c.lineWidth = 2.6 * u; lines(hot);

    /* écrous et plaques en orbite */
    for (let i = 0; i < 11; i++) {
      const go = ramp(t, 4.3 + i * 0.07, 5.1 + i * 0.07); if (go <= 0) continue;
      const q = Math.max(0, fall - 0.1 - rnd(i + 970) * 0.15), o = i * 0.571 + t * (0.8 + rnd(i + 971) * 0.5), rr = (185 + rnd(i + 972) * 150) * u, x = X + Math.cos(o) * rr, y = mix(h + 60 * u, Y + Math.sin(o) * rr * 0.5, go) + 1000 * u * q * q, s = (9 + rnd(i + 973) * 13) * u * (1 + Math.sin(o) * 0.35), tl = Math.abs(Math.sin(t * 1.7 + i * 2)) * 0.75 + 0.25;
      c.save(); c.translate(x, y); c.rotate(t * (i % 2 ? 1.3 : -1.1) + i); c.scale(1, tl); const g = c.createLinearGradient(-s, -s, s, s); g.addColorStop(0, "#eef4fb"); g.addColorStop(0.45, "#7d93ad"); g.addColorStop(1, "#28384e"); c.fillStyle = g;
      c.beginPath(); if (i % 3 === 2) c.rect(-s * 1.5, -s * 0.7, s * 3, s * 1.4); else { for (let k = 0; k < 6; k++) c.lineTo(Math.cos(k * Math.PI / 3) * s, Math.sin(k * Math.PI / 3) * s); c.closePath(); c.moveTo(s * 0.5, 0); c.arc(0, 0, s * 0.5, 0, Math.PI * 2, true); } c.fill("evenodd"); c.restore();
    }
    /* pluie, repoussée par le champ */
    c.strokeStyle = `rgba(180,205,235,${0.22 + flash * 0.3})`; c.lineWidth = 1.1 * u; c.beginPath();
    for (let i = 0; i < 90; i++) { const y = ((rnd(i + 980) + t * (1.1 + rnd(i + 981) * 0.5)) % 1.1 - 0.05) * h; let x = rnd(i + 982) * w; const dx = x - X, dy = y - Y, d = Math.hypot(dx, dy) || 1; x += (dx / d) * 120 * u * on * Math.exp(-d / (170 * u)); c.moveTo(x, y); c.lineTo(x - 2 * u, y + 22 * u); } c.stroke();
  }

  function gene(c, w, h, t, full) {
    if (t < 4) helix(c, w, h, t, full); else magnet(c, w, h, t, full);
    const flash = t < 4 ? ramp(t, 3.6, 4) : 1 - ramp(t, 4, 4.6); if (flash > 0) { c.fillStyle = `rgba(255,190,96,${0.6 * flash})`; c.fillRect(0, 0, w, h); }
    if (!full) veil(c, w, h, 1.2);
    const dark = Math.max(1 - ramp(t, 0, 0.6), ramp(t, 9.3, 9.95)); if (dark > 0) { c.fillStyle = `rgba(18,16,22,${dark})`; c.fillRect(0, 0, w, h); }
  }

  /* « deluge » : une ville sous l'averse, un métro aérien, la panne de courant, puis une fusée rouge dans une salle inondée. */
  let sheet = null;
  /* dessine le décor sur une feuille à part, puis son reflet ondulé sous la ligne d'eau */
  function mirrored(c, w, h, line, t, u, paint, dim, wave) {
    if (!sheet) sheet = document.createElement("canvas");
    if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; }
    const s = sheet.getContext("2d"); s.globalAlpha = 1; s.globalCompositeOperation = "source-over"; s.clearRect(0, 0, w, h); paint(s);
    c.drawImage(sheet, 0, 0, w, line, 0, 0, w, line);
    const step = Math.max(2, Math.round(3 * u));
    for (let y = line; y < h; y += step) {
      const d = (y - line) / (h - line), src = line - (y - line) * 1.05 - step; if (src < 0) { c.fillStyle = "#050203"; c.fillRect(0, y, w, h - y); break; }
      const off = (Math.sin(y * 0.11 / u - t * 3.1) * 3 + Math.sin(y * 0.047 / u + t * 2.1) * 5) * u * wave * (0.25 + d * 1.5);
      const m = 22 * u * wave; c.drawImage(sheet, 0, src, w, step, off - m, y, w + m * 2, step + 0.6);
    }
    const g = c.createLinearGradient(0, line, 0, h); g.addColorStop(0, `rgba(6,2,4,${dim})`); g.addColorStop(1, `rgba(6,2,4,${Math.min(1, dim + 0.45)})`); c.fillStyle = g; c.fillRect(0, line, w, h - line);
  }
  const OUT = [3.75, 3.96, 4.17, 4.375]; // la panne avance quartier par quartier

  function street(c, w, h, t, full) {
    const u = unit(w, h), line = Math.round(h * (full ? 0.7 : 0.66)), dead = (q) => 1 - ramp(t, OUT[q], OUT[q] + 0.07);
    mirrored(c, w, h, line, t, u, (s) => {
      const lit = [0, 1, 2, 3].reduce((a, q) => a + dead(q), 0) / 4;
      const sky = s.createLinearGradient(0, 0, 0, line); sky.addColorStop(0, css(lerp3([11, 5, 8], [58, 8, 12], lit))); sky.addColorStop(0.5, css(lerp3([18, 8, 12], [168, 22, 20], lit))); sky.addColorStop(1, css(lerp3([30, 10, 14], [238, 58, 38], lit))); s.fillStyle = sky; s.fillRect(0, 0, w, line);
      for (let i = 0; i < 12; i++) { s.save(); s.translate(((rnd(i + 1000) + t * 0.008) % 1.2 - 0.1) * w, (0.1 + rnd(i + 1010) * 0.5) * line); s.scale(1, 0.3); glow(s, 0, 0, (150 + rnd(i + 1020) * 240) * u, "255,86,62", 0.2 * lit); s.restore(); }
      for (let p = 0; p < 3; p++) {
        const bw = (44 + p * 24) * u, n = Math.ceil(w / bw) + 1;
        for (let i = 0; i < n; i++) {
          const k = i + p * 71 + 1100, q = Math.min(3, Math.floor((i / n) * 4)), on = dead(q), bh = ([130, 70, 26][p] + Math.pow(rnd(k), 1.5) * [210, 170, 92][p]) * u, ww = bw * (0.82 + rnd(k + 5) * 0.2), x = i * bw - 6 * u, y = line - bh;
          s.fillStyle = [css(lerp3([18, 8, 11], [128, 20, 22], lit)), css(lerp3([11, 5, 8], [62, 11, 16], lit)), css(lerp3([8, 4, 6], [20, 5, 9], lit))][p]; s.fillRect(x, y, ww, bh);
          if (rnd(k + 8) > 0.6) { s.fillRect(x + ww * 0.3, y - 20 * u, ww * 0.4, 21 * u); s.fillRect(x + ww * 0.48, y - 52 * u, 2.4 * u, 34 * u); }
          if (rnd(k + 11) > 0.84 && on > 0) glow(s, x + ww * 0.49, y - 52 * u, 13 * u, "255,60,50", 0.9 * on * (0.55 + 0.45 * Math.sin(t * 5 + k)));
          const st = (10 + p * 2) * u; if (on > 0) for (let a = x + 6 * u, ci = 0; a < x + ww - 7 * u; a += st, ci++) for (let b = y + 9 * u, ri = 0; b < line - 6 * u; b += st * 1.45, ri++)
            if (rnd(k * 11 + ci * 5.3 + ri * 2.1) > 0.68) { s.fillStyle = rnd(k + ci * 3 + ri) > 0.24 ? `rgba(255,184,104,${(0.34 + p * 0.22) * on})` : `rgba(255,70,52,${(0.4 + p * 0.22) * on})`; s.fillRect(a, b, 3.4 * u, 5 * u); }
        }
      }
      /* viaduc et rame */
      const ty = line - 118 * u, tx = w + 130 * u - (t - 0.85) * (w + 1000 * u) / 2.7;
      s.fillStyle = "#0d0407"; s.fillRect(0, ty, w, 15 * u); for (let x = 40 * u; x < w; x += 172 * u) { s.fillRect(x, ty, 15 * u, 130 * u); s.beginPath(); s.moveTo(x - 32 * u, ty + 14 * u); s.lineTo(x + 47 * u, ty + 14 * u); s.lineTo(x + 7 * u, ty + 46 * u); s.fill(); }
      s.fillStyle = `rgba(255,96,72,${0.55 * lit})`; s.fillRect(0, ty, w, 1.6 * u); s.strokeStyle = "#0d0407"; s.lineWidth = 3 * u; s.beginPath(); for (let x = 0; x < w; x += 34 * u) { s.moveTo(x, ty + 14 * u); s.lineTo(x + 17 * u, ty + 26 * u); s.lineTo(x + 34 * u, ty + 14 * u); } s.stroke();
      for (let v = 0; v < 5; v++) {
        const x = tx + v * 172 * u; if (x > w + 20 || x < -190 * u) continue;
        s.fillStyle = "#2b1217"; s.beginPath(); s.roundRect(x, ty - 46 * u, 166 * u, 46 * u, 6 * u); s.fill();
        for (let i = 0; i < 8; i++) { s.fillStyle = i === 2 || i === 5 ? "#ffcf8d" : "#ffdca8"; s.fillRect(x + (9 + i * 19) * u, ty - (i === 2 || i === 5 ? 38 : 36) * u, 14 * u, (i === 2 || i === 5 ? 35 : 18) * u); }
        s.globalCompositeOperation = "lighter"; glow(s, x + 83 * u, ty - 24 * u, 130 * u, "255,170,90", 0.3); if (!v) glow(s, x, ty - 14 * u, 90 * u, "255,236,200", 0.9); s.globalCompositeOperation = "source-over";
      }
    }, 0.1, 1);
    c.fillStyle = `rgba(255,120,92,${0.5 * dead(2)})`; c.fillRect(0, line - 0.8 * u, w, 1.6 * u); // bord du quai
    /* ronds dans l'eau */
    for (let i = 0; i < 46; i++) { const q = (rnd(i + 1200) + t * 1.5) % 1, k = i + Math.floor(rnd(i + 1200) + t * 1.5) * 47, y = line + (0.06 + rnd(k + 1210) * 0.94) * (h - line), z = 0.4 + (y - line) / (h - line); c.strokeStyle = `rgba(255,150,130,${0.32 * (1 - q)})`; c.lineWidth = 1.2 * u; c.beginPath(); c.ellipse(rnd(k + 1220) * w, y, 24 * q * z * u, 6 * q * z * u, 0, 0, 7); c.stroke(); }
    rain(c, w, h, t, u, 230, "255,176,160", 0.34 - 0.2 * ramp(t, 3.8, 4.4));
    c.fillStyle = `rgba(4,2,3,${0.86 * ramp(t, 4.0, 4.5)})`; c.fillRect(0, 0, w, h);
  }

  function rain(c, w, h, t, u, n, rgb, a) {
    c.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = `rgba(${rgb},${a * (pass ? 1 : 0.55)})`; c.lineWidth = (pass ? 1.7 : 1) * u; c.beginPath();
      for (let i = pass; i < n; i += 2) { const y = ((rnd(i + 1300) + t * (1.5 + rnd(i + 1310) * 0.8 + pass * 0.5)) % 1.2 - 0.1) * h, x = rnd(i + 1320) * (w + 60 * u), l = (22 + rnd(i + 1330) * 26 + pass * 14) * u; c.moveTo(x, y); c.lineTo(x - l * 0.16, y + l); }
      c.stroke();
    }
  }

  function flare(c, w, h, t, full) {
    const u = unit(w, h), line = Math.round(h * (full ? 0.62 : 0.58)), cx = w * (full ? 0.5 : w / h < 1.8 ? 0.68 : 0.82), s = t - 5;
    /* elle tombe allumée, touche l'eau, dérive, puis coule */
    const drop = clamp(s / 0.45, 0, 1), sink = ramp(t, 8.75, 9.15), fx = cx + Math.sin(s * 0.7) * 34 * u * drop, fy = mix(-20 * u, line - 5 * u, drop * drop) + (drop === 1 ? Math.sin(t * 2.6) * 3 * u : 0) + sink * 70 * u;
    const force = ramp(t, 4.98, 5.2) * (0.62 + 0.38 * ramp(t, 5.4, 7.5)) * (1 - sink * 0.93) * (0.93 + 0.05 * Math.sin(t * 31) + 0.05 * Math.sin(t * 17.3)) + (t > 5.4 && t < 6 ? 0.25 * (1 - ramp(t, 5.45, 6)) : 0);
    const hz = line - 74 * u, F = Math.max(0, force);
    c.fillStyle = "#050203"; c.fillRect(0, 0, w, h);
    const water = c.createLinearGradient(0, hz, 0, h); water.addColorStop(0, css(lerp3([8, 3, 5], [150, 20, 18], F))); water.addColorStop(0.35, css(lerp3([6, 2, 4], [84, 10, 12], F))); water.addColorStop(1, "#080204"); c.fillStyle = water; c.fillRect(0, hz, w, h - hz);
    /* une enfilade d'arches, de la plus lointaine à la plus proche, chacune avec son reflet */
    const arch = (z, foot, flip) => {
      const W = 168 * z * u, top = foot - 214 * z * u, R = W; c.beginPath(); c.rect(-20, flip ? foot : -h, w + 40, flip ? h * 2 : h + foot);
      const y = (v) => (flip ? 2 * foot - v : v);
      c.moveTo(cx - W, foot); c.lineTo(cx - W, y(top)); c.ellipse(cx, y(top), W, R * 0.86, 0, Math.PI, flip ? 0 : Math.PI * 2, flip); c.lineTo(cx + W, foot); c.closePath();
    };
    for (let d = 7; d >= (full ? 0 : 1); d--) {
      const z = 1 / (0.36 + d * 0.33), foot = hz + 92 * z * u, back = d > 1, l = clamp(F * (back ? 1.2 - (d - 2) * 0.13 : 0.16), 0, 1), R = (back ? 470 : 620) * Math.max(0.55, z) * u;
      const g = c.createRadialGradient(fx, Math.min(fy, line), 0, fx, Math.min(fy, line), R); g.addColorStop(0, css(lerp3([7, 3, 5], [255, 74, 50], l))); g.addColorStop(0.45, css(lerp3([6, 2, 4], [150, 22, 20], l))); g.addColorStop(1, css(lerp3([4, 2, 3], [30, 5, 8], l)));
      if (d) { c.globalAlpha = 0.42; c.fillStyle = g; arch(z, foot, true); c.fill("evenodd"); c.globalAlpha = 1; }
      c.fillStyle = g; arch(z, foot, false); c.fill("evenodd");
      /* arête de l'arche, accrochée par la lumière */
      const W = 168 * z * u, top = foot - 214 * z * u; c.strokeStyle = `rgba(255,${back ? 70 : 118},${back ? 48 : 84},${(back ? 0.35 : 0.85) * F})`; c.lineWidth = (back ? 1.6 : 3.2) * z * u; c.beginPath(); c.moveTo(cx - W, foot); c.lineTo(cx - W, top); c.ellipse(cx, top, W, W * 0.86, 0, Math.PI, Math.PI * 2); c.lineTo(cx + W, foot); c.stroke();
      if (d === 2) { /* la fusée flotte entre deux arches */
        c.globalCompositeOperation = "lighter"; glow(c, fx, Math.min(fy, line), 430 * u, "214,24,20", 0.5 * F);
        for (let i = 0; i < 26; i++) { const q = (rnd(i + 1400) + s * (0.16 + rnd(i + 1410) * 0.1)) % 1, a = ramp(s, 0.5, 1.6) * Math.sin(q * Math.PI) * 0.17 * (1 - sink); glow(c, fx + (rnd(i + 1420) - 0.5) * 260 * q * u + Math.sin(s + i) * 18 * u, line - q * line * 0.95, (44 + q * 110) * u, i % 3 ? "200,26,24" : "255,92,64", a); }
        if (sink < 0.4) { glow(c, fx, fy, 92 * u, "255,120,92", F); glow(c, fx, fy, 27 * u, "255,244,232", Math.min(1, F * 1.3)); }
        /* traînée de lumière sur l'eau, hachée par les vagues */
        if (drop === 1) for (let i = 0; i < 46; i++) { const q = i / 46, y = line + (6 + q * q * (h - line) / u * 0.95) * u, wd = (10 + q * 74) * u * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.9 + t * 3.4))), x = fx + Math.sin(i * 1.3 - t * 2.6) * (4 + q * 20) * u; c.fillStyle = `rgba(255,${110 - q * 60},${84 - q * 50},${0.62 * (1 - q) * F})`; c.fillRect(x - wd, y, wd * 2, (1.4 + q * 2) * u); }
        c.globalCompositeOperation = "source-over";
      }
    }
    c.globalCompositeOperation = "lighter";
    /* étincelles */
    if (sink < 1) for (let i = 0; i < 60; i++) { const q = (rnd(i + 1500) + t * (1.2 + rnd(i + 1510))) % 1, a = -Math.PI * (0.12 + rnd(i + 1520) * 0.76), v = (70 + rnd(i + 1530) * 170) * u * q; c.fillStyle = `rgba(255,${190 - q * 120},${130 - q * 90},${(1 - q) * force})`; const z = (1 + rnd(i + 1540) * 1.8) * u; c.fillRect(fx + Math.cos(a) * v, fy + Math.sin(a) * v + 80 * q * q * u, z, z); }
    /* chute dans l'eau puis lueur qui coule */
    for (const k of [5.45, 8.8]) { const d = t - k; if (d > 0 && d < 1.9) for (let i = 0; i < 4; i++) { const e = d - i * 0.17; if (e > 0) { c.strokeStyle = `rgba(255,120,96,${0.55 * Math.max(0, 1 - e / 1.6)})`; c.lineWidth = (2.6 - i * 0.4) * u; c.beginPath(); c.ellipse(fx, line + 8 * u, e * 230 * u, e * 42 * u, 0, 0, 7); c.stroke(); } } }
    if (sink > 0) { c.save(); c.translate(fx, line + (20 + sink * 60) * u); c.scale(1, 0.4); glow(c, 0, 0, 250 * u, "255,46,34", 0.75 * sink * (1 - ramp(t, 9.1, 9.75))); c.restore(); }
    c.globalCompositeOperation = "source-over";
    /* gouttes du plafond, prises dans la lumière */
    rain(c, w, h, t, u, 60, "255,120,100", 0.3 * force);
  }

  function deluge(c, w, h, t, full) {
    if (t < 4.6) street(c, w, h, t, full); else if (t < 4.98) { c.fillStyle = "#050203"; c.fillRect(0, 0, w, h); } else flare(c, w, h, t, full);
    if (!full) veil(c, w, h, 1.1);
    const dark = Math.max(1 - ramp(t, 0, 0.6), ramp(t, 9.5, 9.95)); if (dark > 0) { c.fillStyle = `rgba(18,16,22,${dark})`; c.fillRect(0, 0, w, h); }
  }

  /* « duel » : sur un lac gelé, la glace et le feu se rejoignent et finissent par ne former qu'une seule tornade. */
  const MEET = 5;

  function duel(c, w, h, t, full) {
    const u = unit(w, h), line = Math.round(h * (full ? 0.7 : 0.62)), cx = w * (full ? 0.5 : w / h < 1.8 ? 0.64 : 0.835), wide = !full && w / h >= 1.8, far = (wide ? 270 : 600) * u, many = wide ? 25 : 46;
    const run = clamp((t - 0.7) / (MEET - 0.7), 0, 1), p = run * run * (1.6 - 0.6 * run), ix = cx - (1 - p) * far, ox = cx + (1 - p) * far, on = ramp(t, 0.6, 1.0);
    const d = t - MEET, one = ramp(t, MEET, 6.3), end = ramp(t, 8.45, 9.2), hit = d > 0 ? Math.exp(-d * 3.2) : 0, warm = p * 0.75 + hit * 0.4;

    mirrored(c, w, h, line, t, u, (s) => {
      const sky = s.createLinearGradient(0, 0, 0, line); sky.addColorStop(0, "#060a1a"); sky.addColorStop(0.6, css(lerp3([16, 32, 66], [40, 44, 82], warm))); sky.addColorStop(1, css(lerp3([44, 80, 128], [118, 96, 124], warm))); s.fillStyle = sky; s.fillRect(0, 0, w, line);
      for (let i = 0; i < 110; i++) { s.fillStyle = `rgba(225,235,255,${(0.2 + rnd(i + 1601) * 0.65) * (0.7 + 0.3 * Math.sin(t * 2 + i))})`; const z = (0.8 + rnd(i + 1602) * 1.3) * u; s.fillRect(rnd(i + 1603) * w, rnd(i + 1604) * line * 0.75, z, z); }
      s.globalCompositeOperation = "lighter"; glow(s, ix, line, 430 * u, "70,150,240", 0.4 * on * (1 - end)); glow(s, ox, line, 430 * u, "255,110,36", 0.42 * on * (1 - end)); s.globalCompositeOperation = "source-over";
      /* montagnes enneigées */
      for (let q = 0; q < 2; q++) {
        const n = 7 + q * 3, pk = []; for (let i = 0; i <= n; i++) pk.push([(i / n) * w * 1.1 - w * 0.05, line - (64 + rnd(i + q * 40 + 1610) * (168 - q * 92)) * u]);
        for (let i = 0; i <= n; i++) {
          const [x, y] = pk[i], W = (w / n) * (0.95 + rnd(i + 1625) * 0.4), col = q ? [24, 40, 70] : [38, 60, 98];
          s.fillStyle = css(lerp3(col, [70, 58, 84], warm * 0.5)); s.beginPath(); s.moveTo(x - W, line); s.lineTo(x, y); s.lineTo(x + W, line); s.fill();
          s.fillStyle = css(lerp3(q ? [104, 138, 180] : [140, 172, 212], [214, 178, 170], warm * 0.55)); const k = 0.36, H = line - y; s.beginPath(); s.moveTo(x, y); s.lineTo(x + W * k, y + H * k); s.lineTo(x + W * k * 0.55, y + H * k * 0.8); s.lineTo(x + W * k * 0.2, y + H * k * 1.12); s.lineTo(x - W * k * 0.2, y + H * k * 0.72); s.lineTo(x - W * k * 0.6, y + H * k * 0.96); s.lineTo(x - W * k * 0.8, y + H * k * 0.8); s.fill();
        }
      }
      /* lisière de sapins */
      s.fillStyle = "#0a1326"; for (let i = 0; i < w / (17 * u); i++) { const x = (i + rnd(i + 1640) * 0.7) * 17 * u, H = (20 + rnd(i + 1641) * 40) * u; for (let j = 0; j < 3; j++) { const y = line - H * (1 - j * 0.27), W = H * (0.13 + j * 0.075); s.beginPath(); s.moveTo(x, y); s.lineTo(x + W, y + H * 0.42); s.lineTo(x - W, y + H * 0.42); s.fill(); } } s.fillRect(0, line - 5 * u, w, 5 * u);

      /* la glace : des cristaux poussent derrière la course */
      for (let i = 0; i < many; i++) {
        const e = i / (many - 1), x = cx - (1 - e) * far + (rnd(i + 1650) - 0.5) * 16 * u, gone = (ix - x) / (120 * u), g = clamp(gone, 0, 1); if (g <= 0) continue;
        const H = (26 + rnd(i + 1651) * 74 + e * e * 66) * u * (1 - Math.pow(1 - g, 3)), W = (7 + rnd(i + 1652) * 9) * u, lean = (rnd(i + 1653) - 0.25) * 36 * u;
        s.fillStyle = "rgba(196,232,255,.95)"; s.beginPath(); s.moveTo(x - W, line); s.lineTo(x - W * 0.6 + lean * 0.7, line - H * 0.72); s.lineTo(x + lean, line - H); s.lineTo(x + W * 0.1, line); s.fill();
        s.fillStyle = css(lerp3([64, 132, 206], [150, 128, 176], ramp(e, 0.6, 1) * one)); s.beginPath(); s.moveTo(x + W * 0.1, line); s.lineTo(x + lean, line - H); s.lineTo(x + W * 0.8 + lean * 0.5, line - H * 0.62); s.lineTo(x + W, line); s.fill();
      }
      /* le feu : des langues qui dansent */
      s.globalCompositeOperation = "lighter";
      for (let i = 0; i < many; i++) {
        const e = i / (many - 1), x = cx + (1 - e) * far + (rnd(i + 1660) - 0.5) * 14 * u, g = clamp((x - ox) / (110 * u), 0, 1) * (1 - end); if (g <= 0) continue;
        const H = (40 + rnd(i + 1661) * 72 + e * e * 60) * u * g * (0.72 + 0.28 * Math.sin(t * (8 + rnd(i + 1662) * 5) + i * 2.4)), sw = Math.sin(t * 6 + i * 1.7) * 11 * u;
        [["200,34,8", 1, 15, 0.5], ["255,112,22", 0.74, 10, 0.55], ["255,214,110", 0.42, 5.5, 0.7]].forEach(([rgb, m, W, a]) => { s.fillStyle = `rgba(${rgb},${a})`; s.beginPath(); s.moveTo(x - W * u, line); s.quadraticCurveTo(x - W * 1.3 * u + sw * 0.2, line - H * m * 0.5, x + sw * m, line - H * m); s.quadraticCurveTo(x + W * 1.3 * u + sw * 0.3, line - H * m * 0.45, x + W * u, line); s.fill(); });
      }
      /* les deux têtes de course */
      if (d < 0.1) { const a = on * (0.9 + 0.1 * Math.sin(t * 24)); glow(s, ix, line - 20 * u, 100 * u, "120,200,255", a); glow(s, ix, line - 20 * u, 28 * u, "245,252,255", a); glow(s, ox, line - 20 * u, 100 * u, "255,140,50", a); glow(s, ox, line - 20 * u, 28 * u, "255,246,220", a); }
      s.globalCompositeOperation = "source-over";
    }, 0.12, 0.22);

    /* surface du lac : rayures de patin et fissures au moment du choc */
    c.strokeStyle = "rgba(190,220,250,.14)"; c.lineWidth = 1.2 * u; c.beginPath(); for (let i = 0; i < 26; i++) { const y = line + (0.06 + rnd(i + 1670) * 0.9) * (h - line), x = rnd(i + 1671) * w, L = (60 + rnd(i + 1672) * 200) * u; c.moveTo(x, y); c.quadraticCurveTo(x + L * 0.5, y + (rnd(i + 1673) - 0.5) * 22 * u, x + L, y + (rnd(i + 1674) - 0.5) * 12 * u); } c.stroke();
    if (d > 0) for (let i = 0; i < 15; i++) {
      const a = (i / 15) * 6.28 + rnd(i + 1680) * 0.3, L = (150 + rnd(i + 1681) * 330) * u * (1 - Math.pow(1 - clamp(d / 0.55, 0, 1), 3)); let x = cx, y = line + 10 * u; const side = Math.cos(a);
      c.strokeStyle = side < 0 ? `rgba(190,232,255,${0.8 - end * 0.5})` : `rgba(255,190,120,${0.8 - end * 0.6})`; c.lineWidth = 2 * u; c.beginPath(); c.moveTo(x, y); for (let j = 1; j <= 5; j++) { const b = a + (rnd(i * 7 + j + 1682) - 0.5) * 0.7; x += Math.cos(b) * L / 5; y += Math.sin(b) * L / 5 * 0.3; if (y < line + 3 * u) y = line + 3 * u; c.lineTo(x, y); } c.stroke();
    }

    c.globalCompositeOperation = "lighter"; c.lineCap = "round";
    /* la tornade : braises et givre tournent ensemble */
    if (d > 0) {
      const H = line * (full ? 0.98 : 1.02), rise = 1 - Math.pow(1 - clamp(d / 1.5, 0, 1), 2), burst = Math.max(0, t - 8.45);
      glow(c, cx, line - H * 0.3, 360 * u, "190,150,220", 0.4 * one * (1 - end)); glow(c, cx, line - 6 * u, 120 * u, "255,226,214", 0.5 * one * (1 - end));
      for (let i = 0; i < 820; i++) {
        const v = 0.16 + rnd(i + 1700) * 0.2, y0 = (rnd(i + 1701) + d * v) % 1, hot = i % 2, spin = 5.4 - y0 * 2.6, a = rnd(i + 1702) * 6.28 + d * spin + (hot ? 0 : Math.PI), R = (16 + Math.pow(y0, 1.35) * 168) * u * (0.72 + rnd(i + 1703) * 0.5) * (0.5 + 0.5 * rise);
        if (y0 > rise) continue;
        const z = Math.sin(a), out = burst * (150 + rnd(i + 1704) * 520) * u, da = rnd(i + 1705) * 6.28, x = cx + Math.cos(a) * R + Math.cos(da) * out, y = line - y0 * H + z * R * 0.22 + Math.sin(da) * out * 0.5 + burst * burst * 260 * u * rnd(i + 1706), sh = (0.42 + y0 * 0.16) * (1 - Math.min(0.6, burst));
        const al = (0.26 + 0.46 * (z + 1) / 2) * (1 - ramp(t, 9, 9.8)) * Math.min(1, (1 - y0) * 6), x2 = cx + Math.cos(a - sh) * R + Math.cos(da) * out * 0.96, y2 = y + (Math.sin(a - sh) - z) * R * 0.22 + 3 * u;
        c.strokeStyle = hot ? `rgba(255,${84 + rnd(i) * 96},${14 + rnd(i) * 34},${al})` : `rgba(${44 + rnd(i) * 84},${150 + rnd(i + 5) * 70},255,${al})`; c.lineWidth = (1.3 + rnd(i + 1707) * 2.6) * u * (0.75 + 0.35 * z); const am = a - sh / 2; c.beginPath(); c.moveTo(x2, y2); c.quadraticCurveTo(cx + Math.cos(am) * R * 1.03 + Math.cos(da) * out * 0.98, (y + y2) / 2 + (Math.sin(am) - (z + Math.sin(a - sh)) / 2) * R * 0.22, x, y); c.stroke();
      }
      const e = 1 - Math.pow(1 - clamp(d / 1.3, 0, 1), 3); c.strokeStyle = `rgba(255,244,240,${0.8 * (1 - clamp(d / 1.3, 0, 1))})`; c.lineWidth = (12 * (1 - e) + 1) * u; c.beginPath(); c.ellipse(cx, line + 6 * u, e * 700 * u, e * 96 * u, 0, 0, 7); c.stroke();
      glow(c, cx, line - 60 * u, 520 * u, "255,226,226", 0.75 * hit);
    }
    /* gerbes lancées par les deux courses */
    if (d < 0.4) for (let i = 0; i < 90; i++) {
      const q = (rnd(i + 1720) + t * (1.4 + rnd(i + 1721))) % 1, hot = i % 2, x0 = hot ? ox : ix, dir = hot ? 1 : -1, x = x0 + dir * q * (50 + rnd(i + 1722) * 170) * u, y = line - 14 * u - Math.sin(q * 2.4) * (30 + rnd(i + 1723) * 100) * u, a = on * (1 - q) * (1 - Math.max(0, d) * 2.5); if (a <= 0) continue;
      c.fillStyle = hot ? `rgba(255,${170 - q * 90},70,${a})` : `rgba(210,238,255,${a})`; const z = (1.4 + rnd(i + 1724) * 2.4) * u; c.fillRect(x, y, z, z);
    }
    c.globalCompositeOperation = "source-over";
    /* neige calme */
    for (let i = 0; i < 90; i++) { const y = ((rnd(i + 1730) + t * (0.05 + rnd(i + 1731) * 0.07)) % 1) * h; let x = rnd(i + 1732) * w + Math.sin(t + i) * 12 * u; if (d > 0) x += (cx - x) * 0.05 * one * (1 - end); c.fillStyle = `rgba(236,244,255,${0.25 + rnd(i + 1733) * 0.45})`; const z = (1 + rnd(i + 1734) * 1.8) * u; c.beginPath(); c.arc(x, y, z, 0, 7); c.fill(); }
    if (!full) veil(c, w, h, 1.15);
    const dark = Math.max(1 - ramp(t, 0, 0.6), ramp(t, 9.4, 9.95)); if (dark > 0) { c.fillStyle = `rgba(18,16,22,${dark})`; c.fillRect(0, 0, w, h); }
  }

  const SCENES = { forge, ecrans, aube, gene, deluge, duel };
  let stop = () => {}, t0 = 0, last = "";

  /* key : la fiche affichée. La boucle continue si la page se redessine sur la même fiche. */
  function mount(canvas, key) {
    stop();
    if (!canvas) { last = ""; return; }
    const draw = SCENES[canvas.dataset.anim], c = canvas.getContext("2d");
    if (!draw || !c) return;
    if (last !== key) { t0 = performance.now(); last = key; }
    let raf = 0, seen = true, shown = 0;
    const size = () => {
      const d = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(2.3e6 / (canvas.clientWidth * canvas.clientHeight || 1))), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
      if (w && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    };
    const paint = (now) => { size(); draw(c, canvas.width, canvas.height, ((now - t0) / 1000) % LOOP, canvas.dataset.full === "1"); };
    const loop = (now) => { raf = seen ? requestAnimationFrame(loop) : 0; if (now - shown > 30) { shown = now; paint(now); } };
    const io = "IntersectionObserver" in window ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }) : null;
    if (io) io.observe(canvas);
    paint(performance.now());
    raf = requestAnimationFrame(loop);
    stop = () => { seen = false; cancelAnimationFrame(raf); if (io) io.disconnect(); stop = () => {}; };
  }

  window.FinitoAnim = { mount, rnd, lostAt, drops, OUT, time: () => ((performance.now() - t0) / 1000) % LOOP, has: (n) => Object.prototype.hasOwnProperty.call(SCENES, n || ""), scenes: SCENES };
})();
