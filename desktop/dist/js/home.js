(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  var H = {}; if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  var NATIVE = window.InsellersNative || null;
  if (!(tg && tg.initData) && NATIVE && NATIVE.getToken) { try { var _t = NATIVE.getToken(); if (_t) H['X-App-Token'] = _t; } catch (e) {} }
  function haptic(k) { try { if (!tg || !tg.HapticFeedback) return; k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }
  var STAR = '<svg class="star" viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z"/></svg>';
  var MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  function plural(n, a, b, c) { var m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); }
  function days(n) { return n + ' ' + plural(n, 'день', 'дня', 'дней'); }
  // 02.10 (владелец): строка подписки - только изменившиеся узлы, цифры перетекают (smooth.js)
  function putLine(el, html) { if (el.__h === html) return; el.__h = html; if (window.insMorph) window.insMorph(el, html); else el.innerHTML = html; }
  function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }

  /* ---------- общая панель ---------- */
  function makeSheet(cls) {
    var el = document.createElement('div');
    el.className = 'sheet ' + (cls || '');
    el.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body"></div></div>';
    document.body.appendChild(el);
    el.querySelector('.sheet-bg').addEventListener('click', function () { el.classList.remove('is-open'); });
    return { el: el, body: el.querySelector('.sheet-body'),
      open: function () {
        if (el.classList.contains('is-open')) return;          // уже открыто — не «мигаем»
        el.classList.add('is-open', 'enter'); clearTimeout(el._et);
        el._et = setTimeout(function () { el.classList.remove('enter'); }, 900);
      },
      close: function () { el.classList.remove('is-open', 'enter'); } };
  }

  /* ---------- данные ---------- */
  var me = null;
  function loadMe() {
    var p = window.__insMe;                       // первый раз - ответ, который уже запросил app.js
    window.__insMe = null;
    if (!p && window.__insLoadMe) p = window.__insLoadMe();
    if (!p) return Promise.resolve(null);
    return p.then(function (d) {
      if (window.__insMeIsCurrent && !window.__insMeIsCurrent(p)) return null;
      me = d; renderSub(); renderDevCount(); return d;
    })
      .catch(function () { return null; });
  }

  /* ---------- строка подписки на главной ---------- */
  var line = $('sub-line');
  function renderSub() {
    var s = me && me.subscription;
    if (!s) { line.hidden = true; return; }
    line.hidden = false;
    line.className = 'sub-line';
    if (s.is_active && !s.expires_at) { putLine(line, '<span>Подписка бессрочная</span>'); return; }
    if (!s.is_active) {
      line.classList.add('is-off');
      putLine(line, '<span>Все сайты · до 100 КБ/с</span><b>Убрать лимит</b>'); return;
    }
    // 29.09 (владелец: смотреть рекламу можно часто): у бесплатных, пока идёт время за ролик, строка ведёт не на оплату,
    // а к ещё одному ролику - «+30 мин за ролик» в любой момент (минуты прибавляются к остатку)
    if (window.__insAdsOn && s.days_left <= 1) {
      var left = window.__insAdUntil ? Math.max(0, Math.round((window.__insAdUntil * 1000 - Date.now()) / 60000)) : 0;
      line.classList.add('is-free');
      putLine(line, '<span>' + (left ? 'Бесплатно ещё ' + left + ' мин' : 'Бесплатный доступ') + '</span><b>+' + ((window.__insAdMinutes || 30)) + ' мин за ролик</b>');
      return;
    }
    var d = s.expires_at.split('-'), date = (+d[2]) + ' ' + MON[+d[1] - 1] + ' ' + d[0];
    if (s.days_left <= 5) {
      line.classList.add('is-warn');
      putLine(line, '<span>Осталось ' + days(s.days_left) + '</span><b>Продлить</b>'); return;
    }
    putLine(line, '<span>Подписка до ' + date + '</span><i>' + s.days_left + ' дн.</i><b>Продлить</b>');
  }
  line.addEventListener('click', function () {
    if (line.classList.contains('is-free') || line.classList.contains('is-off') && window.__insAdsOn) { document.dispatchEvent(new CustomEvent('ins:access')); return; }
    openTariffs();
  });
  window.__insRenderSub = function () { try { renderSub(); } catch (e) {} };
  document.addEventListener('ins:tariffs', function (e) {
    if (e && e.detail && e.detail.method) { method = e.detail.method; if (method === 'crypto') auto = false; }
    openTariffs();
  });

  /* ---------- «Как получить доступ»: три пути для тех, у кого нет подписки ---------- */
  var ash = makeSheet('sheet-access');
  function adMin() { var m = window.__insAdMinutes || 30; return m >= 60 && m % 60 === 0 ? (m / 60) + ' ч' : m + ' минут'; }
  function openAccess(again) {
    haptic('light');
    var ads = !!window.__insAdsOn;
    if (!ads && !again && window.__insAdsRefresh) {   // реклама была выключена - вдруг уже доступна: перечитываем и открываем заново
      window.__insAdsRefresh().then(function () { if (ash.el && ash.el.classList.contains('is-open')) openAccess(true); });
    }
    var ICO = {
      play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
      gift: '<svg viewBox="0 0 24 24"><rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v8h14v-8M12 8.5v12M12 8.5C10 4 6.5 5 7.5 7c.6 1.2 4.5 1.5 4.5 1.5zM12 8.5c2-4.5 5.5-3.5 4.5-1.5-.6 1.2-4.5 1.5-4.5 1.5z"/></svg>',
      crown: '<svg viewBox="0 0 24 24"><path d="M3.5 8l4.5 4 4-7 4 7 4.5-4-2 10.5h-13z"/><path d="M6.5 21h11"/></svg>'
    };
    var FEAT = ['Без рекламы на срок подписки', 'Безлимитный трафик без нашего ограничения скорости', 'До 5 устройств: телефон, компьютер, планшет',
      'Автовыбор самого стабильного подключения', 'Российские сервисы и банки работают напрямую', 'Блокировка рекламы и защита от мошеннических сайтов', 'Поддержка в Telegram'];
    var paidNow = !!window.__insAdsPaid;
    ash.body.innerHTML = '<div class="sheet-title">' + (paidNow ? 'ПРОДЛИТЬ ДОСТУП' : 'КАК ПОЛУЧИТЬ ДОСТУП') + '</div>' +
      '<p class="sheet-text">' + (paidNow ? 'Добавьте дни к подписке - пригласите друга или продлите оплату.' : 'Все сайты уже доступны до 100 КБ/с. Выберите способ получить время без нашего ограничения скорости.') + '</p>' +
      '<div class="acc-list">' +
      '<div class="acc' + (ads ? '' : ' is-off') + '"' + (window.__insAdsPaid ? ' hidden' : '') + '><div class="acc-h"><span class="acc-i">' + ICO.play + '</span><b>Скорость за рекламу</b><em>бесплатно</em></div>' +
        '<p>Посмотрите короткий ролик - получите время без нашего ограничения скорости: ' + adMin() + '. Можно повторять сколько угодно.</p>' +
        '<button type="button" class="acc-btn" id="acc-ads"' + (ads ? '' : ' disabled') + '>' + (ads ? 'СМОТРЕТЬ РОЛИК' : again ? 'СЕЙЧАС НЕДОСТУПНО' : 'ЗАГРУЖАЕМ…') + '</button></div>' +
      '<div class="acc"><div class="acc-h"><span class="acc-i">' + ICO.gift + '</span><b>Пригласите друга</b><em>+3 дня</em></div>' +
        '<p>Отправьте другу ссылку. Как только он впервые подключится к VPN, Вы оба получите по 3 дня. За каждого друга - ещё по 3 дня.</p>' +
        '<button type="button" class="acc-btn" id="acc-ref">ПРИГЛАСИТЬ ДРУГА</button></div>' +
      '<div class="acc acc-pro"><div class="acc-h"><span class="acc-i">' + ICO.crown + '</span><b>Полный доступ</b><em>от 6 ⭐ / $0,12 в день</em></div>' +
        '<ul>' + FEAT.map(function (f) { return '<li>' + f + '</li>'; }).join('') + '</ul>' +
        '<p class="acc-pay-t">Оплатите удобным способом - доступ включится сразу:</p>' +
        '<div class="acc-pay2">' +
          '<button type="button" class="gold-btn" id="acc-pay"><span>⭐ ЗВЁЗДАМИ</span></button>' +
          '<button type="button" class="gold-btn acc-crypto" id="acc-crypto"><span>💎 КРИПТОЙ</span></button>' +
        '</div>' +
        '<p class="acc-pay-n">Звёзды Telegram - оплата прямо в приложении. Крипта - USDT, TON, TRX или USDC через @CryptoBot.</p></div>' +
      '</div>';
    var go = function (ev) { ash.close(); setTimeout(function () { document.dispatchEvent(new CustomEvent(ev)); }, 250); };
    if (ads) $('acc-ads').addEventListener('click', function () { if (window.INS_LOG) window.INS_LOG('access.pick', 'ads'); go('ins:freehour'); });
    $('acc-ref').addEventListener('click', function () { if (window.INS_LOG) window.INS_LOG('access.pick', 'ref'); go('ins:ref'); });
    var pay = function (m) { if (window.INS_LOG) window.INS_LOG('access.pick', 'pay_' + m); ash.close(); setTimeout(function () { document.dispatchEvent(new CustomEvent('ins:tariffs', { detail: { method: m } })); }, 250); };
    $('acc-pay').addEventListener('click', function () { pay('stars'); });
    $('acc-crypto').addEventListener('click', function () { pay('crypto'); });
    ash.open();
  }
  document.addEventListener('ins:access', function () { openAccess(); });
  document.addEventListener('ins:me-updated', function () { if (window.__insMe) loadMe(); });   // 26.09: строка срока - сразу за app.js

  /* ---------- тарифы и оплата ---------- */
  var tsh = makeSheet('sheet-tariffs'), tariffs = null, pick = null, auto = false, payInfo = {}, method = 'stars', cPoll = null;
  // звезда в карточке партнёра тихонько «плавает» — без вспышек
  setInterval(function () {
    var st = document.querySelector('.sheet.is-open .tf-shop-star'); if (!st) return;
    var a = (Math.random() * 2 - 1), b2 = (Math.random() * 2 - 1);
    st.style.transform = 'translate(' + (a * 2).toFixed(1) + 'px,' + (b2 * 1.5).toFixed(1) + 'px) rotate(' + Math.round(a * 12) + 'deg) scale(' + (1.02 + Math.random() * .06).toFixed(2) + ')';
  }, 2600);
  function openOut(url) {
    if (tg && tg.initData) { if (/^https:\/\/t\.me\//.test(url) && tg.openTelegramLink) tg.openTelegramLink(url); else tg.openLink(url); }
    else if (NATIVE && NATIVE.openExternal) NATIVE.openExternal(url); else window.open(url, '_blank');
  }
  function perDay(t) { return t.stars / t.days; }
  function renderTariffs() {
    if (!tariffs || !tariffs.length) {
      tsh.body.innerHTML = '<div class="sheet-title">ТАРИФЫ</div><p class="sheet-text">Не удалось загрузить тарифы. Попробуйте ещё раз.</p>';
      return;
    }
    var best = tariffs.reduce(function (a, b) { return perDay(b) < perDay(a) ? b : a; });
    var base = tariffs.reduce(function (a, b) { return perDay(b) > perDay(a) ? b : a; });
    if (!pick) pick = best;
    var crypto = method === 'crypto';
    var list = crypto ? tariffs.filter(function (t) { return t.usd; }) : tariffs;
    if (crypto && list.indexOf(pick) < 0) pick = list[list.length - 1];
    var h = '<div class="sheet-title">ПРОДЛЕНИЕ</div>';
    if (payInfo.crypto) {
      h += '<div class="pm-tabs"><button type="button" class="pm' + (!crypto ? ' is-on' : '') + '" data-m="stars">' + STAR + '<span>Звёзды</span></button>' +
        '<i class="pm-ind"></i><button type="button" class="pm' + (crypto ? ' is-on' : '') + '" data-m="crypto"><svg viewBox="0 0 24 24" class="pm-c"><path d="M12 2.5l8.5 4.9v9.2L12 21.5l-8.5-4.9V7.4z"/><path d="M9 9h6M12 9v7"/></svg><span>Крипта</span></button></div>';
    }
    h += '<div class="tf-swap-zone"><p class="sheet-text">' + (crypto ? 'USDT, TON, TRX или USDC через @CryptoBot. Дни начислятся сразу после оплаты.' : 'Оплата Telegram Stars - прямо здесь, без перехода в бота.') + '</p><div class="tf-list">';
    list.forEach(function (t) {
      var i = tariffs.indexOf(t);
      var save = Math.round((1 - perDay(t) / perDay(base)) * 100);
      var right = crypto ? '$' + String(t.usd).replace('.', ',') : t.stars + STAR;
      var sub = crypto ? '$' + (Math.round(t.usd / t.days * 100) / 100).toString().replace('.', ',') + ' в день' : (Math.round(perDay(t) * 10) / 10).toString().replace('.', ',') + ' ⭐ в день';
      if (crypto) {  // экономия в крипте - относительно самого дорогого за день крипто-тарифа
        var cb = list.reduce(function (a, b) { return b.usd / b.days > a.usd / a.days ? b : a; });
        save = Math.round((1 - (t.usd / t.days) / (cb.usd / cb.days)) * 100);
      }
      h += '<button type="button" class="tf' + (t === pick ? ' is-on' : '') + (t === best ? ' is-best' : '') + '" data-i="' + i + '">' +
        (t === best ? '<em class="tf-badge">ВЫГОДНО' + (save > 0 ? ' −' + save + '%' : '') + '</em>'
          : (save >= 5 ? '<em class="tf-badge tf-save">ЭКОНОМИЯ −' + save + '%</em>' : '')) +
        '<span class="tf-l"><b>' + days(t.days) + '</b><small>' + sub + '</small></span>' +
        '<span class="tf-r">' + right + '</span></button>';
    });
    h += '</div>';
    if (!crypto && payInfo.stars_shop && payInfo.stars_shop.url) {
      h += '<button type="button" class="tf-shop" id="tf-shop"><span class="tf-shop-i"><span class="tf-shop-star">' + STAR + '</span><i class="sp s1"></i><i class="sp s2"></i><i class="sp s3"></i></span><span class="tf-shop-t"><b>Купить звёзды дешевле <em class="tf-shop-save">до −33%</em></b><small>У нашего партнёра звёзды дешевле, чем в Telegram. Купите их и вернитесь сюда - оплата в одно касание</small></span><svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>';
    }
    if (!crypto && pick.recurring) {
      h += '<div class="tf-auto' + (auto ? ' is-on' : '') + '" id="tf-auto"><span class="tf-auto-t"><b>Автопродление</b><small>Списание раз в 30 дней, отключить можно в любой момент в настройках Telegram</small></span><span class="st-tog' + (auto ? ' is-on' : '') + '"><i></i></span></div>';
    }
    if (!crypto && payInfo.stars_shop && payInfo.stars_shop.url) {
      h += '<button type="button" class="tf-lack" id="tf-lack">Не хватает звёзд? <b>Купите дешевле у партнёра</b></button>';
    }
    h += '<button class="gold-btn tf-pay" id="tf-pay" type="button"><svg class="btn-run" preserveAspectRatio="none" aria-hidden="true"><rect x="1" y="1" rx="3" ry="3" pathLength="100"/></svg><span>ОПЛАТИТЬ ' + (crypto ? '$' + String(pick.usd).replace('.', ',') : pick.stars + ' ⭐') + '</span></button>' +
      '<p class="tf-note">Ключ продлится автоматически. Срок на главной обновится в течение пары минут.</p></div>';
    tsh.body.innerHTML = h;
    var tabs = tsh.body.querySelector('.pm-tabs'); if (tabs) tabs.setAttribute('data-m', method);
    Array.prototype.forEach.call(tsh.body.querySelectorAll('.tf'), function (b) {
      b.addEventListener('click', function () { haptic('light'); pick = tariffs[+b.getAttribute('data-i')]; if (!pick.recurring) auto = false; renderTariffs(); });
    });
    var a = $('tf-auto'); if (a) a.addEventListener('click', function () {
      haptic('light'); auto = !auto;
      // без перерисовки — чтобы тумблер плавно переехал
      a.classList.toggle('is-on', auto); var tg2 = a.querySelector('.st-tog'); if (tg2) tg2.classList.toggle('is-on', auto);
    });
    Array.prototype.forEach.call(tsh.body.querySelectorAll('.pm'), function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-m'); if (m === method) return;
        haptic('light');
        // плавно: старое содержимое уходит, новое въезжает с той стороны, куда переключили
        var box = tsh.body.querySelector('.tf-swap-zone');
        var dir = m === 'crypto' ? 1 : -1;
        tsh.body.querySelector('.pm-tabs').setAttribute('data-m', m);
        if (box) { box.style.setProperty('--dx', (-dir * 28) + 'px'); box.classList.add('tf-out'); }
        var card = tsh.el.querySelector('.sheet-card');
        var h0 = card.offsetHeight;
        setTimeout(function () {
          method = m; if (method === 'crypto') auto = false; renderTariffs();
          var nb = tsh.body.querySelector('.tf-swap-zone');
          if (nb) { nb.style.setProperty('--dx', (dir * 28) + 'px'); nb.classList.add('tf-in'); }
          // окно плавно меняет высоту под новое содержимое, а не прыгает
          card.style.height = 'auto'; var h1 = card.offsetHeight;
          card.style.height = h0 + 'px'; void card.offsetHeight;
          card.classList.add('h-anim'); card.style.height = h1 + 'px';
          clearTimeout(card._ht);
          card._ht = setTimeout(function () { card.classList.remove('h-anim'); card.style.height = ''; }, 520);
        }, 180);
      });
    });
    var sh = $('tf-shop'); if (sh) sh.addEventListener('click', function () { haptic('light'); if (window.INS_LOG) window.INS_LOG('pay.stars_shop'); openOut(payInfo.stars_shop.url); });
    var lk = $('tf-lack'); if (lk) lk.addEventListener('click', function () { haptic('light'); if (window.INS_LOG) window.INS_LOG('pay.stars_shop', 'lack'); openOut(payInfo.stars_shop.url); });
    $('tf-pay').addEventListener('click', crypto ? payCrypto : pay);
  }
  // 29.09 (владелец): из бота «💳 Купить подписку» - t.me/insellers_vpn_bot?startapp=pay - сразу окно тарифов
  try { if (window.insStart && (window.insStart() === 'pay' || window.insStart() === 'buy')) setTimeout(function () { openTariffs(); }, 700); } catch (e) {}
  function openTariffs() {
    if (window.INS_LOG) window.INS_LOG('pay.view', { method: method, access: !!(me && me.subscription && me.subscription.is_active) });   // 01.10: воронка оплаты - открыл тарифы
    haptic('light');
    tsh.body.innerHTML = '<div class="sheet-title">ПРОДЛЕНИЕ</div><div class="tf-loading"><span></span><span></span><span></span></div>';
    tsh.open();
    (tariffs ? Promise.resolve() : fetch('/api/tariffs', { headers: H, cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { tariffs = d.tariffs; payInfo = { crypto: d.crypto, stars_shop: d.stars_shop }; }))
      .catch(function () { tariffs = null; })
      .then(renderTariffs);
  }
  function pay() {
    var btn = $('tf-pay'); btn.disabled = true; btn.querySelector('span').textContent = 'СОЗДАЁМ СЧЁТ…';
    if (window.INS_LOG) window.INS_LOG('pay.checkout', { method: 'stars', days: pick && pick.days, auto: !!auto });
    fetch('/api/invoice', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ days: pick.days, recurring: auto }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        if (!tg || !tg.openInvoice || (!tg.initData && !window.INS_WK)) { openOut(d.link); return; }   // 02.10: и с ключом кнопки бота
        tg.openInvoice(d.link, function (status) {
          if (window.INS_LOG) window.INS_LOG(status === 'paid' ? 'pay.paid' : 'pay.result', { method: 'stars', status: status, days: pick && pick.days });
          if (status === 'paid') paid();
          else if ((status === 'cancelled' || status === 'failed') && payInfo.stars_shop && payInfo.stars_shop.url) notEnough();
          else renderTariffs();
        });
      })
      .catch(function () {
        btn.disabled = false; btn.querySelector('span').textContent = 'ОШИБКА - ЕЩЁ РАЗ';
      });
  }
  // окно оплаты закрыли без оплаты — чаще всего не хватило звёзд
  function notEnough() {
    if (window.INS_LOG) window.INS_LOG('pay.cancelled', pick && pick.stars);
    tsh.body.innerHTML = '<div class="paid-mark">' + STAR + '</div><div class="sheet-title">НЕ ХВАТИЛО ЗВЁЗД?</div>' +
      '<p class="sheet-text">У нашего партнёра звёзды дешевле, чем в Telegram, - до 33%. Купите ' + pick.stars + ' ⭐ и вернитесь сюда - оплата в одно касание.</p>' +
      '<button class="gold-btn" id="ne-shop" type="button"><span>КУПИТЬ ЗВЁЗДЫ ДЕШЕВЛЕ</span></button>' +
      '<button class="ad-buy" id="ne-back" type="button">Попробовать оплатить ещё раз</button>';
    $('ne-shop').onclick = function () { haptic('medium'); openOut(payInfo.stars_shop.url); };
    $('ne-back').onclick = function () { renderTariffs(); };
  }
  function payCrypto() {
    var btn = $('tf-pay'); btn.disabled = true; btn.querySelector('span').textContent = 'СОЗДАЁМ СЧЁТ…';
    if (window.INS_LOG) window.INS_LOG('pay.checkout', { method: 'crypto', days: pick && pick.days });
    fetch('/api/crypto/invoice', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ days: pick.days }) })
      .then(function (r) { if (!r.ok) return r.text().then(function (t) { if (window.INS_LOG) window.INS_LOG('pay.crypto_error', { st: r.status, t: t.slice(0, 200) }); throw 0; }); return r.json(); })
      .then(function (d) {
        if (window.INS_LOG) window.INS_LOG('pay.crypto_invoice', pick.days);
        openOut(d.pay_url);
        tsh.body.innerHTML = '<div class="sheet-title">ОПЛАТА КРИПТОЙ</div><p class="sheet-text">Счёт на $' + d.usd.replace('.', ',') + ' открыт в @CryptoBot. Оплатите его - дни начислятся автоматически, а здесь появится подтверждение.</p>' +
          '<div class="tf-loading"><span></span><span></span><span></span></div>' +
          '<button class="gold-btn" id="cp-open" type="button"><span>ОТКРЫТЬ СЧЁТ ЕЩЁ РАЗ</span></button>' +
          '<button class="ad-buy" id="cp-back" type="button">Выбрать другой способ</button>';
        $('cp-open').onclick = function () { openOut(d.pay_url); };
        $('cp-back').onclick = function () { clearInterval(cPoll); renderTariffs(); };
        var n = 0; clearInterval(cPoll);
        cPoll = setInterval(function () {
          if (++n > 240) { clearInterval(cPoll); return; }
          fetch('/api/crypto/status?id=' + d.invoice_id, { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
            .then(function (x) { if (x && x.status === 'paid') { clearInterval(cPoll); paid(); } }).catch(function () {});
        }, 5000);
      })
      .catch(function () { btn.disabled = false; btn.querySelector('span').textContent = 'ОШИБКА - ЕЩЁ РАЗ'; });
  }
  function paid() {
    haptic('ok');
    tsh.body.innerHTML = '<div class="paid-mark">' + STAR + '</div><div class="sheet-title">ОПЛАЧЕНО</div>' +
      '<p class="sheet-text">Спасибо! Подписка продлена на ' + days(pick.days) + (auto ? ' с автопродлением' : '') + '. Бот пришлёт подтверждение, срок на главной обновится в течение пары минут.</p>' +
      '<button class="sheet-close" type="button" id="paid-ok">ОТЛИЧНО</button>';
    $('paid-ok').addEventListener('click', tsh.close);
    var before = me && me.subscription && me.subscription.expires_at, n = 0;
    var iv = setInterval(function () {
      loadMe().then(function () {
        var now = me && me.subscription && me.subscription.expires_at;
        if (++n > 16 || (now && now !== before)) clearInterval(iv);
      });
    }, 15000);
  }

  /* ---------- устройства ---------- */
  var dsh = makeSheet('sheet-devices');
  function ago(ts) {
    var s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
    if (s < 120) return 'только что';
    if (s < 3600) return Math.floor(s / 60) + ' мин назад';
    if (s < 86400) return Math.floor(s / 3600) + ' ч назад';
    var d = Math.floor(s / 86400); return d + ' ' + plural(d, 'день', 'дня', 'дней') + ' назад';
  }
  function devIcon(d) {
    var os = (d.os || d.model || '').toLowerCase();
    if (/mac|windows|linux|desktop/.test(os)) return '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="11" rx="1.5"/><path d="M1.5 19h21"/></svg>';
    if (/tv/.test(os)) return '<svg viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="12.5" rx="1.5"/><path d="M8 20.5h8"/></svg>';
    return '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M10.5 18.5h3"/></svg>';
  }
  var STALE_S = 14 * 86400;
  function stale(d) { return !d.online && d.last && Date.now() / 1000 - d.last > STALE_S; }
  function renderDevCount() {
    var c = $('st-dev-count'); if (!c) return;
    var list = (me && me.subscription && me.subscription.devices) || [];
    var act = list.filter(function (d) { return !d.removing && !stale(d); }).length;   // отключённые и неактивные (14 дней) не считаем
    c.textContent = me ? act + ' из 5' : '-';
    c.classList.toggle('is-full', act >= 5);
  }
  function dur(sec) {
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
    return h ? h + ' ч ' + m + ' мин' : m + ' мин';
  }
  function gb(b) {
    if (b >= 1e9) return (b / 1e9).toFixed(2).replace('.', ',') + ' ГБ';
    if (b >= 1e6) return Math.round(b / 1e6) + ' МБ';
    return Math.max(0, Math.round(b / 1e3)) + ' КБ';
  }
  var devSig = '';
  function openDevices(silent) {
    if (!silent) haptic('light');
    var sig = JSON.stringify(((me && me.subscription && me.subscription.devices) || []).map(function (d) { return [d.id, d.online, d.removing, Math.floor((d.session_s || 0) / 60), Math.floor((d.bytes || 0) / 1e6), Math.floor((d.last || 0) / 60)]; }));
    if (silent && sig === devSig) return;                      // ничего не изменилось — не трогаем экран
    devSig = sig;
    var list = ((me && me.subscription && me.subscription.devices) || []).filter(function (d) { return !d.removing; });
    list.sort(function (a, b) { return (b.online - a.online) || (b.last - a.last); });   // онлайн сверху
    var active = list.filter(function (d) { return !stale(d); }).length;
    var over = active > 5;
    var h = '<div class="sheet-title">МОИ УСТРОЙСТВА</div>' +
      '<div class="dv-count' + (over ? ' is-over' : '') + '"><b>' + active + '</b><span>из 5</span></div><div class="dv-bar"><i style="width:' + Math.min(100, active * 20) + '%"></i></div>';
    if (over) h += '<p class="dv-warn">Превышен лимит - отключите устройства, которыми не пользуетесь</p>';
    if (!list.length) {
      h += '<p class="sheet-text">Пока ни одного устройства. Оно появится здесь, как только приложение загрузит Ваш ключ.</p>';
    } else {
      h += '<ul class="dv-list">';
      list.forEach(function (d) {
        var name = d.model || (d.os ? d.os : 'Устройство');
        var sub = [d.app, d.os && d.model ? d.os : ''].filter(Boolean).join(' · ');
        var right, meta;
        if (d.removing) { right = '<em class="dv-rm-st">отключается…</em>'; meta = esc(sub || 'VPN-клиент'); }
        else if (d.online) {
          right = '<button type="button" class="dv-off" data-id="' + esc(d.id) + '">ОТКЛЮЧИТЬ</button>';
          meta = '<span class="dv-on"><i></i>в сети</span> · ' + dur(d.session_s) + (d.bytes ? ' · ' + gb(d.bytes) : '');
        } else {
          right = '<button type="button" class="dv-off" data-id="' + esc(d.id) + '">ОТКЛЮЧИТЬ</button>';
          meta = esc(sub || 'VPN-клиент') + ' · ' + ago(d.last) + (stale(d) ? ' · <span class="dv-stale">неактивно, место свободно</span>' : '');
        }
        h += '<li class="' + (d.online ? 'is-online' : '') + (d.removing ? ' is-removing' : '') + '"><span class="dv-ico">' + devIcon(d) + '</span>' +
          '<span class="dv-t"><b>' + esc(name) + '</b><small>' + meta + '</small></span>' + (d.id ? right : '') + '</li>';
      });
      h += '</ul>';
    }
    h += '<p class="tf-note">На один ключ - до 5 устройств. Устройство, которым не пользовались 14 дней, место не занимает. Отключённое устройство потеряет доступ, остальные продолжат работать - ключ на них обновится сам.</p>' +
      '<button class="sheet-close" type="button" id="dv-ok">ЗАКРЫТЬ</button>';
    // 02.10 (владелец: «не перерисовывать весь блок ради одной цифры»): обновление раз в 15 с меняет только изменившееся
    // (insMorph); кнопки - одним обработчиком на окно (не навешиваем заново на каждую отрисовку)
    if (window.insMorph && dsh.body.querySelector('#dv-ok')) window.insMorph(dsh.body, h); else dsh.body.innerHTML = h;
    if (!dsh.body.__dvBound) {
      dsh.body.__dvBound = 1;
      dsh.body.addEventListener('click', function (e) {
        if (e.target.closest('#dv-ok')) { dsh.close(); return; }
        var b0 = e.target.closest('.dv-off'); if (b0) dvOff(b0);
      });
    }
    dsh.open();
  }
  function dvOff(b) {
        var id = b.getAttribute('data-id');
        var go = function () {
          b.disabled = true; b.textContent = '…';
          fetch('/api/devices/remove', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ id: id }) })
            .then(function (r) { if (!r.ok) throw 0; haptic('ok');
              (me.subscription.devices || []).forEach(function (d) { if (d.id === id) d.removing = true; });
              // устройство «растворяется»: рассыпается золотой пылью, строка схлопывается
              var li = b.closest('li');
              if (li) {
                var r0 = li.getBoundingClientRect();
                for (var k = 0; k < 18; k++) {
                  var p = document.createElement('i'); p.className = 'dv-dust';
                  p.style.left = (r0.left + Math.random() * r0.width) + 'px'; p.style.top = (r0.top + Math.random() * r0.height) + 'px';
                  p.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px'); p.style.setProperty('--dy', (-20 - Math.random() * 50) + 'px');
                  p.style.animationDelay = (Math.random() * 0.25) + 's';
                  document.body.appendChild(p); setTimeout(function (el) { return function () { el.remove(); }; }(p), 1400);
                }
                li.style.height = li.offsetHeight + 'px';
                li.classList.add('dv-vanish');
                setTimeout(function () { openDevices(true); renderDevCount(); }, 900);
              } else { openDevices(true); renderDevCount(); }
            })
            .catch(function () { b.disabled = false; b.textContent = 'ОШИБКА'; });
        };
        insConfirm('Отключить это устройство? Оно потеряет доступ к VPN.', 'Отключить', 'Отмена', true).then(function (ok) { if (ok) go(); });
  }
  // пока окно устройств открыто — обновляем статусы раз в 15 с
  setInterval(function () { if (dsh.el && dsh.el.classList.contains('is-open') && !document.querySelector('.dlg-ov') && typeof loadMe === 'function') loadMe().then(function () { if (dsh.el.classList.contains('is-open')) openDevices(true); }); }, 5000);
  // открыли окно — сразу показываем то, что есть, и тут же подтягиваем свежие данные
  document.addEventListener('ins:devices', function () {
    openDevices();
    if (typeof loadMe === 'function') loadMe().then(function () { openDevices(true); renderDevCount(); }).catch(function () {});
  });

  /* ---------- баннер о сбоях ---------- */
  fetch('/api/notice', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
    var n = d && d.notice; if (!n) return;
    try { if (localStorage.getItem('ins_notice_x') === n.id) return; } catch (e) {}
    $('notice-txt').textContent = n.text;
    var box = $('notice'); box.hidden = false; box.classList.toggle('is-warn', n.level === 'warn');
    $('notice-x').addEventListener('click', function () {
      box.hidden = true; try { localStorage.setItem('ins_notice_x', n.id); } catch (e) {}
    });
  }).catch(function () {});

  /* ---------- приложение: вход через Telegram ---------- */
  if (NATIVE) {
    document.body.classList.add('is-app');
    var tok = '', platform = '';
    try { platform = NATIVE.getPlatform ? NATIVE.getPlatform() : ''; } catch (e) {}
    if (/android/i.test(platform)) document.body.classList.add('is-android');
    try { tok = NATIVE.getToken() || ''; } catch (e) {}
    var desktopLogin = platform === 'desktop';
    window.__insOpenNativeLogin = function () {
      if (document.querySelector('.login-ov')) { $('login-btn').focus(); return; }
      var ov = document.createElement('div');
      ov.className = 'login-ov';
      ov.innerHTML = '<div class="login-card"><div class="login-mark">INSELLERS <span>VPN</span></div>' +
        '<p>' + (desktopLogin ? 'Откройте бота, нажмите «Запустить» и вернитесь в это окно.' : 'Войдите по кнопке или отсканируйте QR-код камерой телефона') + '</p>' +
        '<button class="cta login-btn" id="login-btn" type="button"><span class="cta-txt">ВОЙТИ ЧЕРЕЗ TELEGRAM</span></button>' +
        '<div class="guest" id="guest" hidden style="display:none">' +   // 27.09 (владелец): никаких «Подключаемся» - VPN включается сам, молча
          '<button class="guest-btn" id="guest-btn" type="button" style="display:none"><b>Telegram не открывается?</b><span>Все сайты · до 100 КБ/с · бесплатно</span></button>' +
          '<div class="guest-live" id="guest-live" hidden><span class="guest-dot"></span><span id="guest-st">Все сайты · до 100 КБ/с</span><b id="guest-left"></b></div>' +
          '<small id="guest-hint"></small></div>' +
        '<div class="login-or"><span>' + (desktopLogin ? 'или наведите камеру телефона' : 'или') + '</span></div>' +
        '<div class="login-qr-wrap"><div class="login-qr" id="login-qr"><div class="login-qr-wait"></div></div>' +
        '<div class="login-qr-badge"><b>INSELLERS</b><span>VPN</span></div></div>' +
        '<small id="login-hint" role="status"></small></div>';
      document.body.appendChild(ov);

      var cur = null, preparing = null, polling = null, refreshT = null, opening = false;
      function hint(t, bad) { var h = $('login-hint'); h.textContent = t || ''; h.classList.toggle('is-bad', !!bad); }
      // Персональный QR: ссылка t.me/...?start=app_<nonce> выдаётся на это устройство.
      // qrcode.js подгружается лениво, поэтому ждём его и дорисовываем QR, если он ещё не готов.
      function renderLoginQr(link) {
        var box = $('login-qr'); if (!box || !link) return;
        var kicked = false, n = 0;
        (function paint() {
          if (!window.qrcode) {
            if (!kicked && ++n > 12) {
              kicked = true;
              var s = document.createElement('script'); s.src = '/js/qrcode.js?v=4c79be16'; s.async = true;
              s.onload = paint; s.onerror = paint; document.head.appendChild(s); return;
            }
            if (n <= 12) { setTimeout(paint, 250); return; }
            return;
          }
          try {
            var q = window.qrcode(0, 'H'); q.addData(link); q.make();
            box.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
            if (window.INS_LOG) window.INS_LOG('login.qr_painted');
          } catch (e) { if (window.INS_LOG) window.INS_LOG('login.qr_fail', String(e)); }
        })();
      }
      function openLink(link, browser) {
        // 27.09: сначала сразу приложение Telegram (tg://), а не браузер - t.me в браузере в ограниченном режиме не открывается.
        // Не открылось за 1,5 с (Telegram не установлен) - обычная ссылка t.me.
        var m = /^https:\/\/t\.me\/([A-Za-z0-9_]+)(?:\?start=([A-Za-z0-9_\-]+))?/.exec(link || '');
        function ext(u) { try { if (NATIVE.openExternal) { NATIVE.openExternal(u); return; } } catch (e) {} location.href = u; }
        if (m) {
          if (browser) { ext(link); return; }
          ext('tg://resolve?domain=' + m[1] + (m[2] ? '&start=' + m[2] : ''));
          if (!desktopLogin) setTimeout(function () { if (!document.hidden) ext(link); }, 1500);
          return;
        }
        ext(link);
      }
      function poll(nonce) {
        clearInterval(polling);
        var checking = false;
        function check() {
          if (checking) return;
          checking = true;
          fetch('/api/app/login/poll?nonce=' + encodeURIComponent(nonce), { cache: 'no-store' })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d.token) {
                clearInterval(polling); clearTimeout(refreshT); hint('Готово, входим…');
                if (window.INS_LOG) window.INS_LOG('login.token_received', { hasSetToken: typeof NATIVE.setToken });
                try { NATIVE.setToken(d.token); if (window.INS_LOG) window.INS_LOG('login.setToken_called'); } catch (e) { if (window.INS_LOG) window.INS_LOG('login.setToken_error', String(e)); hint('Обновите приложение - эта версия не умеет входить так', true); }
                setTimeout(function () { if (window.INS_LOG) window.INS_LOG('login.still_on_login_screen'); hint('Вход не сохранился - нажмите «Войти» ещё раз. Мы уже получили отчёт об ошибке', true); }, 8000);
              } else if (d.expired) { prepare(); }   // код устарел - выдаём новый
            }).catch(function () {}).finally(function () { checking = false; });
        }
        polling = setInterval(check, 2000);
      }
      // готовим код сразу при открытии: QR виден без нажатий, кнопка использует тот же код
      function prepare() {
        if (preparing) return preparing;
        cur = null;
        clearInterval(polling); clearTimeout(refreshT);
        var hw = ''; try { hw = NATIVE.getHwid ? NATIVE.getHwid() || '' : ''; } catch (e) {}
        var controller = new AbortController(), timer;
        var timeout = new Promise(function (_, reject) {
          timer = setTimeout(function () { controller.abort(); reject(new Error('timeout')); }, 5000);
        });
        var request = fetch('/api/app/login/start', { method: 'POST', cache: 'no-store',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hwid: hw }), signal: controller.signal })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
        preparing = Promise.race([request, timeout]).then(function (d) {
          var link = d && /^https:\/\/t\.me\/[A-Za-z0-9_]+\?start=app_([A-Za-z0-9_-]{1,40})$/.exec(d.bot_link);
          if (!link || link[1] !== d.nonce) throw new Error('invalid login link');
          cur = d;
          if (window.INS_LOG) window.INS_LOG('login.qr_ready');
          renderLoginQr(d.bot_link);
          hint('');
          poll(d.nonce);
          refreshT = setTimeout(prepare, Math.max(1000, ((d.ttl || 600) - 30) * 1000));
          return d;
        }).catch(function () {
          if (window.INS_LOG) window.INS_LOG('login.start_failed');
          hint('Сервер входа не ответил. Проверьте интернет или нажмите кнопку ещё раз.', true);
          refreshT = setTimeout(prepare, 5000);
        }).finally(function () { clearTimeout(timer); preparing = null; });
        return preparing;
      }
      function openLogin(browser) {
        if (opening) return;
        opening = true;
        haptic('medium');
        function go() {
          var ready = cur ? Promise.resolve(cur) : prepare();
          if (!cur) hint('Получаем ссылку для входа…');
          return ready.then(function (d) {
            if (!d) return;
            hint(desktopLogin ? 'В боте нажмите «Запустить». Вход завершится здесь автоматически.' : 'Ждём подтверждения в Telegram…');
            if (window.INS_LOG) window.INS_LOG('login.button');
            openLink(d.bot_link, browser);
          }).finally(function () { opening = false; });
        }
        // Desktop can open Telegram while its guest connection starts in the background.
        var g = window.__insGuest;
        if (!desktopLogin && g && !g.connected()) { hint('Включаем базовый VPN…'); g.start().then(go, go); }
        else go();
      }
      $('login-btn').addEventListener('click', function () { openLogin(false); });
      prepare();
      if (!tok && NATIVE.connectGuest && NATIVE.hasVpn && NATIVE.hasVpn()) initGuest();
    };
    if (!tok) window.__insOpenNativeLogin();
  }

  /* ---------- до входа: ОГРАНИЧЕННЫЙ режим (26.09 ночь, владелец) - VPN только для Telegram, чтобы открыть его и войти ---------- */
  function initGuest() {
    var box = $('guest'), btn = $('guest-btn'), live = $('guest-live'), left = $('guest-left'), st = $('guest-st'), gh = $('guest-hint');
    var tick = null, tries = 0;
    function ghint(t, bad) { gh.textContent = t || ''; gh.classList.toggle('is-bad', !!bad); }
    function untilNow() { var u = 0; try { u = +NATIVE.getGuestUntil() || 0; } catch (e) {} return u > Date.now() ? u : 0; }
    function showBtn() { box.hidden = false; btn.disabled = false; live.hidden = true; clearInterval(tick); }
    function closeGuest(t, bad) { box.hidden = false; btn.disabled = true; live.hidden = true; clearInterval(tick); ghint(t, bad); }
    function showLive(u, waiting) {
      box.hidden = false; live.hidden = false; clearInterval(tick);
      live.classList.toggle('is-wait', !!waiting); st.textContent = waiting ? 'Подключаемся' : 'Все сайты · до 100 КБ/с';
      left.textContent = '';                              // без таймера: ограниченный режим до входа, не «5 минут»
    }
    var vpnSt = ''; try { vpnSt = NATIVE.getVpnState ? NATIVE.getVpnState() : ''; } catch (e) {}
    var u0 = untilNow();
    if (u0 && /^(connected|connecting|reconnecting)$/.test(vpnSt)) { showLive(u0, vpnSt !== 'connected'); ghint(vpnSt === 'connected' ? 'Теперь нажмите «Войти через Telegram»' : ''); }
    else {
      showBtn();
    }

    window.addEventListener('ins:vpn', function (e) {
      var d = e.detail || {}; if (box.hidden) return;
      var u = untilNow();
      if (d.state === 'connected' && u) { showLive(u, false); ghint('Готово! Теперь нажмите «Войти через Telegram»'); }
      else if (d.state === 'error') {
        if (d.code === 'guest_expired') closeGuest(d.msg || 'Войдите через Telegram, чтобы продолжить', true);
        else { showBtn(); ghint(d.msg || 'Не удалось подключиться', true); }
      }
    });

    function request() {
      var hw = ''; try { hw = NATIVE.getHwid() || ''; } catch (e) {}
      return fetch('/api/app/guest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hwid: hw }), cache: 'no-store' })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d || {} }; }); });
    }
    function code(d) { var c = d.detail || d.error || d.code || ''; return typeof c === 'string' ? c : (c && c.code) || ''; }

    // 27.09: запуск ограниченного режима - промис: выполнен, когда VPN подключился, ошибка или прошло 12 с
    var waiters = [];
    function settle() { var w = waiters; waiters = []; w.forEach(function (f) { f(); }); }
    window.addEventListener('ins:vpn', function (e) { var st = (e.detail || {}).state; if (st === 'connected' || st === 'error') settle(); });
    function startGuest() {
      return new Promise(function (res) {
        waiters.push(res); setTimeout(settle, 12000);
        if (btn.disabled) return;           // уже включаем - просто ждём
        btn.click();
      });
    }
    window.__insGuest = {
      start: startGuest,
      connected: function () { var v = ''; try { v = NATIVE.getVpnState ? NATIVE.getVpnState() : ''; } catch (e) {} return v === 'connected'; }
    };
    btn.addEventListener('click', function () {
      btn.disabled = true; ghint('Включаем…');
      if (window.INS_LOG) window.INS_LOG('guest.click');
      request().then(function (x) {
        var c = code(x.d);
        if (window.INS_LOG) window.INS_LOG('guest.resp', { s: x.s, c: c });
        if (x.s === 200 && x.d.sub_url) {
          tries = 0;
          var rem = (+x.d.expires_at || 0) * 1000 - Date.now();
          if (!(rem > 0 && rem <= 31 * 86400000)) rem = 30 * 86400000;   // часы устройства сбиты - считаем от сейчас
          // 27.09 СРОЧНО: приложение (Guest.MAX_MS = 15 мин) молча не принимало срок 30 дней - VPN вообще не включался,
          // окна разрешения VPN не было. Даём приложению не больше 14 мин (до входа этого хватает), сервер держит ключ дольше.
          rem = Math.min(rem, 14 * 60000);
          var until = Date.now() + rem;
          showLive(until, true); ghint('');
          try { NATIVE.connectGuest(x.d.sub_url, String(until)); } catch (e) { showBtn(); ghint('Обновите приложение - эта версия не умеет включать VPN до входа', true); settle(); }
          return;
        }
        if (x.s === 503 && tries < 1) { tries++; ghint('Готовим ключ…'); setTimeout(function () { btn.disabled = false; btn.click(); }, 2500); return; }   // ждущие дождутся повтора
        tries = 0;
        if (x.s === 409) closeGuest('На этом устройстве уже есть аккаунт - просто войдите через Telegram');
        else if (x.s === 429) { showBtn(); ghint('Из этой сети сегодня уже включали много раз. Попробуйте позже или через другую сеть', true); }
        else if (x.s === 503) { showBtn(); ghint('Сервер занят - попробуйте через минуту', true); }
        else if (x.s === 404 || x.s === 405) closeGuest('Скоро заработает - пока войдите через Telegram');
        else if (x.s === 400) { showBtn(); ghint('Обновите приложение и попробуйте ещё раз', true); }
        else { showBtn(); ghint('Не получилось включить. Попробуйте ещё раз', true); }
        settle();
      }).catch(function () { showBtn(); ghint('Нет связи с сервером. Проверьте интернет', true); settle(); });
    });
  }

  loadMe();
})();
