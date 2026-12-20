(function () {
  'use strict';
  var FRAME = !!window.__INS_AD_FRAME, SDK_CONTEXT = null, HOUSE_PLAYER = null;
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  var NATIVE = window.InsellersNative || null;
  function authHeaders() {
    if (tg && tg.initData) return {'X-Telegram-Init-Data': tg.initData};
    var native = window.InsellersNative;
    try { var token = native && native.getToken && native.getToken(); if (token) return {'X-App-Token': token}; } catch (e) {}
    return {};
  }
  function haptic(k) { try { if (!tg || !tg.HapticFeedback) return; k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }
  // 02.10 02:19 (владелец: «две вибрации при +30 минут - сделай одну, когда награда получена»): notificationOccurred('success')
  // на iPhone - двойная вибрация. Теперь за ролик одна короткая: в момент «Награда получена»; повторно за минуту не вибрирует
  var lastBuzz = 0;
  function buzz() { if (Date.now() - lastBuzz < 60000) return; lastBuzz = Date.now(); haptic('heavy'); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // 30.09 18:25 (владелец: «при нажатии на крестик экран резко обрывается»): окно рекламы не исчезает мгновенно, а гаснет за 0,35 с
  // поверх уже тёмной заставки «Проверяем просмотр...» - без вспышки приложения между рекламой и заставкой
  function fadeOut(el) {
    if (!el || !el.parentNode) return;
    el.style.pointerEvents = 'none'; el.style.transition = 'opacity .35s ease'; el.style.opacity = '0';
    setTimeout(function () { if (el.parentNode) el.remove(); }, 380);
  }
  // пауза, которая заканчивается раньше, когда человек вернулся в приложение (окно снова видно / в фокусе)
  function wake(ms) {
    return new Promise(function (r) {
      var t = setTimeout(done, ms);
      function done() { clearTimeout(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', done); r(); }
      function vis() { if (!document.hidden) done(); }
      document.addEventListener('visibilitychange', vis); window.addEventListener('focus', done);
    });
  }
  function plural(n, a, b, c) { var m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); }

  var cfg = null, ctrl = null, busy = false;
  function adAsset(url) {
    var base = cfg && cfg.ad_assets;
    if (!base) return url;
    try { return new URL(url, String(base).replace(/\/?$/, '/')).toString(); } catch (e) { return url; }
  }
  // 29.09 (аудит): пока идёт ролик, страница не должна обновляться сама (webupdate.js) - даже если окно скрыто роликом
  try { Object.defineProperty(window, '__INS_AD_BUSY', { get: function () { return busy; }, configurable: true }); } catch (e) {}
  // платформа - как в журнале приложений (applog.js): android / desktop / telegram-<ios|android|macos|tdesktop…>
  var PLAT = NATIVE ? ((function () { try { return NATIVE.getPlatform ? NATIVE.getPlatform() : 'android'; } catch (e) { return 'native'; } })() || 'native')
                    : (tg && tg.initData ? 'telegram-' + (tg.platform || '') : 'web');
  var btn = $('ad-cta');
  // 29.09 (владелец: на Mac в браузере сами открываются вкладки cdn.giga.pub/pxl.iframe): приложение для компьютера
  // открывает любые чужие адреса во внешнем браузере - в том числе скрытые iframe-счётчики рекламных SDK. Пока это не
  // исправлено в самом приложении (ночная сборка), в приложении на компьютере такие iframe не открываем: счётчик
  // отправляем обычным фоновым запросом (показ засчитывается сети), а iframe остаётся пустым - вкладки не появляются.
  (function pixelGuard() {
    if (!NATIVE || !/^desktop/.test(PLAT)) return;
    var RX = /(^|\.)(giga\.pub|gigapub\.tech)\/.*(pxl|pixel)|pxl\.iframe/i;
    function beacon(u) {
      try { fetch(u, { mode: 'no-cors', credentials: 'include', cache: 'no-store' }).catch(function () {}); } catch (e) {}
      if (window.INS_LOG) window.INS_LOG('ads.pixel_iframe', String(u).slice(0, 80));
    }
    function bad(u) { try { var x = new URL(String(u), location.href); return x.origin !== location.origin && RX.test(x.host + x.pathname); } catch (e) { return false; } }
    try {
      var d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
      if (d && d.set) Object.defineProperty(HTMLIFrameElement.prototype, 'src', { configurable: true, enumerable: d.enumerable,
        get: function () { return d.get.call(this); },
        set: function (v) { if (bad(v)) { beacon(v); return d.set.call(this, 'about:blank'); } return d.set.call(this, v); } });
      var sa = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (n, v) {
        if (this instanceof HTMLIFrameElement && String(n).toLowerCase() === 'src' && bad(v)) { beacon(v); return sa.call(this, n, 'about:blank'); }
        return sa.apply(this, arguments);
      };
      // iframe, вставленные готовой разметкой (innerHTML) - ловим сразу при появлении
      new MutationObserver(function (ms) {
        ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes || [], function (n) {
          var list = n.tagName === 'IFRAME' ? [n] : (n.querySelectorAll ? n.querySelectorAll('iframe') : []);
          Array.prototype.forEach.call(list, function (f) { var u = f.getAttribute('src'); if (u && bad(u)) { beacon(u); sa.call(f, 'src', 'about:blank'); } });
        }); });
      }).observe(document.documentElement, { childList: true, subtree: true });
      var wo = window.open;
      window.open = function (u) { if (u && bad(u)) { beacon(u); return null; } return wo.apply(window, arguments); };
    } catch (e) {}
  })();

  function api(path, ms) {
    var ctl=new AbortController(),timer;
    var timeout=new Promise(function(_,reject){timer=setTimeout(function(){ctl.abort();reject({timeout:'request'});},ms||4000);});
    var job=fetch(path,{headers:authHeaders(),cache:'no-store',signal:ctl.signal}).then(function(r){if(!r.ok)throw 0;return r.json();});
    return Promise.race([job,timeout]).finally(function(){clearTimeout(timer);ctl.abort();});
  }

  function rewardBlockedMessage(st) {
    var reason = st && (st.skipped || st.reward_blocked || st.reason);
    if (reason === 'daily cap') return 'Лимит роликов за последние 24 часа достигнут.' +
      (st.retry_after ? ' Следующий просмотр будет доступен примерно через ' + minTxt(Math.max(1, Math.ceil(st.retry_after / 60))) + '.' : ' Попробуйте позже.');
    if (reason === 'too fast') return 'Предыдущий ролик уже засчитан. Подождите несколько секунд перед следующим просмотром.';
    if (reason === 'paid') return 'Начисление за рекламу сейчас недоступно для этой подписки.';
    return 'Сервер не подтвердил начисление времени. Повторно смотреть ролик сейчас не нужно.';
  }

  // Only the authenticated completion response can supply this fast path.
  function receiptState(d) {
    var st = d && d.reward_state;
    if (!d || d.ok !== true || d.skipped || typeof d.granted !== 'boolean' || !st ||
        !Number.isInteger(st.views) || st.views < 0 || !Number.isInteger(st.need) || st.need < 1) return null;
    if (!d.granted) return st.views > 0 ? Object.assign({}, st, { last_grant: null }) : null;
    var g = st.last_grant;
    if (!g || !Number.isInteger(g.id) || g.id < 1 || !Number.isFinite(g.ts) || g.ts <= 0 ||
        !Number.isFinite(g.minutes) || g.minutes <= 0 ||
        (d.grant_id != null && (!Number.isInteger(d.grant_id) || d.grant_id < 1))) return null;
    // A recovered old receipt can coexist with a newer account grant. Acknowledge
    // it immediately without adding the old reward to the visible balance again.
    if (d.grant_id != null && d.grant_id !== g.id) return Object.assign({}, st, { last_grant: null });
    return Object.assign({}, st, { minutes: g.minutes, receiptGrantId: d.grant_id });
  }

  function confirmClientView(provider, token) {
    var ctl = new AbortController(), timer;
    var timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () { ctl.abort(); reject({ confirmation: true, reason: 'timeout',
        message: 'Не удалось получить ответ о начислении времени. Повторно смотреть ролик сейчас не нужно — проверьте срок доступа через минуту.' }); }, 4000);
    });
    var job = fetch('/api/ads/client-view', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
      body: JSON.stringify({ provider: provider, token: token }), signal: ctl.signal }).then(async function (r) {
        var d = await r.json();
        if (!r.ok || !d || d.ok !== true) throw { confirmation: true, reason: 'server', status: r.status,
          message: 'Сервер не принял подтверждение просмотра. Повторно смотреть ролик сейчас не нужно — обратитесь в поддержку.' };
        if (d.skipped) throw { confirmation: true, reason: d.skipped, message: rewardBlockedMessage(d) };
        return d;
      }).catch(function (e) {
        if (e && e.confirmation) throw e;
        throw { confirmation: true, reason: 'request', message: 'Не удалось получить ответ о начислении времени. Повторно смотреть ролик сейчас не нужно — проверьте срок доступа через минуту.' };
      });
    return Promise.race([job, timeout]).finally(function () { clearTimeout(timer); ctl.abort(); });
  }

  // 26.09: один и тот же скрипт не грузим дважды (фоновая предзагрузка + нажатие); провал - можно повторить
  var SCRIPTS = {};
  function loadScript(src, attrs) {
    if (SCRIPTS[src]) return SCRIPTS[src];
    var el = document.createElement('script'), timer, done = false, resolve, reject;
    var pr = new Promise(function (res, rej) { resolve = res; reject = rej; });
    SCRIPTS[src] = pr;
    function finish(error) {
      if (done) return;
      done = true; clearTimeout(timer); el.onload = el.onerror = null;
      if (error) {
        el.remove();
        // A route retry may already own this key; a late event must not erase it.
        if (SCRIPTS[src] === pr) delete SCRIPTS[src];
        reject(error);
      } else resolve();
    }
    el.src = src; el.async = true;
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    el.onload = function () { finish(); };
    el.onerror = function () { finish({ nofill: true, timeout: 'script' }); };
    // The provider deadline alone leaves a never-settled promise in the cache.
    timer = setTimeout(function () { finish({ nofill: true, timeout: 'script' }); }, 6000);
    try { document.head.appendChild(el); } catch (e) { finish({ nofill: true, timeout: 'script' }); }
    return pr;
  }
  // 26.09 ночь: реклама в приложении - «сначала напрямую, не вышло - через туннель». WebView Android-приложения ходит мимо
  // своего VPN; хосты сети, не загрузившейся напрямую, отправляем во вход ядра (NATIVE.adsTunnel) и повторяем её один раз.
  // GigaPub (ad./bid-net.gigapub.tech на IP Hetzner, в РФ заблокирован) - через туннель сразу. Список помним сутки.
  var NET_HOSTS = {
    adsgram: ['adsgram.ai', 'adsgram.me'],
    gigapub: ['gigapub.tech', 'giga.pub', 'munqu.com'],
    onclicka: ['onclckvd.com', 'onclckstr.com', 'onclckmetrics.com', 'mndx1.com', 'mvdomnd.com'],
    onclickavast: ['onclckvd.com', 'onclckstr.com', 'onclckmetrics.com', 'mndx1.com', 'mvdomnd.com'],
    richads: ['richinfo.co', 'adx1.com', '4armn.com', 'convers.link', '7ool.net'],
    richvast: ['adp3.net', 'pebblepilot.com'],
    monetag: ['libtl.com', 'munqu.com'],
    tads: ['tads.me'],
    oca_video: ['yomeno.xyz', 'mndx1.com', 'mvdomnd.com', 'onclckmetrics.com'],
    hta_video: ['physicaldad.com', 'untimely-hello.com'],
    bitvex: ['adsbitvex.com'],
    myb_video: ['mbidadm.com', 'mbidtg.com', 'cabnnr.com'],
    kdm_video: ['hdacode.com']
  };
  var TUN = { 'gigapub.tech': 1, 'w.tads.me': 1, 'sad.adsgram.ai': 1 }, TUN_ON = !!(NATIVE && NATIVE.adsTunnel);
  function tunApply() {
    if (!TUN_ON) return false;
    var h = Object.keys(TUN);
    try { localStorage.setItem('ins_ads_tun', JSON.stringify({ ts: Date.now(), h: h })); } catch (e) {}
    try { return !!NATIVE.adsTunnel(h.join(',')); } catch (e) { return false; }
  }
  // 30.09 17:20 (владелец: «рекламные сети нигде не через туннель, кроме Hetzner»): в туннель - только хосты из серверного списка
  // (cfg.ad_tunnel = /api/app/ad-hosts tunnel: адреса Hetzner, из РФ напрямую не открываются). Раньше любой сбой загрузки отправлял
  // хосты сети в туннель на 24 ч (Android владельца: cdn.giga.pub и munqu.com шли через NL-2 весь день)
  function tunHost(h) {
    if (typeof h !== 'string') return '';
    h = h.trim().toLowerCase();
    return h.length <= 253 && !/^[\d.]+$/.test(h) && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(h) ? h : '';
  }
  function tunHosts() {
    var l = cfg && Array.isArray(cfg.ad_tunnel) ? cfg.ad_tunnel : ['gigapub.tech'];
    return l.map(tunHost).filter(Boolean);
  }
  function tunOk(h) {
    h = tunHost(h);
    return !!h && tunHosts().some(function (x) { return h === x || h.slice(-x.length - 1) === '.' + x; });
  }
  function tunInit() {
    if (!TUN_ON) return;
    // The server list is complete and authoritative, including banner hosts.
    // Cached parent domains must not widen SDK-only exceptions or survive revocation.
    TUN = {};
    tunHosts().forEach(function (h) { TUN[h] = 1; });
    tunApply();
  }
  // сеть не загрузилась напрямую: её хосты с адресами Hetzner - в туннель; true - есть что повторить
  function tunAdd(id) {
    var hs = (NET_HOSTS[id] || []).filter(tunOk), added = false;
    hs.forEach(function (h) { if (!TUN[h]) { TUN[h] = 1; added = true; } });
    if (!added || !tunApply()) return false;
    Object.keys(SCRIPTS).forEach(function (src) { if (hs.some(function (h) { return src.indexOf(h + '/') > 0; })) delete SCRIPTS[src]; });
    return true;
  }
  // замер «от нажатия до начала ролика» (26.09, владелец: реклама медленно стартует): ads.start {p, pos, ms}
  var RUNT = { t0: 0, pos: 0, p: '', started: false };
  // 30.09 16:25 (владелец: «ожидание томительное»): пока ищем ролик - по центру пульсирует «Реклама загружается...».
  // Слой не ловит касания и лежит ниже окон рекламы; убирается, как только ролик начался или поиск закончился
  // 30.09 16:30 (владелец: «на Mac как будто зависла - нужен крестик»): крестик справа сверху - отмена поиска рекламы
  var waitEl = null, CANCEL = null;
  function waitOn(confirming) {
    if (waitEl) return;
    var el = waitEl = document.createElement('div');
    el.className = confirming ? 'ad-wait-ov is-on' : 'ad-wait-ov';
    el.innerHTML = '<span></span><button type="button" class="ad-wait-x" aria-label="Закрыть">✕</button>';
    var button = el.querySelector('button');
    button.addEventListener('click', function () {
      if (window.INS_LOG) window.INS_LOG('ads.wait_cancel', { p: RUNT.p, pos: RUNT.pos, ms: Math.round(performance.now() - (RUNT.t0 || 0)) });
      if (CANCEL) CANCEL();
      waitOff();
    });
    document.body.appendChild(el);
    if (confirming) return;
    el.querySelector('span').innerHTML = 'Реклама загружается<i class="ad-dots" aria-hidden="true">...</i>';
    requestAnimationFrame(function () { if (waitEl === el) el.classList.add('is-on'); });
    setTimeout(function () {
      if (waitEl !== el || el.__chk) return;
      el.querySelector('span').textContent = 'Сети отвечают медленно. Поиск ролика продолжается…';
      if (window.INS_LOG) window.INS_LOG('ads.wait_slow', { pos: RUNT.pos, tries: RUNT.tries });
    }, 25000);
  }
  function waitOff() {
    if (!waitEl) return;
    var el = waitEl;
    waitEl = null;
    el.classList.remove('is-on');
    setTimeout(function () { el.remove(); }, 300);
  }
  // 30.09 17:08 (владелец): «Вам начислено +30 минут» - по центру; затемнение светлеет, надпись растворяется (как «загружается»)
  // 01.12 (владелец: награда пришла, но анимацию не видно): запускаем эффект только после возврата
  // Mini App/WebView на экран. Раньше абсолютные таймеры успевали погасить его за окном рекламы.
  var celebPending = null, celebEl = null;
  function celebrate(text) {
    var t = String(text || '');
    if (celebEl) {
      var live = celebEl.querySelector('.ad-done-t');
      if (live) live.textContent = t;
      return;
    }
    celebPending = t;
    celebFlush();
  }
  function celebFlush() {
    if (celebPending === null || celebEl || document.hidden || document.visibilityState === 'hidden') return;
    var text = celebPending; celebPending = null;
    buzz();   // одна вибрация (если уже была на «Награда получена» - повторно не будет)
    var el = waitEl; waitEl = null;
    if (!el) { el = document.createElement('div'); el.className = 'ad-wait-ov'; document.body.appendChild(el); }
    el.classList.remove('is-done', 'is-fade');
    el.innerHTML = '<span class="ad-done-t"></span>'; el.querySelector('span').textContent = text;
    el.classList.add('is-on', 'is-done');
    void el.offsetWidth;
    celebEl = el;
    adConfetti();   // 02.10 00:15 (владелец): при «+30 минут» - конфетти
    window.__insCelebEnd = Date.now() + 1500;   // 30.09 17:25: «+30 мин» у часов - после того, как затемнение посветлеет (app.js plusBadge)
    setTimeout(function () { if (celebEl === el) el.classList.add('is-fade'); }, 900);
    setTimeout(function () {
      if (el.parentNode) el.remove();
      if (celebEl === el) celebEl = null;
      if (celebPending !== null) celebFlush();
    }, 2700);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) celebFlush(); });
  window.addEventListener('focus', celebFlush);
  window.addEventListener('pageshow', celebFlush);
  // 02.10 00:15 (владелец: «проверка быстро перещёлкивается и мешает»): надпись «Проверяем просмотр...» - только если сервер
  // думает дольше 1,5 с; обычно сразу «+30 минут», без мелькания
  function checking() {   // после ролика, пока сервер подтверждает: та же заставка по центру
    waitOn(true);
    var el = waitEl;
    if (el.__chk) return;
    el.__chk = true;
    el.querySelector('button').style.display = 'none';
    el.querySelector('span').textContent = '';
    setTimeout(function () {
      if (waitEl === el) el.querySelector('span').textContent = 'Проверяем просмотр...';
    }, 1500);
  }
  // золотые конфетти по центру и боковыми залпами, 2,6 с; без анимаций в системе - не показываем
  function adConfetti() {
    try {
      if (document.body.classList.contains('noanim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      var cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, Hh = innerHeight;
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:5001;pointer-events:none';
      cv.width = W * dpr; cv.height = Hh * dpr; document.body.appendChild(cv);
      var x = cv.getContext('2d'); x.scale(dpr, dpr);
      var C = ['#f6dd96', '#f0c052', '#ffe9a8', '#fff3d0', '#e3a93c', '#ffffff', '#4fd08a'], P = [];
      var burst = function (ox, oy, n, a0, a1, sp) { for (var i = 0; i < n; i++) { var a = (a0 + Math.random() * (a1 - a0)) * Math.PI / 180, v = sp * (0.5 + Math.random() * 0.65);
        P.push({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 4 + Math.random() * 6, h: 3 + Math.random() * 4, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35,
          t: Math.random() * 6.28, vt: 0.08 + Math.random() * 0.12, c: C[(Math.random() * C.length) | 0], k: Math.random() < 0.3 ? 'dot' : Math.random() < 0.6 ? 'rib' : 'rect' }); } };
      burst(W / 2, Hh * 0.45, 80, -165, -15, 13);
      setTimeout(function () { burst(-10, Hh * 0.72, 35, -75, -35, 17); burst(W + 10, Hh * 0.72, 35, -145, -105, 17); }, 160);
      var t0 = performance.now();
      (function frame(t) {
        var el = (t - t0) / 1000; x.clearRect(0, 0, W, Hh);
        P.forEach(function (p) {
          p.vy += 0.34; p.vx *= 0.986; p.vy *= 0.986; p.x += p.vx + Math.sin(p.t) * 0.5; p.y += p.vy; p.r += p.vr; p.t += p.vt;
          x.save(); x.globalAlpha = Math.max(0, Math.min(1, 2.6 - el)); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c;
          if (p.k === 'dot') { x.beginPath(); x.arc(0, 0, p.h * 0.6, 0, 6.28); x.fill(); }
          else if (p.k === 'rib') { x.scale(1, Math.cos(p.t)); x.fillRect(-p.w, -1.4, p.w * 2, 2.8); }
          else { x.scale(Math.cos(p.t), 1); x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
          x.restore();
        });
        if (el < 2.7 && cv.isConnected) requestAnimationFrame(frame); else cv.remove();
      })(t0);
    } catch (e) {}
  }
  function minTxt(m) { m = +m || 30; return m % 60 ? m + ' ' + plural(m, 'минута', 'минуты', 'минут') : (m / 60) + ' ' + plural(m / 60, 'час', 'часа', 'часов'); }
  var ATT = { started: false };
  // уход из окна во время рекламы (реклама открыла сайт переходом) - помечаем попытку
  function adAway() { if (AD_RUN && (ATT.started || Date.now() - AD_RUN.t0 > 3000) && (document.hidden || !document.hasFocus())) AD_RUN.away = true; }
  window.addEventListener('blur', function () { setTimeout(adAway, 60); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) adAway(); });
  function adStarted() {
    if (!ATT.started) ATT.t = performance.now();   // 01.10: момент показа (первый кадр/окно сети) - для ожидания и времени просмотра
    ATT.started = true;
    if (FRAME) {
      if (window.__INS_ISOLATED_AD) window.__INS_ISOLATED_AD.signal('started');
      else parent.postMessage({kind:'started',nonce:location.hash.slice(1)},location.origin);
    }
    // Keep one loading surface beneath the player until reward/cancel: no flash of the home screen.
    if (RUNT.started || !RUNT.t0) return; RUNT.started = true;
    if (window.INS_LOG) window.INS_LOG('ads.start', { p: RUNT.p, pos: RUNT.pos, ms: Math.round(performance.now() - RUNT.t0) });
  }
  // 27.09 (п.2.1): «[object Event]» в журнале Telegram macOS = не загрузился sad.min.js; это «нет рекламы» (следующая сеть), не сбой
  function sdkSource(p) {
    switch (p.id) {
      case 'adsgram': return 'https://sad.adsgram.ai/js/sad.min.js';
      case 'gigapub': return 'https://ad.gigapub.tech/script?id=' + encodeURIComponent(p.app);
      case 'onclicka': return 'https://js.onclckvd.com/in-stream-ad-admanager/tma.js';
      case 'bitvex': return 'https://sdk.adsbitvex.com/functions/v1/ad-script?appid=' + encodeURIComponent(p.app);
      case 'richads': return 'https://richinfo.co/richpartners/telegram/js/tg-ob.js';
      case 'tads': return 'https://w.tads.me/widget.js';
      case 'monetag': return 'https://libtl.com/sdk.js';
    }
  }
  function prepareSdkScripts(providers) {
    // Fetch script bytes only. Executing an SDK (or the MyBid wrapper) can display an ad.
    var seen = {}, rows = [];
    providers.forEach(function (p) {
      var src = sdkSource(p); if (!src) return;
      var row = seen[src]; if (!row) row = seen[src] = { src: src, ids: [] };
      if (row.ids.indexOf(p.id) < 0) row.ids.push(p.id);
      if (rows.indexOf(row) < 0) rows.push(row);
    });
    return rows.map(function (row) {
      var hint = document.createElement('link');
      hint.rel = 'preload'; hint.as = 'script'; hint.href = row.src;
      hint.__insIds = row.ids.slice();
      if (typeof hint.addEventListener === 'function') {
        hint.__insReady = new Promise(function (resolve) {
          var done = false;
          function finish(ok) {
            if (done) return; done = true;
            hint.removeEventListener('load', onLoad); hint.removeEventListener('error', onError);
            resolve(ok);
          }
          function onLoad() { finish(true); }
          function onError() { finish(false); }
          hint.addEventListener('load', onLoad); hint.addEventListener('error', onError);
        });
      } else hint.__insReady = Promise.resolve(false);
      document.head.appendChild(hint);
      return hint;
    });
  }
  function loadSdk() { return window.Adsgram ? Promise.resolve() : limit(loadScript(sdkSource({id:'adsgram'})), 6000, 'script').catch(function (e) { throw (e && e.timeout) ? e : { nofill: true, timeout: 'script' }; }); }
  // 02.10 01:05 (владелец): вход по ключу из кнопки клавиатуры бота (window.INS_WK, без initData) - это тоже мини-апп в Telegram:
  // ролик по ?start=ad стартует сразу. Но сети, которые узнают человека ТОЛЬКО по initData Telegram (AdsGram - награда их сервером
  // по Telegram ID из tgWebAppData; RichAds - «Telegram ID not found»; TADS), при таком входе не ставим: награда не дойдёт.
  var WK = !!window.INS_WK && !(tg && tg.initData);
  var IN_TG = !!(tg && (tg.initData || WK));
  // 02.10 ночь (п. 1.8): вне Telegram скрипт GigaPub сам подгружает SDK RichAds (tg-ob.js), а тот каждые 1-2 мин ищет Telegram ID
  // и тратит CPU/сеть на ПК и Android. За 7 дней RichAds через GigaPub вне Telegram не дал ни одного показа (журнал: ads.start/shown
  // richads - только telegram-*). Заглушка под тем же именем до загрузки GigaPub - SDK не грузится. Это не отключение сети:
  // в Telegram всё как было. Откат: RICH_STUB_OFF=1 в .env бэкенда (/ads/config -> rich_stub_off).
  var RICH_STUB_OFF = false;
  function richStub() {
    if (IN_TG || RICH_STUB_OFF || window.TelegramAdsController) return;
    function Stub() {}
    Stub.prototype.initialize = function () {};
    Stub.prototype.triggerInterstitialBanner = Stub.prototype.triggerNativeNotification = function () { return Promise.reject({ nofill: true, why: 'stub' }); };
    Stub.prototype.addEventListener = Stub.prototype.removeEventListener = Stub.prototype.destroy = function () {};
    Stub.__insStub = true;
    window.TelegramAdsController = Stub;
  }
  function richReal() { return typeof window.TelegramAdsController === 'function' && !window.TelegramAdsController.__insStub; }
  var NEED_TG_ID = { adsgram: 1, richads: 1, tads: 1 };

  // ---- каскад сетей: по порядку, пока какая-то не покажет ролик ----
  // Каждая функция: resolve(true) — досмотрен; reject({nofill:true}) — у сети нет рекламы (пробуем следующую);
  // reject({}) — пользователь закрыл раньше времени (не засчитываем, дальше не идём).
  // предел ожидания сети: не уложилась - «нет рекламы» (с пометкой timeout в журнале), цепочка идёт дальше
  function limit(pr, ms, what) {
    return Promise.race([pr, new Promise(function (_, rej) { setTimeout(function () { rej({ nofill: true, timeout: what }); }, ms); })]);
  }
  var RUN = {
    adsgram: function (p) {
      return loadSdk().then(function () {
        if (!ctrl) ctrl = window.Adsgram.init({ blockId: p.block_id });
        // Ждём НАЧАЛА ролика не больше 15 с (нет рекламы / блок не одобрен / SDK завис) — иначе окно
        // «Идёт ролик…» висело вечно. Начавшийся ролик не ограничиваем: он сам длится 15–30 с.
        var started = false, timer = null, remaining = 8000, activeAt = 0, rejectWait;
        function pause() {
          if (activeAt) remaining = Math.max(0, remaining - (Date.now() - activeAt));
          activeAt = 0; clearTimeout(timer); timer = null;
        }
        function resume() {
          pause();
          if (started || document.hidden) return;
          activeAt = Date.now();
          timer = setTimeout(function () { pause(); if (!started) rejectWait({ nofill: true, timeout: true }); }, remaining);
        }
        function visibility() { if (document.hidden) pause(); else resume(); }
        var onStart = function () { started = true; pause(); adStarted(); };
        function cleanup() {
          pause(); document.removeEventListener('visibilitychange', visibility);
          try { ctrl.removeEventListener('onStart', onStart); } catch (x) {}
        }
        try { ctrl.addEventListener('onStart', onStart); } catch (x) {}
        var wait = new Promise(function (_, rej) { rejectWait = rej; });
        document.addEventListener('visibilitychange', visibility); resume();
        var shown;
        try { shown = Promise.resolve(ctrl.show()); } catch (error) { cleanup(); throw { nofill: true, why: 'sdk_error' }; }
        shown = shown.then(function () { return 'server'; }, function (e) {
          var d = ((e && e.description) || '').toLowerCase();
          var userClosed = !!e && !e.error && (e.state === 'playing' || e.state === 'destroy') && !/no ?ad|no fill|not found|available|often|limit/.test(d);
          throw userClosed ? { closed: true } : { nofill: true, why: d || (e && e.state) || 'error' };
        });
        // Count only visible waiting time. A hidden tab at the old one-shot
        // deadline used to leave a pending SDK promise stuck forever.
        return Promise.race([shown, wait]).finally(cleanup);
      });
    },
    // GigaPub: скрипт ad.gigapub.tech/script?id=<app>, window.showGiga() — промис выполняется после досмотра
    gigapub: function (p) {
      var src = sdkSource(p);
      richStub();
      // 26.09: без пределов зависший скрипт/showGiga держал цепочку вечно (Android: ни shown, ни fail) - скрипт 10 с, ролик 45 с
      var ready = window.showGiga ? Promise.resolve() : limit(loadScript(src), 6000, 'script');
      return ready.then(function () {
        if (typeof window.showGiga !== 'function') throw { nofill: true };
        // 29.09: при серверном подтверждении (p.pb) жетон показа уходит в GigaPub как showTag и возвращается нам в postback
        var pb = !!(p.pb && p._tok), t0 = Date.now(), pop0 = POP_OPENS, iv = null;
        // 30.09 16:40 (владелец, Mac: GigaPub/Monetag «Нажмите, чтобы получить награду -> Продолжить» досмотрен, время не начислено):
        // в приложении промис showGiga после «Продолжить» не выполнялся, через 45 с наш предел считал это «не успела» и шёл к
        // следующей сети. Теперь: окно сети было на экране (ATT.started) и прошло 20+ с - засчитываем и при пределе 45 с; открылась
        // страница рекламодателя (window.open -> браузер) после 10+ с показа - засчитываем сразу (ads.giga_pop)
        // 30.09 17:27 (журнал владельца, Mac 17:22): Monetag внутри GigaPub открывает страницу рекламодателя не через window.open,
        // а переходом, который приложение само уводит в браузер - POP_OPENS этого не видит, и награда ждала возврата и крестика
        // (28-38 с). Запасной признак: во время показа окно приложения потеряло фокус или стало скрытым (ушли в браузер)
        var away = false, chkRef = null, popped = false;
        // «ушли»: окно скрыто или фокус не у нашей страницы и не у её фреймов (нажатие внутри окна рекламы - не «ушли»:
        // document.hasFocus() остаётся true, пока фокус во вложенном фрейме)
        function gone() { var f = true; try { f = document.hasFocus(); } catch (e) {} return document.hidden || !f; }
        function onAway() { setTimeout(function () { if (Date.now() - t0 >= 3000 && gone()) away = true; }, 60); }
        function onVis() { if (document.hidden) onAway(); }
        window.addEventListener('blur', onAway); document.addEventListener('visibilitychange', onVis);
        var popDone = new Promise(function (res) {
          function chk() {
            if (!away && Date.now() - t0 >= 3000 && gone()) away = true;
            if (!popped && (POP_OPENS > pop0 || away) && Date.now() - t0 >= 10000) { popped = true;
              if (window.INS_LOG) window.INS_LOG('ads.giga_pop', { ms: Date.now() - t0, away: away && POP_OPENS <= pop0 }); res();
            }
          }
          iv = setInterval(chk, 500); chkRef = chk;
          window.addEventListener('focus', chk);   // при возвращении из браузера - сразу, не ждём замедленный таймер
        });
        var unAway = function () { window.removeEventListener('blur', onAway); document.removeEventListener('visibilitychange', onVis); if (chkRef) window.removeEventListener('focus', chkRef); };
        var show = limit(Promise.race([pb ? window.showGiga({ showTag: p._tok }) : window.showGiga(), popDone]), 45000, 'show');
        return show.then(function () { clearInterval(iv); unAway(); return pb ? 'server' : 'client'; }, function (e) {
          clearInterval(iv); unAway();
          // 29.09 (владелец, Mac: ролик GigaPub показан, а через 28 с сеть ответила «нет рекламы» - просмотр терялся): отказ после
          // 20+ секунд показа = ролик был на экране, засчитываем (событие ads.giga_late, чтобы следить за долей)
          var ms = Date.now() - t0;
          if ((!(e && e.timeout) || ATT.started) && ms >= 20000) { if (window.INS_LOG) window.INS_LOG('ads.giga_late', { ms: ms, to: !!(e && e.timeout) }); return pb ? 'server' : 'client'; }
          throw (e && e.timeout) ? e : { nofill: true };
        });
      }, function (e) { throw (e && e.timeout) ? e : { nofill: true, timeout: 'script' }; });   // скрипт не загрузился
    },
    // OnClickA TMA Rewarded video: скрипт js.onclckvd.com/in-stream-ad-admanager/tma.js,
    // window.initCdTma({ id: spot }) → show(); show() выполняется после досмотра, отказ — нет рекламы/закрыл
    onclicka: function (p) {
      var ready = window.initCdTma ? Promise.resolve() : limit(loadScript(sdkSource(p)), 6000, 'script');
      return ready.then(function () {
        if (typeof window.initCdTma !== 'function') throw { nofill: true };
        if (!window.__insOcShow) window.__insOcShow = window.initCdTma({ id: String(p.spot) });
        return window.__insOcShow;
      }).then(function (show) {
        if (typeof show !== 'function') throw { nofill: true };
        // 01.10 (журнал владельца, iPhone 30.09 23:15): окно OnClickA было на экране, а show() за 45 с так и не выполнился - мы
        // шли к следующей сети (вышло две рекламы, первая без награды). Теперь как у GigaPub: окно было на экране и прошло 20+ с -
        // засчитываем (ads.oc_late), второй рекламы нет
        var t0 = Date.now();
        return limit(show(), 45000, 'show').then(function () { return 'client'; }, function (e) {
          var ms = Date.now() - t0;
          if (ATT.started && ms >= 20000) { if (window.INS_LOG) window.INS_LOG('ads.oc_late', { ms: ms, to: !!(e && e.timeout) }); return 'client'; }
          throw (e && e.timeout) ? e : { nofill: true };
        });
      }, function () { window.__insOcShow = null; throw { nofill: true }; });
    },
    // Наш VAST-плеер (26.09): ролик на весь экран по нажатию кнопки, отчёты рекламной сети (показ, четверти,
    // досмотр) шлём сами. Засчитывается только досмотр до конца. Только в наших приложениях (app_only).
    onclickavast: function (p) { return vastPlay(p.vast).then(function () { return 'client'; }); },
    // RichAds Pre-roll (26.09): VAST тем же плеером, только в наших приложениях; XML берём через наш сервер (IP и UA зрителя)
    richvast: function (p) { return vastPlay(p.vast).then(function () { return 'client'; }); },
    // OnClickA, площадка 466136 (26.09 ночь) - только наши приложения. Видео 6152614: VAST прямо с устройства (CORS открыт для
    // vpn.insellers.su, IP человека), наш плеер в слое #ins-ad-video, засчитывается только досмотр.
    oca_video: function (p) { return vastPlay(p.vast_url, 'ins-ad-video').then(function () { return 'client'; }); },
    // 29.09: HilltopAds VAST 3.0 (зона vast-app) - тем же плеером
    hta_video: function (p) { return vastPlay(p.vast_url, 'ins-ad-video').then(function () { return 'client'; }); },
    kdm_video: function (p) { return vastPlay(p.vast_url, 'ins-ad-video').then(function () { return 'client'; }); },
    // 30.09 15:10: MyBid Video Overlay (AD Code 466617) - своя страница /ad-mybv.html во весь экран: MyBid показывает рекламу перед
    // нашим коротким роликом. Засчитываем, если реклама была на экране >= 10 с и ушла сама (или после пропуска на 30 с)
    myb_video: function () {
      return new Promise(function (resolve, reject) {
        var wrap = document.createElement('div'); wrap.id = 'ins-ad-video';
        wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000';
        var f = document.createElement('iframe'); f.src = adAsset('/ad-mybv.html?t=' + Date.now());
        f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
        f.setAttribute('allow', 'autoplay'); f.style.cssText = 'border:0;width:100%;height:100%;display:block';
        var close = document.createElement('button'); close.textContent = '✕'; close.hidden = true;
        close.style.cssText = 'position:absolute;top:calc(env(safe-area-inset-top,0px) + 12px);right:12px;background:rgba(0,0,0,.55);color:#aaa;border:1px solid #555;border-radius:50%;width:32px;height:32px;font:16px system-ui';
        wrap.appendChild(f); wrap.appendChild(close); document.body.appendChild(wrap);
        var done = false, t0 = Date.now(), cT = setTimeout(function () { close.hidden = false; }, 15000);   // запасной крестик, если реклама зависла (17:10: 15 с вместо 40)
        function end(ok, e) { if (done) return; done = true; clearTimeout(cT); clearTimeout(lim); window.removeEventListener('message', on); fadeOut(wrap); ok ? resolve('client') : reject(e); }
        var st = 0;
        function on(e) {
          if (e.source !== f.contentWindow || !e.data || !e.data.insMybv) return;
          if (e.data.ev === 'start') st = Date.now();
          if (e.data.ev === 'noad') end(false, { nofill: true });
          else if (e.data.ev === 'done') { if ((e.data.ms || 0) >= 10000) end(true); else end(false, { nofill: false, closed: true }); }
        }
        window.addEventListener('message', on);
        // 30.09 17:10 (владелец: «показывался мой логотип, крестик - и "ролик прервался"»): реклама так и не появилась - крестик
        // значит «нет рекламы» (следующая сеть, без упрёков); была на экране 30+ с - засчитываем
        close.onclick = function () {
          if (st && Date.now() - st >= 30000) end(true);
          else if (!st || Date.now() - st < 3000) end(false, { nofill: true });
          else end(false, { nofill: false, closed: true });
        };
        var lim = setTimeout(function () { end(false, { timeout: 'show' }); }, 90000);
      });
    },
    // 30.09 15:00: AdsBitvex (App ID 000470, тест). Скрипт sdk.adsbitvex.com/...?appid=, window.showadsbitvex() - полноэкранный
    // ролик с отсчётом 15 с, промис выполняется, когда человек досмотрел и закрыл; отказ - нет рекламы/ошибка
    bitvex: function (p) {
      var src = sdkSource(p);
      var ready = typeof window.showadsbitvex === 'function' ? Promise.resolve() : limit(loadScript(src), 6000, 'script');
      return ready.then(function () {
        if (typeof window.showadsbitvex !== 'function') throw { nofill: true };
        return limit(Promise.resolve(window.showadsbitvex()), 60000, 'show').then(function () { return 'client'; }, function (e) { throw (e && e.timeout) ? e : { nofill: true }; });
      }, function (e) { throw (e && e.timeout) ? e : { nofill: true, timeout: 'script' }; });
    },
    // RichAds (26.09): SDK richinfo.co/.../tg-ob.js, TelegramAdsController.initialize({pubId, appId}) один раз, затем
    // triggerInterstitialVideo(). Промис SDK выполняется по клику внутри ролика, а не по досмотру (исходник SDK на GitHub),
    // поэтому досмотр определяем сами: окно ролика появилось, и его таймер (10 с) дошёл до конца - только тогда награда.
    richads: function (p) {
      // 01.10 19:17: SDK RichAds работает только внутри Telegram - в наших приложениях (Mac/Windows/Android) не грузим его вовсе,
      // иначе tg-ob.js раз в 1-2 мин сыплет ошибку «Telegram ID not found»; сразу следующая сеть
      if (!IN_TG) return Promise.reject({ nofill: true, why: 'только в Telegram' });
      richNoAuto();
      var ready = richReal() ? Promise.resolve() : loadScript(sdkSource({id:'richads'}));
      return ready.then(function () {
        if (typeof window.TelegramAdsController !== 'function') throw { nofill: true };
        if (!window.__insRich) {
          window.__insRich = new window.TelegramAdsController();
          window.__insRich.initialize({ pubId: String(p.pub), appId: String(p.app) });
        }
        // 29.09 (менеджер RichAds: одного видео мало рекламы): видео нет - полноэкранный баннер (владелец: 30 мин за 10 с)
        return richWatch(window.__insRich).catch(function (e) {
          if (!(e && e.nofill) || typeof window.__insRich.triggerInterstitialBanner !== 'function') throw e;
          return richBanner(window.__insRich);
        });
      }, function () { throw { nofill: true }; });
    },
    // TADS (29.09, виджет FULLSCREEN): скрипт w.tads.me/widget.js, window.tads.init({widgetId, type, onShowReward,
    // onAdsNotFound}) -> контроллер, showAd(). Награда - только по onShowReward (досмотр). showAd() завершился, а
    // onShowReward не пришёл за 1,5 с - человек закрыл раньше; не загрузилось / нет рекламы - следующая сеть.
    tads: function (p) {
      var ready = (window.tads && window.tads.init) ? Promise.resolve() : limit(loadScript(sdkSource(p)), 6000, 'script');
      return ready.then(function () {
        if (!(window.tads && typeof window.tads.init === 'function')) throw { nofill: true };
        return new Promise(function (resolve, reject) {
          var done = false;
          function fin(ok, e) { if (done) return; done = true; ok ? resolve('client') : reject(e); }
          var box = document.getElementById('tads-container-' + p.widget);
          if (!box) { box = document.createElement('div'); box.id = 'tads-container-' + p.widget; document.body.appendChild(box); }
          window.__insTadsCb = {
            show: function () { fin(true); },
            none: function () { fin(false, { nofill: true, why: 'not_found' }); }
          };
          if (!window.__insTads) {
            window.__insTads = window.tads.init({ widgetId: String(p.widget), type: 'FULLSCREEN', debug: false,
              onShowReward: function () { window.__insTadsCb && window.__insTadsCb.show(); },
              onAdsNotFound: function () { window.__insTadsCb && window.__insTadsCb.none(); } });
          }
          var c = window.__insTads;
          if (!c || typeof c.showAd !== 'function') { window.__insTads = null; return fin(false, { nofill: true }); }
          setTimeout(function () { fin(false, { nofill: true, timeout: 'show' }); }, 60000);
          // когда выполняется showAd() (начало показа или закрытие) - в документации не сказано: пишем в журнал время
          // showAd и награды, по журналу уточним. Пока: после showAd ждём награду до 8 с, нет - «закрыл раньше».
          var t0 = performance.now(), lg = function (ev) { if (window.INS_LOG) window.INS_LOG('ads.tads', { ev: ev, ms: Math.round(performance.now() - t0) }); };
          window.__insTadsCb.show = function () { lg('reward'); fin(true); };
          Promise.resolve(c.showAd()).then(function () {
            lg('showAd'); adStarted();
            setTimeout(function () { fin(false, { closed: true }); }, 8000);
          }, function (e) { lg('fail'); fin(false, { nofill: true, why: String((e && e.message) || e || 'error').slice(0, 60) }); });
        });
      }, function (e) { throw (e && e.timeout) ? e : { nofill: true, timeout: 'script' }; });
    },
    monetag: function (p) {
      var fn = 'show_' + p.zone;
      var ready = window[fn] ? Promise.resolve() : loadScript(sdkSource(p), { 'data-zone': p.zone, 'data-sdk': fn });
      return ready.then(function () {
        if (!window[fn]) throw { nofill: true };
        return window[fn]().then(function () { return 'client'; }, function () { throw { nofill: true }; });
      });
    }
  };
  // Аудит 26.09: SDK RichAds после initialize() вешает на document обработчик кликов и САМ показывает видео при
  // нажатиях в мини-аппе (раз в 30 с, до 20 в сутки) - без награды, и выключить это в кабинете нельзя. Не даём ему
  // повесить такие обработчики: клик-слушатели document, поставленные из их скрипта (tg-ob.js), просто не добавляем.
  // Показ за награду (triggerInterstitialVideo) от этого не зависит - досмотр мы считаем сами (richWatch).
  function richNoAuto() {
    if (document.__insRichGuard) return;
    document.__insRichGuard = true;
    var orig = document.addEventListener;
    document.addEventListener = function (type, fn, opts) {
      if (type === 'click') {
        var st = ''; try { st = String(new Error().stack || ''); } catch (e) {}
        if (/tg-ob\.js|richinfo\.co/.test(st)) { if (window.INS_LOG && !richNoAuto.n++) window.INS_LOG('ads.rich_auto_blocked', 1); return; }
      }
      return orig.call(this, type, fn, opts);
    };
  }
  richNoAuto.n = 0;
  function richWatch(c) {
    return new Promise(function (resolve, reject) {
      var t0 = Date.now(), shownAt = 0, timerDone = false, over = false, tries = 0;
      function fin(ok, e) { if (over) return; over = true; clearInterval(iv); ok ? resolve('client') : reject(e); }
      var iv = setInterval(function () {
        var box = document.getElementById('telegram-interstitial-video-content');
        if (box && !shownAt) shownAt = Date.now();
        if (box) { var cb = box.querySelector('.telegram-interstitial-video-close-btn'); if (cb && cb.style.display === 'flex') timerDone = true; }
        // окно пропало: досмотрел (таймер) - награда; за первые 3 с - это сбой ролика, а не человек (следующая сеть)
        if (shownAt && !box) { var lived = Date.now() - shownAt; fin(timerDone || lived >= 10000, lived < 3000 ? { nofill: true } : { nofill: false, closed: true }); }   // закрыли окно ролика
        if (!shownAt && Date.now() - t0 > 15000) fin(false, { nofill: true, timeout: true });                   // ролик так и не начался
      }, 250);
      (function go() {
        c.triggerInterstitialVideo(false).then(function () {}, function (e) {
          // сразу после initialize у SDK ещё нет настроек площадки ('widget_id not initialize') - пробуем ещё пару раз
          if (/widget_id/.test(String((e && e.message) || e)) && tries++ < 3) { setTimeout(go, 1500); return; }
          if (!shownAt) fin(false, { nofill: true });
        });
      })();
    });
  }
  // 29.09: Interstitial banner RichAds. Окно баннера ищем по id (как у видео: telegram-interstitial-*), запасной вариант -
  // новый элемент страницы с interstitial/banner в id/классе. Награда - если баннер был на экране 10 с и больше
  // (закрыл после 10 с или всё ещё открыт); закрыл раньше - без награды; пропал за 1,5 с или не появился за 8 с - нет рекламы.
  function richBanner(c) {
    return new Promise(function (resolve, reject) {
      var t0 = Date.now(), shownAt = 0, el = null, over = false, before = [];
      try { before = Array.prototype.slice.call(document.body.children); } catch (x) {}
      function fin(ok, e) { if (over) return; over = true; clearInterval(iv); ok ? resolve('client') : reject(e); }
      function find() {
        var b = document.getElementById('telegram-interstitial-banner-content') ||
          document.querySelector('[id^="telegram-interstitial"]:not(#telegram-interstitial-video-content)');
        if (b) return b;
        var kids = document.body ? document.body.children : [];
        for (var i = 0; i < kids.length; i++) {
          var n = kids[i];
          if (before.indexOf(n) < 0 && n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE' &&
              /interstitial|banner|richads|rich-/i.test((n.id || '') + ' ' + (typeof n.className === 'string' ? n.className : ''))) return n;
        }
        return null;
      }
      function gone(n) { return !document.documentElement.contains(n) || n.style.display === 'none' || n.style.visibility === 'hidden'; }
      var iv = setInterval(function () {
        if (!el) {
          el = find();
          if (el) { shownAt = Date.now(); adStarted(); if (window.INS_LOG) window.INS_LOG('ads.rich_banner', { id: el.id || '', cls: String(el.className || '').slice(0, 60) }); }
        }
        if (el && gone(el)) { var lived = Date.now() - shownAt; fin(lived >= 10000, lived < 1500 ? { nofill: true } : { closed: true }); }
        else if (el && Date.now() - shownAt >= 60000) fin(true);
        if (!el && Date.now() - t0 > 8000) fin(false, { nofill: true, timeout: true });
      }, 250);
      try {
        Promise.resolve(c.triggerInterstitialBanner()).then(function () {}, function () { if (!shownAt) fin(false, { nofill: true }); });
      } catch (x) { fin(false, { nofill: true }); }
    });
  }
  // Сети (AdsGram и др.) на «нет рекламы» показывают свои окна через Telegram (showPopup/showAlert).
  // Пока идёт каскад, такие окна глушим — человек увидит одно наше сообщение, и только если рекламы нет нигде.
  function isAdMsg(t) { return /реклам|ads?\b|упс|oops|no ad|недоступ/i.test(String(t || '')); }
  // 26.09 (владелец): системное окно Telegram «Упс! В данный момент нет доступной рекламы…» всплывало и после каскада -
  // сети показывают его позже (асинхронно) или напрямую через Telegram.WebView.postEvent. Сами мы системные окна Telegram
  // не используем (у нас свои insAlert/insDialog), поэтому рекламные окна глушим ВСЕГДА и на обоих уровнях.
  function muteNetworkPopups() {}
  (function muteForever() {
    // The application installs these wrappers once. A disposable ad frame shares
    // the legacy Telegram object; wrapping it or parent.postMessage from that
    // frame leaves callbacks owned by a destroyed realm and breaks the next SDK.
    if (FRAME || !tg) return;
    var op = tg.showPopup, oa = tg.showAlert, oc = tg.showConfirm;
    if (op) tg.showPopup = function (params, cb) { if (isAdMsg(params && ((params.message || '') + ' ' + (params.title || '')))) { if (window.INS_LOG) window.INS_LOG('ads.popup_muted', String(params && params.message || '').slice(0, 80)); if (cb) setTimeout(function () { cb(''); }, 0); return; } return op.apply(tg, arguments); };
    if (oa) tg.showAlert = function (msg, cb) { if (isAdMsg(msg)) { if (window.INS_LOG) window.INS_LOG('ads.popup_muted', String(msg).slice(0, 80)); if (cb) setTimeout(cb, 0); return; } return oa.apply(tg, arguments); };
    if (oc) tg.showConfirm = function (msg, cb) { if (isAdMsg(msg)) { if (cb) setTimeout(function () { cb(false); }, 0); return; } return oc.apply(tg, arguments); };
    var wv = window.Telegram && window.Telegram.WebView;
    if (wv && wv.postEvent) {
      var pe = wv.postEvent;
      wv.postEvent = function (name, cb, data) {
        if (name === 'web_app_open_popup' && data && isAdMsg((data.message || '') + ' ' + (data.title || ''))) {
          if (window.INS_LOG) window.INS_LOG('ads.popup_muted', String(data.message || '').slice(0, 80));
          try { if (window.Telegram.WebView.receiveEvent) setTimeout(function () { window.Telegram.WebView.receiveEvent('popup_closed', {}); }, 0); } catch (x) {}
          if (typeof cb === 'function') setTimeout(function () { cb(false); }, 0);
          return;
        }
        return pe.apply(this, arguments);
      };
    }
    // 29.09 (владелец: из бота «Упс! нет доступной рекламы» всплыло, а следом пошёл ролик другой сети): SDK могут звать Telegram
    // мимо Telegram.WebView - напрямую через мост клиента (iOS/macOS/Android - TelegramWebviewProxy, Windows - external.notify,
    // веб - postMessage родителю). Глушим рекламное окно и там.
    function adPopup(type, data) {
      if (type !== 'web_app_open_popup') return false;
      try { if (typeof data === 'string') data = JSON.parse(data); } catch (x) { data = {}; }
      if (!data || !isAdMsg((data.message || '') + ' ' + (data.title || ''))) return false;
      if (window.INS_LOG) window.INS_LOG('ads.popup_muted', { via: 'bridge', m: String(data.message || '').slice(0, 60) });
      try { if (window.Telegram.WebView.receiveEvent) setTimeout(function () { window.Telegram.WebView.receiveEvent('popup_closed', {}); }, 0); } catch (x) {}
      return true;
    }
    try {
      var px = window.TelegramWebviewProxy;
      if (px && px.postEvent && !px.__insMuted) {
        var ppe = px.postEvent;
        px.postEvent = function (type, data) { if (adPopup(type, data)) return; return ppe.apply(this, arguments); };
        px.__insMuted = true;
      }
    } catch (x) {}
    try {
      var ex = window.external;
      if (ex && typeof ex.notify === 'function' && !ex.__insMuted) {
        var en = ex.notify;
        ex.notify = function (msg) { try { var o = JSON.parse(msg); if (adPopup(o.eventType, o.eventData)) return; } catch (x) {} return en.apply(this, arguments); };
        ex.__insMuted = true;
      }
    } catch (x) {}
    try {
      if (window.parent && window.parent !== window && !window.__insPmMuted) {
        var par = window.parent, ppm = par.postMessage;
        par.postMessage = function (msg) { try { var o = typeof msg === 'string' ? JSON.parse(msg) : msg; if (o && adPopup(o.eventType, o.eventData)) return; } catch (x) {} return ppm.apply(par, arguments); };
        window.__insPmMuted = true;
      }
    } catch (x) {}
  })();
  // ---------- минимальный VAST 2/3/4 плеер ----------
  function ping(urls) { (urls || []).forEach(function (u) { try { if (u) { var i = new Image(); i.src = u.trim(); } } catch (e) {} }); }
  function txt(n) { return n ? (n.textContent || '').trim() : ''; }
  async function vastLoad(url, acc, depth, scope) {
    if (depth > 4) throw { nofill: true, error: true, why: 'wrapper_depth' };
    scope = scope || { deadline: performance.now() + 8000 };
    var leftMs = scope.deadline - performance.now();
    if (scope.expired || leftMs <= 0 || (scope.signal && scope.signal.aborted)) throw { nofill: true, timeout: 'vast' };
    var ctl = new AbortController(), to, abort;
    var own = url.charAt(0) === '/';   // наш сервер (прокси VAST) - с входом приложения
    var r, body;
    try {
      // Race also limits implementations which ignore AbortSignal. One deadline
      // covers fetch, body and every wrapper; each wrapper cannot restart it.
      body = await Promise.race([Promise.resolve().then(async function () {
        r = await fetch(url, own ? { signal: ctl.signal, headers: authHeaders(), cache: 'no-store' } : { signal: ctl.signal, credentials: 'omit' });
        if (!r.ok) throw { nofill: true, error: true, why: 'http_error', status: r.status };
        if (r.status === 204) throw { nofill: true, why: 'empty_vast' };
        return r.text();
      }), new Promise(function (_, reject) {
        abort = function () { scope.expired = true; ctl.abort(); reject({ nofill: true, timeout: 'vast' }); };
        to = setTimeout(abort, leftMs);
        if (scope.signal) { scope.signal.addEventListener('abort', abort, { once: true }); if (scope.signal.aborted) abort(); }
      })]);
    } catch (e) {
      if (e && e.nofill) throw e;
      // Ошибка загрузки VAST происходит до создания/старта ролика.
      // Заготовка окна SDK не должна останавливать очередь как прерванный просмотр.
      throw { nofill: true, error: true, why: 'fetch_error', timeout: e && e.name === 'AbortError' ? 'vast' : undefined };
    } finally { clearTimeout(to); if (scope.signal && abort) scope.signal.removeEventListener('abort', abort); }
    if (scope.expired || performance.now() >= scope.deadline || (scope.signal && scope.signal.aborted)) throw { nofill: true, timeout: 'vast' };
    var x = new DOMParser().parseFromString(body, 'text/xml');
    if (x.querySelector('parsererror') || !x.documentElement || x.documentElement.localName !== 'VAST') throw { nofill: true, error: true, why: 'invalid_vast' };
    var ad = x.querySelector('Ad'); if (!ad) throw { nofill: true, why: 'empty_vast' };
    Array.prototype.forEach.call(ad.querySelectorAll('Impression'), function (n) { acc.imp.push(txt(n)); });
    Array.prototype.forEach.call(ad.querySelectorAll('Error'), function (n) { acc.err.push(txt(n)); });
    Array.prototype.forEach.call(ad.querySelectorAll('Linear Tracking, Tracking'), function (n) {
      var ev = n.getAttribute('event'); if (ev) (acc.ev[ev] = acc.ev[ev] || []).push(txt(n)); });
    Array.prototype.forEach.call(ad.querySelectorAll('ClickTracking'), function (n) { acc.clickTr.push(txt(n)); });
    var wrap = ad.querySelector('Wrapper VASTAdTagURI');
    if (wrap) return vastLoad(txt(wrap), acc, depth + 1, scope);
    var ct = ad.querySelector('Linear ClickThrough'); if (ct) acc.click = txt(ct);
    var files = Array.prototype.filter.call(ad.querySelectorAll('Linear MediaFile'), function (m) {
      return /mp4|webm/i.test(m.getAttribute('type') || '') && !/vpaid|javascript/i.test(m.getAttribute('apiFramework') || ''); });
    if (!files.length) throw { nofill: true, error: true, why: 'missing_media' };
    var decoder = document.createElement('video');
    if (typeof decoder.canPlayType === 'function') {
      files = files.filter(function (m) {
        var type = m.getAttribute('type') || '', codec = m.getAttribute('codec');
        if (codec && !/codecs\s*=/i.test(type)) type += '; codecs="' + codec + '"';
        try { return !!decoder.canPlayType(type); } catch (e) { return false; }
      });
      if (!files.length) throw { nofill: true, error: true, why: 'unsupported_media' };
    }
    files.sort(function (a, b) { return Math.abs((+a.getAttribute('width') || 640) - 720) - Math.abs((+b.getAttribute('width') || 640) - 720); });
    acc.media = txt(files[0]); return acc;
  }
  // 30.09 17:00 (владелец: «ролики очень долго»): ответ VAST (адрес ролика) запрашиваем заранее, пока человек на экране -
  // по кнопке ролик стартует сразу. Сам ответ показом не считается (показ - только событие impression при старте видео).
  // Заготовка живёт 3 мин и используется один раз
  var VPRE = {}, VSEARCH = null, VPLAY_STOP = null;
  function vastPrefetch(tag) {
    if (!tag || (VPRE[tag] && Date.now() - VPRE[tag].ts < 150000)) return;
    var acc = { imp: [], err: [], ev: {}, clickTr: [], click: '', media: '' };
    var ctl = new AbortController();
    var e = VPRE[tag] = { ts: Date.now(), acc: acc, ctl: ctl, pr: vastLoad(tag + (tag.indexOf('?') < 0 ? '?' : '&') + 'cb=' + Date.now(), acc, 0, { deadline: performance.now() + 8000, signal: ctl.signal }) };
    // Cache only the description. Video bytes belong to the selected player,
    // so unused networks must not compete with the VPN before a view starts.
    e.pr.then(function () { e.ready = true; },
              function () { if (VPRE[tag] === e) delete VPRE[tag]; });
  }
  // Prepare only VAST responses, never start SDKs, players or impression pings.
  // Results (including nofill) belong to this click, so a failed query is not
  // immediately repeated when its provider reaches the existing weighted order.
  function vastSearch(provs, budgetMs) {
    if (VSEARCH) VSEARCH.cancel();
    var ctl = new AbortController(), jobs = [];
    var hints = prepareSdkScripts(provs);
    var search = { entries: {}, preloads: {}, closed: false, deadline: performance.now() + (budgetMs || 6000), signal: ctl.signal };
    search.cancel = function () {
      if (search.closed) return; search.closed = true; ctl.abort();
      hints.forEach(function (hint) { hint.remove(); });
      Object.keys(search.entries).forEach(function (tag) { search.entries[tag].reject({ cancelled: true, closed: true }); });
    };
    hints.forEach(function (hint) {
      (hint.__insIds || []).forEach(function (id) { search.preloads[id] = hint.__insReady || Promise.resolve(false); });
    });
    // Pending background requests must not add to the click's concurrency cap.
    Object.keys(VPRE).forEach(function (tag) { var e = VPRE[tag]; if (!e.ready) { if (e.ctl) e.ctl.abort(); delete VPRE[tag]; } });
    provs.forEach(function (p) {
      var tag = p.vast_url || p.vast; if (!tag || search.entries[tag]) return;
      var pre = VPRE[tag]; delete VPRE[tag];
      var e = search.entries[tag] = {};
      e.pr = new Promise(function (resolve, reject) { e.resolve = resolve; e.reject = reject; });
      e.pr.catch(function () {});
      if (pre && pre.ready && Date.now() - pre.ts < 150000) e.resolve(pre.acc);
      else jobs.push({ tag: tag, entry: e });
    });
    jobs.forEach(async function (job) {
      var acc = { imp: [], err: [], ev: {}, clickTr: [], click: '', media: '' };
      try {
        await vastLoad(job.tag + (job.tag.indexOf('?') < 0 ? '?' : '&') + 'cb=' + Date.now(), acc, 0, search);
        if (!search.closed) job.entry.resolve(acc);
      } catch (e) { job.entry.reject(e); }
    });
    return search;
  }
  // 02.10 (владелец, Mac: ролик HilltopAds оборвался через 8 с - «нет рекламы»): ролик упал в первые секунды (ошибка видео,
  // не человек закрыл) - один раз сразу берём свежий ролик той же сети (заранее загруженный мог устареть)
  function vastPlay(tag, layerId) {
    var run = { closed: false, stop: null };
    var abort = function (e) { run.closed = true; if (run.stop) run.stop(e); };
    VPLAY_STOP = abort;
    var hadPre = !(VSEARCH && VSEARCH.entries[tag]) && !!(VPRE[tag] && Date.now() - VPRE[tag].ts < 180000);
    return vastPlay1(tag, layerId, run).catch(function (e) {
      if (run.closed || !e || !e.nofill || e.closed || e.retried || !(hadPre || e.midplay)) throw e;   // пустой ответ сети - сразу следующая сеть
      if (window.INS_LOG) window.INS_LOG('ads.vast_retry', { why: e.why || 'nofill' });
      if (e.midplay && VSEARCH) delete VSEARCH.entries[tag];   // actual media failure needs a fresh creative
      return vastPlay1(tag, layerId, run).catch(function (e2) { if (e2 && typeof e2 === 'object') e2.retried = true; throw e2; });
    }).then(function (v) { if (VPLAY_STOP === abort) VPLAY_STOP = null; return v; }, function (e) { if (VPLAY_STOP === abort) VPLAY_STOP = null; throw e; });
  }
  function vastPlay1(tag, layerId, run) {
    run = run || {};
    var search = VSEARCH && VSEARCH.entries[tag] ? VSEARCH : null;
    var pre = VPRE[tag]; delete VPRE[tag];
    var fresh = pre && Date.now() - pre.ts < 180000;
    var acc = fresh ? pre.acc : { imp: [], err: [], ev: {}, clickTr: [], click: '', media: '' };
    var got = search ? search.entries[tag].pr.then(function (ready) { acc = ready; }) : fresh ? pre.pr.catch(function () { acc = { imp: [], err: [], ev: {}, clickTr: [], click: '', media: '' }; return vastLoad(tag + (tag.indexOf('?') < 0 ? '?' : '&') + 'cb=' + Date.now(), acc, 0); })
                    : vastLoad(tag + (tag.indexOf('?') < 0 ? '?' : '&') + 'cb=' + Date.now(), acc, 0);
    if (fresh && window.INS_LOG) window.INS_LOG('ads.vast_pre', { age: Math.round((Date.now() - pre.ts) / 1000) });
    return got.then(function () {
      if (run.closed || (search && search.closed)) throw { cancelled: true, closed: true };
      return new Promise(function (resolve, reject) {
        var wrap = document.createElement('div'); if (layerId) wrap.id = layerId;
        wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000;display:flex;align-items:center;justify-content:center';
        var sharedLoading = !!VSEARCH;
        if (sharedLoading) wrap.style.visibility = 'hidden';
        var v = document.createElement('video');
        v.setAttribute('playsinline', ''); v.muted = true; v.autoplay = true; v.preload = 'auto'; v.fetchPriority = 'high'; v.src = acc.media;
        v.style.cssText = 'max-width:100%;max-height:100%;width:100%';
        // 30.09 (владелец, Android: «неровный плеер - красиво кнопочки и чтобы всё ровно»): верхняя строка в одну линию -
        // слева надпись (не переносится, при нехватке места - многоточие), справа три кнопки одной высоты 36 px;
        // под строкой - тонкая золотая полоска до награды
        var BTN = 'box-sizing:border-box;height:36px;min-width:36px;display:inline-flex;align-items:center;justify-content:center;gap:6px;' +
                  'padding:0 11px;border-radius:18px;background:rgba(0,0,0,.6);border:1px solid rgba(243,213,138,.45);color:#f3d58a;' +
                  'font:600 12.5px/1 system-ui,-apple-system,Roboto,sans-serif;white-space:nowrap;flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent';
        var SV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none"/>';
        var ICO_OFF = SV + '<path d="M17 9l5 6M22 9l-5 6"/></svg>', ICO_ON = SV + '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
        var bar = document.createElement('div');
        bar.style.cssText = 'position:absolute;top:0;left:0;right:0;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 14px;' +
                            'display:flex;align-items:center;gap:6px;background:linear-gradient(rgba(0,0,0,.7),rgba(0,0,0,0))';
        var left = document.createElement('span'); left.textContent = 'Реклама';
        left.style.cssText = BTN + ';flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;justify-content:flex-start;cursor:default;margin-right:auto';
        var snd = document.createElement('button'); snd.innerHTML = ICO_OFF; snd.setAttribute('aria-label', 'Звук');
        snd.style.cssText = BTN + ';padding:0';
        // 30.09 04:03 (владелец, iPhone: «ролик за награду увёл на другой сайт и не засчитан»): раньше ЛЮБОЕ касание ролика открывало
        // сайт рекламодателя (по журналу: HilltopAds VAST, окно закрыто через 16 с, награды нет). Теперь касание ролика ничего не
        // открывает; на сайт - только отдельная кнопка «Сайт ↗» в верхней строке, переход пишется в журнал (ads.click)
        var site = document.createElement('button'); site.textContent = 'Сайт ↗';
        site.style.cssText = BTN;
        if ((window.innerWidth || 400) < 350) { site.textContent = '↗'; site.style.padding = '0'; site.setAttribute('aria-label', 'Сайт'); }   // узкий экран - круглая кнопка
        var close = document.createElement('button'); close.textContent = '✕'; close.setAttribute('aria-label', 'Закрыть');
        close.style.cssText = BTN + ';padding:0;color:#ddd;border-color:rgba(255,255,255,.35);font-size:16px;transition:color .5s,border-color .5s,background .5s,box-shadow .5s';
        var prog = document.createElement('div');
        prog.style.cssText = 'position:absolute;left:12px;right:12px;bottom:6px;height:2px;border-radius:1px;background:rgba(243,213,138,.18);overflow:hidden';
        var progF = document.createElement('div');
        progF.style.cssText = 'height:100%;width:0;background:#f3d58a;transition:width .3s linear';
        prog.appendChild(progF);
        bar.appendChild(left); bar.appendChild(snd); bar.appendChild(site); bar.appendChild(close); bar.appendChild(prog);
        wrap.appendChild(v); wrap.appendChild(bar); document.body.appendChild(wrap);
        var fired = {}, done = false;
        function fire(ev) { if (!fired[ev]) { fired[ev] = 1; ping(acc.ev[ev]); } }
        run.stop = function (e) { end(false, e); };
        function end(ok, e) { if (done) return; done = true; run.stop = null; clearInterval(stallIv); clearTimeout(startTo); document.removeEventListener('visibilitychange', visibleAgain); v.onplaying = v.ontimeupdate = v.onended = v.onerror = null; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (x) {} fadeOut(wrap); ok ? resolve() : reject(e || { nofill: false }); }
        snd.onclick = function (e) { e.stopPropagation(); v.muted = !v.muted; snd.innerHTML = v.muted ? ICO_OFF : ICO_ON; if (!v.muted) fire('unmute'); };
        close.onclick = function (e) {
          e.stopPropagation(); fire('close'); fire('skip');
          var d = v.duration || 0;
          if (d > 0 && maxT >= Math.min(REWARD_S, d * 0.75)) { end(true); return; }   // досмотрел до награды - засчитываем
          end(false, { nofill: false, closed: true });
        };
        site.style.display = acc.click ? 'inline-flex' : 'none';   // hidden не работает при заданном display
        site.onclick = function (e) {
          e.stopPropagation(); if (!acc.click) return; ping(acc.clickTr);
          if (window.INS_LOG) window.INS_LOG('ads.click', { p: RUNT.p || '', t: Math.round(v.currentTime || 0) });
          try { NATIVE && NATIVE.openExternal ? NATIVE.openExternal(acc.click) : (IN_TG && tg.openLink ? tg.openLink(acc.click) : window.open(acc.click, '_blank')); } catch (x) {}
        };
        v.onclick = function (e) { e.stopPropagation(); };
        var loadPct = function () { try { var d = v.duration || 0, b = v.buffered; if (!Number.isFinite(d) || d <= 0 || !b.length) return null; return Math.max(0, Math.min(99, Math.round(b.end(b.length - 1) / d * 100))); } catch (e) { return null; } };
        v.onprogress = function () { if (sharedLoading || fired.impression) return; var p = loadPct(); if (p != null) left.textContent = 'Реклама · ' + p + '%'; };
        v.onplaying = function () {
          wrap.style.visibility = '';
          // 26.09 ночь (владелец): «не видео» (нет картинки - только звук/пустышка) не засчитываем и сразу идём к следующей сети
          if (!v.videoWidth) { setTimeout(function () { if (!done && !v.videoWidth) { if (window.INS_LOG) window.INS_LOG('ads.not_video', { why: 'no_video_track' }); end(false, { nofill: true }); } }, 1500); }
          adStarted(); if (!fired.impression) { lastTu = Date.now(); fired.impression = 1; ping(acc.imp); } fire('creativeView'); fire('start'); };
        var maxT = 0, lastTu = Date.now();
        function visibleAgain() { lastTu = Date.now(); }
        document.addEventListener('visibilitychange', visibleAgain);
        // 29.09 (владелец, Mac: досмотрел ролик - времени не прибавили, потом «роликов нет»): ролик, который человек
        // фактически посмотрел (>= 75% или >= 15 с), засчитываем, даже если плеер/сеть ошиблись в конце или видео застыло
        function watched() { var d = v.duration || 0; return maxT >= 15 || (d > 0 && maxT / d >= 0.75); }
        var stallIv = setInterval(function () {   // 02.10 (аудит B): таймер снимается сам, когда ролик закончен (раньше жил до перезагрузки)
          if (done) { clearInterval(stallIv); return; }
          if (document.hidden || !fired.impression) return;
          var stalledFor = Date.now() - lastTu;
          if (watched() && stalledFor > 6000) { if (window.INS_LOG) window.INS_LOG('ads.vast_stall_ok', { t: Math.round(maxT), d: Math.round(v.duration || 0) }); fire('complete'); end(true); }
          else if (!watched() && stalledFor > 15000) {
            if (window.INS_LOG) window.INS_LOG('ads.vast_stall', { t: Math.round(maxT), d: Math.round(v.duration || 0), stall_ms: stalledFor });
            ping(acc.err.map(function (u) { return u.replace('[ERRORCODE]', '402'); }));
            end(false, { nofill: true, timeout: 'media_stall', midplay: true });
          }
        }, 2000);
        v.ontimeupdate = function () {
          var d = v.duration || 0, t = v.currentTime; if (!d) return;
          if (t > maxT) { maxT = t; lastTu = Date.now(); }
          // 30.09 16:35 (владелец: «как так - реклама 90 секунд?»): длинный ролик не надо досматривать целиком - награда
          // после REWARD_S секунд (или 75% короткого), дальше крестик закрывает с наградой
          var need = Math.min(REWARD_S, d * 0.75);
          left.textContent = maxT >= need ? '✓ Награда получена' : 'Награда через ' + Math.max(1, Math.ceil(need - maxT)) + ' с';
          progF.style.width = Math.min(100, maxT / need * 100) + '%';
          if (maxT >= need && !left.dataset.ok) { left.dataset.ok = 1;
            // 02.10 02:14 (владелец): награда получена - «Награда получена» и крестик золотые, как наши кнопки, с бликом при появлении
            left.classList.add('ad-gold'); close.classList.add('ad-gold'); buzz(); }
          if (t / d >= 0.25) fire('firstQuartile'); if (t / d >= 0.5) fire('midpoint'); if (t / d >= 0.75) fire('thirdQuartile');
        };
        v.onended = function () {
          if ((v.duration || 0) < 5) { if (window.INS_LOG) window.INS_LOG('ads.not_video', { why: 'short', d: v.duration || 0 }); end(false, { nofill: true }); return; }
          fire('complete'); end(true); };
        v.onerror = function () {
          if (watched()) { if (window.INS_LOG) window.INS_LOG('ads.vast_err_ok', { t: Math.round(maxT), d: Math.round(v.duration || 0) }); fire('complete'); end(true); return; }
          ping(acc.err.map(function (u) { return u.replace('[ERRORCODE]', '405'); })); end(false, { nofill: true, midplay: !!fired.impression }); };
        var startTo = setTimeout(function () { if (!done && !fired.impression) { ping(acc.err.map(function (u) { return u.replace('[ERRORCODE]', '402'); })); end(false, { nofill: true }); } }, 8000);
        var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
      });
    });
  }
  // 27.09 (владелец, Mac): «откройте страницу партнёра» - а потом сразу обычный ролик. Причины: 1) в приложении на ПК
  // окно WebView не открывает window.open (страница не открывалась вовсе) 2) скрипт сети запоминал нашу обёртку
  // window.open от ПЕРВОГО показа, и на втором показе открытие не замечалось -> «сеть ничего не открыла» -> следующая сеть.
  // Теперь обёртка одна на всё время (счётчик открытий), в приложении страница открывается через NATIVE.openExternal,
  // а открытием считаем и уход фокуса из нашего окна.
  // 30.09 23:17 (владелец, iPhone: «две рекламы; реклама, где надо переходить на сайт, - убрать, сеть оставить; по одной рекламе
  // за нажатие; быстрее»): память устройства
  //  - ins_ad_redir: сети, чья реклама уводила на сайт (открыла страницу / увела окно / перезагрузила мини-апп) - на этом устройстве
  //    7 дней идут в КОНЕЦ очереди: сначала все сети с роликом и крестиком, эта - только если у остальных нет рекламы;
  //  - ins_ad_slow: сети, чей ролик появился позже срока старта (мы уже запустили следующую - вышло две рекламы) - в следующий раз
  //    ждём их до 20 с, а не бросаем;
  //  - ins_ad_nav (сеанс): реклама увела страницу мини-аппа на сайт (Telegram перезагружает мини-апп) - после возврата начисляем
  //    по сохранённому жетону, вторую рекламу не запускаем
  function memGet(k) { try { var o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function memSet(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) {} }
  // 02.10 (владелец, Mac: «реклама не запускается»): сеть без рекламы на ЭТОМ устройстве 3 раза подряд за сутки (скрипт не загрузился,
  // не стартовала, «нет рекламы») - в конец очереди, пока снова не покажет (на Mac AdsGram/TAds не грузятся - по 6 с ожидания каждая)
  function deadGet() { var o = memGet('ins_ad_dead'), now = Date.now(), r = {}; Object.keys(o).forEach(function (k) { var x = o[k]; if (x && now - x.t < 86400000) r[k] = x.n; }); return r; }
  function deadMark(pid, ok) { var o = memGet('ins_ad_dead'); if (ok) delete o[pid]; else { var x = o[pid] && Date.now() - o[pid].t < 86400000 ? o[pid] : { n: 0 }; o[pid] = { n: x.n + 1, t: Date.now() }; } memSet('ins_ad_dead', o); }
  function redirMap() { var o = memGet('ins_ad_redir'), now = Date.now(), r = {}; Object.keys(o).forEach(function (k) { if (now - o[k] < 7 * 86400000) r[k] = o[k]; }); return r; }
  function markRedirect(pid, soft) {
    if (!pid || pid === 'adsgram') return;
    if (soft) {   // только уход из окна (человек мог сам свернуть Telegram во время ролика) - считаем после второго раза за 7 дней
      var a = memGet('ins_ad_away'), now = Date.now(), l = (a[pid] || []).filter(function (t) { return now - t < 7 * 86400000; });
      l.push(now); a[pid] = l.slice(-5); memSet('ins_ad_away', a);
      if (window.INS_LOG) window.INS_LOG('ads.away_mark', { p: pid, n: l.length });
      if (l.length < 2) return;
    }
    var o = redirMap(); if (!o[pid] && window.INS_LOG) window.INS_LOG('ads.redirect_mark', { p: pid, soft: !!soft }); o[pid] = Date.now(); memSet('ins_ad_redir', o);
  }
  function slowMap() { var o = memGet('ins_ad_slow'), now = Date.now(), r = {}; Object.keys(o).forEach(function (k) { if (now - (o[k].ts || 0) < 3 * 86400000) r[k] = o[k].ms; }); return r; }
  function markSlow(pid, ms) { var o = memGet('ins_ad_slow'); o[pid] = { ms: Math.min(20000, Math.max(ms || 20000, (o[pid] && o[pid].ms) || 0)), ts: Date.now() }; memSet('ins_ad_slow', o); if (window.INS_LOG) window.INS_LOG('ads.slow_mark', { p: pid, ms: o[pid].ms }); }
  var AD_RUN = null;   // текущая попытка: {p, tok, t0, away}
  window.addEventListener('pagehide', function () {
    if (!AD_RUN || !(ATT.started || Date.now() - AD_RUN.t0 > 3000)) return;
    try { sessionStorage.setItem('ins_ad_nav', JSON.stringify({ p: AD_RUN.p, tok: AD_RUN.tok, t0: AD_RUN.t0, ts: Date.now() })); } catch (e) {}
    markRedirect(AD_RUN.p);
  });
  function resumeAfterNav() {
    var st = null; try { st = JSON.parse(sessionStorage.getItem('ins_ad_nav') || 'null'); sessionStorage.removeItem('ins_ad_nav'); } catch (e) {}
    if (!st || !st.p || Date.now() - st.ts > 10 * 60000) return;
    if (window.INS_LOG) window.INS_LOG('ads.resume_nav', { p: st.p, ms: Date.now() - st.t0 });
    if (!st.tok || Date.now() - st.t0 < 10000) return;
    fetch('/api/ads/client-view', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()), body: JSON.stringify({ provider: st.p, token: st.tok }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        document.dispatchEvent(new CustomEvent('ins:me-reload'));
        if (d && d.granted) celebrate('Вам начислено +' + minTxt(window.__insAdMinutes));
      }).catch(function () {});
  }
  var POP_OPENS = 0, POP_WO = window.open;
  window.open = function (u) {
    var w = null;
    try { w = POP_WO.apply(window, arguments); } catch (e) {}
    if (!w && u && NATIVE && NATIVE.openExternal) { try { NATIVE.openExternal(String(u)); w = true; } catch (e) {} }
    if (w) { POP_OPENS++; if (window.INS_LOG) window.INS_LOG('ads.pop_open', { native: w === true }); }
    return w === true ? null : w;
  };
  // 27.09 (п.2.1): Telegram на Mac/Windows/Linux/вебе - сетям Telegram там почти нечего показать; серверный VAST (tg_desk) - и тут
  var TG_DESK = IN_TG && /^(macos|tdesktop|weba|webk|web|unigram)$/.test((tg && tg.platform) || '');
  function playable(p) { return RUN[p.id] && !(WK && NEED_TG_ID[p.id]) && (!p.tg_only || IN_TG) && (!p.app_only || (!!NATIVE && !IN_TG) || (p.tg_desk && TG_DESK)); }
  var START_MS = 5000, REWARD_S = 30;   // 19.12: 5 с на запуск одной сети; общий поиск ограничен 12 с ниже   // 30.09: награда за VAST-ролик - после 30 с просмотра (длинные бывают 60-120 с)
  function startWatch(id, ms, exact) {
    var attempt=ATT;
    return new Promise(function(_,reject){
      setTimeout(function(){ if(!attempt.started)reject({nofill:true,timeout:'start',p:id}); }, exact || Math.max(1,+ms||START_MS));
    });
  }
  // 01.10 (логи рекламы, шаг 1): цепочка на каждое нажатие с номером rid - ad.att (каждая сеть: чем кончилась, ожидание,
  // время просмотра, ушёл ли из приложения, открылось ли окно сайта), ad.req (итог нажатия), ad.reward (начислил ли сервер),
  // ad.leave (закрыл/свернул приложение в первую минуту после рекламы). Прежние ads.* не меняются - на них считаются веса.
  var AFTER = null;
  function adLog(ev, d) { if (window.INS_LOG) window.INS_LOG(ev, d); }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden || !AFTER) return;
    var ms = Date.now() - AFTER.t; if (ms < 60000) adLog('ad.leave', { rid: AFTER.rid, p: AFTER.p, ms: ms }); AFTER = null;
  });
  function attRes(e) {
    if (!e) return 'error'; if (e.cancelled) return 'cancel'; if (e.closed) return 'closed';
    if (e.timeout === 'script') return 'script'; if (e.timeout === 'start') return 'start'; if (e.timeout) return 'show'; if (e.error) return 'error'; if (e.nofill) return 'nofill'; return 'error';
  }
  var AD_FLOW = 0;
  function adFlow(on) {
    AD_FLOW = Math.max(0, AD_FLOW + (on ? 1 : -1));
    if (document.body && document.body.classList)
      document.body.classList.toggle('ins-ad-flow', AD_FLOW > 0);
  }
  async function showNext(src) {
    adFlow(true);
    try {
      muteNetworkPopups(true); waitOn();
      var rid = Math.random().toString(36).slice(2, 10), t0 = performance.now();
      RUNT.rid = rid; RUNT.tries = 0; RUNT.wait = null; RUNT.win = ''; RUNT.first = '';
      var fin = function (res) {
        adLog('ad.req', { rid: rid, src: src || '', res: res, p: RUNT.win, first: RUNT.first || undefined, tries: RUNT.tries, wait: RUNT.wait, ms: Math.round(performance.now() - t0) });
      };
      try { var w = await showNextInner(rid); fin('ok'); return w; }
      catch (e) { fin(e && e.cancelled ? 'cancel' : e && e.closed ? 'closed' : e && e.nofill ? 'nofill' : 'error'); waitOff(); throw e; }
      finally { if (VSEARCH) VSEARCH.cancel(); VSEARCH = null; if (!(waitEl && waitEl.__chk)) waitOff(); CANCEL = null; setTimeout(function () { muteNetworkPopups(false); }, 1500); }
    } finally { adFlow(false); }
  }
  function parallelNumber(value, fallback, low, high) {
    value = Number(value); if (!Number.isFinite(value)) value = fallback;
    return Math.max(low, Math.min(high, Math.round(value)));
  }
  // Prepare only response/script bytes in parallel. The first ready provider in
  // server revenue order is returned; no SDK or player is opened for losers.
  async function prepareParallel(provs, settings, cancelP) {
    settings = settings || {};
    var total = parallelNumber(settings.total_ms, 3000, 800, 12000);
    var wait = Math.min(total, parallelNumber(settings.ready_wait_ms, 1200, 250, 5000));
    var limit = parallelNumber(settings.max_checks, 6, 1, 10);
    var candidates = provs.slice(0, limit), started = performance.now();
    var search = VSEARCH = vastSearch(candidates, total);
    var states = candidates.map(function (p, index) {
      var tag = p.vast_url || p.vast;
      var kind = tag ? 'vast' : search.preloads[p.id] ? 'preload' : 'local';
      var job;
      if (kind === 'vast') job = search.entries[tag] ? search.entries[tag].pr : Promise.reject({ nofill: true });
      else if (kind === 'preload') job = search.preloads[p.id];
      else job = Promise.resolve(true);
      var st = { p: p, index: index, tag: tag, kind: kind, ready: false, acc: null };
      st.done = Promise.resolve(job).then(function (value) {
        if (kind === 'preload' && value === false) throw { nofill: true };
        if (kind === 'vast') st.acc = value;
        st.ready = true; return st;
      }, function () { return st; });
      return st;
    });
    var all = Promise.all(states.map(function (st) { return st.done; }));
    await Promise.race([all, sleep(wait), cancelP]);
    var ready = states.filter(function (st) { return st.ready; });
    if (!ready.length) {
      var left = total - (performance.now() - started);
      if (left > 0) await Promise.race([all, sleep(left), cancelP]);
      ready = states.filter(function (st) { return st.ready; });
    }
    if (search.closed) throw { cancelled: true, closed: true };
    ready.forEach(function (st) {
      if (st.kind !== 'vast') return;
      VPRE[st.tag] = { ts: Date.now(), acc: st.acc, ready: true, pr: Promise.resolve(st.acc) };
    });
    // Abort unfinished requests and remove preload links. Completed bytes stay
    // in the browser cache, but no losing SDK is executed or shown.
    search.cancel();
    if (VSEARCH === search) VSEARCH = null;
    return ready.map(function (st) { return st.p; });
  }
  async function showNextInner(rid) {
    var provs = ((cfg && cfg.providers) || []).filter(playable);
    var parallel = !!(cfg && cfg.parallel && cfg.parallel.enabled);
    var failures = { empty: 0, timeout: 0, error: 0 };
    // 26.09 ночь: порядок сетей для ЭТОЙ платформы - по доле показов за 3 суток (сервер, cfg.scores); равные - как в ADS_ORDER
    // 26.09 ночь (владелец): РОТАЦИЯ - на каждый показ сеть выбирается случайно с весом (доход на 1000 запросов на этой
    // платформе, сервер пересчитывает раз в сутки; каждой не меньше 10%); не отдала ролик - сразу следующая по весу
    var wt = (cfg && cfg.weights && cfg.weights[PLAT]) || {};
    // 29.09 вечер: сеть, которой ещё нет в таблице весов (новая), - в проверку (3%), а не наравне с платящими
    var dflt = Object.keys(wt).length ? 0.03 : Math.max(0.1, 1 / Math.max(1, provs.length)), pool = provs.slice(), ord = [];
    function wOf(p) { return wt[p.id] != null ? wt[p.id] : dflt; }
    while (pool.length) {
      var tot = 0; pool.forEach(function (p) { tot += wOf(p); });
      var r = Math.random() * tot, k = 0;
      for (; k < pool.length - 1; k++) { r -= wOf(pool[k]); if (r <= 0) break; }
      ord.push(pool.splice(k, 1)[0]);
    }
    provs = ord;
    var paidFirst = prioritizePaid(provs, cfg);
    // 30.09 23:17 (владелец): сети, чья реклама на этом устройстве уводила на сайт, - в конец очереди (сначала ролики с крестиком)
    var RED = redirMap(), SLOW = slowMap();
    if (Object.keys(RED).length) {
      var demoted = provs.filter(function (p) { return RED[p.id]; });
      // 02.10 (владелец, Mac: «реклама не запускается»): сеть, уводившая на сайт, уходит в конец - но только за сетями, у которых
      // на этой платформе реклама реально есть (вес по заполнению >= 0,1). Иначе единственная живая сеть (на Mac - ролик HilltopAds)
      // стояла после восьми пустых, и человек ждал 35 с до «роликов нет»
      var FILL = function (p) { return wOf(p) >= 0.1; };
      if (demoted.length && demoted.length < provs.length) {
        var rest = provs.filter(function (p) { return !RED[p.id]; });
        provs = rest.filter(FILL).concat(demoted.filter(FILL), rest.filter(function (p) { return !FILL(p); }), demoted.filter(function (p) { return !FILL(p); }));
        if (window.INS_LOG) window.INS_LOG('ads.demote_redirect', { p: demoted.map(function (p) { return p.id; }), keep: demoted.filter(FILL).map(function (p) { return p.id; }) });
      }
    }
    var DEAD = deadGet(), dd = provs.filter(function (p) { return (DEAD[p.id] || 0) >= 3; });
    if (dd.length && dd.length < provs.length) {
      provs = provs.filter(function (p) { return (DEAD[p.id] || 0) < 3; }).concat(dd);
      if (window.INS_LOG) window.INS_LOG('ads.demote_dead', { p: dd.map(function (p) { return p.id; }) });
    }
    // 01.10 (владелец 30.09 23:45): сети из cfg.last (GigaPub - уводит на сайт) - всегда в самом конце, после всех роликов с крестиком
    var LAST = (cfg && cfg.last) || [];
    if (!parallel && LAST.length) {
      var tailP = provs.filter(function (p) { return LAST.indexOf(p.id) >= 0; });
      if (tailP.length && tailP.length < provs.length) provs = provs.filter(function (p) { return LAST.indexOf(p.id) < 0; }).concat(tailP);
    }
    // 01.10 17:40 (владелец, «да»): cfg.first {сеть: доля} - только в мини-аппе в Telegram: на эту долю нажатий сеть первой (GigaPub -
    // набрать показы для рекламодателей); увела на этом устройстве на сайт (RED, 7 дней) - не первой; старт ждём cfg.first_ms (5 с)
    var FIRST = (parallel || paidFirst) ? {} : (cfg && cfg.first) || {}, firstId = '';   // 01.10 18:00 (владелец): везде, где сеть работает - Telegram и наши приложения
    Object.keys(FIRST).some(function (id) {
      if (RED[id] || (DEAD[id] || 0) >= 3 || !(Math.random() < +FIRST[id])) return false;
      var fp = provs.filter(function (p) { return p.id === id; })[0]; if (!fp) return false;
      provs = [fp].concat(provs.filter(function (p) { return p !== fp; })); firstId = id; return true;
    });
    // 29.09 вечер (владелец): очередь - только по деньгам (веса сервера: 85% - платящим по доходу на 1000 запросов, 15% - проверка).
    // AdsGram первым - пока он лучший (сейчас ~85% запросов в Telegram); прежние жёсткие «AdsGram первым» и «OnClickA VAST первым на ПК»
    // (27.09 п.2.3) заменены этим правилом.
    if (window.INS_LOG) window.INS_LOG('ads.pick', { order: provs.map(function (p) { return p.id; }), first: firstId || undefined });
    RUNT = { t0: performance.now(), pos: 0, p: '', started: false, rid: rid, tries: 0, wait: null, win: '', first: firstId };
    // The whole commercial search is capped at 12 seconds. Each placement gets
    // at most its own 5-second startup window; fast no-fill still advances immediately.
    var searchEnd = performance.now() + Math.min(12000, START_MS * Math.max(1, provs.length));
    var retried = {}, cancelled = false, cancelP = new Promise(function (_, rej) { CANCEL = function () { cancelled = true; if(SDK_CONTEXT)SDK_CONTEXT.stop(); if(HOUSE_PLAYER)HOUSE_PLAYER.stop(); if (VSEARCH) VSEARCH.cancel(); if (VPLAY_STOP) VPLAY_STOP({ cancelled: true, closed: true }); rej({ cancelled: true, closed: true }); }; });
    cancelP.catch(function () {});
    if (parallel) {
      // The server configuration is the kill switch: ADS_PARALLEL=0 keeps the
      // legacy sequential waterfall below completely unchanged.
      provs = await prepareParallel(provs, cfg.parallel, cancelP);
      if (cancelled) throw { cancelled: true, closed: true };
      // Candidates are already prepared. Give only those one bounded activation
      // window; when none were ready, the house video starts immediately.
      searchEnd = performance.now() + Math.min(START_MS, Math.max(1800, parallelNumber(cfg.parallel.total_ms, 3000, 800, 12000)));
    } else {
      VSEARCH = vastSearch(provs);
    }
    for (var i = 0; i < provs.length; i++) {
      var remaining=searchEnd-performance.now(); if(remaining<=0)break;
      // Give this placement at most five seconds, including token acquisition.
      var budget = Math.min(START_MS, remaining);
      var attemptEnd = performance.now() + budget;
      var p = provs[i], tok = null, tp = performance.now();
      RUNT.pos = i + 1; RUNT.p = p.id; RUNT.tries++;
      waitOn();   // пустой плеер предыдущей сети мог уже убрать заставку
      if (p.id !== 'adsgram') { try { tok = (await boundedPost('/api/ads/start', null, Math.min(2000,attemptEnd-performance.now()), cancelP)).token; } catch(e) { if(cancelled)throw e; failures.timeout++;adLog('ad.att',{rid:rid,p:p.id,pos:i+1,res:'token_error'});continue; } }
      p._tok = tok;
      try {
        if (cancelled) throw { cancelled: true, closed: true };
        // 30.09 16:30 (владелец: «очень долго»): ролик должен НАЧАТЬСЯ за START_MS - иначе сеть пропускаем. Начало = событие сети
        // или появление её полноэкранного окна/фрейма (для сетей без события «начался»)
        ATT = { started: false };
        // 30.09 17:00: сервер для сетей, пустых на этой платформе (заполнение < 3% за сутки), передаёт wait_ms 2500 - ждём их меньше
        // 30.09 17:05 (владелец: «на Mac снова не начислилось»): ролик сети, которую мы уже пропустили по сроку старта, мог
        // всё-таки показаться позже и быть досмотренным - такой досмотр засчитываем (late), а не теряем
        var pop0 = POP_OPENS; AD_RUN = { p: p.id, tok: tok, t0: Date.now(), away: false };
        var isVast=!!(p.vast||p.vast_url);
        var runP;
        if(isVast)runP=RUN[p.id](p);
        else { SDK_CONTEXT=window.INS_AD_CONTEXT(p,adStarted);runP=SDK_CONTEXT.promise; }
        // A promoted first network must leave time for the remaining waterfall.
        // Do not let its configured first_ms budget be silently ignored.
        // Historical low fill cannot prove that a new SDK/media load fits in 2.5s.
        var networkWait = Math.max(1, Math.min(START_MS, attemptEnd - performance.now()));
        if (i === 0 && p.id === firstId && provs.length > 1) networkWait = Math.min(networkWait, Math.max(500, Math.min(5000, +cfg.first_ms || 5000)));
        var untilStart=networkWait;
        var how;
        try { how=await Promise.race([runP,cancelP,startWatch(p.id,untilStart,untilStart)]); }
        catch(e) { if(SDK_CONTEXT)SDK_CONTEXT.stop(e);if(isVast&&VPLAY_STOP)VPLAY_STOP(e);throw e; }
        finally { SDK_CONTEXT=null; }
        adStarted();   // сеть без события «начался» (GigaPub, OnClickA, RichAds) - засчитываем по окончании
        if (POP_OPENS > pop0) markRedirect(p.id); else if (AD_RUN && AD_RUN.away) markRedirect(p.id, true);   // реклама с переходом на сайт - в конец очереди на этом устройстве
        var aw = !!(AD_RUN && AD_RUN.away), pp = POP_OPENS > pop0, tn = performance.now();
        AD_RUN = null;
        if (window.INS_LOG) window.INS_LOG('ads.shown', p.id);
        RUNT.win = p.id; if (RUNT.wait == null && ATT.t) RUNT.wait = Math.round(ATT.t - RUNT.t0);
        deadMark(p.id, true);
        adLog('ad.att', { rid: rid, p: p.id, pos: i + 1, res: 'ok', how: how, ms: Math.round(tn - tp), imp: ATT.t ? Math.round(ATT.t - tp) : null,
          watch: ATT.t ? Math.round(tn - ATT.t) : null, away: aw || undefined, pop: pp || undefined, fst: (i === 0 && p.id === firstId) ? 1 : undefined, tun: retried[p.id] ? 1 : undefined });
        AFTER = { rid: rid, p: p.id, t: Date.now() };
        checking();   // 18:25: тёмная заставка сразу по окончании рекламы, ещё до ответа сервера (без вспышки приложения)
        if (how === 'client' && tok) {
          // ролик досмотрен - сбой связи при отправке не повод идти к следующей сети; не подтвердится - скажет проверка в gate()
          RUNT.rewardState = receiptState(await confirmClientView(p.id, tok));
        }
        return p.id;
      } catch (e) {
        if (e && e.confirmation) { adLog('ads.cv_err', { p: p.id, reason: e.reason, status: e.status }); throw e; }
        // 26.09: дальше не идём, ТОЛЬКО если человек сам закрыл ролик раньше времени. Любая техническая ошибка сети
        // (не загрузился скрипт/VAST, ошибка видео, сбой SDK) - следующая сеть; раньше это было «Ролик прервался»
        var closed = !!(e && e.closed);
        if (!closed) failures[e && e.timeout ? 'timeout' : e && e.error ? 'error' : e && e.nofill ? 'empty' : 'error']++;
        if (e && e.nofill && !e.cancelled) deadMark(p.id, false);
        if (POP_OPENS > pop0) markRedirect(p.id); else if (AD_RUN && AD_RUN.away) markRedirect(p.id, true);
        var aw2 = !!(AD_RUN && AD_RUN.away), pp2 = POP_OPENS > pop0, tf = performance.now();
        if (RUNT.wait == null && ATT.t) RUNT.wait = Math.round(ATT.t - RUNT.t0);
        adLog('ad.att', { rid: rid, p: p.id, pos: i + 1, res: attRes(e), ms: Math.round(tf - tp), imp: ATT.t ? Math.round(ATT.t - tp) : null,
          watch: ATT.t ? Math.round(tf - ATT.t) : null, away: aw2 || undefined, pop: pp2 || undefined, fst: (i === 0 && p.id === firstId) ? 1 : undefined, tun: retried[p.id] ? 1 : undefined,
          err: e && !e.nofill && !e.closed && !e.timeout ? String(e.message || (e.type ? 'event:' + e.type : e)).slice(0, 80) : undefined });
        AD_RUN = null;
        if (window.INS_LOG) window.INS_LOG('ads.fail', { p: p.id, pos: i + 1, ms: Math.round(performance.now() - tp), timeout: (e && e.timeout) || undefined, nofill: !!(e && e.nofill), closed: closed, started: !!ATT.started, reason: e && /^(http_error|fetch_error|invalid_vast|empty_vast|wrapper_depth|missing_media|unsupported_media)$/.test(e.why) ? e.why : undefined, status: e && e.why === 'http_error' && Number.isInteger(e.status) && e.status >= 100 && e.status <= 599 ? e.status : undefined, err: e && !e.nofill && !closed ? String(e.message || (e.type ? 'event:' + e.type : e)).slice(0, 120) : undefined });
        if (closed || cancelled) throw e;   // закрыл раньше / отменил поиск крестиком — не засчитываем
        // 30.09 23:17 (владелец): одна реклама за нажатие - если окно сети уже было на экране и она сорвалась, вторую не запускаем
        // 02.10 01:15: «нет рекламы» меньше чем через 2 с после появления окна (у GigaPub мелькает окно-заготовка ещё до ответа) - это не
        // начавшийся ролик: идём к следующей сети. Настоящий ролик, который сорвался, по-прежнему останавливает очередь (одна реклама).
        // 02.10 02:00 (владелец «да»): сеть ответила «нет рекламы» - ролика не было, сколько бы ни висело её окно (OnClickA ставит
        // тёмный плеер и ждёт до 5 с) - следующая сеть. Останавливаемся только если настоящий ролик начался и сорвался (ошибка видео).
        var flash = !!(e && e.nofill && !e.closed);
        if (flash && window.INS_LOG) window.INS_LOG('ads.flash_nofill', { p: p.id, ms: Math.round(performance.now() - ATT.t) });
        if (ATT.started && !flash) { if (window.INS_LOG) window.INS_LOG('ads.one_lock', { p: p.id }); throw { closed: true, nofill: false, started: true, tech: true }; }   // 02.10: tech - сорвалась сеть, а не человек
        // не загрузилась (скрипт/ролик/ошибка сети) - повторяем эту же сеть через туннель, один раз
        var loadFail = e && (e.timeout === 'script' || (!e.nofill && !e.timeout));
        if (loadFail && !retried[p.id] && tunAdd(p.id)) {
          retried[p.id] = 1;
          if (window.INS_LOG) window.INS_LOG('ads.via_tunnel', { p: p.id, pos: i + 1 });
          await sleep(300);   // замена прокси WebView применяется асинхронно
          provs.push(p);
        }
      }
    }
    if(cancelled)throw {cancelled:true,closed:true};
    if(cfg && cfg.house && window.INS_HOUSE_VIDEO){
      adLog('ads.house_fallback', {rid:rid, empty:failures.empty, timeout:failures.timeout, error:failures.error});
      if(VSEARCH)VSEARCH.cancel();if(VPLAY_STOP)VPLAY_STOP({cancelled:true});
      RUNT.p='house';HOUSE_PLAYER=window.INS_HOUSE_VIDEO(cfg.house,authHeaders(),{sharedLoading:true,checking:checking});
      try { RUNT.rewardState=receiptState(await HOUSE_PLAYER.promise);RUNT.win='house';checking();return 'house'; }
      finally {HOUSE_PLAYER=null;}
    }
    throw { nofill: true, failures: failures };
  }

  function prioritizePaid(list, config) {
    var ranked = config && config.priority && config.priority[PLAT];
    if (!Array.isArray(ranked)) return false;
    function rank(p) {
      var index = ranked.indexOf(p.id);
      return index < 0 ? ranked.length : index;
    }
    list.sort(function (a,b) { return rank(a) - rank(b); });
    return !!list.length && rank(list[0]) < ranked.length;
  }
  function boundedPost(path,body,ms,cancelP) {
    var ctl=new AbortController(),timer;
    var timeout=new Promise(function(_,reject){timer=setTimeout(function(){ctl.abort();reject({nofill:true,timeout:'request'});},ms);});
    var job=fetch(path,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},authHeaders()),body:body?JSON.stringify(body):undefined,signal:ctl.signal})
      .then(async function(r){var d=await r.json();if(!r.ok)throw {nofill:true,error:true};return d;});
    return Promise.race([job,cancelP,timeout]).finally(function(){clearTimeout(timer);ctl.abort();});
  }
  if(FRAME){
    var nonce=location.hash.slice(1), launched=false;
    function signal(kind,data){
      if(window.__INS_ISOLATED_AD)window.__INS_ISOLATED_AD.signal(kind,data);
      else parent.postMessage(Object.assign({kind:kind,nonce:nonce},data||{}),location.origin);
    }
    document.addEventListener('playing',adStarted,true);
    var observer=new MutationObserver(function(list){list.forEach(function(m){[].forEach.call(m.addedNodes,function(n){
      var frames=n.tagName==='IFRAME'?[n]:n.querySelectorAll?[].slice.call(n.querySelectorAll('iframe')):[];
      frames.forEach(function(f){var r=f.getBoundingClientRect();if(r.width*r.height>innerWidth*innerHeight*.35&&f.src&&!/about:blank|pxl|pixel/i.test(f.src))adStarted();});
    });});});observer.observe(document.body,{childList:true,subtree:true});
    function runProvider(p){
      if(launched)return;launched=true;RUNT={t0:performance.now(),p:p.id,pos:1,started:false};
      Promise.resolve().then(function(){
        if(p.id==='richads'&&p._preview==='banner') {
          return (richReal()?Promise.resolve():loadScript(sdkSource({id:'richads'}))).then(function(){
            richNoAuto();
            if(!window.__insRich){window.__insRich=new window.TelegramAdsController();window.__insRich.initialize({pubId:String(p.pub),appId:String(p.app)});}
            if(typeof window.__insRich.triggerInterstitialBanner!=='function')throw {nofill:true};
            return richBanner(window.__insRich);
          });
        }
        return RUN[p.id](p);
      }).then(function(how){signal('done',{how:how});},function(e){
        signal('error',{error:{closed:!!(e&&e.closed),nofill:!!(e&&e.nofill),error:!!(e&&e.error),timeout:e&&e.timeout?'network':undefined}});
      });
    }
    if(window.__INS_ISOLATED_AD)window.__INS_ISOLATED_AD.ready(runProvider);
    else {
      window.addEventListener('message',function(e){
        if(e.origin!==location.origin||e.source!==parent||!e.data||e.data.nonce!==nonce||e.data.kind!=='run')return;
        runProvider(e.data.provider);
      });signal('ready');
    }
    return;
  }

  /* --- панель --- */
  var sh = document.createElement('div');
  sh.className = 'sheet sheet-ads';
  sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body" id="ad-body"></div></div>';
  document.body.appendChild(sh);
  sh.querySelector('.sheet-bg').addEventListener('click', function () { if (!busy) sh.classList.remove('is-open'); });

  function dots(n, need) {
    var h = '<div class="ad-dots">';
    for (var i = 0; i < need; i++) h += '<span class="' + (i < n ? 'is-done' : i === n ? 'is-next' : '') + '"><i></i></span>';
    return h + '</div>';
  }
  // длительность начисления из API: minutes (25.09: 1 ролик = 30 минут), у старых ответов - hours
  function dur(st) {
    var m = st.minutes || (st.hours || 1) * 60;
    return m % 60 ? m + ' ' + plural(m, 'минута', 'минуты', 'минут') : (m / 60) + ' ' + plural(m / 60, 'час', 'часа', 'часов');
  }
  function render(st, msg) {
    var need = st.need || 1, n = Math.min(st.views || 0, need);
    var h = '<div class="sheet-title">БЕСПЛАТНЫЙ VPN</div>' +
      '<p class="sheet-text">Посмотрите ' + (need > 1 ? need + ' ' + plural(need, 'ролик', 'ролика', 'роликов') + ' подряд' : 'ролик') + ' - VPN будет работать ещё ' + dur(st) + '.</p>' +
      dots(n, need) +
      '<div class="ad-count"><b>' + n + '</b><span>из ' + need + '</span></div>' +
      (msg ? '<p class="ad-msg">' + msg + '</p>' : '') +
      '<button class="gold-btn ad-play" id="ad-play" type="button"><span>' + (busy ? 'ИДЁТ РОЛИК…' : 'СМОТРЕТЬ РОЛИК ' + (n + 1) + ' ИЗ ' + need) + '</span></button>' +
      '<button class="ad-buy" id="ad-buy" type="button">Без рекламы - оформить подписку</button>';
    $('ad-body').innerHTML = h;
    $('ad-play').disabled = busy;
    $('ad-play').addEventListener('click', play);
    $('ad-buy').addEventListener('click', function () { sh.classList.remove('is-open'); document.dispatchEvent(new CustomEvent('ins:tariffs')); });
  }
  function done(st) {
    $('ad-body').innerHTML = '<div class="paid-mark ad-mark"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg></div>' +
      '<div class="sheet-title">+' + dur(st.last_grant || st).toUpperCase() + '</div>' +
      '<p class="sheet-text">Спасибо! Время начислено - ключ продлится в течение минуты. Бот напишет, когда бесплатное время закончится.</p>' +
      '<button class="gold-btn" id="ad-more" type="button"><span>ЕЩЁ ' + dur(st).toUpperCase() + '</span></button>' +
      '<button class="ad-buy" id="ad-buy2" type="button">Без рекламы - оформить подписку</button>';
    $('ad-more').addEventListener('click', function () { render({ views: 0, need: st.need, hours: st.hours, minutes: st.minutes }); });
    $('ad-buy2').addEventListener('click', function () { sh.classList.remove('is-open'); document.dispatchEvent(new CustomEvent('ins:tariffs')); });
  }

  function newGrant(st, before, since) {
    var g = st && st.last_grant;
    if (!g) return false;
    if (before.last_grant !== undefined) return !before.last_grant || g.id > before.last_grant.id;
    return g.ts > since || st.receiptGrantId === g.id;
  }
  function announceGrant(st, before, prevEnd) {
    var key = 'ins-ad-presented-grant', g = st.last_grant, last = 0;
    try { last = Number(sessionStorage.getItem(key)) || 0; } catch (e) {}
    if (g.id <= last) { celebrate('Просмотр засчитан'); return false; }
    try { sessionStorage.setItem(key, String(g.id)); } catch (e) {}
    // Without the pre-view state, refresh the authoritative expiry instead of adding locally.
    if (before.last_grant !== undefined) markUntil(st, prevEnd);
    celebrate('Вам начислено +' + dur(g));
    return true;
  }

  async function play() {
    if (busy) return;
    busy = true; haptic('medium');
    var before;
    try { before = await api('/api/ads/state'); } catch (e) { before = { views: 0, need: 3 }; }
    var prevEnd = window.__insAccessEnd ? window.__insAccessEnd() : 0;
    var since = Math.floor(Date.now() / 1000);
    render(before);
    try {
      await showNext('panel');
    } catch (e) {
      busy = false;
      if (e && e.cancelled) { render(before); return; }   // отменил крестиком - без сообщений
      render(before, e && e.house ? e.message : e && e.nofill ? 'Сейчас нет доступной рекламы. Попробуйте через минуту.' : e && e.tech ? 'Рекламная сеть оборвала ролик - это не Ваша ошибка. Попробуйте ещё раз.' : 'Ролик закрыли раньше конца - минуты не начислены.');
      return;
    }
    var confirmed = RUNT.rewardState;
    if (confirmed) {
      busy = false;
      var fresh = newGrant(confirmed, before, since);
      if (!fresh) celebrate('Просмотр засчитан');
      if (fresh && announceGrant(confirmed, before, prevEnd)) done(confirmed);
      else render(confirmed, 'Просмотр засчитан.');
      refreshBtn(confirmed); document.dispatchEvent(new CustomEvent('ins:me-reload'));
      return;
    }
    // досмотр подтверждает сервер AdsGram - ждём колбэк
    var st = before, tg0 = Date.now();
    for (var i = 0; i < 10; i++) {
      if (i) await sleep(i < 3 ? 700 : 1500);
      try { st = await api('/api/ads/state'); } catch (e) { continue; }
      if (newGrant(st, before, since)) { adLog('ad.reward', { rid: RUNT.rid, p: RUNT.win, ok: 1, ms: Date.now() - tg0 }); busy = false; announceGrant(st, before, prevEnd); done(st); refreshBtn(st); document.dispatchEvent(new CustomEvent('ins:me-reload')); return; }
      if (st.views > before.views) break;
    }
    adLog('ad.reward', { rid: RUNT.rid, p: RUNT.win, ok: st.views > before.views ? 1 : 0, part: st.views > before.views ? 1 : undefined, ms: Date.now() - tg0 });
    busy = false;
    waitOff();
    render(st, st.views > before.views ? '' : 'Просмотр засчитывается - если счётчик не обновился, откройте панель заново.');
    refreshBtn(st);
  }

  function refreshBtn(st) {
    var left = (st.need || 3) - (st.views || 0);
    $('ad-cta-n').textContent = left + ' ' + plural(left, 'ролик', 'ролика', 'роликов');
  }

  function open() {
    haptic('light');
    render({ views: cfg.views, need: cfg.need, hours: cfg.hours, minutes: cfg.minutes });
    sh.classList.add('is-open');
    if (applyCfg.warm) applyCfg.warm(true);
    // SDKs load only in their disposable playback context. Executing a preload
    // here grants the vendor a persistent copy in the authenticated document.
  }
  btn.addEventListener('click', open);
  document.addEventListener('ins:freehour', function () {
    if (!(cfg && cfg.enabled)) return;
    gate().then(function (ok) { if (ok && window.__insAfterAd) window.__insAfterAd(); });
  });

  // Реклама прямо на кнопке «Подключить» / щите (25.09): отдельной кнопки «Бесплатный час» нет.
  // Один ролик → доступ (сколько — решает сервер, ADS_PER_HOUR/ADS_HOURS). Промис: true — засчитано.
  // Одна плашка на все сообщения (26.09): выезжает сверху, как плашка обновления; новое сообщение плавно сменяет
  // текст в той же плашке (без наложения), через 2,6 с после последнего - плавно уезжает вверх.
  var tEl = null, tHide = null;
  function toast(t, sticky) {
    clearTimeout(tHide);
    if (!tEl || !tEl.isConnected) {
      tEl = document.createElement('div'); tEl.className = 'ad-toast';
      tEl.innerHTML = '<span class="upd-dot"></span><span class="at-t"></span>';
      document.body.appendChild(tEl);
      tEl.querySelector('.at-t').textContent = t;
      void tEl.offsetWidth; tEl.classList.add('is-on');
    } else {
      var tx = tEl.querySelector('.at-t');
      tEl.classList.add('is-on');
      tx.classList.add('is-out');
      setTimeout(function () { tx.textContent = t; tx.classList.remove('is-out'); }, 220);
    }
    if (!sticky) tHide = setTimeout(function () {
      var el = tEl; if (!el) return; el.classList.remove('is-on');
      setTimeout(function () { if (el === tEl && !el.classList.contains('is-on')) { el.remove(); tEl = null; } }, 600);
    }, 2600);
  }
  function markUntil(st, prevEnd) {
    var g = st && st.last_grant; if (!g || !g.ts) return;
    // 26.09 (владелец): оставалось 4 мин + ролик = 34, а не сначала 29 и потом 34 - сервер прибавляет к остатку,
    // так же считаем и на месте (prevEnd - конец доступа до ролика, только при новом начислении)
    var base = Math.max(+g.ts, +prevEnd || 0);
    window.__insAdUntil = base + (+g.minutes || (+g.hours || 1) * 60) * 60;
    window.__insAdTs = +g.ts;
  }
  function unavailableText(e, inApp) {
    var f = e && e.failures;
    var text = 'Ни одна из доступных здесь сетей не предоставила ролик.';
    if (f && (f.timeout || f.error)) text += ' Некоторые сети не ответили или вернули ошибку загрузки.';
    text += ' Попробуйте ещё раз через минуту.';
    if (inApp) text += ' Можно посмотреть ролик в Telegram — доступ появится и здесь.';
    return text;
  }
  async function gate() {
    if (busy) return false;
    busy = true; haptic('medium');
    var before;
    try { before = await api('/api/ads/state',1500); } catch (e) { before = {}; }
    if (before.can_watch === false) { busy = false; window.insAlert(rewardBlockedMessage(before)); return false; }
    var prevEnd = window.__insAccessEnd ? window.__insAccessEnd() : 0;
    var since = Math.floor(Date.now() / 1000);
    try { await showNext('gate'); }
    catch (e) {
      busy = false;
      if (e && e.confirmation) { waitOff(); adLog('ad.reward', { rid: RUNT.rid, p: RUNT.win, ok: 0, reason: e.reason }); window.insAlert(e.message); return false; }
      if (e && e.cancelled) return false;   // отменил крестиком - без сообщений
      if(e && e.house){window.insDialog({title:'НАШ РОЛИК НЕ ЗАГРУЗИЛСЯ',text:e.message,close:true,ok:false,cancel:false});return false;}
      if (e && e.nofill) {
        // 26.09: в наших приложениях рекламных сетей меньше (AdsGram работает только в Telegram) - если здесь роликов
        // нет, предлагаем посмотреть ролик в Telegram: доступ общий на аккаунт, минуты придут и сюда
        var inApp = !IN_TG && NATIVE && NATIVE.openExternal;
        window.insDialog({ title: e.failures && (e.failures.timeout || e.failures.error) ? 'РОЛИК НЕ ЗАГРУЗИЛСЯ' : 'РЕКЛАМЫ ПОКА НЕТ', close: true, ok: false, cancel: false,
          text: unavailableText(e, inApp),
          // 26.09 (владелец): «ролик в Telegram» и «пригласить друга» рядом, ниже - широкая «Оформить подписку» с неоновым свечением
          buttons: (inApp ? [{ t: 'Смотреть ролик в Telegram', v: 'tg' }, { t: 'Пригласить друга', v: 'ref' }] : [{ t: 'Пригласить друга', v: 'ref', cls: 'is-wide' }])
            .concat([{ t: 'Оформить подписку', v: 'buy', cls: 'is-wide is-neon' }]) })
          .then(function (v) {
            if (v === 'tg') { if (window.INS_LOG) window.INS_LOG('ads.to_tg', 1); document.dispatchEvent(new CustomEvent('ins:ad-to-tg')); try { NATIVE.openExternal('https://t.me/insellers_vpn_bot?startapp=ad'); } catch (x) {} setTimeout(function () { document.dispatchEvent(new CustomEvent('ins:me-reload')); }, 45000); }
            else if (v === 'buy') document.dispatchEvent(new CustomEvent('ins:tariffs')); else if (v === 'ref') document.dispatchEvent(new CustomEvent('ins:ref'));
          });
      } else {
        // 02.10 00:18 (владелец: «что за ерунда»): раньше одна фраза на всё - «Ролик прервался - досмотрите до конца, чтобы
        // подключиться», даже когда ролик оборвала сама рекламная сеть и даже у тех, кто уже подключён. Теперь по причине.
        var tech = !!(e && e.tech);
        if (window.INS_LOG) window.INS_LOG('ads.interrupt_msg', { tech: tech });
        window.insDialog({ title: tech ? 'РОЛИК НЕ ДОИГРАЛ' : 'РОЛИК ЗАКРЫТ', close: true, ok: false, cancel: false,
          text: tech ? 'Рекламная сеть оборвала ролик - это не Ваша ошибка. Попробуйте ещё раз.' : 'Ролик закрыли раньше конца - минуты не начислены.',
          buttons: [{ t: tech ? 'Ещё раз' : 'Смотреть заново', v: 'again', cls: 'is-wide' }] })
          .then(function (v) { if (v === 'again') setTimeout(gate, 250); });
      }
      return false;
    }
    // 26.09: ждём подтверждение до ~35 с (колбэк сети бывает небыстрым) и всегда говорим человеку, что происходит -
    // раньше после ролика могло не быть вообще ничего
    checking();   // 30.09 17:08: по центру вместо полоски сверху
    // 30.09 17:23 (владелец, Mac: реклама открыла страницу в браузере, после крестика награда приходит с опозданием):
    // 1) пока окно приложения скрыто (человек в браузере), таймеры WebView замедлены - время ожидания не тратим, а при
    //    возвращении в приложение проверяем сразу; 2) не успели за ~36 с видимого ожидания - ждём ещё до 3 мин в фоне и,
    //    когда подтверждение придёт, так же показываем «Вам начислено» по центру (раньше - только молча обновляли статус)
    function isNew(st) { return newGrant(st, before, since); }
    function granted(st) {
      announceGrant(st, before, prevEnd);
      document.dispatchEvent(new CustomEvent('ins:me-reload'));   // статус и срок на главной - сразу
    }
    if (RUNT.rewardState) {
      var confirmed = RUNT.rewardState;
      busy = false;
      if (isNew(confirmed)) granted(confirmed);
      else { celebrate('Просмотр засчитан'); document.dispatchEvent(new CustomEvent('ins:me-reload')); }
      adLog('ad.reward', { rid: RUNT.rid, p: RUNT.win, ok: 1, receipt: 1 });
      return true;
    }
    var seen = 0, t0 = Date.now(), n = 0;
    while (seen < 36000 && Date.now() - t0 < 600000) {
      if (n) { var ts = Date.now(); await wake(n < 8 ? 400 : 1500); if (!document.hidden) seen += Math.min(Date.now() - ts, 1500); }
      n++;
      if (document.hidden) continue;
      var st; try { st = await api('/api/ads/state'); } catch (e) { continue; }
      if (isNew(st)) { if (window.INS_LOG) window.INS_LOG('ads.grant_ms', { ms: Date.now() - t0 }); adLog('ad.reward', { rid: RUNT.rid, p: RUNT.win, ok: 1, ms: Date.now() - t0 }); busy = false; granted(st); return true; }
      if (st.views > (before.views || 0)) { adLog('ad.reward', { rid: RUNT.rid, p: RUNT.win, ok: 1, part: 1, ms: Date.now() - t0 }); busy = false; celebrate('Ролик засчитан'); document.dispatchEvent(new CustomEvent('ins:me-reload')); return true; }
    }
    busy = false;
    if (tEl) { var te = tEl; te.classList.remove('is-on'); setTimeout(function () { if (te === tEl) { te.remove(); tEl = null; } }, 600); }
    waitOff();
    if (window.INS_LOG) window.INS_LOG('ads.no_grant', { views: before.views || 0, ms: Date.now() - t0 });
    var rid0 = RUNT.rid, p0 = RUNT.win; adLog('ad.reward', { rid: rid0, p: p0, ok: 0, ms: Date.now() - t0 });
    window.insAlert('Подтверждение просмотра пока не получено. Продолжаем проверку в фоне. Повторно смотреть ролик сейчас не нужно.');
    (async function () {   // фоновое ожидание подтверждения сети - до 3 минут
      var end = Date.now() + 180000;
      while (Date.now() < end && !busy) {
        await wake(3000); if (document.hidden) continue;
        var s2; try { s2 = await api('/api/ads/state'); } catch (e) { continue; }
        if (isNew(s2)) { if (window.INS_LOG) window.INS_LOG('ads.grant_late', { ms: Date.now() - t0 }); adLog('ad.reward', { rid: rid0, p: p0, ok: 1, late: 1, ms: Date.now() - t0 }); granted(s2); return; }
      }
      document.dispatchEvent(new CustomEvent('ins:me-reload'));
    })();
    return false;
  }

  function applyCfg(c) {
    RICH_STUB_OFF = !!(c && c.rich_stub_off);
    cfg = c; window.__insAdsPaid = !!c.paid;
    if (!c.enabled || (!c.house && !(c.providers || []).some(playable))) { window.__insAdsOn = false; return false; }   // платный / нет сетей
    window.__insAdsOn = true; window.__insAdGate = gate; markUntil(c);
    window.__insAdMinutes = c.minutes || (c.hours ? c.hours * 60 : 30);
    if (!applyCfg._resumed) { applyCfg._resumed = true; setTimeout(resumeAfterNav, 300); }
    if (window.__insRenderSub) setTimeout(window.__insRenderSub, 0);   // строка «+30 мин за ролик» у бесплатных
    tunInit();   // приложение: хосты сетей, не открывающихся напрямую - через туннель ДО предзагрузки
    // 26.09: SDK сетей - заранее, в фоне (не по нажатию): к нажатию скрипты уже загружены. RichAds и Monetag (libtl)
    // заранее не грузим - их SDK сами показывают рекламу при загрузке.
    // 30.09 17:00: заранее - ответы VAST двух первых по весу VAST-сетей этой платформы (не MyBid: его ролик стартует сам)
    var warmN = 0;
    function vastWarm(explicit) {
      if (cfg !== c || !c.enabled || document.hidden || VSEARCH || warmN >= 6) return;   // не больше 6 заготовок за сеанс - лишние запросы сети не любят
      if (!explicit && window.__insHasAccess && window.__insHasAccess()) return;   // платным рекламу не показываем
      warmN++;
      var wt = (c.weights && c.weights[PLAT]) || {};
      var warm = (c.providers || []).filter(playable).filter(function (p) { return p.vast_url || p.vast; })
        .sort(function (a, b) { return (wt[b.id] || 0) - (wt[a.id] || 0); });
      prioritizePaid(warm, c);
      warm.slice(0, 2)
        .forEach(function (p) { vastPrefetch(p.vast_url || p.vast); });
    }
    applyCfg.warm = vastWarm;
    setTimeout(vastWarm, 900);
    if (window.__insVastWarmT) clearInterval(window.__insVastWarmT);   // 02.10 (аудит B): один интервал прогрева, а не новый при каждом applyCfg
    window.__insVastWarmT = setInterval(vastWarm, 150000);
    return true;
  }
  // 29.09: проверка сетей из админки (владелец платный - обычный каскад ему рекламу не показывает). Без награды и без
  // записи просмотра. mode 'banner' - сразу баннер RichAds. Результат: 'ok' | 'nofill' | 'closed' | текст ошибки.
  async function housePreview() {
    if(busy)return 'Уже идёт просмотр';
    if(!window.INS_HOUSE_VIDEO)return 'Плеер ещё не загрузился';
    busy=true;
    try{
      var house=(cfg&&cfg.house)||{url:'/media/house-v4.mp4',low_url:'/media/house-v3.mp4'};HOUSE_PLAYER=window.INS_HOUSE_VIDEO({url:adAsset(house.url),low_url:adAsset(house.low_url)},authHeaders(),{checking:checking});
      var result=await HOUSE_PLAYER.promise;
      if(!result.granted)return 'Просмотр не подтверждён';
      celebrate('Вам начислено +30 минут');document.dispatchEvent(new CustomEvent('ins:me-reload'));return 'ok';
    }catch(e){waitOff();return e&&e.cancelled?'closed':e&&e.message?e.message:'Не удалось подтвердить просмотр';}
    finally{HOUSE_PLAYER=null;busy=false;}
  }
  window.INS_ADTEST = function (id, mode) {
    return api('/api/admin/ads/providers').then(function (d) {
      var p = (d.providers || []).filter(function (x) { return x.id === id; })[0];
      if (!p) return 'сеть выключена на сервере';
      if(id==='house')return housePreview();
      if (!playable(p)) {   // 01.10 (владелец): говорим, где именно сеть работает и где открыто сейчас
        var ua = navigator.userAgent || '', here = IN_TG ? 'Telegram' : !NATIVE ? 'браузере' : /Android/i.test(ua) ? 'приложении на Android' : /Mac/i.test(ua) ? 'приложении на Mac' : /Win/i.test(ua) ? 'приложении на Windows' : 'приложении';
        if (p.tg_only && !IN_TG) return 'эта сеть показывает рекламу только внутри Telegram, а сейчас панель открыта в ' + here + '. Проверьте в Telegram';
        if (p.app_only && IN_TG) return 'эта сеть работает только в наших приложениях (Android, Mac, Windows), а сейчас панель открыта в Telegram';
        return 'эта сеть не работает в ' + here;
      }
      if(busy)return 'Уже идёт просмотр';
      RUNT = { t0: performance.now(), pos: 1, p: id, started: false };
      busy=true;ATT={started:false};
      var preview=null,previewStop=null,run=Promise.resolve().then(function(){
        if(p.vast||p.vast_url){var playing=RUN[id](p);previewStop=VPLAY_STOP;return playing;}
        preview=window.INS_AD_CONTEXT(Object.assign({},p,{_preview:mode==='banner'?'banner':'video'}),adStarted);
        return preview.promise;
      });
      if (window.INS_LOG) window.INS_LOG('ads.admintest', { p: id, mode: mode || '' });
      return limit(run,65000,'preview').then(function () { return 'ok'; }, function (e) {
        return e && e.closed ? 'closed' : (e && e.nofill ? 'nofill' + (e.timeout ? ' (' + e.timeout + ')' : '') + (e.why ? ': ' + e.why : '') : String((e && e.message) || e));
      }).finally(function(){
        try{if(preview)preview.stop();if(previewStop)previewStop({cancelled:true,closed:true});}
        finally{busy=false;}
      });
    });
  };
  // пришли из приложения «посмотреть ролик» (t.me/insellers_vpn_bot?startapp=ad) - сразу окно «Как получить доступ»
  var fromApp = false; try { fromApp = IN_TG && window.insStart && window.insStart() === 'ad'; } catch (e) {}
  // 26.09: конфиг рекламы перечитываем, когда человек открывает «Как получить доступ» (доступ могли убрать или он
  // кончился после открытия - раньше кнопка так и оставалась «СКОРО» до перезапуска)
  window.__insAdsRefresh = function () { return api('/api/ads/config').then(applyCfg).catch(function () { return !!window.__insAdsOn; }); };
  api('/api/ads/config').then(function (c) {
    var on = applyCfg(c);
    if (fromApp && window.INS_LOG) window.INS_LOG('ads.from_app', { on: !!on });   // 27.09 (п.2.2): считаем переходы из приложений
    // 02.10 02:00 (владелец «да»): с кнопки «Бесплатно за ролик» - сразу ролик (затемнение «Загружаем…»), без окна «Как получить доступ»;
    if (on && fromApp) { setTimeout(function () {
      if (window.INS_LOG) { window.INS_LOG('access.pick', 'ads'); window.INS_LOG('ads.autostart', 'direct'); }
      gate().then(function (ok) { if (ok && window.__insAfterAd) window.__insAfterAd(); });   // нет рекламы - gate сам покажет «РЕКЛАМЫ ПОКА НЕТ»
    }, 900); return; }
    if (on && fromApp) setTimeout(function () {
      document.dispatchEvent(new CustomEvent('ins:access'));
      // 29.09 (владелец): из бота «Включить интернет на 30 минут» - сразу ролик; не запустился без нажатия - кнопка остаётся
      setTimeout(function () { var b = document.getElementById('acc-ads'); if (b && !b.disabled) { if (window.INS_LOG) window.INS_LOG('ads.autostart', 1); b.click(); } }, 700);
    }, 900);
  }).catch(function () {});
})();
