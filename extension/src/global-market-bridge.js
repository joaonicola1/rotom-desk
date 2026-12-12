(() => {
  'use strict';
  if (window.__feiraLabMarketBridge) return;
  window.__feiraLabMarketBridge = true;

  const C = globalThis.__FeiraLabMarketProtocol;
  if (!C) return;
  let socket = null;
  let outstanding = null;
  let lastSentAt = 0;
  const MIN_INTERVAL = 7000;
  const emit = (name, value = {}) => window.dispatchEvent(new CustomEvent(`feira-lab:${name}`, { detail: JSON.stringify(value) }));

  function track(ws) {
    let socketUrl;
    try { socketUrl = new URL(ws.url); } catch { return; }
    const expectedProtocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (!(ws instanceof WebSocket) || socketUrl.host !== location.host || socketUrl.protocol !== expectedProtocol) return;
    socket = ws;
    emit('bridge-status', { state: ws.readyState === WebSocket.OPEN ? 'ready' : 'connecting' });
    ws.addEventListener('open', () => { if (socket === ws) emit('bridge-status', { state: 'ready' }); });
    ws.addEventListener('close', () => { if (socket === ws) { socket = null; outstanding = null; emit('bridge-status', { state: 'disconnected' }); } });
    ws.addEventListener('error', () => { if (socket === ws) emit('bridge-status', { state: 'error' }); });
    ws.addEventListener('message', event => {
      if (socket !== ws || !outstanding || typeof event.data !== 'string') return;
      // Gate before JSON parsing: ignore all non-market game traffic, including chat and account events.
      if (!/"t"\s*:\s*"market(?:\.historicoGlobal)?"/.test(event.data)) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.t !== 'market' && msg.t !== 'market.historicoGlobal') return;
      const safe = C.sanitizeResponse(outstanding.task, msg);
      if (!safe) return;
      const task = outstanding.task;
      outstanding = null;
      emit('market-result', { task, data: safe, receivedAt: Date.now() });
    });
  }

  const NativeWebSocket = window.WebSocket;
  function FeiraObservedWebSocket(url, protocols) {
    const ws = protocols === undefined ? new NativeWebSocket(url) : new NativeWebSocket(url, protocols);
    track(ws);
    return ws;
  }
  FeiraObservedWebSocket.prototype = NativeWebSocket.prototype;
  Object.setPrototypeOf(FeiraObservedWebSocket, NativeWebSocket);
  window.WebSocket = FeiraObservedWebSocket;

  window.addEventListener('feira-lab:global-task', event => {
    let task;
    try { task = JSON.parse(event.detail); } catch { return; }
    if (!C.validTask(task) || outstanding || !socket || socket.readyState !== WebSocket.OPEN) return;
    const wait = MIN_INTERVAL - (Date.now() - lastSentAt);
    if (wait > 0) { emit('bridge-status', { state: 'rate-limited', retryInMs: wait }); return; }
    const request = C.buildRequest(task);
    const allowed = task.kind === 'history-page'
      ? request?.t === 'market.historicoGlobal' && request.moeda === 'gold' && request.tipo === task.type
      : request?.t === 'market.atualizar' && Array.isArray(request.pedidos) && request.pedidos.length === 1;
    if (!allowed) return;
    // This bridge has no generic sender: only the fixed, public market read protocol above is reachable.
    outstanding = { task, since: Date.now() };
    lastSentAt = Date.now();
    try { socket.send(JSON.stringify(request)); emit('bridge-status', { state: 'waiting' }); }
    catch { outstanding = null; emit('bridge-status', { state: 'error' }); }
    setTimeout(() => {
      if (outstanding?.task === task) { outstanding = null; emit('market-timeout', { task }); }
    }, 25000);
  });
  emit('bridge-status', { state: 'installed' });
})();
