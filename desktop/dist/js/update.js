(function () {
  'use strict';
  // Плашка «Доступна новая версия» в наших приложениях. Нажал - приложение само качает,
  // проверяет подпись и ставит обновление. Интерфейс (эта страница) обновляется сам - с сервера.
  var N = window.InsellersNative;
  if (!N || !N.checkUpdate) return;
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var plat = ''; try { plat = N.getPlatform ? N.getPlatform() : ''; } catch (e) {}
  var cur = ''; try { cur = N.getVersion() || ''; } catch (e) {}

  var bar = document.createElement('div');
  bar.className = 'upd-bar'; bar.id = 'upd-bar'; bar.hidden = true;
  bar.setAttribute('data-noanim', '');   // 02.10: своя анимация въезда (updin) - smooth.js не добавляет второе появление
  bar.innerHTML = '<span class="upd-ico"><span class="upd-ring"></span><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/></svg></span>' +
    '<span class="upd-txt"><b class="upd-t" id="upd-t">Новая версия</b><small id="upd-sub"></small></span>' +
    '<button type="button" class="upd-btn" id="upd-btn"><span>ОБНОВИТЬ</span></button>' +
    '<button type="button" class="upd-x" id="upd-x" aria-label="Позже">×</button>' +
    '<div class="upd-prog"><div class="upd-track"><div class="upd-fill" id="upd-fill"></div><div class="upd-shine"></div></div><div class="upd-pct" id="upd-pct"></div></div>';
  document.body.appendChild(bar);
  var shown = '', mustUpdate = false;

  function num(v) { return (String(v).match(/\d+/g) || []).map(Number); }
  function newer(a, b) { // a > b ?
    var x = num(a), y = num(b);
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var p = x[i] || 0, q = y[i] || 0; if (p !== q) return p > q; }
    return false;
  }
  function show(ver, notes, required) {
    required = !!required;
    // Серверный latest.json может подтвердить обязательность после первого события.
    if (!ver || (ver === shown && (!required || mustUpdate))) return;
    // 30.09 (владелец: у @Alecua «раздутые» цифры и буквы): крупный шрифт телефона раздувает вёрстку в старых сборках (textZoom=100
    // с 26.09 только в новых) - таким людям «Позже» не прячет обновление
    var big = false;
    try { var t = document.createElement('span'); t.style.cssText = 'position:absolute;visibility:hidden;font-size:100px'; t.textContent = 'M';
      document.body.appendChild(t); big = (parseFloat(getComputedStyle(t).fontSize) || 100) > 105; t.remove(); } catch (e) {}
    if (!big && !required) { try { if (sessionStorage.getItem('ins_upd_later') === ver) return; } catch (e) {} }
    shown = ver;
    mustUpdate = required;
    var tt = document.getElementById('upd-t'), txt = 'Вышло обновление!';
    tt.innerHTML = ''; tt.classList.add('jump');   // буквы чуть подпрыгивают волной; слова не разрываются
    var k = 0;
    txt.split(' ').forEach(function (w, wi) {
      if (wi) tt.appendChild(document.createTextNode(' '));
      var word = document.createElement('span'); word.className = 'uw';
      for (var i = 0; i < w.length; i++) { var sp = document.createElement('span'); sp.textContent = w[i]; sp.style.animationDelay = (k++ * 45) + 'ms'; word.appendChild(sp); }
      k++; tt.appendChild(word);
    });
    document.getElementById('upd-sub').textContent = '';   // что нового - не показываем
    bar.style.removeProperty('transform'); bar.style.removeProperty('opacity'); // после свайпа плашка появляется чисто
    bar.classList.remove('is-dl'); window.__INS_UPDATING = false;   // 29.09: плашка «Вышло обновление!» - всегда с кнопкой
    bar.hidden = false;
    bar.setAttribute('data-required', mustUpdate ? '1' : '0');
    var later = document.getElementById('upd-x');
    if (later) { later.hidden = mustUpdate; later.setAttribute('aria-hidden', mustUpdate ? 'true' : 'false'); }
    bar.classList.remove('is-on', 'is-in'); void bar.offsetWidth;
    bar.classList.add('is-on', 'is-in');   // въезд сверху - ключевыми кадрами, работает и в облегчённом режиме
    try { tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('success'); } catch (e) {}
    if (window.INS_LOG) window.INS_LOG('update.banner', ver);
    // Критический релиз ставится штатным путём: загрузка, проверка подписи и перезапуск.
    if (mustUpdate) setTimeout(function () { if (!window.__INS_UPDATING) smartUpdate(); }, 1200);
  }
  document.getElementById('upd-x').addEventListener('click', function () {
    if (mustUpdate) return;
    bar.classList.remove('is-on');
    try { sessionStorage.setItem('ins_upd_later', shown); } catch (e) {}
    setTimeout(function () { if (downloading()) return; bar.hidden = true; }, 500);
  });
  // 30.11: обычную плашку обновления можно смахнуть в любую сторону.
  // Пока она видна, короткий жест внутрь экрана с любого края тоже откладывает окно.
  // Обязательное обновление не скрывается.
  var swipe = null, edgeSwipe = null, SWIPE_MIN = 58, EDGE_MIN = 20;
  function downloading() { return bar.classList.contains('is-dl'); }
  function swipeAllowed() { return !bar.hidden && !mustUpdate && !downloading(); }
  var offsetX = 0, offsetY = 0;
  function placeDownload(x, y, release) {
    var rect = bar.getBoundingClientRect();
    var left = rect.left - offsetX, top = rect.top - offsetY;
    // Allow lateral travel even on narrow screens, then keep the entire card reachable.
    var slack = release ? 0 : rect.width / 3;
    offsetX = Math.max(-left - slack, Math.min(x, innerWidth - left - rect.width + slack));
    offsetY = Math.max(-top, Math.min(y, innerHeight - top - rect.height));
    bar.style.setProperty('--download-x', offsetX + 'px');
    bar.style.setProperty('--download-y', offsetY + 'px');
  }
  window.addEventListener('resize', function () {
    if (downloading() && !bar.hidden) placeDownload(offsetX, offsetY, true);
  });
  function cancelGesture() {
    var active = swipe;
    swipe = edgeSwipe = null;
    if (active && active.download) placeDownload(offsetX, offsetY, true);
    else if (active) snapBack();
  }
  function resetSwipeStyle() {
    ['animation', 'transition', 'transform', 'opacity', 'touch-action'].forEach(function (k) { bar.style.removeProperty(k); });
  }
  function deferred() {
    bar.classList.remove('is-on');
    try { sessionStorage.setItem('ins_upd_later', shown); } catch (e) {}
    setTimeout(function () { if (downloading()) return; bar.hidden = true; resetSwipeStyle(); }, 240);
  }
  function hideToward(dx, dy) {
    var tx = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? -1 : 1) * (window.innerWidth + 90) : 0;
    var ty = Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? -1 : 1) * (window.innerHeight + 90) : 0;
    bar.style.animation = 'none';
    bar.style.transition = 'transform .22s ease-in,opacity .18s ease-in';
    bar.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0)';
    bar.style.opacity = '0';
    deferred();
  }
  function snapBack() {
    bar.style.animation = 'none';
    bar.style.transition = 'transform .24s cubic-bezier(.2,1.2,.35,1),opacity .18s ease';
    bar.style.transform = 'translate3d(0,0,0)';
    bar.style.opacity = '1';
    setTimeout(function () { if (downloading()) return; resetSwipeStyle(); bar.classList.add('is-on'); }, 260);
  }
  function moveDragged(dx, dy) {
    if (swipe.download) { placeDownload(swipe.left + dx, swipe.top + dy, false); return; }
    var d = Math.sqrt(dx * dx + dy * dy);
    bar.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) rotate(' + Math.max(-5, Math.min(5, dx / 55)) + 'deg)';
    bar.style.opacity = String(Math.max(.35, 1 - d / 360));
  }
  function beginSwipe(x, y, id) {
    if (swipe || bar.hidden) return;
    if (downloading()) {
      swipe = {x:x, y:y, id:id, download:true, left:offsetX, top:offsetY};
      return;
    }
    if (!swipeAllowed()) return;
    swipe = { x: x, y: y, id: id };
    bar.style.animation = 'none'; bar.style.transition = 'none'; bar.style.touchAction = 'none';
  }
  function finishSwipe(x, y) {
    if (!swipe) return;
    var dx = x - swipe.x, dy = y - swipe.y;
    var active = swipe;
    swipe = null;
    if (active.download) { placeDownload(active.left + dx, active.top + dy, true); return; }
    if (swipeAllowed() && Math.sqrt(dx * dx + dy * dy) >= SWIPE_MIN) hideToward(dx, dy);
    else snapBack();
  }
  function edgeOf(x, y) {
    var w = window.innerWidth, h = window.innerHeight;
    if (x <= EDGE_MIN) return 'left';
    if (x >= w - EDGE_MIN) return 'right';
    if (y <= EDGE_MIN) return 'top';
    if (y >= h - EDGE_MIN) return 'bottom';
    return '';
  }
  function beginEdge(x, y) {
    if (!swipeAllowed()) return;
    var side = edgeOf(x, y);
    if (side) edgeSwipe = { x: x, y: y, side: side };
  }
  function atBar(x, y) {
    var r = bar.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }
  function finishEdge(x, y) {
    if (!edgeSwipe) return;
    var e = edgeSwipe; edgeSwipe = null;
    if (!swipeAllowed()) return;
    var dx = x - e.x, dy = y - e.y, ax = Math.abs(dx), ay = Math.abs(dy);
    var inward = (e.side === 'left' && dx >= SWIPE_MIN && ax >= ay * .7) ||
                 (e.side === 'right' && dx <= -SWIPE_MIN && ax >= ay * .7) ||
                 (e.side === 'top' && dy >= SWIPE_MIN && ay >= ax * .7) ||
                 (e.side === 'bottom' && dy <= -SWIPE_MIN && ay >= ax * .7);
    if (inward) hideToward(dx, dy);
  }
  if (window.PointerEvent) {
    bar.addEventListener('pointerdown', function (e) {
      if (e.button || swipe || (!downloading() && !swipeAllowed()) || edgeSwipe) return;
      var t = e.target;
      if (t && t.closest && t.closest('button,a,[role="button"]')) return;
      beginSwipe(e.clientX, e.clientY, e.pointerId);
      try { bar.setPointerCapture(e.pointerId); } catch (x) {}
    }, { passive: true });
    document.addEventListener('pointermove', function (e) {
      if (!swipe || e.pointerId !== swipe.id) return;
      moveDragged(e.clientX - swipe.x, e.clientY - swipe.y);
    }, { passive: true });
    document.addEventListener('pointerup', function (e) {
      if (swipe && e.pointerId === swipe.id) finishSwipe(e.clientX, e.clientY);
      finishEdge(e.clientX, e.clientY);
    }, { passive: true });
    document.addEventListener('pointercancel', cancelGesture, { passive: true });
    document.addEventListener('pointerdown', function (e) {
      if (bar.contains(e.target) || atBar(e.clientX, e.clientY)) {
        // Над плашкой всегда работает перетаскивание, даже пока идёт анимация появления.
        if (!bar.contains(e.target)) beginSwipe(e.clientX, e.clientY, e.pointerId);
        return;
      }
      beginEdge(e.clientX, e.clientY);
    }, { capture: true, passive: true });
  } else {
    bar.addEventListener('touchstart', function (e) {
      var t = e.touches && e.touches[0];
      if (!t || (!downloading() && !swipeAllowed())) return;
      var n = e.target;
      if (n && n.closest && n.closest('button,a,[role="button"]')) return;
      beginSwipe(t.clientX, t.clientY, 0);
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      var t = e.touches && e.touches[0]; if (!swipe || !t) return;
      moveDragged(t.clientX - swipe.x, t.clientY - swipe.y);
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      var t = e.changedTouches && e.changedTouches[0]; if (!t) return;
      finishSwipe(t.clientX, t.clientY); finishEdge(t.clientX, t.clientY);
    }, { passive: true });
    document.addEventListener('touchcancel', cancelGesture, { passive: true });
    document.addEventListener('touchstart', function (e) {
      var t = e.touches && e.touches[0];
      if (t && (bar.contains(e.target) || atBar(t.clientX, t.clientY))) {
        if (!bar.contains(e.target)) beginSwipe(t.clientX, t.clientY, 0);
        return;
      }
      if (t) beginEdge(t.clientX, t.clientY);
    }, { capture: true, passive: true });
  }
  // барабан процентов - как в замере скорости
  var pctEl = null, pctCells = [], pctStr = '';
  function drum(str) {
    if (!pctEl) pctEl = document.getElementById('upd-pct');
    if (str === pctStr) return;
    if (str.length !== pctStr.length) {
      pctEl.innerHTML = ''; pctCells = [];
      for (var i = 0; i < str.length; i++) {
        if (/[0-9]/.test(str[i])) {
          var c = document.createElement('span'); c.className = 'dr-cell';
          var st = document.createElement('span'); st.className = 'dr-strip';
          for (var n = 0; n < 10; n++) { var g = document.createElement('span'); g.textContent = n; st.appendChild(g); }
          c.appendChild(st); pctEl.appendChild(c); pctCells.push(st);
        } else { var t = document.createElement('span'); t.className = 'dr-ch'; t.textContent = str[i]; pctEl.appendChild(t); pctCells.push(null); }
      }
      void pctEl.offsetWidth;
    }
    for (var j = 0; j < str.length; j++) if (pctCells[j]) pctCells[j].style.transform = 'translateY(' + (-Number(str[j])) + 'em)';
    pctStr = str;
  }
  // 26.09: если приложение по ошибке качает обновление дважды параллельно, проценты прыгали 52 -> 3 -> 52.
  // Показываем только рост: в пределах одной загрузки процент не уменьшается.
  var dlMax = 0, errTries = 0;
  // 01.10 (разбор логов: INSTALL_FAILED «Session files in use»): пока система ждёт подтверждения установки, страница через
  // 8-25 с считала это зависанием и запускала установку второй раз. Теперь стадии установки/подтверждения не «зависание»:
  // кнопку показываем не раньше чем через 2 минуты, тихих повторов во время ожидания подтверждения нет.
  var curStage = '', CONFIRM_MS = 120000;
  function installing() { return curStage === 'install' || curStage === 'install_confirm' || curStage === 'verify'; }
  function downloadAgain() {
    try { if (N.installUpdate) N.installUpdate(); else N.checkUpdate(); }
    catch (e) { showDownloadRetry(); }
  }
  function showDownloadRetry() {
    clearInterval(wT); wT = null;
    clearTimeout(stuckT);
    window.__INS_UPDATING = false;
    bar.classList.remove('is-dl');
    document.getElementById('upd-t').textContent = 'Загрузка не продвигается';
    var b = document.getElementById('upd-btn');
    b.removeAttribute('data-retry');
    b.setAttribute('data-again', '1');
    b.querySelector('span').textContent = 'ПОВТОРИТЬ';
  }
  function progress(pct, stage, detail) {
    detail = detail || {};
    curStage = stage || 'download';
    if (stage === 'download' || !stage) { var p0 = Math.round(pct || 0); if (p0 < dlMax) pct = dlMax; else dlMax = p0; }
    else dlMax = 0;
    document.getElementById('upd-t').classList.remove('jump');
    window.__INS_UPDATING = (stage === 'download' || stage === 'wait');
    if (!downloading()) {
      swipe = edgeSwipe = null;
      offsetX = offsetY = 0;
      bar.style.removeProperty('--download-x');
      bar.style.removeProperty('--download-y');
      resetSwipeStyle();
      bar.classList.remove('is-in');
    }
    bar.hidden = false; bar.classList.add('is-on', 'is-dl');
    var t = document.getElementById('upd-t');
    document.getElementById('upd-sub').textContent = '';
    if (stage === 'wait' || (stage === 'download' && (pct == null || pct === 0))) {
      t.textContent = stage === 'wait' ? 'Ожидаем ответа сервера…' : 'Загружаем обновление';
      document.getElementById('upd-fill').style.width = '0%';
      if (stage === 'download' && !detail.bytes) t.textContent = 'Подключаемся к серверу…';
      drum(detail.bytes > 0 ? Math.ceil(detail.bytes / 1024) + ' КБ' : '…');
      return;
    }
    if (stage === 'error' && plat === 'desktop' && (detail.msg === 'check' || detail.msg === 'none')) {
      t.textContent = detail.msg === 'none' ? 'Доступных обновлений нет' : 'Не удалось проверить обновление';
      bar.classList.remove('is-dl');
      window.__INS_UPDATING = false;
      return;
    }
    if (stage === 'install') { t.textContent = 'Устанавливаем…'; pct = 100; }
    else if (stage === 'verify') { t.textContent = 'Проверяем файл…'; pct = 100; }
    else if (stage === 'error' && plat === 'android') { showDownloadRetry(); return; }
    else if (stage === 'error' && errTries < 3 && N) {
      // 30.09 01:22 (владелец: «не пиши "не получилось" - пусть система сама пробует ещё»): ошибка от приложения -
      // до 3 тихих повторов внутри приложения, надпись «Загружаем обновление» остаётся; потом - кнопка «Обновить»
      errTries++; if (window.INS_LOG) window.INS_LOG('update.auto_retry', { n: errTries, plat: plat, cur: cur });
      setTimeout(function () { try { if (N.retryInstall && plat !== 'desktop') N.retryInstall(); else if (N.installUpdate) N.installUpdate(); } catch (e) {} }, 3000);
      stage = 'download'; pct = dlMax;
    }
    if (stage === 'install' || stage === 'verify') { /* надпись уже стоит */ }
    else if (stage === 'error') {
      // 29.09 (владелец: плашка без кнопки): любая ошибка - сразу кнопка «ОБНОВИТЬ», которая сама выберет рабочий способ
      // (повтор установки из скачанного файла / файл в браузере)
      t.textContent = 'Не получилось - нажмите «Обновить»'; bar.classList.remove('is-dl'); window.__INS_UPDATING = false;
      var eb0 = document.getElementById('upd-btn'); if (eb0) eb0.setAttribute('data-retry', '1');
      return;
    }
    else if (stage === 'install_confirm') { t.textContent = 'Подтвердите установку'; pct = 100; }
    else if (stage === 'install_success') { t.textContent = 'Обновлено'; pct = 100; }
    else if (stage === 'install_error') { showInstallIssue(detail.msg); return; }
    else if (stage === 'install_fallback') { showFix(); return; }
    else t.textContent = 'Загружаем обновление';
    pct = Math.max(0, Math.min(100, Math.round(pct || 0)));
    document.getElementById('upd-fill').style.width = pct + '%';
    drum(pct + '%');
  }
  var fixT = null;
  function smartUpdate() {
    try {
      if (plat !== 'desktop' && N.retryInstall) N.retryInstall();
      else if (N.installUpdate) N.installUpdate();
      else N.checkUpdate();
    } catch (e) { showFix(); }
  }
  function showFix() {
    var bar = document.getElementById('upd-bar'); if (!bar) return;
    document.getElementById('upd-sub').textContent = '';
    bar.hidden = false; bar.classList.add('is-on'); bar.classList.remove('is-dl');
    document.getElementById('upd-t').textContent = 'Вышло обновление!';
    var b = document.getElementById('upd-btn');
    if (b) { b.removeAttribute('data-apk-direct'); b.setAttribute('data-retry', '1'); }
  }
  function showInstallIssue(message) {
    var bar = document.getElementById('upd-bar'); if (!bar) return;
    bar.hidden = false; bar.classList.add('is-on'); bar.classList.remove('is-dl');
    window.__INS_UPDATING = false;
    document.getElementById('upd-t').textContent = 'Android не разрешил установку';
    document.getElementById('upd-sub').textContent = /INSTALL_FAILED_VERIFICATION_FAILURE/.test(message || '')
      ? 'Android отклонил обновление при проверке пакета. Проверьте уведомление установщика. Не отключайте защиту устройства.'
      : 'Проверьте уведомление установщика Android и повторите установку.';
    var b = document.getElementById('upd-btn');
    if (b) {
      b.setAttribute('data-retry', '1');
      var bs = b.querySelector('span'); if (bs) bs.textContent = 'ПОВТОРИТЬ УСТАНОВКУ';
    }
  }

  // 29.09: страховка - полоса загрузки висит без новостей 25 с (событие ошибки не пришло) - показываем кнопку
  var stuckT = null;
  window.addEventListener('ins:update-progress', function (e) {
    var st = e.detail && e.detail.stage;
    if (st === 'download' && e.detail.pct > 0) document.getElementById('upd-btn').removeAttribute('data-again');
    progress(e.detail && e.detail.pct, st, e.detail);
    clearTimeout(stuckT);
    if (st !== 'install_success') stuckT = setTimeout(function () {
      if (bar.classList.contains('is-dl') && !wT) { if (window.INS_LOG) window.INS_LOG('update.stuck', { st: st || '' }); window.__INS_UPDATING = false; showFix(); }   // при тихом повторе (wT) - не мешаем
    }, installing() ? CONFIRM_MS : 25000);
    clearTimeout(fixT);
    if (st === 'install' || st === 'install_confirm') fixT = setTimeout(showFix, CONFIRM_MS);
    // следующее нажатие «Обновить» - установщик в браузере (smartUpdate), надпись «Ошибка загрузки» остаётся
    if (st === 'error' && plat === 'desktop' && !['check', 'none'].includes(e.detail.msg)) { var eb = document.getElementById('upd-btn'); if (eb) eb.setAttribute('data-retry', '1'); }
  });

  document.getElementById('upd-btn').addEventListener('click', function () {
    if (this.getAttribute('data-again')) {   // повтор после зависания - снова внутри приложения
      this.removeAttribute('data-again'); var bs = this.querySelector('span'); if (bs) bs.textContent = 'ОБНОВИТЬ';
      if (window.INS_LOG) window.INS_LOG('update.retry', { tries: tries, plat: plat });
      dlMax = 0; progress(0, 'download');
      downloadAgain();
      armWatch(); return;
    }
    if (this.getAttribute('data-retry')) { this.removeAttribute('data-retry'); if (plat !== 'desktop') progress(100, 'install'); smartUpdate(); return; }
    try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('medium'); } catch (e) {}
    startDownload();
  });
  // Settings and the banner enter the same zero-byte state before native IPC.
  function startDownload() {
    if (downloading()) return true;
    dlMax = 0;
    progress(0, 'download');
    armWatch();
    try {
      if (N.installUpdate) N.installUpdate(); else N.checkUpdate();
      return true;
    } catch (e) {
      clearInterval(wT); wT = null;
      showDownloadRetry();
      return false;
    }
  }
  window.__insStartUpdate = startDownload;
  // 30.09 01:12 (владелец: «на Mac висит "Загружаем обновление 0%", загрузка не идёт»): раньше страховка включалась только после
  // первого события от приложения - если приложение молчит, 0% висел вечно. Теперь: 20 с без роста процента -> журнал
  // update.stuck и кнопка «ОБНОВИТЬ», которая сама выберет рабочий способ (на компьютере - установщик в браузере).
  var wT = null, wPct = -1, wAt = 0, tries = 0;
  function armWatch() {
    clearInterval(wT); wPct = -1; wAt = Date.now();
    wT = setInterval(function () {
      if (!bar.classList.contains('is-dl')) { clearInterval(wT); wT = null; return; }
      if (installing()) { wAt = Date.now(); return; }   // ждём подтверждения установки - это не «нет прогресса»
      if (dlMax > wPct) { wPct = dlMax; wAt = Date.now(); return; }
      if (plat === 'android' && Date.now() - wAt > 20000) {
        if (window.INS_LOG) window.INS_LOG('update.stuck', {st:'no_progress',pct:dlMax,plat:plat});
        showDownloadRetry();
        return;
      }
      if (Date.now() - wAt > 20000) {
        tries++;
        // 30.09 01:15 (владелец: «не пиши "не получилось", оставь как есть - пусть система сама пробует ещё»): тихий повтор
        // загрузки внутри приложения каждые 20 с без прогресса; надпись «Загружаем обновление» остаётся
        if (window.INS_LOG) window.INS_LOG('update.stuck', { st: 'no_progress', pct: dlMax, plat: plat, cur: cur, tries: tries });
        try { if (N.retryInstall && plat !== 'desktop') N.retryInstall(); else if (N.installUpdate) N.installUpdate(); else N.checkUpdate(); } catch (e) {}
        wAt = Date.now(); wPct = dlMax;
      }
    }, 2000);
  }
  window.addEventListener('ins:update-progress', function () { if (!wT && bar.classList.contains('is-dl')) armWatch(); });

  var logged = false;
  // 29.09: проверка версии - с токеном приложения: сервер узнаёт владельца и предлагает ему новую сборку первой (кандидата).
  // На Mac в режиме TUN запрос идёт с адреса нашего сервера - по адресу владельца не узнать, только по токену.
  var VH = {}; try { var tk0 = N.getToken && N.getToken(); if (tk0) VH['X-App-Token'] = tk0; } catch (e) {}
  function check() {
    if (plat === 'desktop') {
      fetch('/app/desktop/latest.json', { cache: 'no-cache', headers: VH }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (!logged && window.INS_LOG) { logged = true; window.INS_LOG('update.check', { cur: cur, remote: d && d.version, plat: plat, required: !!(d && d.required) }); } if (d && d.version && newer(d.version, cur)) show(d.version, d.notes, d.required === true); }).catch(function () {});
    } else {
      fetch('/app/version.json', { cache: 'no-cache', headers: VH }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (!logged && window.INS_LOG) { logged = true; window.INS_LOG('update.check', { cur: cur, remote: d && d.versionName, plat: plat }); } if (d && d.versionName && newer(d.versionName, cur)) show(d.versionName, d.notes); }).catch(function () {});
    }
  }
  window.addEventListener('ins:update', function (e) { show(e.detail && e.detail.version); });
  if (window.__INS_UPDATE) show(window.__INS_UPDATE);
  check();
  // проверяем раз в минуту (27.09, владелец; было 10 с), но только пока приложение на экране (в фоне - ни одного запроса)
  setInterval(function () { if (!document.hidden && !shown) check(); }, 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();
