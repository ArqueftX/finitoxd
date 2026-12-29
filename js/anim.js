/* Animations de fond des fiches. Une boucle dure 10 secondes.
   Chaque image se calcule à partir du temps seul : on peut couper et reprendre sans décalage. */
(function () {
  "use strict";
  const LOOP = 10;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ramp = (t, a, b) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const mix = (a, b, x) => a + (b - a) * x;
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  /* « forge » : le métal battu dans une grotte, puis un envol au-dessus d'une ville la nuit. */
  const HITS = [0.9, 1.9, 2.9, 3.9];

  function glow(c, x, y, r, rgb, a) {
    if (a <= 0 || r <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.2, `rgba(${rgb},${a * 0.5})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.16})`); g.addColorStop(0.72, `rgba(${rgb},${a * 0.035})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function cave(c, w, h, t) {
    const u = h / 520, ax = w * (w / h < 1.8 ? 0.68 : 0.84), ay = h * 0.53;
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
    const u = h / 520, s = t - 4.1, q = Math.pow(clamp((s - 0.5) / 4.1, 0, 1), 1.55), tilt = ramp(t, 4.6, 9.4) * 70 * u;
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

  function forge(c, w, h, t) {
    if (t < 4.35) cave(c, w, h, t); else city(c, w, h, t);
    const flash = t < 4.35 ? ramp(t, 3.98, 4.33) : 1 - ramp(t, 4.35, 5.0);
    if (flash > 0) { c.fillStyle = `rgba(236,140,66,${flash * 0.72})`; c.fillRect(0, 0, w, h); }
    if (w / h > 1.8) { // voile à gauche, sous le texte
      const g = c.createLinearGradient(0, 0, w * 0.8, 0);
      g.addColorStop(0, "rgba(18,16,22,.72)"); g.addColorStop(0.6, "rgba(18,16,22,.5)"); g.addColorStop(1, "rgba(18,16,22,0)");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    const dark = Math.max(1 - ramp(t, 0, 0.6), ramp(t, 9.35, 10)); // le noir relie la fin au début
    if (dark > 0) { c.fillStyle = `rgba(18,16,22,${dark})`; c.fillRect(0, 0, w, h); }
  }

  const SCENES = { forge };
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
      const d = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
      if (w && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    };
    const paint = (now) => { size(); draw(c, canvas.width, canvas.height, ((now - t0) / 1000) % LOOP); };
    const loop = (now) => { raf = seen ? requestAnimationFrame(loop) : 0; if (now - shown > 30) { shown = now; paint(now); } };
    const io = "IntersectionObserver" in window ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }) : null;
    if (io) io.observe(canvas);
    paint(performance.now());
    raf = requestAnimationFrame(loop);
    stop = () => { seen = false; cancelAnimationFrame(raf); if (io) io.disconnect(); stop = () => {}; };
  }

  window.FinitoAnim = { mount, has: (n) => Object.prototype.hasOwnProperty.call(SCENES, n || ""), scenes: SCENES };
})();
