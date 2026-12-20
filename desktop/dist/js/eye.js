(function () {
  'use strict';
  // Всевидящее око: зрачок смотрит в случайные стороны, иногда моргает. Тап - настройки.
  var btn = document.getElementById('eye-btn'), pupil = document.getElementById('eye-pupil');
  if (!btn || !pupil) return;
  var rim = btn.querySelector('.eye-lid > path'), clip = btn.querySelector('#eyeClip path');
  var motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var blinking = false;
  function reduced() { return motion && motion.matches; }
  function look() {
    if (reduced()) return;
    var dirs = [[0, 0], [-6, 0], [6, 0], [-4.5, -1.8], [4.5, -1.8], [-4, 1.5], [4, 1.5], [0, -1.8], [0, 1.6]];
    var d = dirs[Math.floor(Math.random() * dirs.length)];
    pupil.style.transform = 'translate(' + d[0] + 'px,' + d[1] + 'px)';
    if (Math.random() < 0.18) blink();
    setTimeout(look, 900 + Math.random() * 2600);
  }
  function blink() {
    if (blinking || reduced() || !rim || !clip) return;
    blinking = true;
    var start = performance.now();
    function draw(now) {
      var t = Math.max(0, now - start);
      var p = t < 115 ? t / 115 : Math.max(0, 1 - (t - 115) / 205);
      var y = 11 + 9.5 * (1 - Math.cos(Math.PI * p));
      var shape = 'M11.5 20.5 Q24 ' + y + ' 36.5 20.5 Q24 30 11.5 20.5 Z';
      clip.setAttribute('d', shape);
      rim.setAttribute('d', shape);
      if (t < 320) requestAnimationFrame(draw);
      else blinking = false;
    }
    requestAnimationFrame(draw);
  }
  // иногда провожает взглядом касание
  document.addEventListener('pointerdown', function (e) {
    if (reduced()) return;
    var r = btn.getBoundingClientRect();
    var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    var len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    pupil.style.transform = 'translate(' + (dx / len * 6).toFixed(1) + 'px,' + (dy / len * 1.8).toFixed(1) + 'px)';
  });
  // нажатие - только моргает, ничего не открывает
  btn.addEventListener('click', function (e) { e.preventDefault(); blink(); });
  setTimeout(look, 1200);
})();
