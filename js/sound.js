/* Musique et sons des animations. Tout est composé et synthétisé ici, sans fichier audio.
   Chaque boucle dure 10 secondes et suit les événements de l'animation (js/anim.js). */
(function () {
  "use strict";
  const RATE = 44100, LOOP = 10, TAIL = 2;
  const rnd = window.FinitoAnim.rnd;
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  /* ---------- Boîte à outils ---------- */
  function studio(ac) {
    const out = ac.createDynamicsCompressor();
    out.threshold.value = -16; out.ratio.value = 3.5; out.attack.value = 0.004; out.release.value = 0.18;
    /* équilibre : moins d'infra-graves, plus de présence sur de petits haut-parleurs */
    const eq = [["highpass", 36, 0], ["lowshelf", 130, -6], ["peaking", 1100, 3], ["highshelf", 3200, 4]].reduce((from, [type, f, g]) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = g; from.connect(b); return b; }, out);
    eq.connect(ac.destination);
    const nb = ac.createBuffer(1, RATE * 4, RATE), nd = nb.getChannelData(0);
    let s = 987654321;
    const dice = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    for (let i = 0; i < nd.length; i++) nd[i] = dice() * 2 - 1;
    const ir = ac.createBuffer(2, RATE * 1.7, RATE);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (dice() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    const room = ac.createConvolver(); room.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = 0.5; room.connect(wet); wet.connect(out);
    const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) curve[i] = Math.tanh((i / 512 - 1) * 3.2);

    function chain(o) {
      const g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = o.pan || 0;
      if (o.panTo != null) { p.pan.setValueAtTime(o.pan || 0, o.at); p.pan.linearRampToValueAtTime(o.panTo, o.at + o.dur); }
      const a = o.attack || 0.004, r = o.release || 0.08, end = o.at + o.dur;
      g.gain.value = 0; g.gain.setValueAtTime(0.0001, o.at); g.gain.exponentialRampToValueAtTime(o.gain, o.at + a);
      if (o.decay) g.gain.exponentialRampToValueAtTime(0.0001, end); else { g.gain.setValueAtTime(o.gain, Math.max(o.at + a, end - r)); g.gain.exponentialRampToValueAtTime(0.0001, end); }
      let head = g;
      if (o.filter) {
        const f = ac.createBiquadFilter(); f.type = o.filter; f.Q.value = o.q || 0.7; f.frequency.setValueAtTime(o.cut, o.at);
        if (o.cutTo) f.frequency.exponentialRampToValueAtTime(o.cutTo, o.at + (o.cutTime || o.dur)); f.connect(g); head = f;
      }
      if (o.drive) { const w = ac.createWaveShaper(); w.curve = curve; w.connect(head); head = w; }
      g.connect(p); p.connect(out);
      if (o.room) { const send = ac.createGain(); send.gain.value = o.room; p.connect(send); send.connect(room); }
      return head;
    }
    const tone = (type, freq, o) => {
      const v = ac.createOscillator(); v.type = type; v.frequency.setValueAtTime(freq, o.at); v.detune.value = o.detune || 0;
      if (o.to) v.frequency.exponentialRampToValueAtTime(o.to, o.at + (o.slide || o.dur));
      v.connect(chain(o)); v.start(o.at); v.stop(o.at + o.dur + 0.02);
    };
    /* plusieurs oscillateurs dans une seule chaîne d'effets : même son, bien moins de calcul */
    const stack = (type, freq, parts, o) => {
      const head = chain(o);
      parts.forEach(([mult, detune, level]) => { const v = ac.createOscillator(), g = ac.createGain(); v.type = type; v.frequency.value = freq * mult; v.detune.value = detune; g.gain.value = level; v.connect(g); g.connect(head); v.start(o.at); v.stop(o.at + o.dur + 0.02); });
    };
    const noise = (o) => { const n = ac.createBufferSource(); n.buffer = nb; n.loop = true; n.connect(chain(o)); n.start(o.at, rnd(o.at * 7.3) * 3); n.stop(o.at + o.dur + 0.02); };
    const kick = (at, gain) => { tone("sine", 140, { at, dur: 0.3, gain, to: 44, slide: 0.11, decay: true }); noise({ at, dur: 0.02, gain: gain * 0.3, filter: "highpass", cut: 1800, decay: true }); };
    const snare = (at, gain) => { noise({ at, dur: 0.19, gain, filter: "bandpass", cut: 1900, q: 0.6, decay: true, room: 0.25 }); tone("triangle", 210, { at, dur: 0.12, gain: gain * 0.8, to: 150, decay: true }); };
    const hat = (at, gain) => noise({ at, dur: 0.05, gain, filter: "highpass", cut: 7500, decay: true, pan: 0.25 });
    const boom = (at, gain, pan) => {
      tone("sine", 92, { at, dur: 1.5, gain, to: 30, slide: 0.7, decay: true, pan: pan * 0.4 });
      noise({ at, dur: 1.1, gain: gain * 0.75, filter: "lowpass", cut: 1400, cutTo: 90, decay: true, pan, room: 0.5 });
    };
    return { tone, stack, noise, kick, snare, hat, boom };
  }

  /* ---------- Forge : quatre coups d'enclume, puis l'envol ---------- */
  function forge(k) {
    const { tone, noise, kick, snare, hat } = k;
    [38, 45].forEach((n, i) => [-7, 7].forEach((d) => tone("sawtooth", midi(n), { at: 0, dur: 4.4, gain: i ? 0.045 : 0.06, detune: d, attack: 1.4, release: 0.15, filter: "lowpass", cut: 130, cutTo: 620, pan: d / 20 })));
    for (let i = 0; i < 46; i++) noise({ at: rnd(i + 3) * 4.2, dur: 0.012 + rnd(i) * 0.02, gain: 0.03 + rnd(i + 90) * 0.06, filter: "bandpass", cut: 1500 + rnd(i + 40) * 4200, q: 2, decay: true, pan: 0.3 + rnd(i + 8) * 0.5 });
    [0.9, 1.9, 2.9, 3.9].forEach((at, i) => {
      const g = 0.7 + i * 0.1;
      [[523, 1.3], [1187, 1.0], [1712, 0.8], [2344, 0.55], [3151, 0.4], [4020, 0.25]].forEach(([f, d], j) => tone("sine", f, { at, dur: d, gain: (0.13 * g) / (1 + j * 0.45), decay: true, attack: 0.001, pan: 0.35, room: 0.4 }));
      noise({ at, dur: 0.05, gain: 0.35 * g, filter: "highpass", cut: 2600, decay: true, pan: 0.3 }); kick(at, 0.55 * g);
      noise({ at: at + 0.02, dur: 0.6, gain: 0.05 * g, filter: "highpass", cut: 5200, decay: true, pan: 0.35 });
      kick(at - 0.5, 0.26 + i * 0.06);
    });
    noise({ at: 3.3, dur: 1.08, gain: 0.22, attack: 1.0, release: 0.05, filter: "bandpass", cut: 400, cutTo: 5200, q: 0.8 });

    /* cinq accords d'une seconde, à partir de 4,4 s */
    const roots = [38, 34, 41, 36, 38], T = 4.4;
    noise({ at: T, dur: 1.4, gain: 0.2, filter: "highpass", cut: 4200, decay: true, room: 0.4 });
    roots.forEach((n, i) => {
      const at = T + i;
      for (let e = 0; e < 4; e++) [0, 7, 12].forEach((iv, j) => [-9, 9].forEach((d) => tone("sawtooth", midi(n + iv), { at: at + e * 0.25, dur: e || i === 4 ? 0.24 : 0.25, gain: (e ? 0.05 : 0.07) / (1 + j * 0.3), detune: d, drive: true, filter: "lowpass", cut: 2300, cutTo: 900, release: 0.05, pan: d / 16 })));
      tone("triangle", midi(n - 12 < 24 ? n : n - 12), { at, dur: 0.98, gain: 0.13, release: 0.1 });
      kick(at, 0.46); kick(at + 0.75, 0.26); snare(at + 0.5, 0.3); for (let e = 0; e < 4; e++) hat(at + e * 0.25, e % 2 ? 0.05 : 0.08);
    });
    [[69, 0, 0.5], [74, 0.5, 0.5], [74, 1, 0.5], [77, 1.5, 0.5], [72, 2, 0.5], [77, 2.5, 0.5], [76, 3, 0.5], [79, 3.5, 0.5], [81, 4, 1.15]].forEach(([n, b, d]) =>
      [-6, 6].forEach((x) => tone("sawtooth", midi(n - 12), { at: T + b, dur: d + 0.05, gain: 0.105, detune: x, attack: 0.03, release: 0.14, filter: "lowpass", cut: 900, cutTo: 2600, cutTime: 0.2, room: 0.5, pan: x / 30 })));
    noise({ at: 4.75, dur: 2.2, gain: 0.26, attack: 0.5, release: 1.4, filter: "bandpass", cut: 240, cutTo: 1700, q: 0.7, pan: 0.55, panTo: 0.1 });
    noise({ at: 6.4, dur: 2.9, gain: 0.12, attack: 0.6, release: 2.0, filter: "bandpass", cut: 1700, cutTo: 480, q: 0.8, pan: 0.1, panTo: -0.6 });
  }

  /* ---------- Écrans : surveillance, coupures, impacts, machines ---------- */
  function ecrans(k) {
    const { tone, noise, kick, boom } = k;
    const line = [38, 38, 39, 38, 38, 41, 39, 38];
    for (let i = 0; i < 17; i++) tone("sawtooth", midi(line[i % 8]), { at: i * 0.25, dur: 0.2, gain: 0.2 + i * 0.008, filter: "lowpass", cut: 420 + i * 110, cutTo: 140, q: 5, decay: true, pan: i % 2 ? 0.2 : -0.2 });
    for (let i = 0; i < 4; i++) tone("sine", 1318, { at: 0.5 + i, dur: 0.9, gain: 0.15, decay: true, room: 0.9, pan: 0.6 });
    for (let i = 0; i < 26; i++) tone("square", 1500 + Math.floor(rnd(i + 12) * 6) * 220, { at: 0.2 + rnd(i + 50) * 3.6, dur: 0.035, gain: 0.034, decay: true, pan: rnd(i + 70) * 1.6 - 0.8 });
    /* une coupure par écran, exactement quand son image disparaît */
    for (let i = 0; i < 15; i++) {
      if (i === 8) continue;
      const at = window.FinitoAnim.lostAt(i), pan = ((i % 5) / 4) * 1.5 - 0.75;
      noise({ at, dur: 0.2, gain: 0.12, filter: "bandpass", cut: 3200, cutTo: 700, q: 0.6, release: 0.03, pan }); tone("square", 640, { at, dur: 0.16, gain: 0.03, to: 90, decay: true, pan });
    }
    noise({ at: 3.9, dur: 1.05, gain: 0.2, attack: 0.95, release: 0.06, filter: "bandpass", cut: 260, cutTo: 3600, q: 1.2 });
    tone("sawtooth", 55, { at: 3.95, dur: 1.0, gain: 0.08, to: 220, attack: 0.8, filter: "lowpass", cut: 300, cutTo: 1800 });

    window.FinitoAnim.drops.forEach(([d, x], i) => {
      const pan = x * 1.6 - 0.8, g = i ? 0.5 : 0.22;
      noise({ at: d, dur: 0.75, gain: 0.13 * g, attack: 0.5, release: 0.04, filter: "bandpass", cut: 2600, cutTo: 500, q: 1.4, pan: Math.min(1, pan + 0.3), panTo: pan }); boom(d + 0.72, g, pan);
    });
    /* nappe grave et battement */
    [26, 38, 39].forEach((n, i) => [-8, 8].forEach((c) => tone("sawtooth", midi(n), { at: 4.9, dur: 4.3, gain: [0.09, 0.045, 0.03][i], detune: c, attack: 0.6, release: 0.2, filter: "lowpass", cut: 170, cutTo: 520, pan: c / 14 })));
    for (let i = 0; i < 8; i++) kick(5 + i * 0.5, 0.2 + i * 0.02);
    /* appel des machines : grappe de sons graves qui s'ouvre puis retombe */
    [[6.75, 0.95, 0.35], [8.0, 1.0, 0.7]].forEach(([at, dur, pan]) => [33, 39, 40, 45].forEach((n, i) => [-14, 11].forEach((c) =>
      tone("sawtooth", midi(n), { at, dur, gain: 0.085, detune: c, to: midi(n) * 0.94, drive: true, attack: 0.09, release: 0.35, filter: "lowpass", cut: 260, cutTo: 2100, cutTime: 0.4, q: 2, room: 0.7, pan: pan - i * 0.12 }))));
    [6.9, 7.55, 8.2, 8.85].forEach((at, i) => noise({ at, dur: 0.22, gain: 0.16, filter: "lowpass", cut: 420, cutTo: 80, decay: true, pan: i % 2 ? 0.7 : 0.2, room: 0.4 }));
    for (let i = 0; i < 44; i++) { const f = midi(74 + [0, 1, 5, 7, 12][i % 5]); tone("sine", f, { at: 7.2 + rnd(i + 5) * 1.6, dur: 0.28, gain: 0.04, to: f * 1.5, decay: true, pan: rnd(i + 31) * 1.4 - 0.4, room: 0.8 }); }
    /* extinction */
    tone("sawtooth", 900, { at: 9.05, dur: 0.55, gain: 0.1, to: 36, filter: "lowpass", cut: 2600, cutTo: 160, release: 0.1 });
    noise({ at: 9.5, dur: 0.03, gain: 0.25, filter: "highpass", cut: 1800, decay: true }); tone("sine", 62, { at: 9.5, dur: 0.25, gain: 0.3, to: 34, decay: true });
  }

  /* ---------- Aube : vent polaire, départ, montée, lever du soleil ---------- */
  function aube(k) {
    const { tone, noise, kick, snare, boom } = k;
    /* cordes : plusieurs voix légèrement désaccordées, attaque douce */
    const strings = (notes, at, dur, gain, attack, cut, cutTo) => notes.forEach((n, i) => [-11, 0, 11].forEach((d) => tone("sawtooth", midi(n), { at, dur, gain, detune: d, attack, release: 0.22, filter: "lowpass", cut, cutTo, room: 0.6, pan: (i / notes.length - 0.4) * 0.9 + d / 60 })));
    const brass = (n, at, dur, gain) => [[0, 1], [12, 0.45]].forEach(([o, m]) => [-7, 7].forEach((d) => tone("sawtooth", midi(n + o), { at, dur, gain: gain * m, detune: d, attack: 0.05, release: 0.16, filter: "lowpass", cut: 700, cutTo: 3000, cutTime: 0.22, room: 0.6, pan: d / 40 })));

    noise({ at: 0, dur: 3.2, gain: 0.13, attack: 0.9, release: 0.9, filter: "bandpass", cut: 420, cutTo: 900, q: 1.6, pan: -0.6, panTo: 0.5 });
    noise({ at: 0.4, dur: 2.2, gain: 0.05, attack: 0.9, release: 0.6, filter: "bandpass", cut: 2400, cutTo: 1500, q: 3, pan: 0.5, panTo: -0.4 });
    strings([50, 57, 62], 0, 2.7, 0.022, 1.3, 500, 1100);
    [[86, 0.5], [81, 0.875], [90, 1.25], [88, 1.625], [93, 2.0]].forEach(([n, at], i) => { tone("sine", midi(n), { at, dur: 1.3, gain: 0.07, decay: true, room: 0.9, pan: i % 2 ? 0.5 : -0.4 }); tone("sine", midi(n) * 2.76, { at, dur: 0.4, gain: 0.02, decay: true, room: 0.9 }); });
    noise({ at: 1.5, dur: 1.0, gain: 0.2, attack: 0.95, release: 0.03, filter: "bandpass", cut: 300, cutTo: 4200, q: 0.8 });

    boom(2.5, 0.62, 0.1); noise({ at: 2.5, dur: 1.3, gain: 0.2, filter: "highpass", cut: 3000, decay: true, room: 0.5 });
    /* montée : si mineur, sol, la, puis la tension avant l'espace */
    const steps = [[2.5, 1, [47, 54, 59, 62], [71, 74, 78, 74]], [3.5, 1, [43, 50, 59, 62], [71, 74, 79, 74]], [4.5, 1, [45, 52, 57, 61], [73, 76, 81, 76]], [5.5, 0.5, [45, 52, 59, 62], [74, 76, 81, 83]]];
    steps.forEach(([at, dur, chord, run], i) => {
      strings(chord, at, dur + 0.08, 0.026 + i * 0.004, 0.1, 900 + i * 350, 1700 + i * 600);
      for (let s = 0; s < dur * 8; s++) tone("sawtooth", midi(run[s % 4]), { at: at + s * 0.125, dur: 0.12, gain: 0.045 + i * 0.008, filter: "lowpass", cut: 2600 + i * 500, cutTo: 700, decay: true, room: 0.35, pan: s % 2 ? 0.45 : -0.45 });
      for (let b = 0; b < dur * 2; b++) kick(at + b * 0.5, 0.26 + i * 0.05);
    });
    for (let s = 0; s < 8; s++) snare(5 + s * 0.125, 0.05 + s * 0.028);
    noise({ at: 2.9, dur: 3.1, gain: 0.17, attack: 2.6, release: 0.12, filter: "bandpass", cut: 320, cutTo: 3400, q: 0.7, pan: -0.3, panTo: 0.3 });

    /* l'espace : grands accords et thème original aux cuivres */
    boom(6, 0.42, 0); noise({ at: 6, dur: 2.2, gain: 0.17, filter: "highpass", cut: 4600, decay: true, room: 0.6 });
    strings([38, 50, 57, 62, 66], 6, 1.05, 0.032, 0.06, 1500, 2600); strings([43, 50, 59, 62, 67], 7, 1.05, 0.034, 0.1, 1700, 2900); strings([38, 50, 57, 66, 69, 74], 8, 1.5, 0.036, 0.1, 2000, 1100);
    [[66, 6, 0.5], [69, 6.5, 0.25], [71, 6.75, 0.25], [74, 7, 0.75], [71, 7.75, 0.25], [73, 8, 0.25], [76, 8.25, 0.25], [78, 8.5, 0.95]].forEach(([n, at, d]) => brass(n - 12, at, d + 0.04, 0.1));
    [38, 43, 38].forEach((n, i) => { tone("triangle", midi(n), { at: 6 + i, dur: i === 2 ? 1.4 : 0.98, gain: 0.16, release: 0.2 }); kick(6 + i, 0.42); kick(6.75 + i, 0.2); });
    [90, 93, 98, 102].forEach((n, i) => tone("sine", midi(n), { at: 8 + i * 0.125, dur: 1.4, gain: 0.05, decay: true, room: 0.9, pan: i * 0.3 - 0.4 }));
  }

  /* ---------- Gène : pouls, spirale, puis métal et orage sur un rythme électronique ---------- */
  function gene(k) {
    const { tone, noise, kick, snare, hat, boom } = k;
    for (let i = 0; i < 4; i++) { kick(0.5 + i, 0.3 + i * 0.04); kick(0.72 + i, 0.17 + i * 0.03); }
    [40, 47].forEach((n) => [-8, 8].forEach((d) => tone("sawtooth", midi(n), { at: 0, dur: 4, gain: 0.045, detune: d, attack: 1.2, release: 0.1, filter: "lowpass", cut: 220, cutTo: 900, pan: d / 16 })));
    /* la spirale tourne : arpège de verre qui s'illumine quand le gène s'allume */
    const arp = [64, 71, 76, 78, 83, 78, 76, 71];
    for (let i = 0; i < 28; i++) { const at = 0.45 + i * 0.125, g = i > 8 ? Math.min(1, (i - 8) / 14) : 0; tone("triangle", midi(arp[i % 8] + (i > 16 ? 12 : 0)), { at, dur: 0.4, gain: 0.05 + g * 0.04, decay: true, room: 0.8, pan: Math.sin(i * 0.8) * 0.7 }); }
    tone("sine", midi(88), { at: 1.5, dur: 1.8, gain: 0.11, decay: true, room: 0.9, pan: 0.3 }); tone("sine", midi(95), { at: 1.52, dur: 1.4, gain: 0.06, decay: true, room: 0.9, pan: 0.3 });
    noise({ at: 2.8, dur: 1.2, gain: 0.2, attack: 1.1, release: 0.05, filter: "bandpass", cut: 350, cutTo: 5200, q: 0.8 });

    boom(4, 0.5, 0); noise({ at: 4, dur: 1.4, gain: 0.17, filter: "highpass", cut: 4000, decay: true, room: 0.5 });
    /* le métal s'aligne : une nuée de petits chocs, du centre vers les bords */
    for (let i = 0; i < 80; i++) { const at = 4.15 + Math.pow(rnd(i + 21), 1.4) * 1.5, f = 2200 + rnd(i + 22) * 5200; tone("sine", f, { at, dur: 0.05 + rnd(i + 23) * 0.12, gain: 0.03, decay: true, attack: 0.001, room: 0.5, pan: (rnd(i + 24) - 0.5) * 1.8 }); }
    /* bourdonnement du champ */
    [[55, 0.05], [82.4, 0.035]].forEach(([f, g]) => [-10, 10].forEach((d) => tone("sawtooth", f, { at: 4.1, dur: 4.45, gain: g, detune: d, to: f * 1.5, attack: 0.5, release: 0.08, filter: "bandpass", cut: 300, cutTo: 1500, q: 2.2, pan: d / 14 })));
    /* rythme : 4,0 à 8,5 s */
    const bass = [40, 40, 52, 40, 43, 40, 45, 47];
    for (let i = 0; i < 36; i++) {
      const at = 4 + i * 0.125, s = i % 8, root = i >= 16 && i < 24 ? 36 - 40 : i >= 24 && i < 32 ? 38 - 40 : 0;
      tone("sawtooth", midi(bass[s] + root), { at, dur: 0.115, gain: 0.105, drive: true, filter: "lowpass", cut: 500 + (i / 36) * 1700, cutTo: 260, q: 4, decay: true });
      if (s === 0 || s === 3 || s === 6) kick(at, s ? 0.34 : 0.46); if (s === 4) snare(at, 0.32); if (s === 7 && i > 16) snare(at, 0.12); hat(at, i % 2 ? 0.05 : 0.085);
    }
    /* accords et motif original */
    [[4, 1.96, [52, 59, 64, 67]], [6, 0.98, [48, 55, 64, 67]], [7, 0.98, [50, 57, 62, 66]], [8, 0.5, [52, 59, 64, 71]]].forEach(([at, dur, ch]) => ch.forEach((n, i) => [-10, 10].forEach((d) => tone("sawtooth", midi(n), { at, dur, gain: 0.03, detune: d, attack: 0.05, release: 0.12, filter: "lowpass", cut: 1300, cutTo: 2600, room: 0.5, pan: (i - 1.5) * 0.35 }))));
    [[71, 4.5, 0.5], [76, 5, 0.75], [74, 5.75, 0.25], [72, 6, 0.5], [71, 6.5, 0.5], [69, 7, 0.5], [74, 7.5, 0.5], [76, 8, 0.55]].forEach(([n, at, d]) => [-6, 6].forEach((x) => tone("sawtooth", midi(n), { at, dur: d, gain: 0.06, detune: x, attack: 0.02, release: 0.1, filter: "lowpass", cut: 1800, cutTo: 3200, room: 0.6, pan: x / 20 })));
    /* tonnerre, calé sur les éclairs */
    [[5, -0.5], [7, 0.6]].forEach(([at, pan]) => { noise({ at, dur: 0.12, gain: 0.26, filter: "highpass", cut: 1700, decay: true, pan, room: 0.6 }); noise({ at: at + 0.05, dur: 1.5, gain: 0.3, filter: "lowpass", cut: 700, cutTo: 70, decay: true, pan, room: 0.7 }); });
    /* le champ se coupe : tout retombe */
    tone("sawtooth", 330, { at: 8.5, dur: 0.5, gain: 0.09, to: 40, filter: "lowpass", cut: 1800, cutTo: 200, release: 0.1 });
    for (let i = 0; i < 70; i++) { const at = 8.68 + Math.pow(rnd(i + 61), 0.8) * 0.75, f = 700 + rnd(i + 62) * 3600, g = 0.06 * (1 - (at - 8.68) * 0.9); [1, 2.76].forEach((m, j) => tone("sine", f * m, { at, dur: 0.07 + rnd(i + 63) * 0.2, gain: g / (1 + j), decay: true, attack: 0.001, room: 0.4, pan: (rnd(i + 64) - 0.5) * 1.6 })); }
    boom(8.8, 0.32, 0);
  }

  /* ---------- Déluge : pluie, métro, panne, puis la fusée et les cordes graves. Temps de 0,625 s ---------- */
  function deluge(k) {
    const { tone, noise, kick, boom } = k, B = 0.625;
    const cello = (n, at, dur, gain, a, cut) => [-9, 0, 9].forEach((d) => tone("sawtooth", midi(n), { at, dur, gain, detune: d, attack: a, release: 0.25, filter: "lowpass", cut: cut * 0.55, cutTo: cut, cutTime: dur * 0.6, room: 0.6, pan: d / 26 }));
    const piano = (n, at, gain, pan) => [[1, 1], [2, 0.4], [3, 0.2], [4.02, 0.1]].forEach(([m, g]) => tone("sine", midi(n) * m, { at, dur: 1.9 / m, gain: gain * g, decay: true, attack: 0.003, room: 0.7, pan }));
    /* pluie : souffle continu et gouttes proches */
    noise({ at: 0, dur: 4.5, gain: 0.085, attack: 0.7, release: 0.35, filter: "highpass", cut: 2600, pan: -0.3 }); noise({ at: 0.05, dur: 4.4, gain: 0.07, attack: 0.7, release: 0.35, filter: "bandpass", cut: 1100, q: 0.5, pan: 0.35 });
    for (let i = 0; i < 40; i++) tone("sine", 900 + rnd(i + 81) * 1500, { at: 0.3 + rnd(i + 82) * 4, dur: 0.05, gain: 0.02, to: 500, decay: true, pan: rnd(i + 83) * 1.8 - 0.9 });
    /* motif original au piano, en do mineur */
    [[48, 0], [55, 1], [63, 2], [62, 3], [48, 4], [56, 5], [60, 6]].forEach(([n, b], i) => piano(n, 0.02 + b * B, 0.17, i % 2 ? 0.2 : -0.2));
    cello(36, 0, 4.3, 0.035, 1.5, 420);
    /* la rame passe de droite à gauche */
    noise({ at: 0.95, dur: 2.9, gain: 0.26, attack: 1.1, release: 1.2, filter: "lowpass", cut: 420, cutTo: 190, pan: 0.9, panTo: -0.9 });
    for (let i = 0; i < 9; i++) for (const o of [0, 0.09]) noise({ at: 1.2 + i * 0.26 + o, dur: 0.05, gain: 0.1 * Math.sin(((i + 1) / 10) * Math.PI), filter: "bandpass", cut: 1700, q: 1.5, decay: true, pan: 0.8 - i * 0.19, room: 0.4 });
    /* la panne : un claquement sourd par quartier */
    window.FinitoAnim.OUT.forEach((at, i) => { kick(at, 0.34 + i * 0.05); noise({ at, dur: 0.12, gain: 0.2, filter: "bandpass", cut: 900 - i * 120, q: 0.8, decay: true, pan: i * 0.45 - 0.7, room: 0.8 }); });
    tone("sawtooth", 98, { at: 4.375, dur: 0.5, gain: 0.07, to: 28, filter: "lowpass", cut: 600, cutTo: 80 });
    tone("sine", 1250, { at: 4.72, dur: 0.12, gain: 0.09, to: 760, decay: true, room: 1, pan: 0.4 });

    /* allumage, chute dans l'eau, crépitement */
    noise({ at: 5, dur: 0.5, gain: 0.34, filter: "highpass", cut: 1500, cutTo: 3800, decay: true, room: 0.5, pan: 0.2 }); noise({ at: 5, dur: 3.85, gain: 0.05, attack: 0.05, release: 0.15, filter: "bandpass", cut: 4200, cutTo: 3300, q: 0.8, pan: 0.15 });
    for (let i = 0; i < 50; i++) noise({ at: 5.1 + rnd(i + 91) * 3.6, dur: 0.014, gain: 0.06 + rnd(i + 92) * 0.07, filter: "highpass", cut: 3000, decay: true, pan: rnd(i + 93) - 0.4 });
    noise({ at: 5.45, dur: 0.6, gain: 0.2, filter: "bandpass", cut: 900, cutTo: 260, q: 0.7, decay: true, room: 0.9 });
    /* marche lente : timbales et cordes, qui s'ouvrent sur l'accord de 7,5 s */
    [[8, 0.5], [9.5, 0.26], [10, 0.5], [11.5, 0.3], [12, 0.62], [13, 0.4], [13.5, 0.32]].forEach(([b, g]) => { tone("sine", 98, { at: b * B, dur: 0.75, gain: g, to: 46, slide: 0.18, decay: true, room: 0.4 }); noise({ at: b * B, dur: 0.05, gain: g * 0.22, filter: "lowpass", cut: 1500, decay: true }); });
    [[36, 48, 55], [32, 44, 56], [36, 48, 55, 60, 63, 67]].forEach((ch, i) => ch.forEach((n) => cello(n, (8 + i * 2) * B, i === 2 ? 1.45 : 1.32, [0.03, 0.036, 0.034][i], i === 2 ? 0.06 : 0.16, [900, 1500, 2700][i])));
    [[60, 8, 1.5], [63, 9.5, 0.5], [68, 10, 1], [67, 11, 1], [72, 12, 1], [70, 13, 0.5], [67, 13.5, 0.6]].forEach(([n, b, d]) => cello(n, b * B, d * B + 0.06, 0.05, 0.05, 2600));
    boom(12 * B, 0.36, 0); noise({ at: 6.5, dur: 1.02, gain: 0.13, attack: 0.95, release: 0.04, filter: "highpass", cut: 3800, room: 0.4 });
    /* elle coule : tout s'étouffe */
    noise({ at: 8.75, dur: 0.75, gain: 0.26, filter: "bandpass", cut: 2400, cutTo: 200, q: 0.6, decay: true, room: 0.8 });
    for (let i = 0; i < 12; i++) tone("sine", 210 + rnd(i + 95) * 240, { at: 8.9 + i * 0.05, dur: 0.09, gain: 0.05, to: 520 + rnd(i + 96) * 200, decay: true, room: 0.5, pan: rnd(i + 97) - 0.3 });
    piano(36, 9.0, 0.16, 0);
  }

  /* ---------- Duel : le verre à gauche, le feu à droite, puis l'orchestre au complet. Sol mineur, 120 à la noire ---------- */
  function duel(k) {
    const { tone, stack, noise, kick, snare, boom } = k;
    const glass = (n, at, g, pan) => stack("sine", midi(n), [[1, 0, 1], [2.76, 0, 0.33], [5.4, 0, 0.12]], { at, dur: 0.8, gain: g, decay: true, attack: 0.002, room: 0.7, pan });
    const brass = (n, at, dur, gain, pan) => stack("sawtooth", midi(n), [[1, -8, 1], [1, 8, 1]], { at, dur, gain, attack: 0.03, release: 0.12, filter: "lowpass", cut: 500, cutTo: 2600, cutTime: Math.min(dur, 0.2), room: 0.45, pan });
    const strings = (ch, at, dur, gain, cut) => ch.forEach((n, i) => stack("sawtooth", midi(n), [[1, -11, 1], [1, 11, 1]], { at, dur, gain, attack: 0.05, release: 0.15, filter: "lowpass", cut: cut * 0.6, cutTo: cut, room: 0.5, pan: (i / ch.length - 0.4) * 1.1 }));

    noise({ at: 0, dur: 5, gain: 0.06, attack: 1, release: 0.2, filter: "bandpass", cut: 500, cutTo: 1100, q: 1.4, pan: -0.4 });
    [31, 38].forEach((n) => [-7, 7].forEach((d) => tone("sawtooth", midi(n), { at: 0, dur: 5, gain: 0.05, detune: d, attack: 1.6, release: 0.08, filter: "lowpass", cut: 150, cutTo: 900, pan: d / 20 })));
    /* la glace appelle, le feu répond ; ils se rapprochent du centre */
    const near = (at) => 0.85 * (1 - at / 5);
    [[79, 0.75], [82, 0.875], [86, 1], [79, 1.75], [84, 1.875], [87, 2], [81, 2.75], [84, 2.875], [90, 3], [82, 3.5], [86, 3.625], [91, 3.75], [84, 4.25], [87, 4.375], [90, 4.5], [94, 4.75]].forEach(([n, at]) => glass(n, at, 0.11, -near(at)));
    [[43, 1.25, 0.2], [46, 1.5, 0.22], [43, 2.25, 0.2], [48, 2.5, 0.22], [45, 3.125, 0.14], [50, 3.25, 0.22], [46, 4, 0.12], [51, 4.125, 0.12], [54, 4.625, 0.12]].forEach(([n, at, d]) => brass(n, at, d, 0.1, near(at)));
    noise({ at: 0.7, dur: 4.3, gain: 0.17, attack: 3.4, release: 0.06, filter: "lowpass", cut: 260, cutTo: 1500, pan: 0.85, panTo: 0.05 });
    noise({ at: 0.7, dur: 4.3, gain: 0.05, attack: 3.4, release: 0.06, filter: "highpass", cut: 6500, cutTo: 3600, pan: -0.85, panTo: -0.05 });
    for (let i = 0; i < 46; i++) { const at = 0.8 + rnd(i + 111) * 4.1, hot = i % 2; if (hot) noise({ at, dur: 0.02, gain: 0.05 + at * 0.016, filter: "bandpass", cut: 1300 + rnd(i + 112) * 1900, q: 1.5, decay: true, pan: near(at) }); else tone("sine", 3200 + rnd(i + 113) * 3600, { at, dur: 0.06, gain: 0.02 + at * 0.005, decay: true, attack: 0.001, pan: -near(at) }); }
    for (let i = 0; i < 14; i++) { const at = 3.25 + i * 0.125; tone("sine", 92, { at, dur: 0.2, gain: 0.08 + i * 0.022, to: 60, decay: true, room: 0.3 }); }

    /* le choc */
    boom(5, 0.55, 0); noise({ at: 5, dur: 1.6, gain: 0.2, filter: "highpass", cut: 3600, decay: true, room: 0.6 }); for (let i = 0; i < 16; i++) tone("sine", 2000 + rnd(i + 121) * 4600, { at: 5 + rnd(i + 122) * 0.22, dur: 0.25 + rnd(i + 123) * 0.4, gain: 0.035, decay: true, attack: 0.001, room: 0.7, pan: rnd(i + 124) * 1.6 - 0.8 });
    /* galop : 3 + 3 + 2 */
    for (let i = 0; i < 28; i++) {
      const at = 5 + i * 0.125, s = i % 8, bar = Math.floor(i / 8), root = [31, 27, 34, 38][bar], acc = s === 0 || s === 3 || s === 6;
      tone("sawtooth", midi(root + (acc ? 0 : 12)), { at, dur: 0.12, gain: acc ? 0.13 : 0.07, drive: true, filter: "lowpass", cut: acc ? 1300 : 800, cutTo: 300, decay: true });
      if (acc) kick(at, s ? 0.34 : 0.48); if (s === 4) snare(at, 0.28); if (bar === 3 && s % 2) snare(at, 0.16);
      const run = [[67, 70, 74, 70], [63, 67, 70, 67], [70, 74, 77, 74], [69, 74, 78, 81]][bar]; tone("sawtooth", midi(run[i % 4]), { at, dur: 0.12, gain: 0.05, filter: "lowpass", cut: 3000, cutTo: 900, decay: true, room: 0.35, pan: i % 2 ? 0.5 : -0.5 });
    }
    strings([43, 55, 58, 62], 5, 1.02, 0.03, 2200); strings([39, 55, 58, 63], 6, 1.02, 0.032, 2500); strings([46, 53, 58, 65], 7, 1.02, 0.034, 2800); strings([50, 57, 62, 66], 8, 0.5, 0.036, 3000);
    /* thème original : le verre et les cuivres à l'unisson */
    [[74, 5, 0.375], [79, 5.375, 0.375], [77, 5.75, 0.25], [75, 6, 0.75], [70, 6.75, 0.25], [77, 7, 0.375], [82, 7.375, 0.375], [81, 7.75, 0.25], [78, 8, 0.25], [81, 8.25, 0.25]].forEach(([n, at, d]) => { brass(n - 12, at, d + 0.03, 0.095, 0.15); glass(n + 12, at, 0.07, -0.25); });
    /* tout se disperse : accord final, givre et braises qui retombent */
    boom(8.5, 0.4, 0); strings([43, 50, 58, 62, 67], 8.5, 1.05, 0.032, 1500); noise({ at: 8.5, dur: 1.2, gain: 0.15, filter: "highpass", cut: 4200, decay: true, room: 0.6 });
    for (let i = 0; i < 34; i++) { const at = 8.55 + rnd(i + 131) * 1.1; glass([79, 82, 86, 91, 94][i % 5], at, 0.03 * (1.3 - (at - 8.5)), rnd(i + 132) * 1.6 - 0.8); }
  }

  const TRACKS = { forge, ecrans, aube, gene, deluge, duel };

  async function compose(name) {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ac = new Off(2, RATE * (LOOP + TAIL), RATE);
    TRACKS[name](studio(ac));
    const raw = await ac.startRendering();
    /* la fin de la résonance est reportée au début : la boucle n'a pas de couture */
    const chans = [0, 1].map((ch) => {
      const src = raw.getChannelData(ch), d = src.slice(0, RATE * LOOP);
      for (let i = 0; i < RATE * TAIL; i++) d[i] += src[RATE * LOOP + i];
      return d;
    });
    let top = 0; for (const d of chans) for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i]));
    for (const d of chans) for (let i = 0; i < d.length; i++) d[i] *= 0.89 / (top || 1);
    return chans;
  }

  /* ---------- Lecture ---------- */
  let ctx = null, vol = null, ready = false, want = "", key = "", playing = "", src = null, env = null;
  const cache = {};

  function halt() {
    playing = "";
    if (!src) return;
    const t = ctx.currentTime;
    env.gain.cancelScheduledValues(t); env.gain.setValueAtTime(env.gain.value, t); env.gain.linearRampToValueAtTime(0, t + 0.18);
    src.stop(t + 0.2); src = null;
  }
  const prepare = (n) => cache[n] || (cache[n] = compose(n).catch((e) => { delete cache[n]; throw e; }));
  async function sync() {
    if (!ready || !want || document.hidden) { if (ctx) halt(); return; }
    const id = want + "|" + key;
    if (playing === id) return;
    halt(); playing = id;
    try {
      const chans = await prepare(want);
      if (playing !== id) return;
      const buf = ctx.createBuffer(2, RATE * LOOP, RATE);
      chans.forEach((d, ch) => buf.copyToChannel(d, ch));
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      env = ctx.createGain(); env.gain.setValueAtTime(0, ctx.currentTime); env.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.12);
      src.connect(env); env.connect(vol); src.start(0, window.FinitoAnim.time());
    } catch { playing = ""; }
  }
  document.addEventListener("visibilitychange", sync);

  window.FinitoSound = {
    has: (n) => Object.prototype.hasOwnProperty.call(TRACKS, n || ""),
    ready: () => ready,
    playing: () => !!src,
    /* Les navigateurs n'autorisent le son qu'après un premier clic. */
    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!ctx) { ctx = new AC(); vol = ctx.createGain(); vol.gain.value = 0.6; vol.connect(ctx.destination); }
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      ready = true; sync();
    },
    set(name, k) {
      want = name || ""; key = k || ""; sync();
      /* la musique se prépare en avance, pour partir dès le premier clic */
      if (want && !cache[want]) setTimeout(() => { if (want === name && !cache[name]) prepare(name).catch(() => {}); }, 500);
    },
    compose
  };
})();
