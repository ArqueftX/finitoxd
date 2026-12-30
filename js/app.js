(function () {
  "use strict";
  const S = window.Store;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* ---------- Gabarits : tout texte est échappé, sauf ce qui sort déjà de h`` ---------- */
  class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
  const escMap = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => escMap[c]);
  const put = (v) => (v == null || v === false || v === true ? "" : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join("") : esc(v));
  const h = (st, ...vals) => new Raw(st.reduce((a, s, i) => a + s + (i < vals.length ? put(vals[i]) : ""), ""));
  const safeUrl = (u) => (/^https:\/\//i.test(u || "") ? u : "");

  /* ---------- Vocabulaire ---------- */
  const TYPES = {
    film: ["Film", "Films"], serie: ["Série", "Séries"], court: ["Court-métrage", "Courts-métrages"],
    doc: ["Documentaire", "Documentaires"], anime: ["Animé", "Animés"], autre: ["Autre", "Autres"]
  };
  const typeName = (t) => (TYPES[t.type] || TYPES.autre)[0];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const nowISO = () => new Date().toISOString();
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const parseDay = (s) => new Date(s.length > 10 ? s : s + "T12:00");
  const fmt = (s, o) => new Intl.DateTimeFormat("fr-FR", o).format(parseDay(s));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const num = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
  const fold = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const hour = (at) => { const [a, b] = at.slice(11, 16).split(":"); return Number(a) + " h" + (b === "00" ? "" : " " + b); };
  const clock = (n) => (n >= 60 ? Math.floor(n / 60) + " h" + (n % 60 ? " " + String(n % 60).padStart(2, "0") : "") : n + " min");
  function away(at) {
    const a = parseDay(at.slice(0, 10)), b = parseDay(today());
    const d = Math.round((a - b) / 864e5);
    if (d === 0) return "Ce soir";
    if (d === 1) return "Demain";
    if (d === -1) return "Hier";
    return d > 0 ? "Dans " + d + " jours" : "Il y a " + -d + " jours";
  }
  const partyPast = (p) => p.at && new Date(p.at).getTime() + 3 * 36e5 < Date.now();

  /* ---------- Lecture des données ---------- */
  const title = (id) => S.db.titles[id];
  const all = () => Object.values(S.db.titles);
  const mark = (t, l) => (t.marks && t.marks[l]) || {};
  const idx = (l) => Math.max(0, S.db.order.indexOf(l));
  const name = (l) => (S.db.members[l] && S.db.members[l].name) || l;
  const other = () => S.db.order.find((l) => l !== S.me);
  const logs = (id) => S.db.log.filter((e) => e.titleId === id).sort(byDate);
  const byDate = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
  const seenBy = (t, l) => !!(mark(t, l).seen || mark(t, l).rating || S.db.log.some((e) => e.titleId === t.id && e.season == null && e.who.includes(l)));
  const together = (t) => S.db.log.some((e) => e.titleId === t.id && e.who.length > 1);
  /* Visionnages d'une personne pour un titre (ou une saison), du plus ancien au plus récent. */
  const views = (d, id, l, season) => d.log.filter((e) => e.titleId === id && (e.season || null) === (season || null) && e.who.includes(l)).sort((a, b) => byDate(b, a));
  const has = (e, l) => !!(e.ratings && e.ratings[l] != null);
  const general = (t, l, season) => (season ? ((mark(t, l).seasons || {})[season] || {}).rating : mark(t, l).rating) || null;
  /* Note donnée lors de ce visionnage. S'il est le seul, c'est la note du titre. */
  const viewRating = (e, l) => (has(e, l) ? e.ratings[l] : views(S.db, e.titleId, l, e.season).some((x) => has(x, l)) ? null : general(title(e.titleId), l, e.season));
  const nth = (e, l) => views(S.db, e.titleId, l, e.season).findIndex((x) => x.id === e.id) + 1;
  /* Déjà vu avant ce visionnage, à une date inconnue. */
  const known = (e, l) => !!(e.before && e.before.includes(l));
  const rewatched = (t, l) => { const v = views(S.db, t.id, l); return v.length > 1 || v.some((e) => known(e, l)); };
  function again(e) {
    const r = e.who.filter((l) => nth(e, l) > 1 || known(e, l));
    if (!r.length) return "";
    const n = nth(e, r[0]), all = r.length === e.who.length && r.every((l) => nth(e, l) === n);
    return h`<span class="again">${all ? (n > 2 ? `Revu, ${n}e fois` : "Revu") : r.length === e.who.length ? "Revu" : "Revu par " + r.map(name).join(" et ")}</span>`;
  }
  const ratings = (t) => S.db.order.map((l) => mark(t, l).rating).filter(Boolean);
  const avg = (t) => { const r = ratings(t); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0; };
  const gap = (t) => { const r = ratings(t); return r.length === 2 ? Math.abs(r[0] - r[1]) : -1; };
  const recent = () => all().sort((a, b) => b.addedAt.localeCompare(a.addedAt));

  /* ---------- Petits éléments ---------- */
  const I = {
    plus: '<path d="M12 5v14M5 12h14"/>', heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>', seat: '<path d="M6 11V6.5A2.5 2.5 0 0 1 8.500 4h7A2.500 2.500 0 0 1 18 6.500V11M4 11v6h16v-6M6 17v3M18 17v3M8 13h8"/>',
    pen: '<path d="m4 20 1-4.500L16.500 4 20 7.500 8.500 19 4 20Z"/>', bin: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>', sound: '<path d="M4 9.5v5h3.5L12 18.500v-13L7.500 9.500H4Z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.700 7.700 0 0 1 0 11"/>', mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM16 9.500l5 5M21 9.500l-5 5"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>', pin: '<path d="m12 3 2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8L12 3Z"/>'
  };
  const icon = (k) => new Raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`);

  /* Les deux cercles : gauche et droite = chacun de vous, centre = vu ensemble. */
  function duo(who, both) {
    const [a, b] = [who[0], who[1]];
    const seen = S.db.order.filter((_, i) => who[i]).map(name);
    const label = both ? "Vu ensemble" : seen.length ? "Vu par " + seen.join(" et ") : "Pas encore vu";
    return h`<svg class="duo" viewBox="0 0 26 18" role="img" aria-label="${label}"><title>${label}</title>
      <circle cx="9" cy="9" r="7.500" class="${a ? "on m0" : ""}"/><circle cx="17" cy="9" r="7.500" class="${b ? "on m1" : ""}"/>
      ${both ? new Raw('<path class="lens" d="M13 2.660a7.500 7.500 0 0 1 0 12.680a7.500 7.500 0 0 1 0-12.680Z"/>') : ""}</svg>`;
  }
  const duoOf = (t) => duo(S.db.order.map((l) => seenBy(t, l)), together(t));
  const duoWho = (who) => duo(S.db.order.map((l) => who.includes(l)), who.length > 1);

  const stars = (r) => h`<span class="stars" role="img" aria-label="${num(r)} sur 5"><i style="width:${r * 20}%"></i></span>`;
  const starInput = (key, value, label) => h`<span class="star-input" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="5"
      aria-valuenow="${value || 0}" aria-valuetext="${value ? num(value) + " sur 5" : "Pas de note"}" data-stars="${key}" data-value="${value || 0}"><i style="width:${(value || 0) * 20}%"></i></span>`;
  const score = (l, r) => h`<span class="score m${idx(l)}" title="${name(l)}">${r ? num(r) : "–"}</span>`;
  const scores = (t) => (ratings(t).length ? h`<span class="scores">${S.db.order.map((l) => score(l, mark(t, l).rating))}</span>` : "");
  const person = (l) => h`<a class="person m${idx(l)}" href="#/membre/${l}">${name(l)}</a>`;
  function avatar(l) {
    const u = safeUrl(S.db.members[l] && S.db.members[l].avatar);
    return h`<span class="avatar m${idx(l)}">${u ? h`<img src="${u}" alt="">` : name(l).charAt(0).toUpperCase()}</span>`;
  }
  function hue(s) { let n = 7; for (const c of s) n = (n * 31 + c.charCodeAt(0)) % 360; return n; }
  function poster(t, cls) {
    const u = safeUrl(t.poster);
    return u ? h`<span class="poster ${cls || ""}"><img src="${u}" alt="" loading="lazy" data-fallback="${t.title}"></span>`
      : h`<span class="poster blank ${cls || ""}" style="--h:${hue(t.title)}"><b>${t.title}</b></span>`;
  }
  const card = (t) => h`<li class="card"><a href="#/titre/${t.id}">
      ${poster(t)}<span class="card-t">${t.title}</span></a>
      <span class="card-m">${duoOf(t)}${scores(t) || h`<span class="dim">${t.type === "film" ? t.year : typeName(t)}</span>`}</span></li>`;
  const grid = (list) => h`<ul class="grid">${list.map(card)}</ul>`;
  const btn = (act, label, o) => { o = o || {}; return h`<button type="button" class="btn ${o.cls || ""}" data-act="${act}" ${new Raw(Object.entries(o.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" "))} ${o.pressed != null ? new Raw(`aria-pressed="${o.pressed}"`) : ""}>${o.icon ? icon(o.icon) : ""}${label}</button>`; };
  const iconBtn = (act, label, ic, data) => h`<button type="button" class="icon-btn" data-act="${act}" ${new Raw(Object.entries(data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" "))} aria-label="${label}" title="${label}">${icon(ic)}</button>`;
  const head = (t, right) => h`<div class="head"><h2>${t}</h2>${right || ""}</div>`;
  const empty = (msg, action) => h`<div class="empty"><p>${msg}</p>${action || ""}</div>`;
  const metaLine = (t) => h`${typeName(t)}${t.year ? ", " + t.year + (t.endYear && t.endYear !== t.year ? "–" + t.endYear : "") : ""}${t.by ? h`. ${t.type === "serie" ? "Créé par " : "De "}${t.by}` : ""}${t.runtime ? `. ${clock(t.runtime)}${t.seasons.length ? " par épisode" : ""}` : ""}`;

  /* ---------- Fiche détaillée ---------- */
  const EXTRA = ["release", "platform", "writers", "based", "music", "photo", "editing", "studio", "country", "budget", "revenue", "cast"];
  const money = (n) => (n >= 1e6 ? String(Math.round(n / 1e5) / 10).replace(".", ",") + "\u00a0millions de dollars" : new Intl.NumberFormat("fr-FR").format(n) + "\u00a0dollars");
  function details(t) {
    const rows = [
      ["Sortie en France", t.release && fmt(t.release, { day: "numeric", month: "long", year: "numeric" })], [t.seasons.length ? "Création" : "Réalisation", t.by],
      ["Scénario", t.writers], ["D'après", t.based], ["Musique", t.music], ["Image", t.photo], ["Montage", t.editing], ["Production", t.studio], ["Diffusion", t.platform], ["Pays", t.country],
      ["Budget", t.budget && money(t.budget)], ["Recettes mondiales", t.revenue && money(t.revenue)]
    ].filter((r) => r[1]);
    const cast = t.cast || [];
    return h`${cast.length ? h`<section>${head("Distribution")}<ul class="cast">${cast.map((p) => h`<li><b>${p.name}</b>${p.role ? h`<span class="dim">${p.role}</span>` : ""}</li>`)}</ul></section>` : ""}
      ${rows.length > 1 ? h`<section>${head("Fiche technique")}<dl class="facts">${rows.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>` : ""}`;
  }

  /* ---------- Watchparty ---------- */
  const parties = () => S.db.parties.filter((p) => title(p.titleId));
  const planned = () => parties().filter((p) => p.at && !p.done).sort((a, b) => a.at.localeCompare(b.at));
  const ideas = () => parties().filter((p) => !p.at && !p.done);
  const doneParties = () => parties().filter((p) => p.done).sort((a, b) => (b.at || "").localeCompare(a.at || ""));

  function rsvp(p) {
    return h`<ul class="rsvp">${S.db.order.map((l) => {
      const g = p.going[l];
      return h`<li class="m${idx(l)} ${g || "wait"}">${avatar(l)}<span>${name(l)} ${g === "oui" ? (p.at ? "vient" : "veut le voir") : g === "non" ? (p.at ? "ne peut pas" : "passe son tour") : "n'a pas répondu"}</span></li>`;
    })}</ul>`;
  }
  function partyActions(p) {
    if (!S.me) return "";
    const mine = p.going[S.me];
    return h`<div class="row">
      ${partyPast(p) ? btn("party-done", "On l'a vu", { cls: "main", data: { id: p.id } }) : ""}
      ${!partyPast(p) && mine !== "oui" ? btn("party-go", p.at ? "Je viens" : "Ça me dit", { cls: "main", data: { id: p.id, v: "oui" } }) : ""}
      ${!partyPast(p) && mine !== "non" ? btn("party-go", p.at ? "Je ne peux pas" : "Sans moi", { data: { id: p.id, v: "non" } }) : ""}
      ${!partyPast(p) ? btn("party-done", "On l'a vu", { data: { id: p.id } }) : ""}
      ${iconBtn("party-edit", p.at ? "Modifier la watchparty" : "Fixer une date", "pen", { id: p.id })}
      ${iconBtn("party-del", "Supprimer la watchparty", "bin", { id: p.id })}</div>`;
  }
  const when = (p) => cap(fmt(p.at, { weekday: "long", day: "numeric", month: "long" })) + " à " + hour(p.at);
  const place = (p) => { const u = safeUrl(p.link); return p.place || u ? h`<span>${p.place}${p.place && u ? " " : ""}${u ? h`<a href="${u}" target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>` : ""}</span>` : ""; };

  function marquee(p) {
    const t = title(p.titleId), bg = safeUrl(t.backdrop);
    return h`<article class="marquee">
      ${bg ? h`<img class="marquee-bg" src="${bg}" alt="">` : ""}
      <a class="marquee-p" href="#/titre/${t.id}" tabindex="-1" aria-hidden="true">${poster(t)}</a>
      <div class="marquee-b">
        <p class="count">${partyPast(p) ? "C'était comment ?" : away(p.at)}</p>
        <h3><a href="#/titre/${t.id}">${t.title}</a></h3>
        <p class="marquee-w">${when(p)}${p.detail ? h`<br>${p.detail}` : ""}</p>
        ${p.note ? h`<p class="dim">${p.note}</p>` : ""}${place(p)}
        ${rsvp(p)}${partyActions(p)}
      </div></article>`;
  }
  const partyRow = (p) => { const t = title(p.titleId); return h`<li class="prow">
      <a href="#/titre/${t.id}" class="prow-p" tabindex="-1" aria-hidden="true">${poster(t, "xs")}</a>
      <div class="prow-b"><a class="strong" href="#/titre/${t.id}">${t.title}</a>
        ${p.detail ? h`<span class="dim">${p.detail}</span>` : ""}
        ${p.at ? h`<span>${when(p)}</span>` : ""}${place(p)}${p.note ? h`<span class="dim">${p.note}</span>` : ""}
        ${rsvp(p)}</div>${partyActions(p)}</li>`; };

  /* ---------- Journal ---------- */
  function logRow(e) {
    const t = title(e.titleId);
    if (!t) return "";
    const rs = e.who.map((l) => [l, viewRating(e, l)]).filter((x) => x[1]);
    return h`<li class="log"><time datetime="${e.date}">${fmt(e.date, { day: "numeric" })}</time>
      <a href="#/titre/${t.id}" tabindex="-1" aria-hidden="true">${poster(t, "xs")}</a>
      <span class="log-t"><a class="strong" href="#/titre/${t.id}">${t.title}</a> <span class="dim">${e.season ? "Saison " + e.season : t.year}</span> ${again(e)}</span>
      ${duoWho(e.who)}<span class="log-r">${rs.map(([l, r]) => h`<span class="m${idx(l)}" title="${name(l)}">${stars(r)}</span>`)}</span></li>`;
  }
  function journal(list) {
    const months = new Map();
    for (const e of list) { const k = e.date.slice(0, 7); if (!months.has(k)) months.set(k, []); months.get(k).push(e); }
    return h`${[...months].map(([k, es]) => h`<section class="month"><h3>${cap(fmt(k + "-15", { month: "long", year: "numeric" }))}</h3><ol class="logs">${es.map(logRow)}</ol></section>`)}`;
  }
  function reviews(limit, who) {
    const out = [];
    for (const t of all()) for (const l of S.db.order) { const m = mark(t, l); if (m.review && (!who || who === l)) out.push([t, l, m]); }
    return out.sort((a, b) => (b[2].at || b[0].addedAt).localeCompare(a[2].at || a[0].addedAt)).slice(0, limit);
  }
  const reviewText = (m) => (m.spoiler ? h`<details class="spoil"><summary>Contient des spoilers, afficher quand même</summary><p class="rev">${m.review}</p></details>` : h`<p class="rev">${m.review}</p>`);
  const reviewCard = ([t, l, m]) => h`<li class="review"><a href="#/titre/${t.id}" tabindex="-1" aria-hidden="true">${poster(t, "sm")}</a><div>
      <a class="strong" href="#/titre/${t.id}">${t.title}</a><p class="by">${person(l)} ${m.rating ? h`<span class="m${idx(l)}">${stars(m.rating)}</span>` : ""}</p>${reviewText(m)}</div></li>`;

  /* ---------- Pages ---------- */
  const V = {};
  V.accueil = () => {
    const pl = planned(), id = ideas(), latest = recent().slice(0, 7), log = S.db.log.slice().sort(byDate).slice(0, 6), rev = reviews(3);
    if (S.demo && !S.me) return h`<section class="first"><h1>Le site n'est pas encore en ligne</h1>
      <p>Mets ces fichiers sur GitHub en suivant le README, puis ouvre l'adresse que GitHub te donne.</p></section>`;
    if (!all().length) return h`<section class="first"><h1>Votre ciné-club est vide pour l'instant</h1>
      <p>${S.me ? "Ajoute un premier film, une série ou un court-métrage pour commencer." : "Connecte-toi pour ajouter un premier film, une série ou un court-métrage."}</p>
      ${S.me ? btn("add", "Ajouter un titre", { cls: "main", icon: "plus" }) : btn("login", "Se connecter", { cls: "main" })}</section>`;
    return h`<h1 class="sr">FinitoXD</h1>
      <section class="wp">${head("Watchparty", h`<span class="row">${S.me ? btn("party-new", "Proposer", { icon: "plus" }) : ""}<a class="more" href="#/watchparty">Tout voir</a></span>`)}
        ${pl.length ? marquee(pl[0]) : empty("Aucune soirée prévue.", S.me ? btn("party-new", "Proposer une watchparty", { cls: "main" }) : "")}
        ${pl.length > 1 || id.length ? h`<div class="wp-next">
          ${pl.length > 1 ? h`<div><h3>Ensuite</h3><ul class="mini">${pl.slice(1, 4).map((p) => h`<li><a href="#/watchparty"><b>${title(p.titleId).title}</b><span>${cap(fmt(p.at, { weekday: "short", day: "numeric", month: "short" }))}, ${hour(p.at)}</span></a></li>`)}</ul></div>` : ""}
          ${id.length ? h`<div><h3>Sans date</h3><ul class="mini">${id.slice(0, 4).map((p) => h`<li><a href="#/watchparty"><b>${title(p.titleId).title}</b><span>Proposé par ${name(p.by)}</span></a></li>`)}</ul></div>` : ""}</div>` : ""}
      </section>
      <section class="home-latest">${head("Derniers ajouts", h`<a class="more" href="#/catalogue">Tout le catalogue</a>`)}${grid(latest)}</section>
      <div class="split"><section>${head("Journal", h`<a class="more" href="#/journal">Tout le journal</a>`)}${log.length ? journal(log) : empty("Rien de vu pour l'instant. Ouvre un titre et clique sur « J'ai vu ».")}</section>
      <section>${head("Critiques")}${rev.length ? h`<ul class="reviews">${rev.map(reviewCard)}</ul>` : empty("Aucune critique écrite.")}</section></div>`;
  };

  const F = { q: "", type: "", state: "", genre: "", sort: "ajout" };
  const SORTS = { ajout: "Ajout récent", titre: "Titre", annee: "Année", note: "Mieux notés", ecart: "Vos désaccords" };
  const STATES = { "": "Vus ou non", non: "Pas encore vus", oui: "Déjà vus", ensemble: "Vus ensemble", revu: "Revus", envie: "Envies de voir", coeur: "Coups de cœur" };
  function filtered() {
    const q = fold(F.q);
    let r = all().filter((t) => {
      if (F.type && t.type !== F.type) return false;
      if (F.genre && !t.genres.includes(F.genre)) return false;
      if (q && !fold([t.title, t.original, t.by, t.year].join(" ")).includes(q)) return false;
      const O = S.db.order;
      if (F.state === "non") return !O.some((l) => seenBy(t, l));
      if (F.state === "oui") return O.some((l) => seenBy(t, l));
      if (F.state === "ensemble") return together(t);
      if (F.state === "revu") return O.some((l) => rewatched(t, l));
      if (F.state === "envie") return O.some((l) => mark(t, l).want);
      if (F.state === "coeur") return O.some((l) => mark(t, l).liked);
      return true;
    });
    if (F.sort === "ecart") r = r.filter((t) => gap(t) > 0);
    const by = {
      ajout: (a, b) => b.addedAt.localeCompare(a.addedAt), titre: (a, b) => a.title.localeCompare(b.title, "fr"),
      annee: (a, b) => (b.year || 0) - (a.year || 0), note: (a, b) => avg(b) - avg(a), ecart: (a, b) => gap(b) - gap(a)
    };
    return r.sort(by[F.sort]);
  }
  const results = () => { const r = filtered(); return r.length ? grid(r) : empty("Aucun titre ne correspond.", h`<div class="row">${btn("clear", "Effacer les filtres")}${S.me ? btn("add", "Ajouter un titre", { cls: "main", icon: "plus" }) : ""}</div>`); };
  const select = (k, opts) => h`<select data-filter="${k}" id="f-${k}">${Object.entries(opts).map(([v, l]) => h`<option value="${v}" ${F[k] === v ? new Raw("selected") : ""}>${l}</option>`)}</select>`;
  V.catalogue = () => {
    const used = new Set(all().map((t) => t.type));
    const genres = [...new Set(all().flatMap((t) => t.genres))].sort((a, b) => a.localeCompare(b, "fr"));
    return h`<h1>Catalogue</h1>
      <div class="filters"><div class="seg" role="group" aria-label="Type">
        ${[["", "Tout"], ...Object.entries(TYPES).filter(([k]) => used.has(k)).map(([k, v]) => [k, v[1]])].map(([k, l]) => h`<button type="button" data-act="type" data-v="${k}" aria-pressed="${F.type === k}">${l}</button>`)}</div>
        <div class="selects"><label class="sr" for="f-state">État</label>${select("state", STATES)}
        <label class="sr" for="f-genre">Genre</label>${select("genre", Object.assign({ "": "Tous les genres" }, Object.fromEntries(genres.map((g) => [g, g]))))}
        <label class="sr" for="f-sort">Tri</label>${select("sort", SORTS)}</div></div>
      <div id="results" aria-live="polite">${results()}</div>`;
  };

  /* Historique : tout ce que vous avez vu ensemble, plus les soirées terminées sans entrée au journal
     (quelques épisodes d'une saison, par exemple). */
  function partyHistory() {
    const left = doneParties(), out = [];
    for (const e of S.db.log) {
      if (!title(e.titleId)) continue;
      const k = left.findIndex((p) => (p.logId ? p.logId === e.id : p.titleId === e.titleId && p.at.slice(0, 10) === e.date));
      if (k < 0 && e.who.length < 2) continue;
      out.push({ e, p: k < 0 ? null : left.splice(k, 1)[0], id: e.titleId, date: e.date });
    }
    for (const p of left) out.push({ e: null, p, id: p.titleId, date: p.at.slice(0, 10) });
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }
  function pastRow({ e, p, id, date }) {
    const t = title(id), who = e ? e.who : S.db.order.filter((l) => p.going[l] !== "non");
    const what = [e && e.season ? "Saison " + e.season : "", p ? p.detail : ""].filter(Boolean).join(", ");
    return h`<li class="prow past"><a href="#/titre/${id}" class="prow-p" tabindex="-1" aria-hidden="true">${poster(t, "xs")}</a>
      <div class="prow-b"><span><a class="strong" href="#/titre/${id}">${t.title}</a> ${what ? h`<span class="dim">${what}</span> ` : ""}${e ? again(e) : ""}</span>
        <time datetime="${date}">${cap(fmt(date, { weekday: "long", day: "numeric", month: "long" }))}</time>
        ${p ? place(p) : ""}${p && p.note ? h`<span class="dim">${p.note}</span>` : ""}</div>
      <ul class="past-r">${who.map((l) => { const r = e ? viewRating(e, l) : null; return h`<li class="m${idx(l)}"><span>${name(l)}</span>${r ? stars(r) : h`<span class="dim">${e ? "Pas noté" : "Présent"}</span>`}</li>`; })}</ul>
      ${S.me && !e ? iconBtn("party-del", "Retirer de l'historique", "bin", { id: p.id }) : ""}</li>`;
  }
  function pastParties(list) {
    const years = [...new Set(list.map((x) => x.date.slice(0, 4)))];
    return years.map((y) => h`<div class="year"><h3>${y}</h3><ul class="prows">${list.filter((x) => x.date.startsWith(y)).map(pastRow)}</ul></div>`);
  }

  V.watchparty = () => {
    const pl = planned(), id = ideas(), hist = partyHistory();
    return h`<div class="head top"><h1>Watchparty</h1>${S.me ? btn("party-new", "Proposer une watchparty", { cls: "main", icon: "plus" }) : ""}</div>
      <section>${pl.length ? marquee(pl[0]) : empty("Aucune soirée prévue.")}</section>
      ${pl.length > 1 ? h`<section>${head("Ensuite")}<ul class="prows">${pl.slice(1).map(partyRow)}</ul></section>` : ""}
      ${id.length ? h`<section>${head("Sans date")}<ul class="prows">${id.map(partyRow)}</ul></section>` : ""}
      <section>${head("Historique")}${hist.length ? pastParties(hist) : empty("Aucune watchparty faite pour l'instant. Chaque titre que vous voyez ensemble apparaîtra ici.")}</section>`;
  };

  V.journal = () => h`<h1>Journal</h1>${S.db.log.length ? journal(S.db.log.slice().sort(byDate)) : empty("Rien de vu pour l'instant. Ouvre un titre et clique sur « J'ai vu ».")}`;

  V.titre = (id) => {
    const t = title(id);
    if (!t) return h`${empty("Ce titre n'existe pas ou a été supprimé.", h`<a class="btn" href="#/catalogue">Voir le catalogue</a>`)}`;
    const bg = safeUrl(t.backdrop), m = S.me ? mark(t, S.me) : {}, ls = logs(id), fav = S.me && S.db.members[S.me].favorites.includes(id);
    const next = planned().concat(ideas()).find((p) => p.titleId === id);
    const anim = window.FinitoAnim.has(t.anim), on = anim && S.animOn();
    return h`<article class="film ${anim ? "has-anim" : ""}">
      ${on ? h`<canvas class="film-bg live" data-anim="${t.anim}" data-full="${cinema ? 1 : 0}" aria-hidden="true"></canvas>` : bg ? h`<img class="film-bg" src="${bg}" alt="">` : ""}
      ${anim ? animBar(t, on) : ""}
      <div class="film-side">${poster(t, "lg")}
        ${S.me ? h`<div class="acts">${btn("log", views(S.db, id, S.me).length ? "Je l'ai revu" : "J'ai vu", { cls: "main", icon: "eye", data: { id } })}
          ${btn("party-new", "Proposer en watchparty", { icon: "seat", data: { id } })}
          ${btn("toggle", "Envie de voir", { icon: "clock", pressed: !!m.want, data: { id, k: "want" } })}
          ${btn("toggle", "Coup de cœur", { icon: "heart", pressed: !!m.liked, data: { id, k: "liked" } })}
          ${btn("fav", fav ? "Dans tes favoris" : "Mettre en favori", { icon: "pin", pressed: !!fav, data: { id } })}</div>` : ""}</div>
      <div class="film-main">
        <h1>${t.title}</h1>
        ${t.original ? h`<p class="orig" lang="und">${t.original}</p>` : ""}
        <p class="meta">${metaLine(t)}</p>
        ${t.overview ? h`<p class="synopsis">${t.overview}</p>` : ""}
        ${t.genres.length ? h`<p class="tags">${t.genres.map((g) => h`<button type="button" data-act="genre" data-v="${g}">${g}</button>`)}</p>` : ""}
        ${next ? h`<p class="notice">${icon("seat")}<a href="#/watchparty">${next.at ? "Watchparty " + when(next).toLowerCase() : "Proposé en watchparty, date à fixer"}</a></p>` : ""}
        <section class="sides">${S.db.order.map((l) => side(t, l))}</section>
        ${t.seasons.length ? seasons(t) : ""}
        ${ls.length ? h`<section>${head("Visionnages")}<ul class="hist">${ls.map((e) => h`<li>${duoWho(e.who)}<span>${cap(fmt(e.date, { day: "numeric", month: "long", year: "numeric" }))}${e.season ? ", saison " + e.season : ""} ${again(e)}</span>
          <span class="log-r">${e.who.map((l) => { const r = viewRating(e, l); return r ? h`<span class="m${idx(l)}" title="${name(l)}">${stars(r)}</span>` : ""; })}</span>
          ${S.me && e.who.includes(S.me) ? h`<span class="hist-a">${iconBtn("log-edit", "Modifier ce visionnage", "pen", { id: e.id })}${iconBtn("log-del", "Retirer ce visionnage", "bin", { id: e.id })}</span>` : ""}</li>`)}</ul></section>` : ""}
        ${details(t)}
        <footer class="film-foot"><span class="dim">Ajouté par ${name(t.addedBy)} le ${fmt(t.addedAt, { day: "numeric", month: "long", year: "numeric" })}</span>
          ${S.me ? h`<span class="row">${btn("edit", "Modifier la fiche", { data: { id } })}${t.tmdb && S.tmdbKey() ? btn("sync", "Actualiser depuis TMDB", { data: { id } }) : ""}${btn("del", "Supprimer", { cls: "danger", data: { id } })}</span>` : ""}</footer>
      </div></article>`;
  };
  /* Commandes de l'animation : fiche, son, animation */
  let cinema = false;
  const audible = () => S.soundOn() && window.FinitoSound.ready();
  const soundLabel = () => (audible() ? "Couper le son" : "Mettre le son");
  const animBar = (t, on) => h`<div class="anim-bar" role="group" aria-label="Animation">
      ${on ? btn("cinema", cinema ? "Afficher la fiche" : "Masquer la fiche", { cls: "sm" + (cinema ? " main" : "") }) : ""}
      ${on && window.FinitoSound.has(t.anim) ? h`<button type="button" class="btn sm" data-act="sound" aria-label="${soundLabel()}">${icon(audible() ? "sound" : "mute")}<span>${soundLabel()}</span></button>` : ""}
      ${cinema ? "" : btn("anim", on ? "Masquer l'animation" : "Afficher l'animation", { cls: "sm" })}</div>`;
  function paintSound() {
    const b = $('[data-act="sound"]'); if (!b) return;
    b.setAttribute("aria-label", soundLabel()); b.innerHTML = put(h`${icon(audible() ? "sound" : "mute")}<span>${soundLabel()}</span>`);
  }
  const film = () => { const cv = $("canvas[data-anim]"); window.FinitoSound.set(cv && S.soundOn() ? cv.dataset.anim : "", route); };
  /* Entrée d'une fiche : l'animation joue une fois en entier, puis la fiche apparaît sur son fondu au noir.
     Un clic, la molette ou une touche l'affiche tout de suite. */
  const INTRO = 9.8;
  let intro = null;
  const stopIntro = () => { clearTimeout(intro); intro = null; };
  function startIntro() {
    if (!cinema || !$("canvas[data-anim]")) return;
    intro = setTimeout(showFilm, Math.max(0, INTRO - window.FinitoAnim.time()) * 1000);
    awake();
  }
  function showFilm() {
    if (!intro) return;
    stopIntro(); cinema = false; clearTimeout(idle); document.body.classList.remove("idle");
    document.body.classList.add("reveal"); render(); scrollTo(0, 0);
    setTimeout(() => document.body.classList.remove("reveal"), 1000);
    if (!D.open) focusTitle();
  }
  function setCinema(on) {
    if (intro) return showFilm();
    cinema = on; render();
    const b = $('[data-act="cinema"]'); if (b) b.focus({ preventScroll: true });
    awake();
  }
  /* En plein écran, les boutons s'effacent quand rien ne bouge. */
  let idle;
  function awake() {
    document.body.classList.remove("idle"); clearTimeout(idle);
    if (cinema) idle = setTimeout(() => { if (cinema && !(document.activeElement && document.activeElement.matches(".anim-bar :focus-visible"))) document.body.classList.add("idle"); }, 2600);
  }

  function side(t, l) {
    const m = mark(t, l), mine = l === S.me;
    return h`<div class="side m${idx(l)}"><p class="side-n">${avatar(l)}${person(l)}${m.liked ? h`<span class="liked" title="Coup de cœur">${icon("heart")}</span>` : ""}</p>
      ${mine ? starInput("t:" + t.id, m.rating, "Ta note") : m.rating ? stars(m.rating) : h`<p class="dim">${seenBy(t, l) ? "Vu, pas encore noté" : m.want ? "A envie de le voir" : "Pas encore vu"}</p>`}
      ${mine && !m.rating ? h`<p class="dim">Clique sur une étoile pour noter</p>` : ""}
      ${rewatched(t, l) ? h`<p class="dim">${views(S.db, t.id, l).length > 1 && !views(S.db, t.id, l).some((e) => known(e, l)) ? "Vu " + views(S.db, t.id, l).length + " fois, la dernière le " : "Revu le "}${fmt(views(S.db, t.id, l).pop().date, { day: "numeric", month: "long", year: "numeric" })}</p>` : ""}
      ${m.review ? reviewText(m) : ""}${mine ? btn("review", m.review ? "Modifier ma critique" : "Écrire une critique", { cls: "text", data: { id: t.id } }) : ""}</div>`;
  }
  function seasons(t) {
    return h`<section>${head("Saisons")}<ul class="seasons">${t.seasons.map((s) => {
      return h`<li><div><b>Saison ${s.n}</b> <span class="dim">${[s.episodes ? s.episodes + " épisodes" : "", s.year || ""].filter(Boolean).join(", ")}</span></div>
        <div class="season-r">${S.db.order.map((l) => { const r = ((mark(t, l).seasons || {})[s.n] || {}).rating; return l === S.me ? h`<span class="m${idx(l)}">${starInput("s:" + t.id + ":" + s.n, r, "Ta note pour la saison " + s.n)}</span>` : r ? h`<span class="m${idx(l)}" title="${name(l)}">${stars(r)}</span>` : ""; })}</div>
        ${duo(S.db.order.map((l) => ls(t, s.n, l)), S.db.log.some((e) => e.titleId === t.id && e.season === s.n && e.who.length > 1))}
        ${S.me ? btn("log", views(S.db, t.id, S.me, s.n).length ? "Revue" : "J'ai vu", { cls: "sm", data: { id: t.id, season: s.n } }) : ""}</li>`; })}</ul></section>`;
  }
  const ls = (t, n, l) => !!(((mark(t, l).seasons || {})[n] || {}).rating || ((mark(t, l).seasons || {})[n] || {}).seen || S.db.log.some((e) => e.titleId === t.id && e.season === n && e.who.includes(l)));

  V.membre = (l) => {
    const p = S.db.members[l];
    if (!p) return empty("Ce membre n'existe pas.");
    const favs = p.favorites.map(title).filter(Boolean);
    const best = all().filter((t) => mark(t, l).rating).sort((a, b) => mark(b, l).rating - mark(a, l).rating).slice(0, 14);
    const want = all().filter((t) => mark(t, l).want && !seenBy(t, l));
    const rev = reviews(20, l);
    return h`<header class="profile m${idx(l)}">${avatar(l)}<h1>${p.name}</h1>${l === S.me ? h`<div class="row">${btn("settings", "Réglages")}${btn("logout", "Se déconnecter")}</div>` : ""}</header>
      <section>${head("Favoris")}${favs.length ? h`<ul class="grid four">${favs.map(card)}</ul>` : empty(l === S.me ? "Choisis jusqu'à quatre titres avec « Mettre en favori » sur leur fiche." : "Aucun favori choisi.")}</section>
      ${best.length ? h`<section>${head("Mieux notés")}${grid(best)}</section>` : ""}
      ${want.length ? h`<section>${head("Envies de voir")}${grid(want)}</section>` : ""}
      ${rev.length ? h`<section>${head("Critiques")}<ul class="reviews cols">${rev.map(reviewCard)}</ul></section>` : ""}`;
  };

  /* ---------- Navigation ---------- */
  let route = decodeURIComponent(location.hash.slice(1)) || "/";
  const focusTitle = () => { const t = $("#app h1"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } };
  function go(path, clicked) {
    const t = clicked && path !== route && path.startsWith("/titre/") && title(path.split("/")[2]);
    stopIntro(); route = path; cinema = !!(t && window.FinitoAnim.has(t.anim) && S.animOn());
    try { history.pushState(null, "", "#" + path); } catch { /* aperçu isolé */ }
    render();
    scrollTo(0, 0);
    if (cinema) startIntro(); else focusTitle();
  }
  addEventListener("popstate", () => { stopIntro(); cinema = false; route = decodeURIComponent(location.hash.slice(1)) || "/"; render(); });

  function render() {
    const [, page, arg] = route.split("/");
    const view = V[page || "accueil"];
    const act = document.activeElement, keep = act && act.closest("#app") && act.dataset ? (act.dataset.stars ? `[data-stars="${act.dataset.stars}"]` : act.id ? "#" + act.id : "") : "";
    $("#app").innerHTML = put(view ? view(arg) : empty("Cette page n'existe pas.", h`<a class="btn" href="#/">Retour à l'accueil</a>`));
    if (keep && $(keep)) $(keep).focus({ preventScroll: true });
    const cv = $("canvas[data-anim]");
    if (!cv) { cinema = false; stopIntro(); }
    document.body.classList.toggle("cinema", cinema);
    window.FinitoAnim.mount(cv, route); film();
    $("#who").innerHTML = put(S.me ? h`${btn("add", h`<span>Ajouter</span>`, { cls: "main add", icon: "plus" })}<a class="me" href="#/membre/${S.me}" aria-label="Mon profil">${avatar(S.me)}</a>` : S.demo ? "" : btn("login", "Se connecter"));
    $$("nav a").forEach((a) => a.toggleAttribute("aria-current", a.getAttribute("href") === "#/" + (page || "")));
    const t = page === "titre" && title(arg);
    document.title = t ? t.title + " – FinitoXD" : "FinitoXD";
    $("#demo").hidden = !(S.demo && S.me);
    $("#sync").hidden = !S.pending || S.demo;
  }

  /* ---------- Messages ---------- */
  let toastTimer;
  function toast(msg, bad) {
    const el = $("#toast");
    el.textContent = msg; el.className = bad ? "bad show" : "show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ""; }, bad ? 9000 : 2200);
  }

  /* ---------- Fenêtres ---------- */
  const D = $("#dialog");
  let onSubmit = null;
  function open(heading, body, submit, okLabel, wide) {
    D.className = wide ? "wide" : "";
    D.innerHTML = put(h`<form novalidate><header><h2 id="dlg-h">${heading}</h2>${iconBtn("close", "Fermer", "x")}</header><div class="dlg-b">${body}</div>
      <p class="err" role="alert" hidden></p>${submit ? h`<footer>${btn("close", "Annuler")}<button type="submit" class="btn main">${okLabel || "Enregistrer"}</button></footer>` : ""}</form>`);
    onSubmit = submit;
    if (!D.open) D.showModal();
    const f = $("[autofocus]", D); if (f) f.focus();
  }
  const close = () => { D.close(); };
  D.addEventListener("close", () => { D.innerHTML = ""; onSubmit = null; });
  const fail = (msg) => { const e = $(".err", D); if (e) { e.textContent = msg; e.hidden = !msg; } };
  D.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!onSubmit) return;
    const data = Object.fromEntries(new FormData(e.target));
    $$("[data-stars]", D).forEach((s) => { data[s.dataset.stars] = Number(s.dataset.value); });
    const b = $("[type=submit]", D), txt = b.textContent;
    fail(""); b.disabled = true;
    try { if ((await onSubmit(data)) !== false) close(); }
    catch (err) { fail(err.message); }
    if (b.isConnected) { b.disabled = false; b.textContent = txt; }
  });
  const field = (label, control, hint) => h`<label class="field"><span>${label}</span>${control}${hint ? h`<small>${hint}</small>` : ""}</label>`;
  const input = (n, v, attrs) => h`<input name="${n}" value="${v == null ? "" : v}" ${new Raw(attrs || "")}>`;
  const check = (n, on, label) => h`<label class="check"><input type="checkbox" name="${n}" ${on ? new Raw("checked") : ""}><span>${label}</span></label>`;
  const ask = (heading, msg, okLabel, fn) => open(heading, h`<p>${msg}</p>`, fn, okLabel);

  /* ---------- Écritures ---------- */
  const setMark = (d, id, l, patch) => {
    const t = d.titles[id]; if (!t) return;
    t.marks = t.marks || {};
    const m = Object.assign({}, t.marks[l], patch);
    for (const k of Object.keys(m)) if (m[k] === null || m[k] === "" || m[k] === false) delete m[k];
    t.marks[l] = m;
  };
  const setSeason = (d, id, l, n, patch) => {
    const t = d.titles[id]; if (!t) return;
    const s = Object.assign({}, (t.marks && t.marks[l] && t.marks[l].seasons) || {});
    s[n] = Object.assign({}, s[n], patch);
    if (!s[n].rating) delete s[n].rating;
    setMark(d, id, l, { seasons: s });
  };
  const setGeneral = (d, id, l, season, r) => (season ? setSeason(d, id, l, season, { rating: r || null, seen: true }) : setMark(d, id, l, { rating: r || null, seen: true }));
  const oldRating = (d, id, l, season) => { const m = (d.titles[id] && d.titles[id].marks && d.titles[id].marks[l]) || {}; return (season ? ((m.seasons || {})[season] || {}).rating : m.rating) || null; };
  const put1 = (e, l, r) => { e.ratings = Object.assign({}, e.ratings); if (r) e.ratings[l] = r; else delete e.ratings[l]; };
  /* Avant un nouveau visionnage, l'ancienne note est attachée aux précédents. */
  function keepOld(d, id, l, season) {
    const v = views(d, id, l, season), r = oldRating(d, id, l, season);
    if (r && !v.some((e) => has(e, l))) v.forEach((e) => put1(e, l, r));
  }
  /* La note du titre est celle du dernier visionnage noté. */
  function follow(d, id, l, season) {
    const v = views(d, id, l, season).filter((e) => has(e, l));
    if (v.length) setGeneral(d, id, l, season, v[v.length - 1].ratings[l]);
  }
  function setRating(d, id, l, season, r) {
    if (!d.titles[id]) return;
    keepOld(d, id, l, season);
    const v = views(d, id, l, season);
    if (v.length) put1(v[v.length - 1], l, r);
    setGeneral(d, id, l, season, r);
  }
  function addView(d, e, l, r) {
    if (d.log.some((x) => x.id === e.id)) return;
    e.who.forEach((x) => keepOld(d, e.titleId, x, e.season));
    d.log.push(Object.assign({}, e, l && r ? { ratings: { [l]: r } } : {}));
    if (l) follow(d, e.titleId, l, e.season);
  }

  function rate(key, v) {
    const [k, id, n] = key.split(":"), t = title(id), me = S.me, at = nowISO();
    const what = v ? num(v) + "/5" : "note retirée";
    if (k === "s") S.save(`${me} : ${t.title} saison ${n}, ${what}`, (d) => setRating(d, id, me, Number(n), v || null), v ? "Note enregistrée" : "Note retirée");
    else S.save(`${me} : ${t.title}, ${what}`, (d) => { setRating(d, id, me, null, v || null); setMark(d, id, me, { want: null, at }); }, v ? "Note enregistrée" : "Note retirée");
  }

  function logDialog(id, season) {
    const t = title(id), m = mark(t, S.me), o = other(), sn = season ? Number(season) : null;
    const s = sn ? ((m.seasons || {})[sn] || {}) : m, re = views(S.db, id, S.me, sn).length > 0;
    open(sn ? `${t.title}, saison ${sn}` : t.title, h`
      ${field(re ? "Revu le" : "Vu le", input("date", today(), `type="date" max="${today()}"`), "Laisse vide si tu ne sais plus quand : le titre sera marqué comme vu, sans entrée dans le journal.")}
      ${o ? check("both", true, "Vu avec " + name(o)) : ""}
      ${re ? "" : check("before", false, "Je l'avais déjà vu avant (date inconnue)")}
      <div class="field"><span>${re ? "Ta note cette fois-ci" : "Ta note"}</span><span class="m${idx(S.me)}">${starInput("rating", s.rating, "Ta note")}</span>${re ? h`<small>La note du titre suit ton dernier visionnage. Les notes précédentes restent dans l'historique.</small>` : ""}</div>
      ${sn ? "" : h`${field("Ta critique", h`<textarea name="review" rows="4">${m.review || ""}</textarea>`)}
        ${check("spoiler", m.spoiler, "Contient des spoilers")}${check("liked", m.liked, "Coup de cœur")}`}`,
    (f) => {
      const me = S.me, lid = uid(), at = nowISO(), who = f.both && f.date ? S.db.order.slice() : [me], r = f.rating || null;
      S.save(`${me} a vu ${t.title}${sn ? " saison " + sn : ""}`, (d) => {
        if (!d.titles[id]) return;
        if (f.date) addView(d, Object.assign({ id: lid, titleId: id, season: sn, date: f.date, who }, f.before ? { before: [me] } : {}), me, r);
        else if (r !== oldRating(d, id, me, sn)) setRating(d, id, me, sn, r);
        if (sn) setSeason(d, id, me, sn, { seen: true });
        else {
          setMark(d, id, me, { seen: true, want: null, liked: !!f.liked, review: f.review.trim(), spoiler: !!f.spoiler, at });
          if (who.length > 1) setMark(d, id, who.find((l) => l !== me), { want: null });
        }
      }, "Ajouté au journal");
    });
  }
  function viewDialog(eid) {
    const e = S.db.log.find((x) => x.id === eid), t = title(e.titleId), o = other();
    open("Modifier ce visionnage", h`<p class="strong">${t.title}${e.season ? ", saison " + e.season : ""}</p>
      ${field("Vu le", input("date", e.date, `type="date" max="${today()}" required`))}
      ${o ? check("both", e.who.includes(o), "Vu avec " + name(o)) : ""}
      ${nth(e, S.me) > 1 ? "" : check("before", known(e, S.me), "Je l'avais déjà vu avant (date inconnue)")}
      <div class="field"><span>Ta note pour ce visionnage</span><span class="m${idx(S.me)}">${starInput("rating", viewRating(e, S.me), "Ta note")}</span></div>`,
    (f) => {
      if (!f.date) throw new Error("Indique la date.");
      const me = S.me, r = f.rating || null;
      S.save(`${me} : visionnage de ${t.title} modifié`, (d) => {
        const c = d.log.find((x) => x.id === eid); if (!c) return;
        c.who.forEach((l) => keepOld(d, c.titleId, l, c.season));
        c.date = f.date;
        c.before = (c.before || []).filter((l) => l !== me).concat(f.before ? [me] : []); if (!c.before.length) delete c.before;
        if (o) c.who = f.both ? S.db.order.filter((l) => l === o || c.who.includes(l)) : c.who.filter((l) => l !== o);
        if (o && !f.both) put1(c, o, null);
        put1(c, me, r);
        const v = views(d, c.titleId, me, c.season);
        if (v.some((x) => has(x, me))) follow(d, c.titleId, me, c.season); else setGeneral(d, c.titleId, me, c.season, null);
        if (o) follow(d, c.titleId, o, c.season);
      }, "Visionnage modifié");
    });
  }
  function reviewDialog(id) {
    const t = title(id), m = mark(t, S.me);
    open("Ta critique de " + t.title, h`${field("Critique", h`<textarea name="review" rows="7" autofocus>${m.review || ""}</textarea>`, "Visible par tous ceux qui ont l'adresse du site.")}${check("spoiler", m.spoiler, "Contient des spoilers")}`,
      (f) => { const me = S.me, at = nowISO(); S.save(`${me} : critique de ${t.title}`, (d) => setMark(d, id, me, { review: f.review.trim(), spoiler: !!f.spoiler && !!f.review.trim(), at }), "Critique enregistrée"); });
  }

  function partyDialog(p, id) {
    p = p || {};
    const chosen = p.titleId || id || "";
    const list = all().sort((a, b) => a.title.localeCompare(b.title, "fr"));
    if (!list.length) return ask("Proposer une watchparty", "Ajoute d'abord un titre au catalogue.", "Ajouter un titre", () => { setTimeout(addDialog); });
    open(p.id ? "Modifier la watchparty" : "Proposer une watchparty", h`
      ${field("Titre", h`<select name="titleId" ${chosen ? "" : new Raw("autofocus")}><option value="">Choisir dans le catalogue</option>${list.map((t) => h`<option value="${t.id}" ${t.id === chosen ? new Raw("selected") : ""}>${t.title}${t.year ? " (" + t.year + ")" : ""}</option>`)}</select>`)}
      ${field("Quoi exactement", input("detail", p.detail, 'placeholder="Saison 2, épisodes 1 à 3"'), "Utile pour une série. Facultatif.")}
      <div class="two">${field("Jour", input("day", (p.at || "").slice(0, 10), 'type="date"'))}${field("Heure", input("time", (p.at || "").slice(11, 16) || "21:00", 'type="time"'))}</div>
      <small class="hint">Pas encore de date ? Laisse le jour vide, la proposition ira dans « Sans date ».</small>
      <div class="two">${field("Où", input("place", p.place, 'placeholder="Discord, chez moi…"'))}${field("Lien", input("link", p.link, 'type="url" placeholder="https://"'))}</div>
      ${field("Un mot", input("note", p.note))}
      <small class="hint">Le site est public : évite les adresses postales et les liens d'invitation privés.</small>`,
    (f) => {
      if (!f.titleId) throw new Error("Choisis un titre.");
      if (f.link && !safeUrl(f.link)) throw new Error("Le lien doit commencer par https://");
      const pid = p.id || uid(), me = S.me, t = title(f.titleId);
      const v = { titleId: f.titleId, detail: f.detail.trim(), at: f.day ? f.day + "T" + (f.time || "21:00") : "", place: f.place.trim(), link: f.link.trim(), note: f.note.trim() };
      S.save(`Watchparty : ${t.title}`, (d) => {
        const cur = d.parties.find((x) => x.id === pid);
        if (cur) { if (v.at && v.at !== cur.at) cur.going = { [me]: "oui" }; Object.assign(cur, v); }
        else if (!p.id) d.parties.push(Object.assign({ id: pid, by: me, going: { [me]: "oui" }, done: false }, v));
      }, p.id ? "Watchparty modifiée" : "Watchparty proposée");
      if (!p.id && !route.startsWith("/watchparty") && route !== "/") go("/watchparty");
    }, p.id ? "Enregistrer" : "Proposer");
  }
  function partyDone(p) {
    const t = title(p.titleId), came = S.db.order.filter((l) => p.going[l] !== "non");
    open("Vous avez vu " + t.title, h`
      ${field("Date", input("date", p.at ? (p.at.slice(0, 10) > today() ? today() : p.at.slice(0, 10)) : today(), `type="date" max="${today()}" required`))}
      ${t.seasons.length ? field("Ajouter au journal", h`<select name="what"><option value="">Rien, la saison n'est pas finie</option>${t.seasons.map((s) => h`<option value="${s.n}">Saison ${s.n} terminée</option>`)}<option value="all">Série terminée</option></select>`) : ""}
      ${S.db.order.map((l) => check("w_" + l, came.includes(l), name(l) + " était là"))}`,
    (f) => {
      const who = S.db.order.filter((l) => f["w_" + l]);
      if (!who.length) throw new Error("Coche au moins une personne.");
      if (!f.date) throw new Error("Indique la date.");
      const lid = uid(), full = !t.seasons.length || f.what === "all";
      S.save(`Watchparty terminée : ${t.title}`, (d) => {
        const cur = d.parties.find((x) => x.id === p.id); if (!cur) return;
        cur.done = true; if (full || f.what) cur.logId = lid; cur.at = cur.at && cur.at.slice(0, 10) === f.date ? cur.at : f.date + "T21:00";
        if (full || f.what) addView(d, { id: lid, titleId: t.id, season: full ? null : Number(f.what), date: f.date, who });
        if (full) who.forEach((l) => setMark(d, t.id, l, { seen: true, want: null }));
      }, "Ajouté au journal");
      go("/titre/" + t.id);
    }, "Confirmer");
  }

  /* Ajout d'un titre */
  let searchTimer, searchRun = 0;
  function addDialog() {
    const key = S.tmdbKey();
    open("Ajouter un titre", key ? h`
      <label class="field"><span>Chercher un film, une série, un court-métrage</span><input id="tmdb-q" type="search" autocomplete="off" autofocus></label>
      <ul id="tmdb-r" class="found" aria-live="polite"></ul>${btn("manual", "Remplir la fiche à la main", { cls: "text" })}`
      : h`<p>Avec une clé TMDB gratuite, tu tapes un nom et l'affiche, le synopsis et les saisons se remplissent tout seuls.</p>
      <div class="row">${btn("settings", "Ajouter ma clé TMDB", { cls: "main" })}${btn("manual", "Remplir la fiche à la main")}</div>`, null, "", true);
  }
  async function tmdbSearch(q) {
    const run = ++searchRun, box = $("#tmdb-r");
    if (!box) return;
    if (q.trim().length < 2) { box.innerHTML = ""; return; }
    try {
      const r = await S.tmdbSearch(q);
      if (run !== searchRun || !box.isConnected) return;
      box.innerHTML = put(r.length ? r.map((x) => {
        const dup = all().find((t) => t.tmdb && t.tmdb.id === x.id && t.tmdb.kind === x.kind);
        return h`<li><button type="button" data-act="${dup ? "goto" : "pick"}" data-id="${dup ? dup.id : x.id}" data-kind="${x.kind}">${poster(x, "xs")}<span><b>${x.title}</b><span class="dim">${x.kind === "tv" ? "Série" : "Film"}${x.year ? ", " + x.year : ""}${dup ? ". Déjà au catalogue" : ""}</span></span></button></li>`;
      }) : h`<li class="dim">Rien trouvé sur TMDB pour « ${q} ».</li>`);
    } catch (e) { fail(e.message); }
  }
  function titleForm(t, isNew) {
    const pre = t || { type: "film", title: "", genres: [], seasons: [] };
    open(isNew ? "Ajouter un titre" : "Modifier la fiche", h`
      <div class="two">${field("Type", h`<select name="type">${Object.entries(TYPES).map(([k, v]) => h`<option value="${k}" ${pre.type === k ? new Raw("selected") : ""}>${v[0]}</option>`)}</select>`)}
      ${field("Titre", input("title", pre.title, isNew && !pre.title ? "autofocus" : ""))}</div>
      <div class="two">${field("Titre original", input("original", pre.original))}${field("Réalisation ou création", input("by", pre.by))}</div>
      <div class="three">${field("Année", input("year", pre.year, 'type="number" min="1880" max="2100"'))}${field("Année de fin", input("endYear", pre.endYear, 'type="number" min="1880" max="2100"'), "Séries terminées")}${field("Durée (min)", input("runtime", pre.runtime, 'type="number" min="1"'))}</div>
      <div class="two">${field("Genres", input("genres", pre.genres.join(", ")), "Séparés par des virgules")}${field("Nombre de saisons", input("seasons", pre.seasons.length || "", 'type="number" min="0" max="80"'), "Vide pour un film")}</div>
      ${field("Synopsis", h`<textarea name="overview" rows="4">${pre.overview || ""}</textarea>`)}
      <div class="two">${field("Adresse de l'affiche", input("poster", pre.poster, 'type="url" placeholder="https://"'))}${field("Adresse de l'image de fond", input("backdrop", pre.backdrop, 'type="url" placeholder="https://"'))}</div>
      <details class="more-f"><summary>Distribution et fiche technique</summary><div>
        ${field("Distribution", h`<textarea name="cast" rows="5">${(pre.cast || []).map((p) => p.name + (p.role ? " : " + p.role : "")).join("\n")}</textarea>`, "Une personne par ligne : Nom : Rôle")}
        <div class="two">${field("Sortie en France", input("release", pre.release, 'type="date"'))}${field("Pays", input("country", pre.country))}</div>
        <div class="two">${field("Scénario", input("writers", pre.writers))}${field("D'après", input("based", pre.based))}</div>
        <div class="two">${field("Musique", input("music", pre.music))}${field("Image", input("photo", pre.photo))}</div>
        <div class="two">${field("Montage", input("editing", pre.editing))}${field("Production", input("studio", pre.studio))}</div>
        ${field("Diffusion", input("platform", pre.platform), "Plateforme ou distributeur")}
        <div class="two">${field("Budget en dollars", input("budget", pre.budget, 'type="number" min="0"'))}${field("Recettes en dollars", input("revenue", pre.revenue, 'type="number" min="0"'))}</div></div></details>`,
    (f) => {
      const n = (v) => (v ? Number(v) : null);
      if (!f.title.trim()) throw new Error("Donne au moins un titre.");
      if ((f.poster && !safeUrl(f.poster)) || (f.backdrop && !safeUrl(f.backdrop))) throw new Error("Les adresses d'images doivent commencer par https://");
      const dup = isNew && all().find((x) => fold(x.title) === fold(f.title.trim()) && x.year === n(f.year));
      if (dup) throw new Error(`« ${dup.title} » est déjà au catalogue.`);
      const count = n(f.seasons) || 0;
      const v = {
        type: f.type, title: f.title.trim(), original: f.original.trim(), by: f.by.trim(), year: n(f.year), endYear: n(f.endYear), runtime: n(f.runtime),
        genres: f.genres.split(",").map((s) => s.trim()).filter(Boolean), overview: f.overview.trim(), poster: f.poster.trim(), backdrop: f.backdrop.trim(),
        release: f.release, budget: n(f.budget), revenue: n(f.revenue),
        cast: f.cast.split("\n").map((l) => { const [who, ...role] = l.split(/\s+:\s+|\s*:\s+/); return { name: who.trim(), role: role.join(" : ").trim() }; }).filter((p) => p.name),
        seasons: Array.from({ length: count }, (_, i) => pre.seasons[i] || { n: i + 1, episodes: null, year: null })
      };
      for (const k of ["writers", "based", "music", "photo", "editing", "studio", "country", "platform"]) v[k] = f[k].trim();
      const id = isNew ? uid() : t.id, me = S.me, at = nowISO();
      S.save(`${me} ${isNew ? "ajoute" : "modifie"} ${v.title}`, (d) => {
        if (isNew) d.titles[id] = Object.assign({ id, marks: {}, addedBy: me, addedAt: at, tmdb: pre.tmdb || null }, v);
        else if (d.titles[id]) Object.assign(d.titles[id], v);
      }, isNew ? "Ajouté au catalogue" : "Fiche modifiée");
      if (isNew) go("/titre/" + id);
    }, isNew ? "Ajouter" : "Enregistrer", true);
  }

  /* ---------- Connexion ---------- */
  const pwInput = (n, ac, focus) => input(n, "", `type="password" autocomplete="${ac}" spellcheck="false" autocapitalize="off" ${focus ? "autofocus" : ""}`);
  const newPw = (n, label, hint) => h`<div class="pw">${field(label, pwInput(n, "new-password"), hint)}${btn("gen", "En générer un", { cls: "text", data: { for: n } })}</div>`;
  const strong = (pw, who) => { const w = S.weak(pw); if (w) throw new Error((who ? who + " : " : "") + w); };
  function tokenSteps() {
    const [owner, rname] = S.repo.split("/");
    const q = new URLSearchParams({ name: "FinitoXD", description: "Modifier le site FinitoXD", target_name: owner, expires_in: "366", contents: "write" });
    return h`<ol class="steps"><li><a href="https://github.com/settings/personal-access-tokens/new?${q}" target="_blank" rel="noopener noreferrer">Créer un jeton sur GitHub</a></li>
      <li>Dans « Repository access », choisis « Only select repositories » puis <b>${rname}</b>, et seulement lui.</li>
      <li>Vérifie que la permission « Contents » est sur « Read and write », puis clique sur « Generate token ».</li><li>Copie le jeton et colle-le ici.</li></ol>
      ${field("Jeton GitHub", input("token", "", 'type="password" autocomplete="off" spellcheck="false"'))}`;
  }
  const busy = (t) => { const b = $("[type=submit]", D); if (b) b.textContent = t; };

  async function loginDialog() {
    let v;
    try { v = await S.vault(); } catch (e) { return toast(e.message, true); }
    if (!v) return setupDialog();
    open("Se connecter", h`${field("Pseudo", input("username", "", 'autocomplete="username" spellcheck="false" autocapitalize="off" autofocus'))}
      ${field("Mot de passe", pwInput("password", "current-password"))}${check("keep", true, "Rester connecté sur cet appareil")}`,
    async (f) => {
      busy("Connexion…");
      try { await S.login(f.username, f.password, !!f.keep); }
      catch (e) { if (e.renew) { renewDialog(f); return false; } throw e; }
      toast("Connecté : " + name(S.me));
    }, "Se connecter");
  }
  function renewDialog(who) {
    open("Renouveler l'accès", h`<p>Ton mot de passe est bon, mais le jeton GitHub du site a expiré. La personne qui a créé le dépôt doit en faire un nouveau. Vos deux mots de passe ne changent pas.</p>${tokenSteps()}`,
      async (f) => {
        if (!f.token.trim()) throw new Error("Colle le nouveau jeton GitHub.");
        busy("Enregistrement…");
        await S.renew(f.token, who.username, who.password, !!who.keep);
        toast("Accès renouvelé pour vous deux");
      }, "Renouveler");
  }
  function setupDialog() {
    open("Première installation", h`<p>À faire une seule fois, par la personne qui a créé le dépôt. Ensuite, vous vous connecterez tous les deux avec un pseudo et un mot de passe.</p>
      <h3>Le jeton du site</h3>${tokenSteps()}
      <h3>Ton compte</h3>${field("Ton pseudo", input("n0", "", 'autocomplete="username" spellcheck="false" maxlength="24"'))}${newPw("p0", "Ton mot de passe", "12 caractères minimum. Pas un mot de passe que tu utilises ailleurs.")}
      <h3>Le compte de ton pote</h3>${field("Son pseudo", input("n1", "", 'autocomplete="off" spellcheck="false" maxlength="24"'))}${newPw("p1", "Son mot de passe", "Note-le pour le lui envoyer en privé. Il pourra le changer dans ses réglages.")}
      ${check("keep", true, "Rester connecté sur cet appareil")}`,
    async (f) => {
      if (!f.token.trim()) throw new Error("Colle le jeton GitHub.");
      const people = [0, 1].map((i) => ({ id: f["n" + i].trim(), pw: f["p" + i] }));
      for (const p of people) {
        if (!/^[\p{L}\p{N}][\p{L}\p{N}_-]{1,23}$/u.test(p.id)) throw new Error("Un pseudo fait 2 à 24 caractères : lettres, chiffres, tiret, sans espace.");
        strong(p.pw, p.id);
      }
      if (fold(people[0].id) === fold(people[1].id)) throw new Error("Il faut deux pseudos différents.");
      if (people[0].pw === people[1].pw) throw new Error("Choisissez deux mots de passe différents.");
      busy("Installation…");
      await S.setup(f.token, people, !!f.keep);
      toast("Site installé. Vos deux comptes sont prêts.");
    }, "Créer les deux comptes", true);
  }
  function passwordDialog(id) {
    const mine = id === S.me;
    open(mine ? "Changer mon mot de passe" : "Nouveau mot de passe pour " + name(id), h`
      ${mine ? field("Mot de passe actuel", pwInput("old", "current-password", true)) : h`<p>À utiliser si ${name(id)} a oublié le sien. Envoie-lui le nouveau en privé.</p>`}
      ${newPw("pw", "Nouveau mot de passe", "12 caractères minimum.")}
      <small>Si l'ancien mot de passe a fuité, supprime aussi le jeton sur GitHub : le site t'en demandera un nouveau à la prochaine connexion.</small>`,
    async (f) => {
      strong(f.pw);
      busy("Enregistrement…");
      if (mine) await S.checkPassword(f.old).catch((e) => { throw new Error(e.status === 0 && /mot de passe/.test(e.message) ? "Le mot de passe actuel est incorrect." : e.message); });
      await S.setPassword(id, f.pw);
      toast("Mot de passe changé");
    });
  }
  function settingsDialog() {
    const o = other();
    open("Réglages", h`${field("Nom affiché", input("name", name(S.me), 'maxlength="24"'))}
      ${field("Clé TMDB", input("tmdb", S.tmdbKey(), 'type="password" autocomplete="off" spellcheck="false"'), h`Gratuite, à demander sur <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer">themoviedb.org</a>. Elle reste dans ce navigateur.`)}
      ${S.demo ? "" : h`<div class="stack">${btn("password", "Changer mon mot de passe", { cls: "text", data: { id: S.me } })}
      ${o ? btn("password", name(o) + " a oublié son mot de passe", { cls: "text", data: { id: o } }) : ""}</div>`}`,
    (f) => {
      const me = S.me, n = f.name.trim() || me;
      S.setTmdbKey(f.tmdb.trim());
      if (n !== name(me)) S.save(`${me} change de nom affiché`, (d) => { if (d.members[me]) d.members[me].name = n; }, "Réglages enregistrés");
      else toast("Réglages enregistrés");
    });
  }

  /* ---------- Actions ---------- */
  const party = (id) => S.db.parties.find((p) => p.id === id);
  const A = {
    close, add: addDialog, login: loginDialog, settings: settingsDialog,
    logout() { S.logout(); go("/"); toast("Déconnecté"); },
    manual: () => titleForm(null, true),
    async pick(d, el) {
      el.disabled = true;
      try { titleForm(await S.tmdbDetails(d.kind, d.id), true); } catch (e) { fail(e.message); el.disabled = false; }
    },
    anim() { S.setAnim(!S.animOn()); render(); const b = $('[data-act="anim"]'); if (b) b.focus({ preventScroll: true }); },
    cinema() { setCinema(!cinema); },
    sound() {
      const on = !audible();
      S.setSound(on); if (on) window.FinitoSound.unlock();
      film(); paintSound();
    },
    goto(d) { close(); go("/titre/" + d.id); },
    edit: (d) => titleForm(title(d.id), false),
    async sync(d) {
      const t = title(d.id);
      toast("Lecture de TMDB…");
      try {
        const n = await S.tmdbDetails(t.tmdb.kind, t.tmdb.id);
        S.save(`Mise à jour de ${t.title}`, (db) => {
          const c = db.titles[d.id]; if (!c) return;
          for (const k of ["seasons", "endYear", "runtime"]) if (n[k] != null) c[k] = n[k];
          for (const k of ["poster", "backdrop", "overview"].concat(EXTRA)) if (!c[k] || !String(c[k]).length) c[k] = n[k] || c[k];
        }, "Fiche actualisée");
      } catch (e) { toast(e.message, true); }
    },
    del(d) {
      const t = title(d.id);
      ask("Supprimer " + t.title + " ?", "La fiche disparaît avec vos deux notes, vos critiques, ses entrées dans le journal et ses watchparties.", "Supprimer", () => {
        S.save(`${S.me} supprime ${t.title}`, (db) => {
          delete db.titles[d.id];
          db.log = db.log.filter((e) => e.titleId !== d.id); db.parties = db.parties.filter((p) => p.titleId !== d.id);
          Object.values(db.members).forEach((m) => { m.favorites = m.favorites.filter((x) => x !== d.id); });
        }, "Supprimé");
        go("/catalogue");
      });
    },
    log: (d) => logDialog(d.id, d.season), review: (d) => reviewDialog(d.id),
    "log-edit": (d) => viewDialog(d.id),
    "log-del"(d) {
      const cur = S.db.log.find((e) => e.id === d.id), duoView = cur.who.length > 1;
      ask("Retirer ce visionnage ?", duoView ? `Il disparaît de ton historique, avec sa note. Il reste dans celui de ${name(other())}.` : "La date et la note de ce visionnage disparaissent.", "Retirer", () => {
        const me = S.me;
        S.save(`${me} retire un visionnage`, (db) => {
          const e = db.log.find((x) => x.id === d.id); if (!e || !e.who.includes(me)) return;
          keepOld(db, e.titleId, me, e.season);
          const had = has(e, me); put1(e, me, null); e.who = e.who.filter((l) => l !== me);
          if (!e.who.length) db.log = db.log.filter((x) => x.id !== e.id);
          if (views(db, e.titleId, me, e.season).some((x) => has(x, me))) follow(db, e.titleId, me, e.season);
          else if (had && views(db, e.titleId, me, e.season).length) setGeneral(db, e.titleId, me, e.season, null);
        }, "Visionnage retiré");
      });
    },
    toggle(d) {
      const t = title(d.id), me = S.me, on = !mark(t, me)[d.k];
      S.save(`${me} : ${t.title}`, (db) => setMark(db, d.id, me, { [d.k]: on }), d.k === "liked" ? (on ? "Coup de cœur ajouté" : "Coup de cœur retiré") : on ? "Ajouté à tes envies" : "Retiré de tes envies");
    },
    fav(d) {
      const me = S.me, cur = S.db.members[me].favorites, on = !cur.includes(d.id);
      if (on && cur.length >= 4) return toast("Tu as déjà quatre favoris. Retires-en un d'abord.", true);
      S.save(`${me} : favoris`, (db) => { const m = db.members[me]; if (!m) return; m.favorites = m.favorites.filter((x) => x !== d.id); if (on) m.favorites.push(d.id); }, on ? "Ajouté à tes favoris" : "Retiré de tes favoris");
    },
    "party-new": (d) => partyDialog(null, d.id), "party-edit": (d) => partyDialog(party(d.id)), "party-done": (d) => partyDone(party(d.id)),
    "party-go"(d) { const me = S.me; S.save(`${me} répond à une watchparty`, (db) => { const p = db.parties.find((x) => x.id === d.id); if (p) p.going[me] = d.v; }, "Réponse enregistrée"); },
    "party-del"(d) { ask("Supprimer cette watchparty ?", "Le titre reste au catalogue.", "Supprimer", () => { S.save("Watchparty supprimée", (db) => { db.parties = db.parties.filter((p) => p.id !== d.id); }, "Watchparty supprimée"); }); },
    type(d) { F.type = d.v; render(); }, genre(d) { Object.assign(F, { genre: d.v, type: "", state: "", q: "" }); $("#q").value = ""; go("/catalogue"); },
    clear() { Object.assign(F, { q: "", type: "", state: "", genre: "", sort: "ajout" }); $("#q").value = ""; render(); },
    password: (d) => passwordDialog(d.id),
    gen(d) { const i = $(`[name="${d.for}"]`, D); i.type = "text"; i.value = S.newPassword(); i.focus(); i.select(); }
  };

  document.addEventListener("click", (e) => {
    if (intro && !e.target.closest(".anim-bar")) { e.preventDefault(); showFilm(); return; }
    const a = e.target.closest("[data-act]");
    if (a) { e.preventDefault(); A[a.dataset.act](a.dataset, a); return; }
    const l = e.target.closest('a[href^="#/"]');
    if (l && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); go(decodeURIComponent(l.getAttribute("href").slice(1)), true); }
  });
  addEventListener("wheel", () => { if (intro) showFilm(); }, { passive: true });
  /* premier clic n'importe où : le navigateur autorise alors le son */
  document.addEventListener("click", () => { if (!window.FinitoSound.ready() && S.soundOn()) { window.FinitoSound.unlock(); paintSound(); } });
  document.addEventListener("keydown", (e) => { awake(); if (cinema && !D.open && (e.key === "Escape" || (intro && ["ArrowDown", "PageDown"].includes(e.key)))) setCinema(false); });
  for (const ev of ["pointermove", "pointerdown", "focusin"]) document.addEventListener(ev, () => { if (cinema) awake(); });
  document.addEventListener("change", (e) => {
    const k = e.target.dataset && e.target.dataset.filter;
    if (k) { F[k] = e.target.value; $("#results").innerHTML = put(results()); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "tmdb-q") { clearTimeout(searchTimer); fail(""); searchTimer = setTimeout(tmdbSearch, 300, e.target.value); }
    if (e.target.id === "q") {
      F.q = e.target.value;
      if (route !== "/catalogue") { route = "/catalogue"; try { history.pushState(null, "", "#/catalogue"); } catch { /* aperçu */ } render(); }
      else $("#results").innerHTML = put(results());
    }
  });
  $("#search").addEventListener("submit", (e) => e.preventDefault());
  document.addEventListener("error", (e) => {
    const im = e.target;
    if (im.tagName !== "IMG") return;
    if (im.dataset.fallback) {
      const p = im.parentElement; p.classList.add("blank"); p.style.setProperty("--h", hue(im.dataset.fallback));
      const b = document.createElement("b"); b.textContent = im.dataset.fallback; im.replaceWith(b);
    } else im.remove();
  }, true);

  /* Étoiles : clic ou glissé, demi-étoiles, flèches du clavier puis Entrée. */
  const starAt = (el, x) => { const r = el.getBoundingClientRect(); return Math.min(5, Math.max(0.5, Math.ceil(((x - r.left) / r.width) * 10) / 2)); };
  const paint = (el, v) => { el.firstElementChild.style.width = v * 20 + "%"; };
  const setStar = (el, v) => { el.dataset.value = v; el.setAttribute("aria-valuenow", v); el.setAttribute("aria-valuetext", v ? num(v) + " sur 5" : "Pas de note"); paint(el, v); };
  const inline = (el) => el.dataset.stars.includes(":");
  document.addEventListener("pointermove", (e) => { const s = e.target.closest && e.target.closest("[data-stars]"); if (s && e.pointerType === "mouse") paint(s, starAt(s, e.clientX)); });
  document.addEventListener("pointerout", (e) => { const s = e.target.closest && e.target.closest("[data-stars]"); if (s && !s.contains(e.relatedTarget)) paint(s, Number(s.dataset.value)); });
  document.addEventListener("click", (e) => {
    const s = e.target.closest("[data-stars]"); if (!s) return;
    let v = starAt(s, e.clientX);
    if (v === Number(s.dataset.saved || s.dataset.value)) v = 0; // recliquer sur sa note la retire
    setStar(s, v); if (inline(s)) rate(s.dataset.stars, v);
  });
  document.addEventListener("keydown", (e) => {
    const s = e.target.closest && e.target.closest("[data-stars]"); if (!s) return;
    const v = Number(s.dataset.value), step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[e.key];
    if (step) { e.preventDefault(); setStar(s, Math.min(5, Math.max(0, v + step))); s.dataset.dirty = "1"; }
    else if (e.key === "Enter" && inline(s) && s.dataset.dirty) { e.preventDefault(); delete s.dataset.dirty; rate(s.dataset.stars, v); }
  });
  document.addEventListener("focusout", (e) => { const s = e.target.closest && e.target.closest("[data-stars]"); if (s && inline(s) && s.dataset.dirty && s.isConnected) { delete s.dataset.dirty; rate(s.dataset.stars, Number(s.dataset.value)); } });

  addEventListener("beforeunload", (e) => { if (S.pending && !S.demo) e.preventDefault(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !D.open) S.refresh().catch(() => {}); });

  S.onchange = render;
  S.ontoast = toast;
  S.start().catch((e) => { render(); toast(e.message, true); });
})();
