(function () {
  'use strict';
  // 29.09 (владелец): вкладка «Помощь» - любой человек описывает поломку, прикладывает скриншоты (до 3), приложение само
  // добавляет данные о связи. Всё уходит владельцу в Telegram (/api/app/feedback). Вход не обязателен.
  var $ = function (id) { return document.getElementById(id); };
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var N = window.InsellersNative || null;
  var H = {}; if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  else if (N && N.getToken) { try { var t = N.getToken(); if (t) H['X-App-Token'] = t; } catch (e) {} }
  var MAX = 3, shots = [];
  var text = $('hp-text'), box = $('hp-shots'), add = $('hp-add'), file = $('hp-file'), send = $('hp-send'), note = $('hp-note');
  if (!send) return;
  function haptic(k) { try { if (tg && tg.HapticFeedback) k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }
  var NOTE0 = note ? note.textContent : '';
  // 30.09 04:18 (владелец): отправил жалобу - золотой «взрыв» искр из кнопки, волна, и кнопка становится зелёной «ОТПРАВЛЕНО ✓»
  function burst(btn) {
    var body = document.body, none = body.classList.contains('noanim'), lite = body.classList.contains('lite');
    btn.classList.add('is-sent');
    if (none) return;
    var r = btn.getBoundingClientRect(), n = lite ? 14 : 34, wrap = document.createElement('div');
    wrap.className = 'hp-burst'; wrap.style.left = (r.left + r.width / 2) + 'px'; wrap.style.top = (r.top + r.height / 2) + 'px';
    var ring = document.createElement('i'); ring.className = 'hb-ring'; ring.style.width = ring.style.height = Math.round(r.width * 0.55) + 'px'; wrap.appendChild(ring);
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i'), a = (i / n) * 6.283 + (Math.random() - .5) * .5, d = 60 + Math.random() * (lite ? 90 : 150);
      var sz = 3 + Math.random() * 5, hot = Math.random() < .3;
      p.className = 'hb-p' + (hot ? ' hot' : '');
      p.style.cssText = '--dx:' + Math.round(Math.cos(a) * d) + 'px;--dy:' + Math.round(Math.sin(a) * d * .7 - 40) + 'px;--r:' + Math.round((Math.random() - .5) * 720) + 'deg;' +
        'width:' + sz.toFixed(1) + 'px;height:' + sz.toFixed(1) + 'px;animation-duration:' + (0.9 + Math.random() * 0.7).toFixed(2) + 's;animation-delay:' + (Math.random() * 0.08).toFixed(2) + 's';
      wrap.appendChild(p);
    }
    document.body.appendChild(wrap);
    setTimeout(function () { wrap.remove(); }, 1900);
  }
  function grow() { text.style.height = 'auto'; text.style.height = Math.max(150, text.scrollHeight + 2) + 'px'; }
  // 30.09 (владелец): под полем - сколько ещё можно написать и сколько фото загрузить
  var LEFT = $('hp-left'), TMAX = +text.getAttribute('maxlength') || 1000;
  function plural(n, a, b, c) { var m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); }
  function left() {
    if (!LEFT) return;
    var t = TMAX - (text.value || '').length, p = MAX - shots.length;
    LEFT.innerHTML = 'Осталось: <b>' + t + '</b> ' + plural(t, 'символ', 'символа', 'символов') + ' · <b>' + p + '</b> ' + plural(p, 'фото', 'фото', 'фото');
    LEFT.classList.toggle('is-low', t <= 50);
  }
  text.addEventListener('input', function () { grow(); left(); });
  function setNote(t, cls) { note.textContent = t; note.className = 'hp-note' + (cls ? ' ' + cls : ''); }

  // скриншот: уменьшаем до 1600 px по длинной стороне и JPEG 0.8 - обычно 150-400 КБ
  function shrink(f) {
    return new Promise(function (res, rej) {
      var rd = new FileReader();
      rd.onerror = rej;
      rd.onload = function () {
        var im = new Image();
        im.onerror = rej;
        im.onload = function () {
          var k = Math.min(1, 1600 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k);
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(im, 0, 0, w, h);
          res(c.toDataURL('image/jpeg', 0.8));
        };
        im.src = rd.result;
      };
      rd.readAsDataURL(f);
    });
  }
  function draw() {
    box.innerHTML = shots.map(function (s, i) { return '<div class="hp-shot"><img src="' + s + '" alt=""><button type="button" data-i="' + i + '" aria-label="Убрать">✕</button></div>'; }).join('');
    add.classList.toggle('is-full', shots.length >= MAX);
    left();
  }
  setTimeout(left, 0);
  box.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button[data-i]'); if (!b) return;
    shots.splice(+b.getAttribute('data-i'), 1); draw(); haptic('light');
  });
  // Не скрываем input через display:none/hidden: старые Android WebView не считают
  // такой элемент интерактивным. Видимость убирает CSS, системный выбор открывает onShowFileChooser.
  add.addEventListener('click', function () { if (window.INS_LOG) window.INS_LOG('help.photo_open', { n: shots.length }); });
  file.addEventListener('change', function () {
    var fs = Array.prototype.slice.call(file.files || [], 0, MAX - shots.length);
    file.value = '';
    fs.reduce(function (p, f) { return p.then(function () { return shrink(f).then(function (d) { if (shots.length < MAX) shots.push(d); }); }); }, Promise.resolve())
      .then(draw, function () { draw(); setNote('Не получилось открыть картинку - попробуйте другую', 'is-err'); });
  });

  // данные о связи - те же, что собирал «Отчёт о связи»
  function pingOnce() {
    var t0 = performance.now(), ctl = window.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 3000);
    return fetch('/health?r=' + Math.random(), { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(to); return r.ok ? Math.round(performance.now() - t0) : null; }, function () { clearTimeout(to); return null; });
  }
  // 29.09 (владелец: «забирай больше диагностики»): открываются ли сайты прямо сейчас - через тот же путь, что у человека.
  // Быстрый отказ (< 400 мс) - обычно не нашёлся адрес (DNS) или соединение сброшено; 5 с без ответа - трафик не идёт.
  var TESTS = [['Google', 'https://www.google.com/generate_204'], ['YouTube', 'https://www.youtube.com/favicon.ico'],
    ['Яндекс', 'https://ya.ru/favicon.ico'], ['Telegram', 'https://telegram.org/favicon.ico'],
    ['Cloudflare', 'https://1.1.1.1/cdn-cgi/trace'], ['наш сервер', '/health']];
  function siteTest(t) {
    var t0 = performance.now(), ctl = window.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 5000);
    return fetch(t[1] + (t[1].indexOf('?') < 0 ? '?' : '&') + 'r=' + Math.random(), { mode: t[1][0] === '/' ? 'same-origin' : 'no-cors', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function () { clearTimeout(to); return [t[0], Math.round(performance.now() - t0)]; },
            function () { clearTimeout(to); var ms = Math.round(performance.now() - t0); return [t[0], ms >= 4900 ? 'нет (5 с)' : 'отказ ' + ms + ' мс']; });
  }
  // 30.09 10:40 (владелец: «у человека ничего не работает - всё крутится, даже жалобу не отправить»): сбор диагностики не
  // дольше 3,5 с (дальше - что успели), запрос с пределом 15 с; не дошло - сообщение сохраняется на устройстве и уходит само,
  // как только появится связь, а человеку сразу предлагаем написать в бота (Telegram работает и без нашего сервера)
  function capped(p, ms, dflt) { return Promise.race([p, new Promise(function (res) { setTimeout(function () { res(dflt); }, ms); })]); }
  function post(url, body, ms) {
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 15000);
    return fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: body, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(to); return r; }, function (e) { clearTimeout(to); throw e; });
  }
  // Short diagnostics only. Persist a scoped digest, never the authentication header.
  var pendingKey = 'ins_quick_v1', retrying = false;
  async function scope() {
    var auth = H['X-App-Token'] || H['X-Telegram-Init-Data'];
    if (!auth || (N && N.getToken && N.getToken() !== auth)) return '';
    var digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(auth));
    return Array.from(new Uint8Array(digest)).join('.');
  }
  async function enqueueQuick(packet) {
    try {
      var tag = await scope();
      if (!tag || !packet.receipt) return false;
      var queue = JSON.parse(localStorage.getItem(pendingKey)||'[]').filter(function (x) { return x.until>Date.now() && x.tag===tag; });
      if (queue.length >= 5) return false;
      queue.push({tag:tag,until:Date.now()+86400000,packet:packet});
      localStorage.setItem(pendingKey,JSON.stringify(queue));
      return true;
    } catch (_) { return false; }
  }
  async function retryQuick() {
    if (retrying || sending) return;
    retrying = true;
    try {
      var q = JSON.parse(localStorage.getItem(pendingKey)||'[]');
      if (!q.length) return;
      var tag = await scope(), item = q[0], drop = item.until <= Date.now();
      if (!drop && tag && item.tag === tag) {
        var res = await post('/api/app/feedback',JSON.stringify(item.packet),12000);
        if (res.ok) {
          var reply = await res.json();
          drop = !!reply.id;
          if (drop && report.dataset.pending === item.packet.receipt) $('hp-facts').textContent = 'Обращение №'+reply.id+' принято.';
        } else drop = [400,401,403,413,422].includes(res.status);
      }
      if (drop) {
        q = JSON.parse(localStorage.getItem(pendingKey)||'[]');
        localStorage.setItem(pendingKey,JSON.stringify(q.filter(function (x) { return x.packet.receipt !== item.packet.receipt; })));
      }
    } catch (_) {} finally { retrying = false; }
  }
  window.addEventListener('online',retryQuick);
  window.addEventListener('ins:vpn',function(e) { if(e.detail && e.detail.state==='connected') retryQuick(); });
  setTimeout(retryQuick,5000); setInterval(retryQuick,45000);
  var QKEY = 'ins_help_queue';
  function qGet() { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch (e) { return []; } }
  function qSet(a) { try { localStorage.setItem(QKEY, JSON.stringify(a.slice(-5))); } catch (e) {} }
  function flush() {
    var q = qGet(); if (!q.length) return;
    var it = q[0];
    post('/api/app/feedback', JSON.stringify(it), 12000).then(function (r) {
      if (r.ok || r.status === 400 || r.status === 413) { q.shift(); qSet(q); if (window.INS_LOG) window.INS_LOG('help.queued_sent', { st: r.status }); if (q.length) setTimeout(flush, 2000); }
    }, function () {});
  }
  window.addEventListener('online', flush); setTimeout(flush, 4000); setInterval(flush, 30000);
  // 01.10 (владелец: «полноценный сбор логов»): проба в момент нажатия, не дольше 6 с и ~70 КБ. Из окна приложения (на Android оно
  // идёт МИМО туннеля, в Telegram - тем же путём, что у человека): наши серверы NL-1 и NL-2 по 32 КБ с чтением тела (обрыв на ~16 КБ
  // виден по байтам), контроли (Google 204, Cloudflare, Яндекс - «белые списки»), наш API, сдвиг часов; в приложении ещё проверка
  // ЧЕРЕЗ туннель (N.probe) и, если приложение умеет, воронка мимо туннеля (N.probeFunnel). Разбивка DNS/TCP/TLS/ответ - из Resource
  // Timing (свой домен всегда; NL-2 - когда отдаёт Timing-Allow-Origin).
  var PT = [
    { id: 'nl1', url: 'https://vpn.insellers.su/probe/32k', bytes: 32768, same: true },
    { id: 'nl2', url: 'https://n2.insellers.su/probe/32k', bytes: 32768, same: true },
    { id: 'api', url: '/api/get/me', same: true, small: true },
    { id: 'google', url: 'https://www.gstatic.com/generate_204' },
    { id: 'cloudflare', url: 'https://1.1.1.1/cdn-cgi/trace' },
    { id: 'yandex', url: 'https://ya.ru/favicon.ico' }
  ];
  function probeOne(t, TO) {
    var url = t.url + (t.url.indexOf('?') < 0 ? '?' : '&') + 'n=' + Date.now() + Math.random().toString(36).slice(2, 6);
    var t0 = performance.now(), ctl = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (ctl) ctl.abort(); }, TO);
    var mode = t.same ? (t.url[0] === '/' ? 'same-origin' : 'cors') : 'no-cors';
    function timing() {
      var e = performance.getEntriesByName(url).pop(), o = {};
      if (!e) return o;
      var f = function (a, b) { return a && b && b >= a ? Math.round(b - a) : null; };
      if (e.domainLookupStart) { o.dns = f(e.domainLookupStart, e.domainLookupEnd); o.tcp = f(e.connectStart, e.connectEnd); if (e.secureConnectionStart) o.tls = f(e.secureConnectionStart, e.connectEnd); o.ttfb = f(e.requestStart, e.responseStart); }
      return o;
    }
    return fetch(url, { mode: mode, cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (res) {
      if (mode === 'no-cors') return res.blob().then(function () { return { opaque: true }; });
      if (!res.ok) throw new Error('http ' + res.status);
      if (t.small || !res.body || !res.body.getReader) return res.arrayBuffer().then(function (b) { return { bytes: b.byteLength }; });
      var rd = res.body.getReader(), n = 0;
      return (function pump() { return rd.read().then(function (x) { if (x.done) return { bytes: n }; n += x.value.byteLength; return pump(); }).catch(function () { return { bytes: n, cut: true }; }); })();
    }).then(function (v) {
      clearTimeout(timer);
      var ms = Math.round(performance.now() - t0), r = Object.assign({ id: t.id, ok: true, ms: ms, bytes: v.bytes || 0 }, timing());
      if (t.bytes && (v.cut || (v.bytes || 0) < t.bytes)) { r.ok = false; r.err = 'cut'; }
      return r;
    }, function (e) {
      clearTimeout(timer);
      var ms = Math.round(performance.now() - t0), to = e && e.name === 'AbortError';
      return Object.assign({ id: t.id, ok: false, ms: to ? TO : ms, bytes: 0, err: to ? 'timeout' : (/http \d+/.test(String(e && e.message)) ? String(e.message) : 'network') }, timing());
    });
  }
  function clockSkew(features) {
    var t0 = Date.now();
    return fetch('/api/diag/time', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (features) features.advisor = !!(d && d.help_ai === true);
      var rtt = Date.now() - t0; return d && Number.isFinite(d.ms) && d.ms > 0 ? Math.round(((t0 + rtt / 2) - d.ms) / 1000) : null;
    }).catch(function () { return null; });
  }
  // Read only app-owned diagnostics. No OS logs or external sites on tab open.
  var doctor = $('hp-check'), report = $('hp-report'), action = $('hp-remedy');
  var summary = null, checking = false, sending = false;
  function nativeValue(method, fallback) {
    try { return N && N[method] ? N[method]() : fallback; } catch (_) { return fallback; }
  }
  function localEvidence() {
    var info = {}, samples = [];
    try { info = JSON.parse(nativeValue('getDiag','{}')) || {}; } catch (_) {}
    try { samples = JSON.parse(nativeValue('getProbeResults','[]')); } catch (_) {}
    var counts = {vpn:0, account:0, update:0, ui:0};
    (window.__INS_RECENT || []).slice(-60).forEach(function (line) {
      var ev = String(line).split(' ')[1];
      if (/^vpn\.(error|start_error|connect_timeout|connect_throw|path_dead|page_nonet)$/.test(ev)) counts.vpn++;
      if (ev === 'me.fail') counts.account++;
      if (/^update\.(error|fail|install_error|delta_fail)$/.test(ev)) counts.update++;
      if (ev === 'js.error') counts.ui++;
    });
    var verified = new Set();
    if (Array.isArray(samples)) samples.forEach(function (r) {
      if (r && r.key && r.complete && r.ok === true && r.want_bytes > 0 && r.bytes >= r.want_bytes &&
          r.at <= Date.now() && Date.now()-r.at < 900000) verified.add(r.key);
    });
    var evidence = Object.assign(deviceInfo(info),{events:counts, passed:verified.size, fails:+info.fails_1h || 0,
      restarts:+info.restarts_1h || 0, degraded:+info.degraded_1h || 0,
      battery:info.battery_free === false, vpn:nativeValue('getVpnState','unknown')});
    // Display only. Keep both names out of the serialized quick report.
    Object.defineProperty(evidence,'display',{value:{
      model:displayName(nativeValue('getModel','')) || displayName(nativeValue('getPlatform','')) || 'Не определено',
      provider:evidence.net === 'cellular' ? displayName(info.operator) : ''
    }});
    return evidence;
  }
  function displayName(value) {
    if (typeof value !== 'string') return '';
    var name = value.replace(/\s+/g,' ').trim().slice(0,64);
    return /^(unknown|null|undefined)$/i.test(name) ? '' : name;
  }
  async function lookupProvider(s) {
    var network = {wifi:'wifi',ethernet:'wired',hotspot:'hotspot',cellular:'mobile'}[s.net];
    if (!network || s.display.provider || s.other || s.vpn !== 'disconnected' || !window.AbortController) return;
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); },2200);
    try {
      var response = await fetch('/api/transport/status',{cache:'no-store',signal:ctl.signal,
        headers:Object.assign({},H,{'X-Net':network})});
      if (!response.ok) return;
      var net = (await response.json()).network;
      if (net && net.known && net.network === network && !changed(s)) s.display.provider = displayName(net.provider);
    } catch (_) {} finally { clearTimeout(timer); }
  }
  function identityRows(s,list) {
    function add(label,value) {
      var li = document.createElement('li'), span = document.createElement('span');
      li.textContent = label;
      span.textContent = value;
      li.appendChild(span); list.appendChild(li);
    }
    add('Устройство',s.display.model);
    add('Провайдер',s.changed ? 'Сеть изменилась' : s.display.provider || 'Не определён');
  }
  var tunnelFlight;
  function liveTunnel() {
    if (!N || !N.probe) return Promise.resolve(null);
    if (tunnelFlight) return tunnelFlight;
    tunnelFlight = new Promise(function (resolve) {
      function finish(e) {
        clearTimeout(timer);
        window.removeEventListener('ins:probe',finish);
        resolve(e && e.detail || null);
      }
      var timer = setTimeout(finish, nativeValue('getPlatform','') === 'desktop' ? 10000 : 7000);
      window.addEventListener('ins:probe',finish);
      try { N.probe(); } catch (_) { finish(); }
    }).finally(function () { tunnelFlight = null; });
    return tunnelFlight;
  }
  function remedy(label, fn) {
    action.hidden = !fn;
    action.textContent = label;
    action.onclick = fn || null;
  }
  function signals(s) {
    var list = $('hp-signals');
    if (!list) return;
    list.replaceChildren();
    function row(label, value, status) {
      var li = document.createElement('li'), span = document.createElement('span');
      li.textContent = label;
      li.dataset.status = status || '';
      span.textContent = value;
      li.appendChild(span); list.appendChild(li);
    }
    row('Сеть', !s.online ? 'Связь не подтверждена' : s.portal ? 'Нужен вход' :
      ({wifi:'Wi-Fi',hotspot:'Лимитный Wi-Fi',cellular:'Мобильная',ethernet:'Кабель'})[s.net] || 'Тип неизвестен',
      !s.online || s.portal ? 'warn' : '');
    identityRows(s,list);
    if (s.changed || s.portal) return;
    if (s.tunnel === 'passed' && s.vpn === 'connected' && s.passed && s.measured === 20 &&
        s.health_ms != null && s.account !== 'failed' && s.catalogue !== 'failed' &&
        !s.restarts && !s.degraded && !s.fails && !s.saver) return;
    if (s.measured != null) row('Протоколы',s.measured+'/20 · прошли '+s.passed,s.passed ? 'pass' : '');
    if (s.validated === false && !s.online) row('Интернет','Android не подтвердил','warn');
    if (!s.online) return;
    row('Сервер приложения', s.health_ms != null ? 'Ответ за '+s.health_ms+' мс' :
      s.skew != null ? 'Частичный ответ' : 'Нет ответа', s.health_ms != null ? 'pass' : 'warn');
    var active = /^(connected|degraded)$/.test(s.vpn);
    row('Передача по VPN', s.other ? 'Другой VPN' : s.tunnel === 'passed' ? 'Работает' :
      s.tunnel === 'failed' ? 'Сбой передачи' : active ? 'Нет проверки данных' :
      s.vpn === 'error' ? 'Ошибка запуска' : s.vpn === 'disconnected' ? 'INSELLERS выключен' :
      s.vpn === 'unknown' ? 'Нет данных' : 'Смена состояния',
      s.tunnel === 'passed' ? 'pass' : s.tunnel === 'failed' || s.vpn === 'error' ? 'warn' : '');
    if (s.account !== 'unknown') row('Аккаунт', {refreshed:'Обновлён',login:'Нужен вход',failed:'Нет ответа',cached:'Сохранённые данные'}[s.account],
      s.account === 'refreshed' ? 'pass' : s.account === 'cached' ? '' : 'warn');
    if (s.catalogue === 'failed' || s.catalogue === 'refreshed') row('Каталог',s.catalogue === 'failed' ? 'Нет ответа' : 'Обновлены',s.catalogue === 'failed' ? 'warn' : 'pass');
    if (s.restarts || s.degraded || s.fails) row('За час','Сбоев '+s.fails+' · обрывов '+s.degraded+' · перезапусков '+s.restarts,'warn');
    if (s.saver || s.battery && s.restarts) row('Фоновая работа',s.saver ? 'Экономия трафика' : 'Ограничена батареей','warn');
  }
  function selected() {
    return window.__insProtocolChoice ? window.__insProtocolChoice() : nativeValue('getTransportChoice','');
  }
  function changed(s) {
    var current = deviceInfo();
    return nativeValue('getVpnState','unknown') !== s.vpn || s.net !== current.net || s.portal !== current.portal ||
      s.other !== current.other || s.choice !== selected();
  }
  function deviceInfo(d) {
    if (!d) try { d = JSON.parse(nativeValue('getDiag','{}')) || {}; } catch (_) { d = {}; }
    var net = nativeValue('getPlatform','') === 'android' ? nativeValue('getProbeNetwork','') : '';
    if (net === 'mobile') net = 'cellular';
    if (!/^(wifi|cellular|ethernet|hotspot)$/.test(net)) net = d.net;
    return {validated:d.validated,net:/^(wifi|cellular|ethernet|hotspot|other)$/.test(net) ? net : '', other:d.other_vpn === true,
      portal:d.portal === true, saver:d.data_saver === true};
  }
  function suggestion(s) {
    if (!window.__insHelpProfile || nativeValue('getPlatform','') !== 'android') return null;
    var rows;
    try { rows = JSON.parse(nativeValue('getProbeResults','[]')); } catch (_) { return null; }
    if (!Array.isArray(rows)) return null;
    var best = null, now = Date.now();
    rows.forEach(function (r) {
      if (!r || !r.key || (s.roundStart && r.at < s.roundStart) || r.key === s.choice || !r.complete || r.ok !== true ||
          !(r.at <= now && now-r.at < 900000 && r.want_bytes > 0 && r.bytes >= r.want_bytes && r.rtt_ms > 0)) return;
      var count = 'tg yt wa ig gpt dc fb x tt nf'.split(' ').filter(function (k) { return r.sites && r.sites[k] === true; }).length;
      var name = count && window.__insHelpProfile(r.key);
      if (name && (!best || count > best.count || count === best.count && r.rtt_ms < best.ms))
        best = {key:r.key,name:name,count:count,ms:Math.round(r.rtt_ms)};
    });
    return best;
  }
  function offer(s, retry) {
    if (s.account === 'login' && window.__insOpenNativeLogin) {
      remedy('Войти через Telegram',window.__insOpenNativeLogin); return '';
    }
    if (window.__insOpenTransport) remedy('Открыть протоколы',window.__insOpenTransport);
    if (!window.__insHelpProfile || !s.choice || s.catalogue === 'failed') return '';
    var best = retry && !s.other && suggestion(s);
    var key = best ? best.key : s.choice, name = window.__insHelpProfile(key);
    if (!name) return '';
    remedy((best ? 'Перейти на ' : retry ? 'Переподключить ' : 'Подключить ') + name,function () {
      if (checking || sending || summary !== s) return;
      if (changed(s) || Date.now()/1000-s.checked_at > 300 || (best && (suggestion(s)||{}).key !== key)) return idleScreen();
      if (!window.__insHelpProfile(key,true)) return idleScreen();
      remedy('',null); report.hidden = true; summary = null;
    });
    return best ? ' Попробуйте '+name+' · '+best.count+'/10 сайтов · '+best.ms+' мс.' : '';
  }
  function showFinding(s) {
    var message;
    remedy('', null);
    signals(s);
    if (s.portal) message = 'Для Wi-Fi требуется вход. Откройте страницу авторизации сети.';
    else if (s.changed) message = 'Подключение изменилось. Повторите проверку.';
    else if (!s.online) message = 'Нет ответа на контрольные запросы. Проверьте связь и повторите диагностику.';
    else if (s.skew != null && Math.abs(s.skew)>300) message = 'Часы расходятся с сервером. Включите автоматическую дату и время.';
    else if (s.other && /^(disconnected|error)$/.test(s.vpn)) {
      message = otherMessage; offerConnection();
    } else if (s.tunnel === 'failed') {
      message = 'Туннель не передал контрольный ответ. Проверьте протоколы.';
      message += offer(s,true);
    } else if (s.account === 'login' && window.__insOpenNativeLogin) {
      message = 'Для проверки доступа нужен вход в аккаунт.';
      remedy('Войти через Telegram',window.__insOpenNativeLogin);
    } else if (s.skew == null && s.health_ms == null) {
      message = (s.tunnel === 'passed' ? 'Туннель работает. Не отключайте его. ' : s.passed && s.measured ? 'Через проверенные профили есть связь. ' : '') +
        'Сервисы INSELLERS не ответили. Повторите при смене сети.';
    } else if (s.skew == null || s.account === 'failed') {
      message = (s.tunnel === 'passed' ? 'Туннель работает. ' : '') + 'Нет ответа от сервиса ' + (s.account === 'failed' ? 'аккаунта.' : 'проверки времени.');
    } else if (s.vpn === 'degraded' && s.tunnel === 'passed') message = 'Контрольный ответ получен. Связь нестабильна.' + offer(s,true);
    else if (s.tunnel === 'passed' && s.vpn === 'connected') {
      message = 'VPN работает.';
      var n = s.passed;
      if (s.measured && s.measured < 20) {
        message += ' Проверку прошли '+n+' из '+s.measured+'. Без результата — '+(20-s.measured)+'.';
      } else if (s.measured && n > 0) message += ' '+(n===1?'Доступен 1 протокол':n<5?'Доступны '+n+' протокола':'Доступно '+n+' протоколов')+'.';
    }
    else if (s.tunnel === 'validated') message = 'Android видит интернет. Передача через этот туннель отдельно не проверена.';
    else if (s.vpn === 'disconnected' || s.vpn === 'error') {
      var failed = s.vpn === 'error' || s.fails > 0 || s.events.vpn > 0;
      message = (failed ? 'INSELLERS не подключён. В журнале есть ошибки связи.' : 'INSELLERS выключен. Связь через него не проверена.') + offer(s,failed || s.measured > 0);
    } else if (/^(connecting|reconnecting|disconnecting)$/.test(s.vpn)) {
      message = 'Идёт смена подключения. Повторите проверку после завершения.';
    } else if (/^(connected|degraded)$/.test(s.vpn) && N && N.probe) {
      message = 'Не удалось проверить туннель. Повторите проверку перед сменой протокола.';
    } else message = 'Сервер отвечает. Передача через VPN не подтверждена.';
    if (s.catalogueRecovered && !s.changed) message += ' Список протоколов восстановлен.';
    if (s.catalogue === 'failed') message += ' Каталог протоколов не загрузился.';
    if (s.other && !s.changed && !s.portal && s.online && !action.onclick && N && N.openVpnSettings) remedy('Настройки VPN',function () { N.openVpnSettings(); });
    if (s.battery && s.restarts && !s.changed && !s.portal && s.online && N && N.openBatterySettings && !action.onclick) {
      message += ' Есть перезапуски и ограничения батареи.';
      remedy('Настройки батареи',function () { N.openBatterySettings(); });
    }
    $('hp-result').textContent = message;
    var status = {busy:'Уже идёт другая проверка. Повторите чуть позже.',
      no_token:'Для замера нужен вход в приложение.', session_expired:'Срок входа истёк. Войдите снова.',
      device_denied:'Не удалось подтвердить устройство.', rate_limited:'Слишком частые замеры. Повторите позже.',
      route_network:'Сервис маршрутов не ответил.', routes_pending:'Маршруты ещё готовятся.',
      no_plan:'Не получен план замеров.', empty_plan:'В плане нет доступных профилей.',
      core:'Не удалось запустить модуль замеров.', empty:'Новых замеров нет. Проверьте загрузку маршрутов.',timeout:'Время проверки истекло.',report:'Замеры на устройстве. Отчёт не отправлен.'};
    $('hp-facts').textContent = s.changed ? '' : [status[s.measureStatus] || '', s.measured == null && s.passed ? 'Прошли замер: '+s.passed : '',
      s.events.update ? 'Ошибки обновления: '+s.events.update : '', s.events.ui ? 'Ошибки экрана: '+s.events.ui : ''].filter(Boolean).join(' · ');
  }
  // Only an explicit tap starts a new device round. Android shares the native
  // picker job; read only new rows for this run, even after a failed retry.
  function showProgress(count) {
    var track = $('hp-progress');
    if (count == null) track.removeAttribute('aria-valuenow');
    else track.setAttribute('aria-valuenow',String(count));
    track.style.setProperty('--hp-fill', (count || 0)*5+'%');
  }
  // Only render local findings here. Neither the support summary nor the AI input
  // includes these fields. A DNS cache hit is a successful Android lookup.
  function checkDns() {
    if (!N || !N.checkLocalDns) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var id = String(Date.now());
      function finish(value) {
        clearTimeout(timer);
        window.removeEventListener('ins:local-dns', receive);
        resolve(value);
      }
      function receive(e) {
        if (e.detail && e.detail.id === id) finish(e.detail.ok === true);
      }
      var timer = setTimeout(function () { finish(null); }, 3200);
      window.addEventListener('ins:local-dns', receive);
      try { N.checkLocalDns(id); } catch (_) { finish(null); }
    });
  }
  async function checkQuality(local) {
    var replies = [];
    for (var i=0; i<3; i++) {
      local.attempts = i+1;
      var ms = await capped(pingOnce(),3200,null);
      if (ms != null) replies.push(ms);
      if (!replies.length && i === 1) break;
    }
    local.replies = replies.length;
    if (replies.length > 1) local.spread = Math.max.apply(null,replies)-Math.min.apply(null,replies);
    replies.sort(function(a,b) { return a-b; });
    return replies.length === 2 ? Math.round((replies[0]+replies[1])/2) : replies.length ? replies[Math.floor(replies.length/2)] : null;
  }
  function showLocal(s) {
    var box = $('hp-local'), d = s.display.local;
    if (!box || !d || s.changed || s.portal) return;
    var list = box.querySelector('dl'), hint = box.querySelector('p');
    list.replaceChildren();
    function line(label,value) {
      var key = document.createElement('dt'), val = document.createElement('dd');
      key.textContent = label; val.textContent = value; list.append(key,val);
    }
    if (s.tiers && s.tiers.tested) line('Передали 16 КБ',s.tiers.hit+' из '+s.tiers.tested);
    if (s.tunnel === 'passed') line('Тест VPN','32 КБ получено');
    if (d.android) line('Система','Android '+d.android);
    line('Ответы сервера',d.replies+' из '+d.attempts);
    if (d.spread != null) line('Разброс задержки',d.spread+' мс');
    line('DNS приложения',d.lookup == null ? 'Нет результата' : d.lookup ? 'Адрес получен' : 'Ошибка');
    if (d.dns != null) line('Серверов DNS',d.dns);
    if (d.privateDns != null) line('Частный DNS',d.privateDns ? 'Активен' : 'Выключен');
    if (d.v4 != null) line(d.vpnRoute ? 'Адреса VPN' : 'Адреса сети',
      [d.v4 && 'IPv4',d.v6 && 'IPv6'].filter(Boolean).join(' · ') || 'Нет данных');
    if (d.mtu) line('MTU интерфейса',d.mtu+' Б');
    if (d.permission && d.permission !== 'unknown') line('Последний запрос VPN',
      {approved:'Разрешено',denied:'Отклонён',pending:'Ожидает ответа'}[d.permission]);
    if (d.core != null) line('Ядро Xray',d.core ? 'Доступно' : 'Недоступно');
    if (d.powerSave != null) line('Энергосбережение',d.powerSave ? 'Включено' : 'Выключено');
    if (d.restricted != null) line('Фоновая работа',d.restricted ? 'Ограничена' : 'Нет запрета Android');
    var tip = '', label = '', run;
    if (d.permission === 'denied' && /^(error|disconnected)$/.test(s.vpn)) {
      tip = 'Android отклонил запрос VPN. Проверьте настройки и подтвердите подключение на главной.';
      label = 'Настройки VPN'; run = 'openVpnSettings';
    } else if (d.core === false) {
      tip = 'Не загрузилось ядро Xray. Проверьте обновления приложения.';
      label = 'Проверить обновление'; run = 'checkUpdate';
    } else if (d.lookup === false && !d.replies) {
      tip = 'Не удалось определить адрес сервера. Проверьте частный DNS и повторите проверку в другой сети.';
    } else if (d.restricted || (s.battery && (s.restarts || s.degraded))) {
      tip = 'Android может прерывать VPN в фоне. Проверьте ограничения батареи для INSELLERS.';
      label = 'Настройки батареи'; run = 'openBatterySettings';
    } else if (d.replies < d.attempts) {
      tip = 'Часть запросов осталась без ответа. Повторите проверку в другой сети.';
    } else if (d.mtu && d.v6 && d.mtu < 1280) {
      tip = 'MTU ниже минимума IPv6. Попробуйте другую сеть.';
    }
    hint.textContent = tip;
    box.open = !!tip;
    box.hidden = false;
    var btn = box.querySelector('button');
    btn.hidden = !(run && N && N[run]);
    btn.textContent = label;
    btn.onclick = btn.hidden ? null : function () {
      if (!checking && !sending && summary === s && !changed(s)) N[run]();
    };
  }
  function measureProfiles(s) {
    var platform = nativeValue('getPlatform','');
    var desktop = /^(desktop|macos|mac|windows|linux)$/.test(platform);
    if (!N || !N.probeVariants || (!desktop && (platform !== 'android' || !N.getProbeResults))) return Promise.resolve();
    return new Promise(function (resolve) {
      var start = Date.now(), deadline = start + 180000, idle = 0, finished = false, timer;
      Object.defineProperty(s,'roundStart',{value:start});
      var stages = {routes:'Получаем маршруты',plan:'Готовим замеры',core:'Запускаем проверку',measure:'Проверяем сайты',report:'Отправляем замеры'};
      s.measured = s.passed = 0;
      function read() {
        if (!N.getProbeResults) return;
        var seen = new Set(), passed = new Set(), tested = new Set(), hit = new Set(), rows;
        try { rows = JSON.parse(N.getProbeResults()); } catch (_) { return; }
        if (!Array.isArray(rows)) return;
        rows.forEach(function (r) {
          if (!r || !r.key || !(r.at >= start && r.at <= Date.now()) || !(r.complete || r.failure_class)) return;
          seen.add(r.key);
          if (r.want_bytes >= 16384 && (r.bytes > 0 || /^payload_(cutoff|stalled)$/.test(r.failure_class))) {
            tested.add(r.key);
            if (r.bytes >= 16384) hit.add(r.key);
          }
          if (r.complete && r.ok === true && r.want_bytes > 0 && r.bytes >= r.want_bytes && r.rtt_ms > 0) passed.add(r.key);
        });
        s.tiers = {tested:tested.size,hit:hit.size};
        s.measured = Math.min(20,seen.size); s.passed = Math.min(20,passed.size);
      }
      function end(reason) {
        if (finished) return;
        finished = true; clearInterval(timer);
        window.removeEventListener('ins:protocol-probe',done);
        read();
        s.measureStatus = /^post/.test(reason) ? 'report' : reason === 'timeout' ? 'timeout' :
          reason === 'network_changed' ? 'changed' : s.measured ? 'done' : 'empty';
        if (/^(busy|no_token|session_expired|device_denied|rate_limited|route_network|routes_pending|no_plan|empty_plan|core)$/.test(reason))
          s.measureStatus = reason;
        resolve();
      }
      function done(e) {
        var d = e.detail || {};
        if ((!desktop && d.source !== (N.probeLocal ? 'diagnostic' : 'picker')) || d.at && d.at < start) return;
        if (desktop && d.reason === 'busy') return;
        if (desktop && !N.getProbeResults && d.ok && window.__insDesktopMeasurements) {
          window.removeEventListener('ins:protocol-probe',done);
          capped(window.__insDesktopMeasurements(start),10000,null).then(function (rows) {
            if (!finished && rows) { s.measured = rows.measured; s.passed = rows.passed; }
            end('');
          },function () { end('error'); });
          return;
        }
        end(d.reason || '');
      }
      function progress() {
        read();
        showProgress(s.measured);
        var stage = nativeValue('getProbeStage',null);
        idle = stage === '' ? idle+1 : 0;
        $('hp-stage').textContent = (stages[stage] || 'Замеры протоколов') + ' · ' + s.measured + '/20';
        $('hp-facts').textContent = stage === 'report' ?
          'Работают '+s.passed+' из '+s.measured+' · ждём ответ сервера' :
          'Рабочих протоколов · '+s.passed;
        if (idle >= 4 || Date.now() >= deadline) end(idle >= 4 ? 'idle' : 'timeout');
      }
      window.addEventListener('ins:protocol-probe',done);
      timer = setInterval(progress,500);
      function launch() {
        if (finished) return;
        try {
          if (desktop && window.__insDesktopRound) start = window.__insDesktopRound() || start;
          else if (N.probeLocal) N.probeLocal();
          else N.probeVariants();
          if (!finished) progress();
        } catch (_) { end('error'); }
      }
      // Old WebKit bridges send probe and probeVariants via navigation.
      if (desktop) setTimeout(launch,250); else launch();
    });
  }
  var otherMessage = 'Выключите сторонний VPN и переключитесь на INSELLERS VPN.';
  function offerConnection() {
    remedy('Подключиться',function () {
      if (checking || sending || action.disabled) return;
      action.disabled = true;
      try {
        if (window.__insConnectFromHelp && window.__insConnectFromHelp()) return;
        $('hp-result').textContent = 'Откройте главную и нажмите «Подключиться».';
      } finally { action.disabled = false; }
    });
  }
  function warnOther() {
    if (document.body.dataset.page !== 'help' || !deviceInfo().other ||
        !/^(disconnected|error)$/.test(nativeValue('getVpnState','unknown'))) return false;
    if ($('hp-local')) $('hp-local').hidden = true;
    summary = null;
    doctor.closest('section').classList.remove('hp-idle');
    $('hp-stage').textContent = 'Обнаружен сторонний VPN';
    $('hp-result').textContent = otherMessage;
    $('hp-facts').textContent = '';
    $('hp-signals').replaceChildren();
    $('hp-ai').hidden = report.hidden = true;
    $('hp-extra').hidden = false;
    doctor.textContent = 'Проверить снова';
    offerConnection();
    return true;
  }
  function idleScreen() {
    if (checking || sending) return;
    if ($('hp-local')) $('hp-local').hidden = true;
    summary = null;
    doctor.closest('section').classList.add('hp-idle');
    doctor.textContent = 'Провести диагностику';
    report.hidden = true; remedy('',null);
    $('hp-extra').open = false; $('hp-extra').hidden = true;
    warnOther();
  }
  async function diagnose() {
    if (checking || sending) return;
    if (warnOther()) { $('hp-stage').textContent = 'Сторонний VPN ещё включён'; return; }
    if ($('hp-local')) $('hp-local').hidden = true;
    checking = doctor.disabled = true;
    doctor.closest('section').classList.remove('hp-idle');
    var started = performance.now();
    doctor.classList.add('hp-running');
    doctor.setAttribute('aria-label','Идёт диагностика');
    doctor.textContent = 'Идёт диагностика · 0 с';
    var ticker = setInterval(function () {
      doctor.textContent = 'Идёт диагностика · '+Math.floor((performance.now()-started)/1000)+' с';
    },1000);
    $('hp-stage').textContent = 'Проверяем подключение…';
    $('hp-ai').hidden = true; $('hp-consent').checked = false;
    if ($('hp-signals')) $('hp-signals').replaceChildren();
    showProgress(null);
    doctor.closest('section').setAttribute('aria-busy','true');
    delete report.dataset.pending; summary = null; report.hidden = true; remedy('', null);
    $('hp-result').textContent = 'Проверяем журнал приложения и связь…';
    $('hp-facts').textContent = '';
    try {
      var s = localEvidence(), features = {};
      Object.defineProperty(s,'choice',{value:selected()});
      s.online = true;
      s.checked_at = Math.floor(Date.now()/1000);
      s.tunnel = 'unknown'; s.skew = null; s.account = 'unknown';
      if (!s.portal) {
        var logged = !!(nativeValue('getToken','') || (tg && tg.initData) || window.INS_WK);
        if (!logged && N) s.account = 'login';
        var profiles = measureProfiles(s);
        var work = [capped(clockSkew(features),4000,null),
          /^(connected|degraded)$/.test(s.vpn) ? liveTunnel() : null];
        if (logged && window.__insLoadMe) {
          work.push(capped(Promise.resolve().then(window.__insLoadMe).then(function (data) {
            return data && data.subscription ? 'refreshed' : 'failed';
          },function (e) { return e && e.message === '401' ? 'login' : 'failed'; }),10500,'failed'));
        } else work.push(null);
        if (logged && window.__insRefreshCatalogue) {
          var refreshCatalogue = async function () {
            try { return await window.__insRefreshCatalogue() ? 'refreshed' : 'unchanged'; }
            catch (_) { return 'failed'; }
          };
          work.push(capped(refreshCatalogue(),6500,'failed'));
        }
        var local = null;
        try { local = JSON.parse(nativeValue('getLocalHealth','null')); } catch (_) {}
        s.display.local = local;
        var dns = local && checkDns().then(function (value) { local.lookup = value; });
        work[4] = local ? checkQuality(local) : capped(pingOnce(),3200,null);
        var results = [], labels = ['Расхождение часов','Передача по VPN','Аккаунт','Каталог','Сервер приложения'];
        function renderProgress() {
          $('hp-result').textContent = ({wifi:'Wi-Fi',hotspot:'Лимитный Wi-Fi',cellular:'Мобильная сеть',ethernet:'Кабель'})[s.net] || 'Проверяем доступ в интернет…';
          $('hp-signals').replaceChildren();
          identityRows(s,$('hp-signals'));
          work.forEach(function (task,i) {
            if (!task) return;
            var li = document.createElement('li'), span = document.createElement('span'), v = results[i];
            li.textContent = labels[i];
            if (i in results) {
              var warning = v == null || v === 'failed' || v === 'login' ||
                (i === 0 && Math.abs(v)>300) || (i === 1 && !v.ok);
              li.dataset.status = warning ? 'warn' : v === 'unchanged' ? '' : 'pass';
            }
            span.textContent = !(i in results) ? 'Проверяем…' : v == null ? 'Нет ответа' :
              i === 4 ? v+' мс' : i === 0 ? (Math.abs(v)<2?'Часы точны':Math.abs(v)+' с') : i === 1 ? (v.ok ? 'Есть ответ' : 'Не подтверждено') :
              ({refreshed:'Обновлено',unchanged:'Без изменений',login:'Нужен вход',failed:'Нет ответа'})[v] || 'Проверено';
            li.appendChild(span); $('hp-signals').appendChild(li);
          });
        }
        renderProgress();
        await Promise.all(work.map(function (task,i) {
          return Promise.resolve(task).catch(function () { return null; }).then(function (value) {
            results[i] = value; renderProgress();
          });
        }).concat(profiles, dns, logged ? lookupProvider(s).then(renderProgress) : null));
        // Retry only the catalogue, never repeat the traffic-heavy protocol round.
        if (results[3] === 'failed' && results[4] != null && results[2] !== 'login' &&
            s.measureStatus !== 'changed' && !changed(s) && !document.hidden) {
          $('hp-stage').textContent = 'Повторно загружаем протоколы';
          $('hp-facts').textContent = 'Сервер отвечает · обновляем список';
          delete results[3];
          renderProgress();
          results[3] = await capped(refreshCatalogue(),4000,'failed');
          if (results[3] === 'refreshed') s.catalogueRecovered = true;
        }
        var values = results, check = values[1];
        s.health_ms = values[4];
        s.skew = values[0]; s.account = values[2] || (logged && window.__insMeAt ? 'cached' : s.account); s.catalogue = values[3] || 'unchanged';
        s.changed = changed(s) || s.measureStatus === 'changed';
        s.online = s.health_ms != null || s.skew != null || s.passed > 0 && s.measured != null ||
          s.account === 'refreshed' || s.catalogue === 'refreshed' || !!(check && check.ok) || navigator.onLine !== false;
        if (!s.changed && check && check.how !== 'off') {
          if (check.how === 'validated' && check.ok === true) s.tunnel = 'validated';
          else if (check.how === 'real32k' && check.ok === true) s.tunnel = 'passed';
          else if (check.ok === false && !['validated','error'].includes(check.how)) s.tunnel = 'failed';
        }
      }
      showFinding(s); summary = s; showLocal(s); report.hidden = !!s.changed;
      $('hp-stage').textContent = s.changed ? 'Сеть изменилась' : 'Результат проверки';
      var symptoms = [s.tunnel === 'failed',s.account === 'failed',s.catalogue === 'failed',s.fails >= 2,
        s.restarts >= 2,s.battery && s.restarts >= 2,s.degraded >= 2];
      $('hp-ai').hidden = !features.advisor || !logged || !s.online || s.changed || s.portal || s.other || symptoms.filter(Boolean).length < 2;
    } catch (_) { $('hp-stage').textContent = 'Проверка прервалась'; $('hp-result').textContent = 'Проверка прервалась. Повторите или опишите проблему ниже.'; }
    finally {
      clearInterval(ticker);
      doctor.classList.remove('hp-running');
      doctor.removeAttribute('aria-label');
      $('hp-extra').hidden = false; doctor.closest('section').removeAttribute('aria-busy'); checking = doctor.disabled = false; doctor.textContent = 'Повторить'; }
  }
  if (doctor) {
    doctor.onclick = diagnose;
    window.addEventListener('ins:vpn',function () {
      if (!checking && summary && changed(summary)) idleScreen();
    });
    document.addEventListener('visibilitychange',function () {
      if (!document.hidden && !checking && !sending) warnOther();
    });
    document.addEventListener('pagechange',function (e) { if (e.detail === 'help') idleScreen(); });
    idleScreen();
    if (N && location.hash === '#startup-diagnostics' && new URLSearchParams(location.search).get('app') === 'desktop') {
      var helpTab = document.querySelector('.tab[data-go="help"]');
      if (helpTab) {
        history.replaceState(history.state, '', location.pathname + location.search);
        helpTab.click();
        diagnose();
      }
    }
    report.onclick = async function () {
      if (!summary || sending) return;
      if (Date.now()/1000 - summary.checked_at > 300 || summary.changed || changed(summary)) {
        $('hp-facts').textContent = 'Данные устарели. Повторите проверку.';
        return;
      }
      sending = report.disabled = doctor.disabled = true;
      showProgress(null);
      var previousStage = $('hp-stage').textContent;
      $('hp-stage').textContent = 'Отправляем отчёт…';
      doctor.closest('section').setAttribute('aria-busy','true');
      var packet = {advisor:!$('hp-ai').hidden && $('hp-consent').checked,text:$('hp-result').textContent, n_img:0, diag:{quick:summary,
        platform:nativeValue('getPlatform','web'),version:nativeValue('getVersion','web'),vpn:summary.vpn}};
      try {
        if (window.crypto && crypto.getRandomValues) packet.receipt = Array.from(crypto.getRandomValues(new Uint8Array(16)),function(b){return b.toString(16).padStart(2,'0');}).join('');
        var r = await post('/api/app/feedback',JSON.stringify(packet),10000);
        if (r.status >= 500 || r.status === 408 || r.status === 429) throw Error();
        if (!r.ok) { $('hp-facts').textContent = r.status === 429 ? 'Подождите 30 секунд.' : 'Отчёт не принят. Повторите.'; return; }
        var response = await r.json();
        if (!response.id) throw Error();
        $('hp-facts').textContent = 'Обращение №'+response.id+' принято.' + (packet.advisor ? (response.hint ? ' Рекомендация ИИ. '+response.hint : ' Дополнительного ответа ИИ нет.') : '');
        $('hp-ai').hidden = true;
        report.hidden = true;
      } catch (_) {
        if (await enqueueQuick(packet)) {
          report.hidden = true; report.dataset.pending = packet.receipt;
          $('hp-facts').textContent = 'Отчёт сохранён. Повторим отправку в течение суток при открытом приложении.';
        } else $('hp-facts').textContent = 'Отправка не подтверждена. Повторите при наличии сети.';
      }
      finally {
        doctor.closest('section').removeAttribute('aria-busy');
        $('hp-stage').textContent = previousStage;
        sending = report.disabled = doctor.disabled = false;
      }
    };
  }
  function nativeProbe() {
    if (!N) return Promise.resolve(null);
    var out = { tunnel: null, funnel: null };
    var ps = [];
    if (N.probe) ps.push(liveTunnel().then(function (value) { out.tunnel = value; }));
    // воронка мимо туннеля по нажатию - появится в приложении (задание Codex): N.probeFunnel() -> событие ins:funnel {steps, ...}
    if (N.probeFunnel) ps.push(new Promise(function (res) {
      var done = false, f = function (e) { if (done) return; done = true; window.removeEventListener('ins:funnel', f); out.funnel = (e && e.detail) || null; res(); };
      window.addEventListener('ins:funnel', f); try { N.probeFunnel(); } catch (e) { f(null); }
      setTimeout(function () { f(null); }, 6000);
    }));
    return Promise.all(ps).then(function () { return out; });
  }
  function probeNow() {
    var t0 = Date.now();
    var all = Promise.all([capped(Promise.all(PT.map(function (t) { return probeOne(t, 5000); })), 5600, []), capped(clockSkew(), 3000, null), capped(nativeProbe(), 7300, null)]);
    return all.then(function (r) {
      var res = { t: r[0], ts: Math.floor(t0 / 1000), skew_s: r[1], vpn_observable: !!(N && N.getVpnState), vpn_at: N && N.getVpnState ? N.getVpnState() : 'unknown', ms: Date.now() - t0 };
      if (r[2]) { res.tunnel = r[2].tunnel; res.funnel = r[2].funnel; }
      if (!res.t.length) res.t = PT.map(function (t) { return { id: t.id, ok: false, err: 'skipped' }; });
      if (window.INS_LOG) window.INS_LOG('help.probe', { ms: res.ms, ok: res.t.filter(function (x) { return x.ok; }).map(function (x) { return x.id; }).join(','), skew: res.skew_s });
      return res;
    });
  }
  function collect() {
    var pings = [];
    function series(i) { return i >= 2 ? Promise.resolve() : pingOnce().then(function (v) { pings.push(v); return series(i + 1); }); }
    // 30.09 (владелец): сайты, которые человек упомянул в тексте («не открывается ozon.ru»), проверяем так же - до 3 штук
    var own = [], seen = {};
    ((text.value || '').toLowerCase().match(/(?:[a-z0-9а-яё-]+\.)+(?:[a-z]{2,}|рф)/g) || []).forEach(function (d) {
      if (own.length < 3 && !seen[d] && !/^(www\.)?(google|youtube|ya|telegram)\./.test(d)) { seen[d] = 1; own.push([d, 'https://' + d + '/favicon.ico']); }
    });
    // 01.10 22:05 (обращение №18): предел 3,5 с - на каждый сайт отдельно. Был на все сразу: один медленный сайт - и в отчёт
    // шло «нет ответа» у всех шести, хотя они открывались (проба в ту же секунду - всё ✓)
    var all = TESTS.concat(own), sites = Promise.all(all.map(function (t) { return capped(siteTest(t), 3500, [t[0], 'нет ответа 3,5 с']); }));
    return capped(series(0), 3500, null).then(function () { return sites; }).then(function (st) {
      var ok = pings.filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; });
      var diag = null;
      try { if (N && N.getDiag) diag = JSON.parse(N.getDiag() || '{}'); } catch (e) {}
      if (!diag && window.__INS_HEALTH) diag = window.__INS_HEALTH;
      var ua = navigator.userAgent, os = (ua.match(/Android [\d.]+/) || ua.match(/iPhone OS [\d_]+/) || ua.match(/Mac OS X [\d_]+/) || ua.match(/Windows NT [\d.]+/) || [''])[0];
      var c = navigator.connection || {};
      return {
        platform: N ? (N.getPlatform ? N.getPlatform() : 'android') : (tg && tg.initData ? 'telegram-' + (tg.platform || '') : 'web'),
        version: N && N.getVersion ? N.getVersion() : 'web',
        version_code: diag && diag.vc ? diag.vc : '',
        model: N && N.getModel ? N.getModel() : '',
        os: os.replace(/_/g, '.'),
        vpn: N && N.getVpnState ? N.getVpnState() : document.body.getAttribute('data-state'),
        vpn_observable: !!(N && N.getVpnState),
        protocol: (document.getElementById('st-proto-val') || {}).textContent || '',
        ping: ok.length ? ok[Math.floor(ok.length / 2)] + ' мс' + (ok.length < pings.length ? ' (потери ' + (pings.length - ok.length) + '/3)' : '') : 'нет ответа',
        pings: pings,
        net: [c.type, c.effectiveType, c.downlink ? c.downlink + ' Мбит/с' : '', c.rtt ? 'rtt ' + c.rtt : ''].filter(Boolean).join(' · '),
        diag: diag,
        sites: st,
        online: navigator.onLine, vis: document.visibilityState,
        conn: { type: c.type || '', eff: c.effectiveType || '', down: c.downlink || null, rtt: c.rtt || null, save: !!c.saveData },
        tz: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })(),
        state: document.body.getAttribute('data-state') || '', page: document.body.getAttribute('data-page') || '',
        ua: ua.slice(0, 160),
        events: (window.__INS_RECENT || []).slice(-60),
        // 01.10: история 10 минут, последнее подключение, чипы, состояние кнопки - против ловушки «VPN выключен, потому что выключил сам»
        hist: (window.__INS_HIST || []).slice(-80),   // сервер хранит не больше 80 записей списка - шлём последние
        last: window.__INS_LAST || null,
        ui: { btn: (function () { var b = document.getElementById('btn-connect'); return b ? String(b.textContent || '').trim().slice(0, 30) : ''; })(),
              open_s: Math.round((performance.now ? performance.now() : 0) / 1000), hotspot: (function () { try { return N && N.isHotspot ? !!N.isHotspot() : null; } catch (e) { return null; } })() }
      };
    });
  }

  send.addEventListener('click', function () {
    var msg = (text.value || '').trim();
    if (!msg && !shots.length) { setNote('Добавьте текст или фото. Без них можно отправить отчёт выше.', 'is-err'); text.focus(); return; }
    send.setAttribute('aria-busy','true');
    send.disabled = true; send.querySelector('span').textContent = 'ПРОВЕРЯЕМ СВЯЗЬ…'; setNote('');
    var payload = null;
    Promise.all([collect(), capped(probeNow(), 7800, { t: [], skipped: true })]).then(function (r) {
      var diag = r[0]; diag.probe = r[1]; if (summary && !summary.changed && Date.now()/1000-summary.checked_at <= 300 && !changed(summary)) diag.quick = summary;
      send.querySelector('span').textContent = 'ОТПРАВЛЯЕМ…';
      payload = { text: msg, n_img: shots.length, diag: diag };
      return post('/api/app/feedback', JSON.stringify(payload), 15000).catch(function () { throw 'net'; });
    }).then(function (r) {
      if (r.status === 429) throw 'often';
      if (r.status === 413) throw 'big';
      if (!r.ok) throw 0;
      return r.json();
    }).then(function (d) {
      // скриншоты - по одному запросу (предел тела на сервере 2 МБ); не прошёл один - остальные всё равно шлём
      var fails = 0;
      return shots.reduce(function (p, img, i) {
        return p.then(function () {
          send.querySelector('span').textContent = 'СКРИНШОТ ' + (i + 1) + ' ИЗ ' + shots.length + '…';
          return fetch('/api/app/feedback/' + d.id + '/image', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ up: d.up, img: img }) }).then(function (r) { if (!r.ok) fails++; }, function () { fails++; });
        });
      }, Promise.resolve()).then(function () { d.fails = fails; return d; });
    }).then(function (d) {
      haptic('ok');
      if (window.INS_LOG) window.INS_LOG('help.sent', { id: d.id, img: shots.length, fails: d.fails || 0 });
      text.value = ''; shots = []; draw();
      setNote('Получили, спасибо! Обращение №' + d.id + (d.fails ? '. Фото не дошло: ' + d.fails : ''), 'is-ok');
      setTimeout(function () { setNote(NOTE0); }, 6000);
      burst(send); send.querySelector('span').textContent = 'ОТПРАВЛЕНО ✓';
      setTimeout(function () { send.classList.remove('is-sent'); send.disabled = false; send.querySelector('span').textContent = 'ОТПРАВИТЬ'; }, 4200);
    }).catch(function (e) {
      send.disabled = false; send.querySelector('span').textContent = 'ОТПРАВИТЬ';
      if (e === 'net' || e === 0 || e == null || (e && e.name)) {
        // Нет связи: сохраняем отчёт и доставляем после восстановления сети.
        if (payload) { var q = qGet(); payload.diag = payload.diag || {}; payload.diag.queued = Date.now(); payload.n_img = 0; q.push(payload); qSet(q); }
        if (window.INS_LOG) window.INS_LOG('help.net_fail', { img: shots.length });
        note.className = 'hp-note is-err';
        note.textContent = 'Нет связи с нашим сервером. Сообщение сохранено и отправится само, когда связь появится.';
        return;
      }
      setNote(e === 'often' ? 'Подождите полминуты и отправьте снова' : e === 'big' ? 'Фото слишком большие - уберите одно' :
        'Не удалось отправить. Попробуйте ещё раз', 'is-err');
    }).finally(function () { send.removeAttribute('aria-busy'); });

  });
})();
