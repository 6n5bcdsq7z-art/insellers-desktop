(function () {
  'use strict';
  // Полоска по контуру главной кнопки — управляется скоростью, а не CSS-анимацией:
  //  не подключено  — обычная скорость, ярче;
  //  подключаемся   — медленнее и тусклее;
  //  подключено     — плавно тормозит и гаснет совсем, пока не нажмут «Отключить»;
  //  отключаемся    — снова медленно трогается.
  var btn = document.getElementById('btn-download');
  var rect = btn && btn.querySelector('.btn-run rect');
  var svg = btn && btn.querySelector('.btn-run');
  if (!rect || !svg) return;
  document.documentElement.classList.add('js-btnrun');
  var MODES = {
    disconnected:  { speed: 100 / 5.2, op: 1 },
    connecting:    { speed: 100 / 10,  op: 0.5 },
    connected:     { speed: 0,         op: 0 },   // 29.09 (владелец): замершая полоска на «Отключить» не нужна - плавно гаснет
    disconnecting: { speed: 100 / 10,  op: 0.5 }
  };
  var off = 0, speed = MODES.disconnected.speed, op = 1, last = performance.now();
  // 30.09 03:50 (владелец: расход меньше): 30 кадров/с; когда полоска стоит и погасла (подключено) - не трогаем стиль совсем
  var idle = false;
  function frame(t) {
    // 30.09 13:40: между кадрами спим таймером, в свёрнутом окне и когда полоска погасла - проверка 4 раза/с
    if (document.hidden || document.body.classList.contains('calm') || (document.body.getAttribute('data-page') || 'home') !== 'home') { last = t; later(document.hidden ? 500 : 250); return; }   // 02.10: кнопка только на главной - на других вкладках не крутим   // спокойный режим - полоска стоит
    if (t - last < 31) { later(31 - (t - last) - 4); return; }
    var dt = Math.min(0.1, (t - last) / 1000); last = t;
    var st = document.body.getAttribute('data-state') || 'disconnected';
    var m = (st === 'disconnected' && document.body.classList.contains('remote-on') && document.body.classList.contains('via-off')) ? MODES.connected : (MODES[st] || MODES.disconnected);
    // плавное приближение к нужной скорости и яркости (торможение ~2 с, разгон ~1 с)
    var k = m.speed < speed ? 1.6 : 2.6;
    speed += (m.speed - speed) * Math.min(1, dt * k);
    if (Math.abs(speed - m.speed) < 0.05) speed = m.speed;
    op += (m.op - op) * Math.min(1, dt * 2.5);
    off = (off - speed * dt) % 100;
    var still = speed === 0 && op < 0.005;
    if (!(still && idle)) { rect.style.strokeDashoffset = off.toFixed(2); svg.style.opacity = still ? '0' : op.toFixed(3); }
    idle = still;
    later(still ? 250 : 19);
  }
  function later(ms) { if (ms > 2) setTimeout(function () { requestAnimationFrame(frame); }, ms); else requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
})();
