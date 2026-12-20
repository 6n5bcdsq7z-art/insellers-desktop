(function () {
  'use strict';
  // One compact startup measurement per page load. It is measured inside the
  // WebView navigation boundary; native process/Activity timing stays separate.
  var SP_START = window.performance && performance.now ? performance.now() : Date.now();
  var SP = { firstFrame: null, domReady: null, buttonReady: null, apiTtfb: null, apiTotal: null,
    freshRender: null, statusesReady: null, maxUiStall: null, meStarted: false, statusStarted: false,
    sent: false, finishTimer: null, domTimer: null };
  // Диагностика: события копятся и раз в 60 с (или по 30 штук / при уходе в фон) уходят на /api/app/log. Без токенов и ключей.
  var N = window.InsellersNative || null;
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var inst = '';
  try { inst = localStorage.getItem('ins_install') || ''; if (!inst) { inst = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ins_install', inst); } } catch (e) {}
  function safe(f, d) { try { return f(); } catch (e) { return d; } }
  var platform = N ? (safe(function () { return N.getPlatform ? N.getPlatform() : 'android'; }, 'native') || 'native') : (tg && tg.initData ? 'telegram-' + (tg.platform || '') : 'web');
  // 01.10 02:18 (владелец, «система отслеживания продукта», по разбору ИИ): у каждого события есть контекст - установка, сеанс (sid),
  // платформа, версия, сеть, путь и состояние VPN на момент отправки; схема sv=2
  var sid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  function spNow() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function spMs(value) { return value == null || !isFinite(value) || value < 0 ? null : Math.round(value); }
  function spFrame(fn) {
    if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(fn); });
    else setTimeout(fn, 50);
  }
  function spApiPath(input) {
    try { return new URL(typeof input === 'string' ? input : (input && input.url) || '', location.href).pathname; }
    catch (e) { return ''; }
  }
  var spRawFetch = window.fetch;
  if (spRawFetch) {
    window.fetch = function (input) {
      var path = spApiPath(input), started = spNow();
      var firstMe = path === '/api/me' && !SP.meStarted;
      var firstStatus = path === '/api/transport/status' && !SP.statusStarted;
      if (firstMe) SP.meStarted = true;
      if (firstStatus) SP.statusStarted = true;
      var request = spRawFetch.apply(this, arguments);
      if (!firstMe && !firstStatus) return request;
      return request.then(function (response) {
        var elapsed = spNow() - started;
        if (firstMe && SP.apiTtfb == null) SP.apiTtfb = spMs(SP_START != null ? spNow() - SP_START : elapsed);
        try {
          response.clone().arrayBuffer().then(function () {
            if (firstMe && SP.apiTotal == null) {
              SP.apiTotal = spMs(spNow() - SP_START);
              spFrame(function () { if (SP.freshRender == null) SP.freshRender = spMs(spNow() - SP_START); });
            }
            if (firstStatus && SP.statusesReady == null) {
              SP.statusesReady = spMs(spNow() - SP_START);
            }
          }, function () {});
        } catch (e) {}
        return response;
      });
    };
  }
  spFrame(function () { SP.firstFrame = spMs(spNow() - SP_START); });
  try {
    if (window.PerformanceObserver) {
      var spObserver = new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (entry) {
          var duration = spMs(entry.duration);
          if (duration != null) SP.maxUiStall = Math.max(SP.maxUiStall || 0, duration);
        });
      });
      spObserver.observe({ type: 'longtask', buffered: true });
    }
  } catch (e) {}
  function spFinish(reason) {
    if (SP.sent) return;
    SP.sent = true;
    clearTimeout(SP.finishTimer);
    clearTimeout(SP.domTimer);
    var useful = SP.firstFrame != null && SP.buttonReady != null ? Math.max(SP.firstFrame, SP.buttonReady) : null;
    var outcome = useful != null ? 'success' : reason === 'abandoned' ? 'abandoned' : 'timeout';
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    var launch = nav && nav.type === 'reload' ? 'warm' : nav && nav.type === 'back_forward' ? 'hot' : 'cold';
    var trace = '';
    try { trace = String(new URLSearchParams(location.search).get('trace') || sid).replace(/[^A-Za-z0-9._:-]/g, '').slice(0, 64); } catch (e) { trace = sid; }
    var summary = {
      trace: trace, launch: launch, boundary: 'web_navigation', render: 'server', outcome: outcome,
      first_frame_ms: SP.firstFrame, cache_render_ms: null, button_ready_ms: SP.buttonReady,
      ttur_ms: useful, api_ttfb_ms: SP.apiTtfb, api_total_ms: SP.apiTotal,
      fresh_render_ms: SP.freshRender, statuses_ready_ms: SP.statusesReady,
      max_ui_stall_ms: SP.maxUiStall, webview_ready_ms: SP.domReady,
      visible_protocols: document.querySelectorAll('.pr-opt,[data-transport]').length,
      error_stage: useful == null ? (reason === 'abandoned' ? 'pagehide' : 'web_dom_timeout') : null
    };
    try { window.INS_LOG('startup_summary', summary); } finally { flush(true); }
  }
  function spMarkButtonReady(reason) {
    if (SP.buttonReady != null) return;
    spFrame(function () {
      var button = document.getElementById('btn-connect');
      if (SP.buttonReady != null || !button || button.disabled || button.hidden) return;
      SP.buttonReady = Math.max(1, spMs(spNow() - SP_START) || 1);
      clearTimeout(SP.domTimer);
      SP.domTimer = setTimeout(function () { spFinish('ready'); }, 2500);
    });
  }
  window.INS_MARK_MAIN_READY = spMarkButtonReady;
  document.addEventListener('ins:me-updated', function () { spMarkButtonReady('me'); }, { once: true });
  window.addEventListener('load', function () { spMarkButtonReady('load'); }, { once: true });
  function spDomReady() {
    if (SP.domReady != null) return;
    SP.domReady = spMs(spNow() - SP_START);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', spDomReady, { once: true });
  else spDomReady();
  SP.finishTimer = setTimeout(function () { spFinish('timeout'); }, 15000);
  var ctx = { install: inst, sid: sid, sv: 2, platform: platform, version: N ? safe(function () { return N.getVersion(); }, '') : 'web' };
  function ctxNow() {
    ctx.vpn = document.body ? (document.body.getAttribute('data-state') || '') : '';
    var pe = document.getElementById('st-proto-val'); ctx.path = pe ? String(pe.textContent || '').trim().slice(0, 40) : '';
    var c = navigator.connection || {}; ctx.net = N && N.getNet ? safe(function () { return String(N.getNet() || ''); }, '') : (c.type || c.effectiveType || '');
  }
  var H = {};
  if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  else if (N && N.getToken) { var t = safe(function () { return N.getToken(); }, ''); if (t) H['X-App-Token'] = t; }
  // отправка: пачками по 60, при сбое сервера события НЕ теряются - повтор с растущей паузой (4 с ... 5 мин), чтобы упавший API
  // не получал лог «API упал» каждую секунду; очередь не больше 300 - лишнее (сначала фон) выбрасывается
  var q = [], sending = false, backoff = 0, failAt = 0, INFO_RE = /^(perf\.|ui\.metrics|banner\.dom|banner\.kdm_tree)/;
  // 02.10 ночь (п. 2.10): подробная диагностика - только под флагом с сервера по uid (/api/me -> diag, DEBUG_UIDS в .env; по умолчанию
  // выкл.). Бизнес-события (vpn.*, ads.*, pay.*, funnel.*, js.*, app.*) - всегда. Отладочные (ниже) без флага не копятся и не уходят.
  var DEBUG_RE = /^(perf\.|ui\.metrics|banner\.(dom|kdm_tree|stray|dup)|timer\.jump|sys\.wake|desktop\.power|home\.via)/;
  function diagOn() { return !!window.INS_DIAG; }
  // 02.10 (п. 2.9): телеметрия баннера с устройств владельца - 1756 событий за 4 ч. Агрегируем на клиенте: idle - одна запись в 10 мин на
  // ячейку с суммой; slot/imp - не чаще раза в 15 с на ячейку; при скрытой вкладке ничего не пишем. Статистика «реально на виду»
  // (imp с vis, slot с dur) сохраняется в суммах.
  var BAN_IDLE = {}, BAN_LAST = {};
  function bannerAgg(ev, data) {
    if (document.hidden) return true;
    var d = data || {}, cell = String(d.cell == null ? '' : d.cell), now = Date.now();
    if (ev === 'banner.idle') {
      var a = BAN_IDLE[cell] || (BAN_IDLE[cell] = { n: 0, dur: 0, vis: 0, t0: now, tm: null });
      a.n++; a.dur += +d.dur || 0; a.vis += +d.vis || 0;
      if (!a.tm) a.tm = setTimeout(function () { var x = BAN_IDLE[cell]; delete BAN_IDLE[cell]; push('banner.idle', { cell: +cell || 0, n: x.n, dur: x.dur, vis: x.vis, agg: 10 }); }, 600000);
      return true;
    }
    if (ev === 'banner.slot' || ev === 'banner.imp') {
      var k = ev + '|' + cell, t = BAN_LAST[k] || 0;
      if (now - t < 15000) return true;
      BAN_LAST[k] = now;
    }
    return false;
  }
  function trim() {
    if (q.length <= 300) return;
    for (var i = q.length - 1; i >= 0 && q.length > 300; i--) if (INFO_RE.test(q[i].ev)) q.splice(i, 1);
    if (q.length > 300) q.splice(0, q.length - 300);
  }
  function flush(beacon) {
    if (!q.length || sending) return;
    if (!beacon && backoff && Date.now() < failAt) return;
    ctxNow();
    var batch = q.slice(0, 60), body = JSON.stringify({ ctx: ctx, events: batch });
    sending = true;
    var done = function (ok, retry) {
      sending = false;
      if (ok || !retry) { q.splice(0, batch.length); backoff = 0; if (q.length) setTimeout(flush, 150); }
      else { backoff = Math.min(300000, backoff ? backoff * 2 : 4000); failAt = Date.now() + backoff; trim(); }
    };
    try {
      fetch('/api/app/log', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: body, keepalive: true })
        .then(function (r) { done(r.ok, r.status >= 500 || r.status === 429); }, function () { done(false, true); });
    } catch (e) { done(false, true); }
  }
  window.__INS_RECENT = [];
  // 01.10 (владелец: «полноценный сбор логов»): история последних 10 минут для обращения «Не работает?» - состояние VPN
  // (с причиной), сеть, онлайн/офлайн, экран, нажатия. Отвечает на главную ловушку: «VPN выключен сейчас, потому что человек
  // сам выключил, чтобы написать» - видно, что было ДО нажатия
  var HIST = [], LAST = { connected_at: 0, disconnect_at: 0, disconnect_reason: '', path: '', state: '' };
  window.__INS_HIST = HIST; window.__INS_LAST = LAST;
  function hist(k, v, x) {
    var now = Math.floor(Date.now() / 1000), e = { t: now, k: k, v: v };
    if (x != null) e.x = x;
    var last = HIST[HIST.length - 1];
    if (last && last.k === k && last.v === v && now - last.t < 2) return;   // дребезг
    HIST.push(e);
    while (HIST.length && now - HIST[0].t > 600) HIST.shift();
    if (HIST.length > 120) HIST.shift();
  }
  window.INS_HIST = hist;
  function proto() { var el = document.getElementById('st-proto-val'); return el ? String(el.textContent || '').trim().slice(0, 40) : ''; }
  function onState(st, msg, code) {
    if (!st) return;
    var now = Math.floor(Date.now() / 1000);
    LAST.state = st; LAST.path = proto() || LAST.path;
    if (st === 'connected' || st === 'degraded') { if (!LAST.connected_at || LAST.state !== st) LAST.connected_at = now; }
    if (st === 'disconnected' || st === 'error') { LAST.disconnect_at = now; LAST.disconnect_reason = String(msg || code || '').slice(0, 80); }
    hist('vpn', st, msg || code ? String(msg || code).slice(0, 60) : undefined);
  }
  window.addEventListener('ins:vpn', function (e) { var d = e.detail || {}; onState(d.state, d.msg, d.code); });
  document.addEventListener('DOMContentLoaded', function () {
    var body = document.body, prev = { state: body.getAttribute('data-state'), page: body.getAttribute('data-page') };
    hist('vpn', prev.state || 'unknown'); if (prev.page) hist('page', prev.page);
    new MutationObserver(function () {
      var st = body.getAttribute('data-state'), pg = body.getAttribute('data-page');
      if (st !== prev.state) { prev.state = st; if (!N) onState(st); else hist('ui', st); }   // в приложении состояние приходит событием ins:vpn
      if (pg !== prev.page) { prev.page = pg; hist('page', pg); }
    }).observe(body, { attributes: true, attributeFilter: ['data-state', 'data-page'] });
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('#btn-connect,[data-go],.pr-opt,#acc-ads,#hp-send,[data-transport],[data-srv]') : null;
      if (!t) return;
      hist('tap', t.id || t.getAttribute('data-go') || t.getAttribute('data-transport') || t.getAttribute('data-srv') || t.className.split(' ')[0]);
    }, true);
  });
  function netNow() { var c = navigator.connection || {}; return [c.type || '', c.effectiveType || '', c.downlink || '', c.rtt || ''].join('|'); }
  try { if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', function () { hist('net', netNow()); }); } catch (e) {}
  window.addEventListener('online', function () { hist('online', 1); }); window.addEventListener('offline', function () { hist('online', 0); });
  document.addEventListener('visibilitychange', function () { hist('vis', document.hidden ? 0 : 1); });
  // склейка повторов: одинаковая ошибка (без чисел) в окне 60 с - первая уходит сразу, остальные считаются и уходят одной строкой
  // {repeat: N, first, last}; рекламу и события пути не склеиваем (по ним считается заполнение и успех)
  var DEDUP_RE = /^(js\.|me\.fail|vpn\.(error|start_error|connect_timeout|connect_throw|path_dead|page_nonet|page_reconnect)|update\.(error|fail|delta_fail|install_error)|perf\.slow|help\.net_fail|api\.)/;
  var seen = {}, seenN = 0, capped = {};
  var CAP_WINDOWS = 5;   // 02.10 04:40: одна и та же ошибка - не больше 5 минутных окон за сеанс (раньше - каждую минуту до перезагрузки)
  function push(ev, data) { q.push({ ts: Math.floor(Date.now() / 1000), ev: ev, data: data === undefined ? '' : data }); trim(); if (q.length >= 30) flush(); }
  function dedup(ev, data) {
    var key = ev + '|' + String(JSON.stringify(data === undefined ? '' : data)).replace(/\d+/g, '#').slice(0, 140), now = Date.now(), r = seen[key];
    if (capped[key] >= CAP_WINDOWS) return true;
    if (r && now - r.t0 < 60000) {
      r.n++; r.last = now;
      if (!r.tm) r.tm = setTimeout(function () {
        capped[key] = (capped[key] || 0) + 1;
        push(ev, { repeat: r.n, first: Math.floor(r.t0 / 1000), last: Math.floor(r.last / 1000), sample: r.sample, capped: capped[key] >= CAP_WINDOWS ? 1 : undefined });
        delete seen[key]; seenN--;
      }, 60000 - (now - r.t0) + 50);
      return true;
    }
    capped[key] = capped[key] || 0;
    seen[key] = { t0: now, n: 0, sample: String(JSON.stringify(data === undefined ? '' : data)).slice(0, 80) }; seenN++;
    if (seenN > 200) { for (var k in seen) if (now - seen[k].t0 > 60000 && !seen[k].tm) { delete seen[k]; seenN--; } }
    return false;
  }
  // воронка первых минут (владелец: «где человек теряется»): вехи одной установки - один раз, с временем от первого открытия
  var FO = 0; try { FO = +localStorage.getItem('ins_first_open') || 0; if (!FO) { FO = Date.now(); localStorage.setItem('ins_first_open', String(FO)); } } catch (e) { FO = Date.now(); }
  var MILE = { 'access.pick': 'access_screen', 'ads.shown': 'first_ad', 'ads.grant_ms': 'first_reward', 'vpn.connect_click': 'connect_attempt', 'vpn.connected': 'connected',
    'pay.view': 'paywall', 'pay.checkout': 'checkout', 'pay.paid': 'paid', 'ref.share': 'invite', 'ios.connect_click': 'connect_attempt', 'help.sent': 'complaint' };
  function milestone(name, extra) {
    var k = 'ins_fn_' + name;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { if (milestone[k]) return; milestone[k] = 1; }
    push('funnel.' + name, Object.assign({ ms_first_open: Date.now() - FO, ms_open: Math.round(performance.now ? performance.now() : 0), new_install: Date.now() - FO < 3600000 }, extra || {}));
  }
  window.INS_MILESTONE = milestone;
  window.INS_LOG = function (ev, data) {
    ev = String(ev).slice(0, 60);
    try {
      var d = new Date(), t = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
      window.__INS_RECENT.push(t + ' ' + ev + (data === undefined || data === '' ? '' : ' ' + JSON.stringify(data).slice(0, 120)));
      if (window.__INS_RECENT.length > 60) window.__INS_RECENT.shift();
    } catch (e) {}
    try { if (MILE[ev]) milestone(MILE[ev]); } catch (e) {}
    if (DEBUG_RE.test(ev) && !diagOn()) return;
    if (ev.indexOf('banner.') === 0 && bannerAgg(ev, data)) return;
    if (DEDUP_RE.test(ev) && dedup(ev, data)) return;
    push(ev, data);
  };
  // сеанс: уход в фон / возврат с длительностью и состоянием VPN; 5 минут после первого открытия - веха «остался»
  var fg0 = Date.now();
  document.addEventListener('visibilitychange', function () {
    var st = document.body ? document.body.getAttribute('data-state') || '' : '';
    if (document.hidden) push('app.bg', { open_s: Math.round((Date.now() - fg0) / 1000), vpn: st }); else { fg0 = Date.now(); push('app.fg', { vpn: st }); }
  });
  setTimeout(function () { if (!document.hidden || (document.body && /connected/.test(document.body.getAttribute('data-state') || ''))) milestone('alive_5m', { vpn: document.body ? document.body.getAttribute('data-state') : '' }); }, Math.max(1000, 300000 - (Date.now() - FO)));
  // «сдался»: 3 попытки подключиться за 2 минуты без «подключён»
  var tries = [];
  window.addEventListener('ins:vpn', function (e) {
    var st = e.detail && e.detail.state, now = Date.now();
    if (st === 'connecting') { tries.push(now); tries = tries.filter(function (x) { return now - x < 120000; }); if (tries.length === 3) { push('vpn.giveup', { tries: 3, s: Math.round((now - tries[0]) / 1000) }); } }
    if (st === 'connected') tries = [];
  });
  // «злые нажатия»: 4+ нажатия за секунду по одной кнопке - человек не понимает, что происходит
  var taps = { el: null, t: 0, n: 0 };
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button,[data-go],[data-chip]') : null; if (!b) return;
    var now = Date.now();
    if (taps.el === b && now - taps.t < 1000) { taps.n++; if (taps.n === 4) push('ui.rage_tap', { id: b.id || b.getAttribute('data-go') || b.className.split(' ')[0], txt: String(b.textContent || '').trim().slice(0, 30) }); }
    else { taps.el = b; taps.n = 1; }
    taps.t = now;
  }, true);
  // 02.10 (п. 2.10): пачкой раз в 60 с (было 4 с), при 30 событиях (push) и при уходе в фон / закрытии - сразу
  setInterval(flush, 60000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { for (var c in BAN_IDLE) { var x = BAN_IDLE[c]; clearTimeout(x.tm); delete BAN_IDLE[c]; push('banner.idle', { cell: +c || 0, n: x.n, dur: x.dur, vis: x.vis, agg: 10 }); } flush(true); } });
  window.addEventListener('pagehide', function () { spFinish('abandoned'); flush(true); });

  // «Script error.» без файла - ошибка чужого скрипта (рекламные SDK, Telegram): подробностей браузер не даёт.
  // Раньше засоряла логи десятками строк - теперь одна запись за сеанс (26.09).
  var thirdParty = 0;
  // 01.10 20:02: вне Telegram скрипт GigaPub сам подгружает SDK RichAds (tg-ob.js), а тот без Telegram ID сыплет
  // «Telegram ID not found» после каждой загрузки страницы. На показ не влияет - вне Telegram в журнал не пишем.
  var NO_TG = !(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
  function richNoise(m, f) { return NO_TG && (/tg-ob\.js|richinfo\.co/.test(String(f || '')) || /Telegram ID not found/i.test(String(m || ''))); }
  var roLoop = 0;
  window.addEventListener('error', function (e) {
    var f = (e.filename || '').split('/').pop();
    if (richNoise(e.message, e.filename)) return;
    // 02.10 04:40: «ResizeObserver loop completed…» - уведомление браузера, не поломка; за вечер 01.10 дало десятки строк. Один раз за сеанс
    if (/ResizeObserver loop/i.test(String(e.message))) { if (!roLoop++) window.INS_LOG('js.ro_loop', { f: f }); return; }
    if (/^Script error\.?$/.test(String(e.message)) && !f) { if (thirdParty++) return; window.INS_LOG('js.error_3p', 'чужой скрипт, без подробностей'); return; }
    window.INS_LOG('js.error', { m: String(e.message).slice(0, 200), f: f, l: e.lineno });
  });
  // 29.09: у «Load failed» / «Network Error» раньше не было ни места, ни обстановки - добавили: где в коде, экран, сеть, свёрнуто ли
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason, st = String((r && r.stack) || '').split('\n').filter(function (x) { return /\.js/.test(x); })[0] || '';
    if (richNoise(r && (r.message || r), (r && r.stack) || '')) return;
    window.INS_LOG('js.reject', { m: String(r && (r.message || r)).slice(0, 160), at: st.replace(/^\s*(at\s*)?/, '').split('/').pop().slice(0, 80),
      scr: (location.hash || location.pathname).slice(0, 30), online: navigator.onLine, vis: document.visibilityState,
      conn: safe(function () { return navigator.connection ? navigator.connection.effectiveType : ''; }, '') });
  });
  // событие пути: состояние + причина + сколько шло подключение (от «connecting» до итога) - для успеха по операторам и версиям
  var vpnT0 = 0, lastVpnState = '';
  window.addEventListener('ins:vpn', function (e) {
    var st = (e.detail && e.detail.state) || '', now = Date.now(), d = { msg: e.detail && e.detail.msg, code: e.detail && e.detail.code };
    // Desktop/Android can replay the same verified state while the page is alive.
    // A real transition (connected -> disconnected -> connected) is still kept.
    var state = st + '|' + (d.msg == null ? '' : String(d.msg)) + '|' + (d.code == null ? '' : String(d.code));
    if (state === lastVpnState) return;
    lastVpnState = state;
    if (st === 'connecting') vpnT0 = now; else if (vpnT0 && (st === 'connected' || st === 'error' || st === 'disconnected')) { d.ms = now - vpnT0; vpnT0 = 0; }
    window.INS_LOG('vpn.' + st, d);
  });
  window.addEventListener('ins:update', function (e) { window.INS_LOG('update.available', e.detail); });
  window.addEventListener('ins:update-progress', function (e) { var d = e.detail || {}; if (d.stage !== 'download' || d.pct % 25 === 0) window.INS_LOG('update.' + d.stage, d.msg ? d.pct + ' ' + String(d.msg).slice(0, 200) : d.pct); });   // 29.09: причина отказа установки (status=N и текст системы), раньше терялась - «100» было процентом

  if (N && /^\d+(?:\.\d+){1,3}$/.test(ctx.version)) {
    try {
      var versionKey = 'ins_last_logged_native_version';
      var previousVersion = localStorage.getItem(versionKey);
      if (previousVersion !== ctx.version) {
        window.INS_LOG('app.version_changed', { from: previousVersion || null, to: ctx.version });
        localStorage.setItem(versionKey, ctx.version);
      }
    } catch (e) {}
  }
  window.INS_LOG('app.open', {
    // движок AmneziaWG (26.09): найден ли и с какой ошибкой - первым: данные события режутся до 400 символов, а api длинный
    awg: N ? safe(function () { return N.awgInfo ? JSON.parse(N.awgInfo()) : (N.hasAwg ? { loaded: !!N.hasAwg() } : null); }, 'err') : null,
    native: !!N, token: !!H['X-App-Token'],
    vpn: N ? safe(function () { return N.hasVpn ? N.hasVpn() : 'no-api'; }, 'err') : null,
    vpnState: N ? safe(function () { return N.getVpnState ? N.getVpnState() : ''; }, '') : null,
    api: N ? Object.keys(N).join(',').slice(0, 300) : '',
    ua: navigator.userAgent.slice(0, 160)
  });
})();
