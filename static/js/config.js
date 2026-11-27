/* Настройки размещения.
   Локальный Python-сервер, LAN и временные туннели используют свой API.
   GitHub Pages и другие публичные статические хостинги — Supabase Edge Function. */
(function () {
  'use strict';
  var host = location.hostname;
  var local = location.protocol === 'file:' ||
    /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(host) ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /\.(serveousercontent\.com|tunnelmole\.net|pinggy\.net|pinggy-free\.link|trycloudflare\.com)$/i.test(host);

  window.SANTA_CONFIG = {
    apiBase: local ? '' : 'https://gikjysumrdhmxxmaxclc.supabase.co/functions/v1'
  };
})();
