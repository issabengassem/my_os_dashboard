(() => {
  const identity = document.querySelector('meta[name="dashboard-preview"]')?.content;
  if (!identity || window.parent === window) return;
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== window.origin || event.data?.type !== 'CHECK_PREVIEW_REVISION') return;
    parent.postMessage({ type: 'PREVIEW_REVISION', nonce: event.data.nonce, identity }, window.origin);
  });
})();
