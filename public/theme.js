// Shared by every Geos page. Loaded in <head> so the saved (or system) theme
// is applied before first paint, without a flash.
(function () {
  var t = null;
  try {
    // Carry over settings and best scores saved before the rename from Capitals to Geos.
    ['theme', 'settings', 'best'].forEach(function (k) {
      var old = localStorage.getItem('capitals.' + k);
      if (old != null && localStorage.getItem('geos.' + k) == null) localStorage.setItem('geos.' + k, old);
      localStorage.removeItem('capitals.' + k);
    });
    t = JSON.parse(localStorage.getItem('geos.theme'));
  } catch (e) {}
  if (t !== 'light' && t !== 'dark') {
    t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', t);
})();
