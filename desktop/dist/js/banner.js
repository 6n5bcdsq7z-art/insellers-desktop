/* 29.09 20:55 (владелец: «баннер маленький, где скругления»): полоса 72 px (было 56), рамка по высоте рекламы (по центру),
   углы скруглены в страницах сетей. */
/* 29.09 (владелец): постоянный баннер внизу (над вкладками), не двигается, виден всем - деньги за показы на новые серверы.
   Один слот 320x50. Сети по очереди (waterfall из /api/ads/banner): первая, что отдала баннер, показывается; нет рекламы за 3 с -
   следующая; ничего - свой баннер (друг / подписка). Обновление раз в refresh секунд и только пока экран виден (иначе показы
   пустые, сети режут ставку). Журнал: banner.imp (виден >= 1 с), banner.nofill, banner.click - доход по сетям считаем по нему.
   Крипто-сети и Adsterra - только вне Telegram (правила Telegram 7.4, app_only на сервере). */
(function () {
  var tg = window.Telegram && window.Telegram.WebApp, IN_TG = !!(tg && tg.initData);
  var bar = document.getElementById('ad-bar'); if (!bar) return;
  var cfg = null, timer = null, cur = '', seq = 0, impT = null;
  function adAsset(url) {
    var base = cfg && cfg.ad_assets;
    if (!base) return url;
    try { return new URL(url, String(base).replace(/\/?$/, '/')).toString(); } catch (e) { return url; }
  }
  function trustedAdMessage(e) {
    if (!e) return false;
    if (e.origin === location.origin) return true;
    try { return !!cfg && !!cfg.ad_assets && e.origin === new URL(cfg.ad_assets).origin; } catch (x) { return false; }
  }
  // 30.09 18:55 (владелец, Mac: блок A-ADS «Advertise in this ad space» появился ВВЕРХУ окна, поверх заголовка): чужая рекламная рамка
  // вне нашей полосы. Ловим, кто её вставил (стек скрипта), пишем в журнал banner.stray, а рамку A-ADS вне полосы скрываем
  (function strayGuard() {
    var last = 0;
    function check(parent, node) {
      try {
        if (!node || node.nodeType !== 1) return;
        var fr = node.tagName === 'IFRAME' ? [node] : (node.querySelectorAll ? [].slice.call(node.querySelectorAll('iframe')) : []);
        if (!fr.length) return;
        if (parent && (bar.contains(parent) || parent === bar)) return;                       // наша полоса
        if (parent && parent.closest && parent.closest('#ins-ad-video,.ad-wait-ov')) return; // наш плеер / заставка
        fr.forEach(function (f) {
          var src = String(f.getAttribute('src') || f.src || '');
          if (!/a-ads\.com/i.test(src)) return;
          var st = ''; try { st = String(new Error().stack || '').split('\n').slice(2, 6).join(' | ').replace(/\s+/g, ' ').slice(0, 300); } catch (e) {}
          if (Date.now() - last > 20000) { last = Date.now(); log('stray', { src: src.slice(0, 80), parent: parent ? (parent.tagName + (parent.id ? '#' + parent.id : '') + (parent.className ? '.' + String(parent.className).slice(0, 40) : '')) : '', stack: st }); }
          f.style.setProperty('display', 'none', 'important');
        });
      } catch (e) {}
    }
    var ap = Node.prototype.appendChild, ib = Node.prototype.insertBefore;
    Node.prototype.appendChild = function (n) { check(this, n); return ap.apply(this, arguments); };
    Node.prototype.insertBefore = function (n) { check(this, n); return ib.apply(this, arguments); };
  })();
  var requestedHomeHeight = 250;
  function preferredHomeHeight() {
    if (/Android|iPhone|iPad|iPod/.test(navigator.userAgent)) return 100;
    var page = document.querySelector('.page-home'), card = document.querySelector('.connection-card');
    if (!page || !card || !page.clientHeight) return requestedHomeHeight;
    // A VPN status row can change the card height. Keep a live creative
    // in the scrollable Home slot until the viewport itself changes size.
    if (desktop && (desktop.ready || desktop.previous) && desktop.viewport === innerWidth + 'x' + innerHeight) return desktop.height;
    var stage = card.parentElement, st = getComputedStyle(stage);
    var space = page.clientHeight - card.offsetHeight - (parseFloat(st.paddingTop) || 0) - (parseFloat(st.paddingBottom) || 0) - (parseFloat(st.rowGap) || 0);
    return space >= 250 ? 250 : 100;
  }
  function H() {
    var h = {};
    requestedHomeHeight = preferredHomeHeight();
    h['X-Ins-Home-Ad-Height'] = String(requestedHomeHeight);
    if (IN_TG) h['X-Telegram-Init-Data'] = tg.initData;
    else if (window.InsellersNative && window.InsellersNative.getToken) { try { var t = window.InsellersNative.getToken(); if (t) h['X-App-Token'] = t; } catch (e) {} }
    return h;
  }
  function log(ev, data) {
    if (!window.INS_LOG) return;
    if (ev === 'imp' || ev === 'nofill') {
      var body = document.body;
      var state = body.getAttribute('data-state');
      var connected = state === 'connected' || body.classList.contains('remote-on');
      data.vpn = connected ? 'connected' : state === 'disconnected' ? 'off' : 'unknown';
      data.plan = 'unknown';
      if (connected && !body.classList.contains('is-degraded') && !body.classList.contains('is-recovered')) {
        if (body.classList.contains('speed-limited')) data.plan = 'limited';
        else if (window.__insMeAt) data.plan = 'full';
      }
    }
    window.INS_LOG('banner.' + ev, data || {});
  }
  function allowed(n) { return RUN[n.id] && (!n.tg_only || IN_TG) && (!n.app_only || !IN_TG); }
  var scriptLoads = {};
  function loadScript(src) {
    // A failed script element never emits another load/error event. Keep only
    // active/successful loads, remove failures and permit a real network retry.
    if (scriptLoads[src]) return scriptLoads[src];
    var script = document.createElement('script'), timer, settled = false, resolve, reject;
    var promise = new Promise(function (res, rej) { resolve = res; reject = rej; });
    // Cache before insertion: WebView hooks can report an error synchronously.
    scriptLoads[src] = promise;
    function finish(error) {
      if (settled) return;
      settled = true; clearTimeout(timer); script.onload = script.onerror = null;
      if (error) {
        script.remove();
        if (scriptLoads[src] === promise) delete scriptLoads[src];
        reject(error);
      } else resolve();
    }
    script.src = src; script.async = true;
    script.onload = function () { finish(); };
    script.onerror = function () { finish({ nofill: true, why: 'script' }); };
    timer = setTimeout(function () { finish({ nofill: true, why: 'script_timeout' }); }, 4500);
    try { document.head.appendChild(script); } catch (error) { finish({ nofill: true, why: 'script' }); }
    return promise;
  }
  function limit(p, ms) {
    var timer;
    return Promise.race([p, new Promise(function (_, reject) { timer = setTimeout(function () { reject({ timeout: true }); }, ms); })])
      .finally(function () { clearTimeout(timer); });
  }
  // 30.09 04:05 (владелец: «на iPhone реклама уводит на другой сайт, и ролик не засчитался»): рекламные рамки - в «песочнице»:
  // скрипты работают, клик открывает НОВОЕ окно, но увести само приложение на сайт рекламодателя (top.location) рамка не может
  var SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';
  // Wrapper pages centre the creative inside a fixed 320px viewport. Scale that
  // viewport, rather than the reported creative size, to keep its edges in-cell.
  function fitFrame(f) {
    var box = f.parentNode; if (!box) return;
    var w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    // Our wrapper already fits its creative to innerWidth. Give it the real
    // cell width; scaling a 320px wrapper again shrinks the creative twice.
    if (f.__responsiveAd) {
      f.style.setProperty('width', '100%', 'important');
      f.style.setProperty('min-width', '0', 'important');
      f.style.height = Math.min(70, h) + 'px';
      f.style.transform = 'none';
      return;
    }
    var fh = parseFloat(f.style.height) || Number(f.height) || 70;
    var s = Math.min(1, w / 320, h / fh);
    f.style.transform = s < 0.999 ? 'scale(' + s.toFixed(4) + ')' : 'none';
  }
  function fitFrames() { Array.prototype.forEach.call(bar.querySelectorAll('iframe'), fitFrame); }
  // A coloured wrapper alone is not an ad. Inspect only readable documents;
  // inaccessible vendor frames and media still loading remain unknown.
  function frameIsBlank(f) {
    if (!f || !f.__responsiveAd) return false;
    function hasContent(d, depth) {
      var root = d && (d.getElementById('w') || d.body);
      if (!root) return true;
      if ((root.innerText || '').trim()) return true;
      return Array.prototype.some.call(root.querySelectorAll('*'), function (el) {
        if (/^(SCRIPT|STYLE|NOSCRIPT|LINK|META)$/.test(el.tagName)) return false;
        var cs = d.defaultView.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
        if (el.tagName === 'IMG') return !el.complete || el.naturalWidth > 0;
        if (/^(VIDEO|CANVAS|SVG|svg|PICTURE)$/.test(el.tagName)) return true;
        if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
        if (el.tagName === 'IFRAME') {
          if (depth >= 2) return true;
          try { return !el.contentDocument || hasContent(el.contentDocument, depth + 1); } catch (e) { return true; }
        }
        return false;
      });
    }
    try { return !!f.contentDocument && !hasContent(f.contentDocument, 0); } catch (e) { return false; }
  }
  window.addEventListener('resize', fitFrames);
  // A sheet/sidebar or native layout can resize the bar without a window resize.
  var fitScheduled = false;
  if (window.ResizeObserver) new ResizeObserver(function () {
    if (fitScheduled) return;
    fitScheduled = true;
    requestAnimationFrame(function () { fitScheduled = false; fitFrames(); });
  }).observe(bar);

  function frame(box, html, src) {
    var f = document.createElement('iframe'); f.setAttribute('sandbox', SANDBOX);
    f.width = 320; f.height = 50; f.setAttribute('scrolling', 'no'); f.setAttribute('frameborder', '0');
    f.style.cssText = 'border:0;width:320px;height:50px;overflow:hidden;display:block';
    // 29.09 вечер (владелец: белый блок выбивается из тёмного дизайна): у чужой страницы светлая схема, у нашей - тёмная; при
    // несовпадении браузер подкладывает под iframe непрозрачный БЕЛЫЙ фон. Та же схема у рамки - фон прозрачный.
    f.style.colorScheme = 'light';
    if (src) f.src = src; else f.srcdoc = '<!doctype html><html><body style="margin:0;background:transparent">' + html + '</body></html>';
    box.appendChild(f); fitFrame(f);
    return new Promise(function (res) { f.onload = function () { res(); }; setTimeout(res, 2500); });
  }

  // баннер в своей странице на нашем домене: ждём от неё сообщение «реклама появилась», нет за 2,9 с - следующая сеть
  function ownFrame(box, src, tag) {
    var f = document.createElement('iframe'); f.setAttribute('sandbox', SANDBOX); f.setAttribute('scrolling', 'no'); f.setAttribute('frameborder', '0');
    f.__responsiveAd = true;
    // 29.09 19:22 (владелец: в полосе «502 Bad Gateway» поверх рекламы): своя страница прозрачна, пока не сообщила, что реклама
    // нарисовалась, - ошибка сервера (перезапуск при выкладке) или пустая страница больше не видны. Показ сеть считает в момент
    // отрисовки - а она и есть этот момент, так что невидимых показов не добавляется.
    // 29.09 20:45 (владелец): реклама проявляется плавно из фона (0,7 с, чуть снизу вверх), при смене - поверх старой
    f.style.cssText = 'border:0;width:320px;min-width:320px;flex:none;height:70px;transform-origin:50% 50%;overflow:hidden;display:block;color-scheme:light;opacity:0';   // 29.09 21:05: во всю полосу - страница сети сама растягивает рекламу
    f.src = src + (src.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(); box.appendChild(f); fitFrame(f);
    return new Promise(function (res, rej) {
      // 29.09 вечер (ревизия): страница сообщает и причину отказа - err:'script' (скрипт сети не загрузился: заблокирован
      // DNS-фильтром/VPN или сеть недоступна) или err:'noad' (скрипт есть, рекламы нет) - по журналу видно, что чинить
      function on(e) {
        if (e.source !== f.contentWindow || !e.data || e.data.insAd !== tag) return;
        if (e.data.err) { window.removeEventListener('message', on); rej({ nofill: true, why: String(e.data.err).slice(0, 12), bad: e.data.bad, hosts: e.data.hosts }); return; }
        if (e.data.h > 5) { window.removeEventListener('message', on); f.style.opacity = '1'; res(); }   // 29.09 21:20: рамка всегда 70 px - страница сети сама ставит рекламу по центру (ширина ячейки меняется)
      }
      window.addEventListener('message', on);
      setTimeout(function () { window.removeEventListener('message', on); rej({ nofill: true, why: 'timeout' }); }, 5600);
    });
  }
  // 29.09 21:35 (владелец: «баннер сильно урезан»): страница сети всегда 320 px шириной - сеть рисует рекламу в полном размере
  // (в узкой рамке адаптивные сети обрезали её сами, внутри своего фрейма - мы это не видим и не исправим). Страница сообщает
  // размер рекламы (insFit), полоса уменьшает всю рамку под свою ячейку - реклама видна целиком.
  window.addEventListener('message', function (e) {
    if (!e.data || !trustedAdMessage(e)) return;
    var lateError = e.data.insAd && e.data.err;
    if (!e.data.insFit && !lateError) return;
    var f = Array.prototype.filter.call(bar.querySelectorAll('iframe'), function (x) { return x.contentWindow === e.source; })[0];
    if (!f || !f.parentNode) return;
    if (lateError && !f.__responsiveAd) return;
    // 29.09 21:42 (владелец: «слева рекламы нет, а надписи нет»): сеть «нарисовала» пустой баннер (видимого ничего) -
    // в этой половине плавно возвращаем надпись, сети переспросим через 5 с
    if (lateError || e.data.empty || e.data.w < 40 || e.data.h < 15 || frameIsBlank(f)) {
      var cell = C.filter(function (c) { return c.el.contains(f); })[0];
      if (f.parentNode.classList.contains('ab-wait')) { f.parentNode.__blank = true; return; }   // 17:41: ещё на проверке - рекламу не показываем
      if (cell && cell.cur !== 'house' && f.parentNode.classList.contains('ab-layer') && !f.parentNode.classList.contains('ab-gone')) {
        log('blank', { net: cell.cur, cell: cell.i }); toHouse(cell);
      }
      return;
    }
    f.parentNode.__blank = false;   // реклама всё-таки нарисовалась
    fitFrame(f);
  });
  // 30.09 17:41: заглушка A-ADS («рекламы нет») может прийти позже - слой на проверке помечаем, показанный - меняем на надпись
  window.addEventListener('message', function (e) {
    if (!e.data || e.data.insNoAd !== 'aads') return;
    var f = Array.prototype.filter.call(bar.querySelectorAll('iframe'), function (x) {
      try { return x.contentWindow === e.source || (e.source && e.source.parent === x.contentWindow); } catch (y) { return false; }
    })[0];
    if (!f || !f.parentNode) return;
    var lay = f.parentNode;
    if (lay.classList.contains('ab-wait')) { lay.__blank = true; return; }
    var cell = C.filter(function (c) { return c.el.contains(f); })[0];
    if (cell && cell.cur === 'aads' && !lay.classList.contains('ab-gone')) { log('blank', { net: 'aads', cell: cell.i, late: 1 }); toHouse(cell); }
  });
  var tadsCtl = null, tadsNoFill = null;
  var RUN = {
    // TADS - виджет типа STATIC: tads.init({widgetId, type:'STATIC'}) -> loadAd() -> showAd() в #tads-container-<id>
    tads: function (box, n) {
      var attemptEnd = Date.now() + 5700;
      var c = document.createElement('div'); c.id = 'tads-container-' + n.widget; c.className = 'ab-tads'; box.appendChild(c);
      // Other ad code may already have loaded the SDK without our loader's flags.
      var ready = window.tads && window.tads.init ? Promise.resolve() : loadScript('https://w.tads.me/widget.js');
      return ready.then(function () {
        if (!(window.tads && window.tads.init)) throw { nofill: true, why: 'script' };
        return new Promise(function (resolve, reject) {
          var active = true, timer, noFill;
          function finish(error) {
            if (!active) return; active = false; clearTimeout(timer);
            if (tadsNoFill === noFill) tadsNoFill = null;
            error ? reject(error) : resolve();
          }
          noFill = function (error) { finish(error); }; tadsNoFill = noFill;
          timer = setTimeout(function () { finish({ nofill: true, why: 'sdk_timeout' }); }, Math.max(1, attemptEnd - Date.now()));
          try {
            if (!tadsCtl) tadsCtl = window.tads.init({ widgetId: String(n.widget), type: 'STATIC', debug: false,
              onClickReward: function () { log('click', { net: 'tads' }); }, onAdsNotFound: function () { if (tadsNoFill) tadsNoFill({ nofill: true, why: 'noad' }); } });
            Promise.resolve(tadsCtl.loadAd()).then(function (r) {
              if (!active || box.isConnected === false) return;
              if (r && r.type && String(r.type).toUpperCase() !== 'STATIC') return finish({ nofill: true, why: 'noad' });
              return Promise.resolve(tadsCtl.showAd()).then(function () { finish(); });
            }).catch(function () { finish({ nofill: true, why: 'sdk_error' }); });
          } catch (error) { finish({ nofill: true, why: 'sdk_error' }); }
        });
      });
    },
    // Adsterra Banner 320x50 - своя страница /ad-ast.html (их код пишет через document.write); реклама есть, только когда
    // страница сообщила о появившемся баннере (29.09: на Mac пустой iframe считался показом и полоса оставалась пустой)
    adsterra: function (box, n) {
      return ownFrame(box, adAsset('/ad-ast.html?k=' + encodeURIComponent(n.key) + '&host=' + encodeURIComponent(n.host || '')), 'ast');
    },
    // OnClickA - баннер в своей странице на нашем домене (/ad-oca.html): их скрипт проверяет сайт по адресу. Нет рекламы - узнаём
    // по сообщению страницы (высота блока), не пришло за 3 с - следующая сеть.
    onclicka: function (box) { return ownFrame(box, adAsset('/ad-oca.html?h=70'), 'oca'); },
    hilltop: function (box) { return ownFrame(box, adAsset('/ad-hta.html?h=70'), 'hta'); },
    kadam: function (box) { return ownFrame(box, adAsset('/ad-kdm.html?h=70'), 'kdm'); },
    // 30.09 14:35: MyBid баннер 300x100 (AD Code 466611, формат 2029087) - своя страница /ad-myb.html, везде
    mybid: function (box) { return ownFrame(box, adAsset('/ad-myb.html?h=70'), 'myb'); },
    // 30.09 15:46: Adsterra Native Banner (блок f4720c45...) - своя страница /ad-nat.html, только наши приложения
    adsterra_nat: function (box) { return ownFrame(box, adAsset('/ad-nat.html?h=70'), 'nat'); },
    // 30.09 16:58: EVADAV Native (виджет 749153) - своя страница /ad-eva.html, везде
    evadav: function (box) { return ownFrame(box, adAsset('/ad-eva.html?h=70'), 'eva'); },
    // A-ADS - готовый iframe рекламного блока
    // 30.09 16:00 (владелец: «возвращай, будем обучать»): без рекламы A-ADS показывает свою заглушку - в кабинете блока задан
    // запасной адрес /aads-none.html, он присылает insNoAd: рамку убираем, ячейку берёт следующая сеть
    aads: function (box, n) {
      var no = false, pr = frame(box, '', 'https://ad.a-ads.com/' + encodeURIComponent(n.unit) + '/?size=320x50'), f = box.querySelector('iframe:last-of-type');
      var on = function (e) {
        if (!e.data || e.data.insNoAd !== 'aads' || !f) return;
        try { if (e.source === f.contentWindow || e.source.parent === f.contentWindow) no = true; } catch (x) {}
      };
      window.addEventListener('message', on);
      // 30.09 18:41 (владелец, скрин Mac): блок A-ADS 320x50 шире половины полосы и обрезался по краям - уменьшаем целиком под ячейку
      function fit() { if (f) fitFrame(f); }
      fit();
      return pr.then(function () {
        fit();
        return new Promise(function (res) { setTimeout(res, 1500); });
      }).then(function () {
        window.removeEventListener('message', on);
        if (no) { if (f) f.remove(); throw { nofill: true, why: 'noad' }; }
      });
    },
    // свой баннер, когда ни одна сеть не отдала рекламу. 29.09 (владелец): баннер - просто показывается у всех и ничего не
    // предлагает (не «подписка без рекламы»: баннер есть и у платных) - он помогает покупать новые серверы
    house: function (box) {
      var b = document.createElement('div'); b.className = 'ab-house';
      b.innerHTML = '<span><b>Реклама</b> помогает нам развиваться!</span>';   // 29.09 21:18 (владелец)
      box.appendChild(b); return Promise.resolve();
    }
  };

  // 29.09 вечер (владелец): очередь сетей по деньгам - случайно с весом сервера (85% платящим по доходу на 1000 запросов, 15% -
  // проверка остальных), отдельно Telegram и приложения; свой баннер (house) всегда последним. Весов нет - порядок сервера.
  // 29.09 21:10 (владелец: «пустая полоса до 24 с - опрашивать заранее»): память устройства - какие сети ЭТОМУ человеку
  // рекламу дают, а какие нет. Отдавшие недавно (30 мин) - в начало, отказавшие 2 раза подряд - в конец на 10 минут (потом
  // снова проверяются). Всё параллельно НЕ грузим: каждая нарисованная, но не показанная реклама - невидимый показ (бан сети).
  var MEM_K = 'insBanFill';
  function memGet() { try { return JSON.parse(localStorage.getItem(MEM_K) || '{}') || {}; } catch (e) { return {}; } }
  function memo(id, ok) {
    if (id === 'house') return;
    try { var m = memGet(), r = m[id] || {}; if (ok) { r.ok = Date.now(); r.no = 0; } else { r.no = (r.no || 0) + 1; r.t = Date.now(); } m[id] = r; localStorage.setItem(MEM_K, JSON.stringify(m)); } catch (e) {}
  }
  function revenueRank(n) {
    var ids = cfg && cfg.priority;
    var i = Array.isArray(ids) ? ids.indexOf(n.id) : -1;
    return i < 0 ? 10000 : i;
  }
  function order(nets) {
    var w = (cfg && cfg.weights && cfg.weights[IN_TG ? 'tg' : 'app']) || {}, house = nets.filter(function (n) { return n.id === 'house'; });
    var pool = nets.filter(function (n) { return n.id !== 'house'; }), out = [];
    function wOf(n) { return w[n.id] != null ? w[n.id] : 0.03; }
    if (!Object.keys(w).length) out = pool.slice();
    else while (pool.length) {
      var tot = 0; pool.forEach(function (n) { tot += wOf(n); });
      var r = Math.random() * tot, k = 0;
      for (; k < pool.length - 1; k++) { r -= wOf(pool[k]); if (r <= 0) break; }
      out.push(pool.splice(k, 1)[0]);
    }
    var m = memGet(), now = Date.now();
    // 30.09 17:00 (CC): A-ADS «отдаёт» свою неоплачиваемую заглушку - по памяти устройства в начало его не поднимаем
    var good = function (n) { var x = m[n.id]; return n.id !== 'aads' && x && !x.no && now - (x.ok || 0) < 30 * 60000; };
    // 01.10 20:34 (владелец, «да»): наказание растёт - 2 отказа подряд - в конец на 10 мин, 5 - на час, 20 - на 6 ч
    // (Evadav на Mac отказал 1200 раз подряд, а каждые 10 минут его снова спрашивали первым - пустые секунды)
    var pen = function (no) { return no >= 20 ? 6 * 3600000 : no >= 5 ? 3600000 : no >= 2 ? 600000 : 0; };
    var bad = function (n) { var x = m[n.id]; return x && x.no >= 2 && now - (x.t || 0) < pen(x.no); };
    out = out.filter(good).concat(out.filter(function (n) { return !good(n) && !bad(n); }), out.filter(bad));
    out.sort(function (a,b) { return Number(!!bad(a)) - Number(!!bad(b)) || revenueRank(a) - revenueRank(b); });
    return out.concat(house);
  }
  // 30.09 (владелец: нагрев): окно ПК свёрнуто/скрыто (window.__INS_BG от приложения) - как невидимая страница
  function visible() { return document.visibilityState === 'visible' && !bar.hidden && !window.__INS_BG; }
  // Keep an already loaded creative when the window is hidden. Visibility gates
  // pause requests and impression time; returning must not destroy paid fill.
  window.addEventListener('ins:bg', function (e) {
    if (!(e.detail && e.detail.bg) && cfg) { tick(); loop(); }
  });
  // Смена раз в R с. Следующая реклама начинает грузиться за PRE с до смены (одна сеть за раз, старая видна) и проявляется
  // ровно в момент смены - простоя между баннерами нет. Никто рекламы не дал - плавно показываем свой баннер (надпись).
  // 29.09 21:25 (владелец: «два баннера рядом, не ровно гасли; где нет рекламы - надпись; между всеми действиями плавное
  // затемнение»): две НЕЗАВИСИМЫЕ ячейки (слева/справа). У каждой своя смена раз в 30-38 с (случайно - гаснут не вместе),
  // своя очередь сетей; одна сеть одновременно только в одной ячейке (иначе дубль). Следующая реклама ячейки грузится за
  // PRE с до смены невидимо (не нажимается) и проявляется в срок: старая за 0,45 с гаснет в фон, новая за 0,6 с проявляется.
  // Нет рекламы - в ячейке надпись «Реклама помогает нам развиваться!», и сети для этой ячейки спрашиваются каждые 5 с:
  // появилась реклама - надпись плавно гаснет, реклама проявляется.
  var PRE = 7000, MIN_S = 30, lastFill = 0, showN = 0, wrap = null, C = [];
  function R() { return Math.max(MIN_S, (cfg && cfg.refresh) || MIN_S) * 1000; }
  function mkWrap() {
    if (wrap && wrap.parentNode) return;
    bar.textContent = '';
    wrap = document.createElement('div'); wrap.className = 'ab-pairwrap'; bar.appendChild(wrap);
    C = [0, 1].map(function (i) {
      var el = document.createElement('div'); el.className = 'ab-cell'; wrap.appendChild(el);
      // 29.09 21:36 (владелец: «одна реклама не загрузилась, а надписи нет»): пустых ячеек не бывает - сразу надпись,
      // реклама сменит её плавно, как только загрузится
      var lay = document.createElement('div'); lay.className = 'ab-layer'; el.appendChild(lay); RUN.house(lay);
      return { i: i, el: el, cur: 'house', loading: false, due: 0, lastTry: 0, seq: 0, impT: null };
    });
  }
  // 01.10 (логи рекламы, шаг 1): реально видимое время баннера. Раз в секунду, пока окно на экране, проверяем, что центр
  // ячейки не закрыт другим слоем (окно, панель, клавиатура); по окончании показа сети - banner.slot {net, vis, dur}:
  // vis - мс реально на виду, dur - сколько длился показ. «Видимый показ» = vis >= 1000.
  function slotEnd(c) {
    var s0 = c.slot; c.slot = null; if (!s0) return;
    if (s0.net === 'house') { log('idle', { vis: s0.vis, dur: Date.now() - s0.t, cell: c.i }); return; }   // 01.10 20:34: надпись вместо рекламы - отдельным событием
    log('slot', { net: s0.net, vis: s0.vis, dur: Date.now() - s0.t, cell: c.i });
  }
  setInterval(function () {
    if (!C.length || !visible()) return;
    C.forEach(function (c) {
      if (!c.slot) return;
      if (c.cur !== 'house' && frameIsBlank(c.el.querySelector('.ab-layer:not(.ab-gone):not(.ab-wait) iframe'))) {
        log('blank', { net: c.cur, cell: c.i }); toHouse(c); return;
      }
      try {
        var r = c.el.getBoundingClientRect(); if (!r.width || r.bottom <= 0 || r.top >= window.innerHeight) return;
        var el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (el && (c.el === el || c.el.contains(el))) c.slot.vis += 1000;
      } catch (e) {}
    });
  }, 1000);
  function toHouse(c) {
    slotEnd(c);
    c.seq++; c.loading = false;
    var lay = document.createElement('div'); lay.className = 'ab-layer ab-wait'; c.el.appendChild(lay); RUN.house(lay);
    var old = Array.prototype.filter.call(c.el.querySelectorAll('.ab-layer'), function (x) { return x !== lay; });
    old.forEach(function (x) { x.classList.add('ab-gone'); });
    setTimeout(function () { old.forEach(function (x) { x.remove(); }); lay.classList.remove('ab-wait'); }, 450);
    c.cur = 'house'; c.lastTry = Date.now();
    c.slot = { net: 'house', t: Date.now(), vis: 0 };   // 01.10 20:34: время надписи вместо рекламы - для «Простоя» по платформам
  }
  function otherBusy(c) {
    var o = C[1 - c.i], ids = o ? [o.cur, o.trying] : [];
    if (desktop && desktop.frame && desktop.net) ids.push(desktop.net.id);
    if (desktop && desktop.previousNet) ids.push(desktop.previousNet.id);
    // Let the first visible Home waterfall try its alternatives before footer
    // slots claim the same zones. After no-fill cooldown, footer inventory is free.
    if (desktop && !desktop.ready && !desktop.previous && !desktop.retry && desktopVisible()) {
      var homes = cfg && (cfg.home_banners || (cfg.desktop_banner ? [cfg.desktop_banner] : []));
      (homes || []).forEach(function (n) { if (n && homeSources[n.id] && allowed(n)) ids.push(n.id); });
    }
    return ids;
  }
  function cellFill(c, revealAt) {
    if (!cfg || !visible() || c.loading) return;
    c.loading = true; lastFill = Date.now();
    var my = ++c.seq, onHouse = c.cur === 'house';
    var list = order((cfg.nets || []).filter(allowed)).filter(function (n) { return n.id !== 'house'; }), i = 0;
    var lay = document.createElement('div'); lay.className = 'ab-layer ab-wait'; c.el.appendChild(lay);
    function swap(id, ms) {
      setTimeout(function () {
        if (my !== c.seq) { lay.remove(); return; }
        if (lay.__blank || frameIsBlank(lay.querySelector("iframe"))) {
          memo(id, false); log('nofill', { net: id, t: 0, why: 'blank', cell: c.i });
          lay.remove(); c.trying = ''; c.loading = false; toHouse(c); return;
        }
        fitFrames();
        var old = Array.prototype.filter.call(c.el.querySelectorAll('.ab-layer'), function (x) { return x !== lay; });
        old.forEach(function (x) { x.classList.add('ab-gone'); });
        setTimeout(function () { old.forEach(function (x) { x.remove(); }); lay.classList.remove('ab-wait'); }, old.length ? 450 : 0);
        slotEnd(c); c.slot = { net: id, t: Date.now(), vis: 0 };
        c.cur = id; c.trying = ''; c.loading = false; c.due = Date.now() + (old.length ? 450 : 0) + 600 + R(); c.lastTry = Date.now();
        bar.setAttribute('data-net', C.map(function (x) { return x.cur || '-'; }).join('+'));
        var sid = ++showN; c.sid = sid;
        clearTimeout(c.impT); if (id !== 'house') c.impT = setTimeout(function () {
          if (visible() && c.sid === sid && c.cur === id) log('imp', id === 'aads' ? { net: id, v: 0, ms: ms, cell: c.i } : { net: id, ms: ms, cell: c.i });
        }, 1000 + (old.length ? 450 : 0));
      }, Math.max(0, (revealAt || 0) - Date.now()));
    }
    (function next() {
      if (my !== c.seq) { lay.remove(); return; }
      var n = null;
      while (i < list.length) { var x = list[i++]; if (otherBusy(c).indexOf(x.id) < 0) { n = x; break; } }
      if (!n) {
        c.trying = '';
        if (onHouse) { lay.remove(); c.loading = false; c.lastTry = Date.now(); return; }   // надпись уже стоит - остаётся
        RUN.house(lay); swap('house', 0); return;
      }
      c.trying = n.id; lay.textContent = ''; lay.__blank = false; var t0 = Date.now();
      // 6 с на сеть: на медленном мобильном интернете баннер, уже начавший грузиться, не выбрасывается
      // A vendor may throw before returning a Promise. Treat that as this
      // vendor's failure so the remaining networks still get their turn.
      limit(Promise.resolve().then(function () { return RUN[n.id](lay, n); }), 6000).then(function () {
        if (my !== c.seq) { lay.remove(); return; }
        // 30.09 17:41 (владелец: «"Реклама помогает" мигает, даже когда рекламы нет»): сеть сказала «есть», а потом прислала пустой
        // блок/заглушку - надпись гасла, мелькала пустота и надпись возвращалась. Теперь реклама 2,5 с (A-ADS 4 с) проверяется
        // невидимо; пустая - как «нет рекламы», следующая сеть, надпись стоит как стояла
        setTimeout(function () {
          if (my !== c.seq) { lay.remove(); return; }
          if (lay.__blank || frameIsBlank(lay.querySelector("iframe"))) {
            lay.__blank = false; lay.textContent = ''; memo(n.id, false); c.trying = '';
            log('nofill', { net: n.id, t: 0, why: 'blank', ms: Date.now() - t0, cell: c.i });
            next(); return;
          }
          memo(n.id, true); swap(n.id, Date.now() - t0);
        }, n.id === 'aads' ? 4000 : 2500);
      }, function (e) {
        if (my !== c.seq) { lay.remove(); return; }
        memo(n.id, false); c.trying = '';
        // why: script (скрипт сети не загрузился - фильтр/VPN/сеть недоступна) | noad (сеть без рекламы) | timeout (не успела)
        log('nofill', { net: n.id, t: e && e.timeout ? 1 : 0, why: (e && e.timeout) ? 'timeout' : ((e && e.why) || 'noad'), ms: Date.now() - t0, cell: c.i,
          bad: (e && e.bad && e.bad.length) ? e.bad : undefined, hosts: (e && e.hosts && e.hosts.length) ? e.hosts : undefined });
        next();
      });
    })();
  }
  // смена раз в 30-38 с «железно» (чаще - накрутка); новый баннер при каждом открытии, если срок ячейки прошёл
  function tick() {
    if (!cfg || !visible()) return;
    mkWrap();
    C.forEach(function (c, k) {
      if (c.loading) return;
      // 30.09 02:48 (владелец: на Mac две надписи наложились «кашей»): в спокойной ячейке виден только один слой - лишние убираем
      var vis = Array.prototype.filter.call(c.el.querySelectorAll('.ab-layer'), function (x) { return !x.classList.contains('ab-gone') && !x.classList.contains('ab-wait'); });
      if (vis.length > 1) { log('dup', { cell: c.i, n: vis.length, cur: c.cur }); vis.slice(0, -1).forEach(function (x) { x.remove(); }); }
      // 30.09 14:15 (владелец): пустая ячейка просит рекламу раз в 30 с (было 5 с - лишняя работа процессора и сети);
      // пока ждём, надпись «Реклама помогает нам развиваться!» стоит всегда
      if (c.cur === 'house') { if (Date.now() - c.lastTry >= 30000) cellFill(c, 0); return; }
      if (Date.now() >= c.due - PRE) cellFill(c, c.due);
    });
  }
  function loop() { clearInterval(timer); timer = setInterval(tick, 1000); }
  // 30.09 01:40 (владелец: на Mac полоса чёрная, в Chrome всё видно): снимок раскладки полосы в журнал (через 6 с и 40 с после
  // открытия) - что реально на экране: размеры, прозрачность, есть ли надпись/реклама в каждой половине
  function domSnap(tag) {
    try {
      var R = function (e) { if (!e) return null; var r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), cs.opacity, cs.visibility, cs.display].join(','); };
      var out = { t: tag, bar: R(bar), hid: bar.hidden, wrap: R(wrap), cells: C.map(function (c) {
        var ls = c.el.querySelectorAll('.ab-layer'), top = ls[ls.length - 1];
        return { cur: c.cur, cell: R(c.el), n: ls.length, top: R(top), cls: top ? top.className : '', house: R(c.el.querySelector('.ab-house')),
          ifr: R(c.el.querySelector('iframe')), ifo: (c.el.querySelector('iframe') || {}).style ? c.el.querySelector('iframe').style.opacity + '|' + c.el.querySelector('iframe').style.transform : '' }; }) };
      log('dom', out);
    } catch (e) { log('dom', { t: tag, err: String(e).slice(0, 80) }); }
  }
  setTimeout(function () { domSnap('6s'); }, 6000); setTimeout(function () { domSnap('40s'); }, 40000);
  // The desktop zone is 300x250, never squeeze it into the 70px footer.
  // One visible Home placement; do not prefetch or rotate invisible creatives.
  var homeSources = { hilltop: ['/ad-hta2.html?h=250', 'hta2'], onclicka: ['/ad-oca.html?h=250', 'oca'], kadam: ['/ad-kdm.html?h=250', 'kdm'], mybid: ['/ad-myb.html?h=250', 'myb'], evadav: ['/ad-eva.html?h=250', 'eva'], adsterra_nat: ['/ad-nat.html?h=250', 'nat'] };
  var desktop = { height: 250, box: null, frame: null, ready: false, counted: false, since: 0, retry: 0, deadline: 0, tried: new Set(), startedAt: 0, loadMs: 0, net: null, previous: null, previousNet: null, visibleMs: 0, lastAt: 0, impMs: 0 };
  function homeSource(n) {
    if (n.id === 'hilltop' && n.height === 100) return [adAsset('/ad-hta.html?h=100'), 'hta'];
    var source = homeSources[n.id];
    return n.height === 100 ? [adAsset(source[0].replace('h=250', 'h=100')), source[1]] : [adAsset(source[0]), source[1]];
  }
  function homeNetworks() {
    var list = cfg && (Array.isArray(cfg.home_banners) ? cfg.home_banners : cfg.desktop_banner ? [cfg.desktop_banner] : []);
    return (list || []).filter(function (n) { return n && Object.prototype.hasOwnProperty.call(homeSources, n.id) && allowed(n) && ((desktop.frame && desktop.net && desktop.net.id === n.id) || (desktop.previousNet && desktop.previousNet.id === n.id) || !C.some(function (c) { return c.cur === n.id || c.trying === n.id; })); });
  }
  function desktopClear(all) {
    clearTimeout(desktop.deadline);
    if (desktop.frame) desktop.frame.remove();
    desktop.frame = null; desktop.ready = false; desktop.counted = false;
    desktop.visibleMs = desktop.lastAt = desktop.impMs = 0;
    if (all && desktop.previous) { desktop.previous.remove(); desktop.previous = desktop.previousNet = null; }
    if (desktop.box) desktop.box.style.height = desktop.height + 'px';
  }
  function desktopVisible() {
    if (!desktop.box || !visible() || document.body.dataset.page !== 'home') return false;
    var r = desktop.box.getBoundingClientRect(), tabs = document.querySelector('.tabs');
    var bottom = Math.min(innerHeight, bar.getBoundingClientRect().top || innerHeight, tabs ? tabs.getBoundingClientRect().top : innerHeight);
    var page = desktop.box.closest('.page-home'), bounds = page && page.getBoundingClientRect();
    if (bounds) bottom = Math.min(bottom, bounds.bottom);
    var top = Math.max(0, bounds ? bounds.top : 0, r.top), end = Math.min(bottom, r.bottom), height = r.height || 1;
    if (r.width < Math.min(300, Math.max(1, innerWidth - 40)) || r.left < 0 || r.right > innerWidth || (r.height && end - top < height * 0.4) || top >= bottom) return false;
    var y = r.height ? (top + end) / 2 : r.top - 1;
    var el = document.elementFromPoint(r.left + r.width / 2, y);
    return !!el && (desktop.box.contains(el) || (!desktop.frame && desktop.box.parentElement.contains(el)));
  }
  function homeMessage(box) {
    if (!box || box.querySelector('.ab-house')) return;
    box.classList.add('home-ad-slot');
    RUN.house(box);
  }
  homeMessage(document.getElementById('ad-desktop'));
  function desktopTick() {
    var now = Date.now();
    // Recover even when both footer slots claimed the available network IDs.
    if (desktop.retry && now >= desktop.retry) { desktop.retry = 0; desktop.tried.clear(); }
    var list = homeNetworks();
    if (!cfg || (!list.length && !Array.isArray(cfg.home_banners))) { desktopClear(true); desktop.net = null; desktop.tried.clear(); desktop.retry = 0; return; }
    var height = list.length ? (list[0].height === 100 ? 100 : 250) : requestedHomeHeight;
    if (desktop.box && desktop.height !== height) {
      desktopClear(true); desktop.net = null; desktop.tried.clear(); desktop.retry = 0;
    }
    desktop.height = height;
    if (!desktop.box) {
      desktop.box = document.getElementById('ad-desktop');
      if (!desktop.box) {
        var status = document.querySelector('.page-home .status'); if (!status) return;
        desktop.box = document.createElement('div'); desktop.box.id = 'ad-desktop';
        (status.closest('.connection-card') || status).insertAdjacentElement('afterend', desktop.box);
      }
      homeMessage(desktop.box);
      desktop.box.setAttribute('aria-label', 'Реклама');
      desktop.box.style.cssText = 'position:relative;width:min(100%,300px);height:' + height + 'px;display:flex;justify-content:center;align-self:center;overflow:hidden;flex:none';

    }
    if (!list.length) { desktopClear(true); desktop.box.style.height = desktop.height + 'px'; desktop.net = null; desktop.tried.clear(); desktop.retry = 0; return; }
    if (desktop.previousNet && !list.some(function (n) { return n.id === desktop.previousNet.id; })) {
      desktop.previous.remove(); desktop.previous = desktop.previousNet = null;
    }
    if (desktop.frame && desktop.net && !list.some(function (n) { return n.id === desktop.net.id; })) { desktopClear(true); desktop.net = null; desktop.tried.clear(); desktop.retry = 0; }
    // Restore reserved space after an off→on config before measuring the page clip.
    desktop.box.style.height = desktop.height + 'px';
    if (!desktopVisible()) { desktop.lastAt = 0; desktop.impMs = 0; return; }
    if (desktop.frame) {
      if (desktop.ready) {
        var elapsed = desktop.lastAt ? Math.min(1000, Math.max(0, now - desktop.lastAt)) : 0;
        desktop.lastAt = now; desktop.visibleMs += elapsed; desktop.impMs += elapsed;
        if (!desktop.counted && desktop.impMs >= 1000) {
          desktop.counted = true;
          log('imp', {net:desktop.net.id, placement:'desktop', width:300, height:desktop.height, ms:desktop.loadMs});
        }
        var current = list.filter(function (n) { return n.id === desktop.net.id; })[0];
        var seconds = current && current.refresh_seconds;
        // Explicit per-zone permission, never infer it from the global footer interval.
        if (Number.isFinite(seconds) && seconds >= 30 && desktop.visibleMs >= seconds * 1000) {
          desktop.previous = desktop.frame; desktop.previousNet = desktop.net;
          desktop.previous.className = 'home-ad-previous'; desktop.frame = null;
          desktopClear();
        }
      }
      return;
    }
    if (now < desktop.retry) return;

    // Footer occupancy and refreshed config can remove entries while a frame is loading.
    // Keep track of attempted networks by id so the next eligible entry is not skipped.
    var weights = (cfg.weights && cfg.weights[IN_TG ? 'tg' : 'app']) || {};
    var remaining = list.filter(function (net) { return !desktop.tried.has(net.id); });
    if (!remaining.length) { desktop.retry = now + (desktop.height === 100 ? 25000 : 60000); return; }
    remaining.sort(function (a, b) {
      var previous = desktop.previousNet && desktop.previousNet.id;
      return revenueRank(a) - revenueRank(b) || (a.id === previous) - (b.id === previous) || (weights[b.id] || 0) - (weights[a.id] || 0);
    });
    desktop.net = remaining[0];
    desktop.tried.add(desktop.net.id);
    desktop.startedAt = now;
    desktop.viewport = innerWidth + 'x' + innerHeight;
    var f = document.createElement('iframe');
    f.className = 'home-ad-loading'; f.title = 'Реклама'; f.width = 300; f.height = desktop.height;
    f.setAttribute('sandbox', SANDBOX); f.setAttribute('scrolling', 'no');
    f.style.cssText = 'border:0;width:300px;min-width:300px;height:' + desktop.height + 'px;flex:none;display:block;color-scheme:light;opacity:0;position:absolute;inset:0;pointer-events:none;transition:opacity .4s ease';
    desktop.frame = f; desktop.box.style.height = desktop.height + 'px';
    f.src = homeSource(desktop.net)[0]; desktop.box.appendChild(f);
    log('request', {net:desktop.net.id, placement:'desktop'});
    desktop.deadline = setTimeout(function () { desktopFail('timeout'); }, 8000);
  }
  function desktopFail(why) {
    if (!desktop.frame) return;
    log('nofill', {net:desktop.net.id, placement:'desktop', why:why, ms:Date.now() - desktop.startedAt});
    desktop.tried.add(desktop.net.id);
    desktopClear();
    setTimeout(desktopTick, 0);
  }
  window.addEventListener('message', function (e) {
    if (desktop.previous && trustedAdMessage(e) && e.source === desktop.previous.contentWindow && e.data && e.data.insAd === homeSource(desktop.previousNet)[1] && e.data.err) {
      desktop.previous.remove(); desktop.previous = desktop.previousNet = null;
      return;
    }
    if (!desktop.frame || e.source !== desktop.frame.contentWindow || !trustedAdMessage(e) || !e.data || e.data.insAd !== homeSource(desktop.net)[1]) return;
    if (e.data.err) { desktopFail(String(e.data.err).slice(0, 20)); return; }
    if (!(Number(e.data.h) >= 20 && Number(e.data.h) <= desktop.height) || desktop.ready) return;
    clearTimeout(desktop.deadline);
    desktop.ready = true; desktop.loadMs = Date.now() - desktop.startedAt; desktop.tried.clear();
    desktop.frame.className = 'home-ad-ready'; desktop.frame.style.opacity = '1'; desktop.frame.style.pointerEvents = 'auto';
    if (desktop.previous) {
      var old = desktop.previous; old.style.opacity = '0'; old.style.pointerEvents = 'none';
      setTimeout(function () { old.remove(); if (desktop.previous === old) desktop.previous = desktop.previousNet = null; }, 400);
    }
    desktopTick();
  });
  setInterval(desktopTick, 500);
  window.addEventListener('ins:bg', desktopTick);
  document.addEventListener('visibilitychange', desktopTick);

  var configBusy = false, configTimer = null;
  function start() {
    if (configBusy) return;
    if (document.visibilityState !== 'visible' || window.__INS_BG) {
      clearTimeout(configTimer); configTimer = setTimeout(start, 60000); return;
    }
    configBusy = true; clearTimeout(configTimer);
    if (!cfg) { try { mkWrap(); } catch (e) {} }
    var controller = new AbortController(), deadline = setTimeout(function () { controller.abort(); }, 8000), delay = 60000;
    fetch('/api/ads/banner', { headers: H(), cache: 'no-store', signal: controller.signal })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (d) {
        if (!d || typeof d.on !== 'boolean') throw new Error('response');
        log('config', {on:d.on, why:d.on ? 'enabled' : d.why === 'paid' ? 'paid' : 'off'});
        if (!d.on) {
          C.forEach(function (c) { if (c.cur !== 'house' || c.loading) toHouse(c); });
          cfg = null; desktopClear(true); clearInterval(timer); bar.hidden = true; document.body.classList.add('ads-disabled'); document.body.classList.remove('has-bar'); barH(); return;
        }
        cfg = d; document.body.classList.remove('ads-disabled'); bar.hidden = false; document.body.classList.add('has-bar'); barH(); desktopTick(); tick(); loop();
      }).catch(function (error) {
        delay = 10000; log('config', {why:error.name === 'AbortError' ? 'timeout' : error.message === 'http' ? 'http' : 'network'});
      }).finally(function () {
        clearTimeout(deadline); configBusy = false;
        configTimer = setTimeout(start, delay);
      });
  }
  var lastRoute = '', routeTimer = 0;
  window.addEventListener('ins:vpn', function (e) {
    var state = e.detail && e.detail.state;
    if ((state !== 'connected' && state !== 'disconnected') || state === lastRoute) return;
    lastRoute = state;
    clearTimeout(routeTimer);
    routeTimer = setTimeout(function () {
      if (!visible() || document.body.dataset.page !== 'home' || desktop.ready || desktop.previous) return;
      if (!cfg) { start(); return; }
      desktop.retry = 0;
      desktop.tried.clear();
      if (desktop.frame && desktop.net) desktop.tried.add(desktop.net.id);
      desktopTick();
    }, 750);
  });
  window.addEventListener('online', function () {
    if (!desktop.frame && !desktop.previous) {
      desktop.retry = 0; desktop.tried.clear(); desktopTick();
    }
    start();
  });
  // 30.09 20:40 (владелец: «оставь рекламу - пусть везде показывается»): окна (.sheet) заканчиваются над полосой - реклама видна
  // и не затемняется, когда открыты панели и окна; высота полосы - в --abh
  function barH() { try { document.documentElement.style.setProperty('--abh', (bar.hidden ? 0 : bar.offsetHeight) + 'px'); } catch (e) {} }
  window.addEventListener('resize', barH);
  var homeLayoutTimer = 0;
  function homeLayoutChanged() {
    clearTimeout(homeLayoutTimer);
    homeLayoutTimer = setTimeout(function () {
      if (!visible() || document.body.dataset.page !== 'home' || preferredHomeHeight() === requestedHomeHeight) return;
      if (configBusy) { homeLayoutChanged(); return; }
      start();
    }, 200);
  }
  window.addEventListener('resize', homeLayoutChanged);
  document.addEventListener('pagechange', homeLayoutChanged);
  if (window.ResizeObserver) {
    var homeObserver = new ResizeObserver(homeLayoutChanged);
    ['.page-home', '.connection-card'].forEach(function (selector) { var el = document.querySelector(selector); if (el) homeObserver.observe(el); });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') start(); if (visible() && cfg) { tick(); loop(); } });
  // 29.09 вечер (ревизия, владелец): проверка одной баннерной сети из админки - грузим её в настоящую полосу и говорим, что вышло
  // ('ok N мс' | 'нет рекламы: причина'); показ - настоящий (сеть засчитает его как обычный), в журнал - banner.admintest
  window.INS_BANNER_TEST = function (id) {
    var n = ((cfg && cfg.nets) || []).filter(function (x) { return x.id === id; })[0];
    if (!cfg) return Promise.resolve('баннер ещё не загрузился - откройте главную и подождите 2 с');
    if (!n) return Promise.resolve('сеть выключена на сервере');
    if (!allowed(n)) return Promise.resolve('сеть не работает здесь (только в Telegram или только в приложении)');
    log('admintest', { net: id });
    var t0 = Date.now(), box = document.createElement('div'); box.className = 'ab-slot'; box.style.zIndex = '5'; bar.appendChild(box);
    return limit(RUN[n.id](box, n), 8000).then(function () {
      Array.prototype.forEach.call(bar.querySelectorAll('.ab-slot'), function (x) { if (x !== box) x.remove(); });
      box.style.background = '#000'; setTimeout(function () { box.classList.add('ab-gone'); setTimeout(function () { box.remove(); }, 450); }, 15000);   // проверка - поверх полосы на 15 с
      return 'ok, реклама показана за ' + (Date.now() - t0) + ' мс';
    }, function (e) {
      box.remove();
      var why = (e && e.timeout) ? 'не успела за 8 с' : (e && e.why) === 'script' ? 'скрипт сети не загрузился (фильтр рекламы / VPN / сеть недоступна)'
        : (e && e.why) === 'noad' ? 'у сети сейчас нет рекламы' : String((e && e.why) || 'нет рекламы');
      return 'нет рекламы: ' + why + ' (' + (Date.now() - t0) + ' мс)';
    });
  };
  new MutationObserver(function () {
    if (cfg && visible()) { tick(); loop(); }
    barH();
  }).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });
  window.INS_BANNER_STATE = function () { return { on: !!(cfg && !bar.hidden), cur: C.map(function (c) { return c.cur; }).join('+'), nets: ((cfg && cfg.nets) || []).filter(allowed).map(function (n) { return n.id; }), weights: cfg && cfg.weights, refresh: cfg && cfg.refresh, desktop: {enabled:!!homeNetworks().length, loaded:desktop.ready, counted:desktop.counted, net:desktop.net && desktop.net.id, visible_ms:desktop.visibleMs}, last: lastFill }; };
  // клики внутри iframe сети: окно теряет фокус, а активным становится наш iframe - считаем кликом
  window.addEventListener('blur', function () { setTimeout(function () { var a = document.activeElement; if (a && a.tagName === 'IFRAME' && bar.contains(a)) log('click', { net: (function () { var f = a.closest && a.closest('.ab-cell'); var c = C.filter(function (x) { return x.el === f; })[0]; return c ? c.cur : ''; })() }); }, 0); });
  // 29.09 20:45 (владелец): при запуске полоса пустая (без надписи), реклама проявляется плавно, как только нарисуется
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 300); }); else setTimeout(start, 300);
})();
