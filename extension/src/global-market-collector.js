(() => {
  'use strict';
  const NS = 'feira-lab:global:v1';
  const Scheduler = globalThis.__FeiraLabMarketScheduler;
  const Protocol = globalThis.__FeiraLabMarketProtocol;
  const RECORD_PREFIX = `${NS}:listing:`;
  const INDEX_KEY = `${NS}:index`;
  const PREF_KEY = 'feiraLab:global-enabled';
  const OLD_PREF_KEY = 'feiraLab:continuous';
  const HISTORY_PREF_KEY = 'feiraLab:history-enabled';
  const HISTORY_INDEX_KEY = 'feira-lab:history:v1:index';
  const HISTORY_RECORD_PREFIX = 'feira-lab:history:v1:sale:';
  const HISTORY_KEEP_MS = 30 * 86400000, HISTORY_MAX = 20000, HISTORY_MAX_BYTES = 20 * 1024 * 1024;
  const MIN_MS = 7000;
  const MAX_BACKOFF = 300000;
  const KEEP_MS = 7 * 86400000;
  const MAX_BYTES = 50 * 1024 * 1024;
  const api = chrome.storage.local;
  const cache = globalThis.RotomMarketCache?.create();
  // A missing callback must not leave the queue waiting indefinitely. A late
  // callback can settle only its own promise, never a later market request.
  function local(method, arg) {
    return new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(Error('Tempo esgotado ao acessar o cache.')), 30000);
      try {
        api[method](arg, value => {
          clearTimeout(deadline);
          const error = chrome.runtime.lastError;
          if (error) reject(Error(error.message));
          else resolve(value);
        });
      } catch (error) { clearTimeout(deadline); reject(error); }
    });
  }
  const get = keys => local('get', keys);
  const set = data => local('set', data);
  const remove = keys => local('remove', keys);
  const bytesInUse = async () => Number(await local('getBytesInUse', null)) || 0;
  const emit = (name, payload) => window.dispatchEvent(new CustomEvent(`feira-lab:collector-${name}`, { detail: payload }));
  const post = (name, payload) => window.dispatchEvent(new CustomEvent(`feira-lab:${name}`, { detail: JSON.stringify(payload) }));
  const stats = {
    enabled: false, state: 'inicializando', lastSuccessAt: null, ids: 0, species: 0,
    itemIds: 0, pages: 0, pagesByCurrency: {}, current: '—', errors: 0, detail: '', cycle: 0,
  };
  let index = { ids: [], species: {}, pages: {}, itemIds: [] };
  let history = { ids: [], pages: { pokemon: 0, item: 0 }, seq: 0, turns: 0,
    pagesRead: 0, errors: 0, gaps: 0, noId: 0, duplicates: 0, bytes: 0,
    lastSuccessAt: null, enabled: false, typeCursor: 0, started: { pokemon: false, item: false },
    recheckNext: { pokemon: false, item: false } };
  let task = null, timer = 0, failures = 0, busy = false, apiReady = false, itemQueue = [], idsSet = new Set();
  let enabled = false, modalWasOpen = false, saving = false, revision = 0;

  const rotateSniper = Scheduler.sniperRotation();
  const priority = globalThis.RotomMarketPriority?.create();
  let initialLoad = null, initialized = false, requestedAt = null;
  let responsesSincePrune = 0, lastPruneAt = 0, nextExpiryAt = 0;

  function publish() { stats.history = historySummary(); emit('status', { ...stats }); }
  function updatePageStats() {
    const gold = index.pages.gold || {};
    const orb = index.pages.orb || {};
    stats.pages = (gold.completed || 0) + (orb.completed || 0);
    stats.pagesByCurrency = {
      Coins: { completed: gold.completed || 0, total: gold.total || 0 },
      Gemas: { completed: orb.completed || 0, total: orb.total || 0 },
    };
  }
  function visibleMarketOpen() {
    return Boolean(document.querySelector('#modal:not(.hidden) .modal-caixa[data-modal="community"]'));
  }
  function visibleHistoryUI() {
    return Boolean(document.querySelector('.cm-folha:not(.hidden), #modal:not(.hidden) .modal-caixa[data-modal="community"]'));
  }
  function setState(state, detail = '') { stats.state = state; stats.detail = detail; publish(); }
  function schedule(delay = MIN_MS) {
    // While waiting for the bridge the timer belongs to the request deadline.
    if (!initialized || !enabled || busy) return;
    clearTimeout(timer);
    const current = revision;
    timer = setTimeout(() => runNext().catch(error => {
      if (current !== revision || !enabled || busy) return;
      stats.errors++;
      setState('pausada: gravação', error.message);
      schedule(30000);
    }), Math.max(MIN_MS, delay));
  }
  function taskKey(t) { return t.kind === 'pokemon-page' ? `${t.currency}:${t.page}${t.order === 'price' ? ':price' : ''}` : t.kind === 'items-catalog' && t.summary ? 'summary' : t.kind === 'item-page' ? `item:${t.itemId}:${t.currency}` : t.kind === 'history-page' ? `history:${t.currency}:${t.type}:${t.page}:${t.seq}` : t.kind; }
  function taskLabel(t) { return t.summary ? 'Menores preços dos itens' : t.order === 'price' ? 'Pokémon por preço · ' + Protocol.currencyLabel(t.currency) : t.kind === 'pokemon-page' ? `Pokémon ${t.currency}, página ${t.page + 1}` : t.kind === 'history-page' ? `Vendas ${t.type} · ${Protocol.currencyLabel(t.currency)}, página ${t.page + 1}` : t.kind === 'items-catalog' ? 'Catálogo de itens' : `Item ${t.itemId} ${t.currency}`; }
  // Keep legacy gold keys intact. Each feed has its own pagination and rechecks.
  const feedKey=(type,currency)=>currency==='orb'?type+'Orb':type;
  function historyTask(resumeTask) {
    const cursorBefore = { typeCursor: history.typeCursor, pages: { ...history.pages },
      started: { ...history.started }, recheckNext: { ...history.recheckNext } };
    const slot=history.typeCursor++ % 4;
    const type=slot%2?'item':'pokemon',currency=slot<2?'gold':'orb';
    const { page, recheck } = Protocol.nextHistoryPage(history, feedKey(type,currency));
    history.seq = Math.min(0, Number(history.seq) || 0) - 1;
    return { kind: 'history-page', type, currency, page, seq: history.seq, recheck, cursorBefore, resumeTask };
  }
  // Only Hubzy's public, indexed cache is disposable. Never clear storage or
  // touch account books, pending receipts, user preferences or authorizations.
  async function roomFor(bytes, batch) {
    const used = await bytesInUse();
    if (!cache || used + bytes < MAX_BYTES - 1048576 || bytes > MAX_BYTES) return used;
    const oldest = [], cutoff = Date.now() - globalThis.RotomMarketCache.windowMs;
    const species = new Map();
    for (let i = 0; i < index.ids.length; i += 500) {
      const keys = index.ids.slice(i,i+500).map(id => RECORD_PREFIX + id);
      const got = await get(keys);
      for (const key of keys) {
        const row = got[key], seen = Number(row?.lastSeenAt) || 0;
        const name = row?.pokemon?.species || row?.species || (row?.pokemon?.speciesId ? '#' + row.pokemon.speciesId : '');
        if (name) species.set(name,(species.get(name)||0)+1);
        if (!batch[key] && seen < cutoff) oldest.push({key,seen,name,size:row ? JSON.stringify(row).length + key.length : 0});
      }
    }
    let target = used + bytes - 42*1048576;
    const removeIds = new Set();
    for (const row of oldest.sort((a,b)=>a.seen-b.seen)) {
      if (target <= 0) break;
      removeIds.add(row.key.slice(RECORD_PREFIX.length));
      if (row.name) species.set(row.name,species.get(row.name)-1);
      target -= row.size;
    }
    if (removeIds.size) {
      const keys = [...removeIds].map(id => RECORD_PREFIX + id);
      for (let i = 0; i < keys.length; i += 500) await remove(keys.slice(i,i+500));
      index.ids = index.ids.filter(id => !removeIds.has(String(id)));
      for (const id of removeIds) { idsSet.delete(id); cache.put(id,null,Date.now()); }
      index.species = Object.fromEntries([...species].filter(([,n])=>n).map(([name])=>[name,true]));
      stats.ids = index.ids.length; stats.species = Object.keys(index.species).length;
      await saveIndex();
      return bytesInUse();
    }
    return used;
  }
  async function rotateSales() {
    const rows = [];
    for (let i=0;i<history.ids.length;i+=500) {
      const ids=history.ids.slice(i,i+500), got=await get(ids.map(id=>HISTORY_RECORD_PREFIX+id));
      for (const id of ids) {
        const row=got[HISTORY_RECORD_PREFIX+id];
        if (row) rows.push({id, at:Number(row.at)||0, kind:row.kind, bytes:new Blob([JSON.stringify(row)]).size});
      }
    }
    let bytes=0,items=0,cutoff=history.cutoff||0;
    const keep=new Set(), expired=[];
    for (const row of rows.sort((a,b)=>b.at-a.at)) {
      if (keep.size>=18000 || bytes+row.bytes>HISTORY_MAX_BYTES*0.85 || expired.length) {
        expired.push(HISTORY_RECORD_PREFIX+row.id); cutoff=Math.max(cutoff,row.at);
      } else {
        keep.add(row.id); bytes+=row.bytes; if(row.kind==='item')items++;
      }
    }
    if (expired.length) await remove(expired);
    cache.invalidate();
    Object.assign(history,{ids:history.ids.filter(id=>keep.has(id)),bytes,cutoff,itemCount:items,pokemonCount:keep.size-items});
    await set({[HISTORY_INDEX_KEY]:history});
  }
  async function storeSales(data) {
    if (cache && (history.ids.length+(data.rows?.length||0)>HISTORY_MAX ||
      history.bytes+new Blob([JSON.stringify(data.rows||[])]).size+65536>HISTORY_MAX_BYTES)) await rotateSales();
    const now = Date.now(), batch = {}, added = [], next = { ...history, recent:[...(history.recent||[])], ids: [...history.ids] };
    for (const sale of data.rows || []) {
      if (!sale.saleId && !sale.fingerprint) continue;
      if (history.cutoff && sale.at<=history.cutoff) continue;
      if(sale.currency!==data.currency||sale.kind!==data.type)continue;
      const identity = (sale.currency==='Gemas'?'orb:':'')+(sale.saleId ? `id:${sale.saleId}` : `fp:${sale.fingerprint}`);
      const key = HISTORY_RECORD_PREFIX + await digest(identity);
      const id = key.slice(HISTORY_RECORD_PREFIX.length);
      if (history.ids.includes(id) || added.includes(id)) { next.duplicates++; continue; }
      if (!sale.saleId) next.noId++;
      batch[key] = { ...sale, observedAt: now, source: 'tabela pública de preços', dedupMethod: sale.dedupMethod };
      const countKey = sale.kind==='item'?'itemCount':'pokemonCount';
      next[countKey]=(next[countKey]||0)+1;
      recentSale(next.recent,sale); added.push(id); next.ids.push(id);
    }
    const json = JSON.stringify(batch), bytes = new Blob([json]).size;
    const storageBytes = await roomFor(bytes,batch);
    if (next.ids.length > HISTORY_MAX || history.bytes + bytes > HISTORY_MAX_BYTES || storageBytes + bytes > MAX_BYTES)
      throw Error('Limite local do histórico de vendas atingido; exporte CSV para arquivar e retome após limpeza manual.');
    next.bytes += bytes; next.pagesRead++; next.lastSuccessAt = now;
    if (data.temMais == null) next.gaps++;
    await set({ ...batch, [HISTORY_INDEX_KEY]: next });
    next.enabled = history.enabled;
    history = next;
    const addedRows = Object.values(batch);
    cache?.append(addedRows.map(row => Protocol.normalizeSale(row)));
    emit('sales',{rows:addedRows,observedAt:now});
    stats.history = historySummary(); publish();
    if (history.pagesRead % 20 === 0) await pruneSales();
  }
  function recentSale(list, row) {
    const sale=Protocol.normalizeSale(row);
    if (list.length===6 && sale.at<=list[5].at) return;
    list.push({at:sale.at,currency:sale.currency,kind:sale.kind, name:sale.itemName || sale.pokemon?.species || 'Pokémon',
      quantity:sale.quantity, unitPrice:sale.unitPrice, gross:sale.gross});
    list.sort((a,b)=>b.at-a.at); list.length=Math.min(list.length,6);
  }
  async function countSales() {
    let itemCount=0,pokemonCount=0; const recent=[];
    for(let i=0;i<history.ids.length;i+=250){
      const got=await get(history.ids.slice(i,i+250).map(id=>HISTORY_RECORD_PREFIX+id));
      for(const row of Object.values(got)){
        if(row?.kind==='item')itemCount++;
        if(row)recentSale(recent,row);
        if(row?.kind==='pokemon')pokemonCount++;
      }
    }
    Object.assign(history,{itemCount,pokemonCount,recent});
  }
  async function pruneSales() {
    const cutoff = Date.now() - HISTORY_KEEP_MS, expired = [], keep = []; let keptBytes = 0;
    for (let at = 0; at < history.ids.length; at += 250) {
      const ids = history.ids.slice(at, at + 250), got = await get(ids.map(id => HISTORY_RECORD_PREFIX + id));
      for (const id of ids) {
        const row = got[HISTORY_RECORD_PREFIX + id];
        if (!row || Number(row.at) < cutoff) expired.push(id);
        else { keep.push(id); keptBytes += new Blob([JSON.stringify(row)]).size; }
      }
    }
    if (expired.length) await remove(expired.map(id => HISTORY_RECORD_PREFIX + id));
    if (expired.length) {
      cache?.invalidate();
      history.ids = keep; await countSales(); history.bytes = keptBytes;
      await set({ [HISTORY_INDEX_KEY]: history }); publish();
    }
  }
  async function digest(value) {
    try {
      const bytes = new TextEncoder().encode(value), hash = await crypto.subtle.digest('SHA-256', bytes);
      return [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2,'0')).join('');
    } catch { let h=2166136261; for (const c of value) h=Math.imul(h^c.charCodeAt(0),16777619); return (h>>>0).toString(16); }
  }
  function historySummary() { return { enabled: history.enabled, records: history.ids.length, recent: history.recent||[], itemCount: history.itemCount||0, pokemonCount: history.pokemonCount||0, pages: history.pagesRead,
    pageByType: { ...history.pages }, errors: history.errors, gaps: history.gaps, rowsWithoutId: history.noId,
    duplicates: history.duplicates, bytes: history.bytes, lastSuccessAt: history.lastSuccessAt }; }
  function nextRotatingGoldItem() {
    const ids = index.itemIds || [];
    if (!ids.length) return null;
    const position = (Number(index.itemCursor) || 0) % ids.length;
    const itemId = ids[position];
    index.itemCursor = (position + 1) % ids.length;
    return { kind: 'item-page', itemId, currency: 'gold', roundRobin: true };
  }
  function saveIndex() { return set({ [INDEX_KEY]: index }); }

  async function load() {
    const saved = await get([INDEX_KEY, PREF_KEY, OLD_PREF_KEY, HISTORY_PREF_KEY, HISTORY_INDEX_KEY, 'feira-lab:simulation:v1', 'feiraLab:config']);
    if (saved[HISTORY_INDEX_KEY] && Array.isArray(saved[HISTORY_INDEX_KEY].ids))
      history = { ...history, ...saved[HISTORY_INDEX_KEY], pages: { pokemon: 0, item: 0, ...saved[HISTORY_INDEX_KEY].pages } };
    if(history.itemCount+history.pokemonCount!==history.ids.length)await countSales();
    index = saved[INDEX_KEY] && Array.isArray(saved[INDEX_KEY].ids) ? saved[INDEX_KEY] : { ids: [], species: {}, pages: {}, itemIds: [] };
    index.species ||= {}; index.pages ||= {}; index.itemIds ||= []; index.queue ||= []; index.itemCounter ||= 0;
    // Preserve the 0.1.2 market history by indexing its already-local sightings; do not alter wallet/positions.
    const legacy = saved['feira-lab:simulation:v1']?.sightings || {};
    const add = {};
    const legacyEntries = Object.entries(legacy);
    const overlappingKeys = legacyEntries.map(([id]) => RECORD_PREFIX + id)
      .filter(key => index.ids.includes(key.slice(RECORD_PREFIX.length)));
    const overlapping = overlappingKeys.length ? await get(overlappingKeys) : {};
    for (const [id, old] of legacyEntries) {
      const key = RECORD_PREFIX + id;
      const prior = overlapping[key];
      const legacyChanges = Array.isArray(old.priceChanges) ? old.priceChanges : [];
      if (prior) {
        const existingChanges = Array.isArray(prior.priceChanges) ? prior.priceChanges : [];
        const mergedChanges = [...new Map([...existingChanges, ...legacyChanges]
          .map(change => [`${change.at}:${change.from}:${change.to}`, change])).values()]
          .sort((a, b) => (a.at || 0) - (b.at || 0));
        const oldIsEarlier = old.firstSeenAt && (!prior.firstSeenAt || old.firstSeenAt < prior.firstSeenAt);
        const oldIsLater = old.lastSeenAt && (!prior.lastSeenAt || old.lastSeenAt > prior.lastSeenAt);
        add[key] = {
          ...prior,
          firstPrice: oldIsEarlier ? (old.firstPrice ?? legacyChanges[0]?.from ?? old.price ?? prior.firstPrice ?? null)
            : (prior.firstPrice ?? old.firstPrice ?? legacyChanges[0]?.from ?? old.price ?? null),
          lastPrice: oldIsLater ? (old.lastPrice ?? legacyChanges.at(-1)?.to ?? old.price ?? prior.lastPrice ?? null)
            : (prior.lastPrice ?? old.lastPrice ?? legacyChanges.at(-1)?.to ?? old.price ?? null),
          priceChanges: mergedChanges,
          firstSeenAt: prior.firstSeenAt && old.firstSeenAt ? Math.min(prior.firstSeenAt, old.firstSeenAt)
            : prior.firstSeenAt || old.firstSeenAt || null,
          lastSeenAt: Math.max(prior.lastSeenAt || 0, old.lastSeenAt || 0) || null,
          seenCount: Math.max(prior.seenCount || 0, old.seenCount || 0),
        };
        continue;
      }
      const record = {
        listingId: String(id), kind: 'pokemon', currency: 'Coins', price: Number(old.price) || null,
        firstPrice: Number(old.firstPrice ?? legacyChanges[0]?.from ?? old.price) || null,
        lastPrice: Number(old.lastPrice ?? legacyChanges.at(-1)?.to ?? old.price) || null,
        priceChanges: legacyChanges,
        firstSeenAt: old.firstSeenAt || old.lastSeenAt || null, lastSeenAt: old.lastSeenAt || null,
        seenCount: old.seenCount || 1, species: old.species || null, level: old.level || null,
        power: old.power || null, iv: old.iv || null, note: old.note || null, quality: old.quality || null,
        shiny: Boolean(old.shiny), zMove: Boolean(old.zMove), aoeTm: Boolean(old.aoeTm), extrasKnown: false,
        refinement: old.refinement || 0, migrated: true,
      };
      if (!index.ids.includes(String(id))) index.ids.push(String(id));
      add[key] = record;
      if (record.species) index.species[record.species] = true;
    }
    if (Object.keys(add).length) await set(add);
    idsSet = new Set(index.ids.map(String));
    stats.ids = index.ids.length; stats.species = Object.keys(index.species).length;
    stats.itemIds = index.itemIds.length; updatePageStats();
    stats.lastSuccessAt = index.lastSuccessAt || null;
    enabled = saved['feiraLab:config']?.enabled !== false
      && (saved[PREF_KEY] === true || (saved[PREF_KEY] === undefined && saved[OLD_PREF_KEY] === true));
    // Before 1.1, an existing collector could persist its choice only in the index.
    // Do not infer opt-in from global listing collection or the mere presence of sales.
    const previousHistory = saved[HISTORY_INDEX_KEY];
    const restoreSales = saved[HISTORY_PREF_KEY] === undefined &&
      previousHistory?.enabled === true && Array.isArray(previousHistory.ids);
    history.enabled = saved[HISTORY_PREF_KEY] === true || restoreSales;
    if (restoreSales) await set({ [HISTORY_PREF_KEY]: true });
    stats.enabled = enabled;
    stats.history = historySummary();
    // Migrate old refresh preference to global reads and disable native-button polling to avoid competition.
    if (saved[PREF_KEY] === undefined && saved[OLD_PREF_KEY] === true) await set({ [PREF_KEY]: true, [OLD_PREF_KEY]: false });
    else if (saved[OLD_PREF_KEY] === true) await set({ [OLD_PREF_KEY]: false });
    await pruneIndex();
    publish();
    itemQueue = index.queue;
    if (!itemQueue.length && index.itemIds.length)
      itemQueue = index.itemIds.flatMap(itemId => [{ kind: 'item-page', itemId, currency: 'gold' }, { kind: 'item-page', itemId, currency: 'orb' }]);
    task = index.cursor || firstTask();
    updatePageStats();
    if (!index.warmupDone && !index.warmupStarted
      && !(task.kind === 'pokemon-page' && task.currency === 'gold')) {
      task = startWarmup(task);
      index.cursor = task;
      await saveIndex();
    }
    initialized = true;
    if (enabled) { setState('aguardando conexão'); schedule(MIN_MS); }
  }

  async function pruneIndex() {
    const now = Date.now(), cutoff = now - KEEP_MS;
    // Sightings can only extend a record's lifetime. New rows live a full week.
    // Avoid rereading the catalog every 50 pages when nothing can have expired.
    if (now < nextExpiryAt) {
      lastPruneAt = now; responsesSincePrune = 0;
      return;
    }
    let earliest = now + KEEP_MS;
    const expiredIds = new Set(), species = {};
    for (let at = 0; at < index.ids.length; at += 1000) {
      const keys = index.ids.slice(at, at + 1000).map(id => RECORD_PREFIX + id);
      const got = await get(keys);
      const expired = [], normalizedRecords = {};
      for (const [key, value] of Object.entries(got)) {
        const seen = Number(value?.lastSeenAt);
        if (!value || (seen > 0 && seen < cutoff)) {
          expired.push(key); expiredIds.add(key.slice(RECORD_PREFIX.length));
          continue;
        }
        if (seen > 0) earliest = Math.min(earliest, seen + KEEP_MS);
        const normalized = Protocol.normalizeStoredItemRecord(value);
        if (!initialized) cache?.put(key.slice(RECORD_PREFIX.length), normalized, now);
        if (normalized !== value) normalizedRecords[key] = normalized;
        if (normalized?.kind === 'pokemon') {
          const name = normalized.pokemon?.species || normalized.species
            || (normalized.pokemon?.speciesId ? `#${normalized.pokemon.speciesId}` : null);
          if (name) species[name] = true;
        }
      }
      if (expired.length) await remove(expired);
      if (Object.keys(normalizedRecords).length) await set(normalizedRecords);
    }
    if (expiredIds.size) {
      index.ids = index.ids.filter(id => !expiredIds.has(String(id)));
      for (const id of expiredIds) cache?.put(id, null, now);
    }
    nextExpiryAt = earliest;
    index.species = species; idsSet = new Set(index.ids.map(String));
    stats.ids = index.ids.length; stats.species = Object.keys(species).length;
    lastPruneAt = Date.now(); responsesSincePrune = 0;
    await saveIndex(); publish();
  }

  function firstTask() { return Scheduler.firstPokemonPage(); }
  function finishWarmup() {
    index.warmupDone = true; index.warmup = null;
    return index.mainCursor || firstTask();
  }
  function nextWarmupItem() {
    const warmup = index.warmup;
    for (const currency of ['gold', 'orb']) {
      if (warmup?.found[currency]) continue;
      const ids = warmup?.idsByCurrency?.[currency] || [];
      while (warmup && warmup.positions[currency] < ids.length) {
        const itemId = ids[warmup.positions[currency]++];
        return { kind: 'item-page', itemId, currency, warmup: true, phase: 'items' };
      }
    }
    return finishWarmup();
  }
  function stepWarmup(task, data, failed = false) {
    const warmup = index.warmup;
    if (!warmup) return firstTask();
    if (task.phase === 'gems') {
      if (!failed) {
        index.pages.orb = { completed: Math.max(index.pages.orb?.completed || 0, 1), total: data.pageCount, at: Date.now() };
        updatePageStats();
      }
      warmup.phase = 'catalog';
      return { kind: 'items-catalog', warmup: true, phase: 'catalog' };
    }
    if (task.phase === 'catalog') {
      if (failed) return finishWarmup();
      const unique = [...new Set(data.itemIds)];
      index.itemIds = unique; stats.itemIds = unique.length;
      itemQueue = unique.flatMap(itemId => [{ kind: 'item-page', itemId, currency: 'gold' }, { kind: 'item-page', itemId, currency: 'orb' }]);
      index.queue = itemQueue;
      const hints = data.itemCurrencies || {};
      const hasHints = Object.keys(hints).length > 0;
      warmup.phase = 'items';
      warmup.idsByCurrency = Object.fromEntries(['gold', 'orb'].map(currency => {
        const available = unique.filter(id => hints[id]?.[currency] === true);
        return [currency, (available.length ? available : hasHints ? [] : unique).slice(0, 10)];
      }));
      warmup.positions = { gold: 0, orb: 0 }; warmup.found = { gold: false, orb: false };
      return nextWarmupItem();
    }
    if (task.phase === 'items') {
      if (!failed && data.lines?.length) warmup.found[task.currency] = true;
      return nextWarmupItem();
    }
    return finishWarmup();
  }

  function startWarmup(mainCursor) {
    index.warmupStarted = true;
    index.mainCursor = mainCursor;
    index.warmup = { phase: 'gems' };
    return { kind: 'pokemon-page', currency: 'orb', page: 0, warmup: true, phase: 'gems' };
  }

  function skipFailedTask(failedTask) {
    if (failedTask.kind === 'history-page') {
      restoreHistoryCursor(failedTask);
      history.typeCursor++; // A failed feed must not block the other three.
      history.errors++; void set({ [HISTORY_INDEX_KEY]: history });
      return failedTask.resumeTask || firstTask();
    }
    if (failedTask.warmup) return stepWarmup(failedTask, null, true);
    if ((failedTask.kind === 'item-page' || failedTask.probe) && failedTask.resumeTask) return failedTask.resumeTask;
    if (failedTask.kind === 'pokemon-page' && failedTask.currency === 'orb') {
      // Defer the remainder of this currency segment until a later cycle so it cannot starve Coins.
      return { kind: 'items-catalog' };
    }
    if (failedTask.kind === 'items-catalog') return itemQueue.shift() || firstTask();
    if (failedTask.kind === 'item-page') return itemQueue.shift() || firstTask();
    return firstTask();
  }
  function restoreHistoryCursor(failedTask) {
    const before = failedTask?.cursorBefore;
    if (!before) return;
    history.typeCursor = before.typeCursor;
    history.pages = { ...before.pages }; history.started = { ...before.started };
    history.recheckNext = { ...before.recheckNext };
  }

  function nextTask(done, data) {
    if (done.kind === 'history-page') {
      const feed=feedKey(done.type,done.currency);
      const noMore = data.temMais === false || (data.temMais == null && data.rowCount === 0);
      if (done.recheck) {
        if (noMore) { history.pages[feed] = 0; history.started[feed] = false; }
      } else if (noMore) {
        history.pages[feed] = 0; history.started[feed] = false; history.recheckNext[feed] = false;
      } else history.pages[feed] = Number(done.page) + 1;
      history.pagesRead = Math.max(history.pagesRead, 0);
      const resume = done.resumeTask || firstTask();
      history.turns = 0;
      return resume;
    }
    if (done.priorityRead && done.resumeTask) return done.resumeTask;
    if (done.warmup) return stepWarmup(done, data);
    if (done.kind === 'pokemon-page') {
      const key = done.currency;
      index.pages[key] = { completed: Math.max(index.pages[key]?.completed || 0, done.page + 1), total: data.pageCount, at: Date.now() };
      updatePageStats();
      if (done.resumeItem) return itemQueue.shift() || firstTask();
      if (done.resumeTask) return done.resumeTask;
      if (done.resumeGems) return { kind: 'pokemon-page', currency: 'orb', page: done.resumePage };
      if (done.refreshPage) return { ...done, page: done.resumePage, resumePage: null, refreshPage: false };
      let next;
      if (done.page + 1 < data.pageCount) {
        const resumePage = done.page + 1;
        next = Scheduler.continuePokemonPages(key, resumePage);
      } else if (key === 'gold' || key === 'orb') next = Scheduler.afterPokemonPages(key);
      if (key === 'gold') {
        index.goldCursor = next;
        if (!index.warmupDone && !index.warmupStarted) return startWarmup(next);
        if ((done.page + 1) % 7 === 0 && index.itemIds.length) {
          const itemTask = nextRotatingGoldItem();
          if (itemTask) return { ...itemTask, resumeTask: next };
        }
      }
      if (key === 'orb' && (done.page + 1) % 7 === 0 && index.itemIds.length) {
        const itemTask = nextRotatingGoldItem();
        if (itemTask) return { ...itemTask, resumeTask: next };
      }
      return next || firstTask();
    }
    if (done.kind === 'items-catalog') {
      const setIds = new Set(data.itemIds); index.itemIds = [...setIds]; stats.itemIds = index.itemIds.length;
      itemQueue = index.itemIds.flatMap(itemId => [{ kind: 'item-page', itemId, currency: 'gold' }, { kind: 'item-page', itemId, currency: 'orb' }]);
      index.queue = itemQueue;
      return itemQueue.shift() || Scheduler.afterItems();
    }
    if (done.kind === 'item-page' && done.resumeTask) return done.resumeTask;
    if (done.kind === 'item-page' && itemQueue.length) {
      index.queue = itemQueue;
      index.itemCounter = (index.itemCounter || 0) + 1;
      if (index.itemCounter >= 10) {
        index.itemCounter = 0;
        return { kind: 'pokemon-page', currency: 'gold', page: 0, resumeItem: true };
      }
      return itemQueue.shift();
    }
    stats.cycle += 1; index.pages = {}; updatePageStats(); saveIndex().catch(() => {}); return Scheduler.afterItems();
  }

  async function storeRows(data, taskInfo) {
    const now = Date.now(), batch = {};
    const lines = (data.lines || []).filter(line => /^\d{1,24}$/.test(String(line.listingId || '')));
    if (cache && ['item-page','pokemon-page'].includes(taskInfo.kind))
      (index.lastReads ||= {})[taskInfo.kind + ':' + taskInfo.currency] = now;
    if (taskInfo.kind==='item-page' && taskInfo.currency==='orb' && globalThis.RotomGems) {
      // Empty pages also supersede old quotes. Keep the observations for history.
      (index.gemReads ||= {})[taskInfo.itemId] = now;
    }
    const existing = await get(lines.map(line => RECORD_PREFIX + String(line.listingId)));
    for (const line of lines) {
      const id = String(line.listingId || '');
      const key = RECORD_PREFIX + id;
      const prior = Protocol.normalizeStoredItemRecord(existing[key], taskInfo);
      const rec = prior || { listingId: id, firstSeenAt: now, seenCount: 0, firstPrice: line.price, priceChanges: [] };
      rec.priceChanges ||= [];
      const recPrice = line.price;
      if (rec.lastPrice !== undefined && recPrice !== rec.lastPrice && rec.priceChanges.length < 100) rec.priceChanges.push({ at: now, from: rec.lastPrice, to: recPrice });
      Object.assign(rec, line, { lastPrice: recPrice, lastSeenAt: now, seenCount: rec.seenCount + 1, source: 'consulta pública de mercado', lastTask: taskKey(taskInfo) });
      batch[key] = rec;
    }
    if (Object.keys(batch).length) {
      const bytes = new Blob([JSON.stringify(batch)]).size;
      if (bytes > MAX_BYTES || await roomFor(bytes,batch) + bytes > MAX_BYTES) throw Error('Armazenamento local ultrapassou o limite de segurança de 50 MB; exporte o CSV e limpe dados antigos para retomar.');
      await set(batch);
    }
    for (const line of Object.values(batch)) {
      const id = String(line.listingId);
      if (!idsSet.has(id)) { index.ids.push(id); idsSet.add(id); }
      if (line.kind === 'pokemon') {
        const speciesKey = line.pokemon?.species || (line.pokemon?.speciesId ? `#${line.pokemon.speciesId}` : null);
        if (speciesKey) index.species[speciesKey] = true;
      }
    }
    await saveIndex();
    stats.ids = index.ids.length; stats.species = Object.keys(index.species).length;
    for (const row of Object.values(batch)) cache?.put(String(row.listingId), row, now);
    stats.lastSuccessAt = now; index.lastSuccessAt = now;
    stats.pages = Object.values(index.pages).reduce((sum, p) => sum + (p.completed || 0), 0);
    responsesSincePrune++;
  }

  async function runNext() {
    if (!enabled || busy) return;
    if (saving) { schedule(); return; }
    if (task?.kind === 'history-page' && !history.enabled) {
      restoreHistoryCursor(task); await set({ [HISTORY_INDEX_KEY]: history });
      task = task.resumeTask || firstTask(); index.cursor = task; await saveIndex(); schedule(MIN_MS); return;
    }
    if (visibleMarketOpen()) modalWasOpen = true;
    if (task?.kind === 'history-page' && visibleHistoryUI()) {
      restoreHistoryCursor(task); await set({ [HISTORY_INDEX_KEY]: history });
      task = task.resumeTask || firstTask(); index.cursor = task; await saveIndex();
      setState('histórico pausado: tabela aberta', 'A leitura automática de vendas espera a Tabela de preços/Comunidade fechar.');
      schedule(MIN_MS); return;
    }
    if (visibleMarketOpen()) {
      setState('pausada: vitrine aberta', globalThis.RotomRadar?.priority?.()
        ? 'O sniper analisa as páginas consultadas. A varredura volta ao fechar o RMT.'
        : 'A coleta global espera o fechamento do Mercado para evitar atualizar a interface.');
      schedule(5000); return;
    }
    if (modalWasOpen) {
      modalWasOpen = false;
      if (!task?.priorityRead) task = rotateSniper(null, task, globalThis.RotomRadar);
      setState('retomando ciclo');
    }
    if (!apiReady) { setState('aguardando conexão do jogo'); schedule(10000); return; }
    if (!task) task = firstTask();
    if (task.priorityRead && (!priority?.focus(globalThis.RotomRadar) ||
        task.signalAt && (task.signalAt > Date.now() || Date.now()-task.signalAt >= 120000))) {
      task = task.resumeTask || firstTask();
    }
    busy = true; stats.current = taskLabel(task); setState('consultando');
    requestedAt = performance.now();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!busy) return;
      busy = false; failures += 1; stats.errors += 1;
      // An optional sort must not hold both feeds through a second timeout.
      if (task.probe && task.order === 'price' && task.resumeTask) {
        priority?.deferPrice(Date.now());
        task = task.resumeTask; index.cursor = task; failures = 0;
        void saveIndex().catch(() => {});
        setState('menor preço adiado', 'Sem resposta. As consultas por anúncios recentes continuam.');
        schedule(MIN_MS); return;
      }
      if ((task.probe || task.kind !== 'pokemon-page' || task.currency !== 'gold') && failures >= 2) {
        const failedTask = task;
        task = skipFailedTask(failedTask);
        index.cursor = task;
        failures = 0;
        void saveIndex().catch(() => {});
        setState('segmento sem resposta; seguindo', `Duas tentativas sem resposta em ${taskLabel(failedTask)}; essa página/etapa foi adiada para manter a varredura de Coins. Retomada no ciclo seguinte.`);
        schedule(MIN_MS);
        return;
      }
      const backoff = Math.min(MAX_BACKOFF, Math.max(15000, MIN_MS * (2 ** Math.min(failures, 5))));
      setState('sem resposta; backoff', `Sem resposta de ${taskLabel(task)}; nova tentativa em ${Math.round(backoff / 1000)} s.`); schedule(backoff);
    }, 27000);
    // dispatchEvent can synchronously signal a cooldown or a connection error.
    // Its handler must have the last word about the next wake-up.
    post('global-task', task);
  }

  window.addEventListener('feira-lab:bridge-status', event => {
    let value; try { value = JSON.parse(event.detail); } catch { return; }
    if (value.state === 'ready') { apiReady = true; if (enabled && !busy) schedule(MIN_MS); }
    if (['disconnected', 'error'].includes(value.state)) { revision++; apiReady = false; busy = false; clearTimeout(timer); if (enabled) { failures++; setState('pausada: conexão', 'Socket do jogo desconectado/erro; aguardando reconexão.'); schedule(15000); } }
    if (value.state === 'rate-limited' && enabled && busy) {
      busy = false;
      const delay = Number.isFinite(value.retryInMs) ? Math.max(MIN_MS, value.retryInMs) : MIN_MS;
      setState('aguardando intervalo', `Nova consulta em ${Math.ceil(delay / 1000)} s.`);
      schedule(delay);
    }
  });
  window.addEventListener('feira-lab:market-timeout', () => { /* The single-flight timeout above applies backoff. */ });
  window.addEventListener('feira-lab:market-result', async event => {
    let result; try { result = JSON.parse(event.detail); } catch { return; }
    if (!enabled || !busy || !task || taskKey(result.task) !== taskKey(task)) return;
    clearTimeout(timer); busy = false; saving = true;
    const current = revision;
    try {
      const data = result.data;
      const timing = { page: task.page, requestedAt, receivedAt: performance.now() };
      if (task.kind === 'history-page' && !history.enabled) {
        restoreHistoryCursor(task); await set({ [HISTORY_INDEX_KEY]: history });
        task = task.resumeTask || firstTask(); index.cursor = task; await saveIndex();
        setState('histórico pausado', 'Consulta em andamento ignorada após a pausa do histórico.'); schedule(MIN_MS); return;
      }
      if (task.kind==='history-page' && (data.kind!==task.kind || data.seq!==task.seq ||
          data.type!==task.type || data.currency!==Protocol.currencyLabel(task.currency)))throw Error('Página de vendas divergente.');
      if (task.priorityRead && (data.kind !== task.kind || !task.summary &&
          (data.currency !== Protocol.currencyLabel(task.currency) ||
           (task.kind === 'item-page' ? data.itemId !== task.itemId : data.page !== task.page))))
        throw Error('Página prioritária divergente.');
      if (task.summary && priority) {
        const mode = priority.focus(globalThis.RotomRadar);
        if (mode && Array.isArray(data.minima)) {
          const sales = await exportHistoryRows().catch(() => []);
          if (current === revision && enabled) priority.record(data.minima, cache.itemNames(), sales, mode, Date.now());
        }
      } else if (data.kind === 'history-page') await storeSales(data);
      else await storeRows(data, task);
      // A response being saved when the user pauses must not reach the sniper.
      if (current !== revision || !enabled) return;
      priority?.received(task, Date.now());
      if (task.order) timing.order = task.order;
      if (task.signalAt) timing.signalAt = task.signalAt;
      if (data.kind === 'pokemon-page' || data.kind === 'item-page')
        globalThis.RotomRadar?.observe(data.lines || [], { ...timing, itemId: data.itemId, currency: data.currency });
      if ((data.kind === 'pokemon-page' || data.kind === 'item-page') && data.currency === 'Coins')
        emit('observations', { rows: data.lines || [], observedAt: Date.now(), task: taskKey(task) });
      const previous = task; task = nextTask(previous, data);
      const radar = globalThis.RotomRadar;
      const focused = priority?.select(previous,task,radar,Date.now(),index.itemIds);
      if (focused) task = focused;
      else {
        // Use the same rate-limited queue. Keep the next regular task intact.
        if (!previous.probe && !previous.gemReview && !previous.warmup && previous.kind !== 'history-page' &&
            task && !task.probe && !task.gemReview && !task.warmup && !task.resumeTask) {
          const pick = radar?.itemTask?.(index.itemIds);
          const { itemId, currency } = typeof pick === 'number' ? { itemId: pick, currency: 'orb' } : pick || {};
          if (index.itemIds.includes(itemId) && ['orb','gold'].includes(currency))
            task = { kind: 'item-page', itemId, currency, gemReview: true, resumeTask: task };
        }
        task = rotateSniper(previous, task, radar);
      }
      if (priority && previous.kind !== 'history-page') task = priority.order(task);
      if (previous.kind === 'history-page') await set({ [HISTORY_INDEX_KEY]: history });
      if (previous.kind !== 'history-page' && history.enabled && ++history.turns >= 7) {
        history.turns = 0;
        task = historyTask(task);
        await set({ [HISTORY_INDEX_KEY]: history });
      }
      index.cursor = task;
      await saveIndex();
      if (current !== revision || !enabled) return;
      if (responsesSincePrune >= 50 || Date.now() - lastPruneAt >= 6 * 60 * 60 * 1000) await pruneIndex();
      if (current !== revision || !enabled) return;
      failures = 0;
      setState(`ativa · ${taskLabel(task)}`, `${stats.ids} anúncios únicos · ${stats.species} espécies · ${stats.pages} páginas percorridas; nenhum sumiço conta como venda.`);
      schedule(MIN_MS);
    } catch (error) {
      if (current !== revision || !enabled) return;
      stats.errors++;
      const message = String(error?.message || 'Falha de gravação');
      if (task?.kind === 'history-page') {
        restoreHistoryCursor(task);
        history.errors++;
        if (!cache && /limite local|armazenamento local|quota/i.test(message)) {
          history.enabled = false; await set({ [HISTORY_PREF_KEY]: false, [HISTORY_INDEX_KEY]: history }).catch(() => {});
          setState('histórico pausado: limite', `${message} A coleta de ofertas continua.`);
          task = task.resumeTask || firstTask(); index.cursor = task; await saveIndex().catch(() => {});
        } else {
          history.typeCursor++;
          const failed = task; task = failed.resumeTask || firstTask(); index.cursor = task;
          await set({ [HISTORY_INDEX_KEY]: history, [INDEX_KEY]: index }).catch(() => {});
          setState('histórico adiado', `${message} Coleta de ofertas retomada; haverá nova tentativa no ciclo posterior.`);
        }
        busy = false; schedule(MIN_MS); return;
      }
      if (/armazenamento local|quota|storage/i.test(message)) {
        if (cache) {
          setState('armazenamento cheio', 'Coleta em espera. Nova tentativa em 1 min.'); schedule(60000); return;
        }
        enabled = false; stats.enabled = false; clearTimeout(timer);
        await set({ [PREF_KEY]: false }).catch(() => {});
        setState('pausada: armazenamento', message);
      } else {
        const backoff = Math.min(MAX_BACKOFF, 30000 * (2 ** Math.min(failures++, 4)));
        setState('pausada: gravação', message); schedule(backoff);
      }
    } finally {
      saving = false;
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (cache && initialized) {
      for (const key of Object.keys(changes)) {
        if (key.startsWith(RECORD_PREFIX)) {
          const id = key.slice(RECORD_PREFIX.length);
          if (idsSet.has(id)) cache.put(id, Protocol.normalizeStoredItemRecord(changes[key].newValue), Date.now());
        } else if (key.startsWith(HISTORY_RECORD_PREFIX) && changes[key].oldValue) {
          cache.invalidate();
        }
      }
    }
    if (!changes['feiraLab:config']) return;
    if (changes['feiraLab:config'].newValue?.enabled === false) {
      revision++; enabled = false; stats.enabled = false; busy = false; clearTimeout(timer);
      setState('desligada pelo controle da extensão');
    } else {
      const current = revision;
      void get(PREF_KEY).then(saved => {
        if (current !== revision) return;
        enabled = saved[PREF_KEY] === true; stats.enabled = enabled;
        if (enabled && !busy && !saving) { setState('retomando coleta'); schedule(MIN_MS); }
        publish();
      }).catch(() => { if (current === revision) { stats.errors++; publish(); } });
    }
  });

  async function toggle(value) {
    if (initialLoad) await initialLoad;
    enabled = Boolean(value); stats.enabled = enabled;
    if (!enabled) { revision++; clearTimeout(timer); busy = false; }
    try { await set({ [PREF_KEY]: enabled, [OLD_PREF_KEY]: false }); }
    catch { enabled = false; stats.enabled = false; setState('pausada: armazenamento local'); return; }
    if (enabled) { task ||= firstTask(); setState('ligada; aguardando leitura'); schedule(MIN_MS); }
    else setState('desligada');
  }
  async function toggleHistory(value) {
    if (initialLoad) await initialLoad;
    history.enabled = Boolean(value);
    await set({ [HISTORY_PREF_KEY]: history.enabled, [HISTORY_INDEX_KEY]: history });
    if (!history.enabled && task?.kind === 'history-page' && !busy) {
      restoreHistoryCursor(task); await set({ [HISTORY_INDEX_KEY]: history });
      task = task.resumeTask || firstTask(); index.cursor = task; await saveIndex();
    }
    stats.history = historySummary(); publish();
    if (enabled && !busy) schedule(MIN_MS);
    return historySummary();
  }

  async function exportRows() {
    if (initialLoad) await initialLoad;
    const rows = [];
    for (let at = 0; at < index.ids.length; at += 250) {
      const keys = index.ids.slice(at, at + 250).map(id => RECORD_PREFIX + id);
      const got = await get(keys);
      rows.push(...Object.values(got).map(row => Protocol.normalizeStoredItemRecord(row)));
    }
    return rows;
  }
  // Explicit read-only archive scan. Yield between bounded storage batches.
  async function visitPokemon(visit, valid) {
    await initialLoad;
    if (!initialized) throw Error('Catálogo ainda indisponível.');
    const ids = index.ids.slice();
    for (let at = 0; at < ids.length && valid(); at += 400) {
      const batch = await get(ids.slice(at, at + 400).map(id => RECORD_PREFIX + id));
      if (!valid()) return;
      for (const row of Object.values(batch)) if (row?.kind === 'pokemon' && row.pokemon) visit(row);
    }
  }
  async function recentRows() {
    await initialLoad;
    if (!initialized) throw Error('Catálogo ainda indisponível.');
    return cache.listings(exportRows);
  }
  async function exportHistoryRows() {
    await initialLoad;
    return cache ? cache.sales(readHistory) : readHistory();
  }
  async function readHistory() {
    const rows = [], ids = history.ids;
    for (let at = 0; at < ids.length; at += 250) {
      const got = await get(ids.slice(at, at + 250).map(id => HISTORY_RECORD_PREFIX + id));
      for (const row of Object.values(got)) if (row && ['Coins','Gemas'].includes(row.currency) && ['pokemon','item'].includes(row.kind)) rows.push(Protocol.normalizeSale(row));
    }
    return cache ? rows : rows.sort((a,b) => a.at - b.at);
  }
  globalThis.__FeiraLabGlobalCollector = { toggle, toggleHistory, status: () => ({ ...stats, history: historySummary() }), exportRows, exportHistoryRows, pause: reason => { revision++; setState('pausada', reason); clearTimeout(timer); busy = false; } };
  if (cache) Object.assign(globalThis.__FeiraLabGlobalCollector, {
    priorityStats: () => priority?.metrics(), lastReads: () => ({ ...index.lastReads }), visitPokemon, recentRows, metrics: cache.metrics, itemNames: cache.itemNames, gemReads: () => ({ ...index.gemReads })
  });
  initialLoad = load().catch(() => { stats.errors++; setState('pausada: armazenamento'); });
})();
