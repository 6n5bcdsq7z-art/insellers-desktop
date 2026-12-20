(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  var $ = function (id) { return document.getElementById(id); };
  var NATIVE = window.InsellersNative || null;
  function haptic(k) { try { if (!tg || !tg.HapticFeedback) return; k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred(k || 'light'); } catch (e) {} }

  var state = null, loading = null, busy = false, job = 0, recovery = null, stopFollow = null;
  var ROUTE_STATUS_KEY = 'ins_protocol_status_v1', STATUS_REFRESH_MS = 15 * 60 * 1000;
  var CATALOGUE_KEY = 'ins_transport_catalogue_v1';
  var INGRESS_KEY = 'ins_ingress_threshold_v1', INGRESS_FRESH_MS = 10 * 60 * 1000, INGRESS_TIMEOUT_MS = 6500;
  var INGRESS_SERVERS = [
    { key: 'pathA', name: 'Основной путь', base: '/probe/128k', mode: 'same-origin', tiers: [8, 16, 32, 64] },
    { key: 'pathB', name: 'Дополнительный путь', base: 'https://n2.insellers.su/probe/32k', mode: 'cors', tiers: [8, 16, 32] }
  ];
  // Cache only the public catalogue. Connection URIs in configs never reach storage.
  function catalogueItem(value) {
    if (!value || typeof value !== 'object' || typeof value.id !== 'string' || !value.id) return null;
    var out = { id: value.id.slice(0, 160) };
    ['name', 'desc', 'engine', 'unavailable_reason'].forEach(function (key) {
      if (typeof value[key] === 'string') out[key] = value[key].slice(0, 160);
    });
    ['apps_only', 'desktop_only', 'disabled'].forEach(function (key) {
      if (typeof value[key] === 'boolean') out[key] = value[key];
    });
    return out;
  }
  function catalogueList(values) {
    if (!Array.isArray(values)) return [];
    return values.map(catalogueItem).filter(Boolean).slice(0, 64);
  }
  function catalogueSnapshot(data) {
    if (!data || !Array.isArray(data.options)) return null;
    return {
      schema: 1, cached_at: Date.now(),
      options: catalogueList(data.options), protocols: catalogueList(data.protocols),
      basic_protocols: Array.isArray(data.basic_protocols) ? data.basic_protocols.filter(function (x) { return typeof x === 'string'; }).slice(0, 32) : [],
      basic_valid_until_ms: Number(data.basic_valid_until_ms) || 0,
      choice: typeof data.choice === 'string' ? data.choice.slice(0, 160) : 'auto',
      device_change: Number(data.device_change) || 0, changed_at: Number(data.changed_at) || 0, awg: data.awg === true
    };
  }
  function readCatalogueSnapshot() {
    try {
      var data = JSON.parse(localStorage.getItem(CATALOGUE_KEY) || 'null');
      if (data && data.schema === 1 && Array.isArray(data.options)) {
        data.options = catalogueList(data.options); data.protocols = catalogueList(data.protocols);
        return data;
      }
    } catch (e) {}
    return null;
  }
  function saveCatalogueSnapshot(data) {
    var snapshot = catalogueSnapshot(data);
    if (!snapshot) return;
    try { localStorage.setItem(CATALOGUE_KEY, JSON.stringify(snapshot)); } catch (e) {}
  }
  state = readCatalogueSnapshot();
  function readRouteStatusCache() {
    try {
      var saved = JSON.parse(localStorage.getItem(ROUTE_STATUS_KEY) || 'null');
      if (saved && saved.routes && typeof saved.routes === 'object' && !Array.isArray(saved.routes)) {
        return { routes: saved.routes, choices: Array.isArray(saved.choices) ? saved.choices.map(String) : [], at: Number(saved.at) || 0, net: String(saved.net || ''),
          network: saved.network && typeof saved.network === 'object' ? saved.network : {}, loading: false, failed: false };
      }
    } catch (e) {}
    return { routes: {}, choices: [], at: 0, net: '', network: {}, loading: false, failed: false };
  }
  function saveRouteStatusCache(value) {
    if (!value || !value.routes || !value.at) return;
    try { localStorage.setItem(ROUTE_STATUS_KEY, JSON.stringify({ routes: value.routes, choices: Array.isArray(value.choices) ? value.choices : [], at: value.at, net: value.net || '',
      network: value.network && typeof value.network === 'object' ? value.network : {} })); } catch (e) {}
  }
  var routeStatus = readRouteStatusCache();
  var probeStartedAt = 0;
  var routeStatusJob = 0, probeTimer = null, probeDelayed = false, probeError = '', refreshTimer = null;
  var ingressState = null, ingressPromise = null, ingressJob = 0;
  // User intent survives a failed save; confirmed server choice remains separate.
  var pendingChoice = '';
  var choiceNotice = '';
  var verifiedRecovery = null, recoveryDisabled = false, observing = 0;
  function nativeVpn() { try { return !!(NATIVE && NATIVE.hasVpn && NATIVE.hasVpn()); } catch (e) { return false; } }
  function vpnOn() { try { return NATIVE.getVpnState() === 'connected'; } catch (e) { return false; } }
  var NOTE = nativeVpn()
    ? 'Ваш выбор сохраняется.'
    : 'Выберите протокол в Karing. В приложении INSELLERS VPN переключение выполняется здесь.';

  var sh = document.createElement('div');
  sh.className = 'sheet sheet-proto';
  sh.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body" id="pr-body"></div></div>';
  document.body.appendChild(sh);
  sh.querySelector('.sheet-bg').addEventListener('click', function () { sh.classList.remove('is-open'); });

  // Display names never expose node IDs or client fingerprints. Saved IDs stay intact.
  function protocolName(id) {
    id = String(id || '');
    var names = { amneziawg: 'Млечный Путь', awg: 'Млечный Путь', xhttp: 'Квазар', reality: 'Фантом', hysteria2: 'Турбоёж', hy2: 'Турбоёж', hy2hop: 'Hysteria 2 · смена портов', grpc: 'VLESS gRPC', ws: 'Вега', websocket: 'Вега', vmess: 'Спутник', trojan: 'Космокот', ss: 'Лунный Лис', shadowsocks: 'Лунный Лис', 'vless-vision': 'Гелиос', 'vless-grpc': 'Кассиопея', 'trojan-ws': 'Цефей', 'vmess-ws': 'Сириус', wireguard: 'WireGuard', naive: 'Астрониндзя', tuic: 'Пульсар', mieru: 'Ракетный Енот', trusttunnel: 'Пегас', anytls: 'Орион' };
    if (id.indexOf('cfg:') !== 0) return names[id] || 'Выберите протокол';
    var p = id.slice(4).split('|'), name = names[p[1]] || 'Сохранённый протокол';
    if (p[1] === 'xhttp') {
      if (p[5] === 'tlsfrag') return 'Мираж';
      if (p[4] === '1') return 'Сверхновая';
    }
    if (p[1] === 'reality' && p[5] === 'tlsfrag') return 'Андромеда';
    return name;
  }
  function networkKey() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
    return [navigator.onLine ? 'online' : 'offline', networkType(), c.effectiveType || '',
      c.downlink == null ? '' : c.downlink, c.rtt == null ? '' : c.rtt].join('|');
  }
  function networkType() {
    try {
      var net = NATIVE && NATIVE.getProbeNetwork && NATIVE.getProbeNetwork();
      if (net === 'ethernet') return 'wired';
      if (/^(wifi|mobile|hotspot|wired)$/.test(net)) return net;
    } catch (e) {}
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
    var t = String(c.type || '').toLowerCase();
    if (t === 'cellular') return 'mobile';
    if (t === 'ethernet') return 'wired';
    if (t === 'wifi' || t === 'wired' || t === 'mobile' || t === 'hotspot') return t;
    return '';
  }
  function blankIngressServer(spec) {
    var tiers = {};
    spec.tiers.forEach(function (kb) { tiers[kb] = { state: 'idle', bytes: 0, ms: 0, reason: '' }; });
    return { tiers: tiers };
  }
  function blankIngressState() {
    var servers = {};
    INGRESS_SERVERS.forEach(function (spec) { servers[spec.key] = blankIngressServer(spec); });
    return { schema: 2, at: 0, net: networkKey(), servers: servers };
  }
  function readIngressState() {
    try {
      var data = JSON.parse(localStorage.getItem(INGRESS_KEY) || 'null');
      if (data && data.schema === 2 && data.at > 0 && data.servers && typeof data.servers === 'object') return data;
    } catch (e) {}
    return null;
  }
  ingressState = readIngressState();
  function ingressAgeText(seconds) {
    seconds = Math.max(0, Math.round(Number(seconds) || 0));
    if (seconds < 60) return seconds + ' с';
    if (seconds < 3600) return Math.max(1, Math.round(seconds / 60)) + ' мин';
    return Math.max(1, Math.round(seconds / 3600)) + ' ч';
  }
  function ingressIsFresh() {
    return !!(ingressState && ingressState.net === networkKey() && Date.now() - ingressState.at < INGRESS_FRESH_MS);
  }
  function ingressTier(serverKey, kb) {
    return ingressState && ingressState.servers && ingressState.servers[serverKey] &&
      ingressState.servers[serverKey].tiers && ingressState.servers[serverKey].tiers[kb];
  }
  function ingressTierClass(tier) {
    return tier && tier.state === 'ok' ? 'is-ok' : tier && tier.state === 'fail' ? 'is-bad' :
      tier && tier.state === 'run' ? 'is-run' : tier && tier.state === 'skip' ? 'is-skip' : 'is-idle';
  }
  function ingressStageLabel(spec, index) {
    var last = spec.tiers.length - 1;
    if (index === 0) return 'Старт';
    if (index === last) return 'Полный объём';
    if (spec.tiers.length === 3) return 'Средний объём';
    return 'Этап ' + (index + 1);
  }
  function ingressTierText(spec, index, tier) {
    var label = ingressStageLabel(spec, index);
    if (!tier || tier.state === 'idle') return '○ ' + label;
    if (tier.state === 'run') return '… ' + label;
    if (tier.state === 'skip') return '—';
    if (tier.state === 'ok') return '✓ ' + label + (tier.ms ? ' · ' + tier.ms + ' мс' : '');
    return '✕ ' + label;
  }
  function serverHasFailure(serverKey) {
    var failed = false, server = ingressState && ingressState.servers && ingressState.servers[serverKey];
    INGRESS_SERVERS.forEach(function (spec) {
      if (spec.key !== serverKey || !server) return;
      spec.tiers.forEach(function (kb) { if (server.tiers[kb] && server.tiers[kb].state === 'fail') failed = true; });
    });
    return failed;
  }
  function ingressServerSummary(spec) {
    var server = ingressState && ingressState.servers && ingressState.servers[spec.key];
    if (!server) return 'Ожидает проверки';
    var running = null, failed = null, done = 0;
    spec.tiers.forEach(function (kb) {
      var tier = server.tiers[kb];
      if (tier && tier.state === 'run' && !running) running = { kb: kb, tier: tier };
      if (tier && tier.state === 'fail' && !failed) failed = { kb: kb, tier: tier };
      if (tier && (tier.state === 'ok' || tier.state === 'fail')) done++;
    });
    if (running) return 'Проверяю этап «' + ingressStageLabel(spec, spec.tiers.indexOf(running.kb)) + '»';
    if (failed) {
      if (failed.tier.reason === 'http') return 'Проверка ответила ошибкой. Это не вывод о работе VPN.';
      if (!failed.tier.bytes) return 'Передача не началась. Следующие этапы не проверялись.';
      return 'Передача оборвалась до завершения проверки. Следующие этапы не проверялись.';
    }
    if (done === spec.tiers.length) return 'Передача завершилась на всех этапах проверки.';
    return 'Ожидает проверки';
  }
  function ingressOverall() {
    if (!navigator.onLine) return 'Нет интернета на устройстве. Проверить пути пока нельзя.';
    if (ingressPromise) return 'Идёт проверка с этого устройства. Каждый этап появится сразу после ответа.';
    if (!ingressState || !ingressState.at) return 'Замер ещё не запускался.';
    var failures = [];
    INGRESS_SERVERS.forEach(function (spec) {
      var server = ingressState.servers && ingressState.servers[spec.key];
      spec.tiers.forEach(function (kb) { var t = server && server.tiers[kb]; if (t && t.state === 'fail') failures.push(t); });
    });
    if (!failures.length) return 'Все доступные этапы проверки завершены. Если VPN всё равно не работает, проверьте другой протокол или напишите в поддержку.';
    if (failures.some(function (t) { return t.reason === 'payload_cutoff' || t.reason === 'payload_stalled'; })) {
      return 'Передача оборвалась до завершения проверки. Возможно ограничение у оператора или временная проблема сети.';
    }
    return 'Соединение не установилось. Проверьте сеть или повторите проверку.';
  }
  function ingressBodyHtml() {
    var at = Number(ingressState && ingressState.at) || 0;
    var stamp = at ? 'Последний замер ' + ingressAgeText((Date.now() - at) / 1000) + ' назад' : 'Запускаю с этого устройства';
    var net = networkType(), netText = net === 'wifi' ? 'Wi-Fi' : net === 'mobile' || net === 'hotspot' ? 'мобильная сеть' : net === 'wired' ? 'проводная сеть' : 'текущая сеть';
    var html = '<div class="pr-ingress-h"><b>Что проходит в этой сети</b><button type="button" id="pr-ingress-retry"' +
      (ingressPromise ? ' disabled' : '') + '>ЕЩЁ РАЗ</button></div><small class="pr-ingress-stamp">' + stamp + ' · ' + netText + '</small>';
    INGRESS_SERVERS.forEach(function (spec) {
      html += '<div class="pr-ingress-server"><div class="pr-ingress-name"><b>' + spec.name + '</b><small>этапы проверки</small></div><div class="pr-ingress-tiers">';
      spec.tiers.forEach(function (kb, index) {
        var tier = ingressTier(spec.key, kb);
        html += '<span class="pr-ingress-tier ' + ingressTierClass(tier) + '" data-ingress-tier="' + spec.key + ':' + kb + '">' +
          ingressTierText(spec, index, tier) + '</span>';
      });
      html += '</div><p class="pr-ingress-result ' + (serverHasFailure(spec.key) ? 'is-bad' : '') + '">' +
        ingressServerSummary(spec) + '</p></div>';
    });
    html += '<p class="pr-ingress-cause">' + ingressOverall() + '</p>' +
      '<small class="pr-ingress-help">Проверка выполняется на этом устройстве и не заменяет проверку выбранного VPN-протокола.</small>';
    return html;
  }
  function ingressPanelHtml() { return '<section class="pr-ingress" id="pr-ingress">' + ingressBodyHtml() + '</section>'; }
  function bindIngress() {
    var retry = $('pr-ingress-retry');
    if (retry) retry.addEventListener('click', function () { startIngressProbe(true); });
  }
  function paintIngress() {
    var panel = $('pr-ingress');
    if (!panel) return;
    panel.innerHTML = ingressBodyHtml();
    bindIngress();
  }
  function probeIngress(spec, kb) {
    var wanted = kb * 1024, started = Date.now(), transfer = { bytes: 0, timedOut: false, status: 0 };
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { transfer.timedOut = true; if (ctl) ctl.abort(); }, INGRESS_TIMEOUT_MS);
    var url = spec.base + (spec.base.indexOf('?') < 0 ? '?' : '&') + 'n=' + started + '-' + Math.random().toString(36).slice(2, 7);
    function result(ok, reason) {
      clearTimeout(timer);
      return { ok: ok, bytes: transfer.bytes, ms: Math.max(1, Date.now() - started), reason: reason || '' };
    }
    return fetch(url, {
      mode: spec.mode, cache: 'no-store', signal: ctl ? ctl.signal : undefined,
      headers: { Range: 'bytes=0-' + (wanted - 1) }
    }).then(function (res) {
      transfer.status = res.status;
      if (res.status !== 200 && res.status !== 206) throw { kind: 'http', status: res.status };
      if (!res.body || !res.body.getReader) {
        return res.arrayBuffer().then(function (buf) {
          transfer.bytes = Math.min(wanted, buf.byteLength || 0);
          if (transfer.bytes < wanted) throw { kind: 'payload_cutoff' };
          return transfer.bytes;
        });
      }
      var rd = res.body.getReader(), n = 0;
      function pump() {
        return rd.read().then(function (part) {
          if (part.done) {
            transfer.bytes = n;
            if (n < wanted) throw { kind: 'payload_cutoff' };
            return n;
          }
          n += Math.min(part.value.byteLength, wanted - n);
          transfer.bytes = n;
          if (n >= wanted) { try { rd.cancel(); } catch (e) {} return n; }
          return pump();
        }).catch(function (err) {
          if (err && err.kind) throw err;
          throw { kind: 'read_error', error: err };
        });
      }
      return pump();
    }).then(function (n) {
      return result(n >= wanted, n >= wanted ? '' : 'payload_cutoff');
    }).catch(function (err) {
      var reason = err && err.kind === 'http' ? 'http' : transfer.timedOut ? (transfer.bytes > 0 ? 'payload_stalled' : 'timeout') :
        err && err.kind === 'payload_cutoff' ? 'payload_cutoff' : err && err.kind === 'read_error' ? 'connection_reset' : 'no_response';
      return result(false, reason);
    });
  }
  function runIngressServer(spec, my) {
    var stopped = false;
    return spec.tiers.reduce(function (chain, kb) {
      return chain.then(function () {
        if (my !== ingressJob) return;
        var tier = ingressTier(spec.key, kb);
        if (!tier) return;
        if (stopped) { tier.state = 'skip'; paintIngress(); return; }
        tier.state = 'run'; paintIngress();
        return probeIngress(spec, kb).then(function (r) {
          if (my !== ingressJob) return;
          tier.state = r.ok ? 'ok' : 'fail'; tier.bytes = r.bytes; tier.ms = r.ms; tier.reason = r.reason;
          if (!r.ok) stopped = true;
          paintIngress();
        });
      });
    }, Promise.resolve());
  }
  function startIngressProbe(force) {
    if (ingressPromise) return ingressPromise;
    if (!force && ingressIsFresh()) { paintIngress(); return Promise.resolve(ingressState); }
    var my = ++ingressJob;
    ingressState = blankIngressState();
    paintIngress();
    if (!navigator.onLine) {
      INGRESS_SERVERS.forEach(function (spec) {
        spec.tiers.forEach(function (kb) { var t = ingressTier(spec.key, kb); if (t) { t.state = 'fail'; t.reason = 'offline'; } });
      });
      ingressState.at = Date.now(); paintIngress();
      return Promise.resolve(ingressState);
    }
    ingressPromise = Promise.all(INGRESS_SERVERS.map(function (spec) { return runIngressServer(spec, my); }))
      .then(function () {
        if (my !== ingressJob) return ingressState;
        ingressState.at = Date.now();
        try { localStorage.setItem(INGRESS_KEY, JSON.stringify(ingressState)); } catch (e) {}
        paintIngress();
        return ingressState;
      })
      .catch(function () { paintIngress(); return ingressState; })
      .finally(function () { if (my === ingressJob) { ingressPromise = null; paintIngress(); } });
    return ingressPromise;
  }
  function failureText(r) {
    var reason = String(r && (r.reason || r.failure_class) || '');
    if (!navigator.onLine) return 'Нет интернета на устройстве. Проверьте Wi-Fi или мобильную сеть.';
    if (reason === 'payload_cutoff') return 'Передача оборвалась до завершения проверки. Это часто бывает из-за фильтрации у провайдера, но причина пока не подтверждена. Попробуйте другой протокол.';
    if (reason === 'payload_stalled') return 'Передача остановилась до завершения проверки. Возможна фильтрация или перегрузка сети. Попробуйте другой протокол.';
    if (reason === 'connection_reset') return 'Соединение неожиданно разорвалось. Возможно ограничение у провайдера, перегрузка или другая сетевая ошибка.';
    if (reason === 'tls_failed') return 'Защищённое соединение не установилось. Возможно ограничение у провайдера или временный сбой. Попробуйте другой протокол.';
    if (reason === 'tcp_failed') return 'Не удалось установить подключение. Возможно ограничение у провайдера или временный сбой.';
    if (reason === 'dns_failed') return 'Не удалось найти адрес сервиса. Возможно ограничение у провайдера или временная проблема сети.';
    if (reason === 'udp_blocked') return 'Не удалось установить соединение через этот протокол. Возможно ограничение у провайдера; нужна повторная проверка.';
    if (reason === 'network_unreachable') return 'Сеть недоступна. Проверьте Wi-Fi, мобильную сеть или подключение к интернету.';
    if (reason === 'auth_failed') return 'Сервер отклонил вход. Обновите подписку или войдите заново.';
    if (reason === 'device_error') return 'Проверка не запустилась на этом устройстве. Попробуйте ещё раз.';
    if (reason === 'server_unavailable') return 'Сервер временно недоступен. Это не блокировка провайдера.';
    if (reason === 'ingress_unavailable') return 'Сервер работает, но вход из Вашей сети не отвечает. Возможно, провайдер фильтрует подключение.';
    if (reason === 'protocol_error') return 'Этот протокол не сработал. Причина может быть в настройке, сети или фильтрации; попробуйте другой протокол.';
    if (reason === 'timeout' || reason === 'no_response') return 'Ответа нет. Возможна фильтрация провайдером или временная проблема сети.';
    return 'Соединение не сработало. Попробуйте другой протокол.';
  }
  function protocolRawOptions() {
    var list = state && state.protocols && state.protocols.length ? state.protocols : state && state.options;
    var seen = new Set();
    return Array.isArray(list) ? list.filter(function (o) {
      if (!o || !o.id || o.id === 'auto' || seen.has(o.id)) return false;
      seen.add(o.id); return true;
    }).slice(0, 20) : [];
  }
  function protocolSupported(o) { return !!o && !o.disabled && visible(o); }
  function protocolById(id) {
    return protocolRawOptions().filter(function (o) { return String(o.id) === String(id); })[0] || null;
  }
  function unsupportedReason(o) {
    if (!o) return 'Профиль отсутствует в этой версии приложения';
    if (o.unavailable_reason) return o.unavailable_reason;
    if (o.disabled) return 'Отключён на сервере для этого аккаунта';
    if (o.apps_only && state && state.awg === false) return 'Отключён на сервере для этого аккаунта';
    if (o.desktop_only) {
      if (!nativeVpn()) return 'Нужно приложение INSELLERS VPN';
      if (!/^(macos|mac|windows|linux|desktop)$/.test(nativeKind())) return 'Нет в этой версии приложения';
    }
    if (/^(naive|tuic|mieru|anytls|trusttunnel)$/.test(o.engine || '')) {
      return 'Движок протокола отсутствует в этой версии';
    }
    if (o.apps_only && !NATIVE) return 'Нужно приложение INSELLERS VPN';
    return 'Нет поддержки на этом устройстве';
  }
  function routePassed(r) {
    return !!r && r.measured !== false && r.state === 'healthy' && Number.isFinite(r.rtt_ms) && r.rtt_ms >= 1 && Number(r.measured_at) > 0;
  }
  function failureShortText(r) {
    var reason = String(r && (r.reason || r.failure_class) || '');
    if (reason === 'profile_denied') return 'Сервер не выдал профиль';
    if (reason === 'profile_network') return 'Сервер не ответил';
    if (reason === 'profile_invalid') return 'Неверный профиль';
    if (reason === 'profile_unavailable') return 'Профиль не получен';
    if (reason === 'active_awg') return 'Уже подключён';
    if (reason === 'engine_missing') return 'Обновите приложение';
    if (reason === 'config') return 'Ошибка профиля';
    if (reason === 'engine_error') return 'Проверка не запустилась';
    if (/^payload_(cutoff|stalled)$/.test(reason) && r.want_bytes >= 16384)
      return r.bytes >= 16384 ? 'Обрыв после '+Math.floor(r.bytes/1024)+' КБ' : 'Обрыв до 16 КБ';
    if (reason === 'payload_cutoff') return 'Передача оборвалась';
    if (reason === 'payload_stalled') return 'Передача остановилась';
    if (reason === 'connection_reset') return 'Соединение прервалось';
    if (reason === 'tls_failed') return 'Защищённое соединение не установилось';
    if (reason === 'tcp_failed') return 'Подключение не установилось';
    if (reason === 'dns_failed') return 'Адрес сервиса не найден';
    if (reason === 'udp_blocked') return 'Подключение заблокировано';
    if (reason === 'network_unreachable') return 'Сеть недоступна';
    if (reason === 'auth_failed') return 'Доступ отклонён';
    if (reason === 'device_error') return 'Проверка не запустилась';
    if (reason === 'server_unavailable') return 'Сервис временно недоступен';
    if (reason === 'ingress_unavailable') return 'Вход из сети не отвечает';
    if (reason === 'protocol_error') return 'Протокол завершился с ошибкой';
    if (reason === 'timeout' || reason === 'no_response') return 'Нет ответа · возможна блокировка';
    return 'Не удалось проверить маршрут';
  }
  var serviceNames = { tg: 'Telegram', yt: 'YouTube', wa: 'WhatsApp', ig: 'Instagram', gpt: 'ChatGPT', dc: 'Discord', fb: 'Facebook', x: 'X', tt: 'TikTok', nf: 'Netflix' };
  var probeStage = '';
  var localRows = Object.create(null), localStart = 0;
  function readLocalRound(restore) {
    if (!localStart && (!restore || !NATIVE || !NATIVE.getProbeResults)) return;
    var current = Object.create(null);
    try {
      // Native bridge filters by session and physical network. Never mix rounds.
      var rows = JSON.parse(NATIVE.getProbeResults()), now = Date.now();
      if (!localStart && rows.some(function (r) { return r.complete && r.at > now - 86400000; })) localStart = now + 1;
      if (!localStart) return;
      var fresh = rows.some(function (r) { return r.key && r.at >= localStart; });
      rows.forEach(function (row) {
        if (!row.key || !(row.at > now - 86400000) || (fresh && row.at < localStart)) return;
        var id = row.key, sites = row.sites || {};
        var passed = row.ok === true && row.rtt_ms > 0 && row.want_bytes > 0 && row.bytes >= row.want_bytes;
        var result = {previous:!fresh || row.at < now - 900000, complete:row.complete === true || (row.complete == null && typeof row.ok === 'boolean' &&
            Object.keys(serviceNames).every(function (key) { return typeof sites[key] === 'boolean'; })),
          measured_at:row.at/1000, state:passed ? 'healthy' : row.ok == null && !row.failure_class ? 'pending' : 'no_response',
          reason:row.failure_class, rtt_ms:row.rtt_ms, bytes:row.bytes, want_bytes:row.want_bytes, sites:sites};
        var old = current[id];
        if (old) {
          if (routePassed(old) !== passed) { if (!passed) return; }
          else {
            var diff = Object.values(old.sites).filter(Boolean).length - Object.values(sites).filter(Boolean).length;
            if (diff > 0 || (!diff && old.rtt_ms <= row.rtt_ms)) return;
          }
        }
        current[id] = result;
      });
      var stage = NATIVE.getProbeStage ? NATIVE.getProbeStage() : '';
      var changed = stage !== probeStage || JSON.stringify(localRows) !== JSON.stringify(current);
      probeStage = stage;
      localRows = current;
      return changed;
    } catch (e) { localStart = 0; localRows = Object.create(null); }
  }
  function exactSample(id) {
    if (localStart) {
      var local = localRows[id];
      return local && Date.now()/1000 - local.measured_at <= 86400 ? local : null;
    }
    var r = routeStatus.routes[id];
    if (r && (r.measured_at < probeStartedAt || Date.now()/1000 - r.measured_at > 900)) return null;
    return r && r.variant_match !== 'family' && r.measured !== false ? r : null;
  }
  function latency(id) {
    var r = exactSample(id);
    return routePassed(r) && (!r.want_bytes || Number(r.bytes) >= r.want_bytes) ? Math.round(r.rtt_ms) : Infinity;
  }
  function score(id) {
    var r = exactSample(id), ms = latency(id);
    return { full: Number.isFinite(ms), ms: ms, stability: Number(r && r.stability) || 0.5,
      count: Object.keys(serviceNames).filter(function (k) { return r && r.sites && r.sites[k] === true; }).length };
  }
  // Local glyphs keep the results usable offline and never contact icon providers.
  var serviceIcons = {
    tg: '<circle cx="12" cy="12" r="12" fill="#29a9eb"/><path d="M3 11 20 5l-3 15-6-5 5-6-8 4z"/>',
    yt: '<rect y="3" width="24" height="18" rx="5" fill="#f22"/><path d="M10 8v8l7-4z"/>',
    wa: '<path fill="#24be61" d="M1 23l1.5-6A11 11 0 1 1 7 22z"/><path d="M7 5l3 5-2 2 4 4 3-2 4 2q-1 6-8 2T5 7z"/>',
    ig: '<g stroke="#ff7197" stroke-width="2.6" fill="none"><rect x="1.5" y="1.5" width="21" height="21" rx="6"/><circle cx="12" cy="12" r="5"/></g><circle cx="18" cy="6" r="1.5"/>',
    gpt: [0,60,120,180,240,300].map(function (a) {
      return '<path transform="rotate(' + a + ' 12 12)" fill="none" stroke="white" stroke-width="1.7" d="M9 14V6a5 5 0 0 1 9-2"/>';
    }).join(''),
    dc: '<path fill="#8893ff" d="M4 5l5-2 1 2h4l1-2 5 2q4 6 4 13l-6 3-2-3H8l-2 3-6-3Q0 11 4 5"/><g fill="#191a26"><circle cx="8" cy="12" r="2"/><circle cx="16" cy="12" r="2"/></g>',
    fb: '<circle cx="12" cy="12" r="12" fill="#2579ff"/><path d="M10 24V14H7v-4h3V8q0-6 7-5v4q-3-1-3 1v2h3l-1 4h-2v10z"/>',
    x: '<path d="M2 2h6l14 20h-6zM22 2 14 11M10 13 2 22" fill="none" stroke="white" stroke-width="2"/>',
    tt: '<path d="M20 8q-5 0-6-6v14a5 5 0 1 1-5-5" fill="none" stroke="white" stroke-width="4"/>',
    nf: '<path fill="#ff313b" d="M5 23V1h5l5 13V1h4v22h-5L9 10v13z"/>'
  };
  function sampleHtml(id, option) {
    if (option && !protocolSupported(option)) return '<small class="pr-status is-off">' + escapeHtml(unsupportedReason(option)) + '</small>';
    var r = exactSample(id);
    if (!r || !r.measured_at) return '<small class="pr-status is-pending">' + (probeTimer ? 'Загрузка…' : 'Нет замера') + '</small>';
    var delay = latency(id);
    var text = r.state === 'pending' && probeTimer ? 'Загрузка…' : Number.isFinite(delay) ? delay + ' мс' : r.state === 'healthy' ? 'Неполный замер' : failureShortText(r);
    var labels = Object.keys(serviceNames).map(function (k) {
      var ok = (r.sites || {})[k];
      // A failed tunnel cannot establish that an individual service failed.
      if (!routePassed(r)) ok = undefined;
      var label = serviceNames[k] + (ok === true ? ' ✓' : ok === false ? ' ×' : ' —');
      return '<span role="img" title="' + label + '" aria-label="' + label + '" class="' +
        (ok === true ? 'yes' : ok === false ? 'no' : '') + '"><svg aria-hidden="true" viewBox="0 0 24 24" fill="white">' +
        serviceIcons[k] + '</svg>' + label.slice(-1) + '</span>';
    });
    return '<strong class="pr-rtt ' + (Number.isFinite(delay) ? 'yes' : 'no') + '">' +
      escapeHtml(text) + '</strong><small class="pr-sites">' + labels.join('') + '</small>';
  }
  var roundFinished = false;
  function showRecommendation(note, body, count, total) {
    if (!localStart || probeDelayed || (!roundFinished && probeStage !== 'report')) return;
    var best = Array.from(body.querySelectorAll('.pr-list .pr-opt')).find(function (node) {
      var id = node.dataset.id, sample = exactSample(id), result = score(id);
      return !node.disabled && sample && !sample.previous && sample.complete && result.full && result.count > 0;
    });
    if (!best) return;
    var id = best.dataset.id, result = score(id), size = Object.keys(serviceNames).length;
    var net = routeStatus.network || {};
    var direct = false;
    try { direct = NATIVE.probeUsesDirectNetwork() === true; } catch (e) {}
    var provider = direct && net.known && net.network && net.network === networkType() &&
      routeStatus.at >= localStart && !routeStatus.failed && !vpnOn() && net.provider;
    var heading = document.createElement('strong');
    heading.textContent = 'Рекомендуем ' + protocolName(id);
    note.textContent = '';
    note.appendChild(heading);
    var coverage = result.count === size ? 'Все ' + size + ' сайтов' : result.count + ' из ' + size + ' сайтов';
    note.appendChild(document.createTextNode((provider || 'В этой сети') + ' · ' + coverage + ' · ' + result.ms + ' мс'));
    if (count < total || probeError) {
      note.appendChild(document.createElement('br'));
      note.appendChild(document.createTextNode([count < total ? 'Проверено ' + count + ' из ' + total : '', probeError].filter(Boolean).join(' · ')));
    }
  }
  function paintStatuses() {
    var body = $('pr-body');
    if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('[data-proto-status]'), function (node) {
      var id = node.getAttribute('data-proto-status');
      var strip = node.querySelector('.pr-sites'), offset = strip && strip.scrollLeft;
      var next = sampleHtml(id, protocolById(id));
      if (node._sampleHtml === next) return;
      node._sampleHtml = next;
      node.innerHTML = next;
      strip = node.querySelector('.pr-sites');
      if (strip && offset) strip.scrollLeft = offset;
    });
    if (!busy) Array.prototype.forEach.call(body.querySelectorAll('.pr-list'), function (list) {
      var nodes = Array.from(list.querySelectorAll('.pr-opt'));
      var sorted = nodes.slice().sort(function (a,b) {
        var left = score(a.dataset.id), right = score(b.dataset.id);
        return Number(a.disabled) - Number(b.disabled) || Number(right.full) - Number(left.full) ||
          right.count - left.count || left.ms - right.ms || right.stability - left.stability;
      });
      var place = 0;
      sorted.forEach(function (n) {
        var label = n.querySelector('.pr-t b');
        if (!label) return;
        var rank = !n.disabled && score(n.dataset.id).full ? (++place) + '. ' : '';
        label.textContent = rank + protocolName(n.dataset.id);
      });
      if (sorted.some(function (n,i) { return nodes[i] !== n; })) sorted.forEach(function (n) { list.appendChild(n); });
    });
    var retry = $('pr-probe-retry');
    if (retry) {
      var count = protocolOptions().filter(function (o) {
        var r = exactSample(o.id);
        return r && !r.previous && r.measured_at >= probeStartedAt && (localStart ? r.complete :
          Object.keys(serviceNames).every(function (key) { return typeof (r.sites || {})[key] === 'boolean'; }));
      }).length;
      var total = protocolOptions().length;
      var stageLabel = {subscription:'Получаем маршруты…', routes:'Получаем маршруты…', plan:'Загружаем маршруты…', core:'Запускаем проверку…', sites:count ? '' : 'Проверяем сайты через протоколы…', report:'Отправляем отчёт…'}[probeStage];
      retry.disabled = !!probeTimer;
      var last = Object.values(localRows).reduce(function (at,r) {
        return r.complete && r.measured_at <= Date.now()/1000 ? Math.max(at,r.measured_at) : at;
      },0);
      var stamp = $('pr-last');
      if (stamp) {
        stamp.hidden = !last || !!probeTimer;
        if (!stamp.hidden) stamp.textContent = 'Последний замер · '+new Date(last*1000).toLocaleString('ru-RU',
          {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
      }
      retry.textContent = retry.disabled ? 'Проверяем…' : last ? 'Замерить ещё раз' : 'Сделать замеры';
      $('pr-probe-note').textContent = probeError || (probeDelayed ? 'Проверка затянулась. Можно повторить.' :
        probeTimer ? stageLabel || ('Проверено профилей ' + count + ' из ' + total) :
        localStart && total ? 'Проверено ' + count + ' из ' + total + ' · ✓ сайт · × сбой · — нет подтверждения' :
        routeStatus.failed ? 'Не удалось обновить результаты' : '');
      var previous = Object.values(localRows).some(function (r) { return r.previous; });
      if (previous) {
        $('pr-probe-note').textContent = (probeError ? probeError + ' ' : probeTimer ? 'Проверяем… ' : probeDelayed ? 'Проверка затянулась. Повторите замер. ' : '') + 'Показаны прошлые замеры.';
      } else if (!probeError && !probeDelayed) showRecommendation($('pr-probe-note'), body, count, total);
    }
  }
  function statusChoices() {
    var all = protocolOptions().concat(legacyConfigs());
    var seen = {};
    return all.map(function (o) { return String(o.id || ''); }).filter(function (id) {
      if (!id || id === 'auto' || seen[id]) return false;
      seen[id] = true; return true;
    }).slice(0, 32);
  }
  function loadStatuses(force) {
    var ids = statusChoices(), net = networkKey();
    var cachedChoices = Array.isArray(routeStatus.choices) ? routeStatus.choices : [];
    var same = routeStatus.net === net && cachedChoices.length === ids.length && ids.every(function (id) {
      return cachedChoices.indexOf(id) >= 0;
    });
    if (!force && routeStatus.loading && routeStatus.net === net) {
      var loadingChoices = Array.isArray(routeStatus.loading_choices) ? routeStatus.loading_choices : [];
      var sameLoad = loadingChoices.length === ids.length && ids.every(function (id) {
        return loadingChoices.indexOf(id) >= 0;
      });
      if (sameLoad) return Promise.resolve();
    }
    if (routeStatus.net && routeStatus.net.split('|')[1] !== net.split('|')[1]) routeStatus = { routes: {}, choices: [], net: net, at: 0 };
    if (!force && same && Date.now() - routeStatus.at < 45000) { paintStatuses(); return Promise.resolve(); }
    if (!ids.length) return Promise.resolve();
    var my = ++routeStatusJob;
    routeStatus = Object.assign({}, routeStatus, { choices: ids.slice(), loading_choices: ids.slice(), net: net, loading: true, failed: false });
    paintStatuses();
    var options = { cache: 'no-store' }, nt = networkType();
    if (/^(macos|mac|windows|linux|desktop)$/.test(nativeKind())) nt = 'desktop';
    if (nt) options.headers = { 'X-Net': nt };
    return transportRequest('/api/transport/status?choices=' + encodeURIComponent(ids.join(',')), options)
      .then(function (data) {
        if (my !== routeStatusJob) return;
        var routes = data && data.routes;
        if (!routes || typeof routes !== 'object') throw new Error('INVALID_STATUS_RESPONSE');
        var merged = Object.assign({}, routes);
        Object.keys(merged).forEach(function (id) { if (ids.indexOf(id) < 0) delete merged[id]; });
        var network = data.network && typeof data.network === 'object' ? data.network : {};
        routeStatus = { routes: merged, choices: ids.slice(), at: Date.now(), net: net, network: network, loading: false, failed: false };
        saveRouteStatusCache(routeStatus);
      })
      .catch(function () {
        if (my !== routeStatusJob) return;
        routeStatus = Object.assign({}, routeStatus, { net: net, loading: false, failed: true });
      })
      .then(paintStatuses);
  }
  function row(o, active) {
    var id = String(o.id), supported = protocolSupported(o);
    return '<button type="button" class="pr-opt' + (active ? ' is-on' : '') + (supported ? '' : ' is-off') +
      '" data-id="' + escapeHtml(id) + '"' + (supported ? '' : ' disabled') + '>' +
      '<span class="pr-t"><b>' + escapeHtml(protocolName(id)) + '</b><span data-proto-status="' + escapeHtml(id) + '">' +
      sampleHtml(id, o) + '</span></span><span class="pr-dot"></span></button>';
  }
  // Manual catalogue; aggregate measurements are informational and never disable choices.
  var KIND_OS = { wired: 'домашний интернет', mobile: 'мобильная сеть' };
  function mPct(x) {
    if (!x || x.pct == null) return '<em class="pr-q">Недостаточно данных</em> На этом устройстве ещё не проверено';
    if (x.gate) return '<em class="pr-q is-bad">Обнаружены проблемы</em> Историческая оценка не подтверждает работу на Вашем устройстве';
    if (x.stale !== false) return '<em class="pr-q">Нужны свежие данные</em> На этом устройстве ещё не проверено';
    if (x.few || !(x.sample_weight >= 10)) return '<em class="pr-q">Мало данных по Вашей сети</em> Общая статистика не является проверкой Вашего устройства';
    var pct = Number(x.pct); if (!isFinite(pct) || pct < 0 || pct > 100) return '<em class="pr-q">Недостаточно данных</em>';
    return '<em class="pr-q">Успех подключений ' + pct + '%</em> По обезличенной статистике: ' +
      (x.level === 'оператор x сеть x регион' ? 'оператор, сеть и регион' : x.level === 'оператор x сеть' ? 'оператор и тип сети' : 'оператор') +
      '. На этом устройстве ещё не проверено';
  }
  function mRow(id, name, tag, sub, on, off) {   // off (02.10, 1.4): «не подходит для Вашей сети» - строка видна, но не выбирается
    return '<button type="button" class="pr-opt' + (on ? ' is-on' : '') + (off ? ' is-off' : '') + '" data-id="' + id + '"' + (off ? ' disabled' : '') + '>' +
      '<span class="pr-t"><b>' + name + (tag ? '<em class="pr-tag">' + tag + '</em>' : '') + '</b><small>' + sub + '</small></span>' +
      '<span class="pr-dot"></span></button>';
  }
  function protocolOptions() {
    return protocolRawOptions().filter(protocolSupported);
  }
  function mozgList() {
    return '<div class="pr-list">' + protocolRawOptions().map(function (o) {
      return row(o, o.id === shownChoice());
    }).join('') + '</div>';
  }
  function targetMatches(path, target) {
    return !!path && !!target && (path === target || (target.indexOf('@') < 0 && path.split('@')[0] === target));
  }
  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }
  function render(msg) {
    if (!state) {
      $('pr-body').innerHTML = '<div class="sheet-title">Протокол</div>' +
        (nativeVpn() ? '<button type="button" id="pr-probe-retry">Сделать замеры</button><small id="pr-probe-note" role="status"></small>' : '') +
        '<p class="sheet-text">' +
        (loading ? 'Загружаем варианты подключения…' : 'Не удалось загрузить варианты. Проверьте связь и повторите.') + '</p>' +
        (loading ? '' : '<button class="sheet-close" type="button" id="pr-retry">ПОВТОРИТЬ</button>') +
        '<button class="sheet-close" type="button" id="pr-ok">ЗАКРЫТЬ</button>';
      if ($('pr-probe-retry')) $('pr-probe-retry').addEventListener('click', startProbe);
      paintStatuses();
      if ($('pr-retry')) $('pr-retry').addEventListener('click', reload);
      $('pr-ok').addEventListener('click', function () { sh.classList.remove('is-open'); });
      return;
    }
    var markup = '<div class="pr-toolbar"><div class="sheet-title">Протокол</div>' +
      (nativeVpn() ? '<button type="button" id="pr-probe-retry">Сделать замеры</button>' : '') +
      '</div>' +
      '<small id="pr-probe-note" role="status"></small>' +
      '<small id="pr-last" hidden></small>' +
      (choiceNotice ? '<p class="pr-msg is-err">' + escapeHtml(choiceNotice) + '</p>' : '') +
      (protocolRawOptions().length ? mozgList() : '') +
      cfgList() +
      (msg ? '<p class="pr-msg">' + msg + '</p>' : '') +
      '<p class="tf-note">' + NOTE + '</p>' +
      '<button class="sheet-close" type="button" id="pr-ok">ЗАКРЫТЬ</button>';
    var panel = $('pr-body');
    if (panel._catalogue === markup && $('pr-last') && !panel.querySelector('.pr-steps')) {
      paintStatuses();
      return;
    }
    var top = panel.scrollTop;
    panel.innerHTML = markup;
    panel._catalogue = markup;
    panel.scrollTop = top;
    Array.prototype.forEach.call($('pr-body').querySelectorAll('.pr-opt'), function (b) {
      b.addEventListener('click', function (e) {
        var strip = e.target.closest('.pr-sites');
        if (strip) {
          var end = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 2;
          strip.scrollTo({left: end ? 0 : strip.scrollLeft + strip.clientWidth * 0.75, behavior: 'smooth'});
          return;
        }
        pick(b.getAttribute('data-id'));
      });
    });
    paintStatuses();
    if ($('pr-probe-retry')) $('pr-probe-retry').addEventListener('click', function () { startProbe(); });
    $('pr-ok').addEventListener('click', function () { sh.classList.remove('is-open'); });
  }
  // этап 6 (26.09 ночь): все конфигурации (сервер + протокол + вариант) с качеством для оператора человека
  function qBadge(q) {
    if (!q || q.ok == null) return '<em class="pr-q">нет данных</em>';
    var ok = +q.ok, cls = ok >= 0.8 ? 'is-good' : ok >= 0.5 ? 'is-mid' : 'is-bad';
    var sp = q.kbps ? ' · ' + (q.kbps >= 1000 ? (q.kbps / 1000).toFixed(1) + ' Мбит/с' : Math.round(q.kbps) + ' кбит/с') : '';
    return '<em class="pr-q ' + cls + '">стабильность ' + Math.round(ok * 100) + '%' + sp + '</em>';
  }
  // Server variants are legacy choices, never additional protocol rows.
  function legacyConfigs() {
    return state && state.protocols && state.protocols.length ? [] : ((state && state.configs) || []).filter(cfgVisible);
  }
  function cfgVisible(c) { return !c.apps_only || nativeVpn(); }   // перескок портов Happ не умеет
  function cfgList() {
    var cs = legacyConfigs();
    if (!cs.length) return '';
    return '' +
      '<div class="pr-list pr-cfg">' + cs.map(function (c) {
        return row(c, c.id === state.choice);
      }).join('') + '</div>';
  }
  function label() {
    if (externalKaring()) { ['st-proto-val', 'home-proto-val'].forEach(function (id) { if ($(id)) $(id).textContent = 'Выбрать в Karing'; }); if ($('st-proto-hint')) $('st-proto-hint').textContent = 'Протокол выбирается в Karing'; if ($('home-server')) $('home-server').hidden = true; return; }
    if (!state) {
      var cached = localChoice();
      if (cached) {
        var cachedName = protocolName(cached);
        $('st-proto-val').textContent = cachedName;
        var cachedHint = $('st-proto-hint');
        if (cachedHint) cachedHint.textContent = 'Сохранённый выбор · загружаем варианты';
        if ($('home-proto-val')) $('home-proto-val').textContent = cachedName;
      }
      return;
    }
    var cur = shownChoice();
    var name = protocolName(cur);
    $('st-proto-val').textContent = name;
    var hint = $('st-proto-hint');
    if (hint) hint.textContent = 'Выберите подходящий протокол' + nowText(cur);
    if ($('home-proto-val')) $('home-proto-val').textContent = name;
    if ($('home-server')) $('home-server').hidden = true;
    document.dispatchEvent(new CustomEvent('ins:transport-state'));
  }
  // 01.10 (обращение №18): экран показывал выбор («Млечный Путь»), а трафик шёл Xray - добавляем, чем идёт СЕЙЧАС (приложение 1.0.2628+: diag.path_now)
  var KIND = { xhttp: 'Квазар', reality: 'Фантом', hy2: 'Турбоёж', hysteria2: 'Турбоёж', grpc: 'VLESS gRPC', awg: 'Млечный Путь', amneziawg: 'Млечный Путь', ws: 'Вега', websocket: 'Вега', vmess: 'Спутник', trojan: 'Космокот', ss: 'Лунный Лис', shadowsocks: 'Лунный Лис', wireguard: 'WireGuard', naive: 'Астрониндзя', tuic: 'Пульсар', mieru: 'Ракетный Енот', trusttunnel: 'Пегас', anytls: 'Орион' };
  function pathNow() {
    try { if (!NATIVE || !NATIVE.getDiag || !vpnOn()) return null; var d = JSON.parse(NATIVE.getDiag() || '{}'); return d.path_now ? d : null; } catch (e) { return null; }
  }
  function nowText(cur) {
    var d = pathNow(); if (!d) return '';
    var p = String(d.path_now).split('@'), k = KIND[p[0]] || 'другой протокол';
    var chosenKind = KIND[cur.indexOf('cfg:') === 0 ? cur.slice(4).split('|')[1] : cur] || '';
    if (cur !== 'auto' && chosenKind && chosenKind === k) return '';
    return ' · сейчас: ' + k + (d.temp_auto || (cur !== 'auto' && chosenKind && chosenKind !== k) ? ' (временно)' : '');
  }
  setInterval(function () { if (state && !document.hidden) { label(); if (nativeVpn() && state.basic_valid_until_ms && state.basic_valid_until_ms - Date.now() < 30000) load().catch(function () {}); } }, 15000);
  // 29.09: то же состояние - карточкой по центру (window.insStatus из settings.js)
  function st(kind, sub) { if (window.insStatus) window.insStatus(kind, 'Протокол: ' + ($('st-proto-val').textContent || 'Автовыбор'), sub); }
  function say(m, k) { render(m); if (k) st(k, m); }
  // Native selection remains available during progress; another choice supersedes the pending attempt.
  // «Сохраняем» -> «Переключаем» -> «Подключаем» -> «Готово ✓ Сейчас: …». Готово - только когда клиент РЕАЛЬНО перешёл:
  // наше приложение - по пути, которым оно подключилось (ядро Android path_now / журнал приложения); INCY - по факту скачивания
  // подписки после выбора (сообщает бот). Не перешёл за 60 с - честно «Не переключилось» и что сделать.
  function pathToken(value) {
    var hash = 2166136261, text = String(value || ''), i;
    for (i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return String(hash >>> 0);
  }
  var SRV = {
    '936615753': 'path-a',
    '828342295': 'path-b',
    '3714783261': 'path-a',
    '3664450404': 'path-b'
  };
  var ANAME = { xhttp: 'Квазар', reality: 'Фантом', hy2: 'Турбоёж', grpc: 'VLESS gRPC', ws: 'Вега', websocket: 'Вега', vmess: 'Спутник', trojan: 'Космокот', ss: 'Лунный Лис', 'vless-vision': 'Гелиос', 'vless-grpc': 'Кассиопея', 'trojan-ws': 'Цефей', 'vmess-ws': 'Сириус', wireguard: 'WireGuard', naive: 'Астрониндзя', tuic: 'Пульсар', mieru: 'Ракетный Енот', trusttunnel: 'Пегас', anytls: 'Орион' };
  function normPath(d) {
    d = String(d || ''); if (!d || d === 'auto' || d === 'proxy') return '';
    if (d.indexOf('awg') === 0) return 'awg';
    var p = d.split('@'), k = p[0].indexOf('hy2') === 0 ? 'hy2' : (p[0] === 'websocket' ? 'ws' : p[0]), h = p[1] || '', srv = SRV[pathToken(h)] || '';
    return ANAME[k] ? k + (srv ? '@' + srv : '') : '';
  }
  function armName(a) { if (!a) return ''; if (a === 'awg') return 'Млечный Путь'; var p = a.split('@'); return ANAME[p[0]] || 'выбранный протокол'; }
  function nativeKind() { try { return NATIVE && NATIVE.getPlatform ? NATIVE.getPlatform() : ''; } catch (e) { return ''; } }
  function returnHome() {
    if (!nativeVpn()) return;
    sh.classList.remove('is-open');
    var tab = document.querySelector('.tab[data-go="home"]');
    if (tab && document.body.dataset.page !== 'home') tab.click();
  }
  function homeProgress(html, kind) {
    if (!nativeVpn()) return;
    var anchor = $('home-protocol'); if (!anchor) return;
    var statusArea = anchor.parentNode.querySelector('.status') || anchor.parentNode;
    var status = $('home-protocol-progress');
    if (kind !== 'is-err') {
      if (status) status.remove();
      document.dispatchEvent(new CustomEvent('ins:protocol-progress', { detail: kind }));
      return;
    }
    if (!status) {
      status = document.createElement('p'); status.id = 'home-protocol-progress'; status.className = 'tf-note';
      status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
      statusArea.appendChild(status);
    }
    var text = document.createElement('div'); text.innerHTML = html;
    status.textContent = text.textContent; status.setAttribute('data-kind', kind || 'is-active');
    status.toggleAttribute('data-path-warning', kind === 'is-err' && /^(Не удалось подключиться|Нет ответа от проверки связи|VPN подключён|Сервер не отвечает|Вход на сервер|У пользователей Вашего провайдера|Выбранный протокол)/.test(status.textContent));
    if (kind === 'is-err' && !statusArea.classList.contains('status')) {
      var other = document.createElement('button'); other.type = 'button'; other.className = 'home-protocol-other';
      other.textContent = 'Другой протокол'; other.addEventListener('click', openPicker); status.appendChild(other);
    }
    document.dispatchEvent(new CustomEvent('ins:protocol-progress'));
  }
  window.addEventListener('ins:vpn', function (e) {
    var current = e.detail && e.detail.state;
    if (current === 'error' || current === 'degraded') {
      if (!currentFailure(e.detail)) return;
      var nativeMessage = current === 'degraded' && /протокол/i.test(String(e.detail.msg || '')) ? String(e.detail.msg).trim() : '';
      homeProgress(nativeMessage || (current === 'degraded' ? 'Нет ответа от проверки связи' : 'Не удалось подключиться'), 'is-err');
      tryRuntimeRecovery(e.detail);
    }
    else if (current === 'connected' && !busy && !pendingChoice && nativeVpn() && vpnOn() && state) {
      try {
        var live = normPath(JSON.parse(NATIVE.getDiag() || '{}').path_now);
        if (targetMatches(live, family(state.choice))) { homeProgress('', 'is-ok'); observeConnection(); }
      } catch (e) {}
    }
    else if (current === 'disconnected' && !busy) {
      verifiedRecovery = null; recoveryDisabled = true;
      var progress = $('home-protocol-progress'); if (progress) progress.remove();
    }
  });
  window.__insReconcilePathWarning = function () {
    var note = $('home-protocol-progress');
    if (!note || !note.hasAttribute('data-path-warning') || busy || pendingChoice || !vpnOn()) return false;
    var diag = pathNow();
    if (!diag || !targetMatches(normPath(diag.path_now), family(shownChoice()))) return false;
    homeProgress('', 'is-ok');
    return true;
  };
  function family(id) {
    var k = String(id || ''); if (k.indexOf('cfg:') === 0) k = k.slice(4).split('|')[1];
    return ({ amneziawg: 'awg', hysteria2: 'hy2', hy2hop: 'hy2' })[k] || k;
  }
  function recoveryLog(c, outcome, reason) {
    if (window.INS_LOG) window.INS_LOG('proto.recovery', { attempt: c.attempt, requested: c.requested,
      actual: c.current, outcome: outcome, reason: reason || '', tried: c.tried.length, elapsed: Date.now() - c.started, client: nativeKind() });
  }
  function cancelRecovery() {
    verifiedRecovery = null; recoveryDisabled = true;
    if (observing) { clearTimeout(observing); observing = 0; }
    var c = recovery; recovery = null; ++job; busy = false;
    if (stopFollow) { stopFollow(); stopFollow = null; }
    if (c) { c.cancelled = true; c.controllers.forEach(function (ctl) { ctl.abort(); }); recoveryLog(c, 'cancelled'); }
    var progress = $('home-protocol-progress'); if (progress) progress.remove();
    unlock(null);
    document.dispatchEvent(new CustomEvent('ins:protocol-progress'));
  }
  function beginRecovery(id) {
    cancelRecovery();
    recoveryDisabled = false;
    recovery = { attempt: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      requested: id, current: id, tried: [id], started: Date.now(), cancelled: false, controllers: [] };
    return recovery;
  }
  function recoverable(detail) {
    var code = String(detail.code || (detail.state === 'degraded' ? 'path_failed' : '')), msg = String(detail.msg || '');
    if (code && !/^(timeout|network|engine_timeout|tunnel_failed|path_failed)$/.test(code)) return false;
    if (/подписк|доступ законч|лимит устройств|авториз|войдите|разрешен|помощник|другой VPN|парол|сертификат|certificate/i.test(msg)) return false;
    return /не отвечает|не соедини|не подключ|не установ|не проходят данные|не передаёт данные|нет связи|timeout|timed out|tunnel|соединение прервано/i.test(msg) || /^(timeout|network|engine_timeout|tunnel_failed|path_failed)$/.test(code);
  }
  function currentFailure(detail) {
    // A late completion of the superseded protocol cannot complete the new selection.
    if (nativeVpn() && detail.state === 'connected' && (pendingChoice || recovery)) {
      try {
        return !pendingChoice && NATIVE.getVpnState() === 'connected' &&
          targetMatches(normPath(JSON.parse(NATIVE.getDiag() || '{}').path_now), family(recovery.current));
      } catch (e) { return false; }
    }
    // Hard access/permission errors must stop even during native cleanup.
    if (!nativeVpn() || !recoverable(detail)) return true;
    try {
      var actual = NATIVE.getVpnState();
      // Android's controller reports configuration/permission timeouts after
      // stopping the service. Its terminal error is still current in that case.
      return actual === detail.state || (nativeKind() === 'android' && detail.state === 'error' && actual === 'disconnected');
    } catch (e) { return false; }
  }
  window.__insProtocolEventCurrent = currentFailure;
  function observeConnection() {
    // Reloading an already connected app may observe its own stable path. This
    // never connects, changes preferences, or trusts another device's heartbeat.
    if (recoveryDisabled || verifiedRecovery || observing || busy || recovery || pendingChoice || !nativeVpn() || !state || !state.choice || state.choice === 'auto' || !vpnOn()) return;
    var generation = job, choice = state.choice;
    observing = setTimeout(function () {
      observing = 0;
      if (generation !== job || recoveryDisabled || busy || recovery || !state || state.choice !== choice || !vpnOn()) return;
      try {
        var live = normPath(JSON.parse(NATIVE.getDiag() || '{}').path_now);
        if (targetMatches(live, family(choice))) verifiedRecovery = { requested: choice, current: choice };
      } catch (e) {}
    }, 4200);
  }
  function tryRuntimeRecovery(detail) {
    // Only this device's confirmed live connection can arm runtime recovery.
    if (!verifiedRecovery || busy || recovery || pendingChoice || !nativeVpn()) return;
    if (!recoverable(detail)) { verifiedRecovery = null; recoveryDisabled = true; return; }
    if (!currentFailure(detail)) return;  // late event from an older attempt
    verifiedRecovery = null;
    recoveryDisabled = true;
    homeProgress('Связь прервалась. Повторите подключение или выберите другой протокол.', 'is-err');
  }
  // Called only by the existing explicit connect/cancel actions; never on page load.
  window.__insProtocolStart = function () {
    if (pendingChoice) {
      homeProgress('Сначала повторите сохранение выбранного протокола.', 'is-err');
      return false;
    }
    if (busy) return false;
    // Auto mode and a not-yet-loaded catalogue are safe for the ordinary
    // native connect; only an unconfirmed manual choice must block it.
    if (!nativeVpn() || !state || !state.choice || state.choice === 'auto') return true;
    var c = beginRecovery(state.choice); busy = true;
    // The main button sends the native start itself. Track its result using
    // the same checks as a protocol change without issuing a second command.
    follow({ direct: true, target: family(c.current) }, c.current, null, c, true);
    return true;
  };
  window.__insProtocolAttempt = function () { return recovery && recovery.attempt; };
  window.__insProtocolCancel = cancelRecovery;
  function stepsBox(id) {
    // Native progress is on Home. Keep the closing sheet stable during its fade.
    if (nativeVpn()) return document.createElement('div');
    var body = $('pr-body'), list = body.querySelector('.pr-list'); if (!list) return null;
    Array.prototype.forEach.call($('pr-body').querySelectorAll('.pr-steps'), function (b) { b.remove(); });
    Array.prototype.forEach.call(body.querySelectorAll('.pr-list'), function (l) { if (!nativeVpn()) l.classList.add('is-locked'); });
    var row = null;
    Array.prototype.forEach.call(body.querySelectorAll('.pr-opt'), function (b) { b.classList.remove('is-on', 'is-picking'); if (b.getAttribute('data-id') === id) row = b; });
    var box = document.createElement('div'); box.className = 'pr-steps';
    if (row) { row.classList.add('is-picking'); row.parentNode.insertBefore(box, row.nextSibling); } else list.appendChild(box);
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('is-open'); }); });
    return box;
  }
  function step(box, html, kind) {
    homeProgress(html, kind);
    if (!box) return null;
    Array.prototype.forEach.call(box.querySelectorAll('.ps.is-active'), function (p) { p.classList.remove('is-active'); p.classList.add('is-done'); });
    var p = document.createElement('div'); p.className = 'ps ' + (kind || 'is-active'); p.innerHTML = '<i></i><span>' + html + '</span>';
    box.appendChild(p);
    requestAnimationFrame(function () { requestAnimationFrame(function () { p.classList.add('is-shown'); }); });
    return p;
  }
  function unlock(box) {
    Array.prototype.forEach.call($('pr-body').querySelectorAll('.pr-list'), function (list) { list.classList.remove('is-locked'); });
    var row = box && box.previousElementSibling; if (row && row.classList.contains('pr-opt')) row.classList.add('is-on');
  }
  var browserDevice = '';
  function transportDevice() {
    if (NATIVE && NATIVE.getHwid) {
      var hwid = NATIVE.getHwid();
      if (typeof hwid === 'string' && hwid) return hwid;
      if (nativeVpn()) throw new Error('DEVICE_NOT_READY');
    }
    if (browserDevice) return browserDevice;
    try { browserDevice = localStorage.getItem('ins_transport_device') || ''; } catch (e) {}
    if (!/^web-[a-z0-9-]{16,80}$/i.test(browserDevice)) {
      browserDevice = 'web-' + (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2));
      try { localStorage.setItem('ins_transport_device', browserDevice); } catch (e) {}
    }
    return browserDevice;
  }
  var LOCAL_CHOICE_KEY = 'ins_transport_choice_v1';
  function localChoiceRecord() {
    try {
      var saved = JSON.parse(localStorage.getItem(LOCAL_CHOICE_KEY) || 'null');
      if (saved && saved.device === transportDevice() && typeof saved.choice === 'string' && saved.choice) return saved;
    } catch (e) {}
    return null;
  }
  function nativeLocalChoice() {
    try {
      if (!NATIVE || typeof NATIVE.getTransportChoice !== 'function') return '';
      var value = String(NATIVE.getTransportChoice() || '');
      return /^[A-Za-z0-9@._:|+\-]{1,160}$/.test(value) ? value : '';
    } catch (e) { return ''; }
  }
  function localChoice() {
    var saved = localChoiceRecord();
    return saved ? saved.choice : nativeLocalChoice();
  }
  function saveLocalChoice(id, confirmed) {
    id = String(id || '');
    if (!id) return;
    try {
      var old = localChoiceRecord();
      var previous = old && old.choice && old.choice !== id ? (old.synced === false ? old.previous : old.choice) : old && old.previous;
      var record = { device: transportDevice(), revision: Number(state && state.device_change) || 0, choice: id, ts: Date.now(), synced: confirmed !== false };
      if (record.synced === false && previous) record.previous = previous;
      localStorage.setItem(LOCAL_CHOICE_KEY, JSON.stringify(record));
    } catch (e) {}
    try {
      if (confirmed !== false && NATIVE && typeof NATIVE.setTransportChoice === 'function') NATIVE.setTransportChoice(id);
    } catch (e) {}
  }
  function clearLocalChoice() {
    try { localStorage.removeItem(LOCAL_CHOICE_KEY); } catch (e) {}
    try { if (NATIVE && typeof NATIVE.setTransportChoice === 'function') NATIVE.setTransportChoice(''); } catch (e) {}
  }
  pendingChoice = (function () {
    var saved = localChoiceRecord();
    return saved && saved.synced === false && typeof saved.choice === 'string' ? saved.choice : '';
  })();
  function serverChoiceNewer(saved) {
    if (!state || !state.choice) return false;
    // Device revisions are monotonic even when the phone clock is wrong.
    if (state.device_change > 0) return !saved || state.device_change > (Number(saved.revision) || 0);
    if (!saved) return false;
    var serverAt = Number(state.changed_at) || 0;
    if (serverAt > 0 && serverAt < 100000000000) serverAt *= 1000;
    return !!(saved.ts && serverAt > Number(saved.ts) + 5000);
  }
  function confirmedChoice() {
    var saved = localChoiceRecord(), local = localChoice();
    if (!local) return state && state.choice ? state.choice : '';
    return serverChoiceNewer(saved) ? state.choice : local;
  }
  function reconcileSavedChoice() {
    if (!state || pendingChoice) return;
    var saved = localChoiceRecord(), local = localChoice();
    if (local && !serverChoiceNewer(saved)) {
      state.choice = local;
    } else if (state.choice) {
      saveLocalChoice(state.choice, true);
    }
  }
  function transportRequest(url, options, chain) {
    options = options || {};
    var headers = Object.assign({}, options.headers);
    try { headers['X-Hwid'] = transportDevice(); } catch (e) { return Promise.reject('DEVICE_NOT_READY'); }
    try { if (nativeVpn() && NATIVE.hasTrustTunnel && NATIVE.hasTrustTunnel()) headers['X-Ins-TrustTunnel'] = '1'; } catch (e) {}
    try { if (nativeVpn() && NATIVE.hasWebSocket && NATIVE.hasWebSocket()) headers['X-Ins-WebSocket'] = '1'; } catch (e) {}
    // Login can finish or change after the page has loaded. Read it per request.
    if (tg && tg.initData) headers['X-Telegram-Init-Data'] = tg.initData;
    else if (NATIVE && NATIVE.getToken) { try { var token = NATIVE.getToken(); if (token) headers['X-App-Token'] = token; } catch (e) {} }
    return new Promise(function (resolve, reject) {
      var ctl = new AbortController(), settled = false, timeout;
      function finish(error, value) {
        if (settled) return;
        settled = true; clearTimeout(timeout); ctl.signal.removeEventListener('abort', aborted);
        if (chain) chain.controllers = chain.controllers.filter(function (c) { return c !== ctl; });
        if (error) reject(error); else resolve(value);
      }
      function aborted() { finish(new Error('REQUEST_CANCELLED')); }
      ctl.signal.addEventListener('abort', aborted);
      if (chain) { if (chain.cancelled) { aborted(); return; } chain.controllers.push(ctl); }
      // Abort alone does not settle a stalled fetch/body in every web view.
      timeout = setTimeout(function () { finish(new Error('REQUEST_TIMEOUT')); ctl.abort(); }, 10000);
      Promise.resolve().then(function () {
        if (ctl.signal.aborted) throw new Error('REQUEST_CANCELLED');
        return fetch(url, Object.assign({}, options, { headers: headers, signal: ctl.signal }));
      }).then(function (r) { if (!r.ok) throw r.status; return r.json(); })
        .then(function (value) { finish(null, value); }, function (error) { finish(error || new Error('REQUEST_FAILED')); });
    });
  }
  function pick(id, retry, chain) {
    if (chain && (chain !== recovery || chain.cancelled)) return;
    if (!state) return;
    // A new native selection supersedes the old attempt, even during save/stop.
    if (busy && !retry && !chain) {
      if (!nativeVpn() || (recovery && recovery.current === id)) return;
    }
    if (id === state.choice && !retry && !nativeVpn()) return;
    if (!retry && !chain && nativeVpn()) {
      chain = beginRecovery(id);
      try { sessionStorage.removeItem('ins_user_off'); } catch (e) {}
      // Cancel an unfinished attempt now; keep a stable tunnel until the new config is ready.
      try {
        if (/^(connecting|reconnecting|disconnecting)$/.test(NATIVE.getVpnState())) NATIVE.disconnect();
      } catch (e) {
        cancelRecovery(); homeProgress('Не удалось остановить предыдущее подключение. Повторите попытку.', 'is-err'); return;
      }
    }
    if (retry && retry.chain) chain = retry.chain;
    busy = true; if (!retry) haptic('medium');
    returnHome();
    var prev = retry ? retry.prev : state.choice;
    var previousRecord = localChoiceRecord();
    var previousConfirmed = previousRecord ? (previousRecord.synced === false ? previousRecord.previous : previousRecord.choice) : prev;
    var box = retry ? retry.box : stepsBox(id);
    choiceNotice = '';
    if (!retry) step(box, nativeVpn() ? 'Выбрано: ' + protocolName(id) + '. Сохраняем…' : 'Сохраняем');
    saveLocalChoice(id, false);
    if (nativeVpn()) pendingChoice = id;
    state.choice = id; if (state.mozg) state.mozg.selected = id; label();
    var hw = ''; try { if (NATIVE && NATIVE.getHwid) hw = NATIVE.getHwid() || ''; } catch (e) {}
    if (window.INS_LOG) window.INS_LOG('proto.pick', { choice: id, native: nativeVpn() ? 1 : 0 });
    transportRequest('/api/transport', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ choice: id, hwid: hw }, chain && chain.tried.length > 1 ? { fallback_from: chain.from } : {})) }, chain)
      .then(function (d) {
        if (chain && (chain !== recovery || chain.cancelled)) return;
        if (!d || typeof d !== 'object' || !Number.isFinite(d.change) || d.change <= 0) throw new Error('INVALID_CHOICE_RESPONSE');
        pendingChoice = ''; state.choice = id; state.device_change = Number(d.change) || 0; saveLocalChoice(id, true); label();
        try { var recent = JSON.parse(localStorage.getItem('ins_recent_protocols') || '[]'); if (!Array.isArray(recent)) recent = []; localStorage.setItem('ins_recent_protocols', JSON.stringify([id].concat(recent.filter(function (x) { return typeof x === 'string' && x !== id; })).slice(0, 3))); } catch (e) {}
        if (!nativeVpn()) haptic('ok');
        if (d.unchanged && !nativeVpn()) { busy = false; step(box, 'Готово ✓ Уже выбрано', 'is-ok'); unlock(box); return; }
        follow(d, id, box, chain);
      })
      .catch(function (code) {
        if (chain && (chain !== recovery || chain.cancelled)) return;
        // 429 — предыдущая смена была меньше 1 с назад: сами повторяем
        if (code === 429 && !(retry && retry.n >= 3)) {
          setTimeout(function () { pick(id, { prev: prev, n: ((retry && retry.n) || 0) + 1, box: box, chain: chain }, chain); }, 1100);
          return;
        }
        var status = Number.isInteger(code) && code >= 400 && code <= 599 ? code : 0;
        var reason = code === 'DEVICE_NOT_READY' ? 'device' : code && code.message === 'REQUEST_TIMEOUT' ? 'timeout' :
          code && code.message === 'INVALID_CHOICE_RESPONSE' ? 'response' : status ? 'http' : 'network';
        if (window.INS_LOG) window.INS_LOG('proto.save_failed', { choice: id, status: status, reason: reason, native: nativeVpn() ? 1 : 0 });
        if (chain) recoveryLog(chain, 'stopped', code === 409 ? 'choice_changed' : 'control_unavailable');
        recovery = null; recoveryDisabled = true; busy = false;
        // A timeout or server outage is not a rejection of the user's choice.
        // Keep that intent pending and never let the main button start the old profile.
        var definite = status === 400 || status === 401 || status === 403 || status === 404 || status === 409 || status === 422;
        if (definite) {
          pendingChoice = ''; state.choice = previousConfirmed || prev;
          if (state.choice) saveLocalChoice(state.choice, true); else clearLocalChoice();
          if (state.mozg) state.mozg.selected = null;
        } else {
          pendingChoice = id; state.choice = id;
          if (state.mozg) state.mozg.selected = id;
          saveLocalChoice(id, false);
        }
        label();
        var message = 'Не удалось подтвердить выбор. Проверьте связь и нажмите «Повторить».';
        if (status === 401) message = 'Не удалось подтвердить вход. Войдите через Telegram в настройках приложения.';
        else if (status === 403) message = 'Этот протокол сейчас недоступен для Вашего аккаунта.';
        else if (status) message = 'Сервер не подтвердил выбор (HTTP ' + status + '). Нажмите «Повторить».';
        else if (reason === 'response') message = 'Не удалось сохранить выбор: ответ сервера неполный. Нажмите «Повторить».';
        else if (reason === 'timeout') message = 'Не удалось сохранить выбор: сервер не ответил вовремя. Нажмите «Повторить».';
        else if (reason === 'device') message = 'Не удалось определить устройство. Перезапустите приложение.';
        choiceNotice = protocolName(id) + ': ' + message;
        step(box, message, 'is-err'); unlock(box);
        if (definite && box && box.previousElementSibling) box.previousElementSibling.classList.remove('is-on', 'is-picking');
      });
  }
  function follow(d, id, box, chain, observeOnly) {
    var my = ++job, t0 = Date.now(), change = d.change || 0, devs = d.devices || 0;
    var native = nativeVpn(), ios = !native && (mobileExternal() || id === 'amneziawg');
    var client = native ? 'app-' + nativeKind() : ios ? 'karing' : 'tg-' + ((tg && tg.platform) || '');
    var directNative = !!(native && d.direct && !observeOnly);
    var phase = directNative ? 'stop' : d.direct ? 'switch' : 'apply', recAt = d.direct ? Date.now() : 0, info = d.direct ? d : null, done = false;
    step(box, observeOnly ? 'Подключаем…' : 'Переключаем протокол…');
    function log(ok, extra) { if (window.INS_LOG) window.INS_LOG('proto.result', Object.assign({ ok: ok ? 1 : 0, choice: id, client: client, ms: Date.now() - t0 }, extra || {})); }
    function closeFollow() { done = true; window.removeEventListener('ins:vpn', nativeResult); }
    stopFollow = closeFollow;
    function finish(html, kind, extra) {
      if (my !== job || done) return;
      if (native && nativeKind() !== 'android' && !observeOnly && kind === 'is-ok' && extra && extra.path) haptic('ok');
      closeFollow(); stopFollow = null; busy = false; step(box, html, kind || 'is-ok'); unlock(box); label(); log(kind !== 'is-err', extra);
      if (chain && chain === recovery) {
        if (native && kind !== 'is-err') verifiedRecovery = { requested: chain.requested, current: id };
        recoveryLog(chain, kind === 'is-err' ? 'failed' : 'connected', kind === 'is-err' ? 'path_unavailable' : ''); recovery = null;
      }
    }
    function failed(detail) {
      if (my !== job || done) return;
      recoveryDisabled = true;
      if (native && detail.code === 'timeout' && vpnOn()) {
        return finish('VPN подключён. Смена протокола не подтверждена.', 'is-err');
      }
      finish(detail.code === 'other_vpn' ? 'Сейчас работает другой VPN. Для подключения используйте только одно VPN-приложение.' : 'Не удалось подключиться', 'is-err');
      if (!native || !recoverable(detail) || vpnOn()) return;
      var messages = {
        server_unavailable: 'Сервер не отвечает по этому протоколу. Выберите другой протокол.',
        ingress_unavailable: 'Вход на сервер по этому протоколу сейчас недоступен. Выберите другой протокол.',
        provider_path_degraded: 'У пользователей Вашего провайдера наблюдаются сбои этого протокола. Выберите другой протокол.'
      };
      transportRequest('/api/transport/availability?choice=' + encodeURIComponent(id), { cache: 'no-store' })
        .then(function (result) {
          var message = result && messages[result.state];
          if (typeof message === 'string' && my === job && !busy && !vpnOn() && $('home-protocol-progress')) {
            homeProgress(message, 'is-err');
          }
        }).catch(function () {});
    }
    function later(wait) { setTimeout(poll, typeof wait === 'number' ? wait : 250); }
    function nativeResult(e) {
      if (!native || !e.detail) return;
      if (phase === 'switch' && e.detail.code === 'permission_pending') return step(box, 'Подтвердите смену VPN в Android');
      if (phase === 'switch' && e.detail.code === 'permission_denied') return finish('Разрешите смену VPN в Android. Проверьте настройку «Постоянная VPN».', 'is-err');
      if (phase === 'switch' && e.detail.state === 'connected') { setTimeout(poll, 0); return; }
      if (phase === 'switch' && (e.detail.state === 'error' || e.detail.state === 'degraded') && currentFailure(e.detail)) failed(e.detail);
    }
    if (native) window.addEventListener('ins:vpn', nativeResult);
    function startNative() {
      var started = Date.now(), previous;
      try { previous = NATIVE.getVpnState(); } catch (e) { return finish('Не удалось обратиться к VPN-приложению. Повторите попытку.', 'is-err'); }
      if (previous === 'disconnected' || previous === 'error') return connect();
      step(box, 'Переподключаем');
      try { NATIVE.disconnect(); } catch (e) { return finish('Не удалось остановить предыдущее подключение.', 'is-err'); }
      function waitStopped() {
        if (my !== job || done) return;
        var current; try { current = NATIVE.getVpnState(); } catch (e) {}
        if (current === 'disconnected' || current === 'error') return connect();
        if (Date.now() - started >= 10000) return finish('Предыдущее подключение ещё останавливается. Повторите попытку.', 'is-err');
        setTimeout(waitStopped, 80);
      }
      setTimeout(waitStopped, 30);
      function connect() {
        if (my !== job || done) return;
        phase = 'switch'; recAt = Date.now(); step(box, 'Подключаем: ' + protocolName(id));
        try { NATIVE.connect(); } catch (e) { return finish('Не удалось запустить VPN-приложение. Повторите попытку.', 'is-err'); }
        later(80);
      }
    }

    function seen(apps, since, kindRe) {   // пути наших приложений после переподключения
      return (apps || []).filter(function (a) { return a.ts * 1000 >= since - 1500 && kindRe.test(a.plat || ''); });
    }
    function poll() {
      if (my !== job || done) return;
      (d.direct || (native && phase !== 'apply') ? Promise.resolve(info) : transportRequest('/api/transport/applied?change=' + change, { cache: 'no-store' }, chain))
        .catch(function (code) {
          if (code === 401 || code === 403) finish('Не удалось подтвердить вход. Войдите через Telegram в настройках приложения.', 'is-err');
          return {};
        })
        .then(function (a) {
          if (my !== job || done) return;
          if (a && a.target !== undefined) info = a;
          var target = (info && info.target) || family(id);
          if (phase === 'apply') {
            if (!a.applied) { if (Date.now() - t0 > 60000) return finish('Не переключилось - сервер не принял выбор за минуту. Попробуйте ещё раз', 'is-err'); return later(); }
            phase = 'switch'; recAt = Date.now();
            if (native) {
              phase = 'stop';
              return startNative();
            }
            if (ios) {
              window.__insProtoSwitch = { ts: Date.now(), choice: id }; document.dispatchEvent(new CustomEvent('ins:proto-switched'));
              return finish('Выбор сохранён. Обновите подписку в Karing и переподключитесь.', 'is-ok', { applied: 1 });

            }
            if (!devs) return finish('Готово ✓ Приложение INSELLERS VPN перейдёт при следующем подключении', 'is-ok');
            step(box, 'Переподключаем приложение INSELLERS VPN');
            return later();
          }
          var over = Date.now() - recAt > 60000;
          if (native) {
            var ns = ''; try { ns = NATIVE.getVpnState(); } catch (e) {}
            if (phase === 'switch' && (ns === 'error' || ns === 'degraded') && Date.now() - recAt > 1000) return failed({ code: 'path_failed' });
            var ps = [];
            var pn = null; try { pn = NATIVE.getDiag ? JSON.parse(NATIVE.getDiag() || '{}').path_now : null; } catch (e) {}
            if (phase === 'switch' && pn && ns === 'connected' && vpnOn()) ps.push(normPath(pn));
            // A heartbeat from another device cannot confirm this device's tunnel.
            ps = ps.filter(Boolean);
            var hit = ps.filter(function (p) { return targetMatches(p, target); })[0];
            if (hit) return finish('Готово ✓ Сейчас: ' + armName(hit), 'is-ok', { path: hit });
            if (over) return failed({ code: 'timeout' });
            return later();
          }
          if (ios) return finish('Обновите подписку в Karing и переподключитесь.', 'is-ok', { applied: 1 });
          var apps = seen(a.apps, recAt, /native$/).filter(function (x) { return targetMatches(x.path, target); });
          if (apps.length) return finish('Готово ✓ Сейчас: ' + armName(apps[0].path), 'is-ok', { path: apps[0].path });
          if (over) return finish('Не переключилось - приложение INSELLERS VPN не ответило. Откройте его - оно переключится само', 'is-err');
          later();
        });
    }
    poll();
    if (directNative) startNative();
  }

  function load() {
    if (loading) return loading;
    var revision = job;
    loading = transportRequest('/api/transport', { cache: 'no-store' })
      .then(function (d) {
        if (!d || !Array.isArray(d.options)) throw 0;
        if (revision !== job || busy) return;
        state = d; reconcileSavedChoice(); saveCatalogueSnapshot(d); render(); label(); observeConnection();
      })
      .finally(function () { loading = null; });
    return loading;   // 29.09: пустой/чужой ответ не ломает экран
  }
  window.__insRefreshCatalogue = function () {
    if (busy) return Promise.resolve(false);
    var revision = job;
    return load().then(function () { return !!state && revision === job && !busy; });
  };
  function reload() {
    var request = load(); render();
    request.then(function () { render(); loadStatuses(); }).catch(function () { render(); });
  }
  // из «Отчёта о связи»: переключить протокол по совету (с тем же переподключением)
  // Help may only reuse a supported catalogue entry. Run the normal manual switch,
  // including the device-scoped save, stop barrier and native path confirmation.
  window.__insHelpProfile = function (id, apply) {
    if (!nativeVpn() || !state || busy || probeTimer || pendingChoice) return null;
    var o = protocolById(id);
    if (!protocolSupported(o)) return null;
    var name = protocolName(id);
    if (apply === true) pick(id);
    return name;
  };
  window.__insSetTransport = function (id) {
    if (externalKaring()) { openKaringPicker(); return; }
    (state ? Promise.resolve() : load()).then(function () { render(); loadStatuses(); sh.classList.add('is-open'); pick(id); }).catch(function () {});
  };
  // Show the requested protocol without treating an unconfirmed save as applied.
  function shownChoice() {
    return pendingChoice || confirmedChoice();
  }
  // AWG selection requires the native engine.
  function inTelegramNoEngine() { return !NATIVE && !!(tg && tg.initData); }
  function mobileExternal() { return !!(tg && /^(ios|android)$/.test(tg.platform || '')) || /iPhone|iPad|Android/i.test(navigator.userAgent); }
  function visible(o) {
    if (o.id === 'auto') return false;
    // Keep older Android builds excluded until they can acknowledge the real WS path.
    if (o.desktop_only) {
      if (!nativeVpn()) return false;
      if (/^(macos|mac|windows|linux|desktop)$/.test(nativeKind())) return true;
      try { return nativeKind() === 'android' && !!(NATIVE.hasWebSocket && NATIVE.hasWebSocket()); } catch (e) { return false; }
    }
    if (/^(naive|tuic|mieru|anytls|trusttunnel)$/.test(o.engine || '')) {
      var capability = { naive: 'hasNaive', tuic: 'hasTuic', mieru: 'hasMieru', anytls: 'hasAnyTls', trusttunnel: 'hasTrustTunnel' }[o.engine];
      try { return !!(nativeVpn() && NATIVE[capability] && NATIVE[capability]()); } catch (e) { return false; }
    }
    if (!o.apps_only) return true;
    if (state && state.awg === false) return false;   // Млечный Путь этому человеку на сервере ещё не включён
    if (!NATIVE) return o.id !== 'amneziawg';
    try { return !!(NATIVE && NATIVE.hasAwg && NATIVE.hasAwg()); } catch (e) { return false; }
  }
  function probeErrorText(reason) {
    reason = String(reason || '');
    if (/^cancel(l)?ed$/.test(reason)) return 'Замер отменён. Можно повторить.';
    if (reason === 'route_timeout') return 'Истекло время ожидания списка маршрутов. Повторите замер.';
    if (reason === 'plan_timeout') return 'Истекло время загрузки плана замера.';
    if (reason === 'plan_payload') return 'Сервер вернул нечитаемый план замера.';
    if (reason === 'incomplete') return 'Получена часть результатов. Замеры доступны на устройстве.';
    if (/^post_\d{1,3}$/.test(reason)) {
      var code = Number(reason.slice(5));
      var why = !code ? 'нет связи с сервером' : code === 408 ? 'истекло время ожидания' :
        code === 429 ? 'слишком много запросов' : code === 401 || code === 403 ? 'доступ отклонён' :
        code >= 500 ? 'ошибка сервера' : 'ответ не подтверждён';
      return 'Отчёт не отправлен — ' + why + (code ? ' (' + code + ')' : '') + '. Замеры на устройстве.';
    }
    if (reason === 'post') return 'Не удалось отправить отчёт. Замеры доступны на устройстве.';
    if (reason === 'power_save' || reason === 'power') return 'Проверка отложена из-за режима энергосбережения.';
    if (reason === 'network_changed') return 'Сеть сменилась. Повторите замер.';
    if (reason === 'netcheck_off') return 'Включите «Отчёт о связи» в настройках для замеров.';
    if (/timeout/.test(reason)) return 'Проверка с устройства не завершилась.';
    if (reason === 'interrupted') return 'Проверка прервалась. Можно повторить.';
    if (reason === 'no_token') return 'Для проверки войдите в приложение.';
    if (reason === 'no_sub') return 'Не удалось получить маршруты. Проверьте вход в приложение и повторите замер.';
    if (reason === 'route_network') return 'Не удалось получить маршруты. Проверьте связь с сервером и повторите замер.';
    if (reason === 'routes_pending') return 'Маршруты готовятся. Повторите через минуту.';
    if (reason === 'route_payload') return 'Сервер вернул нечитаемый ответ с маршрутами. Повторите замер.';
    if (reason === 'route_format') return 'Сервер вернул неверный адрес маршрутов.';
    if (reason === 'session_expired') return 'Сеанс истёк. Войдите снова.';
    if (reason === 'device_denied') return 'Сервер отклонил запрос устройства.';
    if (reason === 'rate_limited') return 'Слишком много запросов. Повторите через минуту.';
    if (reason === 'no_plan') return 'Не удалось загрузить список маршрутов для проверки.';
    if (reason === 'empty_plan') return 'Сервер не выдал маршруты для проверки.';
    if (reason === 'partial_core') return 'Часть протоколов не запустилась. Остальные проверены отдельно.';
    if (/no_core|core/.test(reason)) return 'Не запустилось ядро проверки.';
    return 'Проверка с устройства не удалась.';
  }
  // Older desktop builds report only to the API. Read device-scoped results
  // after completion, accepting only exact matches from this manual round.
  window.__insDesktopMeasurements = async function (since) {
    if (!state) await load();
    await loadStatuses(true);
    var rows = protocolOptions().map(function (o) { return routeStatus.routes[o.id]; })
      .filter(function (r) { return r && r.measured !== false && r.variant_match !== 'family' &&
        r.measured_at >= Math.floor(since/1000); });
    return {measured:rows.length, passed:rows.filter(function (r) {
      return routePassed(r) && r.want_bytes > 0 && r.bytes >= r.want_bytes;
    }).length};
  };
  function finishProbe(detail) {
    readLocalRound();
    clearTimeout(probeTimer); probeTimer = null; probeDelayed = false;
    var reason = String(detail && detail.reason || '');
    if (reason === 'upload' && localStart && Object.keys(localRows).length) reason = 'post';
    roundFinished = !!(detail && detail.ok) || /^post(?:_\d{1,3})?$/.test(reason) || reason === 'incomplete';
    if (reason === 'network_changed') probeStage = '';
    var quiet = /^(busy|cached|cooldown|user_busy)$/.test(reason);
    if (reason === 'busy') probeError = 'Другая проверка уже идёт. Повторите замер после её завершения.';
    if (reason === 'user_busy') probeError = 'Фоновая проверка отложена. Нажмите «Сделать замеры».';
    if (!quiet) probeError = reason === 'incomplete' || (detail && detail.ok === false) ? probeErrorText(reason) : '';
    if (localStart && !probeError && !Object.values(localRows).some(function (r) { return !r.previous; })) {
      probeError = 'Устройство не вернуло новые результаты. Повторите замер.';
    }
    paintStatuses();
    if (quiet) {
      // busy/cooldown still means the device already has a probe result or is
      // joining one. Reload every visible row instead of leaving stale labels.
      if (state) loadStatuses(false);
      else load().then(function () { render(); loadStatuses(false); }).catch(function () { render(); });
      return;
    }
    // A completed native round has written new device evidence. Force one
    // status read even if the fast server-status cache is still warm.
    if (state) loadStatuses(true);
    else load().then(function () { render(); loadStatuses(true); }).catch(function () { render(); });
  }
  function hasFreshProbe() {
    var now = Date.now() / 1000, maxAge = STATUS_REFRESH_MS / 1000;
    var ids = statusChoices();
    if (!ids.length) return false;
    return ids.every(function (id) {
      var r = routeStatus.routes[id], at = Number(r && r.measured_at), age = now - at;
      return Number.isFinite(at) && at > 0 && age >= -60 && age < maxAge;
    });
  }
  // A request applies only to the consenting app session. Never interrupt a tunnel.
  var sitePrompt = false;
  async function checkSupportRequest() {
    if (sitePrompt || document.hidden || !nativeVpn() || !window.insConfirm || busy || probeTimer) return;
    sitePrompt = true;
    try {
      if (!NATIVE.hasSiteChecks || !NATIVE.hasSiteChecks() || !NATIVE.getToken() || typeof NATIVE.probeVariants !== 'function') return;
      var d = await transportRequest('/api/app/site-check', {cache:'no-store'});
      if (!d.job || document.hidden) return;
      var ok = await window.insConfirm('Поддержка просит проверить протоколы VPN и сайты на этом устройстве: ' + Object.values(serviceNames).join(', ') + '. Будет использован интернет-трафик. В поддержку уйдут доступные протоколы, результаты, тип сети и задержки. Переписка не передаётся.', 'Разрешить один раз', 'Отказать');
      var headers = {};
      if (ok) headers['X-Probe-Support'] = protocolRawOptions().map(function (o) {
        return (o.disabled || (o.id === 'amneziawg' && state.awg === false) ? '?' : protocolSupported(o) ? '+' : '-') + o.id;
      }).join(',');
      await transportRequest('/api/app/site-check/' + d.job + '/consent?allow=' + !!ok, {method:'POST', headers:headers});
      if (ok && !busy) startProbe();
    } catch (e) { /* Login or network unavailable. Retry while the app is visible. */ }
    finally { sitePrompt = false; }
  }
  if (NATIVE) {
    setTimeout(checkSupportRequest, 7000);
    setInterval(checkSupportRequest, 45000);
  }
  // The protocol picker and diagnostics share one native desktop worker.
  var desktopStart = 0;
  window.__insDesktopRound = function () {
    if (!probeTimer) startProbe();
    return desktopStart;
  };
  function startProbe() {
    if (probeTimer) return false;
    probeDelayed = false; probeError = '';
    if (!NATIVE || typeof NATIVE.probeVariants !== 'function') {
      probeError = 'Для замера обновите приложение.';
      paintStatuses(); return false;
    }
    probeStage = '';
    roundFinished = false;
    desktopStart = Date.now();
    probeStartedAt = Math.floor(desktopStart/1000);
    localRows = Object.create(null);
    localStart = typeof NATIVE.getProbeResults === 'function' ? Date.now() : 0;
    if (localStart) readLocalRound();
    probeTimer = setTimeout(function () {
      probeTimer = null;
      probeDelayed = true; paintStatuses();
      if (state) loadStatuses(false);
    }, 180000);
    paintStatuses();
    // The primary batch is posted before slower optional engines. Read it
    // without starting another probe, and stop on completion or sheet close.
    {
      var round = probeTimer, reads = 0, idleReads = 0;
      setTimeout(function progress() {
        if (probeTimer !== round) return;
        if (localStart) {
          if (!document.hidden && sh.classList.contains('is-open')) {
            if (readLocalRound()) paintStatuses();
            // The WebView can miss the completion event while paused. A running
            // Android request always publishes a nonempty stage synchronously.
            if (typeof NATIVE.getProbeStage === 'function' && localStart && probeStage === '') {
              if (++idleReads >= 8) {
                var ready = Object.values(localRows).some(function (r) { return !r.previous && r.complete; });
                finishProbe({ok:ready, reason:ready ? '' : 'interrupted'});
                return;
              }
            } else idleReads = 0;
          }
          setTimeout(progress, ++reads < 16 ? 250 : 700);
          return;
        }
        if (!document.hidden && sh.classList.contains('is-open') && state && !routeStatus.loading) loadStatuses(true);
        if (++reads < 32) setTimeout(progress, reads < 8 ? 2500 : 6500);
      }, localStart ? 150 : 2000);
    }
    try { NATIVE.probeVariants(); }
    catch (e) {
      clearTimeout(probeTimer); probeTimer = null;
      probeError = probeErrorText(e && e.message); paintStatuses();
    }
    paintStatuses();
    return true;
  }
  function scheduleRefresh() {
    if (localStart && !document.hidden) readLocalRound();
    if (document.hidden || externalKaring() || probeTimer) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () {
      if (document.hidden || probeTimer) return;
      if (state) {
        // Opening the app or the 15-minute tick refreshes the public catalogue
        // in the background; the cached list stays visible while it waits.
        var force = false;
        load().then(function () { loadStatuses(force); }).catch(function () {});
        render();
        loadStatuses(force);
      } else load().then(function () {
        var force = false;
        render();
        loadStatuses(force);
      }).catch(function () { render(); });
    }, 100);
  }
  window.addEventListener('ins:protocol-probe', function (event) {
    // Android also emits app_open on resume and page load, even for cooldown.
    var detail = event.detail || {};
    if (!probeTimer) return;
    // A duplicate invocation returns busy, then the original worker sends
    // its actual completion to this same window. Keep the bounded listener.
    if (detail.reason === 'busy' && /^(desktop|macos|mac|windows|linux)$/.test(nativeKind())) {
      probeError = '';
      paintStatuses();
      return;
    }
    if (detail.source && nativeKind() === 'android' &&
        detail.source !== 'picker') return;
    finishProbe(detail);
  });
  document.addEventListener('visibilitychange', scheduleRefresh);
  window.addEventListener('online', scheduleRefresh);
  // Even when the interface stays open, refresh status and measurements every 15 minutes.
  setInterval(function () { if (!document.hidden) scheduleRefresh(); }, STATUS_REFRESH_MS);
  var network = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (network && network.addEventListener) network.addEventListener('change', scheduleRefresh);
  var lastVpnState = '';
  window.addEventListener('ins:vpn', function (event) {
    var status = (event.detail || {}).state;
    if (status !== lastVpnState && (status === 'connected' || status === 'disconnected')) scheduleRefresh();
    lastVpnState = status;
  });
  document.addEventListener('ins:ourapp', function () { label(); scheduleRefresh(); });
  function externalKaring() {
    return !nativeVpn() && ((tg && tg.platform === 'ios') || /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  }
  function openKaringPicker() {
    $('pr-body').innerHTML = '<div class="sheet-title">Протокол</div><p class="sheet-text">Выберите протокол, который лучше подойдёт для Вашей сети, в Karing.</p><a class="gold-btn" href="https://vpn.insellers.su/open.html?act=status" target="_blank" rel="noopener">ОТКРЫТЬ KARING</a>';
    sh.classList.add('is-open');
  }
  function openPicker() {
    if (externalKaring()) { openKaringPicker(); return; }
    if (busy && !nativeVpn()) { sh.classList.add('is-open'); return; }
    readLocalRound(true);
    haptic('light'); render(); sh.classList.add('is-open');
    clearTimeout(refreshTimer);
    load().then(function () { loadStatuses(false); }).catch(function () {});
    if (state) loadStatuses(false);
  }
  // Only restore the device snapshot. Opening the sheet rechecks network/session.
  setTimeout(function () {
    if (!document.hidden && !busy && !probeTimer && !localStart && !sh.classList.contains('is-open')) readLocalRound(true);
  }, 1600);
  window.__insOpenTransport = openPicker;
  window.__insProtocolBusy = function () { return busy; };
  window.__insProtocolChoice = function () { return shownChoice(); };
  window.__insBasicAvailable = function () { return !!(state && Array.isArray(state.basic_protocols) && state.basic_protocols.length && state.basic_valid_until_ms > Date.now()); };
  window.__insEnsureBaseAccess = function () { return load().then(function () { return window.__insBasicAvailable(); }).catch(function () { return false; }); };
  window.__insEnsureManualChoice = function () {
    if (externalKaring()) return Promise.resolve(true);
    // Guest setup has no authenticated transport preferences yet; retain its access flow.
    try { if (NATIVE && NATIVE.getToken && !NATIVE.getToken()) return Promise.resolve(true); } catch (e) {}
    // A support assignment can arrive while the screen is already open.
    // Preserve the saved choice if the control plane is slow or offline.
    var refresh = state ? Promise.race([load().catch(function () {}), new Promise(function (resolve) {
      setTimeout(resolve, 1200);
    })]) : load();
    return refresh.then(function () {
      if (busy) { openPicker(); return false; }
      // Never let the main button start the old server profile after a save failure.
      if (pendingChoice) { pick(pendingChoice); return false; }
      var cur = shownChoice() || '';
      if (cur.indexOf('cfg:') === 0) return true;
      if (/^(amneziawg|reality|xhttp|hysteria2|naive|tuic|mieru|anytls|trusttunnel)$/.test(cur)) return true;
      openPicker(); return false;
    }).catch(function () { openPicker(); return false; });
  };
  var rowEl = $('st-proto');
  if (rowEl) rowEl.addEventListener('click', openPicker);
  if ($('home-protocol')) $('home-protocol').addEventListener('click', openPicker);
  label();
  // Clear a saved opt-in on older native builds, including when settings is lazy-loaded.
  try {
    if (NATIVE && !NATIVE.supportsAutoOpen && NATIVE.getPref && NATIVE.setPref && NATIVE.getPref('autoconnect')) {
      NATIVE.setPref('autoconnect', false);
    }
  } catch (e) {}
  var desktopGuest = false;
  try { desktopGuest = nativeKind() === 'desktop' && !NATIVE.getToken(); } catch (e) {}
  if (!externalKaring() && !desktopGuest) load().catch(function () {});
})();
