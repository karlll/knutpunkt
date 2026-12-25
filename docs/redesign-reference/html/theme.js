/*
 * Preview helper for the reference screens. Not part of the app.
 *   ?theme=light | ?theme=dark   force a theme (default: follow the system)
 *   ?state=errors                Settings: show the validation error
 *   ?state=failed                Server settings: show the load error
 */
(function () {
  var params = new URLSearchParams(location.search);
  var theme = params.get('theme');
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  var state = (params.get('state') || '').split(',').filter(Boolean);
  window.kpState = state;

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-if]').forEach(function (el) {
      var key = el.getAttribute('data-if');
      var negate = key.charAt(0) === '!';
      var on = state.indexOf(negate ? key.slice(1) : key) >= 0;
      el.hidden = negate ? on : !on;
    });
    if (theme) {
      document.querySelectorAll('a[href$=".html"]').forEach(function (a) {
        a.setAttribute('href', a.getAttribute('href') + '?theme=' + theme);
      });
    }
  });
})();
