/* API-клиент. Сессия хранится в localStorage отдельно для каждой игры. */
(function () {
  'use strict';

  var STORE_PREFIX = 'ss.session.';

  class ApiError extends Error {
    constructor(message, status, code) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
    }
  }

  function tokenFor(gameToken) {
    try {
      return localStorage.getItem(STORE_PREFIX + gameToken) || '';
    } catch (err) {
      return '';
    }
  }

  function setToken(gameToken, token) {
    try {
      if (token) localStorage.setItem(STORE_PREFIX + gameToken, token);
      else localStorage.removeItem(STORE_PREFIX + gameToken);
    } catch (err) {
      /* приватный режим — сессия проживёт до перезагрузки */
    }
  }

  var API_BASE = (window.SANTA_CONFIG && window.SANTA_CONFIG.apiBase) || '';

  async function request(path, options) {
    options = options || {};
    var headers = { Accept: 'application/json' };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    var token = options.game ? tokenFor(options.game) : '';
    if (token) headers.Authorization = 'Bearer ' + token;

    var res;
    try {
      res = await fetch(API_BASE + path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        cache: 'no-store'
      });
    } catch (err) {
      throw new ApiError('Нет связи с сервером. Проверьте подключение.', 0, 'network');
    }

    var data = null;
    var ctype = res.headers.get('content-type') || '';
    if (ctype.indexOf('application/json') !== -1) {
      try { data = await res.json(); } catch (err) { data = null; }
    }

    if (!res.ok) {
      throw new ApiError((data && data.error) || 'Что-то пошло не так. Попробуйте ещё раз.', res.status, data && data.code);
    }
    return data;
  }

  window.Api = {
    ApiError: ApiError,
    tokenFor: tokenFor,
    setToken: setToken,

    createGame: function (payload) {
      return request('/api/games', { method: 'POST', body: payload });
    },
    publicGame: function (token) {
      return request('/api/games/' + encodeURIComponent(token) + '/public');
    },
    joinGame: function (token, payload) {
      return request('/api/games/' + encodeURIComponent(token) + '/join', { method: 'POST', body: payload });
    },
    state: function (token) {
      return request('/api/games/' + encodeURIComponent(token) + '/state', { game: token });
    },
    updateGame: function (token, payload) {
      return request('/api/games/' + encodeURIComponent(token), { method: 'PATCH', body: payload, game: token });
    },
    draw: function (token) {
      return request('/api/games/' + encodeURIComponent(token) + '/draw', { method: 'POST', body: {}, game: token });
    },
    savePairs: function (token, assignments) {
      return request('/api/games/' + encodeURIComponent(token) + '/pairs', {
        method: 'PUT',
        body: { assignments: assignments },
        game: token
      });
    },
    order: function (token) {
      return request('/api/games/' + encodeURIComponent(token) + '/order', { game: token });
    },
    og: function (token, url) {
      return request('/api/og', { method: 'POST', body: { url: url }, game: token });
    },

    addItem: function (token, payload) {
      return request('/api/games/' + encodeURIComponent(token) + '/wishlist', { method: 'POST', body: payload, game: token });
    },
    editItem: function (token, id, payload) {
      return request('/api/games/' + encodeURIComponent(token) + '/wishlist/' + id, { method: 'PATCH', body: payload, game: token });
    },
    deleteItem: function (token, id) {
      return request('/api/games/' + encodeURIComponent(token) + '/wishlist/' + id, { method: 'DELETE', game: token });
    },

    resetPin: function (token, participantId, pin) {
      return request('/api/participants/' + participantId + '/reset-pin', { method: 'POST', body: { pin: pin }, game: token });
    },
    removeParticipant: function (token, participantId) {
      return request('/api/participants/' + participantId, { method: 'DELETE', game: token });
    },

    chats: function (token) {
      return request('/api/games/' + encodeURIComponent(token) + '/chats', { game: token });
    },
    messages: function (token, role) {
      return request('/api/games/' + encodeURIComponent(token) + '/chats/' + role, { game: token });
    },
    sendMessage: function (token, role, body) {
      return request('/api/games/' + encodeURIComponent(token) + '/chats/' + role, { method: 'POST', body: { body: body }, game: token });
    }
  };
})();
