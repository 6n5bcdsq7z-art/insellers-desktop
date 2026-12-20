/* 02.10 (владелец: «во всём приложении плавная анимация»): общие правила для всех экранов, окон и админки.
   1) Цифры не прыгают: смена числа в тексте (textContent / узел текста / insMorph) - перетекание 320 мс от старого значения
      к новому (только одно число с подписью; время «12:34», даты, номера и версии не трогаем; перелистывание цифр на главной - своё).
   2) Блоки не появляются рывком: el.hidden = false / снятие атрибута hidden - мягкое появление (прозрачность + сдвиг 6 px, 260 мс),
      el.hidden = true - так же исчезает (200 мс), потом прячется.
   3) insMorph(el, html) - вместо el.innerHTML = html для повторной отрисовки: меняет только отличающиеся узлы.
   Режим «Минимум» (body.noanim) и «уменьшение движения» в системе - всё мгновенно. Таймеров нет: только requestAnimationFrame
   на время анимации. Не трогать элемент: атрибут data-noanim (на нём или предке). */
(function () {
  'use strict';
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  function off() { return (RM && RM.matches) || document.hidden || (document.body && document.body.classList.contains('noanim')); }
  function opted(el) { return !!(el && el.closest && el.closest('[data-noanim],.roll,.cd-roll,svg text')); }

  // ---------- 1. числа ----------
  var NUM = /^([^\d-]*?)(-?\d{1,3}(?:[   ]\d{3})+|-?\d+)([.,]\d+)?([^\d]*)$/;
  function parse(s) {
    var m = NUM.exec(s); if (!m) return null;
    if (/\d[:.]\d\d?[:.]/.test(s) || /[#№]\s*$/.test(m[1]) || /^0\d/.test(m[2])) return null;   // время, даты, номера
    var intp = m[2], frac = m[3] || '', sep = (intp.match(/[   ]/) || [''])[0];
    var v = parseFloat(intp.replace(/[   ]/g, '') + (frac ? '.' + frac.slice(1) : ''));
    return isNaN(v) ? null : { p: m[1], s: m[4], v: v, dec: frac ? frac.length - 1 : 0, comma: frac.charAt(0) === ',', sep: sep };
  }
  function fmt(o, v) {
    var t = Math.abs(v).toFixed(o.dec).split('.'), i = t[0];
    if (o.sep) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, o.sep);
    return o.p + (v < 0 ? '-' : '') + i + (t[1] ? (o.comma ? ',' : '.') + t[1] : '') + o.s;
  }
  var busy = new WeakMap(), mine = new WeakMap();
  // 02.10: текст меняется чаще раза в 120 мс - его анимирует сам код (отсчёт, спидометр): второе движение не добавляем 1 с
  var lastChg = new WeakMap(), selfAnim = new WeakMap();
  function selfAnimated(el, node) {
    if (!el || typeof el !== 'object') return false;   // 02.10 04:40: текстовый узел уже отсоединён (parentNode = null) - WeakMap падал
    var now = performance.now(), l = lastChg.get(el);
    lastChg.set(el, now);
    if (l && now - l < 120) {
      selfAnim.set(el, now);
      var b = busy.get(node); if (b) { cancelAnimationFrame(b); busy.delete(node); }
      return true;
    }
    var s = selfAnim.get(el);
    return !!(s && now - s < 1000);
  }   // mine: что записали сами (наблюдатель видит свои кадры)
  function tweenText(node, oldText, newText) {
    if (!node || !node.parentNode || off() || oldText === newText || opted(node.parentNode) || selfAnimated(node.parentNode, node)) return;
    var a = parse(oldText.trim()), b = parse(newText.trim());
    if (!a || !b || a.p !== b.p || a.s !== b.s || a.v === b.v) return;
    var lead = newText.match(/^\s*/)[0], tail = newText.match(/\s*$/)[0];
    var t0 = 0, D = 320, prev = busy.get(node); if (prev) cancelAnimationFrame(prev);
    function set(x) { mine.set(node, x); node.data = x; }
    set(oldText);
    busy.set(node, requestAnimationFrame(function step(now) {
      if (!t0) t0 = now;
      var p = Math.min(1, (now - t0) / D), k = 1 - Math.pow(1 - p, 3);
      if (p >= 1 || !node.isConnected) { set(newText); busy.delete(node); return; }
      set(lead + fmt(b, a.v + (b.v - a.v) * k) + tail);
      busy.set(node, requestAnimationFrame(step));
    }));
  }

  // ---------- 2. появление / исчезновение ----------
  var D_IN = { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' }, D_OUT = { duration: 200, easing: 'ease-in' };
  var OUT = new WeakMap(), MINE = new WeakSet();
  function animIn(el) {
    if (off() || !el.animate || opted(el) || !el.isConnected) return;
    try { el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], D_IN); } catch (e) {}
  }
  var hd = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidden');
  if (hd && hd.set && hd.get) {
    Object.defineProperty(HTMLElement.prototype, 'hidden', {
      configurable: true, enumerable: hd.enumerable,
      get: function () { return OUT.has(this) ? true : hd.get.call(this); },
      set: function (v) {
        var el = this, want = !!v, o = OUT.get(el);
        if (o) { OUT.delete(el); try { o.cancel(); } catch (e) {} }
        var now = hd.get.call(el);
        if (want === now) return;
        if (off() || !el.animate || !el.isConnected || opted(el) || !el.getClientRects().length && want) { hd.set.call(el, want); return; }
        if (!want) { MINE.add(el); hd.set.call(el, false); animIn(el); return; }
        var an;
        try { an = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(4px)' }], D_OUT); } catch (e) { hd.set.call(el, true); return; }
        OUT.set(el, an);
        an.onfinish = function () { if (OUT.get(el) === an) { OUT.delete(el); hd.set.call(el, true); } };
      }
    });
  }

  // ---------- 3. перерисовка только изменившегося ----------
  function same(a, b) {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType !== 1) return true;
    return a.tagName === b.tagName && (a.id || '') === (b.id || '') && (a.getAttribute('data-key') || '') === (b.getAttribute('data-key') || '');
  }
  function patch(a, b) {
    if (a.nodeType === 3 || a.nodeType === 8) { if (a.data !== b.data) a.data = b.data; return; }
    if (a.nodeType !== 1) return;
    var i, at;
    for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i].name; if (!b.hasAttribute(at)) a.removeAttribute(at); }
    for (i = 0; i < b.attributes.length; i++) { at = b.attributes[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
    if (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') return;   // ввод человека не трогаем
    kids(a, b);
  }
  function kids(a, b) {
    var bn = b.childNodes, i;
    for (i = 0; i < bn.length; i++) {
      var x = a.childNodes[i], y = bn[i];
      if (!x) { a.appendChild(y.cloneNode(true)); continue; }
      if (same(x, y)) patch(x, y); else a.replaceChild(y.cloneNode(true), x);
    }
    while (a.childNodes.length > bn.length) a.removeChild(a.lastChild);
  }
  window.insMorph = function (el, html) {
    if (!el) return;
    if (!el.firstChild) { el.innerHTML = html; return; }
    var t = document.createElement('template'); t.innerHTML = html; kids(el, t.content);
  };

  // ---------- наблюдатель: числа в тексте и снятие hidden атрибутом ----------
  function start() {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === 'characterData') {
          var tn = m.target;
          if (mine.get(tn) === tn.data) continue;          // свой кадр анимации
          if (busy.has(tn)) { cancelAnimationFrame(busy.get(tn)); busy.delete(tn); }
          if (m.oldValue != null) tweenText(tn, mine.get(tn) && busy.has(tn) ? mine.get(tn) : m.oldValue, tn.data);
        }
        else if (m.type === 'attributes') {
          var el = m.target;
          if (m.oldValue != null && !el.hasAttribute('hidden') && !MINE.has(el)) animIn(el);
          MINE.delete(el);
        } else if (m.removedNodes.length === 1 && m.addedNodes.length === 1 && m.removedNodes[0].nodeType === 3 && m.addedNodes[0].nodeType === 3
                   && m.target.childNodes.length === 1) {
          tweenText(m.addedNodes[0], m.removedNodes[0].data, m.addedNodes[0].data);   // el.textContent = '…'
        }
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, characterDataOldValue: true,
                                attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
