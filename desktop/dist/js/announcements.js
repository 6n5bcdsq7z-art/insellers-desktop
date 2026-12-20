(function () {
  'use strict';
  // Published messages arrive in open apps without a reload; show at a safe idle moment.
  var running = false, lastCheck = 0, lastUid = 0, closed = {};
  function uid() { return Number(window.__insUid) || 0; }
  function headers() {
    var h = {}, tg = window.Telegram && window.Telegram.WebApp, n = window.InsellersNative;
    if (tg && tg.initData) h['X-Telegram-Init-Data'] = tg.initData;
    else if (n && n.getToken) { try { var t = n.getToken(); if (t) h['X-App-Token'] = t; } catch (e) {} }
    return h;
  }
  function request(url, method) {
    var ctl = new AbortController(), timeout = setTimeout(function () { ctl.abort(); }, 10000);
    return fetch(url, { method: method || 'GET', headers: headers(), cache: 'no-store', signal: ctl.signal })
      .then(function (r) { if (r.status === 404) return { removed: true };
        if (!r.ok) throw new Error('request'); return r.json();
      }).finally(function () { clearTimeout(timeout); });
  }
  function receipts(expected) {
    if (!closed[expected]) {
      try { var a = JSON.parse(localStorage.getItem('ins-ann-closed-' + expected) || '[]'); closed[expected] = Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; }
      catch (e) { closed[expected] = []; }
    }
    return closed[expected];
  }
  function save(expected) { try { localStorage.setItem('ins-ann-closed-' + expected, JSON.stringify(receipts(expected))); } catch (e) {} }
  async function sync(expected) {
    var ids = receipts(expected).slice();
    for (var i = 0; i < ids.length && uid() === expected; i++) {
      try {
        await request('/api/announcements/' + encodeURIComponent(ids[i]) + '/read', 'POST');
        closed[expected] = receipts(expected).filter(function (x) { return x !== ids[i]; }); save(expected);
      } catch (e) { return false; }
    }
    return uid() === expected;
  }
  function free() {
    var st = document.body.getAttribute('data-state');
    return !document.hidden && !window.__INS_AD_BUSY && st !== 'connecting' && st !== 'disconnecting' &&
      !document.querySelector('.sheet.is-open, .dlg-ov, .ad-wait-ov, .ad-ov, .intro-ov, .login-ov');
  }
  function idle(expected) {
    return new Promise(function (resolve) {
      function check(n) {
        if (uid() !== expected || document.hidden) { resolve(false); return; }
        if (free()) { resolve(true); return; }
        if (n >= 40) { resolve(false); return; }
        setTimeout(function () { check(n + 1); }, 1000);
      }
      check(0);
    });
  }
  async function start(force) {
    var expected = uid();
    if (!expected || running || document.hidden || typeof window.insDialog !== 'function') return;
    if (!force && lastUid === expected && Date.now() - lastCheck < 4500) return;
    running = true; lastUid = expected; lastCheck = Date.now();
    try {
      // A locally closed message never pops up again while its receipt is waiting for the network.
      if (!(await sync(expected))) return;
      for (var n = 0; n < 10 && uid() === expected && !document.hidden; n++) {
        var result = await request('/api/announcements/pending'), item = result && result.item;
        if (!item || !item.id || typeof item.title !== 'string' || typeof item.body !== 'string') break;
        if (!(await idle(expected))) break;
        var fresh = await request('/api/announcements/pending');
        if (!fresh.item || fresh.item.id !== item.id) continue;
        item = fresh.item;
        if (uid() !== expected || !free()) continue;
        await window.insDialog({ title: item.title, text: item.body, photos: item.photos, ok: 'Закрыть', cancel: false, close: true, left: true, announcement: true });
        if (uid() !== expected) break;
        if (receipts(expected).indexOf(item.id) < 0) receipts(expected).push(item.id);
        save(expected);
        if (!(await sync(expected))) break;
        // Allow the existing dialog's closing animation to finish before the next message.
        await new Promise(function (resolve) { setTimeout(resolve, 350); });
      }
    } catch (e) {
      // Retry on the next visible poll; no VPN commands, reloads or error dialogs.
    } finally {
      running = false;
      if (uid() && uid() !== expected) start(true);
    }
  }
  document.addEventListener('ins:me-updated', function () { start(lastUid !== uid()); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(true); });
  window.addEventListener('online', function () { start(true); });
  setInterval(function () { start(false); }, 5000);
  setTimeout(function () { start(true); }, 0);
})();
