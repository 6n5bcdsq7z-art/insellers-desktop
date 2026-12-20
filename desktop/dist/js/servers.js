(function () {
  'use strict';
  // Выбор сервера в настройках (2026-09-25): «Авто — лучший сейчас» или конкретный сервер.
  // Статус и пинг — по проверкам из России раз в 15 минут. После выбора наши приложения сами
  // переподключаются, когда сервер подписок применит изменение (как при смене протокола).
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  var H = {}; if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  var NATIVE = window.InsellersNative || null;
  if (!(tg && tg.initData) && NATIVE && NATIVE.getToken) { try { var _t = NATIVE.getToken(); if (_t) H['X-App-Token'] = _t; } catch (e) {} }
  function haptic(k) { try { if (!tg || !tg.HapticFeedback) return; k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nativeVpn() { try { return !!(NATIVE && NATIVE.hasVpn && NATIVE.hasVpn()); } catch (e) { return false; } }
  function vpnOn() { try { return NATIVE.getVpnState() === 'connected'; } catch (e) { return false; } }

  var rowEl = $('st-srv'); if (!rowEl) return;
  var state = null, loading = null, busy = false, pending = 0, job = 0;
  var NOTE = nativeVpn()
    ? 'Приложение само переподключится к выбранному серверу.'
    : 'На iPhone сервер сменится после обновления подписки в Karing.';

  var sh = document.createElement('div');
  sh.className = 'sheet sheet-srv';
  sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body" id="srv-body"></div></div>';
  document.body.appendChild(sh);
  sh.querySelector('.sheet-bg').addEventListener('click', function () { if (!busy) sh.classList.remove('is-open'); });

  function serverRequest(url, opts) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 10000);
    return fetch(url, Object.assign({}, opts || {}, { signal: controller.signal }))
      .then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .finally(function () { clearTimeout(timer); });
  }
  var ST = { ok: ['is-ok', 'работает'], degraded: ['is-warn', 'с перебоями'], down: ['is-down', 'недоступен'] };
  function opt(id, title, sub, cls, active, disabled, tag) {
    return '<button type="button" class="pr-opt srv-opt' + (active ? ' is-on' : '') + (disabled ? ' is-off' : '') + '" data-id="' + id + '"' + (disabled ? ' disabled' : '') + '>' +
      '<span class="pr-t"><b>' + title + (tag ? '<em class="pr-tag">' + tag + '</em>' : '') + '</b><small>' + (cls ? '<i class="srv-dot ' + cls + '"></i>' : '') + sub + '</small></span>' +
      '<span class="pr-dot"></span></button>';
  }
  function render(msg) {
    var b = $('srv-body');
    if (!state) { b.innerHTML = '<div class="sheet-title">СЕРВЕР</div><p class="sheet-text">Не удалось загрузить список. Попробуйте позже.</p>'; return; }
    var h = '<div class="sheet-title">СЕРВЕР</div>' +
      '<p class="sheet-text">Последние проверки сервера. Связь в Вашей сети может отличаться.</p><div class="pr-list">';
    state.servers.forEach(function (s) {
      var st = ST[s.status] || ['', 'нет данных'];
      var sub = st[1] + (s.ping_ms != null && s.available ? ' · ' + s.ping_ms + ' мс' : '');
      h += opt(String(s.id), esc(s.name), sub, st[0], state.choice === String(s.id), !s.available, '');
    });
    h += '</div>' + (msg ? '<p class="pr-msg">' + msg + '</p>' : '') +
      '<p class="tf-note">' + NOTE + ' Если связь не установится, выберите другой сервер.</p>' +
      '<button class="sheet-close" type="button" id="srv-ok">ГОТОВО</button>';
    // 02.10 (владелец): перерисовка - только изменившееся (insMorph), цифры пинга перетекают; клики - один обработчик на окно
    if (window.insMorph && b.querySelector('#srv-ok')) window.insMorph(b, h); else b.innerHTML = h;
    if (!b.__bound) {
      b.__bound = 1;
      b.addEventListener('click', function (e) {
        var x = e.target.closest('.srv-opt'); if (x && !x.disabled) { pick(x.getAttribute('data-id')); return; }
        if (e.target.closest('#srv-ok') && !busy) sh.classList.remove('is-open');
      });
    }
  }
  function label() {
    if (!state) return;
    var cur = window.__insProtocolChoice ? window.__insProtocolChoice() : '';
    var bound = cur.indexOf('cfg:') === 0 ? cur.slice(4).split('|')[0] : '';
    var s = state.servers.filter(function (x) { return String(x.id) === state.choice; })[0];
    $('st-srv-val').textContent = bound || (s ? s.name : 'Выберите сервер');
    $('st-srv-hint').textContent = bound || s ? 'выбран вручную' : 'для выбранного протокола';
    if ($('home-server-val')) $('home-server-val').textContent = s ? s.name : 'Выберите сервер';
  }
  // 29.09: то же состояние - карточкой по центру (window.insStatus из settings.js)
  function st(kind, sub) { if (window.insStatus) window.insStatus(kind, 'Сервер: ' + ($('st-srv-val').textContent || 'Авто'), sub); }
  function pick(id) {
    if (busy || !state) return;
    if (id === state.choice) { if (pending) follow(pending); return; }
    ++job; // a new explicit choice supersedes the previous acknowledgement poll
    busy = true; haptic('medium');
    var prev = state.choice; state.choice = id; render('Сохраняем…'); label(); st('wait', 'Сохраняем…');
    serverRequest('/api/server-pref', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ choice: id }) })
      .then(function (d) {
        busy = false; haptic('ok'); label();
        if (d.change) { state.change = d.change; try { localStorage.setItem('ins_srv_change', String(d.change)); } catch (e) {} }
        follow(d.change || 0);
      })
      .catch(function (code) {
        busy = false; state.choice = prev;
        var em = code === 429 ? 'Слишком часто - подождите пару секунд' : code === 409 ? 'Этот сервер сейчас недоступен' : 'Не удалось подтвердить выбор. Проверьте связь и повторите.';
        render(em); label();
        if (window.insStatus) window.insStatus('err', 'Не сохранилось', em);
      });
  }
  function follow(change, quiet) {
    pending = change || 0;
    var my = ++job, t0 = Date.now(), live = nativeVpn() && vpnOn();
    var say = function (m, k) { if (!quiet || sh.classList.contains('is-open')) render(m); if (!quiet && k) st(k, m); };
    say(live ? 'Сохраняем выбор на сервере…' : 'Сохраняем выбор…', 'wait');
    function done() {
      if (my !== job) return;
      pending = 0;
      if (live && vpnOn()) {
        say('Переподключаемся к новому серверу…', 'wait');
        try { NATIVE.disconnect(); } catch (e) {}
        setTimeout(function () { if (my !== job) return; try { NATIVE.connect(); } catch (e) {} say('Настройки сохранены. Ожидаем подключения приложения.', 'wait'); label(); }, 350);
      } else say(nativeVpn() ? 'Готово - сервер сохранён для подключения' : 'Готово. Обновите подписку в Karing', 'ok');
    }
    (function poll() {
      if (my !== job) return;
      if (!change) return done();
      if (Date.now() - t0 > 45000) { say('Сервер ещё не подтвердил выбор. Повторите попытку.', 'err'); return; }
      serverRequest('/api/server-pref/applied?change=' + change, { headers: H, cache: 'no-store' })
        .then(function (d) { if (d.applied) setTimeout(done, 800); else setTimeout(poll, 1500); })
        .catch(function () { setTimeout(poll, 2000); });
    })();
  }
  function load() {
    if (loading) return loading;
    loading = serverRequest('/api/server-pref', { headers: H, cache: 'no-store' })
      .then(function (d) { if (!d || !Array.isArray(d.servers)) throw 0; state = d; label(); })
      .finally(function () { loading = null; });
    return loading;
  }
  function openServer() {
    var cur = window.__insProtocolChoice ? window.__insProtocolChoice() : '';
    if ((!cur || cur === 'auto' || cur.indexOf('cfg:') === 0) && window.__insOpenTransport) { window.__insOpenTransport(); return; }
    haptic('light'); render(); sh.classList.add('is-open');
    load().then(function () { if (!busy) render(); }).catch(function () { if (!busy) render('Не удалось обновить список. Повторите попытку.'); });
  }
  window.__insEnsureManualServer = function () {
    if (busy || pending) { sh.classList.add('is-open'); return Promise.resolve(false); }
    return (state ? Promise.resolve() : load()).then(function () {
      if (state.choice !== 'auto' && state.servers.some(function (s) { return String(s.id) === state.choice; })) return true;
      openServer(); return false;
    }).catch(function () { openServer(); return false; });
  };
  document.addEventListener('ins:transport-state', label);
  if ($('home-server')) $('home-server').addEventListener('click', openServer);
  // Выбор хранится за человеком (Telegram id) и действует на всех его устройствах: подписка у всех одна.
  // Если выбор поменяли на ДРУГОМ устройстве, а здесь наш VPN включён — переподключаемся сами, как только
  // сервер подписок применит изменение. Первый запуск только запоминает номер, без переподключения.
  function syncOtherDevices() {
    if (!state || !nativeVpn() || busy) return;
    var seen = 0; try { seen = +localStorage.getItem('ins_srv_change') || 0; } catch (e) {}
    var cur = +state.change || 0;
    try { localStorage.setItem('ins_srv_change', String(cur)); } catch (e) {}
    if (seen && cur > seen && vpnOn()) { if (window.INS_LOG) window.INS_LOG('srv.sync', { from: seen, to: cur }); follow(cur, true); }
  }
  rowEl.addEventListener('click', openServer);
  load().then(syncOtherDevices).catch(function () {});
  // пока приложение открыто — сверяемся раз в минуту и при возвращении на экран
  setInterval(function () { if (!document.hidden) load().then(syncOtherDevices).catch(function () {}); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load().then(syncOtherDevices).catch(function () {}); });
})();
