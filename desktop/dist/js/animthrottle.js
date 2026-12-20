(function () {
  'use strict';
  // 30.09 03:55 (владелец: «анимацию оставь как есть, но расход меньше в разы»).
  // Бесконечные CSS-анимации, которые браузер не умеет отдать видеокарте (перелив золота по тексту - background-position,
  // пульс SVG-колец, свечения box-shadow/filter, бегущая рамка кнопок --a), перерисовывали страницу КАЖДЫЙ кадр - 60 раз/с,
  // на экранах 120 Гц - 120. Те же самые анимации (те же ключевые кадры и плавность) теперь двигаем сами 20 раз в секунду:
  // рисунок тот же, работы в 3-6 раз меньше. Прозрачность/сдвиг HTML-элементов браузер и так делает на видеокарте - их не трогаем.
  if (!document.getAnimations || !window.CSSAnimation) return;
  var FPS = 20, managed = [], seen = typeof WeakSet === 'function' ? new WeakSet() : null;
  var CHEAP = { opacity: 1, transform: 1, offset: 1, computedOffset: 1, easing: 1, composite: 1 };
  function heavy(a) {
    try {
      var t = a.effect && a.effect.target; if (!t) return false;
      if (a.effect.getTiming().iterations !== Infinity) return false;
      if (window.SVGElement && t instanceof SVGElement) return true;            // SVG перерисовывается всегда
      var ks = a.effect.getKeyframes();
      for (var i = 0; i < ks.length; i++) for (var k in ks[i]) if (!CHEAP[k]) return true;
      return false;
    } catch (e) { return false; }
  }
  function scan() {
    if (document.hidden || window.__INS_BG) return;
    var list = document.getAnimations();
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!(a instanceof CSSAnimation) || (seen && seen.has(a))) continue;
      if (seen) seen.add(a);
      if (!heavy(a)) continue;
      var base = a.currentTime || 0;
      try { a.pause(); } catch (e) { continue; }
      var tm0 = a.effect.getTiming();
      managed.push({ a: a, base: base, t0: performance.now(), st: statics(a), cur: -2, d: +tm0.duration || 0, dl: tm0.delay || 0 });
    }
    // снятые со страницы - забываем
    managed = managed.filter(function (m) { var t = m.a.effect && m.a.effect.target; return t && (t.isConnected !== false) && m.a.playState !== 'idle'; });
  }
  // 30.09 13:40 (владелец: «батарея греется»): у многих анимаций долгие паузы (блик стоит 55% времени, свечение кнопки - 50%).
  // В паузе значение не меняется - не трогаем анимацию вовсе (раньше всё равно пересчитывали стиль 20 раз/с).
  // statics = отрезки прогресса [от, до], где соседние ключевые кадры одинаковы.
  function statics(a) {
    try {
      var tm = a.effect.getTiming(); if (tm.direction && tm.direction !== 'normal') return [];
      var ks = a.effect.getKeyframes(), out = [];
      var SKIP = { offset: 1, computedOffset: 1, easing: 1, composite: 1 };
      function val(k) { var o = {}; for (var p in k) if (!SKIP[p]) o[p] = k[p]; return JSON.stringify(o); }
      for (var i = 0; i + 1 < ks.length; i++) {
        var a0 = ks[i].computedOffset, a1 = ks[i + 1].computedOffset;
        if (a1 > a0 && val(ks[i]) === val(ks[i + 1])) out.push([a0, a1]);
      }
      return out;
    } catch (e) { return []; }
  }
  function phase(m, ct) {
    if (!m.st.length) return -1;
    var d = m.d; if (!(d > 0)) return -1;           // длительность запомнена при scan: getTiming() в каждом кадре заставлял пересчитывать стили
    var loc = ct - m.dl; if (loc < 0) return -1;
    var f = (loc % d) / d;
    for (var i = 0; i < m.st.length; i++) if (f >= m.st[i][0] && f <= m.st[i][1]) return i;
    return -1;
  }
  function hiddenSheet(el) { var s = el.closest && el.closest('.sheet'); return s && !s.classList.contains('is-open'); }
  function hiddenPage(el) {
    var p = el.closest && el.closest('.page'), active = document.body.getAttribute('data-page');
    return p && active && !p.classList.contains('page-' + active);
  }
  function tick() {
    if (document.hidden || window.__INS_BG) return;   // 30.09: окно ПК свёрнуто/скрыто - анимации стоят
    var now = performance.now(), calm = document.body.classList.contains('calm');   // спокойный режим - стоим
    for (var i = 0; i < managed.length; i++) {
      var m = managed[i], t = m.a.effect && m.a.effect.target;
      if (!t) continue;
      var el = t.nodeType === 1 ? t : t.parentElement;
      if (el && (hiddenSheet(el) || hiddenPage(el) || (calm && !el.closest('.ad-bar,.sheet')))) { m.t0 = now - ((m.ct == null ? m.base : m.ct) - m.base); continue; }   // закрытое окно - стоим
      var ct = m.base + (now - m.t0), ph = phase(m, ct);
      if (ph >= 0 && ph === m.cur) continue;          // стоим в паузе, значение уже выставлено
      m.cur = ph;
      try { m.a.currentTime = ct; m.ct = ct; } catch (e) {}
    }
  }
  var tickTimer = null, scanTimer = null, bootTimer = null, pausedAt = null;
  function syncActivity() {
    var now = performance.now();
    if (document.hidden || window.__INS_BG) {
      if (pausedAt === null) pausedAt = now;
      clearInterval(tickTimer); clearInterval(scanTimer); clearTimeout(bootTimer);
      tickTimer = scanTimer = bootTimer = null;
      return;
    }
    if (tickTimer !== null) return;
    if (pausedAt !== null) {
      var gap = now - pausedAt;
      managed.forEach(function (m) { m.t0 += gap; });
      pausedAt = null; scan(); tick();
    }
    tickTimer = setInterval(tick, Math.round(1000 / FPS));
    scanTimer = setInterval(scan, 1000);
    bootTimer = setTimeout(scan, 300);
  }
  document.addEventListener('visibilitychange', syncActivity);
  window.addEventListener('ins:bg', syncActivity);
  document.addEventListener('pagechange', tick);
  syncActivity();
  window.INS_ANIM_STATS = function () { return { managed: managed.length, fps: FPS }; };
})();
