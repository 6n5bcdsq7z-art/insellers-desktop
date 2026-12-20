// Expose only the account read. Never forward arbitrary URLs or web headers to native HTTP.
(() => {
  const original = window.fetch.bind(window);
  window.fetch = async (input, options = {}) => {
    if (input !== '/api/me' || (options.method || 'GET') !== 'GET') return original(input, options);
    const [status, body] = await window.__TAURI_INTERNALS__.invoke('home_account');
    if (options.signal?.aborted) throw new DOMException('Cancelled','AbortError');
    return new Response(body, {status, headers:{'Content-Type':'application/json'}});
  };
})();

// A manual tap may ask the native engine to restore its own validated profile.
// An explicit access refusal is final. No simulated subscription or automatic connect.
(() => {
  let unavailable = false;
  const fetchAccount = window.fetch;
  window.fetch = async (input, options) => {
    if (input !== '/api/me') return fetchAccount(input, options);
    try {
      const response = await fetchAccount(input, options);
      unavailable = response.status >= 500;
      return response;
    } catch (error) {
      if (error.name !== 'AbortError') unavailable = true;
      throw error;
    }
  };
  document.addEventListener('click', event => {
    const native = window.InsellersNative;
    if (!unavailable || !event.isTrusted || !event.target.closest('#btn-connect') ||
        !native?.getToken() || native.getVpnState() !== 'disconnected') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    native.connect();
  }, true);
  window.addEventListener('ins:vpn', event => {
    if (event.detail.state !== 'connected') return;
    window.__TAURI_INTERNALS__.invoke('home_account').then(([status]) => {
      if (status === 200 && window.InsellersNative.getVpnState() === 'connected')
        location.replace('https://vpn.insellers.su/?app=desktop');
    }).catch(()=>{});
  });
})();
