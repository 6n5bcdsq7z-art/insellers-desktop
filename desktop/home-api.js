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
