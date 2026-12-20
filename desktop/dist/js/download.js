(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  var NATIVE = window.InsellersNative || null;
  function haptic(k) { try { if (!tg || !tg.HapticFeedback) return; k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }
  function open(url) { if (tg && tg.openLink) tg.openLink(url); else window.open(url, '_blank'); }

  var HAPP = {
    ios: 'https://apps.apple.com/ru/app/karing/id6472431552',   // 27.09: Karing вместо Happ (Happ убрали из российского App Store)
    android: 'https://github.com/Happ-proxy/happ-android/releases/latest',
    desktop: 'https://github.com/Happ-proxy/happ-desktop/releases/latest'
  };

  /** Определяем устройство: сначала Telegram, потом строка браузера. */
  function detect() {
    var p = (tg && tg.platform) || '';
    var ua = navigator.userAgent || '';
    if (p === 'ios' || /iPhone|iPad|iPod/i.test(ua)) return 'ios';
    if (p === 'android' || /Android/i.test(ua)) return 'android';
    if (/Windows/i.test(ua)) return 'windows';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'macos';
    if (/Linux/i.test(ua)) return 'linux';
    if (p === 'tdesktop') return 'windows';
    return 'other';
  }

  // Наши сборки подставляются, когда они опубликованы
  // 2026-09-23: везде прямые ссылки на наши приложения (Happ остаётся только для iPhone)
  var OURS = { android: 'https://vpn.insellers.su/app/insellers-vpn.apk', windows: 'https://vpn.insellers.su/app/desktop/INSELLERS-VPN-setup.exe',
    macos: 'https://vpn.insellers.su/app/desktop/INSELLERS-VPN.dmg', linux: '' };
  var ready = Promise.all([
    fetch('/app/version.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
    fetch('/app/desktop/latest.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
  ]).then(function (v) {
    OURS.android = (v[0] && v[0].url) || 'https://vpn.insellers.su/app/insellers-vpn.apk';   // всегда наше приложение
    if (v[1] && v[1].platforms) {
      OURS.windows = 'https://vpn.insellers.su/app/desktop/INSELLERS-VPN-setup.exe';
      OURS.macos = 'https://vpn.insellers.su/app/desktop/INSELLERS-VPN.dmg';
      if (v[1].platforms['linux-x86_64']) OURS.linux = 'https://vpn.insellers.su/app/desktop/INSELLERS-VPN.AppImage';
    }
  });

  var PLATFORMS = {
    ios: { name: 'iPhone и iPad', icon: 'M12 3.5c.9-1.1 2.4-1.8 3.6-1.9.2 1.4-.4 2.7-1.2 3.6-.8 1-2.1 1.7-3.4 1.6-.2-1.3.4-2.6 1-3.3z M18.6 16.8c-.5 1.2-1.2 2.4-2.1 3.4-.8.9-1.5 1.5-2.5 1.5-1 0-1.3-.6-2.5-.6s-1.5.6-2.5.6c-1 0-1.8-.7-2.6-1.6-1.7-2-3-5.7-1.3-8.2.9-1.3 2.3-2.1 3.9-2.1 1 0 2 .7 2.6.7.6 0 1.8-.8 3-.7.5 0 2 .2 3 1.6-2.6 1.6-2.2 5.2 1 5.4z' },
    android: { name: 'Android', icon: 'M5 9.5h14v8a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 015 17.5zM7 9.5C7 6.7 9.2 4.5 12 4.5s5 2.2 5 5M9 3l1 1.6M15 3l-1 1.6M3.2 10.8v4.4M20.8 10.8v4.4M8.5 19v2.2M15.5 19v2.2' },
    windows: { name: 'Windows', icon: 'M3.5 6.2l7-1v6.3h-7zM12 5l8.5-1.2v7.7H12zM3.5 12.5h7v6.3l-7-1zM12 12.5h8.5v7.7L12 19z' },
    macos: { name: 'macOS', icon: 'M12 3.5c.9-1.1 2.4-1.8 3.6-1.9.2 1.4-.4 2.7-1.2 3.6-.8 1-2.1 1.7-3.4 1.6-.2-1.3.4-2.6 1-3.3z M18.6 16.8c-.5 1.2-1.2 2.4-2.1 3.4-.8.9-1.5 1.5-2.5 1.5-1 0-1.3-.6-2.5-.6s-1.5.6-2.5.6c-1 0-1.8-.7-2.6-1.6-1.7-2-3-5.7-1.3-8.2.9-1.3 2.3-2.1 3.9-2.1 1 0 2 .7 2.6.7.6 0 1.8-.8 3-.7.5 0 2 .2 3 1.6-2.6 1.6-2.2 5.2 1 5.4z' },
    linux: { name: 'Linux', icon: 'M12 3c2.2 0 3.5 1.8 3.5 4 0 1.6.6 2.6 1.4 3.8.9 1.3 1.6 2.4 1.6 4.2 0 3-2.8 4.5-6.5 4.5S5.5 18 5.5 15c0-1.8.7-2.9 1.6-4.2C7.9 9.6 8.5 8.6 8.5 7c0-2.2 1.3-4 3.5-4z M10.5 8.2h.01M13.5 8.2h.01' }
  };

  function link(p) {
    if (p === 'android') return OURS.android || HAPP.android;
    if (p === 'windows') return OURS.windows || HAPP.desktop;
    if (p === 'macos') return OURS.macos || HAPP.desktop;
    if (p === 'linux') return OURS.linux || HAPP.desktop;
    if (p === 'ios') return HAPP.ios;
    return HAPP.desktop;
  }
  function isOurs(p) { return !!OURS[p]; }
  function sub(p) {
    if (isOurs(p)) return 'приложение INSELLERS VPN';
    if (p === 'ios') return 'через Karing - своего приложения для iPhone нет';
    return 'приложение INSELLERS VPN';   // 27.09 (tasks/0000a): Happ людям не предлагаем
  }

  var sh = document.createElement('div');
  sh.className = 'sheet sheet-dl';
  sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body" id="dl-body"></div></div>';
  document.body.appendChild(sh);
  sh.querySelector('.sheet-bg').addEventListener('click', function () { sh.classList.remove('is-open'); });

  function item(p, main) {
    var d = PLATFORMS[p];
    return '<button type="button" class="dl-row' + (main ? ' is-main' : '') + '" data-p="' + p + '">' +
      '<span class="dl-ico"><svg viewBox="0 0 24 24"><path d="' + d.icon + '"/></svg></span>' +
      '<span class="dl-t"><b>' + d.name + '</b><small>' + sub(p) + '</small></span>' +
      '<svg class="chev" viewBox="0 0 24 24"><path d="M12 4v13M6.5 11.5L12 17l5.5-5.5M5 20h14"/></svg></button>';
  }

  function render() {
    var me = detect();
    var rest = ['ios', 'android', 'windows', 'macos', 'linux'].filter(function (p) { return p !== me; });
    var head = me === 'other' ? '' : item(me, true);
    $('dl-body').innerHTML = '<div class="sheet-title">УСТАНОВКА</div>' +
      '<p class="sheet-text">' + (me === 'other' ? 'Выберите устройство' : 'Ваше устройство определено - нажмите, чтобы скачать') + '</p>' +
      head + '<div class="dl-rest-t">Другие устройства</div><div class="dl-rest">' + rest.map(function (p) { return item(p, false); }).join('') + '</div>' +
      '<p class="tf-note">' + (me === 'ios' ? 'После установки Karing вернитесь сюда и нажмите «Включить» - ключ добавится автоматически.'
        : 'Откройте установленное приложение INSELLERS VPN и нажмите «Войти через Telegram» - подписка подтянется сама.') + '</p>' +
      '<button class="sheet-close" type="button" id="dl-close">ЗАКРЫТЬ</button>';
    Array.prototype.forEach.call($('dl-body').querySelectorAll('.dl-row'), function (b) {
      b.addEventListener('click', function () { haptic('medium'); open(link(b.getAttribute('data-p'))); });
    });
    $('dl-close').addEventListener('click', function () { sh.classList.remove('is-open'); });
  }

  window.INS_openDownload = function () { haptic('light'); render(); sh.classList.add('is-open'); ready.then(render); };
  document.addEventListener('ins:download', window.INS_openDownload);
})();
