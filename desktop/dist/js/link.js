/* 27.09 (владелец, tasks/00002 п.8-10): склейка ключа с сайта/приложения до входа с Telegram-аккаунтом.
   При открытии мини-аппа В TELEGRAM (не в наших приложениях) - одноразовая метка: запрос на <nonce>.link.insellers.su идёт
   через VPN телефона, сервер по журналу Xray узнаёт ключ (гость -> переносится в аккаунт). Раз в 10 минут, тихо. */
(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp;
  if (!tg || !tg.initData) return;
  if (window.InsellersNative) return;                       // наше приложение - свой вход, метка не нужна
  var KEY = 'ins_link_ts';
  try { var last = +(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || 0); if (Date.now() - last < 600000) return; } catch (e) {}
  try { localStorage.setItem(KEY, String(Date.now())); sessionStorage.setItem(KEY, String(Date.now())); } catch (e) {}
  var H = { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': tg.initData };
  function post(u, b) { return fetch(u, { method: 'POST', headers: H, body: JSON.stringify(b || {}), cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }
  setTimeout(function () {
    post('/api/link/nonce').then(function (n) {
      if (!n || !n.nonce || !n.url) return;
      try { fetch(n.url, { mode: 'no-cors', cache: 'no-store' }).catch(function () {}); } catch (e) {}
      var tries = 0;
      (function check() {
        if (++tries > 12) return;                           // ~30 с
        setTimeout(function () {
          post('/api/link/check', { nonce: n.nonce }).then(function (r) {
            var st = r && r.state;
            if (st === 'pending') return check();
            if (st === 'guest_linked') {                    // ключ с сайта теперь в аккаунте - обновить экран
              try { if (window.__insRefreshMe) window.__insRefreshMe(); else location.reload(); } catch (e) {}
            }
          }).catch(function () {});
        }, 2500);
      })();
    }).catch(function () {});
  }, 1500);
})();
