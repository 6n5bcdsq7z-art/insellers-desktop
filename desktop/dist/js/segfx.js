/* 02.10 04:00 (владелец): «при переключении таких кнопок - крутейшая анимация, как будто кнопка всасывается в соседнюю и
   наполняется». Во всех переключателях-полосках (.st-seg) выбранная плашка - одна общая «капля»: сначала вытягивается к новой
   кнопке (втягивается в неё, слегка сжимаясь), потом догоняет хвостом с пружинкой и наполняется светом. Режим «Минимум» -
   без движения, «Облегчённая» - простое плавное перемещение. Работает от событий (смена класса is-on), без таймеров. */
(function () {
  'use strict';
  var segs = [];
  function lvl() { var b = document.body.classList; return b.contains('noanim') ? 0 : b.contains('lite') ? 1 : 2; }
  function onBtn(seg) { return seg.querySelector('button.is-on'); }
  function rectOf(seg, b) { return { l: b.offsetLeft, w: b.offsetWidth, t: b.offsetTop, h: b.offsetHeight }; }
  // 02.10 04:06 (владелец: «плавучей и быстрой»): одно непрерывное движение. Передний край убегает к новой кнопке быстро, задний
  // догоняет чуть позже и мягче - капля сама вытягивается и стягивается, без остановки посередине
  function setPos(S, r, tr) {
    var s = S.ind.style, W = S.seg.clientWidth;
    s.transition = tr || 'none';
    // Отрицательный right позволяет плашке уходить в прокручиваемую часть ряда флагов.
    s.left = r.l + 'px'; s.right = (W - r.l - r.w) + 'px'; s.top = r.t + 'px'; s.height = r.h + 'px'; s.width = 'auto';
  }
  function go(S, anim) {
    var b = onBtn(S.seg);
    if (!b || !S.seg.offsetWidth) { S.ind.style.opacity = '0'; S.cur = null; return; }
    var to = rectOf(S.seg, b);
    S.ind.style.opacity = '1';
    var from = S.cur && S.cur.b !== b && S.cur.b.isConnected ? rectOf(S.seg, S.cur.b) : null;
    S.cur = { b: b };
    clearTimeout(S.t1);
    var L = lvl();
    if (!anim || !from || L === 0) { setPos(S, to, 'none'); S.ind.classList.remove('is-flow', 'is-fill'); return; }
    var dist = Math.abs(to.l - from.l), k = Math.min(1.35, 0.75 + dist / 400);   // дальше - чуть дольше
    if (L === 1) { setPos(S, to, 'left ' + Math.round(260 * k) + 'ms cubic-bezier(.4,0,.2,1),right ' + Math.round(260 * k) + 'ms cubic-bezier(.4,0,.2,1)'); return; }
    var lead = Math.round(200 * k) + 'ms cubic-bezier(.3,.7,.2,1)', tail = Math.round(340 * k) + 'ms cubic-bezier(.45,0,.15,1.15) ' + Math.round(55 * k) + 'ms';
    var right = to.l > from.l;
    S.ind.classList.remove('is-fill'); S.ind.classList.add('is-flow');
    setPos(S, to, (right ? 'right ' + lead + ',left ' + tail : 'left ' + lead + ',right ' + tail) + ',top .2s,height .2s,border-radius .3s,transform .3s');
    S.t1 = setTimeout(function () { S.ind.classList.remove('is-flow'); void S.ind.offsetWidth; S.ind.classList.add('is-fill'); S.t1 = setTimeout(function () { S.ind.classList.remove('is-fill'); }, 650); }, Math.round(300 * k));
  }
  function attach(seg) {
    if (seg.__segfx) return; seg.__segfx = 1;
    var ind = document.createElement('i'); ind.className = 'seg-ind'; ind.setAttribute('aria-hidden', 'true');
    seg.insertBefore(ind, seg.firstChild); seg.classList.add('has-ind');
    var S = { seg: seg, ind: ind, cur: null };
    segs.push(S);
    new MutationObserver(function () { var b = onBtn(seg); if (!S.cur || !b || S.cur.b !== b) go(S, true); })
      .observe(seg, { subtree: true, attributes: true, attributeFilter: ['class'] });
    if (window.ResizeObserver) new ResizeObserver(function () { go(S, false); }).observe(seg);
    go(S, false);
  }
  function scan(root) { Array.prototype.forEach.call((root || document).querySelectorAll('.st-seg'), attach); }
  function boot() {
    scan();
    // переключатели, которые появляются позже (окна) - подхватываем по событию добавления в документ
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) { if (n.classList && n.classList.contains('st-seg')) attach(n); else if (n.querySelector) scan(n); } }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
