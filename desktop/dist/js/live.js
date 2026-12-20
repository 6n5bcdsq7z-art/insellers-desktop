(function () {
  'use strict';
  // 26.09 (владелец): нажатие на пирамиду - окно «Кто на связи прямо сейчас», точь-в-точь как на странице
  // vpn.insellers.su/get: знак INSELLERS VPN, живая карта (зелёные - в сети сейчас, остальные - все пользователи),
  // подсказка город + операторы по касанию, бегущая строка подключений, «VPN, который не отваливается!».
  // Внизу кнопка «Админ-панель» - только если бэкенд признал админом (/api/admin/me), открывает старую панель владельца.
  var btn = document.getElementById('eye-btn');
  if (!btn) return;
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var H = {}; if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  var NATIVE = window.InsellersNative || null;
  if (!(tg && tg.initData) && NATIVE && NATIVE.getToken) { try { var t = NATIVE.getToken(); if (t) H['X-App-Token'] = t; } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function haptic() { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('light'); } catch (e) {} }

  var sh = null, cv = null, ctx = null, tip = null, M = null, pts = [], t0 = Date.now(), raf = 0, poll = 0;
  var feed = [], feedI = 0, feedT = 0, isAdmin = null;

  // Load the owner panel only when it is requested; it is the largest script and
  // regular users should not download it on every Mini App start.
  function openOwnerPanel() {
    if (window.INS_openAdmin) { setTimeout(window.INS_openAdmin, 250); return; }
    var holder = document.querySelector('script[data-lazy="admin"]');
    if (!holder || holder.getAttribute('data-loading') === '1') return;
    holder.setAttribute('data-loading', '1');
    var script = document.createElement('script');
    script.src = holder.src;
    script.onload = function () {
      holder.removeAttribute('data-loading');
      if (window.INS_openAdmin) setTimeout(window.INS_openAdmin, 250);
    };
    script.onerror = function () { holder.removeAttribute('data-loading'); };
    document.head.appendChild(script);
  }

  function build() {
    sh = document.createElement('div');
    sh.className = 'sheet sheet-live';
    sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card lv-card"><span class="sheet-grip"></span>' +
      '<div class="lv-brand"><div class="wordmark lv-wm"><span class="wm-main">INSELLERS</span><span class="wm-sep"></span><span class="wm-vpn">VPN</span></div></div>' +
      '<section class="lv-map">' +
        '<h2>Карта наших пользователей</h2>' +
        '<div class="lv-box"><canvas class="lv-cv"></canvas><div class="lv-logo"><img src="/img/pyramid.svg" alt="INSELLERS VPN"></div><div class="lv-tip" hidden></div></div>' +
        '<div class="lv-leg"><span><i class="on"></i>онлайн</span><span><i class="off"></i>все пользователи</span></div>' +
        '<p class="lv-note" hidden></p>' +
        '<div class="lv-feed"></div>' +
      '</section>' +
      // 30.09 (владелец): внизу просто текстом - сколько онлайн сейчас и «Всего N пользователей из M городов»
      '<p class="sheet-text lv-status" hidden></p><button type="button" class="sheet-close lv-retry" hidden>ПОВТОРИТЬ</button>' +
      '<div class="lv-stat" hidden><div class="lv-now"></div><div class="lv-tot"></div></div>' +
      '<button type="button" class="lv-admin" hidden>Админ-панель</button>' +
      '</div>';
    document.body.appendChild(sh);
    sh.querySelector('.lv-retry').addEventListener('click', live);
    sh.querySelector('.sheet-bg').addEventListener('click', close);
    cv = sh.querySelector('.lv-cv'); ctx = cv.getContext && cv.getContext('2d'); tip = sh.querySelector('.lv-tip');
    cv.addEventListener('mousemove', function (e) { showTip(e, false); });
    cv.addEventListener('mouseleave', function () { tip.hidden = true; });
    cv.addEventListener('click', function (e) { showTip(e, true); });
    sh.querySelector('.lv-admin').addEventListener('click', function () {
      haptic(); close(); openOwnerPanel();
    });
    window.addEventListener('resize', function () { if (sh.classList.contains('is-open')) { sizeMap(); fitH1(); } });
  }

  // заголовок одной строкой - шрифт уменьшаем, пока не влезет
  function fitH1() {
    var h = sh.querySelector('.lv-h1'); if (!h) return;   // 30.09: надпись убрана (владелец)
    var inn = h.firstChild, fs = 30;
    h.style.fontSize = fs + 'px';
    while (inn.offsetWidth > h.clientWidth && fs > 14) { fs -= 0.5; h.style.fontSize = fs + 'px'; }
  }

  /* ---- карта ---- */
  function sizeMap() {
    if (!ctx || !M) return;
    var w = cv.clientWidth || 360, h = Math.round(w * M.rows / M.cols), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  var lastDraw = 0, bg = null;
  function draw() {
    if (!sh || !sh.classList.contains('is-open')) { raf = 0; return; }
    // 30.09 03:50 (владелец: расход меньше): карта окна - 30 кадров/с
    var tn = performance.now(); if (tn - lastDraw < 31) { raf = 1; setTimeout(function () { raf = requestAnimationFrame(draw); }, 31 - (tn - lastDraw) - 4); return; } lastDraw = tn;
    var w = cv.clientWidth, s = w / M.cols, now = Date.now();
    ctx.clearRect(0, 0, w, cv.height);
    // 30.09 13:40 (владелец: «батарея греется»): тысячи точек-подложки рисуем один раз в запасной холст, дальше - одна картинка за кадр
    if (!bg || bg.width !== cv.width || bg.height !== cv.height) {
      bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height;
      var b = bg.getContext('2d'); b.setTransform(cv.width / w, 0, 0, cv.width / w, 0, 0);
      b.fillStyle = 'rgba(214,172,82,.22)';
      for (var i = 0; i < M.dots.length; i += 2) { b.beginPath(); b.arc((M.dots[i] + .5) * s, (M.dots[i + 1] + .5) * s, s * .28, 0, 6.283); b.fill(); }
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); ctx.restore();
    // сначала приглушённые (все пользователи), поверх - зелёные (в сети сейчас); все пульсируют, зелёные ярче и шире
    pts.slice().sort(function (a, b) { return (a.on > 0) - (b.on > 0); }).forEach(function (p, idx) {
      // 29.09 (владелец): как на странице /get - онлайн яркий зелёный, остальные наши пользователи приглушённый зелёный
      var on = p.on > 0, c = on ? '127,224,122' : '96,170,92';
      var q = M.xy(p.lat, p.lon), x = (q.x + .5) * s, y = (q.y + .5) * s, r = s * (1.1 + Math.min(2.4, Math.log(1 + Math.max(p.n || 0, p.on || 0)) * .9));
      var ph = ((now - t0) / (on ? 2000 : 3000) + idx * .37) % 1;
      ctx.beginPath(); ctx.arc(x, y, r + ph * s * (on ? 5 : 3), 0, 6.283); ctx.strokeStyle = 'rgba(' + c + ',' + ((on ? 0.6 : 0.35) * (1 - ph)) + ')'; ctx.lineWidth = 1.2; ctx.stroke();
      var g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4); g.addColorStop(0, 'rgba(' + c + ',' + (on ? .95 : .6) + ')'); g.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 6.283); ctx.fill();
      ctx.fillStyle = on ? '#eaffe6' : 'rgba(170,220,165,.55)'; ctx.beginPath(); ctx.arc(x, y, r * .55, 0, 6.283); ctx.fill();
    });
    raf = 1; setTimeout(function () { raf = requestAnimationFrame(draw); }, 19);
  }
  function pick(ev) {
    if (!M || !pts.length) return null;
    var rc = cv.getBoundingClientRect(), s = rc.width / M.cols, mx = ev.clientX - rc.left, my = ev.clientY - rc.top, best = null, bd = 22;
    pts.forEach(function (p) {
      var q = M.xy(p.lat, p.lon), x = (q.x + .5) * s, y = (q.y + .5) * s, d = Math.hypot(x - mx, y - my);
      if (d < bd) { bd = d; best = { p: p, x: x, y: y }; }
    });
    return best;
  }
  var tipT = 0;
  function showTip(ev, touch) {
    var h = pick(ev);
    if (!h) { tip.hidden = true; return; }
    tip.innerHTML = '<b>' + esc(h.p.c) + '</b>' + ((h.p.isp || []).length ? ' · ' + esc(h.p.isp.join(', ')) : '');
    // 29.09 (владелец): у края карты подсказка обрезалась («сква · МегаФон…») - ставим по её реальной ширине, длинную переносим
    // меряем с left:0 (иначе ширина урезана до половины контейнера), держим внутри карты по экранным координатам
    tip.hidden = false; tip.style.left = '0px'; tip.style.top = '0px'; tip.style.width = '';
    var pr = tip.offsetParent ? tip.offsetParent.getBoundingClientRect() : { left: 0, top: 0 }, cr = cv.getBoundingClientRect();
    tip.style.maxWidth = (cr.width - 8) + 'px';
    var tw = Math.min(tip.offsetWidth, cr.width - 8), px = cr.left + h.x;
    tip.style.boxSizing = 'border-box'; tip.style.width = Math.ceil(tw) + 'px';   // ширина фиксируется - у края не сжимается
    px = Math.min(Math.max(px, cr.left + tw / 2 + 4), cr.right - tw / 2 - 4);
    tip.style.left = (px - pr.left) + 'px'; tip.style.top = (cr.top + h.y - pr.top) + 'px';
    tip.classList.toggle('is-below', h.y - tip.offsetHeight - 14 < 0);
    clearTimeout(tipT); if (touch) tipT = setTimeout(function () { tip.hidden = true; }, 3500);
  }

  /* ---- бегущая строка ---- */
  function ago(m) { return m < 2 ? 'сейчас' : m + ' мин назад'; }
  function plural(n, a, b, c) { var m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); }
  function feedNext() {
    var box = sh.querySelector('.lv-feed'); if (!box || !feed.length) return;
    var e = feed[feedI++ % feed.length];
    var row = document.createElement('div'); row.className = 'fr is-in';
    row.innerHTML = '<i></i><span>' + esc(e.c) + (e.isp ? ' · ' + esc(e.isp) : '') +
      (e.k > 1 ? ' · ' + e.k + ' ' + plural(e.k, 'человек', 'человека', 'человек') : '') + '</span><small>' + ago(e.ago) + '</small>';
    var old = box.querySelector('.fr:not(.is-out)');
    if (old) { old.classList.add('is-out'); setTimeout(function () { old.remove(); }, 600); }
    box.appendChild(row); void row.offsetWidth; row.classList.remove('is-in');
  }

  /* ---- «С нами уже N человек» - барабан как на странице /get, число с сервера ---- */
  var shownN = -1;
  function odo(n) {
    n = +n || 0; if (n <= 0 || n === shownN) return;
    var box = sh.querySelector('.lv-cnt'), el = sh.querySelector('.lv-odo'), s = String(n), cols = el.querySelectorAll('.d');
    var m10 = n % 10, m100 = n % 100;
    sh.querySelector('.lv-cntw').textContent = (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? 'человека' : 'человек';
    var digits = s.split(''), rebuilt = false;
    if (cols.length !== digits.length) {
      rebuilt = true; el.innerHTML = '';
      digits.forEach(function (_, i) {
        var left = digits.length - i, d = document.createElement('span'), c = document.createElement('span');
        d.className = 'd'; c.className = 'col';
        for (var k = 0; k < 20; k++) { var x = document.createElement('span'); x.textContent = k % 10; c.appendChild(x); }
        d.appendChild(c); el.appendChild(d);
        if (left > 1 && (left - 1) % 3 === 0) { var sp = document.createElement('span'); sp.className = 'sep'; el.appendChild(sp); }
      });
      cols = el.querySelectorAll('.d');
    }
    var first = shownN < 0 || rebuilt;
    box.hidden = false; fitCnt(); void el.offsetWidth;
    digits.forEach(function (ch, i) {
      var c = cols[i].firstChild;
      c.style.transitionDelay = (first ? (digits.length - i) * 0.12 : 0) + 's';
      c.style.transform = 'translateY(' + (-(10 + +ch) * 1.2) + 'em)';
    });
    if (shownN > 0 && n > shownN) {
      var b = document.createElement('span'); b.className = 'bump'; b.textContent = '+' + (n - shownN);
      el.parentNode.appendChild(b); setTimeout(function () { b.remove(); }, 1700);
    }
    shownN = n;
  }
  function fitCnt() {
    var c = sh.querySelector('.lv-cnt'), inn = sh.querySelector('.lv-cnt-in'), fs = 15;
    c.style.fontSize = fs + 'px';
    while (inn.offsetWidth > c.clientWidth && fs > 9) { fs -= 0.5; c.style.fontSize = fs + 'px'; }
  }

  function stat(d) {
    var on = 0, sum = 0, cities = {};
    pts.forEach(function (p) { on += +p.on || 0; sum += +p.n || 0; if (p.c && (+p.n || +p.on)) cities[p.c] = 1; });
    if (Number.isInteger(d.online_total)) on = d.online_total;
    else if (Number.isInteger(d.online) && d.online >= 0) on = d.online;
    var tot = +d.people || sum, nc = Object.keys(cities).length, box = sh.querySelector('.lv-stat');
    sh.querySelector('.lv-now').innerHTML = '<i></i><span>Сейчас онлайн: <b>' + on + '</b> ' + plural(on, 'человек', 'человека', 'человек') + '</span>';
    sh.querySelector('.lv-tot').textContent = 'Всего ' + tot + ' ' + plural(tot, 'пользователь', 'пользователя', 'пользователей') +
      (nc ? ' из ' + nc + ' ' + (nc % 10 === 1 && nc % 100 !== 11 ? 'города' : 'городов') : '');
    var outside = +d.map_unmapped_outside_ru || 0, note = sh.querySelector('.lv-note');
    note.textContent = outside > 0 ? 'Ещё ' + outside + ' сейчас вне карты РФ' : '';
    note.hidden = outside <= 0;
    box.hidden = false;
  }

  var pending = null, generation = 0, snapshotAt = 0;
  // Only aggregated public counts. Do not retain the recent connection feed or providers.
  var cacheKey = 'ins_map_public_v1';
  function remember(d) {
    snapshotAt = Number(d.ts) * 1000 || Date.now();
    if (d.stale) return;
    try {
      var points = pts.map(function (p) { return {c:p.c,lat:p.lat,lon:p.lon,n:p.n,r:p.r,on:p.on}; });
      localStorage.setItem(cacheKey,JSON.stringify({ts:snapshotAt,points:points,people:d.people,online_total:d.online_total}));
    } catch (_) {}
  }
  function restore() {
    try {
      var d = JSON.parse(localStorage.getItem(cacheKey));
      if (!d || !Array.isArray(d.points) || !(d.ts <= Date.now() && Date.now()-d.ts < 3600000)) return;
      pts = d.points; snapshotAt = d.ts; stat(d);
    } catch (_) {}
  }
  function expireSnapshot() {
    if (!snapshotAt || Date.now()-snapshotAt < 3600000) return;
    snapshotAt = 0; pts = []; feed = [];
    clearInterval(feedT); feedT = 0;
    sh.querySelector('.lv-stat').hidden = sh.querySelector('.lv-note').hidden = true;
    sh.querySelector('.lv-feed').textContent = '';
    try { localStorage.removeItem(cacheKey); } catch (_) {}
  }
  function staleLabel() {
    var label = sh.querySelector('.lv-now span');
    if (label && label.firstChild) label.firstChild.textContent = 'Были онлайн: ';
    return 'Данные на ' + new Date(snapshotAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}) + ' · обновляем…';
  }
  function get(u, signal) {
    return fetch(u, { cache: 'no-store', credentials: 'omit', signal: signal })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d || !Array.isArray(d.points)) throw new Error('invalid map response');
        return d;
      });
  }
  function liveStatus(text, retry) {
    var el = sh.querySelector('.lv-status'); el.textContent = text; el.hidden = !text;
    sh.querySelector('.lv-retry').hidden = !retry;
  }
  function live() {
    if (pending || !sh || !sh.classList.contains('is-open')) return;
    var ctl = new AbortController(), my = generation;
    pending = ctl;
    expireSnapshot();
    if (!snapshotAt) liveStatus('Загружаем карту…', false);
    var timeout = setTimeout(function () { ctl.abort(); }, 8000);
    get('/api/get/live', ctl.signal).catch(function (e) {
      if (ctl.signal.aborted || location.origin === 'https://vpn.insellers.su') throw e;
      return get('https://vpn.insellers.su/api/get/live', ctl.signal);
    }).then(function (d) {
      if (my !== generation) return;

      if (d.stale && d.ts && Date.now()-d.ts*1000 >= 3600000) throw new Error('expired snapshot');
      if (!Array.isArray(d.feed) || !d.feed.length) {
        feed = []; clearInterval(feedT); feedT = 0; sh.querySelector('.lv-feed').textContent = '';
      }
      pts = d.points.filter(function (p) { return p && Number.isFinite(p.lat) && Number.isFinite(p.lon); });
      stat(d);
      remember(d);
      liveStatus(d.stale ? staleLabel() : '', Boolean(d.stale));
      if (Array.isArray(d.feed) && d.feed.length) {
        var g = {}, list = [];
        d.feed.forEach(function (e) {
          if (!e) return;
          var key = (e.isp || '') + '|' + e.c;
          if (!g[key]) { g[key] = { c: e.c, isp: e.isp, ago: e.ago, k: 0 }; list.push(g[key]); }
          g[key].k++; g[key].ago = Math.min(g[key].ago, e.ago);
        });
        list.sort(function (a, b) { return a.ago - b.ago; });
        feed = list.slice(0, 8);
        if (!feedT) { var box = sh.querySelector('.lv-feed'); if (box) box.innerHTML = ''; feedNext(); feedT = setInterval(feedNext, 3200); }
      }
    }).catch(function (e) {
      if (my !== generation) return;
      if (!feed.length) sh.querySelector('.lv-feed').textContent = '';
      liveStatus(snapshotAt ? staleLabel() : 'Данные карты пока недоступны. Попробуйте обновить.', true);
      if (window.INS_LOG) window.INS_LOG('live.err', ctl.signal.aborted ? 'timeout' : String((e && e.message) || e).slice(0, 120));
    }).finally(function () {
      clearTimeout(timeout);
      if (pending === ctl) pending = null;
    });
  }

  function open() {
    M = window.RU_MAP;
    if (!sh) build();
    haptic();
    sh.classList.add('is-open');
    requestAnimationFrame(function () { sizeMap(); fitH1(); if (!raf && ctx && M) raf = requestAnimationFrame(draw); });
    var fb = sh.querySelector('.lv-feed'); if (fb && !feed.length) fb.innerHTML = '<div class="fr"><small style="margin:0">Загружаем…</small></div>';
    expireSnapshot();
    if (!snapshotAt) restore();
    if (snapshotAt) liveStatus(staleLabel(), false);
    live(); clearInterval(poll); poll = setInterval(function () { if (!document.hidden) live(); }, 5000);
    // админ - только по ответу бэкенда
    var ab = sh.querySelector('.lv-admin');
    if (isAdmin === null) {
      fetch('/api/admin/me', { headers: H, cache: 'no-store' }).then(function (r) { isAdmin = r.ok; ab.hidden = !isAdmin; }).catch(function () {});
    } else ab.hidden = !isAdmin;
    if (window.INS_LOG) window.INS_LOG('live.open');
  }
  window.addEventListener('online',live);
  document.addEventListener('visibilitychange',function () { if (!document.hidden) live(); });
  function close() {
    if (!sh) return;
    sh.classList.remove('is-open');
    generation++; if (pending) pending.abort(); pending = null;
    clearInterval(poll); poll = 0; clearInterval(feedT); feedT = 0; feedI = 0;
    // 29.09: содержимое чистим, когда окно уже уехало вниз (иначе пустело на глазах)
    setTimeout(function () {
      if (sh.classList.contains('is-open')) return;
      var box = sh.querySelector('.lv-feed'); if (box) box.innerHTML = '';
    }, 550);
  }
  // закрытие крестиком/жестом/«Назад» (общий обработчик окон) - останавливаем опрос
  new MutationObserver(function () { if (sh && !sh.classList.contains('is-open') && poll) close(); })
    .observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'] });

  btn.addEventListener('click', open);
})();
