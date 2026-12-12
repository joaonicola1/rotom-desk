'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Protocol = require('../extension/src/global-market-protocol.js');
const Scheduler = require('../extension/src/global-market-scheduler.js');

class DetailEvent extends Event { constructor(type, init = {}) { super(type); this.detail = init.detail; } }

test('history collector persists sanitized sales separately and resumes offer cursor', async () => {
  const values = {
    'feiraLab:global-enabled': true,
    'feiraLab:history-enabled': true,
    'feira-lab:history:v1:index': { ids: [], pages: { pokemon: 1, item: 0 }, seq: -4,
      turns: 0, pagesRead: 0, errors: 0, gaps: 0, noId: 0, duplicates: 0, bytes: 0,
      enabled: true, typeCursor: 1, started: { pokemon: true, item: false }, recheckNext: { pokemon: true, item: false } },
    'feira-lab:global:v1:index': { ids: [], species: {}, pages: {}, itemIds: [], warmupDone: true,
      cursor: { kind: 'history-page', type: 'pokemon', currency: 'gold', page: 0, seq: -5,
        recheck: true, cursorBefore: { typeCursor: 1, pages: { pokemon: 1, item: 0 },
          started: { pokemon: true, item: false }, recheckNext: { pokemon: true, item: false } },
        resumeTask: { kind: 'pokemon-page', currency: 'gold', page: 9 } } },
  };
  const timers = new Map(); let timerId = 0;
  const chrome = { runtime: { lastError: null }, storage: { local: {
    get(keys, cb) { const result = {}; for (const key of (Array.isArray(keys) ? keys : [keys])) if (key in values) result[key] = structuredClone(values[key]); cb(result); },
    set(patch, cb) { Object.assign(values, structuredClone(patch)); cb?.(); },
    remove(keys, cb) { for (const key of keys) delete values[key]; cb?.(); },
    getBytesInUse(_keys, cb) { cb(Buffer.byteLength(JSON.stringify(values))); },
  }, onChanged: { addListener() {} } } };
  const window = new EventTarget(), emitted = [];
  window.addEventListener('feira-lab:global-task', event => emitted.push(JSON.parse(event.detail)));
  const context = vm.createContext({ window, chrome, document: { querySelector: () => null },
    CustomEvent: DetailEvent, Event, Blob, TextEncoder, crypto: globalThis.crypto,
    setTimeout: (cb) => { const id = ++timerId; timers.set(id, cb); return id; },
    clearTimeout: id => timers.delete(id), Date, structuredClone, console });
  context.globalThis = context;
  const src = path.join(__dirname, '../extension/src');
  for (const file of ['global-market-protocol.js','global-market-scheduler.js','global-market-collector.js'])
    vm.runInContext(fs.readFileSync(path.join(src, file), 'utf8'), context, { filename: file });
  const collector = context.__FeiraLabGlobalCollector;
  await collector.toggleHistory(true); // waits for initial storage migration/load
  window.dispatchEvent(new DetailEvent('feira-lab:bridge-status', { detail: JSON.stringify({ state: 'ready' }) }));
  const scheduled = [...timers.values()].at(-1); await scheduled();
  const task = emitted.at(-1);
  assert.equal(task.kind, 'history-page');
  assert.equal(task.seq, -5);
  const sale = Protocol.sanitizeResponse(task, { t: 'market.historicoGlobal', aba: 'historicoGlobal',
    pagina: 0, seq: -5, total: 1, porPagina: 30, temMais: false,
    linhas: [{ tipo: 'pokemon', em: 1797100000, moeda: 'gold', bruto: 500, qtd: 1,
      comprador: 'PRIVATE BUYER', vendedor: 'PRIVATE SELLER', ficha: { nome: 'Garchomp', speciesId: 445,
        level: 100, potencia: 3, iv: 120, nota: 3.5, quality: 1.7 } }] });
  window.dispatchEvent(new DetailEvent('feira-lab:market-result', { detail: JSON.stringify({ task, data: sale, receivedAt: Date.now() }) }));
  await new Promise(resolve => setImmediate(resolve));
  const rows = await collector.exportHistoryRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'pokemon');
  assert.equal(JSON.stringify(values).includes('PRIVATE'), false);
  assert.equal(values['feira-lab:global:v1:index'].cursor.kind, 'pokemon-page');
  assert.equal(values['feira-lab:global:v1:index'].cursor.page, 9);
  assert.ok(Object.keys(values).some(key => key.startsWith('feira-lab:history:v1:sale:')));
});
