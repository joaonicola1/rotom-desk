(() => {
  'use strict';
  if (window.__shinySwapMeter) return;
  window.__shinySwapMeter = true;

  const { BALLS, parseCount, start, observe, setPaused, activeMs, forecast, isSession } = ShinyMetrics;
  const number = new Intl.NumberFormat('pt-BR');
  const duration = milliseconds => {
    const minutes = Math.max(0, Math.floor(milliseconds / 60000));
    const hours = Math.floor(minutes / 60);
    return hours ? hours + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
  };
  let config = { selo:true, alertaEstoque:300, alertaBeast:10 };
  const weekly=WeeklyPanel.create();
  let loading=false;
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
      <style>${PiTools.css}${WeeklyPanel.css}
      table{width:100%;border-collapse:collapse;text-align:right;font-variant-numeric:tabular-nums}
      td,th{border-bottom:1px solid var(--edge);padding:6px 2px}
      th:first-child{text-align:left;color:var(--muted);font-weight:normal}
      td,thead th{color:var(--accent);font-weight:bold}
      #facts tr:last-child{background:var(--slot)}
      #facts tr:last-child td{color:#aef2b3}
      #alert-line{border-left:3px solid #f98873;padding-left:7px;font-weight:bold}
      #stop{margin-top:6px}
      .choices{display:flex;gap:8px;margin-bottom:6px}
      .choices label{flex:1;min-width:0;font-size:12px;color:var(--muted)}
      .choices select{font-size:13px;color:#fff4db}
      @media(max-width:380px){table{font-size:12px}}
      </style>
      <button class="pill" id="toggle" type="button" aria-expanded="false"></button>
      <section class="panel" id="card" hidden aria-label="Medição de bolas">
        <div class="head">Bolas <small>Rotom Desk</small><button id="close" aria-label="Fechar">×</button></div>
        <div class="inside">
          ${WeeklyPanel.markup}
          <div id="stock-panel">
          <div class="pair screen"><div data-sprite="ultra"><small>Ultra Ball</small><b id="ultra">—</b></div><div data-sprite="beast"><small>Beast Ball</small><b id="beast">—</b></div></div>
          <p id="state" class="small"></p>
          <p id="alert-line" class="bad" hidden></p>
          <div class="actions"><button class="action" id="measure">Iniciar medição</button><button id="pause" hidden>Pausar</button></div>
          <div id="plan" hidden><div data-switch></div>
            <div data-part="forecast">
            <div class="choices">
              <label>Ritmo de consumo<select id="window"><option value="0">Sessão</option><option value="15">Últimos 15 min</option><option value="60">Última hora</option></select></label>
              <label>Planejar estoque<select id="hours">${[1,2,4,8,10,12,24].map(h=>'<option value="'+h+'" '+(h===8?'selected':'')+'>'+h+' h</option>').join('')}</select></label>
            </div>
            <table aria-label="Previsão de estoque"><thead><tr><th>Previsão</th><th>Ultra</th><th>Beast</th></tr></thead><tbody id="facts"></tbody></table>
            <p class="note" id="basis"></p>
            </div>
          <details data-part="history" id="history" hidden open><summary>Totais da sessão</summary>
            <table aria-label="Movimentos da sessão"><thead><tr><th>Movimento</th><th>Ultra</th><th>Beast</th></tr></thead><tbody id="totals"></tbody></table>
            <p class="note" id="detail"></p><button id="stop">Encerrar medição</button>
          </details>
          </div><details><summary>Como é calculado?</summary><p class="note">A previsão considera apenas o tempo ativo e o gasto observado. A reposição sugerida cobre o período escolhido no ritmo atual, sem reserva. Pausas, página oculta e intervalos maiores que 15 s ficam fora do ritmo. Uma reposição simultânea pode esconder o gasto. Nenhuma compra é feita.</p></details>
          </div>
        </div>
      </section>`;
    pill = shadow.querySelector('#toggle');
    card = shadow.querySelector('#card');
    PiTools.sections(card.querySelector('#plan'),'Estoque de bolas',{forecast:['Previsão','ultra'],history:['Sessão','guia']});
    weekly.bind(card);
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
    shadow.getElementById('stop').addEventListener('click',()=>{if(session)toggleSession();});
    for (const id of ['hours','window']) shadow.getElementById(id).addEventListener('change',()=>{
      if (!session) return;
      session.hours=Number(shadow.getElementById('hours').value);
      session.period=Number(shadow.getElementById('window').value);
      void persist(true);
      render(readStock());
    });
    PiTools.mount(root,shadow,'bolas','Bolas','Rotom Desk · Bolas');
  }

  function accountStorageKey(name) {
    return 'shiny-swap-meter:v2:' + encodeURIComponent(name.toLocaleLowerCase());
  }

  async function selectAccount(name) {
    if (name === nick) return;
    const token = ++loadingToken;
    nick = name;
    void weekly.account(name);
    storageKey = name ? accountStorageKey(name) : null;
    session = null;
    manualStatus = '';
    loading=!!storageKey;
    lastWrite=0;
    lastSavedStock='';
    if (!storageKey) return;
    let saved;
    try { saved = await chrome.storage.local.get(storageKey); }
    catch { if (token===loadingToken) manualStatus='Falha ao carregar a sessão.'; return; }
    finally { if (token===loadingToken) loading=false; }
    if (token !== loadingToken) return;
    const value = saved[storageKey];
    if (isSession(value) && Date.now() - value.lastAt < 7 * 86400000) session = value;
    else if (value) manualStatus = 'Sessão expirada. Inicie uma nova medição.';
    ensureView();
    if (card) {
      card.querySelector('#hours').value=String([1,2,4,8,10,12,24].includes(session?.hours)?session.hours:8);
      card.querySelector('#window').value=String([15,60].includes(session?.period)?session.period:0);
      card.querySelector('#history').open=false;
    }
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
    if (loading || !nick || !stock) {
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
    session.hours=Number(card.querySelector('#hours').value);
    session.period=Number(card.querySelector('#window').value);
    card.querySelector('#history').open=false;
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

  const clock = new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
  const finishTime = (date,now) => {
    const days = Math.floor((date-10800000)/86400000)-Math.floor((now-10800000)/86400000);
    return clock.format(date)+(days?' +'+days+'d':'');
  };
  function render(stock) {
    ensureView();
    weekly.tick(stock);
    if (!root || !pill || !card) return;
    const now = Date.now(), $=id=>card.querySelector('#'+id);
    const limits = {Ultra:config.alertaEstoque,Beast:config.alertaBeast};
    const hours=Number($('hours').value), period=Number($('window').value);
    const live = stock && session && !session.paused && session.visible && document.visibilityState==='visible';
    const f = BALLS.map(name=>live ? forecast(session,name,stock[name],now,period,hours) : null);
    const low = BALLS.filter(name=>stock && stock[name]<=limits[name]);
    const short = f.findIndex(x=>x?.minutes!=null && x.minutes<30);
    const selected = low[0] || BALLS[short] || 'Ultra';
    const title = stock ? 'Ultra '+number.format(stock.Ultra)+' · Beast '+number.format(stock.Beast) : 'Aguardando saldos';
    pill.title = 'Rotom Desk · '+title;
    pill.setAttribute('aria-label','Bolas · '+title);
    pill.className = low.length?'pill low':short>=0?'pill warn':'pill';
    const badge=stock ? number.format(stock[selected])+' '+selected : 'Estoque';
    if (pill.querySelector('small').textContent!==badge) pill.querySelector('small').textContent=badge;
    if (card.hidden) return;
    for (const name of BALLS) {
      const value=stock?.[name] ?? session?.lastStock?.[name];
      const field=$(name.toLowerCase());
      field.textContent=value==null?'—':number.format(value);
      field.className=low.includes(name)?'bad':'';
    }
    $('alert-line').textContent = low.length ? 'Estoque baixo · '+low.join(' e ') : '';
    $('alert-line').hidden=!low.length;
    $('measure').hidden=!!session;
    $('measure').disabled=!nick || !stock || loading;
    $('stop').disabled=$('pause').disabled=!session || !stock || loading;
    $('pause').hidden=$('plan').hidden=$('history').hidden=!session;
    $('pause').textContent=session?.paused?'Retomar':'Pausar';
    $('state').textContent = !nick?'Aguardando treinador.':!stock?'Sem leitura atual. Exibindo o último estoque salvo.'
      : loading?'Carregando medição…':!session?manualStatus || 'Inicie a medição para estimar a duração do estoque.'
      : session.paused?'Medição pausada.':!live?'Medição em segundo plano · previsão suspensa.'
      : 'Medição ativa · '+duration(activeMs(session,now))+' · '+automationState();
    if (!session) return;
    const show=(id,rows)=>{
      const html=rows.map(([label,...values])=>'<tr><th scope="row">'+label+'</th>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('');
      const node=$(id);
      if (node.innerHTML!==html) node.innerHTML=html;
    };
    const map=fn=>f.map(x=>x?.rate!=null ? fn(x) : '—');
    const fmt=n=>number.format(Math.round(n*10)/10);
    show('facts',[
      ['Por hora',...map(x=>fmt(x.rate))],
      ['Autonomia',...map(x=>x.minutes>0 && x.minutes<1?'&lt; 1 min':duration(x.minutes*60000))],
      ['Acaba às',...map(x=>finishTime(x.until,now))],
      ['Repor para '+hours+' h',...map(x=>x.needed?'+'+number.format(x.needed):'OK')]
    ]);
    const ms=f[0]?.ms ?? 0;
    $('basis').textContent=!live?'Previsão suspensa até retomar as leituras.'
      : ms<180000?'Aguardando 3 min de medição ativa. A média da sessão inclui o histórico salvo.'
      : 'Base de '+duration(ms)+' ativos · horário de Brasília. Um traço indica que não houve consumo no período.';
    const row=(name,key)=>[name,...BALLS.map(k=>number.format(session[key][k]))];
    show('totals',[row('Inicial','initial'),row('Gasto','consumed'),row('Reposição','replenished'),row('Fora da medição','unattributedNet')]);
    $('detail').textContent='Início às '+clock.format(session.startedAt)+' · '+session.gaps+' interrupções acima de 15 s.';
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
