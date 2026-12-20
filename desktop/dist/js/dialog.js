(function () {
  'use strict';
  // Свои окна подтверждения и сообщений в стиле приложения — вместо системных (везде: Telegram, Android, компьютеры).
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  window.insDialog = function (o) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div'); ov.className = 'dlg-ov';
      ov.innerHTML = '<div class="dlg' + (o.close ? ' has-close' : '') + (o.announcement ? ' dlg-announcement' : '') + '">' +
        (o.close ? '<button type="button" class="sheet-x dlg-close" aria-label="Закрыть"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' : '') +
        (o.title ? '<div class="dlg-t">' + esc(o.title) + '</div>' : '') +
        '<p class="dlg-x' + (o.left ? ' is-left' : '') + '">' + esc(o.text || '') + '</p>' +   // 01.10: o.left - список слева (что нового)
        // поле ввода (26.09): o.input = {placeholder, value} - по «ОК» промис вернёт введённый текст
        // 01.10 (владелец): o.input.multiline - большое поле, как в жалобе: переносы строк, растёт вместе с текстом
        (o.input ? (o.input.multiline ? '<textarea class="dlg-in dlg-ta" rows="4" placeholder="' + esc(o.input.placeholder || '') + '">' + esc(o.input.value || '') + '</textarea>' :
          '<input class="dlg-in" type="' + esc(o.input.type || 'text') + '"' + (o.input.min ? ' min="' + esc(o.input.min) + '"' : '') + (o.input.max ? ' max="' + esc(o.input.max) + '"' : '') +
          ' autocomplete="off" placeholder="' + esc(o.input.placeholder || '') + '" value="' + esc(o.input.value || '') + '">' + (o.input.hint != null ? '<small class="dlg-hint">' + esc(o.input.hint) + '</small>' : '')) : '') +
        // несколько числовых полей с подписями (26.09): o.inputs = [{label, value}] - по «ОК» промис вернёт массив строк
        (o.inputs ? '<div class="dlg-ins">' + o.inputs.map(function (x) { return '<label class="dlg-l">' + esc(x.label || '') +
          '<input class="dlg-in dlg-num" type="' + esc(x.type || 'text') + '"' + (x.type ? '' : ' inputmode="numeric"') + (x.min ? ' min="' + esc(x.min) + '"' : '') + (x.max ? ' max="' + esc(x.max) + '"' : '') + ' autocomplete="off" value="' + esc(x.value == null ? '' : x.value) + '"></label>'; }).join('') + '</div>' : '') +
        // варианты выбора (например «1 день / 3 дня / 7 дней») — промис вернёт v выбранного
        // 01.10 20:10: o.list - кнопки столбиком; x.sub - пояснение мелким под названием
        (o.buttons ? '<div class="dlg-ch' + (o.list ? ' is-list' : '') + '">' + o.buttons.map(function (x, i) { return '<button type="button" class="dlg-c' + (x.cls ? ' ' + esc(x.cls) : '') + '" data-i="' + i + '">' + esc(x.t) + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</button>'; }).join('') + '</div>' : '') +
        '<div class="dlg-b' + (o.stack ? ' is-stack' : '') + '">' +
        (o.cancel === false ? '' : '<button type="button" class="dlg-no">' + esc(o.cancel || 'Отмена') + '</button>') +
        (o.ok === false ? '' : '<button type="button" class="dlg-ok' + (o.danger ? ' is-danger' : '') + '">' + esc(o.ok || 'ОК') + '</button>') + '</div></div>';
      if (Array.isArray(o.photos) && o.photos.length) {
        var gallery = document.createElement('div'); gallery.className = 'ann-gallery';
        o.photos.forEach(function (url, i) {
          var image = document.createElement('img'); image.src = url; image.alt = 'Фото ' + (i+1);
          gallery.appendChild(image);
        });
        ov.querySelector('.dlg-b').before(gallery);
      }
      document.body.appendChild(ov);
      try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('light'); } catch (e) {}
      requestAnimationFrame(function () { ov.classList.add('is-on'); });
      function done(v) { ov.classList.remove('is-on'); setTimeout(function () { ov.remove(); }, 260); resolve(v); }
      var inp = ov.querySelector('.dlg-in');
      var val = function () { return o.inputs ? Array.prototype.map.call(ov.querySelectorAll('.dlg-num'), function (x) { return x.value; }) : (inp ? inp.value : true); };
      var okb = ov.querySelector('.dlg-ok'); if (okb) okb.onclick = function () { done(val()); };
      if (inp) { setTimeout(function () { try { inp.focus(); } catch (e) {} }, 300); Array.prototype.forEach.call(ov.querySelectorAll('.dlg-in:not(.dlg-ta)'), function (x) { x.addEventListener('keydown', function (e) { if (e.key === 'Enter') done(val()); }); }); }
      var ta = ov.querySelector('.dlg-ta');
      if (ta) { var grow = function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, Math.round(window.innerHeight * 0.42)) + 'px'; }; ta.addEventListener('input', grow); setTimeout(grow, 0); }
      Array.prototype.forEach.call(ov.querySelectorAll('.dlg-c'), function (c) { c.onclick = function () { done(o.buttons[+c.getAttribute('data-i')].v); }; });
      var no = ov.querySelector('.dlg-no'); if (no) no.onclick = function () { done(false); };
      var close = ov.querySelector('.dlg-close'); if (close) close.onclick = function () { done(false); };
      ov.addEventListener('click', function (e) { if (e.target === ov) done(false); });
    });
  };
  window.insConfirm = function (text, ok, cancel, danger) { return window.insDialog({ text: text, ok: ok, cancel: cancel, danger: danger }); };
  window.insAlert = function (text, title) { return window.insDialog({ text: text, title: title, ok: 'Понятно', cancel: false }); };
})();
(function () {
  // Любое окно (.sheet) при открытии получает класс enter — содержимое появляется плавно, по очереди.
  var was = new WeakMap();
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      var el = m.target;
      if (!el.classList || !el.classList.contains('sheet')) return;
      var open = el.classList.contains('is-open'), prev = was.get(el) || false;
      if (open && !prev) {
        el.classList.add('enter'); clearTimeout(el._et);
        el._et = setTimeout(function () { el.classList.remove('enter'); }, 900);
      }
      was.set(el, open);
    });
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();

(function () {
  'use strict';
  // Любое окно (.sheet) можно закрыть всегда: крестик в углу, кнопка «Назад» на Android
  // (через историю браузера — WebView приложения делает goBack), кнопка «Назад» в Telegram.
  // Раньше в Android-приложении «Назад» сворачивал приложение, а высокое окно (подарок)
  // закрывалось только тапом по узкой полоске сверху — казалось, что выйти нельзя.
  var tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? window.Telegram.WebApp : null;
  var stack = [], selfBack = 0;
  function top() { return stack[stack.length - 1]; }
  function close(el) { el.classList.remove('is-open'); }
  function addX(el) {
    var card = el.querySelector('.sheet-card');
    if (!card || card.querySelector('.sheet-x')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'sheet-x'; b.setAttribute('aria-label', 'Закрыть');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';
    b.addEventListener('click', function () { close(el); });
    card.appendChild(b);
  }
  function tgBack() {
    if (!tg || !tg.BackButton) return;
    try { if (stack.length) tg.BackButton.show(); else tg.BackButton.hide(); } catch (e) {}
  }
  if (tg && tg.BackButton) { try { tg.BackButton.onClick(function () { var t = top(); if (t) close(t); }); } catch (e) {} }
  window.addEventListener('popstate', function () {
    if (selfBack > 0) { selfBack--; return; }          // это мы сами убрали запись после обычного закрытия
    var t = top(); if (!t) return;
    t._byBack = true; close(t);
  });
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      var el = m.target;
      if (!el.classList || !el.classList.contains('sheet')) return;
      var open = el.classList.contains('is-open'), i = stack.indexOf(el);
      if (open && i < 0) {
        addX(el); stack.push(el);
        document.documentElement.classList.add('sheet-lock');   // 01.10 18:06: страница под окном не прокручивается и не уезжает
        if (!tg) { try { history.pushState({ insSheet: stack.length }, ''); } catch (e) {} }
      } else if (!open && i >= 0) {
        stack.splice(i, 1);
        if (!stack.length) document.documentElement.classList.remove('sheet-lock');
        if (!tg) {
          if (el._byBack) el._byBack = false;
          else { try { if (history.state && history.state.insSheet) { selfBack++; history.back(); } } catch (e) {} }
        }
      }
      tgBack();
    });
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();

(function () {
  'use strict';
  // Свайп вниз закрывает любое окно (.sheet) — как в системных шторках iOS/Android.
  // Тянуть можно за полоску сверху или за содержимое, когда оно прокручено к самому верху.
  // Отпустили ниже четверти высоты или быстрым движением — окно уезжает, иначе пружинит обратно.
  var drag = null;
  function topSheet() {
    var all = document.querySelectorAll('.sheet.is-open');
    return all.length ? all[all.length - 1] : null;
  }
  function scrolledInside(el, card) {        // пользователь листает содержимое — не мешаем
    // 29.09: сама карточка тоже может листаться (админка: .sheet-card overflow:auto) - раньше её не проверяли, и жест вниз
    // в пролистанной админке тянул окно вместо прокрутки вверх
    for (var n = el; n; n = n.parentNode) {
      if (n.nodeType === 1 && n.scrollHeight > n.clientHeight + 2 && n.scrollTop > 0) {
        var oy = getComputedStyle(n).overflowY;
        if (oy === 'auto' || oy === 'scroll') return true;
      }
      if (n === card) break;
    }
    return false;
  }
  function canScrollUp(el, card) {   // можно ли листать содержимое дальше вниз (жест пальцем вверх)
    for (var n = el; n; n = n.parentNode) {
      if (n.nodeType === 1 && n.scrollHeight > n.clientHeight + 2 && n.scrollTop + n.clientHeight < n.scrollHeight - 2) {
        var oy = getComputedStyle(n).overflowY;
        if (oy === 'auto' || oy === 'scroll') return true;
      }
      if (n === card) break;
    }
    return false;
  }
  function setT(card, v, tr) {
    card.style.setProperty('transition', tr || 'none', 'important');
    card.style.transform = v;
  }
  function reset(sheet, card) {
    card.style.removeProperty('transition'); card.style.transform = '';
    var bg = sheet.querySelector('.sheet-bg'); if (bg) { bg.style.transition = ''; bg.style.opacity = ''; }
  }
  document.addEventListener('touchstart', function (e) {
    var sheet = topSheet(); if (!sheet || e.touches.length !== 1) { drag = null; return; }
    var card = sheet.querySelector('.sheet-card'), t = e.target;
    if (!card || !card.contains(t)) { drag = null; return; }
    if (t.closest && t.closest('input, textarea, select, [data-noswipe], #tr-bars')) { drag = null; return; }
    var r = card.getBoundingClientRect(), y = e.touches[0].clientY;
    var onGrip = y - r.top < 44 || !!(t.closest && t.closest('[data-grip]'));   // 30.09 20:40: шапка панели владельца (закреплена сверху) - тянуть можно из любого места прокрутки
    // 01.10 (владелец: «потянул вниз - пусть листается и остановится там»): окно пролистано - жест вниз сначала листает содержимое
    // (где отпустил, там и остановилось), закрывает окно только от самого верха
    if (onGrip && card.scrollTop > 2) onGrip = false;
    if (!onGrip && scrolledInside(t, card)) { drag = null; return; }
    drag = { sheet: sheet, card: card, y0: y, x0: e.touches[0].clientX, t0: Date.now(), dy: 0, on: false, h: r.height };
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!drag) return;
    var tt = e.touches[0], dy = tt.clientY - drag.y0, dx = tt.clientX - drag.x0;
    if (!drag.on) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) { drag = null; return; }   // вбок - не наше
      if (dy < -6) {
        // 01.10 18:06 (владелец: «планка уехала слишком высоко - чтобы можно было чуть сдвинуть и она осталась на месте»):
        // вверх - если содержимое листается, листаем его; если нет - окно чуть подаётся с сопротивлением и пружинит на место
        if (canScrollUp(e.target, drag.card)) { drag = null; return; }
        drag.on = true; drag.up = true; drag.y0 = tt.clientY; dy = 0;
      } else {
        if (dy < 8) return;
        drag.on = true; drag.y0 = tt.clientY; dy = 0;
      }
    }
    if (e.cancelable) e.preventDefault();
    if (drag.up || dy < 0) {
      var up = Math.min(0, dy); drag.dy = 0;
      setT(drag.card, 'translateY(' + (-Math.min(28, Math.pow(-up, 0.72))).toFixed(1) + 'px)');
      if (dy > 0) drag.up = false;
      return;
    }
    drag.dy = Math.max(0, dy);
    var pull = drag.dy < 0 ? 0 : drag.dy;
    setT(drag.card, 'translateY(' + pull + 'px)');
    var bg = drag.sheet.querySelector('.sheet-bg');
    if (bg) { bg.style.transition = 'none'; bg.style.opacity = String(Math.max(0.15, 1 - pull / (drag.h * 1.1))); }
  }, { passive: false });
  function end() {
    if (!drag) return;
    var d = drag; drag = null;
    if (!d.on) return;
    if (d.up && !d.dy) { setT(d.card, '', 'transform .38s cubic-bezier(.2,.9,.25,1.25)'); setTimeout(function () { reset(d.sheet, d.card); }, 400); return; }
    var v = d.dy / Math.max(1, Date.now() - d.t0);           // px/мс
    var bg = d.sheet.querySelector('.sheet-bg');
    if (d.dy > d.h * 0.25 || (v > 0.55 && d.dy > 40)) {
      setT(d.card, 'translateY(105%)', 'transform .24s cubic-bezier(.4,0,1,1)');
      if (bg) { bg.style.transition = 'opacity .24s'; bg.style.opacity = '0'; }
      setTimeout(function () { d.sheet.classList.remove('is-open'); setTimeout(function () { reset(d.sheet, d.card); }, 30); }, 230);
    } else {
      setT(d.card, '', 'transform .32s cubic-bezier(.2,.9,.25,1.15)');
      if (bg) { bg.style.transition = 'opacity .32s'; bg.style.opacity = ''; }
      setTimeout(function () { reset(d.sheet, d.card); }, 340);
    }
  }
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
})();
