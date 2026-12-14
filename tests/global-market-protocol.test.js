'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Protocol = require(path.join(__dirname, '../extension/src/global-market-protocol.js'));
const collectorSource = require('node:fs').readFileSync(path.join(__dirname, '../extension/src/global-market-collector.js'), 'utf8');
const schedulerSource = require('node:fs').readFileSync(path.join(__dirname, '../extension/src/global-market-scheduler.js'), 'utf8');

test('public Pokémon scans are fixed read-only, paginated and currency separated', () => {
  for (const currency of ['gold', 'orb']) {
    const task = { kind: 'pokemon-page', currency, page: 4 };
    const envelope = Protocol.buildRequest(task);
    assert.equal(envelope.t, 'market.atualizar');
    assert.equal(envelope.pedidos.length, 1);
    assert.equal(envelope.pedidos[0].t, 'market.listar');
    assert.equal(envelope.pedidos[0].pagina, 4);
    assert.equal(envelope.pedidos[0].moeda, currency);
    assert.equal(envelope.pedidos[0].especieId, 0);
    assert.equal('busca' in envelope.pedidos[0] && envelope.pedidos[0].busca !== '', false);
  }
  assert.equal(Protocol.validTask({ kind: 'pokemon-page', currency: 'gemas', page: 0 }), false);
  assert.equal(Protocol.validTask({ kind: 'arbitrary', command: 'buy' }), false);
});

test('global history read is isolated to explicit Coins sales and strips personal fields', () => {
  const task = { kind: 'history-page', type: 'pokemon', currency: 'gold', page: 2, seq: -7 };
  assert.deepEqual(Protocol.buildRequest(task), { t: 'market.historicoGlobal', pagina: 2, seq: -7, tipo: 'pokemon', moeda: 'gold' });
  assert.equal(Protocol.validTask({ ...task, seq: 7 }), false);
  const response = { t: 'market', aba: 'historicoGlobal', pagina: 2, seq: -7, total: 90, porPagina: 30, temMais: true,
    linhas: [{ tipo: 'pokemon', em: 1797100000, moeda: 'gold', bruto: 120000, qtd: 2,
      vendaId: '123456', comprador: 'private buyer', vendedor: 'private seller', ficha: {
        nome: 'Garchomp', speciesId: 445, level: 100, potencia: 3, iv: 120, nota: 3.5, quality: 1.7,
        comprador: 'also private', zMove: true,
      } }] };
  assert.equal(Protocol.matchesResponse(task, response), true);
  const safe = Protocol.sanitizeResponse(task, response);
  assert.equal(safe.rows[0].at, 1797100000000);
  assert.equal(safe.rows[0].unitPrice, 60000);
  assert.equal(safe.rows[0].saleId, '123456');
  assert.equal(JSON.stringify(safe).includes('private'), false);
  assert.equal(Protocol.sanitizeResponse(task, { ...response, linhas: [{ ...response.linhas[0], moeda: 'orb' }] }).rows.length, 0);
  assert.equal(Protocol.sanitizeResponse(task, { ...response, linhas: [{ ...response.linhas[0], moeda: 'unknown' }] }).rows.length, 0);
});

test('history fallback fingerprints are stable and malformed/other transaction types are excluded', () => {
  const task = { kind: 'history-page', type: 'item', currency: 'gold', page: 0, seq: -1 };
  const row = { tipo: 'item', em: '2026-12-12T12:00:00Z', moeda: 'gold', bruto: 100, qtd: 2, ficha: { nome: 'Ancient Stone' }, itemId: 2 };
  const one = Protocol.sanitizeResponse(task, { aba: 'historicoGlobal', pagina: 0, seq: -1, linhas: [row] });
  const two = Protocol.sanitizeResponse(task, { aba: 'historicoGlobal', pagina: 0, seq: -1, linhas: [{ ...row, comprador: 'ignored' }] });
  assert.equal(one.rows[0].fingerprint, two.rows[0].fingerprint);
  assert.equal(one.rows[0].dedupMethod, 'composicao');
  const noCatalogId = Protocol.sanitizeResponse(task, { aba: 'historicoGlobal', pagina: 0, seq: -1,
    linhas: [{ tipo: 'item', em: 1797100000, moeda: 'gold', bruto: 100, qtd: 2, descricao: 'Ancient Stone' }] });
  assert.equal(noCatalogId.rows[0].itemName, 'Ancient Stone');
  assert.equal(noCatalogId.rows[0].itemId, null);
  assert.equal(Protocol.sanitizeResponse(task, { aba: 'historicoGlobal', pagina: 0, seq: -1,
    linhas: [{ ...row, tipo: 'deposito' }, { ...row, moeda: undefined }, { ...row, leilao: true }] }).rows.length, 0);
});

test('history cursor rechecks page zero between deep pages without losing its position', () => {
  const cursor = { pages: { pokemon: 0, item: 0 }, started: {}, recheckNext: {} };
  const sequence = [];
  for (let i = 0; i < 4; i++) {
    const next = Protocol.nextHistoryPage(cursor, 'pokemon'); sequence.push(next.page);
    if (!next.recheck) cursor.pages.pokemon = next.page + 1;
  }
  assert.deepEqual(sequence, [0, 1, 0, 2]);
  assert.equal(cursor.pages.pokemon, 3);
});

test('item catalog and per-item reads stay on public market protocol', () => {
  assert.deepEqual(Protocol.buildRequest({ kind: 'items-catalog' }), {
    t: 'market.atualizar', pedidos: [{ t: 'market.itens', elementos: [], categoria: '' }],
  });
  assert.equal(Protocol.buildRequest({ kind: 'item-page', itemId: 22, currency: 'gold' }).pedidos[0].t, 'market.item');
  assert.equal(Protocol.buildRequest({ kind: 'item-page', itemId: -1, currency: 'gold' }), null);
});

test('item catalog exposes only safe currency availability hints for bootstrap', () => {
  const safe = Protocol.sanitizeResponse({ kind: 'items-catalog' }, { t: 'market', aba: 'itens', resumo: {
    10: { anuncios: true, minGold: 250, minOrb: null, vendedor: 'PRIVATE' },
    11: { anuncios: true, minGold: null, minOrb: 2 },
  } });
  assert.deepEqual(JSON.parse(JSON.stringify(safe)), {
    kind: 'items-catalog', itemIds: [10, 11], itemCurrencies: { 10: { gold: true, orb: false }, 11: { gold: false, orb: true } },
  });
  assert.equal(JSON.stringify(safe).includes('PRIVATE'), false);
});

test('item-page task overrides misleading ficha/type and keeps item fields', () => {
  const task = { kind: 'item-page', itemId: 2, currency: 'gold' };
  const response = { t: 'market', aba: 'item', itemId: 2, moeda: 'gold', linhas: [{
    id: 6002, tipo: 'pokemon', preco: 12345, moeda: 'gold', qtd: 4, categoria: 'consumiveis',
    ficha: { nome: 'Potion', speciesId: 1, level: 5, ivs: { hp: 10 } },
  }] };
  const line = Protocol.sanitizeResponse(task, response).lines[0];
  assert.equal(line.kind, 'item');
  assert.equal(line.itemId, 2);
  assert.equal(line.quantity, 4);
  assert.equal(line.currency, 'Coins');
  assert.equal(line.price, 12345);
  assert.equal(line.category, 'consumiveis');
  assert.equal('pokemon' in line, false);
});

test('legacy item-task records normalize without losing price or observation history', () => {
  const prior = { listingId: '6002', kind: 'pokemon', currency: 'Gemas', itemId: null,
    pokemon: { species: 'Potion', ivTotal: 0 }, species: 'Potion', quantity: 4, category: 'consumiveis',
    firstPrice: 12000, lastPrice: 12345, price: 12345, firstSeenAt: 10, lastSeenAt: 20, seenCount: 3,
    priceChanges: [{ at: 20, from: 12000, to: 12345 }], lastTask: 'item:2:orb' };
  const normalized = Protocol.normalizeStoredItemRecord(prior);
  assert.equal(normalized.kind, 'item');
  assert.equal(normalized.itemId, 2);
  assert.equal(normalized.currency, 'Gemas');
  assert.equal(normalized.quantity, 4);
  assert.equal(normalized.category, 'consumiveis');
  assert.equal(normalized.price, 12345);
  assert.equal(normalized.firstPrice, 12000);
  assert.equal(normalized.lastPrice, 12345);
  assert.deepEqual(normalized.priceChanges, prior.priceChanges);
  assert.equal(normalized.firstSeenAt, 10);
  assert.equal(normalized.lastSeenAt, 20);
  assert.equal(normalized.seenCount, 3);
  assert.equal('pokemon' in normalized, false);
  assert.equal('species' in normalized, false);
});

test('fixture response stores public listing attributes and excludes seller identity', () => {
  const task = { kind: 'pokemon-page', currency: 'gold', page: 0 };
  const response = { t: 'market', aba: 'vitrine', pagina: 0, total: 1, porPagina: 24, linhas: [{
    id: 91357, preco: 24000000, moeda: 'gold', vendedor: { nick: 'PRIVATE-NICK' }, comprador: 'PRIVATE-BUYER',
    ficha: { nome: 'Furious Scizor', speciesId: 212, level: 100, potencia: 3,
      ivs: { hp: 22, atk: 21, def: 20, spatk: 21, spdef: 22, speed: 23 },
      nota: 3.538, quality: 1.727, shiny: false, zMove: false, tmElemental: 'fire', tmAoe: true, refinoTotal: 1 },
  }] };
  const safe = Protocol.sanitizeResponse(task, response);
  assert.equal(safe.pageCount, 1);
  assert.equal(safe.lines.length, 1);
  assert.equal(safe.lines[0].pokemon.species, 'Furious Scizor');
  assert.equal(safe.lines[0].pokemon.ivTotal, 129);
  assert.equal(safe.lines[0].pokemon.individualIVs.speed, 23);
  assert.equal(Object.keys(safe.lines[0].pokemon.individualIVs).length, 6);
  assert.equal(safe.lines[0].pokemon.aoeTm, true);
  assert.equal(safe.lines[0].pokemon.zMove, true);
  assert.equal(safe.lines[0].pokemon.zState, 'present');
  assert.equal(safe.lines[0].pokemon.extrasKnown, true);
  assert.equal(JSON.stringify(safe).includes('PRIVATE-NICK'), false);
  assert.equal(JSON.stringify(safe).includes('PRIVATE-BUYER'), false);
  assert.equal(Protocol.sanitizeResponse({ ...task, page: 1 }, response), null);
});

test('Z is confirmed from tmElemental and absence keeps missing/null/malformed distinct', () => {
  const task = { kind: 'pokemon-page', currency: 'gold', page: 0 };
  const line = ficha => Protocol.sanitizeResponse(task, { t: 'market', aba: 'vitrine', pagina: 0,
    total: 1, porPagina: 24, linhas: [{ id: 1, preco: 100, moeda: 'gold', ficha }] }).lines[0].pokemon;
  const base = { nome: 'Typhlosion', level: 100, potencia: 4, iv: 120, nota: 3.5,
    quality: 1.4, shiny: false, tmAoe: false, refinoTotal: 0 };
  assert.equal(line({ ...base, tmElemental: 'FIRE' }).zState, 'present');
  assert.equal(line({ ...base, tmElemental: null }).zState, 'none');
  assert.equal(line(base).zState, 'missing');
  assert.equal(line({ ...base, tmElemental: {}, zMove: null }).zState, 'malformed');
});

test('zero-result pages and gem listings retain their separate currency', () => {
  const task = { kind: 'pokemon-page', currency: 'orb', page: 0 };
  const data = Protocol.sanitizeResponse(task, { t: 'market', aba: 'vitrine', pagina: 0,
    total: 0, porPagina: 24, linhas: [{ id: 1, preco: 15, moeda: 'orb', tipo: 'pokemon', ficha: { nome: 'P5 Rhyperior' } }] });
  assert.equal(data.currency, 'Gemas');
  const manual = { t: 'market', aba: 'vitrine', pagina: 0, moeda: 'gold', linhas: [] };
  assert.equal(Protocol.sanitizeResponse(task, manual), null);
  const card = { id: 1, preco: 15, moedaId: 'orb', ficha: { nome: 'Dragonite' } };
  const sample = Protocol.sanitizeLine({ ...card, meu: true, leilao: true }, 'gold');
  assert.equal(sample.currency, 'Gemas');
  assert.equal(sample.own, true);
  assert.equal(sample.auction, true);
  assert.equal(data.pageCount, 1);
  assert.equal(data.lines[0].currency, 'Gemas');
  assert.equal(data.lines[0].pokemon.shiny, null);
  assert.equal(data.lines[0].pokemon.extrasKnown, false);
});

test('speed is preserved when present; missing individual IV remains unknown without changing total', () => {
  const task = { kind: 'pokemon-page', currency: 'gold', page: 0 };
  const response = { t: 'market', aba: 'vitrine', pagina: 0, total: 1, porPagina: 24, linhas: [{
    id: 333, preco: 1000, moeda: 'gold', ficha: { nome: 'Garchomp', ivTotal: 141,
      ivs: { hp: 20, atk: 21, def: 22, spatk: 23, spdef: 24 } },
  }] };
  const safe = Protocol.sanitizeResponse(task, response).lines[0].pokemon;
  assert.equal(safe.ivTotal, 141);
  assert.equal(safe.individualIVs.speed, undefined);
  assert.equal(Object.keys(safe.individualIVs).length, 5);
  delete response.linhas[0].ficha.ivTotal;
  assert.equal(Protocol.sanitizeResponse(task, response).lines[0].pokemon.ivTotal, null);
});

test('collector runs without panel visibility, pauses on public market modal, and resumes cursor', () => {
  assert.match(collectorSource, /index\.cursor = task/);
  assert.match(collectorSource, /index\.queue = itemQueue/);
  assert.match(schedulerSource, /resumePage % 10/);
  assert.match(collectorSource, /itemCounter >= 10/);
  assert.match(collectorSource, /startWarmup\(mainCursor\)/);
  assert.match(collectorSource, /warmupDone/);
  assert.match(collectorSource, /warmup\.idsByCurrency = Object\.fromEntries/);
  assert.match(collectorSource, /responsesSincePrune >= 50/);
  assert.match(collectorSource, /expiredIds/);
  assert.match(collectorSource, /firstPrice: Number\(old\.firstPrice/);
  assert.match(collectorSource, /const legacyChanges = Array\.isArray\(old\.priceChanges\)/);
  assert.match(collectorSource, /overlappingKeys/);
  assert.match(collectorSource, /\[\.\.\.existingChanges, \.\.\.legacyChanges\]/);
  assert.match(collectorSource, /task\.kind === 'pokemon-page' && task\.currency === 'gold'/);
  assert.match(collectorSource, /Scheduler\.afterPokemonPages\(key\)/);
  assert.match(collectorSource, /Protocol\.normalizeStoredItemRecord\(value\)/);
  assert.match(collectorSource, /Protocol\.normalizeStoredItemRecord\(existing\[key\], taskInfo\)/);
  assert.match(collectorSource, /Protocol\.normalizeStoredItemRecord\(row\)/);
  assert.match(collectorSource, /nextRotatingGoldItem/);
  assert.match(collectorSource, /done\.page \+ 1\) % 7/);
  assert.match(collectorSource, /feira-lab:global:v1/);
  assert.match(collectorSource, /MAX_BACKOFF = 300000/);
  assert.match(collectorSource, /MIN_MS = 7000/);
  assert.match(collectorSource, /#modal:not\(\.hidden\) \.modal-caixa\[data-modal="community"\]/);
  assert.doesNotMatch(collectorSource, /market\.(?:comprar|criar|cancelar)|\.click\(|XMLHttpRequest|fetch\(/);
  assert.match(collectorSource, /lastSeenAt: now/);
  assert.doesNotMatch(collectorSource, /sold|vendeu|markSold/i);
});

test('normaliza lotes com multiplicador no nome e preserva a chave de deduplicação antiga',()=>{
 const task={kind:'history-page',type:'item',currency:'gold',page:0,seq:-9};
 const row={tipo:'item',moeda:'gold',em:1797049287230,bruto:27610000,descricao:'502× Earth Stone'};
 const result=Protocol.sanitizeResponse(task,{aba:'historicoGlobal',seq:-9,pagina:0,linhas:[row]}).rows[0];
 assert.equal(result.unitPrice,55000);assert.equal(result.quantity,502);
 assert.equal(result.itemName,'Earth Stone');
 const legacy={kind:'item',itemName:'502× Earth Stone',gross:27610000,quantity:1,quantityInferred:true,fingerprint:'old'};
 const restored=Protocol.normalizeSale(legacy);
 assert.equal(restored.unitPrice,55000);assert.equal(restored.fingerprint,'old');
 assert.equal(legacy.quantity,1);
 assert.deepEqual(Protocol.normalizeSale(restored),restored);
 assert.equal(Protocol.normalizeSale({...legacy,itemName:'1.000 × Water Stone'}).quantity,1000);
 assert.equal(Protocol.normalizeSale({...legacy,itemName:'2x Item raro',quantity:4,quantityInferred:false}).quantity,4);
 assert.equal(Protocol.normalizeSale({...legacy,kind:'pokemon'}).quantity,1);
});
