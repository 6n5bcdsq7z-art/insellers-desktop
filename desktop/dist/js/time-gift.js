(function () {
  'use strict';
  var sheet = document.createElement('div');
  sheet.className = 'sheet sheet-time-gift';
  sheet.innerHTML = '<div class="sheet-bg"></div><div class="sheet-card"><span class="sheet-grip"></span><div class="sheet-body">' +
    '<button class="gift-back" data-back type="button">‹ Назад</button>' +
    '<div class="sheet-title">ПОДАРИТЬ ВРЕМЯ ДРУГУ</div>' +
    '<p class="sheet-text">Время спишется с Вашего баланса и добавится другу. Получателю нужно сначала открыть VPN через бота.</p>' +
    '<div class="sheet-you is-good"><small>ДОСТУПНО ДЛЯ ПОДАРКА</small><b data-balance>Проверяем…</b><em>Только целые часы</em></div>' +
    '<form><label>Telegram ID получателя<input name="recipient" type="text" inputmode="numeric" pattern="[0-9]+" required autocomplete="off" aria-label="Telegram ID получателя"></label>' +
    '<label>Количество часов<input name="hours" type="number" inputmode="numeric" min="1" max="87840" step="1" value="1" required aria-label="Количество часов"></label>' +
    '<p class="sheet-text" data-message role="status" aria-live="polite"></p>' +
    '<button class="gold-btn" type="submit"><span>ПОДАРИТЬ</span></button></form>' +
    '<button class="ad-buy" data-close type="button">Закрыть</button></div></div>';
  document.body.appendChild(sheet);
  var form = sheet.querySelector('form'), button = form.querySelector('button'), msg = sheet.querySelector('[data-message]');
  var uid = 0, saved = null, timer, generation = 0, expires = 0;
  function available() { return Math.min(87840, Math.max(0, Math.floor((expires - Date.now() / 1000) / 3600))); }
  function balance() {
    var hours = available();
    sheet.querySelector('[data-balance]').textContent = hours + ' ч.';
    form.elements.hours.max = Math.max(1, hours);
    return hours;
  }
  function headers() {
    var h = { 'Content-Type': 'application/json' }, tg = window.Telegram && window.Telegram.WebApp;
    if (tg && tg.initData) h['X-Telegram-Init-Data'] = tg.initData;
    else if (window.InsellersNative && window.InsellersNative.getToken) {
      var token = window.InsellersNative.getToken(); if (token) h['X-App-Token'] = token;
    }
    return h;
  }
  function key() { return 'ins-time-gift-' + uid; }
  function persist(value) { saved = value; localStorage.setItem(key(), JSON.stringify(value)); }
  function clear() { localStorage.removeItem(key()); saved = null; }
  function busy(on) {
    button.disabled = on;
    form.elements.recipient.disabled = on; form.elements.hours.disabled = on;
    button.querySelector('span').textContent = on ? 'ПОДАРОК ОБРАБАТЫВАЕТСЯ…' : 'ПОДАРИТЬ';
  }
  function close() { generation++; clearTimeout(timer); sheet.classList.remove('is-open'); }
  sheet.querySelector('.sheet-bg').onclick = close; sheet.querySelector('[data-close]').onclick = close;
  sheet.querySelector('[data-back]').onclick = function () { close(); var ref = document.getElementById('gift-btn'); if (ref) ref.click(); };
  async function request(path, options) {
    var r = await fetch(path, Object.assign({ headers: headers(), cache: 'no-store' }, options));
    var data = await r.json();
    if (!r.ok) { var error = new Error(typeof data.detail === 'string' ? data.detail : 'Проверьте Telegram ID и количество часов'); error.status = r.status; throw error; }
    return data;
  }
  function outcome(data) {
    if (data.status === 'pending') return false;
    var success = data.status === 'done';
    msg.textContent = success ? 'Подарок отправлен: ' + data.hours + ' ч. пользователю ' + data.recipient_id + '.' : data.error || 'Не удалось подарить время';
    clear(); busy(false);
    if (success) { button.disabled = true; document.dispatchEvent(new CustomEvent('ins:me-reload')); }
    return true;
  }
  async function poll(g) {
    if (g !== generation || !saved) return;
    try {
      var data = await request('/api/time-gifts/' + saved.request_id);
      if (g !== generation) return;
      if (outcome(data)) return;
      msg.textContent = 'Подарок в обработке. Можно закрыть окно; повторно время не спишется.';
    } catch (error) {
      if (g !== generation) return;
      if (error.status === 404) { await send(g); return; }
      msg.textContent = 'Проверяем подарок. При восстановлении связи статус обновится.';
    }
    timer = setTimeout(function () { poll(g); }, 5000);
  }
  async function send(g) {
    if (!saved || g !== generation) return;
    try {
      var data = await request('/api/time-gifts', { method: 'POST', body: JSON.stringify(saved) });
      if (g !== generation) return;
      if (outcome(data)) return;
    } catch (error) {
      if (g !== generation) return;
      if (error.status >= 400 && error.status < 500) {
        clear(); busy(false); msg.textContent = error.message; return;
      }
      msg.textContent = 'Связь прервалась. Проверяем тот же подарок — повторного списания не будет.';
    }
    timer = setTimeout(function () { poll(g); }, 3000);
  }
  form.onsubmit = function (event) {
    event.preventDefault(); if (saved || !uid) return;
    var recipient = Number(form.elements.recipient.value), hours = Number(form.elements.hours.value);
    if (hours > balance()) { msg.textContent = 'Недостаточно времени для подарка. Доступно: ' + available() + ' ч.'; return; }
    if (!form.reportValidity()) return;
    if (!Number.isSafeInteger(recipient) || recipient <= 0 || recipient >= 9000000000 || recipient === uid || !Number.isInteger(hours) || hours < 1 || hours > 87840) {
      msg.textContent = 'Проверьте Telegram ID друга и целое количество часов. Себе дарить нельзя.'; return;
    }
    if (!window.confirm('Подарить ' + hours + ' ч. пользователю Telegram ' + recipient + '? Время спишется с Вашего баланса.')) return;
    try {
      persist({ recipient_id: recipient, hours: hours, request_id: crypto.randomUUID() });
    } catch (error) { msg.textContent = 'Не удалось сохранить подарок в браузере. Разрешите локальное хранилище и попробуйте ещё раз.'; saved = null; return; }
    busy(true); msg.textContent = 'Отправляем подарок…'; send(generation);
  };
  document.addEventListener('ins:time-gift', async function () {
    close(); sheet.classList.add('is-open'); var g = generation;
    busy(true); msg.textContent = 'Проверяем аккаунт…'; uid = 0; saved = null;
    try {
      var me = await request('/api/me'); if (g !== generation) return;
      uid = me.user.id;
      if (!uid || uid >= 9000000000) throw new Error('Войдите через Telegram, чтобы подарить время');
      expires = me.subscription && me.subscription.is_active ? Number(me.subscription.expires_ts) || 0 : 0;
      balance();
      saved = JSON.parse(localStorage.getItem(key()) || 'null');
      if (saved) {
        form.elements.recipient.value = saved.recipient_id; form.elements.hours.value = saved.hours;
        msg.textContent = 'Проверяем предыдущий подарок…'; poll(g);
      } else { busy(false); button.disabled = available() < 1; msg.textContent = available() < 1 ? 'Для подарка нужен хотя бы один полный час активного доступа.' : ''; }
    } catch (error) { if (g === generation) msg.textContent = error.message || 'Не удалось проверить аккаунт'; }
  });
}());
