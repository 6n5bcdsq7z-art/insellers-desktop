/* First unauthenticated native launch only. Never blocks login on media failure. */
(function () {
  'use strict';
  var native = window.InsellersNative, key = 'ins_intro_seen_v1';
  if (!native || !native.getToken || window.__insIntroDone) return;
  if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) return;
  try {
    if (native.getToken() || (native.getPlatform && native.getPlatform() === 'desktop')) return;
  } catch (e) { return; }
  try { if (localStorage.getItem(key) === '1') return; } catch (e) {}

  var style = document.createElement('style');
  style.textContent = '.ins-intro-open .login-ov{visibility:hidden!important}' +
    '.ins-intro{position:fixed;inset:0;z-index:2147483646;background:#090909;display:flex;align-items:center;justify-content:center;color:#e6c778}' +
    '.ins-intro video{width:100%;height:100%;object-fit:contain}' +
    '.ins-intro-label{position:absolute;text-align:center;font:18px sans-serif;pointer-events:none}' +
    '.ins-intro button{position:absolute;right:16px;top:calc(16px + env(safe-area-inset-top,0px));padding:12px 18px;border:1px solid #a78a42;border-radius:20px;background:#15120deb;color:#f5d58b;font:15px sans-serif;cursor:pointer}' +
    '.ins-intro button:focus-visible{outline:2px solid #f5d58b;outline-offset:3px}';
  document.head.appendChild(style);
  var overlay = document.createElement('div');
  overlay.className = 'ins-intro';
  overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Приветствие INSELLERS VPN');
  var label = document.createElement('div'); label.className = 'ins-intro-label'; label.textContent = 'INSELLERS VPN';
  var video = document.createElement('video');
  video.muted = true; video.defaultMuted = true; video.autoplay = true; video.playsInline = true;
  video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.preload = 'auto';
  var skip = document.createElement('button'); skip.type = 'button'; skip.textContent = 'Пропустить';
  overlay.appendChild(label); overlay.appendChild(video); overlay.appendChild(skip);
  document.body.classList.add('ins-intro-open'); document.body.appendChild(overlay); skip.focus();
  var closed = false, started = false, lastTime = 0, lastProgress = Date.now();
  var loadTimer, maxTimer, watch;
  function remember() { try { localStorage.setItem(key, '1'); } catch (e) {} }
  function finish() {
    if (closed) return;
    closed = true; window.__insIntroDone = true; remember();
    clearTimeout(loadTimer); clearTimeout(maxTimer); clearInterval(watch);
    document.removeEventListener('keydown', onKey);
    video.pause(); video.removeAttribute('src'); video.load();
    overlay.remove(); style.remove(); document.body.classList.remove('ins-intro-open');
    var login = document.getElementById('login-btn'); if (login) login.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); finish(); }
    else if (e.key === 'Tab') { e.preventDefault(); skip.focus(); }
  }
  document.addEventListener('keydown', onKey);
  skip.addEventListener('click', finish);
  video.addEventListener('ended', finish); video.addEventListener('error', finish);
  video.addEventListener('playing', function () {
    if (closed) return;
    started = true; remember(); label.hidden = true; clearTimeout(loadTimer); lastProgress = Date.now();
  });
  loadTimer = setTimeout(finish, 4000);
  maxTimer = setTimeout(finish, 45000);
  watch = setInterval(function () {
    if (!started || closed) return;
    if (video.currentTime > lastTime) { lastTime = video.currentTime; lastProgress = Date.now(); }
    else if (Date.now() - lastProgress > 5000) finish();
  }, 500);
  video.src = '/media/intro-v1.mp4';
  var playing = video.play(); if (playing && playing.catch) playing.catch(finish);
})();
