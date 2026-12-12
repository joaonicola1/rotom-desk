'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../extension/src/core.js');
const Auto = require('../extension/src/auto-sim.js');
const Protocol = require('../extension/src/global-market-protocol.js');
const root = path.join(__dirname, '../extension/data');
const model = JSON.parse(fs.readFileSync(path.join(root, 'model.json'), 'utf8'));
const sales = JSON.parse(fs.readFileSync(path.join(root, 'sales.json'), 'utf8'));

function store() {
  const values = {}; let writes = 0;
  return { get: async key => ({ [key]: structuredClone(values[key]) }),
    set: async patch => { Object.assign(values, structuredClone(patch)); writes++; },
    values, get writes() { return writes; } };
}
function engine(db = store(), options = {}) {
  return Auto.createEngine({ Core, model, sales, storage: db,
    options: { participants: 1, resaleChance: 1, ...options } });
}
function pokemon(id, fields = { tmElemental: null }, price = 10000000, retained = Date.parse('2026-12-12T15:18:40Z')) {
  return Protocol.sanitizeLine({ id, tipo: 'pokemon', preco: price, moeda: 'gold', estado: 'aberto',
    compravelEm: retained, ficha: { nome: 'Enraged Typhlosion', speciesId: 2022, level: 100,
      potencia: 4, iv: 120, nota: 3.591, quality: 1.414, shiny: false, tmAoe: false,
      refinoTotal: 0, ...fields } }, 'gold', 'pokemon');
}

test('auto simulator exports CommonJS and keeps wallet separate from manual key', async () => {
  const db = store(), sim = engine(db);
  const now = Date.parse('2026-12-12T15:18:10Z');
  await sim.load(); await sim.observe([pokemon(3315969)], now);
  assert.equal(sim.snapshot().reserved, 10300000);
  assert.equal(sim.snapshot().wallet, 90000000);
  assert.equal(db.values['feira-lab:simulation:v1'], undefined);
  assert.equal(typeof sim.setItemsEnabled, 'function');
  assert.equal(typeof sim.exportRows, 'function');
});

test('new tmElemental blocks acquisition and missing marker stays conditional', async () => {
  const now = Date.parse('2026-12-12T15:18:10Z');
  const z = engine(); await z.load(); await z.observe([pokemon(3315968, { tmElemental: 'FIRE' })], now);
  assert.equal(z.snapshot().reserved, 0);
  const conditional = engine(); await conditional.load();
  await conditional.observe([pokemon(3315969, { tmElemental: null })], now);
  const record = conditional.snapshot().ledger.find(row => row.type === 'reservation');
  assert.equal(record?.conditionalZ, false); // null on a schema-complete ficha means no Z.
  const missing = Protocol.sanitizeLine({ id: 77, tipo: 'pokemon', preco: 100, moeda: 'gold', estado: 'aberto',
    compravelEm: now + 10000, ficha: { nome: 'Enraged Typhlosion', level: 100, potencia: 4,
      iv: 120, nota: 3.591, quality: 1.414, shiny: false, tmAoe: false, refinoTotal: 0 } }, 'gold', 'pokemon');
  assert.equal(missing.pokemon.zState, 'missing');
});

test('repeated tick with no due events does not rewrite local ledger each second', async () => {
  const db = store(), sim = engine(db);
  await sim.load(); const writes = db.writes;
  for (let second = 0; second < 10; second++) await sim.tick(Date.parse('2026-12-12T15:18:10Z') + second * 1000);
  assert.ok(db.writes - writes <= 1);
});

test('automatic item ROI setting accepts 7% at 5% and refuses it at 10%; default remains 15%', async () => {
  const now = Date.parse('2026-12-12T15:18:10Z');
  const market = Array.from({ length: 6 }, (_, i) => ({ listingId: `stone-${i}`, kind: 'item', itemId: 2,
    itemName: 'Ancient Stone', currency: 'Coins', price: 100, quantity: 10, quantityKnown: true,
    observedState: 'aberto', stateExplicit: true }));
  const target = { listingId: 'target', kind: 'item', itemId: 2, itemName: 'Ancient Stone', currency: 'Coins',
    price: 78, quantity: 1, quantityKnown: true, observedState: 'aberto', stateExplicit: true, retainedUntil: now + 120000 };
  const five = engine(undefined, { roiTarget: .05 }); await five.load(); await five.observe([...market, target], now);
  assert.equal(five.snapshot().candidates, 1);
  assert.equal(five.snapshot().options.roiTarget, .05);
  const ten = engine(undefined, { roiTarget: .10 }); await ten.load(); await ten.observe([...market, target], now);
  assert.equal(ten.snapshot().candidates, 0);
  assert.equal(ten.snapshot().rejections['sem margem mínima de 10% após comissão'], 1);
  assert.equal(Auto.DEFAULTS.roiTarget, .15);
});

test('AUTO ROI is passed to Pokémon evaluation, manual Core calls remain at default 15%', async () => {
  const at = Date.parse('2026-12-12T15:18:10Z');
  let observedTarget = null;
  const spyCore = { ...Core, evaluate: (query, context) => { observedTarget = query.roiTarget; return Core.evaluate(query, context); } };
  const sim = Auto.createEngine({ Core: spyCore, model, sales, storage: store(), options: { roiTarget: .20 } });
  await sim.load(); await sim.observe([pokemon(771122, { tmElemental: null }, 10000000, at + 120000)], at);
  assert.equal(observedTarget, .20);
  // Core's API stays backwards compatible and manual requests without roiTarget keep 15%.
  const q = { species: 'Enraged Typhlosion', level: 100, power: 4, iv: 120, note: 3.591, quality: 1.414,
    currency: 'Coins', extraKnown: true, purchasePrice: 1, days: 3 };
  const manual = Core.evaluate(q, { index: Core.buildIndex(sales), model, offers: [], now: at });
  assert.equal(manual.roiTarget, .15);
  assert.equal(Core.maxBuyFormula(10000000), Math.floor(.85 * 10000000 / 1.15 - 300000));
});

test('AUTO ROI persists across reload without changing the existing virtual wallet', async () => {
  const db = store(), first = engine(db);
  await first.load(); const wallet = first.snapshot().wallet;
  await first.configure({ roiTarget: .20 });
  const reloaded = engine(db); await reloaded.load();
  assert.equal(reloaded.snapshot().options.roiTarget, .20);
  assert.equal(reloaded.snapshot().wallet, wallet);
});
