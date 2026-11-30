/* Приложение «Тайный Санта»: маршруты и экраны. */
(function () {
  'use strict';

  var esc = Ui.esc;
  var icons = Ui.icons;
  var toast = Ui.toast;
  var money = Ui.money;
  var plural = Ui.plural;

  var root = document.getElementById('app');
  var routeSeq = 0;
  var chatTimer = null;
  var lastPath = null;
  var currentState = null;
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Supabase-функция требует непустой URL. Служебный адрес хранится вместо пустой
  // ссылки, а интерфейс показывает «Ссылка не указана» и не рисует «Купить».
  var NO_LINK_URL = 'https://no-link.invalid/';

  /* ------------------------------------------------------------ utils */

  function navigate(path) {
    if (location.hash === '#' + path) render();
    else location.hash = '#' + path;
  }

  function parseRoute() {
    var raw = (location.hash || '#/').slice(1);
    var path = raw.split('?')[0];
    var seg = path.split('/').filter(Boolean);
    if (!seg.length) return { name: 'landing' };
    if (seg[0] === 'join' && seg[1]) return { name: 'join', token: seg[1] };
    if (seg[0] === 'g' && seg[1]) {
      var token = seg[1];
      if (seg[2] === 'order') return { name: 'order', token: token };
      if (seg[2] === 'chats') {
        return { name: 'chats', token: token, role: seg[3] === 'santa' ? 'santa' : 'target' };
      }
      return { name: 'home', token: token };
    }
    return { name: 'landing' };
  }

  function stopChatPolling() {
    if (chatTimer) {
      clearInterval(chatTimer);
      chatTimer = null;
    }
  }

  function closeOverlay() {
    var ov = document.getElementById('draw-overlay') || document.getElementById('reveal-overlay');
    if (ov) ov.remove();
    document.body.style.overflow = '';
  }

  function brand(href) {
    return '<a class="brand" href="' + esc(href || '#/') + '">' +
      '<span class="brand-badge">' + icons.gift + '</span>' +
      '<span class="brand-text">Тайный <b>Санта</b></span>' +
      '</a>';
  }

  function topbarLanding() {
    return '<header class="topbar"><div class="shell topbar-inner">' + brand('#/') +
      '<div class="topbar-actions"><button class="btn btn-ghost btn-sm" type="button" data-enter-link aria-label="Войти по ссылке">' +
      icons.lock + '<span>Войти<span class="btn-more"> по ссылке</span></span></button></div></div></header>';
  }

  function topbarGame(token, name) {
    return '<header class="topbar"><div class="shell topbar-inner">' + brand('#/g/' + token) +
      '<div class="topbar-actions">' +
      '<span class="user-chip">' + avatar(name, 'cream') + '<span class="u-name">' + esc(name) + '</span></span>' +
      '<button class="icon-btn" type="button" data-logout aria-label="Выйти из игры" title="Выйти">' + icons.logout + '</button>' +
      '</div></div></header>';
  }

  function avatar(name, cls) {
    return '<div class="avatar ' + (cls || '') + '">' + esc(Ui.initials(name)) + '</div>';
  }

  function bottomNav(token, active, unread, opts) {
    opts = opts || {};
    if (opts.organizerOnly) {
      return '<nav class="bottom-nav" aria-label="Разделы игры"><div class="nav-inner">' +
        '<a class="nav-item ' + (active === 'home' ? 'active' : '') + '" href="#/g/' + esc(token) + '">' + icons.home + '<span>Главная</span></a>' +
        '<button class="nav-item" type="button" data-scroll-pairs>' + icons.mask + '<span>Пары</span></button>' +
        '<button class="nav-item" type="button" data-scroll-players>' + icons.user + '<span>Участники</span></button>' +
        '</div></nav>';
    }
    var badge = unread ? '<span class="nav-badge">' + (unread > 9 ? '9+' : unread) + '</span>' : '';
    return '<nav class="bottom-nav" aria-label="Разделы игры"><div class="nav-inner">' +
      '<a class="nav-item ' + (active === 'home' ? 'active' : '') + '" href="#/g/' + esc(token) + '">' + icons.home + '<span>Главная</span></a>' +
      '<a class="nav-item ' + (active === 'order' ? 'active' : '') + '" href="#/g/' + esc(token) + '/order">' + icons.gift + '<span>Заказ</span></a>' +
      '<a class="nav-item ' + (active === 'chats' ? 'active' : '') + '" href="#/g/' + esc(token) + '/chats/target">' + icons.chat + '<span>Чаты</span>' + badge + '</a>' +
      '</div></nav>';
  }

  function gameChips(game, showCount) {
    var html = '<span class="chip">' + icons.calendar + esc(Ui.fmtDate(game.exchange_date)) + '</span>';
    if (game.budget) html += '<span class="chip">' + icons.wallet + 'до ' + esc(money(game.budget)) + '</span>';
    if (showCount && game.count !== null && game.count !== undefined) {
      html += '<span class="chip">' + icons.user + game.count + ' из ' + game.limit + '</span>';
    }
    return html;
  }

  function guardAuthError(err, token) {
    if (err && err.status === 401) {
      Api.setToken(token, null);
      toast('Сессия истекла — войдите снова', 'error');
      navigate('/join/' + encodeURIComponent(token));
      return true;
    }
    return false;
  }

  function showFormError(form, message) {
    var box = form.querySelector('.form-alert');
    if (box) {
      box.textContent = message;
      box.classList.add('show');
    }
  }

  function clearFormError(form) {
    var box = form.querySelector('.form-alert');
    if (box) {
      box.textContent = '';
      box.classList.remove('show');
    }
  }

  function markBad(input) {
    if (!input) return;
    input.classList.add('bad');
    input.addEventListener('input', function () { input.classList.remove('bad'); }, { once: true });
  }

  function focusBad(form) {
    var bad = form.querySelector('.input.bad');
    if (bad) {
      bad.focus();
      if (bad.select) bad.select();
    }
  }

  function renderFatal(title, text) {
    root.innerHTML = topbarLanding() +
      '<main class="error-screen"><div class="empty-art" style="margin:0 auto 14px">' + icons.alert + '</div>' +
      '<h1>' + esc(title) + '</h1><p>' + esc(text) + '</p>' +
      '<a class="btn" href="#/">На главную</a></main>';
    bindLandingChrome();
  }

  /* ------------------------------------------------------------ landing */

  function heroArt() {
    return '<svg viewBox="0 0 420 400" role="img" aria-label="Бургер в шапке Санты">' +
      '<defs><linearGradient id="bunGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#FFDCA6"/><stop offset="1" stop-color="#EFB05D"/></linearGradient></defs>' +
      '<circle cx="210" cy="208" r="166" fill="#FFD9B8"/>' +
      '<circle cx="210" cy="208" r="166" fill="none" stroke="#502314" stroke-width="4" stroke-dasharray="9 13" opacity=".28"/>' +
      '<ellipse cx="210" cy="352" rx="118" ry="17" fill="#502314" opacity=".14"/>' +
      '<path d="M94 300q0 36 116 36t116-36z" fill="url(#bunGrad)" stroke="#502314" stroke-width="6" stroke-linejoin="round"/>' +
      '<rect x="88" y="269" width="244" height="37" rx="18.5" fill="#5B2A17" stroke="#502314" stroke-width="6"/>' +
      '<path d="M84 257h252l-15 27h-21l-14-16-27 16h-31l-15-16-27 16h-23l-15-16-19 16h-21z" fill="#FFB93D" stroke="#502314" stroke-width="6" stroke-linejoin="round"/>' +
      '<ellipse cx="210" cy="250" rx="122" ry="16" fill="#D62300" stroke="#502314" stroke-width="6"/>' +
      '<path d="M84 242q0-94 126-94t126 94z" fill="url(#bunGrad)" stroke="#502314" stroke-width="6" stroke-linejoin="round"/>' +
      '<g fill="#FFF6E4">' +
      '<ellipse cx="156" cy="196" rx="8" ry="5" transform="rotate(-20 156 196)"/>' +
      '<ellipse cx="196" cy="178" rx="8" ry="5" transform="rotate(8 196 178)"/>' +
      '<ellipse cx="238" cy="180" rx="8" ry="5" transform="rotate(-8 238 180)"/>' +
      '<ellipse cx="276" cy="200" rx="8" ry="5" transform="rotate(18 276 200)"/>' +
      '<ellipse cx="208" cy="210" rx="7" ry="4.5" transform="rotate(-4 208 210)"/>' +
      '<ellipse cx="252" cy="212" rx="7" ry="4.5" transform="rotate(12 252 212)"/>' +
      '</g>' +
      '<path d="M122 152q16-86 118-88 60-1 86 34-32-8-46 8-14 16-6 34-62 24-152 12z" fill="#D62300" stroke="#502314" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M114 154q80 26 156 10 10 10 16 20-92 26-178-8z" fill="#FFF9F1" stroke="#502314" stroke-width="6" stroke-linejoin="round"/>' +
      '<circle cx="334" cy="92" r="21" fill="#FFF9F1" stroke="#502314" stroke-width="6"/>' +
      '<g stroke="#502314" stroke-width="4" stroke-linecap="round" opacity=".55">' +
      '<path d="M72 120v18M63 129h18"/><path d="M348 214v14M341 221h14"/><path d="M78 250v12M72 256h12"/>' +
      '</g>' +
      '<circle cx="352" cy="160" r="6" fill="#FF8732" stroke="#502314" stroke-width="3"/>' +
      '<circle cx="66" cy="196" r="5" fill="#D62300" stroke="#502314" stroke-width="3"/>' +
      '</svg>';
  }

  function renderLanding() {
    currentState = null;
    document.title = 'Тайный Санта — по-королевски';
    root.innerHTML = topbarLanding() +
      '<main class="shell">' +
        '<section class="hero">' +
          '<div class="hero-copy">' +
            '<div class="eyebrow"><span class="dot"></span>Игра для своих · 3–50 человек</div>' +
            '<h1>Тайный Санта<span class="accent">по-королевски</span></h1>' +
            '<p class="hero-sub">Соберите меню желаний, бросьте жребий и обменивайтесь подарками. Без регистрации по почте, без лишней суеты — и с анонимным чатом для подсказок.</p>' +
            '<div class="hero-facts">' +
              '<span class="fact">' + icons.lock + 'Только имя и PIN</span>' +
              '<span class="fact">' + icons.flame + 'Жеребьёвка на сервере</span>' +
              '<span class="fact">' + icons.mask + 'Анонимный чат</span>' +
            '</div>' +
            '<div class="hero-cta">' +
              '<button class="btn btn-lg" type="button" data-scroll-create>' + icons.gift + 'Открыть игру</button>' +
              '<button class="btn btn-ghost btn-lg" type="button" data-enter-link>' + icons.lock + 'У меня есть ссылка</button>' +
            '</div>' +
          '</div>' +
          '<div class="hero-art">' + heroArt() + '</div>' +
        '</section>' +

        '<section class="create-panel panel" id="create">' +
          '<div class="panel-head create-head">' +
            '<div><div class="eyebrow"><span class="dot"></span>Организатор</div>' +
            '<h2 class="panel-title">Открыть игру</h2>' +
            '<p class="panel-sub">Вы станете первым участником и получите ссылку для остальных.</p></div>' +
            '<span class="stamp">Заказ № 001</span>' +
          '</div>' +
          '<form id="create-form" novalidate>' +
            '<div class="form-alert" role="alert"></div>' +
            '<div class="form-grid">' +
              '<div class="field full"><label class="label" for="c-title">Название игры</label>' +
                '<input id="c-title" name="title" class="input" maxlength="60" value="Тайный Санта" autocomplete="off" required></div>' +
              '<div class="field"><label class="label" for="c-date">Дата обмена</label>' +
                '<input id="c-date" name="date" class="input" type="date" value="' + Ui.addDaysIso(28) + '" min="' + Ui.todayIso() + '" required></div>' +
              '<div class="field"><label class="label" for="c-budget">Бюджет <span class="opt">необязательно</span></label>' +
                '<input id="c-budget" name="budget" class="input" type="number" inputmode="numeric" min="1" max="1000000" step="1" placeholder="Например, 1500">' +
                '<span class="hint">Рекомендуемая сумма, ₽</span></div>' +
              '<div class="field full"><label class="label" for="c-name">Ваше имя</label>' +
                '<input id="c-name" name="name" class="input" maxlength="30" placeholder="Как вас зовут?" autocomplete="nickname" required></div>' +
              '<div class="field full"><label class="label">Ваша роль</label>' +
                '<div class="role-grid">' +
                  '<label class="role-card"><input type="radio" name="role" value="player" checked>' +
                    '<span class="role-body"><b>Играю тоже</b><span>Получу подарок и буду дарить.</span></span></label>' +
                  '<label class="role-card"><input type="radio" name="role" value="organizer">' +
                    '<span class="role-body"><b>Только организатор</b><span>Управляю игрой, в обмене не участвую.</span></span></label>' +
                '</div>' +
                '<span class="hint">Имя и PIN нужны для входа и управления. Участники не увидят ни ваш профиль, ни список друг друга.</span>' +
              '</div>' +
              '<div class="field"><label class="label" for="c-pin">PIN из 4 цифр</label>' +
                '<input id="c-pin" name="pin" class="input pin" type="password" inputmode="numeric" maxlength="4" pattern="\\d{4}" autocomplete="new-password" placeholder="••••" required>' +
                '<span class="hint">По нему вы войдёте с другого устройства.</span></div>' +
              '<div class="field"><label class="label" for="c-pin2">Повторите PIN</label>' +
                '<input id="c-pin2" name="pin2" class="input pin" type="password" inputmode="numeric" maxlength="4" pattern="\\d{4}" autocomplete="new-password" placeholder="••••" required></div>' +
            '</div>' +
            '<div class="form-actions">' +
              '<button class="btn btn-lg" type="submit">' + icons.flame + 'Создать игру</button>' +
              '<span class="hint">Ссылка-приглашение появится сразу после создания.</span>' +
            '</div>' +
          '</form>' +
        '</section>' +

        '<section class="steps-section">' +
          '<div class="steps-head"><div><div class="eyebrow"><span class="dot"></span>Как это работает</div>' +
          '<h2>Три шага до подарка</h2></div></div>' +
          '<div class="steps-list">' +
            '<div class="step"><div class="step-num">1</div><h3>Откройте игру</h3><p>Название, дата и бюджет. Вы сразу участник и организатор — отдельного аккаунта нет.</p></div>' +
            '<div class="step"><div class="step-num">2</div><h3>Соберите меню</h3><p>До 10 желаний с фото, ценой и ссылкой на магазин. Можно править до и после жеребьёвки.</p></div>' +
            '<div class="step"><div class="step-num">3</div><h3>Бросьте жребий</h3><p>Сервер раздаст пары. Каждый увидит только своего подопечного и сможет написать ему анонимно.</p></div>' +
          '</div>' +
        '</section>' +
      '</main>' +
      '<footer class="footer"><div class="shell"><p>Логотипы и фирменные знаки Burger King не используются — только настроение, цвета и аппетитные формы. «Тайный Санта» для своей компании.</p></div></footer>';

    bindLandingChrome();
    bindCreateForm();
  }

  function bindLandingChrome() {
    document.querySelectorAll('[data-enter-link]').forEach(function (enter) {
      enter.addEventListener('click', openEntryModal);
    });
    document.querySelectorAll('[data-scroll-create]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById('create');
        if (!target) return;
        target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        var input = document.getElementById('c-name');
        if (input) setTimeout(function () { input.focus({ preventScroll: true }); }, reducedMotion ? 0 : 450);
      });
    });
  }

  function extractToken(value) {
    value = String(value || '').trim();
    if (!value) return null;
    if (/^[A-Za-z0-9_-]{10,80}$/.test(value)) return value;
    try {
      var url = new URL(value, location.origin);
      var m = url.pathname.match(/\/i\/([A-Za-z0-9_-]+)/) ||
        url.pathname.match(/\/g\/([A-Za-z0-9_-]+)/) ||
        (url.hash || '').match(/\/join\/([A-Za-z0-9_-]+)/);
      if (m) return m[1];
      var seg = url.pathname.split('/').filter(Boolean);
      if (seg[0] === 'g' && seg[1]) return seg[1];
    } catch (err) { /* не URL — проверим как токен ниже */ }
    var loose = value.match(/[A-Za-z0-9_-]{16,80}/);
    return loose ? loose[0] : null;
  }

  function openEntryModal() {
    Ui.openModal({
      title: 'Войти по ссылке',
      sub: 'Вставьте ссылку-приглашение от организатора.',
      body: '<form id="entry-form" novalidate><div class="form-alert" role="alert"></div>' +
        '<div class="field"><label class="label" for="entry-link">Ссылка или код игры</label>' +
        '<input id="entry-link" class="input mono" placeholder="https://.../i/xxxxx" autocomplete="off"></div></form>',
      footer: '<div class="modal-actions"><button class="btn" type="button" data-go>Перейти</button></div>',
      onMount: function (card, close) {
        var form = card.querySelector('#entry-form');
        var input = card.querySelector('#entry-link');
        var go = card.querySelector('[data-go]');
        function submit() {
          var token = extractToken(input.value);
          if (!token) {
            showFormError(form, 'Не похоже на ссылку игры. Скопируйте её целиком.');
            markBad(input);
            input.focus();
            return;
          }
          close();
          navigate('/join/' + token);
        }
        go.addEventListener('click', submit);
        form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
        });
      }
    });
  }

  function bindCreateForm() {
    var form = document.getElementById('create-form');
    if (!form) return;

    form.querySelectorAll('input.pin').forEach(function (input) {
      input.addEventListener('input', function () {
        input.value = input.value.replace(/\D/g, '').slice(0, 4);
      });
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      clearFormError(form);
      form.querySelectorAll('.input.bad').forEach(function (el) { el.classList.remove('bad'); });

      var title = form.querySelector('#c-title').value.trim();
      var date = form.querySelector('#c-date').value;
      var budget = form.querySelector('#c-budget').value.trim();
      var name = form.querySelector('#c-name').value.trim();
      var pin = form.querySelector('#c-pin').value.trim();
      var pin2 = form.querySelector('#c-pin2').value.trim();
      var roleInput = form.querySelector('input[name="role"]:checked');
      var isPlayer = !roleInput || roleInput.value === 'player';

      if (!title) { showFormError(form, 'Дайте игре название.'); markBad(form.querySelector('#c-title')); focusBad(form); return; }
      if (!date) { showFormError(form, 'Выберите дату обмена.'); markBad(form.querySelector('#c-date')); focusBad(form); return; }
      if (!name || name.length < 2) { showFormError(form, 'Напишите своё имя — минимум 2 символа.'); markBad(form.querySelector('#c-name')); focusBad(form); return; }
      if (!/^\d{4}$/.test(pin)) { showFormError(form, 'PIN — ровно 4 цифры.'); markBad(form.querySelector('#c-pin')); focusBad(form); return; }
      if (pin !== pin2) { showFormError(form, 'PIN и повтор не совпадают.'); markBad(form.querySelector('#c-pin2')); focusBad(form); return; }
      if (budget && (!/^\d+$/.test(budget) || Number(budget) < 1)) {
        showFormError(form, 'Бюджет — целое число рублей или пустое поле.');
        markBad(form.querySelector('#c-budget'));
        focusBad(form);
        return;
      }

      var button = form.querySelector('button[type="submit"]');
      Ui.setBusy(button, true, 'Открываем…');
      try {
        var res = await Api.createGame({
          title: title,
          exchange_date: date,
          budget: budget ? Number(budget) : null,
          name: name,
          pin: pin,
          is_player: isPlayer
        });
        Api.setToken(res.token, res.session);
        toast('Игра создана. Ссылка готова!', 'success');
        navigate('/g/' + res.token);
      } catch (err) {
        showFormError(form, err.message);
        toast(err.message, 'error');
        Ui.setBusy(button, false);
      }
    });
  }

  /* ------------------------------------------------------------ join */

  async function renderJoin(token, seq) {
    currentState = null;
    root.innerHTML = '<div class="loading"><div class="spinner"></div><div>Открываем игру…</div></div>';

    var game;
    try {
      game = await Api.publicGame(token);
    } catch (err) {
      if (seq !== routeSeq) return;
      root.innerHTML = topbarLanding() +
        '<main class="error-screen"><div class="empty-art" style="margin:0 auto 14px">' + icons.alert + '</div>' +
        '<h1>Ссылка не работает</h1><p>' + esc(err.message) + '</p>' +
        '<a class="btn" href="#/">На главную</a></main>';
      bindLandingChrome();
      return;
    }
    if (seq !== routeSeq) return;
    document.title = game.title + ' — вход в игру';

    if (Api.tokenFor(token)) {
      try {
        await Api.state(token);
        if (seq !== routeSeq) return;
        navigate('/g/' + token);
        return;
      } catch (err) {
        if (err.status === 401) Api.setToken(token, null);
      }
    }
    if (seq !== routeSeq) return;

    var seatNote = '';
    if (game.drawn) {
      seatNote = '<div class="join-banner">Жребий уже брошен — новые участники не добавляются. Войти могут только те, кто зарегистрировался раньше.</div>';
    } else if (game.full) {
      seatNote = '<div class="join-banner">Все места заняты.</div>';
    }

    root.innerHTML = topbarLanding() +
      '<main class="shell join-shell"><div class="join-card">' +
        '<div class="join-game">' +
          '<div class="eyebrow" style="color:#FFB98A">Игра ждёт вас</div>' +
          '<h1>' + esc(game.title) + '</h1>' +
          '<div class="chips">' +
            '<span class="chip">' + icons.calendar + esc(Ui.fmtDate(game.exchange_date)) + '</span>' +
            (game.budget ? '<span class="chip">' + icons.wallet + 'до ' + esc(money(game.budget)) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="panel">' +
          '<h2 class="join-title">Зайти в игру</h2>' +
          '<p class="join-sub">Введите имя и PIN из 4 цифр. Если вы уже в игре — введите то же имя. Список участников и их количество видит только организатор.</p>' +
          seatNote +
          '<form id="join-form" novalidate>' +
            '<div class="form-alert" role="alert"></div>' +
            '<div class="field"><label class="label" for="j-name">Ваше имя</label>' +
              '<input id="j-name" class="input" maxlength="30" placeholder="Как вас зовут?" autocomplete="nickname" required>' +
            '</div>' +
            '<div class="field" style="margin-top:12px"><label class="label" for="j-pin">PIN из 4 цифр</label>' +
              '<input id="j-pin" class="input pin" type="password" inputmode="numeric" maxlength="4" pattern="\\d{4}" autocomplete="current-password" placeholder="••••" required>' +
              '<span class="hint">Если вы уже в игре — введите имя, под которым записывались.</span>' +
            '</div>' +
            '<div class="form-actions">' +
              '<button class="btn btn-lg" type="submit">' + icons.gift + 'Войти в игру</button>' +
            '</div>' +
          '</form>' +
          '<div class="join-note">Забыли PIN? До жеребьёвки организатор может задать вам новый и передать его лично. После жеребьёвки сброс PIN недоступен. ' +
            '<span style="color:#8B6A55">PIN хранится только в виде хэша.</span></div>' +
        '</div>' +
      '</div></main>' +
      '<footer class="footer"><div class="shell"><p>Список участников, количество и пары видит только организатор. Участники видят только своё меню и свой заказ.</p></div></footer>';

    bindLandingChrome();

    var form = document.getElementById('join-form');
    var nameInput = document.getElementById('j-name');
    var pinInput = document.getElementById('j-pin');

    pinInput.addEventListener('input', function () {
      pinInput.value = pinInput.value.replace(/\D/g, '').slice(0, 4);
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      clearFormError(form);
      var name = nameInput.value.trim();
      var pin = pinInput.value.trim();
      if (!name || name.length < 2) {
        showFormError(form, 'Напишите имя — минимум 2 символа.');
        markBad(nameInput);
        nameInput.focus();
        return;
      }
      if (!/^\d{4}$/.test(pin)) {
        showFormError(form, 'PIN — ровно 4 цифры.');
        markBad(pinInput);
        pinInput.focus();
        return;
      }
      var button = form.querySelector('button[type="submit"]');
      Ui.setBusy(button, true, 'Заходим…');
      try {
        var res = await Api.joinGame(token, { name: name, pin: pin });
        Api.setToken(token, res.session);
        toast(res.created ? 'Добро пожаловать в игру!' : 'С возвращением!', 'success');
        navigate('/g/' + token);
      } catch (err) {
        showFormError(form, err.message);
        toast(err.message, 'error');
        Ui.setBusy(button, false);
        pinInput.value = '';
        pinInput.focus();
      }
    });
  }

  /* ------------------------------------------------------------ home */

  async function renderHome(token, seq) {
    root.innerHTML = '<div class="loading"><div class="spinner"></div><div>Накрываем стол…</div></div>';
    var state;
    try {
      state = await Api.state(token);
    } catch (err) {
      if (seq !== routeSeq) return;
      if (guardAuthError(err, token)) return;
      renderFatal('Игра не открылась', err.message);
      return;
    }
    if (seq !== routeSeq) return;
    currentState = state;
    document.title = state.game.title + ' — Тайный Санта';

    var game = state.game;
    var me = state.me;
    var isOrg = me.is_organizer;
    var isPlayer = me.is_player !== false;
    var unread = state.chats.unread_target + state.chats.unread_santa;
    var inviteOrigin = location.origin;
    if (state.lan_origin && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)) {
      inviteOrigin = state.lan_origin;
    }
    var dir = location.pathname.replace(/[^/]*$/, '');
    var skip = /\.serveousercontent\.com$/i.test(location.hostname) ? '?serveo-skip-browser-warning=true' : '';
    var inviteUrl = inviteOrigin + dir + skip + '#/join/' + state.invite_token;

    var orderBlock = '';
    if (game.drawn && isPlayer) {
      orderBlock =
        '<div class="order-cta"><div>' +
          '<div class="eyebrow">' + icons.gift + 'Жребий брошен</div>' +
          '<h2>Ваш заказ готов</h2>' +
          '<p>' + (state.order.opened ? 'Загляните в меню подопечного — подарок ждёт идеи.' : 'Сейчас узнаете, кому дарите подарок, и увидите его меню желаний.') + '</p>' +
        '</div><a class="btn btn-orange" href="#/g/' + token + '/order">Открыть заказ' + icons.arrow + '</a></div>';
    } else if (game.drawn && isOrg) {
      orderBlock =
        '<div class="order-cta"><div>' +
          '<div class="eyebrow">' + icons.gift + 'Жребий брошен</div>' +
          '<h2>Пары готовы</h2>' +
          '<p>Вы видите пары как организатор. Не раскрывайте их участникам.</p>' +
        '</div><button class="btn btn-orange" type="button" data-scroll-pairs>Посмотреть пары' + icons.arrow + '</button></div>';
    } else if (isOrg) {
      var percent = Math.min(100, Math.round(game.count / Math.max(1, game.min) * 100));
      orderBlock =
        '<div class="progress-wrap">' +
          '<div class="progress-meta"><span>Собралось <b>' + game.count + '</b> из ' + game.limit + '</span>' +
          '<span>' + (game.count < game.min ? 'нужно минимум ' + game.min : 'можно бросать жребий') + '</span></div>' +
          '<div class="progress"><div class="progress-bar" style="width:' + percent + '%"></div></div>' +
          '<div class="progress-hint">' + (game.count < game.min
            ? 'Ещё ' + (game.min - game.count) + ' — и жребий можно бросать.'
            : 'Жребий бросит организатор, когда все соберутся.') + '</div>' +
        '</div>';
    } else {
      orderBlock =
        '<div class="progress-wrap">' +
          '<div class="progress-hint">Ждём жеребьёвку. Организатор бросит жребий, когда все соберутся.</div>' +
        '</div>';
    }

    var inviteBlock = '';
    if (me.is_organizer && state.invite_token) {
      inviteBlock =
        '<div class="invite">' +
          '<div class="invite-label">Ссылка-приглашение</div>' +
          '<div class="invite-row">' +
            '<input class="invite-input" id="invite-url" readonly value="' + esc(inviteUrl) + '" aria-label="Ссылка-приглашение">' +
            '<button class="btn" type="button" data-copy-invite>' + icons.copy + 'Копировать</button>' +
            (navigator.share ? '<button class="icon-btn" type="button" data-share-invite aria-label="Поделиться ссылкой" style="background:var(--orange);color:var(--brown);border-color:var(--brown)">' + icons.share + '</button>' : '') +
          '</div>' +
        '</div>';
    }

    var items = isPlayer ? state.wishlist : [];
    var grid = '';
    if (isPlayer) {
      if (items.length) {
        grid = '<div class="wishlist-grid">' + items.map(function (item) {
          return menuCard(item, true);
        }).join('') + (items.length < state.max_wishlist
          ? '<button class="menu-card add-card" type="button" data-add-item><span class="plus">' + icons.plus + '</span><span>Добавить<br>позицию</span></button>'
          : '') + '</div>';
      } else {
        grid =
          '<div class="empty-state"><div class="empty-art">' + icons.gift + '</div>' +
          '<h3>Меню пока пустое</h3><p>Добавьте до 10 желаний с фото, ценой и ссылкой. Санта увидит меню после жеребьёвки.</p>' +
          '<button class="btn btn-orange btn-sm" type="button" data-add-item>' + icons.plus + 'Собрать вишлист</button></div>';
      }
    }

    var wishlistSection;
    if (isPlayer) {
      wishlistSection =
        '<section class="panel" id="wishlist">' +
          '<div class="panel-head"><div><h2 class="panel-title">Меню желаний</h2>' +
            '<p class="panel-sub">' + items.length + ' ' + plural(items.length, ['позиция', 'позиции', 'позиций']) + ' из ' + state.max_wishlist + '. ' +
            (game.drawn ? 'Меню можно править и после жребия.' : 'Санта увидит его после жеребьёвки.') + '</p></div>' +
            (items.length && items.length < state.max_wishlist
              ? '<button class="btn btn-orange btn-sm" type="button" data-add-item>' + icons.plus + 'Добавить</button>'
              : '') +
          '</div>' + grid +
          '<div class="wishlist-foot"><span>Фото, цена и ссылка — как в меню.</span><span>' + items.length + ' / ' + state.max_wishlist + '</span></div>' +
        '</section>';
    } else {
      wishlistSection =
        '<section class="panel org-only-note">' +
          '<div class="panel-head"><div><h2 class="panel-title">Вы — только организатор</h2>' +
            '<p class="panel-sub">Вы управляете игрой и видите пары, но не получаете подарок и не участвуете в жеребьёвке. Меню желаний, заказ и чаты недоступны.</p></div></div>' +
        '</section>';
    }

    var players = state.participants.map(function (p) {
      var kebab = '';
      if (isOrg && !p.is_me && !game.drawn) {
        kebab = '<button class="kebab" type="button" data-player-id="' + p.id + '" data-player-name="' + esc(p.name) + '" aria-label="Действия: ' + esc(p.name) + '">' + icons.dots + '</button>';
      }
      return '<div class="player-row">' +
        avatar(p.name, p.is_organizer ? 'red' : '') +
        '<div class="player-info"><div class="player-name">' + esc(p.name) +
          (p.is_organizer ? '<span class="badge org">Организатор</span>' : '') +
          (p.is_me ? '<span class="badge me">Вы</span>' : '') +
        '</div><div class="player-meta">' + p.cards + ' ' + plural(p.cards, ['позиция', 'позиции', 'позиций']) + ' в меню</div></div>' +
        kebab + '</div>';
    }).join('');

    var playersSection = '';
    if (isOrg) {
      playersSection =
        '<section class="panel players-panel" id="players">' +
          '<div class="panel-head"><div><h2 class="panel-title">Кто в игре</h2>' +
            '<p class="panel-sub">' + game.count + ' из ' + game.limit + '. Список виден только организатору.</p></div></div>' +
          '<div class="players">' + (players || '<p class="hint">Пока никто не присоединился. Отправьте ссылку-приглашение.</p>') + '</div>' +
        '</section>';
    }

    var manual = state.manual_pairs || [];
    var finalPairs = state.pairs || [];
    var namesById = {};
    state.participants.forEach(function (p) { namesById[String(p.id)] = p.name; });
    var pairRows = finalPairs.map(function (pair) {
      return '<div class="pair-row">' +
        '<span class="pair-person">' + esc(namesById[String(pair.santa_id)] || '—') + '</span>' +
        '<span class="pair-arrow">' + icons.arrow + '</span>' +
        '<span class="pair-person">' + esc(namesById[String(pair.target_id)] || '—') + '</span>' +
        '</div>';
    }).join('');

    var orgPanel = '';
    if (isOrg) {
      var drawButton;
      var drawNote;
      if (!game.drawn) {
        drawButton = '<button class="draw-btn" type="button" data-draw' + (game.count < game.min ? ' disabled' : '') + '>' +
          icons.flame + 'Бросить жребий</button>';
        drawNote = game.count < game.min
          ? 'Нужно ещё ' + (game.min - game.count) + ' ' + plural(game.min - game.count, ['участник', 'участника', 'участников']) + '. Пригласите своих по ссылке выше.'
          : 'Все готовы? После жребия новые участники не добавляются, а пары фиксируются после первого просмотра заказа.';
      } else if (!game.any_revealed) {
        drawButton = '<button class="draw-btn" type="button" data-draw data-redraw="1">' +
          icons.flame + 'Перебросить жребий</button>';
        drawNote = 'Переброс доступен, пока никто не открыл свой заказ. Ручные назначения сохранятся.';
      } else {
        drawButton = '';
        drawNote = 'Жребий зафиксирован: участники уже открыли заказы, пары поменять нельзя.';
      }

      var manualSummary = '';
      if (!game.drawn) {
        manualSummary =
          '<div class="manual-summary">' +
            (manual.length
              ? 'Ручных назначений: <b>' + manual.length + '</b>. Остальные пары — случайно.'
              : 'Все пары распределятся случайно.') +
          '</div>' +
          '<button class="btn btn-ghost btn-sm btn-block" type="button" data-manual-pairs style="margin-bottom:12px">' +
            icons.mask + 'Настроить пары</button>';
      }

      var pairsBlock = '';
      if (game.drawn) {
        pairsBlock =
          '<div class="pairs-block">' +
            '<div class="pairs-title">Пары</div>' +
            '<p class="pairs-note">Видно только вам. Не раскрывайте участникам.</p>' +
            '<div class="pair-list">' + (pairRows || '<p class="hint">Пары пока не заданы.</p>') + '</div>' +
          '</div>';
      }

      orgPanel =
        '<section class="panel org-panel" id="org-panel">' +
          '<h2 class="panel-title">' + icons.flame + 'Панель организатора</h2>' +
          '<p class="panel-sub">' +
            (isPlayer
              ? 'Вы тоже участвуете. Список участников и пары видите только вы.'
              : 'Вы только организатор, в обмене не участвуете. Список участников и пары видите только вы.') +
          '</p>' +
          (!game.drawn ? '<button class="btn btn-ghost btn-sm btn-block" type="button" data-edit-game style="margin:14px 0">' + icons.pencil + 'Изменить игру</button>' : '') +
          manualSummary +
          drawButton +
          '<p class="draw-note">' + drawNote + '</p>' +
          pairsBlock +
        '</section>';
    }

    var chatPanel = '';
    if (isPlayer) {
      var chatLinks = '';
      if (state.chats.available) {
        chatLinks =
          '<a class="chat-link" href="#/g/' + token + '/chats/target">' +
            '<div class="avatar cream">' + icons.mask + '</div>' +
            '<div class="cl-text"><div class="cl-name">Мой подопечный</div><div class="cl-sub">Написать анонимно</div></div>' +
            (state.chats.unread_target ? '<span class="unread">' + state.chats.unread_target + '</span>' : '') +
            '<span class="arrow">' + icons.arrow + '</span></a>' +
          '<a class="chat-link" href="#/g/' + token + '/chats/santa">' +
            '<div class="avatar brown">' + icons.mask + '</div>' +
            '<div class="cl-text"><div class="cl-name">Мой Санта</div><div class="cl-sub">Имя отправителя скрыто</div></div>' +
            (state.chats.unread_santa ? '<span class="unread">' + state.chats.unread_santa + '</span>' : '') +
            '<span class="arrow">' + icons.arrow + '</span></a>';
      } else {
        chatLinks = '<p class="hint">Чаты откроются после жребия: у каждого будет два диалога — с подопечным и с Сантой.</p>';
      }
      chatPanel = '<section class="panel side-panel chats-panel"><h2 class="panel-title">Чаты</h2>' +
        '<div style="margin-top:8px">' + chatLinks + '</div></section>';
    }

    root.innerHTML = topbarGame(token, me.name) +
      '<main class="shell game-shell"><div class="game-layout">' +
        '<div class="col-main">' +
          '<section class="panel game-hero">' +
            '<div class="game-hero-top">' +
              '<div><div class="eyebrow"><span class="dot"></span>Игра</div><h1 class="game-title">' + esc(game.title) + '</h1></div>' +
              '<span class="status-chip ' + (game.drawn ? 'drawn' : '') + '">' + (game.drawn ? 'Жребий брошен' : 'Набор идёт') + '</span>' +
            '</div>' +
            '<div class="chips">' + gameChips(game, isOrg) + '</div>' +
            inviteBlock +
            orderBlock +
          '</section>' +

          wishlistSection +
          playersSection +
        '</div>' +

        '<aside class="col-side">' +
          orgPanel +
          chatPanel +
          '<section class="panel side-panel rules-panel"><h2 class="panel-title">Правила</h2>' +
            '<ul class="rules">' +
              '<li>Список участников, количество и пары видит <b>только организатор</b>.</li>' +
              '<li>Каждый дарит <b>одному</b> и получает от <b>одного</b>.</li>' +
              '<li>Себя вытянуть нельзя — пары строит сервер.</li>' +
              '<li>Имя Санты участникам не раскрывается.</li>' +
              '<li>Жребий фиксируется после первого просмотра заказа.</li>' +
            '</ul></section>' +
        '</aside>' +
      '</div></main>' +
      bottomNav(token, 'home', unread, { organizerOnly: isOrg && !isPlayer });

    bindHome(token, state, inviteUrl);
  }

  function menuCard(item, editable) {
    var tools = editable
      ? '<div class="card-tools">' +
          '<button class="icon-btn" type="button" data-edit-item="' + item.id + '" aria-label="Изменить позицию">' + icons.pencil + '</button>' +
          '<button class="icon-btn" type="button" data-del-item="' + item.id + '" aria-label="Удалить позицию">' + icons.trash + '</button>' +
        '</div>'
      : '';
    var photo = item.photo
      ? '<img src="' + esc(item.photo) + '" alt="" loading="lazy">'
      : icons.gift;
    var hasLink = item.url && item.url !== NO_LINK_URL;
    var buy = hasLink
      ? '<a class="menu-buy" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">' + icons.arrow + 'Купить</a>'
      : '<span class="menu-nolink">Ссылка не указана</span>';
    return '<article class="menu-card">' +
      '<div class="menu-photo ' + (item.photo ? '' : 'empty') + '">' + photo + tools +
        '<span class="price-tag">' + esc(money(item.price)) + '</span></div>' +
      '<div class="menu-body"><h3 class="menu-name">' + esc(item.title) + '</h3>' + buy +
      '</div></article>';
  }

  function bindHome(token, state, inviteUrl) {
    var logout = document.querySelector('[data-logout]');
    if (logout) logout.addEventListener('click', function () { doLogout(token); });

    var copyBtn = document.querySelector('[data-copy-invite]');
    if (copyBtn) {
      copyBtn.addEventListener('click', async function () {
        var ok = await Ui.copyText(inviteUrl);
        if (ok) toast('Ссылка скопирована', 'success');
        else {
          var input = document.getElementById('invite-url');
          if (input) { input.focus(); input.select(); }
          toast('Скопируйте ссылку вручную', 'error');
        }
      });
    }

    var shareBtn = document.querySelector('[data-share-invite]');
    if (shareBtn) {
      shareBtn.addEventListener('click', async function () {
        try {
          await navigator.share({ title: 'Тайный Санта', text: 'Присоединяйтесь к игре «Тайный Санта»', url: inviteUrl });
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          var ok = await Ui.copyText(inviteUrl);
          toast(ok ? 'Ссылка скопирована' : 'Не удалось поделиться', ok ? 'success' : 'error');
        }
      });
    }

    document.querySelectorAll('[data-add-item]').forEach(function (btn) {
      btn.addEventListener('click', function () { openItemModal(token, null); });
    });

    document.querySelectorAll('[data-edit-item]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-edit-item');
        var item = state.wishlist.find(function (i) { return String(i.id) === id; });
        if (item) openItemModal(token, item);
      });
    });

    document.querySelectorAll('[data-del-item]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        removeItem(token, btn.getAttribute('data-del-item'));
      });
    });

    document.querySelectorAll('[data-player-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openPlayerActions(token, btn.getAttribute('data-player-id'), btn.getAttribute('data-player-name'));
      });
    });

    var editGame = document.querySelector('[data-edit-game]');
    if (editGame) editGame.addEventListener('click', function () { openEditGame(token, state.game); });

    document.querySelectorAll('[data-manual-pairs]').forEach(function (btn) {
      btn.addEventListener('click', function () { openManualPairs(token, state); });
    });

    document.querySelectorAll('[data-scroll-pairs]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById('org-panel');
        if (target) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      });
    });

    document.querySelectorAll('[data-scroll-players]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById('players');
        if (target) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      });
    });

    var draw = document.querySelector('[data-draw]');
    if (draw) {
      draw.addEventListener('click', function () { runDraw(token, state, draw.getAttribute('data-redraw') === '1'); });
    }
  }

  function doLogout(token) {
    Api.setToken(token, null);
    toast('Вы вышли из игры. Войти можно по имени и PIN.');
    navigate('/join/' + encodeURIComponent(token));
  }

  /* ------------------------------------------------------------ wishlist editor */

  function openItemModal(token, item) {
    var isEdit = !!item;
    var photo = item ? (item.photo || '') : '';
    var modal = Ui.openModal({
      title: isEdit ? 'Изменить позицию' : 'Новая позиция в меню',
      sub: 'Фото, название, цена и ссылка — как в меню ресторана.',
      wide: true,
      body:
        '<form id="item-form" novalidate>' +
          '<div class="form-alert" role="alert"></div>' +
          '<div class="field"><label class="label" for="i-url">Ссылка, где купить <span class="opt">необязательно</span></label>' +
            '<div class="input-action">' +
              '<input id="i-url" class="input" type="url" inputmode="url" placeholder="https://… (можно оставить пустым)" autocomplete="off" value="' + esc(item && item.url !== NO_LINK_URL ? item.url : '') + '">' +
              '<button type="button" class="btn btn-orange btn-sm" data-autofill>' + icons.flame + 'Заполнить</button>' +
            '</div>' +
            '<span class="hint">Ссылка нужна только для кнопки «Купить» и автозаполнения. Поле можно оставить пустым.</span>' +
          '</div>' +
          '<div class="field" style="margin-top:12px"><label class="label" for="i-title">Название</label>' +
            '<input id="i-title" class="input" maxlength="80" placeholder="Что хочется получить?" value="' + esc(item ? item.title : '') + '" required></div>' +
          '<div class="field" style="margin-top:12px"><label class="label" for="i-price">Цена, ₽</label>' +
            '<input id="i-price" class="input" type="number" inputmode="numeric" min="1" max="10000000" step="1" placeholder="Например, 1200" value="' + (item ? item.price : '') + '" required></div>' +
          '<div class="field" style="margin-top:12px"><label class="label">Фото <span class="opt">сожмём до 1 МБ</span></label>' +
            '<div id="photo-preview" class="photo-preview" aria-live="polite"></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
              '<label class="btn btn-ghost btn-sm" style="cursor:pointer">' + icons.eye + 'Загрузить файл' +
                '<input type="file" accept="image/*" id="i-file" hidden></label>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-photo-clear>' + icons.x + 'Убрать</button>' +
            '</div>' +
            '<input id="i-photo-url" class="input" type="url" inputmode="url" placeholder="или ссылка на фото" style="margin-top:8px" value="' + esc(photo && photo.indexOf('http') === 0 ? photo : '') + '">' +
          '</div>' +
        '</form>',
      footer: '<div class="modal-actions">' +
        '<button class="btn btn-ghost" type="button" data-cancel>Отмена</button>' +
        '<button class="btn" type="button" data-save>' + (isEdit ? 'Сохранить' : 'Добавить в меню') + '</button>' +
      '</div>',
      onMount: function (card, close) {
        var form = card.querySelector('#item-form');
        var urlInput = card.querySelector('#i-url');
        var titleInput = card.querySelector('#i-title');
        var priceInput = card.querySelector('#i-price');
        var preview = card.querySelector('#photo-preview');
        var fileInput = card.querySelector('#i-file');
        var photoUrl = card.querySelector('#i-photo-url');
        var fillBtn = card.querySelector('[data-autofill]');
        var saveBtn = card.querySelector('[data-save]');

        function setPhoto(value) {
          photo = value || '';
          if (photo) {
            preview.innerHTML = '<img src="' + esc(photo) + '" alt="Предпросмотр фото">';
            preview.classList.add('has-photo');
          } else {
            preview.innerHTML = '<div class="photo-empty">' + icons.gift + '<span>Без фото — будет иконка подарка</span></div>';
            preview.classList.remove('has-photo');
            if (photoUrl) photoUrl.value = '';
          }
        }

        setPhoto(photo);

        card.querySelector('[data-cancel]').addEventListener('click', close);

        fileInput.addEventListener('change', async function () {
          var file = fileInput.files && fileInput.files[0];
          if (!file) return;
          try {
            var dataUrl = await Ui.compressImage(file);
            setPhoto(dataUrl);
            if (photoUrl) photoUrl.value = '';
          } catch (err) {
            toast(err.message || 'Не удалось обработать фото', 'error');
          }
          fileInput.value = '';
        });

        card.querySelector('[data-photo-clear]').addEventListener('click', function () { setPhoto(''); });

        photoUrl.addEventListener('change', function () {
          var value = photoUrl.value.trim();
          if (!value) { setPhoto(''); return; }
          if (!/^https?:\/\//i.test(value)) {
            showFormError(form, 'Ссылка на фото должна начинаться с http:// или https://');
            photoUrl.value = '';
            return;
          }
          setPhoto(value);
        });

        fillBtn.addEventListener('click', async function () {
          var url = urlInput.value.trim();
          if (!/^https?:\/\//i.test(url)) {
            showFormError(form, 'Сначала вставьте ссылку на товар.');
            markBad(urlInput);
            urlInput.focus();
            return;
          }
          clearFormError(form);
          Ui.setBusy(fillBtn, true, 'Ищем…');
          try {
            var res = await Api.og(token, url);
            if (res.title && !titleInput.value.trim()) titleInput.value = res.title;
            if (res.photo) setPhoto(res.photo);
            toast('Название и фото подтянули', 'success');
          } catch (err) {
            showFormError(form, err.message);
          } finally {
            Ui.setBusy(fillBtn, false);
          }
        });

        saveBtn.addEventListener('click', async function () {
          clearFormError(form);
          form.querySelectorAll('.input.bad').forEach(function (el) { el.classList.remove('bad'); });

          var url = urlInput.value.trim();
          var title = titleInput.value.trim();
          var price = priceInput.value.trim();

          if (url && !/^https?:\/\//i.test(url)) {
            showFormError(form, 'Ссылка должна начинаться с http:// или https://. Оставьте поле пустым, если ссылки нет.');
            markBad(urlInput);
            urlInput.focus();
            return;
          }
          if (!title) {
            showFormError(form, 'Напишите название позиции.');
            markBad(titleInput);
            titleInput.focus();
            return;
          }
          if (!price || !/^\d+$/.test(price) || Number(price) < 1) {
            showFormError(form, 'Укажите цену в рублях — целое число.');
            markBad(priceInput);
            priceInput.focus();
            return;
          }

          var payload = {
            title: title,
            price: Number(price),
            url: url || (SANTA_CONFIG.apiBase ? NO_LINK_URL : ''),
            photo: photo || null
          };
          Ui.setBusy(saveBtn, true, 'Сохраняем…');
          try {
            if (isEdit) await Api.editItem(token, item.id, payload);
            else await Api.addItem(token, payload);
            close();
            toast('Заказ принят', 'success');
            render();
          } catch (err) {
            showFormError(form, err.message);
            Ui.setBusy(saveBtn, false);
          }
        });
      }
    });
    return modal;
  }

  async function removeItem(token, id) {
    var ok = await Ui.confirm({
      title: 'Убрать из меню?',
      text: 'Позиция исчезнет из вашего вишлиста. Санта больше её не увидит.',
      confirm: 'Убрать',
      cancel: 'Оставить',
      danger: true
    });
    if (!ok) return;
    try {
      await Api.deleteItem(token, id);
      toast('Позиция убрана');
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ------------------------------------------------------------ organizer */

  function openManualPairs(token, state) {
    var players = state.participants || [];
    if (players.length < 2) {
      toast('Для ручных пар нужно хотя бы два участника.');
      return;
    }
    var manual = {};
    (state.manual_pairs || []).forEach(function (pair) {
      manual[String(pair.santa_id)] = String(pair.target_id);
    });

    var rows = players.map(function (p) {
      var options = players.filter(function (t) { return String(t.id) !== String(p.id); }).map(function (t) {
        var selected = manual[String(p.id)] === String(t.id) ? ' selected' : '';
        return '<option value="' + esc(t.id) + '"' + selected + '>' + esc(t.name) + '</option>';
      }).join('');
      return '<div class="pair-edit-row">' +
        '<div class="pair-edit-name">' + avatar(p.name, p.is_me ? 'red' : '') + '<span>' + esc(p.name) + '</span></div>' +
        '<select class="input pair-select" data-santa-id="' + esc(p.id) + '" aria-label="Кому дарит ' + esc(p.name) + '">' +
          '<option value="">— случайно —</option>' + options +
        '</select></div>';
    }).join('');

    Ui.openModal({
      title: 'Настроить пары',
      sub: 'Выберите получателя для некоторых участников. Остальные пары распределятся случайно.',
      wide: true,
      body:
        '<div class="form-alert" id="pair-alert" role="alert"></div>' +
        '<p class="hint" style="margin-bottom:10px">Себя выбрать нельзя. Один участник может получать подарок только от одного Санты. ' +
          'Ручные назначения сохраняются и при перебросе жребия.</p>' +
        '<div class="pair-edit-list">' + rows + '</div>',
      footer:
        '<div class="modal-actions">' +
          '<button class="btn btn-ghost" type="button" data-cancel>Отмена</button>' +
          '<button class="btn" type="button" data-save>Сохранить назначения</button>' +
        '</div>',
      onMount: function (card, close) {
        var alertEl = card.querySelector('#pair-alert');
        var save = card.querySelector('[data-save]');
        card.querySelector('[data-cancel]').addEventListener('click', close);

        function showError(message) {
          alertEl.textContent = message;
          alertEl.classList.add('show');
          alertEl.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
        }

        save.addEventListener('click', async function () {
          alertEl.classList.remove('show');
          var selects = Array.prototype.slice.call(card.querySelectorAll('.pair-select'));
          var assignments = [];
          var usedTargets = {};
          for (var i = 0; i < selects.length; i++) {
            var value = selects[i].value;
            if (!value) continue;
            if (usedTargets[value]) {
              showError('Один и тот же получатель выбран дважды. У каждого Санты должен быть свой подопечный.');
              return;
            }
            usedTargets[value] = true;
            assignments.push({
              santa_id: selects[i].getAttribute('data-santa-id'),
              target_id: value
            });
          }
          Ui.setBusy(save, true, 'Сохраняем…');
          try {
            await Api.savePairs(token, assignments);
            close();
            toast('Назначения сохранены', 'success');
            render();
          } catch (err) {
            showError(err.message);
            Ui.setBusy(save, false);
          }
        });
      }
    });
  }

  function openEditGame(token, game) {
    Ui.openModal({
      title: 'Изменить игру',
      sub: 'Название, дату и бюджет можно менять до жеребьёвки.',
      body:
        '<form id="edit-game-form" novalidate><div class="form-alert" role="alert"></div>' +
          '<div class="field"><label class="label" for="eg-title">Название</label>' +
            '<input id="eg-title" class="input" maxlength="60" value="' + esc(game.title) + '" required></div>' +
          '<div class="field" style="margin-top:12px"><label class="label" for="eg-date">Дата обмена</label>' +
            '<input id="eg-date" class="input" type="date" value="' + esc(game.exchange_date) + '" min="' + Ui.todayIso() + '" required></div>' +
          '<div class="field" style="margin-top:12px"><label class="label" for="eg-budget">Бюджет, ₽ <span class="opt">необязательно</span></label>' +
            '<input id="eg-budget" class="input" type="number" inputmode="numeric" min="1" max="1000000" step="1" value="' + (game.budget || '') + '"></div>' +
        '</form>',
      footer: '<div class="modal-actions">' +
        '<button class="btn btn-ghost" type="button" data-cancel>Отмена</button>' +
        '<button class="btn" type="button" data-save>Сохранить</button></div>',
      onMount: function (card, close) {
        var form = card.querySelector('#edit-game-form');
        var save = card.querySelector('[data-save]');
        card.querySelector('[data-cancel]').addEventListener('click', close);
        save.addEventListener('click', async function () {
          clearFormError(form);
          var title = card.querySelector('#eg-title').value.trim();
          var date = card.querySelector('#eg-date').value;
          var budget = card.querySelector('#eg-budget').value.trim();
          if (!title) { showFormError(form, 'Название не может быть пустым.'); return; }
          if (!date) { showFormError(form, 'Выберите дату обмена.'); return; }
          if (budget && (!/^\d+$/.test(budget) || Number(budget) < 1)) {
            showFormError(form, 'Бюджет — целое число рублей или пустое поле.');
            return;
          }
          Ui.setBusy(save, true, 'Сохраняем…');
          try {
            await Api.updateGame(token, {
              title: title,
              exchange_date: date,
              budget: budget ? Number(budget) : null
            });
            close();
            toast('Игра обновлена', 'success');
            render();
          } catch (err) {
            showFormError(form, err.message);
            Ui.setBusy(save, false);
          }
        });
      }
    });
  }

  function openPlayerActions(token, id, name) {
    Ui.openModal({
      title: name,
      sub: 'Действия организатора. Доступны до жеребьёвки.',
      body:
        '<div class="overlay-actions">' +
          '<button class="btn btn-ghost" type="button" data-reset>' + icons.lock + 'Сбросить PIN</button>' +
          '<button class="btn btn-danger" type="button" data-remove>' + icons.trash + 'Удалить участника</button>' +
        '</div>',
      onMount: function (card, close) {
        card.querySelector('[data-reset]').addEventListener('click', function () {
          close();
          openResetPin(token, id, name);
        });
        card.querySelector('[data-remove]').addEventListener('click', async function () {
          close();
          var ok = await Ui.confirm({
            title: 'Удалить участника?',
            text: name + ' исчезнет из игры вместе со своим меню желаний. Это можно сделать только до жеребьёвки.',
            confirm: 'Удалить',
            cancel: 'Оставить',
            danger: true
          });
          if (!ok) return;
          try {
            await Api.removeParticipant(token, id);
            toast(name + ' удалён из игры');
            render();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }
    });
  }

  function openResetPin(token, id, name) {
    Ui.openModal({
      title: 'Новый PIN для ' + name,
      sub: 'Передайте PIN лично. Старые сессии участника завершатся.',
      body:
        '<form id="reset-pin-form" novalidate><div class="form-alert" role="alert"></div>' +
          '<div class="field"><label class="label" for="rp-pin">PIN из 4 цифр</label>' +
            '<input id="rp-pin" class="input pin" type="password" inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder="••••" autocomplete="off" required></div>' +
        '</form>',
      footer: '<div class="modal-actions">' +
        '<button class="btn btn-ghost" type="button" data-cancel>Отмена</button>' +
        '<button class="btn" type="button" data-save>Сбросить</button></div>',
      onMount: function (card, close) {
        var form = card.querySelector('#reset-pin-form');
        var pinInput = card.querySelector('#rp-pin');
        var save = card.querySelector('[data-save]');
        pinInput.addEventListener('input', function () {
          pinInput.value = pinInput.value.replace(/\D/g, '').slice(0, 4);
        });
        card.querySelector('[data-cancel]').addEventListener('click', close);
        save.addEventListener('click', async function () {
          clearFormError(form);
          var pin = pinInput.value.trim();
          if (!/^\d{4}$/.test(pin)) {
            showFormError(form, 'PIN — ровно 4 цифры.');
            markBad(pinInput);
            pinInput.focus();
            return;
          }
          Ui.setBusy(save, true, 'Сбрасываем…');
          try {
            await Api.resetPin(token, id, pin);
            close();
            toast('PIN для ' + name + ': ' + pin + '. Передайте лично.', 'success');
          } catch (err) {
            showFormError(form, err.message);
            Ui.setBusy(save, false);
          }
        });
      }
    });
  }

  async function runDraw(token, state, redraw) {
    var manualCount = (state.manual_pairs || []).length;
    var manualText = manualCount
      ? ' Ручных назначений: ' + manualCount + '; остальные пары — случайно.'
      : ' Все пары распределятся случайно.';
    var ok = await Ui.confirm({
      title: redraw ? 'Перебросить жребий?' : 'Бросить жребий?',
      sub: redraw ? 'Прежние пары удалятся. Ручные назначения сохранятся.' : 'После жребия новых участников добавить нельзя.',
      text: 'Участников: ' + state.participants.length + '.' + manualText +
        ' Все готовы? Пары нельзя будет поменять после того, как кто-то откроет свой заказ.',
      confirm: redraw ? 'Перебросить' : 'Бросить жребий',
      cancel: 'Ещё подождать'
    });
    if (!ok) return;

    showDrawOverlay(redraw);
    var started = Date.now();
    try {
      await Api.draw(token);
    } catch (err) {
      closeOverlay();
      toast(err.message, 'error');
      return;
    }
    var wait = Math.max(0, 1700 - (Date.now() - started));
    setTimeout(function () {
      drawSuccess(token, state.participants.length, state.me.is_player !== false);
    }, wait);
  }

  function showDrawOverlay(redraw) {
    closeOverlay();
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.id = 'draw-overlay';
    ov.innerHTML = '<div class="overlay-card" id="draw-card" role="status" aria-live="polite">' +
      '<div class="drum"><div class="drum-inner">' + icons.gift + '</div></div>' +
      '<h2>' + (redraw ? 'Перемешиваем заново…' : 'Крутим барабан…') + '</h2>' +
      '<p>Сервер раскладывает пары. Это займёт пару секунд.</p>' +
      '</div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
  }

  function drawSuccess(token, count, isPlayer) {
    var card = document.getElementById('draw-card');
    if (!card) return;
    var primary = isPlayer
      ? '<a class="btn" href="#/g/' + token + '/order" data-close-overlay>' + icons.gift + 'Смотреть мой заказ</a>'
      : '<button class="btn" type="button" data-show-pairs>' + icons.mask + 'Посмотреть пары</button>';
    card.innerHTML =
      '<div class="success-badge">' + icons.check + '</div>' +
      '<h2>Жребий брошен!</h2>' +
      '<p>' + count + ' ' + plural(count, ['участник получил', 'участника получили', 'участников получили']) + ' по одному подопечному. Никто не вытянул себя.</p>' +
      '<div class="overlay-actions">' + primary +
        '<button class="btn btn-ghost" type="button" data-stay>Остаться на главной</button>' +
      '</div>';
    var closeLink = card.querySelector('[data-close-overlay]');
    if (closeLink) closeLink.addEventListener('click', closeOverlay);
    var pairsBtn = card.querySelector('[data-show-pairs]');
    if (pairsBtn) {
      pairsBtn.addEventListener('click', function () {
        closeOverlay();
        render();
        setTimeout(function () {
          var target = document.getElementById('org-panel');
          if (target) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        }, 180);
      });
    }
    card.querySelector('[data-stay]').addEventListener('click', function () {
      closeOverlay();
      render();
    });
  }

  /* ------------------------------------------------------------ order */

  async function renderOrder(token, seq) {
    root.innerHTML = '<div class="loading"><div class="spinner"></div><div>Готовим ваш заказ…</div></div>';
    var state;
    var order;
    try {
      var results = await Promise.all([Api.state(token), Api.order(token)]);
      state = results[0];
      order = results[1];
    } catch (err) {
      if (seq !== routeSeq) return;
      if (guardAuthError(err, token)) return;
      if (err.status === 409) {
        toast(err.message);
        navigate('/g/' + token);
        return;
      }
      renderFatal('Заказ не открылся', err.message);
      return;
    }
    if (seq !== routeSeq) return;
    currentState = state;
    document.title = 'Ваш заказ — ' + order.game.title;

    var unread = state.chats.unread_target + state.chats.unread_santa;
    var game = order.game;
    var items = order.items;

    var grid = items.length
      ? '<div class="wishlist-grid">' + items.map(function (item) { return menuCard(item, false); }).join('') + '</div>'
      : '<div class="empty-state"><div class="empty-art">' + icons.gift + '</div>' +
        '<h3>Меню пока пустое</h3><p>Подопечный ещё не добавил желания. Можно написать ему и спросить, что он хочет.</p>' +
        '<a class="btn btn-orange btn-sm" href="#/g/' + token + '/chats/target">' + icons.chat + 'Написать подопечному</a></div>';

    root.innerHTML = topbarGame(token, state.me.name) +
      '<main class="order-shell">' +
        '<section class="order-receipt">' +
          '<div class="order-kicker">' + esc(game.title) + ' · Тайный Санта</div>' +
          '<div class="order-label">Ваш подопечный</div>' +
          '<h1 class="order-name">' + esc(order.target.name) + '</h1>' +
          '<p class="order-hint">Вы — Тайный Санта для ' + esc(order.target.name) + '. Выберите подарок из меню ниже: подопечный увидит пожелания, а вы останетесь анонимным.</p>' +
          '<div class="chips">' +
            '<span class="chip">' + icons.calendar + esc(Ui.fmtDate(game.exchange_date)) + '</span>' +
            (game.budget ? '<span class="chip">' + icons.wallet + 'до ' + esc(money(game.budget)) + '</span>' : '<span class="chip">' + icons.wallet + 'бюджет не задан</span>') +
            '<span class="chip">' + icons.lock + 'Анонимно</span>' +
          '</div>' +
          '<div class="perforation"></div>' +
          '<div class="order-summary">' +
            '<div><span>Дата обмена</span><b>' + esc(Ui.fmtDate(game.exchange_date)) + '</b></div>' +
            '<div><span>Бюджет</span><b>' + (game.budget ? esc(money(game.budget)) : 'не задан') + '</b></div>' +
            '<div><span>Позиций в меню</span><b>' + items.length + '</b></div>' +
          '</div>' +
          '<div class="order-actions">' +
            '<a class="btn" href="#/g/' + token + '/chats/target">' + icons.chat + 'Написать подопечному</a>' +
            '<a class="btn btn-ghost" href="#/g/' + token + '/chats/santa">' + icons.mask + 'Мой Санта</a>' +
          '</div>' +
        '</section>' +
        '<section class="panel order-section">' +
          '<div class="panel-head"><div><h2 class="panel-title">Меню желаний</h2>' +
            '<p class="panel-sub">' + items.length + ' ' + plural(items.length, ['позиция', 'позиции', 'позиций']) + '. Кнопка «Купить» откроет магазин в новой вкладке.</p></div></div>' +
          grid +
        '</section>' +
      '</main>' +
      bottomNav(token, 'order', unread);

    var logout = document.querySelector('[data-logout]');
    if (logout) logout.addEventListener('click', function () { doLogout(token); });

    if (order.revealed_now) playReveal(order.target.name);
  }

  function confettiBits() {
    var colors = ['#D62300', '#FF8732', '#502314', '#FFF9F1'];
    var html = '';
    for (var i = 0; i < 26; i++) {
      var color = colors[Math.floor(Math.random() * colors.length)];
      html += '<i style="--x:' + (Math.random() * 100).toFixed(1) + '%;--c:' + color +
        ';--d:' + (Math.random() * 0.6).toFixed(2) + 's;--r:' + Math.round(Math.random() * 360) + 'deg"></i>';
    }
    return html;
  }

  function playReveal(name) {
    if (reducedMotion) return;
    closeOverlay();
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.id = 'reveal-overlay';
    ov.innerHTML = '<div class="overlay-card" role="dialog" aria-modal="true" aria-label="Ваш подопечный">' +
      '<div id="reveal-phase">' +
        '<div class="drum"><div class="drum-inner">' + icons.gift + '</div></div>' +
        '<h2>Барабан крутится…</h2><p>Сейчас узнаете, кому дарите подарок.</p>' +
        '<button class="skip-reveal" type="button" data-skip>Пропустить</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';

    var timer = setTimeout(showCard, 1600);
    ov.querySelector('[data-skip]').addEventListener('click', closeOverlay);

    function showCard() {
      if (!document.getElementById('reveal-overlay')) return;
      var card = ov.querySelector('.overlay-card');
      card.innerHTML =
        '<div class="confetti">' + confettiBits() + '</div>' +
        '<div class="reveal-stage"><div class="flip" id="flip">' +
          '<div class="flip-face flip-front">' + icons.gift + '<span>Тайный Санта</span></div>' +
          '<div class="flip-face flip-back"><span class="lbl">Ваш подопечный</span><div class="reveal-name">' + esc(name) + '</div></div>' +
        '</div></div>' +
        '<div class="overlay-actions"><button class="btn" type="button" data-done>Смотреть меню</button></div>' +
        '<button class="skip-reveal" type="button" data-skip>Закрыть</button>';
      var flip = card.querySelector('#flip');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { flip.classList.add('go'); });
      });
      card.querySelectorAll('[data-done],[data-skip]').forEach(function (btn) {
        btn.addEventListener('click', closeOverlay);
      });
    }
  }

  /* ------------------------------------------------------------ chats */

  async function renderChats(token, role, seq) {
    stopChatPolling();
    root.innerHTML = '<div class="loading"><div class="spinner"></div><div>Открываем переписку…</div></div>';

    var state;
    var dialogs;
    var data;
    try {
      var results = await Promise.all([
        Api.state(token),
        Api.chats(token),
        Api.messages(token, role)
      ]);
      state = results[0];
      dialogs = results[1];
      data = results[2];
    } catch (err) {
      if (seq !== routeSeq) return;
      if (guardAuthError(err, token)) return;
      if (err.status === 409) {
        toast('Чаты откроются после жеребьёвки');
        navigate('/g/' + token);
        return;
      }
      renderFatal('Переписка не открылась', err.message);
      return;
    }
    if (seq !== routeSeq) return;
    currentState = state;
    document.title = (role === 'santa' ? 'Мой Санта' : 'Мой подопечный') + ' — ' + state.game.title;

    if (!dialogs.available) {
      toast('Чаты откроются после жеребьёвки');
      navigate('/g/' + token);
      return;
    }

    var dialogsSafe = dialogs;
    var unreadTarget = role === 'target' ? 0 : (dialogsSafe.target ? dialogsSafe.target.unread : 0);
    var unreadSanta = role === 'santa' ? 0 : (dialogsSafe.santa ? dialogsSafe.santa.unread : 0);
    var unreadTotal = unreadTarget + unreadSanta;
    var peerName = data.peer_name;
    var isTargetView = role === 'target';

    var headName = isTargetView ? peerName : 'Тайный Санта';
    var headSub = isTargetView
      ? 'Вы пишете как Тайный Санта — ваше имя не раскроется'
      : 'Имя отправителя скрыто. Можно ответить и подсказать, что вам нужно.';

    root.innerHTML = topbarGame(token, state.me.name) +
      '<main class="chat-shell">' +
        '<div class="panel chat-card">' +
          '<div class="chat-tabs">' +
            '<a class="chat-tab ' + (isTargetView ? 'active' : '') + '" href="#/g/' + token + '/chats/target">' +
              '<span class="lbl">Мой подопечный</span>' +
              (unreadTarget ? '<span class="unread">' + unreadTarget + '</span>' : '') +
            '</a>' +
            '<a class="chat-tab ' + (!isTargetView ? 'active' : '') + '" href="#/g/' + token + '/chats/santa">' +
              '<span class="lbl">Мой Санта</span>' +
              (unreadSanta ? '<span class="unread">' + unreadSanta + '</span>' : '') +
            '</a>' +
          '</div>' +
          '<div class="chat-head">' +
            (isTargetView ? '<div class="avatar red">' + icons.mask + '</div>' : '<div class="avatar brown">' + icons.mask + '</div>') +
            '<div><p class="chat-head-name">' + esc(headName) + '</p><p class="chat-head-sub">' + esc(headSub) + '</p></div>' +
          '</div>' +
          '<div class="messages" id="messages" aria-live="polite"></div>' +
          '<form class="composer" id="composer">' +
            '<div class="composer-wrap">' +
              '<input class="input" id="chat-input" maxlength="500" autocomplete="off" placeholder="' +
                (isTargetView ? 'Напишите подопечному…' : 'Ответьте Санте…') + '" aria-label="Сообщение">' +
              '<span class="char-counter" id="char-counter">0 / 500</span>' +
            '</div>' +
            '<button class="btn send" type="submit" aria-label="Отправить">' + icons.send + '</button>' +
          '</form>' +
        '</div>' +
      '</main>' +
      bottomNav(token, 'chats', unreadTotal);

    var messagesEl = document.getElementById('messages');
    var input = document.getElementById('chat-input');
    var composer = document.getElementById('composer');
    var counter = document.getElementById('char-counter');
    var sendBtn = composer.querySelector('button[type="submit"]');
    var lastSignature = '';

    function messagesHtml(list) {
      if (!list.length) {
        return '<div class="chat-empty"><div class="empty-art">' + icons.chat + '</div><div>' +
          (isTargetView
            ? 'Напишите первым. Подопечный увидит сообщение от «Тайного Санты» и сможет ответить.'
            : 'Санта пока молчит. Когда напишет — сообщение появится здесь, имя останется скрытым.') +
          '</div></div>';
      }
      var html = '';
      var lastDay = '';
      list.forEach(function (m) {
        var key = Ui.dayKey(m.at);
        if (key !== lastDay) {
          lastDay = key;
          html += '<div class="msg-day">' + esc(Ui.fmtDay(m.at)) + '</div>';
        }
        html += '<div class="msg-row ' + (m.mine ? 'right' : 'left') + '">' +
          '<div class="msg ' + (m.mine ? 'mine' : 'theirs') + '">' + esc(m.body) + '</div>' +
          '<time datetime="' + esc(m.at) + '">' + esc(Ui.fmtTime(m.at)) + '</time></div>';
      });
      return html;
    }

    function setMessages(list, forceScroll) {
      var signature = list.map(function (m) { return m.id; }).join(',');
      if (signature === lastSignature) return;
      lastSignature = signature;
      var nearBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 90;
      messagesEl.innerHTML = messagesHtml(list);
      if (forceScroll || nearBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    setMessages(data.messages, true);

    input.addEventListener('input', function () {
      counter.textContent = input.value.length + ' / 500';
    });

    composer.addEventListener('submit', async function (event) {
      event.preventDefault();
      var text = input.value.trim();
      if (!text) return;
      if (text.length > 500) {
        toast('Сообщение — не больше 500 символов', 'error');
        return;
      }
      sendBtn.disabled = true;
      sendBtn.classList.add('is-loading');
      try {
        await Api.sendMessage(token, role, text);
        input.value = '';
        counter.textContent = '0 / 500';
        var res = await Api.messages(token, role);
        setMessages(res.messages, true);
        input.focus();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        sendBtn.disabled = false;
        sendBtn.classList.remove('is-loading');
      }
    });

    var logout = document.querySelector('[data-logout]');
    if (logout) logout.addEventListener('click', function () { doLogout(token); });

    chatTimer = setInterval(async function () {
      if (document.hidden) return;
      try {
        var res = await Api.messages(token, role);
        setMessages(res.messages, false);
      } catch (err) {
        if (err.status === 401) {
          stopChatPolling();
          Api.setToken(token, null);
          navigate('/join/' + encodeURIComponent(token));
        }
      }
    }, 8000);
  }

  /* ------------------------------------------------------------ router */

  async function render() {
    routeSeq++;
    stopChatPolling();
    closeOverlay();
    var seq = routeSeq;
    var route = parseRoute();
    var path = (location.hash || '#/').slice(1);
    if (path !== lastPath) {
      lastPath = path;
      window.scrollTo(0, 0);
    }

    try {
      if (route.name === 'landing') {
        renderLanding();
        return;
      }
      if (route.name === 'join') {
        await renderJoin(route.token, seq);
        return;
      }
      if (!Api.tokenFor(route.token)) {
        navigate('/join/' + encodeURIComponent(route.token));
        return;
      }
      if (route.name === 'home') {
        await renderHome(route.token, seq);
        return;
      }
      if (route.name === 'order') {
        await renderOrder(route.token, seq);
        return;
      }
      if (route.name === 'chats') {
        await renderChats(route.token, route.role, seq);
        return;
      }
      renderLanding();
    } catch (err) {
      console.error(err);
      if (seq === routeSeq) renderFatal('Что-то сломалось', err.message || 'Обновите страницу и попробуйте снова.');
    }
  }

  function boot() {
    var match = location.pathname.match(/^\/i\/([A-Za-z0-9_-]+)\/?$/);
    if (match && !location.hash) {
      history.replaceState(null, '', '/' + location.search + '#/join/' + match[1]);
    }
    window.addEventListener('hashchange', render);
    render();
  }

  boot();
})();
