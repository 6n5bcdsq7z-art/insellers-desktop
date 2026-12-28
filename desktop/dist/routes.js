'use strict';
// This page runs only in the bundled local window, without the remote bridge,
// network requests, analytics, localStorage or an application session token.
(async function () {
  const $ = id => document.getElementById(id);
  const call = (action, data = null) => window.__TAURI_INTERNALS__.invoke('edit_routes', {action, data});
  let model;
  try { model = await call('load'); } catch (_) { $('status').textContent = '⚠ INSELLERS VPN'; return; }
  const t = model.text;
  document.documentElement.lang = model.lang;
  document.documentElement.dir = model.lang === 'fa' ? 'rtl' : 'ltr';
  document.documentElement.classList.toggle('light', model.light);
  for (const id of ['title','sites','apps','add','cancel','save']) $(id).textContent = t[id];
  $('host').setAttribute('aria-label', t.invalid);
  $('editor').hidden = $('actions').hidden = false;

  let tab = "sites", busy = false;
  const chosen = {sites:new Set(model.sites), apps:new Set(model.apps)};
  const options = {sites:new Set(model.sites), apps:new Set(model.apps)};
  function status(msg) { $('status').textContent = msg; if (msg) $('status').scrollIntoView({block:'nearest'}); }
  function render() {
    const sites = tab === 'sites';
    $('sites').setAttribute('aria-pressed', String(sites));
    $('apps').setAttribute('aria-pressed', String(!sites));
    $('entry').hidden = !sites;
    $('note').textContent = sites ? t.siteNote : t.appNote + (model.supported ? ' ' + t.choose : '');
    $('items').replaceChildren();
    for (const value of options[tab]) {
      const row = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = chosen[tab].has(value);
      box.onchange = () => {
        if (box.checked && chosen[tab].size >= (sites ? model.maxSites : model.maxApps)) {
          box.checked = false; status(t.limit); return;
        }
        if (box.checked) chosen[tab].add(value);
        else chosen[tab].delete(value);
        status('');
      };
      const label = document.createElement('bdi');
      label.dir = 'ltr'; label.textContent = value;
      row.append(box, label);
      $('items').append(row);
    }
    if (!sites && !options.apps.size) status(t.unavailable);
  }
  async function addSite() {
    const input = $('host').value.trim();
    const host = input && await call('domain', input);
    if (!host) { status(t.invalid); return false; }
    if (!chosen.sites.has(host) && chosen.sites.size >= model.maxSites) { status(t.limit); return false; }
    options.sites.add(host); chosen.sites.add(host);
    $('host').value = ''; render();
    return true;
  }
  function guarded(fn) {
    return async () => {
      if (busy) return;
      busy = true;
      document.querySelectorAll('input,button').forEach(el => { el.disabled = true; });
      try { status(''); await fn(); } catch (_) { status(t.failure); }
      finally {
        busy = false;
        document.querySelectorAll('input,button').forEach(el => { el.disabled = false; });
      }
    };
  }
  $('sites').onclick = guarded(() => { tab = 'sites'; render(); });
  $('apps').onclick = guarded(async () => {
    if ($('host').value.trim() && !await addSite()) return;
    if (model.supported) options.apps = new Set([...chosen.apps, ...await call('apps')]);
    tab = 'apps'; render();
  });
  $('add').onclick = guarded(addSite);
  $('host').onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); $('add').click(); }
  };
  $('cancel').onclick = () => { if (!busy) call('close'); };
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.repeat) return;
    if (event.key === 'Escape' || event.key === 'BrowserBack' ||
        (event.altKey && event.key === 'ArrowLeft') || (event.metaKey && event.key === '[')) {
      event.preventDefault(); $('cancel').click();
    }
  });
  $('save').onclick = guarded(async () => {
    // Show normalized domains (including IDN) before committing a pending input.
    const pending = $('host').value.trim();
    if (pending && (!await addSite() || !chosen.sites.has(pending.toLowerCase().replace(/\.$/, '')))) return;
    if (!await call('save', {sites:[...chosen.sites],apps:[...chosen.apps]})) { status(t.failure); return; }
    $('editor').hidden = $('save').hidden = true;
    $('cancel').textContent = t.close;
    $('status').className = 'done'; status(t.done);
  });
  render();
})();
