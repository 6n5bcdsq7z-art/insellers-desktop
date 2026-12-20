(function () {
  'use strict';
  // AmneziaWG (2026-09-25): запасной протокол через официальное приложение AmneziaWG — пока наше приложение
  // его не умеет. Пункт виден, только если сервер разрешил (флаг AWG_ENABLED: сначала админы, потом все).
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  var H = {}; if (tg && tg.initData) H['X-Telegram-Init-Data'] = tg.initData;
  var NATIVE = window.InsellersNative || null;
  if (!(tg && tg.initData) && NATIVE && NATIVE.getToken) { try { var _t = NATIVE.getToken(); if (_t) H['X-App-Token'] = _t; } catch (e) {} }
  function haptic(k) { try { if (!tg || !tg.HapticFeedback) return; k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }
  function open(url) { try { if (tg && tg.openLink) tg.openLink(url); else if (NATIVE && NATIVE.openExternal) NATIVE.openExternal(url); else window.open(url, '_blank'); } catch (e) {} }

  var row = $('st-awg'); if (!row) return;
  var ua = navigator.userAgent, p = (tg && tg.platform) || '';
  var IOS = p === 'ios' || /iPhone|iPad/.test(ua), MAC = p === 'macos' || /Macintosh/.test(ua), AND = p === 'android' || /Android/.test(ua);
  var STORE = (IOS || MAC) ? 'https://apps.apple.com/app/id6478942365' : AND ? 'https://play.google.com/store/apps/details?id=org.amnezia.awg' : 'https://docs.amnezia.org/ru/documentation/instructions/use-amneziawg-app';
  var conf = '';

  var sh = document.createElement('div');
  sh.className = 'sheet sheet-awg';
  sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body" id="awg-body"></div></div>';
  document.body.appendChild(sh);
  sh.querySelector('.sheet-bg').addEventListener('click', function () { sh.classList.remove('is-open'); });

  function render(msg) {
    var qr = '';
    if (conf && window.qrcode) { try { var q = window.qrcode(0, 'L'); q.addData(conf); q.make(); qr = q.createSvgTag({ cellSize: 3, margin: 2, scalable: true }); } catch (e) {} }
    $('awg-body').innerHTML = '<div class="sheet-title">AMNEZIAWG</div>' +
      '<p class="sheet-text">Сервер 2 протокол: замаскированный WireGuard. Работает через бесплатное приложение AmneziaWG, быстрый, хорошо проходит мобильных операторов.</p>' +
      '<ol class="awg-steps"><li>Установите приложение <b>AmneziaWG</b></li><li>Получите личный ключ - пришлём файлом в чат с ботом</li><li>В чате нажмите на файл → <b>«Открыть в AmneziaWG»</b> и включите туннель</li></ol>' +
      '<button type="button" class="gold-btn" id="awg-send"><span>ПРИСЛАТЬ КЛЮЧ В ЧАТ</span></button>' +
      '<button type="button" class="acc-btn awg-store" id="awg-store">Установить AmneziaWG</button>' +
      (qr ? '<p class="tf-note">Подключаете другое устройство? Отсканируйте QR в приложении AmneziaWG («+» → «Из QR-кода»):</p><div class="awg-qr">' + qr + '</div>' : '<button type="button" class="acc-btn" id="awg-showqr">Показать QR для другого устройства</button>') +
      (msg ? '<p class="pr-msg">' + msg + '</p>' : '') +
      '<p class="tf-note">Ключ личный - не пересылайте его. VPN в AmneziaWG и в нашем приложении одновременно не включайте.</p>' +
      '<button class="sheet-close" type="button" id="awg-ok">ГОТОВО</button>';
    $('awg-store').onclick = function () { haptic('light'); open(STORE); };
    $('awg-ok').onclick = function () { sh.classList.remove('is-open'); };
    $('awg-send').onclick = function () {
      var b = $('awg-send'); b.disabled = true; b.querySelector('span').textContent = 'ОТПРАВЛЯЕМ…'; haptic('medium');
      fetch('/api/awg/send', { method: 'POST', headers: H }).then(function (r) {
        if (r.status === 402) throw 'sub'; if (!r.ok) throw 0;
        haptic('ok'); render('Готово - ключ в чате с ботом. Откройте файл в AmneziaWG.');
        if (tg && tg.openTelegramLink) setTimeout(function () { try { tg.openTelegramLink('https://t.me/insellers_vpn_bot'); } catch (e) {} }, 1200);
      }).catch(function (e) { render(e === 'sub' ? 'Нужна активная подписка' : 'Не получилось отправить - попробуйте ещё раз'); });
    };
    var sq = $('awg-showqr');
    if (sq) sq.onclick = function () {
      sq.disabled = true;
      fetch('/api/awg/config', { headers: H, cache: 'no-store' }).then(function (r) { if (r.status === 402) throw 'sub'; if (!r.ok) throw 0; return r.json(); })
        .then(function (d) { conf = d.conf || ''; render(); })
        .catch(function (e) { render(e === 'sub' ? 'Нужна активная подписка' : 'Не получилось загрузить ключ'); });
    };
  }
  row.addEventListener('click', function () { haptic('light'); render(); sh.classList.add('is-open'); });
  fetch('/api/awg/status', { headers: H, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && d.enabled) row.hidden = false; }).catch(function () {});
})();
