(function () {
  'use strict';
  // One disposable browsing context per SDK: removing it stops late JS callbacks.
  window.INS_AD_CONTEXT = function (p, started) {
    var frame = document.createElement('iframe'), settled = false, shown = false, resolve, reject;
    var nonce = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)),function(b){return b.toString(16).padStart(2,'0');}).join(''), launch = false;
    frame.src = '/ad-network-frame.html#' + nonce;
    frame.allow = 'autoplay; fullscreen';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
    // Keep SDK loading chrome beneath our waiting surface. Opacity preserves
    // layout/visibility for SDK measurements and autoplay while it initializes.
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147482500;background:transparent;opacity:0;pointer-events:none';
    frame.title = 'Рекламный ролик'; frame.setAttribute('aria-hidden', 'true');
    function finish(err, how) {
      if (settled) return; settled = true;
      window.removeEventListener('message', receive); frame.remove();
      if (err) reject(err); else resolve(how);
    }
    function receive(e) {
      if (settled || e.origin !== location.origin || e.source !== frame.contentWindow || !e.data || e.data.nonce !== nonce) return;
      if (e.data.kind === 'ready' && !launch) {
        launch = true; frame.contentWindow.postMessage({ kind:'run', nonce:nonce, provider:p }, location.origin);
      } else if (e.data.kind === 'started' && launch && !shown) {
        shown = true; frame.style.opacity = '1'; frame.style.pointerEvents = 'auto';
        frame.removeAttribute('aria-hidden'); started();
      }
      else if (e.data.kind === 'done') finish(null, e.data.how);
      else if (e.data.kind === 'error') finish(e.data.error || { nofill:true });
    }
    var promise = new Promise(function (res, rej) { resolve = res; reject = rej; });
    window.addEventListener('message', receive); document.body.appendChild(frame);
    return { promise:promise, stop:function (err) { finish(err || { cancelled:true, closed:true }); } };
  };
})();
