(() => {
  'use strict';

  // ───────────────────────── Helpers ─────────────────────────
  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;
  const TAU = 2 * Math.PI;
  const LAT_LIMIT = 84;
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (clampLat(lat) * RAD) / 2));
  const invMerc = (y) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * DEG;
  const Y_MAX = Math.log(Math.tan(Math.PI / 4 + (LAT_LIMIT * RAD) / 2));
  function clampLat(lat) { return Math.max(-89.5, Math.min(89.5, lat)); }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  };
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Answer normalisation: strip accents/punctuation, unify "St." → "saint", ignore spaces.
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
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  // ───────────────────────── Data ─────────────────────────
  const MODES = [
    { key: 'world', name: 'The World', cont: null, bbox: [[-168, -50], [188, 72]] },
    { key: 'africa', name: 'Africa', cont: 'Africa', bbox: [[-25, -36], [58, 38]] },
    { key: 'asia', name: 'Asia', cont: 'Asia', bbox: [[26, -11], [146, 55]] },
    { key: 'europe', name: 'Europe', cont: 'Europe', bbox: [[-24, 34], [45, 71]] },
    { key: 'north-america', name: 'North America', cont: 'North America', bbox: [[-168, 7], [-52, 72]] },
    { key: 'south-america', name: 'South America', cont: 'South America', bbox: [[-82, -56], [-34, 13]] },
    { key: 'oceania', name: 'Oceania', cont: 'Oceania', bbox: [[112, -48], [192, 16]] },
    // Sub-regions: `sub` matches the entries' `sub` field.
    { key: 'north-africa', name: 'North Africa', cont: 'Africa', sub: 'North Africa', bbox: [[-18, 8], [40, 38]] },
    { key: 'west-africa', name: 'West Africa', cont: 'Africa', sub: 'West Africa', bbox: [[-26, 3], [17, 28]] },
    { key: 'central-africa', name: 'Central Africa', cont: 'Africa', sub: 'Central Africa', bbox: [[5, -18.5], [32, 23.5]] },
    { key: 'east-africa', name: 'East Africa', cont: 'Africa', sub: 'East Africa', bbox: [[23, -21], [59, 18.5]] },
    { key: 'southern-africa', name: 'Southern Africa', cont: 'Africa', sub: 'Southern Africa', bbox: [[11, -35], [51, -8]] },
    { key: 'western-europe', name: 'Western Europe', cont: 'Europe', sub: 'Western Europe', bbox: [[-25, 34], [35, 71]] },
    { key: 'eastern-europe', name: 'Eastern Europe', cont: 'Europe', sub: 'Eastern Europe', bbox: [[12, 39], [50, 66]] },
    { key: 'east-asia', name: 'East & Southeast Asia', cont: 'Asia', sub: 'East & Southeast Asia', bbox: [[73, -11], [146, 54]] },
    { key: 'south-asia', name: 'South & Central Asia', cont: 'Asia', sub: 'South & Central Asia', bbox: [[46, -1], [93, 56]] },
    { key: 'west-asia', name: 'Western Asia', cont: 'Asia', sub: 'Western Asia', bbox: [[25, 12], [64, 44]] },
  ];
  const inMode = (m, e) => (m.sub ? e.sub === m.sub : !m.cont || e.cont === m.cont);

  const topo = window.WORLD_TOPO;
  const features = topojson.feature(topo, topo.objects.countries).features;
  // Simplified geometry for zoomed-out views (same feature order as the detailed map).
  const topoLo = window.WORLD_TOPO_LO;
  const featuresLo = topoLo ? topojson.feature(topoLo, topoLo.objects.countries).features : features;
  const LO_DETAIL_BELOW = 2.5; // use simplified shapes while zoomed out less than this × the world view
  const graticule = d3.geoGraticule10();

  const entries = window.CAPITALS.map((d) => ({ ...d }));
  const entryByFeature = new Map();
  const capitalOwner = new Map(); // normalized capital → entry (for "that's the capital of …")
  for (const e of entries) {
    const f = features.find((ft) => (e.mapName ? ft.properties.name === e.mapName : ft.id === e.id)) || null;
    e.feature = f;
    if (f) entryByFeature.set(f, e);
    e.area = f ? d3.geoArea(f) : 0;
    e.answers = [e.cap, ...(e.alt || [])].map(normalize);
    e.display = e.display || e.cap;
    for (const a of e.answers) if (!capitalOwner.has(a)) capitalOwner.set(a, e);
  }
  const shapes = features.map((f, i) => ({ f, lo: featuresLo[i] || f, b: d3.geoBounds(f), e: entryByFeature.get(f) || null }));
  const shapeOf = new Map(shapes.filter((s) => s.e).map((s) => [s.e, s]));
  const entriesFor = (mode) => entries.filter((e) => inMode(mode, e));

  // ───────────────────────── Elements ─────────────────────────
  const canvas = $('map');
  const ctx = canvas.getContext('2d');
  const el = {
    topbar: $('topbar'), hud: $('hud'), modeTag: $('modeTag'), menuBtn: $('menuBtn'), themeBtn: $('themeBtn'),
    progNum: $('progNum'), progTotal: $('progTotal'), bar: $('bar'),
    scoreCorrect: $('scoreCorrect'), scoreMissed: $('scoreMissed'), timer: $('timer'),
    panel: $('panel'), countryName: $('countryName'), form: $('guessForm'), guess: $('guess'),
    submitBtn: $('submitBtn'), skipBtn: $('skipBtn'), revealBtn: $('revealBtn'), feedback: $('feedback'),
    scoreSkipped: $('scoreSkipped'), skippedBtn: $('skippedBtn'), skippedPop: $('skippedPop'), skippedList: $('skippedList'),
    menu: $('menu'), modes: $('modes'), regions: $('regions'), results: $('results'),
    pulse: $('pulse'), capMarker: $('capMarker'), mapControls: $('mapControls'), hoverTip: $('hoverTip'),
    giveUpBtn: $('giveUpBtn'), missedStat: $('missedStat'), promptLabel: $('promptLabel'),
    panelSwitches: document.querySelector('.panel-switches'), lede: $('lede'), oneSettings: $('oneSettings'),
  };

  // ───────────────────────── Theme ─────────────────────────
  let pal = {};
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    pal = {
      ocean: v('--map-ocean'), grat: v('--map-grat'), land: v('--map-land'), out: v('--map-out'),
      other: v('--map-other'), border: v('--map-border'), target: v('--map-target'),
      targetStroke: v('--map-target-stroke'), correct: v('--map-correct'), missed: v('--map-missed'),
      dot: v('--map-dot'), good: v('--good'), bad: v('--bad'), accent: v('--accent'),
      skipped: v('--map-skipped'), skip: v('--skip'), text: v('--text'),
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
    drawThumbs();
  }
  el.themeBtn.addEventListener('click', () => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (store.get('geos.theme', null) == null) setTheme(e.matches ? 'dark' : 'light', false);
  });

  // ───────────────────────── Map view ─────────────────────────
  // The view lives in Mercator "planar" units: x = longitude (radians), y = Mercator y,
  // k = pixels per unit. The view centre (x, y) sits at screen point `anchor`.
  const projection = d3.geoMercator().precision(0);
  const path = d3.geoPath(projection, ctx);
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
    if (above + below >= 2 * Y_MAX) y = (Y_MAX - above - Y_MAX + below) / 2;
    else if (y + above > Y_MAX) y = Y_MAX - above;
    else if (y - below < -Y_MAX) y = -Y_MAX + below;
    let x = v.x;
    x = ((x + Math.PI) % TAU + TAU) % TAU - Math.PI;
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
    if (!el.results.hidden && W >= 900) {
      const sheet = el.results.querySelector('.sheet');
      right = Math.min(right, sheet.getBoundingClientRect().left - 12);
    }
    avail = { x0: left, y0: top, x1: Math.max(left + 50, right), y1: Math.max(top + 50, bottom) };
    anchor = { x: (avail.x0 + avail.x1) / 2, y: (avail.y0 + avail.y1) / 2 };
    view = clampView(view);
    requestRender();
  }

  // A view framing a lon/lat box, filling `fill` of the free area of the screen.
  function viewForBounds(b, fill = 0.9, minSpanDeg = 0) {
    let [[x0, y0], [x1, y1]] = b;
    if (x1 < x0) x1 += 360; // crosses the antimeridian
    const w = Math.max((x1 - x0) * RAD, 1e-4);
    const h = Math.max(merc(Math.min(y1, LAT_LIMIT)) - merc(Math.max(y0, -LAT_LIMIT)), 1e-4);
    const aw = avail.x1 - avail.x0, ah = avail.y1 - avail.y0;
    let k = Math.min((aw * fill) / w, (ah * fill) / h);
    if (minSpanDeg) k = Math.min(k, Math.min(aw, ah) / (minSpanDeg * RAD));
    return clampView({ x: ((x0 + x1) / 2) * RAD, y: (merc(Math.min(y1, LAT_LIMIT)) + merc(Math.max(y0, -LAT_LIMIT))) / 2, k });
  }
  const viewForMode = (m) => viewForBounds(m.bbox, m.cont ? 0.95 : 1);

  // ── Fly-to animation ──
  let flight = 0;
  function cancelFlight() { if (flight) cancelAnimationFrame(flight); flight = 0; }
  function flyTo(target) {
    cancelFlight();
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
  let hover = null; // country under the pointer on the results screen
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

  function styleOf(e) {
    if (!e) return 'other';
    if (game.mode && !inMode(game.mode, e)) return 'out';
    if (game.target === e && playing()) return 'target';
    const st = game.status.get(e);
    if (st === 'learned') return 'correct';
    if (st === 'again') return 'missed';
    return st || 'land';
  }

  function applyProjection() {
    projection.rotate([-view.x * DEG, 0]).center([0, invMerc(view.y)]).scale(view.k).translate([anchor.x, anchor.y]);
  }

  function render() {
    const { x, y, k } = view;
    applyProjection();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.ocean;
    ctx.fillRect(0, 0, W, H);

    // Graticule
    ctx.beginPath();
    path(graticule);
    ctx.strokeStyle = pal.grat;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Cull to what's on screen
    const lonL = (x - anchor.x / k) * DEG, lonR = (x + (W - anchor.x) / k) * DEG;
    const latT = invMerc(y + anchor.y / k), latB = invMerc(y - (H - anchor.y) / k);
    const wrapAll = lonR - lonL >= 360;
    const groups = { other: [], out: [], land: [], skipped: [], correct: [], missed: [] };
    let target = null;
    for (const s of shapes) {
      if (s.b[1][1] < latB || s.b[0][1] > latT) continue;
      if (!wrapAll && !overlaps(s.b, lonL, lonR)) continue;
      const st = styleOf(s.e);
      if (st === 'target') target = s; else groups[st].push(s);
    }

    const zoomRatio = k / kMin();
    const geo = zoomRatio < LO_DETAIL_BELOW ? 'lo' : 'f';
    const lw = clamp(0.45 + Math.log2(zoomRatio) * 0.14, 0.45, 1.3);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = lw;
    // Fill then stroke each group: later groups redraw shared borders on top, so every border stays crisp.
    for (const key of ['other', 'out', 'land', 'skipped', 'correct', 'missed']) {
      const g = groups[key];
      if (!g.length) continue;
      ctx.beginPath();
      for (const s of g) path(s[geo]);
      ctx.fillStyle = pal[key];
      ctx.fill();
      ctx.stroke();
    }
    if (target) {
      ctx.beginPath();
      path(target[geo]);
      ctx.fillStyle = pal.target;
      ctx.fill();
      ctx.strokeStyle = pal.targetStroke;
      ctx.lineWidth = lw + 0.9;
      ctx.stroke();
    }
    // Country under the pointer on the results screen
    const hv = game.phase === 'done' && hover ? shapeOf.get(hover) : null;
    if (hv) {
      ctx.beginPath();
      path(hv[geo]);
      ctx.strokeStyle = pal.text;
      ctx.lineWidth = lw + 1.2;
      ctx.stroke();
    }

    // Dots for countries too small to see at this zoom
    const active = game.mode ? game.pool : entries;
    let targetTiny = false;
    for (const e of active) {
      const px = Math.sqrt(e.area) * k / Math.cos(e.ll[1] * RAD);
      const isTarget = game.target === e && playing();
      if (isTarget) { targetTiny = px < 20; continue; }
      if (px >= 5) continue;
      const p = projection(e.ll);
      if (!p || p[0] < -10 || p[0] > W + 10 || p[1] < -10 || p[1] > H + 10) continue;
      const st = styleOf(e);
      if (st === 'out') continue;
      ctx.beginPath();
      ctx.arc(p[0], p[1], st === 'land' ? 2.4 : 3.2, 0, TAU);
      ctx.fillStyle = st === 'correct' ? pal.good : st === 'missed' ? pal.bad : st === 'skipped' ? pal.skip : pal.land;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = st === 'land' ? pal.dot : pal.ocean;
      ctx.stroke();
    }

    // HTML markers: pulse for small targets, and the last answer's capital
    const t = game.target;
    if (t && playing() && targetTiny) {
      const p = projection(t.ll);
      el.pulse.style.display = 'block';
      el.pulse.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
    } else {
      el.pulse.style.display = 'none';
    }
    if (game.flash) {
      const p = projection(game.flash.ll);
      el.capMarker.style.left = `${p[0]}px`;
      el.capMarker.style.top = `${p[1]}px`;
    }
  }

  // ── Pan / zoom interaction ──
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
  let press = null; // tracks a press that hasn't moved, to tell a click from a drag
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
      if (e.pointerType === 'mouse') {
        canvas.classList.toggle('clickable', !!skippedAt(e.clientX, e.clientY));
        updateHover(e.clientX, e.clientY);
      }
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
    if (e.type === 'pointerup' && press && press.id === e.pointerId) {
      const hit = skippedAt(e.clientX, e.clientY);
      if (hit) jumpTo(hit);
      else if (game.phase === 'done') { pointers.delete(e.pointerId); updateHover(e.clientX, e.clientY); } // also lets a tap show it on touch screens
    }
    press = null;
    pointers.delete(e.pointerId);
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
  $('recenter').addEventListener('click', () => {
    flyTo(viewForMode(game.mode || MODES[0]));
  });

  // ───────────────────────── Game ─────────────────────────
  // Guess until you get it right (a correct guess moves straight on). Only Reveal counts as a miss.
  const game = {
    mode: null,          // MODES entry
    type: 'one',         // 'one': one highlighted country at a time | 'all': name every capital, any order
    pool: [],            // entries that belong to the mode (for map styling)
    retry: false,        // this round is "retry missed"
    total: 0,
    pending: [],         // still to ask, in order
    skipped: [],         // skipped, waiting to be revisited
    target: null,        // the country being asked
    phase: 'menu',       // menu | asking | done
    // entry → 'correct' | 'learned' (right after being revealed and coming back) | 'again' (revealed, will come back)
    //         | 'missed' (final) | 'skipped'
    status: new Map(),
    everMissed: new Set(), // countries whose answer was revealed at least once
    correct: 0,
    learned: 0,
    finalMissed: 0,
    namesHiddenAll: false,
    copying: false,      // answer revealed: the player must type it out before moving on
    flash: null,         // capital briefly shown on the map after answering
    flashTimers: [],
    t0: 0,
    elapsed: 0,
  };
  let clock = 0;
  const playing = () => game.phase === 'asking';
  const resolved = () => game.correct + game.learned + game.finalMissed;

  // ── Settings ──
  const settings = Object.assign({ showNames: true, repeatMissed: false, gameType: 'one' }, store.get('geos.settings', {}));
  if (settings.gameType !== 'one' && settings.gameType !== 'all') settings.gameType = 'one';
  const optNames = [$('optNamesMenu'), $('optNamesGame')];
  const optRepeat = [$('optRepeatMenu'), $('optRepeatGame')];
  const optType = [...document.querySelectorAll('input[name="gameType"]')];
  const LEDE = {
    one: "Each round highlights a country on the map. Type its capital: it's accepted as soon as it's right. Wrong guesses don't count against you, so keep trying; the only way to miss a country is to reveal its answer. Accents are optional and small typos are accepted (press Enter for those). Skip a country to come back to it later.",
    all: "Pick a region and type every capital you can think of, in any order. Each one you name fills in its country on the map. Accents are optional and small typos are accepted (press Enter for those). When you're stuck, give up to see the ones you missed.",
  };
  function setGameType(v) {
    settings.gameType = v;
    saveSettings();
    el.lede.textContent = LEDE[v];
    el.oneSettings.hidden = v === 'all';
    if (!el.menu.hidden) renderModeCards();
  }
  function saveSettings() {
    store.set('geos.settings', settings);
    optNames.forEach((o) => { o.checked = settings.showNames; });
    optRepeat.forEach((o) => { o.checked = settings.repeatMissed; });
    optType.forEach((o) => {
      o.checked = o.value === settings.gameType;
      o.closest('.game-type').classList.toggle('selected', o.checked);
    });
  }
  function setShowNames(v) {
    settings.showNames = v;
    saveSettings();
    if (v && playing()) game.namesHiddenAll = false;
    if (playing()) showCountryName(false);
    renderSkippedList();
    if (!el.menu.hidden) renderModeCards();
  }
  function setRepeatMissed(v) {
    settings.repeatMissed = v;
    saveSettings();
  }
  saveSettings();
  optNames.forEach((o) => o.addEventListener('change', () => { setShowNames(o.checked); if (playing()) el.guess.focus(); }));
  optRepeat.forEach((o) => o.addEventListener('change', () => { setRepeatMissed(o.checked); if (playing()) el.guess.focus(); }));
  optType.forEach((o) => o.addEventListener('change', () => { if (o.checked) setGameType(o.value); }));

  const bestKey = (modeKey, hidden, type) => modeKey + (type === 'all' ? ':all' : hidden ? ':hidden' : '');
  function bestFor(key) { return store.get('geos.best', {})[key] || null; }
  function saveBest(key, rec) {
    const all = store.get('geos.best', {});
    const prev = all[key];
    const better = !prev || rec.correct / rec.total > prev.correct / prev.total ||
      (rec.correct / rec.total === prev.correct / prev.total && rec.ms < prev.ms);
    if (better) { all[key] = rec; store.set('geos.best', all); }
    return better;
  }

  function showMenu() {
    setHover(null);
    stopClock();
    closeSkipped();
    clearFlash();
    game.phase = 'menu';
    game.mode = null;
    game.target = null;
    game.status.clear();
    game.skipped = [];
    el.panel.hidden = true;
    el.hud.hidden = true;
    el.menuBtn.hidden = true;
    el.modeTag.hidden = true;
    el.results.hidden = true;
    el.menu.hidden = false;
    renderModeCards();
    layout();
    flyTo(viewForMode(MODES[0]));
  }

  function startGame(mode, subset, type = settings.gameType) {
    setHover(null);
    closeSkipped();
    clearFlash();
    game.mode = mode;
    game.type = type;
    game.pool = entriesFor(mode);
    game.retry = !!subset;
    game.pending = shuffle((subset || game.pool).slice());
    game.total = game.pending.length;
    game.skipped = [];
    game.correct = 0;
    game.learned = 0;
    game.finalMissed = 0;
    game.status.clear();
    game.everMissed.clear();
    game.namesHiddenAll = type === 'one' && !settings.showNames;
    game.elapsed = 0;
    el.menu.hidden = true;
    el.results.hidden = true;
    el.panel.hidden = false;
    el.hud.hidden = false;
    el.menuBtn.hidden = false;
    el.modeTag.hidden = false;
    el.modeTag.textContent = mode.name + (game.retry ? ' · retry' : type === 'all' ? ' · name them all' : '');
    el.progTotal.textContent = game.total;
    configurePanel(type);
    layout();
    flyTo(viewForMode(mode));
    startClock();
    setFeedback('');
    setNote('');
    if (type === 'all') startNameAll(); else ask(game.pending.shift());
  }

  // Switch the question panel and HUD between the two game types.
  function configurePanel(type) {
    const all = type === 'all';
    el.panelSwitches.hidden = all;
    el.skipBtn.hidden = all;
    el.revealBtn.hidden = all;
    el.giveUpBtn.hidden = !all;
    el.missedStat.hidden = all;
    el.skippedBtn.hidden = all;
    el.promptLabel.textContent = all ? 'Name every capital in' : 'What is the capital of';
    el.countryName.classList.remove('hidden-name');
  }

  // ── Name them all: type any capital in the region, in any order ──
  // game.pending holds the countries not named yet; there is no current target.
  function startNameAll() {
    game.target = null;
    game.phase = 'asking';
    setCopying(false);
    el.countryName.textContent = game.mode.cont ? game.mode.name : 'the world';
    el.guess.placeholder = 'Type any capital…';
    updateHud();
    renderSkippedList();
    el.guess.focus({ preventScroll: true });
    requestRender();
  }

  const unnamedMatching = (g) => game.pending.filter((e) => e.answers.includes(g));
  // A longer answer still to come starts with what's typed (e.g. "Kuwait" → "Kuwait City"): wait for Enter.
  const couldContinue = (g) => game.pending.some((e) => e.answers.some((a) => a.length > g.length && a.startsWith(g)));

  // Accept as soon as the typed text is exactly an unnamed capital.
  function autoAcceptAll() {
    const g = normalize(el.guess.value);
    if (!g || couldContinue(g)) return;
    const hits = unnamedMatching(g);
    if (hits.length) acceptNamed(hits, true);
  }

  function submitAll(typed) {
    const g = normalize(typed);
    if (!g) { shake(); return; }
    const hits = unnamedMatching(g);
    if (hits.length) { acceptNamed(hits, true); return; }
    const named = game.pool.find((e) => game.status.get(e) === 'correct' && e.answers.includes(g));
    if (named) {
      setFeedback(`Already named: ${answerHtml(named)}.`, 'info');
      el.guess.select();
      return;
    }
    const owner = capitalOwner.get(g);
    if (owner && !game.pool.includes(owner)) {
      setFeedback(`<strong>✗ ${escapeHtml(owner.display)}</strong> is the capital of ${escapeHtml(owner.c)}, which isn't in ${escapeHtml(game.mode.name)}.`, 'bad');
      el.guess.className = 'bad';
      shake();
      el.guess.select();
      return;
    }
    // Small typos: the closest unnamed capital within tolerance.
    let best = null, bestD = Infinity;
    if (!owner) {
      for (const e of game.pending) {
        for (const a of e.answers) {
          const tol = a.length >= 10 ? 2 : a.length >= 5 ? 1 : 0;
          if (!tol) continue;
          const d = levenshtein(g, a);
          if (d <= tol && d < bestD) { best = e; bestD = d; }
        }
      }
    }
    if (best) { acceptNamed([best], false); return; }
    setFeedback(`<strong>✗ ${escapeHtml(typed)}</strong> isn't a capital in ${escapeHtml(game.mode.cont ? game.mode.name : 'the list')}.`, 'bad');
    el.guess.className = 'bad';
    shake();
    el.guess.select();
  }

  function acceptNamed(list, exact) {
    for (const e of list) {
      game.status.set(e, 'correct');
      game.correct++;
    }
    game.pending = game.pending.filter((e) => !list.includes(e));
    const spelled = exact ? '' : ` (spelled ${escapeHtml(list[0].cap)})`;
    const left = game.pending.length;
    setFeedback(`<strong>✓</strong> ${list.map(answerHtml).join(', ')}${spelled}`, 'good');
    setNote(left ? `${left} to go.` : '');
    el.guess.value = '';
    el.guess.className = 'good';
    flashCapital(list[0], true);
    updateHud();
    requestRender();
    if (!left) finish();
  }

  function giveUp() {
    if (!playing() || game.type !== 'all') return;
    const n = game.pending.length;
    if (n && !window.confirm(`Give up and see the ${n} ${n === 1 ? 'capital' : 'capitals'} you didn't name?`)) { el.guess.focus(); return; }
    for (const e of game.pending) closeAsMissed(e);
    game.pending = [];
    clearFlash();
    finish();
  }

  // Next country: the queue first (missed countries are slotted back into it), then the skipped ones.
  function takeNext() {
    if (game.pending.length) return game.pending.shift();
    if (game.skipped.length) return game.skipped.shift();
    return null;
  }

  function ask(e) {
    game.target = e;
    game.phase = 'asking';
    setCopying(false);
    showCountryName(true);
    el.guess.value = '';
    el.guess.className = '';
    const st = game.status.get(e);
    setNote(st === 'skipped' ? 'You skipped this one earlier.' : st === 'again' ? 'You revealed this one earlier. Here it is again.' : '');
    updateHud();
    renderSkippedList();
    el.guess.focus({ preventScroll: true });
    ensureVisible(e);
    requestRender();
  }

  function advance() {
    const e = takeNext();
    if (e) ask(e); else finish();
  }

  // Keep the mode-wide view; only move the map if the player panned the country out of sight.
  function ensureVisible(e) {
    if (flight) return;
    applyProjection();
    const p = projection(e.ll);
    const m = 24;
    if (!p || p[0] < avail.x0 + m || p[0] > avail.x1 - m || p[1] < avail.y0 + m || p[1] > avail.y1 - m) {
      flyTo(viewForMode(game.mode));
    }
  }

  function showCountryName(animate) {
    const e = game.target;
    if (!e) return;
    el.countryName.textContent = settings.showNames ? e.c : 'the highlighted country';
    el.countryName.classList.toggle('hidden-name', !settings.showNames);
    if (animate) {
      el.countryName.classList.remove('swap');
      void el.countryName.offsetWidth;
      el.countryName.classList.add('swap');
    }
  }

  function check(e, guess) {
    const g = normalize(guess);
    if (!g) return { ok: false, empty: true };
    if (e.answers.includes(g)) return { ok: true, exact: true };
    const owner = capitalOwner.get(g);
    if (owner && owner !== e) return { ok: false, other: owner };
    for (const a of e.answers) {
      const tol = a.length >= 10 ? 2 : a.length >= 5 ? 1 : 0;
      if (tol && levenshtein(g, a) <= tol) return { ok: true, exact: false };
    }
    return { ok: false };
  }

  const answerHtml = (e) => `${escapeHtml(e.c)}: <strong>${escapeHtml(e.display)}</strong>`;

  // One at a time: accept as soon as the typed text is exactly the answer (also when typing out a
  // revealed answer). Wait if a longer answer starts with it ("Kuwait" → "Kuwait City"); typos need Enter.
  function autoAcceptOne() {
    const e = game.target;
    const g = normalize(el.guess.value);
    if (!e || !g || !e.answers.includes(g)) return;
    if (e.answers.some((a) => a.length > g.length && a.startsWith(g))) return;
    submit();
  }

  function submit() {
    if (!playing()) return;
    const e = game.target;
    const typed = el.guess.value.trim();
    if (game.type === 'all') { submitAll(typed); return; }
    if (game.copying) { submitCopy(e, typed); return; }
    const res = check(e, typed);
    if (res.empty) { shake(); return; }
    if (res.ok) {
      const wasMissed = game.status.get(e) === 'again';
      game.status.set(e, wasMissed ? 'learned' : 'correct');
      if (wasMissed) game.learned++; else game.correct++;
      const spelled = res.exact ? '' : ` (spelled ${escapeHtml(e.cap)})`;
      setFeedback(`<strong>✓ Correct.</strong> ${answerHtml(e)}${spelled}`, 'good');
      flashCapital(e, true);
      advance();
    } else {
      // Wrong guesses never count against you: stay on this country and try again.
      const other = res.other ? ` That's the capital of ${escapeHtml(res.other.c)}.` : '';
      setFeedback(`<strong>✗ Not ${escapeHtml(typed)}.</strong>${other} Try again, skip it, or reveal the answer.`, 'bad');
      el.guess.className = 'bad';
      shake();
      el.guess.select();
    }
  }

  function skip() {
    if (!playing() || game.copying || game.type === 'all') return;
    const e = game.target;
    if (!game.pending.length && !game.skipped.length) {
      setFeedback('This is the last country left. Guess it or reveal the answer.', 'info');
      shake();
      el.guess.focus();
      return;
    }
    game.status.set(e, 'skipped');
    game.skipped.push(e);
    setFeedback(`Skipped${settings.showNames ? ` ${escapeHtml(e.c)}` : ''}. It's in your skipped list.`, 'info');
    advance();
  }

  // Revealing closes a country for good: it counts as missed and never comes back.
  function closeAsMissed(e) {
    if (game.status.get(e) === 'again') game.pending = game.pending.filter((x) => x !== e);
    game.status.set(e, 'missed');
    game.everMissed.add(e);
    game.finalMissed++;
  }

  // Revealing is the only way to miss a country. With "Revealed countries come back" on, it is
  // asked again later (still counted as missed); otherwise it is closed for good.
  function revealAnswer() {
    if (!playing() || game.copying || game.type === 'all') return;
    const e = game.target;
    const comesBack = settings.repeatMissed;
    if (comesBack) {
      game.everMissed.add(e);
      game.status.set(e, 'again');
      // Bring it back after a few other countries (or straight away if nothing else is left).
      const at = Math.min(game.pending.length, 3 + Math.floor(Math.random() * 4));
      game.pending.splice(at, 0, e);
    } else {
      closeAsMissed(e);
    }
    // Stay on this country until the player has typed the answer out.
    setCopying(true);
    setFeedback(`<strong>Revealed.</strong> ${answerHtml(e)}. Type it out to continue.${comesBack ? ' It will come back later.' : ''}`, 'bad');
    setNote('');
    flashCapital(e, false, true);
    updateHud();
    renderSkippedList();
  }

  // After a reveal: the typed text must match the capital (accents and punctuation optional).
  function submitCopy(e, typed) {
    const g = normalize(typed);
    if (g && e.answers.includes(g)) {
      setCopying(false);
      setFeedback(`Now you know it: ${answerHtml(e)}.`, 'bad');
      fadeFlashSoon();
      advance();
      return;
    }
    setFeedback(`Type <strong>${escapeHtml(e.cap)}</strong> to continue.`, 'bad');
    el.guess.className = 'bad';
    shake();
    el.guess.select();
  }

  function setCopying(on) {
    game.copying = on;
    el.skipBtn.disabled = on;
    el.revealBtn.disabled = on;
    el.guess.placeholder = on && game.target ? `Type ${game.target.cap}…` : 'Type the capital…';
    el.guess.value = '';
    el.guess.className = on ? 'copy' : '';
    el.panel.classList.toggle('copying', on);
    if (on) el.guess.focus({ preventScroll: true });
  }


  // Jump straight to a skipped country (from the list or by clicking it on the map).
  function jumpTo(e) {
    if (!playing() || game.copying || e === game.target || game.status.get(e) !== 'skipped') return;
    const cur = game.target;
    // Put the unanswered current country back where it came from.
    if (game.status.get(cur) === 'skipped') game.skipped.unshift(cur);
    else game.pending.unshift(cur);
    game.skipped = game.skipped.filter((x) => x !== e);
    closeSkipped();
    setFeedback('');
    ask(e);
  }

  function revealAllSkipped() {
    if (!playing()) return;
    const cur = game.status.get(game.target) === 'skipped' ? game.target : null;
    const n = game.skipped.length + (cur ? 1 : 0);
    if (!n) return;
    if (!window.confirm(`Reveal the answers to ${n} skipped ${n === 1 ? 'country' : 'countries'}? They will count as missed.`)) return;
    for (const e of game.skipped) closeAsMissed(e);
    game.skipped = [];
    closeSkipped();
    setFeedback(`Revealed ${n} skipped ${n === 1 ? 'country' : 'countries'}. Their answers are in the results.`, 'bad');
    if (cur) { closeAsMissed(cur); advance(); } else { updateHud(); renderSkippedList(); requestRender(); }
  }

  function finish() {
    game.phase = 'done';
    game.target = null;
    stopClock();
    closeSkipped();
    el.panel.hidden = true;
    updateHud();

    const total = game.total;
    const ms = game.elapsed;
    const hidden = game.namesHiddenAll;
    const all = game.type === 'all';
    $('resultsMode').textContent = game.mode.name + (all ? ' · name them all' : '') + (game.retry ? ' · retry missed' : '') + (hidden ? ' · names hidden' : '');
    const pct = total ? game.correct / total : 0;
    $('resultsTitle').textContent = pct === 1 ? 'Perfect round.' : pct >= 0.8 ? 'Excellent.' : pct >= 0.5 ? 'Nicely done.' : 'Keep practising.';
    $('resScore').textContent = game.correct;
    $('resTotal').textContent = total;
    $('resPct').textContent = `${Math.round(pct * 100)}%`;
    $('resTime').textContent = fmtTime(ms);
    $('resLearned').hidden = !game.learned;
    $('resLearned').textContent = `Plus ${game.learned} you got right when ${game.learned === 1 ? 'it' : 'they'} came back.`;
    let isBest = false;
    if (!game.retry) isBest = saveBest(bestKey(game.mode.key, hidden, game.type), { correct: game.correct, total, ms });
    const best = bestFor(bestKey(game.mode.key, hidden, game.type));
    $('resBest').textContent = best ? `${best.correct}/${best.total}` : '–';
    $('newBest').hidden = !isBest;

    const missed = [...game.everMissed];
    const list = $('missedList');
    list.innerHTML = '';
    $('missedCount').textContent = missed.length ? `(${missed.length})` : '';
    if (!missed.length) {
      list.innerHTML = `<li class="perfect">No misses. ${all ? 'You named every capital.' : 'Every capital correct.'}</li>`;
    } else {
      for (const e of missed.sort((a, b) => a.c.localeCompare(b.c))) {
        const li = document.createElement('li');
        const later = game.status.get(e) === 'learned' ? ' <em class="later">got it later</em>' : '';
        li.innerHTML = `<span>${escapeHtml(e.c)}${later}</span><span>${escapeHtml(e.display)}</span>`;
        list.appendChild(li);
      }
    }
    const retryBtn = $('retryMissedBtn');
    retryBtn.hidden = !missed.length;
    retryBtn.textContent = all ? `Practise missed one by one (${missed.length})` : `Retry missed (${missed.length})`;
    el.results.hidden = false;
    layout();
    flyTo(viewForMode(game.mode));
    (missed.length ? retryBtn : $('againBtn')).focus();
  }

  // ── Capital flash on the map after each answer ──
  function flashCapital(e, good, hold) {
    clearFlash();
    game.flash = e;
    el.capMarker.querySelector('.cap-name').textContent = e.display;
    el.capMarker.classList.toggle('good', good);
    el.capMarker.classList.toggle('bad', !good);
    void el.capMarker.offsetWidth;
    el.capMarker.classList.add('show');
    if (!hold) fadeFlashSoon();
    requestRender();
  }
  function fadeFlashSoon() {
    game.flashTimers.push(setTimeout(() => el.capMarker.classList.add('fade'), 1400));
    game.flashTimers.push(setTimeout(clearFlash, 1900));
  }
  function clearFlash() {
    game.flashTimers.forEach(clearTimeout);
    game.flashTimers = [];
    game.flash = null;
    el.capMarker.classList.remove('show', 'fade', 'good', 'bad');
  }

  // ── Skipped list ──
  function renderSkippedList() {
    const items = game.skipped.slice();
    if (game.target && game.status.get(game.target) === 'skipped' && playing()) items.unshift(game.target);
    el.scoreSkipped.textContent = items.length;
    el.skippedBtn.classList.toggle('empty', !items.length);
    el.skippedList.innerHTML = '';
    $('skippedEmpty').hidden = !!items.length;
    $('revealAllBtn').hidden = !items.length;
    items.forEach((e, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      const name = settings.showNames ? escapeHtml(e.c) : `Skipped country ${i + 1}`;
      const meta = e === game.target ? 'current' : (game.mode && !game.mode.cont ? escapeHtml(e.cont) : '');
      b.innerHTML = `<span>${name}</span><span class="sp-meta">${meta}</span>`;
      if (e === game.target) b.classList.add('current');
      b.addEventListener('click', () => (e === game.target ? closeSkipped() : jumpTo(e)));
      li.appendChild(b);
      el.skippedList.appendChild(li);
    });
  }
  function openSkipped() {
    renderSkippedList();
    el.skippedPop.hidden = false;
    el.skippedBtn.setAttribute('aria-expanded', 'true');
    const first = el.skippedList.querySelector('button');
    if (first) first.focus();
  }
  function closeSkipped() {
    el.skippedPop.hidden = true;
    el.skippedBtn.setAttribute('aria-expanded', 'false');
  }

  // Map hit-test for skipped countries.
  function skippedAt(px, py) {
    if (!playing() || game.copying || !game.skipped.length || flight) return null;
    applyProjection();
    for (const e of game.skipped) {
      const p = projection(e.ll);
      const small = Math.sqrt(e.area) * view.k / Math.cos(e.ll[1] * RAD) < 12;
      if (p && small && Math.hypot(p[0] - px, p[1] - py) < 10) return e;
    }
    const ll = projection.invert([px, py]);
    if (!ll) return null;
    for (const e of game.skipped) if (e.feature && d3.geoContains(e.feature, ll)) return e;
    return null;
  }

  // ── Results screen: hover (or tap) a country to see its name and capital ──
  function countryAt(px, py) {
    applyProjection();
    for (const e of game.pool) {
      const small = Math.sqrt(e.area) * view.k / Math.cos(e.ll[1] * RAD) < 12;
      if (!small) continue;
      const p = projection(e.ll);
      if (p && Math.hypot(p[0] - px, p[1] - py) < 8) return e;
    }
    const ll = projection.invert([px, py]);
    if (!ll) return null;
    const [lon, lat] = ll;
    for (const e of game.pool) {
      const s = shapeOf.get(e);
      if (!s || lat < s.b[0][1] || lat > s.b[1][1] || !overlaps(s.b, lon, lon)) continue;
      if (d3.geoContains(s.f, ll)) return e;
    }
    return null;
  }
  function updateHover(px, py) {
    if (game.phase !== 'done' || pointers.size) { setHover(null); return; }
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
  function setHover(e) {
    if (e === hover) return;
    hover = e;
    const tip = el.hoverTip;
    if (e) {
      const st = game.status.get(e);
      tip.querySelector('.ht-country').textContent = e.c;
      tip.querySelector('.ht-cap').textContent = e.display;
      tip.dataset.status = st === 'correct' ? 'good' : st === 'learned' ? 'later' : st === 'missed' || st === 'again' ? 'bad' : '';
      tip.hidden = false;
    } else {
      tip.hidden = true;
    }
    requestRender();
  }

  // UI helpers
  let noteHtml = '';
  function setFeedback(html, tone) {
    el.feedback.dataset.main = html;
    el.feedback.dataset.tone = tone || '';
    paintFeedback();
  }
  function setNote(text) { noteHtml = text ? `<span class="note">${escapeHtml(text)}</span>` : ''; paintFeedback(); }
  function paintFeedback() {
    el.feedback.innerHTML = (el.feedback.dataset.main || '') + noteHtml;
    el.feedback.className = 'feedback' + (el.feedback.dataset.tone ? ` ${el.feedback.dataset.tone}` : '');
  }
  function updateHud() {
    const done = resolved();
    el.progNum.textContent = done;
    el.bar.style.width = `${(done / Math.max(1, game.total)) * 100}%`;
    el.scoreCorrect.textContent = game.correct + game.learned;
    el.scoreMissed.textContent = game.everMissed.size;
  }
  function shake() {
    el.guess.classList.remove('shake');
    void el.guess.offsetWidth;
    el.guess.classList.add('shake');
  }
  function startClock() {
    stopClock();
    game.t0 = performance.now();
    el.timer.textContent = '0:00';
    clock = setInterval(() => { el.timer.textContent = fmtTime(game.elapsed + performance.now() - game.t0); }, 250);
  }
  function stopClock() {
    if (clock) { game.elapsed += performance.now() - game.t0; clearInterval(clock); clock = 0; }
    el.timer.textContent = fmtTime(game.elapsed);
  }

  el.form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  el.guess.addEventListener('input', () => {
    if (el.guess.className === 'bad' || el.guess.className === 'good') el.guess.className = game.copying ? 'copy' : '';
    if (!playing()) return;
    if (game.type === 'all') autoAcceptAll(); else autoAcceptOne();
  });
  el.giveUpBtn.addEventListener('click', giveUp);
  el.skipBtn.addEventListener('click', () => { skip(); el.guess.focus(); });
  el.revealBtn.addEventListener('click', () => { revealAnswer(); el.guess.focus(); });
  el.skippedBtn.addEventListener('click', () => (el.skippedPop.hidden ? openSkipped() : closeSkipped()));
  $('skippedClose').addEventListener('click', () => { closeSkipped(); if (playing()) el.guess.focus(); });
  $('revealAllBtn').addEventListener('click', revealAllSkipped);
  document.addEventListener('pointerdown', (e) => {
    if (!el.skippedPop.hidden && !el.skippedPop.contains(e.target) && !el.skippedBtn.contains(e.target)) closeSkipped();
  });
  el.menuBtn.addEventListener('click', () => {
    const inProgress = playing() && game.status.size > 0;
    if (inProgress && !window.confirm('Leave this round? Your progress will be lost.')) return;
    showMenu();
  });
  // After "name them all", practise the missed ones as a one-at-a-time round.
  $('retryMissedBtn').addEventListener('click', () => startGame(game.mode, [...game.everMissed], 'one'));
  $('againBtn').addEventListener('click', () => startGame(game.mode));
  $('modesBtn').addEventListener('click', showMenu);
  $('homeLink').addEventListener('click', (e) => {
    if (playing() && !window.confirm('Leave this round and go back to all games?')) e.preventDefault();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.skippedPop.hidden) { closeSkipped(); if (playing()) el.guess.focus(); }
  });

  // ───────────────────────── Menu ─────────────────────────
  let thumbs = [];
  function renderModeCards() {
    el.modes.innerHTML = '';
    el.regions.innerHTML = '';
    thumbs = [];
    for (const m of MODES) {
      const count = entriesFor(m).length;
      const all = settings.gameType === 'all';
      const best = bestFor(bestKey(m.key, !settings.showNames, settings.gameType));
      const hiddenNote = !all && !settings.showNames;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-card' + (m.cont ? '' : ' featured') + (m.sub ? ' region' : '');
      const bestHtml = best
        ? `<div class="mc-best">Best <b>${best.correct}/${best.total}</b> · ${fmtTime(best.ms)}${hiddenNote ? ' · names hidden' : ''}</div>`
        : `<div class="mc-best">${hiddenNote ? 'Not played with names hidden' : 'Not played yet'}</div>`;
      if (m.cont) {
        btn.innerHTML = `<canvas></canvas><div class="mc-body"><span class="mc-name">${m.name}</span><span class="mc-count">${count} countries</span></div>${bestHtml}`;
      } else {
        btn.innerHTML = `<canvas></canvas><div class="mc-wrap"><div class="mc-body"><span class="mc-name">${m.name}</span><span class="mc-count">All ${count} countries</span></div>${bestHtml}<span class="mc-go">Start →</span></div>`;
      }
      btn.addEventListener('click', () => startGame(m));
      (m.sub ? el.regions : el.modes).appendChild(btn);
      thumbs.push({ cv: btn.querySelector('canvas'), m });
    }
    requestAnimationFrame(drawThumbs);
  }

  function drawThumbs() {
    if (el.menu.hidden) return;
    for (const { cv, m } of thumbs) {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) continue;
      const r = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * r);
      cv.height = Math.round(h * r);
      const c = cv.getContext('2d');
      c.setTransform(r, 0, 0, r, 0, 0);
      const [[x0, y0], [x1, y1]] = m.bbox;
      const p = d3.geoMercator().precision(0).rotate([-(x0 + x1) / 2, 0]);
      p.fitExtent([[6, 6], [w - 6, h - 6]], { type: 'MultiPoint', coordinates: [[x0, y0], [x1, y1], [x0, y1], [x1, y0]] });
      const pth = d3.geoPath(p, c);
      c.fillStyle = pal.ocean;
      c.fillRect(0, 0, w, h);
      const ins = (s) => s.e && inMode(m, s.e);
      c.beginPath();
      for (const s of shapes) if (!ins(s)) pth(s.lo);
      c.fillStyle = pal.out;
      c.fill();
      c.beginPath();
      for (const s of shapes) if (ins(s)) pth(s.lo);
      c.fillStyle = m.cont ? pal.target : pal.land;
      c.fill();
      c.lineWidth = 0.4;
      c.strokeStyle = m.cont ? pal.targetStroke : pal.border;
      c.stroke();
    }
  }

  // ───────────────────────── Boot ─────────────────────────
  setTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    layout();
    render();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawThumbs, 150);
  });
  $('fineText').textContent = `${entries.length} countries, including Vatican City, Palestine, Kosovo and Taiwan. Drag to pan the map, scroll to zoom.`;
  el.lede.textContent = LEDE[settings.gameType];
  el.oneSettings.hidden = settings.gameType === 'all';
  layout();
  view = viewForMode(MODES[0]);
  renderModeCards();
  renderSkippedList();
  render();
})();
