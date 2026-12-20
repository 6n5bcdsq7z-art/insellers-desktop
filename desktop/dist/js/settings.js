(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  function haptic(k) { try { if (!tg || !tg.HapticFeedback) return; k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }

  // Ссылка на своё приложение для Android. Пока пусто - показываем «скоро».
  var APP_APK_URL = '';
  var NATIVE = window.InsellersNative || null;
  fetch('/app/version.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (v) { if (v && v.public && v.url) APP_APK_URL = v.url; }).catch(function () {});

  var p = (tg && tg.platform) || '';
  var PLAT = (p === 'ios' || /iPhone|iPad|iPod/i.test(navigator.userAgent)) ? 'ios'
    : (p === 'android' || /Android/i.test(navigator.userAgent)) ? 'android' : 'other';

  var FEAT = {
    'st-auto': ['Открытие приложения', 'VPN включается только по вашему нажатию.'],
    'st-reconnect': ['Переподключение при обрыве', 'Пропала связь в метро или телефон переключился с Wi‑Fi на мобильный - VPN сам восстановит соединение за секунды.'],
    'st-kill': ['Kill Switch', 'Если VPN внезапно отключится, интернет встанет на паузу, пока защита не вернётся. Ни один запрос не уйдёт мимо VPN.'],
    'st-ru': ['Российские сервисы напрямую', 'Банки, Госуслуги, маркетплейсы и другие российские сервисы идут мимо VPN - они работают, даже когда VPN включён.'],
    'st-phish': ['Защита от мошеннических сайтов', 'Поддельные страницы банков, фишинговые ссылки и сайты с вирусами блокируются ещё до открытия.'],
    'st-ads': ['Блокировка рекламы', 'Реклама и трекеры режутся на уровне VPN - во всех приложениях и браузерах сразу. Уровень выбираете сами.'],
    'st-traffic': ['Статистика трафика', 'Сколько данных прошло через VPN за день, неделю и месяц.'],
    'st-report': ['Отчёт о связи', 'Если что-то работает не так, одно нажатие - и приложение отправит нам диагностику соединения. Мы разберёмся и поможем.']
  };

  var ADS = [
    'Реклама не блокируется.',
    'Реклама на сайтах и в приложениях. Сайты работают как обычно.',
    'Плюс трекеры, аналитика и всплывающие окна. Страницы грузятся быстрее, расходуется меньше трафика.',
    'Всё, что можно заблокировать: реклама, трекеры, виджеты соцсетей, счётчики. Отдельные сайты могут отображаться не полностью.'
  ];

  /* --- панель «доступно в приложении» --- */
  var sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span>' +
    '<div class="st-badge"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/></svg>ДОСТУПНО В ПРИЛОЖЕНИИ</div>' +
    '<div class="sheet-title" id="st-sh-title"></div><p class="sheet-text" id="st-sh-text"></p>' +
    '<p class="st-sh-note" id="st-sh-note"></p>' +
    '<button class="gold-btn st-sh-dl" id="st-sh-dl" type="button"><span>СКАЧАТЬ ДЛЯ ANDROID</span></button>' +
    '<button class="sheet-close" type="button">ПОНЯТНО</button></div>';
  document.body.appendChild(sheet);
  function close() { sheet.classList.remove('is-open'); }
  sheet.querySelector('.sheet-bg').addEventListener('click', close);
  sheet.querySelector('.sheet-close').addEventListener('click', close);
  $('st-sh-dl').addEventListener('click', function () {
    if (window.INS_openDownload) { close(); window.INS_openDownload(); return; }
    if (APP_APK_URL) { if (tg && tg.openLink) tg.openLink(APP_APK_URL); else window.open(APP_APK_URL, '_blank'); }
  });

  // в наших приложениях не пишем «работает в приложении» — мы уже в нём; ещё не готовое помечаем «скоро»
  if (NATIVE) {
    var hint = $('st-hint'); if (hint) hint.style.display = 'none';
    setTimeout(function () {
      Array.prototype.forEach.call(document.querySelectorAll('.st-app'), function (el) { el.innerHTML = '<span>скоро</span>'; el.classList.add('is-soon'); });
    }, 0);
  }

  // «Обход белых списков» — в разработке
  var wl = $('wl-card');
  if (wl) wl.addEventListener('click', function () {
    haptic('light');
    $('st-sh-title').textContent = 'ОБХОД БЕЛЫХ СПИСКОВ';
    $('st-sh-text').textContent = 'Иногда операторы включают на мобильном интернете режим «белых списков»: открываются только Госуслуги, Яндекс, VK, банки и ещё около тысячи сайтов, а Telegram, YouTube, Instagram, WhatsApp и зарубежные сервисы перестают работать - вместе с обычными VPN. Мы готовим подключение через российский сервер: INSELLERS VPN будет работать даже в этом режиме и вернёт Вам весь интернет.';
    $('st-sh-note').textContent = 'Функция в разработке. Когда она будет готова, приложение включит её само - ничего настраивать не придётся.';
    $('st-sh-dl').style.display = 'none';
    var badge = sheet.querySelector('.st-badge'); if (badge) badge.innerHTML = 'СКОРО';
    sheet.classList.add('is-open');
    if (window.INS_LOG) window.INS_LOG('wl.open');
  });

  function openLocked(id) {
    var badge0 = sheet.querySelector('.st-badge'); if (badge0) badge0.innerHTML = '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/></svg>ДОСТУПНО В ПРИЛОЖЕНИИ';
    var f = FEAT[id]; if (!f) return;
    haptic('light');
    $('st-sh-title').textContent = f[0].toUpperCase();
    $('st-sh-text').textContent = f[1];
    var note = $('st-sh-note'), dl = $('st-sh-dl');
    if (NATIVE) {
      note.textContent = 'Функция появится в одном из ближайших обновлений приложения - оно придёт автоматически.';
      dl.style.display = 'none';
    } else if (PLAT === 'ios') {
      note.textContent = 'Приложение INSELLERS VPN выходит для Android. На iPhone VPN работает через Karing.';
      dl.style.display = 'none';
    } else if (APP_APK_URL) {
      note.textContent = 'Установите приложение INSELLERS VPN - функция включится одной кнопкой.';
      dl.style.display = '';
    } else {
      note.textContent = 'Приложение INSELLERS VPN для Android готовится к выходу. Сообщим в боте, как только оно появится.';
      dl.style.display = 'none';
    }
    sheet.classList.add('is-open');
  }

  // ---- функции, которые уже работают в наших приложениях: живые тумблеры ----
  var LIVE = {};
  if (NATIVE && NATIVE.getPref && NATIVE.setPref) {
    var supportsOpen = false;
    try {
      supportsOpen = !!(NATIVE.supportsAutoOpen && NATIVE.supportsAutoOpen());
      if (!supportsOpen && NATIVE.getPref('autoconnect')) NATIVE.setPref('autoconnect', false);
    } catch (e) {}
    [['st-auto', 'autoopen'], ['st-reconnect', 'reconnect'], ['st-kill', 'killswitch']].forEach(function (x) {
      var row = $(x[0]); if (!row) return;
      LIVE[x[0]] = 1;
      if (x[1] === 'autoopen') {
        if (!supportsOpen) { row.style.display = 'none'; return; }
        row.querySelector('small').textContent = NATIVE.getPlatform() === 'android'
          ? 'После перезагрузки — уведомление. VPN включаете вы'
          : 'При входе в систему. VPN включаете вы';
      }
      var on = false; try { on = !!NATIVE.getPref(x[1]); } catch (e) {}
      var pill = row.querySelector('.st-app'); if (pill) pill.remove();
      var tog = row.querySelector('.st-tog');
      if (!tog) { tog = document.createElement('span'); tog.className = 'st-tog'; tog.innerHTML = '<i></i>'; row.appendChild(tog); }
      tog.classList.add('live'); tog.classList.toggle('is-on', on);
      row.addEventListener('click', function () {
        on = !on; tog.classList.toggle('is-on', on); haptic('light');
        var okp = true; try { NATIVE.setPref(x[1], on); } catch (e) { okp = false; }
        if (okp) insStatus('ok', rowName(x[0]) + ': ' + (on ? 'включено' : 'выключено'), 'Сохранено на этом устройстве');
        else { on = !on; tog.classList.toggle('is-on', on); insStatus('err', 'Не сохранилось', 'Попробуйте ещё раз'); }
        if (window.INS_LOG) window.INS_LOG('pref.set', { k: x[1], v: on });
        // на Android полную защиту даёт системная «Постоянная VPN» + «Блокировать без VPN»
        if (x[1] === 'killswitch' && on && NATIVE.openVpnSettings) {
          var msg = 'Kill Switch включён. Для максимальной защиты включите в настройках Android для INSELLERS VPN «Постоянная VPN» и «Блокировать соединения без VPN».';
          insConfirm(msg, 'Открыть', 'Позже').then(function (ok) { if (ok) NATIVE.openVpnSettings(); });
        }
      });
    });
  }

  // ---- этап 2: фильтры на сервере — работают у всех (и в Telegram, и в приложениях, и в Happ) ----
  var FH = {}; if (tg && tg.initData) FH['X-Telegram-Init-Data'] = tg.initData;
  else if (NATIVE && NATIVE.getToken) { try { var tk = NATIVE.getToken(); if (tk) FH['X-App-Token'] = tk; } catch (e) {} }
  var filters = { ru_direct: true, antiphish: true, ads: 1, notify_remind: true, notify_news: true, remind_days: 3 };
  // 29.09 (владелец): при любой смене настройки - карточка по центру экрана, которая меняется по ходу:
  // «Сохраняем…» (крутится) → «Принято» (галочка) или «Не сохранилось» (крестик, переключатель возвращается назад).
  var ssEl = null, ssTimer = 0;
  function insStatus(kind, title, sub) {
    if (!ssEl) {
      ssEl = document.createElement('div'); ssEl.className = 'st-status'; ssEl.setAttribute('role', 'status'); ssEl.setAttribute('aria-live', 'polite');
      ssEl.innerHTML = '<span class="ss-ic"><svg class="ss-ok" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' +
        '<svg class="ss-err" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></span><b class="ss-t"></b><small class="ss-s"></small>';
      document.body.appendChild(ssEl);
    }
    clearTimeout(ssTimer);
    ssEl.className = 'st-status is-' + kind;
    ssEl.querySelector('.ss-t').textContent = title || '';
    ssEl.querySelector('.ss-s').textContent = sub || '';
    ssEl.querySelector('.ss-s').hidden = !sub;
    // 02.10 04:03 (владелец): небольшая пауза после нажатия, плавное появление и исчезание, держится дольше
    var el = ssEl, show = function () { void el.offsetWidth; el.classList.add('is-on'); };
    if (el.classList.contains('was-on')) show(); else { clearTimeout(el.__d); el.__d = setTimeout(show, 280); }
    el.classList.add('was-on');
    if (kind === 'ok') haptic('ok');
    if (kind !== 'wait') ssTimer = setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { if (!el.classList.contains('is-on')) el.classList.remove('was-on'); }, 500); }, kind === 'err' ? 3600 : 2900);
  }
  window.insStatus = insStatus;
  function rowName(id) { var b = $(id) && $(id).querySelector('.st-txt b'); return b ? b.textContent : 'Настройка'; }
  var saveSeq = 0;
  // title - что меняем («Блокировка рекламы: Базовый»); undo - вернуть переключатель, если не сохранилось
  function saveFilters(patch, title, undo) {
    var my = ++saveSeq, instant = Object.keys(patch).every(function (k) { return k.indexOf('notify_') === 0; });
    title = title || 'Настройка';
    insStatus('wait', title, 'Сохраняем…');
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 12000);
    fetch('/api/filters', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, FH), body: JSON.stringify(patch), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(to); if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) {
        filters = d; if (my !== saveSeq) return;
        insStatus('ok', title, instant ? 'Сохранено' : 'Принято - заработает в течение минуты');
      })
      .catch(function (code) {
        if (undo) undo();
        if (my !== saveSeq) return;
        insStatus('err', 'Не сохранилось', code === 429 ? 'Слишком часто - подождите пару секунд' : 'Проверьте связь и попробуйте ещё раз');
      });
    if (window.INS_LOG) window.INS_LOG('filters.set', patch);
  }
  // сообщения из блока «Сайты и реклама» (DNS) - тоже по центру
  function stToast(t) {
    var bad = /^Не /.test(t);
    insStatus(bad ? 'err' : 'ok', bad ? 'Не получилось' : 'Готово', t.replace(/^Готово:\s*/, ''));
  }
  var FTOG = {};
  [['st-phish', 'antiphish']].forEach(function (x) {
    var row = $(x[0]); if (!row) return;
    LIVE[x[0]] = 1; row.classList.remove('is-app');
    var pill = row.querySelector('.st-app'); if (pill) pill.remove();
    var tog = row.querySelector('.st-tog');
    if (!tog) { tog = document.createElement('span'); tog.className = 'st-tog'; tog.innerHTML = '<i></i>'; row.appendChild(tog); }
    tog.classList.add('live'); FTOG[x[1]] = tog;
    row.addEventListener('click', function () {
      var v = !filters[x[1]]; filters[x[1]] = v; tog.classList.toggle('is-on', v); haptic('light');
      var patch = {}; patch[x[1]] = v;
      saveFilters(patch, rowName(x[0]) + ': ' + (v ? 'включено' : 'выключено'), function () { filters[x[1]] = !v; tog.classList.toggle('is-on', !v); });
    });
  });
  var adsRow = $('st-ads');
  if (adsRow) { LIVE['st-ads'] = 1; adsRow.classList.remove('is-app'); var ap = adsRow.querySelector('.st-app'); if (ap) ap.remove(); }
  fetch('/api/filters', { headers: FH, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d) return; filters = d;
      Object.keys(FTOG).forEach(function (k) { FTOG[k].classList.toggle('is-on', !!d[k]); });
      if (window.__insShowLevel) window.__insShowLevel(d.ads);
      if (window.__insShowRemind) window.__insShowRemind();
    }).catch(function () {});

  // ---- 02.10 03:14 (владелец): тема - тёмная / светлая; 03:39 - у светлой три палитры; 03:43 - у тёмной Классика + три ночные
  // (Полночь / Изумруд / Бордо). Хранится на устройстве; ставится до отрисовки (index.html <head>); грузится только файл выбранной ----
  (function () {
    var seg = $('st-theme-seg'), pals = $('st-lpal'), dpals = $('st-dpal'); if (!seg) return;
    var D = document.documentElement;
    var BG = { light: { champagne: '#f4ecdd', white: '#f7f6f3', graphite: '#e9e7e2' }, dark: { classic: '#000000', midnight: '#060a14', emerald: '#06140f', bordeaux: '#130609' } };
    function cur() { return D.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
    function lp() { return D.getAttribute('data-lpal') || 'champagne'; }
    function dp() { return D.getAttribute('data-dpal') || 'classic'; }
    function mark(box, attr, val) { if (box) Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.classList.toggle('is-on', b.getAttribute(attr) === val); }); }
    function show() {
      mark(seg, 'data-t', cur());
      if (pals) pals.hidden = cur() !== 'light'; if (dpals) dpals.hidden = cur() !== 'dark';
      mark(pals, 'data-p', lp()); mark(dpals, 'data-q', dp());
    }
    function loadCss(id, href, done) {   // подменяем файл палитры и ждём загрузки - без вспышки «наполовину перекрашенной» страницы
      var old = document.getElementById(id);
      if (!href) { if (old) old.remove(); done(); return; }
      if (old && old.getAttribute('href') === href) { done(); return; }
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href;
      var fin = function () { if (l.__d) return; l.__d = 1; if (old) old.remove(); l.id = id; done(); };
      l.onload = fin; l.onerror = fin; setTimeout(fin, 2500);
      document.head.appendChild(l);
    }
    function apply(t, p, q) {
      D.classList.add('theme-anim');
      D.setAttribute('data-lpal', p); D.setAttribute('data-dpal', q);
      if (t === 'light') D.setAttribute('data-theme', 'light'); else D.removeAttribute('data-theme');
      try { localStorage.setItem('ins_theme', t); localStorage.setItem('ins_light_pal', p); localStorage.setItem('ins_dark_pal', q); } catch (x) {}
      var bg = t === 'light' ? BG.light[p] : BG.dark[q];
      var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', bg);
      if (window.__insTgColors) window.__insTgColors(bg);
      try { if (window.InsellersNative && window.InsellersNative.setTheme) window.InsellersNative.setTheme(t); } catch (x) {}
      setTimeout(function () { D.classList.remove('theme-anim'); }, 600);
      show();
      document.dispatchEvent(new CustomEvent('ins:theme', { detail: t }));
      if (window.INS_LOG) window.INS_LOG('settings.theme', t === 'light' ? 'light:' + p : 'dark:' + q);
    }
    var V = function () { return '?v=' + (window.LIGHTV || '0'); };
    function go(t, p, q) {
      // нужный файл грузим заранее, ненужный - убираем после переключения
      if (t === 'light') loadCss('light-css', '/css/light-' + p + '.css' + V(), function () { apply(t, p, q); loadCss('dark-css', '', function () {}); });
      else loadCss('dark-css', q === 'classic' ? '' : '/css/dark-' + q + '.css' + V(), function () { apply(t, p, q); loadCss('light-css', '', function () {}); });
    }
    seg.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-t]'); if (!b) return;
      var t = b.getAttribute('data-t'); if (t === cur()) return;
      haptic('light'); go(t, lp(), dp());
    });
    if (pals) pals.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-p]'); if (!b || b.getAttribute('data-p') === lp()) return;
      haptic('light'); go('light', b.getAttribute('data-p'), dp());
    });
    if (dpals) dpals.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-q]'); if (!b || b.getAttribute('data-q') === dp()) return;
      haptic('light'); go('dark', lp(), b.getAttribute('data-q'));
    });
    show();
    try { if (window.InsellersNative && window.InsellersNative.setTheme) window.InsellersNative.setTheme(cur()); } catch (x) {}   // 02.10: приложение - под тему страницы и после перезапуска
  })();
  /* lang-settings:start */
  // 20.12 (владелец): семь флагов, выбор - черновик; язык меняется только после «Сохранить язык».
  (function () {
    var seg = $('st-lang-seg'), save = $('st-lang-save'), state = $('st-lang-state');
    if (!seg || !save) return;
    var names = {
      ru: 'Русский',
      zh: '中文',
      en: 'English',
      tg: 'Тоҷикӣ',
      uz: 'O‘zbekcha',
      hi: 'हिन्दी',
      fa: 'دری'
    };
    var saved = names[window.INS_LANG] ? window.INS_LANG : 'ru';
    var draft = saved, busy = false;
    var buttons = Array.prototype.slice.call(seg.querySelectorAll('button[data-lang]'));
    function valid(l) { return !!names[l]; }
    function paint() {
      buttons.forEach(function (b) {
        var on = b.getAttribute('data-lang') === draft;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
      if (state) state.textContent = names[draft];
      save.disabled = busy || draft === saved;
      save.setAttribute('aria-busy', busy ? 'true' : 'false');
    }
    function choose(l) {
      if (busy || !valid(l) || l === draft) return;
      draft = l;
      haptic('light');
      paint();
    }
    seg.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-lang]');
      if (b) choose(b.getAttribute('data-lang'));
    });
    seg.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var i = buttons.indexOf(document.activeElement);
      if (i < 0) i = buttons.findIndex(function (b) { return b.classList.contains('is-on'); });
      if (i < 0) i = 0;
      var next = buttons[(i + (e.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length];
      if (!next) return;
      e.preventDefault();
      choose(next.getAttribute('data-lang'));
      next.focus();
    });
    save.addEventListener('click', function () {
      if (busy || draft === saved) return;
      var target = draft;
      busy = true;
      haptic('light');
      if (window.INS_LOG) window.INS_LOG('settings.lang', target);
      var label = save.querySelector('.lang-save-label');
      if (label) label.textContent = window.T ? window.T('Переключаем язык…') : 'Переключаем язык…';
      save.classList.add('is-busy');
      paint();
      try { if (window.insSetLang) window.insSetLang(target); } catch (x) {}
      var finished = false;
      var reload = function () {
        if (finished) return;
        finished = true;
        document.documentElement.classList.add('lang-out');
        try { sessionStorage.setItem('ins_fadein', '1'); } catch (x) {}
        setTimeout(function () { location.reload(); }, 460);
      };
      try {
        fetch('/api/filters', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, FH), body: JSON.stringify({ lang: target }), keepalive: true })
          .catch(function () {});
      } catch (x) {}
      setTimeout(reload, 760);
    });
    paint();
    // Язык ещё не сохранён на сервере - сообщаем выбранный по умолчанию (бот пишет на нём).
    try { if (!localStorage.getItem('ins_lang_srv')) { localStorage.setItem('ins_lang_srv', '1');
      fetch('/api/filters', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, FH), body: JSON.stringify({ lang_auto: saved }) }).catch(function () {}); } } catch (x) {}
  })();
  /* lang-settings:end */

  // ---- 02.10 03:46 (владелец): «при выборе анимации подтверждай соответствующей анимацией: без анимации - просто баннер
  // "Анимация отключена", облегчённая - лёгкая, полная - прям вообще красиво» ----
  var animToastT = 0;
  // 02.10 03:50 (владелец): «по середине экрана и ещё красивее»
  function animConfirm(lv, btn) {
    var old = document.querySelector('.anim-toast'); if (old) old.remove(); clearTimeout(animToastT);
    var TXT = { none: ['Анимация отключена', 'Самый экономный режим'], lite: ['Облегчённая анимация', 'Плавно и бережно к батарее'], full: ['Полная анимация', 'Все эффекты включены'] };
    var ICO = { none: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/></svg>',
      lite: '<svg viewBox="0 0 24 24"><path d="M4 14c3-6 6-6 8 0s5 6 8 0"/></svg>',
      full: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3v4M17 5h4M5 17v3M3.5 18.5h3"/></svg>' };
    var t = document.createElement('div'); t.className = 'anim-toast is-' + lv;
    t.innerHTML = (lv === 'full' ? '<i class="at-ring"></i><i class="at-ring at-ring2"></i>' : lv === 'lite' ? '<i class="at-ring at-ring-lite"></i>' : '') +
      '<div class="at-card"><span class="at-ico">' + ICO[lv] + '</span><b>' + TXT[lv][0] + '</b><small>' + TXT[lv][1] + '</small></div>';
    document.body.appendChild(t);
    // 02.10 04:03 (владелец): небольшая пауза после нажатия (капля в переключателе успевает перетечь), плавно - даже у «Минимума»
    setTimeout(function () { t.classList.add('is-on'); }, 320);
    animToastT = setTimeout(function () { t.classList.remove('is-on'); t.classList.add('is-off'); setTimeout(function () { t.remove(); }, 600); }, lv === 'full' ? 3600 : 2800);
    if (lv === 'none') return;
    if (lv === 'lite') { btn.classList.remove('at-glow'); void btn.offsetWidth; btn.classList.add('at-glow'); return; }
    // полная: золотые искры и звёзды разлетаются из центра, блик по переключателю, кнопка «пружинит»
    try { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success'); } catch (x) {}
    var segEl = btn.parentNode; segEl.classList.remove('at-sheen'); void segEl.offsetWidth; segEl.classList.add('at-sheen');
    btn.classList.remove('at-pop'); void btn.offsetWidth; btn.classList.add('at-pop');
    setTimeout(sparks, 320);
  }
  function sparks() {
    var W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2;
    var cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:5003;pointer-events:none';
    cv.width = W * dpr; cv.height = H * dpr; document.body.appendChild(cv);
    var x = cv.getContext('2d'); x.scale(dpr, dpr);
    var C = ['#fff6d6', '#f6dd96', '#f0c052', '#e3a93c', '#ffffff', '#ffe9a8'], P = [];
    function burst(n, sp, delay) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, v = sp * (0.45 + Math.random() * 0.7);
        P.push({ x: cx + Math.cos(a) * 40, y: cy + Math.sin(a) * 26, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 0.8 + Math.random() * 2.4, c: C[(Math.random() * C.length) | 0],
          g: Math.random() < 0.3, tw: Math.random() * 6.28, d: delay, life: 1.5 + Math.random() * 0.8 });
      }
    }
    burst(110, 9, 0.12); burst(60, 5, 0.42);
    var t0 = performance.now();
    (function frame(tm) {
      var el = (tm - t0) / 1000; x.clearRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
      P.forEach(function (p) {
        if (el < p.d) return;
        var e2 = el - p.d; p.vx *= 0.965; p.vy = p.vy * 0.965 + 0.05; p.x += p.vx; p.y += p.vy; p.tw += 0.28;
        var al = Math.max(0, 1 - e2 / p.life) * (0.55 + 0.45 * Math.sin(p.tw)); if (al <= 0) return;
        x.globalAlpha = al; x.fillStyle = p.c; x.shadowColor = p.c; x.shadowBlur = p.g ? 8 : 4;
        if (p.g) { x.save(); x.translate(p.x, p.y); x.rotate(p.tw * 0.25); var k = p.s * 2.6; x.fillRect(-k, -0.7, k * 2, 1.4); x.fillRect(-0.7, -k, 1.4, k * 2); x.restore(); }
        else { x.beginPath(); x.arc(p.x, p.y, p.s, 0, 6.283); x.fill(); }
      });
      x.globalCompositeOperation = 'source-over'; x.shadowBlur = 0;
      if (el < 2.6 && cv.isConnected) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }
  // ---- 29.09 (владелец): «Анимация» - полная / облегчённая / минимум, для слабых телефонов и экономии батареи ----
  (function () {
    var seg = $('st-anim-seg'), desc = $('st-anim-desc'); if (!seg || !window.__insAnim) return;
    var TXT = { full: 'Все эффекты: свечение, частицы, живые кнопки.',
      lite: 'Меньше эффектов и кадров - плавно даже на слабых телефонах, меньше расход батареи.',
      none: 'Почти без движения - самый быстрый и экономный вариант.' };
    var NAME = { full: 'Полная', lite: 'Облегчённая', none: 'Минимум' };
    function show() {
      var cur = window.__insAnim.get();
      Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) { b.classList.toggle('is-on', b.getAttribute('data-a') === cur); });
      desc.textContent = (TXT[cur] || '') +
        (window.__insSettingsSyncState === 'pending' ? ' Изменение пока не сохранено на сервере.' : window.__insSettingsSyncState === 'loading' ? ' Загружаем сохранённый выбор…' : '');
    }
    seg.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a'); if (['full', 'lite', 'none'].indexOf(a) < 0) return;
      haptic('light'); window.__insAnim.set(a); show(); animConfirm(a, b);
      if (window.INS_LOG) window.INS_LOG('settings.anim', a);
    });
    show();
    document.addEventListener('ins:me-updated', show);
    document.addEventListener('ins:settings-sync', show);
  })();

  // ---- 26.09: свой DNS-фильтр - «Сегодня заблокировано» и личные исключения («Сайт не открывается? Впишите адрес») ----
  function dnsPlural(n, a, b, c) { var m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); }
  function dnsRender(d) {
    var row = $('st-dns'); if (!row || !d || !d.own) return;
    row.hidden = false;
    dnsData = d; dnsChart();
    var box = $('st-dns-list'); box.innerHTML = '';
    (d.allow || []).forEach(function (dom) {
      var it = document.createElement('span'); it.className = 'st-dns-it'; it.textContent = dom + ' ';
      var x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Убрать ' + dom);
      x.onclick = function () {
        haptic('light');
        fetch('/api/filters/allow?domain=' + encodeURIComponent(dom), { method: 'DELETE', headers: FH }).then(dnsLoad).catch(function () {});
      };
      it.appendChild(x); box.appendChild(it);
    });
  }

  // ---- 02.10 03:25 (владелец): «не пиши "сегодня заблокировано" - веди график: сколько рекламы, трекеров и т.д.; по нашей
  // полоске период; на графике - когда человек менял режим блокировки и сколько всего заблокировано» ----
  var dnsDays = 7, dnsSel = -1;
  var DCAT0 = [['ads', 'Реклама', '#e3bd62', '#9a6d14'], ['tracker', 'Трекеры', '#8fb6ff', '#3f6fc4'], ['threat', 'Мошеннические', '#ef6b5b', '#c4392a'], ['own', 'Найдено нами', '#4fd08a', '#23905a']];
  var DCAT = DCAT0;
  var DLV = ['Выкл', 'Базовый', 'Усиленный', 'Максимум'];
  function mskDay(ts) { return new Date((ts + 3 * 3600) * 1000).toISOString().slice(0, 10); }
  // 02.10 03:31 (владелец: «при переводе полоски - быстро»): каркас (цифра, легенда, график, полоска) строится один раз,
  // при движении полоски меняются только цифры и столбики - полоску не пересоздаём, перетаскивание не обрывается
  function dnsChart() {
    var box = $('st-dns-chart'); if (!box || !dnsData) return;
    var LT = document.documentElement.getAttribute('data-theme') === 'light';   // светлая тема - цвета темнее
    DCAT = DCAT0.map(function (c) { return [c[0], c[1], LT ? c[3] : c[2]]; });
    if (!box.__built) {
      box.innerHTML = '<div class="dnsg-h"><b></b><span></span></div><div class="dnsg-leg"></div><svg class="dnsg-svg"></svg>' +
        '<div class="rng"><input type="range" min="1" max="30" step="1" aria-label="Период, дней"><span class="rng-b"></span></div>';
      var rg0 = box.querySelector('input'), raf = 0;
      rg0.value = dnsDays;
      rg0.addEventListener('input', function () { dnsDays = +rg0.value; dnsSel = -1; dnsSlider(box); if (!raf) raf = requestAnimationFrame(function () { raf = 0; dnsDraw(box); }); });
      // 02.10 03:34 (владелец): наведение мышью или ведение пальцем по графику - сразу цифры этого дня; увели - снова итог
      var sv = box.querySelector('svg'), hov = function (e) {
        var r = sv.getBoundingClientRect(), n0 = box.__n || 1, i = Math.floor((e.clientX - r.left) / r.width * n0);
        i = Math.max(0, Math.min(n0 - 1, i)); if (i === dnsSel) return; dnsSel = i;
        if (!raf) raf = requestAnimationFrame(function () { raf = 0; dnsDraw(box); });
      }, out = function () { if (dnsSel < 0) return; dnsSel = -1; if (!raf) raf = requestAnimationFrame(function () { raf = 0; dnsDraw(box); }); };
      sv.addEventListener('pointermove', hov); sv.addEventListener('pointerdown', hov);
      sv.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') out(); });
      sv.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') setTimeout(out, 1600); });
      sv.addEventListener('pointercancel', out);
      box.__built = true;
    }
    dnsSlider(box); dnsDraw(box);
  }
  function dnsSlider(box) {
    var r = box.querySelector('.rng'); r.style.setProperty('--p', ((dnsDays - 1) / 29).toFixed(4));
    r.querySelector('.rng-b').textContent = dnsDays === 1 ? '24 ч' : dnsDays + ' дн';
  }
  function dnsDraw(box) {
    var all = dnsData.daily || [], rows = [], map = {}; all.forEach(function (r) { map[r.day] = r; });
    for (var k = dnsDays - 1; k >= 0; k--) { var dd = mskDay(Date.now() / 1000 - k * 86400); rows.push(map[dd] || { day: dd, q: 0, c: {} }); }
    var tot = {}, sum = 0; rows.forEach(function (r) { DCAT.forEach(function (c) { var v = (r.c || {})[c[0]] || 0; tot[c[0]] = (tot[c[0]] || 0) + v; sum += v; }); });
    var sel = dnsSel >= 0 && dnsSel < rows.length ? rows[dnsSel] : null, shown = sel ? DCAT.reduce(function (a, c) { return a + ((sel.c || {})[c[0]] || 0); }, 0) : sum;
    var mx = 1; rows.forEach(function (r) { var s2 = DCAT.reduce(function (a, c) { return a + ((r.c || {})[c[0]] || 0); }, 0); if (s2 > mx) mx = s2; });
    // 02.10 04:12 (владелец: «при наведении график дёргается и растягивается»): ширина - одна на всё время показа, меняется только при смене размера окна
    if (!box.__W || Math.abs(box.__W - box.clientWidth) > 24) box.__W = Math.max(240, Math.round(box.clientWidth || 320));
    var W = box.__W, H = 120, T = 18, B = 18, n = rows.length, bw = W / n, g = '';
    box.__n = n;
    rows.forEach(function (r, i) {
      var y = H - B, x = i * bw + bw * 0.16, w = bw * 0.68;
      DCAT.forEach(function (c) { var v = (r.c || {})[c[0]] || 0; if (!v) return; var hh = v / mx * (H - T - B); y -= hh;
        g += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(hh, 1).toFixed(1) + '" rx="1.5" fill="' + c[2] + '"' + (dnsSel >= 0 && dnsSel !== i ? ' fill-opacity=".35"' : '') + '/>'; });
      g += '<rect x="' + (i * bw).toFixed(1) + '" y="0" width="' + bw.toFixed(1) + '" height="' + H + '" fill="transparent" data-dday="' + i + '"/>';
      var step = Math.ceil(n / 6);
      if ((n - 1 - i) % step === 0) g += '<text x="' + (i * bw + bw / 2).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" class="dnsg-ax">' + r.day.slice(8, 10) + '.' + r.day.slice(5, 7) + '</text>';
    });
    // смены уровня: по одному на день (последний за день); подписи, которые налезли бы друг на друга, - только пунктир
    var t0 = Date.parse(rows[0].day + 'T00:00:00+03:00') / 1000, byDay = {};
    (dnsData.levels || []).forEach(function (e) { if (!e.start && e.ts >= t0) byDay[Math.min(n - 1, Math.floor((e.ts - t0) / 86400))] = e.ads; });
    var lastX = -1e9;
    Object.keys(byDay).map(Number).sort(function (a, b) { return b - a; }).forEach(function (i) {
      var x = i * bw + bw / 2, lab = DLV[byDay[i]] || '';
      g += '<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + T + '" y2="' + (H - B) + '" class="dnsg-lv"/>';
      if (Math.abs(lastX - x) >= 64) { g += '<text x="' + Math.min(W - 2, Math.max(2, x)).toFixed(1) + '" y="11" text-anchor="' + (x < 32 ? 'start' : x > W - 32 ? 'end' : 'middle') + '" class="dnsg-lvt">' + lab + '</text>'; lastX = x; }
    });
    var svg = box.querySelector('svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = g;
    var lbl = sel ? sel.day.slice(8, 10) + '.' + sel.day.slice(5, 7) : (dnsDays === 1 ? 'за сегодня' : 'за ' + dnsDays + ' ' + dnsPlural(dnsDays, 'день', 'дня', 'дней'));
    box.querySelector('.dnsg-h b').textContent = dNum(shown); box.querySelector('.dnsg-h span').textContent = 'заблокировано ' + lbl;
    // легенда - одни и те же пункты для всего периода (у дня может быть 0), чтобы строки не прыгали; меняются только цифры
    var leg = box.querySelector('.dnsg-leg'), keys = DCAT.filter(function (c) { return tot[c[0]]; }), sig = keys.map(function (c) { return c[0] + c[2]; }).join();
    if (leg.__sig !== sig) { leg.__sig = sig; leg.innerHTML = keys.map(function (c) { return '<span><i style="background:' + c[2] + '"></i>' + c[1] + ' <b data-k="' + c[0] + '"></b></span>'; }).join(''); }
    Array.prototype.forEach.call(leg.querySelectorAll('b[data-k]'), function (el) { var k = el.getAttribute('data-k'); el.textContent = dNum(sel ? ((sel.c || {})[k] || 0) : (tot[k] || 0)); });
  }
  document.addEventListener('ins:theme', function () { dnsChart(); });
  // ---- 27.09 (п.1.5): «Подробнее» (сегодня / 30 дней), «Реклама на этом сайте», «Сайт сломался» ----
  var dnsData = null, dnsTab = 'today';
  var dsh = document.createElement('div'); dsh.className = 'sheet';
  dsh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body dns-sh" id="dns-body"></div></div>';
  document.body.appendChild(dsh);
  dsh.querySelector('.sheet-bg').addEventListener('click', function () { dsh.classList.remove('is-open'); });
  function dEsc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dNum(n) { return String(n || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function dAgo(ts) { if (!ts) return '-'; var h = Math.round((Date.now() / 1000 - ts) / 3600); return h < 1 ? 'меньше часа назад' : h < 48 ? h + ' ' + dnsPlural(h, 'час', 'часа', 'часов') + ' назад' : Math.round(h / 24) + ' дн. назад'; }
  function dnsOpen(html) { $('dns-body').innerHTML = html; dsh.classList.add('is-open'); }
  function dnsStatsView() {
    var st = (dnsData && dnsData.stats) || {}, x = st[dnsTab === 'today' ? 'today' : 'd30'] || {}, b = (dnsData && dnsData.base) || {};
    var h = '<h3>ЗАЩИТА DNS</h3><div class="dns-tabs"><button type="button" data-dt="today"' + (dnsTab === 'today' ? ' class="is-on"' : '') + '>Сегодня</button>' +
      '<button type="button" data-dt="d30"' + (dnsTab === 'd30' ? ' class="is-on"' : '') + '>30 дней</button></div>';
    h += '<div class="dns-big">' + dNum(x.blocked) + '</div><small style="margin-top:2px">заблокировано из ' + dNum(x.q) + ' ' + dnsPlural(x.q || 0, 'запроса', 'запросов', 'запросов') +
      ' (' + String(x.pct || 0).replace('.', ',') + '%)' + (dnsTab === 'd30' && st.days ? ', дней со статистикой: ' + st.days : '') + '</small>';
    h += (x.cats || []).map(function (c) { return '<div class="dns-r"><span>' + dEsc(c.name) + '</span><b>' + dNum(c.n) + '</b></div>'; }).join('');
    if ((x.top || []).length) h += '<small>Чаще всего блокировали:</small>' + x.top.map(function (t) { return '<div class="dns-r"><span>' + dEsc(t.d) + '</span><span>' + dNum(t.n) + '</span></div>'; }).join('');
    h += '<div class="dns-r"><span>Сэкономлено трафика</span><b>≈ ' + String(x.saved_mb || 0).replace('.', ',') + ' МБ</b></div>';
    var lv = b.domains || {};
    if (lv['1']) h += '<small>База: ' + dNum(lv['1']) + ' рекламных доменов на «Базовом», ' + dNum(lv['3'] || lv['2']) + ' на «Максимальном», ' + dNum(b.threat) + ' мошеннических. Обновлена ' + dAgo(b.built) + '.</small>';
    h += '<small>Считаем только число блокировок - какие сайты Вы открываете, мы не храним. Источники баз: ' + dEsc((b.sources || []).join(', ')) + '.</small>';
    return h;
  }
  dsh.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-dt]'); if (t) { dnsTab = t.getAttribute('data-dt'); $('dns-body').innerHTML = dnsStatsView(); }
  });
  function dnsPost(body) {
    return fetch('/api/filters/complain', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, FH), body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }
  (function () {
    var more = $('st-dns-more'), ad = $('st-dns-ad'), br = $('st-dns-broken'); if (!ad || !br) return;
    if (more) more.onclick = function () { haptic('light'); dnsTab = 'today'; dnsOpen(dnsStatsView()); dnsLoad().then(function () { if (dsh.classList.contains('is-open')) $('dns-body').innerHTML = dnsStatsView(); }); };
    ad.onclick = function () {
      haptic('light');
      dnsOpen('<h3>РЕКЛАМА НА САЙТЕ</h3><small style="margin-top:0">Впишите адрес сайта, где видите рекламу. Этой ночью наш робот откроет его, найдёт рекламные адреса и добавит их в фильтр.</small>' +
        '<input type="text" id="dns-ad-site" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="например, example.ru"><button type="button" class="dns-go" id="dns-ad-go">Отправить</button>');
      $('dns-ad-go').onclick = function () {
        var v = ($('dns-ad-site').value || '').trim(); if (!v) return;
        this.disabled = true;
        dnsPost({ kind: 'ad', site: v }).then(function (x) {
          if (x.ok) { dsh.classList.remove('is-open'); stToast('Спасибо! Проверим сайт этой ночью'); if (window.INS_LOG) window.INS_LOG('dns.complain', 'ad'); }
          else { stToast((x.j && x.j.detail) || 'Не удалось отправить'); $('dns-ad-go').disabled = false; }
        }).catch(function () { stToast('Не удалось отправить - попробуйте ещё раз'); $('dns-ad-go').disabled = false; });
      };
    };
    br.onclick = function () {
      haptic('light'); br.disabled = true;
      fetch('/api/filters/recent', { headers: FH, cache: 'no-store' }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok) { stToast((x.j && x.j.detail) || 'Не получилось - попробуйте ещё раз'); return; }
          var bl = x.j.blocked || [];
          var h = '<h3>САЙТ СЛОМАЛСЯ</h3><small style="margin-top:0">Фильтр рекламы выключен для Вас на 10 минут - обновите страницу сайта. Защита от мошенников продолжает работать.</small>';
          h += bl.length ? '<small>За последнюю минуту заблокировано. Если без фильтра сайт заработал - отметьте, что разрешить для Вас навсегда:</small>' +
            bl.map(function (d, i) { return '<label class="dns-chk"><input type="checkbox" value="' + dEsc(d) + '" id="dns-b' + i + '"> ' + dEsc(d) + '</label>'; }).join('')
            : '<small>За последнюю минуту ничего не блокировали - скорее всего, дело не в фильтре.</small>';
          h += '<input type="text" id="dns-br-site" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Какой сайт сломался (необязательно)">' +
            '<button type="button" class="dns-go" id="dns-br-go">' + (bl.length ? 'Разрешить отмеченное и отправить' : 'Отправить') + '</button>';
          dnsOpen(h);
          if (window.INS_LOG) window.INS_LOG('dns.broken', { n: bl.length });
          $('dns-br-go').onclick = function () {
            var doms = Array.prototype.map.call(dsh.querySelectorAll('.dns-chk input:checked'), function (i) { return i.value; });
            this.disabled = true;
            dnsPost({ kind: 'broken', site: ($('dns-br-site').value || '').trim(), domains: doms }).then(function (y) {
              if (y.ok) { dsh.classList.remove('is-open'); stToast(doms.length ? 'Готово: разрешено для Вас (' + doms.length + ')' : 'Спасибо, разберёмся'); dnsLoad(); }
              else { stToast((y.j && y.j.detail) || 'Не удалось отправить'); $('dns-br-go').disabled = false; }
            }).catch(function () { stToast('Не удалось отправить - попробуйте ещё раз'); $('dns-br-go').disabled = false; });
          };
        }).catch(function () { stToast('Не получилось - попробуйте ещё раз'); })
        .then(function () { br.disabled = false; });
    };
  })();
  function dnsLoad() { return fetch('/api/filters/dns', { headers: FH, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(dnsRender).catch(function () {}); }
  (function () {
    var btnD = $('st-dns-btn'), inp = $('st-dns-in'); if (!btnD || !inp) return;
    function add() {
      var v = (inp.value || '').trim(); if (!v) return;
      haptic('light'); btnD.disabled = true;
      fetch('/api/filters/allow', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, FH), body: JSON.stringify({ domain: v }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (x.ok) { inp.value = ''; stToast('Готово: ' + x.j.domain + ' открывается без фильтров'); if (window.INS_LOG) window.INS_LOG('dns.allow', x.j.domain); dnsLoad(); }
          else stToast((x.j && x.j.detail) || 'Не удалось добавить');
        }).catch(function () { stToast('Не удалось добавить - попробуйте ещё раз'); })
        .then(function () { btnD.disabled = false; });
    }
    btnD.onclick = add;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') add(); });
    dnsLoad();
  })();

  // ---- этап 3: статистика трафика и отчёт о связи — у всех ----
  var dsh3 = document.createElement('div'); dsh3.className = 'sheet';
  dsh3.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body" id="st3-body"></div></div>';
  document.body.appendChild(dsh3);
  dsh3.querySelector('.sheet-bg').addEventListener('click', function () { dsh3.classList.remove('is-open'); });
  function fmtB(b) { if (b >= 1e9) return (b / 1e9).toFixed(2).replace('.', ',') + ' ГБ'; if (b >= 1e6) return Math.round(b / 1e6) + ' МБ'; return Math.round((b || 0) / 1e3) + ' КБ'; }
  function liveRow(id, fn) {
    var row = $(id); if (!row) return;
    LIVE[id] = 1; row.classList.remove('is-app');
    var pill = row.querySelector('.st-app'); if (pill) pill.remove();
    if (!row.querySelector('.chev')) { var c = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); c.setAttribute('viewBox', '0 0 24 24'); c.setAttribute('class', 'chev'); c.innerHTML = '<path d="M9 5l7 7-7 7"/>'; row.appendChild(c); }
    row.addEventListener('click', function () { haptic('light'); fn(); });
  }
  liveRow('st-traffic', function () {
    var b = $('st3-body');
    b.innerHTML = '<div class="sheet-title">СТАТИСТИКА ТРАФИКА</div><div class="tf-loading"><span></span><span></span><span></span></div>';
    dsh3.classList.add('is-open');
    fetch('/api/traffic', { headers: FH, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.available) {
        b.innerHTML = '<div class="sheet-title">СТАТИСТИКА ТРАФИКА</div><p class="sheet-text">Считаем Ваш трафик. Статистика появится здесь в течение суток после подключения.</p><button class="sheet-close" type="button" id="st3-ok">ПОНЯТНО</button>';
      } else {
        var days14 = d.days.slice(-14);
        var mx = Math.max.apply(null, days14.map(function (x) { return x[1]; }).concat([1]));
        var MON = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
        var dname = function (iso) { var p = String(iso).split('-'); return p.length === 3 ? (+p[2]) + ' ' + MON[+p[1] - 1] : iso; };
        // 02.10 (владелец): по дням - мобильная связь и Wi-Fi двумя цветами в столбике (тип сети - как в MOZG: раздача с телефона = мобильная)
        var SP = !!d.split;
        // 02.10 03:50 (владелец: «плавнее и фильтр: мобильная связь и Wi-Fi, а то всё переплетено»): переключатель Всё / Мобильная /
        // Wi-Fi - столбики, цифры сверху и цифра дня плавно перестраиваются под выбранную связь
        var MODE = 'all';
        var val = function (x, m) { return m === 'm' ? (x[2] || 0) : m === 'w' ? (x[3] || 0) : (x[1] || 0); };
        var bars = days14.map(function (x, i) {
          return '<i data-i="' + i + '" class="' + (SP ? 'tr-sp' : '') + '" style="height:0;--i:' + i + '">' + (SP ? '<u class="tr-w"></u><u class="tr-m"></u>' : '') + '</i>';
        }).join('');
        var cellV = function (k) { var tot = d[k], sp = d[k + '_split'] || {}; return { all: tot || 0, m: sp.mobile || 0, w: sp.wifi || 0 }; };
        var C3 = [['сегодня', cellV('today')], ['7 дней', cellV('week')], ['30 дней', cellV('month')]];
        b.innerHTML = '<div class="sheet-title">СТАТИСТИКА ТРАФИКА</div>' +
          (SP ? '<div class="st-seg tr-filt" id="tr-filt"><button type="button" data-m="all" class="is-on">Всё</button><button type="button" data-m="m">Мобильная</button><button type="button" data-m="w">Wi-Fi</button></div>' : '') +
          '<div class="tr-grid">' + C3.map(function (c, k) { return '<div><small>' + c[0] + '</small><b data-noanim data-c="' + k + '">' + fmtB(c[1].all) + '</b></div>'; }).join('') + '</div>' +
          '<div class="tr-read" id="tr-read"></div><div class="tr-bars" id="tr-bars" data-mode="all">' + bars + '</div><p class="tf-note">Последние 14 дней. Учитываются все Ваши устройства.</p>' +
          '<button class="sheet-close" type="button" id="st3-ok">ЗАКРЫТЬ</button>';
        var box = $('tr-bars'), read = $('tr-read');
        // число плавно перетекает к новому значению
        function tween(el, from, to, fmt) {
          cancelAnimationFrame(el.__tw); var t0 = performance.now();
          (function step(t) { var k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e; el.__v = v; el.textContent = fmt(v); if (k < 1) el.__tw = requestAnimationFrame(step); })(t0);
        }
        function layout() {
          var mx = Math.max.apply(null, days14.map(function (x) { return val(x, MODE); }).concat([1]));
          Array.prototype.forEach.call(box.children, function (el, i) {
            var x = days14[i], v = val(x, MODE);
            el.style.height = (v ? Math.max(3, v / mx * 100) : 1.5) + '%';
            if (SP) {
              var pm = x[1] ? (x[2] || 0) * 100 / x[1] : 0, pw = x[1] ? (x[3] || 0) * 100 / x[1] : 0;
              el.querySelector('.tr-m').style.height = (MODE === 'm' ? 100 : MODE === 'w' ? 0 : pm) + '%';
              el.querySelector('.tr-w').style.height = (MODE === 'w' ? 100 : MODE === 'm' ? 0 : pw) + '%';
            }
          });
          box.setAttribute('data-mode', MODE);
          Array.prototype.forEach.call(b.querySelectorAll('.tr-grid b'), function (el) { var c = C3[+el.getAttribute('data-c')][1]; tween(el, el.__v != null ? el.__v : c.all, c[MODE], fmtB); });
        }
        read.innerHTML = '<span class="tr-d"></span><b data-noanim></b>';   // свои плавные цифры - общий smooth.js их не трогает
        var cur = -1;
        function pick(i, force) {
          var x = days14[i]; if (!x || (i === cur && !force)) return; var nd = i !== cur; cur = i;
          Array.prototype.forEach.call(box.children, function (el, j) { el.classList.toggle('is-on', j === i); });
          var dEl = read.querySelector('.tr-d'); if (nd) { dEl.classList.remove('is-in'); void dEl.offsetWidth; dEl.textContent = dname(x[0]); dEl.classList.add('is-in'); }
          var bEl = read.querySelector('b'); tween(bEl, bEl.__v || 0, val(x, MODE), fmtB);
        }
        function at(e) {
          var t = e.touches ? e.touches[0] : e;
          var el = document.elementFromPoint(t.clientX, t.clientY);
          if (el && el.parentNode !== box && el.parentNode && el.parentNode.parentNode === box) el = el.parentNode;   // часть столбика
          if (el && el.parentNode === box) pick(+el.getAttribute('data-i'));
        }
        box.addEventListener('pointerdown', at); box.addEventListener('pointermove', at);
        box.addEventListener('touchmove', function (e) { at(e); }, { passive: true });
        var flt = $('tr-filt');
        if (flt) flt.addEventListener('click', function (e) {
          var t = e.target.closest && e.target.closest('button[data-m]'); if (!t || t.getAttribute('data-m') === MODE) return;
          MODE = t.getAttribute('data-m'); haptic('light');
          Array.prototype.forEach.call(flt.querySelectorAll('button'), function (x) { x.classList.toggle('is-on', x === t); });
          layout(); pick(cur, true);
        });
        requestAnimationFrame(function () { layout(); pick(days14.length - 1); });
      }
      $('st3-ok').onclick = function () { dsh3.classList.remove('is-open'); };
    }).catch(function () { b.innerHTML = '<div class="sheet-title">СТАТИСТИКА ТРАФИКА</div><p class="sheet-text">Не удалось загрузить. Попробуйте позже.</p>'; });
  });
  liveRow('st-report', function () {
    var b = $('st3-body');
    b.innerHTML = '<div class="sheet-title">ОТЧЁТ О СВЯЗИ</div><p class="sheet-text">Приложение соберёт диагностику соединения (без личных данных) и отправит нам. Если хотите, опишите, что не так.</p>' +
      '<textarea class="rp-text" id="rp-text" maxlength="500" placeholder="Например: обрывается видео на мобильном интернете"></textarea>' +
      '<button class="gold-btn" id="rp-send" type="button"><span>ОТПРАВИТЬ ОТЧЁТ</span></button>';
    dsh3.classList.add('is-open');
    $('rp-send').onclick = function () {
      var btn = $('rp-send'); btn.disabled = true; btn.querySelector('span').textContent = 'СОБИРАЕМ ДАННЫЕ…';
      var N = NATIVE;
      // серия из 5 запросов к серверу: задержка и потери (одного замера мало, чтобы понять «рвёт»)
      function pingOnce() {
        var t0 = performance.now(), ctl = window.AbortController ? new AbortController() : null;
        var to = setTimeout(function () { if (ctl) ctl.abort(); }, 3000);
        return fetch('/health?r=' + Math.random(), { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
          .then(function () { clearTimeout(to); return Math.round(performance.now() - t0); }, function () { clearTimeout(to); return null; });
      }
      var pings = [];
      function series(i) { return i >= 5 ? Promise.resolve() : pingOnce().then(function (v) { pings.push(v); return series(i + 1); }); }
      series(0).then(function () {
        var ok = pings.filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; });
        var ping = ok.length ? ok[Math.floor(ok.length / 2)] + ' мс' + (ok.length < pings.length ? ' (потери ' + (pings.length - ok.length) + '/5)' : '') : 'нет ответа';
        var diag = null;
        try { if (N && N.getDiag) diag = JSON.parse(N.getDiag() || '{}'); } catch (e) {}
        if (!diag && window.__INS_HEALTH) diag = window.__INS_HEALTH;
        var ua = navigator.userAgent, os = (ua.match(/Android [\d.]+/) || ua.match(/iPhone OS [\d_]+/) || ua.match(/Mac OS X [\d_]+/) || ua.match(/Windows NT [\d.]+/) || [''])[0];
        var c = navigator.connection || {};
        var rep = {
          platform: N ? (N.getPlatform ? N.getPlatform() : 'android') : ('telegram-' + ((tg && tg.platform) || '')),
          version: N && N.getVersion ? N.getVersion() : 'web',
          version_code: diag && diag.vc ? diag.vc : '',
          model: N && N.getModel ? N.getModel() : '',
          os: os.replace(/_/g, '.'),
          vpn: N && N.getVpnState ? N.getVpnState() : document.body.getAttribute('data-state'),
          protocol: (document.getElementById('st-proto-val') || {}).textContent || '',
          ping: ping, pings: pings,
          net: [c.type, c.effectiveType, c.downlink ? c.downlink + ' Мбит/с' : '', c.rtt ? 'rtt ' + c.rtt : ''].filter(Boolean).join(' · '),
          diag: diag,
          speed: (function () { try { return localStorage.getItem('ins_last_speed') || '-'; } catch (e) { return '-'; } })(),
          filters: filters,
          comment: $('rp-text').value.slice(0, 500),
          ua: ua.slice(0, 160),
          events: (window.__INS_RECENT || []).slice(-40)
        };
        return fetch('/api/app/report', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, FH), body: JSON.stringify(rep) });
      }).then(function (r) {
        if (r.status === 429) throw 'often';
        if (!r.ok) throw 0; return r.json();
      }).then(function (d) {
        haptic('ok');
        var tips = d.tips || [];
        b.innerHTML = '<div class="paid-mark"><svg viewBox="0 0 24 24" class="star"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#f3d58a" stroke-width="2" stroke-linecap="round"/></svg></div><div class="sheet-title">ОТЧЁТ ОТПРАВЛЕН</div>' +
          '<p class="sheet-text">Номер отчёта #' + d.id + '. ' + (tips.length ? 'Что можно сделать прямо сейчас:' : 'Мы посмотрим диагностику и напишем Вам в боте, если понадобится.') + '</p>' +
          tips.map(function (t, i) { return '<div class="rp-tip"><p>' + t.text + '</p><button type="button" class="ah-btn" data-i="' + i + '">' + t.btn + '</button></div>'; }).join('') +
          '<button class="sheet-close" type="button" id="st3-ok">' + (tips.length ? 'ЗАКРЫТЬ' : 'ОТЛИЧНО') + '</button>';
        Array.prototype.forEach.call(b.querySelectorAll('.rp-tip .ah-btn'), function (btn2) {
          btn2.onclick = function () {
            var t = tips[+btn2.getAttribute('data-i')] || {}; haptic('medium');
            if (t.action && t.action.indexOf('transport:') === 0 && window.__insSetTransport) { window.__insSetTransport(t.action.slice(10)); btn2.textContent = 'ПЕРЕКЛЮЧАЕМ…'; btn2.disabled = true; }
            else if (t.action === 'update') { var ub = document.getElementById('upd-btn'); if (ub) ub.click(); dsh3.classList.remove('is-open'); }
          };
        });
        $('st3-ok').onclick = function () { dsh3.classList.remove('is-open'); };
      }).catch(function (e) { btn.disabled = false; btn.querySelector('span').textContent = e === 'often' ? 'ПОДОЖДИТЕ МИНУТУ' : 'ОШИБКА - ЕЩЁ РАЗ'; });
    };
  });

  Object.keys(FEAT).forEach(function (id) {
    var el = $(id); if (!el) return;
    if (LIVE[id]) return;
    el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.st-seg')) return;
      openLocked(id);
    });
  });

  // уровни блокировки рекламы: можно посмотреть описание каждого
  var seg = $('st-seg'), desc = $('st-ads-desc');
  function showLevel(l) {
    Array.prototype.forEach.call(seg.children, function (b) { b.classList.toggle('is-on', +b.getAttribute('data-l') === l); });
    desc.textContent = ADS[l];
  }
  seg.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var l = +b.getAttribute('data-l');
    haptic('light'); showLevel(l);
    if (l !== filters.ads) {
      var was = filters.ads; filters.ads = l;
      saveFilters({ ads: l }, 'Блокировка рекламы: ' + b.textContent, function () { filters.ads = was; showLevel(was); });
    }
  });
  window.__insShowLevel = showLevel;
  showLevel(filters.ads);

  // уведомления в Telegram — живые тумблеры (сохраняются вместе с фильтрами на сервере)
  [['st-remind', 'notify_remind']].forEach(function (x) {   // 02.10: «Сбои и технические работы» убраны
    var row = $(x[0]); if (!row) return;
    var tog = row.querySelector('.st-tog'); tog.classList.remove('is-locked-on'); tog.classList.add('live'); FTOG[x[1]] = tog;
    row.addEventListener('click', function () {
      var v = !(filters[x[1]] !== false);
      filters[x[1]] = v; tog.classList.toggle('is-on', v); haptic('light');
      var patch = {}; patch[x[1]] = v;
      saveFilters(patch, rowName(x[0]) + ': ' + (v ? 'включено' : 'выключено'), function () { filters[x[1]] = !v; tog.classList.toggle('is-on', !v); });
    });
  });
  // 02.10 (владелец): напоминание «За 1 / 3 / 7 дней» - бот шлёт по этому выбору
  var RD = { 1: 'За 1 день', 3: 'За 3 дня', 7: 'За 7 дней' };
  function showRemind() {
    var seg = $('st-remind-seg'); if (!seg) return;
    var d = +filters.remind_days || 3, on = filters.notify_remind !== false;
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) { b.classList.toggle('is-on', +b.getAttribute('data-d') === d); });
    $('st-remind-days').classList.toggle('is-dim', !on);
    var sm = $('st-remind-sub'); if (sm) sm.textContent = on ? RD[d] + ' до окончания - сообщение придёт в Telegram' : 'Выключено';
  }
  window.__insShowRemind = showRemind;
  (function () {
    var seg = $('st-remind-seg'); if (!seg) return;
    seg.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-d]'); if (!b) return;
      var d = +b.getAttribute('data-d'); if (d === +filters.remind_days) return;
      var was = filters.remind_days; filters.remind_days = d; haptic('light');
      if (filters.notify_remind === false) { filters.notify_remind = true; if (FTOG.notify_remind) FTOG.notify_remind.classList.add('is-on'); }
      showRemind();
      saveFilters({ remind_days: d, notify_remind: true }, 'Напоминание: ' + RD[d].toLowerCase() + ' до окончания', function () { filters.remind_days = was; showRemind(); });
    });
    var row = $('st-remind'); if (row) row.addEventListener('click', function () { setTimeout(showRemind, 0); });
    showRemind();
  })();
  // Проверка обновления — отдельная постоянная кнопка внизу Настроек.
  var updateBtn = $('st-check-update');
  if (updateBtn) {
    var updateBusy = false, updateReset = null;
    var updateMain = updateBtn.querySelector('span'), updateSub = updateBtn.querySelector('small');
    var updateDefault = function () { updateBtn.disabled = false; updateBtn.removeAttribute('aria-busy'); updateMain.textContent = 'ПРОВЕРИТЬ ОБНОВЛЕНИЕ'; updateSub.textContent = 'Установить последнюю версию'; };
    var updateState = function (main, sub, busy) { updateBtn.disabled = !!busy; updateBtn.setAttribute('aria-busy', busy ? 'true' : 'false'); updateMain.textContent = main; updateSub.textContent = sub || ''; };
    var resetLater = function (ms) { clearTimeout(updateReset); updateReset = setTimeout(function () { if (!updateBusy) updateDefault(); }, ms || 5000); };
    var cmpVer = function (a, b) { a = String(a || '').split('.').map(Number); b = String(b || '').split('.').map(Number); for (var i = 0; i < Math.max(a.length, b.length); i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); } return 0; };
    var updateDialog = function (title, text, buttons) {
      if (window.insDialog) return window.insDialog({ title: title, text: text, buttons: buttons, cancel: false, ok: false, close: true });
      if (buttons && buttons.length) return Promise.resolve(window.confirm(text) ? 0 : buttons.length - 1);
      try { alert(text); } catch (e) {} return Promise.resolve();
    };
    var openAppUpdate = function () {
      try {
        if (window.__insStartUpdate) return window.__insStartUpdate();
        if (NATIVE.installUpdate) { NATIVE.installUpdate(); return true; }
        if (NATIVE.checkUpdate) { NATIVE.checkUpdate(); return true; }
      } catch (e) {}
      return false;
    };
    var checkNative = function () {
      var current = ''; try { current = String(NATIVE.getVersion && NATIVE.getVersion() || ''); } catch (e) {}
      var platform = ''; try { platform = String(NATIVE.getPlatform && NATIVE.getPlatform() || ''); } catch (e) {}
      var desktop = /mac|win|desk|linux/i.test(platform);
      var url = desktop ? '/app/desktop/latest.json' : '/app/version.json';
      var headers = {};
      try { var token = NATIVE.getToken && NATIVE.getToken(); if (token) headers['X-App-Token'] = token; } catch (e) {}
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 12000);
      return fetch(url + '?t=' + Date.now(), { cache: 'no-store', headers: headers, signal: controller.signal }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (d) {
        clearTimeout(timeout);
        var remote = String(d && (d.version || d.versionName) || '');
        if (!remote) throw new Error('NO_VERSION');
        if (current && cmpVer(remote, current) <= 0) {
          updateState('У ВАС ПОСЛЕДНЯЯ ВЕРСИЯ', 'Версия ' + current);
          haptic('ok'); updateBusy = false; resetLater(6000);
          return;
        }
        updateState('ДОСТУПНА ВЕРСИЯ ' + remote, 'Нажмите «Обновить» в окне');
        return updateDialog('ДОСТУПНО ОБНОВЛЕНИЕ', 'Установлена версия ' + (current || '—') + '. Доступна ' + remote + '.', [{ t: 'ОБНОВИТЬ', cls: 'is-primary' }, { t: 'ПОЗЖЕ' }]).then(function (choice) {
          if (choice === 0) {
            updateState('ЗАПУСКАЕМ ОБНОВЛЕНИЕ', 'Не закрывайте приложение');
            if (!openAppUpdate()) updateState('ОБНОВЛЕНИЕ НЕ ЗАПУСТИЛОСЬ', 'Откройте приложение ещё раз');
          } else updateState('ДОСТУПНА ВЕРСИЯ ' + remote, 'Обновление можно установить позже');
          updateBusy = false; resetLater(6000);
        });
      }).catch(function () {
        clearTimeout(timeout);
        updateBusy = false; updateState('НЕ УДАЛОСЬ ПРОВЕРИТЬ', 'Нажмите, чтобы повторить проверку'); resetLater(6000);
      }).then(function () { if (updateBusy) { updateBusy = false; resetLater(6000); } });
    };
    var checkWeb = function () {
      var meta = document.querySelector('meta[name="ins-web-version"]');
      var current = meta && +meta.getAttribute('content') || 0;
      return fetch('/health?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) {
        var remote = +d && +d.web || 0;
        if (!remote || remote === current) {
          updateState('У ВАС ПОСЛЕДНЯЯ ВЕРСИЯ', 'Обновление не требуется');
          haptic('ok'); updateBusy = false; resetLater(6000); return;
        }
        updateState('ДОСТУПНО ОБНОВЛЕНИЕ ИНТЕРФЕЙСА', 'Нажмите «Обновить» в окне');
        return updateDialog('ДОСТУПНО ОБНОВЛЕНИЕ', 'Новая версия интерфейса уже на сервере.', [{ t: 'ОБНОВИТЬ', cls: 'is-primary' }, { t: 'ПОЗЖЕ' }]).then(function (choice) {
          updateBusy = false;
          if (choice === 0) { var u = new URL(location.href); u.searchParams.set('_wv', String(remote)); location.replace(u.href); }
          else { updateState('ОБНОВЛЕНИЕ ДОСТУПНО', 'Можно установить позже'); resetLater(6000); }
        });
      }).catch(function () { updateBusy = false; updateState('НЕ УДАЛОСЬ ПРОВЕРИТЬ', 'Проверьте интернет и повторите'); resetLater(6000); });
    };
    updateBtn.addEventListener('click', function () {
      if (updateBusy) return;
      updateBusy = true; clearTimeout(updateReset); haptic('light');
      updateState('ПРОВЕРЯЕМ ОБНОВЛЕНИЕ…', 'Сверяем последнюю версию', true);
      if (NATIVE && NATIVE.getVersion) checkNative(); else checkWeb();
    });
  }
  // 02.10 03:16 (владелец): в приложении - выход на этом устройстве (над «Выйти на всех устройствах»)
  if (NATIVE) {
    var grp = $('st-acc');
    var out = document.createElement('div');
    out.className = 'st-row'; out.setAttribute('role', 'button');
    out.innerHTML = '<div class="st-txt"><b>Выйти из аккаунта</b><small>Потребуется снова войти через Telegram</small></div>';
    out.addEventListener('click', function () {
      insConfirm('Выйти из аккаунта на этом устройстве? VPN отключится, для входа понадобится Telegram.', 'Выйти', 'Отмена', true)
        .then(function (ok) { if (ok) { try { NATIVE.logout(); } catch (e) {} } });
    });
    grp.appendChild(out);
  }
  // выйти на всех устройствах (отзыв всех входов в приложение)
  (function () {
    var grp = $('st-acc');
    var row = document.createElement('div');
    row.className = 'st-row'; row.setAttribute('role', 'button');
    row.innerHTML = '<div class="st-txt"><b>Выйти на всех устройствах</b><small>Если телефон потерян - приложение везде потребует вход заново</small></div>';
    function run() {
      var h = {};
      if (tg && tg.initData) h['X-Telegram-Init-Data'] = tg.initData;
      else if (NATIVE && NATIVE.getToken) { try { h['X-App-Token'] = NATIVE.getToken(); } catch (e) {} }
      fetch('/api/app/logout-all', { method: 'POST', headers: h }).then(function (r) {
        if (!r.ok) throw 0;
        if (NATIVE) { try { NATIVE.logout(); } catch (e) {} return; }
        insAlert('Готово. Во всех приложениях INSELLERS VPN нужно будет войти заново.');
      }).catch(function () { insAlert('Не получилось, попробуйте ещё раз.'); });
    }
    row.addEventListener('click', function () {
      haptic('light');
      insConfirm('Выйти из приложения INSELLERS VPN на всех устройствах?', 'Выйти', 'Отмена', true).then(function (ok) { if (ok) run(); });
    });
    grp.appendChild(row);
  })();
  $('st-devices').addEventListener('click', function () { document.dispatchEvent(new CustomEvent('ins:devices')); });
})();

// Existing INCY AWG imports remain accessible through their original personal links.
