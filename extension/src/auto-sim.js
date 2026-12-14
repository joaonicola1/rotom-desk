'use strict';

const AutoSim = (() => {
  const Stones = globalThis.__RotomStones ??
    (typeof module !== 'undefined' ? require('./stone-market.js') : null);
  const Trials = globalThis.__RotomTrials ??
    (typeof module !== 'undefined' ? require('./market-trials.js') : null);
  const KEY = 'feiraLab:auto-sim:v1', MAX_LEDGER = 5000, HOLD_MS = 120000, DRAW_MS = 3000, DAY = 86400000;
  const DEFAULTS = Object.freeze({ startingWallet: 90000000, participants: 5, roiTarget: .15,
    paidDays: 3, seed: 'feira-lab-2026' });
  const hash = value => { let h = 2166136261; for (const c of String(value)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const random = value => hash(value) / 4294967296;
  const floor = value => Math.floor(Math.max(0, value));
  const cleanOptions = value => {
    const merged = { ...DEFAULTS, ...value };
    return { ...merged, participants: Math.max(1, Math.min(100, Math.floor(Number(merged.participants) || 5))),
      roiTarget: [0.05, 0.10, 0.15, 0.20].includes(Number(merged.roiTarget)) ? Number(merged.roiTarget) : 0.15,
      paidDays: Math.max(1, Math.min(30, Math.floor(Number(merged.paidDays) || 3))),
      itemUnits: Math.max(1, Math.min(100, Math.floor(Number(merged.itemUnits) || 1))),
      itemCooldownMs: 30 * 60000,
      minItemComparables: Math.max(5, Math.min(100, Math.floor(Number(merged.minItemComparables) || 5))) };
  };
  const freshState = cfg => ({ version: 1, enabled: true, wallet: cfg.startingWallet, reserved: 0,
    candidates: {}, attempted: {}, comparables: {}, itemComparables: {}, itemCooldowns: {}, positions: {},
    itemsEnabled: true, ledger: [], rejections: {}, realizedProfit: 0, options: { ...cfg } });

  function createEngine({ Core, model, sales, storage, salesIndex, compact = false, getStoneSales = async () => new Map(), options = {}, strategy = null, tape = null } = {}) {
    if (!Core || !model || !Array.isArray(sales) || !storage?.get || !storage?.set)
      throw new TypeError('createEngine exige Core, model, sales e storage get/set.');
    let cfg = cleanOptions(options), state = freshState(cfg), loaded = false, dirty = false, queue = Promise.resolve();
    const storageKey=strategy ? Trials.key(strategy) : KEY;
    const margin=(p,now)=>strategy?.id==='dynamic' ? tape?.margin(p,now) : (strategy?.roi ?? cfg.roiTarget);
    let ledgerIds = new Set();
    let stoneSales = new Map();
    const stoneChecks = new Map();
    // All five virtual wallets use the same read-only price model.
    const index = salesIndex ?? Core.buildIndex(sales);
    let nextWake = 0;
    const serial = fn => { const result = queue.then(fn); queue = result.catch(() => {}); return result; };
    const save = async () => { if (!dirty) return; state.options = { ...cfg }; state.updatedAt = Date.now();
      const copy={...state,comparables:{},itemComparables:{}};
      await storage.set({ [storageKey]: structuredClone(copy) }); dirty = false; };
    const record = (type, fields, at) => {
      const id = `${type}:${fields.listingId || fields.positionId}:${at}`;
      if (ledgerIds.has(id)) return;
      state.ledger.push({ id, type, at, ...fields });
      ledgerIds.add(id);
      if (state.ledger.length > MAX_LEDGER) {
        const removed = state.ledger.splice(0, state.ledger.length - MAX_LEDGER);
        for (const item of removed) ledgerIds.delete(item.id);
      }
      dirty = true;
    };
    function readExtras(row) {
      const p = row.pokemon || row, schema = p.extrasSchema === 1;
      const z = p.zState || (schema ? 'missing' : 'legacy');
      if (z === 'present' || (typeof p.tmElemental === 'string' && p.tmElemental.trim())
        || p.zMove === true || p.zMove === 1 || p.zMove === 'true') return { ok: false, reason: 'Z-Move confirmado' };
      if (z === 'malformed' || !['none', 'missing', 'legacy'].includes(z))
        return { ok: false, reason: 'Z ausente ou malformado sem semântica verificável' };
      if (p.shiny !== false || p.aoeTm !== false || p.refinement !== 0
        || schema && (p.shinyState !== 'none' || p.aoeState !== 'none' || p.refinementState !== 'none'))
        return { ok: false, reason: 'shiny, TM AoE ou refino ausente/malformado/confirmado' };
      if (p.attributesComplete !== true) return { ok: false, reason: 'ficha incompleta' };
      if (!schema && z === 'legacy' && !(p.zMove == null && p.tmElemental == null))
        return { ok: false, reason: 'registro antigo com estado Z não verificável' };
      return { ok: true, conditional: z === 'missing' || z === 'legacy',
        label: z === 'missing' || z === 'legacy' ? 'Z não informado / sem prêmio' : 'sem Z confirmado' };
    }
    const flatten = row => {
      const p = row.pokemon || row;
      return { ...row, species: p.species, level: p.level, power: p.power, iv: p.ivTotal ?? p.iv,
        note: p.note, quality: p.quality, extraKnown: p.attributesComplete === true && p.shiny === false
          && p.aoeTm === false && p.refinement === 0 && !['present','malformed'].includes(p.zState || 'none'),
        zMove: p.zMove === true || p.zState === 'present', aoeTm: p.aoeTm, refinement: p.refinement,
        shiny: p.shiny, lastSeenAt: row.lastSeenAt };
    };
    const queryFor = row => {
      const p = row.pokemon || row;
      return { listingId: String(row.listingId), currency: row.currency, species: p.species,
        level: Number(p.level), power: Number(p.power), iv: Number(p.ivTotal ?? p.iv),
        note: Number(p.note), quality: Number(p.quality), shiny: false, zMove: false,
        aoeTm: false, refinement: 0, extraKnown: true, purchasePrice: Number(row.price), days: cfg.paidDays, roiTarget: cfg.roiTarget };
    };
    const percentile = (values, q) => {
      const a = [...values].sort((x,y) => x-y); if (!a.length) return null;
      const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
      return a[lo] + (a[hi] - a[lo]) * (pos - lo);
    };
    function inspectItem(row, now, old = null) {
      const id = String(row.listingId), itemId = Number(row.itemId);
      const reject = reason => { state.rejections[reason] = (state.rejections[reason] || 0) + 1; dirty = true; return null; };
      if (!state.itemsEnabled) return reject('simulação de itens pausada');
      if (!Number.isSafeInteger(itemId) || itemId <= 0) return reject('ID de item inválido');
      if (row.currency !== 'Coins') return reject('itens fora de Coins');
      if (!String(row.itemName || '').trim()) return reject('nome do item ausente');
      if (row.observedState !== 'aberto' || row.stateExplicit !== true)
        return reject('estado do anúncio não confirmado explicitamente como aberto');
      if (row.quantityKnown === false || !Number.isSafeInteger(Number(row.quantity)) || Number(row.quantity) <= 0)
        return reject('quantidade desconhecida');
      if (!Number.isSafeInteger(Number(row.price)) || Number(row.price) <= 0) return reject('preço unitário inválido');
      const retained = Number(row.retainedUntil);
      if (!Number.isFinite(retained) || retained <= 0) return reject('retenção desconhecida');
      const comparable = Object.values(state.itemComparables).filter(item => item.listingId !== id
        && item.itemId === itemId && item.currency === 'Coins' && item.observedState === 'aberto' && item.stateExplicit === true
        && item.quantityKnown === true && Number(item.quantity) > 0 && Number(item.price) > 0
        && now - item.lastSeenAt <= 15 * 60000);
      const distinct = [...new Map(comparable.map(item => [String(item.listingId), item])).values()];
      if (distinct.length < cfg.minItemComparables)
        return reject(`só ${distinct.length} anúncios Coins válidos; mínimo ${cfg.minItemComparables}`);
      const roi=margin(row,now);
      if (roi==null) return reject('liquidez insuficiente para a carteira dinâmica');
      const asks = distinct.map(item => Number(item.price));
      const cheapest = Math.min(...asks), p25 = percentile(asks, .25);
      let resale = floor(Math.min(cheapest, p25, old?.resale ?? Infinity));
      let proof=null;
      if (Stones.isStone(row.itemName)) {
        if (!stoneChecks.has(itemId)) stoneChecks.set(itemId,Stones.evidence(stoneSales,row,now));
        proof=Stones.evaluate(stoneChecks.get(itemId),Number(row.price),roi,resale);
        if (!proof.pass) return reject(proof.why || proof.p25<resale ? 'Pedras · '+proof.reason
          : `sem margem mínima de ${Math.round(roi * 100)}% após comissão`);
        resale=proof.resale;
      }
      const maxBuy = floor(.85 * resale / (1 + roi));
      const unitCost = Number(row.price);
      if (unitCost > maxBuy || floor(.85 * resale) - unitCost < Math.ceil(unitCost * roi))
        return reject(`sem margem mínima de ${Math.round(roi * 100)}% após comissão`);
      if (state.itemCooldowns[itemId] > now) return reject('cooldown de 30 min após venda');
      if (Object.values(state.positions).some(p => p.kind === 'item' && p.itemId === itemId
        && ['inventory','expired-inventory'].includes(p.status))) return reject('já existe estoque virtual deste item');
      if (Object.values(state.candidates).some(c => c.kind === 'item' && c.itemId === itemId && c.listingId !== id))
        return reject('já há outra oferta deste item reservada');
      const available = state.wallet - (state.reserved - (old?.reserve || 0));
      const quantity = Math.min(cfg.itemUnits, Number(row.quantity), Math.floor(available / unitCost));
      if (quantity < 1) return reject('saldo virtual insuficiente');
      const profit = floor(.85 * resale * quantity) - unitCost * quantity;
      if (profit < Math.ceil(unitCost * quantity * roi))
        return reject(`margem agregada abaixo de ${Math.round(roi * 100)}%`);
      return { listingId: id, kind: 'item', itemId, itemName: row.itemName || `Item ${itemId}`,
        category: row.category || null, price: unitCost, quantity, stock: Number(row.quantity), resale,
        roi, ahead:distinct.filter(r=>r.price<=resale).reduce((n,r)=>n+Number(r.quantity),0),
        p25, cheapest, reserve: unitCost * quantity, projectedNet: profit,
        retainedUntil: retained,
        observedAt: old?.retainedUntil === retained ? old.observedAt : now, seed: cfg.seed,
        partial: quantity < Number(row.quantity),
        skipLottery: old?.retainedUntil === retained ? old.skipLottery : retained + DRAW_MS <= now,
        participants: old?.retainedUntil === retained ? old.participants : retained + DRAW_MS <= now ? 1 : cfg.participants,
        drawAt: old?.retainedUntil === retained ? old.drawAt : Math.max(now, retained + DRAW_MS), row: structuredClone(row),
        ...(proof ? {proof,askAtDecision:cheapest} : {}),
        reference: proof ? `Pedras · ${proof.count} vendas em ${proof.minutes} minutos distintos · P25 ${proof.p25} · teto ${proof.limit} Coins`
          : `P25 ${floor(p25)} Coins entre ${distinct.length} anúncios pedidos recentes; não vendas confirmadas` };
    }
    function observeItemsInner(rows, now) {
      if (!state.itemsEnabled || !rows.length) return;
      for (const row of rows) {
        if (row.currency !== 'Coins' || row.kind !== 'item') continue;
        const id = String(row.listingId);
        state.itemComparables[id] = { ...row, lastSeenAt: now,
          quantityKnown: row.quantityKnown === true || row.quantityKnown == null && Number.isSafeInteger(Number(row.quantity)) };
        dirty = true;
      }
      const itemRows = rows.filter(row => row.kind === 'item' && row.currency === 'Coins');
      for (const row of itemRows) {
        const id = String(row.listingId), old = state.candidates[id];
        if (state.attempted[id]) continue;
        if (old) {
          const evaluated = inspectItem(row, now, old);
          state.reserved = Math.max(0, state.reserved - old.reserve);
          if (!evaluated) {
            delete state.candidates[id]; dirty = true;
            record('item-reservation-cancelled', { listingId: id, itemId: old.itemId,
              reason: 'preço, estoque, concorrência ou elegibilidade mudou' }, now);
          } else {
            state.reserved += evaluated.reserve; state.candidates[id] = evaluated; dirty = true;
            if (old.price !== evaluated.price || old.quantity !== evaluated.quantity || old.resale !== evaluated.resale
              || old.retainedUntil !== evaluated.retainedUntil)
              record('item-reservation-updated', { listingId: id, itemId: old.itemId, itemName: old.itemName,
                oldPrice: old.price, price: evaluated.price, oldQuantity: old.quantity,
                quantity: evaluated.quantity, oldResale: old.resale, resale: evaluated.resale,
                reserve: evaluated.reserve }, now);
          }
          continue;
        }
        const next = inspectItem(row, now);
        if (!next) continue;
        state.reserved += next.reserve; state.candidates[id] = next; dirty = true;
        record('item-reservation', { listingId: id, itemId: next.itemId, itemName: next.itemName,
          quantity: next.quantity, unitPrice: next.price, reserve: next.reserve,
          ...(next.proof ? {proof:next.proof,askAtDecision:next.askAtDecision} : {}),
          reference: next.reference, partial: next.quantity < next.stock }, now);
      }
      if (Object.keys(state.itemComparables).length > 2500) {
        state.itemComparables = Object.fromEntries(Object.entries(state.itemComparables)
          .sort((a,b) => b[1].lastSeenAt-a[1].lastSeenAt).slice(0,2000)); dirty = true;
      }
    }
    async function hydrate() {
      if (loaded) return;
      const old = (await storage.get(storageKey))?.[storageKey];
      if (old?.version === 1 && Number.isFinite(old.wallet)) {
        cfg = cleanOptions(old.options || cfg);
        state = { ...freshState(cfg), ...old, options: { ...cfg }, candidates: old.candidates || {},
          attempted: old.attempted || {}, comparables: old.comparables || {}, positions: old.positions || {}, ledger: old.ledger || [] };
        // Persisted asks are historical after a reload; only the next live response can renew competition.
        state.comparables = {}; state.itemComparables = {}; dirty = true;
      }
      if (strategy) cfg.roiTarget=strategy.roi ?? .15;
      if (!state.evidenceStart) {
        state.evidenceStart=Date.now();
        for (const p of Object.values(state.positions)) {
          if (p.status==='sold-virtual') continue;
          delete p.saleScheduled;
          delete p.saleAt;
          p.quotedAt=state.evidenceStart;
          if (p.kind!=='item') p.kind='pokemon';
          if (p.kind!=='item' && !p.query) {
            const key='feira-lab:global:v1:listing:'+p.listingId;
            const row=(await storage.get(key))?.[key];
            if (row?.pokemon?.species===p.species && readExtras(row).ok) p.query=queryFor(row);
          }
        }
      }
      delete cfg.resaleChance;delete cfg.resaleDelayMs;
      ledgerIds = new Set(state.ledger.map(item => item.id));
      loaded = true;
    }
    function snapshot() {
      if (strategy) return {strategy:strategy.id,week:state.week,...Trials.summary(state,Date.now())};
      const positions = Object.values(state.positions);
      // Count only recent lottery outcomes. Direct fills and reservations are separate events.
      const draws={total:0,won:0,last:null};
      for(const e of state.ledger.slice(-200)){
        if(!/^(item-)?draw-(won|lost)-virtual$/.test(e.type))continue;
        const won=e.type.endsWith('won-virtual');
        draws.total++;
        if(won)draws.won++;
        if(!draws.last||e.at>=draws.last.at)
          draws.last={at:e.at,item:e.type.startsWith('item-'),won,participants:e.participants};
      }
      return { draws, enabled: state.enabled, wallet: state.wallet, reserved: state.reserved,
        available: state.wallet - state.reserved, inventory: positions.filter(p => ['inventory','expired-inventory'].includes(p.status)).length,
        itemInventory: positions.filter(p => p.kind === 'item' && p.status === 'inventory').length,
        itemCandidates: Object.values(state.candidates).filter(c => c.kind === 'item').length,
        itemComparables: Object.keys(state.itemComparables || {}).length,
        itemCooldowns: Object.keys(state.itemCooldowns || {}).length,
        candidates: Object.keys(state.candidates).length, realizedProfit: state.realizedProfit,
        projectedProfit: positions.filter(p => ['inventory','expired-inventory'].includes(p.status)).reduce((sum,p) => sum + p.projectedNet, 0),
        itemsEnabled: state.itemsEnabled, rejections: { ...state.rejections },
        positions: structuredClone(positions.slice(compact ? -8 : -50)),
        ledger: compact ? [] : structuredClone(state.ledger.slice(-200)),
        ledgerCount: state.ledger.length, options: { ...cfg }, updatedAt: state.updatedAt };
    }
    function tickInner(now) {
      // An incoming page or sale always runs immediately. Between events the
      // background timer only needs to resolve a draw, expiry or checkpoint.
      nextWake = now + 60000;
      if (strategy && state.startedAt && !state.week)
        nextWake = Math.min(nextWake, state.startedAt + 7 * DAY);
      if(strategy && state.startedAt && !state.week && now>=state.startedAt+7*DAY) {
        state.week=Trials.summary(state,state.startedAt+7*DAY);
        dirty=true;
      }
      if (!state.enabled) return;
      for (const [id, seen] of Object.entries(state.comparables)) {
        const expires = seen.lastSeenAt + 15 * 60000 + 1;
        if (now >= expires) delete state.comparables[id];
        else nextWake = Math.min(nextWake, expires);
      }
      if (Object.keys(state.attempted).length > 20000) {
        state.attempted = Object.fromEntries(Object.entries(state.attempted).sort((a,b) => b[1].at-a[1].at).slice(0,16000)); dirty = true;
      }
      for (const [id,c] of Object.entries(state.candidates)) {
        if (now < c.drawAt) { nextWake = Math.min(nextWake, c.drawAt); continue; }
        state.reserved = Math.max(0, state.reserved - c.reserve); delete state.candidates[id];
        if (c.kind === 'item') {
          if (Stones.isStone(c.itemName) && !c.proof?.pass) {
            record('item-reservation-cancelled',{listingId:id,itemId:c.itemId,
              reason:'reserva anterior ao filtro de vendas de pedras'},c.drawAt);
            continue;
          }
          if (!c.skipLottery) {
            const won = random(`${c.seed}|${id}|${c.retainedUntil}|item-draw`) < 1 / c.participants;
            state.attempted[id] = { at: c.drawAt, outcome: won ? 'item-won' : 'item-lost', price: c.price };
            record(won ? 'item-draw-won-virtual' : 'item-draw-lost-virtual', { listingId: id,
              itemId: c.itemId, participants: c.participants }, c.drawAt);
            dirty = true;
            if (!won) continue;
          } else {
            state.attempted[id] = { at: c.drawAt, outcome: 'item-immediate', price: c.price };
            record('item-immediate-virtual', { listingId: id, itemId: c.itemId,
              reason: 'oferta recém observada, aberta e já liberada; hipótese sem sorteio' }, c.drawAt);
            dirty = true;
          }
          const positionId = `auto-item:${id}`, cost = c.price * c.quantity;
          state.wallet -= cost;
          state.positions[positionId] = { id: positionId, kind: 'item', listingId: id,
            itemId: c.itemId, itemName: c.itemName, category: c.category, quantity: c.quantity,
            status: 'inventory', boughtAt: c.drawAt, purchasePrice: c.price, purchaseTotal: cost, pensionPaid: 0,
            resalePrice: c.resale, projectedNet: c.projectedNet, partial: c.partial,
            ahead:c.ahead||0,roi:c.roi,quotedAt:c.drawAt,confidence: c.confidence, seed: c.seed };
          record('item-buy-virtual', { positionId, listingId: id, itemId: c.itemId,
            itemName: c.itemName, quantity: c.quantity, unitPrice: c.price, purchaseTotal: cost,
            resaleUnitPrice: c.resale, projectedNet: c.projectedNet, partial: c.partial,
            reference: c.reference || 'anúncios pedidos recentes; não vendas confirmadas' }, c.drawAt);
          continue;
        }
        const won = random(`${c.seed}|${id}|${c.retainedUntil}|draw`) < 1 / c.participants;
        state.attempted[id] = { at: c.drawAt, outcome: won ? 'won' : 'lost', price: c.price };
        dirty = true;
        record(won ? 'draw-won-virtual' : 'draw-lost-virtual', { listingId: id, participants: c.participants,
          conditionalZ: c.conditionalZ, zLabel: c.zLabel }, c.drawAt);
        if (!won) continue;
        const positionId = `auto:${id}`, cost = c.price + c.pension;
        state.wallet -= cost;
        state.positions[positionId] = { id: positionId, listingId: id, species: c.species, status: 'inventory',
          conditionalZ: c.conditionalZ, zLabel: c.zLabel, boughtAt: c.drawAt, purchasePrice: c.price,
          pensionPaid: c.pension, paidDays: cfg.paidDays, resalePrice: c.resale,
          projectedNet: c.projectedNet, kind: 'pokemon', query:c.query, roi:c.roi, ahead:c.ahead||0, quotedAt:c.drawAt,
          confidence: c.confidence, seed: c.seed };
        record('buy-virtual', { positionId, listingId: id, purchasePrice: c.price, pension: c.pension,
          conditionalZ: c.conditionalZ, zLabel: c.zLabel, resalePrice: c.resale, projectedNet: c.projectedNet }, c.drawAt);
      }
      for (const p of Object.values(state.positions)) {
        if (!['inventory','expired-inventory'].includes(p.status)) continue;
        if (p.kind !== 'item' && p.status === 'inventory') {
          const expires = p.boughtAt + p.paidDays * DAY;
          if (now < expires) { nextWake = Math.min(nextWake, expires); continue; }
          if (!Number.isFinite(expires)) continue;
          p.status = 'expired-inventory'; p.expiredAt = p.boughtAt + p.paidDays * DAY; dirty = true;
          record('inventory-expired', { positionId: p.id, listingId: p.listingId,
            remainingInventory: true }, p.expiredAt);
        }
      }
    }
    function observeInner(rows, now) {
      if (!state.enabled) return;
      tickInner(now); // Resolve any due lottery before a later page can change its conditions.
      const incoming = (rows || []).filter(row => row?.listingId);
      const items = incoming.filter(row => row.kind === 'item');
      if (state.itemsEnabled) observeItemsInner(items, now);
      const batch = incoming.filter(row => row.kind === 'pokemon' && row.currency === 'Coins');
      for (const row of batch) {
        const id = String(row.listingId), candidate = state.candidates[id], p = row.pokemon || row;
        const flat = flatten({ ...row, lastSeenAt: now }); state.comparables[id] = flat; dirty = true;
      }
      const recent = Object.values(state.comparables).filter(item => now - item.lastSeenAt <= 15 * 60000
        && item.observedState === 'aberto');
      const evaluateCandidate = (row, old = null) => {
        const id = String(row.listingId), extra = readExtras(row), retainedUntil = Number(row.retainedUntil);
        const reject = reason => { state.rejections[reason] = (state.rejections[reason] || 0) + 1; dirty = true; return null; };
        if (!extra.ok || !Number.isSafeInteger(Number(row.price)) || Number(row.price) <= 0) return reject(extra.reason || 'preço inválido');
        if (row.observedState && row.observedState !== 'aberto') return reject('anúncio não aberto');
        if (!Number.isFinite(retainedUntil) || retainedUntil <= 0
          || retainedUntil < now + 1000 && !(old && retainedUntil === old.retainedUntil && now < old.drawAt))
          return reject('sem retenção futura verificável');
        const query=queryFor(row),roi=margin(query,now);
        if (roi==null) return reject('liquidez insuficiente para a carteira dinâmica');
        query.roiTarget=roi;
        const result=Core.evaluate(query, { index, model, offers:recent,now });
        const total=Number(row.price)+cfg.paidDays*Core.DAILY_PENSION;
        if (!result.valid || floor(result.conservativePrice)*85 < total*(100+Math.round(roi*100))) return reject(result.reasons.join(' ') || 'preço acima do teto');
        const pension = cfg.paidDays * Core.DAILY_PENSION, reserve = floor(Number(row.price) + pension);
        const available = state.wallet - (state.reserved - (old?.reserve || 0));
        if (available < reserve) return reject('saldo virtual insuficiente');
        return { listingId: id, kind: 'pokemon', price: Number(row.price), retainedUntil, species: (row.pokemon || row).species,
          row: structuredClone(row), query, resale: floor(result.conservativePrice),roi,
          ahead:Core.similarVisibleOffers(recent,query).filter(r=>r.price<=result.conservativePrice).length,
          projectedNet: floor(.85 * result.conservativePrice - Number(row.price) - pension), reserve, pension,
          conditionalZ: extra.conditional, zLabel: extra.label, participants: cfg.participants,
          drawAt: retainedUntil + DRAW_MS, observedAt: old?.retainedUntil === retainedUntil ? old.observedAt : now, seed: cfg.seed,
          confidence: result.confidence, extrasSignature: JSON.stringify((row.pokemon || row)) };
      };
      // Reprice and recheck extras/competition while the listing is reserved.
      for (const [id, old] of Object.entries(state.candidates)) {
        if (old.kind === 'item') continue;
        const changed = batch.find(row => String(row.listingId) === id);
        const freshRow = changed || old.row;
        const next = evaluateCandidate(freshRow, old);
        state.reserved = Math.max(0, state.reserved - old.reserve);
        if (!next) {
          delete state.candidates[id]; dirty = true;
          record('reservation-cancelled', { listingId: id, reason: 'oferta, extras ou concorrência deixou de passar' }, now);
        } else {
          next.resale = Number.isFinite(old.resale) ? Math.min(old.resale, next.resale) : next.resale;
          next.projectedNet = floor(.85 * next.resale - next.price - next.pension);
          state.reserved += next.reserve; state.candidates[id] = next; dirty = true;
          if (old.price !== next.price || old.extrasSignature !== next.extrasSignature || old.resale !== next.resale)
            record('reservation-updated', { listingId: id, oldPrice: old.price, price: next.price,
              oldResale: old.resale, resale: next.resale }, now);
        }
      }
      // Rejected IDs remain eligible: a later price/retention update may qualify.
      for (const row of batch) {
        const id = String(row.listingId);
        if (state.attempted[id] || state.candidates[id]) continue;
        const next = evaluateCandidate(row);
        if (!next) continue;
        state.reserved += next.reserve; state.candidates[id] = next; dirty = true;
        record('reservation', { listingId: id, reserve: next.reserve, conditionalZ: next.conditionalZ,
          zLabel: next.zLabel, participants: next.participants }, now);
      }
      // Recent competitors remain useful across pages/lots but expire after 15 minutes.
      if (Object.keys(state.comparables).length > 5000) {
        const keep = Object.entries(state.comparables).sort((a,b) => b[1].lastSeenAt-a[1].lastSeenAt).slice(0,4000);
        state.comparables = Object.fromEntries(keep); dirty = true;
      }
      revalueInventory(now);
      tickInner(now);
    }
    function revalueInventory(now) {
      for (const p of Object.values(state.positions)) {
        if (!['inventory','expired-inventory'].includes(p.status)) continue;
        let next = null;
        if (p.kind === 'item') {
          const rows = Object.values(state.itemComparables).filter(row => row.listingId !== p.listingId
            && row.itemId === p.itemId && row.currency === 'Coins' && row.observedState === 'aberto' && row.stateExplicit === true
            && row.quantityKnown === true && Number(row.quantity) > 0 && now - row.lastSeenAt <= 15 * 60000);
          const prices = [...new Set(rows.map(row => Number(row.price)).filter(price => Number.isSafeInteger(price) && price > 0))];
          if (prices.length >= cfg.minItemComparables) next = floor(Math.min(Math.min(...prices), percentile(prices, .25)));
        } else if (p.kind === 'pokemon' && p.query) {
          const offers = Object.values(state.comparables).filter(row => now - row.lastSeenAt <= 15 * 60000
            && row.observedState === 'aberto');
          const result = Core.evaluate(p.query, { index, model, offers, now });
          if (result.valid) next = floor(result.conservativePrice);
        }
        if (!Number.isSafeInteger(next) || next <= 0 || next >= p.resalePrice) continue;
        const previous = p.resalePrice; p.resalePrice = next;
        p.quotedAt=now;
        p.matchedUnits=0;
        p.ahead=p.kind==='item' ? Object.values(state.itemComparables)
          .filter(r=>r.itemId===p.itemId && String(r.listingId)!==String(p.listingId) && r.price<=next &&
            r.observedState==='aberto' && now-r.lastSeenAt<=900000)
          .reduce((n,r)=>n+(Number(r.quantity)||1),0) :
          Core.similarVisibleOffers(Object.values(state.comparables).filter(r=>now-r.lastSeenAt<=900000),p.query)
            .filter(r=>r.price<=next).length;
        p.projectedNet = p.kind === 'item' ? floor(.85 * next * p.quantity) - p.purchaseTotal
          : floor(.85 * next - p.purchasePrice - p.pensionPaid);
        p.resaleAdjustedAt = now; dirty = true;
        record('resale-price-lowered', { positionId: p.id, listingId: p.listingId, itemId: p.itemId,
          itemName: p.itemName, from: previous, to: next, reason: 'referência pública recente mais conservadora' }, now);
      }
    }
    return {
      key: storageKey,
      settle: (events,now=Date.now()) => serial(async()=>{
        await hydrate();
        if(state.enabled){
          tickInner(now);
          if (Trials.settle(state,events,now,record)) dirty=true;
        }
        await save();
        return snapshot();
      }),
      load: () => serial(async () => { await hydrate(); tickInner(Date.now()); dirty = true; await save(); return snapshot(); }),
      observe: (rows, now = Date.now()) => serial(async () => {
        await hydrate();
        if (strategy && !state.startedAt && rows.some(r=>r.currency==='Coins')) {
          state.startedAt=now;
          dirty=true;
        }
        stoneChecks.clear();
        if (state.enabled && state.itemsEnabled && rows?.some(r=>r?.kind==='item' &&
            r.currency==='Coins' && Stones.isStone(r.itemName))) {
          try { stoneSales=await getStoneSales(); }
          catch { stoneSales=new Map(); } // Never fall back to asking prices alone.
        }
        observeInner(rows,now);
        await save();
        return snapshot();
      }),
      replayStones: () => serial(async () => {
        await hydrate();
        return Stones.replay(state.ledger,Object.values(state.positions),await getStoneSales(),cfg.roiTarget);
      }),
      tick: (now = Date.now(), idle = false) => serial(async () => {
        await hydrate();
        if (idle && !dirty && now < nextWake) return null;
        tickInner(now);
        if (idle && !dirty) return null;
        await save();
        return snapshot();
      }),
      setEnabled: value => serial(async () => { await hydrate(); state.enabled = Boolean(value); nextWake = 0; dirty = true; await save(); return snapshot(); }),
      setItemsEnabled: value => serial(async () => {
        await hydrate(); state.itemsEnabled = Boolean(value);
        if (!state.itemsEnabled) for (const [id,c] of Object.entries(state.candidates)) if (c.kind === 'item') {
          state.reserved = Math.max(0, state.reserved - c.reserve); delete state.candidates[id];
          record('item-reservation-cancelled', { listingId: id, itemId: c.itemId, reason: 'simulação de itens pausada' }, Date.now());
        }
        dirty = true; await save(); return snapshot();
      }),
      configure: values => serial(async () => { await hydrate(); cfg = cleanOptions({ ...cfg, ...values }); state.options = { ...cfg }; dirty = true; await save(); return snapshot(); }),
      snapshot,
      exportRows: () => serial(async () => { await hydrate(); return state.ledger.map(row => ({ ...row, virtual: true, seed: cfg.seed })); }),
    };
  }
  return { KEY, DEFAULTS, HOLD_MS, DRAW_MS, createEngine };
})();
globalThis.__FeiraLabAutoSim = AutoSim;
if (typeof module !== 'undefined') module.exports = AutoSim;
