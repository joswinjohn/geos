// Shared by every Geos page. Loaded in <head> so the saved (or system) theme
// is applied before first paint, without a flash.
(function () {
  var t = null;
  try {
    // Carry over data saved under older names: first "capitals.*" (before the rename to Geos),
    // then "geos.settings" / "geos.best" (before each game had its own settings and scores).
    var moves = [
      ['capitals.theme', 'geos.theme'],
      ['capitals.settings', 'geos.capitals.settings'],
      ['capitals.best', 'geos.capitals.best'],
      ['geos.settings', 'geos.capitals.settings'],
      ['geos.best', 'geos.capitals.best'],
    ];
    moves.forEach(function (m) {
      var old = localStorage.getItem(m[0]);
      if (old != null && localStorage.getItem(m[1]) == null) localStorage.setItem(m[1], old);
      localStorage.removeItem(m[0]);
    });
    t = JSON.parse(localStorage.getItem('geos.theme'));
  } catch (e) {}
  if (t !== 'light' && t !== 'dark') {
    t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', t);
})();
