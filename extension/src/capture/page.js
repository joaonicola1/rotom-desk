(() => {
  'use strict';
  if (window.__shinySwapMeter) return;
  window.__shinySwapMeter = true;

  const { BALLS, parseCount, start, observe, setPaused, activeMs, ratePerHour,
    runwayMinutes, isSession } = ShinyMetrics;
  const number = new Intl.NumberFormat('pt-BR');
  const duration = milliseconds => {
    const minutes = Math.max(0, Math.floor(milliseconds / 60000));
    const hours = Math.floor(minutes / 60);
    return hours ? hours + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
  };
  let config = { selo: true, alertaEstoque: 300 };
  let nick = null;
  let storageKey = null;
  let session = null;
  let root = null;
  let pill = null;
  let card = null;
  let observer = null;
  let observedHost = null;
  let loadingToken = 0;
  let lastWrite = 0;
  let lastSavedStock = '';
  let manualStatus = '';

  function playerName() {
    const value = document.querySelector('#tr-nick')?.textContent.trim();
    return value && value !== '—' ? value : null;
  }

  function readStock() {
    const chips = document.querySelectorAll('#auto-ball-opts .auto-chip');
    const result = {};
    for (const chip of chips) {
      const title = chip.title || '';
      const ball = BALLS.find(name => new RegExp('^' + name + ' Ball\\b', 'i').test(title));
      if (!ball) continue;
      const quantity = parseCount(chip.querySelector('.q')?.textContent);
      if (quantity === null) return null;
      result[ball] = quantity;
    }
    return BALLS.every(name => Number.isSafeInteger(result[name])) ? result : null;
  }

  function automationState() {
    const controls = ['#auto-ball-sem-parar', '#auto-ball-captura']
      .map(selector => document.querySelector(selector)).filter(Boolean);
    if (!controls.length) return 'estado da automação indisponível';
    const enabled = controls.some(control => control.checked === true);
    return enabled ? 'automação de bolas ligada' : 'automação de bolas desligada';
  }

  function ensureView() {
    if (!config.selo || !document.body) {
      root?.remove();
      root = null;
      return;
    }
    if (root?.isConnected) return;
    root = document.createElement('div');
    root.id = document.getElementById('shiny-swap-meter') ? 'rotom-capture' : 'shiny-swap-meter';
    const shadow = root.attachShadow({ mode: 'closed' });
    shadow.innerHTML = `
      <style>${PiTools.css}
      #facts{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0;margin:10px 0}
      #facts>*{padding:6px 3px;text-align:right;border-bottom:1px solid var(--edge)}
      #facts>:nth-child(3n+1){text-align:left;color:var(--muted)}
      </style>
      <button class="pill" id="toggle" type="button" aria-expanded="false"></button>
      <section class="panel" id="card" hidden aria-label="Medição de bolas">
        <div class="head">Rotom Desk <small>Bolas</small><button id="close" aria-label="Fechar">×</button></div>
        <div class="inside">
          <div class="pair screen"><div data-sprite="ultra"><small>Ultra Ball</small><b id="ultra">—</b></div><div data-sprite="beast"><small>Beast Ball</small><b id="beast">—</b></div></div>
          <p id="state" class="small"></p>
          <div id="facts"></div>
          <div class="actions"><button class="action" id="measure">Iniciar medição</button><button id="pause" hidden>Pausar</button></div>
          <details><summary>Como é calculado?</summary><p class="note">As quedas incluem arremessos manuais e automáticos. Reposições entre duas leituras podem esconder parte do consumo. O tempo conta enquanto a página está visível e a medição está ativa.</p></details>
        </div>
      </section>`;
    pill = shadow.querySelector('#toggle');
    card = shadow.querySelector('#card');
    pill.addEventListener('click', () => {
      card.hidden = !card.hidden;
      pill.setAttribute('aria-expanded', String(!card.hidden));
      render(readStock());
    });
    shadow.querySelector('#close').addEventListener('click', () => {
      card.hidden = true;
      pill.setAttribute('aria-expanded', 'false');
    });
    shadow.querySelector('#measure').addEventListener('click', () => toggleSession());
    shadow.querySelector('#pause').addEventListener('click', () => togglePause());
    PiTools.mount(root,shadow,'bolas','Bolas','Rotom Desk · Bolas');
  }

  function accountStorageKey(name) {
    return 'shiny-swap-meter:v2:' + encodeURIComponent(name.toLocaleLowerCase());
  }

  async function selectAccount(name) {
    if (name === nick) return;
    const token = ++loadingToken;
    nick = name;
    storageKey = name ? accountStorageKey(name) : null;
    session = null;
    manualStatus = '';
    if (!storageKey) return;
    const saved = await chrome.storage.local.get(storageKey);
    if (token !== loadingToken) return;
    const value = saved[storageKey];
    if (isSession(value) && Date.now() - value.lastAt < 7 * 86400000) session = value;
    else if (value) manualStatus = 'A sessão antiga expirou; inicie uma nova medição.';
  }

  async function persist(force = false) {
    if (!storageKey || !session) return;
    const now = Date.now();
    const stockStamp = JSON.stringify(session.lastStock);
    if (!force && now - lastWrite < 15000 && stockStamp === lastSavedStock) return;
    lastWrite = now;
    lastSavedStock = stockStamp;
    try { await chrome.storage.local.set({ [storageKey]: session }); } catch (error) {
      console.warn('[Rotom Desk] Não foi possível salvar a medição.', error);
    }
  }

  function tick() {
    const name = playerName();
    if (name !== nick) {
      void selectAccount(name).then(() => tick());
      render(readStock());
      return;
    }
    ensureView();
    bindStockObserver();
    const stock = readStock();
    if (stock && session) {
      const wasStock = JSON.stringify(session.lastStock);
      session = observe(session, stock, Date.now(), document.visibilityState === 'visible');
      if (JSON.stringify(session.lastStock) !== wasStock || Date.now() - lastWrite >= 15000) void persist();
    }
    render(stock);
  }

  function bindStockObserver() {
    const host = document.querySelector('#auto-ball-opts');
    if (host === observedHost) return;
    observer?.disconnect();
    observer = null;
    observedHost = host;
    if (host) {
      observer = new MutationObserver(tick);
      observer.observe(host, { childList: true, subtree: true, characterData: true, attributes: true });
    }
  }

  function toggleSession() {
    const stock = readStock();
    if (!nick || !stock) {
      manualStatus = 'Aguardando o treinador e os dois saldos no painel de bolas.';
      render(stock);
      return;
    }
    if (session) {
      session = null;
      manualStatus = 'Medição encerrada.';
      if (storageKey) void chrome.storage.local.remove(storageKey);
      render(stock);
      return;
    }
    session = start(Date.now(), stock, document.visibilityState === 'visible');
    manualStatus = 'Medição iniciada.';
    lastWrite = 0;
    lastSavedStock = '';
    void persist(true);
    render(stock);
  }

  function togglePause() {
    if (!session) return;
    const stock = readStock();
    if (stock) session = observe(session, stock, Date.now(), document.visibilityState === 'visible');
    session = setPaused(session, !session.paused, Date.now());
    manualStatus = session.paused ? 'Medição pausada manualmente.' : 'Medição retomada.';
    void persist(true);
    render(stock);
  }

  function render(stock) {
    ensureView();
    if (!root || !pill || !card) return;
    const current = stock;
    const visible = document.visibilityState === 'visible';
    let pillText = 'Rotom Desk · aguardando saldos';
    let pillClass = 'pill';
    if (current) {
      pillText = 'Rotom Desk · Ultra ' + number.format(current.Ultra) + ' · Beast ' + number.format(current.Beast);
      const rate = session ? ratePerHour(session, 'Ultra', Date.now()) : null;
      const minutes = runwayMinutes(current.Ultra, rate);
      if (minutes !== null) pillText += ' · ~' + duration(minutes * 60000) + ' de Ultra';
      const threshold = Number.isFinite(Number(config.alertaEstoque))
        ? Math.max(0, Number(config.alertaEstoque)) : 300;
      if (current.Ultra <= threshold) pillClass += ' low';
      else if (minutes !== null && minutes < 30) pillClass += ' warn';
    }
    pill.title = pillText;
    pill.setAttribute('aria-label',pillText);
    pill.querySelector('small').textContent=current ? number.format(current.Ultra)+' Ultra' : 'Estoque';
    for(const name of ['Ultra','Beast']){
      const value=current?.[name]??session?.lastStock?.[name];
      const field=card.querySelector('#'+name.toLowerCase());
      field.textContent=value==null?'—':number.format(value);
      field.className=name==='Ultra'&&pillClass.includes('low')?'bad':'';
    }
    pill.className = pillClass;

    const facts = card.querySelector('#facts');
    const status = card.querySelector('#state');
    const measure = card.querySelector('#measure');
    const pause = card.querySelector('#pause');
    if (!session) {
      facts.replaceChildren();
      measure.textContent = 'Iniciar medição';
      pause.hidden = true;
      status.textContent = (nick ? 'Conta: ' + nick + '. ' : 'Aguardando treinador. ')
        + (manualStatus || automationState() + '.');
      return;
    }
    const now = Date.now();

    const ultraRate = ratePerHour(session, 'Ultra', now);
    const beastRate = ratePerHour(session, 'Beast', now);
    const fmtRate=n=>n==null?'—':number.format(Math.round(n));
    const autonomy=(key,rate)=>{
      const mins=runwayMinutes(current?.[key]??session.lastStock[key],rate);
      return mins==null?'—':duration(mins*60000);
    };
    const rows=[
      [duration(activeMs(session,now)),'Ultra','Beast'],
      ['Consumo',number.format(session.consumed.Ultra),number.format(session.consumed.Beast)],
      ['Reposição','+'+number.format(session.replenished.Ultra),'+'+number.format(session.replenished.Beast)],
      ['Por hora',fmtRate(ultraRate),fmtRate(beastRate)],
      ['Autonomia',autonomy('Ultra',ultraRate),autonomy('Beast',beastRate)]
    ];
    facts.replaceChildren(...rows.flatMap(row=>row.map((value,i)=>{
      const el=document.createElement(i?'b':'span');el.textContent=value;return el;
    })));
    measure.textContent = 'Encerrar medição';
    pause.hidden = false;
    pause.textContent = session.paused ? 'Retomar' : 'Pausar';
    const gaps = session.gaps ? ' · ' + session.gaps + ' lacuna(s), saldo líquido sem atribuição ' +
      'Ultra ' + number.format(session.unattributedNet.Ultra) + ' / Beast ' + number.format(session.unattributedNet.Beast) : '';
    status.textContent = (manualStatus || automationState() + (visible ? '' : ' · esta página está em segundo plano'))
      .replace(/\.$/,'') + ' · Início às ' + new Date(session.startedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) + gaps;
  }

  chrome.storage.local.get('cfg', ({ cfg } = {}) => {
    config = { ...config, ...(cfg || {}) };
    tick();
    setInterval(tick, 5000);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.cfg) {
      config = { ...config, ...(changes.cfg.newValue || {}) };
      render(readStock());
    }
  });
  document.addEventListener('visibilitychange', () => {
    tick();
    void persist(true);
  });
  window.addEventListener('pagehide', () => {
    tick();
    void persist(true);
  });
})();
