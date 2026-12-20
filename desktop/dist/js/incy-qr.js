/* Personal subscription QR: generated locally, never sent to a QR service. */
(function () {
  'use strict';
  var sheet, generation = 0;
  function close() { generation++; sheet.classList.remove('is-open'); }
  function create() {
    if (sheet) return;
    sheet = document.createElement('div'); sheet.className = 'sheet'; sheet.style.zIndex = '10060';
    sheet.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card" role="dialog" aria-modal="true" aria-label="QR для Karing">' +
      '<span class="sheet-grip"></span><div class="sheet-title">QR ДЛЯ KARING</div>' +
      '<p class="sheet-text" data-note></p><div data-code style="display:flex;justify-content:center;margin:20px 0"></div>' +
      '<button type="button" class="gold-btn" data-copy>СКОПИРОВАТЬ ССЫЛКУ</button>' +
      '<button type="button" class="sheet-close">ЗАКРЫТЬ</button></div>';
    document.body.appendChild(sheet);
    sheet.querySelector('.sheet-bg').addEventListener('click', close);
    sheet.querySelector('.sheet-close').addEventListener('click', close);
  }
  function display(url) {
    var parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !/^\/sub\/[^/]+\/(?:incy|karing)$/.test(parsed.pathname)) throw new Error('invalid subscription');
    var client = /\/incy$/.test(parsed.pathname) ? 'INCY' : 'Karing';
    sheet.querySelector('.sheet-title').textContent = 'QR ДЛЯ ' + client;
    var q = window.qrcode(0, 'M'); q.addData(url); q.make();
    var n = q.getModuleCount(), size = n + 8, path = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z';
    var img = document.createElement('img'); img.alt = 'Личная подписка ' + client;
    img.style.cssText = 'width:280px;max-width:100%;height:auto;border:1px solid var(--gold,#e6c778);border-radius:12px';
    img.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges"><path fill="white" d="M0 0h' + size + 'v' + size + 'H0z"/><path fill="black" d="' + path + '"/></svg>');
    sheet.querySelector('[data-code]').replaceChildren(img);
    sheet.querySelector('[data-note]').textContent = 'В ' + client + ' нажмите «+» → сканировать QR. Это полная личная подписка. Не передавайте её другим людям.';
    var button = sheet.querySelector('[data-copy]'); button.hidden = false; button.disabled = false;
    button.onclick = function () {
      if (!navigator.clipboard || !navigator.clipboard.writeText) { sheet.querySelector('[data-note]').textContent = url; return; }
      navigator.clipboard.writeText(url).then(function () { button.textContent = 'ССЫЛКА СКОПИРОВАНА'; }, function () { sheet.querySelector('[data-note]').textContent = url; });
    };
  }
  window.insKaringQR = window.insIncyQR = function (url) {
    create(); var current = ++generation;
    sheet.classList.add('is-open'); sheet.querySelector('[data-code]').replaceChildren();
    var button = sheet.querySelector('[data-copy]'); button.hidden = true; button.textContent = 'СКОПИРОВАТЬ ССЫЛКУ'; button.onclick = null;
    sheet.querySelector('[data-note]').textContent = 'Загружаем личную подписку…';
    function show(value) { if (current === generation) display(value); }
    function failed() { if (current === generation) sheet.querySelector('[data-note]').textContent = 'Не удалось получить подписку. Закройте окно и попробуйте ещё раз.'; }
    if (url) { try { show(url); } catch (e) { failed(); } return; }
    var tg = window.Telegram && window.Telegram.WebApp;
    var headers = {}, native = window.InsellersNative;
    if (tg && tg.initData) headers['X-Telegram-Init-Data'] = tg.initData;
    else if (native && native.getToken) {
      try { var token = native.getToken(); if (token) headers['X-App-Token'] = token; } catch (e) {}
    }
    var controller = new AbortController(), timer = setTimeout(function () { controller.abort(); }, 10000);
    fetch('/api/karing-subscription', {headers: headers, cache: 'no-store', signal: controller.signal})
      .then(function (r) { if (!r.ok) throw new Error('subscription unavailable'); return r.json(); })
      .then(function (d) { show(d.url); }).catch(failed).finally(function () { clearTimeout(timer); });
  };
  var anchor = document.getElementById('st-proto');
  if (anchor) {
    var row = document.createElement('button'); row.type = 'button'; row.className = 'st-row'; row.id = 'st-karing-qr';
    row.style.cssText = 'width:100%;text-align:left;color:inherit';
    row.innerHTML = '<span class="st-txt"><b>QR для Karing</b><small>Полная личная подписка для подключения другого устройства</small></span><svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
    row.addEventListener('click', function () { window.insKaringQR(); });
    anchor.parentNode.insertBefore(row, anchor.nextSibling);
  }
})();
