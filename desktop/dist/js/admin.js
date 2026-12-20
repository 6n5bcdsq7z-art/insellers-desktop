(function () {
  'use strict';
  // Админка владельца (2026-09-23): нажатие на «око» -> /api/admin/check. Доступ решает ТОЛЬКО бэкенд
  // (initData HMAC / токен приложения + ADMIN_IDS). Не админ - 404, и око просто моргает (eye.js).
  var btn = document.getElementById('eye-btn');
  if (!btn) return;
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var H = {}; if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  var NATIVE = window.InsellersNative || null;
  if (!(tg && tg.initData) && NATIVE && NATIVE.getToken) { try { var t = NATIVE.getToken(); if (t) H['X-App-Token'] = t; } catch (e) {} }

  var sh = null, timer = null, tab = 'home', data = null;
  var RANGE = {}, CAL_APPLY = {}, CAL_MAX = {}, RNG_SET = {}, RNG_LIVE = {};   // 01.10 16:23: ползунки периода (rng) - что делать при прокрутке и при отпускании
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ago(ts) { if (!ts) return '-'; var s = Math.max(0, Math.round(Date.now() / 1000 - ts));    // 01.10 18:38 (владелец): дальше суток - дни, дальше месяца - месяцы, а не «847 ч»
    if (s < 90) return s + ' с назад'; if (s < 5400) return Math.round(s / 60) + ' мин назад'; if (s < 36 * 3600) return Math.round(s / 3600) + ' ч назад';
    var d = Math.round(s / 86400); if (d < 45) return d + ' ' + plu(d, 'день', 'дня', 'дней') + ' назад';
    var m = Math.round(d / 30.4); if (m < 12) return m + ' ' + plu(m, 'месяц', 'месяца', 'месяцев') + ' назад';
    var y = Math.round(d / 365); return y + ' ' + plu(y, 'год', 'года', 'лет') + ' назад'; }
  function when(ts) { if (!ts) return '-'; var d = new Date(ts * 1000); return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function day(ts) { if (!ts) return '-'; return new Date(ts * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
  function pct(x) { return x == null ? '-' : Math.round(x * 100) + '%'; }

  function build() {
    sh = document.createElement('div');
    sh.className = 'sheet sheet-admin';
    // 30.09 20:40 (владелец: «слистывать вниз свайпом»): шапка (заголовок + вкладки) закреплена сверху и служит ручкой - потянул вниз
    // из любого места прокрутки - панель закрылась; окно заканчивается над полосой рекламы
    sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card" style="max-height:min(96vh,calc(100% - 40px));min-height:min(96vh,calc(100% - 40px));overflow:auto"><div class="ax-head" data-grip><span class="sheet-grip"></span>' +
      '<div class="sheet-title">ПАНЕЛЬ ВЛАДЕЛЬЦА</div>' +
      // 29.09 (владелец): какая версия мини-аппа выложена и к какой стабильной точке можно вернуться (нажатие - как)
      '<button type="button" class="adm-ver" id="adm-ver">версия…</button>' +
      // 30.09 19:24 (владелец: «информативно, но не перегружено; кнопка Мозг»): 6 вкладок вместо 8 - Главная, Люди, Мозг, Серверы
      // (+ пути и DNS свёрнуто), Реклама (коротко + подробно), Сигналы (обращения + логи); на вкладках - счётчики
      '<div class="ax-tabs">' +
      // 01.10 (владелец): значки - линиями, как нижние кнопки приложения; «Сигналы» -> «Система» (внутри Обращения и Логи)
      [['home', '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>', 'Главная'],
       ['cli', '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.2a3 3 0 010 5.6"/><path d="M17.5 14.8c1.7.6 2.7 2.2 3 4.7"/>', 'Пользователи'],
       ['brain', '<circle cx="12" cy="5" r="1.8"/><circle cx="5" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/><circle cx="8" cy="19" r="1.8"/><circle cx="16" cy="19" r="1.8"/><circle cx="12" cy="12" r="2.2"/><path d="M12 6.8v3M6.7 12h3.1M14.2 12h3.1M10.6 13.8l-1.7 3.5M13.4 13.8l1.7 3.5M6.5 10.8l4-4.6M17.5 10.8l-4-4.6"/>', 'MOZG'],
       ['srv', '<rect x="4" y="4" width="16" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="16" height="6.5" rx="1.6"/><path d="M7.5 7.25h.01M7.5 16.75h.01M11 7.25h5M11 16.75h5"/>', 'Серверы'],
       ['ads', '<path d="M4 10v4a1 1 0 001 1h2l6 4V5L7 9H5a1 1 0 00-1 1z"/><path d="M16.5 9a4 4 0 010 6M19 6.5a7.5 7.5 0 010 11"/>', 'Реклама'],
       ['ann', '<path d="M4 5h16v12H8l-4 3z"/>', 'Объявления'],
       ['logs', '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>', 'Логи'],
       ['sig', '<rect x="3.5" y="4.5" width="17" height="15" rx="2.2"/><path d="M3.5 8.5h17M7.5 12.5l2.5 2-2.5 2M12.5 16.5h4"/>', 'Обращения']].map(function (p) {
        return '<button type="button" class="ax-tab" data-tab="' + p[0] + '"><svg viewBox="0 0 24 24">' + p[1] + '</svg><b>' + p[2] + '</b><em class="ax-badge" data-badge="' + p[0] + '"></em></button>';
      }).join('') + '</div></div><div id="adm-body" class="sheet-text">Загрузка…</div></div>';
    document.body.appendChild(sh);
    sh.querySelector('.sheet-bg').addEventListener('click', close);
    sh.querySelectorAll('[data-tab]').forEach(function (b) { b.addEventListener('click', function () {
      var t = b.getAttribute('data-tab'); if (t === tab) return;
      goTab(t, function () { if (tab === 'cli') searchUsers(); if (tab === 'ann') annLoad(); if (tab === 'sig' || tab === 'home') loadFb(); }); }); });
  }
  // 01.10 03:35 (владелец: «с Системы на Рекламу - резкий срыв панели, нужна плавность, как пирамида → «Пригласи друга»»):
  // смена вкладки - старое содержимое за 0,14 с гаснет, окно плавно меняет высоту (0,42 с, та же кривая, что у выезжающих окон),
  // новое проявляется с небольшим подъёмом. Без анимаций в системе - сразу.
  // 01.10 20:42 (владелец: «с Рекламы на Систему резко обрывается плашка - максимально плавно»): высота окна раньше не
  // анимировалась - общий стиль окна (transition: transform … !important) перебивал наш transition: height. Теперь переход
  // ставится с приоритетом; старое гаснет 0,16 с, окно плавно меняет высоту 0,5 с, новое проявляется с подъёмом. И любая
  // поздняя догрузка данных (раздел дорисовался) тоже меняет высоту плавно - следит ResizeObserver.
  var tabBusy = 0, hAnim = false, hLast = 0, hT = 0;
  var H_EASE = 'height .5s cubic-bezier(.22,.9,.24,1)';
  function cardH(card, from, to) {
    clearTimeout(hT); hAnim = true;
    card.style.setProperty('transition', 'none', 'important'); card.style.height = from + 'px'; void card.offsetHeight;
    card.style.setProperty('transition', H_EASE, 'important'); card.style.height = to + 'px';
    hT = setTimeout(function () { card.style.removeProperty('transition'); card.style.height = ''; hAnim = false; hLast = card.getBoundingClientRect().height; }, 520);
  }
  function watchH() {
    var card = sh && sh.querySelector('.sheet-card'), body = sh && sh.querySelector('#adm-body');
    if (!card || !body || card.__ro || !window.ResizeObserver) return;
    hLast = card.getBoundingClientRect().height;
    card.__ro = new ResizeObserver(function () {
      // 02.10 04:40: менять высоту прямо в колбэке нельзя - «ResizeObserver loop completed with undelivered notifications»
      // (десятки записей в журнале 01.10). Считаем и меняем в следующем кадре, один раз на пачку уведомлений.
      if (hAnim || !sh.classList.contains('is-open') || card.__roQ) return;
      card.__roQ = requestAnimationFrame(function () {
        card.__roQ = 0;
        if (hAnim || !sh.classList.contains('is-open')) return;
        var h1 = card.getBoundingClientRect().height;
        if (hLast && Math.abs(h1 - hLast) > 6 && !document.body.classList.contains('noanim')) cardH(card, hLast, h1);
        else hLast = h1;
      });
    });
    card.__ro.observe(body);
  }
  function goTab(t, after) {
    var card = sh.querySelector('.sheet-card'), body = sh.querySelector('#adm-body');
    watchH();
    var noanim = document.body.classList.contains('noanim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (noanim || !card || !body) { tab = t; animNext(); render(); if (card) card.scrollTop = 0; if (after) after(); return; }
    var my = ++tabBusy, h0 = card.getBoundingClientRect().height;
    hAnim = true; clearTimeout(hT);
    card.style.setProperty('transition', 'none', 'important'); card.style.height = h0 + 'px';   // окно держит высоту, пока старое гаснет
    body.classList.remove('ax-swap-in'); body.classList.add('ax-swap-out');
    sh.querySelectorAll('[data-tab]').forEach(function (x) { x.classList.toggle('is-on', x.getAttribute('data-tab') === t); });
    setTimeout(function () {
      if (my !== tabBusy) return;
      tab = t; animNext(); render(); card.scrollTop = 0;
      body = sh.querySelector('#adm-body'); body.classList.remove('ax-swap-out'); void body.offsetWidth; body.classList.add('ax-swap-in');
      card.style.height = ''; var h1 = card.getBoundingClientRect().height;
      cardH(card, h0, h1);
      setTimeout(function () { if (my === tabBusy) body.classList.remove('ax-swap-in'); }, 560);
      if (after) after();
    }, 160);
  }

  function close() {
    if (reviewState.controller) reviewState.controller.abort();
    reviewState.controller=null; reviewState.result=null; reviewState.busy=false; reviewState.query=''; reviewState.source='';
    if (sh && sh.querySelector('#adm-body .lr')) sh.querySelector('#adm-body').innerHTML='';
    if (sh) sh.classList.remove('is-open'); if (timer) { clearInterval(timer); timer = null; } }
  var VER = null;
  // что поменяли в версии приложения: Android - /app/version.json, ПК - /app/desktop/latest.json (владельцу сервер отдаёт кандидата)
  function appNotes(app) {
    var plat = ''; try { plat = String((window.InsellersNative.getPlatform && window.InsellersNative.getPlatform()) || ''); } catch (e) {}
    var desk = /mac|win|desk|linux/i.test(plat), u = desk ? '/app/desktop/latest.json' : '/app/version.json';
    var show = function (t) { window.insDialog({ title: 'ВЕРСИЯ ПРИЛОЖЕНИЯ ' + app, text: t, ok: 'Понятно', cancel: false }); };
    fetch(u, { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      j = j || {};
      var ver = String(j.versionName || j.version || ''), n = j.notes || j.changes || j.whats_new || '';
      if (Array.isArray(n)) n = n.map(function (x) { return '• ' + x; }).join('\n');
      n = String(n || '').trim();
      var generic = !n || /^обновление insellers vpn\.?$/i.test(n);
      var same = !ver || ver === app || ver.replace(/^v/, '') === app;
      var t = generic ? 'Список изменений для этой сборки не записан.' : n;
      if (!same) t = 'Установлена ' + app + ', последняя сборка - ' + ver + '.\n\nЧто в последней:\n' + t;
      show(t);
    }).catch(function () { show('Не удалось получить список изменений.'); });
  }
  // 01.10 01:06 (владелец): версия - справа вверху, на одной линии с полоской-ручкой (CSS), выравнивать не нужно
  function alignVer() {}
  function loadVersion() {
    var el = document.getElementById('adm-ver'); if (!el) return;
    // 30.09 16:40 (владелец): версия - маленьким шрифтом в правом верхнем углу: приложение (или Telegram) · страница (коммит)
    var app = ''; try { var N = window.InsellersNative; app = N && N.getVersion ? String(N.getVersion() || '') : ''; } catch (e) {}
    // 01.10 (владелец): «Версия приложения 1.0.141», по нажатию - что в ней поменяли (notes из version.json / latest.json сборки)
    var appTxt = app ? esc(app) : '';   // 01.10 02:42 (владелец): только цифры версии
    el.innerHTML = appTxt; setTimeout(alignVer, 0); setTimeout(alignVer, 600);
    fetch('/api/admin/version', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
      if (!v || !v.commit) return;
      VER = v;
      el.innerHTML = (app ? appTxt : esc(v.commit)) + (v.at_stable ? ' <i class="is-ok">✓</i>' : '');
      alignVer();
      el.classList.toggle('is-stable', !!v.at_stable);
    }).catch(function () {});
    el.onclick = function () {
      if (app) return appNotes(app);
      var v = VER || {};
      var t = 'Сейчас выложен коммит ' + (v.commit || '?') + (v.subject ? ' («' + v.subject + '»)' : '') + '.\n\n' +
        (v.stable ? 'Стабильная точка: ' + v.stable + ' (коммит ' + (v.stable_commit || '?') + ')' + (v.at_stable ? ' - сейчас стоит именно она.' : ' - после неё ' + (v.behind || '?') + ' правок.') + '\n\n' : '') +
        'Вернуться к стабильной: напишите Codex в чате «откати мини-апп на ' + (v.stable || 'stable-…') + '» - он вернёт main к этой метке, через 2 минуты autopull выложит. Серверную часть (бот, подписки, DNS) откатывает Codex по копиям /root/backups. Подробно: docs/ROLLBACK.md в репозитории.';
      window.insDialog({ title: 'ВЕРСИЯ МИНИ-АППА', text: t, ok: 'Понятно', cancel: false });
    };
  }

  var STATUS = { ok: ['ok', 'Работает'], degraded: ['warn', 'С перебоями'], down: ['down', 'Недоступен'] };
  // График за сутки: линия — пинг из России, полоски снизу — доля успешных проверок в каждом замере.
  function spark(series) {
    var pts = (series || []).filter(function (p) { return p && p.ts; });
    if (pts.length < 2) return '<div class="adm-spark adm-spark-empty">График появится после нескольких проверок</div>';
    var W = 300, H = 64, top = 6, lineH = 40, t0 = pts[0].ts, t1 = pts[pts.length - 1].ts || t0 + 1;
    var pings = pts.map(function (p) { return p.ping_ms; }).filter(function (v) { return v != null; });
    var mx = Math.max(100, Math.max.apply(null, pings.length ? pings : [100]) * 1.15);
    function x(t) { return ((t - t0) / Math.max(1, t1 - t0)) * (W - 4) + 2; }
    var bw = Math.max(1.5, (W - 4) / pts.length - 1), bars = '', path = '', pen = false;
    pts.forEach(function (p) {
      var r = p.ok_ratio == null ? null : p.ok_ratio;
      var c = r == null ? 'var(--adm-gray)' : r >= 0.9 ? 'var(--adm-ok)' : r >= 0.5 ? 'var(--adm-warn)' : 'var(--adm-down)';
      bars += '<rect x="' + (x(p.ts) - bw / 2).toFixed(1) + '" y="' + (H - 10) + '" width="' + bw.toFixed(1) + '" height="8" rx="1" fill="' + c + '"/>';
      if (p.ping_ms == null) { pen = false; return; }
      var y = top + lineH - (p.ping_ms / mx) * lineH;
      path += (pen ? 'L' : 'M') + x(p.ts).toFixed(1) + ' ' + y.toFixed(1); pen = true;
    });
    return '<svg class="adm-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<line x1="0" x2="' + W + '" y1="' + (top + lineH) + '" y2="' + (top + lineH) + '" class="adm-axis"/>' +
      (path ? '<path d="' + path + '" class="adm-line"/>' : '') + bars + '</svg>' +
      '<div class="adm-spark-legend"><span>' + when(t0) + '</span><span>пинг, макс ' + Math.round(mx / 1.15) + ' мс</span><span>сейчас</span></div>';
  }
  function cell(label, val, cls) { return '<div class="adm-cell' + (cls ? ' ' + cls : '') + '"><small>' + label + '</small><b>' + val + '</b></div>'; }
  function ratioCls(o) { return !o || !o.total ? '' : o.ok === o.total ? 'is-ok' : o.ok ? 'is-warn' : 'is-down'; }
  function srvCard(s) {
    var key = String(s.name).replace(/^\S+\s/, ''), snap = (data.snapshots || {})[key] || {}, sv = snap.services || {};
    var st = STATUS[s.status] || ['none', 'Нет данных'];
    var svc = Object.keys(sv).map(function (k) { return '<span class="adm-svc ' + (sv[k] === 'active' ? 'is-ok' : 'is-down') + '">' + esc(k) + '</span>'; }).join('');
    var tcp = s.tcp_ok || {}, http = s.http_ok || {};
    var sx = ((data.servers_ext || {}).servers || {})[key] || null, bill = (sx && sx.billing) || {};
    if (!s.cost_month && bill.price) { s.cost_month = bill.price; s.cost_currency = bill.currency || ''; }
    if (!s.paid_until && bill.paid_until) s.paid_until = bill.paid_until;
    return '<div class="adm-card adm-' + st[0] + (s.best ? ' is-best' : '') + '">' +
      '<div class="adm-head"><b class="adm-name">' + esc(s.name) + '</b>' +
        (s.best ? '<span class="adm-best">ЛУЧШИЙ СЕЙЧАС</span>' : '') +
        '<span class="adm-pill"><i></i>' + st[1] + '</span></div>' +
      '<small class="adm-meta">' + esc(s.hoster) + ' · ' + esc(s.country) + ' · ' + esc(s.ip) +
        (s.cost_month ? ' · ' + esc(s.cost_month) + ' ' + esc(s.cost_currency || '') + '/мес' : '') +
        (s.paid_until ? ' · оплачен до ' + day(s.paid_until) : '') + '</small>' +
      '<div class="adm-grid">' +
        cell('Пинг из РФ', s.ping_ms == null ? '—' : s.ping_ms + ' мс', s.ping_ms == null ? '' : s.ping_ms < 120 ? 'is-ok' : s.ping_ms < 300 ? 'is-warn' : 'is-down') +
        cell('Порт 443', (tcp.total ? tcp.ok + '/' + tcp.total : '—'), ratioCls(tcp)) +
        cell('≥64 КБ', (http.total ? http.ok + '/' + http.total : '—'), ratioCls(http)) +
        cell('Проверка', ago(s.last_check)) +
      '</div>' + spark(s.series) +
      '<small class="adm-meta">В подписках: ' + (s.active ? '<b class="is-ok">да</b>' : '<b class="is-down">убран</b> - ' + esc(s.removed_reason || '')) + '</small>' +
      (snap.ext || sx ? srvExt(snap, sx) :
      ((snap.cpu != null || svc) ? '<small class="adm-meta">Сервер: CPU ' + (snap.cpu == null ? '—' : snap.cpu + '%') + ' · RAM ' + (snap.ram == null ? '—' : snap.ram + '%') +
        ' · диск ' + (snap.disk == null ? '—' : snap.disk + '%') + ' · ' + (snap.mbps == null ? '—' : snap.mbps + ' Мбит/с') + ' · онлайн ' + (snap.online == null ? '—' : snap.online) + '</small>' +
        (svc ? '<div class="adm-svcs">' + svc + '</div>' : '') : '')) +
      (s.active ? '' : '<button type="button" class="adm-restore" data-restore="' + s.id + '">ВЕРНУТЬ В ПОДПИСКИ</button>') + '</div>';
  }

  // ======================= 01.10 03:34 (владелец): серверы - как площадки рекламы: сверху одна строка итогов, ниже карточки
  // серверов; стрелка раскрывает график по времени (кнопки-метрики под ним: онлайн, трафик, CPU, RAM, работал, пинг, порт)
  // и всё остальное о сервере. История - /api/admin/servers/history (снимки rotd, 7 дней), пинг и порт - проверки из РФ (series).
  var SRV_OPEN = {}, SRV_MET = {}, srvH = 24, PER_T = { 24: '24ч', 72: 'за 3 дня', 168: 'за 7 дн' };
  function srvKey(s) { return String(s.name).replace(/^\S+\s/, ''); }
  function mbpsF(x) { return x == null ? '—' : (x < 10 ? Math.round(x * 10) / 10 : Math.round(x)) + ' Мбит/с'; }
  function pctF(x) { return x == null ? '—' : Math.round(x) + '%'; }
  var SRV_M = [
    ['online', 'Онлайн', function (r) { return r.online; }, function (x) { return x == null ? '—' : nn(x) + ' чел.'; }, '#8fb6ff'],
    ['mbps', 'Трафик', function (r) { return r.mbps; }, mbpsF, '#e3bd62'],
    ['cpu', 'CPU', function (r) { return r.cpu; }, pctF, '#ef9a5b'],
    ['ram', 'RAM', function (r) { return r.ram; }, pctF, '#c89bff'],
    ['up', 'Работал', function (r) { return r.up == null ? null : r.up * 100; }, pctF, '#4fd08a'],
    ['ping', 'Пинг из РФ', function (r) { return r.ping; }, function (x) { return x == null ? '—' : Math.round(x) + ' мс'; }, '#7fd6e6'],
    ['port', 'Порт 443', function (r) { return r.ok == null ? null : r.ok * 100; }, pctF, '#9fdc8a']
  ];
  // проверки из РФ (series) - в те же корзины, что история
  function srvChecks(series, hours) {
    var now = Date.now() / 1000, since = now - hours * 3600, step = Math.max(300, Math.floor(hours * 3600 / 36)), B = {};
    (series || []).forEach(function (p) {
      if (!p || !p.ts || p.ts < since) return; var b = since + Math.floor((p.ts - since) / step) * step, c = B[b] || (B[b] = { ts: b, pn: [], ok: [] });
      if (p.ping_ms != null) c.pn.push(p.ping_ms); if (p.ok_ratio != null) c.ok.push(p.ok_ratio);
    });
    return Object.keys(B).sort().map(function (k) { var c = B[k], a = function (xs) { return xs.length ? xs.reduce(function (s2, x) { return s2 + x; }, 0) / xs.length : null; }; return { ts: c.ts, ping: a(c.pn), ok: a(c.ok) }; });
  }
  function hhm(ts) { var d = new Date(ts * 1000); return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' }); }
  function dmh(ts) { var d = new Date(ts * 1000); return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' }).replace(',', ''); }
  // ======================= 01.10 20:21 (владелец: «проще и информативнее, полная информация на графиках»): вкладка «Серверы» 2.0
  // сверху итоги за период; карточка каждого сервера открыта сразу: одна фраза простыми словами, 4 цифры с цветом, полоса
  // доступности за период (наведение - когда не отвечал), деньги крупно; ниже - один общий график «Сравнение серверов»
  // (NL-1 и NL-2 парой столбиков), кнопки Онлайн / Трафик / Процессор / Пинг / Доступность, под графиком - среднее и пик.
  var SRV_CM = 'online', SRV_C1 = '#e3bd62', SRV_C2 = '#8fb6ff';
  function srvList() { return (data.servers || []).slice().sort(function (a, b) { return srvKey(a) < srvKey(b) ? -1 : 1; }); }
  function srvView() {
    sh30Load(); var SHV = shistNow() || {}; data.shv = SHV;
    var S = srvList(), ext = (data.servers_ext || {}).servers || {}, HS = SHV.servers || {};
    if (data.phist === undefined) loadPhist();
    if (data.slive === undefined) sliveLoad(true);
    var up = S.filter(function (s) { return s.status === 'ok'; }).length, online = 0, q = [0, 0];
    S.forEach(function (s) {
      var k = srvKey(s), sx = ext[k] || {}, snap = (data.snapshots || {})[k] || {};
      var onw = (data.online_now || {})[k];   // 02.10: один источник с «Пользователи → В сети»
      online += onw ? onw.total : (sx.online && sx.online.people != null) ? sx.online.people : (snap.online || 0);
      var qq = sx.quality_24h || {}; Object.keys(qq).forEach(function (p) { var x = qq[p]; if (x.connect_pct != null && x.n) { q[0] += x.connect_pct * x.n; q[1] += x.n; } });
    });
    var TT = (SHV.hours === srvH && SHV.totals) || null, pgb = null;
    if (TT) { pgb = 0; Object.keys(TT).forEach(function (n) { pgb += +TT[n].gb || 0; }); }
    var h = rngRow('srv', srvH / 24, 1, 30);
    // 01.10 20:42 (владелец): плитки итогов (работают / онлайн / трафик / успех) убраны - это видно в карточках и на других вкладках
    h += '<div class="sv2-list">' + hetznerCard() + S.map(function (s, i) { return srvCard2(s, i + 1, ext[srvKey(s)] || null, HS[srvKey(s)] || [], TT && TT[srvKey(s)]); }).join('') + '</div>';
    // 01.10 21:30 (владелец): «Сравнение серверов» убрано - графики есть в каждой карточке
    return h;
  }
  var SRV_SUB = 'srv';
  function srvSubTabs() {
    var T = [['srv','Серверы'],['paths','Пути'],['dns','DNS-фильтр']];
    return '<div class="sv5-tabs">' + T.map(function (x) { return '<button type="button" class="' + (SRV_SUB === x[0] ? 'is-on' : '') + '" data-srvsub="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-srvsub]'); if (!b || !sh || !sh.contains(b)) return;
    SRV_SUB = b.getAttribute('data-srvsub'); animNext(); render();
  });
  // 01.10 22:20 (владелец): все логи вкладки - здесь: серверы и DNS-фильтр
  function srvLogsView() {
    return '<div class="sv5-logs">' + logsRow('srv', data.srvlog, 'Серверы') + '<small class="dg-note">Проблемы людей (провайдеры и пути, приложения, телефоны, события), тревоги, выключения и возвраты, падения служб, проверки из России, нагрузка и трафик.</small>' +
      logsRow('dns', data.dnslog, 'DNS-фильтр') + '<small class="dg-note">Базы и раскатка, что режет фильтр по дням, свой DNS, жалобы людей, исключения, кандидаты самообучения, решения, ночной робот.</small></div>';
  }
  // ===== 01.10 21:51 «Пути»: тепловая карта провайдер × путь (успех), мобильный / Wi-Fi, приложения, устройства, датчики, свежие проблемы
  function succOf(x) { var n = (x.ok || 0) + (x.stuck || 0); return n ? (x.ok || 0) / n : null; }
  function protocolKeys(ps) { return Object.keys(ps || {}).filter(function (k) { return k !== 'unknown'; }); }
  function sCol(r) { return r == null ? 'rgba(255,255,255,.05)' : r >= 0.9 ? 'rgba(79,208,138,' + (0.25 + r * 0.55).toFixed(2) + ')' : r >= 0.7 ? 'rgba(240,180,58,.55)' : 'rgba(239,107,91,' + (0.4 + (1 - r) * 0.45).toFixed(2) + ')'; }
  function hbar(rows, fmt, col) {   // горизонтальные полосы: [подпись, значение, подсказка, цвет?]
    var mx = 0; rows.forEach(function (r) { if (r[1] > mx) mx = r[1]; }); mx = mx || 1;
    return '<div class="sv5-hb">' + rows.map(function (r) {
      return '<div class="sv5-hr" title="' + esc(r[2] || '') + '"><span>' + r[0] + '</span><i><b style="width:' + (r[1] / mx * 100).toFixed(1) + '%;background:' + (r[3] || col) + '"></b></i><em>' + fmt(r[1]) + '</em></div>';
    }).join('') + '</div>';
  }
  function pathsView2(d) {
    if (d === undefined) return '<div class="ax-skel"><i></i><i></i><i></i></div>';
    if (!d) return '<small class="dg-note">Данных о путях пока нет.</small>';
    var h = rng('diag', diagHours / 24, 1, 7);
    var isp = (d.by_isp || []).filter(function (x) { return (x.users || 0) > 0; }).sort(function (a, b) { return (b.users || 0) - (a.users || 0); }).slice(0, 14);
    // KPI
    var ok = 0, st = 0, ppl = 0; isp.forEach(function (x) { ppl += x.users || 0; Object.keys(x.paths || {}).forEach(function (k) { ok += x.paths[k].ok || 0; st += x.paths[k].stuck || 0; }); });
    var bad = isp.filter(function (x) { var r = succOf({ ok: Object.keys(x.paths || {}).reduce(function (a, k) { return a + (x.paths[k].ok || 0); }, 0), stuck: Object.keys(x.paths || {}).reduce(function (a, k) { return a + (x.paths[k].stuck || 0); }, 0) }); return r != null && r < 0.7; }).length;
    // 02.10 (владелец «да», предложение 10): первой - доля 10-мин окон с удачей по людям (телефон x 10 мин), сырые рукопожатия - второй «с повторами»
    var wn = 0, wo = 0; isp.forEach(function (x) { var w = x.win || {}; wn += w.n || 0; wo += w.ok || 0; });
    h += '<div class="sv5-kpi"><div><b class="' + (wn && wo / wn >= 0.9 ? 'is-ok' : 'is-warn') + '">' + (wn ? Math.round(wo * 100 / wn) + '%' : '—') + '</b><small>окон с удачей (по людям)</small></div>' +
      '<div><b class="' + (succOf({ ok: ok, stuck: st }) >= 0.9 ? 'is-ok' : 'is-warn') + '">' + (ok + st ? Math.round(ok * 100 / (ok + st)) + '%' : '—') + '</b><small>рукопожатий прошло (с повторами)</small></div>' +
      '<div><b>' + nn(ppl) + '</b><small>людей · ' + nn(isp.length) + ' пров.</small></div><div><b class="' + (bad ? 'is-down' : 'is-ok') + '">' + bad + '</b><small>с проблемами</small></div></div>';
    // тепловая карта
    var unclassified = isp.reduce(function (n, x) { return n + (((x.paths || {}).unknown || {}).stuck || 0); }, 0);
    if (unclassified) h += '<small class="dg-note">Без определённого протокола: ' + nn(unclassified) + '. Эти отказы учитываются в общей статистике, но не в сравнении протоколов.</small>';
    var cols0 = {}; isp.forEach(function (x) { protocolKeys(x.paths).forEach(function (k) { var t = (x.paths[k].ok || 0) + (x.paths[k].stuck || 0); cols0[k] = (cols0[k] || 0) + t; }); });
    var C = Object.keys(cols0).sort(function (a, b) { return cols0[b] - cols0[a]; }).slice(0, 6), rt = {}; (d.routing || []).forEach(function (r) { rt[r.asn] = r; });
    if (isp.length && C.length) {
      h += '<div class="dg-sec">КАК ПРОХОДИТ У ПРОВАЙДЕРОВ</div><div class="sv5-hm" style="--c:' + C.length + '"><span></span>' + C.map(function (k) { return '<em>' + esc(PATHS[k] || k) + '</em>'; }).join('');
      isp.forEach(function (x) {
        var first = rt[x.asn] && rt[x.asn].order && rt[x.asn].order[0] ? String(rt[x.asn].order[0]).split('@')[0] : '';
        var w = x.win || {}, wl = w.pct != null ? ' · окон ' + w.pct + '%' + (w.ttfs_min != null ? ' · до 1-й удачи ' + w.ttfs_min + ' мин' : '') : '';
        h += '<span class="sv5-hn"><b>' + (NETI[x.net] || '') + ' ' + esc(String(x.isp || ('AS' + x.asn)).replace(/\s*\(.*\)/, '').slice(0, 22)) + '</b><small>' + (x.users || 0) + ' чел.' + wl + '</small></span>';
        C.forEach(function (k) {
          var c = (x.paths || {})[k] || {}, r = succOf(c), n = (c.ok || 0) + (c.stuck || 0);
          h += '<i class="ax-hit sv5-cell' + (first === k ? ' is-first' : '') + '" style="background:' + sCol(n >= 5 ? r : null) + '" data-tip="' + esc((x.isp || '') + ' · ' + (PATHS[k] || k) + '\n' + (n ? 'успех ' + Math.round(r * 100) + '% · прошло ' + (c.ok || 0) + ', без ответа ' + (c.stuck || 0) : 'не пробовали') + (first === k ? '\nМозг ставит первым' : '')) + '">' + (n >= 5 ? Math.round(r * 100) : n ? '·' : '') + '</i>';
        });
      });
      h += '</div><small class="dg-note">Под именем провайдера - по людям: доля 10-мин окон с хотя бы одной удачей и время до первой удачи. Цифры в клетках - сырые рукопожатия с повторами (один телефон может повторять тысячи раз): % прошедших. Зелёный - проходит, красный - режется. Рамка - путь, который Мозг ставит первым.</small>';
    }
    // мобильный / Wi-Fi
    var bn = d.by_net || {};
    if (bn.mobile || bn.wired) {
      h += '<div class="dg-sec">МОБИЛЬНЫЙ И WI-FI</div><div class="sv5-two">' + [['mobile', '📶 Мобильный'], ['wired', '🏠 Wi-Fi']].map(function (z) {
        var n = bn[z[0]]; if (!n) return '';
        var ks = protocolKeys(n.paths).filter(function (k) { return ((n.paths[k].ok || 0) + (n.paths[k].stuck || 0)) >= 5; }).sort(function (a, b) { return (succOf(n.paths[b]) || 0) - (succOf(n.paths[a]) || 0); });
        return '<div class="sv5-box"><div class="sv4-h"><span>' + z[1] + '</span><b>' + (n.users || 0) + ' чел.</b></div>' +
          hbar(ks.map(function (k) { var r = succOf(n.paths[k]); return [esc(PATHS[k] || k), Math.round(r * 100), 'прошло ' + n.paths[k].ok + ', без ответа ' + n.paths[k].stuck, sCol(r)]; }), function (v) { return v + '%'; }, '#4fd08a') + '</div>';
      }).join('') + '</div>';
    }
    // приложения: полоса - сколько людей, цвет и подпись - у скольких не подключается (01.10 22:10: % по подключениям
    // вводил в заблуждение - один телефон с тысячами повторов давал «INCY 10%»; подробно - в «Логах»)
    var cl = (d.by_client || []).filter(function (c) { return c.users; }).sort(function (a, b) { return (b.users || 0) - (a.users || 0); }).slice(0, 10);
    if (cl.length) {
      var PLN = { android: 'Android', ios: 'iPhone', desktop: 'ПК', macos: 'Mac', windows: 'Windows', linux: 'Linux' };
      h += '<div class="dg-sec">ПРИЛОЖЕНИЯ</div>' + hbar(cl.map(function (c) {
        var bu = c.bad_users || 0, r = c.users ? 1 - bu / c.users : null, cr = succOf(c);
        return [esc((c.client === 'нет данных' ? 'не определено' : c.client) + (PLN[c.platform] ? ' · ' + PLN[c.platform] : '')) + (bu ? ' <small class="is-down">✗ ' + bu + '</small>' : ''),
          c.users || 0, (bu ? 'не подключается у ' + bu + ' из ' + c.users : 'у всех подключается') + (c.version ? ' · версия ' + c.version : '') + (cr != null ? ' · подключений прошло ' + Math.round(cr * 100) + '%' : ''), sCol(r)];
      }), function (v) { return v + ' чел.'; }, '#8fb6ff');
    }
    // датчики в России
    var pr = d.probes || [];
    if (pr.length) {
      var g = {}; pr.forEach(function (p) { var k = p.server + '|' + p.check; (g[k] = g[k] || []).push(p); });
      var CKN = { tcp443: 'порт открыт', tls: 'рукопожатие', http64k: 'загрузка 64 КБ', site: 'контроль' }, CKO = { tcp443: 1, tls: 2, http64k: 3, site: 9 };
      h += '<div class="dg-sec">ДАТЧИКИ В РОССИИ</div><small class="dg-note">Проверки наших серверов из городов России, раз в 30 минут. «Контроль» - обычные сайты: есть ли интернет у самого датчика.</small><div class="sv5-pr">' + Object.keys(g).sort(function (a, b) {
        var A = a.split('|'), B = b.split('|'); return (CKO[A[1]] || 5) - (CKO[B[1]] || 5) || (A[0] < B[0] ? -1 : 1);
      }).map(function (k) {
        var xs = g[k], okn = xs.filter(function (p) { return p.ok; }).length, kk = k.split('|');
        return '<div class="sv5-prr"><span><b>' + esc(kk[0]) + '</b> ' + esc(CKN[kk[1]] || kk[1]) + '</span><span class="sv5-dots">' + xs.slice(-24).map(function (p) { return '<i class="ax-hit ' + (p.ok ? 'is-ok' : 'is-bad') + '" data-tip="' + esc((p.isp || p.probe || '') + (p.city ? ', ' + p.city : '') + '\n' + (p.ok ? 'прошло' + (p.ms != null ? ', ' + Math.round(p.ms) + ' мс' : '') : 'не прошло')) + '"></i>'; }).join('') + '</span><em class="' + (okn === xs.length ? 'is-ok' : okn ? 'is-warn' : 'is-down') + '">' + okn + '/' + xs.length + '</em></div>';
      }).join('') + '</div>';
    }
    // 01.10 22:10 (владелец): свежие проблемы и телефоны с проблемами - в «Логах» (подробно), здесь не показываем
    return h;
  }
  // ===== 01.10 21:51 «DNS-фильтр»: показатели, запросы и блокировки по дням (график), что режет фильтр на серверах (график по
  // видам), люди по уровню (кольцо), топ блокировок (полосы); управление базой и кандидаты - как были
  function dnsUpdateNotice(d) {
    var u = d.update || {}, p = d.learning_policy || {}, m = u.latest || {};
    var labels = { blocked: 'Обновление остановлено проверками', current: 'Последняя сборка применяется',
      canary: 'Последняя сборка на пробной группе', pending: 'Последняя сборка ещё не применяется' };
    var enabled = p.auto_rule === true && p.promotion === true;
    var policy = enabled ? 'включено' : p.auto_rule === false || p.promotion === false ? 'выключено' : 'нет данных';
    return '<div class="dg-sec">ОБНОВЛЕНИЕ DNS</div><small class="lg-row' + (u.state === 'blocked' ? ' is-warn' : '') + '">' +
      esc(labels[u.state] || 'Нет данных об обновлении') + (m.id ? ' · ' + esc(m.id) : '') + '</small>' +
      (typeof u.stable_age_s === 'number' ? '<small class="lg-row">Возраст действующей базы: ' + Math.floor(u.stable_age_s / 86400) + ' дн.</small>' : '') +
      (Array.isArray(m.stops) ? m.stops.map(function (x) { return '<small class="lg-row is-warn">' + esc(String(x)) + '</small>'; }).join('') : '') +
      '<small class="lg-row">Автоматическое добавление кандидатов: ' + policy + '</small>';
  }
  function dnsView2(d) {
    if (d === undefined) return '<div class="ax-skel"><i></i><i></i><i></i></div>';
    if (!d) return '<small class="dg-note">Нет данных DNS-фильтра.</small>';
    var e = d.engine || {}, day = e.day || {}, lat = e.lat_ms || {}, sv = d.srv || {}, h = dnsUpdateNotice(d);
    var bp = day.Q ? Math.round(day.Block * 1000 / day.Q) / 10 : 0;
    h += '<div class="sv5-kpi"><div><b>' + nn(day.Q || 0) + '</b><small>запросов сегодня</small></div><div><b class="is-ok">' + String(bp).replace('.', ',') + '%</b><small>заблокировано</small></div>' +
      '<div><b class="' + ((lat.p95 || 0) > 150 ? 'is-warn' : 'is-ok') + '">' + (lat.p95 != null ? lat.p95 + ' мс' : '—') + '</b><small>задержка p95</small></div><div><b class="' + (day.Servfail ? 'is-warn' : 'is-ok') + '">' + nn(day.Servfail || 0) + '</b><small>ошибок SERVFAIL</small></div></div>';
    var ds = (d.days || []).slice(-14);
    if (ds.length) {
      h += '<div class="dg-sec">ЗАПРОСЫ И БЛОКИРОВКИ ПО ДНЯМ</div>' + cols(ds.map(function (x) { return [x.q || 0, '#8fb6ff']; }), ds.map(function (x) { return String(x.day).slice(8, 10) + '.' + String(x.day).slice(5, 7); }),
        { h: 120, fmt: nn, vfmt: nn, maxLab: 7, stackB: ds.map(function (x) { return x.block || 0; }), stackCol: '#ef6b5b', tipFull: true,
          tipLab: ds.map(function (x) { return x.day + '\nзапросов ' + nn(x.q) + ' · заблокировано ' + nn(x.block) + (x.q ? ' (' + Math.round(x.block * 100 / x.q) + '%)' : '') + (x.lat_ms && x.lat_ms.p95 ? '\np95 ' + x.lat_ms.p95 + ' мс' : ''); }) }) +
        '<div class="ax-leg"><span><i style="background:#8fb6ff"></i>запросы</span><span><i style="background:#ef6b5b"></i>заблокировано</span></div>';
    }
    var sd = (sv.days || []).slice(-14);
    if (sd.length) {
      var CAT = [['ads', 'реклама', '#f0b43a'], ['tracker', 'трекеры', '#c89bff'], ['own', 'найдено нами', '#8fb6ff'], ['threat', 'угрозы', '#ef6b5b']];
      h += '<div class="dg-sec">ЧТО РЕЖЕТ ФИЛЬТР НА СЕРВЕРАХ</div><div class="sv5-stk">' + sd.map(function (x) {
        var c = x.cats || {}, tot = CAT.reduce(function (a, z) { return a + (c[z[0]] || 0); }, 0) || 1, mx = Math.max.apply(null, sd.map(function (y) { return CAT.reduce(function (a, z) { return a + ((y.cats || {})[z[0]] || 0); }, 0); })) || 1;
        return '<div class="ax-hit" data-tip="' + esc(x.day + '\n' + CAT.map(function (z) { return z[1] + ' ' + nn(c[z[0]] || 0); }).join(' · ') + '\nфильтр сработал у ' + (x.people_blocked || 0) + ' из ' + (x.people || 0) + ' чел.') + '"><span style="height:' + (tot / mx * 100).toFixed(1) + '%">' +
          CAT.map(function (z) { return '<i style="height:' + ((c[z[0]] || 0) / tot * 100).toFixed(1) + '%;background:' + z[2] + '"></i>'; }).join('') + '</span><em>' + String(x.day).slice(8, 10) + '</em></div>';
      }).join('') + '</div><div class="ax-leg">' + CAT.map(function (z) { return '<span><i style="background:' + z[2] + '"></i>' + z[1] + '</span>'; }).join('') + '</div>';
    }
    var pl = (d.people || {}).levels || {}, LV = [['0', 'выкл', '#555'], ['1', 'базовый', '#8fb6ff'], ['2', 'усиленный', '#f0b43a'], ['3', 'максимальный', '#4fd08a']], tp = LV.reduce(function (a, z) { return a + (pl[z[0]] || 0); }, 0);
    if (tp) {
      var acc = 0, grad = LV.map(function (z) { var a0 = acc; acc += (pl[z[0]] || 0) / tp * 360; return z[2] + ' ' + a0.toFixed(1) + 'deg ' + acc.toFixed(1) + 'deg'; }).join(',');
      h += '<div class="dg-sec">ЛЮДИ ПО УРОВНЮ ФИЛЬТРА</div><div class="sv5-donut"><div class="sv5-ring" style="background:conic-gradient(' + grad + ')"><b>' + tp + '</b><small>чел.</small></div><div class="ax-leg sv5-dl">' +
        LV.map(function (z) { return '<span><i style="background:' + z[2] + '"></i>' + z[1] + ' <b>' + (pl[z[0]] || 0) + '</b></span>'; }).join('') + '<span>🛡 от мошенников <b>' + ((d.people || {}).phish || 0) + '</b></span></div></div>';
    }
    var tb = (d.top_blocked || sv.top || []).slice(0, 10);
    if (tb.length) h += '<div class="dg-sec">ТОП БЛОКИРОВОК · 7 ДНЕЙ</div>' + hbar(tb.map(function (x) { return [esc(x.d), x.n || 0, '', '#ef9a8b']; }), nn, '#ef9a8b');
    // 01.10 22:15 (владелец): базы, раскатка, кандидаты, жалобы, решения, краулер - в «Логах» (вкладка «Логи», строка «DNS-фильтр»)

    return h;
  }
  function srvPhrase(s, snap) {
    if (!s.active) return ['down', 'Убран из подписок' + (s.removed_reason ? ': ' + s.removed_reason : '')];
    if (s.status === 'down') return ['down', 'Не отвечает из России'];
    // 01.10 21:25 (владелец): «с перебоями из России» в панели не пишем - это в «Логах» серверов (состояние и время каждой проверки)
    if (snap.cpu != null && snap.cpu >= 85) return ['warn', 'Высокая нагрузка - процессор ' + Math.round(snap.cpu) + '%'];
    if (snap.ram != null && snap.ram >= 90) return ['warn', 'Почти кончилась память - ' + Math.round(snap.ram) + '%'];
    if (snap.disk != null && snap.disk >= 90) return ['warn', 'Почти заполнен диск - ' + Math.round(snap.disk) + '%'];
    if (s.ping_ms != null && s.ping_ms >= 300) return ['warn', 'Медленный отклик из России - ' + s.ping_ms + ' мс'];
    return ['ok', 'Всё в норме'];
  }
  function lvlCls(v, warn, bad) { return v == null ? '' : v >= bad ? 'is-down' : v >= warn ? 'is-warn' : 'is-ok'; }
  function srvMoney(s, k) {
    var B = data.balances || {}, n = Date.now() / 1000, out = '', ho = String(s.hoster || '').toLowerCase();
    var ab = B.aeza, vb = B.vdsina;
    if (/aeza/.test(ho) && ab && ab.expires) {
      var dl = Math.max(0, Math.round((ab.expires - n) / 86400)), need = Math.max(0, (+ab.price || 0) - (+ab.balance || 0));
      var c = !ab.enough && dl < 10 ? 'is-down' : dl < 10 ? 'is-warn' : 'is-ok';
      out += '<div class="sv2-money ' + c + '"><span>💳 Оплачен до <b>' + day(ab.expires) + '</b> · осталось ' + dl + ' ' + plu(dl, 'день', 'дня', 'дней') + '</span>' +
        (ab.enough ? '<small>на балансе ' + esc(ab.balance) + ' ' + esc(ab.currency) + ' - продлится сам</small>' :
          '<small>пополнить на <b>' + need.toFixed(2).replace('.', ',') + ' ' + esc(ab.currency) + '</b> (продление ' + esc(ab.price) + ', на балансе ' + esc(ab.balance) + ')</small>') + '</div>';
    }
    if (/vdsina/.test(ho) && vb) {
      if (!vb.ts || n - vb.ts >= 900 || vb.ts > n) return '<div class="sv2-money is-warn"><span>⚠️ Баланс VDSina не подтверждён</span><small>Последние данные: ' + (vb.ts ? day(vb.ts) : 'нет') + '. Проверьте доступ мониторинга к API хостинга.</small></div>';
      var c2 = vb.days != null && vb.days < 10 ? 'is-down' : vb.days != null && vb.days < 30 ? 'is-warn' : 'is-ok';
      out += '<div class="sv2-money ' + c2 + '"><span>💳 Баланс <b>' + esc(String(vb.usd).replace('.', ',')) + ' $</b>' + (vb.days ? ' · хватит на ≈ ' + Math.round(vb.days) + ' ' + plu(Math.round(vb.days), 'день', 'дня', 'дней') : '') + '</span></div>';
    }
    var L = ((data.pulse && data.pulse.traffic_limits) || []).filter(function (x) { return x.server === k; })[0];
    if (L) out += srvLimChart(k, L);
    return out;
  }
  // 01.10 21:22 (владелец: «график потребления трафика и лимит по нашим настройкам - видеть, как приближаемся»): трафик сервера
  // нарастающим итогом с 1-го числа (почасовая история «Пульса», вход + выход - как считает хостинг), пунктир - прогноз до конца
  // месяца по темпу последних 3 дней, красная линия - лимит, бледная - 80%. Под графиком - коротко: сколько, прогноз, когда упрёмся.
  // 01.10 22:05 (владелец: «пиши детально»): разбор трафика строками - сейчас, расход, прогноз, когда кончится, сколько сверх, доплата
  function tlcInfo(L, used, lim, fc, rate, hitDay, end, now, m0) {
    var dIn = Math.max(1, Math.ceil((now - m0) / 86400)), dAll = Math.round((end - m0) / 86400), over = Math.max(0, fc - lim), st = fc >= lim ? 'is-down' : fc >= lim * 0.8 ? 'is-warn' : 'is-ok';
    var R = [['Израсходовано', fmtGb(used) + ' из ' + fmtGb(lim) + ' · ' + Math.round(used / lim * 100) + '%', 'день ' + dIn + ' из ' + dAll],
      ['Расход', rate > 0.05 ? '≈ ' + fmtGb(rate) + ' в день' : 'почти нет', 'в среднем за последние 3 дня'],
      ['Прогноз на ' + day(end - 1), '≈ ' + fmtGb(fc), Math.round(fc / lim * 100) + '% лимита', st]];
    if (fc >= lim) {
      R.push(['Лимит кончится', '≈ ' + (hitDay ? day(hitDay) : 'скоро'), hitDay ? 'через ' + Math.max(0, Math.round((hitDay - now) / 86400)) + ' дн.' : '', 'is-down']);
      R.push(['Сверх лимита', '≈ ' + fmtGb(over), hitDay ? 'за последние ' + Math.max(1, Math.round((end - hitDay) / 86400)) + ' дн. месяца' : '', 'is-down']);
      if (L.over_usd != null) R.push(['Доплата хостеру', '≈ $' + String(L.over_usd).replace('.', ','), L.over_usd_tb ? '$' + String(L.over_usd_tb).replace('.', ',') + ' за каждый ТБ сверх' : '', 'is-warn']);
    } else R.push(['Запас', '≈ ' + fmtGb(lim - fc), 'останется к концу месяца', 'is-ok']);
    return '<div class="tlc-i">' + R.map(function (r) { return '<div><span>' + r[0] + '</span><b class="' + (r[3] || '') + '">' + r[1] + '</b><small>' + (r[2] || '') + '</small></div>'; }).join('') + '</div>' +
      '<small class="tlc-n">Считается вход + выход' + (fc >= lim ? ', скорость после лимита не режут' : '') + '.</small>';
  }
  function srvLimChart(k, L) {
    var now = Math.floor(Date.now() / 1000), m0 = (function () { var d = new Date(Date.now() + 3 * 3600000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000 - 3 * 3600; })();
    var end = L.month_end || (m0 + 30 * 86400), rows = ((data.phist && data.phist.rows) || []).filter(function (r) { return r.ts >= m0; });
    var cum = 0, pts = [[m0, 0]];
    rows.forEach(function (r) { cum += ((r.tsrv || {})[k]) || 0; pts.push([r.ts + 3600, cum]); });
    var used = L.used_gb != null ? L.used_gb : cum, rate = L.rate_gb_day || 0, fc = L.forecast_gb != null ? L.forecast_gb : used + rate * (end - now) / 86400;
    if (cum > 0 && Math.abs(cum - used) / Math.max(used, 1) > 0.05) { var kf = used / cum; pts = pts.map(function (p) { return [p[0], p[1] * kf]; }); }   // подгоняем к счёту хостинга
    var lim = L.limit_gb, top = Math.max(lim * 1.12, fc * 1.05, used * 1.1, 1), W = 300, Hh = 110, padL = 2, padB = 14;
    var X = function (t) { return padL + (t - m0) / (end - m0) * (W - padL - 2); }, Y = function (g) { return Hh - padB - g / top * (Hh - padB - 6); };
    var path = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join(''), last = pts[pts.length - 1];
    var area = path + 'L' + X(last[0]).toFixed(1) + ' ' + Y(0) + 'L' + X(m0).toFixed(1) + ' ' + Y(0) + 'Z';
    var col = fc >= lim ? '#ef6b5b' : fc >= lim * 0.8 ? '#f0b43a' : '#4fd08a';
    var hitDay = rate > 0 && used < lim ? now + (lim - used) / rate * 86400 : null;
    var ticks = '', dd = new Date((m0 + 3 * 3600) * 1000), dim = Math.round((end - m0) / 86400);
    [1, 10, 20, dim].forEach(function (d) { var t = m0 + (d - 1) * 86400 + (d === dim ? 86400 - 1 : 0); ticks += '<text x="' + Math.min(W - 10, X(t)).toFixed(1) + '" y="' + (Hh - 2) + '" class="ax-ax" text-anchor="' + (d === 1 ? 'start' : d === dim ? 'end' : 'middle') + '">' + d + '.' + String(dd.getUTCMonth() + 1).padStart(2, '0') + '</text>'; });
    var svg = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none"><defs><linearGradient id="tlg' + k.replace(/\W/g, '') + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".35"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>' +
      '<line x1="0" x2="' + W + '" y1="' + Y(lim).toFixed(1) + '" y2="' + Y(lim).toFixed(1) + '" class="tlc-lim"/>' +
      '<line x1="0" x2="' + W + '" y1="' + Y(lim * 0.8).toFixed(1) + '" y2="' + Y(lim * 0.8).toFixed(1) + '" class="tlc-80"/>' +
      '<path d="' + area + '" fill="url(#tlg' + k.replace(/\W/g, '') + ')"/><path d="' + path + '" class="tlc-line" style="stroke:' + col + '"/>' +
      '<path d="M' + X(last[0]).toFixed(1) + ' ' + Y(last[1]).toFixed(1) + 'L' + X(end).toFixed(1) + ' ' + Y(Math.max(last[1], fc)).toFixed(1) + '" class="tlc-fc" style="stroke:' + col + '"/>' +
      '<line x1="' + X(now).toFixed(1) + '" x2="' + X(now).toFixed(1) + '" y1="6" y2="' + (Hh - padB) + '" class="tlc-now"/>' + ticks + '</svg>' +
      '<i class="tlc-dot" style="left:calc(6px + (100% - 12px) * ' + (X(last[0]) / W).toFixed(4) + ');top:' + (6 + Y(last[1])).toFixed(1) + 'px;--hc:' + col + '"></i>' +
      '<span class="tlc-tag" style="top:' + (6 + Y(lim)).toFixed(1) + 'px">лимит ' + fmtGb(lim) + '</span>';
    // 01.10 22:05 (владелец): точки по дням - нажать и увидеть день; плюс точки прогноза (лимит кончится, конец месяца)
    var dotAt = function (t, g, cls, tip) { return '<i class="ax-hit tlc-pt' + (cls ? ' ' + cls : '') + '" style="left:calc(6px + (100% - 12px) * ' + (X(t) / W).toFixed(4) + ');top:' + (6 + Y(g)).toFixed(1) + 'px" data-tip="' + esc(tip) + '"></i>'; };
    var cumAt = function (t) { var v = 0; pts.forEach(function (p) { if (p[0] <= t) v = p[1]; }); return v; }, prevC = 0;
    for (var dI = 1; m0 + (dI - 1) * 86400 < now; dI++) {
      var de = Math.min(now, m0 + dI * 86400), cv = cumAt(de), today = de >= now;
      if (!today) svg += dotAt(de, cv, '', day(de - 1) + '\nза день ' + fmtGb(cv - prevC) + '\nс 1-го числа ' + fmtGb(cv) + ' (' + Math.round(cv / lim * 100) + '% лимита)');
      prevC = cv;
    }
    svg = svg.replace('<i class="tlc-dot"', '<i class="ax-hit tlc-dot" data-tip="' + esc('Сейчас\nс 1-го числа ' + fmtGb(used) + ' из ' + fmtGb(lim) + ' (' + Math.round(used / lim * 100) + '%)' + (rate > 0.05 ? '\nрасход ≈ ' + fmtGb(rate) + ' в день' : '')) + '"');
    if (hitDay && hitDay < end) svg += dotAt(hitDay, lim, 'is-lim', '≈ ' + day(hitDay) + ' - лимит ' + fmtGb(lim) + ' кончится');
    svg += dotAt(end - 1, Math.max(last[1], fc), 'is-fc', 'Прогноз на ' + day(end - 1) + '\n≈ ' + fmtGb(fc) + ' (' + Math.round(fc / lim * 100) + '% лимита)' + (L.over_usd > 0 ? '\nдоплата ≈ $' + String(L.over_usd).replace('.', ',') : ''));
    var pc = Math.round(used / lim * 100);
    return '<div class="tlc"><div class="sv3-t"><span>Трафик за месяц</span><b>' + fmtGb(used) + ' <u>из ' + fmtGb(lim) + ' · ' + pc + '%</u></b></div>' +
      '<div class="tlc-ch">' + svg + '</div>' +
      tlcInfo(L, used, lim, fc, rate, hitDay, end, now, m0) + '</div>';
  }
  // полоса доступности: снимки сервера (жив ли) + проверки из России (отвечает ли), корзины как у истории
  function srvStrip(s, hist, tot) {
    var chk = srvChecks(s.series, srvH), step = (data.shv && data.shv.step) || 2400;
    if (!hist.length && !chk.length) return '';
    var rows = hist.length ? hist : chk.map(function (c) { return { ts: c.ts, up: null }; });
    var W = 320, n = rows.length, bw = W / n, bad = 0, g = '', hits = '';
    rows.forEach(function (r, i) {
      var c = null; chk.forEach(function (x) { if (Math.abs(x.ts - r.ts) < step / 2 + 1) c = x; });
      var u = r.up, ok = c ? c.ok : null, col, txt;
      if (u == null && ok == null) { col = 'rgba(255,255,255,.08)'; txt = 'нет данных'; }
      else if ((u == null || u >= 0.999) && (ok == null || ok >= 0.9)) { col = '#4fd08a'; txt = 'работал'; }
      else if ((u != null && u < 0.5) || (ok != null && ok < 0.5)) { col = '#ef6b5b'; txt = u != null && u < 0.5 ? 'не отвечал' : 'из России не отвечал'; bad++; }
      else { col = '#f0b43a'; txt = 'с перебоями' + (ok != null && ok < 0.9 ? ' (из России прошло ' + Math.round(ok * 100) + '% проверок)' : ''); bad++; }
      g += '<rect x="' + (i * bw + 0.6).toFixed(1) + '" y="0" width="' + Math.max(1, bw - 1.2).toFixed(1) + '" height="14" rx="2" fill="' + col + '"/>';
      hits += '<rect class="ax-hit" x="' + (i * bw).toFixed(1) + '" y="0" width="' + bw.toFixed(1) + '" height="14" data-tip="' + esc(dmh(r.ts) + '-' + hhm(r.ts + step) + ': ' + txt) + '"></rect>';
    });
    var pct = tot && tot.up != null ? tot.up * 100 : null;
    if (!bad) return '';   // 01.10 21:29 (владелец: «нужна ли полоса?»): без сбоев за период - не показываем, есть сбои - полоса с красным
    return '<div class="sv2-up"><div class="ax-chart sv2-strip"><svg viewBox="0 0 ' + W + ' 14" preserveAspectRatio="none">' + g + hits + '</svg></div>' +
      '<small>' + (pct != null ? 'работал <b>' + (pct >= 99.95 ? '100' : pct.toFixed(1).replace('.', ',')) + '%</b> времени ' + srvPer() : 'доступность ' + srvPer()) +
      (bad ? ' · сбоев: ' + bad + ' (наведите на красное)' : ' · без сбоев') + '</small></div>';
  }
  // ---- 01.10 20:45 (владелец, «да»): сердце сервера, сколько выдержит, живой канал, кардиограмма за час, запас на вечер ----
  var sliveT = 0;
  function sliveLoad(force) {
    if (!force && Date.now() - sliveT < 9000) return; sliveT = Date.now();
    fetch('/api/admin/servers/live', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (v) { if (v) { data.slive = v; if (tab === 'srv' && sh && sh.classList.contains('is-open')) render(); } else if (data.slive === undefined) data.slive = null; });
  }
  setInterval(function () { if (tab === 'srv' && sh && sh.classList.contains('is-open') && document.visibilityState === 'visible') sliveLoad(true); }, 10000);
  function loadOf(p, cap) { if (!p) return null; var a = p.cpu, b = cap && p.mbps != null ? p.mbps / cap * 100 : null; return a == null && b == null ? null : Math.max(a || 0, b || 0); }
  function lvlCol(v) { return v == null ? '#6f6a5e' : v >= 80 ? '#ef6b5b' : v >= 60 ? '#f0b43a' : '#4fd08a'; }
  function srvHeart(L, k, ppl, hist) {
    var now = L.now || {}, cap = L.cap_mbps, ld = loadOf(now, cap), col = lvlCol(ld), R0 = 34, C = 2 * Math.PI * R0, f = Math.min(1, (ld || 0) / 100);
    var beat = ld == null ? 1.6 : Math.max(0.45, 1.6 - (ld / 100) * 1.15);   // чем выше нагрузка - тем чаще бьётся
    var heart = '<div class="sv3-heart" style="--hb:' + beat.toFixed(2) + 's;--hc:' + col + '"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="' + R0 + '" class="sv3-ring0"/>' +
      '<circle cx="42" cy="42" r="' + R0 + '" class="sv3-ring" style="stroke:' + col + ';stroke-dasharray:' + (C * f).toFixed(1) + ' ' + C.toFixed(1) + '"/></svg>' +
      '<div class="sv3-hv"><b>' + (ld == null ? '—' : Math.round(ld) + '%') + '</b><small>нагрузка</small></div><i class="sv3-wave"></i><i class="sv3-wave sv3-w2"></i></div>';
    // выдержит людей
    var mx = L.max_people, pk = null; (hist || []).forEach(function (r) { if (r.online != null && (!pk || r.online > pk.online)) pk = r; });
    var cp = mx ? Math.min(1, (ppl || 0) / mx) : 0;
    var cap1 = '<div class="sv3-row"><div class="sv3-t"><span>Выдержит</span><b>' + (mx ? nn(ppl || 0) + ' из ≈ ' + nn(mx) + ' чел.' : nn(ppl || 0) + ' чел. сейчас') + '</b></div>' +
      '<div class="sv3-bar"><i style="width:' + (cp * 100).toFixed(1) + '%;background:' + lvlCol(cp * 100) + '"></i></div>' +
      // 01.10 21:18 (владелец: «пиши попроще, самое важное»): сколько ещё мест и сколько людей было максимум
      '<small>' + (mx ? 'свободно ещё ≈ ' + nn(Math.max(0, mx - (ppl || 0))) + ' ' + plu(Math.max(0, mx - (ppl || 0)), 'место', 'места', 'мест') : (L.per_person || {}).note ? 'запас большой' : 'оценка появится позже') +
        '</small></div>';   // 21:19 (владелец): «максимум было» не пишем
    // живой канал
    var pts = L.points || [], mb = now.mbps, mxp = 0; pts.forEach(function (p) { if (p.mbps > mxp) mxp = p.mbps; });
    var den = cap || Math.max(10, mxp * 1.6), fr = mb != null ? Math.min(1, mb / den) : 0, sp = Math.max(0.5, 3.2 - fr * 2.7);
    var chan = '<div class="sv3-row"><div class="sv3-t"><span>Канал</span><b>' + (mb == null ? '—' : mbpsF(mb)) + (cap ? ' <u>из ' + nn(cap) + '</u>' : '') + '</b></div>' +
      '<div class="sv3-bar sv3-flow" style="--fs:' + sp.toFixed(2) + 's"><i style="width:' + Math.max(fr * 100, mb ? 3 : 0).toFixed(1) + '%"></i></div>' +
      '<small>' + (cap ? Math.round(fr * 100) + '% канала' : 'скорость канала не задана - шкала от пика за час') + '</small></div>';
    // 01.10 21:27 (владелец): кардиограмма - за период полосы (24 ч / N дн / календарь), шкала как была, без подписи под графиком
    var W = 300, Hh = 46, t1 = RANGE.srv ? rEnd('srv') : Math.floor(Date.now() / 1000), t0 = t1 - srvH * 3600, path = '', area = '', last = null, hits = '';
    var hp = (hist || []).filter(function (r) { return r.ts >= t0 - 3600 && r.ts < t1; }).map(function (r) { return { ts: r.ts, cpu: r.cpu, mbps: r.mbps }; });
    if (!RANGE.srv && now && now.ts) hp.push({ ts: now.ts, cpu: now.cpu, mbps: now.mbps });
    var stp = (data.shv && data.shv.step) || 3600;
    hp.forEach(function (p, i) { var v = loadOf(p, cap); if (v == null) return; var x = Math.max(0, Math.min(W, (p.ts - t0) / (t1 - t0) * W)), y = Hh - 3 - Math.min(100, v) / 100 * (Hh - 8);
      path += (path ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); last = [x, y];
      var nx = i < hp.length - 1 ? Math.max(0, Math.min(W, (hp[i + 1].ts - t0) / (t1 - t0) * W)) : W;
      hits += '<rect class="ax-hit" x="' + x.toFixed(1) + '" y="0" width="' + Math.max(1, nx - x).toFixed(1) + '" height="' + Hh + '" data-tip="' + esc((i === hp.length - 1 && !RANGE.srv ? 'сейчас' : dmh(p.ts) + '-' + hhm(Math.min(p.ts + stp, t1))) + '\nнагрузка ' + Math.round(v) + '%') + '"></rect>'; });
    if (path && last) area = path + 'L' + last[0].toFixed(1) + ' ' + Hh + 'L' + (path.match(/^M([\d.]+)/) || [0, 0])[1] + ' ' + Hh + 'Z';
    var ecg = '<div class="sv3-ecg ax-chart"><svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none"><defs><linearGradient id="ecg' + k.replace(/\W/g, '') + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".35"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>' +
      '<line x1="0" x2="' + W + '" y1="' + (Hh - 3 - 0.8 * (Hh - 8)).toFixed(1) + '" y2="' + (Hh - 3 - 0.8 * (Hh - 8)).toFixed(1) + '" class="sv3-80"/>' +
      (area ? '<path d="' + area + '" fill="url(#ecg' + k.replace(/\W/g, '') + ')"/>' : '') + (path ? '<path d="' + path + '" class="sv3-line" style="stroke:' + col + '"/>' : '') + hits + '</svg>' +
      (last ? '<i class="sv3-dot" style="left:calc(8px + (100% - 16px) * ' + (last[0] / W).toFixed(4) + ');top:' + (8 + last[1]).toFixed(1) + 'px;--hc:' + col + '"></i>' : '') +
      (path ? '' : '<small>история появится через пару минут</small>') + '</div>';
    // запас на вечер
    var cv = L.capacity || null, zap = '';
    if (cv && cv.verdict) {
      var okz = /запас есть/.test(cv.verdict), plan = /планировать/.test(cv.verdict);
      var det = [cv.cpu_p95_peak != null ? 'процессор ' + Math.round(cv.cpu_p95_peak) + '%' : '', cv.net_p95_peak != null ? 'канал ' + Math.round(cv.net_p95_peak) + '%' : ''].filter(Boolean).join(', ');
      zap = '<div class="sv3-zap ' + (okz ? 'is-ok' : plan ? 'is-warn' : '') + '">' + (okz ? '✓ Запас на вечер есть' : plan ? '⚠️ Вечером тесно - пора думать о третьем сервере' : 'Запас на вечер: мало данных') +
        (det ? '<small>в часы пик 19-23: ' + det + '</small>' : '') + '</div>';
    }
    // 01.10 21:28 (владелец): блок «Запас на вечер» убран - на вопрос «хватит ли сервера» отвечает «Выдержит · свободно ещё ≈ N мест»
    return '<div class="sv3-live">' + heart + '<div class="sv3-side">' + cap1 + chan + '</div></div>' + ecg;
  }
  // 01.10 20:50 (владелец: «сервер может свернуться, как окно»): нажатие на заголовок карточки - свернуть / развернуть (плавно);
  // свёрнутая - одна строка: имя, точка, нагрузка, люди. Запоминается на устройстве.
  var SRV_FOLD = (function () { try { return JSON.parse(localStorage.getItem('ins_srv_fold') || '{}') || {}; } catch (e) { return {}; } })();
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-srvfold]'); if (!b || !sh || !sh.contains(b)) return;
    var k = b.getAttribute('data-srvfold'); SRV_FOLD[k] = !SRV_FOLD[k];
    try { localStorage.setItem('ins_srv_fold', JSON.stringify(SRV_FOLD)); } catch (x) {}
    var card = b.closest('.sv2-card'); if (card) card.classList.toggle('is-fold', !!SRV_FOLD[k]);
    setTimeout(render, 420);
  });
  var SRV_CM2 = {}, SRV_MC = { cpu: '#ef9a5b', ram: '#c89bff', traffic: '#e3bd62', ping: '#7fd6e6' }, SRV_MN = { cpu: 'процессор', ram: 'память', traffic: 'трафик', ping: 'пинг из России' };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-svm]'); if (!b || !sh || !sh.contains(b)) return;
    var p = b.getAttribute('data-svm').split(':'); SRV_CM2[p[0]] = SRV_CM2[p[0]] === p[1] ? '' : p[1];
    if ((p[1] === 'traffic' || p[1] === 'ping') && !data.phist) loadPhist(); render();
  });
  // 01.10 21:29 (владелец: «просто графики, привязанные к полосе, и линия, где пора насторожиться»): процессор, память, трафик,
  // пинг - 4 графика за период полосы; сверху название и значение сейчас, красный пунктир - порог тревоги
  function srvMini(s, hist, snap, gb24) {
    var k = srvKey(s), L = ((data.pulse && data.pulse.traffic_limits) || []).filter(function (x) { return x.server === k; })[0];
    var one = function (m, title, cur, curCls) {
      var f = m === 'traffic' ? fmtGb : m === 'ping' ? fmtMs : pctF, body;
      if ((m === 'traffic' || m === 'ping') && !data.phist) body = '<div class="ax-skel"><i></i></div>';
      else {
        var HS = {}; HS[k] = hist; var D = srvSeries([s], HS, m), v = D.v[0] || [];
        if (!D.ts.length || !v.some(function (x) { return x != null; })) body = '<small class="dg-note">нет данных</small>';
        else {
          var warn = m === 'cpu' ? 70 : m === 'ram' ? 85 : m === 'ping' ? 150 : null, wl = m === 'ping' ? '150 мс' : warn ? warn + '%' : '';
          if (m === 'traffic' && L && L.limit_gb) {   // трафик: сколько можно тратить за столбик, чтобы уложиться в лимит месяца
            var hrs = D.byDay ? 24 : Math.max(1, Math.round(((D.end[0] || 0) - (D.ts[0] || 0)) / 3600)), dm = L.month_end ? new Date((L.month_end - 3600 + 3 * 3600) * 1000).getUTCDate() : 30;
            warn = L.limit_gb / dm / 24 * hrs; wl = 'лимит ' + fmtGb(warn) + (D.byDay ? '/день' : '');
          }
          var col = SRV_MC[m], vals = v.map(function (x) { return [x == null ? 0 : x, warn != null && x != null && x >= warn ? '#ef6b5b' : col]; });
          var tips = D.ts.map(function (t, i) { return (D.byDay ? D.lab[i] : dmh(t) + '-' + hhm(D.end[i])) + '\n' + title + ': ' + f(v[i]); });
          body = cols(vals, D.lab, { h: 78, fmt: f, vfmt: f, maxLab: 4, tipLab: tips, tipFull: true, max: m === 'cpu' || m === 'ram' ? 100 : m === 'ping' ? 200 : (warn || 0) * 1.15, warn: warn, warnLab: wl });
        }
      }
      return '<div class="sv4-c"><div class="sv4-h"><span>' + title + '</span><b class="' + (curCls || '') + '">' + cur + '</b></div>' + body + '</div>';
    };
    return '<div class="sv4">' + one('cpu', 'Процессор', pctF(snap.cpu), lvlCls(snap.cpu, 70, 85)) + one('ram', 'Память', pctF(snap.ram), lvlCls(snap.ram, 85, 92)) +
      one('traffic', 'Трафик', fmtGb(gb24) + ' <u>за 24 ч</u>', '') + one('ping', 'Пинг из России', s.ping_ms == null ? '—' : Math.round(s.ping_ms) + ' мс', lvlCls(s.ping_ms, 150, 300)) + '</div>';
  }
  function srvCardChart(s, hist, m) {
    var k = srvKey(s), f = m === 'traffic' ? fmtGb : m === 'ping' ? fmtMs : pctF;
    if ((m === 'traffic' || m === 'ping') && !data.phist) return '<div class="ax-skel"><i></i><i></i></div>';
    var HS = {}; HS[k] = hist; var D = srvSeries([s], HS, m === 'cpu' || m === 'ram' ? m : m), v = (D.v[0] || []);
    if (!D.ts.length || !v.some(function (x) { return x != null; })) return '<small class="dg-note">Данных за этот период пока нет.</small>';
    var lvl = m === 'cpu' || m === 'ram';
    var vals = v.map(function (x) { return [x == null ? 0 : x, lvl && x != null ? (x >= (m === 'cpu' ? 85 : 90) ? '#ef6b5b' : x >= (m === 'cpu' ? 70 : 80) ? '#f0b43a' : SRV_MC[m]) : SRV_MC[m]]; });
    var tips = D.ts.map(function (t, i) { return (D.byDay ? D.lab[i] : dmh(t) + '-' + hhm(D.end[i])) + '\n' + SRV_MN[m] + ': ' + f(v[i]); });
    var ok = v.filter(function (x) { return x != null; }), avg = ok.reduce(function (a, b) { return a + b; }, 0) / ok.length, mi = 0; v.forEach(function (x, i) { if (x != null && (v[mi] == null || x > v[mi])) mi = i; });
    return '<div class="sv2-cc">' + cols(vals, D.lab, { h: 110, fmt: f, vfmt: f, maxLab: 6, tipLab: tips, tipFull: true }) +
      '<small>' + (m === 'traffic' ? 'всего ' + fmtGb(ok.reduce(function (a, b) { return a + b; }, 0)) + ' ' + srvPer() + ' · ' : 'в среднем ' + f(avg) + ' · ') + 'больше всего ' + f(v[mi]) + ' (' + (D.byDay ? D.lab[mi] : dmh(D.ts[mi])) + ')</small></div>';
  }
  function srvCard2(s, i, sx, hist, tot) {
    var k = srvKey(s), snap = (data.snapshots || {})[k] || {}, st = STATUS[s.status === 'degraded' ? 'ok' : s.status] || ['none', 'Нет данных'];
    // 01.10 20:43 (владелец): «меня тоже учитывай» - как в «Пользователях» (В сети): люди + Вы, если сейчас на этом сервере
    // 02.10 (владелец): «В сети 6» в Пользователях против «1 человек» на серверах - теперь один источник (online_now, снимки серверов):
    // всего = люди (с владельцем) + гости; подпись - сколько с доступом и сколько в режиме «базовый режим»
    var onw = (data.online_now || {})[k], on = sx && sx.online;
    var ppl = onw ? onw.total : (on && on.people != null ? on.people + (on.owner ? 1 : 0) : snap.online), ph = srvPhrase(s, snap), t = (snap.ext || {}).traffic || {};
    var split = onw && onw.tg ? nn(onw.access) + ' с доступом · ' + nn(onw.tg) + ' базовый режим' : '';
    var gb24 = t.gb_in_24h != null ? (+t.gb_in_24h || 0) + (+t.gb_out_24h || 0) : null;
    // 01.10 21:23 (владелец: «всё на одном графике, привязанном к полосе»): 4 цифры - кнопки; нажатие - график этого показателя
    // за период полосы прямо в карточке (повторное - скрыть)
    var cm = SRV_CM2[k] || '', num = function (v, l, c, m) { return '<button type="button" class="' + (c || '') + (cm === m ? ' is-on' : '') + '" data-svm="' + esc(k) + ':' + m + '"><b>' + v + '</b><small>' + l + '</small></button>'; };
    var LV = data.slive && data.slive.servers && data.slive.servers[k], ldv = LV ? loadOf(LV.now, LV.cap_mbps) : null, fo = !!SRV_FOLD[k];
    return '<div class="sv2-card sv2-' + ph[0] + (fo ? ' is-fold' : '') + '" style="--i:' + i + '">' +
      '<button type="button" class="sv2-h" data-srvfold="' + esc(k) + '"><b>' + esc(s.name) + '</b><small>' + esc(s.hoster || '') + '</small><i class="sv-dot sv-' + st[0] + '"></i>' +
        (ldv != null ? '<span class="sv2-mini" data-tip="Нагрузка сервера" style="--hc:' + lvlCol(ldv) + '">' + Math.round(ldv) + '%</span>' : '') +
        '<em>' + (ppl == null ? '—' : nn(ppl)) + ' <small>' + (split || plu(ppl || 0, 'человек', 'человека', 'человек') + ' сейчас') + '</small></em>' +
        '<svg class="sv2-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><div class="sv2-bw"><div class="sv2-in">' +
      '<div class="sv2-ph">' + (ph[0] === 'ok' ? '✓ ' : '⚠️ ') + esc(ph[1]) + '</div>' +
      (data.slive && data.slive.servers && data.slive.servers[k] ? srvHeart(data.slive.servers[k], k, ppl, hist) : '') +
      srvMini(s, hist, snap, gb24) +
      srvStrip(s, hist, tot) + srvMoney(s, k) +
      (s.active ? '' : '<button type="button" class="adm-restore" data-restore="' + s.id + '">ВЕРНУТЬ В ПОДПИСКИ</button>') + '</div></div></div>';
  }
  // ---- общий график: NL-1 и NL-2 парой столбиков ----
  var SRV_CMS = [['online', 'Онлайн'], ['traffic', 'Трафик'], ['cpu', 'Процессор'], ['ping', 'Пинг'], ['up', 'Доступность']];
  function srvSeries(S, HS, m) {
    var names = S.map(srvKey), dayFmt = function (ts) { return new Date(ts * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Moscow' }); };
    if (m === 'traffic' || m === 'ping') {   // из почасовой истории «Пульса» (30 дней): трафик - сумма, пинг - среднее
      var rS = rStart('srv'), rE = rEnd('srv');
      var raw = ((data.phist && data.phist.rows) || []).filter(function (r) { return !RANGE.srv || (r.ts >= rS && r.ts < rE); }), key = m === 'ping' ? 'pingsrv' : 'tsrv', grp = [];
      if (!RANGE.srv) raw = raw.slice(-srvH);
      if (srvH > 48) { var dk = function (r) { return new Date((r.ts + 3 * 3600) * 1000).toISOString().slice(0, 10); }; raw.forEach(function (r) { var l = grp[grp.length - 1]; if (l && dk(l[0]) === dk(r)) l.push(r); else grp.push([r]); }); }
      else { var st = Math.max(1, Math.ceil(raw.length / 24)); for (var e = raw.length; e > 0; e -= st) grp.unshift(raw.slice(Math.max(0, e - st), e)); }
      var agg = function (g, n) { var xs = g.map(function (r) { return (r[key] || {})[n]; }).filter(function (v) { return v != null; }); if (!xs.length) return null; var sm = xs.reduce(function (a, b) { return a + b; }, 0); return m === 'ping' ? sm / xs.length : sm; };
      return { names: names, ts: grp.map(function (g) { return g[0].ts; }), end: grp.map(function (g) { return g[g.length - 1].ts + 3600; }), byDay: srvH > 48,
        full: grp.map(function (g, i) { return srvH <= 48 || (g.length === 24 && i < grp.length - 1); }),   // неполные сутки (первые и сегодня) - не в среднем
        v: names.map(function (n) { return grp.map(function (g) { return agg(g, n); }); }), lab: grp.map(function (g) { return srvH > 48 ? dayFmt(g[0].ts) : srvH > 24 ? dayFmt(g[0].ts) : hhm(g[0].ts); }) };
    }
    var all = {}; names.forEach(function (n) { (HS[n] || []).forEach(function (r) { all[r.ts] = 1; }); });
    var ts = Object.keys(all).map(Number).sort(function (a, b) { return a - b; }), step = (data.shv && data.shv.step) || 2400;
    var pick = function (n, t) { var r = (HS[n] || []).filter(function (x) { return x.ts === t; })[0]; if (!r) return null; return m === 'up' ? (r.up == null ? null : r.up * 100) : r[m]; };
    return { names: names, ts: ts, end: ts.map(function (t) { return t + step; }), v: names.map(function (n) { return ts.map(function (t) { return pick(n, t); }); }),
      lab: ts.map(function (t) { return srvH > 24 ? dayFmt(t) : hhm(t); }) };
  }
  function srvFmt(m) { return m === 'online' ? function (x) { return x == null ? '—' : nn(Math.round(x)) + ' чел.'; } : m === 'traffic' ? fmtGb : m === 'ping' ? fmtMs : pctF; }
  function srvCompare(S, HS) {
    var m = SRV_CM, f = srvFmt(m);
    var chips = '<div class="sv2-chips">' + SRV_CMS.map(function (x) { return '<button type="button" class="' + (x[0] === m ? 'is-on' : '') + '" data-srvcm="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var h = '<div class="sv2-cmp"><div class="dg-sec">СРАВНЕНИЕ СЕРВЕРОВ</div>' + chips;
    if ((m === 'traffic' || m === 'ping') && !data.phist) return h + (data.phist === null ? '<small class="dg-note">История пока не загрузилась.</small>' : '<div class="ax-skel"><i></i><i></i></div>') + '</div>';
    var D = srvSeries(S, HS, m);
    if (!D.ts.length) return h + '<small class="dg-note">История появится после нескольких снимков серверов.</small></div>';
    var a = D.v[0] || [], b = D.v[1] || null;
    var vals = a.map(function (v) { return [v == null ? 0 : v, SRV_C1]; });
    var tips = D.ts.map(function (t, i) { return (D.byDay ? D.lab[i] : dmh(t) + '-' + hhm(D.end[i])) + '\n' + D.names.map(function (n, j) { return n + ': ' + f((D.v[j] || [])[i]); }).join('\n'); });
    h += cols(vals, D.lab, { h: 150, fmt: f, vfmt: f, maxLab: 6, tipLab: tips, tipFull: true, pair: b ? b.map(function (v) { return v == null ? 0 : v; }) : null, pairCol: SRV_C2 });
    h += '<div class="ax-leg">' + D.names.map(function (n, j) { return '<span><i style="background:' + (j ? SRV_C2 : SRV_C1) + '"></i>' + esc(n) + '</span>'; }).join('') + '</div>';
    // под графиком: по каждому серверу - в среднем (или всего для трафика) и пик с временем
    h += '<div class="sv2-sum">' + D.names.map(function (n, j) {
      var xs = (D.v[j] || []), ok = xs.filter(function (v) { return v != null; }); if (!ok.length) return '';
      var mi = 0; xs.forEach(function (v, i) { if (v != null && (xs[mi] == null || v > xs[mi])) mi = i; });
      var lo = 0; xs.forEach(function (v, i) { if (v != null && (xs[lo] == null || v < xs[lo])) lo = i; });
      var fu = D.full ? xs.filter(function (v, i) { return v != null && D.full[i]; }) : ok; if (!fu.length) fu = ok;
      var avg = fu.reduce(function (p, q2) { return p + q2; }, 0) / fu.length, tot = ok.reduce(function (p, q2) { return p + q2; }, 0);
      var when2 = function (i) { return D.byDay ? D.lab[i] : dmh(D.ts[i]); };
      var main = m === 'traffic' ? 'всего <b>' + f(tot) + '</b> · в среднем ' + f(avg) + (D.byDay ? ' в день' : ' за столбик') : 'в среднем <b>' + f(avg) + '</b>';
      var pk = m === 'up' ? (xs[lo] != null && xs[lo] < 99.9 ? ' · хуже всего ' + f(xs[lo]) + ' (' + when2(lo) + ')' : ' · без сбоев') : ' · пик ' + f(xs[mi]) + ' (' + when2(mi) + ')';
      return '<div><i style="background:' + (j ? SRV_C2 : SRV_C1) + '"></i><b>' + esc(n) + '</b> ' + main + pk + '</div>';
    }).join('') + '</div>';
    return h + '</div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-srvcm]'); if (!b || !sh || !sh.contains(b)) return;
    SRV_CM = b.getAttribute('data-srvcm'); if ((SRV_CM === 'traffic' || SRV_CM === 'ping') && !data.phist) loadPhist(); render();
  });
  function srvAcc(s, i, sx, hist) {
    var k = srvKey(s), snap = (data.snapshots || {})[k] || {}, st = STATUS[s.status] || ['none', 'Нет данных'], open = !!SRV_OPEN[k];
    var onw = (data.online_now || {})[k], on = sx && sx.online, ppl = onw ? onw.total : on && on.people != null ? on.people : snap.online;
    // 01.10 03:46 (владелец): состояние - мигающая точка сразу справа от названия (зелёная - работает), без плашки «Работает»
    var head = '<button type="button" class="ad-ph" data-srvopen="' + esc(k) + '"><span><b>' + esc(s.name) + ' <i class="sv-dot sv-' + st[0] + '" title="' + esc(st[1]) + '"></i><small> - ' + esc(s.hoster || '') + '</small></b></span>' +
      '<em class="sv-em">' + (ppl == null ? '—' : nn(ppl) + ' чел.') + '</em>' +
      '<svg class="ad-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>';
    var body = '';
    if (open) {
      var chk = srvChecks(s.series, srvH), cur = SRV_MET[k] || 'online', m = SRV_M.filter(function (x) { return x[0] === cur; })[0] || SRV_M[0];
      var rows = (cur === 'ping' || cur === 'port') ? chk : hist;
      var vals = rows.map(function (r) { var v = m[2](r); return [v == null ? 0 : v, m[4]]; });
      var labs = rows.map(function (r) { return srvH > 24 ? new Date(r.ts * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Moscow' }) : hhm(r.ts); });
      var chart = rows.length ? cols(vals, labs, { h: 130, fmt: m[3], vfmt: m[3], maxLab: 6, tipLab: rows.map(function (r) { return dmh(r.ts); }) })
        : '<small class="dg-note">История появится после нескольких снимков сервера.</small>';
      var last = function (x) { var rr = (x[0] === 'ping' || x[0] === 'port') ? chk : hist; for (var j = rr.length - 1; j >= 0; j--) { var v = x[2](rr[j]); if (v != null) return v; } return null; };
      var nowV = { online: ppl, mbps: snap.mbps };
      var mets = '<div class="ad-mets">' + SRV_M.map(function (x) {
        var v = nowV[x[0]] != null ? nowV[x[0]] : last(x);
        return '<button type="button" data-srvmet="' + esc(k) + '" data-m="' + x[0] + '" class="' + (x[0] === cur ? 'is-on' : '') + '"><b>' + x[3](v) + '</b><small>' + x[1] + '</small></button>';
      }).join('') + '</div>';
      var bill = (sx && sx.billing) || {};
      var meta = '<div class="sv-meta">' + (s.status !== 'ok' ? '<span class="adm-pill"><i></i>' + st[1] + '</span>' : '') + (s.best ? '<span class="adm-best">ЛУЧШИЙ СЕЙЧАС</span>' : '') +
        '<small>' + esc(s.country || '') + ' · ' + esc(s.ip || '') + ((s.cost_month || bill.price) ? ' · ' + esc(s.cost_month || bill.price) + ' ' + esc(s.cost_currency || bill.currency || '') + '/мес' : '') +
        ((s.paid_until || bill.paid_until) ? ' · оплачен до ' + day(s.paid_until || bill.paid_until) : '') + ' · проверка ' + ago(s.last_check) +
        ' · в подписках: ' + (s.active ? '<b class="is-ok">да</b>' : '<b class="is-down">убран</b> - ' + esc(s.removed_reason || '')) + '</small></div>';
      // 01.10 03:47 (владелец): подробности (IP, службы, паспорт, протоколы...) - не в панели, а в «Логи» серверов для Codex
      body = '<div class="ad-pb">' + chart + mets + (s.status !== 'ok' || !s.active ? '<div class="adm-' + st[0] + '">' + meta + '</div>' : '') +
        (s.active ? '' : '<button type="button" class="adm-restore" data-restore="' + s.id + '">ВЕРНУТЬ В ПОДПИСКИ</button>') + '</div>';
    }
    return '<div class="ad-pl' + (open ? ' is-open' : '') + '" style="--i:' + i + '">' + head + body + '</div>';
  }
  // 01.10 20:50: период с календаря - история «с - по» (until), графики трафика и пинга режутся из 30-дневной истории на месте
  function srvHistUrl() { return '/api/admin/servers/history?hours=' + srvH + (RANGE.srv ? '&until=' + rEnd('srv') : ''); }
  function srvPer() { return RANGE.srv ? 'за ' + dShort(RANGE.srv.from) + (RANGE.srv.to !== RANGE.srv.from ? '-' + dShort(RANGE.srv.to) : '') : perTxt(srvH); }
  CAL_APPLY.srv = function (r, quiet) {
    if (r) srvH = Math.max(24, Math.min(720, Math.round((rEnd('srv') - rStart('srv')) / 3600)));
    if (quiet) return;
    if (!data.sh30) { var u = srvHistUrl(); rget(u).then(function (v) { if (srvHistUrl() === u) { data.shist = v; if (tab === 'srv') render(); } }, function () {}); }
  };
  // 01.10 21:19 (владелец: «график - вместе со сдвигом полосы, оперативно»): почасовая история серверов за 30 дней грузится
  // один раз (раз в 5 мин обновляется), а любой период режется и группируется прямо в панели - без запроса на каждый сдвиг
  var sh30T = 0, sh30Busy = false;
  function sh30Load(force) {
    if (sh30Busy || (!force && data.sh30 && Date.now() - sh30T < 300000)) return;
    sh30Busy = true;
    fetch('/api/admin/servers/history?hours=720&step=3600', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (v) { sh30Busy = false; if (v && v.step === 3600) { data.sh30 = v; sh30T = Date.now(); if (tab === 'srv') render(); } });
  }
  function shistNow() {
    var S30 = data.sh30; if (!S30 || !S30.servers) return data.shist;
    var end = RANGE.srv ? rEnd('srv') : Math.floor(Date.now() / 1000), start = end - srvH * 3600, out = { hours: srvH, servers: {}, totals: {} }, g = 1;
    Object.keys(S30.servers).forEach(function (n) {
      var rows = S30.servers[n].filter(function (r) { return r.ts >= start - 3599 && r.ts < end; });
      g = Math.max(1, Math.ceil(rows.length / 36));
      var res = [], gbT = 0, upW = 0, upN = 0;
      for (var e = rows.length; e > 0; e -= g) {
        var grp = rows.slice(Math.max(0, e - g), e), w = function (k) { var xs = grp.filter(function (r) { return r[k] != null; }); return xs.length ? xs.reduce(function (a, r) { return a + r[k]; }, 0) / xs.length : null; };
        var nn0 = grp.reduce(function (a, r) { return a + (r.n || 1); }, 0), up = grp.reduce(function (a, r) { return a + (r.up == null ? 0 : r.up * (r.n || 1)); }, 0);
        res.unshift({ ts: grp[0].ts, up: grp.some(function (r) { return r.up != null; }) ? up / nn0 : null, cpu: w('cpu'), ram: w('ram'), mbps: w('mbps'),
          online: Math.max.apply(null, grp.map(function (r) { return r.online || 0; })), gb: grp.reduce(function (a, r) { return a + (r.gb || 0); }, 0) });
        gbT += res[0].gb; upW += up; upN += nn0;
      }
      out.servers[n] = res; out.totals[n] = { gb: Math.round(gbT * 10) / 10, up: upN ? upW / upN : null };
    });
    out.step = g * 3600; return out;
  }
  function srvLive(d) { srvH = d * 24; render(); }   // всё режется на месте из 30-дневной истории
  RNG_LIVE.srv = srvLive; RNG_SET.srv = srvLive;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-srvopen],[data-srvmet],[data-srvh]'); if (!b || !sh || !sh.contains(b)) return;
    if (b.hasAttribute('data-srvopen')) { var k = b.getAttribute('data-srvopen'); SRV_OPEN[k] = !SRV_OPEN[k]; }
    else if (b.hasAttribute('data-srvmet')) SRV_MET[b.getAttribute('data-srvmet')] = b.getAttribute('data-m');
    else { srvH = +b.getAttribute('data-srvh'); load(); }
    animNext(); render();
  });

  // ---------- 29.09 (владелец): полная карточка сервера - онлайн по протоколам, трафик, качество у людей, службы по ролям, паспорт ----------
  var PROTO = { xhttp: 'XHTTP', reality: 'Reality', hy2: 'Hysteria', hysteria: 'Hysteria', awg: 'AmneziaWG', amneziawg: 'AmneziaWG', wg: 'WireGuard', cdn: 'CDN' };
  function upTxt(sec) { if (!sec) return ''; var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60); return d ? d + ' д ' + h + ' ч' : h ? h + ' ч ' + m + ' мин' : m + ' мин'; }
  function srvExt(snap, sx) {
    var e = snap.ext || {}, h = '', on = (sx && sx.online) || null;
    // онлайн: люди (как на карте) и по протоколам
    if (on) h += '<div class="sx-row"><span class="sx-k">Онлайн</span><b>' + (on.people || 0) + ' чел.</b><small>Xray ' + (on.xray || 0) + ' · Hysteria ' + (on.hy2 || 0) +
      ' · AmneziaWG ' + (on.awg || 0) + (on.guests ? ' · гостей ' + on.guests : '') + (on.owner ? ' · Вы тоже' : '') + '</small></div>';
    else if (e.online) h += '<div class="sx-row"><span class="sx-k">Онлайн</span><small>Xray ' + (e.online.xray || 0) + ' · Hysteria ' + (e.online.hy2 || 0) + ' · AmneziaWG ' + (e.online.awg || 0) + '</small></div>';
    // нагрузка и трафик
    var t = e.traffic || {}, pp = e.passport || {};
    h += '<div class="sx-row"><span class="sx-k">Нагрузка</span><small>CPU ' + (snap.cpu == null ? '—' : snap.cpu + '%') + (pp.cpus ? ' (' + pp.cpus + ' ядр.)' : '') +
      ' · RAM ' + (pp.ram_total_gb ? (pp.ram_total_gb - pp.ram_free_gb).toFixed(1) + ' из ' + pp.ram_total_gb + ' ГБ' : (snap.ram == null ? '—' : snap.ram + '%')) +
      ' · диск ' + (pp.disk_free_gb != null ? 'свободно ' + pp.disk_free_gb + ' ГБ' : (snap.disk == null ? '—' : snap.disk + '%')) + '</small></div>';
    if (t.now_in_mbps != null || t.gb_in_24h != null)
      h += '<div class="sx-row"><span class="sx-k">Трафик</span><small>сейчас ↓' + (t.now_in_mbps != null ? t.now_in_mbps : '—') + ' ↑' + (t.now_out_mbps != null ? t.now_out_mbps : '—') + ' Мбит/с' +
        (t.gb_in_24h != null ? ' · за сутки ↓' + t.gb_in_24h + ' ↑' + t.gb_out_24h + ' ГБ' : '') +
        (t.peak_mbps_24h != null ? ' · пик ' + t.peak_mbps_24h + ' Мбит/с' + (t.peak_at ? ' в ' + (function (x) { var d = new Date(String(x).replace(' ', 'T') + 'Z'); return isNaN(d) ? esc(String(x).slice(11, 16)) : d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' }) + ' МСК'; })(t.peak_at) : '') : '') + '</small></div>';
    // AmneziaWG
    var aw = e.awg || {}, awk = Object.keys(aw);
    if (awk.length) h += '<div class="sx-row"><span class="sx-k">AmneziaWG</span><small>' + awk.map(function (k) { var a = aw[k]; return esc(k) + (a.up ? ' ✓' : ' ✗') + ' · активных ' + (a.fresh_180s || 0) + ' из ' + (a.peers || 0); }).join(' | ') + '</small></div>';
    // качество у людей за сутки по протоколу
    var q = (sx && sx.quality_24h) || {}, qk = Object.keys(q);
    if (qk.length) h += '<div class="sx-row"><span class="sx-k">Успех у людей, 24 ч</span><div class="sx-q">' + qk.map(function (k) {
      var x = q[k], pc = x.connect_pct, cls = !x.enough ? 'is-few' : pc >= 97 ? 'is-ok' : pc >= 90 ? 'is-warn' : 'is-down';
      return '<span class="sx-qi ' + cls + '"><b>' + esc(PROTO[k] || k) + '</b> ' + (pc == null ? '—' : pc + '%') + ' <i>n=' + x.n + ', ' + x.people + ' чел.' + (x.enough ? '' : ', мало данных') + '</i></span>';
    }).join('') + '</div></div>';
    // люди за сутки
    var pe = (sx && sx.people_24h) || null;
    if (pe) h += '<div class="sx-row"><span class="sx-k">Людей за 24 ч</span><b>' + (pe.unique || 0) + '</b><small>с доступом ' + (pe.with_access || 0) + ' · базовый режим ' + (pe.restricted || 0) +
      ((pe.operators_top5 || []).length ? ' · ' + pe.operators_top5.map(function (o) { return esc(o[0]) + ' ' + o[1]; }).join(', ') : '') + '</small></div>';
    // службы по ролям
    var sv = e.services || {}, groups = {};
    Object.keys(sv).forEach(function (k) { var r = sv[k].role || 'другое'; (groups[r] = groups[r] || []).push(k); });
    var ORD = ['протокол', 'DNS', 'служебная', 'метрики', 'защита', 'другое'], GN = { 'протокол': 'Протоколы', 'DNS': 'DNS', 'служебная': 'Служебные', 'метрики': 'Метрики', 'защита': 'Защита', 'другое': 'Другое' };
    ORD.forEach(function (r) {
      if (!groups[r]) return;
      h += '<div class="sx-row sx-svc"><span class="sx-k">' + GN[r] + '</span><div class="adm-svcs">' + groups[r].map(function (k) {
        var x = sv[k], ok = x.state === 'active', rs = x.restarts_24h;
        return '<span class="adm-svc ' + (ok ? 'is-ok' : 'is-down') + '" title="' + esc(x.state + ' ' + (x.sub || '')) + '">' + esc(k) +
          (ok && x.up_s ? ' <i>' + upTxt(x.up_s) + '</i>' : ok ? '' : ' <i>' + esc(x.state) + '</i>') + (rs ? ' <i class="sx-rs">↻' + rs + '</i>' : '') + '</span>';
      }).join('') + '</div></div>';
    });
    // тяжёлые процессы и паспорт
    var tc = e.top_cpu || [];
    if (tc.length) h += '<div class="sx-row"><span class="sx-k">Процессы</span><small>' + tc.map(function (p) { return esc(p.name) + ' ' + p.cpu_pct + '% · ' + p.rss_mb + ' МБ'; }).join(' | ') + '</small></div>';
    var cd = pp.cert_days || {}, cmin = Object.keys(cd).reduce(function (m, k) { return Math.min(m, cd[k]); }, 1e9);
    if (pp.xray_version || pp.uptime_s) h += '<div class="sx-row"><span class="sx-k">Паспорт</span><small>' + [
      pp.xray_version && esc(String(pp.xray_version).replace(/\s*\(.*$/, '')),
      cmin < 1e9 && '<span class="' + (cmin < 14 ? 'is-down' : cmin < 30 ? 'is-warn' : '') + '">сертификаты ' + cmin + ' дн.</span>',
      pp.uptime_s && 'сервер работает ' + upTxt(pp.uptime_s),
      pp.xray_restarted && 'Xray запущен ' + esc(String(pp.xray_restarted).replace(/^\w+\s/, '').slice(0, 16)),
      pp.ssh_port && 'ssh ' + pp.ssh_port].filter(Boolean).join(' · ') + '</small></div>';
    return '<div class="sx">' + h + '</div>';
  }

  // ---------- 29.09: постоянный счётчик TLS-приветствий по оператору и региону + решения центра (/api/admin/hello) ----------
  function helloView(d) {
    if (!d) return '';
    var p = function (a, n) { return n ? Math.round(a * 100 / n) + '%' : '—'; };
    var cls = function (a, n) { return !n ? '' : a / n >= 0.97 ? 'is-ok' : a / n >= 0.9 ? 'is-warn' : 'is-down'; };
    var h = '<div class="dg-sec">ПРИВЕТСТВИЯ TLS ЗА 24 Ч (дошло целиком; без тестов владельца)</div><div class="dg-table">';
    h += (d.ops || []).map(function (o) {
      var rg = (o.regions || []).map(function (r) { return esc(r[0]) + ' ' + p(r[2], r[1]); }).join(' · ');
      return '<div class="dg-row"><span><b>' + esc(o.isp || ('AS' + o.asn)) + '</b><br><small>1 пакет ' + p(o.c1[1], o.c1[0]) + ' (' + o.c1[0] +
        ') · 2 пакета ' + p(o.c2[1], o.c2[0]) + ' (' + o.c2[0] + ')' + (rg ? '<br>' + rg : '') + '</small></span>' +
        '<span class="' + cls(o.arr, o.n) + '">' + p(o.arr, o.n) + '</span><small>' + o.n + ' соед. · ' + o.mb + ' МБ</small></div>';
    }).join('') + '</div>';
    if (d.owner && d.owner[0]) h += '<small class="dg-note">Владелец (тесты, отдельно): дошло ' + p(d.owner[1], d.owner[0]) + ' из ' + d.owner[0] + '</small>';
    var ph = d.phase || {};
    h += '<div class="dg-sec">ОТПЕЧАТОК В ОДИН ПАКЕТ</div><small class="dg-note">Фаза: ' + esc(ph.phase || '—') + '; включено: ' +
      esc((ph.asn_on || []).join(', ') || '—') + '; откат: ' + esc((ph.asn_off || []).join(', ') || 'нет') + '</small>';
    if ((d.decisions || []).length) {
      h += '<div class="dg-sec">РЕШЕНИЯ ЦЕНТРА</div><div class="dg-table">' + d.decisions.map(function (x) {
        var t = new Date((x.ts || 0) * 1000); return '<div class="dg-row"><span><small>' + t.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) +
          '</small> ' + esc(x.text || '') + '</span></div>';
      }).join('') + '</div>';
    }
    return h;
  }
  // ---------- Диагностика: где, у кого и на чём проблемы (данные /api/admin/diag) ----------
  var diagHours = 24;
  function diagLive(d) {
    diagHours = d * 24; var want = diagHours;
    rget('/api/admin/diag?hours=' + diagHours).then(function (v) { if (diagHours === want) { data.diag = v; render(); } }, function () {});
  }
  RNG_LIVE.diag = diagLive; RNG_SET.diag = diagLive;
  var PATHS = { reality: 'Reality', 'reality+frag': 'Reality+др.', xhttp: 'XHTTP', 'xhttp+frag': 'XHTTP+др.', grpc: 'gRPC', 'grpc+frag': 'gRPC+др.', hy2: 'hy2', hysteria2: 'hy2', awg: 'AWG', unknown: 'Протокол не определён' };
  function pathTiles(ps) {
    return '<div class="dg-paths">' + Object.keys(ps || {}).map(function (k) {
      if (k === 'unknown') return '<span class="dg-p"><em>' + PATHS[k] + '</em><b>—</b><small>без ответа: ' + nn(ps[k].stuck || 0) + '</small></span>';
      var r = rate(ps[k].ok, ps[k].stuck), tot = (ps[k].ok || 0) + (ps[k].stuck || 0);
      return '<span class="dg-p ' + (tot ? rcls(r) : '') + '"><em>' + (PATHS[k] || esc(k)) + '</em><b>' + (tot ? pct(r) : '—') + '</b><small>' + (ps[k].ok || 0) + ' / ' + (ps[k].stuck || 0) + '</small></span>';
    }).join('') + '</div>';
  }
  function rate(ok, stuck) { var t = (ok || 0) + (stuck || 0); return t ? stuck / t : null; }
  function rcls(r) { return r == null ? '' : r < 0.1 ? 'is-ok' : r < 0.35 ? 'is-warn' : 'is-down'; }
  function pct(r) { return r == null ? '—' : Math.round(r * 100) + '%'; }
  // ---------- Диагностический центр (26.09): сводка сверху + блоки новых замеров (появляются, когда сервер их отдаёт) ----------
  function netTypeLabel(net) {
    return ({ mobile: 'Мобильная сеть', wired: 'Проводной интернет', wifi: 'Wi-Fi', dc: 'Дата-центр', other: 'Другая сеть', unknown: 'Не определено' })[net] || 'Не определено';
  }
  var NETI = { mobile: '📶', wired: '🏠', dc: '🖥', other: '🌐', unknown: '·' };
  function pathName(c) { var p = String(c || '').split('@'); return (PATHS[p[0]] || p[0]) + (p[1] ? ' · ' + p[1] : ''); }
  function bestOf(ps) {
    var best = null;
    Object.keys(ps || {}).forEach(function (k) {
      var t = (ps[k].ok || 0) + (ps[k].stuck || 0), r = rate(ps[k].ok, ps[k].stuck);
      if (t >= 20 && r != null && (!best || r < best.r)) best = { k: k, r: r };
    });
    return best;
  }
  function probRate(ps) { var ok = 0, st = 0; Object.keys(ps || {}).forEach(function (k) { ok += ps[k].ok || 0; st += ps[k].stuck || 0; }); return rate(ok, st); }
  function diagSummary(d) {
    var h = '', rt = {}; (d.routing || []).forEach(function (r) { rt[r.asn] = r; });
    var isp = (d.by_isp || []).filter(function (x) { return (x.users || 0) > 0; }).sort(function (a, b) { return (b.users || 0) - (a.users || 0); });
    // 1) сводка: провайдер -> лучший путь сейчас -> людей -> % проблем
    if (isp.length) {
      h += '<div class="dg-sec">СВОДКА ПО ПРОВАЙДЕРАМ</div><div class="dg-table">' + isp.map(function (x) {
        var r = rt[x.asn], sys = r && r.order && r.order[0], b = bestOf(x.paths), pr = probRate(x.paths);
        var best = sys ? pathName(sys) + (r.basis && r.basis !== 'asn' ? ' <small>(' + (r.basis === 'group' ? 'по похожим' : 'общий') + ')</small>' : '')
          : b ? esc(PATHS[b.k] || b.k) : '<small>мало данных</small>';
        return '<div class="dg-row"><span><b>' + (NETI[x.net] || '') + ' ' + esc(x.isp || ('AS' + x.asn)) + '</b> <small>→ ' + best + '</small></span>' +
          '<span class="' + rcls(pr) + '">' + pct(pr) + '</span><small>👤 ' + (x.users || 0) + '</small></div>';
      }).join('') + '</div><small class="dg-note">→ путь, который система ставит первым; % - доля зависших рукопожатий у провайдера по всем путям.</small>';
    }
    // где сидят люди
    var bn = d.by_net || {}, tot = 0; Object.keys(bn).forEach(function (k) { tot += bn[k].users || 0; });
    if (tot) {
      var NETN = { mobile: '📶 мобильный', wired: '🏠 домашний / Wi-Fi', dc: '🖥 дата-центр', other: '🌐 не Россия', unknown: 'не определено' };
      h += '<div class="dg-sec">ГДЕ СИДЯТ ЛЮДИ</div><div class="dg-table">' + Object.keys(bn).sort(function (a, b) { return (bn[b].users || 0) - (bn[a].users || 0); }).map(function (k) {
        return '<div class="dg-row"><span><b>' + (NETN[k] || esc(k)) + '</b></span><span>' + Math.round((bn[k].users || 0) * 100 / tot) + '%</span><small>👤 ' + (bn[k].users || 0) + '</small></div>';
      }).join('') + '</div>';
      var cities = (d.by_city || []).slice().sort(function (a, b) { return (b.users || 0) - (a.users || 0); });
      if (cities.length) h += '<small class="dg-note">Города: ' + cities.slice(0, 12).map(function (c) { return esc(c.city || '?') + ' ' + (c.users || 0); }).join(' · ') + '</small>';
    }
    // 2) замеры из наших приложений (реальные сети людей, в т.ч. мобильные)
    var ap = d.app_probes || [];
    if (ap.length) {
      var g = {};
      ap.forEach(function (p) { var k = (p.isp || ('AS' + (p.asn || '?'))) + '|' + (p.net || ''); (g[k] = g[k] || []).push(p); });
      h += '<div class="dg-sec">ЗАМЕРЫ ИЗ НАШИХ ПРИЛОЖЕНИЙ</div>' + Object.keys(g).map(function (k) {
        var kk = k.split('|'), rows = g[k].slice().sort(function (a, b) { return (b.n ? b.ok / b.n : 0) - (a.n ? a.ok / a.n : 0) || (a.ms_med || 9e9) - (b.ms_med || 9e9); });
        return '<div class="dg-card"><div class="dg-head"><b>' + (NETI[kk[1]] || '') + ' ' + esc(kk[0]) + '</b><small>' + (g[k][0].devices ? 'устройств ' + g[k][0].devices : '') + '</small></div><div class="dg-paths">' +
          rows.map(function (p) { var r = p.n ? 1 - p.ok / p.n : null;
            return '<span class="dg-p ' + rcls(r) + '"><em>' + pathName(p.path + (p.server ? '@' + p.server : '')) + '</em><b>' + (p.n ? Math.round(p.ok * 100 / p.n) + '%' : '—') + '</b><small>' +
              (p.ms_med != null ? Math.round(p.ms_med) + ' мс' : '') + (p.kb_med != null ? ' · ' + p.kb_med + ' КБ' : '') + '</small></span>'; }).join('') + '</div></div>';
      }).join('') + '<small class="dg-note">% - доля удачных проверок (рукопожатие + загрузка больше 16 КБ), мс - медиана.</small>';
    }
    // 3-4) внешние датчики: Россия против Грузии
    var pr = (d.probes || []).filter(function (p) { return p.country; });
    if (pr.length) {
      var cc = {}; pr.forEach(function (p) { var k = p.country + '|' + p.server + '|' + p.check; var x = cc[k] = cc[k] || { ok: 0, n: 0, ms: [] }; x.n++; if (p.ok) { x.ok++; if (p.ms != null) x.ms.push(p.ms); } });
      var CN = { RU: '🇷🇺 Россия', GE: '🇬🇪 Грузия' };
      h += '<div class="dg-sec">РОССИЯ И ГРУЗИЯ</div><div class="dg-table">' + Object.keys(cc).sort().map(function (k) {
        var p = k.split('|'), x = cc[k], r = x.n ? 1 - x.ok / x.n : null, ms = x.ms.sort(function (a, b) { return a - b; })[Math.floor(x.ms.length / 2)];
        return '<div class="dg-row"><span><b>' + (CN[p[0]] || esc(p[0])) + '</b> <small>' + esc(p[1]) + ' · ' + esc(p[2]) + '</small></span><span class="' + rcls(r) + '">' + x.ok + '/' + x.n + '</span><small>' +
          (ms != null ? Math.round(ms) + ' мс' : '') + '</small></div>';
      }).join('') + '</div><small class="dg-note">Одинаковые проверки из обеих стран: если в Грузии проходит, а в России нет - это блокировка, а не наш сервер. Обычные сайты - для сравнения.</small>';
    }
    // 5) между серверами
    var ms = d.mesh || [];
    if (ms.length) {
      h += '<div class="dg-sec">МЕЖДУ СЕРВЕРАМИ</div><div class="dg-table">' + ms.map(function (m) {
        var bad = !m.ok || (m.loss || 0) >= 0.05;
        return '<div class="dg-row"><span><b>' + esc(m.from) + ' → ' + esc(m.to) + '</b> <small>' + esc(m.kind || '') + '</small></span><span class="' + (bad ? 'is-down' : 'is-ok') + '">' +
          (m.rtt_ms != null ? Math.round(m.rtt_ms) + ' мс' : '—') + '</span><small>потери ' + Math.round((m.loss || 0) * 100) + '%' + (m.ts ? ' · ' + ago(m.ts) : '') + '</small></div>';
      }).join('') + '</div>';
    }
    // 6) самообучение: какой порядок путей система выдаёт каждому провайдеру
    var ro = d.routing || [];
    if (ro.length) {
      var BAS = { asn: 'по своим данным', group: 'по похожим провайдерам', global: 'общий' };
      h += '<div class="dg-sec">ВЫБОР СИСТЕМЫ</div><div class="dg-table">' + ro.slice(0, 20).map(function (r) {
        return '<div class="dg-row"><span><b>' + (NETI[r.net] || '') + ' ' + esc(r.isp || ('AS' + r.asn)) + '</b> <small>' + (r.order || []).slice(0, 4).map(pathName).join(' → ') + '</small></span>' +
          '<span><small>' + esc(BAS[r.basis] || r.basis || '') + '</small></span><small>замеров ' + (r.sample || 0) + '</small></div>';
      }).join('') + '</div><small class="dg-note">Протокол выбирает пользователь. Обновлено ' + (ro[0].updated ? ago(typeof ro[0].updated === 'string' ? Date.parse(ro[0].updated) / 1000 : ro[0].updated) : '-') + '.</small>';
    }
    return h;
  }
  // 26.09 (владелец): трассировка человека - лента подключений за 24 ч: устройство, оператор, сервер, путь, email ключа, что
  // разрешено/заблокировано и каким правилом (категории назначения, без доменов), AmneziaWG, трафик, события приложений
  var traceUid = '', traceData = null, traceBusy = false;
  function hm(ts) { return new Date(ts * 1000).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); }
  function kb(n) { n = n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' МБ' : Math.round(n / 1024) + ' КБ'; }
  function traceView() {
    var h = '<div class="dg-sec">ТРАССИРОВКА ЧЕЛОВЕКА</div><div class="dg-card"><input id="dg-tuid" inputmode="numeric" placeholder="Telegram ID" value="' +
      esc(traceUid) + '" style="width:60%"> <button type="button" data-trace="1">' + (traceBusy ? '⏳' : 'Показать') + '</button>';
    var t = traceData;
    if (t && t.uid) {
      var a = t.access || {};
      h += '<div><b>ID ' + t.uid + '</b> · доступ: ' + esc(a.state || 'неизвестно') + (a.until ? ' (до ' + day(a.until) + ' ' + hm(a.until) + ')' : '') + '</div>';
      (t.devices || []).slice(0, 6).forEach(function (d) {
        h += '<div><small>📱 ' + esc([d.model, d.os, d.client, d.version].filter(Boolean).join(' · ') || 'неизвестно') + ' - ' +
          esc([d.isp, d.city, d.ip].filter(Boolean).join(' · ')) + (d.last ? ' · ' + day(d.last) + ' ' + hm(d.last) : '') + '</small></div>';
      });
      h += '<div style="margin-top:6px"><b>Подключения (10-мин корзины)</b></div>';
      h += (t.feed || []).slice(0, 120).map(function (e) {
        var rules = Object.keys(e.rules || {}).map(function (k) { return esc(k) + ' ×' + e.rules[k]; }).join('; ');
        return '<div><small>' + hm(e.ts) + ' · ' + esc(e.server) + ' · ' + esc(e.path) + ' · ' + esc(e.email) + ' · ' +
          esc([e.isp, e.city, e.ip].filter(Boolean).join(' · ')) + '<br>&nbsp;&nbsp;' + rules + '</small></div>';
      }).join('') || '<small>нет подключений через Xray за 24 ч</small>';
      if ((t.awg || []).length) h += '<div style="margin-top:6px"><b>AmneziaWG</b></div>' + t.awg.slice(0, 30).map(function (w) {
        return '<div><small>' + hm(w.ts) + ' · ' + esc(w.server) + ' · ' + esc(w.ip) + ' · рукопожатий ' + w.handshakes + ' · ↓' + kb(w.rx) + ' ↑' + kb(w.tx) + '</small></div>'; }).join('');
      if ((t.traffic || []).length) h += '<div style="margin-top:6px"><b>Трафик NL-1 (5 мин)</b></div>' + t.traffic.slice(0, 30).map(function (x) {
        return '<div><small>' + hm(x.ts) + ' · ' + esc(x.email) + ' · ↓' + kb(x.down) + ' ↑' + kb(x.up) + '</small></div>'; }).join('');
      if ((t.events || []).length) h += '<div style="margin-top:6px"><b>События приложений</b></div>' + t.events.slice(0, 60).map(function (x) {
        return '<div><small>' + hm(x.ts) + ' · ' + esc(x.platform) + ' ' + esc(x.version || '') + ' · ' + esc(x.ev) + ' ' + esc((x.data || '').slice(0, 90)) + '</small></div>'; }).join('');
    } else if (t && t.error) h += '<div><small>⚠️ ' + esc(t.error) + '</small></div>';
    return h + '</div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-trace]'); if (!b) return;
    var inp = document.getElementById('dg-tuid'); traceUid = ((inp && inp.value) || '').replace(/\D/g, '');
    if (!traceUid) return;
    traceBusy = true; render();
    fetch('/api/admin/trace?uid=' + traceUid + '&hours=24', { headers: H, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { error: 'ошибка ' + r.status }; })
      .then(function (d) { traceData = d; }, function () { traceData = { error: 'нет связи' }; })
      .then(function () { traceBusy = false; render(); });
  });

  function diagView(d) {
    if (d === undefined) return '<small>Загрузка…</small>';
    if (!d) return '<small>Данных о путях пока нет (сборщик на сервере ещё не отработал).</small>';
    var h = rng('diag', diagHours / 24, 1, 7);
    h += diagSummary(d);
    // Сети целиком: мобильные / домашние — какой путь где живёт
    var bn = d.by_net || {};
    if (bn.mobile || bn.wired) {
      h += '<div class="dg-sec">МОБИЛЬНЫЕ И ДОМАШНИЕ</div>';
      [['mobile', '📶 Мобильный интернет'], ['wired', '🏠 Домашний / Wi-Fi']].forEach(function (x) {
        var n = bn[x[0]]; if (!n) return;
        h += '<div class="dg-card"><div class="dg-head"><b>' + x[1] + '</b><small>людей ' + (n.users || 0) + '</small></div>' + pathTiles(n.paths) + '</div>';
      });
    }
    // Провайдеры: доля зависших рукопожатий по каждому пути + вывод, что советовать
    var isp = (d.by_isp || []).slice().sort(function (a, b) { return (b.users || 0) - (a.users || 0); });
    h += '<div class="dg-sec">ПРОВАЙДЕРЫ</div>';
    h += isp.length ? isp.map(function (x) {
      var ps = x.paths || {}, keys = protocolKeys(ps), best = null, worst = null;
      keys.forEach(function (k) {
        var r = rate(ps[k].ok, ps[k].stuck), tot = (ps[k].ok || 0) + (ps[k].stuck || 0); if (tot < 20 || r == null) return;
        if (!best || r < best.r) best = { k: k, r: r }; if (!worst || r > worst.r) worst = { k: k, r: r };
      });
      var verdict = !best ? 'мало данных'
        : best.r >= 0.35 ? '⚠ плохо на всех путях - вероятно, ограничения оператора'
        : worst && worst.k !== best.k && worst.r >= 0.35 ? '→ советовать ' + (PATHS[best.k] || best.k) + ': ' + (PATHS[worst.k] || worst.k) + ' рвётся'
        : '✓ норма';
      var netTag = x.net === 'mobile' ? ' · 📶 мобильный' : x.net === 'wired' ? ' · 🏠 домашний' : '';
      // 02.10 (владелец «да», предложение 10): первой строкой - по людям (окна с удачей, до первой удачи), рукопожатия - второй «с повторами»
      var w = x.win || {}, wl = (w.pct != null ? 'окон с удачей <b>' + w.pct + '%</b> (' + w.n + ' окон по 10 мин)' : 'окон: мало данных') +
        (w.ttfs_min != null ? ' · до первой удачи <b>' + w.ttfs_min + ' мин</b> (медиана, ' + w.ttfs_n + ' тел.)' : '');
      return '<div class="dg-card"><div class="dg-head"><b>' + esc(x.isp || ('AS' + x.asn)) + '</b><small>AS' + esc(x.asn) + ' · ' + esc(x.country || '') + netTag + ' · людей ' + (x.users || 0) + '</small></div>' +
        '<small class="dg-win" style="display:block;margin:2px 0 6px">' + wl + '</small><small class="dg-note" style="display:block;margin:0 0 2px">рукопожатия с повторами:</small>' +
        '<div class="dg-paths">' + keys.map(function (k) {
          var r = rate(ps[k].ok, ps[k].stuck);
          return '<span class="dg-p ' + rcls(r) + '"><em>' + (PATHS[k] || esc(k)) + '</em><b>' + pct(r) + '</b><small>' + (ps[k].ok || 0) + ' / ' + (ps[k].stuck || 0) + '</small></span>';
        }).join('') + '</div><small class="dg-v">' + verdict + '</small></div>';
    }).join('') : '<small>нет данных</small>';
    h += '<small class="dg-note">Первая строка - по людям: окна по 10 мин с хотя бы одной удачей, время до первой удачи. Ниже - сырые рукопожатия с повторами (один телефон может повторять тысячи раз): % зависших, под ним нормальные / зависшие.</small>';
    // Клиенты (приложения и версии)
    var cl = (d.by_client || []).slice().sort(function (a, b) { return (b.users || 0) - (a.users || 0); });
    h += '<div class="dg-sec">ПРИЛОЖЕНИЯ</div>' + (cl.length ? '<div class="dg-table">' + cl.map(function (c) {
      var r = rate(c.ok, c.stuck);
      var pl = { android: 'Android', ios: 'iPhone', desktop: 'компьютер', macos: 'Мак', windows: 'Windows', linux: 'Linux' }[c.platform] || c.platform || '';
      var ver = c.versions > 1 ? 'версий ' + c.versions + ', последняя ' + (c.version || '') : (c.version || '');
      return '<div class="dg-row"><span><b>' + esc(c.client === 'нет данных' ? 'Приложение не определено' : c.client) + '</b> <small>' +
        esc([pl, ver].filter(Boolean).join(' · ')) + '</small></span>' +
        '<span class="' + rcls(r) + '">' + pct(r) + '</span><small>👤 ' + (c.users || 0) + (c.degraded_events ? ' · нет связи ' + c.degraded_events : '') +
        (c.connect_errors ? ' · ошибок ' + c.connect_errors : '') + (c.reports ? ' · отчётов ' + c.reports : '') + '</small></div>';
    }).join('') + '</div>' : '<small>нет данных</small>');
    // Модели телефонов
    var md = (d.by_model || []).slice().sort(function (a, b) { return (b.problems || 0) - (a.problems || 0); });
    h += '<div class="dg-sec">УСТРОЙСТВА</div>' + (md.length ? '<div class="dg-table">' + md.slice(0, 15).map(function (m) {
      return '<div class="dg-row"><span><b>' + esc(m.model) + '</b> <small>' + esc(m.platform || '') + '</small></span><span>' + (m.problems || 0) + '</span><small>👤 ' + (m.users || 0) + '</small></div>';
    }).join('') + '</div>' : '<small>нет данных</small>');
    // Внешние датчики в России (Globalping, check-host): доступность серверов по проверкам
    var pr = d.probes || [];
    if (pr.length) {
      var g = {};
      pr.forEach(function (p) { var k = p.server + ' · ' + p.check; (g[k] = g[k] || { ok: 0, n: 0, ms: [], bad: [] }); g[k].n++; if (p.ok) { g[k].ok++; if (p.ms != null) g[k].ms.push(p.ms); } else g[k].bad.push((p.isp || p.probe || '') + (p.city ? ', ' + p.city : '')); });
      h += '<div class="dg-sec">ДАТЧИКИ В РОССИИ</div><div class="dg-table">' + Object.keys(g).sort().map(function (k) {
        var x = g[k], r = x.n ? 1 - x.ok / x.n : null, ms = x.ms.sort(function (a, b) { return a - b; })[Math.floor(x.ms.length / 2)];
        return '<div class="dg-row"><span><b>' + esc(k) + '</b></span><span class="' + rcls(r) + '">' + x.ok + '/' + x.n + '</span><small>' + (ms != null ? 'медиана ' + Math.round(ms) + ' мс' : '') +
          (x.bad.length ? ' · не прошло: ' + esc(x.bad.slice(0, 3).join('; ')) + (x.bad.length > 3 ? '…' : '') : '') + '</small></div>';
      }).join('') + '</div><small class="dg-note">Узлы в домашних сетях и дата-центрах России; мобильных узлов у датчиков нет - мобильные сети видны по реальным людям выше.</small>';
    }
    // Свежие проблемы
    var rc = d.recent || [];
    h += '<div class="dg-sec">СВЕЖИЕ ПРОБЛЕМЫ</div>' + (rc.length ? rc.slice(0, 30).map(function (e) {
      return '<small class="dg-ev">' + when(e.ts) + ' · ' + esc(e.uid) + (e.isp ? ' · ' + esc(e.isp) : '') + ' · ' + esc(e.client || '') + '<br>' + esc(e.problem) + '</small>';
    }).join('') : '<small>нет</small>');
    return h;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dh]'); if (!b || !sh || !sh.contains(b)) return;
    diagHours = +b.getAttribute('data-dh'); load();
  });

  // ---------- Пользователи: поиск, подарить доступ, удалить, связь ----------
  var uq = '', uList = null, uTimer = null, uSearchSeq = 0;
  function uRow(u) {
    // 27.09 (владелец): люди без входа в Telegram (ключ «базовый режим» с сайта/из приложения) - строка без действий
    if (u.guest) return '<div class="us-row"><div class="us-main"><b>' + (u.online ? '🟢 ' : '⚪ ') + esc(u.name) + '</b>' +
      '<small>базовый режим' + (u.online ? ' · в сети' : ' · ключ выдан ' + ago(u.first_seen)) + (u.isp ? ' · ' + esc(u.isp) : '') +
      ' · ' + esc((u.apps || []).join(', ')) + '</small></div>' +
      '<div class="us-btns"><button type="button" class="us-b" data-ugift="' + u.uid + '">🎁 Подарить</button></div></div>';
    // ник/имя — ссылка на профиль в Telegram
    var name = u.username ? '<a class="us-link" data-uprof="' + esc(u.username) + '">@' + esc(u.username) + '</a>'
      : (u.name ? '<a class="us-link" data-uid-prof="' + u.uid + '">' + esc(u.name) + '</a>' : '');
    var st = u.until && u.until * 1000 > Date.now() ? 'до ' + day(u.until) + (u.trial ? ' · пробный' : '') : '<span class="is-down">нет доступа</span>';
    // 30.09 19:24 (владелец: «много кнопок»): строка короткая; нажатие раскрывает карточку - подробности и все действия
    var open = String(uOpen) === String(u.uid);
    return '<div class="us-row ax-u' + (open ? ' is-open' : '') + '" data-uopen="' + u.uid + '">' + uKey(u) + '<div class="us-main"><b>' + (u.online ? '<i class="ax-dot is-on"></i>' : '<i class="ax-dot"></i>') + esc(u.uid) + (name ? ' · ' + name : '') + '</b>' +
      '<small>' + st + (u.online ? ' · в сети' + (u.until && u.until * 1000 > Date.now() ? '' : ' (базовый режим)') : u.last_seen ? ' · был ' + ago(u.last_seen) : '') +
      (u.isp ? ' · ' + esc(u.isp) : '') + '</small>' + (open ? uMore(u) + '<small class="us-more">' + (u.devices ? 'устройств ' + u.devices : '') + (u.online ? ' · сервер ' + esc(u.online) : '') + '</small>' : '') + '</div>' +
      (open ? '<div class="us-btns ax-ubtns"><button type="button" class="us-b" data-ugift="' + u.uid + '">🎁 Доступ</button>' +
      '<button type="button" class="us-b" data-uconn="' + u.uid + '">📡 Связь</button>' +
      '<button type="button" class="us-b" data-uproto="' + u.uid + '">📶 Замеры</button>' +
      '<button type="button" class="us-b us-del" data-udel="' + u.uid + '">🗑</button></div>' : '<span class="ax-more">⋯</span>') + '</div>';
  }
  // 26.09: всё о человеке в одном месте - оплаты (бот), реклама, друзья, приложения; фильтры и сортировка
  var uF = {}, uSort = 'online', uOpen = '', uAllF = false;
  var UF = [['on', '🟢 В сети'], ['act', '✅ С доступом'], ['none', '⛔ Без доступа'], ['end3', '⏳ Кончается ≤3 дн'],
            ['paid', '⭐ Платили'], ['free', '🆓 Не платили'], ['ads', '📺 Смотрят рекламу'], ['ref', '👥 Звали друзей'], ['app', '📱 Наше приложение'], ['guest', '👤 Без входа']];
  var US = [['online', 'Сначала в сети'], ['stars', 'Больше звёзд'], ['money', 'Больше денег всего'], ['end_soon', 'Скоро кончится'],
            ['end_late', 'Дольше доступ'], ['ads', 'Больше роликов'], ['ads7', 'Больше роликов за 7 дн'], ['ref', 'Больше друзей'],
            ['new', 'Новые'], ['seen', 'Недавно были']];
  function nowS() { return Math.floor(Date.now() / 1000); }
  function paidAny(u) { return (u.stars || 0) + (u.crypto_rub || 0) + (u.manual_usd || 0) > 0; }
  function moneyRub(u) { return (u.stars || 0) * 1.53 + (u.crypto_rub || 0) + (u.manual_usd || 0) * 95; }   // для сортировки, примерно
  function adsOf(u) { return u.ads || { views: 0, views7: 0, minutes: 0, last: 0, nets: [] }; }
  function adTime(minutes) {
    var m = Number(minutes == null ? 0 : minutes);
    if (!Number.isSafeInteger(m) || m < 0) return '—';
    var h = Math.floor(m / 60), rest = m % 60;
    return [h ? h + ' ч' : '', rest || !h ? rest + ' мин' : ''].filter(Boolean).join(' ');
  }
  function hasOurApp(u) { return (u.apps || []).some(function (a) { return /INSELLERS|InsellersVPN/i.test(a); }); }
  var UFN = {
    on: function (u) { return !!u.online; },
    act: function (u) { return u.until > nowS(); },
    none: function (u) { return !u.guest && !(u.until > nowS()); },   // 01.10 18:46: «Без входа» (гости) - отдельно, сюда не входят
    end3: function (u) { return u.until > nowS() && u.until - nowS() <= 3 * 86400; },
    paid: paidAny, free: function (u) { return !paidAny(u); },
    ads: function (u) { return adsOf(u).views > 0; },
    ref: function (u) { return (u.ref_invited || 0) > 0; },
    app: hasOurApp,
    guest: function (u) { return !!u.guest; }
  };
  var USN = {
    online: function (a, b) { return (!b.online - !a.online) * -1 || b.until - a.until || b.last_seen - a.last_seen; },
    stars: function (a, b) { return (b.stars || 0) - (a.stars || 0); },
    money: function (a, b) { return moneyRub(b) - moneyRub(a); },
    end_soon: function (a, b) { var n = nowS(), x = a.until > n ? a.until : 9e12, y = b.until > n ? b.until : 9e12; return x - y; },
    end_late: function (a, b) { return b.until - a.until; },
    ads: function (a, b) { return adsOf(b).views - adsOf(a).views; },
    ads7: function (a, b) { return adsOf(b).views7 - adsOf(a).views7; },
    ref: function (a, b) { return (b.ref_invited || 0) - (a.ref_invited || 0); },
    'new': function (a, b) { return (b.first_seen || 0) - (a.first_seen || 0); },
    seen: function (a, b) { return (b.last_seen || 0) - (a.last_seen || 0); }
  };
  // 26.09: главное число по выбранной сортировке - крупно справа в карточке, чтобы ответ был виден сразу
  function uKey(u) {
    var n = nowS(), ad = adsOf(u), v = '', sub = '';
    if (uSort === 'stars') { v = '⭐ ' + (u.stars || 0); sub = u.pays ? 'покупок ' + u.pays : 'не платил'; }
    else if (uSort === 'money') { var m = Math.round(moneyRub(u)); v = m ? '≈ ' + m.toLocaleString('ru-RU') + ' ₽' : '0 ₽'; sub = u.stars ? '⭐ ' + u.stars : ''; }
    else if (uSort === 'end_soon' || uSort === 'end_late') {
      var l = u.until - n; v = l > 0 ? (l < 86400 ? Math.ceil(l / 3600) + ' ч' : Math.floor(l / 86400) + ' дн') : 'нет'; sub = l > 0 ? 'до ' + day(u.until) : 'доступа';
    }
    else if (uSort === 'ads') { v = '📺 ' + ad.views; sub = ad.minutes ? adTime(ad.minutes) + ' VPN' : ''; }
    else if (uSort === 'ads7') { v = '📺 ' + ad.views7; sub = 'за 7 дн'; }
    else if (uSort === 'ref') { v = '👥 ' + (u.ref_invited || 0); sub = 'друзей'; }
    else if (uSort === 'new') { v = u.first_seen ? day(u.first_seen).slice(0, 5) : '-'; sub = 'пришёл'; }
    else if (uSort === 'seen') { v = u.online ? 'в сети' : (u.last_seen ? ago(u.last_seen) : '-'); sub = 'был'; }
    else return '';
    return '<div class="us-key"><b>' + v + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  }
  function uMore(u) {
    if (u.stars == null && !u.ads) return '';   // старый сервер - без подробностей
    var p = [], ad = adsOf(u);
    if (u.stars) p.push('⭐ ' + u.stars);
    if (u.crypto_rub) p.push('💳 ' + u.crypto_rub + ' ₽');
    if (u.manual_usd) p.push('💵 $' + u.manual_usd);
    if (u.pays) p.push('покупок ' + u.pays + (u.last_pay ? ' (посл. ' + day(u.last_pay) + ')' : ''));
    // 26.09: срок - единый (u.until, база бота); оплаченное после ручного «Изменить доступ» - не больше реального срока
    var pu = Math.min(u.paid_until || 0, u.until || 0);
    if (pu > nowS()) p.push('платная до ' + day(pu));
    if (u.gift_days) p.push('🎁 ' + u.gift_days + ' дн');
    if (ad.views) p.push('📺 ' + ad.views + (ad.views7 ? ' (7 дн: ' + ad.views7 + ')' : '') + (ad.minutes ? ' · ' + adTime(ad.minutes) : ''));
    if (u.ref_invited) p.push('👥 ' + u.ref_invited);
    if ((u.apps || []).length) p.push(esc(u.apps.join(', ')));
    if (u.first_seen) p.push('с ' + day(u.first_seen));
    if (u.blocked) p.push('<span class="is-down">бот заблокирован</span>');
    return p.length ? '<small class="us-more">' + p.join(' · ') + '</small>' : '';
  }
  // ===== 01.10 17:22 (владелец: «не Люди, а Пользователи - полностью переписать, максимально круто, детально и легко») =====
  // Сверху 4 плитки-фильтра и воронка, ниже поиск + один ряд сегментов + сортировка иконкой, строки с аватаром и статусом.
  // Нажатие на строку - карточка пользователя на весь экран: Обзор / Связь / Деньги / Устройства, снизу панель действий.
  var uPlatF = '', uPlatP = '';
  var USER_PLATFORMS = [
    ['Android', /\bandroid\b/i], ['macOS', /\b(?:macos|mac|macintosh|darwin)\b/i],
    ['Windows', /\b(?:windows|win32|win64)\b/i], ['iPhone', /\biphone\b/i],
    ['iPad', /\b(?:ipad|ipados)\b/i], ['iOS (устройство не указано)', /\bios\b/i],
    ['Linux', /\blinux\b/i]
  ];
  function userPlatforms(u) {
    var matches = new Set();
    (u.apps || []).forEach(function (app) {
      var platform = USER_PLATFORMS.find(function (entry) { return entry[1].test(app); });
      if (platform) matches.add(platform[0]);
    });
    return matches.size ? matches : new Set(['Не определена']);
  }
  // платформа/клиент человека по списку его приложений (u.apps): наши Android/Mac/Windows/Linux, iPhone (INCY), Happ и прочие
  function uPlats(u) {
    var out = [];
    (u.apps || []).forEach(function (a) {
      var x = String(a).toLowerCase(), l;
      if (/insellers|insellersvpn/.test(x)) l = /android/.test(x) ? 'Android' : /mac/.test(x) ? 'Mac' : /win/.test(x) ? 'Windows' : /linux/.test(x) ? 'Linux' : 'Наше приложение';
      else if (/karing/.test(x)) l = /iphone|ios/.test(x) ? 'iPhone · Karing' : 'Karing';
      else if (/incy/.test(x)) l = 'INCY';
      else if (/iphone|ios/.test(x)) l = 'iPhone';
      else if (/happ/.test(x)) l = 'Happ';
      else if (/v2raytun/.test(x)) l = 'v2RayTun';
      else if (/hiddify/.test(x)) l = 'Hiddify';
      else if (/streisand/.test(x)) l = 'Streisand';
      else if (/amnezia/.test(x)) l = 'AmneziaVPN';
      else l = String(a).replace(/\s*\(.*\)/, '').trim() || 'другое';
      if (out.indexOf(l) < 0) out.push(l);
    });
    if (!out.length && !u.guest) out.push('Базовый режим');
    return out;
  }
  var uSortOpen = false, uSortK = 'on', uSortRev = false, uSortPK = 'on', uSortPRev = false, uSeg = 'all', uCard = '', uCT = 'over', uConn = {}, uAll = null;
  var SEG = [['all', 'Все'], ['on', 'В сети'], ['none', 'Нет доступа'], ['archive', 'Архив'],   // 19:00: заблокировавшие бота - в «Архив»
             ];   // 18:54: «Наше приложение» -> фильтр «Платформа»; 18:55: гостей не показываем и не считаем (написать им нельзя)   // 18:51 (владелец): «Новые» убраны, ролики и друзья - в сортировке
  var ruName = function (u) { return String(u.username || u.name || u.uid).replace(/^@/, '').toLowerCase(); };
  USN.ads_asc = function (a, b) { var x = adsOf(a).views, y = adsOf(b).views; return (!!y - !!x) || x - y; };   // смотревшие - по возрастанию, не смотревшие в конце
  USN.ref_asc = function (a, b) { var x = a.ref_invited || 0, y = b.ref_invited || 0; return (!!y - !!x) || x - y; };
  USN.money_asc = function (a, b) { return (paidAny(b) - paidAny(a)) || moneyRub(a) - moneyRub(b); };   // кто платил - по возрастанию, не платившие в конце
  // 01.10 20:57 (владелец): сортировка «Новые» - по дате прихода (первый вход в бота), выше всех в меню
  USN.newest = function (a, b) { return (b.first_seen || 0) - (a.first_seen || 0); };
  USN.oldest = function (a, b) { return ((a.first_seen || 9e9) - (b.first_seen || 9e9)); };
  USN.on_recent = function (a, b) { return (!!b.online - !!a.online) || (b.last_seen || 0) - (a.last_seen || 0); };
  USN.seen_old = function (a, b) { return (!!a.online - !!b.online) || (a.last_seen || 0) - (b.last_seen || 0); };
  USN.az = function (a, b) { return ruName(a).localeCompare(ruName(b), 'ru', { numeric: true }); };
  USN.za = function (a, b) { return ruName(b).localeCompare(ruName(a), 'ru', { numeric: true }); };
  // 01.10 19:16 (владелец): в «Архиве» - только кто удалил бота И остался без доступа; с действующим доступом - в общих списках с пометкой
  UFN.archive = function (u) { return !!u.blocked && !(u.until > nowS()); };
  UFN['new'] = function (u) { return (u.first_seen || 0) > nowS() - 86400; };
  var AVC = ['#e3bd62', '#8fb6ff', '#4fd08a', '#c89bff', '#ef9a5b', '#7fd6e6', '#f08aa8'];
  function uName(u) { return u.username ? '@' + u.username : (u.name || String(u.uid)); }
  function uAva(u, big) {
    var t = String(u.username || u.name || u.uid).replace(/^@/, ''), ch = (t.match(/[A-Za-zА-Яа-яЁё0-9]/) || ['?'])[0].toUpperCase();
    var c = AVC[Math.abs(+u.uid || 0) % AVC.length];
    var a = AVA[u.uid]; if (a === undefined && +u.uid > 0) avaQueue(u.uid);
    return '<span class="pu-ava' + (big ? ' is-big' : '') + '" data-ava="' + u.uid + '" style="--c:' + c + '">' + esc(ch) + (a ? '<img src="' + a + '" alt="">' : '') + (u.online ? '<i class="pu-on"></i>' : '') + '</span>';
  }
  // 01.10 17:40 (владелец): фото профиля из Telegram вместо буквы - грузим по 4 за раз, кладём в уже нарисованные кружки без перерисовки
  var AVA = {}, avaQ = [], avaN = 0;
  function avaQueue(uid) { AVA[uid] = null; avaQ.push(uid); avaPump(); }
  function avaPump() {
    while (avaN < 2 && avaQ.length) {
      var id = avaQ.shift(); avaN++;
      (function (id) {
        fetch('/api/admin/users/' + id + '/avatar', { headers: H }).then(function (r) { return r.status === 200 ? r.blob() : null; })
          .then(function (b) {
            AVA[id] = b && b.size ? URL.createObjectURL(b) : false;
            if (AVA[id]) document.querySelectorAll('.pu-ava[data-ava="' + id + '"]').forEach(function (el) { if (!el.querySelector('img')) { var im = new Image(); im.alt = ''; im.src = AVA[id]; el.insertBefore(im, el.firstChild.nextSibling); } });
          }, function () { AVA[id] = false; })
          .then(function () { avaN--; avaPump(); });
      })(id);
    }
  }
  function uPlat(u) {
    var a = (u.apps || []).join(' ').toLowerCase();
    return /android/.test(a) ? 'Android' : /macos|mac/.test(a) ? 'Mac' : /windows/.test(a) ? 'Windows' : /incy|ios|iphone/.test(a) ? 'iPhone' : /happ/.test(a) ? 'Happ' : (u.apps || [])[0] || '';
  }
  function uStatus(u) {
    var n = nowS();
    if (u.guest) return ['is-gray', 'гость'];
    if (!(u.until > n)) return ['is-gray', 'нет доступа'];
    var l = u.until - n, d = Math.floor(l / 86400);
    if (l <= 3 * 86400) return ['is-warn', l < 86400 ? Math.ceil(l / 3600) + ' ч' : d + ' дн'];
    return [u.trial ? 'is-warn' : 'is-ok', (u.trial ? 'пробный · ' : '') + 'до ' + day(u.until)];
  }
  function puRow(u, i) {
    var st = uStatus(u), ad = adsOf(u), bits = [];
    var pl = uPlat(u); if (pl) bits.push('📱 ' + esc(pl));
    if (u.blocked) bits.push('🚫 бот удалён');
    if (u.isp) bits.push(esc(String(u.isp).replace(/\s*\(.*\)|-AS$|\bAS\b|^ASN-|^AS-|-USPD$| PJSC| Russia Network/g, '').trim().slice(0, 18)));
    // 01.10 17:45 (владелец): звёзды, ролики, друзья - отдельной строкой под устройством и оператором
    var nums = [];
    if (paidAny(u)) nums.push('⭐ ' + (u.stars || 0) + (u.crypto_rub ? ' · ' + u.crypto_rub + ' ₽' : ''));
    if (ad.views) nums.push('📺 ' + ad.views);
    if (u.ref_invited) nums.push('👥 ' + u.ref_invited);
    var key = uKey(u);
    return '<button type="button" class="pu-row" data-ucard="' + u.uid + '" style="--i:' + Math.min(i, 20) + '">' + uAva(u) +
      '<span class="pu-main"><b>' + esc(uName(u)) + '</b><small>' + (bits.length ? bits.join(' · ') : (u.guest ? esc(u.name) : 'id ' + u.uid)) + '</small>' + (nums.length ? '<small class="pu-nums">' + nums.join('<i>·</i>') + '</small>' : '') + '</span>' +
      (key && uSort !== 'online' ? key : '<span class="pu-side"><small>' + (u.online ? '<b class="is-ok">в сети</b>' : u.last_seen ? ago(u.last_seen) : '') + '</small>' + (!u.guest && !(u.until > nowS()) ? (u.blocked ? '<em class="pu-st is-gray">' + ({ deactivated: 'аккаунт удалён', no_chat: 'не запускал бота' }[u.unreach] || 'удалил бота') + '</em>'
        // 19:22 (владелец): кнопки «Пригласить» в строке нет - только статус приглашения: «отправлено», затем «доставлено»
        : u.invited_ts ? '<span class="pu-inv is-done" data-tip="' + esc(sentTip(u.invited_ts)) + '">✓ Доставлено</span>'
        // 19:35: попытка была, но не дошло и бот доступен (сбой сети/Telegram) - можно повторить
        : u.invite_try_ts ? '<span class="pu-inv" role="button" data-umsg="inv:' + u.uid + '" title="' + esc(when(u.invite_try_ts)) + '">↻ Не дошло - ещё раз</span>'
        : '<span class="pu-inv" role="button" data-umsg="inv:' + u.uid + '">✉️ Пригласить</span>')   // 19:23 (владелец): «Пригласить» в строке - оставить   // 18:59 (владелец): вместо «нет доступа» - кнопка
        : '<em class="pu-st ' + st[0] + '">' + st[1] + '</em>') + '</span>') + '</button>';
  }
  function usersView() {
    if (uCard) return uCardView();
    var base = (uList || (data.clients || []).map(function (c) { return { uid: c.uid, until: c.until, trial: c.trial, online: c.online }; })).filter(function (u) { return !u.guest; });
    if (uList && !uq.trim()) uAll = uList;
    var all = uAll || base, n = nowS();
    var tot = all.filter(function (u) { return !u.guest; }), onN = all.filter(UFN.on).length, act = tot.filter(UFN.act).length, paid = tot.filter(paidAny).length;
    var new24 = tot.filter(UFN['new']).length, connd = tot.filter(function (u) { return (u.devices || 0) > 0 || u.online || u.online_last_ts; }).length;
    var kpi = '<div class="pu-kpi">' + [['all', 'Всего', tot.length, new24 ? '+' + new24 + ' за сутки' : 'за всё время'], ['on', 'В сети', onN, 'сейчас'],
      ['act', 'Доступ', act, Math.round(act * 100 / Math.max(1, tot.length)) + '% от всех'], ['paid', 'Платили', paid, Math.round(paid * 100 / Math.max(1, tot.length)) + '% от всех']].map(function (x) {
      return '<button type="button" class="pu-k' + (uSeg === x[0] ? ' is-on' : '') + '" data-useg="' + x[0] + '"><b>' + nn(x[2]) + '</b><span>' + x[1] + '</span><small>' + x[3] + '</small></button>'; }).join('') + '</div>';
    // воронка: пришли -> подключались -> есть доступ -> платили
    var F = [['Пришли', tot.length], ['Подключались', connd], ['Есть доступ', act], ['Платили', paid]], f0 = Math.max(1, tot.length);
    var fun = '<div class="pu-fun">' + F.map(function (x, i) {
      return '<div class="pu-fs"><i style="width:' + Math.max(4, x[1] * 100 / f0).toFixed(1) + '%"></i><span>' + x[0] + '</span><b>' + nn(x[1]) + '</b>' + (i ? '<small>' + Math.round(x[1] * 100 / Math.max(1, F[i - 1][1])) + '%</small>' : '<small></small>') + '</div>'; }).join('') + '</div>';
    var q = uq.trim().toLowerCase().replace(/^@/, '');
    var list = uList ? base.slice() : base.filter(function (u) { return !q || String(u.uid).indexOf(q) >= 0; });
    var searched = list.slice(), live = searched.filter(function (u) { return !UFN.archive(u); });   // 19:00 (владелец): удалившие бота - только в «Архиве»
    var SM0 = { new: ['newest', 'oldest'], on: ['on_recent', 'seen_old'], acc: ['end_soon', 'end_late'], name: ['az', 'za'], pay: ['money', 'money_asc'], ads: ['ads', 'ads_asc'], ref: ['ref', 'ref_asc'] };
    uSort = (SM0[uSortK] || SM0.on)[uSortRev ? 1 : 0];   // 18:56: порядок - до сортировки списка (раньше применялся со второго раза)
    if (uSeg !== 'archive') list = list.filter(function (u) { return !UFN.archive(u); });
    if (uSeg !== 'all' && UFN[uSeg]) list = list.filter(UFN[uSeg]);
    if (uPlatF) list = list.filter(function (u) { return userPlatforms(u).has(uPlatF); });
    list.sort(USN[uSort] || USN.online);
    // 19:26: уже приглашённые - внизу списка (порядок внутри групп сохраняется)
    var fresh = list.filter(function (u) { return !u.invite_try_ts; }), done0 = list.filter(function (u) { return !!u.invite_try_ts; }); list = fresh.concat(done0);
    var segs = '<div class="pu-segs">' + SEG.map(function (x, si) {
      var c = x[0] === 'all' ? live.length : x[0] === 'archive' ? searched.filter(UFN.archive).length : live.filter(UFN[x[0]]).length; if (!c && x[0] !== 'all' && uSeg !== x[0]) return '';
      // 19:29 (владелец): у «Нет доступа» в скобках - сколько ещё можно пригласить (не приглашены и бот доступен)
      var inv = x[0] === 'none' ? live.filter(function (u) { return UFN.none(u) && !u.blocked && !u.invite_try_ts && +u.uid > 0; }).length : -1;
      return '<button type="button" class="pu-seg' + (uSeg === x[0] ? ' is-on' : '') + '" data-useg="' + x[0] + '">' + x[1] + ' <b>' + c + '</b>' + (inv >= 0 ? ' <i class="pu-can">(' + inv + ')</i>' : '') + '</button>' ; }).join('') + '</div>';   // 18:58 (владелец): «Платформа» - в меню фильтра (кнопка справа от поиска)
    // 01.10 17:37 (владелец): сортировка - своя кнопка с меню в стиле приложения, только «в сети» и по буквам А-Я / Я-А
    // 01.10 18:41 (владелец): просто «Онлайн / Доступ / По имени»; повторное нажатие на выбранный - обратный порядок (стрелка)
    var SO = [['new', 'Дата', 'новые', 'старые'], ['on', 'Онлайн', 'сначала недавние', 'сначала давние'], ['acc', 'Доступ', 'сначала кончается', 'сначала дольше'], ['name', 'По имени', 'А → Я', 'Я → А'], ['pay', 'Платили', 'больше всего', 'меньше всего'],
              ['ads', 'Смотрели видео', 'больше роликов', 'меньше роликов'], ['ref', 'Звали друзей', 'больше друзей', 'меньше друзей']];   // 18:50: «Платили» - сортировка по сумме, не фильтр
    var SMAP = { new: ['newest', 'oldest'], on: ['on_recent', 'seen_old'], acc: ['end_soon', 'end_late'], name: ['az', 'za'], pay: ['money', 'money_asc'], ads: ['ads', 'ads_asc'], ref: ['ref', 'ref_asc'] };
    if (!SMAP[uSortK]) uSortK = 'on';
    uSort = SMAP[uSortK][uSortRev ? 1 : 0];
    var platformOptions = [['', 'Все платформы']].concat(USER_PLATFORMS.map(function (entry) {
      return [entry[0], entry[0]];
    }), [['Не определена', 'Не определена']]);
    var sortSel = '<div class="pu-sortw"><button type="button" class="pu-sort' + (uSortOpen ? ' is-on' : '') +
      (uPlatF ? ' has-f' : '') + '" data-usortbtn="1" aria-label="Сортировка и платформа" aria-expanded="' + uSortOpen + '"><svg viewBox="0 0 24 24"><path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5"/></svg></button></div>';
    var filters = uSortOpen ? '<div class="pu-menu is-compact pu-filter-panel"><label>Сортировка<select data-usort-select>' +
      SO.map(function (option) {
        return '<option value="' + option[0] + '"' + (option[0] === uSortPK ? ' selected' : '') + '>' + option[1] + '</option>';
      }).join('') + '</select></label><label>Платформа<select data-uplat-select>' +
      platformOptions.map(function (option) {
        return '<option value="' + esc(option[0]) + '"' + (option[0] === uPlatP ? ' selected' : '') + '>' + esc(option[1]) + '</option>';
      }).join('') + '</select></label><button type="button" data-usort-direction>' +
      esc(SO.find(function (option) { return option[0] === uSortPK; })[uSortPRev ? 3 : 2]) + (uSortPRev ? ' ↑' : ' ↓') +
      '</button><button type="button" class="pu-apply" data-usortapply="1">Применить</button></div>' : '';
    var st = 0, rub = 0; list.forEach(function (u) { st += u.stars || 0; rub += u.crypto_rub || 0; });
    // 01.10 17:39 (владелец): воронку убрали; плитки - в самом верху, сразу под кнопками вкладок, под ними поиск
    // 01.10 18:44 (владелец): плитки дублировали ряд фильтров - убраны
    return '<div class="pu-bar"><div class="pu-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="us-q" type="search" placeholder="ID, ник или полное имя" aria-label="Поиск по ID, нику или полному имени" value="' + esc(uq) + '" autocomplete="off"></div>' + sortSel + '</div>' + filters +
      segs +
      // 17:37 (владелец): строка «N пользователей · ⭐» - дубль плиток, убрана
      // 19:23 (владелец): кнопки «Пригласить всех без доступа» нет - только по одному, из строки

      (list.length ? '<div class="pu-list">' + list.slice(0, 300).map(puRow).join('') + '</div>' + (list.length > 300 ? '<small class="dg-note">показаны первые 300 - уточните поиск</small>' : '')
        : '<div class="pu-empty">Никого не нашли</div>');
  }
  // ---- карточка пользователя ----
  // 01.10 20:17 (владелец): при наведении на «✓ Доставлено» - когда отправили: сегодня/вчера со временем, дальше - сколько дней назад
  function sentTip(ts) {
    var n = Math.floor(Date.now() / 1000), dk = function (t) { return Math.floor((t + 3 * 3600) / 86400); };
    var hm = new Date((ts + 3 * 3600) * 1000).toISOString().slice(11, 16);
    if (dk(ts) === dk(n)) return 'Отправлено сегодня в ' + hm;
    if (n - ts < 86400) return 'Отправлено вчера в ' + hm;
    var d = Math.max(1, Math.floor((n - ts) / 86400));
    return d < 45 ? 'Отправлено ' + d + ' ' + plu(d, 'день', 'дня', 'дней') + ' назад' : 'Отправлено ' + ago(ts);
  }
  function uFind(id) { return (uList || []).concat(uAll || []).filter(function (x) { return String(x.uid) === String(id); })[0] || null; }
  var siteState = {};
  function sitePanel(uid) {
    var d = siteState[uid];
    var h = '<b>Диагностика протоколов</b><p>Выбор остаётся за пользователем. Назначение действует только на проверенном устройстве со следующего подключения. Пользователь сможет сменить протокол сам.</p>' +
      '<button class="us-b" data-sites="start">Проверить все устройства</button> ' +
      '<button class="us-b" data-sites="read">Обновить результаты</button>' +
      '<small class="dg-note">Запрос действует 24 ч. На каждом устройстве нужно открыть обновлённое приложение и подтвердить проверку. Karing не передаёт эти данные. Проверяем начало HTTPS-ответа сайта, без сообщений и видео.</small>';
    if (!d) return h;
    if (!d.devices) return h + '<small>' + esc(d.message || 'Обновите сервер диагностики') + '</small>';
    if (d.job) h += '<p>Запрос от ' + when(d.job) + (d.expired ? ' · срок истёк' : '') + '</p>';
    if (!d.devices.length) return h + '<p>Нет данных с устройств за 8 дней.</p>';
    return h + d.devices.map(function (device) {
      return deviceSitePanel(device, d.job, d.expired);
    }).join('');
  }
  function deviceSitePanel(d, job, expired) {
    var current = d.results.filter(function (r) { return r.current; });
    var h = '<section><p><b>' + esc(d.model || d.platform || 'Устройство') + ' · ' + esc(d.key.slice(-6)) + '</b><br>';
    if (current.length) {
      var good = current.filter(function (r) { return r.complete; });
      var delays = good.map(function (r) { return r.rtt; }).filter(function (v) { return v > 0; });
      h += esc(current[0].platform) + ' · ' + esc(current[0].net || 'сеть неизвестна') + ' · ' + when(current[0].ts) +
        '<br>Полная передача данных — ' + good.length + ' из ' + current.length + ' маршрутов' +
        (delays.length ? '<br>Задержка по рабочим маршрутам · ' + Math.round(Math.min.apply(null, delays)) +
          (delays.length > 1 ? '–' + Math.round(Math.max.apply(null, delays)) : '') + ' мс' : '') +
        (d.network_changed ? '<br>Сеть изменилась' : d.stale ? '<br>Замер устарел' : '');
    } else if (job) {
      h += d.claimed === -1 ? 'Пользователь отказался' : expired ? 'Срок истёк' :
        d.stale ? 'Результаты не поступили' : d.claimed ? 'Идёт проверка' :
        d.claimed === 0 ? 'Проверка разрешена' : 'Ждём устройство и согласие';
    }
    h += '</p>';
    if (d.supported && d.supported.length) h += '<details><summary>Доступны в приложении · ' + d.supported.length +
      '</summary>' + esc(d.supported.join(', ')) + '</details>';
    if (d.unsupported && d.unsupported.length) h += '<p>Не поддерживаются приложением: ' + esc(d.unsupported.join(', ')) + '</p>';
    if (current.length) h += '<small>Сеть на момент проверки. Сбой сайта или туннеля сам по себе не доказывает блокировку провайдером.</small>';
    function mark(v) { return v === true ? 'да' : v === false ? 'ошибка' : 'нет замера'; }
    if (current.length && d.missing && d.missing.length) h += '<details><summary>Без результата · ' + d.missing.length +
      '</summary>' + esc(d.missing.join(', ')) + '</details>';
    if (d.ranked && d.ranked.length) {
      h += '<p><b>Рекомендация · ' + esc(d.ranked[0].name) + ' · ' + d.ranked[0].ms + ' мс</b><br>Контрольная загрузка прошла. Ответов от сайтов — ' + (d.ranked[0].passed_sites || 3) + '.</p>';
      h += d.ranked.map(function (item, index) {
        return '<button type="button" class="us-b" data-sites="assign" data-device="' + esc(d.key) + '" data-rank="' + index +
          '">Назначить ' + esc(item.name) + ' · ' + item.ms + ' мс</button> ';
      }).join('');
    } else if (current.length) h += '<p>Нет свежего полного замера для назначения. Запросите проверку повторно.</p>';
    function ms(v) { return v ? ' · ' + Math.round(v) + ' мс' : ''; }
    var services = { tg: 'Telegram', yt: 'YouTube', wa: 'WhatsApp', ig: 'Instagram', gpt: 'ChatGPT', dc: 'Discord', fb: 'Facebook', x: 'X', tt: 'TikTok', nf: 'Netflix' };
    function site(r, k) { return mark(r.sites[k]) + ms((r.site_ms || {})[k]); }
    function rows(list) {
      return list.slice().sort(function (a,b) {
        return Number(b.complete) - Number(a.complete) || Object.values(b.sites || {}).filter(Boolean).length -
          Object.values(a.sites || {}).filter(Boolean).length || (a.rtt || Infinity) - (b.rtt || Infinity) ||
          (b.stability || 0.5) - (a.stability || 0.5);
      }).map(function (r) {
        return '<p><b>' + esc((r.name ? r.name + ' · ' : '') + r.variant.split('|').filter(Boolean).join(' · ')) +
          '</b><br><small>' + esc(r.platform) + ' · ' + esc(r.net || 'сеть неизвестна') +
          ' · ' + when(r.ts) + '</small><br>Передача в этой сети — ' +
          (r.complete ? 'подтверждена' : 'не подтверждена') + '<br>Контроль VPN — ' + mark(r.ok) + ms(r.rtt || r.hs) +
          (r.speed ? ' · ' + Math.round(r.speed) + ' кбит/с' : '') + (r.reason && r.reason !== 'NONE' ? ' · ' + esc(r.reason) : '') +
          '<br>' + Object.keys(services).map(function (k) { return services[k] + ' — ' + site(r, k); }).join(' · ') + '</p>';
      }).join('');
    }
    var old = d.results.filter(function (r) { return !r.current; });
    return h + (current.length ? '<details data-measures="' + esc(d.key) + '"><summary>Задержки и качество связи</summary>' + rows(current) + '</details>' : '') + (old.length ? '<details><summary>Другие замеры за 8 дней</summary>' + rows(old) + '</details>' : '') +
      (!d.results.length ? '<small>Замеров с устройства нет</small>' : '') + '</section>';
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-sites]');
    if (!btn || !sh || !sh.contains(btn) || !uCard) return;
    var id = String(uCard);
    if (btn.getAttribute('data-sites') === 'assign') {
      var report = siteState[id], device = report && report.devices && report.devices.find(function (item) {
        return item.key === btn.getAttribute('data-device');
      });
      var best = device && device.ranked[btn.getAttribute('data-rank')];
      if (!best) return;
      window.insConfirm('Назначить «' + best.name + '» для аккаунта ' + id +
        ' на устройстве ' + (device.model || device.platform || '') + ' · ' + device.key.slice(-6) + ' при следующем подключении? Сеть замера — ' + best.net, 'Назначить', 'Отмена')
        .then(function (ok) {
          if (!ok || String(uCard) !== id || uCT !== 'conn') return;
          return post('/api/admin/users/' + id + '/transport', {choice:best.choice, site_job:report.job, device:device.key})
            .then(function () { window.insAlert('Протокол сохранён для следующего подключения. Пользователь может изменить его в приложении.'); },
              function () { window.insAlert('Не удалось назначить. Обновите результаты и проверьте доступ.'); });
        });
      return;
    }
    loadSiteReport(id, btn.getAttribute('data-sites') === 'start');
  });
  function loadSiteReport(id, start) {
    var url = '/api/admin/users/' + id + '/site-check';
    var pending = siteState[id] = {message: 'Загрузка…'};
    var req = start ? post(url) :
      fetch(url, {headers: H, cache: 'no-store'}).then(function (r) { if (!r.ok) throw r.status; return r.json(); });
    render();
    req.catch(function () { return {message: 'Не удалось получить данные. Повторите запрос.'}; }).then(function (d) {
      if (siteState[id] !== pending) return;
      siteState[id] = d;
      if (d.job && !d.expired && Date.now()/1000 - d.job < 300) {
        setTimeout(function () {
          if (siteState[id] !== d || String(uCard) !== id || tab !== 'cli' || uCT !== 'conn' || document.hidden) return;
          var read = sh.querySelector('[data-sites="read"]');
          if (read && !sh.querySelector('details[open]')) read.click();
        }, 12000);
      }
      if (tab === 'cli' && String(uCard) === id && uCT === 'conn') render();
    });
  }
  function uLoadConn(id, hours) {
    var k = id + ':' + hours; if (uConn[k]) return;
    uConn[k] = 'busy';
    fetch('/api/admin/users/' + id + '/conn?hours=' + hours, { headers: H, cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) { uConn[k] = d; }, function (e) { uConn[k] = { error: e === 404 ? 'Сервер пока не отдаёт связь пользователя' : 'Не удалось загрузить' }; })
      .then(function () { if (tab === 'cli' && String(uCard) === String(id)) render(); });
  }
  // 01.10 21:43 (владелец): полоса связи - от 1 часа: 1 ч, 3 ч, 6 ч, 12 ч, сутки, потом по дням до 30. Последние 48 ч сервер
  // отдаёт срезами по 10 мин - на коротком периоде видно каждые 10 минут, дальше - по часам
  var UC_STEPS = [1, 3, 6, 12, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312, 336, 360, 384, 408, 432, 456, 480, 504, 528, 552, 576, 600, 624, 648, 672, 696, 720];
  function ucIdx(h) { var i = UC_STEPS.indexOf(h); return i < 0 ? 4 : i; }
  var uConnH = 24;
  RNG_SET.uconn = function (d) { uConnH = UC_STEPS[d] || 24; };
  RNG_LIVE.uconn = function (d) {   // меняем только блок под полосой - полоса не перерисовывается и не теряет палец
    uConnH = UC_STEPS[d] || 24; var el = sh && sh.querySelector('#uconn-b'), cd = uConn[uCard + ':720'];
    if (el && cd && cd !== 'busy' && !cd.error) el.innerHTML = uConnBody(cd, uConnH);
  };
  // 01.10 19:52 (владелец): успех - в процентах; в скобках - сколько было за вчера (сутки МСК) и стрелка: выросло ↑, упало ↓, ровно =
  function sumPaths(ser, a, b) {
    var t = { _: { ok: 0, stuck: 0 } };
    ser.forEach(function (p) { if (p.ts < a || p.ts >= b) return; var k = p.path; (t[k] = t[k] || { ok: 0, stuck: 0 }); t[k].ok += p.ok || 0; t[k].stuck += p.stuck || 0; t._.ok += p.ok || 0; t._.stuck += p.stuck || 0; });
    return t;
  }
  function uSucc(x) { var n = x ? (x.ok || 0) + (x.stuck || 0) : 0; return n ? Math.round((x.ok || 0) * 100 / n) : null; }
  function uYday(now, was) {
    if (was == null) return '';
    var a = now == null ? '' : now > was ? ' <i class="is-up">↑</i>' : now < was ? ' <i class="is-dn">↓</i>' : ' <i>=</i>';
    return ' <span class="pu-yd">(' + was + '%' + a + ')</span>';
  }
  function pathTilesU(tot, yt) {   // плитка пути в карточке: успех, (вчера + стрелка), «прошло X из Y»; цвет по успеху как в «Пульсе»
    return '<div class="dg-paths">' + Object.keys(tot).filter(function (k) { return k !== '_'; }).map(function (k) {
      var x = tot[k], n = (x.ok || 0) + (x.stuck || 0), r = uSucc(x);
      return '<span class="dg-p ' + (r == null ? '' : r >= 90 ? 'is-ok' : r >= 70 ? 'is-warn' : 'is-down') + '"><em>' + (PATHS[k] || esc(k)) + '</em><b>' + (r == null ? '—' : r + '%') + '</b>' + (uYday(r, uSucc(yt[k])) ? '<small class="pu-ydl">' + uYday(r, uSucc(yt[k])) + '</small>' : '') +
        '<small>прошло ' + nn(x.ok || 0) + ' из ' + nn(n) + '</small></span>';
    }).join('') + '</div>';
  }
  CAL_APPLY.uconn = function () {};
  function configLinksView(links) {
    var rows = (links || []).filter(function (x) { return x && typeof x.url === 'string' && /^https:\/\//i.test(x.url); });
    var h = '<div class="dg-sec">КОНФИГУРАЦИИ ДЛЯ КЛИЕНТОВ</div>';
    if (!rows.length) return h + '<small class="dg-note">Ссылка подписки пока не выдана.</small>';
    return h + '<div class="pu-devs">' + rows.map(function (x) {
      return '<div class="pu-dev"><b>' + esc(x.client) + '</b><small style="overflow-wrap:anywhere">' +
        '<a style="color:var(--gold,#e6c778)" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">' + esc(x.url) + '</a></small>' +
        '<button type="button" class="us-b" data-config-copy="' + esc(x.url) + '">Скопировать ссылку</button>' +
        (/^(INCY|Karing)$/.test(x.client) ? '<button type="button" class="us-b" data-incy-qr="' + esc(x.url) + '">QR для ' + esc(x.client) + '</button>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function copyConfigLink(button) {
    if (button.disabled) return;
    button.disabled = true;
    return copyText(button.getAttribute('data-config-copy')).then(function () {
      button.textContent = '✓ Ссылка скопирована';
    }, function () {
      button.textContent = 'Не удалось — попробуйте ещё раз';
    }).then(function () { button.disabled = false; });
  }
  document.addEventListener('click', function (e) {
    var qr = e.target.closest && e.target.closest('[data-incy-qr]');
    if (qr && sh && sh.contains(qr) && window.insIncyQR) {
      e.preventDefault(); window.insIncyQR(qr.getAttribute('data-incy-qr')); return;
    }
    var b = e.target.closest && e.target.closest('[data-config-copy]');
    if (!b || !sh || !sh.contains(b)) return;
    e.preventDefault(); copyConfigLink(b);
  });
  function uConnBody(cd, hours) {
    var nw = RANGE.uconn ? rEnd('uconn') : Math.floor(Date.now() / 1000), t0 = RANGE.uconn ? rStart('uconn') : nw - hours * 3600, ser = cd.series || [];
    if (RANGE.uconn) hours = Math.max(24, Math.round((nw - t0) / 3600));
    var d0 = Math.floor((Date.now() / 1000 + 3 * 3600) / 86400) * 86400 - 3 * 3600;   // полночь МСК сегодня (вчера - всегда вчера)
    var tot = sumPaths(ser, t0, nw + 3600), yt = sumPaths(ser, d0 - 86400, d0), okS = tot._.ok, stS = tot._.stuck;
    ser = ser.filter(function (p) { return p.ts >= t0 && p.ts < nw + 3600; });
    var h = '<div class="pu-kpi3"><div><b>' + (okS + stS ? uSucc(tot._) + '%' : '—') + '</b>' + (okS + stS && uSucc(yt._) != null ? '<small class="pu-ydl">' + uYday(uSucc(tot._), uSucc(yt._)) + '</small>' : '') + '<small>успех соединений</small></div><div><b>' + nn(okS + stS) + '</b><small>соединений</small></div><div><b>' + nn(stS) + '</b><small>без ответа</small></div></div>';
    h += '<small class="dg-note">Оценка по серверным соединениям и рукопожатиям. «Без ответа» — соединение без полученных данных, а не подтверждённое зависание видео. Привязка по IP приблизительная: несколько устройств могут иметь общий адрес.</small>';
    h += connChart(ser, hours, RANGE.uconn ? nw : 0);
    if (Object.keys(tot).length > 1) h += '<div class="dg-sec">ЧЕМ ПОДКЛЮЧАЕТСЯ</div>' + pathTilesU(tot, yt);
    h += configLinksView(cd.config_links);
    return h;   // 01.10 19:48 (владелец): блок «Проблемы» убран из карточки - технические события смотрим в логах
  }
  function kv(k, v) { return v === '' || v == null ? '' : '<div class="pu-kv"><span>' + k + '</span><b>' + v + '</b></div>'; }
  // 01.10 21:32 (владелец): из обращения - сразу в профиль пользователя в админке (вкладка «Пользователи»)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-goucard]'); if (!a || !sh || !sh.contains(a)) return;
    e.preventDefault(); e.stopPropagation();
    uCard = a.getAttribute('data-goucard'); uCT = 'over';
    goTab('cli', function () { searchUsers(); });
  });
  var UDN = {}, UDREQ = {};
  function udnLoad(uid) {
    if (UDN[uid] === undefined) UDN[uid] = null;
    var request = UDREQ[uid] = (UDREQ[uid] || 0) + 1;
    fetch('/api/admin/users/' + uid + '/dump?count_only=1&today=true', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (d) { if (UDREQ[uid] === request && d && d.n_records != null) { UDN[uid] = d.n_records; if (tab === 'cli' && String(uCard) === String(uid)) render(); } });
  }
  function uCardView() {
    var u = uFind(uCard);
    if (!u && !(uList || uAll)) return '<div class="ax-skel"><i></i><i></i><i></i></div>';   // список ещё грузится - карточку покажем, как придёт
    if (!u) { uCard = ''; return usersView(); }
    // 01.10 19:44 (владелец: «при прокрутке полосы - сразу»): связь грузим один раз за 30 дней, полоса только режет период на месте
    var st = uStatus(u), n = nowS(), ad = adsOf(u), cd = uConn[uCard + ':720'];
    if (!u.guest && !cd) uLoadConn(uCard, 720);
    var left = u.until > n ? u.until - n : 0, span = Math.max(left, (u.paid_until > n ? u.paid_until : u.until) - (u.first_seen || u.until - 30 * 86400)), pct = left && span > 0 ? Math.min(1, left / span) : 0;
    var h = '<button type="button" class="pu-back" data-ucard="">‹ Все пользователи</button>' +
      '<div class="pu-head">' + uAva(u, true) + '<div class="pu-hm">' +
      // 01.10 19:39 (владелец): ник/имя - сама ссылка на профиль в Telegram, отдельной «открыть в Telegram» нет
      // 02.10 00:48 (владелец): «в сети» - справа в строке с именем, отдельной строки нет; окно доступа выше
      '<div class="pu-hrow">' + (u.username || (!u.guest && +u.uid > 0) ? '<a class="us-link pu-hname" ' + (u.username ? 'data-uprof="' + esc(u.username) + '"' : 'data-uid-prof="' + u.uid + '"') + '>' + esc(uName(u)) + '</a>' : '<b>' + esc(uName(u)) + '</b>') +
      '<span class="pu-hon' + (u.online ? ' is-on' : '') + '">' + (u.online ? 'в сети' + (typeof u.online === 'string' && u.online.length < 8 ? ' · ' + esc(u.online) : '') : u.last_seen ? 'был ' + ago(u.last_seen) : '') + '</span></div>' +
      '<small>' + (u.name && u.username ? esc(u.name) + ' · ' : '') + 'id <span class="pu-id" data-ucopy="' + u.uid + '">' + u.uid + '</span>' +
      '</small></div></div>' +
      '<div class="pu-acc ' + st[0] + '"><div><span>Доступ</span><b>' + (left ? (left < 86400 ? Math.ceil(left / 3600) + ' ч' : Math.floor(left / 86400) + ' ' + plu(Math.floor(left / 86400), 'день', 'дня', 'дней')) : 'нет') + '</b><small>' + (left ? st[1] : '') + '</small></div>' +
      (left ? '<i class="pu-accb"><i style="width:' + (pct * 100).toFixed(1) + '%"></i></i>' : '') + '</div>';
    var T = [['over', 'Обзор'], ['conn', 'Связь'], ['money', 'Деньги'], ['dev', 'Устройства']];
    if (u.guest) T = [['over', 'Обзор']];
    h += '<div class="pu-tabs">' + T.map(function (x) { return '<button type="button" class="' + (uCT === x[0] ? 'is-on' : '') + '" data-uct="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div class="pu-tb">';
    if (uCT === 'over' || u.guest) {
      h += '<div class="pu-kvs">' + kv('Пришёл', u.first_seen ? day(u.first_seen) + ' · ' + ago(u.first_seen) : '') + kv('Последний раз', u.online ? 'сейчас' : (u.last_seen ? when(u.last_seen) : '')) +
        kv('Оператор', u.isp ? esc(u.isp) + (u.net ? ' · ' + netTypeLabel(u.net) : '') : '') +
        kv('Приложения', (u.apps || []).length ? esc(u.apps.join(', ')) : '') + kv('Устройств', u.devices || '') +
        kv('Платная подписка', Math.min(u.paid_until || 0, u.until || 0) > n ? 'до ' + day(Math.min(u.paid_until, u.until)) : (paidAny(u) ? 'закончилась' : 'не покупал')) +
        kv('Пригласил друзей', u.ref_invited ? u.ref_invited + ' (+' + u.ref_invited * 3 + ' дн)' : '') + kv('Бот', u.blocked ? '<span class="is-down">заблокировал бота</span>' : '') + '</div>';
    } else if (uCT === 'conn') {
      h += sitePanel(u.uid);
      h += rngRow('uconn', ucIdx(uConnH), 0, UC_STEPS.length - 1);
      if (!cd || cd === 'busy') h += '<div class="ax-skel"><i></i><i></i></div>';
      else if (cd.error) h += '<small class="dg-note">' + esc(cd.error) + '</small>';
      else h += '<div id="uconn-b">' + uConnBody(cd, uConnH) + '</div>';
    } else if (uCT === 'money') {
      var pu = Math.min(u.paid_until || 0, u.until || 0);
      h += '<div class="pu-kpi3"><div><b>⭐ ' + nn(u.stars || 0) + '</b><small>звёзд</small></div><div><b>' + nn(u.crypto_rub || 0) + ' ₽</b><small>криптой</small></div><div><b>' + nn(u.pays || 0) + '</b><small>' + plu(u.pays || 0, 'покупка', 'покупки', 'покупок') + '</small></div></div>' +
        '<div class="pu-kvs">' + kv('Последняя оплата', u.last_pay ? day(u.last_pay) + ' · ' + ago(u.last_pay) : 'не было') + kv('Платная до', pu > n ? day(pu) : '') + kv('Вручную, $', u.manual_usd ? '$' + u.manual_usd : '') +
        kv('Подарено', u.gift_days ? '🎁 ' + u.gift_days + ' дн' : '') + '</div>' +
        '<div class="dg-sec">РЕКЛАМА</div><div class="pu-kpi3"><div><b>' + nn(ad.views) + '</b><small>роликов</small></div><div><b>' + nn(ad.views7) + '</b><small>за 7 дней</small></div><div><b>' + adTime(ad.minutes) + '</b><small>VPN за рекламу</small></div></div>' +
        '<div class="pu-kvs">' + kv('Последний ролик', ad.last ? ago(ad.last) : '') + kv('Сети', (ad.nets || []).length ? esc(ad.nets.join(', ')) : '') + '</div>' +
        '<div class="dg-sec">ДРУЗЬЯ</div><div class="pu-kvs">' + kv('Пригласил', (u.ref_invited || 0) + ' · каждому по 3 дня') + '</div>';
    } else if (uCT === 'dev') {
      if (!cd || cd === 'busy') h += '<div class="ax-skel"><i></i><i></i></div>';
      else {
        var dv = (cd && cd.devices) || [];
        h += dv.length ? '<div class="pu-devs">' + dv.map(function (x) {
          // 01.10 20:05 (владелец): точнее - модель понятным названием (код рядом), приложение с версией, система с версией
          var PN = { ios: 'iPhone', android: 'Android', macos: 'Mac', windows: 'Windows', linux: 'Linux', desktop: 'компьютер' };
          var osl = x.os || PN[x.platform] || x.platform || '';
          return '<div class="pu-dev"><b>' + esc(x.model || (PN[x.platform] ? PN[x.platform] : 'Устройство без данных')) + (x.model_code ? ' <i class="pu-mc">' + esc(x.model_code) + '</i>' : '') + '</b>' +
            '<small>' + esc([x.client === 'InsellersVPN' ? 'INSELLERS VPN' : x.client, x.version].filter(Boolean).join(' ')) + (osl ? ' · ' + esc(osl) : '') + '</small>' +
            '<small>' + esc([x.isp, x.path ? 'сейчас ' + (PATHS[x.path] || x.path) : ''].filter(Boolean).join(' · ')) + '</small><em>' + ago(x.last_seen) + '</em></div>'; }).join('') + '</div>'
          : '<div class="pu-empty">Устройств пока нет</div>';
        var is = (cd && cd.isps) || [];
        if (is.length) h += '<div class="dg-sec">СЕТИ</div><div class="pu-kvs">' + is.map(function (x) { return kv(esc(x.isp || 'сеть'), esc(netTypeLabel(x.net) + (x.last ? ' · ' + ago(x.last) : ''))); }).join('') + '</div>';
      }
    }
    if (!u.guest) {
      if (UDN[u.uid] === undefined) udnLoad(u.uid);
      h += kv('События сегодня (МСК)', UDN[u.uid] == null ? '—' : nn(UDN[u.uid]));
    }
    // 02.10 17:18 (владелец): в один ряд, только значки - подпись в title (всплывает на ПК)
    h += '</div><div class="pu-acts"><button type="button" data-ugift="' + u.uid + '" title="Доступ" aria-label="Доступ">🎁<span>Доступ</span></button>' +
      (u.guest ? '' : '<button type="button" data-umsg="' + u.uid + '" title="Написать" aria-label="Написать">✉️<span>Написать</span></button><button type="button" data-uproto="' + u.uid + '" title="Диагностика протоколов" aria-label="Диагностика протоколов">📶<span>Замеры</span></button>' +
      '<button type="button" class="is-del" data-udel="' + u.uid + '" title="Отключить" aria-label="Отключить">⛔<span>Отключить</span></button>') + '</div>';
    return h;
  }
  // ---- сообщение через бота: всем «Нет доступа» или одному из карточки ----
  // 01.10 19:02 (владелец): с первой строки - что VPN бесплатный, чтобы не пугать; под текстом 3 кнопки (ролик, друг, подписка) и «Скачать» под устройство
  var MSG_TPL = "Здравствуйте! 👋 Это INSELLERS VPN.\n\n▶️ Посмотрите короткий ролик и получите 30 минут VPN.\n👥 Пригласите друга, и вы оба получите по 3 дня VPN.\n⭐ Если хотите пользоваться VPN без рекламы, оформите подписку.\n\nВыберите подходящий вариант ниже или скачайте приложение.";
  // устройство для кнопки «Скачать»: наше приложение уже стоит - без кнопки; иначе по клиенту человека (Android / ПК / iPhone)
  function msgPlat(u) {
    var p = uPlats(u);
    if (p.indexOf('Android') >= 0 || p.indexOf('Mac') >= 0 || p.indexOf('Windows') >= 0 || p.indexOf('Linux') >= 0) return 'ours';
    var a = (u.apps || []).join(' ').toLowerCase();
    if (/incy|iphone|ios|streisand|shadowrocket/.test(a)) return 'iphone';
    if (/windows|win/.test(a)) return 'windows';
    if (/mac/.test(a)) return 'macos';
    if (/android/.test(a)) return 'android';
    return '';   // Happ, v2RayTun, Hiddify, «базовый режим» - устройство точно не знаем: без кнопки «Скачать», чтобы не дать файл не для того телефона
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-umsg]'); if (!b || !sh || !sh.contains(b)) return;
    e.stopPropagation();
    var k = b.getAttribute('data-umsg'), uids, who, inv = /^inv:/.test(k); if (inv) k = k.slice(4);
    if (k === 'none') {
      var all = (uAll || uList || []).filter(function (u) { return !u.guest && !u.blocked && +u.uid > 0 && UFN.none(u) && !u.invited_ts; });
      if (uPlatF) all = all.filter(function (u) { return userPlatforms(u).has(uPlatF); });
      uids = all.map(function (u) { return +u.uid; }); who = uids.length + ' ' + plu(uids.length, 'человеку', 'людям', 'людям') + ' без доступа';
    } else { var u = uFind(k) || {}; uids = [+k]; who = uName(u); }
    if (!uids.length) { window.insAlert('Некому отправлять'); return; }
    // 01.10 19:26 (владелец): «Пригласить» в строке - одним нажатием; кнопка «Отправляем…» → «✓ Доставлено» (или «Не дошло»),
    // через 1 с строка плавно уходит, человек опускается вниз списка.
    // 02.10 17:01 (владелец: «окно с тем, что отправлено человеку, как в подарках, и анимация перед этим»): поверх - письмо прыгает,
    // как подарок, потом «Вы пригласили @…», «Человеку пришло:» и пузырь с текстом и четырьмя кнопками, конфетти; крестик закрывает
    if (inv) {
      if (b.classList.contains('is-busy')) return;
      b.classList.add('is-busy'); b.textContent = 'Отправляем…';
      var row = b.closest('.pu-row'), x0 = uFind(k), fx = inviteFx(who);
      post('/api/admin/users/message', { uids: uids, text: MSG_TPL, button: true, kind: 'invite', plats: (function () { var o = {}; o[k] = x0 ? msgPlat(x0) : ''; return o; })() })
        .then(function (r) {
          var t = Math.floor(Date.now() / 1000), ok = (r.ok_uids || []).indexOf(+k) >= 0;
          if (x0) { x0.invite_try_ts = t; if (ok) x0.invited_ts = t; }
          b.classList.remove('is-busy'); b.classList.add(ok ? 'is-done' : 'is-sent', 'is-pop');
          // почему не дошло - по ответу Telegram; удалил бота / удалил аккаунт / не запускал бота - в «Архив»
          var why = (r.errs || {})[String(k)] || '', WHY = { blocked: 'Удалил бота → в архив', deactivated: 'Аккаунт удалён → в архив', no_chat: 'Не запускал бота → в архив' };
          if (WHY[why] && x0) { x0.blocked = true; x0.unreach = why; }
          var bad = ok ? '' : (WHY[why] || (r.skipped ? 'Уже приглашён' : 'Не дошло' + (why ? ': ' + why : '')));
          b.textContent = ok ? '✓ Доставлено' : bad;
          if (ok) fx.ok(MSG_TPL); else fx.fail(bad);
          setTimeout(function () {
            if (row && row.isConnected) { row.style.height = row.offsetHeight + 'px'; void row.offsetHeight; row.classList.add('is-sinking'); }
            setTimeout(render, 520);
          }, 1000);   // 19:30 (владелец): «Доставлено» держим 1 с
        }, function (e) { b.classList.remove('is-busy'); b.textContent = 'Ошибка - ещё раз'; fx.fail(String(e || 'нет связи с сервером')); });
      return;
    }
    window.insDialog({ title: 'СООБЩЕНИЕ ЧЕРЕЗ БОТА', text: 'Кому: ' + who + '. ' + ((k === 'none' || inv) ? 'Под текстом 4 кнопки: «Смотреть ролик», «Пригласить друга», «Подписка», «Скачать приложение». Приглашение одному человеку - только один раз.' : 'Ответ человека придёт Вам в Telegram от бота - отвечайте реплаем.'),
      input: { multiline: true, value: k === 'none' || inv ? MSG_TPL : '' , placeholder: 'Текст сообщения' }, ok: 'Отправить', cancel: 'Отмена' })
      .then(function (txt) {
        if (!txt || !String(txt).trim()) return;
        b.disabled = true;
        var PL = {}; uids.forEach(function (id) { var x = uFind(id); if (x) PL[id] = msgPlat(x); });
        if (k === 'none' || inv) { var t0 = Math.floor(Date.now() / 1000); uids.forEach(function (id) { var x = uFind(id); if (x && !x.invited_ts) x.invite_try_ts = t0; }); render(); }
        post('/api/admin/users/message', { uids: uids, text: String(txt).trim(), button: k === 'none' || inv, kind: (k === 'none' || inv) ? 'invite' : 'msg', plats: PL }).then(function (r) {
          b.disabled = false;
          var nowT = Math.floor(Date.now() / 1000);
          (r.ok_uids || []).forEach(function (id) { var x = uFind(id); if (x) { x.invited_ts = nowT; x.invite_try_ts = nowT; } });
          (r.bad_uids || []).forEach(function (id) { var x = uFind(id); if (x) x.invite_try_ts = nowT; });
          render();
          if (inv && r.sent) { b.textContent = '✓ Приглашение доставлено'; b.classList.add('is-done'); }
          else if (inv && r.blocked) { b.textContent = 'заблокировал бота'; b.classList.add('is-gray'); }
          if (false) window.insAlert('Отправлено: ' + (r.sent || 0) + (r.blocked ? '\nЗаблокировали бота: ' + r.blocked : '') + (r.failed ? '\nНе ушло: ' + r.failed : '') + (r.skipped ? '\nПропущено (уже приглашены, получали сегодня или тест): ' + r.skipped : ''));
        }).catch(function (x) { b.disabled = false; window.insAlert('Не получилось: ' + x); });
      });
  });
  document.addEventListener('change', function (e) {
    if (!uSortOpen || !sh || !sh.contains(e.target)) return;
    if (e.target.matches('[data-usort-select]')) {
      uSortPK = e.target.value; uSortPRev = false; render();
    } else if (e.target.matches('[data-uplat-select]')) {
      uPlatP = e.target.value;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (uSortOpen && e.key === 'Escape') {
      uSortOpen = false; render();
    }
  });
  document.addEventListener('click', function (e) {
    if (!sh || !e.target.closest) return;
    if (e.target.closest('[data-usortbtn]')) { uSortOpen = !uSortOpen; uSortPK = uSortK; uSortPRev = uSortRev; uPlatP = uPlatF; render(); return; }
    if (e.target.closest('[data-usortapply]')) { uSortK = uSortPK; uSortRev = uSortPRev; uPlatF = uPlatP; uSortOpen = false; render(); return; }
    if (e.target.closest('[data-usort-direction]') && sh.contains(e.target)) {
      uSortPRev = !uSortPRev; render(); return;
    }
    if (uSortOpen && !e.target.closest('.pu-menu')) { uSortOpen = false; render(); }
    var g = e.target.closest('[data-useg]'); if (g && sh.contains(g)) { var v = g.getAttribute('data-useg'); uSeg = uSeg === v && v !== 'all' ? 'all' : v; render(); return; }
    var c = !e.target.closest('[data-umsg]') && e.target.closest('[data-ucard]'); if (c && sh.contains(c)) { uCard = c.getAttribute('data-ucard'); uCT = 'over'; animNext(); render(); var cd = sh.querySelector('.sheet-card'); if (cd) cd.scrollTop = 0; return; }
    var t = e.target.closest('[data-uct]'); if (t && sh.contains(t)) { uCT = t.getAttribute('data-uct'); render(); return; }
    var y = e.target.closest('[data-ucopy]'); if (y && sh.contains(y)) { try { navigator.clipboard.writeText(y.getAttribute('data-ucopy')); y.classList.add('is-copied'); setTimeout(function () { y.classList.remove('is-copied'); }, 900); } catch (x) {} }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-uf]'); if (!b || !sh || !sh.contains(b)) return;
    var k = b.getAttribute('data-uf'); uF[k] = !uF[k];
    if (uF[k] && k === 'act') uF.none = false; if (uF[k] && k === 'none') { uF.act = false; uF.end3 = false; }
    if (uF[k] && k === 'paid') uF.free = false; if (uF[k] && k === 'free') uF.paid = false;
    render();
  });
  document.addEventListener('click', function (e) {
    if (!sh || !e.target.closest) return;
    var a = e.target.closest('[data-uallf]'); if (a && sh.contains(a)) { uAllF = !uAllF; render(); return; }
    if (e.target.closest('button,a,input,select')) return;
    var r = e.target.closest('[data-uopen]'); if (!r || !sh.contains(r)) return;
    var id = r.getAttribute('data-uopen'); uOpen = String(uOpen) === id ? '' : id; render();
  });
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'us-sort') return;
    uSort = e.target.value; render();
  });
  // подаренный срок держим у себя 15 мин, пока выгрузка бота не догонит (иначе старый список вернул бы «нет доступа»)
  var GIFTED = {};
  function gpatch(list) { var n = Date.now(); list.forEach(function (x) { var g = GIFTED[x.uid]; if (g && n - g.t < 900000 && (x.until || 0) < g.until) x.until = g.until; }); return list; }
  function searchUsers() {
    var query = uq.trim(), seq = ++uSearchSeq;
    return fetch('/api/admin/users?q=' + encodeURIComponent(query) + '&limit=5000', { headers: H, cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        if (seq !== uSearchSeq || query !== uq.trim()) return;
        uList = gpatch(d.users || []);
        if (!query) { uAll = uList; uAllT = Date.now(); }
        badges(); if (tab === 'cli') keepFocus(render);
      }).catch(function () {
        if (seq !== uSearchSeq || query !== uq.trim()) return;
        // Keep the last successful list when a refresh fails.
        if (tab === 'cli') keepFocus(render);
      });
  }
  function keepFocus(fn) {
    var el = document.getElementById('us-q'), pos = el ? el.selectionStart : null, had = el && document.activeElement === el;
    fn();
    var n = document.getElementById('us-q'); if (had && n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} }
  }
  document.addEventListener('input', function (e) {
    if (!e.target || e.target.id !== 'us-q') return;
    uq = e.target.value; clearTimeout(uTimer); uTimer = setTimeout(searchUsers, 300);
  });
  function post(u, body) {
    return fetch(u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw (d.detail || d.error || r.status); return d; }); });
  }
  // 01.10 20:06 (владелец): подарок - просто дата «до какого дня». Срок - до конца выбранного дня по Москве (23:59).
  // Человеку бот пишет «🎁 Вам подарен VPN до …» с кнопкой «🚀 Открыть VPN». Гостю без входа - дни до этой даты.
  function mskDay(ts) { return new Date((ts + 3 * 3600) * 1000).toISOString().slice(0, 10); }
  // 01.10 20:13 (владелец): одна строка текста; можно просто ввести число дней (прибавляются к текущему доступу) - дата рядом
  // пересчитывается сама, и наоборот. Без подсказок под полями.
  function giftUser(uid) {
    var guest = +uid < 0, u = uFind(uid) || {}, now = Math.floor(Date.now() / 1000);
    var base = u.until > now ? u.until : now, DAY = 86400, MAXS = 3660 * DAY;   // 01.10 21:03: до 10 лет
    var endOf = function (v) { return Date.parse(v + 'T23:59:00+03:00') / 1000; };
    var p = window.insDialog({ title: 'ПОДАРИТЬ ДОСТУП', ok: 'Подарить', cancel: 'Отмена',
      text: (guest ? 'Человек без входа' : (uName(u) || 'Пользователь')) + ' получит VPN до выбранного дня включительно.',
      inputs: [{ label: 'Дней', value: 30 }, { label: 'До', value: rus(mskDay(base + 30 * DAY)) }] });
    var iso = mskDay(base + 30 * DAY);
    function rus(d) { return d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4); }
    setTimeout(function () {
      var f = document.querySelectorAll('.dlg-ov .dlg-num'); if (f.length < 2) return;
      f[1].readOnly = true; f[1].classList.add('dlg-dt'); f[1].removeAttribute('inputmode');
      f[0].addEventListener('input', function () { var n = parseInt(f[0].value, 10); if (n > 0 && n <= 3660) { iso = mskDay(base + n * DAY); f[1].value = rus(iso); } });
      f[1].addEventListener('click', function (e) {
        e.stopPropagation();
        calPick(f[1], { value: iso, min: mskDay(now), max: mskDay(now + MAXS), base: u.until > now ? mskDay(u.until) : '',
          presets: [['+1 мес', 1], ['+3 мес', 3], ['+6 мес', 6], ['+1 год', 12], ['+2 года', 24]],
          onPick: function (d) { iso = d; f[1].value = rus(d); f[0].value = Math.max(0, Math.round((endOf(d) - base) / DAY)); f[1].classList.add('is-pop'); setTimeout(function () { f[1].classList.remove('is-pop'); }, 400); } });
      });
    }, 60);
    p.then(function (v) {
      calClose();
      if (!v || !v.map) return;
      var end = endOf(iso), t = Math.floor(Date.now() / 1000);
      if (!(end > t)) { window.insAlert('Выберите день не раньше сегодняшнего'); return; }
      if (end - t > MAXS) { window.insAlert('Не больше 10 лет вперёд'); return; }
      var req = guest ? post('/api/admin/users/' + uid + '/gift', { days: Math.min(3660, Math.max(1, Math.round((end - Math.max(t, u.until || 0)) / DAY))) })
        : post('/api/admin/users/' + uid + '/set', { seconds: end - t });
      // 01.10 21:01 (владелец): окно исчезает, появляется прыгающий подарок и «Вы подарили @… N дней»
      var nd = Math.max(1, Math.round((end - base) / DAY)), who = guest ? 'человеку без входа' : (uName(u) || 'пользователю');
      var fx = giftFx(who, nd);
      req.then(function (d) {
        // 01.10 21:10 (владелец: «подарил, а статус в списке не обновился»): список берётся из выгрузки бота, она обновляется раз в минуту -
        // срок ставим сразу у себя (строка и карточка), а свежий список подтягиваем ещё раз через 70 с
        var nu = d.until || end; GIFTED[uid] = { until: nu, t: Date.now() };
        (uList || []).concat(uAll || []).forEach(function (x) { if (String(x.uid) === String(uid)) { x.until = nu; x.invited_ts = x.invited_ts || 0; } });
        fx.ok(nu); render(); setTimeout(function () { searchUsers(); load(); }, 70000); document.dispatchEvent(new CustomEvent('ins:me-reload'));
      })
        .catch(function (e) { fx.fail(e); });
    });
  }
  // залп конфетти на холсте: из подарка вверх веером + два боковых залпа, гравитация, сопротивление воздуха, кувырки;
  // формы - ленточки, прямоугольники, кружки и звёздочки, золото и цвета панели. ~2,8 с, потом тает
  function confetti(host) {
    var cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, Hh = window.innerHeight;
    cv.className = 'gfx-cv'; cv.width = W * dpr; cv.height = Hh * dpr; host.appendChild(cv);
    var x = cv.getContext('2d'); x.scale(dpr, dpr);
    var C = ['#f6dd96', '#f0c052', '#ffe9a8', '#4fd08a', '#8fb6ff', '#ef9a8b', '#c89bff', '#ffffff'], P = [];
    var g = host.querySelector('.gfx-g'), r = g ? g.getBoundingClientRect() : { left: W / 2, top: Hh / 2, width: 0, height: 0 }, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    function burst(ox, oy, n, a0, a1, sp) {
      for (var i = 0; i < n; i++) {
        var a = (a0 + Math.random() * (a1 - a0)) * Math.PI / 180, v = sp * (0.55 + Math.random() * 0.6);
        P.push({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 7, h: 3 + Math.random() * 5, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4,
          tilt: Math.random() * 6.28, vt: 0.08 + Math.random() * 0.12, c: C[(Math.random() * C.length) | 0], k: Math.random() < 0.15 ? 'star' : Math.random() < 0.3 ? 'dot' : Math.random() < 0.55 ? 'rib' : 'rect' });
      }
    }
    burst(cx, cy, 90, -160, -20, 15);                       // из подарка веером вверх
    setTimeout(function () { burst(-10, Hh * 0.7, 45, -75, -35, 19); burst(W + 10, Hh * 0.7, 45, -145, -105, 19); }, 180);   // боковые залпы
    function star(px, py, rr) { x.beginPath(); for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? rr * 0.45 : rr; x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } x.closePath(); x.fill(); }
    var t0 = performance.now();
    (function frame(t) {
      var el = (t - t0) / 1000; x.clearRect(0, 0, W, Hh);
      P.forEach(function (p) {
        p.vy += 0.38; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx + Math.sin(p.tilt) * 0.6; p.y += p.vy; p.rot += p.vr; p.tilt += p.vt;
        x.save(); x.globalAlpha = Math.max(0, Math.min(1, 3.2 - el)); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = p.c;
        if (p.k === 'dot') { x.beginPath(); x.arc(0, 0, p.h * 0.6, 0, 6.28); x.fill(); }
        else if (p.k === 'star') star(0, 0, p.w * 0.7);
        else if (p.k === 'rib') { x.scale(1, Math.cos(p.tilt)); x.fillRect(-p.w, -1.5, p.w * 2, 3); }
        else { x.scale(Math.cos(p.tilt), 1); x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        x.restore();
      });
      if (el < 3.3 && cv.isConnected) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }
  // 01.10 21:39 (владелец: «окно не закрывать, сверху кнопка "Закрыть", и показывай, как это будет выглядеть»): сообщение,
  // которое ушло человеку, - пузырём, как в Telegram, с кнопкой под ним
  function tgBubble(text, btn) {
    var t = new Date(Date.now() + 3 * 3600000).toISOString().slice(11, 16);
    var bs = btn ? (btn.map ? btn : [btn]) : [];   // 02.10 17:01: у приглашения четыре кнопки в столбик, как в Telegram
    return '<div class="tgb"><div class="tgb-h">INSELLERS VPN</div><div class="tgb-m">' + esc(text) + '<i>' + t + '</i></div>' + bs.map(function (x) { return '<div class="tgb-b">' + esc(x) + '</div>'; }).join('') + '</div>';
  }
  function humanUntil(ts) {
    var M = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    var d = new Date((ts + 3 * 3600) * 1000), y = d.getUTCFullYear(), cy = new Date(Date.now() + 3 * 3600000).getUTCFullYear();
    var s0 = d.getUTCDate() + ' ' + M[d.getUTCMonth()] + (y !== cy ? ' ' + y : '');
    return d.getUTCHours() === 23 && d.getUTCMinutes() === 59 ? s0 : s0 + ', ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
  }
  function fxClose(o) { if (o.__gone) return; o.__gone = true; o.classList.remove('is-on'); o.classList.add('is-out'); setTimeout(function () { o.remove(); }, 400); }
  function fxX(o) {
    var x = document.createElement('button'); x.type = 'button'; x.className = 'fx-x'; x.textContent = '✕'; x.setAttribute('aria-label', 'Закрыть'); x.title = 'Закрыть';
    x.addEventListener('click', function (e) { e.stopPropagation(); fxClose(o); }); o.querySelector('.gfx-card').appendChild(x);
    var esc0 = function (e) { if (e.key === 'Escape') { fxClose(o); document.removeEventListener('keydown', esc0); } }; document.addEventListener('keydown', esc0);
  }
  function giftFx(who, nd) {
    var o = document.createElement('div'); o.className = 'gfx-ov';
    o.innerHTML = '<div class="gfx-card"><div class="gfx-box"><span class="gfx-g">🎁</span><i class="gfx-sh"></i></div>' +
      '<b class="gfx-t">Дарим ' + esc(who) + '…</b><small class="gfx-s">' + nd + ' ' + plu(nd, 'день', 'дня', 'дней') + '</small><div class="gfx-cf"></div></div>';
    document.body.appendChild(o); void o.offsetWidth; o.classList.add('is-on');
    var t0 = Date.now(); fxX(o);
    return {
      ok: function (until) {
        // 01.10 21:10 (владелец): подарок прыгает не меньше 1,5 с, итог держится 3,5 с; конфетти - залп с физикой
        var wait = Math.max(0, 1500 - (Date.now() - t0));
        if (wait) { var me = this; setTimeout(function () { me.ok(until); }, wait); t0 = 0; return; }
        o.classList.add('is-done');
        o.querySelector('.gfx-t').textContent = 'Вы подарили ' + who + ' ' + nd + ' ' + plu(nd, 'день', 'дня', 'дней');
        o.querySelector('.gfx-s').textContent = 'доступ до ' + day(until);
        if (who.indexOf('без входа') < 0) {   // то, что увидел человек в боте (текст - как в bot/admin_actions.py GIFT_DATE_TEXT)
          var q = document.createElement('div'); q.className = 'fx2-q';
          q.innerHTML = '<small>Человеку пришло:</small>' + tgBubble('🎁 Вам подарен VPN на ' + nd + ' ' + plu(nd, 'день', 'дня', 'дней') + ' до ' + humanUntil(until) + '!\n\nНажмите «Открыть VPN» ниже, чтобы включить 👇', '🚀 Открыть VPN');   // 02.10 17:01 (владелец): «на 100 дней до 10 января 2027»
          o.querySelector('.gfx-card').insertBefore(q, o.querySelector('.fx-x'));
        }
        confetti(o);
      },
      fail: function (e) {
        o.classList.add('is-done', 'is-bad');
        o.querySelector('.gfx-t').textContent = 'Не получилось подарить';
        o.querySelector('.gfx-s').textContent = String(e || 'ошибка').slice(0, 140);
      }
    };
  }
  // 02.10 17:01 (владелец: «как в подарках»): письмо прыгает, пока бот отправляет; потом итог и то, что увидел человек
  var INV_BTNS = ['▶️ Смотреть ролик - 30 минут бесплатно', '👥 Пригласить друга - по 3 дня бесплатно', '⭐ Подписка без рекламы', '📲 Скачать приложение'];   // как в admin_users.py _markup(invite)
  function inviteFx(who) {
    var o = document.createElement('div'); o.className = 'gfx-ov gfx-inv';
    o.innerHTML = '<div class="gfx-card"><div class="gfx-box"><span class="gfx-g">✉️</span><i class="gfx-sh"></i></div>' +
      '<b class="gfx-t">Приглашаем ' + esc(who) + '…</b><small class="gfx-s">через бота</small><div class="gfx-cf"></div></div>';
    document.body.appendChild(o); void o.offsetWidth; o.classList.add('is-on');
    var t0 = Date.now(); fxX(o);
    return {
      ok: function (text) {
        var wait = Math.max(0, 1500 - (Date.now() - t0));   // письмо прыгает не меньше 1,5 с, как подарок
        if (wait) { var me = this; setTimeout(function () { me.ok(text); }, wait); t0 = 0; return; }
        o.classList.add('is-done');
        o.querySelector('.gfx-t').textContent = 'Вы пригласили ' + who;
        o.querySelector('.gfx-s').textContent = 'приглашение доставлено';
        var q = document.createElement('div'); q.className = 'fx2-q';
        q.innerHTML = '<small>Человеку пришло:</small>' + tgBubble(text, INV_BTNS);
        o.querySelector('.gfx-card').insertBefore(q, o.querySelector('.fx-x'));
        confetti(o);
      },
      fail: function (e) {
        o.classList.add('is-done', 'is-bad');
        o.querySelector('.gfx-t').textContent = 'Приглашение не дошло';
        o.querySelector('.gfx-s').textContent = String(e || 'ошибка').slice(0, 140);
      }
    };
  }
  function ownGift(uid, guest) {
    window.insDialog({ title: 'СВОИ ДНИ И ЧАСЫ', ok: 'Подарить', cancel: 'Отмена',
      text: 'Сколько добавить к текущему доступу?' + (guest ? ' Человеку без входа - только целые дни.' : ''),
      inputs: guest ? [{ label: 'Дней', value: 0 }] : [{ label: 'Дней', value: 0 }, { label: 'Часов', value: 0 }] })
      .then(function (v) {
        if (!v || !v.map) return;
        var n = v.map(function (x) { x = String(x || '0').trim(); return /^\d{1,4}$/.test(x) ? +x : NaN; });
        var d = n[0], h = n[1] || 0;
        if (isNaN(d) || isNaN(h)) { window.insAlert('Введите целые числа: дни и часы'); return; }
        if (!d && !h) { window.insAlert('Ноль - нечего дарить'); return; }
        if (d * 24 + h > 365 * 24) { window.insAlert('Не больше 365 дней'); return; }
        sendGift(uid, d, h);
      });
  }
  function sendGift(uid, days, hours) {
    var txt = [days ? days + ' дн' : '', hours ? hours + ' ч' : ''].filter(Boolean).join(' ');
    var req;
    if (!hours) req = post('/api/admin/users/' + uid + '/gift', { days: days });
    else {
      // часы: срок = остаток доступа + подарок (через «точный срок», бот так же пишет человеку)
      var u = (uList || []).filter(function (x) { return String(x.uid) === String(uid); })[0] || {};
      var now = Math.floor(Date.now() / 1000), left = u.until && u.until > now ? u.until - now : 0;
      var sec = Math.min(left + days * 86400 + hours * 3600, 365 * 86400);
      req = post('/api/admin/users/' + uid + '/set', { seconds: sec });
    }
    req.then(function (d) { window.insAlert('Готово: +' + txt + '.' + (d.until ? ' Доступ до ' + when(d.until) : '')); searchUsers(); load(); document.dispatchEvent(new CustomEvent('ins:me-reload')); })
      .catch(function (e) { window.insAlert('Не получилось: ' + e); });
  }
  // «Изменить доступ» (26.09): срок ставится ровно на «сейчас + N», не прибавляется; 0 - доступ убран
  function durTxt(sec) {
    if (!sec) return 'убрать доступ';
    var d = Math.floor(sec / 86400), m = Math.round((sec % 86400) / 60);
    return [d ? d + ' дн' : '', m ? m + ' мин' : ''].filter(Boolean).join(' ');
  }
  function setAccess(uid) {
    var u = (uList || []).filter(function (x) { return String(x.uid) === String(uid); })[0] || {};
    var cur = u.until && u.until * 1000 > Date.now() ? 'Сейчас доступ до ' + when(u.until) + '. ' : 'Сейчас доступа нет. ';
    // 26.09 (владелец): без готовых вариантов - вводятся дни и минуты; 0 и 0 - доступ убран
    window.insDialog({ title: 'ИЗМЕНИТЬ ДОСТУП', ok: 'Дальше', cancel: 'Отмена',
      text: cur + 'Сколько доступа оставить от сейчас (не прибавляется)? 0 дней и 0 минут - убрать доступ.',
      inputs: [{ label: 'Дней', value: 0 }, { label: 'Минут', value: 0 }] })
      .then(function (v) {
        if (!v || !v.map) return null;
        var n = v.map(function (x) { x = String(x || '0').trim(); return /^\d{1,4}$/.test(x) ? +x : NaN; });
        if (isNaN(n[0]) || isNaN(n[1])) { window.insAlert('Введите целые числа: дни и минуты (например 3 и 0, или 0 и 30)'); return null; }
        var sec = n[0] * 86400 + n[1] * 60;
        if (sec > 365 * 86400) { window.insAlert('Не больше 365 дней'); return null; }
        return sec;
      })
      .then(function (sec) {
        if (sec == null) return;
        return window.insDialog({ title: sec ? 'ПОСТАВИТЬ ' + durTxt(sec).toUpperCase() + '?' : 'УБРАТЬ ДОСТУП?', ok: sec ? 'Поставить' : 'Убрать', cancel: 'Отмена', danger: !sec,
          text: 'Пользователь ' + uid + ': ' + (sec ? 'доступ будет ровно ' + durTxt(sec) + ' от сейчас (до ' + when(Math.floor(Date.now() / 1000) + sec) + ').' : 'доступ закончится сейчас. Ключи и платежи сохранятся.') + ' Человеку придёт сообщение в бот.' })
          .then(function (ok) {
            if (!ok) return;
            post('/api/admin/users/' + uid + '/set', { seconds: sec })
              .then(function (d) { window.insAlert(sec ? 'Готово: доступ до ' + when(d.until) : 'Доступ убран'); searchUsers(); load(); document.dispatchEvent(new CustomEvent('ins:me-reload')); })
              .catch(function (e) { window.insAlert('Не получилось: ' + e); });
          });
      });
  }
  function delUser(uid) {
    window.insDialog({ title: 'УДАЛИТЬ ДОСТУП', text: 'Отключить доступ пользователю ' + uid + '? Его ключи и устройства будут удалены, подписка обнулится. История платежей сохранится.', ok: 'Удалить', cancel: 'Отмена', danger: true })
      .then(function (ok) {
        if (!ok) return;
        post('/api/admin/users/' + uid + '/delete', { mode: 'access' })
          .then(function () { window.insAlert('Доступ пользователя ' + uid + ' удалён'); searchUsers(); load(); })
          .catch(function (e) { window.insAlert('Не получилось: ' + e); });
      });
  }
  // «Связь»: чем пользуется, какие устройства и провайдеры, когда были проблемы и чем их поймали
  var cs = null;
  var PCOL = { 'reality': '#e9b949', 'reality+frag': '#f3d58a', 'xhttp': '#6aa9ff', 'xhttp+frag': '#9cc6ff', 'grpc': '#b48cff', 'hy2': '#4fd08a', 'awg': '#3fd0c9' };
  var SRC = { app: 'приложение', server: 'сервер', report: 'отчёт о связи', probe: 'датчик в России', diag: 'диагностика' };
  function connChart(series, hours, endTs) {
    // 19:44: длинный период - столбик на несколько часов (не больше ~90 столбиков); подсказка при наведении/касании
    // 21:43: столбик - 10 мин на периоде до 6 ч, 30 мин до 12 ч, час до 2 суток, дальше - несколько часов (не больше ~90 столбиков)
    var bs = hours <= 6 ? 600 : hours <= 12 ? 1800 : Math.max(1, Math.ceil(hours / 90)) * 3600, stp = bs / 3600;
    var now = endTs || Math.floor(Date.now() / 1000), t0 = now - hours * 3600, W = 320, H0 = 90, n = Math.ceil(hours * 3600 / bs), bw = W / n;
    var buck = {};
    (series || []).forEach(function (p) {
      var k = Math.floor((p.ts - t0) / bs); if (k < 0 || k >= n) return;
      (buck[k] = buck[k] || { ok: {}, stuck: 0, tot: 0 });
      buck[k].ok[p.path] = (buck[k].ok[p.path] || 0) + (p.ok || 0); buck[k].stuck += p.stuck || 0; buck[k].tot += (p.ok || 0) + (p.stuck || 0);
    });
    var mx = 1; Object.keys(buck).forEach(function (k) { mx = Math.max(mx, buck[k].tot); });
    var bars = '', used = {};
    Object.keys(buck).forEach(function (k) {
      var b = buck[k], x = k * bw, y = H0;
      Object.keys(b.ok).forEach(function (pth) {
        var hgt = b.ok[pth] / mx * (H0 - 4); if (!hgt) return; used[pth] = 1; y -= hgt;
        bars += '<rect x="' + (x + 0.5).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + hgt.toFixed(1) + '" fill="' + (PCOL[pth] || '#999') + '"/>';
      });
      if (b.stuck) { var hs = b.stuck / mx * (H0 - 4); y -= hs; bars += '<rect x="' + (x + 0.5).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + hs.toFixed(1) + '" fill="#ef6b5b"/>'; }
    });
    var legend = Object.keys(used).map(function (k) { return '<span><i style="background:' + (PCOL[k] || '#999') + '"></i>' + esc(PATHS[k] || k) + '</span>'; }).join('') + '<span><i style="background:#ef6b5b"></i>без ответа</span>';
    var hits = '';
    for (var i = 0; i < n; i++) {
      var b = buck[i], a0 = t0 + i * bs, tip = dmh(a0) + '-' + hhm(a0 + bs) + '\n';
      tip += b ? Object.keys(b.ok).filter(function (pth) { return b.ok[pth]; }).map(function (pth) { return (typeof pathName === 'function' ? pathName(pth) : (PATHS[pth] || pth)) + ': ' + b.ok[pth]; }).join(' · ') + (b.stuck ? (Object.keys(b.ok).some(function (pth) { return b.ok[pth]; }) ? ' · ' : '') + 'без ответа ' + b.stuck : '') +
        (b.tot ? '\nуспех ' + Math.round((b.tot - b.stuck) * 100 / b.tot) + '%' : '') : 'соединений не было';
      hits += '<rect class="ax-hit" x="' + (i * bw).toFixed(1) + '" y="0" width="' + bw.toFixed(1) + '" height="' + H0 + '" data-tip="' + esc(tip) + '"></rect>';
    }
    var ago0 = endTs ? dmh(t0) : hours < 24 ? hours + ' ч назад' : hours === 24 ? '24 ч назад' : Math.round(hours / 24) + ' дн назад';
    return '<div class="ax-chart"><svg class="cs-chart" viewBox="0 0 ' + W + ' ' + H0 + '" preserveAspectRatio="none">' + bars + hits + '</svg></div>' +
      '<div class="adm-spark-legend"><span>' + ago0 + '</span><span>соединения ' + (bs < 3600 ? 'по ' + bs / 60 + ' мин' : stp > 1 ? 'по ' + stp + ' ч' : 'по часам') + '</span><span>' + (endTs ? dmh(now) : 'сейчас') + '</span></div><div class="cs-leg">' + legend + '</div>';
  }
  // 02.10 17:19 (владелец): «график, где человек перешёл на другую сеть, MOZG подставил конфигурацию - угадал или нет, стало лучше
  // или хуже; на какую сеть перешёл - мобильная или Wi-Fi». Полоса сетей за период + отметки смен; ниже - каждая смена строкой
  var NETC = { mobile: '#6aa9ff', wifi: '#4fd08a' }, NETN = { mobile: 'мобильная', wifi: 'Wi-Fi' }, NETI = { mobile: '📶', wifi: '🏠' };
  var GCOL = { yes: '#f0c052', no: '#ef6b5b', other: '#9b937f', none: '#555' };
  function netLabel(x, full) {
    var kind = x.net ? NETN[x.net] : 'сеть не знаем';
    if (x.net === 'wifi' && x.net_src !== 'device') kind = 'Wi-Fi или кабель';
    return (x.net ? NETI[x.net] + ' ' : '') + (x.op || '') + (full ? ' · ' + kind : '');
  }
  function netswView(ns, hours) {
    if (!ns) return '';
    var h = '<div class="dg-sec">СМЕНА СЕТИ · MOZG</div>';
    if (ns.error) return h + '<small class="dg-note">' + esc(ns.error) + '</small>';
    var segs = ns.segments || [], sw = ns.switches || [], st = ns.stat || {};
    if (!segs.length) return h + '<small class="dg-note">За период подключений с известной сетью не было.</small>';
    var now = Math.floor(Date.now() / 1000), t0 = now - hours * 3600, W = 320, H = 22, X = function (t) { return Math.max(0, Math.min(W, (t - t0) / (hours * 3600) * W)); };
    var bars = '', hits = '';
    segs.forEach(function (g) {
      var x0 = X(g.t0), x1 = Math.max(X(g.t1), x0 + 1.2);
      bars += '<rect x="' + x0.toFixed(1) + '" y="4" width="' + (x1 - x0).toFixed(1) + '" height="14" rx="2" fill="' + (NETC[g.net] || '#777') + '" opacity=".85"/>';
      hits += '<rect class="ax-hit" x="' + x0.toFixed(1) + '" y="0" width="' + (x1 - x0).toFixed(1) + '" height="' + H + '" data-tip="' + esc(dmh(g.t0) + '-' + hhm(g.t1) + '\n' + netLabel(g, true) + (g.city ? ' · ' + g.city : '') + '\nпопыток ' + (g.att || 0)) + '"></rect>';
    });
    sw.forEach(function (w) {
      var x = X(w.ts);
      bars += '<path d="M' + (x - 4).toFixed(1) + ' 0 L' + (x + 4).toFixed(1) + ' 0 L' + x.toFixed(1) + ' 6 Z" fill="' + GCOL[w.guessed] + '"/><rect x="' + (x - 0.6).toFixed(1) + '" y="4" width="1.2" height="14" fill="' + GCOL[w.guessed] + '"/>';
    });
    h += '<div class="ax-chart"><svg class="cs-chart nsw-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + bars + hits + '</svg></div>';
    h += '<div class="cs-leg"><span><i style="background:' + NETC.mobile + '"></i>мобильная</span><span><i style="background:' + NETC.wifi + '"></i>Wi-Fi</span>' +
      '<span><i style="background:' + GCOL.yes + '"></i>MOZG угадал</span><span><i style="background:' + GCOL.no + '"></i>не угадал</span><span><i style="background:' + GCOL.other + '"></i>другой путь</span></div>';
    if (!sw.length) return h + '<small class="dg-note">Сеть за период не менялась' + (segs[0] ? ': ' + esc(netLabel(segs[0], true)) : '') + '.</small>';
    var known = (st.yes || 0) + (st.no || 0);
    h += '<small class="dg-note">Смен сети: ' + st.n + (known ? ' · MOZG угадал ' + st.yes + ' из ' + known : '') + (st.other ? ' · другим путём ' + st.other : '') +
      ((st.better || st.worse) ? ' · после смены лучше ' + (st.better || 0) + ', хуже ' + (st.worse || 0) : '') + (ns.hist ? '' : ' · предсказание по сегодняшним данным MOZG') + '</small>';
    var GT = { yes: 'угадал', no: 'не угадал', other: 'другой путь', none: 'попыток не было' };
    h += '<div class="nsw-list">' + sw.slice().reverse().slice(0, 12).map(function (w) {
      var p = w.pred || {}, f = w.first, d = w.delta;
      var l1 = '<b>' + when(w.ts) + '</b> · ' + esc(netLabel(w.from)) + ' → <b>' + esc(netLabel(w.to, true)) + '</b>' + (w.to.city ? ' · ' + esc(w.to.city) : '');
      var l2 = 'MOZG: ' + (p.arm ? '<b>' + esc(PATHS[p.kind] || p.arm) + '</b>' + (p.arm.indexOf('@') > 0 ? ' ' + esc(p.arm.split('@')[1]) : '') + (p.basis ? ' (' + esc(p.basis) + (p.pct != null ? ', ' + p.pct + '%' : '') + ')' : '') : 'нет данных') +
        ' · <span style="color:' + GCOL[w.guessed] + '">' + GT[w.guessed] + '</span>' + (f ? ': первая попытка ' + esc(PATHS[f.kind] || f.kind) + (f.good ? ' прошла ✓' : ' зависла ✗') : '');
      var l3 = (w.before.rate != null || w.after.rate != null) ? 'успех ' + (w.before.rate != null ? w.before.rate + '%' : '—') + ' → ' + (w.after.rate != null ? w.after.rate + '%' : '—') +
        (d != null ? ' <span style="color:' + (d >= 5 ? '#6fd99a' : d <= -5 ? '#ef9a8b' : '#9b937f') + '">(' + (d > 0 ? '+' : '') + d + ' п.п. · ' + (d >= 5 ? 'лучше' : d <= -5 ? 'хуже' : 'так же') + ')</span>' : '') : '';
      return '<small class="dg-ev nsw-' + w.guessed + '">' + l1 + '<br>' + l2 + (l3 ? '<br>' + l3 : '') + '</small>';
    }).join('') + '</div>';
    return h;
  }
  function connView(d, hours) {
    var h = rng('conn', hours / 24, 1, 30);
    if (!d) return h + '<small>Загрузка…</small>';
    if (d.error) return h + '<small>' + esc(d.error) + '</small>';
    h += '<small class="dg-note">' + (d.username ? '@' + esc(d.username) + ' · ' : '') + (d.until ? 'доступ до ' + day(d.until) : 'нет доступа') + '</small>';
    h += connChart(d.series, hours);
    h += netswView(d.netsw, hours);
    // пути: сколько прошло / зависло
    var tot = {}; (d.series || []).forEach(function (p) { (tot[p.path] = tot[p.path] || { ok: 0, stuck: 0 }); tot[p.path].ok += p.ok || 0; tot[p.path].stuck += p.stuck || 0; });
    if (Object.keys(tot).length) h += '<div class="dg-sec">ЧЕМ ПОДКЛЮЧАЕТСЯ</div>' + pathTiles(tot);
    var dv = d.devices || [];
    h += '<div class="dg-sec">УСТРОЙСТВА</div>' + (dv.length ? '<div class="dg-table">' + dv.map(function (x) {
      return '<div class="dg-row"><span><b>' + esc(x.model || x.platform || 'устройство') + '</b> <small>' + esc(x.client || '') + ' ' + esc(x.version || '') + '</small></span><span><small>' + ago(x.last_seen) + '</small></span>' +
        '<small>' + esc(x.platform || '') + (x.isp ? ' · ' + esc(x.isp) : '') + (x.path ? ' · сейчас ' + esc(PATHS[x.path] || x.path) : '') + '</small></div>';
    }).join('') + '</div>' : '<small>нет данных</small>');
    var is = d.isps || [];
    if (is.length) h += '<div class="dg-sec">ПРОВАЙДЕРЫ</div><div class="dg-table">' + is.map(function (x) {
      return '<div class="dg-row"><span><b>' + esc(x.isp || ('AS' + x.asn)) + '</b></span><span><small>' + (x.net === 'mobile' ? '📶' : x.net === 'wired' ? '🏠' : '') + '</small></span><small>' + (x.last_seen ? 'последний раз ' + ago(x.last_seen) : '') + (x.ips ? ' · адресов ' + x.ips : '') + '</small></div>';
    }).join('') + '</div>';
    var ev = d.events || [];
    h += '<div class="dg-sec">ПРОБЛЕМЫ И ЧЕМ ЗАМЕРЯЛИ</div>' + (ev.length ? ev.slice(0, 60).map(function (e) {
      return '<small class="dg-ev">' + when(e.ts) + ' · <b>' + esc(SRC[e.source] || e.source || '') + '</b>' + (e.device ? ' · ' + esc(e.device) : '') + (e.isp ? ' · ' + esc(e.isp) : '') + '<br>' + esc(e.text) + '</small>';
    }).join('') : '<small>Проблем не было</small>');
    return h;
  }
  function openConn(uid) {
    if (!cs) {
      cs = document.createElement('div'); cs.className = 'sheet sheet-admin sheet-conn';
      cs.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body"><div class="sheet-title" id="cs-t">СВЯЗЬ</div><div id="cs-body" class="sheet-text"></div></div></div>';
      document.body.appendChild(cs);
      cs.querySelector('.sheet-bg').addEventListener('click', function () { cs.classList.remove('is-open'); });
    }
    cs.setAttribute('data-uid', uid); cs.setAttribute('data-h', '72');
    cs.querySelector('#cs-t').textContent = 'СВЯЗЬ · ' + uid;
    cs.classList.add('is-open'); loadConn();
  }
  RNG_SET.conn = function (d) { if (cs) { cs.setAttribute('data-h', String(d * 24)); loadConn(); } };
  RNG_LIVE.conn = RNG_SET.conn;
  function loadConn() {
    var uid = cs.getAttribute('data-uid'), hours = +cs.getAttribute('data-h');
    var b = cs.querySelector('#cs-body'), u = '/api/admin/users/' + uid + '/conn?hours=' + hours;
    if (!RCACHE[u]) rngPatch(b, connView(null, hours));
    rget(u)
      .then(function (d) { if (cs.getAttribute('data-uid') === String(uid) && +cs.getAttribute('data-h') === hours) rngPatch(b, connView(d, hours)); })
      .catch(function (e) { rngPatch(b, connView({ error: e === 404 ? 'Сервер пока не умеет отдавать связь пользователя' : 'Не удалось загрузить' }, hours)); });
  }
  function openProfile(username, uid) {
    try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('light'); } catch (x) {}
    if (username) {
      var u = 'https://t.me/' + encodeURIComponent(username);
      if (tg && tg.openTelegramLink) tg.openTelegramLink(u); else window.open(u, '_blank');
    } else {
      // 02.10 03:29 (владелец: «чтобы напрямую открывалось»): сначала прямая ссылка Telegram на профиль по id
      // (iPhone - tg://openmessage?user_id=, Android/ПК - tg://user?id=). Если Telegram за 1,2 с не перешёл -
      // запасной путь: бот присылает упоминание человека, нажатие на него открывает профиль
      var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (tg && tg.platform === 'ios');
      var direct = ios ? 'tg://openmessage?user_id=' + uid : 'tg://user?id=' + uid, left = false;
      var gone = function () { left = true; };
      document.addEventListener('visibilitychange', function h() { if (document.hidden) { gone(); document.removeEventListener('visibilitychange', h); } });
      window.addEventListener('blur', gone, { once: true });
      try { location.href = direct; } catch (x) {}
      setTimeout(function () {
        if (window.INS_LOG) window.INS_LOG('admin.profile_open', { direct: left ? 1 : 0, ios: ios ? 1 : 0 });
        if (left) return;
        admToast('Отправляю ссылку на профиль в чат с ботом…');
        post('/api/admin/users/' + uid + '/profile-link', {}).then(function () {
          admToast('Ссылка в чате с ботом ✓');
          setTimeout(function () { var b = 'https://t.me/insellers_vpn_bot'; if (tg && tg.openTelegramLink) tg.openTelegramLink(b); else window.open(b, '_blank'); }, 600);
        }).catch(function () { admToast('Не получилось открыть профиль', true); });
      }, 1200);
    }
  }
  document.addEventListener('click', function (e) {
    var pl = e.target.closest && e.target.closest('[data-uprof],[data-uid-prof]');
    if (pl && sh && sh.contains(pl)) { e.preventDefault(); openProfile(pl.getAttribute('data-uprof'), pl.getAttribute('data-uid-prof')); return; }
    var t = e.target.closest && e.target.closest('[data-ugift],[data-uset],[data-udel],[data-uconn],[data-ch]'); if (!t) return;
    if (t.hasAttribute('data-ch')) { cs.setAttribute('data-h', t.getAttribute('data-ch')); loadConn(); return; }
    if (!sh || !sh.contains(t)) return;
    if (t.hasAttribute('data-ugift')) giftUser(t.getAttribute('data-ugift'));
    else if (t.hasAttribute('data-uset')) setAccess(t.getAttribute('data-uset'));
    else if (t.hasAttribute('data-udel')) delUser(t.getAttribute('data-udel'));
    else openConn(t.getAttribute('data-uconn'));
  });

  // ---------- Реклама: просмотры, люди, начисления, оценка дохода по сетям ----------
  var adsDays = 14, adsRange = null, adsCalOpen = false;
  function adsUrl() { return '/api/admin/ads?days=' + adsDays + (adsRange ? '&d_from=' + adsRange.from + '&d_to=' + adsRange.to : ''); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-adcal],[data-adrgo]'); if (!b || !sh || !sh.contains(b)) return;
    if (b.hasAttribute('data-adcal')) {
      adsCalOpen = !(adsCalOpen || adsRange);
      var row = sh.querySelector('.ad-range'); if (row) row.classList.toggle('is-open', adsCalOpen);
      b.classList.toggle('is-on', adsCalOpen);
      if (!adsCalOpen && adsRange) { adsRange = null; setTimeout(function () { load(); render(); }, 380); }
      return;
    }
    var box = b.closest('.ad-range'), f = box.querySelector('[data-adr="from"]').value, t = box.querySelector('[data-adr="to"]').value;
    if (!f || !t) return;
    if (f > t) { var x = f; f = t; t = x; }
    adsRange = { from: f, to: t }; adsCalOpen = true; data.ads = null; load(); render();
  });
  var NET = { adsgram: 'AdsGram', tads: 'TADS', gigapub: 'GigaPub', monetag: 'Monetag', richads: 'RichAds', onclicka: 'OnClickA', onclickavast: 'OnClickA VAST · приложения', richvast: 'RichAds Pre-roll · приложения',
              oca_video: 'OnClickA видео 6152614', oca_pop: 'OnClickA popunder 6152613',
              hta_video: 'HilltopAds VAST', hilltop: 'HilltopAds баннер', adsterra: 'Adsterra баннер', aads: 'A-ADS баннер', house: 'Свой баннер',
              kdm_video: 'Kadam VAST', kadam: 'Kadam баннер', bitvex: 'AdsBitvex', myb_video: 'MyBid видео', mybid: 'MyBid баннер', adsterra_nat: 'Adsterra нативный', evadav: 'EVADAV нативный', adsonar: 'AdSonar баннер', adexium: 'Adexium баннер', monetag: 'Monetag' };
  var PLAT = { 'telegram-ios': 'Telegram iPhone', 'telegram-android': 'Telegram Android', 'telegram-macos': 'Telegram Mac', 'telegram-tdesktop': 'Telegram ПК',
               android: 'Android-приложение', desktop: 'Приложение ПК' };
  // баннер внизу (29.09 вечер, владелец): показы / отказы / клики, доля заполнения по сетям за сутки; люди / владелец / тестовые
  function bannerView(b) {
    if (!b) return '';
    var gs = b.groups || {}, keys = ['люди', 'владелец', 'тест'].filter(function (g) { return gs[g]; });
    var h = '<div class="dg-sec">БАННЕР ВНИЗУ (' + b.hours + ' Ч) · кому: ' + esc(b.mode === 'all' ? 'всем' : b.mode === 'off' ? 'выключен' : 'владельцу') + '</div>';
    if (!keys.length) return h + '<small class="dg-note">Показов пока нет.</small>';
    return h + '<div class="mx-wrap"><table class="mx"><tr><th>Кто</th><th>Сеть</th><th>Показы</th><th>Отказы</th><th>Клики</th><th>Заполн.</th><th>Людей</th></tr>' +
      keys.map(function (g) {
        return Object.keys(gs[g]).sort(function (x, y) { return gs[g][y].imp - gs[g][x].imp; }).map(function (n) {
          var e = gs[g][n];
          return '<tr><td>' + esc(g) + '</td><td>' + esc(NET[n] || n) + '</td><td>' + e.imp + '</td><td>' + e.nofill + '</td><td>' + e.click +
            '</td><td><b>' + e.fill + '%</b></td><td>' + e.people + '</td></tr>';
        }).join('');
      }).join('') + '</table></div><small class="dg-note">Заполнение = показы / (показы + отказы). Доход на 1000 показов - после 7 дней, по кабинетам сетей.</small>';
  }
  // 29.09 вечер (аудит рекламы): прогноз «в месяц при текущем трафике» по сетям + баннер за 7 дней с ценой за 1000 показов
  function forecastView(f, b7, ec) {
    var h = '';
    if (f && (f.items || []).length) {
      var items = f.items.filter(function (x) { return x.usd_month > 0; });
      h += '<div class="dg-sec">ПРОГНОЗ В МЕСЯЦ (ПРИ ТЕКУЩЕМ ТРАФИКЕ)</div><div class="ad-kpi"><div><b>' + money(f.total_usd_month) + '</b><small>всего в месяц</small></div></div>';
      h += items.length ? '<div class="dg-table">' + items.map(function (x) {
        return '<div class="dg-row"><span>' + (x.kind === 'banner' ? 'Баннер · ' : 'Видео · ') + esc(NET[x.net] || x.net) + '</span><b>' + money(x.usd_month) + '</b></div>';
      }).join('') + '</div>' : '<small class="dg-note">Пока ни одна сеть не принесла денег за 7 дней.</small>';
      h += '<small class="dg-note">По 7 дням: видео - доход из API сети или досмотры × eCPM; баннер - показы × цена ниже.</small>';
    }
    var nets = {};
    Object.keys(b7 || {}).forEach(function (g) { Object.keys(b7[g]).forEach(function (n) {
      var e = b7[g][n], o = nets[n] || (nets[n] = { imp: 0, nofill: 0, click: 0 }); o.imp += e.imp; o.nofill += e.nofill; o.click += e.click; }); });
    var ks = Object.keys(nets).filter(function (n) { return n !== 'house'; }).sort(function (x, y) { return nets[y].imp - nets[x].imp; });
    h += '<div class="dg-sec">БАННЕР ЗА 7 ДНЕЙ · ЦЕНА ЗА 1000 ПОКАЗОВ</div>';
    if (!ks.length) return h + '<small class="dg-note">Показов сетей пока нет.</small>';
    h += '<div class="dg-table">' + ks.map(function (n) {
      var e = nets[n], fill = e.imp + e.nofill ? Math.round(e.imp * 100 / (e.imp + e.nofill)) : 0, pr = (ec || {})['banner_' + n] || 0;
      return '<div class="dg-row"><span><b>' + esc(NET[n] || n) + '</b> <small>' + e.imp + ' показ. · ' + e.click + ' клик. · заполн. ' + fill + '%</small></span>' +
        '<span>' + money(e.imp * pr / 1000) + '</span><small>$<input class="ad-ecpm" type="number" step="0.01" min="0" value="' + pr + '" data-ecpm="banner_' + esc(n) +
        '"> за 1000 - из кабинета сети</small></div>';
    }).join('') + '</div>';
    return h;
  }
  // ротация (26.09 ночь): сеть x платформа - запросы, начала, досмотры, доход, доход на 1000, текущий вес
  function rotationView(r) {
    if (!r || !(r.table || []).length) return '';
    var rows = r.table.slice().sort(function (a, b) { return (a.platform > b.platform ? 1 : a.platform < b.platform ? -1 : 0) || (b.weight || 0) - (a.weight || 0); });
    return '<div class="dg-sec">РОТАЦИЯ: СЕТЬ × ПЛАТФОРМА (' + r.days + ' СУТ)</div><div class="mx-wrap"><table class="mx"><tr><th>Платформа</th><th>Сеть</th><th>Запр.</th><th>Начал</th><th>Досм.</th><th>Доход</th><th>$/1000 запр.</th><th>$/1000 досм.</th><th>Вес</th></tr>' +
      rows.map(function (x) {
        return '<tr><td>' + esc(PLAT[x.platform] || x.platform) + '</td><td>' + esc(NET[x.net] || x.net) + '</td><td>' + x.requests + '</td><td>' + x.starts + '</td><td>' + x.shown +
          '</td><td>' + money(x.usd) + ' <small>' + esc(x.src) + '</small></td><td>' + x.rpm_req + '</td><td>' + x.rpm_shown + '</td><td><b>' + (x.weight != null ? Math.round(x.weight * 100) + '%' : '-') + '</b></td></tr>';
      }).join('') + '</table></div><small class="dg-note">Вес = доля показов этой сети на платформе (доход на 1000 запросов, минимум 10%), пересчёт раз в сутки' +
      (r.ts ? ', последний ' + when(r.ts) : '') + '. Доход: API сети, иначе досмотры × eCPM ниже.</small>';
  }
  // Сводка (этап 5): главные цифры за сутки, одна строка на факт
  function summaryView(d) {
    if (d === undefined) return '<small>Загрузка…</small>';
    if (!d) return '<small>Сводка недоступна</small>';
    var p = d.people || {}, m = d.money || {}, a = d.ads || {};
    function line(k, v) { return '<div class="dg-row"><span>' + k + '</span><b>' + v + '</b></div>'; }
    var h = '<div class="dg-sec">ЛЮДИ</div><div class="dg-table">' +
      line('С доступом сейчас', p.active) + line('Платят (оплачено сейчас)', p.paid) + line('Базовый режим (до 100 КБ/с)', p.restricted) +
      line('В сети сейчас', p.online) + line('Гости приложения до входа', p.guests) + line('Новые за сутки', p.new_24h) + line('Заходили за сутки', p.seen_24h) + '</div>';
    h += '<div class="dg-sec">ДЕНЬГИ</div><div class="dg-table">' + line('Платили за сутки (человек)', m.payers_24h || 0) +
      line('Реклама сегодня (API сетей)', m.ads_usd_today != null ? money(m.ads_usd_today) : '-') + '</div>';
    h += '<div class="dg-sec">РЕКЛАМА ЗА СУТКИ</div><div class="dg-table">' + line('Засчитано роликов', a.views_24h || 0) + line('Смотрели (человек)', a.people_24h || 0) +
      Object.keys(a.by_net || {}).map(function (k) { return line('· ' + esc(NET[k] || k), a.by_net[k]); }).join('') + '</div>';
    h += '<div class="dg-sec">ПРОБЛЕМЫ</div>' + ((d.problems || []).length ? d.problems.map(function (x) { return '<small class="lg-row">🔴 ' + esc(x) + '</small>'; }).join('') : '<small>✅ Проблем нет</small>');
    return h;
  }
  // Диагностика (этап 4-5): машина конфигураций - оператор × конфигурация, лучшие настройки, журнал блокировок
  function qcls(ok) { return ok == null ? '' : ok >= 0.8 ? 'is-ok' : ok >= 0.5 ? 'is-warn' : 'is-down'; }
  function machineView(d) {
    if (d === undefined) return '<small>Загрузка…</small>';
    if (!d) return '<small>Машина ещё не собрала данные</small>';
    var h = '<small class="dg-note">Замеров конфигураций с устройств за 7 суток: ' + (d.probes_7d || 0) + ' (людей ' + (d.people_7d || 0) + '), обновлено ' + when(d.updated) +
      '. Журналы серверов - для всех клиентов, включая Happ.</small>';
    (d.operators || []).slice(0, 25).forEach(function (o) {
      var b = o.best || {};
      h += '<div class="dg-card"><div class="dg-head"><b>' + esc(o.isp) + '</b><small>AS' + o.asn + ' · замеров ' + o.probes + '</small></div>';
      var bs = [['fp', 'отпечаток'], ['mode', 'режим XHTTP'], ['xmux', 'XMUX'], ['frag', 'дробление'], ['path', 'путь']]
        .filter(function (x) { return b[x[0]]; }).map(function (x) { return x[1] + ': <b>' + esc(b[x[0]]) + '</b>'; });
      if (bs.length) h += '<small>Лучшее: ' + bs.join(' · ') + '</small>';
      var lg = o.logs || {};
      var ks = Object.keys(lg).sort(function (a, b2) { return (lg[b2].score || 0) - (lg[a].score || 0); });
      if (ks.length) h += '<div class="mx-cells">' + ks.map(function (k) {
        return '<span class="mx-c ' + qcls(lg[k].score) + '">' + esc(pathName(k)) + '<b>' + pct(lg[k].score) + '</b></span>'; }).join('') + '</div>';
      var rc = o.recommend || {};
      if (rc.why) h += '<small class="dg-note">' + esc(rc.why) + '<br>' + esc(rc.auto || '') +
        ((rc.hidden || []).length ? '<br>Скрыты у оператора (🔴, 30+ наблюдений за 3 сут): ' + esc(rc.hidden.join(', ')) : '') + '</small>';
      var its = (o.items || []).filter(function (r) { return r.n || r.sess7; });
      if (its.length) h += '<div class="it-tab"><div class="it-r it-h"><span>Пункт</span><span>Успех</span><span>КБ/с</span><span>Пинг</span><span>Обр/отк 7д</span><span>Набл.</span></div>' +
        its.slice(0, 26).map(function (r) {
          return '<div class="it-r' + (r.hide ? ' is-hidden' : '') + '"><span>' + r.c + ' ' + esc(r.name) + '</span><span>' + (r.ok == null ? '-' : pct(r.ok)) +
            '</span><span>' + (r.kbs ? Math.round(r.kbs) : '-') + '</span><span>' + (r.rtt ? Math.round(r.rtt) + ' мс' : '-') +
            '</span><span>' + r.drop7 + '/' + r.fail7 + '</span><span title="журналы ' + r.logs + ' чел.-ч, замеры ' + r.probes + '">' + r.n + '</span></div>';
        }).join('') + '</div>';
      if ((o.top || []).length) h += '<div class="mx-cells">' + o.top.map(function (v) {
        return '<span class="mx-c ' + qcls(v.ok) + '" title="' + esc(v.id) + '">' + esc(v.id.split('|').filter(function (x) { return x !== '-' && x !== 'nofrag'; }).join(' ')) +
          '<b>' + pct(v.ok) + (v.kbps ? ' · ' + Math.round(v.kbps) + ' кб/с' : '') + '</b></span>'; }).join('') + '</div>';
      h += '</div>';
    });
    h += '<div class="dg-sec">ПУНКТЫ HAPP ПО ДНЯМ (7 СУТ, ЖУРНАЛЫ СЕРВЕРОВ)</div>' + ((d.history || []).length ? d.history.map(function (x) {
      return '<small class="lg-row"><b>' + esc(x.day) + '</b>: ' + x.items.filter(function (r) { return r.sessions; }).map(function (r) {
        return esc(r.name) + ' ' + (r.ok == null ? '-' : pct(r.ok)) + ' (' + r.sessions + ' сеанс., ' + r.people + ' чел.' + (r.kbs ? ', ' + Math.round(r.kbs) + ' КБ/с' : '') +
          (r.drop ? ', обрывов ' + r.drop : '') + (r.fail ? ', отказов ' + r.fail : '') + ')'; }).join(' · ') + '</small>';
    }).join('') : '<small>Пока нет данных: пункты с метками есть только в Happ JSON (сейчас - у владельца)</small>');
    h += '<div class="dg-sec">ЖУРНАЛ БЛОКИРОВОК (7 СУТ)</div>' + ((d.blocks || []).length ? d.blocks.map(function (b) {
      return '<small class="lg-row">🔴 ' + when(b.ts) + ' · ' + esc(b.isp || ('AS' + b.asn)) + ' · ' + esc(pathName(b.path.replace('hy2hop', 'hy2'))) + ' - успех ' + pct(b.ok24) + ' за сутки (неделя ' + pct(b.ok7) + ')</small>';
    }).join('') : '<small>Резких падений не было</small>');
    return h;
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-uproto],[data-utrace]'); if (!t || !sh || !sh.contains(t)) return;
    if (t.hasAttribute('data-utrace')) {
      traceUid = t.getAttribute('data-utrace'); traceBusy = true; traceData = null; render();
      sh.querySelector('.sheet-card').scrollTop = 0;
      fetch('/api/admin/trace?uid=' + traceUid + '&hours=24', { headers: H, cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : { error: 'ошибка ' + r.status }; })
        .then(function (d) { traceData = d; }, function () { traceData = { error: 'нет связи' }; })
        .then(function () { traceBusy = false; render(); });
      return;
    }
    var uid = t.getAttribute('data-uproto');
    if (!uFind(uid)) return;
    uCard = uid;
    uCT = 'conn';
    animNext();
    loadSiteReport(uid, false);
    var card = sh.querySelector('.sheet-card');
    if (card) card.scrollTop = 0;
  });
  // общее анимированное уведомление по центру (смена протокола и т.п.): значок прыгает, пока ждём, потом итог
  function fxShow(icon, busy, sub) {
    var o = document.createElement('div'); o.className = 'gfx-ov fx2';
    o.innerHTML = '<div class="gfx-card"><div class="gfx-box"><span class="gfx-g">' + icon + '</span><i class="gfx-sh"></i></div><b class="gfx-t">' + esc(busy) + '</b><small class="gfx-s">' + esc(sub || '') + '</small><div class="fx2-q"></div></div>';
    document.body.appendChild(o); void o.offsetWidth; o.classList.add('is-on');
    var t0 = Date.now(); fxX(o);
    return {
      ok: function (title, sub2, quote, qh) {
        var me = this, wait = Math.max(0, 1200 - (Date.now() - t0)); if (wait) { t0 = 0; setTimeout(function () { me.ok(title, sub2, quote, qh); }, wait); return; }
        o.classList.add('is-done'); o.querySelector('.gfx-t').textContent = '✓ ' + title; o.querySelector('.gfx-s').textContent = sub2 || '';
        var q = o.querySelector('.fx2-q'); q.innerHTML = (qh ? '<small>' + esc(qh) + '</small>' : '') + (quote ? tgBubble(quote, '🤖 Открыть бота') : '');
      },
      fail: function (title, e) { o.classList.add('is-done', 'is-bad'); o.querySelector('.gfx-t').textContent = title; o.querySelector('.gfx-s').textContent = String(e || '').slice(0, 140); }
    };
  }
  // 01.10 (владелец): мелкие суммы - до 4 знаков ($0,0042), а не $0,00
  function money(x) { x = +x || 0; return '$' + x.toFixed(Math.abs(x) >= 10 ? 2 : 4).replace('.', ','); }   // 01.10 (владелец): до $10 - всегда 4 знака: $0,0042, $0,2600
  function hmTxt(m) { m = Math.round(m || 0); var h = Math.floor(m / 60), r = m % 60; return h ? h + ' ч' + (r ? ' ' + r + ' мин' : '') : r + ' мин'; }   // 01.10: часы и минуты
  CAL_APPLY.ads = function (r, quiet) {
    adsRange = r ? { from: r.from, to: r.to } : null; adsCalOpen = false; if (quiet) return; var u = adsUrl();
    rget(u).then(function (v) { if (adsUrl() === u) { data.ads = v; if (tab === 'ads') render(); } }, function () {});
  };
  function adsLive(d) {
    adsDays = d; adsRange = null; adsCalOpen = false; var u = adsUrl();
    rget(u).then(function (v) { if (adsUrl() === u) { data.ads = v; if (tab === 'ads') render(); } }, function () {});
  }
  RNG_LIVE.ads = adsLive; RNG_SET.ads = adsLive;
  function adsView(d, part) {
    // 01.10 03:33 (владелец): 24ч / 7 дн / 14 дн / месяц и справа маленькая кнопка календаря - свой период «с … по …»
    var h = rngRow('ads', adsDays, 1, 30);   // 01.10 20:48: календарь - всплывающий (общий для панели)
    if (!d) return part === 'rest' ? '' : h + '<small>Нет данных (сервер ещё не отдаёт статистику рекламы).</small>';
    // 01.10 02:47 (владелец): сверху одна компактная строка итогов; всё по сетям (в т.ч. «доход из кабинета») - в списке площадок ниже
    var real = d.real || {};
    h += '<div class="ad-kpi4">' +
      '<div><b>' + nn(d.views) + '</b><small>досмотров</small></div>' +
      '<div><b>' + nn(d.users) + '</b><small>' + plu(d.users || 0, 'человек', 'человека', 'человек') + '</small></div>' +
      '<div><b>' + Math.round((d.grant_minutes || 0) / 60) + ' ч</b><small>выдано VPN</small></div>' +
      '<div><b>' + money(d.est_usd) + '</b><small>доход</small></div></div>';
    // 01.10 20:48 (владелец): строку «Простой баннера» по платформам здесь не показываем - простой есть у каждой сети
    if (part === 'top') return h + adsNets(d);
    if (part === 'rest') h = '';
    // 29.09 вечер (ревизия, владелец): кнопки проверки - по списку сетей с сервера (видео и баннер), а не вручную
    var vids = (d.providers || []).map(function (p) { return p.id; }), bns = (d.banner_nets || []).map(function (n) { return n.id; });
    if (vids.indexOf('richads') >= 0) vids.splice(vids.indexOf('richads') + 1, 0, 'richads:banner');
    // 01.10 (владелец): проверка ролика / баннера - внутри раскрытой карточки сети; здесь остаётся только полоса баннера
    h += '<div class="dg-sec">БАННЕР ВНИЗУ</div><div class="dg-hours"><button type="button" class="dg-h" data-bn-state="1">Что в полосе сейчас</button></div>';
    h += '<div class="dg-sec">ДОСТУПНОСТЬ СЕТЕЙ С ЭТОГО УСТРОЙСТВА</div><div class="dg-hours"><button type="button" class="dg-h" data-ad-hosts="1">Проверить домены сетей</button></div>' +
      '<div id="ad-hosts-out"></div><small class="dg-note">Если домен «заблокирован» - его режет наш DNS-фильтр или VPN на этом устройстве: реклама этой сети здесь не загрузится (задание Codex - пропустить домен мимо фильтра).</small>';
    h += '<div class="dg-sec">ЖУРНАЛ РЕКЛАМЫ</div><div class="dg-hours"><button type="button" class="dg-h" data-ad-log="6">6 ч</button><button type="button" class="dg-h" data-ad-log="24">24 ч</button><button type="button" class="dg-h" data-ad-log="72">3 дня</button><button type="button" class="dg-h" data-ad-log="local">Это устройство</button></div>' +
      '<div id="ad-log-out"><small class="dg-note">Нажмите период: воронка по сетям (запросы -> нет рекламы и почему -> показы) и последние события всех людей. «Это устройство» - события из памяти этой страницы, мгновенно.</small></div>';
    // 01.10 (владелец): прогноз, баннерные таблицы, ротация и «по сетям» в панели не показываем - это уходит в логи и сводку для разбора
    return h;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ad-test]'); if (!b || !sh || !sh.contains(b)) return;
    if (!window.INS_ADTEST) { window.insAlert('Модуль рекламы не загрузился'); return; }
    var id = b.getAttribute('data-ad-test'), mode = b.getAttribute('data-ad-mode') || '', orig = b.textContent, label = b.getAttribute('data-label') || orig;
    b.disabled = true; b.textContent = '…';
    var vis = sh.style.visibility; sh.style.visibility = 'hidden';   // окно админки не должно перекрывать рекламу
    window.INS_ADTEST(id, mode).then(function (r) {
      sh.style.visibility = vis;
      // 29.09 (владелец): только суть по-русски, без технических кодов
      var txt = r === 'ok' ? 'реклама показалась и досмотрена ✅' : r === 'closed' ? 'реклама показалась, но закрыта раньше времени' :
        /not_found/.test(r) ? 'у сети сейчас нет рекламы для вас' : /script/.test(r) ? 'сеть не загрузилась - её сервер недоступен из вашей сети' :
        /show|timeout/.test(r) ? 'сеть не успела начать ролик' : /widget|triggerInterstitialBanner/.test(r) ? 'сеть не поддерживает этот формат' :
        /^nofill/.test(r) ? 'у сети сейчас нет рекламы' : /[а-яё]/i.test(r) ? r : 'сбой сети рекламы';
      window.insAlert(label + ': ' + txt);
    }, function () { sh.style.visibility = vis; window.insAlert(label + ': не удалось проверить - нет связи с нашим сервером'); }).then(function () { b.disabled = false; b.textContent = orig; });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-bn-test]'); if (!b || !sh || !sh.contains(b)) return;
    if (!window.INS_BANNER_TEST) { window.insAlert('Полоса баннера не загрузилась'); return; }
    var id = b.getAttribute('data-bn-test'), orig = b.textContent, label = b.getAttribute('data-label') || orig; b.disabled = true; b.textContent = '…';
    var vis = sh.style.visibility; sh.style.visibility = 'hidden';
    window.INS_BANNER_TEST(id).then(function (r) { sh.style.visibility = vis; window.insAlert(label + ': ' + r); }, function () { sh.style.visibility = vis; window.insAlert(label + ': сбой проверки'); })
      .then(function () { b.disabled = false; b.textContent = orig; });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-bn-state]'); if (!b || !sh || !sh.contains(b)) return;
    var st = window.INS_BANNER_STATE ? window.INS_BANNER_STATE() : null;
    if (!st) { window.insAlert('Полоса баннера не загрузилась'); return; }
    var w = (st.weights || {})[window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? 'tg' : 'app'] || {};
    window.insAlert((st.on ? 'Полоса включена. ' : 'Полоса выключена. ') + 'Сейчас: ' + (NET[st.cur] || st.cur || 'пусто') + '. Смена каждые ' + (st.refresh || 30) + ' с' +
      (st.last ? ', последняя ' + Math.round((Date.now() - st.last) / 1000) + ' с назад' : '') + '.\nСети здесь: ' + st.nets.map(function (n) { return (NET[n] || n) + (w[n] != null ? ' ' + Math.round(w[n] * 100) + '%' : ''); }).join(', '));
  });
  // 29.09 вечер (ревизия): доступность доменов сетей с этого устройства (no-cors: ответ любой = домен открывается; ошибка = заблокирован)
  var AD_HOSTS = [['AdsGram', 'sad.adsgram.ai'], ['GigaPub', 'ad.gigapub.tech'], ['OnClickA ролики', 'js.onclckvd.com'], ['OnClickA баннер', 'js.onclckmn.com'],
    ['RichAds', 'richinfo.co'], ['TADS', 'w.tads.me'], ['HilltopAds баннер', 'untimely-hello.com'], ['HilltopAds VAST', 'physicaldad.com'],
    ['Kadam баннер', 'hdbkome.com'], ['Kadam VAST', 'hdacode.com'], ['Adsterra', 'www.highrevenueformat.com'], ['OnClickA VAST', 'vast.yomeno.xyz'], ['RichAds Pre-roll', '16793.rtb.adp3.net']];
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ad-hosts]'); if (!b || !sh || !sh.contains(b)) return;
    var out = sh.querySelector('#ad-hosts-out'); if (!out) return; b.disabled = true; out.innerHTML = '<small>Проверяем…</small>';
    Promise.all(AD_HOSTS.map(function (x) {
      var ctl = window.AbortController ? new AbortController() : null, t0 = Date.now();
      var to = setTimeout(function () { if (ctl) ctl.abort(); }, 5000);
      return fetch('https://' + x[1] + '/?ins=' + Date.now(), { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
        .then(function () { return { n: x[0], h: x[1], ok: true, ms: Date.now() - t0 }; }, function (err) { return { n: x[0], h: x[1], ok: false, ms: Date.now() - t0, e: String((err && err.name) || err).slice(0, 20) }; })
        .then(function (r) { clearTimeout(to); return r; });
    })).then(function (rs) {
      out.innerHTML = '<div class="dg-table">' + rs.map(function (r) {
        return '<div class="dg-row"><span>' + esc(r.n) + ' <small>' + esc(r.h) + '</small></span><b>' + (r.ok ? '✅ ' + r.ms + ' мс' : '❌ ' + (r.e === 'AbortError' ? 'не отвечает' : 'заблокирован')) + '</b></div>'; }).join('') + '</div>';
      if (window.INS_LOG) window.INS_LOG('ads.hosts_check', rs.map(function (r) { return r.h.split('.').slice(-2).join('.') + ':' + (r.ok ? 1 : 0); }).join(','));
      b.disabled = false;
    });
  });
  // 29.09 вечер (ревизия): журнал рекламы - воронка по сетям и последние события (сервер), либо события этой страницы
  function whenS(ts) { var d = new Date(ts * 1000); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2); }
  function fmtEv(x) {
    var d = x.data, s = '';
    if (d && typeof d === 'object') s = Object.keys(d).map(function (k) { return k + '=' + (typeof d[k] === 'object' ? JSON.stringify(d[k]) : d[k]); }).join(' ');
    else if (d != null && d !== '') s = String(d);
    return s.slice(0, 140);
  }
  function funnelView(f, kind) {
    var sfs = [['tg', 'Telegram'], ['app', 'Приложения']], h = '';
    sfs.forEach(function (sf) {
      var nets = (f || {})[sf[0]]; if (!nets || !Object.keys(nets).length) return;
      var ks = Object.keys(nets).sort(function (a, b) { return (nets[b].attempts || nets[b].imp + nets[b].nofill || 0) - (nets[a].attempts || nets[a].imp + nets[a].nofill || 0); });
      h += '<div class="mx-wrap"><table class="mx"><tr><th>' + sf[1] + '</th>' + (kind === 'video' ? '<th>Запр.</th><th>Показ.</th><th>Нет рекл.</th><th>Не успела</th><th>Ошибка</th><th>Закрыл</th><th>мс</th>' : '<th>Показ.</th><th>Нет рекл.</th><th>Скрипт ❌</th><th>Не успела</th><th>Ошибка SDK</th><th>Пусто</th><th>Причина неизвестна</th><th>Клики</th><th>Заполн.</th><th>Людей</th>') + '</tr>' +
        ks.map(function (n) { var x = nets[n]; return '<tr><td>' + esc(NET[n] || n) + '</td>' + (kind === 'video'
          ? '<td>' + x.attempts + '</td><td><b>' + x.shown + '</b></td><td>' + x.noad + '</td><td>' + x.timeout + '</td><td>' + x.error + '</td><td>' + x.closed + '</td><td>' + x.ms_med + '</td>'
          : '<td><b>' + x.imp + '</b></td><td>' + x.noad + '</td><td>' + x.script + '</td><td>' + x.timeout + '</td><td>' + (x.error || 0) + '</td><td>' + (x.blank || 0) + '</td><td>' + (x.unknown || 0) + '</td><td>' + x.click + '</td><td>' + x.fill + '%</td><td>' + x.people + '</td>') + '</tr>'; }).join('') + '</table></div>';
    });
    return h || '<small class="dg-note">Событий нет.</small>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ad-log]'); if (!b || !sh || !sh.contains(b)) return;
    var out = sh.querySelector('#ad-log-out'); if (!out) return;
    var v = b.getAttribute('data-ad-log');
    if (v === 'local') {
      var rec = (window.__INS_RECENT || []).filter(function (l) { return / (ads|banner)\./.test(l); }).slice(-40).reverse();
      out.innerHTML = '<div class="dg-sec">СОБЫТИЯ ЭТОЙ СТРАНИЦЫ (' + rec.length + ')</div>' + (rec.length ? '<div class="dg-table">' + rec.map(function (l) { return '<div class="dg-row" style="grid-template-columns:1fr"><small>' + esc(l) + '</small></div>'; }).join('') + '</div>' : '<small class="dg-note">Рекламных событий на этой странице ещё не было.</small>');
      return;
    }
    b.disabled = true; out.innerHTML = '<small>Загружаем…</small>';
    fetch('/api/admin/ads/log?hours=' + v + '&limit=200', { headers: H, cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      var h = '<div class="dg-sec">РОЛИКИ ЗА ' + d.hours + ' Ч: ВОРОНКА ПО СЕТЯМ</div>' + funnelView(d.video, 'video');
      var rs = d.reasons || {}, rl = [];
      Object.keys(rs).forEach(function (sf) { Object.keys(rs[sf]).forEach(function (n) { rl.push((sf === 'tg' ? 'Telegram' : 'Приложения') + ' · ' + (NET[n] || n) + ': ' + rs[sf][n].map(function (x) { return x[0] + ' ×' + x[1]; }).join('; ')); }); });
      if (rl.length) h += '<small class="dg-note">Почему нет ролика: ' + esc(rl.join(' | ')) + '</small>';
      h += '<div class="dg-sec">БАННЕР ЗА ' + d.hours + ' Ч: ПО СЕТЯМ</div>' + funnelView(d.banner, 'banner');
      h += '<div class="dg-sec">ПОСЛЕДНИЕ СОБЫТИЯ (' + (d.events || []).length + ' из ' + d.total + ')</div>' + ((d.events || []).length ? '<div class="dg-table">' + d.events.map(function (x) {
        return '<div class="dg-row" style="grid-template-columns:1fr"><span><small>' + esc(whenS(x.ts)) + ' · ' + esc(x.who) + (x.uid ? ' ' + x.uid : '') + ' · ' + esc(PLAT[x.platform] || x.platform) + ' ' + esc(x.version) + '</small><br><b>' + esc(x.ev) + '</b> <small>' + esc(fmtEv(x)) + '</small></span></div>'; }).join('') + '</div>' : '<small class="dg-note">Событий нет.</small>');
      out.innerHTML = h; b.disabled = false;
    }).catch(function () { out.innerHTML = '<small class="dg-note">Не удалось загрузить журнал.</small>'; b.disabled = false; });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ad-days]'); if (!b || !sh || !sh.contains(b)) return;
    adsDays = +b.getAttribute('data-ad-days'); adsRange = null; adsCalOpen = false; load(); render();
  });
  document.addEventListener('change', function (e) {
    var inp = e.target; if (!inp || !inp.getAttribute || !inp.getAttribute('data-ecpm')) return;
    fetch('/api/admin/ads/ecpm', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H),
      body: JSON.stringify({ provider: inp.getAttribute('data-ecpm'), usd: +inp.value || 0 }) }).then(function () { load(); });
  });

  // ---------- DNS (27.09, п.1.6): базы и раскатка, движок, люди, топы, жалобы, кандидаты с кнопками, краулер ----------
  function nn(x) { return String(x == null ? 0 : x).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  var WHY = { crawler: 'краулер', crawler_l23: 'краулер: только ур.2-3', cooc: 'рядом с рекламой', lexicon: 'слово в имени', random: 'случайное имя',
              cname: 'CNAME на трекер', ad_ip: 'IP рекламы', nrd30: 'домену < 30 дн.', dga: 'DGA', exceptions: 'исключения людей' };
  function whyText(w) {
    return Object.keys(w || {}).map(function (k) {
      var v = w[k], t = WHY[k] || k;
      if (k === 'crawler') t += ' ' + v.m + '/' + v.n + (v.sites ? ' · ' + v.sites.slice(0, 2).join(', ') : '') + (v.lvl ? ' · был ур.' + v.lvl : '');
      else if (k === 'crawler_l23') t += ' · ' + (v.sites || []).slice(0, 2).join(', ');
      else if (k === 'cooc') t += ' ' + v.cooc + '/' + v.q;
      else if (k === 'exceptions') t += ': ' + v + ' чел.';
      else if (typeof v === 'string' || typeof v === 'number') t += ' ' + v;
      return t;
    }).join('; ');
  }
  function dnsBuildRow(name, m, r) {
    if (!m || !m.id) return '';
    var lv = m.levels || {}, df = m.diff_pct || {};
    return '<small class="lg-row"><b>' + name + '</b> ' + esc(m.id) + ' · ' + when(m.built) + ' · ур.1 ' + nn(lv['1']) + ' / ур.2 ' + nn(lv['2']) + ' / ур.3 ' + nn(lv['3']) +
      ' · угрозы ' + nn(m.threat) + (df['1'] != null ? ' · разница с прошлой ' + df['1'] + '%' : '') + '</small>' +
      (m.sources ? '<small class="lg-row" style="opacity:.75">Источники: ' + Object.keys(m.sources).sort(function (a, b) { return m.sources[b] - m.sources[a]; })
        .map(function (k) { return esc(k) + ' ' + nn(m.sources[k]); }).join(', ') + '</small>' : '');
  }
  function dnsView(d) {
    if (d === undefined) return '<small>Загрузка…</small>';
    if (!d) return '<small>Нет данных DNS (бэкенд ещё не обновился?)</small>';
    var r = d.rollout || {}, e = d.engine || {}, day = e.day || {}, lat = e.lat_ms || {}, h = dnsUpdateNotice(d);
    h += '<div class="dg-sec">БАЗЫ И РАСКАТКА</div>' + dnsBuildRow('Действующая', d.stable) + dnsBuildRow('Пробная', d.canary);
    h += '<small class="lg-row">Пробная у ' + (r.canary ? r.pct || 0 : 0) + '% людей' + (r.canary && r.canary_since ? ' с ' + when(r.canary_since) + ' (сама станет действующей через 6 ч, если не хуже)' : '') +
      ' · прежних сборок для отката: ' + ((r.history || []).length) + ' · своих: блок ' + nn(d.own_block) + ', угрозы ' + nn(d.own_threat) + '</small>';
    h += '<div class="dg-hours">' + (r.canary ? '<button type="button" class="dg-h" data-dnsroll="promote">Пробную - всем</button><button type="button" class="dg-h" data-dnsroll="drop-canary">Снять пробную</button>' : '') +
      '<button type="button" class="dg-h" data-dnsroll="rollback"' + ((r.history || []).length ? '' : ' disabled') + '>Откатить базу</button></div>';
    if (d.rollout_result && d.rollout_result.done) h += '<small class="lg-row">Последняя команда: ' + esc(d.rollout_result.cmd) + ' ' + when(d.rollout_result.done) + ' - ' + (d.rollout_result.ok ? 'выполнено' : 'ошибка: ' + esc(d.rollout_result.error)) + '</small>';
    h += '<div class="dg-sec">ДВИЖОК</div><small class="lg-row">Сегодня: запросов ' + nn(day.Q) + ', блок ' + nn(day.Block) + ' (' + (day.Q ? Math.round(day.Block * 1000 / day.Q) / 10 : 0) + '%), SERVFAIL ' + nn(day.ServFail) +
      ', CNAME-блок ' + nn(day.Cname) + ', HTTPS/SVCB ' + nn(day.Svcb) + ', DoH-обход ' + nn(day.NoDoH) + ' · задержка p50/p95 ' + (lat.p50 || '-') + '/' + (lat.p95 || '-') + ' мс · память ' + (e.ram_mb || '-') + ' МБ · людей ' + (e.users || 0) + '</small>';
    h += (d.days || []).slice().reverse().map(function (x) {
      var l = x.lat_ms || {}; return '<small class="lg-row">' + esc(x.day) + ': запросов ' + nn(x.q) + ', блок ' + nn(x.block) + ', SERVFAIL ' + nn(x.servfail) + (l.p95 ? ', p95 ' + l.p95 + ' мс' : '') + (x.ram_mb ? ', ' + x.ram_mb + ' МБ' : '') + (x.people ? ', людей ' + x.people : '') + '</small>';
    }).join('');
    var sv = d.srv || {}, ss = sv.state || {}, ph = ss.phase || {};
    h += '<div class="dg-sec">ФИЛЬТР НА СЕРВЕРАХ (ВЕСЬ ТРАФИК ТУННЕЛЯ)</div><small class="lg-row">Раскатка: ' +
      ({ owner: 'только владелец', pct: (ph.pct || 5) + '% людей + владелец', all: 'все', off: 'выключен' }[ph.mode] || '-') + ' · сборка ' + esc(ss.bid || '-') +
      ' · доменов ' + nn(Object.keys(ss.domains || {}).reduce(function (a, k) { return a + ss.domains[k]; }, 0)) + ' · обновлено ' + ago(ss.at) + '</small>' +
      ['NL-1', 'NL-2'].map(function (n) { var x = ss[n] || {}; return '<small class="lg-row">' + n + ': ' + (x.last_ok ? '✅ правила стоят' : '⚠️ не применено') + (x.p1_secs != null ? ', загрузка списков ' + x.p1_secs + ' с' : '') + '</small>'; }).join('');
    h += (sv.days || []).slice().reverse().map(function (x) {
      var c = x.cats || {}; return '<small class="lg-row">' + esc(x.day) + ': входящих соединений ' + nn(x.q) + ', срабатываний блокировки ' + nn(x.blocked) + ' (реклама ' + nn(c.ads) + ', трекеры ' + nn(c.tracker) +
        ', найдено нами ' + nn(c.own) + ', угрозы ' + nn(c.threat) + ') · фильтр сработал у ' + (x.people_blocked || 0) + ' из ' + (x.people || 0) + ' чел.</small>';
    }).join('');
    h += '<small class="dg-note">Срабатываний фильтра может быть больше, чем входящих соединений. Доля заблокированных соединений не измеряется.</small>';
    if ((sv.top || []).length) h += '<small class="lg-row">Топ (≥ 20 людей): ' + sv.top.map(function (t) { return esc(t.d) + ' ' + nn(t.n); }).join(', ') + '</small>';
    var pl = (d.people || {}).levels || {};
    h += '<div class="dg-sec">ЛЮДИ ПО УРОВНЮ</div><small class="lg-row">Выкл ' + (pl['0'] || 0) + ' · Базовый ' + (pl['1'] || 0) + ' · Усиленный ' + (pl['2'] || 0) + ' · Максимальный ' + (pl['3'] || 0) +
      ' · защита от мошенников у ' + ((d.people || {}).phish || 0) + ' из ' + ((d.people || {}).total || 0) + '</small>';
    h += '<div class="dg-sec">КАНДИДАТЫ (' + (d.candidates_total || 0) + ')</div>' + ((d.candidates || []).length ? d.candidates.map(function (c) {
      return '<small class="lg-row"><b>' + esc(c.d) + '</b> · ' + (c.kind === 'allow' ? 'в общий allow' : c.kind === 'threat' ? 'угроза' : 'блок') + ' · ' + esc(whyText(c.why)) +
        '<br><span class="dg-hours" style="margin:4px 0 0"><button type="button" class="dg-h" data-dnsdec="block" data-d="' + esc(c.d) + '">Блок</button>' +
        '<button type="button" class="dg-h" data-dnsdec="allow" data-d="' + esc(c.d) + '">Разрешить</button><button type="button" class="dg-h" data-dnsdec="reject" data-d="' + esc(c.d) + '">Отклонить</button></span></small>';
    }).join('') : '<small>Кандидатов нет</small>');
    h += '<div class="dg-sec">ДОБАВЛЕНО САМО (' + (d.auto_total || 0) + ')</div>' + (d.auto || []).map(function (c) {
      return '<small class="lg-row">' + when(c.first) + ' <b>' + esc(c.d) + '</b> · ' + esc(whyText(c.why)) + ' <button type="button" class="dg-h" style="padding:2px 6px" data-dnsdec="allow" data-d="' + esc(c.d) + '">Разрешить</button></small>';
    }).join('');
    var cr = d.crawl || {};
    h += '<div class="dg-sec">КРАУЛЕР</div><small class="lg-row">' + (cr.day ? esc(cr.day) + ': сайтов ' + cr.ok + '/' + cr.sites + ' (из жалоб ' + (cr.complaints || 0) + '), запросов ' + nn(cr.requests) + ', совпало со списками ' + nn(cr.matched) +
      ', в блок сам +' + ((cr.auto_added || []).length) + ', на разбор ' + (cr.review || 0) + ', ' + Math.round((cr.secs || 0) / 60) + ' мин, через ' + esc(cr.proxy || 'напрямую') : 'ещё не запускался') + ' · каждую ночь 01:00 МСК, топ-500 RU + жалобы</small>';
    var mn = d.mine || {};
    if (mn.day) h += '<small class="lg-row">Ночной разбор ' + esc(mn.day) + ': агрегатов ' + mn.agg_days + ' сут, доменов ' + mn.domains + ', найдено ' + esc(JSON.stringify(mn.found || {})) + ', в угрозы +' + (mn.threat_added || 0) + '</small>';
    h += '<div class="dg-sec">ТОП БЛОКИРОВОК 7 СУТ (≥ 20 ЛЮДЕЙ)</div>' + ((d.top_blocked || []).length ? d.top_blocked.map(function (x) { return '<small class="lg-row">' + esc(x.d) + ' · ' + nn(x.n) + '</small>'; }).join('') : '<small>Пока нет доменов с 20+ людьми</small>');
    h += '<div class="dg-sec">ЛИЧНЫЕ ИСКЛЮЧЕНИЯ</div>' + ((d.exceptions || []).length ? d.exceptions.map(function (x) { return '<small class="lg-row">' + esc(x.d) + ' · людей ' + x.people + (x.week ? ', за неделю ' + x.week : '') + '</small>'; }).join('') : '<small>Нет</small>');
    h += '<div class="dg-sec">ЖАЛОБЫ 7 СУТ</div>' + ((d.complaints || []).length ? d.complaints.map(function (x) {
      return '<small class="lg-row">' + (x.kind === 'ad' ? '📢 Реклама' : '🧩 Сломался') + ' · ' + esc(x.site || 'сайт не указан') + ' · ' + x.n + ' · ' + when(x.last) + ((x.domains || []).length ? ' · разрешили: ' + esc(x.domains.join(', ')) : '') + '</small>';
    }).join('') : '<small>Жалоб нет</small>');
    if ((d.decisions || []).length) h += '<div class="dg-sec">РЕШЕНИЯ</div>' + d.decisions.map(function (x) {
      return '<small class="lg-row">' + when(x.ts) + ' ' + esc(x.d) + ' · ' + ({ block: 'блок', allow: 'разрешён', reject: 'отклонён' }[x.a] || x.a) + ' <button type="button" class="dg-h" style="padding:2px 6px" data-dnsdec="undo" data-d="' + esc(x.d) + '">Отменить</button></small>';
    }).join('');
    h += '<small class="dg-note">Решения применяет сборка раз в 6 ч (сначала 5% людей, всем - через 6 ч, если не хуже). Здесь только агрегаты - кто что открывал, не хранится.</small>';
    return h;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dnsdec]'); if (!b || !sh || !sh.contains(b)) return;
    b.disabled = true;
    fetch('/api/admin/dns/decide', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H),
      body: JSON.stringify({ domain: b.getAttribute('data-d'), action: b.getAttribute('data-dnsdec') }) }).then(function () { load(); }).catch(function () { b.disabled = false; });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dnsroll]'); if (!b || !sh || !sh.contains(b)) return;
    var cmd = b.getAttribute('data-dnsroll');
    var T = { rollback: ['Откатить базу DNS?', 'Всем вернётся прежняя действующая сборка, пробная снимется. Подхватится за ~5 секунд.', 'Откатить'],
              promote: ['Пробную базу - всем?', 'Пробная сборка станет действующей для всех сразу, не дожидаясь 6 часов.', 'Раскатить'],
              'drop-canary': ['Снять пробную базу?', 'Те, кто на пробной, вернутся на действующую за ~5 секунд.', 'Снять'] }[cmd];
    window.insDialog({ title: T[0], text: T[1], ok: T[2], danger: cmd !== 'promote' }).then(function (v) {
      if (!v) return;
      fetch('/api/admin/dns/rollout', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ cmd: cmd }) })
        .then(function (r) { return r.json(); }).then(function (x) { window.insAlert(x.ok ? 'Готово' : 'Не вышло: ' + (x.error || '?')); load(); })
        .catch(function () { window.insAlert('Не вышло - попробуйте ещё раз'); });
    });
  });

  // ======================= 30.09 19:24: новая панель владельца (владелец: «мощная, но лёгкая; Мозг с графиками») =======================
  // Всё рисуется из уже загруженных данных (без библиотек): плитки с «накруткой» чисел, тепловая карта операторы × протоколы,
  // линии по дням/часам, полоски «было → стало». Анимация - только при открытии вкладки (не при каждом обновлении раз в минуту).
  var animOn = false, animT = 0, FOLD = {}, brainOp = null;
  function animNext() {
    if (document.body.classList.contains('noanim')) return;
    animOn = true; clearTimeout(animT);
    var el = sh && sh.querySelector('#adm-body'); if (el) el.classList.add('ax-anim');
    animT = setTimeout(function () { animOn = false; var e2 = sh && sh.querySelector('#adm-body'); if (e2) e2.classList.remove('ax-anim'); }, 1700);
  }
  function countUp(root) {
    // 02.10 (владелец: «ни одна цифра не прыгает»): отсчёт от нуля - только при первом появлении цифры; при обновлении раз в 10 с
    // элемент тот же (rngPatch) - новое значение плавно перетекает из старого (smooth.js), а не «с нуля»
    var els = Array.prototype.filter.call(root.querySelectorAll('[data-cu]'), function (e) { if (e.__cu) return false; e.__cu = 1; return true; });
    if (!els.length) return;
    var t0 = performance.now(), D = 800;
    els.forEach(function (e) { e.setAttribute('data-noanim', ''); });   // 02.10: свой отсчёт - без второго движения smooth.js
    var list = Array.prototype.map.call(els, function (e) { return { e: e, v: +e.getAttribute('data-cu') || 0, suf: e.getAttribute('data-suf') || '' }; });
    (function step(now) {
      var p = Math.min(1, (now - t0) / D), k = 1 - Math.pow(1 - p, 3);
      list.forEach(function (x) { if (x.e.isConnected) x.e.textContent = nn(Math.round(x.v * k)) + x.suf; });
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }
  function fold(k, title, fn, sub) {
    var o = !!FOLD[k];
    return '<div class="ax-fold' + (o ? ' is-open' : '') + '"><button type="button" class="ax-fold-h" data-fold="' + k + '"><span>' + title + (sub ? ' <small>' + sub + '</small>' : '') + '</span><i>' + (o ? '−' : '+') + '</i></button>' +
      (o ? '<div class="ax-fold-b">' + fn() + '</div>' : '') + '</div>';
  }
  function sec(t, sub) { return '<div class="ax-sec"><b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  // цвет успеха: 60% и ниже - красный, 80% - жёлтый, 100% - зелёный
  function scol(r) { if (r == null) return 'rgba(255,255,255,.06)'; var h = Math.max(0, Math.min(125, (r - 0.6) / 0.4 * 125)); return 'hsl(' + h.toFixed(0) + ',64%,' + (h > 100 ? 42 : 46) + '%)'; }
  function bar(r, col, lbl) { var w = r == null ? 0 : Math.max(2, Math.min(100, r * 100)); return '<span class="ax-bar"><i style="width:' + w.toFixed(1) + '%;background:' + (col || scol(r)) + '"></i></span>' + (lbl != null ? '<em class="ax-bl">' + lbl + '</em>' : ''); }
  function pc(r) { return r == null ? '—' : Math.round(r * 100) + '%'; }
  function succ(x) { var t = (x.ok || 0) + (x.stuck || 0) + (x.fail || 0) + (x.stall || 0); return t ? (x.ok || 0) / t : null; }
  var KCOL = { reality: '#f0c052', 'reality+frag': '#f7dc94', xhttp: '#6aa9ff', 'xhttp+frag': '#a8c9ff', hy2: '#4fd08a', hysteria2: '#4fd08a', awg: '#3fd0c9', grpc: '#b48cff' };
  var PAL = ['#f0c052', '#6aa9ff', '#4fd08a', '#3fd0c9', '#b48cff', '#ef8b5b', '#e56bb0', '#9aa4b2'];
  function kcol(name, i) {
    var s = String(name || ''), k = s.split('@')[0];
    if (KCOL[k]) return KCOL[k];
    if (/xhttp|стабил/i.test(s)) return '#6aa9ff'; if (/reality|быстр/i.test(s)) return '#f0c052'; if (/hyster|hy2/i.test(s)) return '#4fd08a'; if (/amnezia|awg/i.test(s)) return '#3fd0c9';
    return PAL[(i || 0) % PAL.length];
  }
  // линии: series = [{name, col, pts:[v 0..1 | null]}], labels = подписи по оси X
  function lineChart(series, labels, note) {
    var W = 320, H = 118, L = 26, R = 6, T = 8, B = 18, n = labels.length; if (n < 2) return '';
    var x = function (i) { return L + i * (W - L - R) / (n - 1); }, y = function (v) { return T + (1 - v) * (H - T - B); };
    var g = [0.5, 0.8, 1].map(function (v) { return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="ax-grid"/><text x="2" y="' + (y(v) + 3).toFixed(1) + '" class="ax-ax">' + Math.round(v * 100) + '%</text>'; }).join('');
    var step = Math.max(1, Math.ceil(n / 6)), lx = labels.map(function (t, i) { return i % step && i !== n - 1 ? '' : '<text x="' + x(i).toFixed(1) + '" y="' + (H - 4) + '" class="ax-ax" text-anchor="middle">' + esc(t) + '</text>'; }).join('');
    var ls = series.map(function (s, si) {
      var d = '', pen = false, dots = '';
      s.pts.forEach(function (v, i) {
        if (v == null) { pen = false; return; }
        var vv = Math.max(0.5, Math.min(1, v));
        d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(vv).toFixed(1); pen = true;
        if (i === s.pts.length - 1 || s.pts[i + 1] == null) dots += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(vv).toFixed(1) + '" r="2.6" fill="' + s.col + '"/>';
      });
      return d ? '<path d="' + d + '" pathLength="1" class="ax-line" style="stroke:' + s.col + ';animation-delay:' + (si * 90) + 'ms"/>' + dots : '';
    }).join('');
    return '<div class="ax-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + g + lx + ls + '</svg>' +
      '<div class="ax-leg">' + series.map(function (s) { return '<span><i style="background:' + s.col + '"></i>' + esc(s.name) + '</span>'; }).join('') + '</div>' +
      (note ? '<small class="dg-note">' + note + '</small>' : '') + '</div>';
  }
  // столбики: vals 0..1 (или null), подписи
  function barChart(vals, labels, colf, note) {
    var W = 320, H = 90, B = 16, n = vals.length, bw = (W - 4) / Math.max(1, n);
    var r = vals.map(function (v, i) {
      if (v == null) return '';
      var hh = Math.max(2, v * (H - B - 4));
      return '<rect x="' + (2 + i * bw + 1).toFixed(1) + '" y="' + (H - B - hh).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="1.5" fill="' + colf(v) + '" class="ax-col" style="animation-delay:' + (i * 18) + 'ms"/>';
    }).join('');
    var step = Math.max(1, Math.ceil(n / 8)), lx = labels.map(function (t, i) { return i % step ? '' : '<text x="' + (2 + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 3) + '" class="ax-ax" text-anchor="middle">' + esc(t) + '</text>'; }).join('');
    return '<div class="ax-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + r + lx + '</svg>' + (note ? '<small class="dg-note">' + note + '</small>' : '') + '</div>';
  }
  function tile(label, val, sub, i, raw) {
    var num = !raw && val != null && !isNaN(+val);
    return '<div class="ax-tile" style="--i:' + i + '"><small>' + label + '</small><b' + (num ? ' data-cu="' + (+val) + '"' : '') + '>' + (val == null ? '—' : num ? nn(val) : val) + '</b>' + (sub ? '<em>' + sub + '</em>' : '') + '</div>';
  }
  function fbNew() { return (fb || []).filter(function (f) { return !(f.replies || []).length && f.uid > 0 && Date.now() / 1000 - f.ts < 7 * 86400; }).length; }
  function problems() {
    var pr = [];
    (data.servers || []).forEach(function (s) { if (!s.active) return; if (s.status === 'down') pr.push(['down', esc(s.name) + ': сервер недоступен', 'srv']); else if (s.status === 'degraded') pr.push(['warn', esc(s.name) + ': с перебоями', 'srv']); });
    ((data.summary || {}).problems || []).forEach(function (x) { pr.push(['down', esc(x), /NL-\d.*успех|успех.*%/.test(x) ? 'brain' : /сборк|подписк/.test(x) ? 'sig' : 'srv']); });
    var nf = fbNew(); if (nf) pr.push(['warn', 'Новых обращений без ответа: ' + nf, 'sig']);
    return pr;
  }
  function badges() {
    if (!sh) return;
    var set = function (k, v, cls) { var e = sh.querySelector('[data-badge="' + k + '"]'); if (e) { e.textContent = v || ''; e.className = 'ax-badge' + (v ? ' is-on ' + (cls || '') : ''); } };
    var pr = data ? attCount(pulseModel()) : 0;
    if (data) set('logs', logBadge() || '', 'is-down');
    set('home', pr || '', 'is-down'); set('sig', fbNew() || '', '');
    set('cli', invN() || '', 'is-down');   // 00:46 (владелец): красный кружок, как на главной   // 02.10 00:43 (владелец): сколько людей без доступа ещё можно пригласить
  }
  // 02.10 00:43 (владелец): «появился человек без доступа, которого можно пригласить - счётчик, чтобы я отправил приглашение».
  // Тот же счёт, что «(N)» у «Нет доступа»: без доступа, не гость, бот не заблокирован, приглашение ещё не отправляли.
  // Новые люди - как раньше, уведомлением в боте (здесь отдельно не отмечаем).
  var uAll = null, uAllT = 0;
  function invN() {
    var L = uAll || (uq && uq.trim() ? null : uList); if (!L) return 0;
    return L.filter(function (u) { return !UFN.archive(u) && UFN.none(u) && !u.blocked && !u.invite_try_ts && +u.uid > 0; }).length;
  }
  function loadAllUsers() {
    if (Date.now() - uAllT < 9000) return; uAllT = Date.now();
    return fetch('/api/admin/users?q=&limit=5000', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.users) return;
        uAll = gpatch(d.users); badges();
        if (tab === 'cli' && !uq.trim()) { uList = uAll; keepFocus(render); }
      }).catch(function () {});
  }
  setInterval(function () {
    if (!sh || !sh.classList.contains('is-open') || document.visibilityState !== 'visible') return;
    if (tab === 'cli') {
      searchUsers();
      if (uq.trim()) loadAllUsers();
    } else loadAllUsers();
  }, 10000);
  function opsList() {
    var d = data.diag || {}, rt = {}; (d.routing || []).forEach(function (r) { rt[r.asn] = r; });
    return { rt: rt, ops: (d.by_isp || []).filter(function (x) { return (x.users || 0) > 0; }).sort(function (a, b) { return (b.users || 0) - (a.users || 0); }) };
  }
  function opTotal(x) { var ok = 0, st = 0; Object.keys(x.paths || {}).forEach(function (k) { ok += x.paths[k].ok || 0; st += x.paths[k].stuck || 0; }); return ok + st ? ok / (ok + st) : null; }

  // ---------- Главная ----------
  // ======================= 30.09 21:00: ПАНЕЛЬ 3.0 - первый экран «Пульс», живые числа, инциденты, «Мозг умнеет» =======================
  // По разбору трёх ИИ и правкам владельца: 7 показателей (SLO) первыми, «Сейчас сломано» с причиной / влиянием / действием /
  // уверенностью, «Что изменилось» лентой с «было -> стало», уровень обучения Мозга с кривой по дням. Числа обновляются НА МЕСТЕ
  // (раз в 20 с): старое значение перетекает в новое и плитка вспыхивает золотом, каждое изменение - строка в ленте под плитками.
  // Данные: /api/admin/pulse (когда сервер отдаёт) или сбор из уже загруженного (summary, brain/v2, brain, diag, machine, hello, servers).
  var LV = {}, TICK = [], FLASH_MS = 1400, pulseT0 = 0;
  function plu(n, a, b, c) { n = Math.abs(n) % 100; var d = n % 10; return n > 10 && n < 20 ? c : d > 1 && d < 5 ? b : d === 1 ? a : c; }
  function fmtPct(v) { return v == null ? '—' : Math.round(v * 100) + '%'; }
  function fmtPct1(v) { return v == null ? '—' : (Math.round(v * 1000) / 10) + '%'; }
  function fmtMs(v) { return v == null ? '—' : Math.round(v) + ' мс'; }
  function fmtGb(v) { return v == null ? '—' : v >= 1000 ? (Math.round(v / 10) / 100).toString().replace('.', ',') + ' ТБ' : v >= 10 ? nn(Math.round(v)) + ' ГБ' : (Math.round(v * 10) / 10).toString().replace('.', ',') + ' ГБ'; }
  function fmtMb(v) { return v == null ? '—' : (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + ' Мбит/с'; }
  function fmtN(v) { return v == null ? '—' : nn(Math.round(v)); }
  function hourlyAvg(metric) {
    var hr = ((data.v2 || {}).hourly) || [];
    return hr.map(function (x) { var s = 0, w = 0; Object.keys(x.paths || {}).forEach(function (p) { var q = x.paths[p]; if (q[metric] != null && q.n) { s += q[metric] * q.n; w += q.n; } }); return w ? s / w : null; });
  }
  function sparkSvg(pts, col) {
    var v = (pts || []).filter(function (x) { return x != null; }); if (v.length < 3) return '';
    var W = 100, H = 26, n = pts.length, mn = Math.min.apply(null, v), mx = Math.max.apply(null, v); if (mx - mn < 1e-9) mx = mn + 1;
    var d = '', pen = false;
    pts.forEach(function (x, i) { if (x == null) { pen = false; return; } var X = i * W / Math.max(1, n - 1), Y = H - 2 - (x - mn) / (mx - mn) * (H - 4); d += (pen ? 'L' : 'M') + X.toFixed(1) + ' ' + Y.toFixed(1); pen = true; });
    return '<svg class="px-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><path d="' + d + '" style="stroke:' + col + '"/></svg>';
  }
  function bestPath(exclude) {
    var pr = ((data.v2 || {}).protocols || []).filter(function (x) { return x.confident && x.path !== exclude; });
    return pr.length ? pr[0].path : '';
  }
  function deriveIncidents() {
    var out = [], now = Date.now() / 1000, v2 = data.v2 || {}, sm = data.summary || {}, m = data.machine || {};
    (v2.anomalies || []).forEach(function (a) {
      out.push({ id: 'an' + (a.ts || 0), ts: a.ts, isp: a.isp, asn: a.asn, net: a.net, path: a.path, status: a.status || (now - (a.ts || 0) < 6 * 3600 ? 'active' : 'resolved'),
        cause: esc(a.text || ((a.isp || '') + ': ' + (a.metric || 'успех') + ' упал')), impact: { users: a.users, pp: a.before != null && a.after != null ? Math.round((a.after - a.before) * 100) : null },
        action: { done: a.action || '', target: a.to || bestPath(a.path) }, confidence: a.conf != null ? a.conf : null, before: a.before, after: a.after });
    });
    (m.blocks || []).forEach(function (b) {
      if (now - (b.ts || 0) > 86400) return;
      out.push({ id: 'bl' + b.ts, ts: b.ts, isp: b.isp, asn: b.asn, path: b.path, status: now - b.ts < 6 * 3600 ? 'active' : 'resolved',
        cause: esc(b.isp || ('AS' + b.asn)) + ': <u>' + esc(pathName(String(b.path).replace('hy2hop', 'hy2'))) + '</u> резко упал',
        impact: { pp: b.ok24 != null && b.ok7 != null ? Math.round((b.ok24 - b.ok7) * 100) : null }, action: { done: 'путь понижен у оператора', target: bestPath(b.path) }, confidence: null, before: b.ok7, after: b.ok24 });
    });
    (data.servers || []).forEach(function (s) {
      if (!s.active || !s.status || s.status === 'ok') return;
      out.push({ id: 'sv' + s.id, ts: s.last_check, status: 'active', srv: true, cause: esc(s.name) + ': ' + (s.status === 'down' ? 'сервер недоступен из России' : 'сервер с перебоями (проверки из России)'), impact: {}, action: { suggested: 'открыть «Серверы»' }, confidence: null });
    });
    (sm.problems || []).forEach(function (p) { if (/успех|%/.test(p)) return; out.push({ id: 'pr' + p.slice(0, 24), ts: now, status: 'active', cause: esc(p), impact: {}, action: {}, confidence: null }); });
    var seen = {};
    out = out.filter(function (x) { var k = (x.asn || x.isp || '') + '|' + (x.path || ''); if (k === '|') return true; if (seen[k]) return false; seen[k] = 1; return true; });
    out.sort(function (a, b) { return (b.status === 'active') - (a.status === 'active') || (b.ts || 0) - (a.ts || 0); });
    return out;
  }
  var KIND_I = { decision: '🧠', fp: '🔏', anomaly: '⚡', deploy: '🚀', rollback: '↩', block: '📉' };
  function deriveChanges() {
    var out = [], b = data.brain || {}, hl = data.hello || {}, v2 = data.v2 || {}, m = data.machine || {}, now = Date.now() / 1000;
    (b.decisions || []).forEach(function (d) { out.push({ ts: d.ts, kind: 'decision', text: esc(d.isp || d.seg || '') + ': ' + (d.from ? esc(pathName(d.from)) + ' → ' : '') + '<b>' + esc(pathName(d.to || '')) + '</b>' + (d.why ? ' <small>' + esc(d.why) + '</small>' : ''), before: d.before && d.before.pct, after: d.after && d.after.pct }); });
    (hl.decisions || []).forEach(function (d) { out.push({ ts: d.ts, kind: 'fp', text: esc(d.text || '') }); });
    (v2.anomalies || []).forEach(function (a) { out.push({ ts: a.ts, kind: 'anomaly', text: esc(a.text || ''), before: a.before, after: a.after }); });
    (m.blocks || []).forEach(function (x) { if (now - x.ts < 86400) out.push({ ts: x.ts, kind: 'block', text: esc(x.isp || '') + ': ' + esc(pathName(String(x.path).replace('hy2hop', 'hy2'))) + ' понижен', before: x.ok7, after: x.ok24 }); });
    if (VER && VER.ts) out.push({ ts: VER.ts, kind: 'deploy', text: 'выложена страница <b>' + esc(VER.commit) + '</b>' + (VER.subject ? ' <small>' + esc(String(VER.subject).slice(0, 70)) + '</small>' : '') });
    out.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    return out.slice(0, 12);
  }
  function learnModel() {
    var P = data.pulse && data.pulse.learning; if (P) return P;
    var b = data.brain || {}, L = b.learning || {}, rts = ((data.diag || {}).routing) || [], ops = opsList().ops;
    var own = rts.filter(function (r) { return r.basis === 'asn' || r.basis === 'operator'; }).length, tot = Math.max(rts.length, ops.length, 1), cov = own / tot;
    var conf = L.people_total ? (L.people_confirmed || 0) / L.people_total : null;
    var dec = (b.decisions || []).filter(function (d) { return d.before && d.after && d.before.pct != null && d.after.pct != null; });
    var good = dec.length ? dec.filter(function (d) { return d.after.pct >= d.before.pct; }).length / dec.length : null;
    var n = ((data.v2 || {}).kpi || {}).n || 0, vol = Math.min(1, n / 2000);
    var parts = [[cov, .35], [conf, .25], [good, .25], [vol, .15]], ws = 0, s = 0;
    parts.forEach(function (p) { if (p[0] != null) { s += p[0] * p[1]; ws += p[1]; } });
    return { iq: ws ? Math.round(s / ws * 100) : null, coverage: cov, confirmed: conf, good_decisions: good, volume: vol, own: own, tot: tot, decisions: dec.length, n24h: n, stalls: L.stalls_24h, autofix: L.autofix_24h, history: b.learning_history || null };
  }
  function pulseModel() {
    var P = data.pulse, k = ((data.v2 || {}).kpi) || {}, pv = k.prev || {};
    var st = (((data.v2 || {}).funnel) || []).filter(function (f) { return f.step === 'stable1h'; })[0];
    var stable = st && st.ok != null && st.fail != null && st.ok + st.fail ? st.ok / (st.ok + st.fail) : null;
    var inc = P && P.incidents ? P.incidents : deriveIncidents(), act = inc.filter(function (x) { return x.status === 'active'; });
    var slo = P && P.slo ? P.slo : {
      success: { v: k.success, prev: pv.success, spark: hourlyAvg('success') },
      stable: { v: stable, prev: null },
      cut16: { v: k.stall, prev: pv.stall },
      ping: { v: k.ping_ms, p95: k.jitter_ms != null && k.ping_ms != null ? k.ping_ms + 2 * k.jitter_ms : null, prev: pv.ping_ms, spark: hourlyAvg('ping_ms') },
      down: { v: k.down_mbps, prev: pv.down_mbps, spark: hourlyAvg('down_mbps') },
      affected: { v: act.reduce(function (a, x) { return a + ((x.impact && x.impact.users) || 0); }, 0) },
      incidents: { v: act.length }
    };
    if (P && P.slo) Object.keys(slo).forEach(function (q) { var s = slo[q]; if (s && s.v == null) { if (s.v24h != null) s.v = s.v24h; else if (s.p50 != null) s.v = s.p50; else if (s.v1h != null) s.v = s.v1h; } });   // 01.10 17:16: крупная цифра - за 24 ч (как «вчера» рядом), а не за последний час
    var pp = (data.summary && data.summary.people) || {}, onl = pp.online;
    if (data.live && data.live.online_total != null) onl = data.live.online_total;
    slo.people = Object.assign({}, slo.people || {}, { v: onl, prev: null });
    return { slo: slo, incidents: inc, changes: P && P.changes ? P.changes : deriveChanges(), learn: learnModel(), fromServer: !!P };
  }
  var TILES = [
    ['people', 'Людей на связи', fmtN, 'up', 'сейчас'],
    ['traffic', 'Трафик за сутки', fmtGb, 'up', 'все серверы'],
    ['success', 'Успех подключений', fmtPct, 'up', 'по людям, каждый на равных'],
    ['stable', 'Стабильный час', fmtPct, 'up', 'часы без перерывов'],
    ['cut16', 'Обрывы на 16 КБ', fmtPct1, 'down', 'признак ТСПУ'],
    ['ping', 'Пинг', fmtMs, 'down', 'медиана'],
    ['down', 'Скорость ↓', fmtMb, 'up', 'медиана'],
    ['affected', 'Затронуто людей', fmtN, 'down', 'в открытых инцидентах'],
    ['incidents', 'Инцидентов', fmtN, 'down', 'открытых сейчас']
  ];
  // 01.10 16:38 (владелец: «главная перегружена - только VPN вкратце, каждые 10 с, графики и сердцебиение серверов»):
  // на главной 4 живых показателя, остальные - во вкладке MOZG
  var HOME_K = ['people', 'success', 'traffic', 'ping'], MOZG_K = ['stable', 'cut16', 'affected', 'incidents'];
  function tween(el, from, to, fmt) {
    if (!el) return;
    if (from == null || to == null || from === to) { el.textContent = fmt(to); return; }
    var t0 = performance.now(), D = 800;
    el.setAttribute('data-noanim', '');   // 02.10: своя плавная цифра - smooth.js не анимирует второй раз
    (function step(now) { var p = Math.min(1, (now - t0) / D), q = 1 - Math.pow(1 - p, 3); el.textContent = fmt(from + (to - from) * q); if (p < 1 && el.isConnected) requestAnimationFrame(step); })(t0);
  }
  // ---- 01.10 03:40: раскрытие показателя - график по часам из /api/admin/pulse/history (люди, неделя) ----
  // 01.10 16:23 (владелец): «такой же ползунок везде в админке, дни - на самом ползунке, для экономии места».
  // rng(ключ, дней, мин, макс): полоса с «таблеткой» на бегунке (24 ч / N дн). Пока тянете - меняется надпись (и график,
  // если у ключа есть RNG_LIVE); отпустили - RNG_SET грузит данные за новый период.
  function rngTxt(d, k) { if (k === 'uconn') { var hh = UC_STEPS[d] || 24; return hh < 24 ? hh + ' ч' : hh === 24 ? '24 ч' : hh / 24 + ' дн'; } return d <= 1 ? '24 ч' : d + ' дн'; }
  function rngP(d, mn, mx) { return mx > mn ? (d - mn) / (mx - mn) : 0; }
  function rng(k, d, mn, mx) {
    d = Math.max(mn, Math.min(mx, Math.round(d)));
    return '<div class="rng" style="--p:' + rngP(d, mn, mx).toFixed(4) + '"><input type="range" min="' + mn + '" max="' + mx + '" step="1" value="' + d + '" data-rngk="' + k + '" aria-label="Период, дней">' +
      '<span class="rng-b">' + rngTxt(d, k) + '</span></div>';
  }
  // ---- 01.10 20:48 (владелец: «везде в админке календарь всплывающий»): кнопка-календарь у полосы периода и всплывающий
  // календарь: месяц сеткой, выбор «с - по» двумя нажатиями (предпросмотр при наведении), быстрые «Сегодня / Вчера / 7 / 14 /
  // 30 дней», «Показать». Выбранный период - на кнопке; тронули полосу - период сбрасывается.
  CAL_MAX = { ads: 400, px: 30, uconn: 30, srv: 30 };
  var CAL_SVG = '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>';
  function mskToday() { return new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10); }
  function dAdd(d, n) { var t = Date.parse(d + 'T12:00:00Z') + n * 86400000; return new Date(t).toISOString().slice(0, 10); }
  function dDiff(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
  function dShort(d) { return d.slice(8, 10) + '.' + d.slice(5, 7); }
  function rStart(k) { return RANGE[k] ? Date.parse(RANGE[k].from + 'T00:00:00+03:00') / 1000 : null; }
  function rEnd(k) { return RANGE[k] ? Math.min(Math.floor(Date.now() / 1000), Date.parse(RANGE[k].to + 'T00:00:00+03:00') / 1000 + 86400) : null; }
  function rngRow(k, d, mn, mx) {
    var r = RANGE[k];
    return '<div class="rng-row' + (r ? ' is-off' : '') + '">' + rng(k, d, mn, mx) +
      '<button type="button" class="dg-h ad-cal cal-b' + (r ? ' is-on has-r' : '') + '" data-calk="' + k + '" aria-label="Выбрать даты">' + CAL_SVG +
      (r ? '<span>' + dShort(r.from) + (r.to !== r.from ? '-' + dShort(r.to) : '') + '</span><i data-calx="' + k + '">×</i>' : '') + '</button></div>';
  }
  var calEl = null;
  function calClose() { if (!calEl) return; var e = calEl; calEl = null; e.classList.remove('is-on'); setTimeout(function () { e.remove(); }, 220); }
  function calOpen(btn, k) {
    if (calEl && calEl.__k === k) { calClose(); return; }
    calClose();
    var today = mskToday(), minD = dAdd(today, -((CAL_MAX[k] || 30) - 1)), r = RANGE[k] || {};
    var st = { a: r.from || null, b: r.to || null, hov: null, m: (r.to || today).slice(0, 7) };
    var el = document.createElement('div'); el.className = 'cal-pop'; el.__k = k; calEl = el;
    var MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    function draw() {
      var y = +st.m.slice(0, 4), mo = +st.m.slice(5, 7), first = st.m + '-01', wd = (new Date(Date.parse(first + 'T12:00:00Z')).getUTCDay() + 6) % 7;
      var dim = new Date(Date.UTC(y, mo, 0)).getUTCDate(), lo = st.a, hi = st.b || st.hov || st.a;
      if (lo && hi && hi < lo) { var t = lo; lo = hi; hi = t; }
      var g = '';
      for (var i = 0; i < wd; i++) g += '<i></i>';
      for (var dd = 1; dd <= dim; dd++) {
        var ds = st.m + '-' + (dd < 10 ? '0' : '') + dd, off = ds > today || ds < minD, inr = lo && hi && ds >= lo && ds <= hi;
        g += '<button type="button" data-cd="' + ds + '"' + (off ? ' disabled' : '') + ' class="' + (inr ? 'is-in' : '') + (ds === lo ? ' is-a' : '') + (ds === hi ? ' is-b' : '') + (ds === today ? ' is-t' : '') + '">' + dd + '</button>';
      }
      var prevOk = st.m > minD.slice(0, 7), nextOk = st.m < today.slice(0, 7);
      var n = lo ? dDiff(lo, hi || lo) + 1 : 0;
      var P = [['Сегодня', 0, 0], ['Вчера', 1, 1], ['7 дней', 6, 0], ['14 дней', 13, 0], ['30 дней', 29, 0]].filter(function (x) { return dAdd(today, -x[1]) >= minD; });
      el.innerHTML = '<div class="cal-pre">' + P.map(function (x) { return '<button type="button" data-cp="' + x[1] + ':' + x[2] + '">' + x[0] + '</button>'; }).join('') + '</div>' +
        '<div class="cal-h"><button type="button" data-cm="-1"' + (prevOk ? '' : ' disabled') + '>‹</button><b>' + MN[mo - 1] + ' ' + y + '</b><button type="button" data-cm="1"' + (nextOk ? '' : ' disabled') + '>›</button></div>' +
        '<div class="cal-w"><span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Вс</span></div><div class="cal-g">' + g + '</div>' +
        '<div class="cal-f"><span>' + (lo ? dShort(lo) + (hi && hi !== lo ? ' - ' + dShort(hi) : '') + ' · ' + n + ' ' + plu(n, 'день', 'дня', 'дней') : 'выберите начало и конец') + '</span>' +
        '<button type="button" class="cal-go" data-cgo="1"' + (lo ? '' : ' disabled') + '>Показать</button></div>';
    }
    function place() {
      var b = btn.getBoundingClientRect(), w = el.offsetWidth, hh = el.offsetHeight, W = window.innerWidth, Hh = window.innerHeight;
      var x = Math.max(8, Math.min(W - w - 8, b.right - w)), yy = b.bottom + 8; if (yy + hh > Hh - 8) yy = Math.max(8, b.top - hh - 8);
      el.style.left = x + 'px'; el.style.top = yy + 'px'; el.style.transformOrigin = (b.right - x) + 'px ' + (yy > b.top ? '0' : '100%');
    }
    function apply() {
      var lo = st.a, hi = st.b || st.a; if (!lo) return; if (hi < lo) { var t = lo; lo = hi; hi = t; }
      RANGE[k] = { from: lo, to: hi }; calClose(); if (CAL_APPLY[k]) CAL_APPLY[k](RANGE[k]); render();
    }
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      var t = e.target.closest('button'); if (!t || t.disabled) return;
      if (t.hasAttribute('data-cd')) { var d0 = t.getAttribute('data-cd'); if (!st.a || st.b) { st.a = d0; st.b = null; } else { st.b = d0; if (st.b < st.a) { var x = st.a; st.a = st.b; st.b = x; } } draw(); }
      else if (t.hasAttribute('data-cm')) { var dm = +t.getAttribute('data-cm'), yy = +st.m.slice(0, 4), mm = +st.m.slice(5, 7) + dm; if (mm < 1) { mm = 12; yy--; } if (mm > 12) { mm = 1; yy++; } st.m = yy + '-' + (mm < 10 ? '0' : '') + mm; draw(); }
      else if (t.hasAttribute('data-cp')) { var pp = t.getAttribute('data-cp').split(':'); st.a = dAdd(today, -+pp[0]); st.b = dAdd(today, -+pp[1]); st.m = st.b.slice(0, 7); draw(); apply(); }
      else if (t.hasAttribute('data-cgo')) apply();
    });
    el.addEventListener('mouseover', function (e) { var t = e.target.closest && e.target.closest('[data-cd]'); if (t && st.a && !st.b && st.hov !== t.getAttribute('data-cd')) { st.hov = t.getAttribute('data-cd'); draw(); } });
    draw(); document.body.appendChild(el); place(); void el.offsetWidth; el.classList.add('is-on');
  }
  document.addEventListener('click', function (e) {
    var x = e.target.closest && e.target.closest('[data-calx]');
    if (x && sh && sh.contains(x)) { e.stopPropagation(); var k = x.getAttribute('data-calx'); delete RANGE[k]; calClose(); if (CAL_APPLY[k]) CAL_APPLY[k](null); render(); return; }
    var b = e.target.closest && e.target.closest('[data-calk]');
    if (b && sh && sh.contains(b)) { calOpen(b, b.getAttribute('data-calk')); return; }
    if (calEl && !(e.target.closest && e.target.closest('.cal-pop'))) calClose();
  });
  // 01.10 21:03 (владелец: «календарик при выборе даты "до" примитивный и дешёвый»): свой календарь на одну дату - тот же вид, что
  // у периода: месяц сеткой, ‹ › по месяцам и « » по годам, быстрые «+1 мес / +3 / +6 / +1 год / +2 года» от базы, выбор - нажатием
  function calPick(anchor, o) {
    if (calEl && calEl.__a === anchor) { calClose(); return; }
    calClose();
    var el = document.createElement('div'); el.className = 'cal-pop cal-one'; el.__a = anchor; calEl = el;
    var st = { m: (o.value || o.min).slice(0, 7) }, MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    var mAdd = function (m, n) { var y = +m.slice(0, 4), mm = +m.slice(5, 7) - 1 + n; y += Math.floor(mm / 12); mm = ((mm % 12) + 12) % 12; return y + '-' + (mm < 9 ? '0' : '') + (mm + 1); };
    var addM = function (d, n) { var t = new Date(Date.parse(d + 'T12:00:00Z')); t.setUTCMonth(t.getUTCMonth() + n); return t.toISOString().slice(0, 10); };
    function draw() {
      var y = +st.m.slice(0, 4), mo = +st.m.slice(5, 7), wd = (new Date(Date.parse(st.m + '-01T12:00:00Z')).getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, mo, 0)).getUTCDate(), g = '', today = mskToday();
      for (var i = 0; i < wd; i++) g += '<i></i>';
      for (var dd = 1; dd <= dim; dd++) {
        var ds = st.m + '-' + (dd < 10 ? '0' : '') + dd, off = ds < o.min || ds > o.max;
        g += '<button type="button" data-cd="' + ds + '"' + (off ? ' disabled' : '') + ' class="' + (ds === o.value ? 'is-a' : '') + (ds === today ? ' is-t' : '') + (o.base && ds <= o.base && ds >= today ? ' is-in' : '') + '">' + dd + '</button>';
      }
      var P = (o.presets || []).filter(function (x) { var d = addM(o.base || o.min, x[1]); return d <= o.max; });
      el.innerHTML = (P.length ? '<div class="cal-pre">' + P.map(function (x) { return '<button type="button" data-cpm="' + x[1] + '">' + x[0] + '</button>'; }).join('') + '</div>' : '') +
        '<div class="cal-h"><span><button type="button" data-cm="-12"' + (mAdd(st.m, -12) >= o.min.slice(0, 7) ? '' : ' disabled') + '>«</button><button type="button" data-cm="-1"' + (st.m > o.min.slice(0, 7) ? '' : ' disabled') + '>‹</button></span>' +
        '<b>' + MN[mo - 1] + ' ' + y + '</b><span><button type="button" data-cm="1"' + (st.m < o.max.slice(0, 7) ? '' : ' disabled') + '>›</button><button type="button" data-cm="12"' + (mAdd(st.m, 12) <= o.max.slice(0, 7) ? '' : ' disabled') + '>»</button></span></div>' +
        '<div class="cal-w"><span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Вс</span></div><div class="cal-g">' + g + '</div>' +
        (o.base ? '<div class="cal-f"><span><i class="cal-lg"></i>сейчас доступ до ' + dShort(o.base) + '.' + o.base.slice(0, 4) + '</span></div>' : '');
    }
    function place() {
      var b = anchor.getBoundingClientRect(), w = el.offsetWidth, hh = el.offsetHeight, W = window.innerWidth, Hh = window.innerHeight;
      var x = Math.max(8, Math.min(W - w - 8, b.left + b.width / 2 - w / 2)), yy = b.bottom + 8; if (yy + hh > Hh - 8) yy = Math.max(8, b.top - hh - 8);
      el.style.left = x + 'px'; el.style.top = yy + 'px'; el.style.transformOrigin = '50% ' + (yy > b.top ? '0' : '100%');
    }
    function pick(d) { o.value = d; if (o.onPick) o.onPick(d); calClose(); }
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      var t = e.target.closest('button'); if (!t || t.disabled) return;
      if (t.hasAttribute('data-cd')) pick(t.getAttribute('data-cd'));
      else if (t.hasAttribute('data-cm')) { st.m = mAdd(st.m, +t.getAttribute('data-cm')); if (st.m < o.min.slice(0, 7)) st.m = o.min.slice(0, 7); if (st.m > o.max.slice(0, 7)) st.m = o.max.slice(0, 7); draw(); }
      else if (t.hasAttribute('data-cpm')) pick(addM(o.base || o.min, +t.getAttribute('data-cpm')));
    });
    draw(); document.body.appendChild(el); place(); void el.offsetWidth; el.classList.add('is-on');
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') calClose(); });
  document.addEventListener('scroll', function (e) { if (calEl && !(e.target && e.target.closest && e.target.closest('.cal-pop'))) calClose(); }, true);
  function rngSync(r) {
    var k = r.getAttribute('data-rngk'), d = +r.value;
    document.querySelectorAll('[data-rngk="' + k + '"]').forEach(function (x) {
      if (x !== r) x.value = d;
      var w = x.parentNode; w.style.setProperty('--p', rngP(d, +x.min, +x.max).toFixed(4)); w.querySelector('.rng-b').textContent = rngTxt(d, k);
    });
    return d;
  }
  // 01.10 20:22 (владелец: «везде при прокрутке полосы информация меняется максимально быстро»): пока палец/мышь на полосе,
  // данные за новый период грузятся сразу (с паузой 120 мс и памятью ответов), а экран обновляется ВОКРУГ полосы -
  // сама полоса не перерисовывается и не теряет палец (rngPatch).
  var RNG_DRAG = '', rngDebT = {};
  document.addEventListener('input', function (e) {
    var r = e.target; if (!r || !r.hasAttribute || !r.hasAttribute('data-rngk')) return;
    var d = rngSync(r), k = r.getAttribute('data-rngk'); RNG_DRAG = k;
    // 01.10 21:46 (владелец: «при сдвиге полосы страница уезжает вверх»): на коротком периоде блоки становятся ниже, окно
    // укорачивается и прокрутка прыгает. Пока тянете - высота содержимого не уменьшается; отпустили - плавно отпускаем
    var bdy = sh && sh.querySelector('#adm-body'); if (bdy && !bdy.__lockH) { bdy.__lockH = 1; bdy.style.minHeight = bdy.offsetHeight + 'px'; }
    if (RANGE[k]) { delete RANGE[k]; var rw = r.closest('.rng-row'); if (rw) rw.classList.remove('is-off'); if (CAL_APPLY[k]) CAL_APPLY[k](null, true); }
    if (RNG_LIVE[k]) { clearTimeout(rngDebT[k]); if (RNG_LIVE[k].now) RNG_LIVE[k](d); else rngDebT[k] = setTimeout(function () { RNG_LIVE[k](d); }, 120); }
  });
  document.addEventListener('change', function (e) {
    var r = e.target; if (!r || !r.hasAttribute || !r.hasAttribute('data-rngk')) return;
    var k = r.getAttribute('data-rngk'); clearTimeout(rngDebT[k]); RNG_DRAG = ''; if (RNG_SET[k]) RNG_SET[k](+r.value);
    rngUnlock();
  });
  function rngUnlock() {
    var bdy = sh && sh.querySelector('#adm-body'); if (!bdy || !bdy.__lockH) return;
    setTimeout(function () { if (RNG_DRAG) return; bdy.__lockH = 0; bdy.style.minHeight = ''; }, 1200);   // пока догружаются данные - высота держится
  }
  ['pointerup', 'touchend', 'touchcancel'].forEach(function (ev) { document.addEventListener(ev, function () { if (RNG_DRAG) setTimeout(function () { RNG_DRAG = ''; rngUnlock(); }, 400); }, { passive: true }); });
  // 01.10 20:39 (владелец: «панель дёргается - пусть обновляется только то, что появилось, а не каждый раз по новой»):
  // вместо замены всего экрана (innerHTML) - сверка с новым видом: одинаковые узлы остаются на месте (не мигают, не
  // проигрывают анимацию появления, не сбрасывают прокрутку, раскрытые блоки и фокус), меняются только изменившиеся
  // тексты, атрибуты и элементы. Полоса, которую сейчас тянут, и поле с фокусом не трогаются.
  var lastHtml = new WeakMap();
  function morphAttrs(a, b) {
    if (a === document.activeElement && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    if (a.hasAttribute && a.hasAttribute('data-rngk') && RNG_DRAG === a.getAttribute('data-rngk')) return;
    var i, at;
    for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i]; if (!b.hasAttribute(at.name)) a.removeAttribute(at.name); }
    for (i = 0; i < b.attributes.length; i++) { at = b.attributes[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
    if ((a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.value !== b.value) a.value = b.value;   // полоса, которую тянут, отсечена выше
  }
  function morphKids(a, b) {
    var ac = a.childNodes, bc = Array.prototype.slice.call(b.childNodes), i;
    for (i = 0; i < bc.length; i++) {
      var x = ac[i], y = bc[i];
      if (!x) { a.appendChild(y); continue; }
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && x.id !== y.id)) { a.replaceChild(y, x); continue; }
      if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      if (x.nodeType === 1) { morphAttrs(x, y); if (x.isEqualNode && x.isEqualNode(y)) continue; morphKids(x, y); }
    }
    while (a.childNodes.length > bc.length) a.removeChild(a.lastChild);
  }
  function rngPatch(box, html) {
    if (lastHtml.get(box) === html && box.childNodes.length) return;   // ничего не поменялось - экран не трогаем
    lastHtml.set(box, html);
    if (!box.childNodes.length) { box.innerHTML = html; return; }
    var tmp = document.createElement('div'); tmp.innerHTML = html;
    morphKids(box, tmp);
  }
  // ответы для полос - в памяти на 90 с: вернулись к прошлому значению - мгновенно
  var RCACHE = {};
  function rget(u) {
    var c = RCACHE[u]; if (c && Date.now() - c.t < 90000) return c.p;
    var p = fetch(u, { headers: H, cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); });
    RCACHE[u] = { t: Date.now(), p: p }; p.catch(function () { delete RCACHE[u]; });
    return p;
  }
  function perTxt(h) { return h <= 24 ? 'за 24ч' : 'за ' + Math.round(h / 24) + ' дн'; }
  // 01.10 16:15 (владелец): вместо кнопок 24ч/3 дня/7 дн - ползунок от 1 до 30 дней; график меняется прямо при прокрутке
  var PX_OPEN = {}, PX_D = 7, phistT = 0, phistBusy = false;
  var PX_COL = { traffic: '#e3bd62', people: '#8fb6ff', success: '#4fd08a', stable: '#8fb6ff', cut16: '#f0b43a', ping: '#7fd6e6', down: '#e3bd62', affected: '#ef6b5b', incidents: '#ef6b5b' };
  var PX_WAVG = { success: 1, stable: 1, cut16: 1, ping: 1, down: 1 };   // средние - с весом по числу замеров
  function loadPhist() {
    if (phistBusy || (data.phist && Date.now() - phistT < 600000)) return;
    phistBusy = true;
    fetch('/api/admin/pulse/history?hours=720', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (d) { phistBusy = false; if (d) { data.phist = d; phistT = Date.now(); } else if (!data.phist) data.phist = null; tilesRefresh(); if (tab === 'srv') render(); });
  }
  function pxAgg(k, rs) {   // несколько часов в один столбик
    var xs = rs.filter(function (r) { return r[k] != null; }); if (!xs.length) return null;
    if (k === 'incidents' || k === 'traffic') return xs.reduce(function (a, r) { return a + r[k]; }, 0);
    if (k === 'affected') return Math.max.apply(null, xs.map(function (r) { return r[k]; }));
    var w = 0, sum = 0; xs.forEach(function (r) { var q = PX_WAVG[k] ? Math.max(1, r.n || 0) : 1; w += q; sum += r[k] * q; });
    var v = sum / w; return k === 'ping' ? Math.round(v) : Math.round(v * 1000) / 1000;
  }
  // лимиты трафика серверов в месяц (сервер: pulse.traffic_limits; задаются в .env, при переезде меняются там же)
  function limitsHtml() {
    var L = (data.pulse && data.pulse.traffic_limits) || []; if (!L.length) return '';
    var srv = ((data.servers || []).map(srvKey)).filter(function (n) { return !L.some(function (x) { return x.server === n; }); });
    var mEnd = L[0].month_end ? new Date((L[0].month_end - 1) * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Moscow' }) : '';
    return '<div class="tl-box"><small class="tl-h">Лимит трафика в месяц</small>' + L.map(function (x) {
      var p = Math.min(1, x.pct || 0), f = Math.min(1, x.fpct || 0), c = (x.fpct || 0) >= 0.9 ? 'is-bad' : (x.fpct || 0) >= 0.7 ? 'is-warn' : 'is-ok';
      return '<div class="tl-row ' + c + '"><div class="tl-t"><b>' + esc(x.server) + '</b><span>' + fmtGb(x.used_gb) + ' из ' + fmtGb(x.limit_gb) + '</span></div>' +
        '<div class="tl-bar"><i class="tl-f" style="width:' + (f * 100).toFixed(1) + '%"></i><i class="tl-u" style="width:' + (p * 100).toFixed(1) + '%"></i></div>' +
        '<small>прогноз к ' + mEnd + ': <b>' + fmtGb(x.forecast_gb) + '</b> (' + Math.round((x.fpct || 0) * 100) + '%) · сейчас ' + fmtGb(x.rate_gb_day) + ' в день' +
        (x.over_usd_tb != null ? (x.over_usd > 0 ? ' · перерасход ≈ <b>$' + String(x.over_usd).replace('.', ',') + '</b>' : '') + ' ($' + String(x.over_usd_tb).replace('.', ',') + ' за ТБ сверх, скорость не режут)' : '') + '</small></div>';
    }).join('') + (srv.length ? '<small class="tl-free">' + esc(srv.join(', ')) + ' - без лимита</small>' : '') + '</div>';
  }
  var PX_SRV = '';
  function pxChart(t) {
    var k = t[0];
    if (data.phist === undefined || (phistBusy && !data.phist)) return '<div class="ax-skel"><i></i><i></i></div>';
    if (!data.phist) return '<small class="dg-note">История пока не загрузилась - откройте ещё раз через минуту.</small>';
    var PXD = RANGE.px ? dDiff(RANGE.px.from, RANGE.px.to) + 1 : PX_D, rS = rStart('px'), rE = rEnd('px');
    var raw = (data.phist.rows || []).filter(function (r) { return !RANGE.px || (r.ts >= rS && r.ts < rE); }).slice(RANGE.px ? 0 : -PX_D * 24), st = Math.max(1, Math.ceil(raw.length / 180)), grp = [];
    // 01.10 17:11 (владелец): мини-кнопки «Оба / NL-1 / NL-2» у пинга и трафика - смотреть сервер отдельно, без наложения
    var chips = '', sk = k === 'ping' ? 'pingsrv' : k === 'traffic' ? 'tsrv' : '';
    if (sk) {
      var names = []; raw.forEach(function (r) { Object.keys(r[sk] || {}).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); }); names.sort();
      if (names.length > 1) {
        if (PX_SRV && names.indexOf(PX_SRV) < 0) PX_SRV = '';
        chips = '<div class="px-srvc">' + [''].concat(names).map(function (n) { return '<button type="button" class="' + (PX_SRV === n ? 'is-on' : '') + '" data-pxsrv="' + esc(n) + '">' + (n || 'Оба') + '</button>'; }).join('') + '</div>';
        if (PX_SRV) raw = raw.map(function (r) { var o = Object.assign({}, r); o[k] = (r[sk] || {})[PX_SRV]; if (o[k] === undefined) o[k] = null; o[sk] = null; return o; });
      }
    }
    var byDay = k === 'traffic' && PXD > 1;   // 01.10 16:52 (владелец): трафик - сколько расходуется в день: столбик = сутки по Москве
    if (byDay) { var dk = function (r) { return new Date((r.ts + 3 * 3600) * 1000).toISOString().slice(0, 10); }; raw.forEach(function (r) { var l = grp[grp.length - 1]; if (l && dk(l[0]) === dk(r)) l.push(r); else grp.push([r]); }); }
    else for (var e = raw.length; e > 0; e -= st) grp.unshift(raw.slice(Math.max(0, e - st), e));   // столбики выровнены по текущему часу
    var lvl = k === 'success' || k === 'stable';   // 01.10 16:32: цвет по уровню - 90%+ зелёный, 70-90% жёлтый, ниже - красный
    var vals = grp.map(function (g) { var v = pxAgg(k, g); return [v == null ? 0 : v, lvl && v != null ? (v >= 0.9 ? '#4fd08a' : v >= 0.7 ? '#f0b43a' : '#ef6b5b') : (PX_COL[k] || '#f3d58a')]; });
    // мало замеров - столбик бледный: цифре верить меньше
    var nOf = function (g) { return g.reduce(function (a, r) { return a + (r.n || 0); }, 0); };
    var op = null;   // 01.10 17:13 (владелец: «что значит другим цветом?») - бледные столбики «мало замеров» убраны, путали
    var t0 = grp.length ? grp[0][0].ts : 0, gEnd = grp.length ? grp[grp.length - 1][grp[grp.length - 1].length - 1].ts + 3600 : 0, mk = {};
    (data.phist.marks || []).forEach(function (m) {
      if (m.ts < t0 || m.ts >= gEnd) return;
      for (var i = 0; i < grp.length; i++) { var a = grp[i][0].ts, b = grp[i][grp[i].length - 1].ts + 3600; if (m.ts >= a && m.ts < b) { (mk[i] = mk[i] || []).push(hhm(m.ts) + ' ' + m.text); break; } }
    });
    var marks = Object.keys(mk).map(function (i) { var l = mk[i]; return { i: +i, tip: '🔧 ' + l.slice(0, 3).join('\n🔧 ') + (l.length > 3 ? '\n…ещё ' + (l.length - 3) : '') }; });
    var labs = grp.map(function (g) { return byDay ? new Date(g[0].ts * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Moscow' }) : PXD > 1 ? new Date(g[0].ts * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Moscow' }) : hhm(g[0].ts); });
    var tips = grp.map(function (g) {
      var n = nOf(g), ppl = Math.max.apply(null, g.map(function (r) { return r.people || 0; }).concat([0])), tl = dmh(g[0].ts) + (g.length > 1 ? '-' + hhm(g[g.length - 1].ts + 3600) : '');
      if (k === 'traffic') {
        var by = {}; g.forEach(function (r) { var o = r.tsrv || {}; Object.keys(o).forEach(function (n) { by[n] = (by[n] || 0) + o[n]; }); });
        var sp = Object.keys(by).sort().map(function (n) { return n + ' ' + fmtGb(by[n]); }).join(' · ');
        return (byDay ? new Date(g[0].ts * 1000).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Moscow' }) + (g === grp[grp.length - 1] ? ' (сегодня, до ' + hhm(g[g.length - 1].ts + 3600) + ')' : '') : tl) + (sp ? '\n' + sp : '') + '\n';
      }
      if (k === 'people') return tl;
      if (k !== 'success') return tl + (n ? ' (замеров ' + n + ')' : '');
      return tl + (ppl ? ' · людей ' + ppl : '') + (n ? ' · замеров ' + n : '') + '\n';   // 01.10 16:51: без имён - общая картина по всем
    });
    // 01.10 16:58 (владелец): трафик по серверам - снизу второй сервер, сверху первый; ниже - лимиты в месяц
    var SRVN = [], stackB = null;
    if (k === 'traffic') {
      raw.forEach(function (r) { Object.keys(r.tsrv || {}).forEach(function (n) { if (SRVN.indexOf(n) < 0) SRVN.push(n); }); }); SRVN.sort();
      if (SRVN.length > 1) {
        vals.forEach(function (v) { v[1] = '#e3bd62'; });
        stackB = grp.map(function (g) { return g.reduce(function (a, r) { var o = r.tsrv || {}; return a + SRVN.slice(1).reduce(function (b, n) { return b + (o[n] || 0); }, 0); }, 0); });
      }
    }
    var pair = null, pairCol = '#c89bff';
    if (k === 'ping') {   // 01.10 17:04 (владелец): пинг по двум серверам - столбики рядом
      raw.forEach(function (r) { Object.keys(r.pingsrv || {}).forEach(function (n) { if (SRVN.indexOf(n) < 0) SRVN.push(n); }); }); SRVN.sort();
      if (SRVN.length > 1) {
        var avgS = function (g, n) { var xs = g.map(function (r) { return (r.pingsrv || {})[n]; }).filter(function (v) { return v != null; }); return xs.length ? Math.round(xs.reduce(function (a, b) { return a + b; }, 0) / xs.length) : null; };
        vals = grp.map(function (g) { var v = avgS(g, SRVN[0]); return [v == null ? 0 : v, '#7fd6e6']; });
        pair = grp.map(function (g) { return avgS(g, SRVN[1]); });
        tips = grp.map(function (g, i) { return tips[i].replace(/ \(замеров \d+\)$/, '') + '\n' + SRVN[0] + ' ' + fmtMs(avgS(g, SRVN[0])) + ' · ' + SRVN[1] + ' ' + fmtMs(pair[i]); });
      }
    }
    if (chips && PX_SRV) { var sc = PX_SRV === names[0] ? (k === 'ping' ? '#7fd6e6' : '#e3bd62') : (k === 'ping' ? '#c89bff' : '#8fb6ff'); vals.forEach(function (v) { v[1] = sc; }); }
    var h = chips + cols(vals, labs, { h: 140, fmt: t[2], vfmt: t[2], maxLab: 7, tipLab: tips, op: pair ? null : op, goal: lvl ? 0.9 : null, marks: [], stackB: stackB, stackCol: '#8fb6ff', pair: pair, pairCol: pairCol, tipFull: !!pair });
    if (pair) h += '<div class="ax-leg"><span><i style="background:#7fd6e6"></i>' + esc(SRVN[0]) + '</span><span><i style="background:' + pairCol + '"></i>' + esc(SRVN[1]) + '</span></div>';
    if (stackB) h += '<div class="ax-leg"><span><i style="background:#e3bd62"></i>' + esc(SRVN[0]) + '</span><span><i style="background:#8fb6ff"></i>' + esc(SRVN.slice(1).join(' + ')) + '</span></div>';   // 01.10 16:51 (владелец): отметок изменений на графиках нет - только статистика связи у людей   // 01.10 16:43 (владелец): отметки изменений - только на успехе, на остальных графиках только сами цифры
    // 01.10 16:33 (владелец: «мин/макс/часов с данными - вообще нужно?»): вместо них - среднее, худший час (когда) и часы ниже цели.
    // Худший час - только среди часов с 10+ замерами: 1-2 проверки одного человека не авария.
    if (k === 'traffic') {   // 01.10 16:52: в среднем за сутки (или за час), всего за период, больше всего
      var tv = vals.map(function (v) { return v[0]; }), full = byDay ? tv.filter(function (v, i) { return grp[i].length === 24 && i < grp.length - 1 && grp[i].every(function (r) { return r.traffic != null; }); }) : tv,   // 16:54: дни без данных и неполные - не в среднем   // среднее - только по полным суткам
        tot = raw.reduce(function (a, r) { return a + (r.traffic || 0); }, 0);
      var mxi = 0; tv.forEach(function (v, i) { if (v > tv[mxi]) mxi = i; });
      if (!tot) return h + '<small class="dg-note">За этот период данных о трафике нет.</small>';
      var avg = (full.length ? full : tv).reduce(function (a, b) { return a + b; }, 0) / Math.max(1, (full.length ? full : tv).length);
      return h + '<div class="px-stat px-stat3"><span><b>' + fmtGb(avg) + '</b><small>' + (byDay ? 'в среднем в день' : 'в среднем за час') + '</small></span>' +
        '<span><b>' + fmtGb(tot) + '</b><small>всего за ' + rngTxt(PXD) + '</small></span>' +
        '<span><b>' + fmtGb(tv[mxi]) + '</b><small>больше всего · ' + labs[mxi] + '</small></span></div>' + limitsHtml();
    }
    var xs = raw.filter(function (r) { return r[k] != null; });
    if (xs.length) {
      var av = k === 'incidents' || k === 'affected' ? xs.reduce(function (a, r) { return a + r[k]; }, 0) / xs.length : pxAgg(k, raw);
      var good = t[3] === 'up', sure = xs.filter(function (r) { return (r.n || 0) >= 10; }), pool = sure.length ? sure : xs;
      var worst = pool.reduce(function (w, r) { return w == null || (good ? r[k] < w[k] : r[k] > w[k]) ? r : w; }, null);
      // 01.10 17:12 (владелец: «что такое 25 часов?»): «из скольких» - часы с 10+ замерами, в которых успех ниже 90% (жёлтые и красные столбики)
      var cnt = xs.filter(function (r) { return (r.n || 0) >= 10; });
      // 01.10 17:14 (владелец: «как профессионально»): выполнение цели (SLO) - доля часов, где успех был не ниже 90%
      var okH = cnt.filter(function (r) { return r[k] >= 0.9; }).length;
      var third = lvl ? '<span><b>' + (cnt.length ? Math.round(okH * 100 / cnt.length) + '%' : '—') + '</b><small>часов в норме · ' + okH + ' из ' + cnt.length + '</small></span>'
        : '<span><b>' + t[2](pool.reduce(function (w, r) { return w == null || (good ? r[k] > w[k] : r[k] < w[k]) ? r : w; }, null)[k]) + '</b><small>лучший час</small></span>';
      h += '<div class="px-stat px-stat3"><span><b>' + t[2](av) + '</b><small>' + (lvl ? 'среднее по часам' : 'среднее') + '</small></span>' +
        '<span><b>' + t[2](worst[k]) + '</b><small>худший · ' + dmh(worst.ts) + '</small></span>' + third + '</div>';
    } else h += '<small class="dg-note">За этот период данных нет.</small>';
    return h;
  }
  function pxFill(bx, t, live) {   // ползунок рисуется один раз, при прокрутке меняется только график
    if (!bx.querySelector('[data-rngk]')) { bx.innerHTML = rngRow('px', PX_D, 1, 30) + '<div class="px-ch" data-pxc></div>'; }
    var c = bx.querySelector('[data-pxc]'), bh = pxChart(t);
    c.classList.toggle('px-live', !!live);
    if (c.__h !== bh) { c.innerHTML = bh; c.__h = bh; }
  }
  CAL_APPLY.px = function () {
    setTimeout(function () { TILES.forEach(function (t) { var bx = sh && sh.querySelector('[data-pxb="' + t[0] + '"]'); if (!bx || !PX_OPEN[t[0]]) return;
      var row = bx.querySelector('.rng-row'); if (row) row.outerHTML = rngRow('px', PX_D, 1, 30); pxFill(bx, t, true); }); }, 0);
  };
  RNG_LIVE.px = function (d) {   // «Пульс»: график меняется прямо при прокрутке (история уже загружена на 30 дней)
    PX_D = d;
    TILES.forEach(function (t) { var bx = sh && sh.querySelector('[data-pxb="' + t[0] + '"]'); if (bx && PX_OPEN[t[0]]) pxFill(bx, t, true); });
  };
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('[data-pxsrv]'); if (!c || !sh || !sh.contains(c)) return;
    PX_SRV = c.getAttribute('data-pxsrv'); tilesRefresh();
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pxopen]'); if (!b || !sh || !sh.contains(b)) return;
    var k = b.getAttribute('data-pxopen'), row = b.closest('.px-acc'); PX_OPEN[k] = !PX_OPEN[k];
    if (PX_OPEN[k]) { var bx = row.querySelector('[data-pxb]'); bx.innerHTML = ''; loadPhist(); tilesRefresh(); }
    row.classList.toggle('is-open', !!PX_OPEN[k]);
  });
  function flash(el) { if (!el) return; el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash'); setTimeout(function () { el.classList.remove('is-flash'); }, FLASH_MS); }
  function tickAdd(text) {
    TICK.unshift({ t: hm(Date.now() / 1000), text: text }); TICK = TICK.slice(0, 6);
    var el = sh && sh.querySelector('#px-ticker'); if (!el) return;
    el.hidden = false; el.innerHTML = '<small class="px-tk-h">Изменения в прямом эфире</small>' + TICK.map(function (x, i) { return '<div class="px-tk' + (i ? '' : ' is-new') + '"><small>' + x.t + '</small><span>' + x.text + '</span></div>'; }).join('');
  }
  function journeyGroups(rows) {
    var groups = new Map();
    rows.forEach(function (r) {
      var key = r.record || r.attempt;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    });
    return Array.from(groups.values()).map(function (events) {
      events.sort(function (a,b) { return b.ts-a.ts || b.tried-a.tried; });
      return { last: events[0], events: events };
    }).sort(function (a,b) { return b.last.ts-a.last.ts; });
  }
  function journeyPanel(root) {
    var box = root.querySelector('#owner-flow');
    if (!box) return;
    if (!box.firstChild) {
      box.innerHTML = '<style>#owner-flow{margin:14px 0;padding:14px;border:1px solid #79603877;border-radius:20px;background:#12110f;color:#faf6ee;font-size:14px;line-height:1.45;font-family:inherit;text-align:left}#owner-flow nav{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}#owner-flow :is(input,button,select){background:#211f19;color:#ffda90;border:1px solid #544429;border-radius:11px;padding:9px;font:inherit;min-width:0}#owner-flow button{cursor:pointer}#owner-flow input{flex:1;width:100px;color:white}#owner-flow summary{cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 0}#owner-flow details{border-top:1px solid #ffffff17}#owner-flow small{color:#bdb7aa;display:block;font-size:12px}#owner-flow article{margin:0 0 12px 5px;padding:0 10px;border-left:2px solid #dab16a;overflow-wrap:anywhere}#owner-flow strong{font-size:18px}#owner-flow [data-result]{max-height:390px;overflow:auto}#owner-flow summary b{text-align:right;font-size:13px}</style>' +
        '<strong>Центр подключений</strong><small data-asof></small><nav><button data-paths>Операторы и протоколы</button><button data-goto="srv">Серверы</button><button data-goto="brain">MOZG</button><button data-goto="ads">Доход</button></nav>' +
        '<nav><select data-source aria-label="Журнал"><option value="recovery">Переподключения</option><option value="native">Результаты устройств</option></select></nav><nav><input type="search" aria-label="Найти подключение" placeholder="Протокол, ОС или ID"><select aria-label="Исход"><option value="">Все</option><option value="failed">Сбои</option><option value="connected">Успех</option><option value="retry">Повторы</option><option value="stop">Остановки</option></select></nav><small data-count></small><div data-result></div>';
      box.querySelector('[data-paths]').onclick = function () { SRV_SUB = 'paths'; goTab('srv'); };
      box.querySelector('[data-source]').onchange = function () { box.querySelector('[aria-label="Исход"]').value = ''; journeyPanel(root); };
      box.querySelector('input').oninput = box.querySelector('[aria-label="Исход"]').onchange = function () { journeyPanel(root); };
    }
    var native = box.querySelector('[data-source]').value === 'native';
    box.querySelector('option[value="retry"]').disabled = native;
    var p = data.pulse || {}, rows = native ? p.native_results : p.journeys, list = box.querySelector('[data-result]');
    box.querySelector('[data-asof]').textContent = 'Выборка за 24 ч · до ' + (native ? 200 : 400) + ' событий' + (p.ts ? ' · срез ' + hm(p.ts) : '');
    var q = box.querySelector('input').value.trim().toLowerCase(), f = box.querySelector('[aria-label="Исход"]').value;
    var labels = {timeout:'Тайм-аут',connected:'Подключено',failed:'Сбой',unavailable:'Нет ответа',cancelled:'Отменено',stopped:'Остановлено'};
    var why = {config:'Этап настройки',tunnel:'Этап запуска туннеля',handshake:'Установка соединения',dns:'Поиск адреса',control_unavailable:'Сервис управления не ответил',path_failed:'Ошибка маршрута',path_unavailable:'Маршрут недоступен',choice_changed:'Изменён выбор',cooldown:'Пауза восстановления'};
    function protocol(k) { return k === 'hy2' ? 'Hysteria 2' : k === 'unknown' ? 'Не определён' : k.toUpperCase(); }
    function duration(e) { return e.elapsed == null ? 'время неизвестно' : (e.elapsed/1000).toLocaleString('ru-RU') + ' с'; }
    var groups = journeyGroups(rows || []).filter(function (g) {
      var e = g.last;
      return (!f || (f === 'failed' && e.outcome === 'timeout') || (f === 'retry' ? e.tried > 1 : f === 'stop' ? /^(stopped|cancelled)$/.test(e.outcome) : e.outcome === f)) &&
        g.events.some(function (r) { return [r.attempt,r.client,r.actual,r.requested,protocol(r.actual),protocol(r.requested)].join(' ').toLowerCase().includes(q); });
    });
    box.querySelector('[data-count]').textContent = !rows ? 'Журнал недоступен' : (native ? 'Результатов · ' : 'Цепочек · ') + groups.length + (rows.length === (native ? 200 : 400) ? ' · история может быть неполной' : '');
    var html = groups.map(function (g) {
      var e = g.last, ok = e.outcome === 'connected';
      return '<details data-id="'+esc(e.record || e.attempt)+'"><summary><span>'+esc(protocol(e.requested))+(e.actual !== e.requested ? ' → '+esc(protocol(e.actual)) : '')+'<small>'+hm(e.ts)+' · '+esc(e.client || 'ОС неизвестна')+'</small></span><b style="color:'+(ok?'#73dbac':e.outcome==='failed'?'#ff9b76':'#dec89c')+'">'+esc(labels[e.outcome])+'<small>'+duration(e)+'</small></b></summary><article><small>ID '+esc(e.attempt)+' · '+day(e.ts)+'</small>'+
      g.events.slice().reverse().map(function (r) { return '<div>'+(native ? '' : '№ '+r.tried+' · ')+esc(protocol(r.actual))+' · '+esc(labels[r.outcome])+'</div><small>От старта · '+duration(r)+(why[r.reason] ? ' · '+esc(why[r.reason]) : '')+'</small>'; }).join('')+
      (!ok && !why[e.reason] ? 'Причина в журнале не указана.' : '')+'</article></details>';
    }).join('');
    if (list.__html !== html) {
      var open = Array.from(list.querySelectorAll('details[open]'), function (d) { return d.dataset.id; }), top = list.scrollTop;
      list.innerHTML = list.__html = html;
      list.querySelectorAll('details').forEach(function (d) { d.open = open.includes(d.dataset.id); });
      list.scrollTop = top;
    }
  }
  function pulseSkeleton() {
    return '<div id="px-verdict" class="px-verdict"></div><div id="px-hb" class="px-hb"></div><div id="px-tiles" class="px-tiles"></div>' +
      '<div id="px-att"></div><section id="owner-flow"></section><div id="px-day"></div><div id="px-acts"></div>';
  }
  // 02.10 (владелец): обновление - только изменившиеся узлы (smooth.js insMorph), цифры перетекают
  function put(el, html) { if (!el) return; if (window.insMorph) window.insMorph(el, html); else el.innerHTML = html; }
  function setIf(root, sel, html) { var el = root.querySelector(sel); if (el && el.__h !== html) { el.__h = html; put(el, html); } }
  function tileRow(t, i) {
    return '<div class="ad-pl px-acc' + (PX_OPEN[t[0]] ? ' is-open' : '') + '" data-k="' + t[0] + '" style="--i:' + i + '"><button type="button" class="ad-ph" data-pxopen="' + t[0] + '"><span><b>' + t[1] + '</b><small data-lvs="' + t[0] + '"></small></span>' +
      '<svg class="px-spk" data-spk="' + t[0] + '" viewBox="0 0 60 22" preserveAspectRatio="none"></svg>' +
      '<em class="px-v" data-lv="' + t[0] + '">—</em><svg class="ad-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><div class="px-body"><div class="px-in" data-pxb="' + t[0] + '"></div></div></div>';
  }
  function tilesHtml(keys) { return TILES.filter(function (t) { return keys.indexOf(t[0]) >= 0; }).sort(function (a, b) { return keys.indexOf(a[0]) - keys.indexOf(b[0]); }).map(tileRow).join(''); }
  function spark(pts, col) {   // маленький график за 24 ч в строке показателя
    var v = (pts || []).map(function (x) { return x == null ? null : +x; }), xs = v.filter(function (x) { return x != null; }); if (xs.length < 2) return '';
    var mn = Math.min.apply(null, xs), mx = Math.max.apply(null, xs), r = mx - mn || 1, n = v.length, d = '', pen = false;
    v.forEach(function (x, i) { if (x == null) { pen = false; return; } var X = (i / (n - 1) * 58 + 1).toFixed(1), Y = (20 - (x - mn) / r * 17).toFixed(1); d += (pen ? 'L' : 'M') + X + ' ' + Y; pen = true; });
    return '<path d="' + d + '" stroke="' + col + '"/>';
  }
  function tilesFill(tl, keys, M, first) {
    if (!tl) return;
    if (!tl.children.length) tl.innerHTML = tilesHtml(keys);
    TILES.forEach(function (t) {
      var k = t[0]; if (keys.indexOf(k) < 0) return;
      var s = M.slo[k] || {}, v = s.v, el = tl.querySelector('[data-lv="' + k + '"]'), old = LV[k]; if (!el) return;
      if (first || old === undefined) { tween(el, v == null ? null : 0, v, t[2]); if (first) pulseT0 = Date.now(); }
      else if (v !== old && !(v == null && old == null)) { tween(el, old, v, t[2]); if (Date.now() - pulseT0 > 8000 && old != null && t[2](old) !== t[2](v)) flash(el.closest('.px-acc')); }
      else if (el.textContent === '—' && v != null) el.textContent = t[2](v);
      LV[k] = v;
      var sub = tl.querySelector('[data-lvs="' + k + '"]'), dl;
      if (v != null && s.prev != null && s.prev !== 0) { var up = v > s.prev, same = Math.abs(v - s.prev) / Math.abs(s.prev) < 0.03, good = t[3] === 'up' ? up : !up; dl = same ? '≈ как вчера' : '<i class="' + (good ? 'is-ok' : 'is-down') + '">' + (up ? '▲' : '▼') + ' вчера ' + t[2](s.prev) + '</i>'; }
      else if (k === 'ping' && s.p95 != null) dl = 'p95 ≈ ' + fmtMs(s.p95);
      else dl = v == null ? 'копится' : (t[4] || '');
      if (k === 'ping' && s.srv && Object.keys(s.srv).length > 1) dl = Object.keys(s.srv).sort().map(function (n) { return n + ' ' + fmtMs(s.srv[n]); }).join(' · ');   // 17:04: по серверам
      if (sub.__h !== dl) { sub.__h = dl; put(sub, dl); }
      var sp = tl.querySelector('[data-spk="' + k + '"]'), sh2 = spark(s.spark, PX_COL[k] || '#f3d58a'); if (sp && sp.__h !== sh2) { sp.innerHTML = sh2; sp.__h = sh2; }
      var bx = tl.querySelector('[data-pxb="' + k + '"]'); if (bx && PX_OPEN[k]) pxFill(bx, t, false);
    });
  }
  function tilesRefresh() {
    if (tab === 'home') pulseUpdate(false);

  }
  // ---- сердцебиение серверов: каждая проверка из РФ - удар (зелёный - быстро, жёлтый - с перебоями или медленно, красный - не ответил) ----
  function hbHtml() {
    var ss = (data.servers || []).filter(function (s) { return s.active; }); if (!ss.length) return '';
    var ext = (data.servers_ext || {}).servers || {};
    return ss.map(function (s, si) {
      var k = srvKey(s), sx = ext[k] || {}, snap = (data.snapshots || {})[k] || {}, on = (sx.online || {}).people, st = STATUS[s.status] || ['none', 'Нет данных'];
      var pts = (s.series || []).slice(-18), W = 300, base = 24, w = W / 18, x0 = W - pts.length * w, segs = '', full = 'M0 ' + base + 'L' + x0.toFixed(1) + ' ' + base;
      pts.forEach(function (p, i) {
        var x = x0 + i * w, ok = p.ok_ratio, bad = ok == null || ok < 0.5, warn = !bad && (ok < 1 || (p.ping_ms != null && p.ping_ms > 250));
        var amp = bad ? 0 : warn ? 9 : 17, cls = bad ? 'is-down' : warn ? 'is-warn' : 'is-ok';
        var d = bad ? 'M' + x.toFixed(1) + ' ' + (base + 4) + 'L' + (x + w).toFixed(1) + ' ' + (base + 4)
          : 'M' + x.toFixed(1) + ' ' + base + 'L' + (x + w * 0.34).toFixed(1) + ' ' + base + 'L' + (x + w * 0.42).toFixed(1) + ' ' + (base - 3) + 'L' + (x + w * 0.5).toFixed(1) + ' ' + (base - amp) +
            'L' + (x + w * 0.58).toFixed(1) + ' ' + (base + 5) + 'L' + (x + w * 0.66).toFixed(1) + ' ' + base + 'L' + (x + w).toFixed(1) + ' ' + base;
        segs += '<path class="hb-seg ' + cls + '" d="' + d + '"/>'; full += d.replace(/^M/, 'L');
      });
      var last = pts.length ? pts[pts.length - 1] : null, lc = !last || last.ok_ratio == null || last.ok_ratio < 0.5 ? 'is-down' : (last.ok_ratio < 1 ? 'is-warn' : 'is-ok');
      return '<button type="button" class="px-hbr" data-goto="srv" style="--i:' + si + '"><span class="px-hbn"><b>' + esc(k) + ' <i class="sv-dot sv-' + st[0] + '"></i></b><small>' + (s.ping_ms != null ? Math.round(s.ping_ms) + ' мс' : st[1]) + '</small></span>' +
        '<svg class="px-hbs" viewBox="0 0 ' + W + ' 32" preserveAspectRatio="none">' + segs + '<path class="hb-scan" d="' + full + '"/><circle class="hb-dot ' + lc + '" cx="' + (W - 1) + '" cy="' + base + '" r="2.6"/></svg>' +
        '<span class="px-hbv"><b>' + (on == null ? '—' : nn(on)) + '</b><small>' + (snap.mbps != null ? mbpsF(snap.mbps) : 'чел.') + '</small></span></button>';
    }).join('');
  }
  // «Требует внимания» и счётчик вкладки используют один полный список.
  function attItems(M) {
    var L = [], billing = {}, B = data.balances || {}, ab = B.aeza, vb = B.vdsina, now = Date.now() / 1000;
    var fresh = function (b) { return b && typeof b.ts === 'number' && Number.isFinite(b.ts) && b.ts > 0 && now - b.ts >= 0 && now - b.ts < 900; };
    if (ab) {
      billing.aeza = true;
      if (!fresh(ab)) L.push(['⚠️', 'Aeza: сведения об оплате устарели, нужна проверка', 'srv']);
      else if (ab.expires && ab.expires - now <= 7 * 86400) L.push(['💳', 'Aeza: ' + (ab.enough === false ? 'пополнить баланс' : 'проверить продление') + ' - NL-1 оплачен до ' + day(ab.expires) + ', на счету ' + esc(ab.balance) + ' ' + esc(ab.currency || ''), 'srv']);
    }
    if (vb) {
      billing.vdsina = true;
      var vd = vb.days_exact != null ? vb.days_exact : vb.days;
      if (!fresh(vb)) L.push(['⚠️', 'VDSina: сведения об оплате устарели, нужна проверка', 'srv']);
      else if (typeof vd === 'number' && Number.isFinite(vd) && vd <= 7) L.push(['💳', 'VDSina: пополнить баланс - осталось ≈ ' + Math.round(vd) + ' дн. (' + esc(vb.usd) + ' $)', 'srv']);
    }
    // 01.10 16:59 (владелец): на главной - только то, что касается меня как админа по обслуживанию (оплата, лимиты, домен,
    // сервер лёг целиком). «Внутренняя кухня» (тревоги Мозга, TCP, без связи у людей) - во вкладке MOZG, мелочи серверов - в их логах.
    var certificates = new Set();
    M.incidents.filter(function (x) { return x.status === 'active'; }).sort(function (a, b) {
      return (b.ts || 0) - (a.ts || 0);
    }).forEach(function (x) {
      var c = String(x.cause || '').replace(/<[^>]+>/g, '');
      if (/сертификат|certbot/i.test(c)) {
        var host = c.match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/i);
        var server = (String(x.path || '') + ' ' + c).match(/\bNL-\d+\b/i);
        if (host && server) {
          var key = (server[0] + '/' + host[0]).toLowerCase();
          if (certificates.has(key)) return;
          certificates.add(key);
        }
        L.push(['🌐', esc(c), 'srv']);
        return;
      }
      if (/баланс|оплачен|продлен|оплата сервера/i.test(c)) {
        var who = String(x.path || '') + c;
        var provider = /aeza/i.test(who) ? 'aeza' : /vdsina/i.test(who) ? 'vdsina' : /hetzner/i.test(who) ? 'hetzner' : who;
        if (!billing[provider]) { billing[provider] = true; L.push(['💳', esc(c).slice(0, 110), 'srv']); }
        return;
      }
      if (/домен|подписк[аи] на сервер/i.test(c)) L.push(['🌐', esc(c), 'srv']);
    });
    ((data.pulse && data.pulse.traffic_limits) || []).forEach(function (x) {
      // 01.10 17:01 (владелец): предупреждать, когда реально израсходовано 80% лимита, а не по прогнозу
      if ((x.pct || 0) >= 0.8) L.push(['📶', esc(x.server) + ': израсходовано ' + fmtGb(x.used_gb) + ' из ' + fmtGb(x.limit_gb) + ' трафика за месяц (' + Math.round(x.pct * 100) + '%)', 'home']);
    });
    var dn = (data.servers || []).filter(function (s) { return s.active && s.status === 'down'; }); dn.forEach(function (s) { L.unshift(['🔴', esc(srvKey(s)) + ' не отвечает', 'srv']); });
    problems().filter(function (p) { return p[0] === 'down' && !/^Ошибок в логах за сутки:/.test(p[1]); }).forEach(function (p) {
      if (!L.some(function (x) { return x[1] === p[1] || (x[0] === '🔴' && p[2] === 'srv' && p[1].indexOf(x[1].replace(' не отвечает', '')) >= 0); })) L.push(['⚠️', p[1], p[2]]);
    });
    return L;
  }
  function attHtml(M) {
    var L = attItems(M);
    if (!L.length) return '<div class="px-att is-ok"><i>✓</i><span>Нет срочных предупреждений</span></div>';
    return sec('Требует внимания', '') + '<div class="px-att-l">' + L.map(function (x, i) {
      return '<button type="button" class="px-att" data-goto="' + x[2] + '" style="--i:' + i + '"><i>' + x[0] + '</i><span>' + x[1] + '</span><svg class="ad-chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>'; }).join('') + '</div>';
  }
  function dayHtml() {
    var d = data.summary; if (!d) return '';
    var p = d.people || {}, m = d.money || {};
    return '<div class="px-day"><small>За сутки</small><span><b>' + nn(p.seen_24h || 0) + '</b> подключались</span><span><b>' + nn(p.new_24h || 0) + '</b> новых</span><span><b>' + nn(m.payers_24h || 0) + '</b> ' + plu(m.payers_24h || 0, 'оплата', 'оплаты', 'оплат') + '</span>' +
      '<span><b>' + money(m.ads_usd_today || 0) + '</b> реклама</span></div>';
  }
  function attCount(M) { return attItems(M).length; }
  function hetznerCard() {
    var h = (data.hosting || {}).hetzner || {}, k = 'Hetzner-main', fo = !!SRV_FOLD[k];
    var status = !h.configured ? 'API ещё не подключён' : h.status !== 'ok' ? 'API сейчас недоступен' :
      h.server_status === 'running' ? 'Сервер включён по данным Hetzner' : 'Состояние сервера: ' + esc(h.server_status || 'неизвестно');
    var row = function (label, value) { return value == null || value === '' ? '' : '<div class="sv2-ph">' + esc(label) + ': ' + esc(value) + '</div>'; };
    var source = h.checked_at ? h : {name:'MyServer', ip:'46.224.14.67', server_type:'CX33', architecture:'x86', disk_gb:80, location:'eu-central'};
    var facts = row('Имя', source.name) + row('IP', source.ip) +
      row('Тариф', source.server_type) + row('Архитектура', source.architecture) +
      row('Диск', source.disk_gb == null ? null : source.disk_gb + ' ГБ') + row('Регион', source.location) +
      row('Ядра CPU', h.cores) + row('RAM', h.memory_gb == null ? null : h.memory_gb + ' ГБ') +
      row('ОС', h.image) + row('Создан', h.created) + row('Страна', h.country);
    if (h.checked_at) facts += row('Резервные копии', h.backup_status === 'enabled' ? 'включены · ' + h.backup_window : h.backup_status === 'disabled' ? 'выключены' : 'нет данных') +
      row('Сетевые фильтры Hetzner', h.firewalls_known ? (h.firewalls || []).length : 'нет данных') +
      row('Входящий трафик по API', h.ingoing_traffic == null ? null : fmtGb(h.ingoing_traffic / 1e9)) +
      row('Исходящий трафик по API', h.outgoing_traffic == null ? null : fmtGb(h.outgoing_traffic / 1e9)) +
      row('Включённый трафик', h.included_traffic == null ? null : fmtGb(h.included_traffic / 1e9));
    var local = h.local || {}, cpu = local.cpu || {}, mem = local.memory || {}, disk = local.disk || {}, services = local.services || {};
    var usage = function (v) { return v.used_bytes == null || v.total_bytes == null ? 'нет данных' :
      fmtGb(v.used_bytes / 1e9) + ' из ' + fmtGb(v.total_bytes / 1e9) + (v.used_pct == null ? '' : ' · ' + v.used_pct + '%'); };
    var observation = function (v, good, bad) { v = v || {}; return (!v.checked_at ? 'нет данных' :
      (v.status === good[0] ? good[1] : v.status === bad[0] ? bad[1] : 'нет данных') + ' · ' + when(v.checked_at) + (v.stale ? ' · данные устарели' : '')); };
    if (local.checked_at) facts += row('Ресурсы ОС среды Mini App', when(local.checked_at)) +
      row('CPU среды', cpu.logical_cores == null ? 'нет данных' : cpu.logical_cores + ' логических ядер') +
      row('Загрузка CPU', cpu.used_pct == null ? 'ожидается следующий замер' : cpu.used_pct + '%') +
      row('Нагрузка за 1 / 5 / 15 мин', Array.isArray(cpu.load) ? cpu.load.join(' / ') : 'нет данных') +
      row('RAM среды', usage(mem)) + row('Swap', usage({used_bytes:mem.swap_used_bytes,total_bytes:mem.swap_total_bytes,used_pct:mem.swap_used_pct})) +
      row('Диск с приложением', usage(disk)) + row('Свободно на диске', disk.available_bytes == null ? 'нет данных' : fmtGb(disk.available_bytes / 1e9));
    facts += row('Процесс Mini App', services.web && services.web.status === 'responding' ? 'отвечает на запрос панели · ' + when(services.web.checked_at) : 'нет данных') +
      row('Последняя проверка /health', observation(services.web_check, ['passed', 'успешна'], ['failed', 'неуспешна'])) +
      row('Служба бота на Aeza', observation(services.bot, ['active_at_check', 'работала при проверке'], ['inactive_at_check', 'была остановлена при проверке']));
    return '<div class="sv2-card sv2-none' + (fo ? ' is-fold' : '') + '" style="--i:0">' +
      '<button type="button" class="sv2-h" data-srvfold="' + k + '"><b>Hetzner · основной</b><small>Mini App и обновления</small><i class="sv-dot sv-none"></i>' +
      '<svg class="sv2-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><div class="sv2-bw"><div class="sv2-in">' +
      '<div class="sv2-ph">' + status + '</div>' +
      facts +
      '<div class="sv2-ph">' + (h.checked_at ? 'Проверка API: ' + when(h.checked_at) + (h.status !== 'ok' ? ' · данные устарели' : '') : 'Параметры из панели владельца · 07.10.2026') + '</div>' +
      '<div class="sv2-ph">Источник проверки служб: штатная проверка выпуска. Доступность приложения из сети пользователя проверяется отдельно.</div>' +
      '<div class="sv2-ph">Последняя оплата: нет подтверждённых данных</div><div class="sv2-ph">К оплате и срок: нужен источник счетов Hetzner</div>' +
      '</div></div></div>';
  }
  function pulseUpdate(first) {
    var root = sh && sh.querySelector('#adm-body'); if (!root || !root.querySelector('#px-tiles')) return;
    var M = pulseModel(), ah = attHtml(M), n = (ah.match(/class="px-att"/g) || []).length;
    var vd = root.querySelector('#px-verdict');
    var vh = '<i class="px-dot' + (n ? ' is-bad' : '') + '"></i><b>' + (n ? 'Требует внимания: ' + n : 'Нет активных предупреждений') + '</b><small>' + hm(Date.now() / 1000) + ' · авто 10 с</small>';
    if (vd.__h !== vh) { vd.__h = vh; put(vd, vh); }
    // 01.10 16:42 (владелец): «сервера на главной не показывай» - сердцебиение серверов снято с главной (hbHtml оставлен)
    tilesFill(root.querySelector('#px-tiles'), HOME_K, M, first);
    setIf(root, '#px-att', n ? ah : '');
    journeyPanel(root);
    // 01.10 17:00 (владелец): строка «За сутки» и кнопки «MOZG подробно / Версия и откат» сняты с главной (версия - по надписи вверху справа)
    if (first && animOn) countUp(root);
  }
  function incCard(x, i) {
    var imp = [x.impact && x.impact.users != null ? '👤 ' + x.impact.users : '', x.impact && x.impact.pp != null ? (x.impact.pp > 0 ? '+' : '') + x.impact.pp + ' п.п. успеха' : '', x.net ? (x.net === 'mobile' ? '📶 мобильная' : '🏠 Wi-Fi') : ''].filter(Boolean).join(' · ');
    var conf = x.confidence != null ? '<em class="px-conf">уверенность ' + Math.round(x.confidence * 100) + '%</em>' : '<em class="px-conf is-na">по данным сервера</em>';
    var a = x.action || {}, tgt = a.target && a.target !== x.path ? a.target : '';
    return '<div class="ax-li px-inc' + (x.status === 'active' ? ' is-down' : ' is-old') + '" style="--i:' + i + '"><i></i><span><b>' + esc(x.cause || '') + '</b>' +
      (imp ? '<small>Влияние: ' + esc(imp) + '</small>' : '') + (a.done ? '<small>Сделано: ' + esc(a.done) + '</small>' : '') + (a.suggested ? '<small>Совет: ' + esc(a.suggested) + '</small>' : '') +
      '<small>' + (x.ts ? when(x.ts) + ' · ' : '') + conf + '</small>' +
      (x.asn && tgt && x.status === 'active' ? '<span class="px-actrow"><button type="button" class="us-b px-act" data-mswitch="' + esc(x.asn) + '" data-mnet="' + esc(x.net || '') + '" data-mfrom="' + esc(x.path || '') + '" data-mto="' + esc(tgt) + '">Перевести → ' + esc(pathName(tgt)) + ' · канарейка 10%</button></span>' : '') + '</span>' +
      (x.before != null || x.after != null ? '<span class="ax-ba"><em>было</em>' + bar(x.before, null, pc(x.before)) + '<em>стало</em>' + bar(x.after, null, pc(x.after)) + '</span>' : '') + '</div>';
  }
  // 01.10: «Без связи сейчас» - люди, у которых приложение сообщает, что интернета нет (сервер: pulse.noconnect, uid - хэш)
  var NOC_T = { android_noinet: 'Android: «без интернета»', iphone_notraffic: 'iPhone: «Подключить» без трафика', no_traffic: 'нет трафика', fallback_failed: 'все пути не помогли' };
  function nocHtml(l) {
    if (!l.length) return '';
    return sec('Без связи сейчас', l.length + ' ' + plu(l.length, 'человек', 'человека', 'человек')) + '<div class="ax-list">' + l.slice(0, 8).map(function (x, i) {
      return '<div class="ax-li ax-dec is-down" style="--i:' + i + '"><i></i><span><b>' + esc(NOC_T[x.why] || x.why || 'нет связи') + '</b><small>' + [x.platform, x.path ? pathName(x.path) : '', x.auto ? 'исторический автоматический выбор' : x.auto === false ? 'выбран вручную' : '', '#' + esc(String(x.uid_h || '').slice(0, 6))].filter(Boolean).join(' · ') + '</small></span></div>';
    }).join('') + '</div>';
  }
  function incidentsHtml(inc, withOld) {
    var act = inc.filter(function (x) { return x.status === 'active'; }), old = inc.filter(function (x) { return x.status !== 'active'; });
    var h = sec('Сейчас сломано', act.length ? act.length + '' : 'причина · влияние · действие · уверенность');
    h += act.length ? '<div class="ax-list">' + act.slice(0, 6).map(incCard).join('') + '</div>' : '<div class="ax-ok">✓ Открытых инцидентов нет' + (old.length ? ' · за сутки закрыто ' + old.length : '') + '</div>';
    if (withOld && old.length) h += fold('incold', 'Закрытые за сутки', function () { return '<div class="ax-list">' + old.slice(0, 8).map(incCard).join('') + '</div>'; }, old.length + '');
    return h;
  }
  // коды путей в тексте сервера (reality@NL-1 -> xhttp@NL-2) - человеческими именами
  function prettyPaths(t) { return String(t || '').replace(/\b([a-z0-9]+(?:\+frag)?@NL-\d)\b/g, function (m) { return pathName(m); }).replace(/\s->\s/g, ' → '); }
  function changesHtml(ch) {
    var h = sec('Что изменилось', 'решения Мозга · тревоги · выкладки');
    if (!ch.length) return h + '<div class="ax-ok">За сутки изменений не было</div>';
    return h + '<div class="ax-list px-tl">' + ch.map(function (x, i) {
      return '<div class="ax-li px-ch' + (x.kind === 'anomaly' ? ' is-down' : '') + '" style="--i:' + i + '"><i class="px-ki">' + (KIND_I[x.kind] || '•') + '</i><span><small>' + when(x.ts) + '</small>' + (x.kind === 'decision' || x.kind === 'rollback' ? prettyPaths(x.text) : x.text) +
        (x.kind === 'decision' && x.id && x.status === 'active' ? ' <button type="button" class="us-b px-act px-undo" data-undo="' + esc(x.id) + '">↩︎ Откатить</button>' : '') + '</span>' +
        (x.before != null || x.after != null ? '<span class="ax-ba"><em>было</em>' + bar(x.before, null, pc(x.before)) + '<em>стало</em>' + bar(x.after, null, pc(x.after)) + '</span>' : '') + '</div>'; }).join('') + '</div>';
  }
  // 01.10: откат решения Мозга по его снимку (POST /api/admin/brain/rollback - заявка в очередь решателя, <= 15 мин)
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-undo]'); if (!b || !sh || !sh.contains(b)) return;
    var id = b.getAttribute('data-undo');
    window.insDialog({ title: 'ОТКАТИТЬ РЕШЕНИЕ', ok: 'Откатить', cancel: 'Отмена', text: 'Вернуть этому сегменту прежний первый путь (по снимку решения) и удержать его 6 часов. Решатель выполнит в течение 15 минут.' })
      .then(function (ok) {
        if (!ok) return; b.disabled = true;
        post('/api/admin/brain/rollback', { decision_id: id })
          .then(function (d) { window.insAlert('Заявка на откат принята. ' + (d && d.note ? d.note : '')); load(); })
          .catch(function (x) { b.disabled = false; window.insAlert('Не получилось: ' + x); });
      });
  });
  function learnHtml(L) {
    var h = sec('Данные MOZG', 'полнота измерений · результат без замеров неизвестен');
    var iq = L.iq, r = 26, c = 2 * Math.PI * r, off = iq == null ? c : c * (1 - iq / 100);
    h += '<div class="px-learn"><div class="px-iq"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="' + r + '" class="px-iq-bg"/><circle cx="32" cy="32" r="' + r + '" class="px-iq-fg" style="stroke-dasharray:' + c.toFixed(1) + ';stroke-dashoffset:' + off.toFixed(1) + '"/></svg><b>' + (iq == null ? '—' : iq) + '</b><small>из 100</small></div>' +
      '<div class="px-lparts">' + [['Операторов изучено по своим данным', L.coverage, L.own != null ? L.own + ' из ' + L.tot : ''], ['Людей с подтверждённым рабочим путём', L.confirmed, ''], ['Решений без заметного ухудшения', L.good_decisions, L.decisions ? L.decisions + ' с замером «до/после»' : 'ещё нет замеров'], ['Объём данных за сутки', L.volume, L.n24h ? nn(L.n24h) + ' замеров' : '']].map(function (p) {
        return '<div class="px-lp"><span>' + p[0] + (p[2] ? '<small>' + esc(p[2]) + '</small>' : '') + '</span>' + bar(p[1], p[1] == null ? null : 'linear-gradient(90deg,#8a5f18,#f3d58a)', pc(p[1])) + '</div>'; }).join('') + '</div></div>';
    if (L.stalls != null || L.autofix != null) h += '<small class="dg-note">За сутки: обрывов ' + (L.stalls || 0) + ' · автопочинок ' + (L.autofix || 0) + '.</small>';
    var hs = L.history || [];
    if (hs.length > 1) h += lineChart2([{ name: 'Уровень', col: '#f3d58a', pts: hs.map(function (x) { return x.iq == null ? null : x.iq / 100; }) }, { name: 'Покрытие', col: '#6aa9ff', pts: hs.map(function (x) { return x.coverage; }) }, { name: 'Без ухудшения', col: '#4fd08a', pts: hs.map(function (x) { return x.good_decisions; }) }],
      hs.map(function (x) { return String(x.day).slice(8, 10) + '.' + String(x.day).slice(5, 7); }), { min: 0, max: 1, fmt: function (x) { return Math.round(x * 100) + '%'; }, title: 'Как рос уровень по дням' }) +
      '<div class="ax-leg"><span><i style="background:#f3d58a"></i>уровень</span><span><i style="background:#6aa9ff"></i>покрытие операторов</span><span><i style="background:#4fd08a"></i>решения помогли</span></div>';
    else h += '<small class="dg-note">Кривая по дням появится, когда сервер начнёт сохранять уровень ежедневно (задание Codex, этап 5).</small>';
    return h;
  }
  function srvMiniHtml() {
    var ss = (data.servers || []).filter(function (s) { return s.active; }); if (!ss.length) return '';
    return sec('Серверы') + '<div class="ax-srvs">' + ss.map(function (s, i) {
      var key = String(s.name).replace(/^\S+\s/, ''), sx = ((data.servers_ext || {}).servers || {})[key] || {}, on = (sx.online || {}).people;
      return '<button type="button" class="ax-srv is-' + ((STATUS[s.status] || ['none'])[0]) + '" data-goto="srv" style="--i:' + i + '"><i></i><b>' + esc(key) + '</b><small>' + (s.ping_ms != null ? s.ping_ms + ' мс' : '—') + (on != null ? ' · 👤 ' + on : '') + '</small></button>';
    }).join('') + '</div>';
  }
  function noconnFold() {
    var rc = ((data.diag || {}).recent || []);
    return fold('noconn', 'Кто не может подключиться', function () {
      return rc.length ? '<div class="ax-list">' + rc.slice(0, 25).map(function (e) {
        return '<button type="button" class="ax-li is-warn" data-finduid="' + esc(e.uid) + '"><i></i><span><b>' + esc(e.uid) + '</b> <small>' + when(e.ts) + (e.isp ? ' · ' + esc(e.isp) : '') + (e.client ? ' · ' + esc(e.client) : '') + '</small></span></button>';
      }).join('') + '</div>' : '<div class="ax-ok">✓ Жалоб на связь нет</div>';
    }, rc.length ? rc.length + '' : '');
  }
  function moreHtml() {
    var d = data.summary, p = (d && d.people) || {}, m = (d && d.money) || {}, a = (d && d.ads) || {}, h = '';
    if (d) h += '<div class="px-mini">' + [['С доступом', p.active, 'платят ' + (p.paid || 0)], ['В сети', p.online, 'за сутки ' + (p.seen_24h || 0)], ['Новые', p.new_24h, 'гостей ' + (p.guests || 0)], ['Реклама сегодня', m.ads_usd_today != null ? money(m.ads_usd_today) : '—', (a.views_24h || 0) + ' роликов']].map(function (x) {
      return '<div><small>' + x[0] + '</small><b>' + (x[1] == null ? '—' : (typeof x[1] === 'number' ? nn(x[1]) : x[1])) + '</b><em>' + esc(x[2]) + '</em></div>'; }).join('') + '</div>';
    var rc = ((data.diag || {}).recent || []);
    h += fold('noconn', 'Кто не может подключиться', function () {
      return rc.length ? '<div class="ax-list">' + rc.slice(0, 25).map(function (e) {
        return '<button type="button" class="ax-li is-warn" data-finduid="' + esc(e.uid) + '"><i></i><span><b>' + esc(e.uid) + '</b> <small>' + when(e.ts) + (e.isp ? ' · ' + esc(e.isp) : '') + (e.client ? ' · ' + esc(e.client) : '') + '</small><small>' + esc(e.problem) + '</small></span><em>›</em></button>';
      }).join('') + '</div>' : '<div class="ax-ok">✓ Жалоб на связь нет</div>';
    }, rc.length ? rc.length + '' : '');
    h += '<div class="ax-acts"><button type="button" class="dg-h" data-goto="brain">🧠 MOZG подробно</button><button type="button" class="dg-h" data-verdlg="1">🔖 Версия и откат</button></div>';
    return h;
  }
  // действия из инцидента: массовый перевод через канарейку (сервер: POST /api/admin/brain/action, 01.10 - заявка в очередь решателя,
  // canary - в ПРОЦЕНТАХ). Сначала предпросмотр (preview_only): сколько людей в сегменте, канарейка, ожидаемый эффект, прошёл ли путь проверки.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mswitch]'); if (!b || !sh || !sh.contains(b)) return;
    var asn = b.getAttribute('data-mswitch'), net = b.getAttribute('data-mnet'), from = b.getAttribute('data-mfrom'), to = b.getAttribute('data-mto');
    var body = { kind: 'mass_switch', asn: +asn, net: net, from: from, to: to, canary: 10 };
    b.disabled = true;
    post('/api/admin/brain/action', Object.assign({ preview_only: true }, body))
      .catch(function (x) { if (String(x) === '404') throw 'noapi'; throw 'Не удалось получить прогноз'; })
      .then(function (pv) {
        var P = pv && pv.preview, eff = '';
        if (!P || P.gate_to || !(P.people > 0) || !(P.expected_pp > 0)) throw 'Нет подтверждённого улучшения. Перевод не запущен.';
        if (P) {
          if (P.people != null) eff += ' В сегменте ' + nn(P.people) + ' ' + plu(P.people, 'человек', 'человека', 'человек') + ', канарейка - ' + nn(P.canary_people) + '.';
          if (P.p_success_to != null) eff += ' Успех пути сейчас ' + Math.round(P.p_success_to * 100) + '%' + (P.expected_pp != null ? ' (ожидаемо ' + (P.expected_pp > 0 ? '+' : '') + Math.round(P.expected_pp * 100) + ' п.п.)' : '') + '.';
          if (P.gate_to) eff += ' ⚠️ Путь не прошёл проверки: ' + P.gate_to + '.';
        }
        return window.insDialog({ title: 'ПЕРЕВЕСТИ ЛЮДЕЙ', ok: 'Запустить канарейку', cancel: 'Отмена',
          text: 'Оператор AS' + asn + (net ? (net === 'mobile' ? ', мобильная' : ', Wi-Fi') : '') + ': ' + (from ? pathName(from) + ' → ' : '') + pathName(to) + '.' + eff +
            ' Сначала 10% людей; если успех не упал - 50%, потом остальные; при падении больше 10 п.п. - автоматический откат. Решатель берёт заявку в течение 15 минут.' })
          .then(function (ok) {
            if (!ok) { b.disabled = false; return; }
            return post('/api/admin/brain/action', body).then(function (d) {
              window.insAlert('Заявка принята' + (d && d.id ? ' (№ ' + d.id + ')' : '') + '. ' + (d && d.note ? d.note : 'Канарейка 10% → 50% → все.') + ' Результат появится в «Что изменилось».');
              load();
            });
          });
      })
      .catch(function (x) { b.disabled = false; window.insAlert(x === 'noapi' || String(x) === '404' ? 'Сервер пока не умеет массовый перевод (нужен бэкенд MOZG v3). Пока: «Люди» → человек → «Протокол».' : 'Не получилось: ' + x); });
  });

  // ---------- Мозг ----------
  var COLS = ['reality', 'reality+frag', 'xhttp', 'xhttp+frag', 'hy2', 'awg', 'grpc'];
  function brainView() {
    var d = data.diag, m = data.machine, b = data.brain, hl = data.hello;
    if (d === undefined && m === undefined) return '<div class="ax-skel"><i></i><i></i><i></i></div>';
    var o = opsList(), ops = o.ops, rt = o.rt, rts = (d && d.routing) || [];
    var people = 0, ok = 0, st = 0; ops.forEach(function (x) { people += x.users || 0; Object.keys(x.paths || {}).forEach(function (k) { ok += x.paths[k].ok || 0; st += x.paths[k].stuck || 0; }); });
    var learned = rts.filter(function (r) { return r.basis === 'asn' || r.basis === 'operator'; }).length;
    var L = (b && b.learning) || {};
    var decN = b && b.decisions ? b.decisions.length : ((hl && hl.decisions) || []).length + ((m && m.blocks) || []).length;
    // 30.09 20:11 (владелец): «Мозг номер один, на латинице, с версией» - версия от сервера (brain.version), иначе 1.0
    var h = '<div class="ax-brand"><b>MOZG</b><em>v' + esc((b && b.version) || '1.0') + '</em><small>диагностический центр · учится на связи людей</small></div>' +
      '<div class="ax-tiles">' +
      tile('Операторов изучено', learned, 'из ' + (rts.length || ops.length) + ' · остальным - по похожим', 0) +
      tile('Людей в обучении', L.people_total != null ? L.people_total : people, L.people_confirmed != null ? 'рабочий путь подтверждён у ' + L.people_confirmed : 'за 24 ч', 1) +
      tile('Соединений успешно', ok + st ? Math.round(ok * 100 / (ok + st)) + '%' : '—', nn(ok + st) + ' рукопожатий за 24 ч', 2, true) +
      tile(L.stalls_24h != null ? 'Режется за сутки' : 'Решений за 7 дней', L.stalls_24h != null ? L.stalls_24h : decN, L.autofix_24h != null ? 'автопочинок ' + L.autofix_24h : 'смены порядка и падения', 3) + '</div>';

    var head = h; h = '';
    // 1. операторы × протоколы
    var P0 = h; h = '';
    var cols = COLS.filter(function (k) { return ops.some(function (x) { var p = (x.paths || {})[k]; return p && (p.ok || 0) + (p.stuck || 0) >= 5; }); });
    h += sec('Операторы × протоколы', 'доля удачных соединений за 24 ч · ⭐ - что Мозг ставит первым · нажмите оператора');
    if (!ops.length || !cols.length) h += '<small class="dg-note">Пока мало данных.</small>';
    else {
      h += '<div class="ax-heat" style="--cols:' + cols.length + '"><div class="ax-hr ax-hh"><span></span>' + cols.map(function (k) { return '<em>' + esc(PATHS[k] || k) + '</em>'; }).join('') + '</div>';
      ops.slice(0, 12).forEach(function (x, ri) {
        var r = rt[x.asn], star = r && r.order && r.order[0] ? String(r.order[0]).split('@')[0] : '', open = String(brainOp) === String(x.asn);
        h += '<div class="ax-hr' + (open ? ' is-open' : '') + '" data-bop="' + x.asn + '"><span><b>' + (NETI[x.net] || '') + ' ' + esc(x.isp || ('AS' + x.asn)) + '</b><small>👤 ' + (x.users || 0) + '</small></span>' +
          cols.map(function (k, ci) {
            var p = (x.paths || {})[k], n = p ? (p.ok || 0) + (p.stuck || 0) : 0, v = n ? (p.ok || 0) / n : null;
            return '<i class="ax-hc' + (n < 20 ? ' is-few' : '') + '" style="background:' + scol(n ? v : null) + ';--i:' + (ri * 3 + ci) + '" title="' + n + ' соед.">' + (n ? Math.round(v * 100) : '·') + (star === k ? '<u>⭐</u>' : '') + '</i>';
          }).join('') + '</div>';
        if (open) h += '<div class="ax-opd">' + opDetail(x, r, m, b) + '</div>';
      });
      h += '</div><div class="ax-scale"><span>60%</span><i></i><span>100%</span><small>бледные - меньше 20 соединений</small></div>';
    }

    var P_heat = h; h = '';
    // 2. когда режется
    h += sec('Когда режется', 'обрыв после первых ~16 КБ - «подключено, но не грузит»');
    var stl = b && b.stall;
    if (stl && (stl.by_hour || []).length) {
      var bh = stl.by_hour.slice(-24);
      h += barChart(bh.map(function (x) { return x.conns ? Math.min(1, x.n / x.conns * 4) : (x.n ? 0.05 : 0); }), bh.map(function (x) { return hm(x.h); }),
        function (v) { return v > 0.5 ? 'var(--adm-down)' : v > 0.2 ? 'var(--adm-warn)' : 'rgba(240,192,82,.55)'; }, 'Высота - доля оборванных соединений в этот час (шкала ×4).');
      if ((stl.by_op || []).length) h += '<div class="ax-list">' + stl.by_op.slice(0, 8).map(function (x, i) {
        var r = x.conns ? x.n / x.conns : null;
        return '<div class="ax-li ax-row" style="--i:' + i + '"><span><b>' + esc(x.isp || ('AS' + x.asn)) + '</b><small>' + (x.top_path ? 'чаще на ' + esc(pathName(x.top_path)) + ' · ' : '') + (x.people || 0) + ' чел.' + (x.worst_hour != null ? ' · хуже всего в ' + x.worst_hour + ':00' : '') + '</small></span>' +
          bar(r == null ? null : Math.min(1, r * 4), r > 0.1 ? 'var(--adm-down)' : r > 0.03 ? 'var(--adm-warn)' : 'var(--adm-ok)', r == null ? '—' : (Math.round(r * 1000) / 10) + '%') + '</div>';
      }).join('') + '</div>';
    } else h += '<small class="dg-note">Сборщик уже работает на NL-1 и NL-2; график по часам и операторам появится, когда сервер начнёт отдавать эти данные (задача Codex).</small>';

    var P_stall = h; h = '';
    // 3. было -> стало
    h += sec('Было → стало', 'что Мозг поменял и что из этого вышло');
    var dec = [];
    if (b && (b.decisions || []).length) dec = b.decisions.map(function (x) { return { ts: x.ts, t: esc(x.isp || x.seg || '') + ': ' + (x.from ? esc(pathName(x.from)) + ' → ' : '') + '<b>' + esc(pathName(x.to || '')) + '</b>', why: esc(x.why || ''), a: x.before && x.before.pct, bb: x.after && x.after.pct }; });
    else {
      ((m && m.blocks) || []).forEach(function (x) { dec.push({ ts: x.ts, t: esc(x.isp || ('AS' + x.asn)) + ': <b>' + esc(pathName(String(x.path).replace('hy2hop', 'hy2'))) + '</b> упал', why: 'неделя → сутки', a: x.ok7, bb: x.ok24 }); });
      ((hl && hl.decisions) || []).forEach(function (x) { dec.push({ ts: x.ts, t: esc(x.text || ''), why: esc(x.action || '') }); });
      dec.sort(function (p, q) { return q.ts - p.ts; });
    }
    h += dec.length ? '<div class="ax-list">' + dec.slice(0, 14).map(function (x, i) {
      return '<div class="ax-li ax-dec" style="--i:' + i + '"><span><small>' + when(x.ts) + (x.why ? ' · ' + x.why : '') + '</small>' + x.t + '</span>' +
        (x.a != null || x.bb != null ? '<span class="ax-ba"><em>было</em>' + bar(x.a, null, pc(x.a)) + '<em>стало</em>' + bar(x.bb, null, pc(x.bb)) + '</span>' : '') + '</div>';
    }).join('') + '</div>' : '<div class="ax-ok">Резких изменений не было</div>';

    var P_dec = h; h = '';
    // 4. 7 дней
    var hist = (m && m.history) || [];
    if (hist.length > 1) {
      var tot = {}; hist.forEach(function (dd) { (dd.items || []).forEach(function (r) { tot[r.name] = (tot[r.name] || 0) + (r.sessions || 0); }); });
      var top = Object.keys(tot).sort(function (p, q) { return tot[q] - tot[p]; }).slice(0, 5), days = hist.slice().sort(function (p, q) { return p.day < q.day ? -1 : 1; });
      h += sec('Как менялось за 7 дней', 'успех пунктов подписки у всех людей') + lineChart(top.map(function (nm, i) {
        return { name: nm, col: kcol(nm, i), pts: days.map(function (dd) { var r = (dd.items || []).filter(function (z) { return z.name === nm; })[0]; return r && r.sessions ? r.ok : null; }) };
      }), days.map(function (dd) { return String(dd.day).slice(8, 10) + '.' + String(dd.day).slice(5, 7); }));
    }

    var P_hist = h; h = '';
    // 5. приложения и телефоны
    var cl = ((d && d.by_client) || []).filter(function (c) { return (c.users || 0) > 0; }).sort(function (p, q) { return (q.users || 0) - (p.users || 0); });
    if (cl.length) {
      var PLN = { android: 'Android', ios: 'iPhone', desktop: 'ПК', macos: 'Mac', windows: 'Windows', linux: 'Linux' };
      h += sec('Приложения', 'доля удачных соединений · людей') + '<div class="ax-list">' + cl.slice(0, 8).map(function (c, i) {
        var s = succ(c);
        return '<div class="ax-li ax-row" style="--i:' + i + '"><span><b>' + esc(c.client === 'нет данных' ? 'не определено' : c.client) + '</b><small>' + esc(PLN[c.platform] || c.platform || '') + ' · 👤 ' + (c.users || 0) +
          (c.connect_errors ? ' · ошибок ' + c.connect_errors : '') + '</small></span>' + bar(s, null, pc(s)) + '</div>';
      }).join('') + '</div>';
    }
    var md = ((d && d.by_model) || []).filter(function (x) { return x.problems > 0; }).sort(function (p, q) { return (q.problems || 0) - (p.problems || 0); });
    if (md.length) {
      var mx = md[0].problems || 1;
      h += fold('models', 'Телефоны с проблемами', function () {
        return '<div class="ax-list">' + md.slice(0, 10).map(function (x) {
          return '<div class="ax-li ax-row"><span><b>' + esc(x.model) + '</b><small>' + esc(x.platform || '') + ' · 👤 ' + (x.users || 0) + '</small></span>' + bar(x.problems / mx, 'var(--adm-warn)', x.problems) + '</div>';
        }).join('') + '</div>';
      }, md.length + '');
    }

    var P_apps = h; h = '';
    // 6. кому что выдано
    var iss = b && b.issued;
    h += fold('issued', 'Кому что выдано', function () {
      if (!iss) return '<small class="dg-note">Появится, когда сервер начнёт отдавать, какой порядок получил каждый человек и на чём он реально сидит (задача Codex).</small>';
      if (!iss.length) return '<div class="ax-ok">Нет данных</div>';
      return '<div class="ax-list">' + iss.slice(0, 60).map(function (x) {
        var a = x.actual || {};
        return '<button type="button" class="ax-li ax-iss' + (x.mismatch ? ' is-down' : '') + '" data-finduid="' + esc(x.uid) + '"><span><b>' + esc(x.name || x.uid) + '</b><small>' + esc([x.isp, x.client].filter(Boolean).join(' · ')) + '</small>' +
          '<small>выдано ⭐ ' + esc(pathName(x.star || x.first || '')) + (x.reason ? ' <i>(' + esc(x.reason) + ')</i>' : '') + '</small>' +
          '<small>сидит: ' + esc(a.path ? pathName(a.path) : '—') + (a.pct != null ? ' · ' + pc(a.pct) : '') + (a.kbs ? ' · ' + Math.round(a.kbs) + ' КБ/с' : '') + (x.mismatch ? ' · <b class="is-down">не совпадает</b>' : '') + '</small></span><em>›</em></button>';
      }).join('') + '</div>';
    }, iss ? (iss.filter(function (x) { return x.mismatch; }).length ? '⚠ ' + iss.filter(function (x) { return x.mismatch; }).length : iss.length + '') : '');
    h += fold('hello', 'Приветствия TLS по операторам (подробно)', function () { return helloView(hl); });
    h += fold('machine', 'Все замеры конфигураций (подробно)', function () { return machineView(m); });
    var P_folds = h;
    // 30.09 20:40: MOZG v2 - если сервер отдаёт /brain/v2: один фильтр сверху, дальше v2 + карта + «когда режется», «было → стало», приложения
    if (data.v2 || (v2Busy && data.v2 === undefined)) {
      var ver = (data.v2 && data.v2.version) || (b && b.version) || '2.0';
      // выбран оператор - сразу под фильтром объяснение «Почему ⭐» и его пункты
      var opX = mapF.asn ? (o.ops.filter(function (z) { return String(z.asn) === String(mapF.asn); })[0] || { asn: mapF.asn, isp: '' }) : null;
      var opH = opX ? '<div class="ax-opd">' + opDetail(opX, rt[opX.asn], m, b) + '</div>' : '';
      ver = (data.v3 && data.v3.version) || ver;
      var brand = '<div class="ax-brand"><b>MOZG</b><em>v' + esc(ver) + '</em><small>диагностический центр · учится на связи людей</small></div>' + mzTabs();
      // 01.10: экраны «Решения / Отказы / Система» - данные решателя v3 (/api/admin/brain/v3)
      if (mzV === 'dec') return brand + segBar() + v3Dec();
      if (mzV === 'fail') return brand + segBar() + v3Fail();
      if (mzV === 'sys') return brand + v3Sys();
      return brand + segBar() + opH + v2View() + mapView(true) + P_stall + P_dec + P_apps + P_hist + P_folds;
    }
    return head + mapView() + P_heat + P_stall + P_dec + P_hist + P_apps + P_folds;
  }
  function opDetail(x, r, m, b) {
    var h = '';
    var mo = m && (m.operators || []).filter(function (z) { return String(z.asn) === String(x.asn); })[0];
    if (r && (r.order || []).length) {
      var BAS = { asn: 'по его данным', operator: 'по оператору', group: 'по похожим операторам', global: 'общий порядок' };
      // 30.09 21:00 (панель 3.0): «Почему ⭐» - проверки, оценки, свежесть, основание (объяснимое решение, а не «система так решила»)
      var blocked = r.blocked || [], sc = r.scores || {}, star = r.order[0], s0 = sc[star] || {}, hid = (mo && mo.recommend && mo.recommend.hidden) || [];
      h += '<div class="px-why"><b>Почему ⭐ ' + esc(pathName(star)) + '</b>' +
        '<div class="px-why-r"><em>Проверки</em><span>' + (blocked.length ? '✗ отключены: ' + blocked.map(function (q) { return esc(pathName(q)); }).join(', ') : '✓ все пути допущены') + (hid.length ? ' · скрыты 🔴: ' + esc(hid.join(', ')) : '') + '</span></div>' +
        '<div class="px-why-r"><em>Оценки</em><span>' + r.order.slice(0, 4).map(function (q) { var z = sc[q] || {}; return esc(pathName(q)) + ' <b>' + pc(z.score) + '</b>' + (z.n24h != null ? ' <small>n=' + z.n24h + '</small>' : ''); }).join(' · ') + '</span></div>' +
        '<div class="px-why-r"><em>Свежесть</em><span>' + (s0.q1h != null ? 'за час ' + pc(s0.q1h) + ' · за сутки ' + pc(s0.q24h) : 'часовых данных пока нет') + '</span></div>' +
        '<div class="px-why-r"><em>Основание</em><span>' + esc(BAS[r.basis] || r.basis || '') + (r.sample ? ' · замеров ' + r.sample : '') + (r.prior ? ' · пока приор' : '') + '</span></div></div>';
      h += '<small class="ax-cap">Порядок, который получают люди этого оператора</small><div class="ax-list">' +
        r.order.slice(0, 5).map(function (pth, i) {
          var sc = (r.scores || {})[pth] || {};
          return '<div class="ax-li ax-row"><span><b>' + (i ? (i + 1) + '. ' : '⭐ ') + esc(pathName(pth)) + '</b><small>' + (sc.n24h != null ? 'наблюдений ' + sc.n24h : '') + (sc.q1h != null ? ' · за час ' + pc(sc.q1h) : '') + '</small></span>' + bar(sc.score, kcol(pth), pc(sc.score)) + '</div>';
        }).join('') + '</div>';
    }
    var bo = b && (b.ops || []).filter(function (z) { return String(z.asn) === String(x.asn); })[0];
    if (bo && (bo.hourly || []).length > 1) {
      var ks = {}; bo.hourly.forEach(function (hr) { Object.keys(hr.paths || {}).forEach(function (k) { ks[k] = 1; }); });
      h += '<small class="ax-cap">По часам за сутки</small>' + lineChart(Object.keys(ks).slice(0, 5).map(function (k, i) {
        return { name: pathName(k), col: kcol(k, i), pts: bo.hourly.map(function (hr) { var p = (hr.paths || {})[k]; return p ? succ(p) : null; }) };
      }), bo.hourly.map(function (hr) { return hm(hr.h); }));
    }
    if (bo && bo.clients && Object.keys(bo.clients).length) {
      h += '<small class="ax-cap">Приложения у этого оператора</small><div class="ax-list">' + Object.keys(bo.clients).map(function (c) {
        var ps = bo.clients[c];
        return '<div class="ax-li ax-row"><span><b>' + esc(c) + '</b><small>' + Object.keys(ps).map(function (k) { return esc(pathName(k)) + ' ' + pc(succ(ps[k])); }).join(' · ') + '</small></span></div>';
      }).join('') + '</div>';
    }
    var its = mo ? (mo.items || []).filter(function (it) { return it.n; }) : [];
    if (its.length) h += '<small class="ax-cap">Пункты подписки (3 дня)</small><div class="ax-list">' + its.slice(0, 7).map(function (it) {
      return '<div class="ax-li ax-row' + (it.hide ? ' is-hid' : '') + '"><span><b>' + it.c + ' ' + esc(it.name) + '</b><small>' + (it.kbs ? Math.round(it.kbs) + ' КБ/с · ' : '') + (it.rtt ? Math.round(it.rtt) + ' мс · ' : '') + 'набл. ' + it.n + (it.hide ? ' · скрыт' : '') + '</small></span>' + bar(it.ok, null, pc(it.ok)) + '</div>';
    }).join('') + '</div>';
    if (mo && mo.recommend && mo.recommend.why) h += '<small class="dg-note">💡 ' + esc(mo.recommend.why) + '</small>';
    return h || '<small class="dg-note">Подробностей по этому оператору пока нет.</small>';
  }

  // ---------- 30.09 19:39 (владелец): карта в Мозге - точки по людям/городам, фильтр оператор / мобильный-Wi-Fi / протокол,
  // по нажатию на город - какие конфигурации там работают и что рекомендуем; ниже - стабильность по часам по протоколам.
  // Данные: /api/admin/brain/map (города × оператор × сеть × протокол + по часам); пока его нет - люди по городам из /api/get/live
  var mapF = { asn: '', net: '', path: '' }, mapSel = '', mapPts = [], mapT0 = 0;
  function mapCells() {
    var bm = data.bmap;
    if (bm && (bm.cells || []).length) {
      var g = {};
      bm.cells.forEach(function (c) {
        if (mapF.asn && String(c.asn) !== String(mapF.asn)) return;
        if (mapF.net && c.net !== mapF.net) return;
        var k = c.c + '|' + c.lat + '|' + c.lon, x = g[k] || (g[k] = { c: c.c, region: c.region, lat: c.lat, lon: c.lon, people: 0, online: 0, isps: {}, paths: {} });
        x.people += c.people || 0; x.online += c.online || 0; x.isps[c.isp || ('AS' + c.asn)] = (x.isps[c.isp || ('AS' + c.asn)] || 0) + (c.people || 0);
        Object.keys(c.paths || {}).forEach(function (p) { var s = c.paths[p], t = x.paths[p] || (x.paths[p] = { ok: 0, fail: 0, stall: 0, kbs: 0, kn: 0 });
          t.ok += s.ok || 0; t.fail += s.fail || 0; t.stall += s.stall || 0; if (s.kbs) { t.kbs += s.kbs; t.kn++; } });
      });
      // Люди на карте и плитка должны показывать один и тот же снимок /live. Данные /brain/map
      // остаются источником истории, протоколов и фильтров, но «в сети» берём из /live.
      if (!mapF.asn && !mapF.net) {
        var liveOn = {}, livePts = (data.live && data.live.points) || [], knownCity = {};
        livePts.forEach(function (p) { liveOn[p.c] = (liveOn[p.c] || 0) + (p.on || 0); });
        Object.keys(g).forEach(function (k) { knownCity[g[k].c] = true; g[k].online = liveOn[g[k].c] || 0; });
        livePts.forEach(function (p) {
          if (knownCity[p.c] || !p.on) return;
          var k = p.c + '|' + p.lat + '|' + p.lon;
          g[k] = { c: p.c, region: '', lat: p.lat, lon: p.lon, people: p.n || 0, online: p.on || 0,
            isps: (p.isp || []).reduce(function (a, n) { a[n] = p.n || 0; return a; }, {}), paths: {} };
          knownCity[p.c] = true;
        });
      }
      return { full: true, list: Object.keys(g).map(function (k) { return g[k]; }) };
    }
    var lv = data.live, isp = mapF.asn ? (opsList().ops.filter(function (o) { return String(o.asn) === String(mapF.asn); })[0] || {}).isp : '';
    var key = isp ? String(isp).toLowerCase().split(/[\s(]/)[0] : '';
    return { full: false, list: ((lv && lv.points) || []).filter(function (p) {
      return !key || (p.isp || []).some(function (n) { return String(n).toLowerCase().indexOf(key) >= 0; }); }).map(function (p) {
      return { c: p.c, lat: p.lat, lon: p.lon, people: p.n || 0, online: p.on || 0, isps: (p.isp || []).reduce(function (a, n) { a[n] = 1; return a; }, {}), paths: {} }; }) };
  }
  function cellBest(x) {
    var best = null;
    Object.keys(x.paths).forEach(function (p) { var s = x.paths[p], n = s.ok + s.fail + s.stall; if (n < 5) return; var v = s.ok / n; if (!best || v > best.v + 0.02 || (Math.abs(v - best.v) <= 0.02 && n > best.n)) best = { p: p, v: v, n: n }; });
    return best;
  }
  function cellVal(x) {
    if (mapF.path) { var s = x.paths[mapF.path]; if (!s) return null; var n = s.ok + s.fail + s.stall; return n >= 5 ? s.ok / n : null; }
    var b = cellBest(x); return b ? b.v : null;
  }
  function liveMapNote() {
    var lv = data.live;
    if (!lv || lv.online_total == null) return '';
    return '<small class="dg-note">На карте ' + fmtN(lv.map_online) + ' из ' + fmtN(lv.online_total) + ' людей на связи' +
      ' · не на карте: без города ' + fmtN(lv.map_unmapped_no_city) + ', вне России ' + fmtN(lv.map_unmapped_outside_ru) +
      ', без свежего IP ' + fmtN(lv.map_unmapped_no_recent_ip) + '</small>';
  }
  function mapView(noSeg) {
    var M = window.RU_MAP; if (!M) return '';
    var cells = mapCells(), bm = data.bmap, ops = (bm && bm.isps) || opsList().ops.map(function (o) { return { asn: o.asn, isp: o.isp, people: o.users }; });
    var paths = (bm && bm.paths) || [];
    var chip = function (k, v, t) { return '<button type="button" class="ax-chip' + (String(mapF[k]) === String(v) ? ' is-on' : '') + '" data-mf="' + k + '" data-mv="' + esc(v) + '">' + t + '</button>'; };
    var h = sec('Карта', cells.full ? 'цвет - насколько работает ' + (mapF.path ? esc(pathName(mapF.path)) : 'лучший протокол') + ' · нажмите город' : 'люди по городам · протоколы на карте появятся с данными сервера');
    h += liveMapNote();
    if (!noSeg) {
      h += '<div class="ax-chips">' + chip('asn', '', 'Все операторы') + ops.slice(0, 8).map(function (o) { return chip('asn', o.asn, esc(String(o.isp || ('AS' + o.asn)).replace(/\s*\(.*\)/, ''))); }).join('') + '</div>';
      h += '<div class="ax-chips">' + chip('net', '', 'Любая сеть') + chip('net', 'mobile', '📶 Мобильный') + chip('net', 'wired', '🏠 Wi-Fi / домашний') + '</div>';
    }
    if (paths.length) h += '<div class="ax-chips">' + chip('path', '', '⭐ Лучший') + paths.map(function (p) { return chip('path', p, esc(pathName(p))); }).join('') + '</div>';
    h += '<div class="ax-map"><canvas id="ax-map-cv"></canvas></div>';
    if (cells.full) h += '<div class="ax-scale"><span>плохо</span><i></i><span>отлично</span><small>серые - мало данных</small></div>';
    // панель выбранного города
    var sel = mapSel && cells.list.filter(function (x) { return x.c === mapSel; })[0];
    if (sel) {
      var pk = Object.keys(sel.paths).map(function (p) { var s = sel.paths[p], n = s.ok + s.fail + s.stall; return { p: p, n: n, v: n ? s.ok / n : null, st: n ? s.stall / n : 0, kbs: s.kn ? s.kbs / s.kn : 0 }; })
        .filter(function (x) { return x.n; }).sort(function (a, b) { return (b.v || 0) - (a.v || 0); });
      var rec = pk.filter(function (x) { return x.n >= 10; })[0];
      h += '<div class="ax-opd ax-city"><div class="ax-city-h"><b>📍 ' + esc(sel.c) + (sel.region && sel.region !== sel.c ? ' <small>' + esc(sel.region) + '</small>' : '') + '</b><small>👤 ' + sel.people + (sel.online ? ' · в сети ' + sel.online : '') + '</small></div>' +
        '<small class="ax-cap">' + Object.keys(sel.isps).map(esc).join(' · ') + '</small>' +
        (rec ? '<div class="ax-rec">Рекомендуем здесь: <b>' + esc(pathName(rec.p)) + '</b> · ' + pc(rec.v) + (mapF.net ? '' : ' <small>(выберите мобильный или Wi-Fi - будет точнее)</small>') + '</div>' : '') +
        (pk.length ? '<div class="ax-list">' + pk.map(function (x) {
          return '<div class="ax-li ax-row"><span><b>' + esc(pathName(x.p)) + '</b><small>' + x.n + ' соед.' + (x.st ? ' · режется ' + Math.round(x.st * 100) + '%' : '') + (x.kbs ? ' · ' + Math.round(x.kbs) + ' КБ/с' : '') + '</small></span>' + bar(x.v, null, pc(x.v)) + '</div>';
        }).join('') + '</div>' : '<small class="dg-note">По протоколам в этом городе данных пока нет.</small>') + '</div>';
    }
    // стабильность по часам
    var hr = (bm && bm.hourly) || [];
    if (hr.length) {
      var by = {}, ks = {};
      hr.forEach(function (r) {
        if (mapF.asn && String(r.asn) !== String(mapF.asn)) return; if (mapF.net && r.net !== mapF.net) return;
        var b = by[r.h] || (by[r.h] = {});
        Object.keys(r.paths || {}).forEach(function (p) { var s = r.paths[p], t = b[p] || (b[p] = { ok: 0, fail: 0, stall: 0 }); t.ok += s.ok || 0; t.fail += s.fail || 0; t.stall += s.stall || 0; ks[p] = (ks[p] || 0) + (s.ok || 0) + (s.fail || 0) + (s.stall || 0); });
      });
      var hs = Object.keys(by).map(Number).sort(function (a, b) { return a - b; });
      var top = mapF.path ? [mapF.path] : Object.keys(ks).sort(function (a, b) { return ks[b] - ks[a]; }).slice(0, 5);
      if (hs.length > 1) h += sec('Стабильность по часам', 'доля соединений без обрыва и отказа · каждый час') + lineChart(top.map(function (p, i) {
        return { name: pathName(p), col: kcol(p, i), pts: hs.map(function (t) { var s = by[t][p]; return s ? succ(s) : null; }) };
      }), hs.map(hm), (bm.probe_note || 'Замеры: соединения людей на серверах + проверки из наших приложений до подключения и раз в час.'));
    } else h += sec('Стабильность по часам') + '<small class="dg-note">График по каждому протоколу по часам появится, когда сервер начнёт отдавать замеры (задача Codex: проверка до подключения и раз в час).</small>';
    return h;
  }
  function drawMap() {
    var cv = sh && sh.querySelector('#ax-map-cv'), M = window.RU_MAP; if (!cv || !M || !cv.getContext) return;
    var cells = mapCells(), w = cv.clientWidth || 340, hgt = Math.round(w * M.rows / M.cols), dpr = Math.min(window.devicePixelRatio || 1, 2), s = w / M.cols;
    cv.style.height = hgt + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr);
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mapPts = cells.list.map(function (x) { var q = M.xy(x.lat, x.lon); return { x: (q.x + .5) * s, y: (q.y + .5) * s, c: x, v: cells.full ? cellVal(x) : null }; });
    var t0 = animOn ? performance.now() : 0;
    (function frame(now) {
      var k = t0 ? Math.max(0.02, Math.min(1, (now - t0) / 700)) : 1, e = 1 - Math.pow(1 - k, 3);
      ctx.clearRect(0, 0, w, hgt);
      ctx.fillStyle = 'rgba(214,172,82,.18)';
      for (var i = 0; i < M.dots.length; i += 2) { ctx.beginPath(); ctx.arc((M.dots[i] + .5) * s, (M.dots[i + 1] + .5) * s, s * .26, 0, 6.283); ctx.fill(); }
      mapPts.slice().sort(function (a, b) { return (a.c.people || 0) - (b.c.people || 0); }).forEach(function (p) {
        var r = s * (1.2 + Math.min(2.6, Math.log(1 + (p.c.people || 0)) * .95)) * e, col = cells.full ? (p.v == null ? '#6d6a63' : scol(p.v)) : (p.c.online ? '#7fe07a' : '#c9a24a');
        var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.6); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = .55; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, r * .75, 0, 6.283); ctx.fill();
        if (p.c.c === mapSel) { ctx.strokeStyle = '#fff4cf'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.5 + 2, 0, 6.283); ctx.stroke(); }
      });
      if (k < 1) requestAnimationFrame(frame);
    })(t0 || 0);
    cv.onclick = function (ev) {
      var rc = cv.getBoundingClientRect(), mx = ev.clientX - rc.left, my = ev.clientY - rc.top, best = null, bd = 24;
      mapPts.forEach(function (p) { var d = Math.hypot(p.x - mx, p.y - my); if (d < bd) { bd = d; best = p; } });
      mapSel = best ? (mapSel === best.c.c ? '' : best.c.c) : ''; render();
    };
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mf]'); if (!b || !sh || !sh.contains(b)) return;
    var mk = b.getAttribute('data-mf'), mv = b.getAttribute('data-mv');
    if (b.classList.contains('ax-hr') && String(mapF[mk]) === mv) mv = '';   // повторное нажатие на оператора в таблице - снять фильтр
    mapF[mk] = mv; mapSel = ''; if (mk !== 'path') loadV2(); render();
  });

  // ======================= 30.09 20:40: MOZG v2 - одна страница (владелец: скорость, отдача, пинг; оператор × мобильная/Wi-Fi) =======================
  // Один фильтр сверху (оператор, связь, 24 ч / 7 дней) управляет всем ниже: показатели со сравнением с прошлым периодом, воронка связи,
  // пузырьки «скорость × пинг», рейтинг протоколов, по часам (успех / скорость / пинг), тепловая карта с переключателем, светофор, карта.
  var segH = 24, heatM = 'success', v2Busy = false, segOwn = false, mzHelpD = 1;   // segOwn - режим «владелец»: только мои устройства (owner=1)
  function loadV2() {
    v2Busy = true;
    if (tab === 'brain' && typeof loadV3 === 'function') loadV3();
    var u = '/api/admin/brain/v2?hours=' + segH + '&asn=' + (mapF.asn || 0) + '&net=' + (mapF.net || '') + (segOwn ? '&owner=1' : '');
    return fetch(u, { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { data = data || {}; data.v2 = d; }, function () {}).then(function () { v2Busy = false; if (tab === 'brain') render(); });
  }
  // линии с произвольной шкалой: opt {min, max, fmt, inv}
  function lineChart2(series, labels, opt) {
    var W = 320, H = 96, L = 34, R = 6, T = 8, B = 16, n = labels.length; if (n < 2) return '';
    var mn = opt.min != null ? opt.min : 0, mx = opt.max;
    if (mx == null) { mx = 0; series.forEach(function (s) { s.pts.forEach(function (v) { if (v != null && v > mx) mx = v; }); }); mx = mx ? mx * 1.12 : 1; }
    var x = function (i) { return L + i * (W - L - R) / (n - 1); }, y = function (v) { return T + (1 - (Math.max(mn, Math.min(mx, v)) - mn) / (mx - mn || 1)) * (H - T - B); };
    var g = [0, 0.5, 1].map(function (k) { var v = mn + (mx - mn) * k; return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="ax-grid"/><text x="2" y="' + (y(v) + 3).toFixed(1) + '" class="ax-ax">' + esc(opt.fmt(v)) + '</text>'; }).join('');
    var step = Math.max(1, Math.ceil(n / 6)), lx = labels.map(function (t, i) { return i % step && i !== n - 1 ? '' : '<text x="' + x(i).toFixed(1) + '" y="' + (H - 3) + '" class="ax-ax" text-anchor="middle">' + esc(t) + '</text>'; }).join('');
    var ls = series.map(function (s, si) {
      var d = '', pen = false;
      s.pts.forEach(function (v, i) { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
      return d ? '<path d="' + d + '" pathLength="1" class="ax-line" style="stroke:' + s.col + ';animation-delay:' + (si * 90) + 'ms"/>' : '';
    }).join('');
    var mk = (opt.marks || []).map(function (m) { return '<line x1="' + x(m.i).toFixed(1) + '" x2="' + x(m.i).toFixed(1) + '" y1="' + T + '" y2="' + (H - B) + '" class="ax-mark" style="stroke:' + m.col + '"/><text x="' + x(m.i).toFixed(1) + '" y="' + (T + 7) + '" class="ax-mk" text-anchor="middle">' + (m.t || '▲') + '</text>'; }).join('');
    return '<div class="ax-chart ax-mini"><div class="ax-mini-t">' + opt.title + '</div><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + g + lx + mk + ls + '</svg></div>';
  }
  function mb(v) { return v == null ? '—' : (v >= 10 ? Math.round(v) : (Math.round(v * 10) / 10)) + ' Мбит/с'; }
  function ms(v) { return v == null ? '—' : Math.round(v) + ' мс'; }
  function kpiTile(label, v, prev, fmt, better, i) {
    var dl = '';
    if (v != null && prev != null && prev !== 0) {
      var up = v > prev, same = Math.abs(v - prev) / Math.abs(prev) < 0.03, good = better === 'up' ? up : !up;
      dl = same ? '<i class="ax-d">≈</i>' : '<i class="ax-d ' + (good ? 'is-ok' : 'is-down') + '">' + (up ? '▲' : '▼') + ' ' + esc(fmt(prev)) + '</i>';
    }
    return '<div class="ax-tile ax-k" style="--i:' + i + '"><small>' + label + '</small><b>' + esc(v == null ? '—' : fmt(v)) + '</b><em>' + (dl || (v == null ? 'копится' : 'как раньше')) + '</em></div>';
  }
  var FSTEP = { dns: 'DNS', site: 'Сайт', sub: 'Подписка', ip: 'Сервер', tls: 'Рукопожатие', '16kb': '> 16 КБ', stable1h: 'Стабильный час' };
  function attemptLedgerHtml(a) {
    if (!a || !a.available) return '<small class="dg-note">Журнал попыток пока недоступен.</small>';
    var t = a.totals || {}, rows = a.rows || [];
    var h = sec('Попытки подключения', 'повторные записи объединены; отмена показана отдельно');
    h += '<small class="dg-note">Всего: ' + nn(t.attempts || 0) +
      ' · подключено: ' + nn(t.connected || 0) + ' · ошибки: ' + nn((t.failed || 0) + (t.timeout || 0)) +
      ' · отменено: ' + nn(t.cancelled || 0) + ' · без результата: ' + nn(t.pending || 0) +
      ' · противоречивые записи: ' + nn(t.conflicting || 0) + '.</small>';
    h += '<div class="ax-list">' + rows.slice(0, 30).map(function (x) {
      return '<div class="ax-li"><b>' + esc(pathName(x.protocol)) + '</b><small>' +
        esc([x.platform || 'неизвестное устройство', x.version || 'версия неизвестна',
          x.observed_asn ? 'Наблюдаемый AS' + x.observed_asn : 'провайдер неизвестен', x.net || 'сеть неизвестна',
          x.identity_source === 'app' || x.identity_source === 'telegram' ? 'вход подтверждён' : 'вход не подтверждён',
          x.entitlement_at_receipt === 'time_active' ? 'время было доступно при получении журнала' :
            x.entitlement_at_receipt === 'time_expired' ? 'время истекло при получении журнала' : 'состояние доступа неизвестно'].join(' · ')) +
        '</small><small>Попыток: ' + nn(x.attempts || 0) + ' · подключено: ' + nn(x.connected || 0) +
        ' · ошибки: ' + nn((x.failed || 0) + (x.timeout || 0)) + ' · отменено: ' + nn(x.cancelled || 0) +
        ' · проверок передачи ≥16 КБ: ' + nn(x.useful_probe_reported || 0) + '</small></div>';
    }).join('') + '</div>';
    if (a.truncated || rows.length > 30) h += '<small class="dg-note">Показана часть данных; уменьшите период или выберите фильтр.</small>';
    return h + '<small class="dg-note">' + esc(a.note || '') +
      ' Адрес отправителя журнала может отличаться от сети пользователя. Эти данные сами по себе не доказывают блокировку протокола.</small>';
  }
  function v2View() {
    var v = data.v2;
    if (!v) return v2Busy || v === undefined ? '<div class="ax-skel"><i></i><i></i><i></i><i></i></div>' : '';
    var k = v.kpi || {}, p = k.prev || {}, h = '';
    h += attemptLedgerHtml(v.attempts);
    // 1. показатели
    h += '<div class="ax-kpis">' +
      kpiTile('Успех', k.success, p.success, function (x) { return pc(x); }, 'up', 0) +
      kpiTile('Скорость ↓', k.down_mbps, p.down_mbps, mb, 'up', 1) +
      kpiTile('Отдача ↑', k.up_mbps, p.up_mbps, mb, 'up', 2) +
      kpiTile('Пинг', k.ping_ms, p.ping_ms, ms, 'down', 3) +
      kpiTile('Обрывы 16 КБ', k.stall, p.stall, function (x) { return (Math.round(x * 1000) / 10) + '%'; }, 'down', 4) +
      kpiTile('Людей', k.people, p.people, function (x) { return nn(x); }, 'up', 5) + '</div>';
    h += '<small class="dg-note">' + (segOwn ? (v.owner ? '👤 Только Ваши устройства. ' : '👤 Сервер пока не умеет режим «владелец» - показаны люди. ') : '') + 'Сравнение (▲▼) - с прошлым таким же периодом (' + rngTxt(segH / 24) + ')' + '. Замеров: ' + nn(k.n || 0) + '.</small>';
    // 30.09 21:00 (панель 3.0): инциденты сегмента - первыми, с причиной / влиянием / действием / уверенностью
    h += incidentsHtml(deriveIncidents().filter(function (x) { return (!mapF.asn || String(x.asn) === String(mapF.asn)) && (!mapF.net || !x.net || x.net === mapF.net); }), false);
    // 2. воронка
    var fs = (v.funnel || []), fmax = 0;
    fs.forEach(function (f) { var t = (f.ok || 0) + (f.fail || 0); if (t > fmax) fmax = t; });
    var worst = null; fs.forEach(function (f) { if (f.ok != null && f.fail != null && f.ok + f.fail > 0) { var r = f.ok / (f.ok + f.fail); if (!worst || r < worst.r) worst = { s: f.step, r: r }; } });
    // 30.09 21:00: воронка горизонтальная (совет из разбора: не Sankey и не список) - столбик = доля прошедших шаг, худший шаг подсвечен
    var FSTEP_S = { dns: 'DNS', site: 'Сайт', sub: 'Подписка', ip: 'Сервер', tls: 'TLS', '16kb': '16 КБ', stable1h: 'Час' };
    h += sec('Воронка связи', 'где теряются соединения · столбик = доля прошедших шаг') + '<div class="ax-fun">' + fs.map(function (f, i) {
      var t = (f.ok || 0) + (f.fail || 0), r = f.ok != null && f.fail != null && t ? f.ok / t : null, na = f.ok == null, bad = worst && worst.s === f.step && r != null && r < 0.97;
      var hh = r == null ? (na ? 0 : 100) : Math.max(6, r * 100);
      return '<div class="ax-fst' + (bad ? ' is-bad' : '') + (na ? ' is-na' : '') + '" style="--i:' + i + '"><em>' + (r == null ? (na ? '—' : nn(f.ok)) : pc(r)) + '</em><span class="ax-fsb"><i style="height:' + hh.toFixed(0) + '%;background:' + (r == null ? 'rgba(243,213,138,.35)' : scol(r)) + '"></i></span><b>' + (i + 1) + '</b><small>' + esc(FSTEP_S[f.step] || f.step) + '</small></div>';
    }).join('') + '</div>';
    var wf = worst && fs.filter(function (f) { return f.step === worst.s; })[0];
    h += '<small class="dg-note">' + (worst && worst.r < 0.97 ? 'Больше всего теряем на шаге «' + esc(FSTEP[worst.s] || worst.s) + '»' + (wf && wf.top_reason ? ': ' + esc(wf.top_reason) : '') + '. ' : '') + 'DNS и «Сайт» - из замеров приложений (probe_funnel).</small>';
    // 3. протоколы: пузырьки скорость × пинг + рейтинг
    var pr = (v.protocols || []);
    var sp = pr.filter(function (x) { return x.down_mbps != null && x.ping_ms != null; });
    h += sec('Протоколы', 'правее - быстрее · выше - ближе · размер - люди · цвет - успех · бледные - мало данных');
    if (sp.length) {
      var W = 320, Hh = 190, L = 30, B = 20, mxs = Math.max.apply(null, sp.map(function (x) { return x.down_mbps; })) * 1.15 || 1, mxp = Math.max.apply(null, sp.map(function (x) { return x.ping_ms; })) * 1.15 || 1;
      var X = function (s) { return L + s / mxs * (W - L - 10); }, Y = function (pp) { return 8 + pp / mxp * (Hh - B - 12); };
      var grid = [0.5, 1].map(function (q) { return '<line x1="' + X(mxs * q / 1.15).toFixed(1) + '" x2="' + X(mxs * q / 1.15).toFixed(1) + '" y1="6" y2="' + (Hh - B) + '" class="ax-grid"/><text x="' + X(mxs * q / 1.15).toFixed(1) + '" y="' + (Hh - 5) + '" class="ax-ax" text-anchor="middle">' + mb(mxs * q / 1.15) + '</text>'; }).join('') +
        [0.5, 1].map(function (q) { return '<text x="2" y="' + (Y(mxp * q / 1.15) + 3).toFixed(1) + '" class="ax-ax">' + ms(mxp * q / 1.15) + '</text>'; }).join('');
      var bub = sp.slice().sort(function (a, b) { return (b.people || 0) - (a.people || 0); }).map(function (x, i) {
        var r = 5 + Math.sqrt(x.people || 1) * 3.2, cx = X(x.down_mbps), cy = Y(x.ping_ms);
        return '<g class="ax-bub" style="--i:' + i + '"><circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + scol(x.success) + '" fill-opacity="' + (x.confident ? '.78' : '.3') + '" stroke="' + kcol(x.path, i) + '" stroke-width="1.5"' + (x.confident ? '' : ' stroke-dasharray="3 2"') + '/>' +
          '<text x="' + cx.toFixed(1) + '" y="' + (cy - r - 3).toFixed(1) + '" class="ax-bt" text-anchor="middle">' + esc(pathName(x.path)) + '</text></g>';
      }).join('');
      h += '<div class="ax-chart"><svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="xMidYMid meet">' + grid + bub + '</svg></div>';
    } else h += '<small class="dg-note">Скорость и пинг серверы пишут с 20:25 30.09 - пузырьки появятся, как накопятся данные. Пока - рейтинг по успеху и обрывам.</small>';
    if (pr.length) h += '<div class="ax-list">' + pr.slice(0, 10).map(function (x, i) {
      return '<div class="ax-li ax-row ax-pr' + (x.confident ? '' : ' is-few') + '" style="--i:' + i + '"><span><b>' + (i === 0 && x.confident ? '⭐ ' : '') + esc(pathName(x.path)) + '</b><small>' +
        [pc(x.success) + ' успех', x.stall != null ? 'обрывы ' + Math.round(x.stall * 100) + '%' : '', x.down_mbps != null ? '↓ ' + mb(x.down_mbps) + (x.down_p10 != null ? ' (хуже ' + mb(x.down_p10) + ')' : '') : '',
         x.up_mbps != null ? '↑ ' + mb(x.up_mbps) : '', x.ping_ms != null ? ms(x.ping_ms) + (x.jitter_ms != null ? ' ±' + Math.round(x.jitter_ms) : '') : '', '👤 ' + (x.people || 0),
         x.confident ? '' : 'мало данных'].filter(Boolean).join(' · ') + '</small></span>' + bar(x.score / 100, kcol(x.path, i), x.score) + '</div>';
    }).join('') + '</div><small class="dg-note">Оценка 0-100: успех с поправкой на объём данных × доля без обрывов. Бледные - меньше 30 замеров.</small>';
    // 4. по часам
    var hr = v.hourly || [];
    if (hr.length > 1) {
      var tot = {}; hr.forEach(function (x) { Object.keys(x.paths || {}).forEach(function (pp) { tot[pp] = (tot[pp] || 0) + (x.paths[pp].n || 0); }); });
      var top = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; }).slice(0, 4), labs = hr.map(function (x) { return segH > 24 ? new Date(x.h * 1000).toLocaleDateString('ru-RU', { day: '2-digit' }) + ' ' + hm(x.h) : hm(x.h); });
      var ser = function (f) { return top.map(function (pp, i) { return { name: pathName(pp), col: kcol(pp, i), pts: hr.map(function (x) { var q = (x.paths || {})[pp]; return q ? f(q) : null; }) }; }); };
      h += sec('По часам', top.map(function (pp, i) { return '<i class="ax-sw" style="background:' + kcol(pp, i) + '"></i>' + esc(pathName(pp)); }).join(' '));
      // 30.09 21:00: отметки решений Мозга и тревог на графике (как аннотации в Cloudflare Radar)
      var marks = [];
      ((data.brain || {}).decisions || []).concat(v.anomalies || []).forEach(function (d) {
        if (mapF.asn && d.asn != null && String(d.asn) !== String(mapF.asn)) return;
        var best = -1, bd = 1e12; hr.forEach(function (x, i) { var dd = Math.abs((x.h || 0) - (d.ts || 0)); if (dd < bd) { bd = dd; best = i; } });
        if (best >= 0 && bd < 3600) marks.push({ i: best, col: d.metric || d.text && !d.to ? '#ef6b5b' : '#f3d58a', t: d.to ? '🧠' : '⚡' });
      });
      // 01.10: жалобы людей (не владельца) в этот час - 💬; выбран оператор/сеть - только его жалобы
      var fbN = 0;
      fbPeople().forEach(function (f) {
        if (mapF.asn && String(f.asn) !== String(mapF.asn)) return;
        if (mapF.net && f.net && (mapF.net === 'mobile' ? f.net === 'wired' : f.net !== 'wired')) return;
        var best = -1, bd = 1e12; hr.forEach(function (x, i) { var dd = Math.abs((x.h || 0) + 1800 - (f.ts || 0)); if (dd < bd) { bd = dd; best = i; } });
        if (best >= 0 && bd <= 1800) { marks.push({ i: best, col: '#9cc4ff', t: '💬' }); fbN++; }
      });
      h += lineChart2(ser(function (q) { return q.success; }), labs, { min: 0.5, max: 1, fmt: function (x) { return Math.round(x * 100) + '%'; }, title: 'Успех' + (marks.length ? ' · 🧠 решение · ⚡ тревога' + (fbN ? ' · 💬 жалоба' : '') : ''), marks: marks });
      var sd = ser(function (q) { return q.down_mbps; }), spg = ser(function (q) { return q.ping_ms; });
      var has = function (s) { return s.some(function (z) { return z.pts.some(function (x) { return x != null; }); }); };
      h += has(sd) ? lineChart2(sd, labs, { fmt: function (x) { return x >= 10 ? Math.round(x) : x.toFixed(1); }, title: 'Скорость, Мбит/с' }) : '';
      h += has(spg) ? lineChart2(spg, labs, { fmt: function (x) { return Math.round(x); }, title: 'Пинг, мс' }) : '';
    }
    // 5. тепловая карта с переключателем
    var ht = v.heat || {};
    if ((ht.ops || []).length && (ht.paths || []).length) {
      var M3 = { success: ['Успех', function (x) { return x == null ? null : x; }, function (x) { return Math.round(x * 100); }],
                 down_mbps: ['Скорость', null, function (x) { return x >= 10 ? Math.round(x) : x.toFixed(1); }],
                 ping_ms: ['Пинг', null, function (x) { return Math.round(x); }] };
      var mat = ht[heatM] || [], all = []; mat.forEach(function (r) { r.forEach(function (x) { if (x != null) all.push(x); }); });
      var mxv = Math.max.apply(null, all.concat([0.0001])), mnv = Math.min.apply(null, all.concat([mxv]));
      var norm = function (x) { if (x == null) return null; if (heatM === 'success') return x; var q = (x - mnv) / ((mxv - mnv) || 1); return heatM === 'ping_ms' ? 1 - q * 0.4 : 0.6 + q * 0.4; };
      h += sec('Операторы × протоколы', '<span class="ax-hm">' + Object.keys(M3).map(function (m) { return '<button type="button" data-heatm="' + m + '" class="' + (heatM === m ? 'is-on' : '') + '">' + M3[m][0] + '</button>'; }).join('') + '</span>');
      h += '<div class="ax-heat" style="--cols:' + ht.paths.length + '"><div class="ax-hr ax-hh"><span></span>' + ht.paths.map(function (pp) { return '<em>' + esc(pathName(pp).replace(' · ', ' ')) + '</em>'; }).join('') + '</div>' +
        ht.ops.map(function (a, ri) {
          return '<div class="ax-hr" data-mf="asn" data-mv="' + a + '"><span><b>' + esc(String(ht.isp[ri] || ('AS' + a)).replace(/\s*\(.*\)/, '')) + '</b></span>' + (mat[ri] || []).map(function (x, ci) {
            var nN = ht.n && ht.n[ri] ? ht.n[ri][ci] : null;
            return '<i class="ax-hc' + (nN != null && nN < 30 ? ' is-few' : '') + '" style="background:' + scol(norm(x)) + ';--i:' + (ri * 3 + ci) + '" title="' + (nN != null ? 'наблюдений ' + nN : '') + '">' + (x == null ? '·' : M3[heatM][2](x)) + (nN != null ? '<s>n=' + nN + '</s>' : '') + '</i>'; }).join('') + '</div>';
        }).join('') + '</div><small class="dg-note">' + (heatM === 'success' ? '% удачных' : heatM === 'down_mbps' ? 'Мбит/с, зелёный - быстрее' : 'мс, зелёный - ближе') + ' · нажмите оператора - фильтр страницы.</small>';
    }
    // 6. светофор ограничений
    var lim = (v.limits || []).filter(function (x) { return x.isp; });
    if (lim.length) {
      var LC = function (s) { return s === 'ok' ? '<i class="ax-tl is-ok" title="работает">●</i>' : s === 'block' ? '<i class="ax-tl is-down" title="заблокировано">●</i>' : s === 'partial' ? '<i class="ax-tl is-warn" title="частично">●</i>' : '<i class="ax-tl" title="нет данных">○</i>'; };
      var cutS = function (x) { return x == null ? 'unknown' : x < 0.02 ? 'ok' : x < 0.1 ? 'partial' : 'block'; };
      h += sec('Ограничения провайдеров', '● работает · ● частично · ● блок · ○ нет данных') + '<div class="ax-limits"><div class="ax-lr ax-lh"><span></span><em>Домен</em><em>IP</em><em>SNI</em><em>16 КБ</em><em>UDP</em><em>Белые<br>списки</em></div>' +
        lim.slice(0, 14).map(function (x) {
          return '<div class="ax-lr"><span><b>' + esc(String(x.isp).replace(/\s*\(.*\)/, '')) + '</b><small>' + (x.net === 'mobile' ? '📶 мобильный' : x.net === 'wired' ? '🏠 Wi-Fi' : '') + '</small></span>' +
            LC(x.domain) + LC(x.ip) + LC(x.sni) + LC(cutS(x.cut16)) + LC(x.udp) + LC(x.whitelist) + '</div>';
        }).join('') + '</div><small class="dg-note">Домен, IP, SNI и белые списки заполнятся замерами приложений (probe_funnel).</small>';
    }
    return h;
  }
  // ======================= 01.10 00:30: MOZG v3 - «как решает мозг» (владелец: «максимально детально, разные графики») =======================
  // Вкладка MOZG делится на 4 экрана: Сеть (v2, как было) · Решения (порядок путей v3 по сегментам, оценки с доверительным интервалом,
  // закрытые пути и почему, карантин, проба, эксперименты, тревоги) · Отказы (что именно режут, где рвётся по байтам, мгновенные
  // переключения, раздача) · Система (переключатели, хост проверки ⭐, replay v3 против v1, ядра Happ/INCY, проверки до подключения).
  // Данные - GET /api/admin/brain/v3 (контракт в SYSTEM.md); пока сервер не отдаёт - честная пометка, без выдумок.
  var mzV = 'net', v3Busy = false;
  function loadV3() {
    v3Busy = true;
    if (fb === null && typeof loadFb === 'function') loadFb();   // 01.10: жалобы - отметки на графиках MOZG и счёт по операторам
    var u = '/api/admin/brain/v3?hours=' + segH + '&asn=' + (mapF.asn || 0) + '&net=' + (mapF.net || '');
    return fetch(u, { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { data = data || {}; data.v3 = d ? v3norm(d) : null; }, function () { data = data || {}; data.v3 = null; })
      .then(function () { v3Busy = false; if (tab === 'brain') render(); });
  }
  // ответ сервера (контракт SYSTEM.md, backend/brain_v3.py) -> вид для экранов панели
  function v3norm(d) {
    var o = { version: d.version, ts: d.ts, solver_updated: d.solver_updated, src_age_s: d.src_age_s, net_global: d.net_global || {}, unhealthy: d.unhealthy || [], alarms: d.alarms || [], seg_hist: d.seg_hist || [], fp_person: d.fp_person || [], accuracy: d.accuracy || {} };
    o.seg = (d.seg || []).map(function (s) {
      var arms = {}, q = {}, P = s.paths || s.arms || {};
      Object.keys(P).forEach(function (a) { var r = P[a] || {}; arms[a] = Object.assign({}, r, { prior: r.own === false || !!r.prior }); if (r.quarantine_until) q[a] = r.quarantine_until; });
      if (s.explore && s.order && arms[s.order[0]]) arms[s.order[0]].explore = true;
      return Object.assign({}, s, { arms: arms, quarantine: Object.assign({}, s.quarantine || {}, q), v1_first: s.differs_v1 === false ? '' : s.v1_first });
    });
    o.experiments = (d.experiments || []).map(function (e) { return Object.assign({}, e, { n: e.n != null ? e.n : (e.n_treatment || 0), p_canary: e.p_canary != null ? e.p_canary : e.success_treatment, p_control: e.p_control != null ? e.p_control : e.success_control, status: e.status === 'done' ? 'done' : e.status }); });
    var fl = d.flags || {};
    o.flags = Array.isArray(fl) ? fl : Object.keys(fl).map(function (k) { var f = fl[k] || {}; return { name: k, value: f.value, since: f.since, where: f.where }; });
    var f = d.failures || {}, rows = {};
    (f.by_class || []).forEach(function (x) { var k = x.asn + '|' + (x.net || ''); var r = rows[k] = rows[k] || { asn: x.asn, isp: x.isp, net: x.net, bad: 0, people: 0, by: {} }; r.by[x.failure_class] = (r.by[x.failure_class] || 0) + (x.n || 0); if (x.failure_class !== 'NONE') r.bad += x.n || 0; r.people = Math.max(r.people, x.people || 0); });
    o.failures = { n: (f.by_class || []).length, rows: f.rows || Object.keys(rows).map(function (k) { return rows[k]; }), causes: (f.causes || []).map(function (c) { return { text: c.cause_ru || c.text || c.cause, n: c.n, conf: c.confidence != null ? c.confidence : c.conf }; }) };
    var BK = ['<8K', '8-16K', '16-24K', '24-32K', '32-64K', '>64K'];
    o.cut_hist = Array.isArray(d.cut_hist) ? { buckets: CUT_B, rows: d.cut_hist.map(function (r) { return { path: r.path, asn: r.asn, isp: r.isp, n: r.n, b: BK.map(function (k) { return (r.buckets || {})[k] || 0; }), close: r.close || {} }; }) } : (d.cut_hist || {});
    var hs = d.hotswitch || {}, bn = {};
    (hs.devices || []).forEach(function (x) { Object.keys(x.net || {}).forEach(function (k) { var kk = k === 'wifi' ? 'wired' : k; bn[kk] = (bn[kk] || 0) + x.net[k]; }); });
    o.hotswitch = hs.n == null && hs.total == null ? {} : { total: hs.total != null ? hs.total : hs.n, confirmed: hs.confirmed, bursts: hs.bursts != null ? hs.bursts : hs.burst_lt60s, hourly: hs.hourly || [], by_net: hs.by_net || bn,
      devices: (hs.devices || []).map(function (x) { var nk = Object.keys(x.net || {}).sort(function (a, b) { return x.net[b] - x.net[a]; })[0]; return { dev_h: x.device_h || x.dev_h, label: x.label || ((x.who || 'устройство') + ' #' + String(x.device_h || '').slice(0, 6)), n: x.n, confirmed: x.confirmed, net: typeof x.net === 'string' ? x.net : nk === 'wifi' ? 'wired' : nk }; }) };
    o.hotspot = { rows: (Array.isArray(d.hotspot) ? d.hotspot : ((d.hotspot || {}).rows || [])).filter(function (r) { return (r.hotspot_share != null ? r.hotspot_share : r.share) > 0; }).map(function (r) {
      return { asn: r.asn, isp: String(r.isp || '').replace(/\s*\(.*\)/, '') + (r.who ? ' · ' + r.who : ''), net: r.net, n: r.n, share: r.share != null ? r.share : r.hotspot_share, success_hot: r.success_hot != null ? r.success_hot : r.success_hotspot, success_other: r.success_other != null ? r.success_other : r.success_direct }; }) };
    var pr = d.precheck || {};
    o.precheck = { n: pr.n != null ? pr.n : pr.diag_runs, people: pr.people, found: pr.found || {}, last: pr.last || [], note: pr.get_page };
    var co = d.cores || {};
    o.cores = co.rows ? co : { total: co.people, bad_total: co.bad_core_26_9_plus, unknown: co.unknown_core, rows: Object.keys(co.census || {}).map(function (k) { var c = co.census[k] || {}; var core = c.core && c.core !== '?' ? c.core : ''; return { client: k, core: core || 'неизвестно', n: c.n, bad: !!(core && /^26\.(9|1\d)/.test(core)) }; }) };
    var ph = d.probe_host || {};
    o.probe_host = { alive: ph.alive != null ? ph.alive : ph.active == null ? null : ph.active === 'active' || ph.active === true, full32_share_1h: ph.full32_share_1h != null ? ph.full32_share_1h : ph.full_share, n_1h: ph.n_1h != null ? ph.n_1h : ph.req_1h, by_server: ph.by_server };
    var rp = d.replay || {};
    o.replay = Object.assign({}, rp, { nodata: rp.nodata != null ? rp.nodata : rp.no_data });
    return o;
  }
  var MZV = [['net', 'Сеть'], ['dec', 'Решения'], ['fail', 'Отказы'], ['sys', 'Система']];
  function mzTabs() {
    var v = data.v3 || {}, act = (v.experiments || []).filter(function (e) { return e.status === 'active'; }).length;
    var al = (v.alarms || []).length, off = (v.probe_host && v.probe_host.alive === false) ? 1 : 0;
    var bd = { dec: act + al, sys: off };
    return '<div class="ax-seg mz-tabs">' + MZV.map(function (x) {
      return '<button type="button" data-mzv="' + x[0] + '" class="' + (mzV === x[0] ? 'is-on' : '') + '">' + x[1] + (bd[x[0]] ? '<em>' + bd[x[0]] + '</em>' : '') + '</button>';
    }).join('') + '</div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mzv]'); if (!b || !sh || !sh.contains(b)) return;
    mzV = b.getAttribute('data-mzv');
    if (mzV !== 'net' && data.v3 === undefined && !v3Busy) loadV3();
    animNext(); render();
  });
  function v3Wait() {
    if (data.v3 === undefined || v3Busy && !data.v3) return '<div class="ax-skel"><i></i><i></i><i></i><i></i></div>';
    return '<div class="mz-na"><b>Сервер ещё не отдаёт данные решателя</b><small>Нужен адрес /api/admin/brain/v3 (задание Codex 01.10 00:26). Экран оживёт сам, как только он появится.</small></div>';
  }
  // ---- общие кусочки ----
  var NET_I = { mobile: '📶', wired: '🏠', hotspot: '📡', other: '·' }, NET_T = { mobile: 'мобильная', wired: 'Wi-Fi / домашний', hotspot: 'раздача', other: 'другая' };
  function segName(s) { return esc(String(s.isp || ('AS' + s.asn)).replace(/\s*\(.*\)/, '')) + (s.net ? ' <small>' + (NET_I[s.net] || '') + ' ' + (NET_T[s.net] || esc(s.net)) + '</small>' : '') + (s.region ? ' <small>· ' + esc(s.region) + '</small>' : ''); }
  function inSeg(x) { return (!mapF.asn || String(x.asn) === String(mapF.asn)) && (!mapF.net || !x.net || x.net === mapF.net); }
  function ci95(p, n) { if (p == null) return null; n = Math.max(0, +n || 0); var e = 1.96 * Math.sqrt(Math.max(p * (1 - p), 0.0025) / (n + 2)); return [Math.max(0, p - e), Math.min(1, p + e)]; }
  function hhmm(ts) { return ts ? hm(ts) : '—'; }
  function pct1(x) { return x == null ? '—' : (Math.round(x * 1000) / 10) + '%'; }
  // 100%-полоса из частей [{v, col, t}]
  function stack(parts, cls) {
    var tot = 0; parts.forEach(function (p) { tot += p.v || 0; }); if (!tot) return '<span class="mz-stk is-empty ' + (cls || '') + '"></span>';
    return '<span class="mz-stk ' + (cls || '') + '">' + parts.filter(function (p) { return p.v; }).map(function (p) {
      return '<i style="width:' + (p.v * 100 / tot).toFixed(2) + '%;background:' + p.col + '" title="' + esc(p.t + ': ' + nn(p.v) + ' (' + Math.round(p.v * 100 / tot) + '%)') + '"></i>';
    }).join('') + '</span>';
  }
  function legend(items) { return '<div class="ax-leg">' + items.map(function (x) { return '<span><i style="background:' + x[1] + '"></i>' + x[0] + '</span>'; }).join('') + '</div>'; }
  // столбики: vals [[v, col]] , подписи, opt {h, fmt, hl: индекс подсветки, title, stackB: вторые значения поверх (подтверждённые)}
  function cols(vals, labels, opt) {
    opt = opt || {}; var W = 320, Hh = opt.h || 110, L = 26, R = 4, T = 14, B = 18, n = vals.length; if (!n) return '';
    var mx = 0; vals.forEach(function (v) { if ((v[0] || 0) > mx) mx = v[0]; }); (opt.pair || []).forEach(function (v) { if ((v || 0) > mx) mx = v; }); if (opt.max && opt.max > mx) mx = opt.max; if (!mx) mx = 1;
    var bw = (W - L - R) / n, g = '';
    [0.5, 1].forEach(function (k) { var y = T + (1 - k) * (Hh - T - B); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="ax-grid"/><text x="2" y="' + (y + 3).toFixed(1) + '" class="ax-ax">' + esc((opt.fmt || nn)(mx * k)) + '</text>'; });
    var step = Math.max(1, Math.ceil(n / (opt.maxLab || 8)));
    var bars = vals.map(function (v, i) {
      var h = (v[0] || 0) / mx * (Hh - T - B), x = L + i * bw + bw * 0.14, w = bw * 0.72, y = Hh - B - h;
      if (opt.pair) {   // 01.10 17:04: два столбика рядом (например, пинг NL-1 и NL-2)
        var w2 = bw * 0.36, x1 = L + i * bw + bw * 0.12, p2 = opt.pair[i] || 0, h2 = p2 / mx * (Hh - T - B);
        return '<rect class="ax-col" x="' + x1.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w2.toFixed(1) + '" height="' + Math.max(h, v[0] ? 1.5 : 0).toFixed(1) + '" rx="1.5" fill="' + v[1] + '"/>' +
          '<rect class="ax-col" x="' + (x1 + w2 + bw * 0.04).toFixed(1) + '" y="' + (Hh - B - h2).toFixed(1) + '" width="' + w2.toFixed(1) + '" height="' + Math.max(h2, p2 ? 1.5 : 0).toFixed(1) + '" rx="1.5" fill="' + opt.pairCol + '"/>' +
          ((i % step === 0 && !(i !== n - 1 && n - 1 - i < step && (n - 1) % step)) || (i === n - 1) ? '<text x="' + (L + i * bw + bw / 2).toFixed(1) + '" y="' + (Hh - 5) + '" class="ax-ax" text-anchor="middle">' + esc(labels[i]) + '</text>' : '');
      }
      var top = opt.stackB && opt.stackB[i] ? (opt.stackB[i] / mx) * (Hh - T - B) : 0;
      return '<rect class="ax-col" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(h, v[0] ? 1.5 : 0).toFixed(1) + '" rx="2" fill="' + v[1] + '"' + (opt.op && opt.op[i] < 1 ? ' fill-opacity="' + opt.op[i] + '"' : '') + ' style="animation-delay:' + (i * 22) + 'ms"/>' +
        (top ? '<rect class="ax-col" x="' + x.toFixed(1) + '" y="' + (Hh - B - top).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + top.toFixed(1) + '" rx="2" fill="' + (opt.stackCol || '#ef6b5b') + '" style="animation-delay:' + (i * 22 + 120) + 'ms"/>' : '') +
        (opt.vals && v[0] ? '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y - 3).toFixed(1) + '" class="ax-ax mz-cv" text-anchor="middle">' + esc((opt.vfmt || nn)(v[0])) + '</text>' : '') +
        ((i % step === 0 && !(i !== n - 1 && n - 1 - i < step && (n - 1) % step)) || (i === n - 1) ? '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (Hh - 5) + '" class="ax-ax" text-anchor="middle">' + esc(labels[i]) + '</text>' : '');
    }).join('');
    var hl = opt.hl != null ? '<rect x="' + (L + opt.hl * bw).toFixed(1) + '" y="' + T + '" width="' + bw.toFixed(1) + '" height="' + (Hh - T - B) + '" class="mz-hl"/>' : '';
    // 01.10 16:32 (владелец): линия цели пунктиром и отметки наших изменений (точка над столбиком, нажатие - что меняли)
    if (opt.goal != null && opt.goal <= mx) { var gy = T + (1 - opt.goal / mx) * (Hh - T - B); hl += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" class="ax-goal"/>'; }
    // 01.10 21:29 (владелец): линия «пора насторожиться» - красный пунктир с подписью
    if (opt.warn != null && opt.warn <= mx) { var wy = T + (1 - opt.warn / mx) * (Hh - T - B); hl += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + wy.toFixed(1) + '" y2="' + wy.toFixed(1) + '" class="ax-warn"/><text x="' + (W - R - 2) + '" y="' + (wy - 3).toFixed(1) + '" class="ax-ax ax-warnt" text-anchor="end">' + esc(opt.warnLab || '') + '</text>'; }
    var mk = (opt.marks || []).map(function (m) {
      var cx = L + (m.i + 0.5) * bw;
      return '<line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="7" y2="' + (Hh - B) + '" class="ax-mkl"/><circle cx="' + cx.toFixed(1) + '" cy="6" r="3.2" class="ax-mk"/>' +
        '<rect class="ax-hit" x="' + (cx - 7).toFixed(1) + '" y="0" width="14" height="' + T + '" data-tip="' + esc(m.tip) + '"></rect>';
    }).join('');
    // 01.10 (владелец: «больше интерактивных графиков»): касание столбика - подсказка «когда: сколько»
    var hits = vals.map(function (v, i) {
      var tl = opt.tipLab ? opt.tipLab[i] : labels[i], vv = v[0] == null ? '—' : (opt.vfmt || opt.fmt || nn)(v[0]);
      var tip = opt.tipFull ? tl : /\n$/.test(tl) ? vv + ' · ' + tl.replace(/\n$/, '') : tl + ': ' + vv;   // многострочная подсказка: сначала значение
      return '<rect class="ax-hit" x="' + (L + i * bw).toFixed(1) + '" y="' + T + '" width="' + bw.toFixed(1) + '" height="' + (Hh - T - B) + '" data-tip="' + esc(tip) + '"></rect>';
    }).join('');
    return '<div class="ax-chart ax-mini">' + (opt.title ? '<div class="ax-mini-t">' + opt.title + '</div>' : '') + '<svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none">' + hl + g + bars + hits + mk + '</svg></div>';
  }

  // 01.10 03:44 (владелец): подсказка сразу при наведении мыши (Mac/Windows), на телефоне - касание и ведение пальцем по графику
  var tipEl = null, tipT = 0, tipHit = null;
  // 01.10 19:44 (владелец): подсказка сразу и рядом с курсором/пальцем, никогда не выходит за края экрана
  var tipXY = null;
  function tipPlace() {
    if (!tipEl || !tipHit) return;
    var w = tipEl.offsetWidth, hh = tipEl.offsetHeight, W = window.innerWidth, Hh = window.innerHeight, x, y;
    if (tipXY) { x = tipXY[0] + 14; y = tipXY[1] - hh - 12; if (x + w > W - 8) x = tipXY[0] - w - 14; if (y < 8) y = tipXY[1] + 18; }
    else { var b = tipHit.getBoundingClientRect(); x = b.left + b.width / 2 - w / 2; y = b.top - hh - 6; if (y < 8) y = b.bottom + 6; }
    tipEl.style.left = Math.max(8, Math.min(W - w - 8, x)) + 'px'; tipEl.style.top = Math.max(8, Math.min(Hh - hh - 8, y)) + 'px';
  }
  function tipShow(r, sticky) {
    if (tipHit && tipHit !== r) tipHit.classList.remove('is-hit'); tipHit = r; r.classList.add('is-hit');
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'ax-tipb'; document.body.appendChild(tipEl); }
    var t = r.getAttribute('data-tip'); if (tipEl.textContent !== t) tipEl.textContent = t; tipEl.classList.add('is-on');
    tipPlace();
    clearTimeout(tipT); if (sticky) tipT = setTimeout(tipHide, 2200);
  }
  document.addEventListener('mousemove', function (e) { tipXY = [e.clientX, e.clientY]; if (tipHit) tipPlace(); }, { passive: true });
  document.addEventListener('touchstart', function (e) { var t = e.touches && e.touches[0]; if (t) tipXY = [t.clientX, t.clientY]; }, { passive: true });
  function tipHide() { clearTimeout(tipT); if (tipEl) tipEl.classList.remove('is-on'); if (tipHit) tipHit.classList.remove('is-hit'); tipHit = null; }
  document.addEventListener('mouseover', function (e) {
    var r = e.target.closest && e.target.closest('.ax-hit'); if (!r || !sh || !sh.contains(r)) { if (tipHit && !(e.target.closest && e.target.closest('.ax-chart'))) tipHide(); return; }
    tipShow(r, false);
  });
  document.addEventListener('mouseout', function (e) {
    var r = e.target.closest && e.target.closest('.ax-chart'); if (r && !(e.relatedTarget && r.contains(e.relatedTarget))) tipHide();
  });
  document.addEventListener('click', function (e) {
    var r = e.target.closest && e.target.closest('.ax-hit'); if (!r || !sh || !sh.contains(r)) return; tipShow(r, true);
  });
  document.addEventListener('touchmove', function (e) {
    var t = e.touches && e.touches[0]; if (!t || !tipHit) return;
    tipXY = [t.clientX, t.clientY];
    var el = document.elementFromPoint(t.clientX, t.clientY), r = el && el.closest && el.closest('.ax-hit');
    if (r && r !== tipHit && sh && sh.contains(r)) tipShow(r, true); else tipPlace();
  }, { passive: true });
  document.addEventListener('scroll', function () { if (tipEl) tipEl.classList.remove('is-on'); }, true);

  // ---- 1. РЕШЕНИЯ ----
  // «лесной» график: успех каждого пути с 95%-интервалом (чем больше замеров - тем уже), крест - путь закрыт проверкой, 🧊 - карантин
  function forest(s) {
    var arms = s.arms || {}, order = s.order || [], names = order.concat(Object.keys(arms).filter(function (a) { return order.indexOf(a) < 0; }));
    names = names.filter(function (a) { return arms[a]; });
    if (!names.length) return '';
    var W = 320, rowH = 19, T = 16, Hh = T + names.length * rowH + 14, L = 92, R = 30, mn = 0.4;
    var X = function (p) { return L + (Math.max(mn, Math.min(1, p)) - mn) / (1 - mn) * (W - L - R); };
    var g = [0.5, 0.7, 0.9, 1].map(function (k) { return '<line x1="' + X(k).toFixed(1) + '" x2="' + X(k).toFixed(1) + '" y1="' + (T - 4) + '" y2="' + (Hh - 12) + '" class="ax-grid"/><text x="' + X(k).toFixed(1) + '" y="' + (Hh - 2) + '" class="ax-ax" text-anchor="middle">' + Math.round(k * 100) + '%</text>'; }).join('');
    var q = s.quarantine || {};
    var rows = names.map(function (a, i) {
      var r = arms[a], y = T + i * rowH + rowH / 2, p = r.p_success, c = ci95(p, r.n_eff), gate = !!r.gate, qz = q[a] && q[a] * 1000 > Date.now();
      var col = gate || qz ? '#ef6b5b' : i === 0 ? '#f3d58a' : scol(p), op = r.prior ? 0.45 : Math.min(1, 0.45 + (r.n_eff || 0) / 60);
      var lab = '<text x="' + (L - 6) + '" y="' + (y + 3.5).toFixed(1) + '" class="mz-fl' + (i === 0 && !gate ? ' is-first' : '') + (gate ? ' is-gate' : '') + '" text-anchor="end">' + (order.indexOf(a) >= 0 ? (order.indexOf(a) + 1) + '. ' : '') + esc(pathName(a).replace(' · ', ' ')) + '</text>';
      var wh = c ? '<line x1="' + X(c[0]).toFixed(1) + '" x2="' + X(c[1]).toFixed(1) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="mz-ci" style="stroke:' + col + ';opacity:' + op.toFixed(2) + '"/>' : '';
      var dot = p == null ? '<text x="' + X(mn).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" class="ax-ax">нет данных</text>' :
        gate ? '<text x="' + X(p).toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" class="mz-x" text-anchor="middle">✕</text>' :
        '<circle cx="' + X(p).toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (3 + Math.min(4, Math.sqrt(r.n_eff || 0) / 3)).toFixed(1) + '" fill="' + col + '" fill-opacity="' + op.toFixed(2) + '" class="mz-dot" style="animation-delay:' + (i * 60) + 'ms"/>';
      var tail = '<text x="' + (W - 2) + '" y="' + (y + 3.5).toFixed(1) + '" class="ax-ax" text-anchor="end">' + (qz ? '🧊' : r.explore ? '🎲' : '') + (p == null ? '' : Math.round(p * 100)) + '</text>';
      return lab + wh + dot + tail;
    }).join('');
    return '<div class="ax-chart mz-forest"><svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="xMidYMid meet">' + g + rows + '</svg></div>';
  }
  var WHY_I = [[/исслед|thompson/i, '🎲 проба'], [/удерж/i, '📌 удержание'], [/авар|emergency/i, '🚑 авария'], [/панел|канар/i, '🧪 из панели'], [/полезн|лучш/i, '⭐ лучший']];
  function whyTag(w) { for (var i = 0; i < WHY_I.length; i++) if (WHY_I[i][0].test(w || '')) return WHY_I[i][1]; return w ? esc(w) : ''; }
  var LVL_C = ['#4fd08a', '#9bd86a', '#f0b43a', '#8a8472'];
  function lvlIdx(l) { l = String(l || ''); return /регион/.test(l) ? 0 : /x сеть|× сеть/.test(l) ? 1 : /оператор/.test(l) ? 2 : 3; }
  function segCard(s, i) {
    var arms = s.arms || {}, first = (s.order || [])[0], fa = arms[first] || {};
    var gates = Object.keys(arms).filter(function (a) { return arms[a].gate; });
    var li = lvlIdx(s.level), head = '<div class="mz-sh"><span><b>' + segName(s) + '</b><small>👤 ' + nn(s.people || 0) + ' · решает по: <i class="mz-lv" style="--c:' + LVL_C[li] + '">' + esc(s.level || '—') + '</i></small></span>' +
      '<span class="mz-tags">' + (s.why ? '<i class="mz-tag">' + whyTag(s.why) + '</i>' : '') + (s.v1_first && s.v1_first !== first ? '<i class="mz-tag is-diff" title="старый оценщик ставил первым ' + esc(pathName(s.v1_first)) + '">≠ v1</i>' : '') + '</span></div>';
    var sub = '<div class="mz-first">Первым: <b>' + esc(pathName(first || '—')) + '</b>' + (fa.p_success != null ? ' · успех ' + pc(fa.p_success) : '') + (fa.p_stable != null ? ' · стабильно ' + pc(fa.p_stable) : '') +
      (fa.n_eff != null ? ' · замеров ' + nn(fa.n_eff) : '') + (fa.prior ? ' · <i class="is-warn">по похожим</i>' : '') + '</div>';
    var det = '<div class="mz-arms">' + (s.order || Object.keys(arms)).concat(gates.filter(function (a) { return (s.order || []).indexOf(a) < 0; })).filter(function (a) { return arms[a]; }).map(function (a, k) {
      var r = arms[a], qz = s.quarantine && s.quarantine[a] && s.quarantine[a] * 1000 > Date.now();
      return '<div class="mz-arm' + (r.gate ? ' is-gate' : '') + (qz ? ' is-q' : '') + '"><em>' + (k + 1) + '</em><span><b>' + esc(pathName(a)) + '</b><small>' +
        [r.p_success != null ? 'успех ' + pc(r.p_success) : '', r.p_stable != null ? 'стабильно ' + pc(r.p_stable) : '', r.cut16 != null ? 'обрывы 16 КБ ' + pct1(r.cut16) : '',
         r.lat_ms != null ? ms(r.lat_ms) : '', r.down_mbps != null ? '↓ ' + mb(r.down_mbps) : '', 'замеров ' + nn(r.n24h || 0) + (r.n_eff != null && r.n_eff !== r.n24h ? ' (+ от похожих, итого ' + nn(r.n_eff) + ')' : ''),
         r.explore ? '🎲 в пробе' : ''].filter(Boolean).join(' · ') + '</small>' +
        (r.gate ? '<small class="is-down">✕ закрыт: ' + esc(r.gate) + '</small>' : '') + (qz ? '<small class="is-down">🧊 карантин до ' + hhmm(s.quarantine[a]) + '</small>' : '') + '</span>' +
        bar(r.score != null ? r.score : r.p_success, r.gate ? '#ef6b5b' : k === 0 ? '#f3d58a' : null, r.score != null ? Math.round(r.score * 100) : pc(r.p_success)) + '</div>';
    }).join('') + '</div>';
    return '<div class="mz-seg" style="--i:' + i + '">' + head + sub + forest(s) + fold(('mzs' + s.asn + (s.net || '') + (s.region || '')).replace(/[^\w]/g, '_'), 'Все пути подробно' + (gates.length ? ' · закрыто ' + gates.length : ''), function () { return det; }) + '</div>';
  }
  function expCard(e, i) {
    var st = { active: ['идёт', ''], promoted: ['раскатан', 'is-ok'], rolled_back: ['откат', 'is-down'], stopped: ['остановлен', 'is-down'], done: ['завершён', 'is-ok'] }[e.status] || [esc(e.status || ''), ''];
    var steps = (e.steps || [10, 50, 100]).map(function (p) { return '<i class="' + ((e.pct || 0) >= p ? 'is-on' : '') + '">' + p + '%</i>'; }).join('');
    var prog = e.min_n ? Math.min(1, (e.n || 0) / e.min_n) : null;
    var sl = e.p_control != null && e.stop_loss_pp != null ? Math.max(0, e.p_control - e.stop_loss_pp / 100) : null;
    var cmp = e.p_canary != null || e.p_control != null ? '<div class="mz-cmp"><span><em>канарейка</em>' + bar(e.p_canary, e.p_canary != null && sl != null && e.p_canary < sl ? '#ef6b5b' : '#f3d58a', pc(e.p_canary)) + '</span>' +
      '<span><em>остальные</em>' + bar(e.p_control, '#6aa9ff', pc(e.p_control)) + '</span>' + (sl != null ? '<small>стоп-лосс: ниже ' + pc(sl) + ' - автооткат</small>' : '') + '</div>' : '';
    return '<div class="mz-exp" style="--i:' + i + '"><div class="mz-sh"><span><b>' + segName(e) + '</b><small>' + (e.from ? esc(pathName(e.from)) + ' → ' : '') + '<b>' + esc(pathName(e.to)) + '</b> · ' + (e.kind === 'mass_switch' ? 'перевод из панели' : 'эксперимент') + '</small></span><i class="mz-st ' + st[1] + '">' + st[0] + '</i></div>' +
      '<div class="mz-steps">' + steps + '</div>' +
      (prog != null ? '<div class="mz-prog"><span><i style="width:' + (prog * 100).toFixed(1) + '%"></i></span><small>набрано ' + nn(e.n || 0) + ' из ' + nn(e.min_n) + ' замеров' + (e.hours_left != null ? ' · осталось до ' + Math.round(e.hours_left) + ' ч' : '') + '</small></div>' : '') +
      cmp + (e.result ? '<small class="dg-note">Итог: ' + esc(e.result) + '</small>' : '') + '</div>';
  }
  function v3Dec() {
    var v = data.v3; if (!v) return v3Wait();
    var segs = (v.seg || []).filter(inSeg).sort(function (a, b) { return (b.people || 0) - (a.people || 0); });
    var lv = [0, 0, 0, 0], diff = 0, gated = 0, q = 0, ex = 0;
    segs.forEach(function (s) { lv[lvlIdx(s.level)]++; if (s.v1_first && s.v1_first !== (s.order || [])[0]) diff++;
      Object.keys(s.arms || {}).forEach(function (a) { if (s.arms[a].gate) gated++; if (s.arms[a].explore) ex++; });
      Object.keys(s.quarantine || {}).forEach(function (a) { if (s.quarantine[a] * 1000 > Date.now()) q++; }); });
    var h = '<div class="ax-tiles mz-t4">' + tile('Сегментов', segs.length, 'оператор × сеть × регион', 0) + tile('По своим данным', segs.length ? Math.round((lv[0] + lv[1]) * 100 / segs.length) + '%' : '—', 'остальные - по похожим', 1, true) +
      tile('Закрыто путей', gated, q ? '🧊 в карантине ' + q : 'проверками', 2) + tile('Не как v1', diff, ex ? '🎲 в пробе ' + ex : 'новый решил иначе', 3) + '</div>';
    h += sec('На чём решает', 'чем зеленее - тем точнее под человека') + stack(lv.map(function (n, i) { return { v: n, col: LVL_C[i], t: ['оператор × сеть × регион', 'оператор × сеть', 'только оператор', 'вся Россия'][i] }; }), 'mz-big') +
      legend([['оператор × сеть × регион', LVL_C[0]], ['оператор × сеть', LVL_C[1]], ['оператор', LVL_C[2]], ['вся Россия', LVL_C[3]]]);
    var exps = (v.experiments || []).filter(inSeg), act = exps.filter(function (e) { return e.status === 'active'; }), old = exps.filter(function (e) { return e.status !== 'active'; });
    h += sec('Эксперименты и канарейки', act.length ? act.length + ' идёт' : 'сейчас нет');
    h += act.length ? act.map(expCard).join('') : '<div class="ax-ok">Сейчас никто не на канарейке. Запуск - кнопкой «Перевести» в инциденте.</div>';
    if (old.length) h += fold('mzexpold', 'Завершённые за 7 дней', function () { return old.map(expCard).join(''); }, old.length + '');
    var al = (v.alarms || []).filter(inSeg);
    if (al.length) h += sec('Тревоги (резкий спад)', al.length + '') + '<div class="ax-list">' + al.map(function (a, i) {
      return '<div class="ax-li is-down" style="--i:' + i + '"><i></i><span><b>' + (a.kind === 'server' ? 'Сервер ' + esc(a.server) : esc(a.isp || ('AS' + a.asn))) + ' · ' + esc(pathName(a.family)) + '</b><small>успех ушёл вниз от обычных ' + pc(a.ref) + ' · с ' + hhmm(a.since) + ' · путь в карантине 3 ч</small></span></div>';
    }).join('') + '</div>';
    var ng = v.net_global || {};
    if (Object.keys(ng).length) h += sec('Если об операторе мало данных', 'порядок по типу сети') + '<div class="ax-list">' + Object.keys(ng).map(function (k, i) {
      return '<div class="ax-li" style="--i:' + i + '"><span><b>' + (NET_I[k] || '') + ' ' + (NET_T[k] || k) + '</b><small>' + (ng[k].order || []).map(function (a, j) { return (j + 1) + '. ' + esc(pathName(a)); }).join(' · ') + ' · 👤 ' + nn(ng[k].people || 0) + '</small></span></div>';
    }).join('') + '</div>';
    if ((v.unhealthy || []).length) h += '<div class="ax-li is-down"><i></i><span><b>Нездоровы по датчикам: ' + v.unhealthy.map(function (x) { return esc(pathName(x)); }).join(', ') + '</b><small>решатель их не ставит первыми</small></span></div>';
    // 01.10 (владелец): маленький отпечаток отдельным людям (правило insellers-fp-person) - решения и итоги с цифрами до и после
    var fpp = v.fp_person || [];
    if (fpp.length) {
      var FPS = { waiting: ['⏳', 'ждём новую подписку'], fetched: ['⏳', 'проверка через 1 ч после скачивания'], no_update: ['📭', 'не обновил подписку'],
                  helped: ['✅', 'помогло'], reverted: ['↩️', 'не помогло - возвращено'] };
      h += sec('Маленький отпечаток людям', fpp.length + ' реш.') + '<div class="ax-list">' + fpp.map(function (r, i) {
        var s = FPS[r.status] || ['•', r.status], b = r.before || {}, a = r.after || {}, ha = a.hello_after || {};
        return '<div class="ax-li' + (r.status === 'reverted' ? ' is-down' : '') + '" style="--i:' + i + '"><i></i><span><b>' + s[0] + ' ' + esc(r.isp || ('AS' + r.asn)) +
          ' · ' + esc(s[1]) + '</b><small>' + esc(new Date(r.ts * 1000).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) +
          ' · до: 2 пакета дошло ' + esc(b.a2) + ' из ' + esc(b.n2) + ' (' + esc(b.window || '') + ')' +
          (a.ok_slices != null ? ' · после: срезов с передачей ' + esc(a.ok_slices) + ', зависших ' + esc(a.stuck_slices) + (ha.n2 || ha.n1 ? ', приветствий 1 пакет ' + esc(ha.a1) + '/' + esc(ha.n1) : '') : '') +
          '<br>' + esc(r.result) + (r.draft ? '<br>черновик человеку (не отправлен): «' + esc(r.draft) + '»' : '') + '</small></span></div>';
      }).join('') + '</div>';
    }
    h += sec('Решения по сегментам', 'точка - успех, черта - точность (95%), ✕ - закрыт, 🧊 - карантин, 🎲 - проба');
    h += segs.length ? segs.slice(0, 24).map(segCard).join('') : '<div class="ax-ok">По этому фильтру решений нет - мало данных.</div>';
    if (segs.length > 24) h += '<small class="dg-note">Показаны 24 самых людных из ' + segs.length + '. Выберите оператора сверху.</small>';
    return h;
  }

  // ---- 2. ОТКАЗЫ ----
  var FC = [
    ['dns', 'DNS', '#a78bfa', /^DNS_/], ['tcp', 'TCP', '#6aa9ff', /^TCP_/], ['tls', 'Рукопожатие TLS', '#f0b43a', /^TLS_/],
    ['cut', 'Обрыв на N КБ', '#ef6b5b', /^PAYLOAD_CUTOFF/], ['pay', 'Данные застыли / сброс', '#b8473a', /^PAYLOAD_/],
    ['udp', 'UDP / QUIC', '#3cc6c0', /^(UDP_|QUIC_)/], ['tspu', 'ТСПУ (вероятно)', '#e0569b', /^(TSPU|CONN_LIMIT|SUBSCRIBER|WHITELIST)/],
    ['srv', 'Наш сервер', '#e6d36a', /^SERVER/], ['cli', 'Сеть / устройство человека', '#8a8472', /^(ACCESS_NETWORK|CLIENT_|USER_DEVICE|REMOTE)/], ['unk', 'Непонятно', '#55524a', /./]
  ];
  var FC_T = { DNS_POISON: 'DNS подменён', DNS_TIMEOUT: 'DNS не отвечает', TCP_SYN_TIMEOUT: 'нет ответа на соединение', TCP_RST: 'соединение сброшено', TCP_CONNECT_TIMEOUT: 'соединение зависло',
    TLS_CLIENT_HELLO_TIMEOUT: 'приветствие TLS без ответа', TLS_RST: 'сброс после приветствия', TLS_ALERT: 'подмена в TLS', TLS_CERT_MISMATCH: 'чужой сертификат', PAYLOAD_CUTOFF: 'обрыв после N КБ',
    PAYLOAD_TIMEOUT: 'данные застыли', PAYLOAD_RST: 'сброс во время передачи', UDP_TIMEOUT: 'UDP не проходит', QUIC_HANDSHAKE_FAIL: 'QUIC не соединяется', QUIC_SNI_SUSPECT: 'QUIC режут по имени',
    TSPU_SUSPECTED: 'похоже на ТСПУ', SERVER_UNHEALTHY: 'сервер нездоров', SERVER: 'сервер', ACCESS_NETWORK: 'сеть человека', CLIENT_NETWORK_BAD: 'плохая связь у человека', CLIENT_CLOCK_SKEW: 'часы сбиты',
    USER_DEVICE: 'устройство', REMOTE_ENDPOINT: 'сайт', UNKNOWN: 'непонятно', CONN_LIMIT_BAN: 'лимит соединений', SUBSCRIBER_PENALTY: 'штраф абоненту', WHITELIST_MODE: 'белые списки' };
  function fcFam(c) { for (var i = 0; i < FC.length; i++) if (FC[i][3].test(c)) return i; return FC.length - 1; }
  var CUT_B = ['<8', '8-16', '16-24', '24-32', '32-64', '>64'];
  // жалобы людей (без владельца и тестовых) за период фильтра MOZG
  function fbPeople() {
    var t0 = Date.now() / 1000 - segH * 3600;
    return (typeof fb !== 'undefined' && fb ? fb : []).filter(function (f) { return f.ts >= t0 && f.uid !== 210684619 && !(f.uid >= 9000000000); });
  }
  var HYP_T = { access: 'нет доступа', no_attempt: 'не подключался', clock: 'часы сбиты', server: 'наш сервер', no_internet: 'нет интернета', whitelist: 'белые списки',
    cut16: 'обрыв 16 КБ', ip_block: 'адреса недоступны', tunnel_dead: 'туннель без трафика', app_error: 'ошибка приложения', site_only: 'один сайт', slow_ok: 'медленно', unknown: 'не ясно' };
  var HYP_NET = { cut16: 1, ip_block: 1, tunnel_dead: 1, whitelist: 1 };
  function fbByOp() {
    var g = {};
    fbPeople().forEach(function (f) {
      if (mapF.asn && String(f.asn) !== String(mapF.asn)) return;
      var k = f.asn ? String(f.asn) : '?', e = g[k] = g[k] || { asn: f.asn, isp: f.isp || (f.asn ? 'AS' + f.asn : 'через VPN (оператор не виден)'), n: 0, net: 0, by: {} };
      var id = (f.hyp && f.hyp.id) || 'unknown'; e.n++; e.by[id] = (e.by[id] || 0) + 1; if (HYP_NET[id] && (f.hyp.conf || 0) >= 0.7) e.net++;
    });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.n - a.n; });
  }
  function v3Fail() {
    var v = data.v3; if (!v) return v3Wait();
    var h = '', f = v.failures || {}, rows = (f.rows || []).filter(inSeg);
    // 1. что режут: 100%-полосы по операторам
    h += sec('Что именно не проходит', 'по операторам · ' + perTxt(segH));
    if (rows.length) {
      var famTot = FC.map(function () { return 0; });
      h += '<div class="mz-fr">' + rows.sort(function (a, b) { return (b.bad || b.n || 0) - (a.bad || a.n || 0); }).slice(0, 12).map(function (r, i) {
        var fam = FC.map(function () { return 0; }); Object.keys(r.by || {}).forEach(function (c) { if (c === 'NONE') return; var k = fcFam(c); fam[k] += r.by[c]; famTot[k] += r.by[c]; });
        var bad = fam.reduce(function (a, x) { return a + x; }, 0);
        return '<div class="mz-frr" style="--i:' + i + '"><span><b>' + segName(r) + '</b><small>' + nn(bad) + ' ' + plu(bad, 'отказ', 'отказа', 'отказов') + (r.n ? ' из ' + nn(r.n) : '') + ' · 👤 ' + nn(r.people || 0) + '</small></span>' +
          stack(fam.map(function (x, k) { return { v: x, col: FC[k][2], t: FC[k][1] }; })) + '</div>';
      }).join('') + '</div>' + legend(FC.filter(function (x, k) { return famTot[k]; }).map(function (x) { return [x[1], x[2]]; }));
      var top = {}; rows.forEach(function (r) { Object.keys(r.by || {}).forEach(function (c) { if (c !== 'NONE') top[c] = (top[c] || 0) + r.by[c]; }); });
      var tk = Object.keys(top).sort(function (a, b) { return top[b] - top[a]; }).slice(0, 8), tm = tk.length ? top[tk[0]] : 1;
      if (tk.length) h += '<div class="ax-list mz-top">' + tk.map(function (c, i) {
        return '<div class="ax-li ax-row" style="--i:' + i + '"><span><b>' + esc(FC_T[c] || c) + '</b><small>' + esc(c) + '</small></span>' + bar(top[c] / tm, FC[fcFam(c)][2], nn(top[c])) + '</div>';
      }).join('') + '</div>';
    } else h += '<div class="ax-ok">Отказов с классом за период нет' + (f.n === 0 ? ' - замеры с устройств ещё копятся (пробы L1/L2 включатся после «да»)' : '') + '.</div>';
    // 1б. жалобы людей по операторам (01.10): сколько и с каким выводом; «сетевые» - вывод про связь с уверенностью от 70%
    var fo = fbByOp();
    if (fo.length) {
      h += sec('Жалобы людей', 'по операторам · ' + perTxt(segH) + ' · 💬 на графике «По часам»');
      h += '<div class="ax-list">' + fo.slice(0, 8).map(function (e, i) {
        var parts = Object.keys(e.by).sort(function (a, b) { return e.by[b] - e.by[a]; }).map(function (k) { return (HYP_T[k] || k) + ' ' + e.by[k]; }).join(' · ');
        return '<div class="ax-li ax-row' + (e.net ? ' is-down' : '') + '" style="--i:' + i + '"><span><b>' + esc(String(e.isp).replace(/\s*\(.*\)/, '')) + '</b><small>' + esc(parts) +
          (e.net ? ' · про связь: ' + e.net : '') + '</small></span><em class="ax-bl">' + e.n + '</em></div>';
      }).join('') + '</div><small class="dg-note">Красным - есть жалобы, где вывод про связь (обрыв, недоступные адреса, туннель без трафика, белые списки) с уверенностью от 70%.</small>';
    }
    // 2. кто виноват
    var cs = (f.causes || []).slice(0, 8);
    if (cs.length) h += sec('Кто виноват (вывод мозга)', 'полоска - уверенность') + '<div class="ax-list">' + cs.map(function (c, i) {
      return '<div class="ax-li ax-row" style="--i:' + i + '"><span><b>' + esc(c.text || c.cause) + '</b><small>' + nn(c.n || 0) + ' случаев</small></span>' + bar(c.conf, c.conf >= 0.8 ? '#4fd08a' : c.conf >= 0.5 ? '#f0b43a' : '#8a8472', pc(c.conf)) + '</div>';
    }).join('') + '</div>';
    // 3. где рвётся по байтам
    var ch = v.cut_hist || {}, cr = (ch.rows || []).filter(inSeg), bk = ch.buckets || CUT_B;
    h += sec('На каком объёме рвётся', 'закрытые соединения по размеру · красная зона - 16-24 КБ (почерк ТСПУ)');
    if (cr.length) {
      var byP = {}; cr.forEach(function (r) { var q = byP[r.path] = byP[r.path] || { b: bk.map(function () { return 0; }), fin: 0, abort: 0, timeout: 0, n: 0 };
        (r.b || []).forEach(function (x, i) { q.b[i] += x || 0; }); var c = r.close || {}; q.fin += c.fin || 0; q.abort += c.abort || 0; q.timeout += c.timeout || 0; q.n += r.n || 0; });
      var hi = bk.indexOf('16-24');
      h += '<div class="mz-cuts">' + Object.keys(byP).sort(function (a, b) { return byP[b].n - byP[a].n; }).slice(0, 6).map(function (p, i) {
        var q = byP[p], tot = q.b.reduce(function (a, x) { return a + x; }, 0) || 1, cut = hi >= 0 ? q.b[hi] / tot : null;
        return '<div class="mz-cut" style="--i:' + i + '"><div class="mz-sh"><span><b>' + esc(pathName(p)) + '</b><small>' + nn(q.n || tot) + ' соединений' + (cut != null ? ' · в красной зоне ' + pct1(cut) : '') + '</small></span></div>' +
          cols(q.b.map(function (x, k) { return [x, k === hi ? '#ef6b5b' : '#c9a35a']; }), bk.map(function (b) { return b; }), { h: 84, hl: hi >= 0 ? hi : null, fmt: function (x) { return nn(Math.round(x)); } }) +
          stack([{ v: q.fin, col: '#4fd08a', t: 'закрыто нормально' }, { v: q.timeout, col: '#f0b43a', t: 'по тайм-ауту' }, { v: q.abort, col: '#ef6b5b', t: 'оборвано' }], 'mz-thin') + '</div>';
      }).join('') + '</div>' + legend([['закрыто нормально', '#4fd08a'], ['по тайм-ауту', '#f0b43a'], ['оборвано', '#ef6b5b']]);
    } else h += '<small class="dg-note">Сборщик соединений v2 на серверах пишет с 01.10 - корзины появятся, как накопятся.</small>';
    // 4. мгновенные переключения
    var hs = v.hotswitch || {};
    if (hs.total != null) {
      h += sec('Мгновенные переключения', 'приложение ушло на другой путь, не дожидаясь обрыва');
      h += '<div class="ax-tiles mz-t4">' + tile('Всего', nn(hs.total), perTxt(segH), 0) + tile('Подтверждены', hs.total ? Math.round((hs.confirmed || 0) * 100 / hs.total) + '%' : '—', 'сервер видел зависание', 1, true) +
        tile('Пачками', hs.total ? Math.round((hs.bursts || 0) * 100 / hs.total) + '%' : '—', 'через < 60 с друг за другом', 2) + tile('Устройств', nn((hs.devices || []).length), 'с переключениями', 3) + '</div>';
      var hh = hs.hourly || [];
      if (hh.length > 1) h += cols(hh.map(function (x) { return [x.n || 0, '#8a7442']; }), hh.map(function (x) { return String(new Date(x.h * 1000).getHours()).padStart(2, '0'); }),
        { title: 'По часам: все / <b style="color:#ef6b5b">подтверждённые</b>', stackB: hh.map(function (x) { return x.confirmed || 0; }), maxLab: 8 });
      var bn = hs.by_net || {};
      if (Object.keys(bn).length) h += stack(Object.keys(bn).map(function (k) { return { v: bn[k], col: { mobile: '#6aa9ff', wired: '#4fd08a', hotspot: '#e0569b' }[k] || '#8a8472', t: (NET_I[k] || '') + ' ' + (NET_T[k] || k) }; }), 'mz-big') +
        legend(Object.keys(bn).map(function (k) { return [(NET_I[k] || '') + ' ' + (NET_T[k] || k) + ' ' + nn(bn[k]), { mobile: '#6aa9ff', wired: '#4fd08a', hotspot: '#e0569b' }[k] || '#8a8472']; }));
      var dv = (hs.devices || []).slice().sort(function (a, b) { return (b.n || 0) - (a.n || 0); }).slice(0, 6);
      if (dv.length) h += '<div class="ax-list">' + dv.map(function (d, i) {
        return '<div class="ax-li ax-row" style="--i:' + i + '"><span><b>' + esc(d.label || ('устройство ' + String(d.dev_h || '').slice(0, 6))) + '</b><small>' + (NET_I[d.net] || '') + ' ' + (NET_T[d.net] || '') + ' · подтверждено ' + nn(d.confirmed || 0) + '</small></span>' +
          bar(d.n ? (d.confirmed || 0) / d.n : null, null, nn(d.n)) + '</div>';
      }).join('') + '</div><small class="dg-note">Полоска - доля подтверждённых сервером. Мало подтверждённых = ложные срабатывания.</small>';
    }
    // 5. раздача
    var hp = ((v.hotspot || {}).rows || []).filter(inSeg);
    if (hp.length) {
      h += sec('Раздача с телефона', 'успех: через раздачу против напрямую');
      h += '<div class="ax-list">' + hp.slice(0, 8).map(function (r, i) {
        return '<div class="ax-li mz-hp" style="--i:' + i + '"><span><b>' + segName(r) + '</b><small>через раздачу ' + pc(r.share) + ' событий · ' + nn(r.n || 0) + ' замеров</small></span>' +
          '<span class="ax-ba"><em>📡</em>' + bar(r.success_hot, '#e0569b', pc(r.success_hot)) + '<em>📶</em>' + bar(r.success_other, '#6aa9ff', pc(r.success_other)) + '</span></div>';
      }).join('') + '</div>';
    }
    return h;
  }

  // ---- 3. СИСТЕМА ----
  function flagCls(val) { var v = String(val == null ? '' : val).toLowerCase(); if (!v || v === 'off' || v === 'false' || v === '0' || v === 'none') return 'is-off'; if (v === 'all' || v === 'true' || v === '1' || v === 'on') return 'is-all'; if (/canary|\d+%/.test(v)) return 'is-can'; return 'is-own'; }
  var FLAG_T = { STAR_BALANCE: '⭐ с балансировщиком', PATH_V3: 'Порядок путей от MOZG v3', STAR_PROBE_HOST: 'Проверка ⭐ на своём хосте', PROBE_LEVELS: 'Пробы L1/L2/UDP в приложениях', DIAG_PAGE: 'Страница /diag в боте',
    AWG_INCY: 'AmneziaWG в INCY (iPhone)', AWG_INCY_ADS: 'Реклама мимо туннеля (INCY)', BANNER_MODE: 'Баннер внизу', ONE_EXIT: '«Один выход» для оплат', HAPP_JSON_PIN: '⭐ в INCY учитывает закрепление', ORDER_IP_REAL: 'Порядок по реальному оператору',
    STAR_PROBE_BIG: 'Проверка ⭐ 32 КБ', CLEAN_ITEMS: '7 пунктов вместо 25', ADS_VIDEO_FILL: 'Ролики по заполнению', AADS_PAID_CHECK: 'A-ADS только если платит', HOT_V2: 'Пороги переключений v2' };
  function v3Sys() {
    var v = data.v3; if (!v) return v3Wait();
    var h = '', fl = v.flags || [];
    h += sec('Переключатели', 'серый - выкл · синий - владелец · янтарь - канарейка · зелёный - все');
    h += fl.length ? '<div class="mz-flags">' + fl.map(function (f, i) {
      return '<div class="mz-flag ' + flagCls(f.value) + '" style="--i:' + i + '"><span><b>' + esc(FLAG_T[f.name] || f.name) + '</b><small>' + esc(f.name) + (f.since ? ' · с ' + when(f.since) : '') + '</small></span><em>' + esc(f.value == null || f.value === '' ? 'off' : f.value) + '</em></div>';
    }).join('') + '</div>' : '<small class="dg-note">Сервер не прислал список переключателей.</small>';
    var ph = v.probe_host || {}, rp = v.replay || {};
    h += sec('Проверка ⭐ и ретро-проверка', '');
    h += '<div class="ax-tiles">' + tile('Хост проверки ⭐', ph.alive == null ? '—' : ph.alive ? '<i style="color:#4fd08a;font-style:normal">●</i> жив' : '<i style="color:#ef6b5b;font-style:normal">●</i> лежит', ph.full32_share_1h != null ? 'целиком 32 КБ: ' + pc(ph.full32_share_1h) + ' из ' + nn(ph.n_1h || 0) + ' за час' : 'Hetzner :2088', 0, true) +
      tile('v3 против старого', rp.points != null ? nn(rp.points) + ' точек' : '—', rp.ts ? 'прогон ' + when(rp.ts) : 'replay на истории 7 дней', 1) + '</div>';
    if (rp.points) h += stack([{ v: rp.better, col: '#4fd08a', t: 'v3 лучше' }, { v: rp.same, col: '#8a8472', t: 'одинаково' }, { v: rp.worse, col: '#ef6b5b', t: 'v3 хуже' }, { v: rp.nodata, col: '#3a372f', t: 'нет данных' }], 'mz-big') +
      legend([['лучше ' + nn(rp.better || 0), '#4fd08a'], ['одинаково ' + nn(rp.same || 0), '#8a8472'], ['хуже ' + nn(rp.worse || 0), '#ef6b5b'], ['нет данных ' + nn(rp.nodata || 0), '#3a372f']]);
    var co = v.cores || {}, cw = (co.rows || []).slice().sort(function (a, b) { return (b.n || 0) - (a.n || 0); });
    if (cw.length) {
      var cm = cw[0].n || 1;
      h += sec('Ядра клиентов у людей (INCY и старые Happ)', co.total ? 'на ядре с ошибкой #6797: ' + nn(co.bad_total || 0) + ' из ' + nn(co.total) + (co.unknown ? ' · ядро неизвестно у ' + nn(co.unknown) : '') : '');
      h += '<div class="ax-list">' + cw.slice(0, 10).map(function (r, i) {
        return '<div class="ax-li ax-row' + (r.bad ? ' is-down' : '') + '" style="--i:' + i + '"><span><b>' + esc(r.client) + ' · ядро ' + esc(r.core || '?') + '</b><small>' + (r.bad ? '⚠️ ошибка #6797 - лимит соединений не держится' : 'в порядке') + '</small></span>' + bar(r.n / cm, r.bad ? '#ef6b5b' : '#6aa9ff', nn(r.n)) + '</div>';
      }).join('') + '</div>';
    }
    var pr = v.precheck || {};
    h += sec('Проверка до подключения', '/diag и страница скачивания');
    if (pr.n) {
      var fd = pr.found || {};
      h += '<div class="ax-tiles mz-t4">' + tile('Проверок', nn(pr.n), perTxt(segH), 0) + tile('Обрыв 16 КБ', nn(fd.cut16 || 0), 'нашли до подключения', 1) + tile('Белые списки', nn(fd.whitelist || 0), 'режим оператора', 2) + tile('Часы сбиты', nn(fd.clock || 0), 'ломает Reality', 3) + '</div>';
      var ls = (pr.last || []).slice(0, 6);
      if (ls.length) h += '<div class="ax-list">' + ls.map(function (x, i) { return '<div class="ax-li" style="--i:' + i + '"><span><b>' + esc(x.isp || ('AS' + x.asn)) + '</b><small>' + when(x.ts) + ' · ' + esc(x.verdict || '') + '</small></span></div>'; }).join('') + '</div>';
    } else h += '<small class="dg-note">Проверок ещё не было' + (pr.note ? ': ' + esc(pr.note) : ' (страница /get - после «да», /diag - по ссылке из бота)') + '.</small>';
    return h;
  }
  function segBar() {
    var v = data.v2, ht = (v && v.heat) || {}, ops = (ht.ops || []).map(function (a, i) { return { asn: a, isp: ht.isp[i] }; });
    if (!ops.length) ops = opsList().ops.map(function (o) { return { asn: o.asn, isp: o.isp }; });
    var chip = function (k, val, t) { return '<button type="button" class="ax-chip' + (String(mapF[k]) === String(val) ? ' is-on' : '') + '" data-mf="' + k + '" data-mv="' + esc(val) + '">' + t + '</button>'; };
    return '<div class="ax-seg-bar"><div class="ax-chips">' + chip('asn', '', 'Все операторы') + ops.slice(0, 10).map(function (o) { return chip('asn', o.asn, esc(String(o.isp || ('AS' + o.asn)).replace(/\s*\(.*\)/, ''))); }).join('') + '</div>' +
      '<div class="ax-chips">' + chip('net', '', 'Любая связь') + chip('net', 'mobile', '📶 Мобильная') + chip('net', 'wired', '🏠 Wi-Fi') +
      '<span class="ax-chip-sep"></span><button type="button" class="ax-chip' + (segOwn ? ' is-on' : '') + '" data-segown="1">👤 Мои устройства</button>' +
      '</div>' + rng('seg', segH / 24, 1, 7) + '</div>';
  }
  RNG_SET.seg = function (d) { segH = d * 24; loadV2(); render(); };
  // 02.10: «Как он уже помог» - период до 30 дней; зависания считаются по часам из v3, поэтому догружаем v3 за нужный срок
  RNG_SET.mzh = function (d) { mzHelpD = d; if (d * 24 > segH) { segH = d * 24; loadV3(); } render(); };
  RNG_LIVE.seg = function (d) { segH = d * 24; loadV2(); };
  document.addEventListener('click', function (e) {
    if (!sh || !e.target.closest) return;
    var t = e.target.closest('[data-segh],[data-heatm],[data-segown]'); if (!t || !sh.contains(t)) return;
    if (t.hasAttribute('data-heatm')) { heatM = t.getAttribute('data-heatm'); render(); return; }
    if (t.hasAttribute('data-segown')) { segOwn = !segOwn; loadV2(); render(); return; }
    segH = +t.getAttribute('data-segh'); loadV2(); render();
  });

  // ---------- Реклама коротко: по сетям ----------
  // 01.10 02:41 (владелец): список всех площадок; стрелка справа раскрывает графики по дням, под графиком - кнопки показателей
  var AD_OPEN = {}, AD_MET = {};
  var AD_SORT = { by: 'usd', up: false };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-adsort]'); if (!b || !sh || !sh.contains(b)) return;
    var k = b.getAttribute('data-adsort'); if (AD_SORT.by === k) AD_SORT.up = !AD_SORT.up; else { AD_SORT.by = k; AD_SORT.up = false; }
    render();
  });
  var AD_M = {
    video: [['usd', 'Доход', function (r) { return r.usd; }, money], ['views', 'Досмотры', function (r) { return r.views; }, nn], ['req', 'Запросы', function (r) { return r.req; }, nn],
      ['fill', 'Заполнение', function (r) { return r.req ? Math.min(1, r.shown / r.req) : null; }, pc], ['nofill', 'Нет рекламы', function (r) { return r.nofill; }, nn],
      ['people', 'Люди', function (r) { return r.people; }, nn], ['ecpm', 'eCPM', function (r) { var i = r.net_imp || r.views; return r.usd != null && i ? r.usd / i * 1000 : (r.views ? r.ecpm_est : null); }, money],
      ['idle', 'Простой', function (r) { return r.idle_s; }, idleF]],
    banner: [['usd', 'Доход', function (r) { return r.usd; }, money], ['ecpm', 'eCPM', function (r) { var i = r.net_imp != null ? r.net_imp : r.imp; return r.usd != null && i ? r.usd / i * 1000 : null; }, money], ['imp', 'Показы', function (r) { return r.net_imp != null ? r.net_imp : r.imp; }, nn], ['clicks', 'Клики', function (r) { return r.net_clicks != null ? r.net_clicks : r.clicks; }, nn],
      ['req', 'Запросы', function (r) { return r.req; }, nn], ['fill', 'Заполнение', function (r) { return r.req ? r.imp / r.req : null; }, pc],
      ['ctr', 'CTR', function (r) { var i = r.net_imp != null ? r.net_imp : r.imp, c = r.net_clicks != null ? r.net_clicks : r.clicks; return i ? c / i : null; }, function (x) { return x == null ? '—' : (Math.round(x * 1000) / 10) + '%'; }],
      ['idle', 'Простой', function (r) { return r.idle_s; }, idleF]]
  };
  // 01.10 20:34 (владелец): «Простой» - сколько секунд люди зря ждали эту сеть (отказы и таймауты)
  function idleF(x) { if (x == null) return '—'; x = Math.round(x); return x < 60 ? x + ' с' : x < 3600 ? Math.floor(x / 60) + ' мин' + (x % 60 && x < 600 ? ' ' + x % 60 + ' с' : '') : Math.floor(x / 3600) + ' ч ' + Math.round(x % 3600 / 60) + ' мин'; }
  function realErr(k) { var R = (data.ads && data.ads.real) || {}, rk = k.indexOf('banner:') === 0 ? 'banner_' + k.slice(7) : k, r = R[rk]; return r && r.error ? (r.updated ? 'последнее обновление не удалось (' + r.error + '), показаны сохранённые цифры' : 'не удалось получить (' + r.error + ')') : ''; }
  // 01.10 (владелец): eCPM сети без кабинета считаем сами - сумма из кабинета за даты / наши досмотры за те же даты
  function adTestBtns(k, isB) {
    if(k === 'house')return '<div class="ad-test"><button type="button" data-ad-test="house" data-ad-mode="" data-label="Ролик INSELLERS VPN">Посмотреть наш ролик · +30 минут</button></div><small class="dg-note">За досмотр +30 минут VPN; доход рекламных сетей не начисляется.</small>';
    var nm = esc(adName(k)), id = isB ? k.slice(7) : k;
    if (isB) return '<div class="ad-test"><button type="button" data-bn-test="' + esc(id) + '" data-label="' + nm + '">Проверить баннер</button></div>';
    return '<div class="ad-test"><button type="button" data-ad-test="' + esc(id) + '" data-ad-mode="" data-label="' + nm + '">Проверить ролик</button>' +
      (id === 'richads' ? '<button type="button" data-ad-test="richads" data-ad-mode="banner" data-label="RichAds баннер">Проверить баннер-режим</button>' : '') + '</div>';
  }
  // 01.10 03:23 (владелец): «Логи (N)» - N показов рекламы с последней очистки; нажатие на строку или на значок - скопировать для
  // Codex (сводка рекламы по сетям, нажатия, причины отказов), крестик - очистить (только отметка: данные для ротации остаются)
  var CP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><g class="fb-copy-icon"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 00-1.5-1.5H6A1.5 1.5 0 004.5 6v8A1.5 1.5 0 006 15.5h2.5"/></g><path class="fb-copy-check" d="M5 12l4 4L19 6"/></svg>';
  var readyReports = Object.create(null);
  function fetchCopyReport(url) {
    var controller = new AbortController();
    var timer;
    return Promise.race([
      fetch(url, { headers: H, cache: 'no-store', signal: controller.signal }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (d) {
        if (!d || typeof d.text !== 'string' || !d.text.trim()) throw new Error('Пустой отчёт');
        return d;
      }),
      new Promise(function (_, reject) {
        timer = setTimeout(function () {
          reject(new Error('Сервер не подготовил отчёт за 15 секунд'));
          controller.abort();
        }, 15000);
      })
    ]).finally(function () { clearTimeout(timer); });
  }
  function showCopied(button) {
    if (!button) return;
    clearTimeout(button._copiedTimer);
    button.classList.add('is-ok');
    button._copiedTimer = setTimeout(function () { button.classList.remove('is-ok'); }, 1800);
  }
  function adLogsRow() { return logsRow('ad', data.adlog); }
  // 01.10 03:47: одна строка «Логи (N)» для рекламы ('ad') и серверов ('srv'): копировать для Codex / очистить
  var LOGS_K = { ad: { rep: '/api/admin/ads/report', clr: '/api/admin/ads/report/clear', key: 'adlog', t: 'ОЧИСТИТЬ ЛОГИ РЕКЛАМЫ', q: 'логи рекламы', unit: ['показ', 'показа', 'показов'],
      txt: 'Вы уверены, что хотите очистить логи рекламы? Счётчик начнётся с нуля. Данные для выбора порядка сетей сохранятся.' },
    srv: { rep: '/api/admin/servers/report', clr: '/api/admin/servers/report/clear', key: 'srvlog', t: 'ОЧИСТИТЬ ЛОГИ СЕРВЕРОВ', q: 'логи серверов', unit: ['событие', 'события', 'событий'],
      txt: 'Вы уверены, что хотите очистить логи серверов? Счётчик событий начнётся с нуля. Снимки и история серверов сохранятся.' },
    dns: { rep: '/api/admin/dns/report', clr: '/api/admin/dns/report/clear', key: 'dnslog', t: 'ОЧИСТИТЬ ЛОГИ DNS', q: 'логи DNS', unit: ['событие', 'события', 'событий'],
      txt: 'Вы уверены, что хотите очистить логи DNS? Счётчик начнётся с нуля. Базы, жалобы и самообучение сохранятся.' },
    // 01.10 18:07 (владелец): у каждого раздела свои логи - MOZG: решения, тревоги сторожа, смены режима (CUSUM), обращения
    mz: { rep: '/api/admin/brain/report', clr: '/api/admin/brain/report/clear', key: 'mzlog', t: 'ОЧИСТИТЬ ЛОГИ MOZG', q: 'логи MOZG', unit: ['событие', 'события', 'событий'],
      txt: 'Вы уверены, что хотите очистить логи MOZG? Счётчик начнётся с нуля. Решения и обучение Мозга сохранятся.' } };
  function logsRow(kind, d, label) {
    var n = d && d.n != null ? d.n : null;
    return '<div class="ad-logs" data-lk="' + kind + '"><button type="button" class="ad-logs-t" data-adrep="' + kind + '">' + (label || 'Логи') + (n != null ? ' <em>(' + nn(n) + ')</em>' : '') + '</button>' +
      '<button type="button" class="fb-sq fb-cp" data-adrep="' + kind + '" aria-label="Скопировать для Codex" title="Скопировать для Codex">' + CP_SVG + '</button>' +
      '<button type="button" class="fb-sq" data-adrepclr="' + kind + '" aria-label="Очистить"' + (n ? '' : ' disabled') + '>×</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-adrep],[data-adrepclr]'); if (!b || !sh || !sh.contains(b)) return;
    var LK = LOGS_K[b.getAttribute('data-adrep') || b.getAttribute('data-adrepclr')] || LOGS_K.ad;
    if (b.hasAttribute('data-adrep')) {
      var row = b.closest('.ad-logs'), cp = row && row.querySelector('.fb-cp');
      if (row.__busy) return; row.__busy = true; if (cp) cp.classList.add('is-busy');
      var key = LK.key, cached = readyReports[key];
      var text = cached ? Promise.resolve(cached) : fetchCopyReport(LK.rep).then(function (d) {
        var value = logForCodex(d.text);
        readyReports[key] = value;
        setTimeout(function () { if (readyReports[key] === value) delete readyReports[key]; }, 60000);
        return value;
      });
      var copied = cached ? copyText(cached) : copyLogsPromise(text);
      Promise.allSettled([text, copied]).then(function (results) {
        row.__busy = false;
        if (cp) cp.classList.remove('is-busy');
        if (results[0].status === 'rejected') {
          admToast('Логи не получены: ' + results[0].reason.message, true);
        } else if (results[1].status === 'rejected') {
          admToast('Не удалось скопировать логи в буфер. Отчёт готов — разрешите доступ и нажмите ещё раз.', true);
        } else {
          delete readyReports[key];
          showCopied(cp);
          admToast('Логи скопированы для Codex ✓');
        }
      });
      return;
    }
    window.insDialog({ title: LK.t, text: LK.txt, ok: 'Очистить', cancel: 'Отмена', danger: true })
      .then(function (ok) {
        if (!ok) return;
        post(LK.clr, {}).then(function () {
          // 01.10 20:24 (владелец): после очистки счётчик «(N)» быстро крутится вниз до нуля
          var row = b.closest('.ad-logs'), em = row && row.querySelector('.ad-logs-t em'), n0 = (data[LK.key] && data[LK.key].n) || 0;
          var fin = function () { data[LK.key] = { n: 0, cleared: Date.now() / 1000 }; render(); };
          if (!em || !n0) return fin();
          var t0 = performance.now(), T = Math.min(1200, 500 + n0 * 4);
          if (row) row.classList.add('is-zeroing');
          em.setAttribute('data-noanim', '');   // 02.10: свой отсчёт до нуля
          (function tick(t) {
            var k = Math.min(1, (t - t0) / T), e2 = 1 - Math.pow(1 - k, 3), v = Math.round(n0 * (1 - e2));
            em.textContent = '(' + nn(v) + ')'; em.classList.toggle('is-tick', v % 2 === 0);
            if (k < 1) requestAnimationFrame(tick); else setTimeout(fin, 350);
          })(t0);
        }).catch(function (x) { window.insAlert('Не получилось: ' + x); });
      });
  });
  function earnForm(k, isB, rows) {
    if(k === 'house')return '';
    var pv = isB ? 'banner_' + k.slice(7) : k, C = ((data.ads || {}).ecpm_cal || {})[pv] || {};
    var yd = new Date(Date.now() - 86400000).toISOString().slice(0, 10), fd = C.from || (rows[0] && rows[0].day) || yd;
    return '<div class="ad-earn" data-earnbox="' + esc(pv) + '"><b>Заработано в кабинете</b>' +
      '<div class="ad-earn-r"><label><span>$</span><input type="number" inputmode="decimal" step="0.01" min="0" placeholder="0,00" value="' + (C.usd != null ? C.usd : '') + '" data-e="usd"></label>' +
      '<label><span>с</span><input type="date" value="' + esc(fd) + '" data-e="from"></label><label><span>по</span><input type="date" value="' + esc(C.to || yd) + '" data-e="to"></label></div>' +
      '<button type="button" class="ad-earn-b" data-earn="' + esc(pv) + '">Посчитать eCPM</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-earn]'); if (!b || !sh || !sh.contains(b)) return;
    var box = b.closest('[data-earnbox]'), v = function (n) { return (box.querySelector('[data-e="' + n + '"]') || {}).value || ''; };
    var usd = parseFloat(String(v('usd')).replace(',', '.'));
    if (!(usd >= 0) || !v('from') || !v('to')) { b.textContent = 'Впишите сумму и даты'; return; }
    b.disabled = true; b.textContent = 'Считаю…';
    fetch('/api/admin/ads/earned', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H),
      body: JSON.stringify({ provider: b.getAttribute('data-earn'), usd: usd, d_from: v('from'), d_to: v('to') }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        b.disabled = false;
        if (!x.ok) { b.textContent = x.j && x.j.detail === 'no views' ? 'За эти даты досмотров нет' : 'Не получилось, проверьте даты'; return; }
        b.textContent = 'eCPM ' + money(x.j.ecpm); load();
      }, function () { b.disabled = false; b.textContent = 'Нет связи, ещё раз'; });
  });
  function adName(k) { if(k === 'house')return 'Ролик INSELLERS VPN'; var b = k.indexOf('banner:') === 0, id = b ? k.slice(7) : k; var n = NET[id] || id; return b && !/баннер/.test(n) ? n + ' · баннер' : n; }
  function adsNets(d) {
    var ND = d.net_daily || {}, real = d.real || {}, est = {}, ppl = {};
    (d.networks || []).forEach(function (n) { est[n.provider] = n.est_usd; ppl[n.provider] = n.users; if (!ND[n.provider]) ND[n.provider] = { kind: 'video', total: { views: n.views, req: 0, nofill: 0, shown: 0, imp: 0, clicks: 0, usd: null }, daily: [] }; });
    // 01.10: в списке - все подключённые сети, даже без данных (чтобы проверить любую из её карточки)
    var z = function (kind) { return { kind: kind, total: { views: 0, req: 0, nofill: 0, shown: 0, imp: 0, clicks: 0, usd: null, net_imp: null, net_clicks: null }, daily: [] }; };
    (d.providers || []).forEach(function (p) { if (!ND[p.id]) ND[p.id] = z('video'); });
    (d.banner_nets || []).forEach(function (n) { if (!ND['banner:' + n.id]) ND['banner:' + n.id] = z('banner'); });
    var ks = Object.keys(ND).filter(function (k) { return k !== 'banner:house' && Object.prototype.hasOwnProperty.call(NET, k.indexOf('banner:') === 0 ? k.slice(7) : k); });
    if (!ks.length) return '';
    Object.keys(ND).forEach(function (k) {   // оценка баннера без кабинета: наши показы x eCPM (если посчитан)
      var e2 = k.indexOf('banner:') === 0 && d.ecpm ? d.ecpm['banner_' + k.slice(7)] : null; if (e2 && ND[k].total.usd == null) est[k] = Math.round((ND[k].total.imp || 0) * e2 / 10) / 100;
    });
    var usdOf = function (k) { var t = ND[k].total || {}; return t.usd != null ? t.usd : (est[k] != null ? est[k] : null); };
    // 01.10 (владелец): сортировка стрелками - доход / показы / заполнение / А-Я; повторное нажатие меняет направление
    var vol = function (k) { var t = ND[k].total || {}; return ND[k].kind === 'banner' ? (t.net_imp != null ? t.net_imp : (t.imp || 0)) : (t.views || 0); };
    var fl = function (k) { var t = ND[k].total || {}; return !t.req ? -1 : ND[k].kind === 'banner' ? t.imp / t.req : Math.min(1, t.shown / t.req); };
    var SK = { usd: function (k) { return usdOf(k) == null ? -1 : usdOf(k); }, vol: vol, fill: fl };
    ks.sort(function (a, b) {
      var r = AD_SORT.by === 'az' ? adName(a).localeCompare(adName(b), 'ru') : (SK[AD_SORT.by](b) - SK[AD_SORT.by](a)) || (vol(b) - vol(a)) || adName(a).localeCompare(adName(b), 'ru');
      return AD_SORT.up ? -r : r;
    });
    var h = '<div class="ax-sec ad-sort-h"><b>Площадки</b><div class="ad-sort">' + [['usd', 'Доход'], ['vol', 'Показы'], ['fill', 'Заполнение'], ['az', 'А-Я']].map(function (x) {
      var on = AD_SORT.by === x[0], dn = x[0] === 'az' ? AD_SORT.up : !AD_SORT.up;   // стрелка вниз = от большего (А-Я: от Я)
      return '<button type="button" data-adsort="' + x[0] + '" class="' + (on ? 'is-on' : '') + '">' + x[1] + (on ? '<svg viewBox="0 0 24 24"><path d="' + (dn ? 'M12 5v14M6 13l6 6 6-6' : 'M12 19V5M6 11l6-6 6 6') + '"/></svg>' : '') + '</button>';
    }).join('') + '</div></div>';
    h += '<div class="ad-plats">' + ks.map(function (k, i) {
      var P = ND[k], t = P.total || {}, isB = P.kind === 'banner', u = usdOf(k), open = !!AD_OPEN[k];
      var fill = isB ? (t.req ? t.imp / t.req : null) : (t.req ? Math.min(1, t.shown / t.req) : null);
      var eEst = t.usd == null && d.ecpm ? d.ecpm[isB ? 'banner_' + k.slice(7) : k] : null;   // оценочный eCPM из настроек (им считается «оценка»)
      if (eEst != null) (P.daily || []).forEach(function (r) { r.ecpm_est = eEst; });
      var body = '';
      if (open) {
        var M = AD_M[P.kind] || AD_M.video, cur = AD_MET[k] || 'usd', m = M.filter(function (x) { return x[0] === cur; })[0] || M[0];
        var rows = P.daily || [];
        // 02.10 03:19 (владелец: «на графиках не отображается прибыль»): у сетей без суммы по дням из кабинета доход за день
        // был пустым, хотя итог (оценка) есть - теперь день = досмотры/показы дня x eCPM (из кабинета или оценки), бледнее
        var eDay = (function () { var vv = isB ? (t.net_imp != null ? t.net_imp : t.imp) : (t.net_imp || t.views); return u != null && vv ? u / vv * 1000 : eEst; })();
        var vals = rows.map(function (r) {
          var v = m[2](r), est = false;
          if (cur === 'usd' && v == null && eDay != null) { var n0 = isB ? (r.net_imp != null ? r.net_imp : r.imp) : (r.net_imp || r.views); if (n0) { v = Math.round(n0 * eDay / 10) / 100; est = true; } }
          return [v == null ? 0 : v, cur === 'usd' ? (est ? 'rgba(227,189,98,.55)' : '#e3bd62') : cur === 'fill' ? '#4fd08a' : cur === 'nofill' ? '#ef6b5b' : '#8fb6ff'];
        });
        var labs = rows.map(function (r) { return String(r.day).slice(8, 10) + '.' + String(r.day).slice(5, 7); });
        var chart = rows.length ? cols(vals, labs, { h: 120, vals: rows.length <= 10, fmt: function (x) { return m[3](x); }, vfmt: function (x) { return m[3](x); }, maxLab: 7 })
          : '<small class="dg-note">По дням данных нет.</small>';
        var tot = function (x) {
          if (x[0] === 'fill') return pc(fill); if (x[0] === 'ctr') { var ii = t.net_imp != null ? t.net_imp : t.imp, cc = t.net_clicks != null ? t.net_clicks : t.clicks; return ii ? x[3](cc / ii) : '—'; }
          if (x[0] === 'usd') return u == null ? '—' : money(u); if (x[0] === 'people') return ppl[k] != null ? nn(ppl[k]) : '—';   // разные люди за период, а не сумма по дням
          if (x[0] === 'ecpm') { var ie = isB ? (t.net_imp != null ? t.net_imp : t.imp) : (t.net_imp || t.views); return t.usd != null && ie ? money(t.usd / ie * 1000) : eEst != null ? money(eEst) : '—'; }
          if (x[0] === 'imp') return nn(t.net_imp != null ? t.net_imp : t.imp); if (x[0] === 'clicks') { var c2 = t.net_clicks != null ? t.net_clicks : t.clicks; return c2 == null ? '—' : nn(c2); }
          return t[x[0]] == null ? '—' : nn(t[x[0]]);
        };
        body = '<div class="ad-pb">' + chart + '<div class="ad-mets">' + M.map(function (x) {
          return '<button type="button" data-admet="' + esc(k) + '" data-m="' + x[0] + '" class="' + (x[0] === cur ? 'is-on' : '') + '"><b>' + tot(x) + '</b><small>' + x[1] + '</small></button>';
        }).join('') + '</div>' + adTestBtns(k, isB) + (t.usd == null ? earnForm(k, isB, rows) : '') + (realErr(k) ? '<small class="dg-note">Кабинет сети: ' + esc(realErr(k)) + '</small>' : '') + '</div>';   // 01.10 (владелец): пояснения под кнопками не писать
      }
      return '<div class="ad-pl' + (open ? ' is-open' : '') + '" style="--i:' + i + '"><button type="button" class="ad-ph" data-adopen="' + esc(k) + '"><span><b>' + esc(adName(k).replace(/\s*·?\s*баннер/i, '')) + '<small> - ' + (isB ? 'баннер' : 'ролик') + '</small></b></span>' +
        '<em>' + (AD_SORT.by === 'vol' ? nn(vol(k)) : AD_SORT.by === 'fill' ? (fl(k) < 0 ? '—' : pc(fl(k))) : u == null ? '—' : money(u)) + '' + '</em><svg class="ad-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>' + body + '</div>';
    }).join('') + '</div>';
    return h;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-adopen],[data-admet]'); if (!b || !sh || !sh.contains(b)) return;
    if (b.hasAttribute('data-adopen')) { var k = b.getAttribute('data-adopen'); AD_OPEN[k] = !AD_OPEN[k]; }
    else AD_MET[b.getAttribute('data-admet')] = b.getAttribute('data-m');
    animNext(); render();
  });

  // ---------- Жалобы (было «Сигналы»): обращения + логи ----------
  function sigView() { return fbView(); }
  document.addEventListener('click', function (e) {
    if (!sh || !e.target.closest) return;
    var t = e.target.closest('[data-fold],[data-goto],[data-bop],[data-sig],[data-finduid],[data-verdlg]'); if (!t || !sh.contains(t)) return;
    if (t.hasAttribute('data-fold')) { var k = t.getAttribute('data-fold'); FOLD[k] = !FOLD[k]; render(); return; }
    if (t.hasAttribute('data-sig')) { goTab(t.getAttribute('data-sig') === 'log' ? 'logs' : 'sig'); return; }
    if (t.hasAttribute('data-verdlg')) { var v = document.getElementById('adm-ver'); if (v && v.onclick) v.onclick(); return; }
    if (t.hasAttribute('data-finduid')) {
      tab = 'cli'; uq = String(t.getAttribute('data-finduid')); uOpen = uq; animNext(); render(); searchUsers(); sh.querySelector('.sheet-card').scrollTop = 0; return;
    }
    if (t.hasAttribute('data-bop')) { var a = t.getAttribute('data-bop'); brainOp = t.hasAttribute('data-goto') || String(brainOp) !== a ? a : null; }
    if (t.hasAttribute('data-goto')) { goTab(t.getAttribute('data-goto'), function () { if (tab === 'sig') loadFb(); }); return; }
    render();
  });

  // ======================= 01.10 22:30 MOZG 4.0 (владелец: «чему обучается, что понял, какие вероятности, как помог; ярко,
  // нейроны - видно процесс обучения и доказательство»). Сверху - живая нейросеть: слева сети людей (оператор × связь), справа
  // пути (протокол @ сервер); нити - вероятность, что путь сработает (толщина и яркость - сколько замеров, золото - выбор Мозга);
  // бегущие искры - замеры (зелёная - прошёл, красная - нет), темп - по числу замеров за сутки. Ниже: уровень обучения,
  // «что понял» по каждой сети, «как помог» (было -> стало), «чему учится сейчас». Остальное - в логах MOZG.
  var PN = { reality: 'Reality', 'reality+frag': 'Reality+', xhttp: 'XHTTP', 'xhttp+frag': 'XHTTP+', grpc: 'gRPC', hy2: 'Hysteria', hysteria2: 'Hysteria', awg: 'AmneziaWG' };
  function humanPaths(t) { return String(t).replace(/([a-z0-9+]+)@(NL-\d+)/gi, function (m) { return armName(m); }).replace(/\s*->\s*/g, ' → '); }
  function armName(a) { var p = String(a || '').split('@'); return (PN[p[0]] || p[0]) + (p[1] ? ' ' + p[1] : ''); }
  // 01.10 22:55 (владелец: «почему два МегаФона?»): у оператора несколько сетей (AS) - Москва и регионы; Мозг учит их отдельно.
  // Технические имена сетей - по-русски; одинаковые имена различаем регионом или номером сети.
  var ISP_RU = { 'SOVAM-AS': 'Билайн', 'SONICDUO-AS': 'МегаФон', 'MEGAFON-AS': 'МегаФон', 'MTS-AS': 'МТС', 'MTS': 'МТС', 'ROSTELECOM-AS': 'Ростелеком', 'RTCOMM-AS': 'Ростелеком', 'T2-AS': 'Tele2', 'TELE2-AS': 'Tele2', 'MGTS-AS': 'МГТС', 'RDITELECOM-AS': 'RDI Телеком' };
  function segShort(s) { var x = String(s.isp || ('AS' + s.asn)).replace(/\s*\(.*\)/, '').replace(/^ПАО\s+|^ООО\s+/, '').trim(); return (ISP_RU[x.toUpperCase()] || x).slice(0, 16); }
  function segTag(s, all) {
    var nm = segShort(s), twins = (all || []).filter(function (o) { return o !== s && segShort(o) === nm && o.net === s.net; });
    if (!twins.length) return '';
    return s.region && twins.every(function (o) { return o.region !== s.region; }) ? String(s.region).slice(0, 14) : 'сеть ' + s.asn;
  }
  function pCol(p, a) { a = a == null ? 1 : a; return p == null ? 'rgba(150,150,150,' + a + ')' : p >= 0.9 ? 'rgba(79,208,138,' + a + ')' : p >= 0.7 ? 'rgba(240,180,58,' + a + ')' : 'rgba(239,107,91,' + a + ')'; }
  function confOf(n) { n = +n || 0; return n / (n + 30); }
  function segKeyHist(s) { return [s.asn + '|' + (s.net || '') + '|' + (s.region || ''), s.asn + '|' + (s.net || ''), String(s.asn)]; }
  function segHistOf(s) {
    var H2 = (data.v3 && data.v3.seg_hist) || [], ks = segKeyHist(s);
    return H2.map(function (x) { var r = null; ks.some(function (k) { r = (x.s || {})[k]; return !!r; }); return r ? { ts: x.ts, f: r[0], p: r[1], n: r[2], nt: r[3], own: r[4] } : null; }).filter(Boolean);
  }
  var NEU = { el: null, raf: 0, sig: '', nodes: [], edges: [], parts: [], sel: -1, last: 0, acc: 0, w: 0 };
  function neuroBuild() {
    var v = data.v3 || {}, segs = (v.seg || []).filter(function (s) { return Object.keys(s.arms || {}).some(function (a) { return s.arms[a].p_success != null; }); }).slice(0, 8);
    var use = {};
    segs.forEach(function (s) { Object.keys(s.arms).forEach(function (a) { var r = s.arms[a]; if (r.p_success == null) return; use[a] = (use[a] || 0) + (r.n_eff || r.n24h || 0) + 1; }); });
    var arms = Object.keys(use).sort(function (a, b) { return use[b] - use[a]; }).slice(0, 8);
    var N = [], E = [];
    segs.forEach(function (s, i) { var tg = segTag(s, segs); N.push({ k: 'seg', i: i, s: s, label: segShort(s), sub: (NET_I[s.net] || '') + ' ' + (tg ? tg + ' · ' : '') + (s.people || 0) + ' чел.', r: Math.min(12, 5 + Math.sqrt(s.people || 1) * 1.6), fl: 0, own: !/Россия/.test(s.level || '') }); });
    var off = N.length;
    arms.forEach(function (a, i) { N.push({ k: 'arm', i: i, a: a, label: armName(a), r: Math.min(11, 4.5 + Math.sqrt(use[a]) / 3), fl: 0 }); });
    segs.forEach(function (s, si) {
      Object.keys(s.arms).forEach(function (a) {
        var r = s.arms[a], ai = arms.indexOf(a); if (ai < 0 || r.p_success == null) return;
        E.push({ a: si, b: off + ai, p: r.p_success, n: r.n_eff || r.n24h || 0, rate: (r.n24h || 0) + 1, first: s.order && s.order[0] === a, gate: r.gate || (s.quarantine || {})[a], own: !r.prior });
      });
    });
    // 01.10 23:30 (владелец: «клубок»): в обычном виде - только нити выбора и по одной лучшей запасной у сети; остальные - по нажатию
    segs.forEach(function (s, si) { var best = null; E.forEach(function (e) { if (e.a === si && !e.first && !e.gate && (!best || e.p > best.p)) best = e; }); if (best) best.alt = true; });
    NEU.nodes = N; NEU.edges = E; NEU.nseg = segs.length; NEU.narm = arms.length;
  }
  function neuroLayout(W, H2) {
    var top = 34, bot = H2 - 14, xs = W * 0.34, xa = W * 0.69;
    NEU.nodes.forEach(function (n) {
      var cnt = n.k === 'seg' ? NEU.nseg : NEU.narm, step = (bot - top) / Math.max(1, cnt);
      n.x = n.k === 'seg' ? xs : xa; n.y = top + step * (n.i + 0.5);
    });
  }
  function neuroAttach(cv) {
    if (!cv) return;
    var sig = JSON.stringify(((data.v3 || {}).seg || []).slice(0, 8).map(function (s) { return [s.asn, s.net, s.order && s.order[0], Object.keys(s.arms || {}).map(function (a) { return s.arms[a].p_success; })]; }));
    if (sig !== NEU.sig) { NEU.sig = sig; neuroBuild(); NEU.parts = []; NEU.sel = -1; NEU.w = 0; }
    if (cv !== NEU.el) { NEU.el = cv; NEU.w = 0; cv.addEventListener('click', neuroTap); }
    neuroInfo();
    if (!NEU.raf) { NEU.last = performance.now(); NEU.raf = requestAnimationFrame(neuroFrame); }
  }
  function neuroTap(e) {
    var cv = NEU.el, rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top, best = -1, bd = 26;
    NEU.nodes.forEach(function (n, i) { var d = Math.hypot((n.px || n.x) - x, (n.py || n.y) - y); if (d < bd) { bd = d; best = i; } });
    NEU.sel = best === NEU.sel ? -1 : best; neuroInfo();
  }
  // 01.10 22:50 (владелец: «простым и понятным языком»): вместо «⭐ XHTTP NL-1 97% ±5 · …» - обычными фразами
  function sureWord(p, n) { var ci = ci95(p, n); if (!ci) return ''; var w = (ci[1] - ci[0]) * 50; return w <= 3 ? 'уверен' : w <= 10 ? 'почти уверен' : 'пока не уверен'; }
  function of100(p) { return Math.round(p * 100) + ' из 100'; }
  function whyPlain(w) {
    w = String(w || '');
    if (/удержан/.test(w)) return 'не дёргает людей с пути на путь - держит выбранный хотя бы пару часов';
    if (/исследован/.test(w)) return 'сейчас проверяет этот путь на небольшой части людей';
    if (/полезност/.test(w)) return 'лучший по сумме: проходит, держится без обрывов, быстрый';
    if (/авар|emergency/i.test(w)) return 'срочно переключил - прежний путь перестал работать';
    return w;
  }
  function neuroInfo() {
    var box = sh && sh.querySelector('#mz-neu-info'); if (!box) return;
    var n = NEU.nodes[NEU.sel], h;
    if (!n) h = '<span class="mz-ni-h">Нажмите на любой кружок - расскажу, что Мозг о нём знает</span>';
    else if (n.k === 'seg') {
      var s = n.s, f = s.order && s.order[0], fr = f && s.arms[f];
      var alt = Object.keys(s.arms).filter(function (a) { return a !== f && s.arms[a].p_success != null && !s.arms[a].gate; }).sort(function (a, b) { return s.arms[b].p_success - s.arms[a].p_success; }).slice(0, 2);
      var bad = Object.keys(s.arms).filter(function (a) { return s.arms[a].gate || (s.arms[a].p_success != null && s.arms[a].p_success < 0.7); });
      var nn0 = fr ? (fr.n_eff || fr.n24h || 0) : 0;
      var tg2 = segTag(s, NEU.nodes.filter(function (x) { return x.k === 'seg'; }).map(function (x) { return x.s; }));
      h = '<b>' + esc(segShort(s)) + (tg2 ? ' (' + esc(tg2) + ')' : '') + ', ' + (s.net === 'mobile' ? 'мобильный интернет' : s.net === 'wired' ? 'домашний интернет / Wi-Fi' : esc(NET_T[s.net] || 'сеть')) + '</b> <small>(' + (s.people || 0) + ' ' + plu(s.people || 0, 'человек', 'человека', 'человек') + ')</small><br>' +
        (fr && fr.p_success != null ? 'Подключает их через <b>' + esc(armName(f)) + '</b> - проходит <b style="color:' + pCol(fr.p_success) + '">' + of100(fr.p_success) + '</b> раз, ' + sureWord(fr.p_success, nn0) + '.' : 'Пока выбирает путь.') +
        (s.why ? ' Почему он: ' + esc(whyPlain(s.why)) + '.' : '') +
        (alt.length ? '<br>Если не пойдёт - запасные: ' + alt.map(function (a) { return esc(armName(a)) + ' (' + of100(s.arms[a].p_success) + ')'; }).join(', ') + '.' : '') +
        (bad.length ? '<br>Не подходит: ' + bad.slice(0, 2).map(function (a) { return esc(armName(a)); }).join(', ') + '.' : '') +
        '<br><small>' + (n.own ? 'Знает это по своим замерам' + (nn0 ? ' (' + nn(nn0) + ' по выбранному пути)' : '') + '.' : 'Своих замеров у этой сети пока мало - опирается на похожие сети и может передумать, когда данных станет больше.') + '</small>';
    } else {
      var es = NEU.edges.filter(function (e) { return e.b === NEU.sel; }), fs = es.filter(function (e) { return e.first; }), n24 = 0;
      es.forEach(function (e) { n24 += e.rate - 1; });
      var srt = es.slice().sort(function (a, b) { return b.p - a.p; }), best = srt[0], worst = srt[srt.length - 1];
      h = '<b>' + esc(n.label) + '</b><br>' +
        (fs.length ? 'Мозг выбирает его первым для ' + fs.length + ' из ' + es.length + ' ' + plu(es.length, 'сети', 'сетей', 'сетей') + ': ' + fs.slice(0, 3).map(function (e) { return esc(NEU.nodes[e.a].label); }).join(', ') + '.' : 'Сейчас он запасной - первым его не ставят ни для одной сети.') +
        (best ? (worst && worst !== best && Math.round(best.p * 100) - Math.round(worst.p * 100) >= 3 ? '<br>Лучше всего проходит у ' + esc(NEU.nodes[best.a].label) + ' - ' + of100(best.p) + ', хуже всего у ' + esc(NEU.nodes[worst.a].label) + ' - ' + of100(worst.p) + '.' : '<br>Проходит ' + (es.length > 1 ? 'у всех примерно одинаково - ' : '') + of100(best.p) + ' раз.') : '') +
        '<br><small>Замеров за сутки: ' + nn(n24) + '.</small>';
    }
    box.innerHTML = h;
  }

  // 01.10 22:45 (владелец: «реалистичнее, разная скорость, всё случайно»): у каждого нейрона своё дыхание, своё дрожание и свои
  // случайные разряды (то реже, то пачкой); искры летят с разной скоростью, разгоняются и тормозят, оставляют след; по нитям
  // пробегает свечение; дендриты-отростки покачиваются; фон - мерцающие синапсы со своим ритмом. Данные те же: частота искр -
  // по числу замеров, доля красных - по вероятности отказа, золото - выбор Мозга.
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function neuroDecorate() {
    NEU.nodes.forEach(function (n) {
      n.ph = rnd(0, 6.28); n.bf = rnd(0.5, 1.7); n.ax = rnd(0.6, 2.2); n.ay = rnd(0.6, 2.2); n.fx = rnd(0.15, 0.6); n.fy = rnd(0.15, 0.6);
      n.rate = rnd(0.05, 0.35); n.next = rnd(0.5, 6); n.ring = 0;   // 22:50 (владелец): реже и случайнее
      n.den = []; var cnt = 3 + Math.floor(Math.random() * 4);
      for (var d = 0; d < cnt; d++) n.den.push({ a: rnd(0, 6.28), l: rnd(8, 20), c: rnd(-0.9, 0.9), sw: rnd(0.4, 1.4), ph: rnd(0, 6.28) });
    });
    NEU.sparks = []; for (var k = 0; k < 40; k++) NEU.sparks.push({ x: Math.random(), y: Math.random(), f: rnd(0.3, 2.2), ph: rnd(0, 6.28), s: rnd(0.6, 1.8), h: Math.random() < 0.5 ? '200,170,255' : '120,210,255' });
    NEU.edges.forEach(function (e) { e.glow = 0; });
    NEU.burst = rnd(1.5, 4);
  }
  function neuroSpawn(ei, ok) {
    var e = NEU.edges[ei]; if (!e || NEU.parts.length > 120) return;
    var base = Math.exp(rnd(-1.2, 0.5));   // логнормально: то медленные, то быстрые
    NEU.parts.push({ e: ei, u: 0, sp: 0.35 * base + 0.15, wob: rnd(0, 6.28), wf: rnd(1.5, 5), sz: rnd(1.1, 2.4), ok: ok != null ? ok : Math.random() < (e.p || 0), tr: [] });
  }
  function neuroFrame(t) {
    var cv = NEU.el;
    if (!cv || !cv.isConnected || tab !== 'brain' || !sh || !sh.classList.contains('is-open')) { NEU.raf = 0; return; }
    NEU.raf = requestAnimationFrame(neuroFrame);
    var dt = Math.min(0.05, (t - NEU.last) / 1000); NEU.last = t;
    var W = cv.clientWidth, H2 = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!W || !H2) return;
    if (NEU.w !== W || cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H2 * dpr); NEU.w = W; neuroLayout(W, H2); }
    var N = NEU.nodes, E = NEU.edges, sel = NEU.sel, T = t / 1000;
    if (N.length && N[0].ph == null) neuroDecorate();
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H2);
    if (!N.length) { c.fillStyle = '#8f887a'; c.font = '12px Manrope, sans-serif'; c.textAlign = 'center'; c.fillText('Мозг собирает первые замеры…', W / 2, H2 / 2); return; }
    // живое положение нейрона: базовая точка + медленное дрожание (сумма синусов со случайными частотами)
    N.forEach(function (n) { n.px = n.x + n.ax * Math.sin(T * n.fx * 6.28 + n.ph) + 0.5 * Math.sin(T * 1.7 + n.ph * 2); n.py = n.y + n.ay * Math.sin(T * n.fy * 6.28 + n.ph * 1.3) + 0.5 * Math.cos(T * 1.3 + n.ph); });
    // синапсы фона - каждый мерцает в своём ритме
    NEU.sparks.forEach(function (s) { var a = Math.max(0, Math.sin(T * s.f + s.ph)); a = a * a * a; c.fillStyle = 'rgba(' + s.h + ',' + (0.03 + 0.22 * a) + ')'; c.beginPath(); c.arc(s.x * W, s.y * H2, s.s * (0.6 + a), 0, 7); c.fill(); });
    function curve(e) { var A = N[e.a], B = N[e.b], mx = (A.px + B.px) / 2; return [A.px, A.py, mx + 6 * Math.sin(T * 0.4 + e.a), A.py, mx - 6 * Math.sin(T * 0.37 + e.b), B.py, B.px, B.py]; }
    function at(q, u) { var v = 1 - u; return [v * v * v * q[0] + 3 * v * v * u * q[2] + 3 * v * u * u * q[4] + u * u * u * q[6], v * v * v * q[1] + 3 * v * v * u * q[3] + 3 * v * u * u * q[5] + u * u * u * q[7]]; }
    // дендриты - короткие покачивающиеся отростки
    N.forEach(function (n, i) {
      var dim = sel >= 0 && i !== sel;
      n.den.forEach(function (d) {
        var a = d.a + 0.18 * Math.sin(T * d.sw + d.ph), x1 = n.px + Math.cos(a) * (n.r + d.l), y1 = n.py + Math.sin(a) * (n.r + d.l);
        c.beginPath(); c.moveTo(n.px + Math.cos(a) * n.r, n.py + Math.sin(a) * n.r);
        c.quadraticCurveTo(n.px + Math.cos(a + d.c) * (n.r + d.l * 0.6), n.py + Math.sin(a + d.c) * (n.r + d.l * 0.6), x1, y1);
        c.strokeStyle = (n.k === 'seg' ? 'rgba(180,140,255,' : 'rgba(110,200,255,') + ((dim ? 0.05 : 0.16) + 0.25 * n.fl) + ')'; c.lineWidth = 0.8; c.stroke();
      });
    });
    // нити: базовая + свечение, когда по ним бежит искра
    function vis(e) { return sel >= 0 ? (e.a === sel || e.b === sel || e.first) : (e.first || e.alt); }
    E.forEach(function (e) {
      if (!vis(e)) return;
      var q = curve(e), hl = sel < 0 || e.a === sel || e.b === sel, cf = confOf(e.n);
      e.glow = Math.max(0, e.glow - dt * 1.4);
      c.beginPath(); c.moveTo(q[0], q[1]); c.bezierCurveTo(q[2], q[3], q[4], q[5], q[6], q[7]);
      c.lineWidth = (e.first ? 1.6 : 0.7) + cf * 2.4 + e.glow * 1.2; c.setLineDash(e.own ? [] : [3, 4]);
      if (e.first) { c.strokeStyle = 'rgba(243,213,138,' + (hl ? 0.5 + 0.2 * Math.sin(T * 1.3 + e.a) + 0.3 * e.glow : 0.1) + ')'; c.shadowColor = '#f3d58a'; c.shadowBlur = hl ? 8 + 8 * e.glow : 0; }
      else { c.strokeStyle = pCol(e.p, hl ? 0.1 + cf * 0.4 + e.glow * 0.4 : 0.05); c.shadowBlur = 0; }
      c.stroke(); c.shadowBlur = 0; c.setLineDash([]);
    });
    // разряды: у каждого нейрона-сети свой случайный ритм; иногда - пачка (несколько искр подряд)
    var tot = 0; E.forEach(function (e) { tot += e.rate; });
    var tempo = Math.min(1.8, 0.5 + Math.log(1 + tot) / 6);
    N.forEach(function (n, i) {
      n.next -= dt * tempo;
      if (n.k !== 'seg' || n.next > 0) return;
      n.next = -Math.log(1 - Math.random()) / n.rate;   // пуассоновский поток - неравномерно, как у настоящего нейрона
      var out = []; E.forEach(function (e, ei) { if (e.a === i && vis(e)) out.push(ei); }); if (!out.length) return;
      var w = 0; out.forEach(function (ei) { w += E[ei].rate; });
      var pick = function () { var r = Math.random() * w; for (var k = 0; k < out.length; k++) { r -= E[out[k]].rate; if (r <= 0) return out[k]; } return out[out.length - 1]; };
      n.rate = rnd(0.05, 0.35);   // ритм нейрона сам «плывёт»
      var cnt = Math.random() < 0.12 ? 2 + Math.floor(Math.random() * 3) : 1;
      for (var k = 0; k < cnt; k++) (function (ei, d) { setTimeout(function () { neuroSpawn(ei); }, d); })(pick(), k * rnd(40, 140));
      n.fl = 1; n.ring = 1;
    });
    NEU.burst -= dt;
    var VE = []; E.forEach(function (e, ei) { if (vis(e)) VE.push(ei); });
    if (NEU.burst <= 0 && VE.length) { NEU.burst = rnd(5, 16); var be = VE[Math.floor(Math.random() * VE.length)]; for (var bk = 0; bk < 3 + Math.floor(Math.random() * 5); bk++) (function (d) { setTimeout(function () { neuroSpawn(be); }, d); })(bk * rnd(30, 90)); N[E[be].a].fl = 1; }
    // искры: скорость плавно «плывёт», хвост из прошлых точек
    NEU.parts = NEU.parts.filter(function (p) {
      var e = E[p.e]; if (!e || !vis(e)) return false;
      p.u += (p.sp * (0.75 + 0.35 * Math.sin(T * p.wf + p.wob)) * (0.6 + 0.8 * Math.sin(Math.PI * Math.min(1, p.u + 0.15)))) * dt;
      e.glow = Math.min(1, e.glow + dt * 1.5);
      if (p.u >= 1) { var B = N[e.b]; B.fl = Math.min(1, B.fl + 0.7); B.hit = p.ok ? 1 : -1; B.ring = 1; return false; }
      var hl = sel < 0 || e.a === sel || e.b === sel, q = curve(e), pt = at(q, p.u);
      p.tr.push(pt); if (p.tr.length > 7) p.tr.shift();
      var col = p.ok ? '140,255,190' : '255,120,100';
      for (var k = 1; k < p.tr.length; k++) { c.beginPath(); c.moveTo(p.tr[k - 1][0], p.tr[k - 1][1]); c.lineTo(p.tr[k][0], p.tr[k][1]); c.strokeStyle = 'rgba(' + col + ',' + ((hl ? 0.5 : 0.12) * k / p.tr.length) + ')'; c.lineWidth = p.sz * k / p.tr.length; c.stroke(); }
      c.beginPath(); c.arc(pt[0], pt[1], hl ? p.sz : p.sz * 0.6, 0, 7);
      c.fillStyle = 'rgba(' + col + ',' + (hl ? 0.95 : 0.25) + ')'; c.shadowColor = p.ok ? '#4fd08a' : '#ef6b5b'; c.shadowBlur = hl ? 8 : 0; c.fill(); c.shadowBlur = 0;
      return true;
    });
    // нейроны
    c.textBaseline = 'middle';
    N.forEach(function (n, i) {
      n.fl = Math.max(0, n.fl - dt * rnd(1.2, 2.2)); n.ring = Math.max(0, n.ring - dt * 1.3);
      var dim = sel >= 0 && i !== sel && !E.some(function (e) { return (e.a === sel && e.b === i) || (e.b === sel && e.a === i); });
      var br = n.r * (1 + 0.07 * Math.sin(T * n.bf * 6.28 / 3 + n.ph) + 0.3 * n.fl), al = dim ? 0.25 : 1, x = n.px, y = n.py;
      var g = c.createRadialGradient(x, y, 0, x, y, br * (2.4 + n.fl)), base = n.k === 'seg' ? (n.own ? '160,120,255' : '120,110,160') : '90,200,255';
      g.addColorStop(0, 'rgba(' + base + ',' + (0.5 * al + 0.35 * n.fl) + ')'); g.addColorStop(1, 'rgba(' + base + ',0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, br * (2.4 + n.fl), 0, 7); c.fill();
      c.beginPath(); c.arc(x, y, br, 0, 7);
      var g2 = c.createRadialGradient(x - br / 3, y - br / 3, 0, x, y, br);
      g2.addColorStop(0, 'rgba(255,255,255,' + (0.85 + 0.15 * n.fl) * al + ')'); g2.addColorStop(0.35, 'rgba(' + base + ',' + al + ')'); g2.addColorStop(1, 'rgba(20,16,40,' + al + ')');
      c.fillStyle = g2; c.fill();
      if (i === sel) { c.lineWidth = 1.6; c.strokeStyle = '#f3d58a'; c.stroke(); }
      if (n.ring > 0.02) { var rc = n.k === 'arm' && n.hit ? (n.hit > 0 ? '140,255,190' : '255,120,100') : (n.k === 'seg' ? '200,170,255' : '120,210,255'); c.lineWidth = 1.1; c.strokeStyle = 'rgba(' + rc + ',' + n.ring * al + ')'; c.beginPath(); c.arc(x, y, br + 3 + (1 - n.ring) * 11, 0, 7); c.stroke(); }
      c.font = (n.k === 'seg' ? '600 10.5px ' : '600 10px ') + 'Manrope, Inter, sans-serif';
      c.fillStyle = 'rgba(241,230,200,' + (dim ? 0.3 : 0.95) + ')';
      if (n.k === 'seg') { c.textAlign = 'right'; var room = n.x - n.r - 10, lb = n.label; while (lb.length > 3 && c.measureText(lb).width > room) lb = lb.slice(0, -2) + '…'; c.fillText(lb, n.x - n.r - 7, n.y - 5); c.fillStyle = 'rgba(155,147,127,' + (dim ? 0.3 : 0.9) + ')'; c.font = '9px Manrope, sans-serif'; var sb = n.sub; while (sb.length > 3 && c.measureText(sb).width > room) sb = sb.slice(0, -2) + '…'; c.fillText(sb, n.x - n.r - 7, n.y + 7); }
      else { c.textAlign = 'left'; c.fillText(n.label, n.x + n.r + 7, n.y); }
    });
    c.textAlign = 'left'; c.font = '600 9px Manrope, sans-serif'; c.fillStyle = 'rgba(155,147,127,.8)';
    c.fillText('СЕТИ ЛЮДЕЙ', 6, 12); c.textAlign = 'right'; c.fillText('ПУТИ', W - 6, 12);
  }
  // 01.10 22:45: нейроны на кнопке MOZG вспыхивают не по кругу, а случайно - у каждого свой ритм, иногда пачкой; нити между ними
  // светятся, когда соседние нейроны активны. Плавно (подъём быстрее, затухание медленнее), только пока панель открыта.
  var BTN = { raf: 0, el: null, n: [], w: [], last: 0 };
  function btnNeurons() {
    var svg = sh && sh.querySelector('.ax-tab[data-tab="brain"] svg'); if (!svg || BTN.raf) return;
    try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
    if (svg !== BTN.el) {
      BTN.el = svg; svg.classList.add('is-js');
      BTN.n = Array.prototype.map.call(svg.querySelectorAll('circle'), function (el) { return { el: el, v: 0, tgt: 0, next: rnd(0.5, 6), rate: rnd(0.08, 0.3), up: rnd(4, 8), dn: rnd(0.9, 2) }; });
      BTN.w = Array.prototype.map.call(svg.querySelectorAll('path'), function (el) { return { el: el, v: 0.5 }; });
    }
    BTN.last = performance.now();
    BTN.raf = requestAnimationFrame(function step(t) {
      if (!sh || !sh.classList.contains('is-open') || !BTN.el.isConnected) { BTN.raf = 0; return; }
      BTN.raf = requestAnimationFrame(step);
      var dt = Math.min(0.05, (t - BTN.last) / 1000); BTN.last = t; if (dt <= 0) return;
      var act = 0;
      BTN.n.forEach(function (n) {
        n.next -= dt;
        if (n.next <= 0) { n.tgt = 1; n.rate = rnd(0.08, 0.3); n.next = -Math.log(1 - Math.random()) / n.rate + 0.6; if (Math.random() < 0.1) n.next = rnd(0.15, 0.4); }
        n.v += (n.tgt - n.v) * Math.min(1, dt * (n.tgt > n.v ? n.up : n.dn));
        if (n.tgt === 1 && n.v > 0.92) n.tgt = 0;
        act += n.v;
        n.el.style.fillOpacity = n.v.toFixed(3); n.el.style.strokeOpacity = (0.6 + 0.4 * n.v).toFixed(3);
      });
      var lvl = 0.35 + 0.65 * Math.min(1, act / 2);
      BTN.w.forEach(function (w) { w.v += (lvl - w.v) * Math.min(1, dt * 3); w.el.style.strokeOpacity = w.v.toFixed(3); });
    });
  }
  // ---- блоки ----
  function mzHero() {
    var L = pulseModel().learn || {}, v = data.v3 || {}, segs = v.seg || [], own = segs.filter(function (s) { return !/Россия/.test(s.level || ''); }).length;
    var n24 = L.n24h != null ? L.n24h : null, ppl = 0; segs.forEach(function (s) { ppl += s.people || 0; });
    return '<div class="mz4-hero"><div class="mz4-top"><span class="mz4-logo"><i></i>MOZG</span><span class="mz4-live"><i></i>учится сейчас</span></div>' +
      '<canvas id="mz-neu" class="mz4-neu"></canvas><div class="mz4-info" id="mz-neu-info"></div>' +
      '<div class="mz4-proof">' +
      '<div><b>' + (n24 != null ? nn(n24) : '—') + '</b><small>замеров за сутки</small></div>' +
      '<div><b>' + nn(ppl) + '</b><small>людей в выборке</small></div>' +
      '<div><b>' + own + '<u>/' + segs.length + '</u></b><small>сетей знает сам</small></div>' +
      '<div><b>' + (((data.v3 || {}).accuracy || {}).mae_24h != null ? Math.round(100 - data.v3.accuracy.mae_24h * 100) + '<u>%</u>' : '…') + '</b><small>точность прогноза</small></div></div>' +
      '<div class="ax-leg mz4-leg"><span><i style="background:#f3d58a"></i>выбор Мозга</span><span><i style="background:#4fd08a"></i>проходит</span><span><i style="background:#ef6b5b"></i>режется</span><span><i style="background:repeating-linear-gradient(90deg,#9b937f 0 3px,transparent 3px 6px)"></i>пока по похожим сетям</span></div></div>';
  }
  // 01.10 23:05 (владелец: «по точности прогноза делай»): главное доказательство - насколько прогноз Мозга совпал с тем, что было.
  // Каждый час он говорит «у МегаФона Москва через XHTTP пройдёт 97 из 100», через час сверяем с журналами серверов.
  function mzIQ() {
    var L = pulseModel().learn || {}, A = (data.v3 || {}).accuracy || {}, pts = (A.points || []).filter(function (x) { return x.mae != null; });
    var h = sec('Насколько умный');
    if (A.mae_24h != null && pts.length) {
      var acc = Math.max(0, Math.round(100 - A.mae_24h * 100)), miss = Math.round(A.mae_24h * 1000) / 10, nmiss = Math.round((A.naive_24h || 0) * 1000) / 10;
      var better = A.naive_24h && A.mae_24h ? A.naive_24h / A.mae_24h : null;
      var W = 300, Hh = 70, mx = 0; pts.forEach(function (x) { mx = Math.max(mx, x.mae, x.naive || 0); }); mx = Math.max(0.05, mx * 1.15);
      var X = function (i) { return pts.length < 2 ? W / 2 : 4 + i * (W - 8) / (pts.length - 1); }, Y = function (v) { return 6 + v / mx * (Hh - 14); };   // вниз = ошибка больше
      var line = function (k) { return pts.map(function (x, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x[k] || 0).toFixed(1); }).join(''); };
      // 02.10 00:53 (владелец: «непонятная точка справа»): пока сверок меньше трёх - не одинокая точка, а сравнение ошибок полосами
      var ch = pts.length < 3 ? '<div class="mz4-iqch mz4-cmp">' + [['Мозг', A.mae_24h, 'is-me'], ['Простой расчёт', A.naive_24h || 0, '']].map(function (r) {
          var mxe = Math.max(A.mae_24h, A.naive_24h || 0, 0.01);
          return '<div class="' + r[2] + '"><span>' + r[0] + '</span><i><b style="width:' + Math.max(3, r[1] / mxe * 100).toFixed(1) + '%"></b></i><em>' + String(Math.round(r[1] * 1000) / 10).replace('.', ',') + '</em></div>';
        }).join('') + '<small>ошибка из 100 - чем короче, тем точнее</small></div>' :
        '<div class="mz4-iqch"><svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none">' +
        '<path d="' + line('naive') + '" class="mz4-acc-n"/><path d="' + line('mae') + '" class="mz4-iql"/></svg>' +
        pts.map(function (x, i) { return i % Math.max(1, Math.ceil(pts.length / 24)) && i !== pts.length - 1 ? '' : '<i class="ax-hit mz4-iqp" style="left:calc(' + (X(i) / W * 100).toFixed(2) + '%);top:' + Y(x.mae).toFixed(1) + 'px" data-tip="' + esc(dmh(x.ts) + '\nМозг ошибся на ' + (Math.round(x.mae * 1000) / 10) + ' из 100\nпростой расчёт - на ' + (Math.round(x.naive * 1000) / 10) + ' из 100\nсверено подключений: ' + nn(x.n)) + '"></i>'; }).join('') +
        '</div>';
      h += '<div class="mz4-iq"><div class="mz4-iqn"><b>' + acc + '</b><small>точность, %</small></div>' + ch + '</div>' +
        '<div class="mz4-accx">За сутки Мозг заранее сказал, сколько подключений пройдёт, и ошибся в среднем на <b>' + String(miss).replace('.', ',') + ' из 100</b>. ' +
        'Простой расчёт «как у всех», без учёта оператора, ошибся бы на <b>' + String(nmiss).replace('.', ',') + ' из 100</b>' +
        (better && better >= 1.15 ? ' - <b class="is-ok">Мозг точнее в ' + String(Math.round(better * 10) / 10).replace('.', ',') + ' раза</b>.' : better && better < 0.95 ? ' - <b class="is-down">пока Мозг не точнее простого расчёта</b>.' : ' - пока примерно одинаково.') +
        ' <small>Сверено ' + nn(A.n_24h || 0) + ' подключений по ' + (A.cases_24h || 0) + ' прогнозам.</small></div>' +
        '';
    } else {
      h += '<div class="mz4-iq"><div class="mz4-iqn is-wait"><b>…</b><small>считаем</small></div><div class="mz4-accx">Мозг раз в час записывает прогноз - сколько подключений пройдёт у каждой сети по каждому пути. Через час прогноз сверяется с тем, что было на серверах. Первая цифра точности появится через 1-2 часа, линия - за сутки.</div></div>';
    }
    return h;
  }
  // 01.10 23:30 (владелец, «делай так»): вместо карточек - строка на сеть; проблемные сверху и подсвечены; подробности - нажатием на нейрон
  function mzKnows() {
    var all = ((data.v3 || {}).seg || []).filter(function (s) { return Object.keys(s.arms || {}).length; });
    if (!all.length) return '';
    var rows = all.map(function (s) { var f = s.order && s.order[0], r = f && s.arms[f] || {}; return { s: s, f: f, p: r.p_success, n: r.n_eff || r.n24h || 0, own: !/Россия/.test(s.level || '') }; })
      .sort(function (a, b) { var pa = a.p == null ? 0 : a.p, pb = b.p == null ? 0 : b.p; return (pa >= 0.9) - (pb >= 0.9) || (b.s.people || 0) - (a.s.people || 0); });
    var bad = rows.filter(function (r) { return r.p != null && r.p < 0.9; }).length;
    return sec('Что он понял по каждой сети') + '<div class="mz4-list">' + rows.slice(0, 20).map(function (r) {
      var s = r.s, tg = segTag(s, all), sw = r.p != null ? sureWord(r.p, r.n) : '';
      return '<div class="mz4-li' + (r.p != null && r.p < 0.9 ? ' is-bad' : '') + (r.own ? '' : ' is-borrow') + '" title="' + esc(r.own ? 'знает по своим замерам: ' + nn(r.n) : 'своих замеров мало - судит по похожим сетям') + '">' +
        '<span><b>' + esc(segShort(s)) + '</b>' + (tg ? ' <small>' + esc(tg) + '</small>' : '') + ' ' + (NET_I[s.net] || '') + '<small> · ' + (s.people || 0) + ' чел.</small></span>' +
        '<em>' + esc(armName(r.f)) + '</em><b style="color:' + pCol(r.p) + '">' + (r.p == null ? '—' : Math.round(r.p * 100)) + '<u>/100</u></b><small>' + (r.own ? sw : 'мало данных') + '</small></div>';
    }).join('') + '</div>';
  }

  // 01.10 23:05 (владелец: «непонятно, чем помог»): «помог» - только когда было плохо и стало заметно лучше (было < 95%, рост >= 5).
  // Перестановки между путями, которые и так работали (98% → 100%), - не помощь, они сведены в одну строку.
  function decPlain(t) {
    var m = String(t || '').match(/^(.*?):\s*(.*?)\s*\((.*)\)\s*$/), who = m ? m[1] : t, move = m ? m[2] : '', why = m ? m[3] : '';
    who = humanPaths(who).replace(/\(мобильная\)/, '(мобильный)').replace(/\(проводная\)/, '(домашний)');
    var w2 = /v1|v3|замеров\s*</.test(why) ? 'своих замеров пока мало - взял проверенный выбор' : whyPlain(why);
    return { who: who, move: humanPaths(move), why: w2 };
  }
  function mzHelped() {
    // 02.10 03:20 (владелец): полоской - за сколько последних дней показывать пользу Мозга (1-30)
    var hT0 = Date.now() / 1000 - mzHelpD * 86400;
    var ch = (pulseModel().changes || []).filter(function (c) { return (c.kind === 'decision' || c.kind === 'fp' || c.kind === 'rollback') && c.before != null && c.after != null && (c.ts || 0) >= hT0; });
    var v = data.v3 || {}, fp = (v.fp_person || []).filter(function (x) { return (x.ts || 0) >= hT0; }), hsw = v.hotswitch || {};
    var helped = ch.filter(function (c) { return c.before < 0.95 && c.after - c.before >= 0.05; }), worse = ch.filter(function (c) { return c.after - c.before <= -0.03; });
    var same = ch.length - helped.length - worse.length;
    var fpOk = fp.filter(function (x) { return x.status === 'helped' || /помог/.test(x.result || '') && !/не помог/.test(x.result || ''); });
    var hr = (hsw.hourly || []).filter(function (x) { return (x.h || 0) >= hT0 - 3600; });
    var saved = hsw.hourly ? hr.reduce(function (a, x) { return a + (x.confirmed != null ? x.confirmed : x.n || 0); }, 0) : (hsw.confirmed != null ? hsw.confirmed : hsw.total || 0);
    var h = sec('Как он уже помог');   // 02.10 00:51 (владелец): заголовок слева, без мелкого текста; дальше только плитки
    h += rng('mzh', mzHelpD, 1, 30);
    h += '<div class="mz4-help"><div><b class="' + (helped.length ? 'is-ok' : '') + '">' + helped.length + '</b><small>сетей починил</small></div>' +
      '<div><b>' + nn(saved) + '</b><small>раз спас при зависании</small></div>' +
      '<div><b>' + fpOk.length + '</b><small>людей починил лично</small></div></div>';
    var rows = helped.slice(0, 6).map(function (c) {
      var d = decPlain(c.text), up = Math.round((c.after - c.before) * 100);
      return '<div class="mz4-dec is-help"><small>' + when(c.ts) + '</small><span><b>' + esc(d.who) + '</b>: проходило ' + Math.round(c.before * 100) + ' из 100 подключений. Мозг переключил ' + esc(d.move) + ' - стало ' + Math.round(c.after * 100) + ' из 100.</span>' +
        '<div class="mz4-ba"><i><b style="width:' + Math.round(c.before * 100) + '%"></b></i><em>' + Math.round(c.before * 100) + '%</em><span>→</span><i><b style="width:' + Math.round(c.after * 100) + '%;background:' + pCol(c.after) + '"></b></i><em style="color:' + pCol(c.after) + '">' + Math.round(c.after * 100) + '%</em><strong class="is-ok">+' + up + '</strong></div></div>';
    });
    rows = rows.concat(fpOk.slice(0, 4).map(function (x) {
      return '<div class="mz4-dec is-help"><small>' + when(x.ts) + ' · один человек</small><span><b>' + esc(x.isp || 'Человек') + '</b>: ' + esc(x.why || 'не подключался') + '. Мозг включил ему другой способ подключения - ' + esc(x.result || 'помогло') + '.</span></div>';
    }));
    rows = rows.concat(worse.slice(0, 3).map(function (c) {
      var d = decPlain(c.text);
      return '<div class="mz4-dec is-worse"><small>' + when(c.ts) + '</small><span><b>' + esc(d.who) + '</b>: после переключения ' + esc(d.move) + ' стало хуже - ' + Math.round(c.before * 100) + ' → ' + Math.round(c.after * 100) + ' из 100.</span></div>';
    }));
    if (same) rows.push('<div class="mz4-dec is-same"><span>Ещё ' + same + ' ' + plu(same, 'перестановка', 'перестановки', 'перестановок') + ' между путями, которые и так работали (98-100%), - заметной разницы для людей нет, это не помощь, а уточнение выбора.</span></div>');
    if (!helped.length && !fpOk.length) rows.unshift('<div class="mz4-dec is-same"><span>Пока чинить было нечего: у людей в основном и так проходит 98-100 из 100. Польза Мозга видна, когда оператор начинает резать путь - тогда он сам переводит сеть на рабочий.</span></div>');
    return h;   // список решений - в логах MOZG
  }
  function mzNow() {
    var v = data.v3 || {}, act = (v.experiments || []).filter(function (e) { return e.status === 'active'; }), segs = v.seg || [];
    var exp = segs.filter(function (s) { return s.explore; }), few = segs.filter(function (s) { return /Россия/.test(s.level || ''); }), al = v.alarms || [];
    var h = sec('Чему учится сейчас');
    var rows = act.map(function (e) {
      var pr = e.min_n ? Math.min(1, (e.n || 0) / e.min_n) : 0;
      return '<div class="mz4-now"><span>🧪 ' + esc((e.isp || ('AS' + e.asn)) + (e.net ? ' ' + (NET_T[e.net] || e.net) : '')) + ': ' + (e.pct || 0) + '% пробуют <b>' + esc(armName(e.to)) + '</b>' + (e.from ? ' вместо ' + esc(armName(e.from)) : '') + '</span>' +
        '<i><b style="width:' + Math.round(pr * 100) + '%"></b></i><small>' + (e.n || 0) + ' из ' + (e.min_n || '?') + ' замеров' + (e.p_canary != null && e.p_control != null ? ' · пока ' + Math.round(e.p_canary * 100) + '% против ' + Math.round(e.p_control * 100) + '%' : '') + (e.hours_left ? ' · осталось до ' + Math.round(e.hours_left) + ' ч' : '') + '</small></div>';
    });
    rows = rows.concat(exp.slice(0, 5).map(function (s) { return '<div class="mz4-now"><span>🔍 ' + segName(s) + ': пробует ' + esc(armName(s.order && s.order[0])) + ' на небольшой части людей</span></div>'; }));
    rows = rows.concat(al.slice(0, 5).map(function (a) { return '<div class="mz4-now is-al"><span>⚡ ' + esc((a.isp || ('AS' + a.asn)) + ': ' + armName(a.family)) + ' - заметил резкое ухудшение' + (a.since ? ' с ' + hm(a.since) : '') + ', перепроверяет</span></div>'; }));
    if (few.length) rows.push('<div class="mz4-now is-few"><span>📉 Мало своих данных: ' + few.slice(0, 6).map(function (s) { return esc(segShort(s)) + ' ' + (NET_I[s.net] || ''); }).join(', ') + (few.length > 6 ? ' и ещё ' + (few.length - 6) : '') + ' - пока решает по похожим сетям</span></div>');
    return rows.length ? h + rows.join('') : '';   // 01.10 23:30: нечего показывать - блока нет
  }
  // Read-only monitor: rendering never assigns a protocol or server.
  var monitorTab = 'servers', monitorHealth = null, monitorBusy = false;
  function loadMonitorHealth() {
    if (monitorBusy) return;
    monitorBusy = true;
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 8000);
    return fetch('/api/admin/brain/health', {headers:H, cache:'no-store', signal:ctl.signal})
      .then(function (r) { if (!r.ok) throw new Error('health unavailable'); return r.json(); })
      .then(function (v) { monitorHealth = v; }, function () { monitorHealth = {available:false}; })
      .finally(function () { clearTimeout(timer); monitorBusy = false; if (tab === 'brain') render(); });
  }
  function monitorHealthHtml(snapshot, now) {
    var states = {healthy:'Работает', failure_confirmed:'Отказ подтверждён', degraded:'Часть проверок не прошла', incomplete:'Недостаточно проверок', unknown:'Нет свежих данных'};
    var names = {public_a:'Через Москву: загрузка A', public_b:'Через Москву: загрузка B', private_transfer:'Закрытый туннель: загрузка и отправка', peer_transfer:'Проверка с независимого узла', control_transfer:'Проверка с управляющего узла'};
    var rows = snapshot && snapshot.available && Array.isArray(snapshot.cycles) ? snapshot.cycles : [];
    if (!rows.length) return '<p class="dg-note">Нет свежих данных пяти проверок. Это не означает, что VPN-серверы недоступны.</p>';
    return rows.filter(function (c) { return c && typeof c === 'object'; }).slice(0,128).map(function (c) {
      var fresh = typeof c.at === 'number' && now >= c.at && now-c.at <= 60;
      var state = fresh && Object.prototype.hasOwnProperty.call(states,c.state) ? c.state : 'unknown';
      var checks = Array.isArray(c.checks) ? c.checks : [];
      return '<section class="monitor-card"><b>' + esc(c.server || 'Сервер не указан') + ' · ' + esc(c.protocol || 'Протокол не указан') + '</b><p>' + states[state] + '</p>' +
        (fresh ? '<small>Проверено ' + Math.floor(now-c.at) + ' с назад</small>' : '<small>Результат отсутствует или устарел</small>') +
        '<ul>' + Object.keys(names).map(function (id) {
          var r = checks.filter(function (x) { return x && x.id === id; });
          var st = fresh && r.length === 1 ? r[0].state : 'unknown';
          return '<li>' + names[id] + ': ' + (st === 'pass' ? 'успешно' : st === 'fail' ? 'ошибка' : 'нет данных') + '</li>';
        }).join('') + '</ul></section>';
    }).join('');
  }
  function monitorProtocolsHtml(v) {
    if (!v) return '<p class="dg-note">Статистика протоколов пока недоступна.</p>';
    var rows = Array.isArray(v.protocols) ? v.protocols : [];
    var h = '<p class="dg-note">Наблюдения за ' + esc(segH) + ' ч. Агрегаты по 10 минут, не уникальные попытки подключения. Повторные события возможны. Эти данные не доказывают блокировку провайдером.</p>';
    h += attemptLedgerHtml(v.attempts);
    if (!rows.length) return h + '<p class="dg-note">Наблюдений по протоколам нет.</p>';
    return h + '<div class="ax-list">' + rows.filter(function (r) { return r && typeof r === 'object'; }).slice(0,128).map(function (r) {
      return '<div class="monitor-card"><b>' + esc(pathName(r.path)) + '</b><small>Наблюдений: ' + esc(r.n == null ? '—' : r.n) +
        ' · уникальные устройства не определены · ' + (r.confident ? 'есть выборка' : 'недостаточно данных') + '</small></div>';
    }).join('') + '</div>';
  }
  function mozgView() {
    var labels = {servers:'Серверы', protocols:'Протоколы', switches:'История'};
    var h = sec('Аналитика и доступность') + '<p class="dg-note">Протокол выбирает пользователь. Здесь показаны наблюдения; эта панель не меняет подключения.</p>';
    h += '<div class="ax-tabs" role="tablist" aria-label="Аналитика">' + Object.keys(labels).map(function (k) {
      return '<button type="button" role="tab" aria-selected="' + (monitorTab === k) + '" data-monitor-tab="' + k + '" class="ax-tab' + (monitorTab === k ? ' is-on' : '') + '">' + labels[k] + '</button>';
    }).join('') + '</div>';
    if (monitorTab === 'servers') return h + monitorHealthHtml(monitorHealth,Date.now()/1000) + '<p class="dg-note">Новая схема пяти проверок пока не выполняет автоматическое переключение. Независимый резерв и автоматическое переключение ещё не подтверждены.</p>';
    if (monitorTab === 'protocols') return h + segBar() + monitorProtocolsHtml(data.v2);
    return h + '<p class="dg-note">Новый журнал переключений по пяти проверкам ещё не подключён. Ниже — исторические записи прежней системы, а не доказательство работы нового механизма.</p>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-monitor-tab]');
    if (!b || !sh || !sh.contains(b)) return;
    var next = b.getAttribute('data-monitor-tab');
    if (['servers','protocols','switches'].indexOf(next) < 0) return;
    monitorTab = next; render();
  });
  // Объявления: публикация только по явному подтверждению владельца.
  var annError = '', annBusy = false, annTitle = '', annBody = '', annKey = '', annPayload = '', annChannel = 'home';
  function annRequest(url, method, payload) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(url, { method: method || 'GET', headers: Object.assign({ 'Content-Type': 'application/json' }, H),
      body: payload ? JSON.stringify(payload) : undefined, cache: 'no-store', signal: ctl.signal })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) {
          var message = r.status === 422 ? 'Проверьте заголовок (до 100 символов) и текст (до 4000 символов).' :
            r.status === 401 || r.status === 403 || r.status === 404 ? 'Откройте админку заново: не удалось подтвердить доступ.' :
            r.status >= 500 ? 'Ошибка сервера. Текст сохранён в форме.' :
            typeof d.detail === 'string' ? d.detail : 'Не удалось выполнить запрос';
          throw new Error(message + ' (HTTP ' + r.status + ')');
        } return d;
      }); }).finally(function () { clearTimeout(t); });
  }
  var annLast = '';
  function annLoad() {
    annDraw();
    annRequest('/api/admin/announcement-delivery').then(function (d) {
      annLast = d.state === 'queued' ? 'В очереди Telegram · ' + d.title :
        d.state === 'done' ? d.title + ' · доставлено: ' + d.sent + ', ошибок: ' + d.failed + ', без подтверждения: ' + d.uncertain : '';
      var el = sh && sh.querySelector('#ann-last'); if (el) el.textContent = annLast;
    }).catch(function () {});
  }
  var annPhotos = [];
  async function compressAnnPhoto(file) {
    var url = URL.createObjectURL(file), img = new Image();
    try {
      await new Promise(function (ok, fail) { img.onload = ok; img.onerror = fail; img.src = url; });
      var canvas = document.createElement('canvas'), side = 1440;
      while (side >= 180) {
        var scale = Math.min(1, side / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        var blob = await new Promise(function (ok) { canvas.toBlob(ok, 'image/jpeg', 0.82); });
        if (blob && blob.size <= 240000) return {blob:blob, url:URL.createObjectURL(blob)};
        side = Math.floor(side * 0.75);
      }
      throw new Error('photo');
    } finally { URL.revokeObjectURL(url); }
  }
  function annView() {
    var disabled = annBusy ? ' disabled' : '';
    var options = {home:'На главной приложения',bot:'Рассылка в Telegram',both:'На главной и в Telegram'};
    return '<div id="ann-admin"><label>Где показать<select id="ann-channel" class="dlg-in"' + disabled + '>' +
      Object.keys(options).map(function (v) { return '<option value="' + v + '"' + (annChannel === v ? ' selected' : '') + '>' + options[v] + '</option>'; }).join('') +
      '</select></label><label>Заголовок<input id="ann-title" class="dlg-in" maxlength="100" value="' + esc(annTitle) + '"' + disabled + '></label>' +
      '<label>Текст<textarea id="ann-body" class="dlg-in dlg-ta" maxlength="4000" rows="5"' + disabled + '>' + esc(annBody) + '</textarea></label>' +
      '<label>Фотографии (' + annPhotos.length + '/10)<input type="file" class="dlg-in" id="ann-photos" accept="image/*" multiple' + disabled + '></label>' +
      '<div class="ann-thumbs">' + annPhotos.map(function (p,i) { return '<button type="button" data-ann="remove" data-index="' + i + '" aria-label="Удалить фото ' + (i+1) + '"' + disabled + '><img src="' + p.url + '" alt=""> ×</button>'; }).join('') + '</div>' +
      '<div class="dlg-b"><button type="button" class="dlg-no" data-ann="preview"' + disabled + '>Предпросмотр</button>' +
      '<button type="button" class="dlg-ok" data-ann="send"' + disabled + '>Отправить</button></div>' +
      (annError ? '<p role="status">' + esc(annError) + '</p>' : '') + '<small id="ann-last">' + esc(annLast) + '</small></div>';
  }
  function annDraw() { if (tab === 'ann' && sh) sh.querySelector('#adm-body').innerHTML = annView(); }
  function annSnapshot() {
    var title = sh.querySelector('#ann-title'), body = sh.querySelector('#ann-body');
    if (title) annTitle = title.value; if (body) annBody = body.value;
  }
  document.addEventListener('input', function (e) { if (tab === 'ann' && sh && sh.contains(e.target)) annSnapshot(); });
  document.addEventListener('change', async function (e) {
    if (tab !== 'ann' || !sh || !sh.contains(e.target) || annBusy) return;
    if (e.target.id === 'ann-channel') { annChannel = e.target.value; annError = ''; annDraw(); return; }
    if (e.target.id !== 'ann-photos') return;
    var files = Array.from(e.target.files), added = [];
    if (files.length + annPhotos.length > 10) { annError = 'Можно выбрать до 10 фотографий.'; annDraw(); return; }
    annBusy = true; annError = 'Сжимаем фотографии…'; annDraw();
    try {
      for (var file of files) added.push(await compressAnnPhoto(file));
      annPhotos = annPhotos.concat(added); annError = '';
    } catch (_) { added.forEach(function (p) { URL.revokeObjectURL(p.url); }); annError = 'Не удалось прочитать фото. Выберите JPEG или PNG.'; }
    finally { annBusy = false; annDraw(); }
  });
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-ann]');
    if (!b || !sh || !sh.contains(b) || tab !== 'ann' || annBusy) return;
    var action = b.getAttribute('data-ann'); annSnapshot();
    if (action === 'remove') { URL.revokeObjectURL(annPhotos.splice(Number(b.dataset.index),1)[0].url); annDraw(); return; }
    var preview = {title:annTitle || 'Заголовок',text:annBody || 'Текст объявления',photos:annPhotos.map(function(p){return p.url;}),left:true,announcement:true};
    if (action === 'preview') { window.insDialog(Object.assign(preview,{ok:'Закрыть',cancel:false})); return; }
    if (action !== 'send') return;
    if (!annTitle.trim() || !annBody.trim()) { annError = 'Заполните заголовок и текст.'; annDraw(); return; }
    var limit = annPhotos.length ? 1024 : 4096;
    if (annChannel !== 'home' && (annTitle.trim() + '\n\n' + annBody.trim()).length > limit) {
      annError = 'Для Telegram сократите заголовок и текст вместе до ' + limit + ' символов.'; annDraw(); return;
    }
    annBusy = true; annError = ''; annDraw();
    try {
      var confirm = {home:'Опубликовать на главной',bot:'Разослать в Telegram',both:'Опубликовать и разослать'};
      if (!await window.insDialog(Object.assign(preview,{ok:confirm[annChannel]}))) return;
      for (var photo of annPhotos) {
        if (photo.hash) continue;
        var response = await fetch('/api/admin/announcement-photo',{method:'POST',headers:H,body:photo.blob,signal:AbortSignal.timeout(30000)});
        if (!response.ok) throw new Error('Фото не загружено (HTTP ' + response.status + ')');
        photo.hash = (await response.json()).hash;
      }
      var hashes = annPhotos.map(function(p){return p.hash;});
      var payload = JSON.stringify([annTitle,annBody,annChannel,hashes]);
      if (!annKey || annPayload !== payload) {
        annKey = window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'ann_' + Date.now() + '_' + Math.random().toString(36).slice(2);
        annPayload = payload;
      }
      var d = await annRequest('/api/admin/announcements','POST',{title:annTitle,body:annBody,channel:annChannel,photos:hashes,audience:'all',client_key:annKey});
      await annRequest('/api/admin/announcements/' + encodeURIComponent(d.id) + '/publish','POST');
      annPhotos.forEach(function(p){URL.revokeObjectURL(p.url);}); annPhotos = [];
      annError = {home:'Опубликовано на главной',bot:'Рассылка в очереди Telegram',both:'Опубликовано на главной. Рассылка в очереди Telegram'}[annChannel];
      annTitle = ''; annBody = ''; annKey = ''; annPayload = '';
    } catch (error) { annError = 'Не удалось подтвердить отправку. Черновик сохранён в форме. ' + String(error.message || error); }
    finally { annBusy = false; annDraw(); }
  });

  function render() {
    if (!sh) return;
    sh.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-tab') === tab); });
    var el = sh.querySelector('#adm-body');
    if (tab === 'logs' && data) {
      if (!el.querySelector('.lr')) drawReview();
      else if (data.dailyReview && el.querySelector('[data-log-daily]') && el.querySelector('[data-log-daily]').__day !== data.dailyReview) {
        var daily = el.querySelector('[data-log-daily]');
        daily.__day = data.dailyReview; daily.innerHTML = logsView();
      }
      badges(); return;
    }
    if (tab === 'ann') { if (!el.querySelector('#ann-admin')) annDraw(); return; }
    if (!data) { el.innerHTML = '<div class="ax-skel"><i></i><i></i><i></i><i></i></div>'; return; }
    var h = '';
    if (tab === 'home') { if (!el.querySelector('#px-tiles')) { el.innerHTML = pulseSkeleton(); pulseUpdate(true); } else pulseUpdate(false); badges(); return; }
    if (tab === 'brain') {   // 01.10 16:38: всё, что ушло с главной - здесь, сверху
      h = mozgView();   // 01.10 22:30 MOZG 4.0: нейросеть, уровень, что понял, как помог, чему учится; прежнее - в логах MOZG
    }
    else if (tab === 'srv') {
      // 01.10 21:51 (владелец): «Пути», «DNS» и «Логи» - вкладками внутри «Серверов», с графиками
      h = srvSubTabs() + (SRV_SUB === 'paths' ? pathsView2(data.diag) : SRV_SUB === 'dns' ? dnsView2(data.dns) : srvView());
    }
    else if (tab === 'ads') h = adsView(data.ads, 'top');   // 01.10 03:23 (владелец): вместо «Подробно» - «Логи (N)», копирование и очистка
    else if (tab === 'cli') h = (traceUid ? traceView() : '') + usersView();
    else h = sigView();
    var card = sh.querySelector('.sheet-card'), stp = card ? card.scrollTop : 0;
    rngPatch(el, h);
    if (card && stp) card.scrollTop = stp;   // обновление раз в минуту не сбрасывает прокрутку

    btnNeurons();
    if (tab === 'sig') fbImgs();
    badges();
    if (animOn) countUp(el);
  }

  // ---------- 29.09: Обращения «Не работает?» + ответ человеку в бот (меню бота переехало в мини-апп) ----------
  // 01.10 21:41 (владелец): вместо «удалить» - «в архив»; в архиве 100 последних (старше - сервер убирает в корзину)
  var fbSummary = null, fb = null, fbErr = '', fbMode = 'new', fbArc = null, fbArcN = 0;
  function loadFbArc() {
    fetch('/api/admin/feedback?archived=1&limit=100', { headers: H, cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) { fbArc = d.items || []; fbArcN = d.archived_n || fbArc.length; if (tab === 'sig') render(); }, function () { fbArc = []; if (tab === 'sig') render(); });
  }
  function loadFb() {
    fetch('/api/admin/feedback?limit=40', { headers: H, cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) { fbSummary = d.support; fb = d.items || []; fbArcN = d.archived_n || 0; fbErr = ''; if (tab === 'sig' || tab === 'home' || tab === 'brain') render(); else badges(); })
      .catch(function () { fbErr = 'Не удалось загрузить обращения'; if (tab === 'sig') render(); });
  }
  function fbSites(a) {
    if (!a || !a.length) return '';
    return '<small class="fb-sites">' + a.map(function (x) { return esc(x[0]) + ' ' + (typeof x[1] === 'number' ? '<b class="ok">' + x[1] + ' мс</b>' : '<b class="bad">' + esc(x[1]) + '</b>'); }).join(' · ') + '</small>';
  }
  document.addEventListener('click', function (e) {
    var m = e.target.closest && e.target.closest('[data-fbmode]'); if (m && sh && sh.contains(m)) { fbMode = m.getAttribute('data-fbmode'); if (fbMode === 'arc') loadFbArc(); render(); return; }
    var b = e.target.closest && e.target.closest('[data-fbarc],[data-fbunarc]'); if (!b || !sh || !sh.contains(b)) return;
    var on = b.hasAttribute('data-fbarc'), id = b.getAttribute(on ? 'data-fbarc' : 'data-fbunarc'); b.disabled = true;
    var card = b.closest('.fb-card'); if (card) card.classList.add('is-gone');   // карточка сразу уезжает - без вопросов
    post('/api/admin/feedback/' + encodeURIComponent(id) + '/archive', { on: on })
      .then(function () {
        var it = (on ? fb : fbArc || []).filter(function (f) { return String(f.id) === String(id); })[0];
        if (on) { fb = (fb || []).filter(function (f) { return String(f.id) !== String(id); }); fbArcN++; if (fbArc && it) fbArc.unshift(it); }
        else { fbArc = (fbArc || []).filter(function (f) { return String(f.id) !== String(id); }); fbArcN = Math.max(0, fbArcN - 1); if (it) { fb = (fb || []).concat([it]).sort(function (x, y) { return y.id - x.id; }); } }
        setTimeout(function () { render(); badges(); }, 320);
      })
      .catch(function (x) { b.disabled = false; if (card) card.classList.remove('is-gone'); window.insAlert('Не получилось: ' + x); });
  });
  // скриншоты: адрес только с подписью админа - грузим через fetch и показываем как blob; нажатие - на весь экран
  var FBIMG = {};
  function fbImgs() {
    if (!sh) return;
    Array.prototype.forEach.call(sh.querySelectorAll('[data-fbimg]'), function (b) {
      var k = b.getAttribute('data-fbimg'), i = b.querySelector('i');
      var put = function (u) { if (i && !i.style.backgroundImage) { i.style.backgroundImage = 'url(' + u + ')'; b.classList.add('is-on'); } };
      if (FBIMG[k]) { if (typeof FBIMG[k] === 'string') put(FBIMG[k]); return; }
      FBIMG[k] = 1;
      var q = k.split('_');
      fetch('/api/admin/feedback/' + q[0] + '/img/' + q[1], { headers: H }).then(function (r) { if (!r.ok) throw r.status; return r.blob(); })
        .then(function (bl) { FBIMG[k] = URL.createObjectURL(bl); fbImgs(); }).catch(function () { FBIMG[k] = 0; b.classList.add('is-err'); });
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-fbimg]'); if (!b || !sh || !sh.contains(b)) return;
    var u = FBIMG[b.getAttribute('data-fbimg')]; if (typeof u !== 'string') return;
    var ov = document.createElement('div'); ov.className = 'fb-zoom'; ov.innerHTML = '<img src="' + u + '" alt="">';
    ov.onclick = function () { ov.classList.remove('is-on'); setTimeout(function () { ov.remove(); }, 250); };
    document.body.appendChild(ov); requestAnimationFrame(function () { ov.classList.add('is-on'); });
  });
  // «Копировать» - полный текст обращения с заданием для Codex (сервер: /api/admin/feedback/{id}/full)
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-fbcopy]'); if (!b || !sh || !sh.contains(b)) return;
    var id = b.getAttribute('data-fbcopy'), key = 'feedback:' + id, cached = readyReports[key];
    if (b.disabled) return;
    b.disabled = true;
    var report = cached ? Promise.resolve(cached) : fetchCopyReport('/api/admin/feedback/' + id + '/full').then(function (d) {
      readyReports[key] = d;
      setTimeout(function () { if (readyReports[key] === d) delete readyReports[key]; }, 60000);
      return d;
    });
    var copied = cached ? copyText(logForCodex(cached.text)) : copyLogsPromise(report.then(function (d) { return logForCodex(d.text); }));
    Promise.allSettled([report, copied]).then(function (results) {
      b.disabled = false;
      if (results[0].status === 'rejected') return admToast('Обращение не получено: ' + results[0].reason.message, true);
      if (results[1].status === 'rejected') return admToast('Не удалось скопировать обращение в буфер. Отчёт готов — разрешите доступ и нажмите ещё раз.', true);
      delete readyReports[key];
      showCopied(b);
      admToast('Обращение скопировано для Codex ✓');
    });
  });
  var CHW = { nocon: 'VPN не включается', nosites: 'VPN включён, интернета нет', slow: 'медленно / пропадает', onesite: 'приложение или сайт', other: 'другое' }, CHR = { mobile: '📶 мобильный', wifi: '🏠 Wi-Fi', both: '📶+🏠' };
  function fbProbe(p) {
    if (!p) return '';
    // 01.10 22:05 (владелец: «что значат точки?»): проверка с устройства в момент отправки - открылись ли NL-1, NL-2, Google, Яндекс
    var K = [['nl1', 'Сервер NL-1'], ['nl2', 'Сервер NL-2'], ['google', 'Google'], ['yandex', 'Яндекс']].filter(function (x) { return x[0] in p; });
    // 01.10 22:10 (владелец: «нужно?»): все открылись - точки ничего не говорят, не показываем; показываем, только если что-то не открылось
    if (!K.length || K.every(function (x) { return p[x[0]]; })) return '';
    var tip = 'Проверка с телефона в момент отправки:\n' + K.map(function (x) { return (p[x[0]] ? '✓ ' : '✗ ') + x[1] + (p[x[0]] ? ' открылся' : ' не открылся'); }).join('\n');
    return '<i class="fb-pr ax-hit" data-tip="' + esc(tip) + '">' + K.map(function (x) { return '<u class="' + (p[x[0]] ? 'is-ok' : 'is-bad') + '"></u>'; }).join('') + '</i>';
  }
  function fbView() {
    if (fbErr) return '<p>' + esc(fbErr) + '</p>';
    if (!fb) return '<p>Загрузка…</p>';
    var arc = fbMode === 'arc', list = arc ? fbArc : fb;
    var sw = '<div class="fb-mode"><button type="button" class="' + (arc ? '' : 'is-on') + '" data-fbmode="new">Новые <b>' + fb.length + '</b></button>' +
      '<button type="button" class="' + (arc ? 'is-on' : '') + '" data-fbmode="arc">Архив <b>' + fbArcN + '</b></button></div>';
    if (!arc && fbSummary && fbSummary.reports != null) {
      var m = fbSummary;
      sw += '<div class="fb-hyp"><span><b>За 30 мин · обращений ' + Number(m.reports) +
        '</b><small>Ждут решения ' + Number(m.pending) + ' · В очереди ' + Number(m.jobs) +
        '</small><small>DeepSeek · ' + (m.configured ? 'готово советов ' + Number(m.templates) + '/6' : 'ключ не настроен') +
        (m.owner ? '' : ' · Не задан получатель Telegram') + '</small></span></div>';
    }
    if (!list) return sw + '<div class="ax-skel"><i></i><i></i></div>';
    if (!list.length) return sw + '<div class="ax-empty">' + (arc ? 'В архиве пусто' : 'Новых обращений нет') + '</div>';
    return sw + list.map(function (f) {
      var rep = (f.replies || []).map(function (r) { return '<div class="fb-rep">↩︎ ' + when(r.ts) + ': ' + esc(r.text) + '</div>'; }).join('');
      // 01.10 01:18 (владелец): в карточке - только текст и скриншоты; технические данные спрятаны в «Копировать» (полный текст для Codex)
      var imgs = f.imgs || [];
      return '<div class="fb-card"><div class="fb-h"><b>№' + f.id + '</b><span>' + when(f.ts) + '</span>' +
        (f.uid > 0 ? '<a class="fb-who" data-goucard="' + f.uid + '" title="' + f.uid + '">' + (f.username ? '@' + esc(f.username) : esc(f.name || String(f.uid))) + '</a>' : '<span>без входа</span>') +
        '<span class="fb-hb">' + (f.uid > 0 ? '<button type="button" class="fb-sb' + (rep ? ' is-done' : '') + '" data-fb="' + f.id + '">' + (rep ? '✓ Ещё' : 'Ответить') + '</button>' : '') +
        '<button type="button" class="fb-sq fb-cp" data-fbcopy="' + f.id + '" aria-label="Копировать для Codex" title="Скопировать всё для Codex">' + CP_SVG + '</button>' +
        (arc ? '<button type="button" class="fb-sq fb-arc" data-fbunarc="' + f.id + '" aria-label="Вернуть" title="Вернуть из архива">↩</button>'
          : '<button type="button" class="fb-sq fb-arc" data-fbarc="' + f.id + '" aria-label="В архив" title="В архив"><svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="4.5" rx="1.2"/><path d="M5 9v9.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V9M10 13h4"/></svg></button>') + '</span></div>' +
        // 01.10 (сбор логов v2): вывод «Похоже: …» с уверенностью, чипы человека, проба точками (NL-1 · NL-2 · контроль)
        (f.triage ? '<div class="fb-hyp"><span>'+esc(f.triage)+'</span></div>' : '') +
        (f.review ? '<div class="fb-hyp is-hi"><span><b>Проверить версию ' + esc(f.version) +
          '</b><small>' + esc(f.review.cause) + ' · ' + Number(f.review.users) +
          ' чел. за 30 мин. Сверить с серверами до выпуска исправления.</small></span></div>' : '') +
        (f.hyp && f.hyp.text ? '<div class="fb-hyp' + (f.hyp.conf >= 0.7 ? ' is-hi' : f.hyp.conf >= 0.5 ? ' is-mid' : '') + '"><i></i><span><span><b>Похоже:</b> ' + esc(f.hyp.text) + ' <em>' + Math.round((f.hyp.conf || 0) * 100) + '%</em></span>' +
          (f.hyp.contradictions && f.hyp.contradictions.length ? '<small>но: ' + esc(f.hyp.contradictions[0]) + '</small>' : '') + '</span></div>' : '') +
        (f.chips && (f.chips.what || f.chips.where) ? '<div class="fb-chips">' + [CHW[f.chips.what], CHR[f.chips.where]].filter(Boolean).map(function (x) { return '<i>' + esc(x) + '</i>'; }).join('') + fbProbe(f.probe) + '</div>' : (f.probe ? '<div class="fb-chips">' + fbProbe(f.probe) + '</div>' : '')) +
        (f.text ? '<div class="fb-t">' + esc(f.text) + '</div>' : (imgs.length || f.chips && f.chips.what ? '' : '<div class="fb-t"><i>без текста</i></div>')) +
        (imgs.length ? '<div class="fb-imgs">' + imgs.map(function (k) { return '<button type="button" class="fb-img" data-fbimg="' + f.id + '_' + k + '"><i></i></button>'; }).join('') + '</div>' : '') +
        rep + '</div>';
    }).join('');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-fb]'); if (!b || !sh || !sh.contains(b)) return;
    var id = b.getAttribute('data-fb');
    window.insDialog({ title: 'ОТВЕТ НА №' + id, text: 'Человеку придёт сообщение в бот от «Поддержки INSELLERS VPN» с кнопкой открыть приложение.',
      input: { placeholder: 'Текст ответа', multiline: true }, ok: 'Отправить', cancel: 'Отмена' }).then(function (t) {
      if (!t || t === true || !String(t).trim()) return;
      b.disabled = true;
      post('/api/admin/feedback/' + id + '/reply', { text: String(t).trim() }).then(function () {
        if (window.insStatus) window.insStatus('ok', 'Ответ отправлен', 'Обращение №' + id); loadFb();
      }).catch(function (err) { b.disabled = false; window.insAlert('Не отправилось: ' + err); });
    });
  });

  // ---------- Логи (26.09): серверы + наши приложения, «Скопировать всё» и «Очистить» ----------
  function logIcon(l) { return l === 'error' ? '🔴' : l === 'warn' ? '🟠' : '🟢'; }
  function logsList() {
    if (data.logs) return data.logs.logs || [];
    return (data.events || []).map(function (e) { return { ts: e.ts, level: e.level, src: 'сервер', text: e.text }; });   // старый сервер
  }
  // 01.10 (владелец: «только ценное и критичное»): шум (медленная анимация, мигание check-host, удачные обходы, info) - вниз свёрнутым;
  // устройства владельца - отдельно (там в основном его тесты); счётчик на вкладке - только важное у людей за сутки
  var OWNER_UID = '210684619';
  function logNoise(e) { var t = (e.kind || '') + ' ' + (e.text || ''); return e.level === 'info' || !e.level || /perf\.slow|check-host|page_fallback_ok|\.ok\b/.test(t); }
  function logOwner(e) { return new RegExp('uid ' + OWNER_UID + '\\b').test(e.text || ''); }
  function logGroups() {
    var ls = logsList(), g = { people: [], own: [], noise: [] };
    ls.forEach(function (e) { (logNoise(e) ? g.noise : logOwner(e) ? g.own : g.people).push(e); });
    return g;
  }
  function logBadge() {
    var now = Math.floor(Date.now() / 1000), start = now - (now + 10800) % 86400;
    return logGroups().people.filter(function (event) { return event.ts >= start; }).length;
  }
  // 29.09 (владелец): сводка главных проблем + фильтры; понятные названия событий
  var logFilter = 'all';   // 01.10 (владелец): фильтры убраны - только «Скопировать всё» и «Очистить»
  var EVN = { 'vpn.error': 'Ошибка подключения', 'vpn.start_error': 'Не запустился VPN', 'vpn.connect_timeout': 'Долго подключается',
    'vpn.awg_fallback': 'AmneziaWG без трафика - переключили', 'vpn.manual_fallback': 'Ручной выбор не работал - переключили на авто',
    'vpn.tun_fallback': 'TUN без трафика - запасной режим', 'update.install_error': 'Не установилось обновление', 'update.error': 'Ошибка обновления',
    'js.reject': 'Сбой запроса в интерфейсе', 'js.error': 'Ошибка в интерфейсе', 'ads.fail': 'Реклама не показалась', 'perf.slow': 'Медленная анимация',
    'speed.error': 'Ошибка замера скорости' };
  function logsSummary() {
    var sm = (data.logs && data.logs.summary) || [];
    if (!sm.length) return '';
    return '<div class="dg-sec">ГЛАВНЫЕ ПРОБЛЕМЫ ПРИЛОЖЕНИЙ (7 ДНЕЙ, ПО ЧИСЛУ ЛЮДЕЙ)</div>' + sm.filter(function (x) {
      return !/^perf\./.test(x.ev); }).map(function (x) {
      return '<small class="lg-row">' + logIcon(x.level) + ' <b>' + esc(EVN[x.ev] || x.ev) + '</b>' + (x.msg ? ' - ' + esc(x.msg) : '') +
        '<br><span style="opacity:.75">' + x.count + ' раз · ' + x.users + ' чел. · ' + esc((x.platforms || []).join(', ')) +
        (x.versions && x.versions.length ? ' · версии ' + esc(x.versions.join(', ')) : '') + (x.isps && x.isps.length ? ' · ' + esc(x.isps.join(', ')) : '') +
        ' · последний ' + when(x.last) + '</span></small>'; }).join('');
  }
  function logPass(e) {
    if (logFilter === 'err') return e.level === 'error';
    if (logFilter === 'noperf') return !/^perf\./.test(e.kind || '') && !/perf\.slow/.test(e.text || '');
    return true;
  }
  function logRow(e) {
    var rep = e.count > 1 ? ' <b class="lg-n">×' + e.count + '</b> <span class="lg-f">с ' + when(e.first) + '</span>' : '';
    return '<small class="lg-row">' + logIcon(e.level) + ' ' + when(e.ts) + rep + ' · ' + esc(e.src || '') + ' - ' + esc(e.text) + '</small>';
  }
  // 01.10 02:14 (владелец): просто лента - всё подряд, новые сверху, без сводки за 7 дней и без разделов (копирует и шлёт Codex);
  // шум и свои устройства - бледнее, чтобы глазу было легче
  function logsWho() { return 'all'; }
  function dailyReviewView() {
    var envelope = data.dailyReview || {};
    var review = envelope.report;
    if (!review) return sec('Сводка за сутки', envelope.expected_day ? 'Отчёт ещё не поступил' : 'Загружаем отчёт…');
    var stale = review.day !== envelope.expected_day;
    var heading = sec('Сводка за сутки', review.day + ' · МСК' + (stale ? ' · последний доступный отчёт' : ''));
    var sources = review.sources.map(function (source) {
      return '<div class="lg-row">' + esc(source.name) + ' · ' + (source.records == null ? 'источник недоступен' : nn(source.records) + ' записей') +
        (source.users == null ? '' : ' · пользователей ' + nn(source.users)) + '</div>';
    }).join('');
    var tasks = review.tasks.map(function (task) {
      return '<div class="lg-row"><b>' + esc(task.source) + ' · сигналов ' + nn(task.errors) + '</b>' +
        (task.affected == null ? '' : ' · пользователей ' + nn(task.affected)) + '<br>' + esc(task.check) + '</div>';
    }).join('');
    return heading + '<button type="button" class="dg-h" data-copy-daily-review>Скопировать задание на разбор</button>' +
      '<details><summary>Записи по источникам</summary>' + sources + '</details>' +
      sec('Что проверить', 'По числу затронутых пользователей и сигналов') + (tasks || '<small class="dg-note">По доступным данным задач не сформировано.</small>');
  }
  document.addEventListener('click', function (e) {
    var button = e.target.closest && e.target.closest('[data-copy-daily-review]');
    if (!button || !sh || !sh.contains(button)) return;
    var review = data.dailyReview && data.dailyReview.report;
    if (!review) return;
    copyText('Разберите суточную диагностику INSELLERS VPN. Для каждой проблемы укажите наблюдение, затронутые клиенты, вероятную причину, проверку и условия приёмки исправления. Подготовьте задачи к согласованию.\n\n' + JSON.stringify(review, null, 2)).then(function () {
      admToast('Сводка скопирована');
    }, function () { admToast('Не удалось скопировать сводку', true); });
  });
  // Review data deliberately lives outside the persistent dashboard cache.
  var reviewState = { busy:false, result:null, error:'', controller:null, source:'', query:'' };
  function reviewLabels() {
    return {mz:'MOZG',srv:'Серверы',dns:'DNS',ad:'Реклама',app:'Система',vpn:'Подключения',fb:'Обращения',day:'Сводка'};
  }
  function reviewText(d) {
    var lines = d.parts.map(function (p) {
      return p.name + ' · ' + (p.missing ? 'нет данных' : p.count + (p.truncated ? ' · сокращено' : ''));
    });
    return logForCodex('Срез ' + day(d.ts) + ' ' + hm(d.ts) + '\n' + lines.join('\n') +
      '\nПоказатели по источникам\n' + JSON.stringify(d.facts) + '\n' + d.notes.join('\n') +
      (d.analysis ? '\nГипотеза DeepSeek\n' + d.analysis : ''));
  }
  function reviewView() {
    var r = reviewState, d = r.result, names = reviewLabels();
    var done = d && d.parts.filter(function (p) {return !p.missing;}).length;
    var status = r.busy ? 'Собираем журналы и проверяем события…' : d ?
      'Получено ' + done + ' из ' + d.parts.length + ' · ' + day(d.ts) + ' ' + hm(d.ts) : '8 источников · по запросу';
    var html = '<div class="lr"><section class="lr-panel"><small aria-live="polite">' + esc(status) + '</small><h3>Единый журнал</h3>' +
      '<button class="lr-run" type="button" data-review="run" '+(r.busy?'disabled aria-busy="true"':'')+'>' +
      (r.busy?'Анализируем…':d?'Обновить и разобрать':'Собрать и разобрать')+'</button>' +
      '<small>DeepSeek получает только числовые показатели, если подключён. Любое изменение требует вашего подтверждения.</small>' +
      (r.error ? '<p role="alert">'+esc(r.error)+'</p>' : '') + '</section>';
    if (d && !done) html += '<p role="alert">Ни один источник не ответил. Повторите сбор позже.</p>';
    if (done) {
      html += '<section class="lr-panel"><h3>Что обнаружено</h3>' +
        d.notes.map(function (line) { return '<p>'+esc(line)+'</p>'; }).join('') +
        (!d.notes.length ? '<p>По полученным показателям выводов пока нет.</p>' : '') +
        (d.analysis ? '<h4>Гипотеза DeepSeek</h4><p class="lr-answer">'+esc(d.analysis)+'</p>' :
          '<small>'+(d.mode==='no_key'?'Ключ DeepSeek не настроен.':'DeepSeek не ответил.')+' Показан локальный разбор.</small>') +
        '<button type="button" class="us-b" data-review="copy">Сводка для Codex</button><small>Копирует показатели и выводы без исходных строк.</small></section>';
      var active = (d.incidents || []).filter(function (x) { return x.status === 'active'; });
      if (active.length) html += sec('Инциденты', 'Перед запуском проверьте прогноз') + active.map(incCard).join('');
    }
    html += sec('Источники', 'Сегодня по Москве · подключения за 24 часа · до 40 открытых обращений') + '<div class="lr-grid">';
    Object.keys(names).forEach(function (k) {
      var p = d && d.parts.find(function (x) {return x.key === k;});
      var info = !p ? 'Ожидает сбора' : p.missing ? 'Нет данных' : k === 'day' ? 'Задач · '+p.count : String(p.count);
      html += '<button type="button" data-source-log="'+k+'" '+(!p||p.missing?'disabled':'')+' aria-pressed="'+(k===r.source)+'"><b>'+names[k]+'</b><small>'+esc(info)+'</small></button>';
    });
    html += '</div>';
    var part = d && d.parts.find(function (x) {return x.key===r.source;});
    if (part && !part.missing) {
      html += '<section class="lr-panel"><h3>'+esc(part.name)+'</h3><input type="search" data-log-query placeholder="Поиск по строкам" aria-label="Поиск по строкам" value="'+esc(r.query)+'"><pre data-log-lines></pre>' +
        (part.truncated?'<small>Показаны первые 100 000 символов.</small>':'')+'</section>';
    }
    return html + '<details class="lr-panel"><summary>Отдельные отчёты и очистка</summary><small>Отчёты могут содержать персональные данные. Перед отправкой проверьте содержимое.</small>' +
      (done ? '<button type="button" class="us-b" data-review="raw">Скопировать все полученные журналы</button>' : '') +
      srvLogsView()+logsRow('ad',data.adlog,'Реклама')+logsRow('mz',data.mzlog,'MOZG')+'</details><div data-log-daily>'+logsView()+'</div></div>';
  }
  function filterReview() {
    var el = sh.querySelector('[data-log-lines]'), r = reviewState;
    if (!el || !r.result) return;
    var part = r.result.parts.find(function (p) {return p.key===r.source;});
    if (!part || part.missing) return;
    var q = r.query.toLowerCase();
    el.textContent = part.text.split('\n').filter(function (l) {return !q || l.toLowerCase().includes(q);}).join('\n') || 'Нет строк';
  }
  function drawReview() {
    if (!sh || tab !== 'logs') return;
    sh.querySelector('#adm-body').innerHTML = reviewView();
    filterReview();
  }
  document.addEventListener('input',function (e) {
    if (sh && sh.contains(e.target) && e.target.matches('[data-log-query]')) {
      reviewState.query = e.target.value; filterReview();
    }
  });
  document.addEventListener('click',async function (e) {
    var b = e.target.closest && e.target.closest('[data-review],[data-source-log]');
    if (!b || !sh || !sh.contains(b)) return;
    var r = reviewState;
    if (b.dataset.sourceLog) {
      r.source = r.source === b.dataset.sourceLog ? '' : b.dataset.sourceLog;
      r.query = ''; drawReview(); return;
    }
    if (b.dataset.review === 'raw' && r.result) {
      var text = r.result.parts.map(function (p) {
        return '## '+p.name+(p.missing?' · нет данных':(p.truncated?' · сокращено':'')+'\n'+p.text);
      }).join('\n\n');
      copyText(text).then(function () { admToast('Журналы скопированы'); },function () { admToast('Нет доступа к буферу обмена'); });
      return;
    }
    if (b.dataset.review === 'copy') {
      if (r.result) copyText(reviewText(r.result)).then(function () { admToast('Сводка скопирована'); },function () { admToast('Нет доступа к буферу обмена'); });
      return;
    }
    if (r.busy) return;
    r.busy = true; r.error = ''; r.source = ''; r.query = ''; r.result = null;
    var ctl = r.controller = new AbortController(), timerId = setTimeout(function () { ctl.abort(); },35000);
    drawReview();
    try {
      var res = await fetch('/api/admin/logs/review',{method:'POST',headers:H,cache:'no-store',signal:ctl.signal});
      if (!res.ok) throw new Error(String(res.status));
      var result = await res.json();
      if (!Array.isArray(result.parts) || !Array.isArray(result.notes)) throw new Error('invalid');
      if (ctl === r.controller) r.result = result;
    } catch (err) {
      if (ctl === r.controller) r.error = err.message === '429' ? 'Подождите 20 секунд перед повтором.' : 'Сбор не завершился. Попробуйте ещё раз.';
    } finally {
      clearTimeout(timerId);
      if (ctl === r.controller) { r.busy=false; r.controller=null; drawReview(); }
    }
  });
  function logsView() {
    var now = Math.floor(Date.now() / 1000), start = now - (now + 10800) % 86400;
    var count = logsList().filter(function (event) { return event.ts >= start && !logNoise(event); }).length;
    return sec('Сегодня по Москве', 'Строк в ленте ошибок: ' + nn(count)) + dailyReviewView();
  }
  // 02.10 00:56: короткое уведомление по центру над панелью (своё - не зависит от остальных частей приложения)
  function admToast(t, bad) {
    var el = document.createElement('div'); el.className = 'adm-toast' + (bad ? ' is-bad' : ''); el.textContent = t; document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('is-on'); });
    try { var tw = window.Telegram && Telegram.WebApp && Telegram.WebApp.HapticFeedback; if (tw) tw.notificationOccurred(bad ? 'error' : 'success'); } catch (x) {}
    setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { el.remove(); }, 350); }, 1600);
  }
  function logForCodex(t) {
    t = String(t == null ? '' : t);
    var legacy = 'ЗАДАНИЕ ДЛЯ CLAUDE CODE:', current = 'ЗАДАНИЕ ДЛЯ CODEX:';
    if (t.indexOf(legacy) === 0) return current + t.slice(legacy.length);
    if (t.indexOf(current) === 0) return t;
    return current + ' изучи логи INSELLERS VPN, отдели подтверждённые ошибки от гипотез, укажи недостающие данные и минимальные исправления. ' +
      'Не выкатывай изменения и не пиши пользователям без разрешения владельца.\n\n' + t;
  }
  function copyText(t) {
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
      var ok = false; try { ok = document.execCommand('copy'); } catch (x) {}
      document.body.removeChild(ta); return ok ? Promise.resolve() : Promise.reject();
    }
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(fallback); } catch (x) {}
    return fallback();
  }
  function copyLogsPromise(text) {
    // WebKit: запросить запись в момент нажатия; текст отчёта может прийти позже.
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write)
        return navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then(function (t) { return new Blob([t], { type: 'text/plain' }); }) })])
          .catch(function () { return text.then(copyText); });
    } catch (x) {}
    return text.then(copyText);
  }
  // 30.09 16:40 (владелец: «панель владельца очень долго загружается»): раньше панель ждала ВСЕ 9 запросов (самый медленный -
  // диагностика/машина - держал весь экран «Загрузка…»). Теперь: прошлые данные показываются сразу, серверы+состояние - первыми,
  // остальные разделы дорисовываются по мере прихода (перерисовка не чаще раза за кадр)
  var rq = 0;
  function soon() { if (rq) return; rq = requestAnimationFrame(function () { rq = 0; render(); }); }
  // 01.10 (владелец: «чтобы всё грузилось быстрее»): 1) сначала то, что нужно открытой вкладке, остальное - следом;
  // 2) каждый ответ рисуется сразу, без ожидания серверов; 3) последний снимок данных хранится на устройстве владельца
  // и показывается мгновенно при открытии панели, пока идёт свежая загрузка.
  var ALL_EP = [['diag', '/api/admin/diag?hours=' + diagHours], ['ads', '/api/admin/ads?days=' + adsDays], ['logs', '/api/admin/logs?limit=300&who=' + logsWho()],
     ['dailyReview', '/api/admin/report/daily-review'],
     ['mzlog', '/api/admin/brain/report?count_only=1'], ['summary', '/api/admin/summary'], ['machine', '/api/admin/machine'], ['dns', '/api/admin/dns'], ['hello', '/api/admin/hello?hours=24'], ['brain', '/api/admin/brain?hours=24'], ['bmap', '/api/admin/brain/map?hours=24'], ['live', '/api/get/live'], ['pulse', '/api/admin/pulse'], ['adlog', '/api/admin/ads/report?count_only=1'], ['shist', '/api/admin/servers/history?hours=24'], ['srvlog', '/api/admin/servers/report?count_only=1'], ['dnslog', '/api/admin/dns/report?count_only=1']];
  var TAB_EP = { home: ['summary', 'live', 'pulse'], srv: ['shist', 'srvlog', 'dnslog', 'machine', 'dns', 'hello', 'live', 'diag'], ads: ['ads', 'adlog'], brain: ['pulse', 'mzlog', 'brain', 'diag'], logs: ['logs','dailyReview','mzlog','srvlog','dnslog','adlog','pulse'], sig: [], cli: ['summary'] };
  var CK = 'ins_adm_cache_v1', ckT = 0;
  function saveCache() {
    clearTimeout(ckT);
    ckT = setTimeout(function () {
      try { var s = JSON.stringify({ ts: Date.now(), d: Object.assign({}, data, {logs: undefined}) }); if (s.length < 3500000) localStorage.setItem(CK, s); else localStorage.removeItem(CK); } catch (e) {}
    }, 1500);
  }
  function readCache() { try { var c = JSON.parse(localStorage.getItem(CK) || 'null'); return c && c.d && Date.now() - c.ts < 7 * 86400000 ? c.d : null; } catch (e) { return null; } }
  if (RNG_LIVE.px) RNG_LIVE.px.now = true; if (RNG_LIVE.uconn) RNG_LIVE.uconn.now = true; if (RNG_LIVE.srv) RNG_LIVE.srv.now = true;   // своё, без загрузки - сразу
  function load() {
    var j = function (u) { return fetch(u, { headers: H, cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    var ep = ALL_EP.map(function (x) { return x[0] === 'diag' ? ['diag', '/api/admin/diag?hours=' + diagHours] : x[0] === 'ads' ? ['ads', adsUrl()] : x[0] === 'shist' ? ['shist', srvHistUrl()] : x; });
    var put = function (k, v) { data = data || {}; data[k] = v; soon(); saveCache(); };
    var base = Promise.all([j('/api/admin/servers'), j('/api/admin/state')]).then(function (a) {
      data = Object.assign(data || {}, a[1], { servers: a[0].servers }); soon(); saveCache();
    }).catch(function () {});
    var need = TAB_EP[tab] || [], first = [], rest = [];
    ep.forEach(function (x) { (need.indexOf(x[0]) >= 0 ? first : rest).push(x); });
    var fire = function (x) { return j(x[1]).then(function (v) { put(x[0], v); }, function () { if (!data || !(x[0] in data)) put(x[0], null); }); };
    var p1 = Promise.all(first.map(fire));
    var late = function () { rest.forEach(fire); };
    p1.then(late, late);
    loadV2();
    if (tab === 'brain') loadMonitorHealth();
    return Promise.all([base, p1]);
  }
  // 30.09 21:00 (панель 3.0): лёгкое обновление первого экрана - только то, что меняется (серверы, состояние, сводка, Мозг, v2, пульс)
  function loadLight() {
    var j = function (u) {
      var ctl = new AbortController(), timeout = setTimeout(function () { ctl.abort(); }, 10000);
      return fetch(u, { headers: H, cache: 'no-store', signal: ctl.signal }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).finally(function () { clearTimeout(timeout); });
    };
    var ps = [Promise.all([j('/api/admin/servers'), j('/api/admin/state')]).then(function (a) { data = Object.assign(data || {}, a[1], { servers: a[0].servers }); soon(); saveCache(); }, function () {})];
    // 01.10 16:38: главная раз в 10 с - только серверы, состояние, сводка, живой снимок и пульс (Мозг подробно - во вкладке MOZG)
    [['summary', '/api/admin/summary'], ['live', '/api/get/live'], ['pulse', '/api/admin/pulse']].forEach(function (x) {
      ps.push(j(x[1]).then(function (v) { data = data || {}; data[x[0]] = v; soon(); saveCache(); }, function () {}));
    });
    return Promise.all(ps).then(function () { soon(); });
  }
  // расписание обновлений: первый экран - каждые 20 с, серверы и сигналы - 30 с, остальное - 60 с; в фоне (окно скрыто) - не обновляем
  var REFRESH = { home: 10000, srv: 30000, sig: 30000, brain: 60000, cli: 60000, ads: 60000 }, lastLoad = 0, loading = false;
  function tickLoop() {
    if (!sh || !sh.classList.contains('is-open') || document.hidden || loading) return;
    if (Date.now() - lastLoad < (REFRESH[tab] || 60000)) return;
    lastLoad = Date.now(); loading = true;
    if (tab === 'cli' && uCard) udnLoad(uCard);
    var pr = tab === 'home' ? loadLight() : load();
    Promise.resolve(pr).then(function () { loading = false; }, function () { loading = false; });
  }
  document.addEventListener('ins:adm-refresh', function () { lastLoad = 0; tickLoop(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-restore]'); if (!b || !sh || !sh.contains(b)) return;
    b.disabled = true;
    fetch('/api/admin/servers/' + b.getAttribute('data-restore') + '/restore', { method: 'POST', headers: H })
      .then(function () { load(); }).catch(function () { b.disabled = false; });
  });

  // 26.09: пирамида открывает окно «Кто на связи» (live.js), панель владельца - по кнопке «Админ-панель» внизу этого окна
  window.INS_openAdmin = function () {
    var go = function () {
      if (!sh) build();
      if (sh.classList.contains('is-open')) return;
      sh.classList.add('is-open'); animNext(); render(); load(); loadVersion(); loadFb(); uAllT = 0; loadAllUsers(); lastLoad = Date.now();
      if (!timer) timer = setInterval(tickLoop, 5000);   // 30.09 21:00: своё расписание на вкладку (первый экран - 20 с), пока открыто
    };
    // 01.10: снимок есть (значит, это устройство владельца) - открываем сразу с ним, проверка прав идёт параллельно
    var c = data || readCache(); if (c) { data = c; go(); }
    // 01.10 19:36 (владелец: «снова не открывается админка»): сервер перезапускается после выкладки (502/503) или связь
    // моргнула - это НЕ «не админ»: пробуем ещё раз каждые 1,5 с (до 20 с), а не молча ничего не делаем. «Не админ» - только 401/403/404.
    (function tryMe(n) {
      fetch('/api/admin/me', { headers: H, cache: 'no-store' }).then(function (r) {
        if (r.ok) { go(); return; }
        if (r.status === 401 || r.status === 403 || r.status === 404) { try { localStorage.removeItem(CK); } catch (e) {} if (c) { data = null; close(); } return; }
        throw r.status;
      }).catch(function () { if (n < 13) setTimeout(function () { tryMe(n + 1); }, 1500); });
    })(0);
  };

  // 01.10 16:20 (владелец: «работаю с админкой - чтобы всё обновлялось максимально быстро»): при новой версии страницы
  // webupdate.js перезагружает её даже с открытой панелью, а панель открывается снова на той же вкладке, с теми же
  // раскрытыми строками и прокруткой. Состояние живёт в sessionStorage 60 с.
  var RK = 'ins_adm_reopen';
  window.__INS_ADM_OPEN = function () { return !!(sh && sh.classList.contains('is-open')); };
  window.__INS_ADM_SAVE = function () {
    if (!window.__INS_ADM_OPEN()) return;
    var card = sh.querySelector('.sheet-card');
    try { sessionStorage.setItem(RK, JSON.stringify({ at: Date.now(), tab: tab, y: card ? card.scrollTop : 0, px: PX_OPEN, pd: PX_D, ad: AD_OPEN, sv: SRV_OPEN, sh: srvH, uc: uCard, ut: uCT, us: uSeg, uq: uq })); } catch (e) {}
  };
  (function () {
    var st = null; try { st = JSON.parse(sessionStorage.getItem(RK) || 'null'); sessionStorage.removeItem(RK); } catch (e) {}
    if (!st || Date.now() - st.at > 60000) return;
    tab = st.tab || 'home'; PX_OPEN = st.px || {}; PX_D = st.pd || 7; AD_OPEN = st.ad || {}; SRV_OPEN = st.sv || {}; srvH = st.sh || 24; uCard = st.uc || ''; uCT = st.ut || 'over'; uSeg = st.us || 'all'; uq = st.uq || ''; if (tab === 'cli') setTimeout(searchUsers, 200);
    if (PX_OPEN && Object.keys(PX_OPEN).some(function (k) { return PX_OPEN[k]; })) setTimeout(loadPhist, 400);
    setTimeout(function () {
      window.INS_openAdmin();
      var tries = 0;
      (function scroll() {   // ждём, пока содержимое отрисуется, и возвращаем прокрутку
        var card = sh && sh.querySelector('.sheet-card'); if (!card) return;
        if (card.scrollHeight > st.y + 100 || ++tries > 20) { card.scrollTop = st.y || 0; var v = sh.querySelector('.adm-upd'); if (!v) { v = document.createElement('div'); v.className = 'adm-upd'; v.textContent = '✓ Обновлено'; card.appendChild(v); setTimeout(function () { v.classList.add('is-out'); }, 1400); setTimeout(function () { v.remove(); }, 1900); } return; }
        setTimeout(scroll, 100);
      })();
    }, 150);
  })();
})();
