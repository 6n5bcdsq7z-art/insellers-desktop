(function () {
  'use strict';

  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var body = document.body;

  // Компьютерная версия: состояние VPN страница узнаёт из событий приложения. После перезагрузки страницы
  // (обновление) оно сбрасывалось в «disconnected», хотя туннель работал: экран врал «НЕ ПОДКЛЮЧЕНО», а
  // автоподключение могло перезапустить живое соединение. Помним последнее состояние в пределах сеанса окна.
  (function () {
    var N = window.InsellersNative;
    try {
      if (!N || !N.getPlatform || N.getPlatform() !== 'desktop') return;
      if (!window.__INS_VPN || window.__INS_VPN === 'disconnected') {
        var m = JSON.parse(sessionStorage.getItem('ins_vpn_mem') || 'null');
        if (m && m.st === 'connected' && Date.now() - m.t < 12 * 3600e3) { window.__INS_VPN = 'connected'; if (m.at && !window.__INS_CONN_AT) window.__INS_CONN_AT = m.at; }
      }
      window.addEventListener('ins:vpn', function (e) {
        if (window.__insProtocolEventCurrent && !window.__insProtocolEventCurrent(e.detail || {})) return;
        var st = e.detail && e.detail.state;
        if (st === 'connected' || st === 'degraded') sessionStorage.setItem('ins_vpn_mem', JSON.stringify({ st: 'connected', t: Date.now(), at: window.__INS_CONN_AT || 0 }));
        else if (st === 'disconnected' || st === 'error') sessionStorage.removeItem('ins_vpn_mem');
      });
    } catch (e) {}
  })();
  var $ = function (id) { return document.getElementById(id); };

  if (tg) {
    tg.ready();
    tg.expand();
    // 02.10 (владелец): цвет шапки Telegram - под тему (тёмная/светлая)
    window.__insTgColors = function (c0) { var D0 = document.documentElement, c = c0 || (D0.getAttribute('data-theme') === 'light' ? ({ champagne: '#f4ecdd', white: '#f7f6f3', graphite: '#e9e7e2' }[D0.getAttribute('data-lpal')] || '#f4ecdd') : ({ midnight: '#060a14', emerald: '#06140f', bordeaux: '#130609' }[D0.getAttribute('data-dpal')] || '#000000'));
      try { tg.setHeaderColor(c); tg.setBackgroundColor(c); if (tg.setBottomBarColor) tg.setBottomBarColor(c); } catch (e) {} };
    window.__insTgColors();
    try { if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); } catch (e) {}
  }

  // включение VPN: сильный + лёгкий затухающий; выключение - три затухающих импульса
  function vibeOn() {
    if (NATIVE_VPN_FLAG()) return; // в нашем приложении вибрирует само ядро/сервис
    try {
      if (tg && tg.HapticFeedback) { tg.HapticFeedback.impactOccurred('heavy'); setTimeout(function () { tg.HapticFeedback.impactOccurred('light'); }, 170); }
      else if (navigator.vibrate) navigator.vibrate([150, 90, 60]);
    } catch (e) {}
  }
  function vibeOff() {
    if (NATIVE_VPN_FLAG()) return;
    try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('soft'); else if (navigator.vibrate) navigator.vibrate([72,65,46,74,24]); } catch (e) {}
  }
  function NATIVE_VPN_FLAG() { try { return !!(window.InsellersNative && window.InsellersNative.hasVpn && window.InsellersNative.hasVpn() && window.InsellersNative.getPlatform && window.InsellersNative.getPlatform() !== 'desktop'); } catch (e) { return false; } }

  function haptic(kind) {
    try {
      if (!tg || !tg.HapticFeedback) return;
      if (kind === 'ok') tg.HapticFeedback.notificationOccurred('success');
      else tg.HapticFeedback.impactOccurred(kind || 'medium');
    } catch (e) {}
  }

  /* ---------------- подписка (/api/me) ---------------- */
  // Only pinned builds can have reviewed API mirrors. Never take origins from storage or query strings.
  function homeAccount(options, request) {
    var mirrors = window.__INS_BUNDLED_UI ? [/* approved Moscow origins */] : [];
    if (!mirrors.length || !options.headers['X-App-Token']) return request('/api/me', options);
    var routes = [''].concat(mirrors);
    function attempt(i) {
      var parent = options.signal, ctrl = new AbortController();
      function cancel() { ctrl.abort(); }
      if (parent && parent.aborted) return Promise.reject(new Error('cancelled'));
      if (parent) parent.addEventListener('abort', cancel);
      var timer = setTimeout(cancel, 2300);
      function retry(err) {
        if (i + 1 >= routes.length || (parent && parent.aborted)) throw err;
        return attempt(i + 1);
      }
      return request(routes[i] + '/api/me', Object.assign({}, options, {
        signal: ctrl.signal, redirect: 'error', credentials: i ? 'omit' : 'same-origin',
        referrerPolicy: 'no-referrer'
      })).then(function (r) {
        if (r.status >= 500 && i + 1 < routes.length) return retry(new Error('server'));
        if (!r.ok) return r;
        return r.json().then(function (body) {
          return {ok:true, json:function () { return Promise.resolve(body); }};
        }, retry);
      }, retry).finally(function () {
        clearTimeout(timer);
        if (parent) parent.removeEventListener('abort', cancel);
      });
    }
    return attempt(0);
  }
  var sub = null; // null = не знаем (браузер / ошибка) -> демо-режим
  // есть ли у человека наше приложение (Android/Мак/Windows) - тогда в Telegram показываем AmneziaWG и на iPhone (26.09)
  function markOurApp() {
    try { window.__insHasOurApp = ((sub && sub.devices) || []).some(function (d) { return /insellers/i.test(d.app || ''); });
      document.dispatchEvent(new CustomEvent('ins:ourapp')); } catch (e) {}
  }

  var meFlight = null, meSerial = 0, meLatest = null, rejectedToken = null;
  function nativeNeedsLogin() {
    var n = window.InsellersNative;
    try { return !!(n && !(tg && tg.initData) && !window.INS_WK && /^(desktop|android)$/.test(n.getPlatform()) && (!n.getToken() || rejectedToken === n.getToken())); }
    catch (e) { return false; }
  }
  function loadMe() {
    var headers = {};
    if (tg && tg.initData) headers['X-Telegram-Init-Data'] = tg.initData;
    else if (window.InsellersNative && InsellersNative.getToken) { try { var at = InsellersNative.getToken(); if (at) headers['X-App-Token'] = at; } catch (e) {} }
    // 02.10 04:40 (журнал: me.fail «401» у 4 людей - приложение до входа в Telegram спрашивало /api/me раз в 20 с и получало
    // отказ): без данных входа (initData / токен приложения / ключ кнопки бота) на сервер не ходим - ответ известен заранее
    if (!headers['X-Telegram-Init-Data'] && !headers['X-App-Token'] && !window.INS_WK) {
      if (meFlight) meFlight.cancel(new Error('noauth'));
      if (sub) { sub = null; window.__insAdUntil = 0; updMainBtn(); }
      meSerial++;
      var pn = Promise.reject(new Error('noauth')); pn.catch(function () {});
      if (!window.__insNoAuth) { window.__insNoAuth = 1; if (window.INS_LOG) window.INS_LOG('me.noauth', { native: !!window.InsellersNative }); }
      Promise.resolve().then(function () { if (window.INS_MARK_MAIN_READY) window.INS_MARK_MAIN_READY('noauth'); });
      meLatest = pn; window.__insMe = pn; return pn;
    }
    var key = JSON.stringify(headers) + '|' + String(window.INS_WK || '');
    if (meFlight && meFlight.key === key) { window.__insMe = meFlight.promise; return meFlight.promise; }
    if (meFlight) meFlight.cancel(new Error('authchanged'));
    var flight = { key: key, serial: ++meSerial };
    meFlight = flight;
    // Settle even if an installed native fetch bridge ignores AbortSignal.
    // The same deadline also covers a stalled response body, not just headers.
    var p = new Promise(function (resolve, reject) {
      var done = false, controller = typeof AbortController === 'function' ? new AbortController() : null;
      function finish(error, data) {
        if (done) return;
        done = true; clearTimeout(timer);
        if (meFlight === flight) meFlight = null;
        if (error) reject(error); else resolve(data);
      }
      flight.cancel = function (error) {
        finish(error);
        if (controller) controller.abort();
      };
      var timer = setTimeout(function () { flight.cancel(new Error('timeout')); }, 10000);
      var options = { headers: headers, cache: 'no-store' };
      if (controller) options.signal = controller.signal;
      try {
        homeAccount(options, fetch).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function (data) { finish(null, data); }, function (error) { finish(error); });
      } catch (error) { finish(error); }
    });
    flight.promise = p;
    meLatest = p;
    window.__insMe = p;
    var wasGrace = (typeof inGraceNow === 'function') && inGraceNow();
    p.then(function (d) { if (flight.serial !== meSerial) return; rejectedToken = null; window.INS_DIAG = !!d.diag; sub = expireLocal(d.subscription || null);
        // 27.09 (tasks/0000c): срок - в приложение (уведомление Android, трей ПК показывают остаток); только при смене
        try { var accMs = (sub && sub.is_active && sub.expires_ts) ? sub.expires_ts * 1000 : 0;
          if (accMs !== window.__insAccSent && window.InsellersNative && InsellersNative.setAccessUntil) { InsellersNative.setAccessUntil(String(accMs)); window.__insAccSent = accMs; } } catch (e) {}
        // замер «ролик -> устройство узнало» (26.09): был режим продления, стал доступ
        try { if (d.user && d.user.id) window.__insUid = +d.user.id; } catch (x) {}   // 02.10: «Что нового» - пункты только для владельца
        if (wasGrace && !inGraceNow() && window.INS_LOG) window.INS_LOG('access.back', { hidden: !!document.hidden }); vpnOnline = d.vpn_online || ''; vpnVia = d.vpn_via || ''; window.__insNever = !!d.never_connected; window.__insSmart = !!d.smart_btn; window.__insIncy = !!d.incy_seen; window.__insKaring = !!(sub && (sub.devices || []).some(function (d) { return /karing/i.test(d.app || '') && /^(ios|ipados)/i.test(d.os || ''); })); window.__insApp = !!d.app_used; if (window.__insAnimAuto !== !!d.anim_auto) { window.__insAnimAuto = !!d.anim_auto; try { if (window.__insAnim) window.__insAnim.reapply(); } catch (e) {} } window.__insMeAt = Math.floor(Date.now() / 1000); markOurApp(); fillSub();
        document.dispatchEvent(new CustomEvent('ins:me-updated'));   // home.js берёт этот же ответ (window.__insMe), без нового запроса
        if (hasAccessNow()) stopFast(); })
      // 29.09 19:21 (владелец: «доступ через 2 часа, потом через 1 день»): при сбое запроса (перезапуск сервера при выкладке,
      // 502, обрыв связи) подписку НЕ обнуляем - иначе таймер на секунды переключался на минуты за ролики (другой срок).
      // Не знаем ничего только если ответа не было ни разу.
      .catch(function (e) {
        if (window.__insMe === p) window.__insMe = null;
        if (window.INS_LOG) window.INS_LOG('me.fail', { e: String(e && e.message || e).slice(0, 40), had: !!sub });
        var n = window.InsellersNative;
        if (flight.serial !== meSerial || !headers['X-App-Token'] || !e || e.message !== '401' || !n ||
            !n.getPlatform || !/^(desktop|android)$/.test(n.getPlatform()) || n.getToken() !== headers['X-App-Token']) return;
        rejectedToken = headers['X-App-Token'];
        sub = null;
        window.__insAdUntil = 0;
        updMainBtn();
        if (state === 'disconnected' && window.__insOpenNativeLogin) window.__insOpenNativeLogin();
      });
    return p;
  }
  window.__insLoadMe = loadMe;
  window.__insMeIsCurrent = function (p) { return p === meLatest; };
  // 26.09 (Mac): срок прошёл, а /api/me ещё не перечитан - экран показывал «Подключено», «Действует до 18:49 · 1 мин» и
  // «Осталось 1 день». Истёкший срок считаем истёкшим сразу на месте (режим продления 3 дня), и тут же перечитываем сервер.
  function expireLocal(s) {
    var now = Math.floor(Date.now() / 1000);
    if (s && s.is_active && s.expires_ts && s.expires_ts <= now) {
      s.is_active = false; s.days_left = 0;
      if (!s.grace_until) s.grace_until = now + 30 * 86400;   // 27.09: ограниченный режим бессрочный (было - 3 дня)
    }
    return s;
  }
  setInterval(function () {
    if (sub && sub.is_active && sub.expires_ts && sub.expires_ts <= Math.floor(Date.now() / 1000)) {
      expireLocal(sub); try { fillSub(); } catch (e) {} loadMe();
    }
  }, 2000);
  // 26.09: доступ появился (подписка или начисленное за ролик время) - частый опрос больше не нужен
  function hasAccessNow() { return !!((sub && sub.is_active) || (typeof accessLeft === 'function' && accessLeft() != null)); }
  // Частый опрос /api/me после ухода смотреть ролик в Telegram: раз в 5 с до 3 минут, пока не появится доступ -
  // человек не видит «НЕТ ДОСТУПА» до минуты после засчитанного ролика. При возврате в приложение в эти 3 минуты - снова.
  var fastT = null, fastUntil = 0;
  function stopFast() { clearInterval(fastT); fastT = null; }
  function startFast(ms) {
    fastUntil = Math.max(fastUntil, Date.now() + (ms || 180000));
    if (fastT || hasAccessNow()) return;
    fastT = setInterval(function () {
      if (Date.now() > fastUntil || hasAccessNow()) { stopFast(); return; }
      loadMe();
    }, 5000);
  }
  document.addEventListener('ins:ad-to-tg', function () { startFast(180000); });
  // 27.09 (владелец): подарок/покупка/друг в боте - срок должен обновиться сразу. Открытая страница перечитывает /api/me
  // раз в 20 с (и сразу при возврате в приложение); ответ сервера маленький.
  setInterval(function () { if (!document.hidden) loadMe(); }, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) loadMe(); });
  // 27.09 (владелец, tasks/0000c): срок меняется за <= 5 с - ожидающий запрос /api/me/changed (сервер отвечает, как только бот
  // прислал новый срок). Держим его, пока страница видна (и в приложениях в режиме продления - даже в свёрнутом окне).
  (function waitChange() {
    var since = 0;
    function hdrs() {
      var h = {};
      if (tg && tg.initData) h['X-Telegram-Init-Data'] = tg.initData;
      else if (window.InsellersNative && InsellersNative.getToken) { try { var at = InsellersNative.getToken(); if (at) h['X-App-Token'] = at; } catch (e) {} }
      return h;
    }
    function loop() {
      var active = !document.hidden || (typeof NATIVE_VPN !== 'undefined' && NATIVE_VPN && typeof inGraceNow === 'function' && inGraceNow());
      var h = hdrs();
      if (!active || (!h['X-Telegram-Init-Data'] && !h['X-App-Token'] && !window.INS_WK)) { setTimeout(loop, 3000); return; }   // 02.10: ключ кнопки бота - тоже вход (заголовок ставит обёртка fetch)
      fetch('/api/me/changed?since=' + since, { headers: h, cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) {
          if (d.changed && since > 0) { loadMe(); if (window.INS_LOG) window.INS_LOG('access.push', {}); }
          since = d.ts || since; setTimeout(loop, 50);
        })
        .catch(function () { setTimeout(loop, 5000); });
    }
    setTimeout(loop, 1500);
  })();

  /* ---------------- состояния ---------------- */
  var TEXT = {
    disconnected:  ['НЕ ПОДКЛЮЧЕНО', 'Трафик не защищён'],
    connecting:    ['ПРОВЕРКА ДОСТУПА', 'Готовим защищённый канал'],
    connected:     ['ДОСТУП АКТИВЕН', 'Установите приложение и подключитесь'],
    disconnecting: ['СБРОС', 'Закрываем сессию']
  };
  var STEPS = {
    connecting: ['Проверяем подписку', 'Выбираем лучший сервер', 'Готовим Ваш ключ', 'Шифруем канал'],
    disconnecting: ['Закрываем сессию', 'Освобождаем сервер', 'Очищаем данные', 'Завершаем']
  };

  var state = 'disconnected', nativeReconnecting = false;
  var homeSessionStart = 0, homeSessionProtocol = '', homeSessionEnd = 0;
  var timers = [];
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

  // Плавная смена текста статуса: старый уходит вверх и растворяется, новый поднимается снизу.
  function swapText(el, text) {
    if (!el) return;
    clearTimeout(el._sw);
    if (el.textContent === text && !el.classList.contains('sw-out')) return;
    el.classList.add('sw-out');
    el._sw = setTimeout(function () {
      el.textContent = text;
      el.classList.add('sw-pre'); el.classList.remove('sw-out');
      void el.offsetWidth;                 // зафиксировать стартовое положение снизу
      el.classList.remove('sw-pre');
    }, 230);
  }
  function cancelSwap(el) { if (el) { clearTimeout(el._sw); el.classList.remove('sw-out', 'sw-pre'); } }

  // «Защищено» только если трафик реально идёт: приложение само проверяет и присылает degraded.
  // Нет связи — янтарный пульс и «НЕТ СВЯЗИ»; вернулась — зелёная вспышка «Соединение восстановлено»,
  // через пару секунд обычный текст.
  var degrT = null;
  function setDegraded(on, msg) {
    var was = body.classList.contains('is-degraded');
    clearTimeout(degrT);
    if (on) {
      body.classList.remove('is-recovered'); body.classList.add('is-degraded');
      renderHomeSession();
      swapText($('status-title'), 'НЕТ СВЯЗИ');
      swapText($('status-sub'), msg || 'Нет ответа от сервера - восстанавливаем соединение');
      tickFree();
      return;
    }
    body.classList.remove('is-degraded');
    if (was) syncFree();
    if (!was || state !== 'connected') return;
    body.classList.add('is-recovered');
    swapText($('status-title'), TEXT.connected[0]);
    swapText($('status-sub'), 'Соединение восстановлено');
    degrT = setTimeout(function () {
      swapText($('status-sub'), TEXT.connected[1]);
      setTimeout(function () { body.classList.remove('is-recovered'); }, 400);
    }, 3200);
  }

  // The protocol picker and diagnostics can connect without the home button.
  var desktopDeadline;
  function watchDesktopStart(next) {
    clearTimeout(desktopDeadline);
    desktopDeadline = null;
    if (next !== 'connecting' || !NATIVE_VPN) return;
    var bridge = window.InsellersNative;
    try {
      if (!bridge.getPlatform || !/^(desktop|macos|mac|windows|linux|android)$/i.test(bridge.getPlatform())) return;
    } catch (_) { return; }
    var deadline = desktopDeadline = setTimeout(function () {
      if (state !== 'connecting' || deadline !== desktopDeadline) return;
      var actual = '';
      try { actual = bridge.getVpnState(); } catch (_) {}
      if (actual === 'connected' || actual === 'degraded') {
        // Never stop a working tunnel because the UI missed a completion.
        if (typeof reconcileNativeConnection === "function") reconcileNativeConnection();
        if (state === 'connecting') {
          if (window.__insProtocolCancel) window.__insProtocolCancel();
          connectionConfirmed = actual === 'connected';
          setState('connected');
          if (actual === 'degraded') { setDegraded(true); return; }
          $('status-sub').textContent = 'VPN подключён. Проверьте выбранный протокол.';
        }
        return;
      }
      if (window.__insProtocolCancel) window.__insProtocolCancel();
      clearTimers();
      setState('disconnected');
      if (actual === 'connecting') {
        try { bridge.disconnect(); } catch (_) {}
      }
      $('status-sub').textContent = 'Время подключения истекло. Повторите попытку или откройте диагностику.';
      if (window.INS_LOG) window.INS_LOG('vpn.connect_timeout', {stage:'native', state:/^(connecting|disconnected|error|reconnecting)$/.test(actual) ? actual : 'unknown'});
    }, 90000);
  }

  function setState(s) {
    watchDesktopStart(s);
    clearTimeout(degrT);
    body.classList.remove('is-degraded', 'is-recovered');
    cancelSwap($('status-title')); cancelSwap($('status-sub'));
    stopUnconfirmed = false;
    state = s; nativeReconnecting = false;
    if (s === 'connected') {
      var failure = $('home-protocol-progress');
      if (failure && failure.getAttribute('data-kind') === 'is-err') failure.remove();
    }
    if ($('btn-cancel-connect')) $('btn-cancel-connect').hidden = !(NATIVE_VPN && (s === 'connecting' || (window.__insProtocolBusy && window.__insProtocolBusy())));
    if (s !== 'connected') { nativeConnectionMsg = ''; body.classList.remove('speed-limited'); }
    body.setAttribute('data-state', s);
    $('status-title').textContent = TEXT[s][0];
    $('status-sub').textContent = TEXT[s][1];
    if (s === 'connected') { fillSub(); startStats(); startConnTimer(); if (graceLeft()) { $('status-title').textContent = LIMITED_TITLE; $('status-sub').textContent = graceText(); } renderNativeStatus(); } else { stopStats(); if (s === 'disconnected') { stopConnTimer(); fillSub(); } }
    syncFree();
    updMainBtn();
    setTimeout(resize, 600); // панель меняет высоту - пересчитать холсты
  }

  function runSteps(kind, stepMs, done) {
    var list = $('steps');
    list.innerHTML = '';
    var items = STEPS[kind].map(function (t) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="s-ico"></span><span></span>';
      li.lastChild.textContent = t;
      list.appendChild(li);
      return li;
    });
    items.forEach(function (li, i) {
      later(function () {
        if (i > 0) { items[i - 1].className = 'is-done'; }
        li.className = 'is-active';
      }, i * stepMs);
    });
    later(function () {
      items[items.length - 1].className = 'is-done';
      later(done, 350);
    }, items.length * stepMs);
  }

  var NATIVE_VPN = !!(window.InsellersNative && window.InsellersNative.hasVpn && window.InsellersNative.hasVpn());
  if (NATIVE_VPN) {
    TEXT.connecting = ['ПОДКЛЮЧАЕМСЯ…', ''];
    TEXT.connected = ['ПОДКЛЮЧЕНО', ''];
    TEXT.disconnecting = ['ОТКЛЮЧЕНИЕ', 'Закрываем канал'];
    STEPS.connecting = ['Проверяем подписку', 'Получаем конфигурацию', 'Запускаем ядро', 'Включаем защиту'];
    window.addEventListener('ins:vpn', function (e) {
      if (window.__insProtocolEventCurrent && !window.__insProtocolEventCurrent(e.detail || {})) return;
      var st = e.detail && e.detail.state;
      if (state === 'disconnecting' && !stopUnconfirmed && /^(connected|connecting|reconnecting|degraded)$/.test(st)) return;
      if (st !== 'connecting') $('status-sub').classList.remove('is-busy');
      if (st === 'connected') {
        connectionConfirmed = connectionConfirmed || state === 'connecting' || !!(window.__insProtocolBusy && window.__insProtocolBusy());
        nativeReconnecting = false;
        nativeConnectionMsg = connectionMessage(e.detail.msg);
        if (state !== 'connected') { clearTimers(); setState('connected'); vibeOn(); if (e.detail.msg) { $('status-sub').textContent = connectionMessage(e.detail.msg); } }
        else if (body.classList.contains('is-degraded')) setDegraded(false);          // связь вернулась — плавно
        else if (e.detail.msg) swapText($('status-sub'), connectionMessage(e.detail.msg));
        trackHomeProtocol();
        renderNativeStatus();
      }
      else if (st === 'connecting' && state !== 'connecting') { setState('connecting'); }
      // приложение проверило: трафик через VPN не идёт — честно показываем, а не «Защищено»
      else if (st === 'degraded') { setDegraded(true, e.detail.msg); }
      else if (st === 'reconnecting') { nativeReconnecting = true; $('status-sub').textContent = ''; renderHomeSession(); tickFree(); }
      else if (st === 'error') {
        clearTimers(); setState('disconnected');
        var sub2 = $('status-sub');
        sub2.style.display = 'block'; sub2.style.visibility = 'visible';
        sub2.textContent = e.detail.msg || 'Не удалось подключиться';
        var fix = $('vpn-fix');
        if (e.detail.code === 'other_vpn' && window.InsellersNative.openVpnSettings) {
          if (!fix) {
            fix = document.createElement('button'); fix.id = 'vpn-fix'; fix.type = 'button'; fix.className = 'vpn-fix';
            fix.textContent = 'Открыть настройки VPN';
            fix.addEventListener('click', function () { try { window.InsellersNative.openVpnSettings(); } catch (x) {} });
            sub2.parentNode.insertBefore(fix, sub2.nextSibling);
          }
          fix.hidden = false;
        } else if (fix) fix.hidden = true;
        // VPN до входа кончился (человек уже вошёл) - сразу показываем, как получить доступ
        if (e.detail.code === 'guest_expired' && !document.querySelector('.login-ov')) setTimeout(function () { document.dispatchEvent(new CustomEvent('ins:access')); }, 900);
        // 26.09 (логи): доступ кончился - не пугаем ошибкой, а сразу показываем, как продлить (ролик / друг / подписка)
        if (/^Нет активной подписки/.test(e.detail.msg || '') && !document.querySelector('.login-ov')) {
          sub2.textContent = 'Доступ закончился - продлите, чтобы подключиться';
          setTimeout(function () { document.dispatchEvent(new CustomEvent('ins:access')); }, 700);
        }
      } else if (st === 'disconnected' && (state === 'connected' || state === 'connecting' || stopUnconfirmed)) { setState('disconnected'); }
    });
    // гостевой доступ идёт - вместо «Подписка неактивна» показываем, сколько осталось
    setInterval(function () {
      if (state !== 'connected' || !window.InsellersNative.getGuestUntil) return;
      var u = 0; try { u = +window.InsellersNative.getGuestUntil() || 0; } catch (e) {}
      if (!u || (sub && sub.is_active)) return;
      // 27.09 (владелец): без «Гостевой доступ · осталось» - ограниченный режим бессрочный, текст как везде
      if (accessLeft() != null) return;
      renderHomeSession();
      if (!nativeReconnecting && !body.classList.contains('is-degraded')) $('status-sub').textContent = graceText();
    }, 1000);
  }

  // Реклама перед подключением (у кого нет подписки; владелец — для проверки): кнопка и щит сразу
  // показывают ролик, после досмотра ждём, пока доступ появится, и подключаем как обычно.
  var adPassed = 0;
  function waitAccess(then) {
    var n = 0;
    (function poll() {
      var hd = {}; if (tg && tg.initData) hd['X-Telegram-Init-Data'] = tg.initData;
      else if (window.InsellersNative && InsellersNative.getToken) { try { var at = InsellersNative.getToken(); if (at) hd['X-App-Token'] = at; } catch (e) {} }
      fetch('/api/me', { headers: hd, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { var s2 = d && d.subscription; if (s2) { sub = s2; fillSub(); }
          if ((s2 && s2.is_active) || ++n >= 12) then(); else setTimeout(poll, 1500); })
        .catch(function () { if (++n >= 12) then(); else setTimeout(poll, 1500); });
    })();
  }
  // The home toggle can disconnect an active session. Help may only start one.
  window.__insConnectFromHelp = function () {
    if (!NATIVE_VPN) return false;
    goPage('home');
    if (state === 'disconnected' && !(window.__insProtocolBusy && window.__insProtocolBusy()) &&
        /^(disconnected|error)$/.test(window.InsellersNative.getVpnState())) connect();
    return true;
  };
  function connect() {
    if (state !== 'disconnected') return;
    if (nativeNeedsLogin()) {
      if (window.__insOpenNativeLogin) window.__insOpenNativeLogin();
      return;
    }
    // An unknown entitlement is not permission to connect. Refresh once, without a retry loop.
    if (!sub) {
      if (connect.checking) return;
      connect.checking = true;
      loadMe().then(function () {
        connect.checking = false;
        if (sub || nativeNeedsLogin()) connect();
        else window.insAlert('Сервер не ответил. Проверьте интернет и повторите попытку.');
      }, function () {
        connect.checking = false;
        if (nativeNeedsLogin()) connect();
        else window.insAlert('Сервер не ответил. Проверьте интернет и повторите попытку.');
      });
      return;
    }
    if (!canConnectBaseOrFull()) {
      if (NATIVE_VPN && window.__insEnsureBaseAccess) {
        if (connect.baseChecking) return;
        connect.baseChecking = true;
        Promise.resolve().then(function () { return window.__insEnsureBaseAccess(); }).then(function (ready) {
          connect.baseChecking = false;
          if (state !== 'disconnected') return;
          if (ready) connect(); else obtainBaseKey();
        }, function () {
          connect.baseChecking = false;
          window.insAlert('Не удалось проверить доступ. Повторите попытку.');
        });
      } else obtainBaseKey();
      return;
    }
    if (NATIVE_VPN) {
      if (connect.choosing) return;
      if (!window.__insEnsureManualChoice) { window.insAlert('Настройки подключения ещё загружаются. Повторите попытку.'); return; }
      var attempt = connect.choosing = {};
      attempt.timer = setTimeout(function () {
        if (connect.choosing !== attempt || state !== 'disconnected') return;
        connect.choosing = null;
        updMainBtn();
        if (window.INS_LOG) window.INS_LOG('vpn.connect_timeout', {stage:'choice'});
        window.insAlert('Не удалось получить настройки подключения. Повторите попытку.');
      }, 15000);
      updMainBtn();
      Promise.resolve().then(function () {
        if (connect.choosing === attempt) return window.__insEnsureManualChoice();
      }).then(function (ready) {
        if (connect.choosing === attempt && ready && state === 'disconnected') connect2();
      }).catch(function () {
        if (connect.choosing === attempt) window.insAlert('Не удалось получить настройки подключения. Повторите попытку.');
      }).finally(function () {
        if (attempt.timer) clearTimeout(attempt.timer);
        if (connect.choosing === attempt) { connect.choosing = null; updMainBtn(); }
      });
      return;
    }
    connect2();
  }
  function canConnectBaseOrFull() { return !!sub && (hasAccessNow() || graceLeft() > 0 || !!(window.__insBasicAvailable && window.__insBasicAvailable())); }
  function obtainBaseKey() {
    if (NATIVE_VPN) { renewPrompt(); return; }
    // Existing bot device-start flow issues a restricted key if missing; no paid time is granted here.
    var dev = PLAT === 'ios' ? 'ios' : PLAT === 'android' ? 'android' : /Mac/i.test(navigator.userAgent) ? 'mac' : 'win';
    var url = 'https://t.me/insellers_vpn_bot?start=d_' + dev;
    if (tg && tg.openTelegramLink) tg.openTelegramLink(url); else window.open(url, '_blank');
  }
  // A confirmed reward changes access, not the user's connection intent.
  function afterAd() {
        adPassed = Date.now();
        waitAccess(function () {
          syncFree();
          // Do not restart a stopped/failed VPN here: connect() arms recovery,
          // whose fallback would overwrite the selected protocol after an ad.
          updMainBtn();
          if (NATIVE_VPN) return;
          var mb = $('btn-download'); if (mb) {
            mb.classList.add('is-ready');
            try { mb.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
            setTimeout(function () { mb.classList.remove('is-ready'); }, 8000);
          }
        });
  }
  window.__insAfterAd = afterAd;
  function connect2() {
    try { sessionStorage.removeItem('ins_user_off'); } catch (e) {}
    if (NATIVE_VPN) {
      var fx = $('vpn-fix'); if (fx) fx.hidden = true;
      $('status-sub').style.display = '';
      if (!canConnectBaseOrFull()) { if (sub) obtainBaseKey(); return; }
      // Never start the old native profile while a newly selected protocol is
      // still waiting for server confirmation.
      if (window.__insProtocolStart && window.__insProtocolStart() === false) return;
      haptic('medium'); clearTimers(); setState('connecting');
      // Native progress is reported by the service, never completed by a timer.
      $('steps').innerHTML = '';
      // Elapsed UI time is not a native failure or proof of another VPN.
      later(function () {
        if (state !== 'connecting') return;
        var s2 = $('status-sub'); s2.style.display = 'block'; s2.style.visibility = 'visible';
        s2.textContent = 'Подключение занимает больше времени. Нажмите ещё раз для отмены.';
        if (window.INS_LOG) window.INS_LOG('vpn.connect_slow');
      }, 8000);
      if (window.INS_LOG) window.INS_LOG('vpn.connect_click');
      var bridge = window.InsellersNative;
      var attemptId = window.__insProtocolAttempt && window.__insProtocolAttempt();
      function stillStarting() {
        var current = window.__insProtocolAttempt && window.__insProtocolAttempt();
        return state === 'connecting' && (!current || current === attemptId);
      }
      function failedStart() {
        if (!stillStarting()) return;
        if (attemptId && window.__insProtocolAttempt() === attemptId) window.__insProtocolCancel();
        clearTimers();
        setState('disconnected');
        $('status-sub').textContent = 'Не удалось подключиться. Повторите попытку.';
        if (window.INS_LOG) window.INS_LOG('vpn.connect_timeout', {stage:'command'});
      }
      try {
        bridge.connect();
        if (bridge.getPlatform && /^(desktop|macos|mac|windows|linux)$/i.test(bridge.getPlatform())) {
          later(function () {
            if (state !== 'connecting') return;
            try { if (/^(disconnected|error)$/.test(bridge.getVpnState())) failedStart(); } catch (_) {}
          }, 15000);

        }
      } catch (e) { failedStart(); if (window.INS_LOG) window.INS_LOG('vpn.connect_throw'); }
      return;
    }
    if (!canConnectBaseOrFull()) { if (sub) obtainBaseKey(); return; }
    // iPhone в Telegram: VPN работает через Happ — нет Happ → App Store, есть → ключ в Happ одним касанием
    if (PLAT === 'ios' && tg && tg.initData) { iosConnect(); return; }
    // Мини-апп сам интернет не подключает: Android → наше приложение (открывается и подключается само,
    // если его нет — скачивание), компьютер → окно скачивания приложения
    haptic('medium');
    if (PLAT === 'android') {
      if (window.INS_LOG) window.INS_LOG('android.open_app');
      var u = 'https://vpn.insellers.su/open.html';
      if (tg && tg.openLink) tg.openLink(u); else window.open(u, '_blank');
      return;
    }
    download();
  }

  // Missing account key: existing authenticated recovery flow supplies a basic guest key.
  function renewPrompt() {
    haptic('rigid');
    window.insDialog({ title: 'БАЗОВЫЙ РЕЖИМ', ok: false, cancel: 'Закрыть',
      text: 'Все сайты · до 100 КБ/с. Включите VPN в базовом режиме. Ролик, приглашение друга или оплата добавят время без нашего ограничения скорости.',
      buttons: [{ t: 'Включить VPN', v: 'renew' }, { t: 'Как получить', v: 'access' }] })
      .then(function (v) {
        if (v === 'access') { document.dispatchEvent(new CustomEvent('ins:access')); return; }
        if (v !== 'renew') return;
        var hd = { 'Content-Type': 'application/json' };
        try { var at = window.InsellersNative.getToken(); if (at) hd['X-App-Token'] = at; } catch (e) {}
        if (window.INS_LOG) window.INS_LOG('renew.click');
        fetch('/api/app/renew-window', { method: 'POST', headers: hd, cache: 'no-store' })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); })
          .then(function (x) {
            if (x.s === 200 && x.d.sub_url) {
              var rem = (+x.d.expires_at || 0) * 1000 - Date.now(); if (!(rem > 0 && rem <= 31 * 86400000)) rem = 86400000;
              try { window.InsellersNative.connectGuest(x.d.sub_url, String(Date.now() + rem)); } catch (e) { window.insAlert('Обновите приложение'); return; }
              window.insDialog({ title: 'БАЗОВЫЙ РЕЖИМ', ok: 'Открыть бота', cancel: 'Позже',
                text: 'VPN включается: все сайты до 100 КБ/с. В боте @insellers_vpn_bot можно получить время без нашего ограничения скорости: ролик, приглашение друга или подписка.' })
                .then(function (ok) { if (ok) { try { window.InsellersNative.openExternal('https://t.me/insellers_vpn_bot'); } catch (e) {} } });
            } else if (x.s === 429) {
              var nx = x.d.next_at ? new Date(x.d.next_at * 1000) : null;
              window.insAlert('Базовый VPN сегодня уже включали.' + (nx ? ' Снова - в ' + String(nx.getHours()).padStart(2, '0') + ':' + String(nx.getMinutes()).padStart(2, '0') + '.' : ''));
            } else if (x.s === 409) { loadMe(); }
            else window.insAlert('Не получилось включить - попробуйте через минуту');
          })
          .catch(function () { window.insAlert('Нет связи с сервером - попробуйте через минуту'); });
      });
  }

  function iosConnect() {
    if (iosConnect.busy) return;
    iosConnect.busy = true;
    haptic('medium');
    var t = $('dl-text'), old = t ? t.textContent : '';
    if (t) t.textContent = 'ОТКРЫВАЕМ…';
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 10000);
    var headers = {};
    if (tg && tg.initData) headers['X-Telegram-Init-Data'] = tg.initData;
    else if (window.InsellersNative && window.InsellersNative.getToken) { try { var token = window.InsellersNative.getToken(); if (token) headers['X-App-Token'] = token; } catch (e) {} }
    fetch('/api/karing-subscription', { headers: headers, cache: 'no-store', signal: ctl.signal })
      .then(function (r) { if (!r.ok) throw new Error('subscription unavailable'); return r.json(); })
      .then(function (d) {
        if (!d.url) throw new Error('subscription unavailable');
        var bridge = 'https://vpn.insellers.su/karing.html#' + encodeURIComponent(d.url);
        if (tg && tg.openLink) tg.openLink(bridge); else window.open(bridge, '_blank');
      })
      .catch(function () { window.insAlert('Не удалось получить подписку. Попробуйте ещё раз или откройте QR для Karing в боте.'); })
      .finally(function () { clearTimeout(timer); iosConnect.busy = false; if (t) t.textContent = old; });
  }

  function cancelConnect() {
    if (!NATIVE_VPN) return;
    var picking = window.__insProtocolBusy && window.__insProtocolBusy();
    if (connect.choosing) {
      connect.choosing = null;
      if (!picking && state === 'disconnected') { updMainBtn(); return; }
    }
    if (state !== 'connecting' && !picking) return;
    try { sessionStorage.setItem('ins_user_off', '1'); } catch (e) {}
    clearTimers();
    if (window.__insProtocolCancel) window.__insProtocolCancel();
    try { window.InsellersNative.disconnect(); setState('disconnected'); }
    catch (e) { $('status-sub').textContent = 'Не удалось отменить подключение'; }
  }
  if ($('btn-cancel-connect')) $('btn-cancel-connect').addEventListener('click', cancelConnect);

  var stopUnconfirmed = false;
  function disconnect() {
    if (state !== 'connected' && !(state === 'disconnecting' && stopUnconfirmed)) return;
    stopUnconfirmed = false;
    freezeHomeSession();
    if (window.__insProtocolCancel) window.__insProtocolCancel();
    try { sessionStorage.setItem('ins_user_off', '1'); } catch (e) {}   // сам выключил — автоподключение не мешает
    if (NATIVE_VPN) {
      haptic('light'); clearTimers(); setState('disconnecting');
      var bridge = window.InsellersNative, since = Date.now();
      try { bridge.disconnect(); } catch (_) {
        if (window.INS_LOG) window.INS_LOG('vpn.stop_command_failed');
      }
      // Never infer that a tunnel has stopped just because a transition finished.
      later(function confirmStop() {
        if (state !== 'disconnecting') return;
        var actual = '';
        try { actual = bridge.getVpnState(); } catch (_) {}
        if (actual === 'disconnected' || actual === 'error') {
          setState('disconnected');
          return;
        }
        if (Date.now() - since < 8000) { later(confirmStop, 250); return; }
        if (window.INS_LOG) window.INS_LOG('vpn.stop_unconfirmed');
        if (/^(connected|degraded)$/.test(actual)) {
          setState('connected');
          if (actual === 'degraded') setDegraded(true);
        } else {
          stopUnconfirmed = true; updMainBtn();
        }
        $('status-sub').textContent = 'Отключение не подтверждено. Повторите попытку.';
      }, 650);
      return;
    }
    haptic('light');
    clearTimers();
    setState('disconnecting');
    try { if (window.InsellersNative && window.InsellersNative.disconnect) window.InsellersNative.disconnect(); } catch (e) {}
    runSteps('disconnecting', 650, function () { setState('disconnected'); vibeOff(); });
  }

  // 29.09 (владелец: открыл ноутбук после сна - «Подключено», а интернета нет): сторож на стороне экрана в наших приложениях.
  // После сна (пропуск таймера > 60 с), возвращения в окно, появления сети и раз в 2 минуты проверяем реальную связь через
  // туннель (Google 204 + Cloudflare). Обе проверки провалились, а сеть у устройства есть и доступ активен - переподключаем
  // VPN сами (не чаще раза в 2 минуты, до 3 раз в час). Сторож экрана пока работает только при полном доступе; базовый режим проверяет ядро клиента.
  if (NATIVE_VPN) (function () {
    var N = window.InsellersNative, lastTick = Date.now(), lastFix = 0, fixes = [], busy = false;
    function probe(u) {
      var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 5000);
      return fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 'r=' + Math.random(), { mode: 'no-cors', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
        .then(function () { clearTimeout(to); return true; }, function () { clearTimeout(to); return false; });
    }
    function fullAccess() { return !graceLeft() && ((sub && sub.is_active) || accessLeft() != null); }
    // 29.09: проверка через ЯДРО (InsellersNative.probe, ответ событием ins:probe {ok, ms, how}) - на Android окно приложения
    // ходит мимо туннеля, поэтому fetch со страницы там ничего не доказывает. Нет probe (старая версия): ПК - fetch (окно идёт
    // через туннель), Android - не проверяем.
    var HAS_PROBE = !!(N && typeof N.probe === 'function');
    var IS_ANDROID = (function () { try { return /android/i.test(N.getPlatform ? N.getPlatform() : navigator.userAgent); } catch (e) { return /android/i.test(navigator.userAgent); } })();
    function coreProbe() {
      return new Promise(function (res) {
        var done = false, to = setTimeout(function () { fin(false); }, 12000);
        function fin(v) { if (done) return; done = true; clearTimeout(to); window.removeEventListener('ins:probe', on); res(v); }
        function on(e) { var d = (e && e.detail) || window.__INS_PROBE || {}; fin(!!d.ok); }
        window.addEventListener('ins:probe', on);
        try { N.probe(); } catch (e) { fin(true); }   // мост упал - не считаем это отсутствием интернета
      });
    }
    function twoProbes(a, b) {
      if (HAS_PROBE) return coreProbe().then(function (ok) { return [ok, false]; });
      return Promise.all([probe(a), probe(b)]);
    }
    function check(why) {
      if (busy || state !== 'connected' || !fullAccess() || navigator.onLine === false) return;
      if (!HAS_PROBE && IS_ANDROID) return;
      // новые сборки (есть probe) сами проверяют и переподключают в ядре - экран не вмешивается, чтобы не было двойных
      // переподключений; сторож экрана работает только для старых версий на ПК
      if (HAS_PROBE) return;
      busy = true;
      twoProbes('https://www.google.com/generate_204', 'https://1.1.1.1/cdn-cgi/trace').then(function (r) {
        if (r[0] || r[1]) { busy = false; return; }
        // второй заход через 3 с - чтобы не дёргать из-за мгновенного сбоя
        setTimeout(function () {
          twoProbes('https://www.google.com/generate_204', 'https://www.gstatic.com/generate_204').then(function (r2) {
            busy = false;
            if (r2[0] || r2[1] || state !== 'connected') return;
            var now = Date.now(); fixes = fixes.filter(function (t) { return now - t < 3600000; });
            if (now - lastFix < 120000 || fixes.length >= 3) { if (window.INS_LOG) window.INS_LOG('vpn.page_nonet', { why: why, skip: 1 }); return; }
            lastFix = now; fixes.push(now);
            if (window.INS_LOG) window.INS_LOG('vpn.page_reconnect', { why: why, core: HAS_PROBE });
            try { N.disconnect(); } catch (e) {}
            setTimeout(function () { try { N.connect(); } catch (e) {} }, 1800);
          });
        }, 3000);
      });
    }
    setInterval(function () {
      var now = Date.now(), gap = now - lastTick; lastTick = now;
      if (gap > 60000) setTimeout(function () { check('wake'); }, 4000);     // компьютер/телефон просыпался
    }, 10000);
    setInterval(function () { if (!document.hidden) check('timer'); }, 120000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(function () { check('visible'); }, 2500); });
    window.addEventListener('online', function () { setTimeout(function () { check('online'); }, 4000); });
  })();

  // Only native clients with explicit opt-in may start VPN at launch.

  /* ---------------- скачивание ---------------- */
  var LINKS = {
    ios: 'https://apps.apple.com/ru/app/karing/id6472431552',   // 27.09: Happ убрали из российского App Store - INCY
    android: 'https://vpn.insellers.su/app/insellers-vpn.apk'   // своё приложение (2026-09-23 - везде наши)
  };
  function platform() {
    var p = (tg && tg.platform) || '';
    if (p === 'ios' || /iPhone|iPad|iPod/i.test(navigator.userAgent)) return 'ios';
    if (p === 'android' || /Android/i.test(navigator.userAgent)) return 'android';
    return 'other';
  }
  var PLAT = platform();
  // Client routing depends on this device, never another device's history.
  function clientPlatform() {
    var p = (tg && tg.platform) || '', ua = navigator.userAgent || '';
    if (p === 'ios' || /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/^android/.test(p) || /Android/i.test(ua)) return 'android';
    if (p === 'macos' || /Macintosh|Mac OS/i.test(ua)) return 'mac';
    if (p === 'unigram' || /Windows/i.test(ua)) return 'windows';
    if (/Linux|X11/i.test(ua)) return 'linux';
    return 'unknown';
  }
  function openClient() {
    if (NATIVE_VPN) return;
    var p = clientPlatform();
    if (p === 'ios') { iosConnect(); return; }
    var now = Date.now();
    if (openClient.openedAt && now - openClient.openedAt < 700) return;
    openClient.openedAt = now;
    if (window.INS_LOG) window.INS_LOG('client.open', { platform: p });
    var url = 'https://vpn.insellers.su/open.html?platform=' + encodeURIComponent(p);
    if (tg && tg.openLink) tg.openLink(url); else window.open(url, '_blank');
  }
  // актуальная ссылка на наш APK
  // 02.10 (правило владельца): людям - только постоянный адрес app/insellers-vpn.apk; версионную ссылку из version.json не подставляем
  function download() {
    haptic('light');
    if (window.INS_openDownload) { window.INS_openDownload(); return; }
    var url = PLAT === 'ios' ? LINKS.ios : LINKS.android;
    if (tg && tg.openLink) tg.openLink(url); else window.open(url, '_blank');
  }

  // Обратный отсчёт короткого доступа (реклама: 1 ролик = 30 минут) — в мини-аппе и в наших приложениях
  var ftTimer = null, ftTotal = 0;
  // Один источник правды: общий оставшийся доступ (подписка или минуты за ролик — что дольше).
  // «Короткий» (бесплатные минуты) — только если всего доступа меньше 6 часов.
  function shortLeft() {
    var left = accessLeft();
    return left != null && left < 6 * 3600 ? left : null;
  }

  // Existing restricted key remains connectable in the basic 100 KB/s mode.
  function graceLeft() {
    if (!sub || fullSpeedNow()) return 0;
    if (window.__insBasicAvailable && window.__insBasicAvailable()) return 1; // acknowledged basic access, not paid time
    if (!sub.grace_until) return 0;
    if (accessLeft() != null) return 0;   // 26.09: ролик уже засчитан (минуты идут) - это не «нет доступа»
    var l = sub.grace_until - Math.floor(Date.now() / 1000); return l > 0 ? l : 0;
  }
  var nativeConnectionMsg = '';
  function fullSpeedNow() {
    return !!(sub && sub.is_active && (!sub.expires_ts || +sub.expires_ts > Date.now() / 1000)) || accessLeft() != null;
  }
  function connectionMessage(msg) {
    if (/^(Выбранный протокол|Ваш выбор).+подключили через «Автовыбор»/.test(msg || ''))
      return 'Подключились через «Автовыбор»: первоначальный путь не прошёл проверку.';
    return msg || '';
  }
  function renderNativeStatus() {
    renderHomeSession();
    if (!NATIVE_VPN || state !== 'connected' || nativeReconnecting || !sub || body.classList.contains('is-degraded') || body.classList.contains('is-recovered')) return;
    cancelSwap($('status-sub'));
    var fullSpeed = fullSpeedNow();
    body.classList.toggle('speed-limited', !fullSpeed);
    var note = fullSpeed ? nativeConnectionMsg : graceText();
    if (window.T) note = window.T(note);
    if ($('status-sub').textContent !== note) $('status-sub').textContent = note;
  }
  setInterval(function () { if (!document.hidden) renderNativeStatus(); }, 1000);
  // Basic mode changes the rate, not the set of available sites.
  var LIMITED_TITLE = 'СКОРОСТЬ ОГРАНИЧЕНА';
  function graceText() { return 'Посмотрите рекламу, пригласите друга или оплатите подписку, чтобы использовать наш VPN без ограничения скорости.'; }
  function accessLeft() {
    var now = Math.floor(Date.now() / 1000), best = null;
    if (sub && sub.is_active && sub.expires_ts) best = sub.expires_ts - now;
    // минуты за ролик - только пока сервер их ещё не отразил (выгрузка раз в минуту); если подписку перечитали позже
    // начисления - верим серверу (26.09: иначе «убрать доступ» в админке не было видно, пока тикали старые минуты)
    var au = +window.__insAdUntil || 0, fresh = !window.__insMeAt || (+window.__insAdTs || 0) > window.__insMeAt - 120;
    if (au > now && fresh && (best == null || au - now > best)) best = au - now;
    return best != null && best > 0 ? best : null;
  }
  window.__insAccessEnd = function () { var l = accessLeft(); return l ? Math.floor(Date.now() / 1000) + l : 0; };
  function fmtLeft(left) {
    var d = Math.floor(left / 86400), h = Math.floor(left % 86400 / 3600), m = Math.floor(left % 3600 / 60), sec = left % 60;
    var p2 = function (x) { return String(x).padStart(2, '0'); };
    return (d ? d + ':' : '') + p2(h) + ':' + p2(m) + ':' + p2(sec);
  }
  // Последние минуты (<= 300 с) бесплатного доступа: кнопка мигает «ПРОДЛИТЬ ДОСТУП», один раз всплывает окно
  // с тремя вариантами (ролик / друг / подписка) — мотивируем продлить, лучше купить.
  function renewCheck() {
    var b = $('btn-download'), t = $('dl-text'); if (!b || !t) return;
    if (b.classList.contains('is-grace')) { b.classList.remove('is-renew'); return; } // upgrade has its own notice button
    var left = shortLeft(), on = left != null && left <= 300;
    b.classList.toggle('is-renew', on);
    if (on) {
      t.textContent = 'ПРОДЛИТЬ ДОСТУП';
      // окно само НЕ открываем (26.09, владелец): только вибро, когда кнопка впервые стала «ПРОДЛИТЬ ДОСТУП»;
      // три варианта человек видит, нажав на кнопку
      var key = 'ins_renew_buzz_' + Math.round((Date.now() / 1000 + left) / 60);
      var buzzed = false; try { buzzed = sessionStorage.getItem(key) === '1'; } catch (e) {}
      if (!buzzed) {
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
        haptic('heavy'); setTimeout(function () { haptic('heavy'); }, 180);
      }
    } else if (b.getAttribute('data-was-renew') === '1') { b.removeAttribute('data-was-renew'); updMainBtn(); return; }
    if (on) b.setAttribute('data-was-renew', '1');
  }
  // 29.09: строка под таймером - «до 30 сентября, 21:02» / «до 05:32 сегодня»
  var MONG = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  var MONS = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
  // 29.09 (владелец): цифры остатка «перелистываются». Единицы минут идут НЕПРЕРЫВНО: всю минуту текущая цифра медленно
  // уезжает вверх, а следующая понемногу выглядывает снизу - ровно к концу минуты она на месте. Остальные цифры (десятки
  // минут, часы, дни, секунды) при смене плавно перелистываются.
  function roll(el, str, al) {
    if (window.INS_LANG && window.INS_LANG !== 'ru' && window.T) str = window.T(str);   // единицы переводим до разбивки на ячейки
    var st = el.__roll, sig = str.replace(/[0-9]/g, '0'), still = document.body.classList.contains('noanim');
    var mu = window.INS_LANG && window.INS_LANG !== 'ru' && window.T ? window.T('мин') : 'мин';
    var mi = str.search(new RegExp('[0-9](?=\\s?' + mu.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')'));   // единицы минут
    var fresh = !st || st.sig !== sig || el.childNodes.length !== st.cells.length || (el.firstChild && el.firstChild.nodeType !== 1);
    if (fresh) {
      el.textContent = '';
      var cells = str.split('').map(function (ch) {
        var c = document.createElement('span'); c.className = 'rl-c';
        var i = document.createElement('span'); i.className = 'rl-in'; i.textContent = ch; c.appendChild(i); el.appendChild(c); return c;
      });
      st = el.__roll = { str: str, sig: sig, cells: cells, mi: -1 };
    } else {
      for (var k = 0; k < str.length; k++) {
        if (str[k] === st.str[k] || (k === mi && al != null && !still)) continue;   // единицы минут едут сами (ниже); без al - перелистываются как все
        if (k === mi && st.cells[k].querySelector('.rl-strip')) { st.cells[k].textContent = ''; var q = document.createElement('span'); q.className = 'rl-in'; q.textContent = st.str[k]; st.cells[k].appendChild(q); }
        if (still) { st.cells[k].firstChild.textContent = str[k]; continue; }
        var cell = st.cells[k], old = cell.lastChild, nw = document.createElement('span');
        nw.className = 'rl-in rl-new'; nw.textContent = str[k]; cell.appendChild(nw);
        if (old) { old.classList.remove('rl-new'); old.classList.add('rl-out'); (function (o) { setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 1300); })(old); }
      }
    }
    // непрерывные единицы минут
    if (mi >= 0 && al != null && !still) {
      var cell2 = st.cells[mi], d = +str[mi], nx = (d + 9) % 10, r = al % 60, pr = r === 0 ? 1 : (60 - r) / 60;
      var strip = cell2.querySelector('.rl-strip');
      if (!strip || +strip.getAttribute('data-d') !== d) {
        cell2.textContent = '';
        strip = document.createElement('span'); strip.className = 'rl-strip'; strip.setAttribute('data-d', d);
        strip.innerHTML = '<span class="rl-in">' + d + '</span><span class="rl-in">' + nx + '</span>';
        strip.style.transition = 'none'; strip.style.transform = 'translateY(' + (-pr * 50) + '%)';
        cell2.appendChild(strip); void strip.offsetWidth; strip.style.transition = '';
      } else strip.style.transform = 'translateY(' + (-pr * 50) + '%)';
      st.mi = mi;
    } else if (mi >= 0 && st.cells[mi] && st.cells[mi].querySelector('.rl-strip')) {
      st.cells[mi].textContent = ''; var t = document.createElement('span'); t.className = 'rl-in'; t.textContent = str[mi]; st.cells[mi].appendChild(t);
    }
    st.str = str;
  }
  // 29.09 (владелец): обратный отсчёт «01 07 23 34» с подписями дн / ч / мин / сек. Единицы секунд едут непрерывно (каждую
  // секунду), единицы минут - медленно всю минуту, остальные цифры перелистываются в момент смены. Облегчённая анимация -
  // секунды просто меняются; «Минимум» - всё без движения.
  function cdRender(el, al) {
    var d = Math.floor(al / 86400), h = Math.floor(al % 86400 / 3600), m = Math.floor(al % 3600 / 60), sec = al % 60;
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    var G = d > 0 ? [[pad(d), 'дн'], [pad(h), 'ч'], [pad(m), 'мин'], [pad(sec), 'сек']] : [[pad(h), 'ч'], [pad(m), 'мин'], [pad(sec), 'сек']];
    var sig = G.map(function (g) { return g[0].length + g[1]; }).join('|');
    var body = document.body, still = body.classList.contains('noanim'), lite = body.classList.contains('lite');
    var st = el.__cd;
    if (!st || st.sig !== sig || !el.firstChild || !el.firstChild.classList || !el.firstChild.classList.contains('cd')) {
      el.textContent = '';
      var wrap = document.createElement('span'); wrap.className = 'cd';
      var cells = [];
      G.forEach(function (g, gi) {
        if (gi) { var sp = document.createElement('span'); sp.className = 'cd-sep'; sp.textContent = ':'; wrap.appendChild(sp); }
        var grp = document.createElement('span'); grp.className = 'cd-g';
        var num = document.createElement('span'); num.className = 'cd-n';
        g[0].split('').forEach(function (ch) {
          var c = document.createElement('span'); c.className = 'rl-c';
          var i = document.createElement('span'); i.className = 'rl-in'; i.textContent = ch; c.appendChild(i); num.appendChild(c); cells.push(c);
        });
        var cap = document.createElement('i'); cap.className = 'cd-cap'; cap.textContent = g[1];
        grp.appendChild(num); grp.appendChild(cap); wrap.appendChild(grp);
      });
      el.appendChild(wrap);
      st = el.__cd = { sig: sig, cells: cells, str: G.map(function (g) { return g[0]; }).join('') };
    }
    var str = G.map(function (g) { return g[0]; }).join(''), n = str.length;
    var iSec = n - 1, iMin = n - 3;
    function strip(cell, dgt, pr, animate1s) {
      var nx = (dgt + 9) % 10, sEl = cell.querySelector('.rl-strip');
      if (!sEl || +sEl.getAttribute('data-d') !== dgt) {
        cell.textContent = '';
        sEl = document.createElement('span'); sEl.className = 'rl-strip'; sEl.setAttribute('data-d', dgt);
        sEl.innerHTML = '<span class="rl-in">' + dgt + '</span><span class="rl-in">' + nx + '</span>';
        sEl.style.transition = 'none'; sEl.style.transform = 'translateY(' + (-pr * 50) + '%)';
        cell.appendChild(sEl); void sEl.offsetWidth; sEl.style.transition = '';
        if (animate1s) sEl.style.transform = 'translateY(-50%)';          // вся секунда - плавный уход вверх
      } else if (!animate1s) sEl.style.transform = 'translateY(' + (-pr * 50) + '%)';
    }
    function plain(cell, ch, flip) {
      var cur = cell.lastChild;
      if (cell.querySelector('.rl-strip') || !cur) { cell.textContent = ''; var t = document.createElement('span'); t.className = 'rl-in'; t.textContent = ch; cell.appendChild(t); return; }
      if (cur.textContent === ch) return;
      if (!flip) { cur.textContent = ch; return; }
      var nw = document.createElement('span'); nw.className = 'rl-in rl-new'; nw.textContent = ch; cell.appendChild(nw);
      cur.classList.remove('rl-new'); cur.classList.add('rl-out'); setTimeout(function () { if (cur.parentNode) cur.parentNode.removeChild(cur); }, 1300);
    }
    for (var k = 0; k < n; k++) {
      var cell = st.cells[k], ch = str[k];
      if (k === iSec && !still && !lite) strip(cell, +ch, 0, true);
      else if (k === iMin && !still) { var r = sec; strip(cell, +ch, r === 0 ? 1 : (60 - r) / 60, false); }
      else plain(cell, ch, !still && k !== iSec);
    }
    st.str = str;
  }
  // 29.09 (владелец: «было 23 минуты и резко 13»): если срок меняется не на прошедшее время, а скачком (пересчитали на
  // сервере, начислили ролик, подписка сверилась) - цифры не прыгают, а плавно «отматываются» к новому значению за ~1,5 с,
  // и скачок пишется в журнал с источником, чтобы найти причину.
  // 29.09 вечер (владелец: «было 43 минуты и стало 33»): скачок бывает и при ВЕРНОМ сроке - страница спала (телефон/Mac заснул,
  // приложение в фоне, WebView на паузе) и после пробуждения сразу показывала новое число. Теперь любое расхождение между тем,
  // что на экране, и настоящим остатком > 60 с отматывается плавно; в журнал (timer.jump) - только если сам срок изменился
  // (расхождение с ожидаемым по часам), с пометкой, спала ли страница.
  var lastAl = null, lastAlT = 0, tween = null, shownAl = null;
  function plusBadge(el, sec) {
    // 30.09 17:25 (владелец): пока по центру «Вам начислено» на тёмном фоне - надпись у часов ждёт, пока фон посветлеет
    var wait = (+window.__insCelebEnd || 0) - Date.now();
    if (wait > 0) { setTimeout(function () { plusBadge(el, sec); }, wait); return; }
    var m = Math.round(sec / 60), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
    var t = '+' + (d ? d + ' д' + (h ? ' ' + h + ' ч' : '') : h ? h + ' ч' + (mm ? ' ' + mm + ' мин' : '') : mm + ' мин');
    var box = el.parentNode; if (!box) return;
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    var old = box.querySelector('.tm-plus'); if (old) old.remove();
    var b = document.createElement('span'); b.className = 'tm-plus'; b.textContent = t;
    // рядом с подписью «Доступ закончится через» (по реальному размеру текста, а не блока)
    var lb = document.getElementById('loc-label'), br = box.getBoundingClientRect(), rr = null;
    try { var rg = document.createRange(); rg.selectNodeContents(lb || el); rr = rg.getBoundingClientRect(); } catch (e) {}
    if (!rr || !rr.width) rr = (lb || el).getBoundingClientRect();
    b.style.left = Math.round(rr.right - br.left + 8) + 'px'; b.style.top = Math.round(rr.top - br.top + rr.height / 2 - 10) + 'px';
    box.appendChild(b);
    setTimeout(function () { if (b.parentNode) b.remove(); }, 3800);   // 17:50: «+30 мин» держится, пока крутится барабан, и растворяется к его остановке
  }
  // 30.09 17:42 (владелец): «в стиле барабана, и через 1 с после появления "+30" начиналось зачисление». Каждая меняющаяся цифра -
  // вертикальная лента (как барабан автомата): крутится вверх, к концу замедляется; правые крутятся дольше, барабаны
  // останавливаются по очереди слева направо. Цифры золотые со свечением.
  function spin(el, from, to, t0) {
    var start = Math.max(t0, +window.__insCelebEnd || 0) + 1000, DUR = 1500, STEP = 160;
    tween = { from: from, to: to, t0: t0 };
    lastAl = to; lastAlT = t0;
    function left(v0) { return Math.max(0, v0 - Math.floor((Date.now() - t0) / 1000)); }
    var activeTween = tween;
    function finish() {
      if (tween !== activeTween || accessLeft() == null) return;
      var v = left(to), now = Date.now();
      tween = null; lastAl = v; lastAlT = now; shownAl = v;
      el.__roll = null; roll(el, fmtLeft(v), null);
      el.classList.remove('is-spin', 'is-spin-long'); el.classList.remove('is-jump'); void el.offsetWidth; el.classList.add('is-jump');
      setTimeout(function () { el.classList.remove('is-jump'); }, 1400);
    }
    (function wait() {
      if (tween !== activeTween || accessLeft() == null) return;
      if (Date.now() < start) { var v = left(from); shownAl = v; roll(el, fmtLeft(v), null); setTimeout(wait, 250); return; }
      // Обычный таймер и барабан используют одинаковый формат и размер цифр.
      var fs = fmtLeft(left(from)), m = 0, k;
      // цель - значение в момент остановки последнего барабана
      var ts = fmtLeft(to - Math.round((Date.now() + DUR + 6 * STEP - t0) / 1000));
      var fSig = fs.replace(/[0-9]/g, '0'), tSig = ts.replace(/[0-9]/g, '0');
      if (tSig.length < fSig.length || tSig.slice(tSig.length - fSig.length) !== fSig) { finish(); return; }   // другой вид записи - без барабана
      fs = tSig.slice(0, tSig.length - fSig.length) + fs;                  // «9 мин» -> «09 мин»: недостающие цифры = 0
      var first = -1;
      for (k = 0; k < ts.length; k++) if (/[0-9]/.test(ts[k]) && ts[k] !== fs[k]) { first = k; break; }
      if (first < 0) { finish(); return; }
      el.__roll = null; el.textContent = ''; el.classList.add('is-spin');
      var longest = 0, rank = 0;
      for (k = 0; k < ts.length; k++) {
        var c = document.createElement('span'); c.className = 'rl-c';
        if (!/[0-9]/.test(ts[k]) || k < first) { var t = document.createElement('span'); t.className = 'rl-in'; t.textContent = ts[k]; c.appendChild(t); el.appendChild(c); continue; }
        var a = +fs[k], b = +ts[k], loops = 1 + Math.min(2, rank), cnt = loops * 10 + ((b - a + 10) % 10), html = '';
        for (var q = 0; q <= cnt; q++) html += '<span class="rl-in">' + ((a + q) % 10) + '</span>';
        var st = document.createElement('span'); st.className = 'rl-strip rl-reel'; st.innerHTML = html;
        var dur = DUR + rank * STEP; if (dur > longest) longest = dur;
        st.style.transition = 'none'; st.style.transform = 'translateY(0)';
        st.style.animationDuration = dur + 'ms';
        c.appendChild(st); el.appendChild(c);
        (function (st, cnt, dur) {
          void st.offsetWidth;
          st.style.transition = 'transform ' + dur + 'ms cubic-bezier(.15,.55,.2,1)';
          st.style.transform = 'translateY(' + (-cnt / (cnt + 1) * 100) + '%)';
        })(st, cnt, dur);
        rank++;
      }
      setTimeout(finish, longest + 60);
    })();
  }
  function showLeft(el, al) {
    var now = Date.now();
    if (lastAl != null && !tween) {
      var gap = Math.round((now - lastAlT) / 1000), expect = lastAl - gap, diff = al - expect;
      if (Math.abs(diff) > 90 && window.INS_LOG) window.INS_LOG('timer.jump', { from: expect, to: al, diff: diff, gap: gap, sub_exp: sub && sub.expires_ts || 0,
        ad_until: +window.__insAdUntil || 0, me_at: window.__insMeAt || 0 });
      var from = shownAl != null ? shownAl : lastAl;
      // 30.09 04:03 (владелец: «после ролика +30 минут - ужасная анимация в часах»): раньше число «отматывалось» - каждые 90 мс
      // новое значение, десятки наложенных перелистываний. Теперь скачок - ОДНО спокойное перелистывание изменившихся цифр,
      // а прибавка показывается отдельно золотой надписью «+30 мин», которая мягко всплывает и гаснет
      var grant = al - from > 60 && diff > 60 && !document.body.classList.contains('noanim');
      if (grant) plusBadge(el, al - from);
      // 30.09 17:37 (владелец: «прибавление незаметно - пусть таймер резко раскрутится ровно на +30 мин»): после затемнения
      // число быстро «накручивается» от старого значения к новому (1,5 с, в конце замедляется), цифры золотые со свечением.
      // Без перелистывания каждой цифры (его 04:03 владелец назвал ужасным) - просто быстрая смена значений.
      if (grant) { spin(el, from, al, now); return; }
      if (Math.abs(al - from) > 60 && !document.body.classList.contains('noanim')) {
        (function (w) {   // перелистывание цифр - тоже после затемнения, вместе с «+30 мин»
          setTimeout(function () { el.classList.remove('is-jump'); void el.offsetWidth; el.classList.add('is-jump');
            setTimeout(function () { el.classList.remove('is-jump'); }, 1400); }, Math.max(0, w));
        })((+window.__insCelebEnd || 0) - now);
      }
    }
    lastAl = al; lastAlT = now;
    if (!tween) { shownAl = al; roll(el, fmtLeft(al), null); }   // 29.09 21:02 (владелец): единицы минут не ползут всю минуту, а перелистываются в момент смены, как все цифры
  }
  function vpnClockRunning() {
    if (!NATIVE_VPN) return PLAT === 'ios' && here === true;
    if (state !== 'connected' || body.classList.contains('is-degraded')) return false;
    try { return window.InsellersNative.getVpnState() === 'connected'; } catch (e) { return false; }
  }

  function tickFree() {
    renewCheck();
    var lbl = $('loc-label'), tm = $('conn-time');
    var login = nativeNeedsLogin(), al = login ? null : accessLeft();
    if (al == null) {
      clearInterval(ftTimer); ftTimer = null;
      tween = lastAl = shownAl = null;
      tm.__roll = null;
      tm.classList.remove('is-free','is-low','is-long','is-spin','is-spin-long','is-jump');
      tm.classList.add('is-idle');
      var unlimited = sub && sub.is_active && !sub.expires_ts;
      lbl.textContent = login ? 'Гостевой режим' : !sub || unlimited ? 'Доступ' : 'Базовый режим';
      tm.textContent = login ? 'Войти' : !sub ? '—' : unlimited ? 'Бессрочно' : fmtLeft(0);
      return;
    }
    lbl.textContent = 'Осталось';
    showLeft(tm, al);
    tm.classList.toggle('is-long', al >= 86400);
    tm.classList.remove('is-idle');
    tm.classList.toggle('is-free', al < 21600);
    tm.classList.toggle('is-low', al < 300);
    if (!ftTimer) ftTimer = setInterval(tickFree, 1000);
  }
  function syncFree() { tickFree(); }

  // Мини-апп сам VPN не включает — показываем правду с сервера: на каком устройстве человека VPN сейчас работает
  // (Happ на iPhone, наше приложение на Android/компьютере). В наших приложениях — как раньше, по своему ядру.
  var vpnOnline = '', vpnVia = '';
  // 29.09 22:50 (владелец: «выключил INCY - а пишет Подключено; сверяться раз в несколько секунд»): раз в 4 с спрашиваем
  // сервер, идёт ли запрос ЭТОГО телефона через наш VPN (/api/vpn/here). Видели «через VPN», а стало «нет» - VPN на этом
  // телефоне выключили: его пункт (INCY/Happ) из статуса убираем сразу, не дожидаясь снимка серверов (до нескольких минут).
  var here = null, hereSeenOn = false, hereFail = 0;
  // 02.10 02:25 (владелец: «выключил в INCY, вернулся в Telegram - а там всё ещё "Отключить"»): признак «этот телефон уже видели
  // на нашем VPN» помним между открытиями мини-аппа (30 дней) - иначе после перезапуска верили данным серверов (отстают на минуты)
  try { var _ho = +localStorage.getItem('ins_here_ok') || 0; if (_ho && Date.now() - _ho < 30 * 86400000) hereSeenOn = true; } catch (e) {}
  function effVia() {
    var toks = vpnVia ? vpnVia.split(',') : [];
    if (!NATIVE_VPN && PLAT === 'ios') {
      if (here === false && hereSeenOn) toks = toks.filter(function (t) { return t !== 'incy' && t !== 'happ'; });
      if (here === true) toks = toks.filter(function (t) { return t !== 'happ'; });   // этот iPhone в AmneziaWG - Hysteria из подписки на нём быть не может (старая сессия)
      if (here === true && toks.indexOf('incy') < 0) toks.push('incy');
    }
    return toks.join(',');
  }
  function hereCheck() {
    if (NATIVE_VPN || document.hidden) return;
    fetch('/api/vpn/here?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d) return;
      if (hereFail >= 2) { hereFail = 0; try { remoteStatus(); updMainBtn(); } catch (e) {} } hereFail = 0;
      var v = !!d.ours; if (v) { hereSeenOn = true; try { localStorage.setItem('ins_here_ok', String(Date.now())); } catch (e) {} }
      if (v !== here) { var was = here; here = v; if (window.INS_LOG && was !== null) window.INS_LOG('home.here', { on: v }); try { remoteStatus(); } catch (e) {} }
    }).catch(function () {
      // 29.09 22:56 (владелец: «отключил VPN - всё зависло, а пишет Подключено»): сервер 2 раза подряд недоступен - связи нет
      if (++hereFail === 2 && !NATIVE_VPN && $('status-title')) {
        $('status-title').textContent = 'НЕТ СВЯЗИ';
        $('status-sub').textContent = PLAT === 'ios' ? 'Интернет не отвечает - включите VPN в Karing' : 'Интернет не отвечает - включите VPN';
        remoteOn = false; body.classList.remove('via-off'); try { updMainBtn(); } catch (e) {}   // кнопка - «ВКЛЮЧИТЬ»
      }
    });
  }
  // 30.09 14:40 (владелец «да»): раз в 15 с (было 4 с - радио телефона не засыпало) + сразу при возврате в приложение
  // 02.10 02:25 (владелец: «спрашивать раз в 5 секунд»): первую минуту после открытия/возврата и после нажатия кнопки INCY - раз в 5 с,
  // дальше раз в 15 с (батарея). hereFast() вызывается и из кнопок INCY
  // 02.10 03:10: своя переменная (раньше было общее имя fastUntil с опросом /api/me после ролика - строка 107, они мешали друг другу)
  var hereFastUntil = Date.now() + 60000, hereLast = 0;
  function hereFast() { hereFastUntil = Date.now() + 60000; }
  window.__insHereFast = hereFast;
  // 02.10 (владелец: «включил/выключил VPN в приложении - мини-апп не позже чем через 5 с показывает правду»): /api/me/live - онлайн по
  // серверам и состояние наших приложений по их событиям (vpn.connected / vpn.disconnect уходят на сервер сразу). Ритм - как у hereCheck
  var live = null;
  function liveApps() {
    if (!live || !live.apps) return null;
    var kind = PLAT === 'android' ? 'android' : 'desktop';
    var m = live.apps.filter(function (a) { return a.plat === kind && (a.fresh || !a.on); });
    if (!m.length) return null;
    return m.some(function (a) { return a.on; });
  }
  function liveCheck() {
    if (NATIVE_VPN || document.hidden || !sub) return;
    var hd = {}; if (tg && tg.initData) hd['X-Telegram-Init-Data'] = tg.initData;
    fetch('/api/me/live?t=' + Date.now(), { headers: hd, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d) return;
      var was = live ? JSON.stringify([vpnOnline, vpnVia, liveApps()]) : '';
      live = d; vpnOnline = d.vpn_online || ''; vpnVia = d.vpn_via || '';
      if (JSON.stringify([vpnOnline, vpnVia, liveApps()]) !== was) {
        if (window.INS_LOG && was) window.INS_LOG('home.live', { on: vpnOnline ? 1 : 0, via: vpnVia, app: liveApps() });
        try { remoteStatus(); updMainBtn(); } catch (e) {}
      }
    }).catch(function () {});
  }
  function pollNow() { hereCheck(); liveCheck(); }
  setTimeout(pollNow, 800);
  setInterval(function () { var n = Date.now(); if (n - hereLast >= (n < hereFastUntil ? 5000 : 15000) - 300) { hereLast = n; pollNow(); } }, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { hereFast(); setTimeout(pollNow, 300); } });
  // 30.09: размеры экрана и масштаб шрифта в журнал (раз за открытие) - видно, у кого вёрстка «раздута»
  setTimeout(function () {
    try {
      var t = document.createElement('span'); t.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;line-height:1'; t.textContent = 'M';
      document.body.appendChild(t); var fs = parseFloat(getComputedStyle(t).fontSize) || 100; t.remove();
      if (window.INS_LOG) window.INS_LOG('ui.metrics', { w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1, fs: Math.round(fs), plat: PLAT, nat: NATIVE_VPN ? 1 : 0 });
    } catch (e) {}
  }, 2500);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) hereCheck(); });
  // 29.09 (владелец): сверху «ПОДКЛЮЧЕНО», под ним - где именно работает VPN (INCY, наше приложение, Happ); внизу «ОТКЛЮЧИТЬ»
  var remoteOn = false, viaList = [];
  var VIA_NAME = { karing: 'Karing', incy: 'внешний VPN', happ: 'внешний VPN', app: 'приложение', other: 'VPN' };
  var VIA_IN = { karing: 'в Karing', incy: 'во внешнем приложении', happ: 'во внешнем приложении', app: 'в приложении', other: 'на Вашем устройстве' };
  // 29.09 (владелец): у человека может работать сразу несколько устройств - собираем всех.
  // Точно видно: наши приложения (пульс), AmneziaWG по устройству (incy / awg:<id>). Xray/hy2 - одно имя на подписку, устройство
  // угадываем по тому, кто недавно забирал подписку (INCY/Happ).
  function viaCollect() {
    var ev = effVia(), devs = (sub && sub.devices) || [], toks = ev ? ev.split(',') : [], E = [], seen = {}, now = Date.now() / 1000;
    var byLast = function (a, b) { return (b.last || 0) - (a.last || 0); };
    var last = function (re) { return devs.filter(function (d) { return re.test(d.app || ''); }).sort(byLast)[0]; };
    var add = function (w, d, proto) { var k = d && d.id ? d.id : w; if (seen[k]) return; seen[k] = 1; E.push({ w: w, d: d || null, p: proto || '' }); };
    devs.filter(function (d) { return d.online; }).forEach(function (d) { add('app', d); });
    toks.forEach(function (t) { if (t.indexOf('awg:') === 0) { var id = t.slice(4); add('app', devs.filter(function (x) { return x.id === id; })[0] || { id: id }, 'Млечный Путь'); } });
    if (toks.indexOf('incy') >= 0) add('incy', last(/incy/i), 'Млечный Путь');
    // 30.09 00:15: сервер ставит «happ» на любой Hysteria из JSON-подписки - это и INCY (Happ из App Store убрали). Имя - по
    // тому, кто из них последним забирал подписку (без проверочных скачиваний)
    if (toks.indexOf('happ') >= 0) {
      var j = devs.filter(function (d) { return /happ|incy|karing/i.test(d.app || '') && !/harness|test/i.test(d.app || ''); }).sort(byLast)[0];
      add(j && /karing/i.test(j.app) ? 'karing' : j && /incy/i.test(j.app) ? 'incy' : j ? 'happ' : 'other', j);
    }
    if (toks.indexOf('xray') >= 0 || toks.indexOf('hy2') >= 0) {
      // 30.09 00:08 (владелец: «пишет Happ, а в Happ меня нет»): Xray/Hysteria видны одним именем на всю подписку - какой
      // клиент, угадываем по недавнему скачиванию подписки. Раньше хватало 3 ч, и засчитывались проверочные скачивания
      // Codex (harness) - вышел «Happ». Теперь: только скачивание за 20 мин, без проверочных; этот iPhone уже в AmneziaWG
      // (here) - Xray не его, клиента iPhone не подставляем.
      var real = devs.filter(function (d) { return !/insellers|harness|test/i.test(d.app || '') && !seen[d.id]; });
      if (!NATIVE_VPN && PLAT === 'ios' && here === true) real = real.filter(function (d) { return !/^(ios|ipados)/i.test(d.os || ''); });
      var cand = real.sort(byLast)[0];
      if (cand && now - (cand.last || 0) < 20 * 60) add(/happ/i.test(cand.app) ? 'happ' : /incy/i.test(cand.app) ? 'incy' : /karing/i.test(cand.app) ? 'karing' : 'other', cand);
      else if (!E.length) add('other', null);
    }
    if (!E.length) add('other', null);
    return E;
  }
  function devName(d) { return d ? (d.model || d.os || '') : ''; }
  function viaInfo() {
    var E = viaCollect(); viaList = E;
    var kinds = []; E.forEach(function (e) { if (kinds.indexOf(e.w) < 0) kinds.push(e.w); });
    // 29.09 (владелец): только площадки (INCY, приложение, Happ), без моделей и числа устройств
    if (kinds.length > 1) kinds = kinds.filter(function (k) { return k !== 'other'; });
    var head = 'Работает ' + kinds.map(function (k) { return VIA_IN[k]; }).join(' и ');
    var sl = $('status-list'); if (sl) sl.hidden = true;
    var sig = kinds.join('+') + ':' + E.length;
    if (window.INS_LOG && viaInfo._w !== sig) { viaInfo._w = sig; window.INS_LOG('home.via', { t: sig, via: vpnVia }); }
    return head;
  }
  // мини-апп не может выключить VPN в чужом приложении (iOS/Android не дают) - открываем клиент на ЭТОМ устройстве
  // 29.09 (владелец): «Отключить» выключает только там, где человек нажал. Другие устройства (Mac и т.п.) не трогаем.
  function hereOS() {
    var p = (tg && tg.platform) || '', ua = navigator.userAgent;
    if (PLAT === 'ios') return /ios|iphone|ipad/i;
    if (PLAT === 'android') return /android/i;
    if (p === 'macos' || /Macintosh/.test(ua)) return /mac|darwin/i;
    if (/Windows/.test(ua)) return /win/i;
    if (/Linux/.test(ua)) return /linux/i;
    return null;
  }
  function iosDirect(url, fallback) {
    // 29.09 22:50 (владелец): Telegram на iPhone прямой переход в INCY не пропускает - сразу страница (без лишних 1,2 с)
    if (tg && tg.initData) { fallback(); return; }
    var left = false, t0 = Date.now();
    function gone() { if (!left) { left = true; if (window.INS_LOG) window.INS_LOG('ios.direct_ok', { u: url.slice(0, 20), ms: Date.now() - t0 }); } }
    document.addEventListener('visibilitychange', function h() { if (document.hidden) { gone(); document.removeEventListener('visibilitychange', h); } });
    window.addEventListener('blur', gone, { once: true });
    try { window.location.href = url; } catch (e) {}
    setTimeout(function () { if (!left) { if (window.INS_LOG) window.INS_LOG('ios.direct_fail', { u: url.slice(0, 20) }); fallback(); } }, 1200);
  }
  function openOff(act) {
    var u0 = 'https://vpn.insellers.su/open.html?act=' + (act || 'off');
    if (tg && tg.openLink) tg.openLink(u0); else window.open(u0, '_blank');
  }
  function remoteOff() {
    haptic('light');
    var E = viaList.length ? viaList : viaCollect();
    // iPhone: сразу INCY - выключатель там, команду по серверу не ждём
    // 29.09 22:45 (владелец: «сразу INCY, без браузера»): пробуем открыть INCY прямо из мини-аппа командой incy://disconnect
    // (по документации INCY она сама выключает VPN). Telegram не пустил - как раньше, через страницу в браузере.
    if (PLAT === 'ios') { if (window.INS_LOG) window.INS_LOG('home.off_open', { plat: PLAT }); iosDirect('karing://disconnect', function () { openOff('off'); }); return; }
    // Android/компьютер: наше приложение на этом же устройстве - команда только ему + сразу открываем его
    var re = hereOS();
    var mine = re ? ((sub && sub.devices) || []).filter(function (d) { return d.online && d.id && re.test((d.os || '') + ' ' + (d.platform || '')); }) : [];
    if (mine.length) {
      var hd = { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': (tg && tg.initData) || '' };
      mine.forEach(function (d) { fetch('/api/devices/cmd', { method: 'POST', headers: hd, body: JSON.stringify({ id: d.id, cmd: 'disconnect' }) }).catch(function () {}); });
      if (window.INS_LOG) window.INS_LOG('home.off_open', { plat: PLAT, cmd: mine.length });
      openOff(); return;
    }
    // на этом устройстве VPN не работает - работает на другом: только пояснение, чужое не выключаем
    var kinds = []; E.forEach(function (e) { if (kinds.indexOf(e.w) < 0) kinds.push(e.w); });
    var nm = { karing: 'Karing', incy: 'внешний VPN', happ: 'внешний VPN', app: 'приложении INSELLERS VPN' };
    var names = kinds.filter(function (k) { return nm[k]; }).map(function (k) { return nm[k]; });
    var text = 'На этом устройстве VPN не включён. Он работает ' + (names.length ? 'в ' + names.join(' и в ') + ' ' : '') +
      'на другом Вашем устройстве - выключите его там.';
    if (window.INS_LOG) window.INS_LOG('home.off_click', { n: E.length, plat: PLAT });
    window.insDialog({ title: 'ОТКЛЮЧИТЬ VPN', ok: 'Понятно', cancel: false, text: text });
  }
  function remoteStatus() {
    if (NATIVE_VPN || state !== 'disconnected' || !sub) { if (remoteOn) { remoteOn = false; body.classList.remove('via-off'); var sl1 = $('status-list'); if (sl1) sl1.hidden = true; updMainBtn(); } return; }
    var on = (sub.devices || []).filter(function (d) { return d.online; });
    var any = on.length > 0 || !!vpnOnline;
    if (!NATIVE_VPN && PLAT === 'ios') {
      if (here === true) any = true;
      // 02.10 02:40 (владелец: «выключил в INCY - кнопка осталась ОТКЛЮЧИТЬ В KARING»): умная кнопка - про ЭТОТ iPhone. Раньше «в сети» держали
      // другие его устройства (Xray с Android/Mac) и снимки серверов (отстают на 1-3 мин)
      else if (here === false && hereSeenOn && smartOn()) any = false;
      else if (here === false && hereSeenOn) any = on.length > 0 || !!effVia();   // этот телефон выключил VPN - остались другие?
    } else if (!NATIVE_VPN && smartOn()) {
      // 02.10: Android/ПК в Telegram - по событиям нашего приложения этого типа (/api/me/live, приходят сразу)
      var la = liveApps();
      if (la !== null) any = la;
    }
    var access = fullSpeedNow();
    body.classList.toggle('remote-on', any);
    body.classList.toggle('speed-limited', any && !access);
    body.classList.toggle('has-access', access && !any);
    var wasOn = remoteOn; remoteOn = any && (access || graceLeft() > 0);
    remotePing(any);
    if (any && !access) {
      // Connected external clients may be using the basic speed-limited mode.
      $('status-title').textContent = LIMITED_TITLE;
      $('status-sub').textContent = graceText();
    } else if (any) {
      $('status-title').textContent = 'ПОДКЛЮЧЕНО';
      $('status-sub').textContent = viaInfo();
    } else if (access) {
      $('status-title').textContent = 'ДОСТУП ЕСТЬ';
      var SM = { store: 'Скачайте Karing - кнопка ниже', on: 'VPN сейчас не включён - нажмите «Включить в Karing»', dl: 'Скачайте приложение - кнопка ниже',
                 open: 'Откройте приложение - кнопка ниже', access: 'Посмотрите ролик или оформите подписку' };   // 02.10: под умную кнопку
      $('status-sub').textContent = smartOn() ? (SM[smartState().act] || 'VPN сейчас не включён') : 'VPN сейчас не включён - нажмите «Включить»';
    } else {
      $('status-title').textContent = graceLeft() ? 'НЕ ПОДКЛЮЧЕНО' : 'НУЖЕН КЛЮЧ';
      $('status-sub').textContent = graceLeft() ? graceText() : 'Получите ключ для базового подключения';
    }
    body.classList.toggle('via-off', remoteOn);
    if (!(any && access)) { var sl0 = $('status-list'); if (sl0) sl0.hidden = true; }   // «ОТКЛЮЧИТЬ» внизу - без бегущей полоски (btnrun.js)
    syncFree();
    if (wasOn !== remoteOn) updMainBtn();
  }


  function fillSub() {
    // Account refreshes must not replace the native service's current progress.
    var blockedStatus = body.classList.contains('is-degraded') || (NATIVE_VPN && state === 'connecting');
    var savedTitle = $('status-title').textContent, savedSub = $('status-sub').textContent;
    syncFree();
    setTimeout(remoteStatus, 0);
    var MON = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
    if (sub && sub.is_active) {
      if (sub.expires_at) {
        if (state === 'connected') $('status-sub').textContent = '';   // «ПОДКЛЮЧЕНО» — без подписи: срок видно ниже
      }
    } else {
      if (sub) {
        if (graceLeft()) { $('status-sub').textContent = graceText(); if (state === 'connected') $('status-title').textContent = LIMITED_TITLE; }
        else $('status-sub').textContent = accessLeft() != null ? '' : 'Получите ключ для базового подключения';
      }
    }
    // 26.09 (Mac): ролик засчитан (минуты идут), а заголовок остался «НЕТ ДОСТУПА» с режима продления - возвращаем «ПОДКЛЮЧЕНО»
    if (state === 'connected' && !graceLeft() && ($('status-title').textContent === 'НЕТ ДОСТУПА' || $('status-title').textContent === LIMITED_TITLE)) {
      $('status-title').textContent = TEXT.connected[0]; $('status-sub').textContent = TEXT.connected[1] || '';
    }
    if (blockedStatus) { $('status-title').textContent = savedTitle; $('status-sub').textContent = savedSub; }
    renderNativeStatus();
    updMainBtn();
  }
  // одна кнопка внизу: «Подключить» → «Отключить» (в Telegram без ядра - «Установить приложение»)
  // 02.10 (владелец «да»): умная кнопка в мини-аппе в Telegram - одна большая кнопка говорит, куда ведёт; при необходимости мелкая ссылка.
  // Признаки - /api/me: smart_btn (флаг SMART_BTN), incy_seen (iPhone), app_used (Android/ПК). В наших приложениях - как было.
  function smartOn() { return !NATIVE_VPN; }
  function smartState() {
    var p = clientPlatform();
    return p === 'android' ? { t: 'СКАЧАТЬ ПРИЛОЖЕНИЕ', act: 'open' } : { t: 'ОТКРЫТЬ ПРИЛОЖЕНИЕ', act: p === 'ios' ? 'key' : 'open' };
  }
  function smartGo(act) {
    if (window.INS_LOG) window.INS_LOG('smart.btn', { act: act, plat: PLAT });
    var open = function (u) { if (tg && tg.openLink) tg.openLink(u); else window.open(u, '_blank'); };
    haptic('medium');
    if (act === 'check') { connect(); return; }
    if (act === 'base-key') { obtainBaseKey(); return; }
    if (act === 'access') { document.dispatchEvent(new CustomEvent('ins:access')); return; }
    if (act === 'store') { open(LINKS.ios); return; }
    if (act === 'key' || act === 'on') { iosConnect(); return; }
    if (act === 'off') { remoteOff(); return; }
    if (act === 'switched') { window.__insProtoSwitch = null; updMainBtn(); return; }
    if (act === 'switch') { open('https://vpn.insellers.su/open.html?act=status'); return; }
    if (act === 'dl') { if (PLAT === 'android') open(LINKS.android); else download(); return; }
    if (act === 'open') { openClient(); return; }
  }
  function smartLink(st) {
    var b = $('btn-download'); if (!b) return;
    var l = $('smart-link');
    if (!l) {
      l = document.createElement('button'); l.type = 'button'; l.id = 'smart-link'; l.className = 'smart-link';
      l.addEventListener('click', function () { var a = l.getAttribute('data-act'); if (a) smartGo(a); });
      b.parentNode.insertBefore(l, b.nextSibling);
    }
    l.hidden = !st || !st.link; if (st && st.link) { l.textContent = st.link; l.setAttribute('data-act', st.lact); }
  }
  var connectionFlash, connectionConfirmed = false;
  function updMainBtn() {
    var t = $('dl-text'); if (!t) return;
    if (smartOn()) { var st0 = smartState(); t.textContent = st0.t; smartLink(st0); }
    else smartLink(null);
    if (smartOn()) { /* надпись уже поставлена умной кнопкой */ } else
    if (state === 'disconnected') t.textContent = !sub ? 'ПРОВЕРИТЬ ДОСТУП' : !canConnectBaseOrFull() ? 'ПОЛУЧИТЬ КЛЮЧ' : (!NATIVE_VPN && remoteOn) ? 'ОТКЛЮЧИТЬ' : 'ВКЛЮЧИТЬ';
    else if (state === 'connected') t.textContent = NATIVE_VPN ? 'ОТКЛЮЧИТЬ' : 'УСТАНОВИТЬ ПРИЛОЖЕНИЕ';
    // Basic VPN still has a normal disconnect button. Upgrade lives in the mode notice.
    var b0 = $('btn-download'), noAcc = NATIVE_VPN && state === 'connected' && graceLeft() > 0;
    if (b0) { b0.classList.toggle('is-grace', noAcc); if (noAcc) { t.textContent = 'ОТКЛЮЧИТЬ'; b0.classList.remove('is-renew'); }
              else if (b0.classList.contains('is-renew') && !(shortLeft() != null && shortLeft() <= 300)) b0.classList.remove('is-renew'); }
    var home = $('btn-connect'), homeText = home && home.querySelector('.cta-txt');
    var protocolBusy = NATIVE_VPN && window.__insProtocolBusy && window.__insProtocolBusy();
    renderHomeSession();
    var pending = NATIVE_VPN && state !== 'disconnecting' && (protocolBusy || state === 'connecting' || (state === 'disconnected' && !!connect.choosing));
    if (pending || state !== 'connected' || body.classList.contains('is-degraded')) {
      clearTimeout(connectionFlash);
      connectionFlash = null;
      if (state !== 'connected' || !pending) connectionConfirmed = false;
    } else if (connectionConfirmed) {
      connectionConfirmed = false;
      connectionFlash = setTimeout(function () {
        connectionFlash = null;
        updMainBtn();
      }, 1200);
    }
    if (homeText) homeText.textContent = !NATIVE_VPN ? smartState().t :
      pending ? 'ПОДКЛЮЧЕНИЕ' : connectionFlash ? 'ПОДКЛЮЧЕНО' :
      state === 'disconnecting' ? (stopUnconfirmed ? 'ПОВТОРИТЬ ОТКЛЮЧЕНИЕ' : 'ОТКЛЮЧЕНИЕ…') : t.textContent;
    if (home) {
      home.classList.toggle('is-connecting',!!pending);
      home.classList.toggle('is-stopping',state === 'disconnecting');
      home.classList.toggle('just-connected',!!connectionFlash);
      if (state === 'disconnecting') home.setAttribute('aria-label',stopUnconfirmed ? 'Повторить отключение VPN' : 'Отключение VPN');
      else if (pending || connectionFlash) home.setAttribute('aria-label',pending ? 'Подключение. Нажмите для отмены' : 'Подключено. Отключить VPN');
      else home.removeAttribute('aria-label');
    }
    if (homeText && NATIVE_VPN && state === 'disconnected' && !pending) {
      var failure = $('home-protocol-progress');
      if (failure && failure.getAttribute('data-kind') === 'is-err') homeText.textContent = 'ПОВТОРИТЬ';
      else if (homeText.textContent === 'ВКЛЮЧИТЬ') homeText.textContent = 'ПОДКЛЮЧИТЬ';
      if (nativeNeedsLogin()) homeText.textContent = 'ВОЙТИ ЧЕРЕЗ TELEGRAM';
    }
    if (home) { home.disabled = NATIVE_VPN && state === 'disconnecting' && !stopUnconfirmed; home.setAttribute('aria-busy', pending || (NATIVE_VPN && state === 'disconnecting') ? 'true' : 'false'); }
    if ($('btn-cancel-connect')) $('btn-cancel-connect').hidden = !(NATIVE_VPN && (state === 'connecting' || protocolBusy));
    // Строка под сроком — по состоянию человека (25.09): подписка → пригласить друга (+3 дня к подписке),
    // за 3 дня до конца → продлить; бесплатные минуты → подписка без рекламы; нет доступа → всё в «Получить доступ».
    var fd = $('free-days');
    if (fd) {
      var paid = sub && sub.is_active && shortLeft() == null, short = shortLeft() != null;
      fd.hidden = true;   // 29.09 (владелец): всё это - в «Продлить» на карточке
      var secLeft = sub && sub.expires_ts ? sub.expires_ts - Math.floor(Date.now() / 1000) : 0;
      if (paid && sub.expires_ts && secLeft < 86400) { fd.textContent = '⏳ Доступ заканчивается сегодня - продлить или пригласить друга'; fd.setAttribute('data-act', 'renew'); }
      else if (paid && sub.expires_ts && sub.days_left <= 3) { fd.textContent = '⏳ Осталось ' + sub.days_left + ' ' + (sub.days_left === 1 ? 'день' : 'дня') + ' - продлить или пригласить друга'; fd.setAttribute('data-act', 'renew'); }
      else if (paid) { fd.textContent = '🎁 Пригласите друга - +3 дня к подписке Вам и ему'; fd.setAttribute('data-act', 'ref'); }
      else if (short) { fd.textContent = '⭐ Без рекламы на месяц - оформить подписку'; fd.setAttribute('data-act', 'buy'); }
    }
    document.body.classList.toggle('no-sub', !!(sub && !sub.is_active));
    tickFree();
  }

  document.addEventListener('ins:proto-switched', function () { updMainBtn(); });   // 02.10: «ОТКРЫТЬ KARING» сразу после выбора
  document.addEventListener('ins:protocol-progress', function (e) {
    if (e.detail === 'is-ok' && NATIVE_VPN && state === 'connected') trackHomeProtocol();
    updMainBtn();
  });
  // тап по сроку подписки - продление
  var sp = document.querySelector('.view-connected .speeds');
  if (sp) { sp.style.cursor = 'pointer'; sp.addEventListener('click', function () { if (nativeNeedsLogin() && window.__insOpenNativeLogin) { window.__insOpenNativeLogin(); return; } document.dispatchEvent(new CustomEvent('ins:tariffs')); }); }
  var lrn = $('loc-renew'); if (lrn) lrn.addEventListener('click', function () { haptic('light'); if (window.INS_LOG) window.INS_LOG('card.renew'); document.dispatchEvent(new CustomEvent('ins:access')); });
  var fdb = $('free-days'); if (fdb) fdb.addEventListener('click', function () {
    haptic('light');
    var act = fdb.getAttribute('data-act');
    if (act === 'buy') { document.dispatchEvent(new CustomEvent('ins:tariffs')); return; }
    if (act === 'renew') {
      window.insDialog({ title: 'ПРОДЛИТЬ ДОСТУП', ok: false, cancel: 'Позже', text: 'Подписка скоро закончится. Продлите её или пригласите друга - за каждого +3 дня Вам и ему.',
        buttons: [{ t: 'Продлить', v: 'buy' }, { t: 'Пригласить друга', v: 'ref' }] })
        .then(function (v) { if (v === 'buy') document.dispatchEvent(new CustomEvent('ins:tariffs')); else if (v === 'ref') document.dispatchEvent(new CustomEvent('ins:ref')); });
      return;
    }
    document.dispatchEvent(new CustomEvent('ins:ref'));
  });
  if ($('btn-download')) $('btn-download').addEventListener('click', function () {
    if (this.classList.contains('is-renew')) { haptic('medium'); document.dispatchEvent(new CustomEvent('ins:access')); return; }
    if (!NATIVE_VPN) { openClient(); return; }
    if (state === 'disconnected' && !NATIVE_VPN && remoteOn) { remoteOff(); return; }
    if (state === 'disconnected') { pressFx(); connect(); }
    else if (state === 'connected') { if (NATIVE_VPN) disconnect(); else download(); }
  });
  updMainBtn();
  // 29.09: меню бота переехало в мини-апп - старые кнопки бота открывают нужное окно (startapp=help / connect / home)
  try {
    var sp0 = window.insStart ? window.insStart() : (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param);   // 02.10: и ?start= из кнопок клавиатуры бота
    if (sp0 === 'help') setTimeout(function () { goPage('help'); }, 400);
    else if (sp0 === 'connect') setTimeout(function () { goPage('home'); if (!NATIVE_VPN) openClient(); }, 700);
    if (sp0 && window.INS_LOG) window.INS_LOG('app.start_param', sp0);
  } catch (e) {}
  if (NATIVE_VPN) {
    try {
      var vs0 = window.InsellersNative.getVpnState();
      if (vs0 === 'connected' || vs0 === 'degraded') setTimeout(function () {
        if (state !== 'disconnected') return;
        try {
          var live = window.InsellersNative.getVpnState();
          if (live === 'connected' || live === 'degraded') {
            setState('connected');
            if (live === 'degraded') setDegraded(true);
          }
        } catch (_) {}
      }, 50);
    } catch (e) {}
    // Native state may arrive before this page's listener or while a choice is
    // finishing. Reconcile rendering only; never start or stop a tunnel here.
    function reconcileNativeConnection() {
      if (document.hidden || state === 'disconnecting') return;
      if (state === 'connected') {
        if (connectionConfirmed) updMainBtn();
        var bridge = window.InsellersNative;
        try {
          if (bridge.getPlatform && /^(desktop|macos|mac|windows|linux|android)$/i.test(bridge.getPlatform()) &&
              /^(disconnected|error)$/.test(bridge.getVpnState()) &&
              !(window.__insProtocolBusy && window.__insProtocolBusy())) {
            clearTimers(); setState('disconnected'); return;
          }
        } catch (_) {}
        if (window.__insReconcilePathWarning && window.__insReconcilePathWarning()) {
          if (body.classList.contains('is-degraded')) setDegraded(false);
          renderNativeStatus();
        }
        return;
      }
      if (window.__insProtocolBusy && window.__insProtocolBusy()) return;
      try {
        if (sessionStorage.getItem('ins_user_off') === '1') return;
        var N = window.InsellersNative;
        if (N.getVpnState() !== 'connected') return;
        var live = JSON.parse(N.getDiag ? N.getDiag() : '{}');
        if (!live.path_now) return; // session memory alone does not prove a path
        if (window.__insProtocolEventCurrent && !window.__insProtocolEventCurrent({state:'connected'})) return;
        connectionConfirmed = state === 'connecting';
        clearTimers(); setState('connected');
      } catch (e) {}
    }
    setInterval(reconcileNativeConnection, 2000);
    document.addEventListener('visibilitychange', reconcileNativeConnection);
    window.addEventListener('focus', reconcileNativeConnection);
  }

  /* ---------------- щит: нажатие ---------------- */
  var shieldEl = $('shield'), shockEl = $('shock');
  function pressFx() {
    shieldEl.classList.remove('is-pressed'); void shieldEl.getBoundingClientRect(); shieldEl.classList.add('is-pressed');
    for (var w = 0; w < 3; w++) {
      (function (d) {
        setTimeout(function () {
          var r = document.createElement('span'); r.className = 'shock';
          shockEl.appendChild(r); setTimeout(function () { r.remove(); }, 1300);
        }, d);
      })(w * 140);
    }
    // вспышка искр от щита
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * 6.283, v = 0.06 + Math.random() * 0.12, R = sRect.width / 1.4 * 0.2;
      spark(sRect.width / 2 + Math.cos(a) * R, sRect.height / 2 + Math.sin(a) * R, Math.cos(a) * v, Math.sin(a) * v, 600 + Math.random() * 600, 0.5 + Math.random() * 1.3);
    }
  }
  $('btn-connect').addEventListener('click', function () {
    if (state === 'disconnecting' && stopUnconfirmed) { disconnect(); return; }
    if (!NATIVE_VPN) { openClient(); return; }
    if (state === 'connecting' || (state === 'disconnected' && connect.choosing)) { cancelConnect(); return; }
    if (NATIVE_VPN && window.__insProtocolBusy && window.__insProtocolBusy()) {
      cancelConnect(); return;
    }
    if (state === 'connected') { if (NATIVE_VPN) disconnect(); else download(); return; }
    if (state === 'disconnected') {
      if (nativeNeedsLogin()) { connect(); return; }
      if (smartOn()) { pressFx(); smartGo(smartState().act); return; }
      if (!NATIVE_VPN && remoteOn) { remoteOff(); return; }
      pressFx(); connect();
    }
  });


  /* ---------------- вкладки: листание страниц ---------------- */
  var ORDER = ['home', 'speed', 'help', 'settings'];
  function goPage(page) {
    var cur = body.getAttribute('data-page');
    if (!page || cur === page) return;
    haptic('light');
    var dir = ORDER.indexOf(page) > ORDER.indexOf(cur) ? 'slide-from-right' : 'slide-from-left';
    body.setAttribute('data-page', page);
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (x) { x.classList.toggle('is-active', x.getAttribute('data-go') === page); });
    var el = document.querySelector('.page-' + page);
    if (el) { el.classList.remove('slide-from-right', 'slide-from-left'); void el.offsetWidth; el.classList.add(dir);
      setTimeout(function () { el.classList.remove(dir); }, 640); }   // 29.09: переход медленнее (0,6 с)
    if (page === 'home') setTimeout(resize, 30);
    document.dispatchEvent(new CustomEvent('pagechange', { detail: page }));
  }
  Array.prototype.forEach.call(document.querySelectorAll('.tab[data-go]'), function (t) {
    t.addEventListener('click', function () {
      t.classList.remove('is-pop'); void t.offsetWidth; t.classList.add('is-pop');   // 29.09: иконка «оживает» при нажатии
      clearTimeout(t._pop); t._pop = setTimeout(function () { t.classList.remove('is-pop'); }, 900);
      goPage(t.getAttribute('data-go'));
    });
  });
  // свайп влево/вправо по экрану - соседняя вкладка
  (function () {
    var sx = 0, sy = 0, st = 0, on = false;
    document.addEventListener('touchstart', function (e) {
      if ((e.target.closest && e.target.closest('#upd-bar')) || body.getAttribute('data-page') === 'home' || document.querySelector('.sheet.is-open') || document.querySelector('.login-ov')) { on = false; return; }
      var t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); on = true;
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!on) return; on = false;
      var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || Date.now() - st > 700) return;
      var i = ORDER.indexOf(body.getAttribute('data-page')) + (dx < 0 ? 1 : -1);
      if (i >= 0 && i < ORDER.length) goPage(ORDER[i]);
    }, { passive: true });
  })();

  /* ---------------- пинг и скорость ---------------- */
  var statsTimer = null, speedRaf = null;
  var sp = { d: 0, u: 0, td: 0, tu: 0 };

  // барабан цифр (как в замере скорости)
  function drum(el, str) {
    if (!el) return;
    if (el._drumStr === str) return;
    var cells = el._cells;
    if (!cells || str.length !== el._drumStr.length) {
      el.innerHTML = ''; cells = [];
      for (var i = 0; i < str.length; i++) {
        if (/[0-9]/.test(str[i])) {
          var c = document.createElement('span'); c.className = 'dr-cell';
          var st = document.createElement('span'); st.className = 'dr-strip';
          for (var n = 0; n < 10; n++) { var g = document.createElement('span'); g.textContent = n; st.appendChild(g); }
          c.appendChild(st); el.appendChild(c); cells.push(st);
        } else { var t = document.createElement('span'); t.className = 'dr-ch'; t.textContent = str[i]; el.appendChild(t); cells.push(null); }
      }
      void el.offsetWidth; el._cells = cells;
    }
    for (var j = 0; j < str.length; j++) if (cells[j]) cells[j].style.transform = 'translateY(' + (-Number(str[j])) + 'em)';
    el._drumStr = str;
  }
  function setPing(v) {
    var el = $('ping'); if (!el) return;   // 29.09 (владелец): пинг на главной убран - он есть в «Скорости»
    if (v == null) { el.innerHTML = '- мс'; el._drumStr = ''; el._cells = null; return; }
    if (!el.querySelector('.ping-num')) { el.innerHTML = '<span class="ping-num"></span> мс'; }
    var num = el.querySelector('.ping-num');
    if (!num._drumStr) num._drumStr = '';
    drum(num, String(Math.round(v)));
  }

  // Пинг показываем, когда VPN работает: в наших приложениях - своё ядро, в мини-аппе - VPN на устройстве человека (Happ и т.п.)
  function pingActive() { return state === 'connected' || (!NATIVE_VPN && body.classList.contains('remote-on')); }
  var remotePingT = null;
  function remotePing(on) {
    if (on) {
      if (remotePingT) return;
      measurePing();
      remotePingT = setInterval(function () { if (pingActive()) measurePing(); else remotePing(false); }, 30000);
    } else if (remotePingT) { clearInterval(remotePingT); remotePingT = null; setPing(null); }
  }
  // 27.09 (владелец): пинг не чаще раза в 30 с (3 запроса /health), даже если его зовут два таймера
  var lastPingAt = 0;
  function measurePing() {
    if (!$('ping')) return;   // 02.10 ночь (аудит B): пинга на главной нет с 29.09 - 3 запроса /health раз в 30 с уходили впустую
    if (Date.now() - lastPingAt < 29000) return;
    lastPingAt = Date.now();
    var best = Infinity, n = 0;
    (function one() {
      var t0 = performance.now();
      fetch('/health?t=' + Date.now(), { cache: 'no-store' })
        .then(function () { best = Math.min(best, performance.now() - t0); })
        .catch(function () {})
        .then(function () {
          if (++n < 3) return one();
          if (best < Infinity && pingActive()) setPing(best);
        });
    })();
  }

  var connTimer = null, connStart = 0;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function trackHomeProtocol() {
    var now = Date.now(), protocol = '';
    try {
      var native = window.InsellersNative;
      var path = JSON.parse(native.getDiag ? native.getDiag() : '{}').path_now;
      if (typeof path === 'string') protocol = path.split('@')[0];
    } catch (e) {}
    protocol = ({amneziawg:'awg', hysteria2:'hy2', hy2hop:'hy2', websocket:'ws'})[protocol] || protocol;
    if (homeSessionStart && (!protocol || protocol === homeSessionProtocol)) return;
    if (!homeSessionStart) {
      homeSessionStart = connStart > 0 && connStart <= now ? connStart : now;
      try {
        var saved = JSON.parse(sessionStorage.getItem('ins_home_protocol_session'));
        if (protocol && saved && saved.connection === connStart && saved.protocol === protocol &&
            saved.start >= homeSessionStart && saved.start <= now) homeSessionStart = saved.start;
      } catch (e) {}
    }
    homeSessionProtocol = protocol;
    try {
      sessionStorage.setItem('ins_home_protocol_session', JSON.stringify({ connection: connStart, protocol: protocol, start: homeSessionStart, end: homeSessionEnd }));
    } catch (e) {}
  }
  function renderHomeSession() {
    var timer = $('status-session-time');
    if (!NATIVE_VPN || !timer) return;
    var busy = window.__insProtocolBusy && window.__insProtocolBusy();
    var connecting = state === 'connecting' || nativeReconnecting || (busy && state !== 'disconnecting');
    var connected = !connecting && vpnClockRunning();
    var frozen = !connecting && !connected && state === 'disconnected' && homeSessionStart > 0 && homeSessionEnd >= homeSessionStart;
    var wasConnecting = timer.parentNode.classList.contains('is-connecting');
    timer.parentNode.classList.toggle('is-connecting', !!connecting);
    timer.hidden = !((connected || frozen) && homeSessionStart);
    if (connecting || connected || (wasConnecting && state === 'disconnected' && !body.classList.contains('is-degraded'))) {
      var title = $('status-title'), label = TEXT[connecting ? 'connecting' : state][0];
      if (window.T) label = window.T(label);
      if (title.textContent !== label) { cancelSwap(title); title.textContent = label; }
    }
    if (timer.hidden) return;
    var shownAt = homeSessionEnd > 0 ? homeSessionEnd : Date.now();
    var elapsed = Math.max(0, Math.floor((shownAt - homeSessionStart) / 1000));
    var time = pad(Math.floor(elapsed / 3600)) + ':' + pad(Math.floor(elapsed % 3600 / 60)) + ':' + pad(elapsed % 60);
    if (timer.textContent !== time) timer.textContent = time;
  }
  function tickConn() {
    renderHomeSession();
  }
  function startConnTimer() {
    var previousStart = connStart, nextStart = 0;
    try { if (window.InsellersNative && window.InsellersNative.getConnectedAt) nextStart = +window.InsellersNative.getConnectedAt() || 0; } catch (e) {}
    if (nextStart <= 0) { try { nextStart = +localStorage.getItem('ins_conn_at') || 0; } catch (e) {} }
    if (!nextStart || Date.now() - nextStart > 7 * 86400000) nextStart = Date.now();
    // A stopped session or a new native connection starts a fresh timer. A path
    // failover keeps the same native connectedAt and therefore keeps its start.
    if (homeSessionEnd > 0 || (previousStart > 0 && nextStart !== previousStart)) homeSessionStart = 0;
    connStart = nextStart;
    try { localStorage.setItem('ins_conn_at', String(connStart)); } catch (e) {}
    if (!homeSessionStart) homeSessionStart = connStart;
    homeSessionEnd = 0;
    if (NATIVE_VPN) trackHomeProtocol();
    clearInterval(connTimer); tickConn(); connTimer = setInterval(tickConn, 1000);
    clearInterval(hbTimer); setTimeout(heartbeat, 2000); hbTimer = setInterval(heartbeat, 20000);
  }
  // наше приложение раз в минуту сообщает: устройство в сети, сколько идёт сессия, сколько трафика
  var hbTimer = null;
  function heartbeat() {
    var N = window.InsellersNative; if (!N || !N.getHwid || state !== 'connected') return;
    var h = { 'Content-Type': 'application/json' };
    try { var t = N.getToken(); if (t) h['X-App-Token'] = t; } catch (e) {}
    var body = { hwid: '', connected_at: connStart, bytes: 0, platform: '', model: '', page: 1 };   // 02.10: page - страница умеет «reconnect»
    try { body.hwid = N.getHwid(); body.bytes = +N.getSessionBytes() || 0; body.platform = N.getPlatform ? N.getPlatform() : ''; body.model = N.getModel ? N.getModel() : ''; } catch (e) {}
    if (!body.hwid) return;
    // 29.09: ответ пульса может нести команду из мини-аппа на другом устройстве («Отключить») - выполняем как по кнопке
    fetch('/api/app/heartbeat', { method: 'POST', headers: h, body: JSON.stringify(body) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.cmd) return;
        if (window.INS_LOG) window.INS_LOG('devices.cmd_exec', { cmd: d.cmd, state: state });
        if (d.cmd === 'disconnect' && state === 'connected') disconnect();
        // 02.10 (владелец): протокол сменили на другом устройстве - переподключаемся на новый (как экран «Протокол» здесь)
        if (d.cmd === 'reconnect' && state === 'connected') { try { N.disconnect(); setTimeout(function () { try { N.connect(); } catch (e) {} }, 1200); } catch (e) {} }
      }).catch(function () {});
  }
  function freezeHomeSession(at) {
    if (!homeSessionStart) return;
    if (!homeSessionEnd) homeSessionEnd = Math.max(homeSessionStart, +at || Date.now());
  }
  function stopConnTimer() {
    freezeHomeSession();
    clearInterval(hbTimer); hbTimer = null; clearInterval(connTimer); connTimer = null; renderHomeSession();
    // Keep the frozen in-memory reading, but force the next confirmed native
    // connection to establish a new session instead of resuming the old one.
    try { localStorage.removeItem('ins_conn_at'); sessionStorage.removeItem('ins_home_protocol_session'); } catch (e) {}
  }

  var pingTimer = null;   // 02.10 (аудит B): один таймер, а не новый при каждом подключении
  function startStats() {
    syncTrafficTimer();
    setPing(null);
    lastPingAt = 0;                     // только что подключились - пинг сразу
    measurePing();
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = setInterval(function () { if (state === 'connected') measurePing(); else { clearInterval(pingTimer); pingTimer = null; } }, 30000);
  }
  var trafficTimer;
  function clearTrafficRate() {
    var label = $('home-traffic-rate');
    if (label) { label.textContent = ''; label.hidden = true; }
  }
  function trafficVolume(bytes) {
    var unit = 0, units = ['B', 'KB', 'MB', 'GB'];
    while (bytes >= 1000 && unit < units.length - 1) { bytes /= 1000; unit++; }
    return (unit ? parseFloat(bytes.toFixed(2)) : bytes) + ' ' + units[unit];
  }
  function sampleTrafficRate() {
    var n = window.InsellersNative, label = $('home-traffic-rate');
    if (!label || state !== 'connected' || document.hidden || !n || !n.getTunnelSessionTraffic) return clearTrafficRate();
    try {
      var data = JSON.parse(n.getTunnelSessionTraffic());
      if (!Array.isArray(data) || data.length !== 3 || !data.every(Number.isSafeInteger) ||
          data[0] <= 0 || data[1] < 0 || data[2] < 0) return clearTrafficRate();
      label.textContent = 'Получено ' + trafficVolume(data[1]) + ' · Отправлено ' + trafficVolume(data[2]);
      label.hidden = false;
    } catch (e) { clearTrafficRate(); }
  }
  function syncTrafficTimer() {
    clearInterval(trafficTimer);
    clearTrafficRate();
    if (!document.hidden && state === 'connected' && window.InsellersNative && window.InsellersNative.getTunnelSessionTraffic) {
      sampleTrafficRate();
      trafficTimer = setInterval(sampleTrafficRate, 2000);
    }
  }
  document.addEventListener('visibilitychange', syncTrafficTimer);
  function stopStats() {
    clearInterval(pingTimer);
    clearInterval(trafficTimer);
    clearTrafficRate();
  }

  /* ---------------- производительность ---------------- */
  var LITE = false, NOANIM = false, AUTO_LITE = false;
  try {
    // 26.09 (владелец): облегчённый вид - ТОЛЬКО на слабых телефонах (память <= 2 ГБ или <= 2 ядер) и на текущий сеанс;
    // «медленные кадры» больше не включают его (включался на обычных Android и Маке и держался 3 дня)
    var mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    AUTO_LITE = mem <= 2 || cores <= 2;
    localStorage.removeItem('ins_lite_at'); localStorage.removeItem('ins_lite');   // сброс прежней «памяти» на 3 дня
  } catch (e) {}
  // 29.09 (владелец): «Анимация» в настройках - полная / облегчённая / минимум (ins_anim); не выбрано - как раньше, по телефону
  var ANIM_PREF = ''; try { ANIM_PREF = localStorage.getItem('ins_anim') || ''; } catch (e) {}
  if (['full', 'lite', 'none'].indexOf(ANIM_PREF) < 0) ANIM_PREF = '';
  function animPref() { return ANIM_PREF; }
  // Only three fixed levels. Preserve explicit selections; settle the old
  // unset preference once instead of changing effects during the session.
  var ANIM_RESTORE_HOLD = !ANIM_PREF;
  if (!ANIM_PREF) {
    ANIM_PREF = AUTO_LITE ? 'lite' : 'full';
    try { localStorage.setItem('ins_anim', ANIM_PREF); } catch (e) {}
  }
  function applyAnim(pref) {
    var level = ANIM_RESTORE_HOLD && window.__insSettingsHold ? 'none' : (pref || animPref());
    LITE = level === 'lite' || level === 'none'; NOANIM = level === 'none';
    document.body.classList.toggle('lite', LITE);
    document.body.classList.toggle('noanim', NOANIM);
  }
  applyAnim(animPref());
  window.__insAnim = {
    get: function () { return animPref(); },
    getPref: function () { return animPref(); },
    set: function (pref) {
      if (['full', 'lite', 'none'].indexOf(pref) < 0) return;
      ANIM_PREF = pref; ANIM_RESTORE_HOLD = false;
      try { localStorage.setItem('ins_anim', pref); } catch (e) {}
      applyAnim(pref); try { resize(); } catch (e) {}
      document.dispatchEvent(new CustomEvent('ins:animation-changed', { detail: { animation: pref } }));
    },
    isAuto: function () { return false; },
    auto: function () { return ''; },
    reapply: function () { applyAnim(animPref()); try { resize(); } catch (e) {} }
  };
  // 02.10 (3.1/6.2): скрытая страница (фон, Telegram deactivated) - все анимации на паузе (CSS body.is-hidden)
  function hid(v) { document.body.classList.toggle('is-hidden', !!v); }
  document.addEventListener('visibilitychange', function () { hid(document.hidden); });
  try { if (tg && tg.onEvent) { tg.onEvent('deactivated', function () { hid(true); }); tg.onEvent('activated', function () { hid(document.hidden); }); } } catch (e) {}
  var slowLogged = false;
  function activeHome() { return !document.hidden && body.getAttribute('data-page') === 'home'; }

  // заранее нарисованное «свечение»: drawImage вместо градиента на каждый кадр
  var GLOW = document.createElement('canvas'); GLOW.width = GLOW.height = 32;
  (function () { var g = GLOW.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,225,140,1)'); gr.addColorStop(.35, 'rgba(255,200,90,.55)'); gr.addColorStop(1, 'rgba(255,170,50,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); })();

  /* ---------------- карта мира ---------------- */
  var map = $('map'), mctx = map.getContext('2d');
  var dots = window.WORLD_DOTS || [];
  var mapLevel = 0, mapTarget = 0, mapDrawn = -1;
  var mapNodes = []; // яркие «узлы» на карте в режиме connected
  for (var k = 0; k < 26; k++) mapNodes.push({ i: Math.floor(Math.random() * (dots.length / 2)), ph: Math.random() * 6.28 });

  var mapBase = document.createElement('canvas'), mapBaseL = -1;
  function sizeCanvas(c) {
    var dpr = Math.min(window.devicePixelRatio || 1, LITE ? 1 : 2);
    var r = c.getBoundingClientRect();
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    return r;
  }
  var mapRect;
  function mapGeom() {
    var W = mapRect.width, H = mapRect.height, scale = W / 150, sy = scale * 1.45;
    return { W: W, H: H, scale: scale, sy: sy, ox: (W - 184 * scale) / 2 - scale * 6, oy: (H - 51 * sy) / 2 };
  }
  function drawBase(L) {
    var g = mapGeom(), dpr = map.width / Math.max(1, g.W);
    mapBase.width = map.width; mapBase.height = map.height;
    var b = mapBase.getContext('2d'); b.setTransform(dpr, 0, 0, dpr, 0, 0); b.clearRect(0, 0, g.W, g.H);
    var cx = g.W / 2, cy = g.H * 0.5, r = Math.max(0.7, g.scale * 0.28);
    for (var i = 0; i < dots.length; i += 2) {
      var x = g.ox + dots[i] * g.scale, y = g.oy + dots[i + 1] * g.sy;
      var dx = (x - cx) / g.W, dy = (y - cy) / g.H;
      var fall = Math.max(0, 1 - Math.sqrt(dx * dx * 2.2 + dy * dy * 3.2));
      var a = 0.10 + fall * 0.16 + L * (0.10 + fall * 0.6);
      b.fillStyle = 'rgba(' + Math.round(120 + L * 135) + ',' + Math.round(120 + L * 72) + ',' + Math.round(120 - L * 60) + ',' + a.toFixed(3) + ')';
      b.fillRect(x - r, y - r, r * 2, r * 2);   // квадратики вместо дуг - в разы быстрее, на глаз не отличить
    }
    mapBaseL = L;
  }
  function drawMap(t) {
    if (!map.width || !map.height) return;   // карта скрыта/нулевого размера
    var g = mapGeom(), L = Math.round(mapLevel * 20) / 20;   // 20 ступеней яркости
    if (L !== mapBaseL) drawBase(L);
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, map.width, map.height); if (mapBase.width && mapBase.height) mctx.drawImage(mapBase, 0, 0);
    var dpr = map.width / Math.max(1, g.W); mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (L > 0.05 && !LITE) {
      for (var k2 = 0; k2 < mapNodes.length; k2++) {
        var n = mapNodes[k2], x = g.ox + dots[n.i * 2] * g.scale, y = g.oy + dots[n.i * 2 + 1] * g.sy;
        mctx.globalAlpha = L * (0.5 + 0.5 * Math.sin(t / 700 + n.ph));
        mctx.drawImage(GLOW, x - 6, y - 6, 12, 12);
      }
      mctx.globalAlpha = 1;
    }
  }

  /* ---------------- искры вокруг кольца ---------------- */
  var sc = $('sparks'), sctx = sc.getContext('2d'), sRect;
  var comet = document.querySelector('.comet');
  var ang = 0, parts = [], nodes = [], lvl = { conn: 0, full: 0, off: 0 };
  for (var j = 0; j < 30; j++) {
    var a0 = Math.random() * 6.283, r0 = Math.sqrt(Math.random()) * 0.33;
    nodes.push({ x: Math.cos(a0) * r0, y: Math.sin(a0) * r0, vx: (Math.random() - .5) * 0.00004, vy: (Math.random() - .5) * 0.00004, ph: Math.random() * 6.28 });
  }
  var orbiters = [];
  for (var q = 0; q < 12; q++) orbiters.push({ a: Math.random() * 6.283, r: 0.36 + Math.random() * 0.12, s: (0.15 + Math.random() * 0.35) * (Math.random() < .5 ? 1 : -1), size: 0.7 + Math.random() * 1.1 });

  function spark(x, y, vx, vy, life, size) { parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, size: size }); }

  var last = performance.now(), slow = 0, fcount = 0, fsum = 0, mapT = 0, cometUntil = 0;
  // 30.09 01:55 (владелец: «логотип и свечение в мини-аппе - как в приложениях»): в мини-аппе VPN работает в INCY/Happ/
  // приложении (state тут 'disconnected', а на экране «ПОДКЛЮЧЕНО», body.via-off) - щит, кольцо, карта и искры - как у подключённого
  // 30.09 14:40 (владелец «да»): СПОКОЙНЫЙ РЕЖИМ - 15 с без касаний на главной (VPN включён или выключен, не в процессе
  // подключения) - кольцо, искры, свечения и блики замирают как есть (body.calm); любое касание/клавиша/прокрутка - оживает сразу
  // 30.09 15:05 (владелец: «верни анимацию логотипа на главной, таймер стал медлительный»): спокойный режим ВЫКЛЮЧЕН; включить - true
  var CALM_ON = false;
  var calmAt = Date.now();
  function unCalm() { calmAt = Date.now(); if (body.classList.contains('calm')) body.classList.remove('calm'); }
  ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'].forEach(function (ev) { document.addEventListener(ev, unCalm, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', unCalm);
  new MutationObserver(unCalm).observe(body, { attributes: true, attributeFilter: ['data-state', 'data-page'] });
  setInterval(function () {
    var st = body.getAttribute('data-state');
    if (CALM_ON && !body.classList.contains('calm') && activeHome() && (st === 'connected' || st === 'disconnected') && Date.now() - calmAt > 15000) body.classList.add('calm');
  }, 1000);
  function VIS() { return state === 'connected' || (!NATIVE_VPN && body.classList.contains('via-off')); }
  function frame(t) {
    // 30.09 13:40 (владелец: «батарея греется»): между кадрами не крутим requestAnimationFrame вхолостую (на 120 Гц это
    // 120 пробуждений в секунду ради 30 кадров) - спим таймером до следующего кадра; вне главной - проверка 4 раза/с
    if (!activeHome()) { last = t; nextFrame(frame, 250); return; }
    if ($('orb').hidden) { last = t; nextFrame(frame, 1000); return; } // hidden legacy artwork does not consume animation frames
    // 30.09 03:50 (владелец: «расход меньше в разы»): искры, кольцо и карта - 30 кадров/с и в полном виде (было 60-120 на
    // экранах 120 Гц): глазом не отличить - медленные частицы, а работы вдвое-вчетверо меньше; облегчённый - 20, «Минимум» - 10
    if (body.classList.contains('calm')) { last = t; nextFrame(frame, 250); return; }   // спокойный режим - картинка стоит
    // 30.09 15:35 (владелец «да»: нагрев): в спокойном состоянии (подключено / не подключено) искры и созвездие - 20 кадров/с;
    // при подключении/отключении (крутится комета) - 30, чтобы вращение было плавным
    var FB = NOANIM ? 100 : (LITE || (state !== 'connecting' && state !== 'disconnecting')) ? 48 : 31;
    if (t - last < FB) { nextFrame(frame, FB - (t - last) - 4); return; }
    var raw = t - last;
    var dt = Math.min(50, raw); last = t;
    // 26.09: по медленным кадрам облегчённый вид больше не включаем - только пишем в журнал (раз за сеанс), для разбора
    // 29.09: в журнал - подробности (средний кадр, доля медленных, экран, ядра) вместо одного слова «frames»
    if (!LITE && !slowLogged && raw < 200) { fcount++; fsum += raw; if (raw > 50) slow++; if (fcount >= 120) { if (slow > 72) { slowLogged = true; if (window.INS_LOG) window.INS_LOG('perf.slow', {
      avg: Math.round(fsum / fcount), slow: Math.round(slow * 100 / fcount), dpr: window.devicePixelRatio || 1, w: window.innerWidth, h: window.innerHeight,
      cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0, state: state }); } fcount = 0; slow = 0; fsum = 0; } }
    var ease = function (v, target, k) { return v + (target - v) * Math.min(1, dt * k); };
    lvl.conn = ease(lvl.conn, state === 'connecting' ? 1 : 0, 0.004);
    lvl.full = ease(lvl.full, VIS() ? 1 : 0, 0.003);
    lvl.off  = ease(lvl.off,  state === 'disconnecting' ? 1 : 0, 0.004);
    mapTarget = VIS() ? 1 : state === 'connecting' ? 0.25 : 0;
    mapLevel = ease(mapLevel, mapTarget, 0.0025);

    // комета: вращение синхронно с искрами
    var speed = state === 'connecting' ? 0.0042 : state === 'disconnecting' ? -0.0022 : 0.003;
    ang += speed * dt;
    // 30.09 13:40: комета видна только при подключении/отключении (+0,8 с на затухание) - в остальное время её поворот
    // заставлял браузер пересчитывать всё кольцо SVG 30 раз/с впустую
    if (state === 'connecting' || state === 'disconnecting') cometUntil = t + 800;
    if (t < cometUntil) comet.style.transform = 'rotate(' + (ang * 57.2958) + 'deg)';

    var W = sRect.width, H = sRect.height, S = W / 1.4, cx = W / 2, cy = H / 2;
    sctx.clearRect(0, 0, W, H);
    sctx.globalCompositeOperation = 'lighter';

    // искры с головы кометы
    if (state === 'connecting' || state === 'disconnecting') {
      var hr = S * (130 / 300);
      var hx = cx + Math.cos(ang) * hr, hy = cy + Math.sin(ang) * hr;
      var n = LITE ? 1 : (state === 'connecting' ? 2 : 1);
      for (var e = 0; e < n; e++) {
        var out = state === 'disconnecting' ? 0.06 : 0.02;
        spark(hx, hy, (Math.random() - .5) * 0.05 + Math.cos(ang) * out, (Math.random() - .5) * 0.05 + Math.sin(ang) * out, 500 + Math.random() * 700, 0.4 + Math.random() * 1.0);
      }
    }
    // рассеивание при отключении
    if (lvl.off > 0.2 && Math.random() < 0.5) {
      var aa = -0.9 + Math.random() * 1.8, rr0 = S * 0.42;
      spark(cx + Math.cos(aa) * rr0, cy + Math.sin(aa) * rr0, Math.cos(aa) * 0.04, Math.sin(aa) * 0.04, 900, 0.5 + Math.random() * 1.4);
    }
    // idle: редкие искры, дрейфующие вверх от кольца
    if (state === 'disconnected' && !VIS() && Math.random() < 0.12) {
      var ai = Math.random() * 6.283, ri = S * (0.40 + Math.random() * 0.06);
      spark(cx + Math.cos(ai) * ri, cy + Math.sin(ai) * ri, (Math.random() - .5) * 0.008, -0.01 - Math.random() * 0.012, 1400 + Math.random() * 1000, 0.5 + Math.random() * 1.1);
    }
    // мерцающие искры в состоянии connected
    if (lvl.full > 0.3 && Math.random() < 0.45) {
      var ab = Math.random() * 6.283, rb = S * (0.36 + Math.random() * 0.22);
      spark(cx + Math.cos(ab) * rb, cy + Math.sin(ab) * rb, (Math.random() - .5) * 0.01, (Math.random() - .5) * 0.01, 900 + Math.random() * 900, 0.4 + Math.random() * 1.1);
    }

    for (var p = parts.length - 1; p >= 0; p--) {
      var P = parts[p];
      P.life -= dt;
      if (P.life <= 0) { parts.splice(p, 1); continue; }
      P.x += P.vx * dt; P.y += P.vy * dt;
      var al = P.life / P.max, al2 = al * al;
      sctx.fillStyle = 'rgba(255,' + Math.round(190 + 50 * al) + ',' + Math.round(90 + 90 * al2) + ',' + (al * 0.95).toFixed(3) + ')';
      sctx.beginPath(); sctx.arc(P.x, P.y, P.size * (0.5 + al * 0.5), 0, 6.283); sctx.fill();
    }

    // орбитальные точки
    var orbA = Math.max(lvl.conn, lvl.full) * 0.9 + lvl.off * 0.4 + (state === 'disconnected' && !VIS() ? 0.22 : 0);
    if (orbA > 0.02) {
      orbiters.forEach(function (o) {
        o.a += o.s * dt * 0.0006;
        var x = cx + Math.cos(o.a) * o.r * S, y = cy + Math.sin(o.a) * o.r * S;
        var rad = o.size * (state === 'disconnected' && !VIS() ? 2 : 3.5);
        sctx.globalAlpha = orbA; sctx.drawImage(GLOW, x - rad, y - rad, rad * 2, rad * 2); sctx.globalAlpha = 1;
      });
    }

    // созвездие внутри кольца (connected)
    if (lvl.full > 0.02) {
      var A = lvl.full;
      sctx.lineWidth = 0.6;
      for (var u = 0; u < nodes.length; u++) {
        var N = nodes[u];
        N.x += N.vx * dt; N.y += N.vy * dt;
        if (N.x * N.x + N.y * N.y > 0.11) { N.vx *= -1; N.vy *= -1; }
      }
      for (u = 0; u < nodes.length; u++) {
        for (var v = u + 1; v < nodes.length; v++) {
          var ddx = nodes[u].x - nodes[v].x, ddy = nodes[u].y - nodes[v].y, d2 = ddx * ddx + ddy * ddy;
          if (d2 < 0.012) {
            sctx.strokeStyle = 'rgba(255,205,110,' + (A * 0.35 * (1 - d2 / 0.012)).toFixed(3) + ')';
            sctx.beginPath(); sctx.moveTo(cx + nodes[u].x * S, cy + nodes[u].y * S); sctx.lineTo(cx + nodes[v].x * S, cy + nodes[v].y * S); sctx.stroke();
          }
        }
        var tw = 0.55 + 0.45 * Math.sin(t / 600 + nodes[u].ph);
        sctx.fillStyle = 'rgba(255,230,160,' + (A * tw).toFixed(3) + ')';
        sctx.beginPath(); sctx.arc(cx + nodes[u].x * S, cy + nodes[u].y * S, 1.3, 0, 6.283); sctx.fill();
      }
    }
    sctx.globalCompositeOperation = 'source-over';

    // мерцание точек карты медленное (период ~4 с) - перерисовка ~15 раз/с вместо каждого кадра
    if (Math.abs(mapLevel - mapDrawn) > 0.004 || (mapLevel > 0.05 && !LITE && t - mapT > 64)) { drawMap(t); mapDrawn = mapLevel; mapT = t; }
    nextFrame(frame, FB - 12);
  }
  function nextFrame(fn, ms) { if (ms > 2) setTimeout(function () { requestAnimationFrame(fn); }, ms); else requestAnimationFrame(fn); }

  function resize() { mapRect = sizeCanvas(map); sRect = sizeCanvas(sc); mapDrawn = -1; mapBaseL = -1; }
  window.addEventListener('resize', resize);
  if (tg) tg.onEvent('viewportChanged', resize);

  /* ---------------- блески на логотипе ---------------- */
  var wm = $('wordmark');
  function glint() {
    if (!wm || document.hidden || window.__INS_BG || body.classList.contains('calm') || body.classList.contains('lite') || body.classList.contains('noanim') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var r = wm.getBoundingClientRect();
    var g = document.createElement('span');
    g.className = 'glint';
    g.innerHTML = '<i></i>';
    var sz = 0.9 + Math.random() * 0.9;
    g.style.left = (6 + Math.random() * (r.width - 12)) + 'px';
    g.style.top = (Math.random() < 0.5 ? 3 + Math.random() * 6 : r.height - 9 + Math.random() * 6) + 'px';
    g.style.width = g.style.height = (16 * sz) + 'px';
    wm.appendChild(g);
    setTimeout(function () { g.remove(); }, 1200);
  }
  setInterval(function () { glint(); if (Math.random() < 0.35) setTimeout(glint, 180); }, 900);

  resize();
  drawMap(0);
  loadMe();
  // мини-апп: статус «VPN включён / выключен» обновляем раз в 30 с и при возврате на экран
  // срок доступа один на все устройства и берётся с сервера: перечитываем его и в наших приложениях
  // (ролик посмотрели на iPhone — на Маке/Android срок обновится сам)
  // 26.09: в режиме продления (доступ кончился, наши приложения) - раз в 10 с вместо 60: ролик/оплата с другого устройства
  // видны почти сразу; как только доступ есть - снова обычный интервал
  // 26.09 ночь (владелец: ролик где угодно -> все устройства за секунды): в режиме продления - раз в 3 с и в свёрнутом окне
  function inGraceNow() { return !!(sub && !sub.is_active && sub.grace_until && !(typeof accessLeft === 'function' && accessLeft() != null)); }
  // 27.09 (владелец): в режиме продления раз в 5 с (было 3 с)
  function regularEvery() { return NATIVE_VPN ? (inGraceNow() ? 5000 : 60000) : 30000; }
  function regular() {
    if ((!document.hidden || (NATIVE_VPN && inGraceNow())) && (NATIVE_VPN || state === 'disconnected')) loadMe();
    setTimeout(regular, regularEvery());
  }
  setTimeout(regular, 10000);            // первый /api/me уже ушёл выше; дальше интервал по состоянию
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    loadMe();
    if (Date.now() < fastUntil) startFast(0);        // вернулись из Telegram после ролика - добираем быстро
  });
  document.addEventListener('ins:me-reload', function () { loadMe(); setTimeout(loadMe, 4000); });   // админка поменяла доступ
  // 30.09 03:50: окно свернули/закрыли - CSS-анимации на паузу (в некоторых движках они крутились и в фоне)
  function hid() { document.documentElement.classList.toggle('ins-hidden', !!document.hidden); }
  document.addEventListener('visibilitychange', hid); hid();
  requestAnimationFrame(frame);
})();

