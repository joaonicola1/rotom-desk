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

  // The only PvP request supported here is the game's own monthly leaderboard.
  let lastMonthly = -Infinity;
  window.addEventListener('feira-lab:monthly-read', event => {
    let page;
    try { page = JSON.parse(event.detail); } catch { return; }
    if (!Number.isInteger(page) || page < 0 || page > 500 || Date.now()-lastMonthly < MIN_INTERVAL
      || !socket || socket.readyState !== WebSocket.OPEN) return;
    lastMonthly = Date.now();
    try { socket.send(JSON.stringify({ t:'pvp.mensal', pagina:page })); }
    catch { emit('monthly-result', { failed:true }); }
  });

  function monthly(msg) {
    const tb = msg.tabela;
    if (msg.erro) return emit('monthly-result', { failed:true });
    if (!Array.isArray(tb?.linhas) || !Number.isInteger(tb.pagina) || tb.pagina < 0
      || !Number.isSafeInteger(tb.total) || tb.total < 0 || !/^\d{4}-\d\d$/.test(msg.mes)) return;
    let highest = 0, cutoff = null;
    for (const row of tb.linhas) {
      // Position and prize slot differ when some players are ineligible.
      const slot = Array.isArray(row) ? row[1] : row?.vaga;
      const points = Array.isArray(row) ? row[3] : row?.pontos;
      if (!Number.isInteger(slot) || slot < 1 || slot > 2000) continue;
      highest = Math.max(highest,slot);
      if (slot === 2000 && Number.isSafeInteger(points) && points > 0) cutoff = points;
    }
    const num = n => Number.isSafeInteger(n) ? n : null;
    emit('monthly-result', { month:msg.mes, page:tb.pagina, size:num(tb.porPagina) || 100,
      total:tb.total, highest, cutoff, player:num(msg.eu?.pontos), slot:num(msg.eu?.vaga),
      valid:num(msg.eu?.validas), minimum:num(msg.partidasMin),
      reason:['conta','equipe','partidas','pontos'].includes(msg.eu?.motivo) ? msg.eu.motivo : '' });
  }

  const weekly=globalThis.RotomCatchObserver?.((type,data)=>emit('weekly-result',{type,data}));
  const farm=globalThis.RotomFarmFeed?.(sample=>emit('farm',sample));
  let lastWeekly=-Infinity;
  window.addEventListener('feira-lab:weekly-read',event=>{
    if(!weekly)return;
    if(event.detail==='stop'){weekly.stop();return;}
    if(event.detail!=='refresh'||!socket||socket.readyState!==WebSocket.OPEN)return;
    weekly.enable();
    if(Date.now()-lastWeekly<60000)return;
    lastWeekly=Date.now();
    try{
      socket.send(JSON.stringify({t:'topcatch.pedir'}));
      socket.send(JSON.stringify({t:'ranking.pedir',aba:'capturas'}));
    }catch{emit('weekly-result',{type:'offline'});}
  });

  const book = globalThis.RotomBook?.listen?.(emit);
  function track(ws) {
    let socketUrl;
    try { socketUrl = new URL(ws.url); } catch { return; }
    const expectedProtocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (!(ws instanceof WebSocket) || socketUrl.host !== location.host || socketUrl.protocol !== expectedProtocol) return;
    weekly?.reset();
    farm?.reset();
    socket = ws;
    emit('bridge-status', { state: ws.readyState === WebSocket.OPEN ? 'ready' : 'connecting' });
    ws.addEventListener('open', () => { if (socket === ws) emit('bridge-status', { state: 'ready' }); });
    ws.addEventListener('close', () => { if (socket === ws) { weekly?.reset(); socket = null; outstanding = null; emit('bridge-status', { state: 'disconnected' }); } });
    ws.addEventListener('error', () => { if (socket === ws) emit('bridge-status', { state: 'error' }); });
    ws.addEventListener('message', event => {
      if (socket !== ws || typeof event.data !== 'string') return;
      if (/"t"\s*:\s*"pvpMensal"/.test(event.data)) {
        let data;
        try { data = JSON.parse(event.data); } catch { return; }
        if (data?.t === 'pvpMensal') monthly(data);
        return;
      }
      if((weekly||farm) && (/"t"\s*:\s*"(?:welcome|estado)"/.test(event.data) ||
        (farm && /"t"\s*:\s*"batalha"/.test(event.data)) ||
        (weekly?.active() && /"t"\s*:\s*"(?:batalha|topCatch|ranking)"/.test(event.data)))){
        let frame;
        try{frame=JSON.parse(event.data);}catch{return;}
        try{weekly?.read(frame);}catch{/* Ignore partial game frames. */}
        try{farm?.read(frame);}catch{farm?.reset();}
        return;
      }
      if (book && /"aba"\s*:\s*"(?:meus|historico)"/.test(event.data)) {
        try { book(event.data); } catch { /* Ignore unrelated or malformed responses. */ }
      }
      if (!outstanding && !globalThis.RotomSniperFeed) return;
      if (!/"t"\s*:\s*"market(?:\.historicoGlobal)?"/.test(event.data)) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.t !== 'market' && msg.t !== 'market.historicoGlobal') return;
      const safe = outstanding && C.sanitizeResponse(outstanding.task, msg);
      if (!safe) {
        // A manual page is never an acknowledgement of an unrelated collector task.
        const rows = globalThis.RotomSniperFeed?.(msg);
        if (rows?.length) emit('sniper-page', { rows, receivedAt: Date.now() });
        return;
      }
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
      ? request?.t === 'market.historicoGlobal' && ['gold','orb'].includes(request.moeda) && request.moeda === task.currency && request.tipo === task.type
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
