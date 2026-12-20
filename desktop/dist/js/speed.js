(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  var H = {};
  function authHeaders() {
    if (tg && tg.initData) return {'X-Telegram-Init-Data': tg.initData};
    var native = window.InsellersNative;
    try { var token = native && native.getToken && native.getToken(); if (token) return {'X-App-Token': token}; } catch (e) {}
    return {};
  }

  /* ---------- шкала ---------- */
  var SCALE = [0, 5, 10, 25, 50, 100, 250, 500, 1000];
  var R = 118, C = 2 * Math.PI * R, ARC = C * 0.75, START = 135; // 270° дуга, начало слева-снизу
  function frac(v) {
    if (v <= 0) return 0;
    for (var i = 1; i < SCALE.length; i++) {
      if (v <= SCALE[i]) return (i - 1 + (v - SCALE[i - 1]) / (SCALE[i] - SCALE[i - 1])) / (SCALE.length - 1);
    }
    return 1;
  }
  function polar(deg, r) { var a = deg * Math.PI / 180; return [150 + Math.cos(a) * r, 150 + Math.sin(a) * r]; }

  var track = document.querySelector('.g-track'), fill = $('g-fill'), glow = $('g-fill-glow'), tip = $('g-tip'), tipG = $('g-tip-glow');
  [track, fill, glow].forEach(function (c) { c.setAttribute('transform', 'rotate(' + START + ' 150 150)'); });
  track.style.strokeDasharray = ARC + ' ' + C;

  var NS = 'http://www.w3.org/2000/svg', ticks = $('g-ticks'), labels = $('g-labels');
  for (var t = 0; t <= 48; t++) {
    var deg = START + 270 * t / 48, major = t % 6 === 0;
    var p1 = polar(deg, major ? 132 : 134), p2 = polar(deg, 139);
    var l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', p1[0]); l.setAttribute('y1', p1[1]); l.setAttribute('x2', p2[0]); l.setAttribute('y2', p2[1]);
    l.setAttribute('class', major ? 'g-tick g-tick-major' : 'g-tick');
    ticks.appendChild(l);
  }
  SCALE.forEach(function (v, i) {
    var deg = START + 270 * i / (SCALE.length - 1), p = polar(deg, 98);
    var tx = document.createElementNS(NS, 'text');
    tx.setAttribute('x', p[0]); tx.setAttribute('y', p[1] + 3.5); tx.setAttribute('class', 'g-label');
    tx.setAttribute('text-anchor', 'middle'); tx.textContent = v;
    labels.appendChild(tx);
  });

  var shown = 0, target = 0;
  function setGauge(v) { target = v; }

  // бегущие блики по заполненной дуге + искры с кончика
  var pulseEls = Array.prototype.slice.call(document.querySelectorAll('#g-pulses circle'));
  pulseEls.forEach(function (c) { c.setAttribute('transform', 'rotate(' + START + ' 150 150)'); });
  var pulses = [0, 0.33, 0.66].map(function (ph) { return { ph: ph }; });
  var cv = $('g-sparks'), cx2 = cv.getContext('2d'), cvW = 0, cvH = 0, sparks = [];
  function sizeCv() {
    var r = { width: cv.clientWidth, height: cv.clientHeight }, dpr = Math.min(window.devicePixelRatio || 1, 2);   // 02.10: размер без учёта анимации перехода (getBoundingClientRect ловил сдвиг/масштаб)
    if (!r.width) return;
    // 02.10 (владелец: «при входе в Скорость что-то мигает»): размер тот же - холст не трогаем (присвоение width стирает рисунок)
    if (Math.round(r.width * dpr) === cv.width && Math.round(r.height * dpr) === cv.height) return;
    cvW = r.width; cvH = r.height; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    cx2.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', sizeCv);
  document.addEventListener('pagechange', function (e) { if (e.detail === 'speed') { idleDrawn = false; sizeCv(); setTimeout(sizeCv, 30); } });
  var lastT = performance.now(), idleDrawn = false;

  (function anim(t) {
    t = t || performance.now();
    // 30.09 13:40 (владелец: «батарея греется»): этот цикл крутился 60-120 раз/с на ЛЮБОЙ вкладке, даже когда замер не идёт.
    // Теперь: ничего не движется - проверка 4 раза/с; замер идёт - 30 кадров/с (как остальные анимации)
    var settled = Math.abs(target - shown) < 0.01 && !running && !sparks.length;
    if (document.hidden || window.__INS_BG || (settled && (document.body.getAttribute('data-page') !== 'speed' || idleDrawn))) {
      lastT = t; setTimeout(function () { requestAnimationFrame(anim); }, 250); return;
    }
    idleDrawn = settled;
    if (t - lastT < 31) { setTimeout(function () { requestAnimationFrame(anim); }, Math.max(0, 31 - (t - lastT) - 4)); return; }
    var dt = Math.min(50, t - lastT); lastT = t;
    shown += (target - shown) * 0.12;
    var f = frac(shown), len = Math.max(0.001, ARC * f);
    fill.style.strokeDasharray = len + ' ' + C;
    glow.style.strokeDasharray = len + ' ' + C;
    var ang = START + 270 * f, p = polar(ang, R);
    tip.setAttribute('cx', p[0]); tip.setAttribute('cy', p[1]);
    tipG.setAttribute('cx', p[0]); tipG.setAttribute('cy', p[1]);

    var noEffects = document.body.classList.contains('noanim') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var lightEffects = document.body.classList.contains('lite');
    var live = running && len > 12 && !noEffects;
    if (noEffects) sparks.length = 0;
    pulses.forEach(function (pu, i) {
      var core = pulseEls[i * 2 + 1], halo = pulseEls[i * 2];
      if (!live) { core.style.opacity = 0; halo.style.opacity = 0; return; }
      pu.ph += dt / 1100;                     // один проход ~1.1 с
      var x = pu.ph % 1, seg = Math.min(34, len * 0.35), pos = x * len;
      var a = Math.sin(Math.PI * x);          // появление и затухание по краям
      var dash = seg + ' ' + (C + 50);
      var off = -(pos - seg);
      core.style.strokeDasharray = dash; core.style.strokeDashoffset = off; core.style.opacity = (0.9 * a).toFixed(3);
      halo.style.strokeDasharray = dash; halo.style.strokeDashoffset = off; halo.style.opacity = (0.7 * a).toFixed(3);
    });

    if (cvW) {
      var k = cvW / 300, px = p[0] * k, py = p[1] * k, rad = ang * Math.PI / 180;
      if (live) {
        var n = lightEffects ? 1 : 1 + (target > 50 ? 2 : target > 10 ? 1 : 0);
        for (var e = 0; e < n; e++) {
          var spread = (Math.random() - 0.5) * 1.1, sp = 0.03 + Math.random() * 0.07;
          var dir = rad + spread + (Math.random() < 0.5 ? 0 : Math.PI / 2); // наружу и вдоль дуги
          sparks.push({ x: px, y: py, vx: Math.cos(dir) * sp, vy: Math.sin(dir) * sp, life: 500 + Math.random() * 600, max: 1100, s: 0.5 + Math.random() * 1.3 });
        }
      }
      cx2.clearRect(0, 0, cvW, cvH);
      cx2.globalCompositeOperation = 'lighter';
      for (var q = sparks.length - 1; q >= 0; q--) {
        var S = sparks[q]; S.life -= dt;
        if (S.life <= 0) { sparks.splice(q, 1); continue; }
        S.x += S.vx * dt; S.y += S.vy * dt; S.vy += 0.00002 * dt;
        var al = S.life / S.max;
        cx2.fillStyle = 'rgba(255,' + Math.round(200 + 50 * al) + ',' + Math.round(110 + 110 * al) + ',' + (al * 1.4).toFixed(3) + ')';
        cx2.beginPath(); cx2.arc(S.x, S.y, S.s, 0, 6.283); cx2.fill();
      }
      cx2.globalCompositeOperation = 'source-over';
    }
    setTimeout(function () { requestAnimationFrame(anim); }, 19);
  })();


  /* ---------- 29.09 (владелец): финал замера - подсветка круга и эффекты ---------- */
  var gauge = document.querySelector('.gauge'), svgEl = gauge && gauge.querySelector('svg');
  if (gauge && !gauge.querySelector('.g-halo')) {
    var halo = document.createElement('div'); halo.className = 'g-halo'; gauge.insertBefore(halo, gauge.firstChild);
    var ns = 'http://www.w3.org/2000/svg';
    ['g-done-ring', 'g-done-ring g-done-ring2'].forEach(function (cls) {
      var c = document.createElementNS(ns, 'circle'); c.setAttribute('class', cls);
      c.setAttribute('cx', 150); c.setAttribute('cy', 150); c.setAttribute('r', R); svgEl.appendChild(c);
    });
  }
  var doneT = 0;
  function celebrate() {
    var b = document.body;
    if (b.classList.contains('noanim')) return;
    b.classList.remove('sp-done'); void b.offsetWidth; b.classList.add('sp-done');
    clearTimeout(doneT); doneT = setTimeout(function () { b.classList.remove('sp-done'); }, 2600);
    if (!cvW) sizeCv();
    if (!cvW) return;
    // вспышка искр по всей заполненной дуге и с кончика - наружу
    var k = cvW / 300, f = Math.max(0.08, frac(shown)), lite = b.classList.contains('lite'), N = lite ? 50 : 120;
    for (var i = 0; i < N; i++) {
      var ang = START + 270 * f * Math.random(), rad = ang * Math.PI / 180, q = polar(ang, R);
      var sp = 0.05 + Math.random() * 0.12, dir = rad + (Math.random() - 0.5) * 0.7;
      sparks.push({ x: q[0] * k, y: q[1] * k, vx: Math.cos(dir) * sp, vy: Math.sin(dir) * sp, life: 700 + Math.random() * 900, max: 1600, s: 0.6 + Math.random() * 1.6 });
    }
    var tp = polar(START + 270 * f, R);
    for (var j = 0; j < (lite ? 20 : 45); j++) {
      var d2 = Math.random() * 6.283, s2 = 0.04 + Math.random() * 0.16;
      sparks.push({ x: tp[0] * k, y: tp[1] * k, vx: Math.cos(d2) * s2, vy: Math.sin(d2) * s2, life: 600 + Math.random() * 800, max: 1400, s: 0.8 + Math.random() * 1.8 });
    }
  }

  /* ---------- барабан цифр ---------- */
  var drums = {};
  function D(id, str) {
    str = String(str);
    var d = drums[id] || (drums[id] = { el: $(id), str: null, sig: null, cells: [] });
    if (d.str === str) return;
    d.str = str;
    var sig = str.replace(/[0-9]/g, '0');
    if (sig !== d.sig) {
      d.sig = sig; d.el.innerHTML = ''; d.cells = [];
      for (var i = 0; i < str.length; i++) {
        var ch = str[i];
        if (/[0-9]/.test(ch)) {
          var cell = document.createElement('span'); cell.className = 'dr-cell';
          var strip = document.createElement('span'); strip.className = 'dr-strip';
          for (var n = 0; n < 10; n++) { var g = document.createElement('span'); g.textContent = n; strip.appendChild(g); }
          cell.appendChild(strip); d.el.appendChild(cell); d.cells.push(strip);
        } else {
          var c = document.createElement('span'); c.className = 'dr-ch'; c.textContent = ch; d.el.appendChild(c); d.cells.push(null);
        }
      }
      void d.el.offsetWidth; // новые барабаны прокручиваются от нуля
    }
    for (var j = 0; j < str.length; j++) {
      if (d.cells[j]) d.cells[j].style.transform = 'translateY(' + (-Number(str[j])) + 'em)';
    }
  }

  function fmt(v) { return v >= 100 ? Math.round(v).toString() : v >= 10 ? v.toFixed(1) : v.toFixed(2); }
  function readout(val, unit, phase) {
    D('sp-val', val); $('sp-unit').textContent = unit; $('sp-phase').textContent = phase;
  }
  function phase(ph) {   // 29.09: анимация внутри круга - пинг / загрузка (поток вниз) / отдача (поток вверх)
    document.body.setAttribute('data-sp', ph || '');
  }
  function mark(id) {
    phase({ 'm-ping': 'ping', 'm-jit': 'ping', 'm-down': 'down', 'm-up': 'up' }[id] || '');
    ['m-ping', 'm-jit', 'm-down', 'm-up'].forEach(function (m) { $(m).classList.toggle('is-live', m === id); });
  }
  function haptic(k) { try { tg && tg.HapticFeedback && (k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k)); } catch (e) {} }

  /* ---------- замер ---------- */
  var running = false, aborters = [], xhrs = [];
  function stopAll() {
    aborters.forEach(function (a) { try { a.abort(); } catch (e) {} }); aborters = [];
    xhrs.forEach(function (x) { try { x.abort(); } catch (e) {} }); xhrs = [];
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function checkResponse(r, binary) {
    if (r.status === 401 || r.status === 403) throw new Error('auth');
    if (r.status < 200 || r.status >= 300) throw new Error('http');
    var type = r.headers && r.headers.get('Content-Type') || '';
    if (binary && !/^application\/octet-stream(?:\s*;|$)/i.test(type)) throw new Error('payload');
    if (!binary && /text\/html/i.test(type)) throw new Error('payload');
  }
  async function fetchLimited(url, options, timeoutMs, json) {
    if (!running) throw new Error('cancel');
    var ac = new AbortController(); aborters.push(ac);
    var onAbort, cancelled = new Promise(function (_resolve, reject) { onAbort = function () { reject(new Error(running ? 'timeout' : 'cancel')); };
      ac.signal.addEventListener('abort', onAbort, { once: true }); });
    var timeout = setTimeout(function () { ac.abort(); }, timeoutMs);
    try { return await Promise.race([(async function () {
      var r = await fetch(url, Object.assign({}, options, { signal: ac.signal }));
      if (json) { checkResponse(r, false); return await r.json(); } return r;
    })(), cancelled]); }
    finally { clearTimeout(timeout); ac.signal.removeEventListener('abort', onAbort); aborters = aborters.filter(function (x) { return x !== ac; }); }
  }
  var API_DOWN = '/api/speed/down?mb=25&', API_UP = '/api/speed/up?';
  var EP = {};
  function errorCode(e) {
    return ['auth', 'http', 'payload', 'timeout', 'incomplete'].includes(e.message) ? e.message : 'network';
  }
  async function measurePayload(part, measure, fallback) {
    try { return await measure(); }
    catch (e) {
      if (!running || e.message === 'cancel' || EP[part] === fallback) throw e;
      if (window.INS_LOG) window.INS_LOG('speed.fallback', { stage: part, reason: errorCode(e) });
      EP[part] = fallback;
      return measure();
    }
  }
  async function resolveEndpoints() {
    EP = { ping: '/api/speed/ping?', down: API_DOWN, up: API_UP, direct: false, upDirect: false };
    try {
      var j = await fetchLimited('/api/speed/token', { headers: H, cache: 'no-store' }, 4000, true);
      if (!j.direct || typeof j.query !== 'string' || j.query.length > 256) return;
      var probe = await fetchLimited('/speed/ping?' + j.query + '&r=' + Math.random(), { cache: 'no-store' }, 4000);
      if (probe.status === 204 || probe.status === 200) {
        checkResponse(probe, false);
        EP = { ping: '/speed/ping?' + j.query + '&', down: '/speed/down?' + j.query + '&', up: API_UP, direct: true, upDirect: false };
        if (typeof j.up === 'string' && /^\/speed\/up\?/.test(j.up)) { EP.up = j.up + '&'; EP.upDirect = true; }
      }
      if (window.INS_LOG) window.INS_LOG('speed.path', { direct: EP.direct, up: EP.upDirect, probe: probe.status });
    } catch (e) { if (e.message === 'auth' || !running) throw e; }
  }
  async function measurePing() {
    mark('m-ping'); readout('—', 'мс', 'пинг');
    var times = [], deadline = performance.now() + 10000;
    for (var i = 0; i < 8 && running; i++) {
      var left = deadline - performance.now(); if (left <= 0) throw new Error('timeout');
      var t0 = performance.now();
      var r = await fetchLimited(EP.ping + 'r=' + Math.random(), { headers: EP.direct ? {} : H, cache: 'no-store' }, Math.min(3000, left));
      checkResponse(r, false);
      var dt = performance.now() - t0;
      if (i >= 2) { times.push(dt); readout(Math.round(dt), 'мс', 'пинг'); }
      await sleep(40);
    }
    if (!running) throw new Error('cancel');
    if (!times.length) throw new Error('incomplete');
    var sorted = times.slice().sort(function (a, b) { return a - b; });
    var ping = sorted[Math.floor(sorted.length / 2)], jit = 0;
    for (var j = 1; j < times.length; j++) jit += Math.abs(times[j] - times[j - 1]);
    jit = times.length > 1 ? jit / (times.length - 1) : 0;
    D('r-ping', Math.round(ping)); D('r-jit', Math.round(jit));
  }
  function meter(durationMs, warmMs, onTick) {
    var bytes = 0, previewBytes = null, t0 = performance.now(), samples = [], warmBytes = 0, warmAt = null;
    var iv = setInterval(function () {
      var now = performance.now(), display = previewBytes === null ? bytes : previewBytes;
      samples.push([now, display]);
      while (samples.length > 2 && now - samples[0][0] > 1500) samples.shift();
      var s0 = samples[0], mbps = s0 && now > s0[0] ? (display - s0[1]) * 8 / 1e6 / ((now - s0[0]) / 1000) : 0;
      if (warmAt === null && now - t0 >= warmMs) { warmAt = now; warmBytes = bytes; }
      onTick(mbps);
    }, 110);
    return {
      add: function (n) { bytes += n; },
      preview: function (n) { if (previewBytes === null) previewBytes = 0; previewBytes += n; },
      addSpan: function (n, t1) {
        var now = performance.now(); bytes += n;
        if (warmAt !== null && t1 < warmAt && now > t1) warmBytes += n * Math.min(1, (warmAt - t1) / (now - t1));
      },
      bytes: function () { return bytes; },
      done: function () { return performance.now() - t0 >= durationMs; },
      finish: function () {
        clearInterval(iv);
        var now = performance.now(), seconds = (now - (warmAt === null ? t0 : warmAt)) / 1000;
        return seconds > 0 ? Math.max(0, bytes - (warmAt === null ? 0 : warmBytes)) * 8 / 1e6 / seconds : 0;
      }
    };
  }
  async function measureDown() {
    mark('m-down'); readout('0', 'Мбит/с', 'загрузка');
    var m = meter(4000, 800, function (v) { setGauge(v); readout(fmt(v), 'Мбит/с', 'загрузка'); D('r-down', fmt(v)); });
    var ac = new AbortController(), closed = false, lastByte = 0, result = 0; aborters.push(ac);
    var deadline, ended = new Promise(function (resolve) { ac.signal.addEventListener('abort', resolve, { once: true });
      deadline = setTimeout(function () { closed = true; ac.abort(); }, 4000); });
    var direct = EP.down !== API_DOWN;
    var firstByteDeadline = direct ? setTimeout(function () {
      if (!lastByte) { closed = true; ac.abort(); }
    }, 2000) : null;
    async function stream() {
      while (running && !closed && !m.done()) {
        try {
          var r = await fetch(EP.down + 'r=' + Math.random(), { headers: direct ? {} : H, cache: 'no-store', signal: ac.signal });
          checkResponse(r, true);
          if (!r.body || !r.body.getReader) throw new Error('payload');
          var rd = r.body.getReader();
          try {
            while (running && !closed) {
              var x = await rd.read(); if (x.done || closed || !running) break;
              if (x.value && x.value.length) { m.add(x.value.length); lastByte = performance.now(); }
              if (m.done()) break;
            }
          } finally { try { var cancel = rd.cancel(); if (cancel && cancel.catch) cancel.catch(function () {}); } catch (e) {} }
        } catch (e) {
          if (e.message === 'auth' || e.message === 'http' || e.message === 'payload') throw e;
          if (!running || closed || m.done()) break;
          await sleep(200);
        }
      }
    }
    try {
      await Promise.race([Promise.all([stream(), stream(), stream(), stream()]), ended]);
      if (!running) throw new Error('cancel');
      if (!m.bytes() || performance.now() - lastByte > 5000) throw new Error('incomplete');
    } finally { closed = true; clearTimeout(deadline); clearTimeout(firstByteDeadline); stopAll(); result = m.finish(); }
    D('r-down', fmt(result)); return result;
  }

  var upBlob = (function () {
    var size = 192 * 1024, buf = new Uint8Array(size);
    for (var o = 0; o < size; o += 65536) crypto.getRandomValues(buf.subarray(o, Math.min(o + 65536, size)));
    return new Blob([buf], { type: 'application/octet-stream' });
  })();
  async function measureUp() {
    mark('m-up'); readout('0', 'Мбит/с', 'отдача');
    var m = meter(3500, 700, function (v) { setGauge(v); readout(fmt(v), 'Мбит/с', 'отдача'); D('r-up', fmt(v)); });
    var closed = false, accepted = 0, lastAccepted = 0, result = 0;
    var ac = new AbortController(); aborters.push(ac);
    var deadline, ended = new Promise(function (resolve) { ac.signal.addEventListener('abort', resolve, { once: true });
      deadline = setTimeout(function () { closed = true; stopAll(); }, 3500); });
    function one() {
      return new Promise(function (resolve) {
        var x = new XMLHttpRequest(), last = 0, t1 = performance.now(); xhrs.push(x);
        x.open('POST', EP.up + 'r=' + Math.random());
        if (!EP.upDirect) Object.keys(H).forEach(function (k) { x.setRequestHeader(k, H[k]); });
        x.upload.onprogress = function (e) { if (closed) return; m.preview(Math.max(0, e.loaded - last)); last = e.loaded; };
        x.onloadend = function () {
          xhrs = xhrs.filter(function (r) { return r !== x; });
          var ok = EP.upDirect ? x.status === 204 : x.status >= 200 && x.status < 300;
          if (ok && !EP.upDirect) { try { ok = JSON.parse(x.responseText).bytes === upBlob.size; } catch (e) { ok = false; } }
          if (ok && !closed) { accepted++; lastAccepted = performance.now(); m.addSpan(upBlob.size, t1); m.preview(Math.max(0, upBlob.size - last)); }
          resolve({ status: x.status, ok: ok });
        };
        x.timeout = 3500; x.send(upBlob);
      });
    }
    async function loop() {
      while (running && !closed && !m.done()) {
        var response = await one();
        if (response.status === 401 || response.status === 403) throw new Error('auth');
        if (response.status && !response.ok) throw new Error('payload');
        if (response.status === 0 && !closed && !m.done()) await sleep(150);
      }
    }
    try {
      await Promise.race([Promise.all([loop(), loop(), loop(), loop(), loop(), loop()]), ended]);
      if (!running) throw new Error('cancel');
      if (!accepted || performance.now() - lastAccepted > 5000) throw new Error('incomplete');
    } finally { closed = true; clearTimeout(deadline); stopAll(); result = m.finish(); }
    D('r-up', fmt(result)); return result;
  }

  var btn = $('sp-btn'), btnT = $('sp-btn-t'), finishing = false;
  async function run() {
    if (running) { running = false; finishing = true; stopAll(); return; }
    if (finishing) return;
    running = true; document.body.classList.add('sp-running');
    btnT.textContent = 'ОСТАНОВИТЬ'; haptic('medium');
    ['r-ping', 'r-jit', 'r-down', 'r-up'].forEach(function (id) { D(id, '—'); });
    $('sp-note').textContent = 'Замер занимает до 10 секунд. Не сворачивайте приложение до конца замера';
    var stage = 'ping';
    try {
      if (window.__INS_UPDATING) {
        readout('—', '', 'идёт обновление');
        $('sp-note').textContent = 'Сейчас скачивается обновление - оно занимает канал. Запустите замер после установки.';
        running = false; document.body.classList.remove('sp-running'); btnT.textContent = 'НАЧАТЬ ЗАМЕР';
        return;
      }
      // Keep the existing measurement budget: the native speed test requires credited full-speed time.
      var noAcc = false; try { noAcc = window.__insAccessEnd && !window.__insAccessEnd(); } catch (e) {}
      if (noAcc && window.InsellersNative) {
        readout('—', '', 'до 100 КБ/с');
        $('sp-note').textContent = 'Все сайты доступны до 100 КБ/с. Замер в приложении доступен после начисления времени за ролик, приглашение друга или оплату.';
        running = false; document.body.classList.remove('sp-running'); btnT.textContent = 'НАЧАТЬ ЗАМЕР';
        return;
      }
      H = authHeaders();
      await resolveEndpoints();
      await measurePing();
      if (running) {
        stage = 'down';
        var d = await measurePayload('down', measureDown, API_DOWN);
        setGauge(0); await sleep(300);
      }
      if (running) {
        stage = 'up';
        var u = await measurePayload('up', function () {
          EP.upDirect = EP.up !== API_UP;
          return measureUp();
        }, API_UP);
      }
      if (running) {
        setGauge(d); readout(fmt(d), 'Мбит/с', 'загрузка · итог');
        mark(null); haptic('ok');
        setTimeout(celebrate, 450);   // стрелка успевает вернуться к итогу загрузки
        try { localStorage.setItem('ins_speed_last', JSON.stringify({ schema: 2, at: Date.now(), ping: drums['r-ping'].str, jit: drums['r-jit'].str, down: fmt(d), up: fmt(u), tunnel_verified: false })); } catch (e) {}
        $('sp-note').textContent = 'Скорость до тестового сервера. Прохождение замера через VPN пока не подтверждено.';
        try { localStorage.setItem('ins_last_speed', '↓ ' + fmt(d) + ' ↑ ' + fmt(u) + ' Мбит/с · ' + new Date().toLocaleString('ru-RU')); } catch (e) {}
        if (window.INS_LOG) window.INS_LOG('speed.result', { direct: EP.direct, down_direct: EP.down !== API_DOWN, up_direct: EP.upDirect, path: 'web-to-speed-server', tunnel_verified: false, ping: drums['r-ping'] && drums['r-ping'].str, jit: drums['r-jit'] && drums['r-jit'].str, down: fmt(d), up: fmt(u), net: (navigator.connection && navigator.connection.effectiveType) || '' });
      } else {
        setGauge(0); readout('0', 'Мбит/с', 'остановлено'); mark(null);
        $('sp-note').textContent = 'Замер остановлен';
      }
    } catch (e) {
      if (!running || e.message === 'cancel') {
        stopAll(); setGauge(0); mark(null); readout('0', 'Мбит/с', 'остановлено'); $('sp-note').textContent = 'Замер остановлен';
      } else {
        if (stage !== 'ping') D('r-' + stage, '—');
        if (window.INS_LOG) window.INS_LOG('speed.error', { stage: stage, reason: errorCode(e) });
        stopAll(); setGauge(0); mark(null);
        readout('—', '', e.message === 'auth' ? 'нужно войти' : 'ошибка сети');
        $('sp-note').textContent = e.message === 'auth' ? 'Войдите в приложение и повторите замер.' : e.message === 'incomplete' ? 'Замер не завершился: сервер не подтвердил обмен или передача зависла. Повторите попытку.' : 'Не удалось связаться с сервером замера. Попробуйте ещё раз';
      }
    }
    running = false; finishing = false; document.body.classList.remove('sp-running');
    btnT.textContent = 'ПОВТОРИТЬ ЗАМЕР';
  }
  btn.addEventListener('click', run);

  // последний результат
  try {
    var last = JSON.parse(localStorage.getItem('ins_speed_last') || 'null');
    if (last && last.schema === 2) {
      D('r-ping', last.ping); D('r-jit', last.jit); D('r-down', last.down); D('r-up', last.up);
      var d = new Date(last.at);
      $('sp-note').textContent = 'Последний замер до тестового сервера: ' + d.toLocaleDateString('ru-RU') + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) + '. Маршрут через VPN не подтверждён.';
    }
  } catch (e) {}

  document.addEventListener('pagechange', function (e) { if (e.detail !== 'speed' && running) { running = false; finishing = true; stopAll(); } closeSheet(); });

  /* ---------- подсказки по метрикам ---------- */
  var INFO = {
    'm-ping': {
      t: 'ПИНГ', unit: 'мс', id: 'r-ping',
      d: 'Время, за которое сигнал доходит от Вашего телефона до сервера и обратно. Чем меньше пинг, тем быстрее открываются сайты и тем отзывчивее звонки и игры.',
      lv: [[50, 'отлично', 'Незаметно даже в играх'], [100, 'хорошо', 'Сайты и звонки без задержек'], [200, 'заметно', 'Небольшие задержки в играх и звонках'], [1e9, 'медленно', 'Сайты открываются с паузой']]
    },
    'm-jit': {
      t: 'ДЖИТТЕР', unit: 'мс', id: 'r-jit',
      d: 'Насколько «скачет» пинг от запроса к запросу. Низкий джиттер - связь ровная. Высокий - голос в звонках прерывается, видео подтормаживает, в играх бывают рывки.',
      lv: [[10, 'стабильно', 'Звонки и видео идут ровно'], [30, 'нормально', 'Редкие мелкие подёргивания'], [1e9, 'нестабильно', 'Возможны прерывания в звонках']]
    },
    'm-down': {
      t: 'ЗАГРУЗКА', unit: 'Мбит/с', id: 'r-down', up: true,
      d: 'Скорость получения данных: как быстро грузятся сайты, видео, фото и файлы. Это главная цифра для просмотра YouTube, соцсетей и стримингов.',
      lv: [[5, 'медленно', 'Видео только в низком качестве'], [25, 'хорошо', 'Full HD видео без буферизации'], [50, 'отлично', 'Видео в 4K, быстрые загрузки'], [1e9, 'максимум', 'Летает всё, даже на нескольких устройствах']]
    },
    'm-up': {
      t: 'ОТДАЧА', unit: 'Мбит/с', id: 'r-up', up: true,
      d: 'Скорость отправки данных с Вашего телефона: видеозвонки, отправка фото и видео, публикация сторис, загрузка файлов в облако.',
      lv: [[3, 'медленно', 'Фото и видео отправляются долго'], [10, 'хорошо', 'Видеозвонки в HD без проблем'], [30, 'отлично', 'Видео и файлы улетают мгновенно'], [1e9, 'максимум', 'Хватит для стримов в прямом эфире']]
    }
  };
  var sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span>' +
    '<div class="sheet-title" id="sh-title"></div><p class="sheet-text" id="sh-text"></p>' +
    '<div class="sheet-you" id="sh-you"></div><ul class="sheet-scale" id="sh-scale"></ul>' +
    '<button class="sheet-close" type="button">ПОНЯТНО</button></div>';
  document.body.appendChild(sheet);
  function closeSheet() { sheet.classList.remove('is-open'); }
  sheet.querySelector('.sheet-bg').addEventListener('click', closeSheet);
  sheet.querySelector('.sheet-close').addEventListener('click', closeSheet);

  function levelOf(info, v) {
    var lv = info.lv;
    for (var i = 0; i < lv.length; i++) {
      if (info.up ? v < lv[i][0] : v <= lv[i][0]) return i;
    }
    return lv.length - 1;
  }
  function openInfo(key) {
    var info = INFO[key]; if (!info) return;
    haptic('light');
    $('sh-title').textContent = info.t;
    $('sh-text').textContent = info.d;
    var cur = drums[info.id] && drums[info.id].str, v = parseFloat(cur);
    var li = isNaN(v) ? -1 : levelOf(info, v);
    var you = $('sh-you');
    if (li >= 0) {
      var good = info.up ? li >= 1 : li <= 1;
      you.className = 'sheet-you ' + (good ? 'is-good' : 'is-bad');
      you.innerHTML = '<small>Ваш результат</small><b></b><em></em>';
      you.querySelector('b').textContent = cur + ' ' + info.unit;
      you.querySelector('em').textContent = info.lv[li][1] + ' - ' + info.lv[li][2].toLowerCase();
    } else { you.className = 'sheet-you'; you.innerHTML = '<small>Запустите замер, чтобы увидеть свой результат</small>'; }
    var ul = $('sh-scale'); ul.innerHTML = '';
    var prev = 0;
    info.lv.forEach(function (l, i) {
      var range = l[0] >= 1e9 ? (info.up ? 'от ' + prev : 'больше ' + prev) : (info.up ? (prev ? prev + '–' + l[0] : 'до ' + l[0]) : (prev ? prev + '–' + l[0] : 'до ' + l[0]));
      var row = document.createElement('li');
      if (i === li) row.className = 'is-you';
      row.innerHTML = '<span class="sc-range"></span><span class="sc-name"></span><span class="sc-desc"></span>';
      row.children[0].textContent = range + ' ' + info.unit;
      row.children[1].textContent = l[1];
      row.children[2].textContent = l[2];
      ul.appendChild(row);
      prev = l[0];
    });
    sheet.classList.add('is-open');
  }
  Object.keys(INFO).forEach(function (k) {
    var el = $(k); el.setAttribute('role', 'button');
    var ic = document.createElement('span'); ic.className = 'sp-i'; ic.textContent = 'i'; el.appendChild(ic);
    el.addEventListener('click', function () { openInfo(k); });
  });
})();
