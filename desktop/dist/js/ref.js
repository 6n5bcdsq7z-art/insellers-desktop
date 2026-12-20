(function () {
  'use strict';
  // «Пригласите друзей»: подарок в шапке → панель с реферальной ссылкой, бонусами и статистикой.
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var N = window.InsellersNative || null;
  var $ = function (id) { return document.getElementById(id); };
  var H = {}; if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  else if (N && N.getToken) { try { var t = N.getToken(); if (t) H['X-App-Token'] = t; } catch (e) {} }
  function haptic(k) { try { tg && tg.HapticFeedback && (k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light')); } catch (e) {} }
  function plural(n, a, b, c) { var m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function days(n) { return n + ' ' + plural(n, 'день', 'дня', 'дней'); }

  var btn = $('gift-btn'); if (!btn) return;
  var sh = document.createElement('div');
  sh.className = 'sheet sheet-ref';
  sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body" id="ref-body"></div></div>';
  document.body.appendChild(sh);
  sh.querySelector('.sheet-bg').addEventListener('click', function () { sh.classList.remove('is-open'); });

  var data = null, hist = null;
  // 29.09 (владелец): большой светящийся QR-код приглашения. Тёмные точки на светлом золоте - читается любой камерой
  // (ссылка с пометкой ?q=1 - в статистике видно, что пришли по коду)
  function qrSvg(url) {
    if (!window.qrcode) return '';
    try {
      var q = window.qrcode(0, 'H'); q.addData(url); q.make();
      var n = q.getModuleCount(), m = 2, sz = n + m * 2, r = '';
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) r += 'M' + (x + m) + ' ' + (y + m) + 'h1v1h-1z';
      return '<svg viewBox="0 0 ' + sz + ' ' + sz + '" shape-rendering="crispEdges"><defs><linearGradient id="rqG" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#000"/></linearGradient></defs>' +
        '<path d="' + r + '" fill="url(#rqG)"/></svg>';
    } catch (e) { return ''; }
  }
  var PLN = { ios: 'iPhone', android: 'Android', macos: 'Mac', windows: 'Windows', linux: 'Linux', tg: 'Telegram', other: '' };
  function when(ts) {
    var d = new Date(ts * 1000), n = new Date(), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    return d.toDateString() === n.toDateString() ? 'сегодня ' + hm : ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + ' ' + hm;
  }
  // 30.09 (владелец: «страница максимально грузанутая - по минимуму, но со стилем»): QR со ссылкой, одна кнопка, короткая
  // статистика одной строкой и последние 10 приглашений - один человек одной строкой
  function day(ts) { var d = new Date(ts * 1000); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function histHtml() {
    // 30.09 02:40 (владелец): только подключившиеся друзья - «28.09 · Алексей · МегаФон» (имя из Telegram, провайдер по адресу)
    if (hist && hist.friends) {
      var fr = hist.friends.slice(0, 10), t = '<div class="rf-sec">Подключились по Вашей ссылке</div>';
      if (!fr.length) return t + '<div class="rf-empty">Здесь появятся друзья, которые подключились 🙂</div>';
      return t + '<div class="rf-list">' + fr.map(function (f) {
        var nm = String(f.name || ''); try { nm = nm.normalize('NFKC'); } catch (e) {} nm = nm.trim();   // «𝑐ℎ𝑒𝑒𝑟𝑓𝑢𝑙» -> «cheerful» if (!/[A-Za-zА-Яа-яЁё]/.test(nm)) nm = 'Друг';
        return '<div class="rf-row rf-fr"><small>' + day(f.ts) + '</small><i>·</i><b>' + esc(nm) + '</b>' + (f.isp ? '<i>·</i><span>' + esc(f.isp) + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    }
    var ppl = (hist && (hist.people || hist.events)) || [];   // events - пока сервер не обновился
    var h = '<div class="rf-sec">Последние приглашения</div>';
    if (!ppl.length) return h + '<div class="rf-empty">Здесь появятся Ваши друзья 🙂</div>';
    return h + '<div class="rf-list">' + ppl.slice(0, 10).map(function (e) {
      var dev = PLN[e.p] || 'Друг', what = e.ev === 'click' ? 'скачал приложение' : (e.src === 'qr' ? 'открыл QR-код' : 'открыл ссылку');
      return '<div class="rf-row' + (e.ev === 'click' ? ' ok' : '') + '"><b>' + dev + '</b><span>' + what + '</span><small>' + when(e.ts) + '</small></div>';
    }).join('') + '</div>';
  }
  // 30.09 02:50 (владелец): объёмный знак - слои щита друг за другом дают толщину, видно, куда он поворачивается
  function logo3d() {
    var h = '<span class="rq-3d"><img class="rq-f" src="/img/pyramid.svg" alt=""><i class="rq-sh"></i>';
    for (var k = 1; k <= 5; k++) h += '<img class="rq-m" src="/img/pyramid.svg" alt="" style="transform:translateZ(' + (1.5 - k * 0.5).toFixed(1) + 'px)">';
    return h + '<img class="rq-b" src="/img/pyramid.svg" alt=""></span>';
  }
  function statsHtml(d, vis) {
    return '<span><b>' + vis + '</b> ' + plural(vis, 'перешёл', 'перешли', 'перешли') + '</span><i></i>' +
      '<span><b>' + d.invited + '</b> ' + plural(d.invited, 'подключился', 'подключились', 'подключились') + '</span><i></i>' +
      '<span><b>+' + d.days + '</b> ' + plural(d.days, 'день', 'дня', 'дней') + ' Вам</span>';
  }
  // 30.09 (владелец: «пусть QR не съезжает»): при свежих данных QR не перерисовываем - меняем только цифры и список
  var shownLink = '';
  function render() {
    var d = data || { link: '', bonus_you: 3, bonus_friend: 3, invited: 0, paid: 0, days: 0 };
    var vis = hist ? hist.visits : 0;
    if (d.link && d.link === shownLink && $('ref-qr') && $('rf-stats')) {
      $('rf-stats').innerHTML = statsHtml(d, vis); $('rf-hist').innerHTML = histHtml(); return;
    }
    shownLink = d.link || '';
    $('ref-body').innerHTML =
      '<div class="sheet-title">РЕКОМЕНДУЙТЕ НАС</div>' +
      '<p class="rf-lead"><b><span>Дадим +' + days(d.bonus_you) + ' Вам и другу</span> 🎁</b></p>' +
      '<div class="rf-card">' +
        (d.link ? '<div class="ref-qr rf-qr" id="ref-qr">' + qrSvg(d.link + '?q=1') + '<span class="rq-logo">' + logo3d() + '</span></div>' : '<div class="rf-qr-ph"></div>') +
        '<button type="button" class="rf-link" id="ref-copy"><span id="ref-url">' + (d.link ? d.link.replace('https://', '') : 'загружаем…') + '</span>' +
          '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0014.5 4h-9A1.5 1.5 0 004 5.5v9A1.5 1.5 0 005.5 16H8"/></svg></button>' +
      '</div>' +
      '<button class="gold-btn rf-share" id="ref-share" type="button"><span class="rs-ico"><svg viewBox="0 0 24 24"><path d="M4 12.5l15-7-4.5 15-3.2-6.3z"/><path d="M11.3 14.2L19 5.5"/></svg></span><span class="rf-share-t">ПОДЕЛИТЬСЯ</span></button>' +
      '<div class="rf-stats" id="rf-stats">' + statsHtml(d, vis) + '</div>' +
      '<div id="rf-hist">' + histHtml() + '</div>' +
      '<button type="button" class="rf-gift" id="gift-open">🎁 Подарить подписку <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>' +
      '<button type="button" class="rf-gift" id="time-gift-open">🎁 Подарить время <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>';
    $('time-gift-open').onclick = function () { haptic('light'); sh.classList.remove('is-open'); document.dispatchEvent(new CustomEvent('ins:time-gift')); };
    $('gift-open').onclick = function () { haptic('light'); openGift(); };
    var link = d.link;
    $('ref-copy').onclick = function () {
      if (!link) return;
      haptic('light');
      var u = $('ref-url'), done = function () { $('ref-copy').classList.add('is-ok'); u.textContent = 'Ссылка скопирована ✓';
        setTimeout(function () { var b = $('ref-copy'), x = $('ref-url'); if (b) b.classList.remove('is-ok'); if (x) x.textContent = link.replace('https://', ''); }, 1600); };
      try { navigator.clipboard.writeText(link).then(done, function () { fallback(); done(); }); } catch (e) { fallback(); done(); }
      function fallback() { var ta = document.createElement('textarea'); ta.value = link; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (x) {} ta.remove(); }
    };
    $('ref-share').onclick = function () { if (link) { haptic('medium'); openShare(link, d); } };
  }
  /* ---------- поделиться: Telegram, WhatsApp, VK, Instagram, другое ---------- */
  function shareText(link, d) {
    if (d.gift) return 'Дарю тебе ' + days(d.bonus_friend) + ' INSELLERS VPN 🎁\nОткрой ссылку - доступ включится сразу, ничего платить не нужно:\n' + link;
    return 'Привет! Хочу посоветовать тебе реально крутой VPN! Работает стабильно, включается одной кнопкой.\n\n' +
      'По моей ссылке +' + days(d.bonus_friend) + ' бесплатно тебе и мне 👇\n' + link;
  }
  function go(url) {
    if (tg && tg.openLink && tg.initData) tg.openLink(url);
    else if (N && N.openExternal) N.openExternal(url); else window.open(url, '_blank');
  }
  function copy(txt) {
    try { navigator.clipboard.writeText(txt); return; } catch (e) {}
    var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (x) {} ta.remove();
  }
  var ICONS = {
    tg: '<svg viewBox="0 0 24 24"><path d="M21 4.5L2.8 11.3c-.9.4-.9 1.6.1 1.9l4.6 1.4 1.8 5.4c.3.8 1.3 1 1.9.4l2.6-2.5 4.6 3.4c.7.5 1.7.1 1.9-.8L23 5.9c.2-1.1-.9-1.9-2-1.4zM9.6 14.2l8.7-7.7-10.6 6.6"/></svg>',
    wa: '<svg viewBox="0 0 24 24"><path d="M4.5 19.5l1.2-4a8 8 0 113.1 3zM9 8.5c.2-.6.5-.6.8-.6h.5c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .4-.1.6l-.5.6c-.1.1-.2.3 0 .5.6 1 1.4 1.8 2.5 2.4.2.1.4.1.5-.1l.6-.7c.2-.2.4-.2.6-.1l1.6.8c.2.1.4.2.4.4 0 .6-.3 1.4-1 1.7-.7.3-1.6.4-3.1-.3-2-.9-3.4-2.8-3.8-3.5-.4-.7-.6-1.9-.2-3.1z"/></svg>',
    vk: '<svg viewBox="0 0 24 24"><path d="M3 7.5h3c.4 2.6 1.6 4.8 3.2 5.5V7.5h2.8v3.2c1.6-.2 3-2 3.6-3.2h2.8c-.5 2-2.1 3.8-3.2 4.5 1.1.6 3 2.1 3.7 4.6h-3.1c-.6-1.6-2-2.9-3.8-3.1v3.1h-.4C7 16.6 3.4 13 3 7.5z"/></svg>',
    ig: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".9"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0014.5 4h-9A1.5 1.5 0 004 5.5v9A1.5 1.5 0 005.5 16H8"/></svg>'
  };
  function openShare(link, d) {
    var txt = shareText(link, d), enc = encodeURIComponent(txt);
    var items = [
      ['tg', 'Telegram', function () {
        var u = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(txt.replace('\n' + link, ''));
        if (tg && tg.openTelegramLink && tg.initData) tg.openTelegramLink(u); else go(u);
      }],
      ['wa', 'WhatsApp', function () { go('https://wa.me/?text=' + enc); }],
      ['vk', 'ВКонтакте', function () { go('https://vk.com/share.php?url=' + encodeURIComponent(link) + '&comment=' + enc); }],
      ['ig', 'Instagram', function () { copy(txt); toast('Текст скопирован - вставьте его в сообщение'); setTimeout(function () { go('https://www.instagram.com/direct/inbox/'); }, 700); }],
      ['copy', 'Скопировать', function () { copy(txt); toast('Приглашение скопировано'); }],
      ['more', 'Другое', function () {
        if (N && N.shareText) { N.shareText(txt); return; }
        if (navigator.share) { navigator.share({ text: txt }).catch(function () {}); return; }
        copy(txt); toast('Приглашение скопировано');
      }]
    ];
    var ov = document.createElement('div');
    ov.className = 'share-ov';
    // 30.09 02:55 (владелец: «оформление отличается от остального»): как все окна - полоска, заголовок, тихий текст, строка значков
    ov.innerHTML = '<div class="share-card"><span class="sheet-grip"></span><div class="sheet-title share-t">ПОДЕЛИТЬСЯ</div><div class="share-prev"></div><div class="share-grid"></div><button type="button" class="share-x">Закрыть</button></div>';
    ov.querySelector('.share-prev').textContent = txt;
    var grid = ov.querySelector('.share-grid');
    items.forEach(function (it) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'share-i share-' + it[0];
      b.innerHTML = '<span class="share-ic">' + ICONS[it[0]] + '</span><small>' + it[1] + '</small>';
      b.onclick = function () { haptic('light'); if (window.INS_LOG) window.INS_LOG('ref.share', it[0]); it[2](); };
      grid.appendChild(b);
    });
    ov.querySelector('.share-x').onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    function close() { ov.classList.remove('is-on'); setTimeout(function () { ov.remove(); }, 300); }
    document.body.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add('is-on'); });
  }
  function toast(t) {
    var el = document.createElement('div'); el.className = 'share-toast'; el.textContent = t; document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('is-on'); });
    setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { el.remove(); }, 300); }, 2000);
  }

  /* ---------- подарить подписку ---------- */
  var STAR = '<svg class="star" viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z"/></svg>';
  var gTariffs = null, gPick = null, gPoll = null, gCrypto = false, gM = 'stars';
  function openGift() {
    $('ref-body').innerHTML = '<div class="sheet-title">ПОДАРИТЬ ПОДПИСКУ</div><div class="tf-loading"><span></span><span></span><span></span></div>';
    Promise.all([
      gTariffs ? Promise.resolve({ tariffs: gTariffs, crypto: gCrypto }) : fetch('/api/tariffs', { headers: H, cache: 'no-store' }).then(function (r) { return r.json(); }),
      fetch('/api/gift/mine', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : { gifts: [] }; }).catch(function () { return { gifts: [] }; })
    ]).then(function (v) { gTariffs = v[0].tariffs || []; gCrypto = !!v[0].crypto; renderGift(v[1].gifts || []); })
      .catch(function () { $('ref-body').innerHTML = '<div class="sheet-title">ПОДАРИТЬ ПОДПИСКУ</div><p class="sheet-text">Не удалось загрузить. Попробуйте ещё раз.</p>'; });
  }
  // 30.09 (владелец): подарок можно оплатить и криптой - как на экране покупки: вкладки «Звёзды / Крипта»
  function renderGift(mine) {
    var cr = gCrypto && gM === 'crypto';
    var list = cr ? gTariffs.filter(function (t) { return t.usd; }) : gTariffs;
    if ((!gPick || list.indexOf(gPick) < 0) && list.length) gPick = list[list.length - 1];
    var h = '<button type="button" class="gift-back" id="gift-back">‹ Назад</button>' +
      '<div class="sheet-title">ПОДАРИТЬ ПОДПИСКУ</div>';
    if (gCrypto) h += '<div class="pm-tabs" data-m="' + (cr ? 'crypto' : 'stars') + '"><i class="pm-ind"></i>' +
      '<button type="button" class="pm' + (!cr ? ' is-on' : '') + '" data-m="stars">' + STAR + '<span>Звёзды</span></button>' +
      '<button type="button" class="pm' + (cr ? ' is-on' : '') + '" data-m="crypto"><svg viewBox="0 0 24 24" class="pm-c"><path d="M12 2.5l8.5 4.9v9.2L12 21.5l-8.5-4.9V7.4z"/><path d="M9 9h6M12 9v7"/></svg><span>Крипта</span></button></div>';
    h += '<p class="sheet-text">' + (cr ? 'Оплатите в @CryptoBot (USDT, TON, TRX или USDC)' : 'Оплатите звёздами') + ' - Вы получите ссылку-подарок. Друг откроет её в Telegram, и доступ включится у него сразу.</p><div class="tf-list">';
    list.forEach(function (t) {
      var i = gTariffs.indexOf(t);
      h += '<button type="button" class="tf' + (t === gPick ? ' is-on' : '') + '" data-i="' + i + '"><span class="tf-l"><b>' + days(t.days) + '</b><small>в подарок</small></span><span class="tf-r">' +
        (cr ? '$' + String(t.usd).replace('.', ',') : t.stars + STAR) + '</span></button>';
    });
    h += '</div><button class="gold-btn tf-pay" id="gift-pay" type="button"><span>ОПЛАТИТЬ ПОДАРОК</span></button>';
    if (mine.length) {
      h += '<div class="st-sec ref-more">МОИ ПОДАРКИ</div><div class="st-group">';
      mine.forEach(function (g) {
        var st = g.status === 'redeemed' ? 'получен' : 'ждёт получателя';
        h += '<div class="st-row"><div class="st-txt"><b>' + days(g.days) + '</b><small>' + st + '</small></div>' +
          (g.link ? '<button type="button" class="gift-send" data-l="' + g.link + '" data-d="' + g.days + '">ОТПРАВИТЬ</button>' : '<span class="st-soon">✓</span>') + '</div>';
      });
      h += '</div>';
    }
    $('ref-body').innerHTML = h;
    $('gift-back').onclick = function () { render(); };
    Array.prototype.forEach.call($('ref-body').querySelectorAll('.tf'), function (b) {
      b.onclick = function () { haptic('light'); gPick = gTariffs[+b.getAttribute('data-i')]; renderGift(mine); };
    });
    Array.prototype.forEach.call($('ref-body').querySelectorAll('.gift-send'), function (b) {
      b.onclick = function () { shareGift(b.getAttribute('data-l'), +b.getAttribute('data-d')); };
    });
    $('gift-pay').onclick = cr ? payGiftCrypto : payGift;
    Array.prototype.forEach.call($('ref-body').querySelectorAll('.pm'), function (b) {
      b.onclick = function () { var m = b.getAttribute('data-m'); if (m === gM) return; haptic('light'); gM = m; renderGift(mine); };
    });
  }
  function payGiftCrypto() {
    if (!gPick) return;
    var b = $('gift-pay'); b.disabled = true; b.querySelector('span').textContent = 'СОЗДАЁМ СЧЁТ…';
    fetch('/api/gift/crypto', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ days: gPick.days }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        if (window.INS_LOG) window.INS_LOG('gift.crypto', gPick.days);
        var open = function () { if (tg && tg.initData) { if (/^https:\/\/t\.me\//.test(d.pay_url) && tg.openTelegramLink) tg.openTelegramLink(d.pay_url); else tg.openLink(d.pay_url); } else go(d.pay_url); };
        open();
        waitPaid(d.code, 'Счёт на $' + String(d.usd).replace('.', ',') + ' открыт в @CryptoBot. Оплатите его - здесь появится ссылка-подарок для друга.', open);
      })
      .catch(function () { b.disabled = false; b.querySelector('span').textContent = 'ОШИБКА - ЕЩЁ РАЗ'; });
  }
  function payGift() {
    if (!gPick) return;
    var b = $('gift-pay'); b.disabled = true; b.querySelector('span').textContent = 'СОЗДАЁМ СЧЁТ…';
    fetch('/api/gift/invoice', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ days: gPick.days }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        if (window.INS_LOG) window.INS_LOG('gift.invoice', gPick.days);
        if (tg && tg.openInvoice && (tg.initData || window.INS_WK)) tg.openInvoice(d.link, function (st) { if (st === 'paid') waitPaid(d.code); else openGift(); });
        else { if (N && N.openExternal) N.openExternal(d.link); else window.open(d.link, '_blank'); waitPaid(d.code); }
      })
      .catch(function () { b.disabled = false; b.querySelector('span').textContent = 'ОШИБКА - ЕЩЁ РАЗ'; });
  }
  function waitPaid(code, txt, reopen) {
    $('ref-body').innerHTML = '<div class="sheet-title">ПОДАРОК</div><p class="sheet-text">' + (txt || 'Ждём подтверждения оплаты…') + '</p><div class="tf-loading"><span></span><span></span><span></span></div>' +
      (reopen ? '<button class="gold-btn" id="gift-reopen" type="button"><span>ОТКРЫТЬ СЧЁТ ЕЩЁ РАЗ</span></button><button class="ad-buy" id="gift-cancel" type="button">Выбрать другой способ</button>' : '');
    if (reopen) { $('gift-reopen').onclick = reopen; $('gift-cancel').onclick = function () { clearInterval(gPoll); openGift(); }; }
    var n = 0, max = reopen ? 240 : 60; clearInterval(gPoll);
    gPoll = setInterval(function () {
      if (++n > max) { clearInterval(gPoll); openGift(); return; }
      fetch('/api/gift/status?code=' + encodeURIComponent(code), { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (d && d.status === 'paid' && d.link) { clearInterval(gPoll); giftReady(d.link, d.days); } }).catch(function () {});
    }, 3000);
  }
  function giftReady(link, d) {
    haptic('ok');
    $('ref-body').innerHTML = '<div class="gift-ready"><svg viewBox="0 0 48 48" class="gift-svg big"><rect x="9" y="22" width="30" height="20" rx="1.5" fill="#0b0906" stroke="url(#giftG)" stroke-width="1.8"/><path d="M24 22v20" stroke="url(#giftG)" stroke-width="3.2"/><g class="gift-lid"><rect x="7" y="16" width="34" height="7" rx="1.5" fill="#15110a" stroke="url(#giftG)" stroke-width="1.8"/><path d="M24 16v7" stroke="url(#giftG)" stroke-width="3.2"/><path d="M24 16c-3-6-10-8-11-4s6 4 11 4zM24 16c3-6 10-8 11-4s-6 4-11 4z" fill="none" stroke="url(#giftG)" stroke-width="1.6"/></g></svg></div>' +
      '<div class="sheet-title">ПОДАРОК ГОТОВ</div><p class="sheet-text">' + days(d) + ' INSELLERS VPN. Отправьте ссылку другу - доступ включится у него, как только он её откроет.</p>' +
      '<button class="gold-btn" id="gift-share" type="button"><span>ОТПРАВИТЬ ДРУГУ</span></button>' +
      '<button class="ad-buy" id="gift-done" type="button">Готово</button>';
    $('gift-share').onclick = function () { shareGift(link, d); };
    $('gift-done').onclick = function () { openGift(); };
  }
  function shareGift(link, d) {
    haptic('medium');
    openShare(link, { bonus_friend: d, gift: true });
  }

  function open() {
    haptic('light'); btn.classList.add('is-seen');
    try { localStorage.setItem('ins_gift_seen', '1'); } catch (e) {}
    // 29.09 (владелец: окно «мигало»): рисуем один раз, а по свежим данным перерисовываем, только если что-то изменилось
    render(); sh.classList.add('is-open');
    function fresh() { if (sh.classList.contains('is-open') && !$('gift-back')) render(); }
    fetch('/api/referral', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && JSON.stringify(d) !== JSON.stringify(data)) { data = d; fresh(); } }).catch(function () {});
    fetch('/api/referral/history', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && JSON.stringify(d) !== JSON.stringify(hist)) { hist = d; fresh(); } }).catch(function () {});
    if (window.INS_LOG) window.INS_LOG('ref.open');
  }
  // 30.09 02:43 (владелец): знак - снова просто медленный оборот по кругу (CSS rqturn), случайные обороты убраны
  // 30.09 02:46 (владелец): свечение вокруг QR убрано совсем
  btn.addEventListener('click', open);
  document.addEventListener('ins:ref', open);
  // пришли со страницы скачивания «Получить свою ссылку» (t.me/insellers_vpn_bot?startapp=invite)
  try { if (window.insStart && window.insStart() === 'invite') setTimeout(open, 700); } catch (e) {}
  // 29.09: луч QR-кода бегает случайно - новая точка через 0,5-2,5 с, скорость каждый раз своя
  (function scan() {
    var r = btn.querySelector('.qr-scan');
    if (r && !document.hidden) {
      var y = Math.round(Math.random() * 38), d = (0.35 + Math.random() * 1.4).toFixed(2);
      r.style.setProperty('--qd', d + 's'); r.style.transform = 'translateY(' + y + 'px)';
    }
    setTimeout(scan, 500 + Math.random() * 2000);
  })();
  // показываем подарок, только когда программа включена на сервере (пока - превью для владельца)
  btn.style.visibility = 'hidden';
  fetch('/api/referral', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (d && d.enabled) {
        data = d; btn.style.visibility = '';
        fetch('/api/referral/history', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (h) { if (h) hist = h; }).catch(function () {});
      }
    }).catch(function () {});
  try { if (localStorage.getItem('ins_gift_seen') === '1') btn.classList.add('is-seen'); } catch (e) {}
})();
