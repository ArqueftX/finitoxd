/* Données : lecture et écriture dans le dépôt GitHub.
   Chaque modification est une petite fonction rejouée sur la version la plus récente du fichier :
   si vous modifiez tous les deux en même temps, personne n'écrase l'autre. */
(function () {
  "use strict";
  const cfg = window.FINITO_CONFIG || {};
  const BRANCH = cfg.branche || "donnees";
  const FILE = cfg.fichier || "bibliotheque.json";
  const API = "https://api.github.com";
  const VAULT = "acces.json";
  const K = { session: "finitoxd.session", tmdb: "finitoxd.tmdb", anim: "finitoxd.animation", sound: "finitoxd.son" };

  /* Le navigateur peut refuser le stockage : on ne plante jamais pour ça. */
  const mem = {};
  const box = {
    get(k) {
      try { return localStorage.getItem(k) || sessionStorage.getItem(k) || mem[k] || ""; } catch { return mem[k] || ""; }
    },
    set(k, v, keep) {
      mem[k] = v;
      try { (keep ? localStorage : sessionStorage).setItem(k, v); } catch { /* mémoire seule */ }
    },
    del(k) {
      delete mem[k];
      try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* rien */ }
    }
  };

  function detectRepo() {
    if (cfg.depot) return cfg.depot;
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    if (!m) return "";
    const first = location.pathname.split("/").filter(Boolean)[0];
    return m[1] + "/" + (first && !/\.html?$/.test(first) ? first : m[1] + ".github.io");
  }

  const repo = detectRepo();
  const S = {
    repo,
    demo: !repo,
    db: empty(),
    me: "",
    pending: 0,
    onchange() {},
    ontoast() {}
  };
  let token = "";
  let chain = Promise.resolve();

  function empty() {
    return { version: 1, order: [], members: {}, titles: {}, log: [], parties: [] };
  }
  function normalise(d) {
    const e = empty();
    if (!d || typeof d !== "object") return e;
    for (const k of Object.keys(e)) if (d[k] == null) d[k] = e[k];
    return d;
  }

  class Oops extends Error {
    constructor(msg, status) { super(msg); this.status = status; }
  }

  async function gh(path, method, body) {
    let r;
    try {
      r = await fetch(API + path, {
        method: method || "GET",
        cache: "no-store",
        headers: Object.assign(
          { Accept: "application/vnd.github+json" },
          token ? { Authorization: "Bearer " + token } : {},
          body ? { "Content-Type": "application/json" } : {}
        ),
        body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      throw new Oops("Impossible de joindre GitHub. Vérifie ta connexion internet.", 0);
    }
    const data = await r.json().catch(() => null);
    if (!r.ok) throw new Oops(explain(r.status, data), r.status);
    return data;
  }

  function explain(status, data) {
    if (status === 401) return "GitHub refuse ce jeton : il est expiré ou mal copié. Si tu étais déjà connecté, reconnecte-toi.";
    if (status === 403 && /rate limit/i.test((data && data.message) || "")) return "GitHub demande une pause : trop de requêtes. Réessaie dans quelques minutes.";
    if (status === 403) return "Ce jeton n'a pas le droit d'écrire. Il lui faut la permission « Contents : Read and write » sur ce dépôt.";
    if (status === 404) return "Dépôt introuvable avec ce jeton. Vérifie qu'il donne accès à " + repo + ".";
    return "GitHub a répondu par une erreur " + status + ".";
  }

  const toB64 = (buf) => {
    const b = new Uint8Array(buf);
    let out = "";
    for (let i = 0; i < b.length; i += 8192) out += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return btoa(out);
  };
  const fromB64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0));
  const bytes = (s) => new TextEncoder().encode(s);
  const text = (b) => new TextDecoder().decode(b);
  const enc = (s) => toB64(bytes(s));
  const dec = (s) => text(fromB64(s));

  async function readFile(file) {
    let f;
    try {
      f = await gh(`/repos/${repo}/contents/${file}?ref=${encodeURIComponent(BRANCH)}`);
    } catch (e) {
      if (e.status === 404) return { data: null, sha: null };
      throw e;
    }
    /* Au-delà de 1 Mo, GitHub ne donne plus le contenu ici : on passe par le blob. */
    if (f.encoding !== "base64") f = Object.assign({}, await gh(`/repos/${repo}/git/blobs/${f.sha}`), { sha: f.sha });
    return { data: JSON.parse(dec(f.content)), sha: f.sha };
  }
  const readRemote = async () => normalise((await readFile(FILE)).data);

  async function ensureBranch() {
    try {
      await gh(`/repos/${repo}/git/ref/heads/${BRANCH}`);
      return;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    const info = await gh(`/repos/${repo}`);
    const head = await gh(`/repos/${repo}/git/ref/heads/${info.default_branch}`);
    try {
      await gh(`/repos/${repo}/git/refs`, "POST", { ref: "refs/heads/" + BRANCH, sha: head.object.sha });
    } catch (e) {
      if (e.status === 422) return; // l'autre vient de la créer
      if (e.status === 404) throw new Oops(explain(403), 403);
      throw e;
    }
  }

  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

  /* fn reçoit la dernière version du fichier (ou null) et renvoie la nouvelle. */
  async function writeFile(file, label, fn) {
    for (let i = 0; ; i++) {
      const cur = await readFile(file);
      const next = await fn(cur.data);
      try {
        await gh(`/repos/${repo}/contents/${file}`, "PUT", Object.assign(
          { message: label, branch: BRANCH, content: enc(JSON.stringify(next, null, 1)) },
          cur.sha ? { sha: cur.sha } : {}
        ));
        return next;
      } catch (e) {
        /* 409 et 422 : le fichier a changé entre-temps, on relit et on rejoue. */
        if ((e.status === 409 || e.status === 422) && i < 5) { await wait(400 * (i + 1)); continue; }
        if (e.status === 404) throw new Oops(explain(403), 403);
        throw e;
      }
    }
  }
  const writeRemote = (label, fn) => writeFile(FILE, label, (d) => { const db = normalise(d); fn(db); return db; });

  /* Affichage immédiat, enregistrement derrière. */
  S.save = function (label, fn, done) {
    fn(S.db);
    S.pending++;
    S.onchange();
    chain = chain.then(async () => {
      try {
        const fresh = S.demo ? S.db : await writeRemote(label, fn);
        S.pending--;
        if (!S.pending) S.db = fresh;
        S.ontoast(done || "Enregistré");
      } catch (e) {
        S.pending--;
        S.ontoast("Pas enregistré. " + e.message, true);
        if (!S.pending) await S.refresh().catch(() => {});
      }
      S.onchange();
    });
    return chain;
  };

  S.refresh = async function () {
    if (S.demo || S.pending) return;
    let db;
    if (token) db = await readRemote();
    else {
      const r = await fetch(`https://raw.githubusercontent.com/${repo}/${BRANCH}/${FILE}`, { cache: "no-cache" });
      if (r.status === 404) db = empty();
      else if (!r.ok) throw new Oops("Le catalogue ne se charge pas (erreur " + r.status + ").", r.status);
      else db = normalise(await r.json());
    }
    if (S.pending) return; // une modification est partie pendant la lecture
    S.db = db;
    S.onchange();
  };

  /* ---------- Coffre des accès ----------
     Le jeton GitHub du site est rangé chiffré dans le dépôt (acces.json), une fois par personne.
     Chaque personne a une paire de clés RSA. Sa clé privée est chiffrée avec son mot de passe
     (PBKDF2 puis AES-GCM). Aucun mot de passe n'est enregistré, ni ici ni dans le dépôt.
     On peut donc renouveler le jeton pour les deux sans connaître le mot de passe de l'autre. */
  const ROUNDS = 1000000;
  const RSA = { name: "RSA-OAEP", hash: "SHA-256" };
  const C = () => crypto.subtle;
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

  async function passKey(pw, salt, rounds) {
    const base = await C().importKey("raw", bytes(pw.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
    return C().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function seal(pub, value) {
    const k = await C().importKey("spki", fromB64(pub), RSA, false, ["encrypt"]);
    return toB64(await C().encrypt(RSA, k, bytes(value)));
  }
  async function newAccess(pw, value) {
    const pair = await C().generateKey(Object.assign({ modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, RSA), true, ["encrypt", "decrypt"]);
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await passKey(pw, salt, ROUNDS);
    const priv = await C().encrypt({ name: "AES-GCM", iv }, key, await C().exportKey("pkcs8", pair.privateKey));
    const pub = toB64(await C().exportKey("spki", pair.publicKey));
    return { rounds: ROUNDS, salt: toB64(salt), iv: toB64(iv), pub, priv: toB64(priv), token: await seal(pub, value) };
  }
  async function unlock(vault, pseudo, pw) {
    const id = Object.keys(vault.members).find((k) => same(k, pseudo) || same((S.db.members[k] || {}).name || k, pseudo));
    const m = vault.members[id];
    try {
      if (!m) throw 0;
      const der = await C().decrypt({ name: "AES-GCM", iv: fromB64(m.iv) }, await passKey(pw, fromB64(m.salt), m.rounds), fromB64(m.priv));
      const priv = await C().importKey("pkcs8", der, RSA, false, ["decrypt"]);
      return { id, token: text(await C().decrypt(RSA, priv, fromB64(m.token))) };
    } catch { throw new Oops("Pseudo ou mot de passe incorrect.", 0); }
  }

  /* Le coffre est lisible par tous : un mot de passe court peut être deviné hors ligne. */
  S.weak = function (pw) {
    if (pw.length < 12) return "Choisis un mot de passe d'au moins 12 caractères.";
    if (new Set(pw).size < 6 || /^\p{L}+\d+$/u.test(pw) || /^\d+$/.test(pw)) return "Mot de passe trop facile à deviner. Évite « un mot suivi de chiffres » : mets plusieurs mots, ou utilise « En générer un ».";
    return "";
  };
  S.newPassword = function () {
    const abc = "abcdefghjkmnpqrstuvwxyz23456789"; // sans lettres ambiguës
    const out = [];
    while (out.length < 16) { const n = crypto.getRandomValues(new Uint8Array(1))[0]; if (n < 248) out.push(abc[n % 31]); }
    return out.join("").replace(/(.{4})(?=.)/g, "$1-");
  };

  function remember(id, keep) {
    box.del(K.session);
    box.set(K.session, JSON.stringify({ id, token }), keep);
  }
  async function enter(id) {
    const db = await readRemote();
    if (!db.members[id]) throw new Oops("Ce compte n'existe plus sur le site.", 403);
    S.db = db;
    S.me = id;
    S.onchange();
  }

  /* null tant que le site n'a pas été installé */
  S.vault = async function () {
    try { return (await readFile(VAULT)).data; }
    catch (e) {
      if (e.status !== 403 && e.status !== 429) throw e;
      const r = await fetch(`https://raw.githubusercontent.com/${repo}/${BRANCH}/${VAULT}`, { cache: "no-cache" });
      if (r.status === 404) return null;
      if (!r.ok) throw e;
      return r.json();
    }
  };

  S.setup = async function (value, people, keep) {
    const before = token;
    token = value.trim();
    try {
      await gh(`/repos/${repo}`);
      await ensureBranch();
      const db = await readRemote();
      const extra = people.filter((p) => !db.members[p.id]);
      if (db.order.length + extra.length > 2) throw new Oops(`Le site a déjà des comptes. Reprends exactement ces pseudos : ${db.order.join(" et ")}.`, 0);
      const members = {};
      for (const p of people) members[p.id] = await newAccess(p.pw, token);
      await writeFile(VAULT, "Installation des accès", (cur) => {
        if (cur) throw new Oops("Le site est déjà installé. Ferme cette fenêtre et connecte-toi.", 0);
        return { version: 1, members };
      });
      await writeRemote("Création des deux comptes", (d) => {
        for (const p of people) {
          if (d.members[p.id]) continue;
          d.order.push(p.id);
          d.members[p.id] = { name: p.id, avatar: "", favorites: [] };
        }
      });
      await enter(people[0].id);
      remember(people[0].id, keep);
    } catch (e) { token = before; throw e; }
  };

  S.login = async function (pseudo, pw, keep) {
    const vault = await S.vault();
    const u = await unlock(vault, pseudo, pw);
    token = u.token;
    try {
      await enter(u.id);
      remember(u.id, keep);
    } catch (e) {
      token = "";
      if (e.status === 401) e.renew = true;
      throw e;
    }
  };

  /* Le jeton a expiré : le nouveau est rechiffré pour les deux comptes. */
  S.renew = async function (value, pseudo, pw, keep) {
    const u = await unlock(await S.vault(), pseudo, pw);
    token = value.trim();
    try {
      await writeFile(VAULT, "Renouvellement du jeton", async (v) => {
        for (const m of Object.values(v.members)) m.token = await seal(m.pub, token);
        return v;
      });
      await enter(u.id);
      remember(u.id, keep);
    } catch (e) { token = ""; throw e; }
  };

  S.setPassword = async function (id, pw) {
    const access = await newAccess(pw, token);
    await writeFile(VAULT, "Nouveau mot de passe", (v) => { v.members[id] = access; return v; });
  };
  S.checkPassword = async (pw) => { await unlock(await S.vault(), S.me, pw); };

  S.logout = function () {
    token = "";
    S.me = "";
    box.del(K.session);
    S.onchange();
  };

  S.start = async function () {
    if (S.demo) {
      S.db = normalise(window.FINITO_DEMO ? window.FINITO_DEMO() : null);
      S.me = S.db.order[0] || "";
      S.onchange();
      return;
    }
    let saved = null;
    try { saved = JSON.parse(box.get(K.session)); } catch { /* pas de session */ }
    if (saved && saved.token) {
      token = saved.token;
      try { await enter(saved.id); return; }
      catch (e) {
        token = "";
        if (e.status === 401 || e.status === 403) box.del(K.session);
        S.ontoast(e.status === 401 ? "Ta session a expiré. Reconnecte-toi." : e.message, true);
      }
    }
    await S.refresh();
  };

  /* Animation de fond : chacun choisit, sur son appareil. */
  S.animOn = () => {
    const v = box.get(K.anim);
    return v ? v === "oui" : !matchMedia("(prefers-reduced-motion: reduce)").matches;
  };
  S.soundOn = () => box.get(K.sound) !== "non";
  S.setSound = (on) => box.set(K.sound, on ? "oui" : "non", true);
  S.setAnim = (on) => box.set(K.anim, on ? "oui" : "non", true);

  /* TMDB : la clé reste dans ce navigateur, elle n'est jamais envoyée dans le dépôt. */
  S.tmdbKey = () => box.get(K.tmdb);
  S.setTmdbKey = (v) => (v ? box.set(K.tmdb, v.trim(), true) : box.del(K.tmdb));

  async function tmdb(path, params) {
    const key = S.tmdbKey();
    const q = new URLSearchParams(Object.assign({ language: "fr-FR" }, params));
    const bearer = key.length > 60;
    if (!bearer) q.set("api_key", key);
    let r;
    try {
      r = await fetch("https://api.themoviedb.org/3" + path + "?" + q, bearer ? { headers: { Authorization: "Bearer " + key } } : {});
    } catch { throw new Oops("Impossible de joindre TMDB. Vérifie ta connexion internet.", 0); }
    if (r.status === 401) throw new Oops("TMDB refuse cette clé. Vérifie-la dans tes réglages.", 401);
    if (!r.ok) throw new Oops("TMDB a répondu par une erreur " + r.status + ".", r.status);
    return r.json();
  }
  const img = (p, size) => (p ? `https://image.tmdb.org/t/p/${size}${p}` : "");
  const year = (d) => (d ? Number(d.slice(0, 4)) : null);

  S.tmdbSearch = async function (query) {
    const d = await tmdb("/search/multi", { query, include_adult: "false" });
    return (d.results || []).filter((r) => r.media_type === "movie" || r.media_type === "tv").slice(0, 12).map((r) => ({
      kind: r.media_type, id: r.id, title: r.title || r.name, original: r.original_title || r.original_name,
      year: year(r.release_date || r.first_air_date), poster: img(r.poster_path, "w154")
    }));
  };

  S.tmdbDetails = async function (kind, id) {
    const d = await tmdb(`/${kind}/${id}`, { append_to_response: kind === "movie" ? "credits,release_dates" : "credits" });
    const genres = (d.genres || []).map((g) => g.name);
    const ids = (d.genres || []).map((g) => g.id);
    const crew = ((d.credits && d.credits.crew) || []).filter((c) => c.job === "Director").map((c) => c.name);
    const people = (d.credits && d.credits.crew) || [];
    const job = (...jobs) => [...new Set(people.filter((c) => jobs.includes(c.job)).map((c) => c.name))].slice(0, 5).join(", ");
    const country = (code) => { try { return new Intl.DisplayNames(["fr"], { type: "region" }).of(code); } catch { return code; } };
    const fr = ((d.release_dates && d.release_dates.results) || []).find((x) => x.iso_3166_1 === "FR");
    const frDate = fr && fr.release_dates.filter((x) => x.type === 3).map((x) => x.release_date.slice(0, 10)).sort()[0];
    const runtime = kind === "movie" ? d.runtime || null : (d.episode_run_time && d.episode_run_time[0]) || null;
    let type = kind === "tv" ? "serie" : "film";
    if (ids.includes(16) && d.original_language === "ja") type = "anime";
    else if (ids.includes(99)) type = "doc";
    if (kind === "movie" && runtime && runtime < 60) type = "court"; // moins d'une heure
    const title = d.title || d.name;
    const original = d.original_title || d.original_name;
    const ended = kind === "tv" && (d.status === "Ended" || d.status === "Canceled");
    return {
      type, title, original: original && original !== title ? original : "",
      year: year(d.release_date || d.first_air_date), endYear: ended ? year(d.last_air_date) : null,
      by: (kind === "tv" ? (d.created_by || []).map((c) => c.name) : crew).slice(0, 3).join(", "),
      runtime, genres, overview: d.overview || "",
      poster: img(d.poster_path, "w342"), backdrop: img(d.backdrop_path, "w1280"),
      tmdb: { kind, id: Number(id) },
      release: frDate || "", writers: job("Screenplay", "Writer", "Story"), music: job("Original Music Composer"),
      photo: job("Director of Photography"), editing: job("Editor"),
      studio: (d.production_companies || []).slice(0, 3).map((x) => x.name).join(", "),
      country: (d.production_countries || []).map((x) => country(x.iso_3166_1)).join(", "),
      budget: d.budget || null, revenue: d.revenue || null,
      cast: ((d.credits && d.credits.cast) || []).slice(0, 10).map((x) => ({ name: x.name, role: x.character || "" })),
      seasons: (d.seasons || []).filter((s) => s.season_number > 0).map((s) => ({
        n: s.season_number, episodes: s.episode_count || null, year: year(s.air_date)
      }))
    };
  };

  window.Store = S;
})();
