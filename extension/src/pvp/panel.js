(() => {
  'use strict';

  const { DAY, SAMPLE_INTERVAL, HISTORY_RETENTION, parseInteger, seasonEnd, record,
    calculate, normalizeMatches, summarizeMatches, mergeMatches, summarizeWindow, weekStart } = PvpMetrics;
  const format = new Intl.NumberFormat('pt-BR');
  const timestamp = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'
  });
  const cutoffPlace = 2000;
  const ageText = milliseconds => {
    const minutes = Math.max(0, Math.floor(milliseconds / 60000));
    return minutes < 60 ? minutes + ' min atrás'
      : Math.floor(minutes / 60) + ' h atrás';
  };
  const durationText = milliseconds => {
    const minutes = Math.max(0, Math.floor(milliseconds / 60000));
    return minutes < 60 ? minutes + ' min'
      : Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min';
  };
  const prefix = 'pvp-top2000:';
  const emptyHistory = () => ({ player: [], cutoff: [] });
  let state = emptyHistory();
  let activeKey = null;
  let loadVersion = 0;
  let search = null;
  let message = '';
  let lastTable = null;
  let lastTableSignature = '';
  let lastTableRead = 0;
  const TRACKER_REFRESH = 4 * 60000;
  const emptyMatches = () => ({ matches: [], gaps: [], coverageFrom: null, fetchedAt: null });
  const tracker = { nick: null, seasonStart: null, after: 0, report: null, fetched: null, error: false, history: emptyMatches() };

  const host = document.createElement('div');
  host.id = document.getElementById('pvp-top2000-panel') ? 'rotom-ranking' : 'pvp-top2000-panel';
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `
    <style>${PiTools.css}</style>
    <button id="toggle" type="button" aria-expanded="false"></button>
    <section id="ranking" class="panel" hidden aria-label="Top 2.000 PvP">
      <div class="head">Rotom Desk <small>PvP mensal</small><button id="close" aria-label="Fechar">×</button></div>
      <div class="inside">
        <div class="pair screen">
          <div data-sprite="pvp"><small>Seu PR mensal</small><b data-value="player">—</b></div>
          <div><small>Corte da vaga 2.000</small><b data-value="cutoff">—</b></div>
        </div>
        <progress id="progress" aria-label="Progresso até o corte" max="100" value="0"></progress>
        <div class="line"><span id="target">PR para ultrapassar o corte</span><strong data-value="gap">—</strong></div>
        <p class="small" id="pvp-top2000-source"></p>
        <button class="action" type="button" id="pvp-top2000-find">Localizar vaga 2.000</button>
        <p id="pvp-top2000-hint" class="small" role="status"></p>
        <h3>Ritmo necessário</h3>
        <dl><dt>PR/dia com corte fixo</dt><dd data-value="basePerDay">—</dd>
          <dt>PR/dia com a tendência atual</dt><dd data-value="projectedPerDay">—</dd>
          <dt id="pvp-top2000-player-period"></dt><dd data-value="player24h">—</dd>
          <dt id="pvp-top2000-cutoff-period"></dt><dd data-value="cutoff24h">—</dd></dl>
        <p class="small" id="pvp-top2000-deadline"></p>
        <p class="small">Ao expandir Partidas recentes, você consulta o Tracker do PokéIdle com seu apelido. O histórico fica neste perfil.</p>
        <details class="top2000-tracker">
          <summary id="pvp-top2000-recent">Partidas recentes</summary>
          <p class="small" id="pvp-top2000-tracker-note"></p>
          <p id="pvp-top2000-tracker-total"></p>
          <div id="pvp-top2000-windows"></div>
          <a id="pvp-top2000-tracker-link" target="_blank" rel="noopener noreferrer">Abrir Tracker oficial ↗</a>
        </details>
        <details><summary>Sobre o ranking</summary><p class="small" id="pvp-top2000-samples"></p>
          <p class="small">A meta usa o PR mensal. O painel lateral do jogo mostra a semana.</p></details>
      </div>
    </section>`;
  const find = root.querySelector('#pvp-top2000-find');
  const toggle = root.querySelector('#toggle'), panel = root.querySelector('#ranking');
  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded',String(open));
    if (open) void sample();
  }
  root.querySelector('.top2000-tracker').addEventListener('toggle',()=>void sample());
  toggle.addEventListener('click',()=>setOpen(panel.hidden));
  root.querySelector('#close').addEventListener('click',()=>setOpen(false));

  function gameMonthly() {
    return document.querySelector('#pvpm-corpo .pvpm-tabela');
  }

  function playerName() {
    const nick = document.querySelector('#tr-nick')?.textContent.trim();
    return nick && nick !== '—' ? nick : null;
  }

  // Each Hubzy account has its own extension session. Use the visible nickname when available.
  async function loadSeason(now) {
    const nick = playerName();
    if (!nick) {
      activeKey = null;
      state = emptyHistory();
      lastTable = null;
      lastTableSignature = '';
      lastTableRead = 0;
      Object.assign(tracker, { nick: null, seasonStart: null, report: null, fetched: null,
        error: false, history: emptyMatches() });
      return false;
    }
    const key = prefix + encodeURIComponent(nick.toLocaleLowerCase()) + ':' + seasonEnd(now);
    if (activeKey === key) return true;
    const version = ++loadVersion;
    const weekKey='pvp-top2000-tracker:' + encodeURIComponent(nick.toLocaleLowerCase()) + ':' + weekStart(now);
    await Promise.all([RotomHistory.restore(key),RotomHistory.restore(weekKey)]).catch(()=>{
      message='Histórico anterior indisponível. A coleta atual continua.';
    });
    const saved = await chrome.storage.local.get(key);
    if (version !== loadVersion) return false;
    const stored = saved[key] ?? emptyHistory();
    state = {
      player: Array.isArray(stored.player) ? stored.player : [],
      cutoff: Array.isArray(stored.cutoff) ? stored.cutoff : []
    };
    activeKey = key;
    lastTable = null;
    lastTableSignature = '';
    lastTableRead = 0;
    return true;
  }

  function readTable(table) {
    const rows = [...table.querySelectorAll('.pvpm-l[data-pvpm-pos]')].map(row => ({
      element: row,
      pos: parseInteger(row.dataset.pvpmPos),
      place: parseInteger(row.querySelector('.pvpm-l-num')?.textContent),
      points: parseInteger(row.querySelector('.pvpm-l-pts')?.textContent)
    }));
    // A player without eligibility can appear in the table without a numbered prize slot.
    return rows;
  }

  async function refreshTracker(now) {
    const nick = playerName();
    if (!nick || !root.querySelector(".top2000-tracker").open || panel.hidden || document.visibilityState !== 'visible') return;
    const seasonStart = weekStart(now);
    const key = 'pvp-top2000-tracker:' + encodeURIComponent(nick.toLocaleLowerCase()) + ':' + seasonStart;
    const changed = nick !== tracker.nick || seasonStart !== tracker.seasonStart;
    if (!changed && now < tracker.after) return;
    if (changed) {
      Object.assign(tracker, { nick, seasonStart, report: null, fetched: null, error: false, apiLimited: false, history: emptyMatches() });
    }
    tracker.after = now + TRACKER_REFRESH;
    try {
      if (changed) {
        const saved = await chrome.storage.local.get(key);
        if (tracker.nick !== nick) return;
        tracker.history = saved[key] ?? emptyMatches();
      }
      const url = new URL('/tracker/api/partidas', location.origin);
      url.searchParams.set('nick', nick);
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        signal: AbortSignal.timeout(8000)
      });
      if (tracker.nick !== nick) return;
      if (response.status === 429) tracker.after = now + 15 * 60000;
      if (!response.ok) throw new Error('Tracker indisponível');
      const data = await response.json();
      if (tracker.nick !== nick) return;
      if (String(data.nick).toLowerCase() !== nick.toLowerCase() || !Array.isArray(data.partidas)) {
        throw new Error('Resposta inesperada do Tracker');
      }
      const matches = normalizeMatches(data.partidas);
      const checkedAt = Date.now();
      const updated = mergeMatches(tracker.history, matches, checkedAt);
      await chrome.storage.local.set({ [key]: updated });
      if (tracker.nick !== nick) return;
      tracker.history = updated;
      tracker.report = summarizeMatches(matches.slice(-20));
      tracker.apiLimited = matches.length >= 20;
      tracker.fetched = checkedAt;
      tracker.error = false;
    } catch {
      if (tracker.nick === nick) tracker.error = true;
    }
    paintTracker();
  }

  function paintTracker() {
    const summary = root.querySelector('#pvp-top2000-recent');
    const note = root.querySelector('#pvp-top2000-tracker-note');
    const link = root.querySelector('#pvp-top2000-tracker-link');
    const total = root.querySelector('#pvp-top2000-tracker-total');
    const windows = root.querySelector('#pvp-top2000-windows');
    const nick = playerName();
    link.href = nick ? '/tracker/j/' + encodeURIComponent(nick) : '/tracker';
    const report = tracker.nick === nick ? tracker.report : null;
    const matches = tracker.nick === nick ? (tracker.history.matches || []) : [];
    const saved = summarizeMatches(matches);
    if (saved) {
      const sign = saved.pr > 0 ? '+' : '';
      total.textContent = 'Acumulado desde ' + timestamp.format(saved.firstMatch) + ' · '
        + saved.count + ' partidas · ' + saved.wins + 'V · ' + saved.losses + 'D · '
        + sign + format.format(saved.pr) + ' PR no histórico salvo.';
    } else {
      total.textContent = '';
    }
    const now = Date.now();
    const windowsToShow = [
      ['1h', 3600000],
      ['6h', 6 * 3600000],
      ['24h', DAY]
    ];
    windows.innerHTML = windowsToShow.map(([label, span]) => {
      const window = summarizeWindow(tracker.history, now, span);
      const sign = window.pr > 0 ? '+' : '';
      const sample = window.partial
        ? ' · parcial, cobertura ' + durationText(window.coveredMs)
        : ' · janela completa';
      return '<div class="top2000-window"><strong>' + label + '</strong><span>'
        + window.count + ' jogos · ' + window.wins + 'V/' + window.losses + 'D · '
        + sign + format.format(window.pr) + ' PR' + sample + '</span></div>';
    }).join('');
    if (!report) {
      summary.textContent = 'Partidas recentes · Tracker semanal';
      note.textContent = tracker.error ? 'Tracker indisponível. A próxima tentativa será automática.'
        : tracker.fetched ? 'O Tracker ainda não retornou partidas nesta temporada semanal.'
        : 'Consultando o histórico público…';
      return;
    }
    const sign = report.pr > 0 ? '+' : '';
    summary.textContent = 'Semana desde ' + timestamp.format(tracker.seasonStart) + ' · ' + report.count + (tracker.apiLimited ? '/20' : '') + ' partidas · ' + sign + format.format(report.pr) + ' PR';
    const span = report.minutes > 0 ? ' em ' + report.minutes + ' min' : '';
    note.textContent = report.wins + 'V · ' + report.losses + 'D' + span
      + '. Última partida em ' + timestamp.format(report.lastMatch)
      + ' de Brasília. Atualizado ' + (tracker.fetched ? ageText(now - tracker.fetched) : '—')
      + (tracker.apiLimited ? '. A resposta oficial contém no máximo as 20 mais recentes; as janelas marcam amostras parciais.' : '.')
      + (tracker.error ? ' O Tracker está temporariamente indisponível.' : '');
  }

  function paint(now) {
    const end = seasonEnd(now);
    const data = calculate(state, now, end);
    const values = {
      ...data, player: data.player?.value, cutoff: data.cutoff?.value,
      player24h: data.player24h, cutoff24h: data.cutoff24h
    };
    root.querySelector('#pvp-top2000-player-period').textContent = data.player24h !== null
      ? 'Seu ganho líquido em 24 h' : 'Seu ganho líquido em 24 h';
    root.querySelector('#pvp-top2000-cutoff-period').textContent = data.cutoff24h !== null
      ? 'Variação do corte em 24 h' : 'Variação do corte em 24 h';
    for (const field of root.querySelectorAll('[data-value]')) {
      const key = field.dataset.value;
      const value = values[key];
      const signed = key.endsWith('24h') && value > 0 ? '+' : '';
      field.textContent = value == null ? '—' : signed + format.format(value);
    }
    root.querySelector('#pvp-top2000-deadline').textContent = 'Fechamento em ' + timestamp.format(end) + ' de Brasília.';
    root.querySelector('#pi-mini').textContent=data.player ? format.format(data.player.value)+' PR' : 'Mensal';
    root.querySelector('#progress').value=data.cutoff?.value ? Math.min(100,100*(data.player?.value||0)/(data.cutoff.value+1)) : 0;
    root.querySelector('#target').textContent=data.gap===0 ? 'Acima do corte' : 'PR para ultrapassar o corte';
    const p = data.player ? 'Seu PR em ' + timestamp.format(data.player.at) : '';
    const c = data.cutoff ? 'Corte em ' + timestamp.format(data.cutoff.at) : '';
    const first = state.player[0] ? 'Coleta iniciada em ' + timestamp.format(state.player[0].at) : '';
    const age = data.player && data.cutoff
      ? 'Fonte: PvP Mensal · seu PR atualizado ' + ageText(now - data.player.at)
        + ' · corte atualizado ' + ageText(now - data.cutoff.at) + '.'
      : 'Fonte: PvP Mensal · aguardando dados da tabela mensal.';
    root.querySelector('#pvp-top2000-source').textContent = age;
    const partial = data.player24h === null && data.sessionGain !== null
      ? 'Amostra parcial: ' + format.format(data.sessionGain) + ' PR em '
        + durationText(data.player.at - state.player[0].at) + '; ainda sem janela completa de 24 h.'
      : data.player24h === null ? 'Ainda sem amostra completa de 24 h para seu PR.'
        : 'Leituras de 24 h comparadas com tolerância de ±20 min.';
    const trend = data.cutoff24h === null
      ? ' Ritmo com corte em alta aparece após leituras completas de 24 h.'
      : '';
    root.querySelector('#pvp-top2000-samples').textContent = [p, c, first, partial + trend]
      .filter(Boolean).join(' · ');
    const table = gameMonthly();
    find.disabled = !table;
    find.textContent = search ? 'Parar busca' : 'Localizar vaga 2.000';
    const stale = data.player && data.cutoff && !data.fresh;
    root.querySelector('#pvp-top2000-hint').textContent = stale
      ? 'Uma das leituras tem mais de 2 h. Atualize na tabela mensal.'
      : !playerName() ? 'Aguardando o nome do treinador para separar os dados por conta.'
      : message || (!table
        ? 'Abra o ranking mensal no PvP para atualizar os dados.'
        : 'O placar mensal é lido na tabela PvP Mensal; PR semanal do card lateral não entra nos cálculos.');
  }

  function stopSearch(text) {
    search = null;
    message = text;
  }

  function navigate(table, rows, now) {
    if (!search) return;
    const found = rows.find(row => row.place === cutoffPlace && row.points !== null);
    if (found) {
      found.element.scrollIntoView({ block: 'center', inline: 'nearest' });
      stopSearch('Vaga 2.000 localizada. Deixe esta página aberta para atualizar o corte.');
      return;
    }
    if (now > search.deadline || search.visited.size >= 45) {
      stopSearch('Busca interrompida. Abra uma página mais próxima da vaga 2.000 e tente de novo.');
      return;
    }
    const current = Number(table.querySelector('[data-pvpm-pag][aria-current="page"]')?.dataset.pvpmPag);
    if (!Number.isInteger(current) || !rows.length || current === search.lastPage) return;
    search.visited.add(current);
    const places = rows.filter(row => row.place !== null).map(row => row.place);
    const firstRaw = rows[0].pos;
    const target = places.length && Math.min(...places) > cutoffPlace
      ? current - 1
      : !places.length && firstRaw > cutoffPlace ? current - 1 : Math.max(19, current + 1);
    const options = [...table.querySelectorAll('button[data-pvpm-pag]:not(:disabled)')]
      .map(button => ({ button, page: Number(button.dataset.pvpmPag) }))
      .filter(option => Number.isInteger(option.page) && !search.visited.has(option.page)
        && (target < current ? option.page < current : option.page > current))
      .sort((a, b) => Math.abs(a.page - target) - Math.abs(b.page - target));
    if (!options.length) {
      stopSearch('A vaga 2.000 ainda não apareceu nas páginas disponíveis.');
      return;
    }
    search.lastPage = current;
    message = 'Buscando a vaga premiada 2.000 · página ' + (options[0].page + 1);
    options[0].button.click();
  }

  async function tick() {
    const now = Date.now();
    if (!await loadSeason(now)) {
      if (!host.isConnected && document.body) PiTools.mount(host,root,'pvp','PvP','Rotom Desk · Top 2.000 PvP');
      paint(now);
      paintTracker();
      return;
    }
    if (!host.isConnected && document.body) PiTools.mount(host,root,'pvp','PvP','Rotom Desk · Top 2.000 PvP');
    void refreshTracker(now);
    const table = gameMonthly();
    if (!table) {
      lastTable = null;
      lastTableSignature = '';
      if (search) stopSearch('');
      paint(now);
      return;
    }

    const rows = readTable(table);
    const player = parseInteger(document.querySelector('#pvpm-corpo .pvpm-eu-bloco:nth-child(2) b')?.textContent);
    const cutoff = rows.find(row => row.place === cutoffPlace)?.points ?? null;
    const nick = playerName() || '';
    const signature = [nick.toLocaleLowerCase(), player, cutoff].join('|');
    if (signature !== lastTableSignature || now - lastTableRead >= SAMPLE_INTERVAL) {
      const nextPlayer = player === null ? state.player : record(state.player, player, now);
      const nextCutoff = cutoff === null ? state.cutoff : record(state.cutoff, cutoff, now);
      const changed = JSON.stringify(nextPlayer) !== JSON.stringify(state.player)
        || JSON.stringify(nextCutoff) !== JSON.stringify(state.cutoff);
      if (changed) {
        const next = { player: nextPlayer, cutoff: nextCutoff };
        await chrome.storage.local.set({ [activeKey]: next });
        state = next;
      }
      lastTable = table;
      lastTableSignature = signature;
      lastTableRead = now;
    }
    navigate(table, rows, now);
    paint(now);
  }

  let busy = false;
  async function sample() {
    if (busy) return;
    busy = true;
    try {
      await tick();
    } catch (error) {
      message = 'A leitura falhou. Recarregue a página para tentar novamente.';
      paint(Date.now());
      console.warn('Top 2000 PvP', error);
    } finally {
      busy = false;
    }
  }

  find.addEventListener('click', () => {
    if (search) {
      stopSearch('Busca pausada.');
      paint(Date.now());
      return;
    }
    if (!gameMonthly()) return;
    search = { visited: new Set(), deadline: Date.now() + 120000, lastPage: null };
    void sample();
  });

  if (document.querySelector('[data-rotom-tool=pvp]')) return;
  PiTools.mount(host,root,'pvp','PvP','Rotom Desk · Top 2.000 PvP');
  void sample();
  setInterval(sample, 2500);
})();
