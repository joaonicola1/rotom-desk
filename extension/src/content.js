(() => {
  'use strict';
  if (window.__feiraLabLoaded) return;
  window.__feiraLabLoaded = true;

  const Core = globalThis.__FeiraLabCore;
  const AutoSim = globalThis.__FeiraLabAutoSim;
  const Parser = globalThis.__FeiraLabOfferParser;
  const LocalState = globalThis.__FeiraLabLocalState;
  const RefreshControl = globalThis.__FeiraLabRefreshControl;
  const GlobalCollector = globalThis.__FeiraLabGlobalCollector;
  const STORAGE_KEY = 'feira-lab:simulation:v1';
  const STARTING_WALLET = 90000000;
  const KEEP_MS = 7 * Core.DAY;
  let config = { enabled: true };
  let model = null;
  let sales = null;
  let index = null;
  let autoEngine = null;
  let autoSnapshot = null;
  globalThis.RotomMarketSummary=()=>autoSnapshot&&({
    enabled:autoSnapshot.enabled,collecting:globalCollectionEnabled,profit:autoSnapshot.realizedProfit,
    inventory:autoSnapshot.inventory,bids:autoSnapshot.candidates
  });
  let lastAutoRenderKey = '';
  const lightweight = !!GlobalCollector?.recentRows;
  const painting = () => !lightweight || (panel && !document.hidden && !panel.classList.contains('hidden'));
  const showingTrials = () => painting() && !shadowRoot?.querySelector('[data-page="trial"]')?.hidden;
  let state = { virtualCoins: STARTING_WALLET, sightings: {}, positions: [], events: [] };
  let host = null;
  let shadowRoot = null;
  let panel = null;
  let badge = null;
  let statusNode = null;
  let resultsNode = null;
  let opportunitiesNode = null;
  let positionsNode = null;
  let refreshButton = null;
  let observer = null;
  let rootObserver = null;
  let watchedList = null;
  let scanTimer = 0;
  let persistTimer = 0;
  let loading = null;
  let lastScan = { at: 0, count: 0, signals: 0, milliseconds: 0 };
  let lastRefreshAt = 0;
  let lastPassiveCaptureAt = 0;
  let lastScanFingerprint = '';
  let lastListRenderAt = 0;
  let pendingRefresh = null;
  let refreshOutcome = 'Ainda sem atualização solicitada.';
  let continuousEnabled = false; // Legacy native-button polling is intentionally disabled in v0.2.0.
  let globalCollectionEnabled = false;
  let globalCollectorStatus = { state: 'inicializando', ids: 0, species: 0, pages: 0, errors: 0 };
  let storageHealthy = true;
  let manualEvaluation = null;

  const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const time = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
  const age = milliseconds => {
    const minutes = Math.max(0, Math.floor(milliseconds / 60000));
    return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  };
  const money = value => Number.isFinite(value) ? `${num.format(Math.round(value))} Coins` : '—';
  const storageGet = key => new Promise(resolve => chrome.storage.local.get(key, resolve));
  const storageSet = value => new Promise((resolve, reject) => chrome.storage.local.set(value, () => {
    const error = chrome.runtime.lastError;
    if (error) reject(new Error(error.message)); else resolve();
  }));
  const add = (parent, tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    parent.appendChild(node);
    return node;
  };

  function prune(now = Date.now()) {
    const cutoff = now - KEEP_MS;
    state.events = (state.events || []).filter(event => event.at >= cutoff);
    for (const [id, seen] of Object.entries(state.sightings || {})) {
      if (seen.lastSeenAt < cutoff) delete state.sightings[id];
    }
    state.positions = (state.positions || []).filter(position =>
      position.status === 'simulated-open' || position.updatedAt >= cutoff);
  }

  async function loadState() {
    const saved = await storageGet([STORAGE_KEY, 'feiraLab:continuous', 'feiraLab:global-enabled']);
    continuousEnabled = false;
    globalCollectionEnabled = saved['feiraLab:global-enabled'] === true
      || (saved['feiraLab:global-enabled'] === undefined && saved['feiraLab:continuous'] === true);
    if (saved['feiraLab:continuous'] === true) await storageSet({ 'feiraLab:continuous': false });
    const old = saved[STORAGE_KEY];
    if (old && Number.isFinite(old.virtualCoins) && old.sightings && Array.isArray(old.positions)) {
      state = { virtualCoins: old.virtualCoins, sightings: old.sightings,
        positions: old.positions, events: Array.isArray(old.events) ? old.events : [] };
    }
    prune();
  }

  function saveSoon(force = false) {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = 0;
      prune();
      void storageSet({ [STORAGE_KEY]: state }).catch(() => {
        storageHealthy = false;
        continuousEnabled = false;
        const checkbox = shadowRoot?.querySelector('#continuous');
        if (checkbox) checkbox.checked = false;
        setStatus('Falha ao salvar dados locais; coleta contínua pausada.');
        setRefreshStatus('Coleta pausada: armazenamento local indisponível.');
      });
    }, force ? 0 : 1200);
  }

  async function loadArtifacts() {
    if (loading) return loading;
    loading = Promise.all([
      fetch(chrome.runtime.getURL('data/model.json')).then(response => {
        if (!response.ok) throw new Error('Modelo local indisponível');
        return response.json();
      }),
      fetch(chrome.runtime.getURL('data/sales.json')).then(response => {
        if (!response.ok) throw new Error('Índice local indisponível');
        return response.json();
      }),
    ]).then(([modelData, salesData]) => {
      if (modelData.schema !== 1 || !Array.isArray(salesData)) throw new Error('Versão dos dados não compatível');
      model = modelData;
      sales = salesData;
      index = Core.buildIndex(sales);
      return true;
    }).catch(error => {
      loading = null;
      setStatus(`Falha ao carregar o modelo local: ${error.message}`);
      throw error;
    });
    return loading;
  }

  function setStatus(text) {
    if (statusNode) statusNode.textContent = text;
  }

  function setRefreshStatus(text) {
    refreshOutcome = text;
    const node = shadowRoot?.querySelector('#refresh-status');
    if (node) node.textContent = text;
  }

  function esc(value) { return String(value ?? ''); }

  function addUI() {
    if (!config.enabled || !document.body) {
      host?.remove(); host = null; return;
    }
    if (host?.isConnected) return;
    host = document.createElement('div');
    host.id = 'feira-lab-host';
    shadowRoot = host.attachShadow({ mode: 'closed' });
    const shadow = shadowRoot;
    shadow.innerHTML = `
      <style>${PiTools.css}
        .pair b{font-size:16px}.position>.line{margin-top:0}.position .line strong{flex:none}
        #trial-stats{font-variant-numeric:tabular-nums}
        #trial-table{width:100%;border-collapse:collapse;text-align:right;font-size:12px;font-variant-numeric:tabular-nums}
        #trial-table td,#trial-table th{padding:6px 2px;border-bottom:1px solid var(--edge)}
        #trial-table th:first-child{text-align:left;color:var(--accent)}
        #trial-table th{font-size:11px}
        #trial-lead{font-size:16px}
        #trial-stats{font-size:12px}
        #trial-note{min-height:18px}
        @media(max-width:420px){.tabs{display:grid;grid-template-columns:repeat(6,1fr)}.tabs button{grid-column:span 2}.tabs button:nth-child(n+4){grid-column:span 3}}
        #auto-positions:empty::before{content:"Aguardando carteira…"}
        .status:empty{display:none}.history small{display:block}.wallet{background:var(--slot);padding:8px;border-radius:5px}
        .number{display:block;color:var(--accent);font-weight:bold;font-size:22px}
      </style>
      <button id="toggle" type="button" aria-expanded="false"></button>
      <section class="panel hidden" id="panel" aria-label="Rotom Desk, simulador de revenda">
        <div class="head">Feira virtual <small>Rotom Desk</small><button id="close" aria-label="Recolher">×</button></div>
        <div class="tabs" role="group" aria-label="Seções">
          <button data-tab="auto" aria-pressed="true">Carteira</button>
          <button data-tab="trial" aria-pressed="false">Teste</button>
          <button id="collection-tab" data-tab="data" aria-pressed="false">Coleta</button>
          <button data-tab="manual" aria-pressed="false">Manual</button>
          <button data-tab="prefs" aria-pressed="false">Ajustes</button>
        </div>
        <div class="inside">
        <div data-page="auto">
          <div class="screen"><div class="line"><span>Saldo virtual</span><strong id="auto-mode"></strong></div>
          <div class="number" data-sprite="coin"><span id="auto-balance">—</span></div>
          <p class="small" id="auto-sim-status">Lendo carteira…</p></div>
          <div class="pair">
            <div><small>Lucro realizado</small><b id="pi-real">—</b></div>
            <div><small>Se vender o estoque</small><b id="pi-est">—</b></div>
          </div>
          <div data-switch></div><div data-part="stock">
          <div class="line"><span>Em disputa</span><b id="pi-bids">—</b></div>
          <div class="line"><span>Em estoque</span><b id="pi-stock">—</b></div>
          <div class="line"><span>Sorteios recentes</span><b id="auto-draws">—</b></div>
          <p class="small" id="auto-last-draw"></p>
          <h3>Últimas posições</h3>
          <div id="auto-positions"></div>
          </div><details data-part="history" open><summary>Pedras · testar filtro no histórico</summary>
            <p class="small">Compara reservas antigas com a margem atual e as vendas já coletadas na época. Preserva os sorteios e os resultados registrados. Não altera a carteira.</p>
            <button type="button" id="stone-run">Rever reservas</button>
            <div class="small" id="stone-results" role="status"></div>
          </details>
          <p class="small">Valores líquidos em Coins. Todas as operações são virtuais.</p>
        </div>
        <div data-page="trial" hidden>
          <div class="screen">
            <div class="line"><span>4 carteiras · 7 dias</span><strong id="trial-age">—</strong></div>
            <div class="number" data-sprite="coin"><b id="trial-lead">Sem revendas ainda</b></div>
            <progress id="trial-progress" value="0" max="100" aria-label="Progresso do teste de 7 dias"></progress>
          </div>
          <p class="small" id="trial-note"></p>
          <select id="trial-period" aria-label="Período" hidden><option value="all">Desde o início</option><option value="week">Primeiros 7 dias</option></select>
          <h3>Lucro líquido simulado · Coins</h3>
          <table id="trial-table"><thead><tr><th>Margem</th><th>Lucro</th><th>Por hora</th><th>Vendas / compras</th></tr></thead><tbody id="trial-rank"></tbody></table>
          <div class="rd-group"><label class="small">Detalhar carteira<select id="trial-select"><option value="0">Agressiva · 5%</option><option value="1">Moderada · 10%</option><option value="2">Conservadora · 15%</option><option value="3">Dinâmica · 10%, 15% ou 25%</option></select></label>
          <dl id="trial-stats"></dl></div>
          <details><summary>Como comparar</summary>
            <p class="small">Cada carteira começa com 90 milhões de Coins virtuais. As quatro recebem os mesmos anúncios e sorteios. A carteira original segue separada.</p>
            <p class="small">Uma venda pública compatível pelo preço pedido ou acima dele pode simular a saída após 2 min, descontada a fila observada. A comissão é de 15%. O estoque sem saída fica imobilizado e não entra no lucro.</p>
            <p class="small">A dinâmica usa vendas comparáveis em 6 h. Margem de 10% para alta liquidez, 15% para média e 25% para baixa. Sem amostra suficiente, a entrada é bloqueada.</p>
            <p class="small">Lucro por hora usa tempo corrido, incluindo pausas. O teste guarda o resultado da primeira semana e continua. Poucas saídas e períodos sem coleta limitam a comparação.</p>
          </details>
        </div>
        <div data-page="data" hidden>
          <h3>Mercado público</h3>
          <div class="pair screen"><div data-sprite="feira"><small>Anúncios únicos</small><b id="pi-ads">—</b></div><div><small>Vendas concluídas</small><b id="pi-sales">—</b></div></div>
          <div id="pi-types" class="line"></div>
          <p id="pi-time" class="small"></p>
          <div data-switch></div>
          <div data-part="control"><p class="small">Com a coleta ativa, Rotom consulta o mercado do PokéIdle periodicamente pela sessão do jogo, mesmo com o painel fechado. Dados no perfil local. Nenhuma compra real.</p>
          <label><input id="continuous" type="checkbox"> Coleta global de anúncios</label>
          <label><input id="history-enabled" type="checkbox"> Vendas de Pokémon e itens</label>
          <p id="pi-health"></p>
          </div><div data-part="export" class="row"><button id="export-sales" class="action">Exportar vendas</button><button id="export">Anúncios e log</button></div>
          <div data-part="sales"><h3>Vendas recentes · por unidade</h3><div id="recent"></div></div><details data-part="control"><summary>Detalhes da coleta</summary>
            <p id="history-status" class="small"></p><p id="global-status" class="small"></p>
            <p id="refresh-status" class="small"></p>
            <p class="small">Anúncios retirados não contam como venda. Vendas idênticas sem ID no mesmo instante podem ser agrupadas.</p>
          </details>
        </div>
        <div data-page="manual" hidden>
          <div class="wallet"><span>Carteira manual</span><b id="wallet"></b></div>
          <p class="status" id="status"></p>
          <div data-switch></div><div data-part="scenario">
          <h3>Simular Pokémon</h3>
        <div class="fields">
          <label class="wide">Espécie/forma exata<input id="species" placeholder="Pesquisar espécie ou forma" maxlength="70"></label>
          <label>Nível<input id="level" type="number" min="1" max="9999"></label>
          <label>Potência P<input id="power" type="number" min="1" max="5" value="1"></label>
          <label>IV total<input id="iv" type="number" min="6" max="192"></label>
          <label>Nota N<input id="note" inputmode="decimal"></label>
          <label>Qualidade Q<input id="quality" inputmode="decimal"></label>
          <label>Preço de compra<input id="purchase" type="number" min="1"></label>
          <label>Dias pagos<input id="days" type="number" min="1" max="30" value="3"></label>
        </div>
        <div class="checks">
          <label><input id="extraKnown" type="checkbox"> Confirmo sem extras</label>
          <label><input id="shiny" type="checkbox"> Shiny</label>
          <label><input id="zmove" type="checkbox"> Z-Move</label>
          <label><input id="aoe" type="checkbox"> TM AoE</label>
          <label><input id="refined" type="checkbox"> Refino extra</label>
        </div>
        <div class="row"><button class="secondary" id="preset" type="button">Exemplo Scizor</button><button class="action" id="simulate" type="button">Simular cenário</button></div>
        <div class="box hidden" id="manual-result"></div>
        </div><div data-part="market"><h3>Vitrine visível</h3>
        <div id="opportunities" class="small">Abra Comunidade → Pokémon → Coins e clique numa espécie para abrir ofertas individuais. A leitura usa somente cartões visíveis.</div>
        </div><div data-part="history"><h3>Posições e cenários</h3>
        <div id="positions" class="history"></div>

          </div><div data-part="market" class="row"><button id="refresh-market" disabled>Atualizar vitrine visível</button></div>
          <p class="small">A carteira manual usa retorno mínimo de 15%. A vitrine considera somente cartões visíveis.</p>
        </div>
        <div data-page="prefs" hidden><div class="rd-info">Ajustes da carteira virtual · sem gastar Coins do jogo</div><h3>Simulação de revenda</h3>
        <label class="small"><input id="auto-sim-enabled" type="checkbox"> Simulação automática</label>
        <label class="small"><input id="items-sim-enabled" type="checkbox"> Simular também itens em Coins</label>
        <div class="fields">
          <label>Participantes no sorteio<input id="auto-participants" type="number" min="1" max="100" value="5"></label>
          <label>Margem da carteira original<select id="auto-roi"><option value="0.05">5%</option><option value="0.10">10%</option><option value="0.15" selected>15%</option><option value="0.20">20%</option></select></label>
          <label>Unidades por item<input id="auto-item-units" type="number" min="1" max="100" value="1"></label>
        </div>

          <p class="small">Pedras exigem 5 vendas em Coins em 3 minutos distintos nas últimas 6 h, uma na última hora. Ative Vendas em Coleta.</p>
          <details><summary>Como funciona</summary>
            <p>As alterações valem para as próximas simulações. A comissão é de 15%. A pensão dos Pokémon custa 100 mil por dia, com três dias pagos na entrada.</p>
            <p>Para pedras, vale o menor preço entre a concorrência e o primeiro quartil das medianas por minuto vendido. Outros itens usam anúncios recentes. Revendas simuladas dependem de negócios públicos posteriores e compatíveis. A carteira original usa a margem escolhida. O Teste usa margens próprias.</p>
            <p>O modelo considera 5.000 vendas anteriores. Um Z-Move não informado deixa o resultado condicional.</p>
          </details>
        </div></div>
      </section>`;
    const sections=(id,title,groups)=>PiTools.sections(shadow.querySelector('[data-page="'+id+'"]'),title,groups);
    sections('auto','Carteira virtual',{stock:['Posições','feira'],history:['Testar pedras','gem']});
    sections('data','Coleta',{control:['Coleta','radar'],sales:['Vendas','coin'],export:['Exportar','guia']});
    sections('manual','Carteira manual',{scenario:['Simular','bolas'],market:['Vitrine','feira'],history:['Posições','guia']});
    for (const tab of shadow.querySelectorAll('[data-tab]')) {
      tab.addEventListener('click',()=>{
        for(const button of shadow.querySelectorAll('[data-tab]'))button.setAttribute('aria-pressed',String(button===tab));
        for(const page of shadow.querySelectorAll('[data-page]'))page.hidden=page.dataset.page!==tab.dataset.tab;
        shadow.querySelector('.inside').scrollTop=0;
        if (tab.dataset.tab==='trial') renderTrials();
      });
    }
    for(const id of ['trial-select','trial-period']) shadow.getElementById(id).addEventListener('change',renderTrials);
    lastTrialPaint='';
    renderTrials();
    badge = shadow.querySelector('#toggle');
    panel = shadow.querySelector('#panel');
    statusNode = shadow.querySelector('#status');
    resultsNode = shadow.querySelector('#manual-result');
    opportunitiesNode = shadow.querySelector('#opportunities');
    positionsNode = shadow.querySelector('#positions');
    refreshButton = shadow.querySelector('#refresh-market');
    const continuousCheckbox = shadow.querySelector('#continuous');
    const historyCheckbox = shadow.querySelector('#history-enabled');
    historyCheckbox.checked = globalCollectorStatus?.history?.enabled === true;
    historyCheckbox.addEventListener('change', async () => {
      await GlobalCollector?.toggleHistory(historyCheckbox.checked);
      globalCollectorStatus = GlobalCollector?.status?.() || globalCollectorStatus;
      renderGlobalStatus();
    });
    continuousCheckbox.checked = globalCollectionEnabled;
    globalCollectorStatus = GlobalCollector?.status?.() || globalCollectorStatus;
    historyCheckbox.checked = globalCollectorStatus?.history?.enabled === true;
    renderGlobalStatus();
    badge.addEventListener('click', () => {
      panel.classList.toggle('hidden');
      badge.setAttribute('aria-expanded', String(!panel.classList.contains('hidden')));
      if (!panel.classList.contains('hidden')) {
        refreshPanels();
        watchMarketRoot();
        void loadArtifacts().then(() => {
          scanMarket(); evaluateManual(); render();
          for (const delay of [250, 900, 2200]) setTimeout(() => scanMarket(), delay);
        }).catch(() => {});
      }
    });
    shadow.querySelector('#close').addEventListener('click', () => {
      panel.classList.add('hidden'); badge.setAttribute('aria-expanded', 'false');
      observer?.disconnect(); observer = null; watchedList = null;
      rootObserver?.disconnect(); rootObserver = null;
    });
    shadow.querySelector('#preset').addEventListener('click', fillPreset);
    shadow.querySelector('#simulate').addEventListener('click', () => simulateManual());
    shadow.querySelector('#refresh-market').addEventListener('click', requestNativeRefresh);
    continuousCheckbox.addEventListener('change', async () => {
      globalCollectionEnabled = continuousCheckbox.checked;
      await GlobalCollector?.toggle(globalCollectionEnabled);
      globalCollectorStatus = GlobalCollector?.status?.() || globalCollectorStatus;
      renderGlobalStatus();
      scheduleScan(0);
      setRefreshStatus(globalCollectionEnabled
        ? 'Coleta global ligada. Uma consulta pública por vez; intervalo mínimo de 7 s.'
        : 'Coleta global desligada.');
    });
    shadow.querySelector('#stone-run').addEventListener('click',replayStones);
    const autoCheck = shadow.querySelector('#auto-sim-enabled');
    autoCheck.checked = autoSnapshot?.enabled !== false;
    autoCheck.addEventListener('change', async () => {
      if (!autoEngine) return;
      autoSnapshot = await autoEngine.setEnabled(autoCheck.checked);
      await runTrials('setEnabled',autoSnapshot.enabled);
      renderAutoStatus();
    });
    const itemsCheck = shadow.querySelector('#items-sim-enabled');
    itemsCheck.checked = autoSnapshot?.itemsEnabled !== false;
    itemsCheck.addEventListener('change', async () => {
      if (!autoEngine) return;
      autoSnapshot = await autoEngine.setItemsEnabled(itemsCheck.checked);
      await runTrials('setItemsEnabled',autoSnapshot.itemsEnabled);
      renderAutoStatus();
    });
    const configureAuto = async () => {
      if (!autoEngine) return;
      autoSnapshot = await autoEngine.configure({
        participants: Number(shadow.querySelector('#auto-participants').value) || 5,
        itemUnits: Number(shadow.querySelector('#auto-item-units').value) || 1,
        roiTarget: Number(shadow.querySelector('#auto-roi').value),
      });
      const {participants,itemUnits}=autoSnapshot.options;
      await runTrials('configure',{participants,itemUnits});
      renderAutoStatus();
    };
    for (const id of ['auto-participants', 'auto-item-units', 'auto-roi'])
      shadow.querySelector('#' + id).addEventListener('change', configureAuto);
    shadow.querySelector('#export').addEventListener('click', () => { void exportLog(); });
    shadow.querySelector('#export-sales').addEventListener('click', () => { void exportSales(); });
    window.addEventListener('feira-lab:collector-status', event => {
      globalCollectorStatus = event.detail || globalCollectorStatus;
      globalCollectionEnabled = Boolean(globalCollectorStatus.enabled);
      const check = shadowRoot?.querySelector('#continuous'); if (check) check.checked = globalCollectionEnabled;
      const hist = shadowRoot?.querySelector('#history-enabled'); if (hist) hist.checked = globalCollectorStatus.history?.enabled === true;
      renderGlobalStatus();
      if (globalCollectionEnabled) setRefreshStatus('Coleta global ativa; refresh nativo automático desligado.');
    });
    for (const id of ['species', 'level', 'power', 'iv', 'note', 'quality', 'purchase', 'days',
      'extraKnown', 'shiny', 'zmove', 'aoe', 'refined']) {
      shadow.querySelector('#' + id).addEventListener('input', evaluateManual);
      shadow.querySelector('#' + id).addEventListener('change', evaluateManual);
    }
    globalThis.RotomPicker?.load().then(data=>{
      const field=shadow.querySelector('#species');
      if(field?.isConnected) RotomPicker.mount(field,data.dex);
    }).catch(()=>setStatus('Não foi possível carregar as sugestões de espécies.'));
    PiTools.mount(host,shadow,'feira','Feira','Rotom Desk · Simulação');
    lastAutoRenderKey = '';
    renderAutoStatus();
  }

  function fillPreset() {
    const shadow = shadowRoot;
    shadow.querySelector('#species').value = 'Furious Scizor';
    shadow.querySelector('#level').value = '100';
    shadow.querySelector('#power').value = '1';
    shadow.querySelector('#iv').value = '129';
    shadow.querySelector('#note').value = '3,570';
    shadow.querySelector('#quality').value = '1,787';
    shadow.querySelector('#purchase').value = '23000000';
    shadow.querySelector('#days').value = '3';
    shadow.querySelector('#extraKnown').checked = false;
    shadow.querySelector('#shiny').checked = false;
    shadow.querySelector('#zmove').checked = false;
    shadow.querySelector('#aoe').checked = false;
    shadow.querySelector('#refined').checked = false;
    evaluateManual();
  }

  function manualQuery() {
    const shadow = shadowRoot;
    const parseLocale = id => {
      const value = shadow.querySelector('#' + id).value.trim().replace(/\./g, '').replace(',', '.');
      return value && Number.isFinite(Number(value)) ? Number(value) : NaN;
    };
    const refinement = shadow.querySelector('#refined').checked ? 1 : 0;
    return {
      species: shadow.querySelector('#species').value.trim(),
      level: Number(shadow.querySelector('#level').value),
      power: Number(shadow.querySelector('#power').value),
      iv: Number(shadow.querySelector('#iv').value),
      note: parseLocale('note'), quality: parseLocale('quality'),
      purchasePrice: Number(shadow.querySelector('#purchase').value),
      days: Number(shadow.querySelector('#days').value), currency: 'Coins',
      extraKnown: shadow.querySelector('#extraKnown').checked,
      shiny: shadow.querySelector('#shiny').checked,
      zMove: shadow.querySelector('#zmove').checked,
      aoeTm: shadow.querySelector('#aoe').checked,
      refinement,
    };
  }

  function currentOffers() {
    if (!index || !document.getElementById('cm-lista')) return [];
    return [...document.querySelectorAll('#cm-lista .cm-card.poke:not(.cm-card-especie):not(.cm-card-selecao):not(.leilao)')]
      .slice(0, 100).map(card => Parser.parseCard(card)).filter(offer => offer?.currency === 'Coins' && offer.complete);
  }

  function recordOffers(offers, now, refreshConfirmed = false) {
    for (const offer of offers) {
      const old = state.sightings[offer.listingId];
      if (!old) {
        state.sightings[offer.listingId] = {
          listingId: offer.listingId, firstSeenAt: now, lastSeenAt: now, seenCount: 1,
          passiveReadCount: refreshConfirmed ? 0 : 1, refreshConfirmedCount: refreshConfirmed ? 1 : 0,
          lastReadAt: now, lastReadType: refreshConfirmed ? 'refresh confirmado' : 'leitura passiva',
          species: offer.species, level: offer.level, power: offer.power, iv: offer.iv,
          note: offer.note, quality: offer.quality, price: offer.price,
          shiny: offer.shiny, zMove: offer.zMove, aoeTm: offer.aoeTm,
          refinement: offer.refinement, individualIVs: offer.individualIVs,
          retentionKnown: offer.retentionKnown, retainedUntil: offer.retainedUntil,
          priceChanges: [], source: offer.source,
        };
        state.events.push({ id: `op-${offer.listingId}`, type: 'opportunity-observed', at: now,
          listingId: offer.listingId, species: offer.species, price: offer.price,
          note: offer.note, quality: offer.quality, power: offer.power, iv: offer.iv });
      } else {
        old.lastSeenAt = now;
        old.seenCount += 1;
        if (refreshConfirmed) old.refreshConfirmedCount = (old.refreshConfirmedCount || 0) + 1;
        else old.passiveReadCount = (old.passiveReadCount || 0) + 1;
        old.lastReadAt = now;
        old.lastReadType = refreshConfirmed ? 'refresh confirmado' : 'leitura passiva';
        old.retentionKnown = offer.retentionKnown;
        if (offer.retainedUntil) old.retainedUntil = offer.retainedUntil;
        if (old.price !== offer.price) {
          const previousPrice = old.price;
          old.priceChanges.push({ at: now, from: previousPrice, to: offer.price });
          old.price = offer.price;
          state.events.push({ id: `price-${offer.listingId}-${now}`, type: 'asking-price-change', at: now,
            listingId: offer.listingId, species: offer.species, from: previousPrice, to: offer.price });
        }
      }
    }
    prune(now);
    saveSoon();
  }

  function evaluateQuery(query, offers, now) {
    if (!model || !index) return null;
    return Core.evaluate(query, { index, model, offers, now });
  }

  function evaluateManual() {
    if (!model || !index || !panel) return;
    const query = manualQuery();
    if(!query.species){
      resultsNode.textContent='Escolha uma espécie e preencha a ficha ou carregue o exemplo.';
      manualEvaluation=null;
      return;
    }
    const started = performance.now();
    manualEvaluation = evaluateQuery(query, currentOffers(), Date.now());
    const elapsed = performance.now() - started;
    drawEvaluation(resultsNode, query, manualEvaluation, elapsed, () => {
      const result = simulateBuy(query, manualEvaluation, null);
      if (result) setStatus(result);
    });
  }

  function drawEvaluation(target, query, result, milliseconds, onSimulate) {
    target.replaceChildren();
    target.classList.remove('hidden');
    if (!result) { target.textContent = 'Modelo ainda não carregado.'; return; }
    add(target, 'strong', result.valid ? 'good' : 'bad', result.valid ? `Referência conservadora · confiança ${result.confidence}` : 'Sem sinal de compra');
    const grid = add(target, 'div', 'result-grid');
    const pairs = [
      ['Vendas da forma na base', num.format(result.sampleSales)],
      ['Comparáveis próximos', `${result.n} / ${Core.MAX_NEIGHBORS} (mín. ${Core.MIN_NEIGHBORS})`],
      ['P25 dos comparáveis', money(result.compP25)],
      ['P25 ML balanceado / bruto', `${money(result.modelP25Weighted)} / ${money(result.modelP25Raw)}`],
      ['P25 conservador', money(result.conservativePrice)],
      ['Dispersão P75/P25', Number.isFinite(result.spreadRatio) ? result.spreadRatio.toFixed(2) + '×' : '—'],
      ['Última venda comparável', result.latestSaleAt ? `${age(Date.now() - result.latestSaleAt)} atrás` : '—'],
      ['Mais barato entre semelhantes visíveis', result.cheapestVisibleAsk == null ? 'nenhum visível' : money(result.cheapestVisibleAsk)],
      ['Teto de compra para 15%', money(result.maxBuy)],
      ['Lucro líquido projetado no custo digitado', money(result.projectedNet)],
      ['Lucro estimado no teto', money(result.purchaseTargetNet)],
      ['Tempo de avaliação local', `${milliseconds.toFixed(2)} ms`],
    ];
    for (const [label, value] of pairs) { add(grid, 'span', '', label); add(grid, 'span', '', value); }
    if (result.concentration) {
      add(target, 'p', result.concentrationWarning ? 'bad' : 'small',
        `Compradores agregados: ${result.concentration.buyers}; fatia dos 3 maiores ${Math.round(result.concentration.top3BuyerShare * 100)}%; mediana por venda ${money(result.concentration.saleMedian)} vs mediana das medianas por comprador ${money(result.concentration.buyerMedianMedian)}.${result.concentrationWarning ? ' Concentração/sensibilidade reduz confiança; isso não identifica bots.' : ''}`);
    }
    add(target, 'p', 'small', result.askCapApplied
      ? 'O menor pedido semelhante visível limitou a revenda para baixo. Snapshot parcial da página atual; pedido não é venda.'
      : 'Concorrência baseada apenas na página/filtros visíveis; preço pedido não confirma liquidez. Extras não identificados na base podem contaminar o histórico.');
    if (result.reasons.length) {
      const reasons = add(target, 'ul', 'bad');
      for (const reason of result.reasons) add(reasons, 'li', '', reason);
    }
    const button = add(target, 'button', 'action', result.projectedNet < 0
      ? 'Registrar cenário virtual (inclui prejuízo)' : 'Registrar cenário virtual');
    button.disabled = !result.valid
      || state.virtualCoins < (query.purchasePrice + query.days * Core.DAILY_PENSION);
    button.addEventListener('click', onSimulate);
  }

  function evaluateOffer(offer, offers, now) {
    const query = { ...offer, currency: offer.currency, purchasePrice: offer.price,
      days: Core.PAID_DAYS_DEFAULT, listingId: offer.listingId };
    const started = performance.now();
    const result = evaluateQuery(query, offers, now);
    return { query, result, milliseconds: performance.now() - started, offer };
  }

  function simulateBuy(query, result, listingId) {
    if (!result?.valid || !Number.isFinite(query.purchasePrice) || query.purchasePrice <= 0) {
      return 'Simulação recusada: informe todos os dados necessários em Coins.';
    }
    const days = Math.min(30, Math.max(1, Number(query.days) || Core.PAID_DAYS_DEFAULT));
    const totalCost = query.purchasePrice + days * Core.DAILY_PENSION;
    if (state.virtualCoins < totalCost) return 'Carteira virtual insuficiente; nenhum lançamento criado.';
    if (listingId && state.positions.some(position => position.listingId === listingId)) {
      return 'Este anúncio já tem uma compra simulada. A deduplicação é por ID de anúncio.';
    }
    const id = `sim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const at = Date.now();
    state.virtualCoins -= totalCost;
    state.positions.unshift({ id, listingId, species: query.species, level: query.level,
      power: query.power, iv: query.iv, note: query.note, quality: query.quality,
      purchasePrice: query.purchasePrice, daysPaid: days, pensionPaid: days * Core.DAILY_PENSION,
      resaleEstimate: result.conservativePrice, projectedNet: result.projectedNet,
      openedAt: at, updatedAt: at, manual: listingId == null, status: 'simulated-open', closePrice: null,
      closeNet: null, retentionObservedUntil: query.retainedUntil || null });
    state.events.push({ id, type: 'virtual-buy-simulation', at, listingId,
      species: query.species, purchasePrice: query.purchasePrice,
      pensionPaid: days * Core.DAILY_PENSION, projectedResale: result.conservativePrice,
      projectedNet: result.projectedNet, status: 'not-realized' });
    saveSoon(true);
    render();
    return 'Cenário virtual registrado; nenhum Coins ou Pokémon real foi movimentado.';
  }

  function undoLatestManualScenario(positionId) {
    if (!LocalState.undoLatestManualScenario(state, positionId)) return false;
    saveSoon(true);
    render();
    setStatus('Último cenário manual desfeito; observações e demais cenários foram preservados.');
    return true;
  }

  function closePosition(positionId, price) {
    const position = state.positions.find(item => item.id === positionId);
    if (!position || position.status !== 'simulated-open' || !Number.isSafeInteger(price) || price <= 0) return;
    const proceeds = Math.floor(price * (1 - Core.COMMISSION));
    const net = proceeds - position.purchasePrice - position.pensionPaid;
    const at = Date.now();
    position.closePrice = price;
    position.closeNet = net;
    position.status = 'hypothetical-exit';
    position.updatedAt = at;
    state.virtualCoins += proceeds;
    state.events.push({ id: `close-${position.id}`, type: 'hypothetical-close-simulation', at,
      species: position.species, salePrice: price, net, status: 'not-realized' });
    saveSoon(true);
    render();
  }

  function renderPositions() {
    if (!positionsNode) return;
    positionsNode.replaceChildren();
    const open = state.positions.slice(0, 10);
    if (!open.length) { add(positionsNode, 'p', '', 'Nenhuma posição virtual aberta.'); return; }
    for (const position of open) {
      const block = add(positionsNode, 'div', 'position');
      add(block, 'strong', '', `${position.species} · ${position.status === 'simulated-open' ? 'simulação aberta' : 'saída hipotética'}`);
      const pensionEnd = position.openedAt + position.daysPaid * Core.DAY;
      add(block, 'div', '', `Compra ${money(position.purchasePrice)} · pensão pré-paga ${money(position.pensionPaid)} · paga até ${time.format(pensionEnd)} · saída conservadora ${money(position.resaleEstimate)} · líquido projetado ${money(position.projectedNet)}.${Date.now() > pensionEnd && position.status === 'simulated-open' ? ' A diária simulada terminou; nenhuma extensão foi lançada.' : ''}`);
      if (position.status === 'simulated-open') {
        const label = add(block, 'label', '', 'Preço de revenda hipotético (não observado)');
        const input = document.createElement('input'); input.type = 'number'; input.min = '1'; input.value = String(Math.round(position.resaleEstimate || 1));
        label.appendChild(input);
        const button = add(block, 'button', 'secondary', 'Encerrar cenário (não realizado)');
        button.addEventListener('click', () => closePosition(position.id, Math.floor(Number(input.value))));
        if (LocalState.latestUndoableManual(state)?.position.id === position.id) {
          const undo = add(block, 'button', 'secondary', 'Desfazer último cenário manual');
          undo.addEventListener('click', () => undoLatestManualScenario(position.id));
        }
      } else {
        add(block, 'div', 'small', `Saída simulada ${money(position.closePrice)} · resultado hipotético ${money(position.closeNet)}; não realizado.`);
      }
    }
  }

  function render() {
    if (!host?.isConnected || !shadowRoot) return;
    const shadow = shadowRoot;
    shadow.querySelector('#wallet').textContent = money(state.virtualCoins);
    renderPositions();
    if (lastScan.at) {
      const snapshotAge = Date.now() - lastScan.at;
      badge.title = `Rotom Desk · ${lastScan.signals} sinais · ${age(snapshotAge)}`;
    }
  }

  function refreshPanels() {
    if (!lightweight || !painting()) return;
    lastAutoRenderKey = '';
    renderGlobalStatus();
    renderAutoStatus();
  }

  function renderGlobalStatus() {
    if (!painting()) return;
    const node = shadowRoot?.querySelector('#global-status');
    if (!node) return;
    const s = globalCollectorStatus || {};
    const last = s.lastSuccessAt ? `última resposta ${time.format(s.lastSuccessAt)}` : 'sem resposta confirmada ainda';
    const where = s.current && s.current !== '—' ? ` · ${s.current}` : '';
    const detail = s.detail ? ` · ${s.detail}` : '';
    const coins = s.pagesByCurrency?.Coins || {};
    const gems = s.pagesByCurrency?.Gemas || {};
    const pageProgress = `pág. Coins ${num.format(coins.completed || 0)}/${coins.total || '?'} · Gemas ${num.format(gems.completed || 0)}/${gems.total || '?'}`;
    node.textContent = `${s.state || 'inicializando'} · ${last} · ${num.format(s.ids || 0)} IDs · ${num.format(s.species || 0)} espécies · ${pageProgress} · ${num.format(s.itemIds || 0)} itens · ${num.format(s.errors || 0)} erros${where}${detail}`;
    const h = s.history || {}, historyNode = shadowRoot?.querySelector('#history-status');
    const show=(id,value)=>{shadowRoot.querySelector('#'+id).textContent=value};
    show('pi-ads',num.format(s.ids||0));show('pi-sales',num.format(h.records||0));
    show('pi-types',num.format(h.pokemonCount||0)+' Pokémon · '+num.format(h.itemCount||0)+' itens');
    show('pi-time',h.lastSuccessAt?'Última atualização · '+time.format(h.lastSuccessAt):'Aguardando vendas concluídas');
    show('pi-health',!s.enabled?'Coleta global pausada':!h.enabled?'Histórico pausado':(h.errors||h.gaps)?(h.errors||0)+' erros · '+(h.gaps||0)+' lacunas':s.state||'Conectando…');
    const recent=shadowRoot.querySelector('#recent');
    recent.replaceChildren();
    const unitPrice=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
    for(const r of h.recent||[]){
      const line=add(recent,'div','line');
      const name=add(line,'span','',r.name+(r.kind==='item'?' × '+num.format(r.quantity):''));
      name.title=time.format(r.at)+' · Total '+num.format(r.gross)+' '+(r.currency||'Coins');
      add(line,'b','',unitPrice.format(r.unitPrice)+' '+(r.currency||'Coins'));
    }
    if(!recent.childElementCount)add(recent,'p','small','Aguardando a primeira venda pública.');
    if (historyNode) historyNode.textContent = `Vendas ${h.enabled ? 'ativa' : 'pausada'} · ${num.format(h.records || 0)} registros · ${num.format(h.pages || 0)} páginas · Páginas Pokémon/itens · Coins ${h.pageByType?.pokemon||0}/${h.pageByType?.item||0} · Gemas ${h.pageByType?.pokemonOrb||0}/${h.pageByType?.itemOrb||0} · sem ID ${h.rowsWithoutId || 0} · duplicadas ${h.duplicates || 0} · lacunas ${h.gaps || 0} · erros ${h.errors || 0} · ${((h.bytes || 0) / 1048576).toFixed(1)} MB · última ${h.lastSuccessAt ? time.format(h.lastSuccessAt) : '—'}`;
  }

  async function exportSales() {
    const rows = await GlobalCollector?.exportHistoryRows?.() || [];
    const header = ['id_venda_publico','metodo_deduplicacao','data','tipo','moeda','preco_total','quantidade','quantidade_inferida','preco_unitario','pokemon_json','item_id','item_nome'];
    const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [header, ...rows.map(r => [r.saleId || '', r.dedupMethod || '', time.format(r.at), r.kind,
      r.currency, r.gross, r.quantity, r.quantityInferred, r.unitPrice,
      r.pokemon ? JSON.stringify(r.pokemon) : '', r.itemId || '', r.itemName || ''])];
    const csv = lines.map(row => row.map(quote).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'rotom-desk-vendas.csv';
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderAutoStatus() {
    const node = shadowRoot?.querySelector('#auto-sim-status');
    if (!node || !autoSnapshot) return;
    const a=autoSnapshot;
    const mini = shadowRoot.getElementById('pi-mini');
    const label = a.enabled?(a.candidates?a.candidates+' disputa(s)':a.inventory+' pos.'):'Pausa';
    if (mini && mini.textContent!==label) mini.textContent=label;
    if (!painting()) return;
    const renderKey = JSON.stringify([autoSnapshot.enabled, autoSnapshot.itemsEnabled, autoSnapshot.wallet,
      autoSnapshot.reserved, autoSnapshot.candidates, autoSnapshot.itemCandidates, autoSnapshot.inventory,
      autoSnapshot.itemInventory, autoSnapshot.realizedProfit, autoSnapshot.projectedProfit,
      autoSnapshot.options, autoSnapshot.draws, autoSnapshot.positions.map(p => [p.id,p.status,p.resalePrice,p.partial,p.ahead])]);
    if (renderKey === lastAutoRenderKey) return;
    lastAutoRenderKey = renderKey;
    const show=(id,value)=>{const el=shadowRoot.querySelector('#'+id);if(el)el.textContent=value;return el};
    renderTrials();
    show('auto-mode',(a.enabled?'Ativa':'Pausada')+' · '+Math.round(a.options.roiTarget*100)+'% mín.');
    show('auto-balance',money(a.wallet));
    node.textContent='Em reserva · '+money(a.reserved);
    const est=a.projectedProfit;
    for(const [key,v] of [['pi-real',a.realizedProfit],['pi-est',est]]){
      show(key,(v>0?'+':'')+num.format(v)).className=v>0?'good':v<0?'bad':'';
    }
    const kinds=(all,n)=> (all-n)+' Pokémon · '+n+' '+(n===1?'item':'itens');
    show('pi-bids',kinds(a.candidates,a.itemCandidates));
    show('pi-stock',kinds(a.inventory,a.itemInventory));
    const draws=a.draws,last=draws?.last;
    const tally=show('auto-draws',draws?.total?draws.won+' de '+draws.total+' ganhos':'Sem sorteios');
    tally.title='Sorteios nos últimos 200 eventos da carteira. Compras diretas ficam de fora.';
    show('auto-last-draw',last?(last.item?'Item':'Pokémon')+' · '+(last.won?'ganhou':'perdeu')+
      ' entre '+last.participants+' participantes simulados · '+time.format(last.at):
      a.enabled?'Aguardando uma disputa virtual.':'Simulação pausada nos ajustes.');
    const check = shadowRoot.querySelector('#auto-sim-enabled'); if (check) check.checked = autoSnapshot.enabled;
    const itemCheck = shadowRoot.querySelector('#items-sim-enabled'); if (itemCheck) itemCheck.checked = autoSnapshot.itemsEnabled;
    const participants = shadowRoot.querySelector('#auto-participants'); if (participants) participants.value = autoSnapshot.options.participants;
    const itemUnits = shadowRoot.querySelector('#auto-item-units'); if (itemUnits) itemUnits.value = autoSnapshot.options.itemUnits;
      const roi = shadowRoot.querySelector('#auto-roi'); if (roi) roi.value = Number(autoSnapshot.options.roiTarget ?? .15).toFixed(2);
    const list = shadowRoot.querySelector('#auto-positions');
    if (list) {
      list.replaceChildren();
      for (const p of autoSnapshot.positions.slice(-8).reverse()) {
        const isItem=p.kind==='item',sold=p.status==='sold-virtual';
        const row=add(list,'div','position'),line=add(row,'div','line');
        add(line,'b','',isItem?p.itemName+' × '+p.quantity:p.species);
        const net=sold?p.realizedNet:p.projectedNet;
        add(line,'strong',net<0?'bad':net>0?'good':'',(net>0?'+':'')+num.format(net));
        const cost=isItem?p.purchaseTotal:p.purchasePrice+p.pensionPaid;
        const state=sold?'Vendida':p.status==='expired-inventory'?'Pensão vencida':'Em estoque';
        add(row,'div','small',state+' · Custo '+num.format(cost)+' · '+(sold?'Venda ':'Ref. ')+num.format(p.resalePrice));
        if (!sold && p.ahead>0) add(row,'small','',num.format(p.ahead)+' un. na fila estimada');
        if (!sold && !isItem && !p.query) add(row,'small','', 'Sem ficha comparável para simular a saída.');
        if(p.conditionalZ||p.partial)add(row,'small','',p.partial?'Parte do lote':'Z-Move não informado');
      }
      if (!autoSnapshot.positions.length) add(list, 'p', 'small', 'Sem posições automáticas ainda.');
    }
  }

  function addOpportunityCard(parent, candidate) {
    const { offer, result } = candidate;
    const item = add(parent, 'div', 'listing');
    const left = add(item, 'div', '', `${offer.species} Nv ${num.format(offer.level)} · P${offer.power} · N ${decimal.format(offer.note)} · Q ${decimal.format(offer.quality)}`);
    left.title = `${offer.iv} IV total · ID local ${offer.listingId}`;
    add(item, 'strong', result.valid && result.projectedNet > 0 ? 'good' : 'bad', money(offer.price));
    const prior = state.sightings[offer.listingId];
    const retainedUntil = offer.retainedUntil || prior?.retainedUntil || null;
    const retention = retainedUntil > Date.now()
      ? `Retido; libera em ~${Math.ceil((retainedUntil - Date.now()) / 1000)} s.`
      : retainedUntil ? 'Último relógio de retenção expirou; disponibilidade não confirmada.'
        : offer.retentionKnown ? 'Retenção observada expirada; disponibilidade não confirmada.'
        : 'Retenção não indicada no cartão.';
    add(item, 'small', '', `ID ${offer.listingId} · ${retention} · ${result.valid ? `${result.n} semelhantes; ${result.confidence} confiança; líquido ${money(result.projectedNet)}.` : result.reasons[0]}`);
    if (result.valid && result.projectedNet > 0) {
      const alreadySimulated = state.positions.some(position => position.listingId === offer.listingId);
      const button = add(item, 'button', alreadySimulated ? 'secondary' : 'action',
        alreadySimulated ? 'Anúncio já simulado' : 'Simular');
      button.disabled = alreadySimulated;
      button.addEventListener('click', () => setStatus(simulateBuy(candidate.query, result, offer.listingId)));
    }
  }

  function visibleMarketList() {
    const list = document.querySelector('#cm-lista');
    if (!list || document.visibilityState !== 'visible' || !list.getClientRects().length) return null;
    return list;
  }

  function refreshContext() {
    const list = visibleMarketList();
    if (!storageHealthy) return { ok: false, reason: 'Armazenamento local indisponível; coleta pausada.' };
    if (!list) return { ok: false, reason: 'Mercado/vitrine fechada ou aba fora de foco visível.' };
    if (!document.querySelector('.cm-moedas-filtro [data-moeda-filtro="gold"].on')) {
      return { ok: false, reason: 'A moeda Coins não está selecionada de forma verificável.' };
    }
    if (document.querySelector('#cm-meus.on, #cm-favoritos-atalho.on, #cm-favoritos.on, #cm-mutes.on')) {
      return { ok: false, reason: 'A aba atual não é a vitrine pública do Mercado.' };
    }
    if (list.classList.contains('cm-lista-leilao') || list.classList.contains('cm-lista-itens')) {
      return { ok: false, reason: 'A lista aberta não é de Pokémon individuais.' };
    }
    if (document.querySelector('#cm-agregar.on')) return { ok: false, reason: 'A vitrine está agregada por espécie; abra os anúncios individuais.' };
    const identified = RefreshControl.identify(document);
    if (!identified.ok) return { ok: false, reason: `${identified.reason} Atualização pausada.` };
    const nativeButton = identified.button;
    if (identified.disabled) {
      return { ok: false, reason: 'Botão nativo em espera/carregamento; coleta pausada até liberar.' };
    }
    if (!lastScan.count || lastScan.unknownCurrency || lastScan.gems || lastScan.incomplete
      || lastScan.missingId || lastScan.parserErrors || !lastScan.cards
      || lastScan.count !== lastScan.cards) {
      return { ok: false, reason: 'A leitura atual não confirmou cartões Coins completos; coleta pausada.' };
    }
    return { ok: true, list, nativeButton };
  }

  function marketFingerprint(offers) {
    return offers.map(offer => [offer.listingId, offer.price, offer.species, offer.level,
      offer.power, offer.iv, offer.note, offer.quality, offer.shiny ? 1 : 0,
      offer.zMove ? 1 : 0, offer.aoeTm ? 1 : 0, offer.refinement].join('|')).sort().join('\n');
  }

  function scheduleScan(delay = 450) {
    if (scanTimer) return;
    scanTimer = setTimeout(() => { scanTimer = 0; scanMarket(); }, delay);
  }

  function watchMarketRoot() {
    if (rootObserver || !document.body) return;
    rootObserver = new MutationObserver(() => {
      // Chat and combat mutate the page continuously. Once attached, the
      // list observer handles market updates without checking page layout.
      if (watchedList?.isConnected) return;
      if (document.getElementById('cm-lista')) scheduleScan(80);
    });
    rootObserver.observe(document.body, { childList: true, subtree: true });
  }

  function attachListObserver() {
    const list = visibleMarketList();
    if (list === watchedList) return;
    observer?.disconnect(); observer = null; watchedList = list;
    if (!list) return;
    observer = new MutationObserver(records => {
      const now = Date.now();
      let relevant = false;
      for (const record of records) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (target?.closest?.('.cm-retencao')) continue;
        if (record.type === 'childList' && record.target === list) lastListRenderAt = now;
        if (record.target === list || target?.closest?.('.cm-card')) relevant = true;
      }
      if (!relevant) return;
      scheduleScan();
    });
    observer.observe(list, { childList: true, subtree: true, characterData: true, attributes: true });
  }

  function scanMarket({ allowAutomaticRefresh = true } = {}) {
    if (!model || !index || panel?.classList.contains('hidden')) return;
    attachListObserver();
    const list = visibleMarketList();
    if (!list) {
      opportunitiesNode.textContent = 'Vitrine fechada. Abra Comunidade → Pokémon → Coins para observar ofertas.';
      lastScan = { at: Date.now(), count: 0, signals: 0, milliseconds: 0,
        cards: 0, missingId: 0, incomplete: 0, gems: 0, unknownCurrency: 0, parserErrors: 0 };
      if (refreshButton) refreshButton.disabled = true;
      if (pendingRefresh) {
        pendingRefresh = null;
        setRefreshStatus('Refresh cancelado: a vitrine saiu de foco antes da confirmação.');
      }
      if (continuousEnabled) setRefreshStatus('Coleta pausada: mercado/vitrine fechado ou documento sem visibilidade.');
      render();
      return;
    }
    const started = performance.now();
    const totalCards = list.querySelectorAll('.cm-card').length;
    const allCards = [...list.querySelectorAll('.cm-card.poke')].slice(0, 100);
    const cards = allCards.filter(card => !card.classList.contains('cm-card-especie')
      && !card.classList.contains('cm-card-selecao') && !card.classList.contains('leilao')
      && !card.classList.contains('cm-fechado'));
    const diagnostics = { cards: cards.length, nonPokemonCards: Math.max(0, totalCards - allCards.length), missingId: 0, incomplete: 0,
      gems: 0, unknownCurrency: 0, parserErrors: 0, excluded: allCards.length - cards.length };
    const parsed = [];
    for (const card of cards) {
      try {
        const offer = Parser.parseCard(card);
        if (!offer) {
          const idNode = card.querySelector('.cm-fav[data-fav]');
          if (!idNode || !String(idNode.getAttribute('data-fav') ?? idNode.dataset?.fav ?? '').trim()) diagnostics.missingId += 1;
          else diagnostics.incomplete += 1;
          continue;
        }
        if (!offer.complete) diagnostics.incomplete += 1;
        if (offer.currency === 'Gemas') diagnostics.gems += 1;
        else if (offer.currency !== 'Coins') diagnostics.unknownCurrency += 1;
        parsed.push(offer);
      } catch { diagnostics.parserErrors += 1; }
    }
    const coinsOffers = parsed.filter(offer => offer.currency === 'Coins' && offer.complete);
    const now = Date.now();
    const fingerprint = marketFingerprint(coinsOffers);
    let refreshConfirmed = false;
    if (pendingRefresh) {
      const dataChanged = fingerprint !== pendingRefresh.before;
      const listRebuilt = lastListRenderAt >= pendingRefresh.requestedAt;
      if ((dataChanged || listRebuilt) && coinsOffers.length > 0) {
        refreshConfirmed = true;
        refreshOutcome = dataChanged
          ? 'Refresh nativo confirmado: dados dos anúncios mudaram.'
          : 'Vitrine re-renderizada pelo jogo; dados dos anúncios iguais nesta leitura.';
        pendingRefresh = null;
      } else if (now - pendingRefresh.requestedAt > 15000) {
        refreshOutcome = 'Sem atualização de dados observável após o pedido; DOM permaneceu parado.';
        pendingRefresh = null;
      }
      setRefreshStatus(refreshOutcome);
    }
    const changedSinceScan = fingerprint !== lastScanFingerprint;
    const passiveDue = now - lastPassiveCaptureAt >= 60000;
    if (changedSinceScan || passiveDue || refreshConfirmed) {
      try {
        recordOffers(coinsOffers, now, refreshConfirmed);
        lastPassiveCaptureAt = now;
      }
      catch {
        storageHealthy = false;
        continuousEnabled = false;
        if (shadowRoot?.querySelector('#continuous')) shadowRoot.querySelector('#continuous').checked = false;
        setStatus('Falha ao gravar observações locais; coleta contínua pausada.');
        setRefreshStatus('Coleta pausada: falha ao gravar a observação local.');
      }
    }
    lastScanFingerprint = fingerprint;
    const candidates = coinsOffers.map(offer => evaluateOffer(offer, coinsOffers, now))
      .sort((a, b) => (b.result?.projectedNet ?? -Infinity) - (a.result?.projectedNet ?? -Infinity));
    const signals = candidates.filter(item => item.result?.valid && item.result.projectedNet > 0);
    lastScan = { at: now, count: coinsOffers.length, signals: signals.length,
      milliseconds: performance.now() - started, ...diagnostics };
    const safeCoinView = diagnostics.cards > 0 && coinsOffers.length === diagnostics.cards
      && diagnostics.gems === 0 && diagnostics.unknownCurrency === 0
      && diagnostics.incomplete === 0 && diagnostics.missingId === 0 && diagnostics.parserErrors === 0;
    if (refreshButton) refreshButton.disabled = globalCollectionEnabled || !safeCoinView || !refreshContext().ok
      || now - lastRefreshAt < 60000;
    opportunitiesNode.replaceChildren();
    add(opportunitiesNode, 'p', '', `${coinsOffers.length} cartões Coins completos · ${diagnostics.cards} individuais · snapshot da página atual · ${signals.length} líquidos positivos · ${lastScan.milliseconds.toFixed(1)} ms.`);
    add(opportunitiesNode, 'p', 'small', `Descartes: sem ID ${diagnostics.missingId} · incompletos ${diagnostics.incomplete} · Gemas ${diagnostics.gems} · moeda incerta ${diagnostics.unknownCurrency} · erro isolado ${diagnostics.parserErrors} · grade/seletor/fechado ${diagnostics.excluded} · cartões não Pokémon ${diagnostics.nonPokemonCards}.`);
    add(opportunitiesNode, 'p', 'small', 'Cartão ausente em próxima leitura significa “não visível”; nunca é tratado como venda. ID de anúncio deduplica observações e cenários.');
    const top = candidates.slice(0, 8);
    if (!top.length) add(opportunitiesNode, 'p', '', diagnostics.cards === 0
      ? 'Não encontrei cartões individuais nesta montagem. Aguarde a carga, abra uma espécie e tente novamente.'
      : 'Nenhum anúncio completo em Coins para avaliar; confira os descartes acima e os filtros/moeda atuais.');
    for (const candidate of top) addOpportunityCard(opportunitiesNode, candidate);
    render();
    if (continuousEnabled && allowAutomaticRefresh) maybeContinuousRefresh();
  }

  function maybeContinuousRefresh() {
    if (!config.enabled || panel?.classList.contains('hidden') || document.visibilityState !== 'visible') return;
    const context = refreshContext();
    if (!continuousEnabled) return;
    if (!context.ok) { setRefreshStatus(`Coleta pausada: ${context.reason}`); return; }
    const wait = 60000 - (Date.now() - lastRefreshAt);
    if (wait > 0) { setRefreshStatus(`Coleta ativa; próximo refresh em ~${Math.ceil(wait / 1000)} s.`); return; }
    performNativeRefresh(context);
  }

  function performNativeRefresh(context) {
    const now = Date.now();
    if (!context?.ok || now - lastRefreshAt < 60000) return false;
    const button = context.nativeButton;
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return false;
    lastListRenderAt = 0;
    pendingRefresh = { requestedAt: now, before: lastScanFingerprint };
    lastRefreshAt = now;
    button.click();
    if (refreshButton) refreshButton.disabled = true;
    setRefreshStatus('Refresh nativo solicitado; aguardando mudança observável da vitrine.');
    return true;
  }

  function requestNativeRefresh() {
    if (globalCollectionEnabled) { setRefreshStatus('Refresh manual indisponível enquanto a coleta global estiver ligada; isso evita pedidos concorrentes.'); return; }
    scanMarket({ allowAutomaticRefresh: false });
    const context = refreshContext();
    if (!context.ok) { setRefreshStatus(`Atualização indisponível: ${context.reason}`); return; }
    if (!performNativeRefresh(context)) setRefreshStatus('Aguarde pelo menos 60 segundos entre leituras.');
  }

  function simulateManual() {
    const query = manualQuery();
    if (!manualEvaluation) return setStatus('Carregue a base local primeiro.');
    const result = simulateBuy(query, manualEvaluation, null);
    setStatus(result);
  }

  async function exportLog() {
    const marketRows = await GlobalCollector?.exportRows?.() || [];
    const autoRows = await autoEngine?.exportRows?.() || [];
    const exportedIds = new Set(marketRows.map(row => String(row.listingId)));
    const supplementalRows = Object.values(state.sightings || {}).filter(row => !exportedIds.has(String(row.listingId))).map(row => ({
      listingId: row.listingId, kind: 'pokemon', currency: 'Coins',
      firstPrice: row.firstPrice ?? row.priceChanges?.[0]?.from ?? row.price,
      lastPrice: row.lastPrice ?? row.priceChanges?.at?.(-1)?.to ?? row.price, price: row.price,
      firstSeenAt: row.firstSeenAt, lastSeenAt: row.lastSeenAt, seenCount: row.seenCount,
      species: row.species, level: row.level, power: row.power, iv: row.iv, note: row.note, quality: row.quality,
      shiny: row.shiny, zMove: row.zMove, aoeTm: row.aoeTm, refinement: row.refinement,
      individualIVs: row.individualIVs, priceChanges: row.priceChanges,
    }));
    const allMarketRows = [...marketRows, ...supplementalRows];
    const header = ['tipo_registro','id_anuncio','classe','moeda','preco_inicial','preco_ultimo','primeira_observacao','ultima_observacao','leituras','especie','species_id','nivel','potencia','iv_total','ivs_individuais_json','nota','qualidade','atributos_basicos_completos','extras_conhecidos','shiny','z_move','tm_elemental','tm_aoe','refino','item_id','nome_item','quantidade','categoria','mudancas_preco_json','estado_observado'];
    const eventCsvRow = (e, kind) => {
      const row = Array(30).fill('');
      row[0] = kind; row[1] = e.listingId || ''; row[2] = e.type || ''; row[3] = 'Coins';
      row[5] = e.salePrice ?? e.purchasePrice ?? e.price ?? e.proceeds ?? e.purchaseTotal ?? '';
      row[6] = e.at ? time.format(e.at) : ''; row[7] = row[6]; row[9] = e.species || '';
      row[24] = e.itemId || ''; row[25] = e.itemName || ''; row[26] = e.quantity ?? '';
      row[27] = e.category || ''; row[29] = JSON.stringify({ ...e, virtual: true }); return row;
    };
    const eventRows = [...(state.events || []).map(e => eventCsvRow(e, 'evento_simulacao')),
      ...autoRows.map(e => eventCsvRow(e, 'simulacao_automatica'))];
    const lines = [header, ...allMarketRows.map(r => [
      'oferta_publica', r.listingId, r.kind, r.currency, r.firstPrice ?? '', r.lastPrice ?? r.price ?? '',
      r.firstSeenAt ? time.format(r.firstSeenAt) : '', r.lastSeenAt ? time.format(r.lastSeenAt) : '', r.seenCount || 0,
      r.pokemon?.species || r.species || '', r.pokemon?.speciesId || '', r.pokemon?.level || r.level || '',
      r.pokemon?.power || r.power || '', r.pokemon?.ivTotal || r.iv || '', JSON.stringify(r.pokemon?.individualIVs || ''),
      r.pokemon?.note || r.note || '', r.pokemon?.quality || r.quality || '', r.pokemon?.attributesComplete ?? '', r.pokemon?.extrasKnown ?? '',
      r.pokemon?.shiny ?? r.shiny ?? '', r.pokemon?.zMove ?? r.zMove ?? '', r.pokemon?.tmElemental || '',
      r.pokemon?.aoeTm ?? r.aoeTm ?? '', r.pokemon?.refinement ?? r.refinement ?? '',
      r.itemId || '', r.itemName || '', r.quantity || '', r.category || '', JSON.stringify(LocalState.priceChangeHistory(r)), r.observedState || '',
    ]), ...eventRows];
    const csv = lines.map(row => row.map(value => `"${esc(value).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'rotom-desk-observacoes.csv';
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const Trials=globalThis.__RotomTrials;
  const tape=Trials.createTape();
  let trialEngines=[], trialRows=[], trialError='', lastTrialPaint='';
  function trialStatus() {
    const data=GlobalCollector?.status();
    if (!autoSnapshot?.enabled) return 'Simulação pausada em Ajustes.';
    if (!data?.enabled || !data.history?.enabled) return 'Ative anúncios e vendas em Coleta para comparar.';
    return '';
  }
  function renderTrials() {
    if (lightweight && !showingTrials()) return;
    const $=id=>shadowRoot?.getElementById(id);
    if (!$('trial-rank') || !trialRows.length) return;
    const status=location.hostname==='pokeidle.io' ? trialError || trialStatus() : 'Demonstração local · resultados fictícios.';
    const started=trialRows[0].startedAt;
    const elapsed=started ? Math.max(0,Date.now()-started) : 0;
    const checkpoint=trialRows.every(r=>r.week);
    const week=checkpoint && $('trial-period').value==='week';
    $('trial-period').hidden=!checkpoint;
    const rows=week?trialRows.map(r=>r.week):trialRows;
    const hours=Math.floor(elapsed/3600000);
    $('trial-age').textContent=started ? (week?'7 dias':Math.floor(hours/24)+' d '+hours%24+' h '+Math.floor(elapsed/60000)%60+' min'):'Aguardando ofertas';
    $('trial-progress').value=Math.min(100,elapsed*100/(7*Core.DAY));
    $('trial-note').textContent=status || (started?'Início em '+time.format(started)+' · '+(checkpoint?'Semana registrada':'Comparação em '+time.format(started+7*Core.DAY)):'Começa na próxima leitura em Coins.');
    const selected=Number($('trial-select').value);
    const stamp=JSON.stringify([rows,selected,week],(k,v)=>k==='elapsed'?undefined:v);
    if(stamp===lastTrialPaint)return;
    lastTrialPaint=stamp;
    const signed=n=>(n>0?'+':'')+num.format(n);
    const metric=n=>n==null?'—':signed(n);
    const tone=n=>n>0?'good':n<0?'bad':'';
    const body=$('trial-rank');
    body.replaceChildren();
    const rank=rows.map((r,i)=>({...r,i})).sort((a,b)=>b.profit-a.profit || a.i-b.i);
    for(const r of rank){
      const tr=add(body,'tr','');
      add(tr,'th','',Trials.strategies[r.i].label);
      add(tr,'td',tone(r.profit),signed(r.profit));
      add(tr,'td',tone(r.perHour),metric(r.perHour));
      add(tr,'td','',r.sold+'/'+r.buys);
    }
    const best=rank[0];
    $('trial-lead').textContent=!rows.some(r=>r.sold)?'Sem revendas ainda':best.profit===rank[1].profit?
      'Empate no lucro líquido':'Maior lucro · '+Trials.strategies[best.i].label;
    const r=rows[selected];
    const stats=$('trial-stats');
    stats.replaceChildren();
    for(const [text,value] of [
      ['Saldo disponível',num.format(r.available)],['Em reserva',num.format(r.reserved)],
      ['Capital em estoque',num.format(r.invested)],['Revendas / compras',r.sellRate==null?'—':r.sellRate+'%'],
      ['Tempo médio até vender',r.holdMinutes==null?'—':num.format(r.holdMinutes)+' min'],
      ['Revendas com prejuízo',r.losses+' · '+signed(r.lossCoins)+' Coins']
    ]){
      add(stats,'dt','',text);add(stats,'dd','',value);
    }
  }
  function updateTrialRows(values){
    if(values.length===4)trialRows=values.map((row,i)=>row??trialRows[i]);
    renderTrials();
  }
  function failTrial(){
    trialError='Falha ao registrar o teste. Confira o armazenamento local.';
    renderTrials();
  }
  function runTrials(method,...args){
    return Promise.all(trialEngines.map(engine=>engine[method](...args))).then(updateTrialRows).catch(failTrial);
  }
  async function acceptSales(rows,now){
    const added=tape.add(rows,now);
    if(!added.length || !autoSnapshot?.enabled)return;
    const main=autoEngine.settle(added,now).then(s=>{autoSnapshot=s;renderAutoStatus();});
    await Promise.all([main,runTrials('settle',added,now)]);
  }

  // The collector already deduplicates sales. Keep the derived index in memory only.
  let stoneCache = null;
  async function getStoneSales() {
    const history=GlobalCollector?.status()?.history;
    if (!history?.records) return new Map();
    const revision=[history.records,history.itemCount,history.lastSuccessAt].join('/');
    if (stoneCache?.revision===revision) return stoneCache.index;
    const index=GlobalCollector.exportHistoryRows().then(rows=>globalThis.__RotomStones.indexSales(rows));
    stoneCache={revision,index};
    try {return await index;}
    catch(error){if(stoneCache?.index===index)stoneCache=null;throw error;}
  }

  async function replayStones() {
    const button=shadowRoot.querySelector('#stone-run'), out=shadowRoot.querySelector('#stone-results');
    button.disabled=true;
    out.textContent='Conferindo as vendas conhecidas em cada reserva…';
    try {
      const report=await autoEngine.replayStones();
      const amount=n=>(n>0?'+':'')+num.format(n);
      out.replaceChildren();
      const add=(tag,text)=>{
        const line=document.createElement(tag);
        line.textContent=text;
        out.append(line);
      };
      if (!report.rows.length) { add('p','Ainda não há reservas de pedras no histórico.'); return; }
      add('b',report.blocked+' compras que o filtro teria bloqueado');
      add('p','Diferença projetada no estoque · '+amount(report.projectedDelta)+' Coins');
      add('p','Diferença nas revendas concluídas · '+amount(report.realizedDelta)+' Coins');
      for (const r of report.rows.slice(-12).reverse()) {
        add('strong',r.itemName+' · '+num.format(r.cost)+' Coins');
        add('p',time.format(r.at)+' · '+r.count+' vendas · '+r.reason+
          (r.limit!=null?' · teto '+num.format(r.limit):'')+
          (r.net==null?' · sem posição':' · '+(r.sold?'realizado ':'projetado ')+amount(r.net)));
      }
      if (report.rows.length>12) add('p','Exibindo as 12 últimas de '+report.rows.length+' reservas.');
    } catch { out.textContent='Falha ao ler o histórico local. Tente novamente.'; }
    finally { button.disabled=false; }
  }

  async function init() {
    const savedCfg = await storageGet('feiraLab:config');
    config = { enabled: savedCfg['feiraLab:config']?.enabled !== false };
    await loadState();
    await loadArtifacts();
    autoEngine = AutoSim.createEngine({ Core, model, sales, salesIndex:index, compact:lightweight, getStoneSales, storage: {
      get: key => storageGet(key), set: value => storageSet(value),
    } });
    autoSnapshot = await autoEngine.load();
    const {participants,itemUnits}=autoSnapshot.options;
    trialEngines=Trials.strategies.map(strategy=>AutoSim.createEngine({Core,model,sales,salesIndex:index,strategy,tape,getStoneSales,
      options:{participants,itemUnits},storage:{get:storageGet,set:storageSet}}));
    await runTrials('load');
    await runTrials('setEnabled',autoSnapshot.enabled);
    await runTrials('setItemsEnabled',autoSnapshot.itemsEnabled);
    await runTrials('configure',{participants,itemUnits});
    addUI();
    window.addEventListener('feira-lab:collector-sales',event=>{
      void acceptSales(event.detail.rows,event.detail.observedAt).catch(failTrial);
    });
    try {
      const prior=await GlobalCollector.exportHistoryRows();
      await acceptSales(prior,Date.now());
    } catch { failTrial(); }
    window.addEventListener('feira-lab:collector-observations', event => {
      if (!autoEngine || !event.detail?.rows) return;
      const at=event.detail.observedAt || Date.now();
      if(!trialStatus())void runTrials('observe',event.detail.rows,at);
      void autoEngine.observe(event.detail.rows, at)
        .then(snapshot => { autoSnapshot = snapshot; renderAutoStatus(); })
        .catch(() => setStatus('Falha ao salvar a simulação automática local.'));
    });
    setInterval(() => {
      if (!autoEngine) return;
      const now=Date.now();
      if(autoSnapshot.enabled)void runTrials('tick',now,lightweight && !showingTrials());
      void autoEngine.tick(now,lightweight && !painting()).then(snapshot => {
        if (snapshot) { autoSnapshot = snapshot; renderAutoStatus(); }
      })
        .catch(() => {});
    }, 1000);
    setInterval(() => {
      if (!panel?.classList.contains('hidden') && document.visibilityState === 'visible') {
        watchMarketRoot(); attachListObserver(); scanMarket();
      } else {
        observer?.disconnect(); watchedList = null;
        rootObserver?.disconnect(); rootObserver = null;
      }
    }, 5000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !panel?.classList.contains('hidden')) {
        refreshPanels();
        watchMarketRoot(); attachListObserver(); scheduleScan(0);
      } else {
        observer?.disconnect(); watchedList = null;
        rootObserver?.disconnect(); rootObserver = null;
      }
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[STORAGE_KEY]?.newValue) {
      const old = state;
      const saved = changes[STORAGE_KEY].newValue;
      if (saved !== old) state = { virtualCoins: saved.virtualCoins, sightings: saved.sightings || {},
        positions: saved.positions || [], events: saved.events || [] };
      render();
    }
    if (changes['feiraLab:config']) {
      config = { enabled: changes['feiraLab:config'].newValue?.enabled !== false };
      if (!config.enabled) {
        continuousEnabled = false;
        pendingRefresh = null;
        observer?.disconnect(); observer = null; watchedList = null;
        rootObserver?.disconnect(); rootObserver = null;
      }
      addUI();
    }
    if (changes['feiraLab:continuous']) {
      // Legacy preference is forcibly kept off; v0.2.0 uses the dedicated global collector.
      if (changes['feiraLab:continuous'].newValue === true) void storageSet({ 'feiraLab:continuous': false });
      continuousEnabled = false;
    }
  });

  void init().catch(() => setStatus('Não foi possível iniciar a extensão local.'));
})();
