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

  // ───────────────────────── Card text ─────────────────────────
  const countries = window.CAPITALS || [];
  const conts = new Set(countries.map((d) => d.cont)).size;
  const subs = new Set(countries.map((d) => d.sub).filter(Boolean)).size;
  const rivers = window.RIVERS || [];
  // The Rivers game leaves out continents with fewer than 4 rivers (as quiz.js does).
  const riverConts = Object.values(rivers.reduce((n, r) => ((n[r.cont] = (n[r.cont] || 0) + 1), n), {})).filter((n) => n >= 4).length;
  const CARDS = [
    { game: 'capitals', meta: [`${countries.length} countries`, `${conts} continents, ${subs} regions`, '2 ways to play'] },
    { game: 'countries', meta: [`${countries.length} countries`, `The world and ${conts} continents`, '2 ways to play'] },
    { game: 'rivers', count: rivers.length, meta: [`${rivers.length} major rivers`, `The world and ${riverConts} continents`, '2 ways to play'] },
    { game: 'borders', meta: ['5 countries a game', 'Scored out of 500'] },
  ];
  // Each game keeps its best scores under geos.<game>.best, keyed by map ('world', 'europe', …)
  // with ':hidden' / ':all' for the variants.
  function fillCards() {
    for (const card of CARDS) {
      if (countries.length && (card.count ?? 1)) $(`${card.game}Meta`).innerHTML = card.meta.map((t) => `<li>${t}</li>`).join('');
      if (card.game === 'borders') {
        // Borders keeps one best score: { score, time }.
        const b = store.get('geos.borders.best', null);
        $('bordersBest').innerHTML = b && typeof b.score === 'number' ? `Best <b>${b.score}/500</b> · ${fmtTime(b.time)}` : 'Not played yet';
        continue;
      }
      const best = store.get(`geos.${card.game}.best`, {});
      const saved = Object.keys(best).length;
      const world = best.world;
      const bestEl = $(`${card.game}Best`);
      if (world) {
        bestEl.innerHTML = `Best on The World <b>${world.correct}/${world.total}</b> · ${fmtTime(world.ms)}` +
          (saved > 1 ? ` · ${saved} best scores saved` : '');
      } else if (saved) {
        bestEl.textContent = `${saved} best ${saved === 1 ? 'score' : 'scores'} saved`;
      } else {
        bestEl.textContent = 'Not played yet';
      }
    }
  }
  fillCards();
  // Coming back with the browser's Back button can show this page as it was: refresh the scores.
  window.addEventListener('pageshow', (e) => { if (e.persisted) fillCards(); });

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
      display: v('--font-display'), correct: v('--map-correct'), space: v('--surface-2'),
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

  // Card previews: a random country each, highlighted as in the game. Capitals marks the capital
  // and names it; Countries puts a "?" on the country.
  const featureFor = (e) => features.find((f) => (e.mapName ? f.properties.name === e.mapName : f.id === e.id));
  const candidates = countries.map((e) => ({ e, f: featureFor(e) })).filter(({ f }) => {
    if (!f) return false;
    const a = d3.geoArea(f), b = d3.geoBounds(f);
    return a > 0.003 && a < 0.1 && b[0][0] <= b[1][0]; // mid-sized, not crossing the antimeridian
  });
  const takeRandom = () => candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0];
  // A country's largest piece of land, and its centre.
  function largestPiece(f) {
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
  const labelPoint = (f) => d3.geoCentroid(largestPiece(f));
  // Rivers: one long enough to read in the small preview.
  const riverPicks = rivers.map((r) => {
    const f = { type: 'Feature', geometry: { type: 'MultiLineString', coordinates: r.lines } };
    return { e: { c: r.name, ll: r.ll }, f, b: d3.geoBounds(f) };
  }).filter(({ b }) => b[0][0] <= b[1][0] && Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]) > 8);
  // Borders: a country with at least three neighbours, on its own with two of them named.
  const geomsLo = topo.objects.countries.geometries;
  const neighboursLo = topojson.neighbors(geomsLo);
  const borderPick = (() => {
    const pool = candidates.filter(({ f }) => neighboursLo[features.indexOf(f)].length >= 3);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return null;
    candidates.splice(candidates.indexOf(pick), 1);
    return { ...pick, neighbours: neighboursLo[features.indexOf(pick.f)].map((j) => features[j]) };
  })();
  const previews = [
    { cv: $('bordersThumb'), pick: borderPick, borders: true },
    { cv: $('capitalsThumb'), pick: takeRandom(), capital: true },
    { cv: $('countriesThumb'), pick: takeRandom(), capital: false },
    { cv: $('riversThumb'), pick: riverPicks[Math.floor(Math.random() * riverPicks.length)], river: true },
  ].filter((t) => t.cv && t.pick);
  for (const t of previews) {
    const e = t.pick.e;
    t.cv.setAttribute('title', t.capital ? `${e.c}: ${e.display || e.cap}` : e.c);
  }

  function tag(c, text, x, y, w, h, centred) {
    c.font = `600 15px ${pal.display}`;
    const tw = c.measureText(text).width, th = 26, padX = 9, bw = tw + padX * 2;
    let lx = centred ? x - bw / 2 : x;
    if (!centred && lx + bw > w - 6) lx = x - 26 - bw; // no room on the right of the dot
    lx = Math.min(Math.max(lx, 6), w - bw - 6);
    const ly = Math.min(Math.max(y - th / 2, 6), h - th - 6);
    c.beginPath(); c.roundRect(lx, ly, bw, th, 7);
    c.fillStyle = pal.surface; c.fill();
    c.lineWidth = 1; c.strokeStyle = pal.line; c.stroke();
    c.fillStyle = pal.text;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillText(text, lx + padX, ly + th / 2 + 1);
  }

  function drawPreview({ cv, pick, capital, river, borders }) {
    const s = sizeCanvas(cv);
    if (!s) return;
    const { c, w, h } = s;
    // Borders frames the country's mainland (South Africa's far-off islands would shrink it to a dot).
    const [[x0, y0], [x1, y1]] = d3.geoBounds(borders ? largestPiece(pick.f) : pick.f);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pad = river ? 0.75 : borders ? 1.4 : 1.5;
    const dx = Math.max((x1 - x0) * pad, 9), dy = Math.max((y1 - y0) * pad, 6);
    const p = d3.geoMercator().precision(0).rotate([-cx, 0]);
    p.fitExtent([[0, 0], [w, h]], { type: 'MultiPoint', coordinates: [[cx - dx, cy - dy], [cx + dx, cy + dy], [cx - dx, cy + dy], [cx + dx, cy - dy]] });
    const pth = d3.geoPath(p, c);
    if (borders) { c.fillStyle = pal.ocean; c.fillRect(0, 0, w, h); } // the country floats in empty space
    else drawBase(c, w, h, pth);
    if (river) {
      // The river as the game draws it: a wide orange glow under a darker line, and a "?".
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath(); pth(pick.f);
      c.globalAlpha = 0.85; c.lineWidth = 8; c.strokeStyle = pal.target; c.stroke();
      c.globalAlpha = 1; c.lineWidth = 2.4; c.strokeStyle = pal.targetStroke; c.stroke();
      const [px, py] = p(pick.e.ll);
      tag(c, '?', px, py - 22, w, h, true);
      return;
    }
    if (borders) {
      // Two neighbours, as if just named.
      c.beginPath();
      for (const f of pick.neighbours.slice(0, 2)) pth(f);
      c.fillStyle = pal.correct; c.fill();
      c.lineWidth = 0.6; c.strokeStyle = pal.border; c.stroke();
    }
    c.beginPath(); pth(pick.f);
    c.fillStyle = pal.target; c.fill();
    c.lineWidth = 1.2; c.strokeStyle = pal.targetStroke; c.stroke();

    if (borders) {
      const [px, py] = p(labelPoint(pick.f));
      tag(c, pick.e.c, px, py, w, h, true);
      return;
    }
    if (!capital) {
      const [px, py] = p(labelPoint(pick.f));
      tag(c, '?', px, py, w, h, true);
      return;
    }
    // Capital: a ringed dot and a name tag, like the marker in the game.
    const [px, py] = p(pick.e.ll);
    c.beginPath(); c.arc(px, py, 7, 0, 2 * Math.PI);
    c.fillStyle = pal.surface; c.fill();
    c.beginPath(); c.arc(px, py, 5, 0, 2 * Math.PI);
    c.lineWidth = 3.5; c.strokeStyle = pal.text; c.stroke();
    c.beginPath(); c.arc(px, py, 2.6, 0, 2 * Math.PI);
    c.fillStyle = pal.surface; c.fill();
    tag(c, pick.e.display || pick.e.cap, px + 13, py, w, h, false);
  }
  // CapTap: a globe with a capital marked on it.
  const captapCv = $('captapThumb');
  const globeCapital = countries[Math.floor(Math.random() * countries.length)];
  function drawGlobe() {
    if (!captapCv || !globeCapital) return;
    const s = sizeCanvas(captapCv);
    if (!s) return;
    const { c, w, h } = s;
    const [lon, lat] = globeCapital.ll;
    const p = d3.geoOrthographic().precision(0.3).rotate([-lon, -clampTilt(lat)]).fitExtent([[18, 18], [w - 18, h - 18]], { type: 'Sphere' });
    const pth = d3.geoPath(p, c);
    c.fillStyle = pal.space; c.fillRect(0, 0, w, h);
    c.beginPath(); pth({ type: 'Sphere' });
    c.fillStyle = pal.ocean; c.fill();
    c.beginPath(); pth(graticule);
    c.lineWidth = 0.6; c.strokeStyle = pal.grat; c.stroke();
    c.beginPath(); pth(land);
    c.fillStyle = pal.land; c.fill();
    c.beginPath(); pth(borders);
    c.lineWidth = 0.5; c.strokeStyle = pal.border; c.stroke();
    c.beginPath(); pth({ type: 'Sphere' });
    c.lineWidth = 1.2; c.strokeStyle = pal.line; c.stroke();
    // The capital: a ringed dot, as in Capitals.
    const [px, py] = p([lon, lat]);
    c.beginPath(); c.arc(px, py, 7, 0, 2 * Math.PI);
    c.fillStyle = pal.surface; c.fill();
    c.beginPath(); c.arc(px, py, 5, 0, 2 * Math.PI);
    c.lineWidth = 3.5; c.strokeStyle = pal.target; c.stroke();
    c.beginPath(); c.arc(px, py, 2.6, 0, 2 * Math.PI);
    c.fillStyle = pal.surface; c.fill();
  }
  function clampTilt(lat) { return Math.max(-35, Math.min(35, lat)); }
  const drawThumb = () => { previews.forEach(drawPreview); drawGlobe(); };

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
