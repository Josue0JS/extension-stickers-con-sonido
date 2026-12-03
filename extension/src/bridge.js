// Puente aislado: el service worker centraliza las escrituras.
(() => {
  let queue = [], timer = null, writing = Promise.resolve();
  const send = (msg) => chrome.runtime.sendMessage(msg);
  function flush() {
    clearTimeout(timer); timer = null;
    const batch = queue; queue = [];
    if (batch.length) writing = writing.then(() => send({waas:'appendLog', batch})).catch(() => {});
    return writing;
  }
  window.addEventListener('message', ev => {
    if (ev.source !== window || ev.origin !== location.origin) return;
    const d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.__waas === 'log' && d.entry && typeof d.entry === 'object') {
      if (queue.length >= 200) return;
      try { if (JSON.stringify(d.entry).length > 12000) return; } catch (_) { return; }
      queue.push(d.entry);
      if (!timer) timer = setTimeout(flush, 400);
    } else if (d.__waas === 'getLog' && typeof d.reqId === 'string' && d.reqId.length <= 80) {
      // No devolver el historial persistido al mundo MAIN: cualquier script de la página podría leerlo.
      window.postMessage({__waas:'logResponse', reqId:d.reqId, log:[]}, location.origin);
    } else if (d.__waas === 'openLog') {
      send({waas:'openLog'}).catch(() => {});
    } else if (d.__waas === 'uiReady') {
      send({waas:'pageReady'}).catch(() => {});
    }
  });
  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (sender.id === chrome.runtime.id && msg?.waas === 'togglePanel') window.postMessage({__waas:'togglePanel'}, location.origin);
  });
  window.addEventListener('pagehide', flush);
})();
