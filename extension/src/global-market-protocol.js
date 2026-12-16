'use strict';

globalThis.__FeiraLabMarketProtocol = (() => {
  const currencies = new Set(['gold', 'orb']);
  const integer = value => value == null || value === '' ? null
    : Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : null;
  const positive = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const text = (value, max = 80) => typeof value === 'string' && value.trim()
    ? value.trim().slice(0, max) : null;

  // O jogo também envia lotes como "502× Earth Stone" sem qtd no histórico.
  // Preservar a impressão original para reconhecer uma venda já indexada em 0.4.
  function normalizeSale(row) {
    if (row?.kind !== 'item' || !row.itemName) return row;
    const match=/^\s*(\d{1,3}(?:\.\d{3})+|\d+)\s*[×xX]\s*(\S.*)$/.exec(row.itemName);
    if(!match) return row;
    const count=positive(match[1].replaceAll('.',''));
    if(!count || !row.quantityInferred && row.quantity!==count) return row;
    return {...row,itemName:match[2].trim(),quantity:count,unitPrice:row.gross/count,
      quantitySource:row.quantityInferred?'nome':'qtd'};
  }
  function validTask(task) {
    if (!task || typeof task !== 'object') return false;
    if (task.kind === 'pokemon-page') return currencies.has(task.currency)
      && integer(task.page) !== null && task.page <= 100000
      && (task.order === undefined || task.order === 'price' && task.page === 0 && task.probe === true);
    if (task.kind === 'items-catalog') return true;
    if (task.kind === 'item-page') return positive(task.itemId) !== null && currencies.has(task.currency);
    if (task.kind === 'history-page') return ['pokemon','item'].includes(task.type)
      && currencies.has(task.currency) && integer(task.page) !== null && task.page <= 100000
      && Number.isSafeInteger(task.seq) && task.seq < 0;
    return false;
  }

  function buildRequest(task) {
    if (!validTask(task)) return null;
    let read;
    if (task.kind === 'pokemon-page') {
      read = {
        t: 'market.listar', tipo: 'pokemon', moeda: task.currency, busca: '', ordem: task.order === 'price' ? 'menor_preco' : 'recentes',
        criterios: [], elementos: [], tiposUnidos: true, categoria: '',
        soShiny: false, soP5: false, soMega: false, soLendario: false,
        soTmElemental: false, soTmAoe: false, semOutland: false,
        pagina: task.page, especieId: 0,
      };
    } else if (task.kind === 'items-catalog') {
      read = { t: 'market.itens', elementos: [], categoria: '' };
    } else {
      if (task.kind === 'history-page') return { t: 'market.historicoGlobal', pagina: task.page,
        seq: task.seq, tipo: task.type, moeda: task.currency };
      read = { t: 'market.item', itemId: Number(task.itemId), moeda: task.currency };
    }
    return { t: 'market.atualizar', pedidos: [read] };
  }

  function matchesResponse(task, response) {
    if (!validTask(task) || !response || typeof response !== 'object') return false;
    if (task.kind === 'pokemon-page') {
      if (response.ordem && response.ordem !== (task.order === 'price' ? 'menor_preco' : 'recentes')) return false;
      const unit = currencyLabel(response.moeda ?? response.moedaId);
      return response.aba === 'vitrine' && Number(response.pagina) === Number(task.page)
        && (!['Coins', 'Gemas'].includes(unit) || unit === currencyLabel(task.currency));
    }
    if (task.kind === 'items-catalog') return response.aba === 'itens' && response.resumo
      && typeof response.resumo === 'object' && !Array.isArray(response.resumo);
    if (task.kind === 'history-page') return response.aba === 'historicoGlobal'
      && Number(response.pagina) === Number(task.page) && Number(response.seq) === Number(task.seq);
    return response.aba === 'item' && Number(response.itemId) === Number(task.itemId)
      && response.moeda === task.currency;
  }

  function currencyLabel(value) {
    if (value === 'gold' || value === 'Coins' || value === 'coins') return 'Coins';
    if (value === 'orb' || value === 'Gemas' || value === 'gems') return 'Gemas';
    return text(value, 20) || 'Desconhecida';
  }

  function nextHistoryPage(state, type) {
    state.pages ||= { pokemon: 0, item: 0 };
    state.started ||= { pokemon: false, item: false };
    state.recheckNext ||= { pokemon: false, item: false };
    if (!state.started[type]) {
      state.started[type] = true; state.pages[type] = Math.max(1, Number(state.pages[type]) || 1);
      return { page: 0, recheck: false };
    }
    if (state.recheckNext[type]) {
      state.recheckNext[type] = false; return { page: 0, recheck: true };
    }
    const page = Number(state.pages[type]) || 1;
    state.recheckNext[type] = true;
    return { page, recheck: false };
  }

  function safeIVs(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const allowed = new Set(['hp', 'atk', 'def', 'spatk', 'spdef', 'speed', 'spd']);
    const out = {};
    for (const [key, raw] of Object.entries(value)) {
      const normalized = key.toLowerCase().replace(/[^a-z]/g, '');
      const numeric = integer(raw);
      const canonical = normalized === 'spd' ? 'speed' : normalized;
      if (allowed.has(normalized) && numeric !== null && numeric <= 32) out[canonical] = numeric;
    }
    return Object.keys(out).length ? out : null;
  }

  function sanitizeLine(row, fallbackCurrency, forcedKind = null) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
    const id = text(String(row.id ?? row.anuncioId ?? ''), 24);
    const price = positive(row.preco ?? row.valorUnitario);
    const kind = forcedKind === 'item' ? 'item'
      : forcedKind === 'pokemon' ? 'pokemon'
        : row.tipo === 'pokemon' || row.ficha ? 'pokemon' : 'item';
    if (!id || price === null) return null;
    const currency = currencyLabel(row.moeda ?? row.moedaId ?? fallbackCurrency);
    const out = {
      listingId: id, kind, currency, price,
      quantity: positive(row.qtd ?? row.quantidade) ?? 1,
      quantityKnown: positive(row.qtd ?? row.quantidade) !== null,
      retainedUntil: positive(row.compravelEm) ?? null,
      observedState: text(row.estado, 20) ?? (kind === 'pokemon' ? 'aberto' : 'desconhecido'),
      stateExplicit: typeof row.estado === 'string' && Boolean(row.estado.trim()),
    };
    if (row.meu === true || row.proprio === true) out.own = true;
    if (kind === 'pokemon') {
      if (row.leilao || row.ficha?.leilao) out.auction = true;
      const ficha = row.ficha && typeof row.ficha === 'object' ? row.ficha : {};
      const ivs = safeIVs(ficha.ivs);
      const directIv = integer(ficha.iv ?? ficha.ivTotal);
      const ivTotal = directIv ?? (ivs && Object.keys(ivs).length === 6
        ? Object.values(ivs).reduce((sum, value) => sum + value, 0) : null);
      const noteRaw = ficha.nota ?? row.nota;
      const note = noteRaw == null || noteRaw === '' ? null : Number.isFinite(Number(noteRaw)) ? Number(noteRaw) : null;
      const qualityRaw = ficha.quality ?? ficha.qualidade;
      const quality = qualityRaw == null || qualityRaw === '' ? null : Number.isFinite(Number(qualityRaw)) ? Number(qualityRaw) : null;
      const shinyRaw = ficha.shiny;
      const zRaw = ficha.zMove ?? ficha.z_move;
      const aoeRaw = ficha.tmAoe ?? ficha.tm_aoe;
      const refinementRaw = ficha.refinoTotal ?? ficha.refino;
      const has = (...keys) => keys.some(key => Object.prototype.hasOwnProperty.call(ficha, key));
      const flagState = (value, present) => !present ? 'missing'
        : value === false || value === 0 || value === 'false' || value == null || value === '' ? 'none'
          : value === true || value === 1 || value === 'true' ? 'present' : 'malformed';
      const tmRaw = has('tmElemental') ? ficha.tmElemental : ficha.tm_elemental;
      const tmPresent = has('tmElemental', 'tm_elemental');
      const zState = [true, 1, 'true'].includes(zRaw) ? 'present'
        : typeof zRaw === 'string' && zRaw !== 'false' || typeof zRaw === 'number' && zRaw !== 0
          || typeof zRaw === 'boolean' && zRaw !== false ? 'malformed'
          : typeof tmRaw === 'string' && tmRaw.trim() ? 'present'
            : tmPresent && (tmRaw == null || tmRaw === '') ? 'none'
              : tmPresent ? 'malformed'
                : [false, 0, 'false'].includes(zRaw) ? 'none' : 'missing';
      const aoeState = flagState(aoeRaw, has('tmAoe', 'tm_aoe'));
      const refinementState = !has('refinoTotal', 'refino') ? 'missing'
        : refinementRaw == null || refinementRaw === '' ? 'none'
          : Number.isFinite(Number(refinementRaw)) && Number(refinementRaw) === 0 ? 'none'
            : Number.isFinite(Number(refinementRaw)) && Number(refinementRaw) > 0 ? 'present' : 'malformed';
      out.pokemon = {
        speciesId: positive(ficha.speciesId) ?? null,
        ...(typeof ficha.outland === 'boolean' ? { outland: ficha.outland } : {}),
        species: text(ficha.nome, 80),
        level: positive(ficha.level) ?? null,
        power: positive(ficha.potencia) ?? null,
        ivTotal, individualIVs: ivs, note,
        quality, shiny: typeof shinyRaw === 'boolean' ? shinyRaw : null,
        zMove: zState === 'present' ? true : zState === 'none' ? false : null,
        zState, tmElemental: typeof tmRaw === 'string' && tmRaw.trim() ? text(tmRaw, 30) : null,
        aoeTm: aoeState === 'present' ? true : aoeState === 'none' ? false : null,
        aoeState, shinyState: typeof shinyRaw === 'boolean' ? (shinyRaw ? 'present' : 'none') : 'missing',
        refinement: refinementRaw == null || refinementRaw === '' ? null
          : Number.isFinite(Number(refinementRaw)) ? Number(refinementRaw) : null,
        refinementState, extrasSchema: 1,
        extrasKnown: typeof shinyRaw === 'boolean' && zState !== 'missing' && zState !== 'malformed'
          && aoeState !== 'missing' && aoeState !== 'malformed'
          && refinementState !== 'missing' && refinementState !== 'malformed',
        attributesComplete: Boolean(text(ficha.nome, 80) && positive(ficha.level)
          && positive(ficha.potencia) && ivTotal !== null && note !== null && quality !== null),
      };
    } else {
      out.itemId = positive(row.itemId) ?? null;
      out.itemName = text(row.ficha?.nome ?? row.nome, 100);
      out.category = /^[a-z0-9_-]{1,40}$/i.test(String(row.categoria ?? '')) ? row.categoria : null;
    }
    return out;
  }

  function normalizeStoredItemRecord(record, task = null) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return record;
    const priorTask = /^item:(\d+):(gold|orb)$/.exec(String(record.lastTask || ''));
    const isItemTask = task?.kind === 'item-page' || priorTask;
    if (!isItemTask) return record;
    const itemId = positive(task?.kind === 'item-page' ? task.itemId : priorTask?.[1]);
    const currency = task?.kind === 'item-page' ? task.currency : priorTask?.[2];
    const normalized = {
      ...record,
      kind: 'item',
      itemId: itemId ?? positive(record.itemId),
      itemName: record.itemName || record.pokemon?.species || record.pokemon?.nome || null,
      currency: currencyLabel(currency ?? record.currency),
    };
    for (const field of ['pokemon','species','speciesId','level','power','iv','ivTotal','individualIVs',
      'note','quality','shiny','zMove','zState','aoeTm','aoeState','shinyState','tmElemental','refinement',
      'refinementState','extrasSchema','attributesComplete','extrasKnown']) {
      delete normalized[field];
    }
    return normalized;
  }

  function sanitizeResponse(task, response) {
    if (!matchesResponse(task, response)) return null;
    if (task.kind === 'items-catalog') {
      const itemIds = Object.keys(response.resumo).map(positive).filter(Boolean).sort((a, b) => a - b);
      // Summary probes are separate from the full catalog bootstrap. No
      // account, seller, quantity or listing identity belongs to this hint.
      if (task.summary === true) {
        const unit = v => typeof v === 'number' || typeof v === 'string' && /^[1-9]\d*$/.test(v) ? positive(v) : null;
        const minima = [];
        for (const itemId of itemIds.slice(0,10000)) {
          const r = response.resumo[itemId];
          const gold = unit(r?.minGold), orb = unit(r?.minOrb);
          if (gold || orb) minima.push({ itemId, gold, orb });
        }
        return { kind: 'items-catalog', minima };
      }
      const itemCurrencies = {};
      for (const itemId of itemIds) {
        const summary = response.resumo[itemId];
        if (!summary || typeof summary !== 'object') continue;
        itemCurrencies[itemId] = {
          gold: summary.minGold != null,
          orb: summary.minOrb != null,
        };
      }
      return { kind: 'items-catalog', itemIds, itemCurrencies };
    }
    if (task.kind === 'history-page') {
      const rows = Array.isArray(response.linhas) ? response.linhas.map(row => {
        if (!row || typeof row !== 'object' || row.tipo !== task.type) return null;
        if (row.leilao === true || row.ficha?.leilao === true) return null;
        const rowCurrency = row.moeda ?? row.moedaId ?? response.moeda ?? response.moedaId;
        const currency = currencyLabel(rowCurrency);
        if (currency !== currencyLabel(task.currency)) return null;
        const gross = positive(row.bruto);
        const quantityRaw = positive(row.qtd ?? row.quantidade);
        const quantity = quantityRaw ?? 1;
        const atRaw = Number(row.em);
        const parsedAt = Number.isFinite(atRaw) && atRaw > 0 ? atRaw : Date.parse(row.em);
        const at = Number.isFinite(parsedAt) && parsedAt > 0 ? (parsedAt < 1e12 ? parsedAt * 1000 : parsedAt) : null;
        if (!gross || !at) return null;
        const pokemon = task.type === 'pokemon' ? sanitizeHistoryPokemon(row.ficha) : null;
        const itemId = task.type === 'item' ? positive(row.itemId ?? row.ficha?.itemId) : null;
        const itemName = task.type === 'item' ? text(row.ficha?.nome ?? row.itemNome ?? row.nome ?? row.descricao, 100) : null;
        const rawSaleId = String(row.vendaId ?? row.idVenda ?? row.transacaoId ?? row.historicoId ?? '');
        const saleId = /^\d{1,32}$/.test(rawSaleId) ? rawSaleId : null;
        if (task.type === 'pokemon' && !pokemon || task.type === 'item' && !itemId && !itemName) return null;
        const safe = { saleId, dedupMethod: saleId ? 'id-publico' : 'composicao', at,
          kind: task.type, currency, gross, quantity, quantityInferred: quantityRaw === null,
          unitPrice: gross / quantity, pokemon, itemId, itemName };
        if (!saleId) safe.fingerprint = [safe.at,safe.kind,safe.gross,safe.quantity,safe.itemId,itemName,
          pokemon?.speciesId,pokemon?.species,pokemon?.level,pokemon?.power,pokemon?.ivTotal,pokemon?.note,pokemon?.quality].join('|');
        return normalizeSale(safe);
      }).filter(Boolean) : [];
      return { kind: 'history-page', type: task.type, currency: currencyLabel(task.currency), page: Number(task.page),
        seq: task.seq, rows, temMais: typeof response.temMais === 'boolean' ? response.temMais : null,
        rowCount: Array.isArray(response.linhas) ? response.linhas.length : 0,
        total: positive(response.total) ?? null, perPage: positive(response.porPagina) ?? null };
    }
    const fallbackCurrency = task.currency;
    const forcedKind = task.kind === 'item-page' ? 'item' : task.kind === 'pokemon-page' ? 'pokemon' : null;
    const lines = Array.isArray(response.linhas) ? response.linhas
      .map(row => sanitizeLine(row, fallbackCurrency, forcedKind)).filter(Boolean) : [];
    if (task.kind === 'item-page') return {
      kind: 'item-page', itemId: Number(task.itemId), currency: currencyLabel(task.currency),
      lines: lines.map(line => ({ ...line, itemId: line.itemId ?? Number(task.itemId) })),
    };
    const total = positive(response.total) ?? 0;
    const perPage = positive(response.porPagina) ?? 24;
    const pageCount = Math.max(1, Math.ceil(total / perPage));
    return { kind: 'pokemon-page', currency: currencyLabel(task.currency),
      page: Number(response.pagina), total, perPage, pageCount, lines };
  }

  function sanitizeHistoryPokemon(ficha) {
    if (!ficha || typeof ficha !== 'object') return null;
    const line=sanitizeLine({id:'history',preco:1,ficha},null,'pokemon').pokemon;
    const {speciesId,species,level,power,ivTotal,individualIVs,note,quality,shiny,
      zState,zMove,tmElemental,aoeTm,aoeState,refinement,refinementState}=line;
    const out={speciesId,species,level,power,ivTotal,individualIVs,note,quality,shiny,
      zState,zMove,tmElemental,tmAoe:aoeTm,aoeState,refinement,refinementState};
    return out.speciesId || out.species ? out : null;
  }

  return { normalizeSale, validTask, buildRequest, matchesResponse, sanitizeLine, sanitizeResponse, currencyLabel, normalizeStoredItemRecord, nextHistoryPage };
})();

if (typeof module !== 'undefined') module.exports = globalThis.__FeiraLabMarketProtocol;
