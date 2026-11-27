/* Мелкие помощники интерфейса: экранирование, иконки, тосты, модалки, фото. */
(function () {
  'use strict';

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SVG_BASE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';

  function ico(paths) {
    return '<svg ' + SVG_BASE + '>' + paths + '</svg>';
  }

  var icons = {
    gift: ico('<rect x="3" y="8" width="18" height="13" rx="3"/><path d="M12 8v13M3 12h18"/><path d="M12 8C9.5 8 7 7 7 4.8 7 3.2 8.3 2 10 2c1.7 0 2 1.8 2 6Z"/><path d="M12 8c2.5 0 5-1 5-3.2C17 3.2 15.7 2 14 2c-1.7 0-2 1.8-2 6Z"/>'),
    home: ico('<path d="M3 10.7 12 3l9 7.7"/><path d="M5.5 9.5V21h13V9.5"/><path d="M10 21v-5h4v5"/>'),
    list: ico('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    chat: ico('<path d="M21 12a8 8 0 0 1-8 8H4l2.2-4.1A8 8 0 1 1 21 12Z"/>'),
    copy: ico('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5.5 15.5v-10a2 2 0 0 1 2-2h8"/>'),
    check: ico('<path d="m4.5 12.5 5 5 10-11"/>'),
    plus: ico('<path d="M12 5v14M5 12h14"/>'),
    pencil: ico('<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.5 6.5 3 3"/>'),
    trash: ico('<path d="M4 7h16M9 7V4h6v3"/><path d="m6.5 7 1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>'),
    x: ico('<path d="M6 6 18 18M18 6 6 18"/>'),
    arrow: ico('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    calendar: ico('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
    wallet: ico('<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 9h18"/><circle cx="16.5" cy="14" r="1.3" fill="currentColor" stroke="none"/>'),
    mask: ico('<path d="M4 9c2.5-3.5 13.5-3.5 16 0-1 5.5-4 8-8 8s-7-2.5-8-8Z"/><path d="M8.5 12h1.5M14 12h1.5"/><path d="M10 15c1.2.8 2.8.8 4 0"/>'),
    logout: ico('<path d="M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/><path d="m16 16 5-4-5-4M21 12H9"/>'),
    lock: ico('<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    share: ico('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
    dots: ico('<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
    user: ico('<circle cx="12" cy="8" r="4"/><path d="M4.5 21c1.4-4 4-6 7.5-6s6.1 2 7.5 6"/>'),
    flame: ico('<path d="M12 21c3.9 0 6.5-2.7 6.5-6.4 0-3.5-2.4-5.5-3.4-8.4-.3-.9-1.5-1.1-2-.2-.7 1.1-1 2.4-1.1 3.7-.1.8-1.1 1.1-1.6.5-.5-.6-.8-1.3-.9-2-.2-.9-1.3-1.2-1.7-.4C6.6 10.2 5.5 12.3 5.5 14.6 5.5 18.3 8.1 21 12 21Z"/>'),
    alert: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/>'),
    info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>'),
    send: ico('<path d="m4 12 16-8-5 16-4-6-7-2Z"/>'),
    clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
    eye: ico('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>')
  };

  function toast(message, type) {
    var box = document.getElementById('toasts');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    var glyph = type === 'error' ? icons.alert : type === 'success' ? icons.check : icons.info;
    el.innerHTML = glyph + '<span>' + esc(message) + '</span>';
    box.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .2s, transform .2s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(function () { el.remove(); }, 220);
    }, 3600);
  }

  var lastFocus = null;

  function openModal(opts) {
    opts = opts || {};
    var root = document.getElementById('modal-root');
    document.querySelectorAll('#toasts .toast').forEach(function (el) { el.remove(); });
    lastFocus = document.activeElement;
    var wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML =
      '<div class="modal-card' + (opts.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || 'Диалог') + '" tabindex="-1">' +
        '<div class="modal-head"><div><h2 class="modal-title">' + esc(opts.title || '') + '</h2>' +
          (opts.sub ? '<p class="modal-sub">' + esc(opts.sub) + '</p>' : '') +
        '</div><button type="button" class="icon-btn modal-close" aria-label="Закрыть">' + icons.x + '</button></div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        (opts.footer || '') +
      '</div>';
    root.appendChild(wrap);
    document.body.style.overflow = 'hidden';

    var card = wrap.querySelector('.modal-card');
    var closed = false;

    function close() {
      if (closed) return;
      closed = true;
      wrap.remove();
      if (!root.children.length) document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      if (lastFocus && typeof lastFocus.focus === 'function') {
        try { lastFocus.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
      if (opts.onClose) opts.onClose();
    }

    function onKey(event) {
      if (event.key === 'Escape' && opts.dismissible !== false) close();
    }

    wrap.querySelector('.modal-close').addEventListener('click', close);
    if (opts.dismissible !== false) {
      wrap.addEventListener('mousedown', function (event) {
        if (event.target === wrap) close();
      });
    }
    document.addEventListener('keydown', onKey);

    requestAnimationFrame(function () {
      var first = card.querySelector('input, textarea, select, button:not(.modal-close)');
      (first || card).focus();
    });

    if (opts.onMount) opts.onMount(card, close);
    return { card: card, close: close, wrap: wrap };
  }

  function confirmDialog(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var settled = false;
      function settle(value) {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      }
      openModal({
        title: opts.title || 'Подтвердите действие',
        sub: opts.sub,
        body: opts.text ? '<p>' + esc(opts.text) + '</p>' : '',
        footer:
          '<div class="modal-actions">' +
            '<button type="button" class="btn btn-ghost" data-cancel>' + esc(opts.cancel || 'Отмена') + '</button>' +
            '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : '') + '" data-ok>' + esc(opts.confirm || 'Подтвердить') + '</button>' +
          '</div>',
        onMount: function (card, close) {
          card.querySelector('[data-cancel]').addEventListener('click', function () { settle(false); close(); });
          card.querySelector('[data-ok]').addEventListener('click', function () { settle(true); close(); });
        },
        onClose: function () { settle(false); }
      });
    });
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) {
        reject(new Error('Это не изображение'));
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        reject(new Error('Фото больше 25 МБ'));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Не удалось прочитать файл')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Не удалось прочитать фото')); };
        img.onload = function () {
          var maxSide = 1000;
          var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          var w = Math.max(1, Math.round(img.width * scale));
          var h = Math.max(1, Math.round(img.height * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var quality = 0.86;
          var data = canvas.toDataURL('image/jpeg', quality);
          while (data.length * 0.75 > 900000 && quality > 0.4) {
            quality -= 0.1;
            data = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(data);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function plural(n, forms) {
    var n10 = n % 10;
    var n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return forms[0];
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
    return forms[2];
  }

  var moneyFmt = new Intl.NumberFormat('ru-RU');

  function money(value) {
    return moneyFmt.format(value) + ' ₽';
  }

  function parseDateOnly(value) {
    var parts = String(value).split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0);
  }

  var dateFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  var dateShortFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
  var timeFmt = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

  function fmtDate(value) {
    if (!value) return '';
    return dateFmt.format(parseDateOnly(value));
  }

  function fmtDay(iso) {
    var d = new Date(iso);
    var now = new Date();
    var yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.toDateString() === now.toDateString()) return 'Сегодня';
    if (d.toDateString() === yesterday.toDateString()) return 'Вчера';
    return dateShortFmt.format(d);
  }

  function dayKey(iso) {
    var d = new Date(iso);
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }

  function fmtTime(iso) {
    return timeFmt.format(new Date(iso));
  }

  function todayIso() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function addDaysIso(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function initials(name) {
    var trimmed = String(name || '').trim();
    if (!trimmed) return '?';
    return trimmed.slice(0, 1).toUpperCase();
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) { /* fallback ниже */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.classList.add('is-loading');
      button.innerHTML = '<span class="spinner" style="width:17px;height:17px;border-width:2px;border-top-color:currentColor"></span><span>' + esc(label || 'Секунду…') + '</span>';
    } else {
      button.disabled = false;
      button.classList.remove('is-loading');
      if (button.dataset.label) {
        button.innerHTML = button.dataset.label;
        delete button.dataset.label;
      }
    }
  }

  window.Ui = {
    esc: esc,
    icons: icons,
    toast: toast,
    openModal: openModal,
    confirm: confirmDialog,
    compressImage: compressImage,
    plural: plural,
    money: money,
    fmtDate: fmtDate,
    fmtDay: fmtDay,
    dayKey: dayKey,
    fmtTime: fmtTime,
    todayIso: todayIso,
    addDaysIso: addDaysIso,
    initials: initials,
    copyText: copyText,
    setBusy: setBusy
  };
})();
