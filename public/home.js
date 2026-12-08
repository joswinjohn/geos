// Geos home page: draws the background map and the Capitals card's preview,
// and fills in the card's counts and best score.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };
  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  };

  // ───────────────────────── Capitals card text ─────────────────────────
  const capitals = window.CAPITALS || [];
  if (capitals.length) {
    const conts = new Set(capitals.map((d) => d.cont)).size;
    const subs = new Set(capitals.map((d) => d.sub).filter(Boolean)).size;
    $('capitalsMeta').innerHTML = [`${capitals.length} countries`, `${conts} continents, ${subs} regions`, '2 ways to play']
      .map((t) => `<li>${t}</li>`).join('');
  }
  // Best scores are keyed by map ('world', 'europe', …) with ':hidden' / ':all' for the variants.
  const best = store.get('geos.best', {});
  const saved = Object.keys(best).length;
  const world = best.world;
  const bestEl = $('capitalsBest');
  if (world) {
    bestEl.innerHTML = `Best on The World <b>${world.correct}/${world.total}</b> · ${fmtTime(world.ms)}` +
      (saved > 1 ? ` · ${saved} best scores saved` : '');
  } else if (saved) {
    bestEl.textContent = `${saved} best ${saved === 1 ? 'score' : 'scores'} saved`;
  }

  // ───────────────────────── Maps ─────────────────────────
  const topo = window.WORLD_TOPO_LO;
  if (!window.d3 || !window.topojson || !topo) return; // the page still works without its maps
  const features = topojson.feature(topo, topo.objects.countries).features;
  const borders = topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b);
  const land = { type: 'FeatureCollection', features };
  const graticule = d3.geoGraticule10();

  let pal = {};
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    pal = {
      ocean: v('--map-ocean'), grat: v('--map-grat'), land: v('--map-land'), out: v('--map-out'),
      border: v('--map-border'), target: v('--map-target'), targetStroke: v('--map-target-stroke'),
      text: v('--text'), surface: v('--surface-solid'), line: v('--line-strong'),
      display: v('--font-display'),
    };
  }

  function sizeCanvas(cv) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return null;
    const r = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * r);
    cv.height = Math.round(h * r);
    const c = cv.getContext('2d');
    c.setTransform(r, 0, 0, r, 0, 0);
    return { c, w, h };
  }

  function drawBase(c, w, h, pth) {
    c.fillStyle = pal.ocean;
    c.fillRect(0, 0, w, h);
    c.beginPath(); pth(graticule);
    c.lineWidth = 1; c.strokeStyle = pal.grat; c.stroke();
    c.beginPath(); pth(land);
    c.fillStyle = pal.land; c.fill();
    c.beginPath(); pth(borders);
    c.lineWidth = 0.6; c.strokeStyle = pal.border; c.stroke();
  }

  // Background: the whole world, filling the window.
  const bg = $('bg');
  function drawBackground() {
    const s = sizeCanvas(bg);
    if (!s) return;
    const { c, w, h } = s;
    const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    const top = merc(78), bottom = merc(-56);
    const k = Math.max(w / (2 * Math.PI), h / (top - bottom));
    const p = d3.geoMercator().precision(0).rotate([-10, 0]).scale(k)
      .translate([w / 2, h / 2 + k * (top + bottom) / 2]);
    drawBase(c, w, h, d3.geoPath(p, c));
  }

  // Capitals card: a random country, highlighted with its capital marked, as in the game.
  const thumb = $('capitalsThumb');
  const featureFor = (e) => features.find((f) => (e.mapName ? f.properties.name === e.mapName : f.id === e.id));
  const candidates = capitals.map((e) => ({ e, f: featureFor(e) })).filter(({ f }) => {
    if (!f) return false;
    const a = d3.geoArea(f), b = d3.geoBounds(f);
    return a > 0.003 && a < 0.1 && b[0][0] <= b[1][0]; // mid-sized, not crossing the antimeridian
  });
  const pick = candidates[Math.floor(Math.random() * candidates.length)];

  function drawThumb() {
    if (!pick) return;
    const s = sizeCanvas(thumb);
    if (!s) return;
    const { c, w, h } = s;
    const [[x0, y0], [x1, y1]] = d3.geoBounds(pick.f);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const dx = Math.max((x1 - x0) * 1.5, 9), dy = Math.max((y1 - y0) * 1.5, 6);
    const p = d3.geoMercator().precision(0).rotate([-cx, 0]);
    p.fitExtent([[0, 0], [w, h]], { type: 'MultiPoint', coordinates: [[cx - dx, cy - dy], [cx + dx, cy + dy], [cx - dx, cy + dy], [cx + dx, cy - dy]] });
    const pth = d3.geoPath(p, c);
    drawBase(c, w, h, pth);
    c.beginPath(); pth(pick.f);
    c.fillStyle = pal.target; c.fill();
    c.lineWidth = 1.2; c.strokeStyle = pal.targetStroke; c.stroke();

    // Capital: a ringed dot and a name tag, like the marker in the game.
    const [px, py] = p(pick.e.ll);
    c.beginPath(); c.arc(px, py, 7, 0, 2 * Math.PI);
    c.fillStyle = pal.surface; c.fill();
    c.beginPath(); c.arc(px, py, 5, 0, 2 * Math.PI);
    c.lineWidth = 3.5; c.strokeStyle = pal.text; c.stroke();
    c.beginPath(); c.arc(px, py, 2.6, 0, 2 * Math.PI);
    c.fillStyle = pal.surface; c.fill();

    const name = pick.e.display || pick.e.cap;
    c.font = `600 15px ${pal.display}`;
    const tw = c.measureText(name).width, th = 26, padX = 9;
    let lx = px + 13;
    if (lx + tw + padX * 2 > w - 6) lx = px - 13 - tw - padX * 2; // no room on the right
    const ly = Math.min(Math.max(py - th / 2, 6), h - th - 6);
    c.beginPath(); c.roundRect(lx, ly, tw + padX * 2, th, 7);
    c.fillStyle = pal.surface; c.fill();
    c.lineWidth = 1; c.strokeStyle = pal.line; c.stroke();
    c.fillStyle = pal.text;
    c.textBaseline = 'middle';
    c.fillText(name, lx + padX, ly + th / 2 + 1);
  }
  if (pick) thumb.setAttribute('title', `${pick.e.c}: ${pick.e.display || pick.e.cap}`);

  function drawAll() { readPalette(); drawBackground(); drawThumb(); }

  // ───────────────────────── Theme ─────────────────────────
  const themeBtn = $('themeBtn');
  function setTheme(t, persist) {
    document.documentElement.setAttribute('data-theme', t);
    themeBtn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === 'dark' ? '#0e1823' : '#d6e4ec';
    if (persist) store.set('geos.theme', t);
    drawAll();
  }
  themeBtn.addEventListener('click', () => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (store.get('geos.theme', null) == null) setTheme(e.matches ? 'dark' : 'light', false);
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawAll, 120);
  });
  // A page restored from the back/forward cache may have missed a theme change made in the game.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    const t = store.get('geos.theme', null);
    if (t === 'light' || t === 'dark') setTheme(t, false);
  });

  setTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
  // The preview's capital label is drawn in the display font: redraw once it has loaded.
  if (document.fonts) document.fonts.load(`600 15px ${pal.display}`).then(drawThumb, () => {});
})();
