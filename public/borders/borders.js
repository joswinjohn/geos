// Borders: you're given a country and name every country it shares a land border with.
// Five countries a game. Each scores right guesses ÷ all guesses, as 0–100 points, so a game is out of 500.
// The map code (view, fly-to, pan and zoom) follows quiz/quiz.js.
(() => {
  'use strict';

  // ───────────────────────── Helpers ─────────────────────────
  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;
  const TAU = 2 * Math.PI;
  const LAT_LIMIT = 84;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clampLat = (lat) => clamp(lat, -89.5, 89.5);
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (clampLat(lat) * RAD) / 2));
  const invMerc = (y) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * DEG;
  const Y_MAX = merc(LAT_LIMIT);
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60), r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  };
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // The same answer rules as the other games (quiz/quiz.js).
  function normalize(s) {
    return String(s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[.,'’‘`´"()\-–—_/]/g, ' ')
      .replace(/\bst\b/g, 'saint')
      .replace(/\bste\b/g, 'sainte')
      .replace(/^\s*the\s+/, '')
      .replace(/\s+/g, '');
  }
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const typoTolerance = (a) => (a.length >= 10 ? 2 : a.length >= 5 ? 1 : 0);

  // ───────────────────────── Data ─────────────────────────
  const GAME_COUNT = 5;
  const MIN_NEIGHBOURS = 2; // countries with fewer are never asked (they are still answers)
  const KEYS = { best: 'geos.borders.best' };

  const topo = window.WORLD_TOPO;
  const geoms = topo.objects.countries.geometries;
  const features = topojson.feature(topo, topo.objects.countries).features;
  const topoLo = window.WORLD_TOPO_LO;
  const featuresLo = topoLo ? topojson.feature(topoLo, topoLo.objects.countries).features : features;

  const entries = window.CAPITALS.map((d) => ({ c: d.c, cont: d.cont, id: d.id, mapName: d.mapName, ll: d.ll }));
  // Israel isn't in the other games' country list, but Borders includes it.
  entries.push({ c: 'Israel', cont: 'Asia', id: '376', ll: [35.0, 31.5] });
  const byName = new Map(entries.map((e) => [e.c, e]));
  // Map shapes that are drawn as part of a country: Somaliland is part of Somalia, Northern Cyprus of Cyprus.
  const PART_OF = { Somaliland: 'Somalia', 'N. Cyprus': 'Cyprus' };
  const ownerOf = features.map((f) => {
    const name = f.properties.name;
    if (PART_OF[name]) return byName.get(PART_OF[name]) || null;
    return entries.find((e) => (e.mapName ? name === e.mapName : f.id === e.id)) || null;
  });

  // Neighbours: countries whose shapes share an edge in the map, plus borders too small for it to show.
  const EXTRA_BORDERS = [
    ['Botswana', 'Zambia'],   // a few hundred metres at Kazungula, on the Zambezi
    ['Morocco', 'Spain'],     // Ceuta and Melilla
  ];
  // Answers that count neither way: they're arguable, or not in Geos's list of countries.
  const ARGUABLE = [
    ['Spain', 'United Kingdom'],  // Gibraltar is a British overseas territory, not part of the UK
    ['France', 'Netherlands'],    // Saint Martin: the Dutch half is a country of the Kingdom, not the Netherlands
  ];
  const NOT_COUNTED = {
    westernsahara: 'Western Sahara', somaliland: 'Somaliland', hongkong: 'Hong Kong',
    macau: 'Macau', macao: 'Macau', gibraltar: 'Gibraltar', northerncyprus: 'Northern Cyprus',
    frenchguiana: 'French Guiana', greenland: 'Greenland', puertorico: 'Puerto Rico',
  };

  for (const e of entries) e.neighbours = new Set();
  topojson.neighbors(geoms).forEach((list, i) => {
    const a = ownerOf[i];
    if (!a) return;
    for (const j of list) {
      const b = ownerOf[j];
      if (b && b !== a) { a.neighbours.add(b); b.neighbours.add(a); }
    }
  });
  for (const [x, y] of EXTRA_BORDERS) {
    const a = byName.get(x), b = byName.get(y);
    if (a && b) { a.neighbours.add(b); b.neighbours.add(a); }
  }
  const arguable = (a, b) => ARGUABLE.some(([x, y]) => (x === a.c && y === b.c) || (x === b.c && y === a.c));

  // Accepted names for each country (data/country-names.js has the short and older names).
  const answerOwner = new Map(); // normalized answer → entry
  for (const e of entries) {
    e.answers = [e.c, ...((window.COUNTRY_ALT || {})[e.c] || [])].map(normalize);
    for (const a of e.answers) if (!answerOwner.has(a)) answerOwner.set(a, e);
  }

  // Shapes: each country's own outline plus the parts drawn with it. The largest piece frames the map.
  const shapes = features.map((f, i) => ({ f, lo: featuresLo[i] || f, b: d3.geoBounds(f), e: ownerOf[i] }));
  function largestPolygon(f) {
    const g = f.geometry;
    if (g.type !== 'MultiPolygon') return f;
    let best = null, bestA = -1;
    for (const coordinates of g.coordinates) {
      const poly = { type: 'Polygon', coordinates };
      const a = d3.geoArea(poly);
      if (a > bestA) { bestA = a; best = poly; }
    }
    return best;
  }
  for (const s of shapes) {
    if (!s.e || PART_OF[s.f.properties.name]) continue;
    s.e.main = largestPolygon(s.f);
  }
  const askable = entries.filter((e) => e.neighbours.size >= MIN_NEIGHBOURS && e.main);

  // ───────────────────────── DOM ─────────────────────────
  const canvas = $('map');
  const ctx = canvas.getContext('2d');
  const el = {
    topbar: $('topbar'), hud: $('hud'), modeTag: $('modeTag'), menuBtn: $('menuBtn'), themeBtn: $('themeBtn'),
    panel: $('panel'), countryName: $('countryName'), promptLabel: $('promptLabel'), tally: $('roundTally'),
    form: $('guessForm'), guess: $('guess'), submitBtn: $('submitBtn'), giveUpBtn: $('giveUpBtn'), nextBtn: $('nextBtn'),
    feedback: $('feedback'), menu: $('menu'), hoverTip: $('hoverTip'), results: $('results'), mapControls: $('mapControls'),
    progNum: $('progNum'), progTotal: $('progTotal'), bar: $('bar'), hudScore: $('hudScore'), timer: $('timer'),
  };

  // ───────────────────────── Theme ─────────────────────────
  let pal = {};
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    pal = {
      ocean: v('--map-ocean'), grat: v('--map-grat'), land: v('--map-land'), other: v('--map-other'),
      border: v('--map-border'), target: v('--map-target'), targetStroke: v('--map-target-stroke'),
      correct: v('--map-correct'), missed: v('--map-missed'), good: v('--good'), bad: v('--bad'),
      text: v('--text'), surface: v('--surface'), muted: v('--muted'), display: v('--font-display') || 'serif',
    };
  }
  function setTheme(t, persist) {
    document.documentElement.setAttribute('data-theme', t);
    el.themeBtn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === 'dark' ? '#0e1823' : '#d6e4ec';
    if (persist) store.set('geos.theme', t);
    readPalette();
    requestRender();
  }
  el.themeBtn.addEventListener('click', () => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (store.get('geos.theme', null) == null) setTheme(e.matches ? 'dark' : 'light', false);
  });

  // ───────────────────────── Map view ─────────────────────────
  const projection = d3.geoMercator().precision(0);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule10();
  const LO_DETAIL_BELOW = 2.5;
  let W = 0, H = 0, dpr = 1;
  let view = { x: 10 * RAD, y: merc(20), k: 200 };
  let anchor = { x: 0, y: 0 };
  let avail = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const kMin = () => W / TAU;
  const kMax = () => Math.min(W, H) / (0.6 * RAD);

  function clampView(v) {
    const k = clamp(v.k, kMin(), kMax());
    let y = v.y;
    const above = anchor.y / k, below = (H - anchor.y) / k;
    if (above + below >= 2 * Y_MAX) y = (below - above) / 2;
    else if (y + above > Y_MAX) y = Y_MAX - above;
    else if (y - below < -Y_MAX) y = -Y_MAX + below;
    const x = ((v.x + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return { x, y, k };
  }
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const top = el.topbar.getBoundingClientRect().bottom + 10;
    let bottom = H - 12;
    if (!el.panel.hidden) bottom = el.panel.getBoundingClientRect().top - 12;
    let left = 12, right = W - 12;
    if (!el.mapControls.hidden && W > 760) right = el.mapControls.getBoundingClientRect().left - 8;
    if (!el.results.hidden && W >= 900) right = Math.min(right, el.results.querySelector('.sheet').getBoundingClientRect().left - 12);
    avail = { x0: left, y0: top, x1: Math.max(left + 50, right), y1: Math.max(top + 50, bottom) };
    anchor = { x: (avail.x0 + avail.x1) / 2, y: (avail.y0 + avail.y1) / 2 };
    view = clampView(view);
    requestRender();
  }
  function viewForBounds(b, fill = 0.9) {
    let [[x0, y0], [x1, y1]] = b;
    if (x1 < x0) x1 += 360;
    const w = Math.max((x1 - x0) * RAD, 1e-4);
    const h = Math.max(merc(Math.min(y1, LAT_LIMIT)) - merc(Math.max(y0, -LAT_LIMIT)), 1e-4);
    const aw = avail.x1 - avail.x0, ah = avail.y1 - avail.y0;
    const k = Math.min((aw * fill) / w, (ah * fill) / h);
    return clampView({ x: ((x0 + x1) / 2) * RAD, y: (merc(Math.min(y1, LAT_LIMIT)) + merc(Math.max(y0, -LAT_LIMIT))) / 2, k });
  }
  const WORLD = [[-170, -56], [190, 78]];
  // The country asked, with room around it; once neighbours show, the country and those neighbours.
  function viewForCountry(e, shown = []) {
    const geom = (m) => (m.type === 'Feature' ? m.geometry : m);
    const b = shown.length
      ? d3.geoBounds({ type: 'GeometryCollection', geometries: [e, ...shown].map((x) => geom(x.main)) })
      : d3.geoBounds(e.main);
    let [[x0, y0], [x1, y1]] = b;
    if (x1 < x0) x1 += 360;
    const f = shown.length ? 0.15 : 0.9;
    const padX = Math.max((x1 - x0) * f, shown.length ? 2 : 7), padY = Math.max((y1 - y0) * f, shown.length ? 1.5 : 5);
    return viewForBounds([[x0 - padX, Math.max(y0 - padY, -80)], [x1 + padX, Math.min(y1 + padY, 82)]], 1);
  }
  const shownNeighbours = (r) => [...r.named, ...r.revealed].filter((n) => n.main);
  const viewForRound = (r) => viewForCountry(r.country, shownNeighbours(r));
  // Zoom out to take in a neighbour that has just appeared, unless all of it is already on screen.
  function keepInView(n) {
    applyProjection();
    let [[x0, y0], [x1, y1]] = d3.geoBounds(n.main);
    if (x1 < x0) x1 += 360;
    const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map((c) => projection(c));
    const off = (p) => !p || p[0] < avail.x0 || p[0] > avail.x1 || p[1] < avail.y0 || p[1] > avail.y1;
    if (corners.some(off)) flyTo(viewForRound(game.round));
  }

  let flight = 0;
  function cancelFlight() { if (flight) cancelAnimationFrame(flight); flight = 0; }
  function flyTo(target) {
    cancelFlight();
    setHover(null);
    const s = view;
    let tx = target.x;
    while (tx - s.x > Math.PI) tx -= TAU;
    while (tx - s.x < -Math.PI) tx += TAU;
    const interp = d3.interpolateZoom([s.x, s.y, W / s.k], [tx, target.y, W / target.k]);
    const dur = reduceMotion.matches ? 0 : clamp((interp.duration || 0) * 0.75, 500, 1500);
    if (!dur) { view = clampView({ x: tx, y: target.y, k: target.k }); requestRender(); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const [x, y, w] = interp(d3.easeCubicInOut(t));
      view = { x, y, k: Math.max(W / w, kMin()) };
      render();
      if (t < 1) flight = requestAnimationFrame(step);
      else { flight = 0; view = clampView(view); render(); }
    };
    flight = requestAnimationFrame(step);
  }

  // ── Rendering ──
  let renderQueued = false;
  function requestRender() {
    if (renderQueued || flight) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; render(); });
  }
  function overlaps(b, lonL, lonR) {
    let a0 = b[0][0], a1 = b[1][0];
    if (a1 < a0) a1 += 360;
    for (let n = -2; n <= 2; n++) if (a0 + 360 * n <= lonR && a1 + 360 * n >= lonL) return true;
    return false;
  }
  function applyProjection() {
    projection.rotate([-view.x * DEG, 0]).center([0, invMerc(view.y)]).scale(view.k).translate([anchor.x, anchor.y]);
  }
  // How each country is drawn in the round being played.
  function styleOf(e) {
    if (!e) return 'other';
    const r = game.round;
    if (!r) return 'land';
    if (e === r.country) return 'target';
    if (r.named.has(e)) return 'correct';
    if (r.revealed.has(e)) return 'missed';
    return 'land';
  }
  function render() {
    const { x, y, k } = view;
    applyProjection();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.ocean;
    ctx.fillRect(0, 0, W, H);
    // During a round the country floats in empty space: no grid, no other land.
    const r = game.round;
    if (!r) {
      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = pal.grat;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const lonL = (x - anchor.x / k) * DEG, lonR = (x + (W - anchor.x) / k) * DEG;
    const latT = invMerc(y + anchor.y / k), latB = invMerc(y - (H - anchor.y) / k);
    const wrapAll = lonR - lonL >= 360;
    const groups = { other: [], land: [], correct: [], missed: [], target: [] };
    for (const s of shapes) {
      if (s.b[1][1] < latB || s.b[0][1] > latT) continue;
      if (!wrapAll && !overlaps(s.b, lonL, lonR)) continue;
      const st = styleOf(s.e);
      if (r && (st === 'land' || st === 'other')) continue;
      groups[st].push(s);
    }
    const zoomRatio = k / kMin();
    const geo = zoomRatio < LO_DETAIL_BELOW ? 'lo' : 'f';
    const lw = clamp(0.45 + Math.log2(zoomRatio) * 0.14, 0.45, 1.3);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const key of ['other', 'land', 'correct', 'missed', 'target']) {
      const g = groups[key];
      if (!g.length) continue;
      ctx.beginPath();
      for (const s of g) path(s[geo]);
      ctx.fillStyle = pal[key];
      ctx.fill();
      ctx.strokeStyle = key === 'target' ? pal.targetStroke : pal.border;
      ctx.lineWidth = key === 'target' ? lw + 0.9 : lw;
      ctx.stroke();
    }
    // The country under the pointer: outlined, with its name in the card beside the pointer.
    if (hover) {
      ctx.beginPath();
      for (const s of groupsOf(hover)) path(s[geo]);
      ctx.strokeStyle = pal.text;
      ctx.lineWidth = lw + 1.2;
      ctx.stroke();
    }
  }
  // ── Hover card: the name of a country on the map (the country asked, or a neighbour shown) ──
  let hover = null;
  const groupsOf = (e) => shapes.filter((s) => s.e === e);
  function countryAt(px, py) {
    const r = game.round;
    if (!r) return null;
    applyProjection();
    const ll = projection.invert([px, py]);
    if (!ll) return null;
    for (const s of shapes) {
      if (!s.e) continue;
      const st = styleOf(s.e);
      if (st === 'land' || st === 'other') continue;
      if (ll[1] < s.b[0][1] || ll[1] > s.b[1][1] || !overlaps(s.b, ll[0], ll[0])) continue;
      if (d3.geoContains(s.f, ll)) return s.e;
    }
    return null;
  }
  function setHover(e) {
    if (e === hover) return;
    hover = e;
    const tip = el.hoverTip;
    if (e) {
      const st = styleOf(e);
      tip.querySelector('.ht-country').textContent = e.cont;
      tip.querySelector('.ht-cap').textContent = e.c;
      tip.dataset.status = st === 'correct' ? 'good' : st === 'missed' ? 'bad' : 'later';
      tip.hidden = false;
    } else {
      tip.hidden = true;
    }
    requestRender();
  }
  function updateHover(px, py) {
    if (pointers.size || flight) { setHover(null); return; }
    const e = countryAt(px, py);
    setHover(e);
    if (!e) return;
    const tip = el.hoverTip;
    const gap = 14;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const x = px + gap + w > W - 8 ? px - gap - w : px + gap;
    const y = clamp(py + gap + h > H - 8 ? py - gap - h : py + gap, 8, H - h - 8);
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  // ── Pan / zoom ──
  const pointers = new Map();
  let lastPinch = null;
  function zoomAround(px, py, factor) {
    const k1 = clamp(view.k * factor, kMin(), kMax());
    const mx = view.x + (px - anchor.x) / view.k;
    const my = view.y - (py - anchor.y) / view.k;
    view = clampView({ x: mx - (px - anchor.x) / k1, y: my + (py - anchor.y) / k1, k: k1 });
    requestRender();
  }
  function panBy(dx, dy) {
    view = clampView({ x: view.x - dx / view.k, y: view.y + dy / view.k, k: view.k });
    requestRender();
  }
  const pinchInfo = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  let press = null; // a press that hasn't moved: a tap shows the hover card on touch screens
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    setHover(null);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    press = pointers.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    cancelFlight();
    canvas.classList.add('dragging');
    if (pointers.size === 2) lastPinch = pinchInfo();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') updateHover(e.clientX, e.clientY);
      return;
    }
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) press = null;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 1) panBy(dx, dy);
    else if (pointers.size === 2 && lastPinch) {
      const cur = pinchInfo();
      panBy(cur.x - lastPinch.x, cur.y - lastPinch.y);
      if (lastPinch.d > 0) zoomAround(cur.x, cur.y, cur.d / lastPinch.d);
      lastPinch = cur;
    }
  });
  const endPointer = (e) => {
    const tap = e.type === 'pointerup' && press && press.id === e.pointerId;
    press = null;
    pointers.delete(e.pointerId);
    if (tap) updateHover(e.clientX, e.clientY);
    if (pointers.size < 2) lastPinch = null;
    if (!pointers.size) canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') setHover(null); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelFlight();
    const unit = e.deltaMode === 1 ? 0.05 : e.deltaMode === 2 ? 1 : 0.0018;
    zoomAround(e.clientX, e.clientY, Math.exp(-e.deltaY * unit));
    updateHover(e.clientX, e.clientY);
  }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { cancelFlight(); zoomAround(e.clientX, e.clientY, 2); });
  $('zoomIn').addEventListener('click', () => { cancelFlight(); zoomAround(anchor.x, anchor.y, 1.6); });
  $('zoomOut').addEventListener('click', () => { cancelFlight(); zoomAround(anchor.x, anchor.y, 1 / 1.6); });
  $('recenter').addEventListener('click', () => flyTo(game.round ? viewForRound(game.round) : viewForBounds(WORLD, 1)));

  // ───────────────────────── Game ─────────────────────────
  // round: { country, named: Set, revealed: Set (given up), wrong: Set, right: n, guesses: n, done: bool }
  const game = { phase: 'menu', countries: [], index: 0, rounds: [], round: null, t0: 0, elapsed: 0 };
  let clock = 0;

  const points = (r) => (r.guesses ? Math.round((100 * r.right) / r.guesses) : 0);
  const total = () => game.rounds.reduce((n, r) => n + (r.done ? points(r) : 0), 0);

  function startGame() {
    game.countries = shuffle(askable.slice()).slice(0, GAME_COUNT);
    game.index = 0;
    game.rounds = [];
    game.phase = 'playing';
    game.t0 = performance.now();
    game.elapsed = 0;
    el.menu.hidden = true;
    el.results.hidden = true;
    el.panel.hidden = false;
    el.hud.hidden = false;
    el.modeTag.hidden = false;
    el.menuBtn.hidden = false;
    el.progTotal.textContent = GAME_COUNT;
    clearInterval(clock);
    clock = setInterval(tick, 500);
    startRound();
  }
  function startRound() {
    const country = game.countries[game.index];
    game.round = { country, named: new Set(), revealed: new Set(), wrong: new Set(), right: 0, guesses: 0, done: false };
    game.rounds.push(game.round);
    el.countryName.textContent = country.c;
    el.countryName.classList.remove('swap');
    void el.countryName.offsetWidth;
    el.countryName.classList.add('swap');
    el.promptLabel.textContent = `Country ${game.index + 1} of ${GAME_COUNT} · name every country that borders`;
    el.guess.value = '';
    el.guess.disabled = false;
    el.submitBtn.hidden = false;
    el.giveUpBtn.hidden = false;
    el.nextBtn.hidden = true;
    setFeedback('', '');
    updateHud();
    layout();
    flyTo(viewForCountry(country));
    el.guess.focus({ preventScroll: true });
  }
  function updateHud() {
    const r = game.round;
    el.progNum.textContent = Math.min(game.index + 1, GAME_COUNT);
    el.bar.style.width = `${(100 * game.rounds.filter((x) => x.done).length) / GAME_COUNT}%`;
    el.hudScore.textContent = total();
    if (!r) { el.tally.textContent = ''; return; }
    el.tally.innerHTML = `<b>${r.named.size}</b> of ${r.country.neighbours.size} named · ${r.right}/${r.guesses} right` +
      (r.done ? ` · <b>${points(r)}</b> points` : '');
  }
  function tick() {
    if (game.phase !== 'playing') return;
    game.elapsed = performance.now() - game.t0;
    el.timer.textContent = fmtTime(game.elapsed);
  }
  function setFeedback(html, cls) {
    el.feedback.innerHTML = html;
    el.feedback.className = `feedback ${cls || ''}`;
  }

  // ── Guessing ──
  // Every guess, right or wrong, is judged when Enter is pressed: nothing is accepted while typing.
  const openNeighbour = (r, norm) => [...r.country.neighbours].find((n) => !r.named.has(n) && !r.revealed.has(n) && n.answers.includes(norm));

  // typo: what was typed, when it was a typo of the name (shown as "Germany (you put Germny)").
  function accept(n, typo) {
    const r = game.round;
    r.named.add(n);
    r.right++;
    r.guesses++;
    el.guess.value = '';
    const left = r.country.neighbours.size - r.named.size;
    r.lastTypo = typo ? `${n.c} (you put ${typo})` : null;
    const youPut = typo ? ` <span class="you-put">(you put ${escapeHtml(typo)})</span>` : '';
    setFeedback(`<strong>✓ ${escapeHtml(n.c)}</strong>${youPut}${left ? ` ${left} to go.` : ''}`, 'good');
    if (!left) finishRound(false);
    else { updateHud(); requestRender(); keepInView(n); }
  }
  el.guess.addEventListener('input', () => el.guess.classList.remove('shake'));

  // Once a country is done, Enter moves on.
  el.guess.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && game.phase === 'playing' && game.round && game.round.done) { ev.preventDefault(); next(); }
  });
  el.form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const r = game.round;
    if (game.phase !== 'playing' || !r) return;
    if (r.done) { next(); return; }
    const typed = normalize(el.guess.value);
    if (!typed) return;
    judge(typed);
  });

  function judge(typed) {
    const r = game.round;
    const country = r.country;
    const done = () => { el.guess.value = ''; updateHud(); requestRender(); };
    // 1. A neighbour, exactly or with a small typo.
    let n = openNeighbour(r, typed);
    const exact = !!n;
    if (!n && !answerOwner.has(typed)) {
      const open = [...country.neighbours].filter((x) => !r.named.has(x) && !r.revealed.has(x));
      let best = Infinity;
      for (const x of open) for (const a of x.answers) {
        const d = levenshtein(typed, a);
        if (d <= typoTolerance(a) && d < best) { best = d; n = x; }
      }
    }
    if (n) {
      const raw = el.guess.value.trim();
      accept(n, exact ? null : raw.charAt(0).toUpperCase() + raw.slice(1));
      return;
    }
    // 2. Not a country Geos knows: doesn't count.
    if (NOT_COUNTED[typed]) {
      setFeedback(`${escapeHtml(NOT_COUNTED[typed])} isn't one of the countries in Geos, so it doesn't count either way.`, 'info');
      done();
      return;
    }
    // 3. Some other country, exactly or with a small typo.
    let other = answerOwner.get(typed) || null;
    if (!other) {
      let best = Infinity;
      for (const [a, e] of answerOwner) {
        const d = levenshtein(typed, a);
        if (d <= typoTolerance(a) && d < best) { best = d; other = e; }
      }
    }
    if (!other) {
      setFeedback(`<strong>${escapeHtml(el.guess.value.trim())}</strong> isn't a country we know. It doesn't count.`, 'info');
      el.guess.classList.add('shake');
      return;
    }
    if (other === country) { setFeedback(`That's ${escapeHtml(country.c)} itself. It doesn't count.`, 'info'); done(); return; }
    if (r.named.has(other)) { setFeedback(`You've already named ${escapeHtml(other.c)}.`, 'info'); done(); return; }
    if (r.wrong.has(other)) { setFeedback(`You've already guessed ${escapeHtml(other.c)}. It only counts once.`, 'info'); done(); return; }
    if (arguable(country, other)) {
      setFeedback(`${escapeHtml(other.c)} only borders ${escapeHtml(country.c)} through ${country.c === 'Spain' || other.c === 'Spain' ? 'Gibraltar' : 'Saint Martin, in the Caribbean'}, so it doesn't count either way.`, 'info');
      done();
      return;
    }
    r.wrong.add(other);
    r.guesses++;
    setFeedback(`<strong>✗ ${escapeHtml(other.c)}</strong> doesn't border ${escapeHtml(country.c)}.`, 'bad');
    el.guess.classList.add('shake');
    done();
  }

  function finishRound(gaveUp) {
    const r = game.round;
    r.done = true;
    if (gaveUp) {
      // Each neighbour you didn't name counts as a wrong guess.
      for (const n of r.country.neighbours) if (!r.named.has(n)) { r.revealed.add(n); r.guesses++; }
    }
    const pts = points(r);
    const last = game.index === GAME_COUNT - 1;
    const missed = [...r.revealed].map((n) => escapeHtml(n.c));
    setFeedback(
      (gaveUp
        ? `<strong>${r.right}/${r.guesses}: ${pts} points.</strong> You missed ${missed.join(', ')}.`
        : `<strong>All ${r.country.neighbours.size} named! ${r.right}/${r.guesses}: ${pts} points.</strong>${r.lastTypo ? ` <span class="you-put">${escapeHtml(r.lastTypo)}</span>` : ''}`) +
      `<span class="note">Press Enter for ${last ? 'your results' : 'the next country'}.</span>`,
      gaveUp ? 'bad' : 'good');
    el.giveUpBtn.hidden = true;
    el.submitBtn.hidden = true;
    el.nextBtn.hidden = false;
    el.nextBtn.innerHTML = last ? 'See results <span aria-hidden="true">→</span>' : 'Next country <span aria-hidden="true">→</span>';
    el.guess.value = '';
    updateHud();
    requestRender();
    flyTo(viewForRound(r));
    el.guess.focus({ preventScroll: true });
  }
  function next() {
    if (game.index < GAME_COUNT - 1) { game.index++; startRound(); }
    else showResults();
  }
  el.giveUpBtn.addEventListener('click', () => {
    const r = game.round;
    if (game.phase !== 'playing' || !r || r.done) return;
    finishRound(true);
  });
  el.nextBtn.addEventListener('click', next);

  // ── Results ──
  function showResults() {
    tick();
    game.phase = 'done';
    clearInterval(clock);
    const score = total();
    const right = game.rounds.reduce((n, r) => n + r.right, 0);
    const guesses = game.rounds.reduce((n, r) => n + r.guesses, 0);
    const best = store.get(KEYS.best, null);
    const isBest = !best || score > best.score || (score === best.score && game.elapsed < best.time);
    if (isBest) store.set(KEYS.best, { score, time: Math.round(game.elapsed), date: Date.now() });
    const shown = isBest ? { score, time: game.elapsed } : best;
    $('resScore').textContent = score;
    $('resPct').textContent = guesses ? `${Math.round((100 * right) / guesses)}%` : '–';
    $('resTime').textContent = fmtTime(game.elapsed);
    $('resBest').textContent = shown ? `${shown.score}` : '–';
    $('newBest').hidden = !(isBest && best);
    $('resultsTitle').textContent = score >= 450 ? 'Superb.' : score >= 350 ? 'Well done.' : score >= 200 ? 'Not bad.' : 'Finished';
    $('roundList').innerHTML = game.rounds.map((r) => {
      const missed = r.revealed.size ? ` <small>missed ${[...r.revealed].map((n) => escapeHtml(n.c)).join(', ')}</small>` : '';
      return `<li><span>${escapeHtml(r.country.c)}${missed}</span><span>${r.right}/${r.guesses} · <b>${points(r)}</b></span></li>`;
    }).join('');
    el.panel.hidden = true;
    el.results.hidden = false;
    game.round = null;
    updateHud();
    layout();
    flyTo(viewForBounds(WORLD, 1));
    $('againBtn').focus({ preventScroll: true });
  }
  $('againBtn').addEventListener('click', startGame);
  $('homeBtn').addEventListener('click', () => { window.location.href = '../index.html'; });

  // ── Menu ──
  function showMenu() {
    game.phase = 'menu';
    game.round = null;
    clearInterval(clock);
    el.panel.hidden = true;
    el.results.hidden = true;
    el.hud.hidden = true;
    el.modeTag.hidden = true;
    el.menuBtn.hidden = true;
    el.menu.hidden = false;
    const best = store.get(KEYS.best, null);
    $('menuBest').textContent = best ? `Best: ${best.score} / 500 · ${fmtTime(best.time)}` : 'Not played yet';
    layout();
    flyTo(viewForBounds(WORLD, 1));
    $('startBtn').focus({ preventScroll: true });
  }
  const midGame = () => game.phase === 'playing' && game.rounds.some((r) => r.guesses);
  el.menuBtn.addEventListener('click', () => {
    if (midGame() && !window.confirm('Leave this game? Your score so far will be lost.')) return;
    showMenu();
  });
  $('homeLink').addEventListener('click', (e) => {
    if (midGame() && !window.confirm('Leave this game? Your score so far will be lost.')) e.preventDefault();
  });
  $('startBtn').addEventListener('click', startGame);

  $('fineText').textContent = `${askable.length} countries with at least ${MIN_NEIGHBOURS} land neighbours can come up; any of the ${entries.length} countries can be an answer. Drag to pan the map, scroll to zoom.`;

  // ── Start ──
  readPalette();
  setTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
  window.addEventListener('resize', layout);
  layout();
  view = viewForBounds(WORLD, 1);
  showMenu();
  if (document.fonts) document.fonts.ready.then(requestRender);
})();
