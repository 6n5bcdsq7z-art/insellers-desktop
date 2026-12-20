/* 02.10 (SECURITY-REVIEW п. 22, владелец «да»): мост приложения Android (window.InsellersNative) виден всем кадрам страницы, в том числе
   рекламным iframe. Новые сборки (bridgeV() == 2) требуют у чувствительных методов код страницы - приложение кладёт его в
   window.__insNonce ТОЛЬКО кадрам нашего origin. Эта прослойка добавляет код последним аргументом, чтобы остальной код (app.js и др.)
   не менялся: старые сборки (нет bridgeV) - работают как раньше. Грузится первой. */
(function () {
  'use strict';
  var N = window.InsellersNative;
  if (!N) return;
  // Desktop bridge navigates to /__native/. Even a cancelled navigation stops
  // WebKit parsing; startup metadata must wait until the complete page exists.
  if (typeof N.getPlatform === 'function' && N.getPlatform() === 'desktop') {
    ['setTheme', 'setAccessUntil'].forEach(function (key) {
      var send = N[key];
      if (typeof send !== 'function') return;
      var waiting = false, latest;
      N[key] = function () {
        var args = Array.prototype.slice.call(arguments);
        if (document.readyState !== 'loading') return send.apply(N, args);
        latest = args;
        if (waiting) return;
        waiting = true;
        document.addEventListener('DOMContentLoaded', function () {
          waiting = false;
          setTimeout(function () { send.apply(N, latest); }, 0);
        }, { once: true });
      };
    });
  }
  var v = 1;
  try { v = typeof N.bridgeV === 'function' ? N.bridgeV() : 1; } catch (e) { v = 1; }
  if (v < 2 || typeof Proxy !== 'function') return;
  var nonce = String(window.__insNonce || '');
  // метод -> сколько «своих» аргументов (код страницы идёт следующим)
  var SENS = { getToken: 0, setToken: 1, login: 0, logout: 0, openInstallSettings: 0, installUpdate: 0, retryInstall: 0, setAccessUntil: 1,
    openExternal: 1, getHwid: 0, setPref: 2, shareText: 1, getDiag: 0, getTrafficCounters: 0, getTunnelSessionTraffic: 0, adsTunnel: 1, connect: 0, disconnect: 0, connectGuest: 2 };
  // New native builds require nonce for actions that were unguarded in bridge v2.
  // Keep the original argument count for installed v1/v2 applications.
  if (v >= 3) Object.assign(SENS, { checkUpdate: 0, getLang: 0, setLang: 1, setTheme: 1, vibrate: 1, openVpnSettings: 0,
    getLocalHealth: 0, checkLocalDns: 1, probeLocal: 0, getProbeStage: 0, getProbeResults: 0, getProbeNetwork: 0, probeUsesDirectNetwork: 0, getTransportChoice: 0, setTransportChoice: 1,
    probe: 0, probeFunnel: 0, probeVariants: 0, probeVariantsBackground: 0, openBatterySettings: 0, openAutostartSettings: 0 });
  window.InsellersNative = new Proxy(N, {
    get: function (t, k) {
      var f = t[k];
      if (typeof f !== 'function') return f;
      if (!Object.prototype.hasOwnProperty.call(SENS, k)) return function () { return f.apply(t, arguments); };
      var n = SENS[k];
      return function () {
        var a = Array.prototype.slice.call(arguments, 0, n);
        while (a.length < n) a.push('');
        a.push(nonce);
        return f.apply(t, a);
      };
    }
  });
  try { delete window.__insNonce; } catch (e) {}
})();
