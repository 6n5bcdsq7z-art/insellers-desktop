(function () {
  'use strict';
  var active = null, applying = false, holdTimer = 0, lastConnection = 0;
  var modes = ['full', 'lite', 'none', 'auto'];
  function valid(v) { return modes.indexOf(v) >= 0; }
  function nativeInfo() {
    var n = window.InsellersNative;
    try { if (n && n.getHwid && n.getToken) {
      var hwid = String(n.getHwid() || ''), token = String(n.getToken() || '');
      if (hwid && hwid.length <= 128 && token) return { hwid: hwid, token: token };
    } } catch (e) {}
    return null;
  }
  function status(v) { window.__insSettingsSyncState = v; document.dispatchEvent(new CustomEvent('ins:settings-sync')); }
  function release() {
    clearTimeout(holdTimer); window.__insSettingsHold = false;
    if (window.__insAnim) window.__insAnim.reapply();
  }
  // If local storage was lost, avoid starting full effects before the server reply.
  if (nativeInfo()) {
    window.__insSettingsHold = true;
    holdTimer = setTimeout(release, 2500);
  }
  function readCache(key) {
    try { var c = JSON.parse(localStorage.getItem(key) || 'null');
      if (c && Number.isInteger(c.revision) && c.revision >= 0) return {
        revision: c.revision, confirmed: valid(c.confirmed) ? c.confirmed : null, pending: c.pending === 'auto' && window.__insAnim ? window.__insAnim.get() : valid(c.pending) ? c.pending : null
      };
    } catch (e) {}
    return { revision: 0, confirmed: null, pending: null };
  }
  function persist(s) {
    try { localStorage.setItem(s.key, JSON.stringify({ revision: s.revision, confirmed: s.confirmed, pending: s.pending })); } catch (e) {}
  }
  function apply(v) {
    if (!valid(v) || !window.__insAnim) return;
    applying = true;
    try { window.__insAnim.set(v === 'auto' ? window.__insAnim.get() : v); } finally { applying = false; }
  }
  function context(skipApply) {
    var n = nativeInfo(), uid = Number(window.__insUid) || 0;
    if (!n || !uid || !window.__insAnim) return null;
    if (active && active.uid === uid && active.hwid === n.hwid) return active;
    var key = 'ins_device_settings_' + uid + '_' + n.hwid, cache = readCache(key);
    active = { uid: uid, hwid: n.hwid, key: key, revision: cache.revision, confirmed: cache.confirmed,
      pending: cache.pending, seq: 0, busy: false, attempts: 0, timer: 0 };
    if (!skipApply) apply(active.pending || active.confirmed);
    return active;
  }
  function current(s) { return active === s && Number(window.__insUid) === s.uid; }
  function request(s, method, payload) {
    var n = nativeInfo(); if (!n || n.hwid !== s.hwid || !current(s)) return Promise.reject(new Error('account'));
    var ctl = new AbortController(), timeout = setTimeout(function () { ctl.abort(); }, 8000);
    return fetch('/api/device-settings', { method: method, headers: { 'X-App-Token': n.token, 'X-Hwid': s.hwid, 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined, cache: 'no-store', signal: ctl.signal })
      .then(function (r) { if (!r.ok) { var e = new Error('server'); e.code = r.status; throw e; }
        return r.json();
      }).then(function (v) { if (!v || !Number.isInteger(v.revision) || v.revision < 0 || (v.animation !== null && !valid(v.animation))) throw new Error('response'); return v;
      }).finally(function () { clearTimeout(timeout); });
  }
  async function sync(s) {
    if (!s || !current(s) || s.busy) return;
    s.busy = true; s.attempts++; status(s.pending ? 'pending' : 'loading');
    try {
      for (var tries = 0; tries < 3 && current(s); tries++) {
        var seq = s.seq, remote = await request(s, 'GET'); if (!current(s)) return;
        s.revision = remote.revision; s.confirmed = remote.animation;
        if (!s.pending && remote.animation === 'auto' && window.__insAnim) s.pending = window.__insAnim.get();
        if (!s.pending && seq === s.seq) {
          if (remote.animation !== null) apply(remote.animation);
          else {
            var local = window.__insAnim.getPref && window.__insAnim.getPref();
            if (valid(local)) s.pending = local;
          }
        }
        persist(s); release();
        if (!s.pending) { status('saved'); break; }
        var desired = s.pending;
        try {
          var result = await request(s, 'PATCH', { animation: desired, revision: s.revision });
          if (!current(s)) return;
          s.revision = result.revision; s.confirmed = result.animation;
          if (s.pending === desired) s.pending = null;
          persist(s); status(s.pending ? 'pending' : 'saved');
          if (!s.pending) break;
        } catch (e) { if (e.code === 409) continue; throw e; }
      }
      if (current(s) && s.pending) status('pending');
    } catch (e) {
      if (current(s)) {
        release(); status(s.pending ? 'pending' : 'local');
        if (s.attempts < 3 && e.code !== 401 && e.code !== 404) {
          clearTimeout(s.timer); s.timer = setTimeout(function () { sync(s); }, s.attempts * 5000);
        }
      }
    } finally { s.busy = false; }
  }
  function start(retry) { var s = context(); if (!s) { if (!nativeInfo()) release(); status('local'); return; }
    if (retry) { s.attempts = 0; clearTimeout(s.timer); } if (s.attempts === 0) sync(s);
  }
  document.addEventListener('ins:animation-changed', function (e) {
    if (applying) return; release();
    var s = context(true), value = e.detail && e.detail.animation;
    if (!s || !valid(value)) { status('local'); return; }
    s.pending = value; s.seq++; s.attempts = 0; clearTimeout(s.timer); persist(s); status('pending'); sync(s);
  });
  document.addEventListener('ins:me-updated', function () { start(false); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(true); });
  window.addEventListener('online', function () { start(true); });
  window.addEventListener('ins:vpn', function (e) { if (e.detail && e.detail.state === 'connected' && active && !active.busy && Date.now() - lastConnection > 30000) {
    lastConnection = Date.now(); start(true);
  } });
  setTimeout(function () { start(false); }, 0);
})();
