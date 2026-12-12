'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../extension/src/core.js');

const dataDir = path.join(__dirname, '../extension/data');
const model = JSON.parse(fs.readFileSync(path.join(dataDir, 'model.json'), 'utf8'));
const sales = JSON.parse(fs.readFileSync(path.join(dataDir, 'sales.json'), 'utf8'));
const index = Core.buildIndex(sales);
const query = { species: 'Furious Scizor', level: 100, power: 1, iv: 129,
  note: 3.570, quality: 1.787, currency: 'Coins', purchasePrice: 23000000,
  days: 3, extraKnown: true, shiny: false, zMove: false, aoeTm: false, refinement: 0 };

test('uses the paid-days fee and requested 15% margin formulas', () => {
  assert.equal(Core.maxBuyFormula(40000000), Math.floor(.85 * 40000000 / 1.15 - 300000));
  assert.equal(Core.netFormula(40000000, 23000000), .85 * 40000000 - 23000000 - 300000);
  assert.equal(Core.maxBuyFormula(40000000, 5), Math.floor(.85 * 40000000 / 1.15 - 500000));
});

test('the Scizor example returns a signal only with 10 close, exact-power neighbors', () => {
  const result = Core.evaluate(query, { index, model, now: model.trainingMaxAt + 3600000 });
  assert.equal(result.valid, true, result.reasons.join(' | '));
  assert.ok(result.n >= 10 && result.n <= 20);
  assert.equal(result.sampleSales, 578);
  assert.ok(result.conservativePrice <= result.compP25);
  assert.ok(result.conservativePrice <= result.modelP25Weighted);
  assert.ok(result.maxBuy <= Core.maxBuyFormula(result.conservativePrice));
  assert.ok(result.projectedNet < (0.85 * result.conservativePrice - query.purchasePrice));
  assert.equal(result.projectedNet < 0, true,
    'o exemplo de 23M deve continuar disponível como cenário de prejuízo, nunca como oferta positiva');
});

test('volume >=30 is only the first gate; sparse and out-of-scope attributes refuse a signal', () => {
  const sparse = { ...query, species: 'Rhyperior', level: 100, note: 3.7, iv: 120, quality: 1.75 };
  const result = Core.evaluate(sparse, { index, model, now: model.trainingMaxAt + 3600000 });
  assert.ok(result.sampleSales >= 30);
  assert.ok(result.n < 10 || !result.valid);
  assert.equal(Core.evaluate({ ...query, power: 5 }, { index, model, now: model.trainingMaxAt + 3600000 }).n >= 10,
    Core.evaluate({ ...query, power: 5 }, { index, model, now: model.trainingMaxAt + 3600000 }).valid);
});

test('blocks unsupported currency, shiny, Z-Move, AoE, refino, missing extras status, and stale data', () => {
  for (const patch of [{ currency: 'Gemas' }, { shiny: true }, { zMove: true }, { aoeTm: true },
    { refinement: 1 }, { extraKnown: false }]) {
    const result = Core.evaluate({ ...query, ...patch }, { index, model, now: model.trainingMaxAt + 3600000 });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.length);
  }
  const stale = Core.evaluate(query, { index, model, now: model.trainingMaxAt + 8 * Core.DAY });
  assert.equal(stale.valid, false);
  assert.ok(stale.reasons.some(reason => reason.includes('7 dias')));
});

test('visible comparable asks can cap the resale value down but never raise it', () => {
  const normal = Core.evaluate(query, { index, model, now: model.trainingMaxAt + 3600000 });
  const offer = { ...query, listingId: '222', price: normal.conservativePrice - 100000,
    currency: 'Coins', extraKnown: true, zMove: false, aoeTm: false, refinement: 0 };
  const capped = Core.evaluate({ ...query, listingId: '111' }, { index, model, offers: [offer], now: model.trainingMaxAt + 3600000 });
  assert.equal(capped.askCapApplied, true);
  assert.equal(capped.conservativePrice, offer.price);
  assert.ok(capped.conservativePrice <= normal.conservativePrice);
});

test('concentration sensitivity downgrades confidence without alleging bots', () => {
  const result = Core.evaluate({ ...query, species: 'Rhyperior' }, { index, model, now: model.trainingMaxAt + 3600000 });
  assert.equal(result.concentrationWarning, true);
  assert.ok(result.confidence === 'baixa' || !result.valid);
  assert.match(model.buyerConcentration.interpretation, /não identifica/);
  assert.equal(model.marketStats.Rhyperior.buyerMedianRatio, 1.3);
});

test('package data has no identities and evaluation is pre-indexed and fast', () => {
  for (const row of sales) {
    assert.equal('buyer' in row, false);
    assert.equal('seller' in row, false);
    assert.equal('_buyer' in row, false);
  }
  const start = performance.now();
  for (let i = 0; i < 100; i++) Core.evaluate(query, { index, model, now: model.trainingMaxAt + 3600000 });
  const averageMs = (performance.now() - start) / 100;
  assert.ok(averageMs < 50, `média por simulação foi ${averageMs.toFixed(2)} ms`);
});

test('JavaScript quantile-tree inference matches the reproducible Python parity fixture', () => {
  const parity = JSON.parse(fs.readFileSync(path.join(dataDir, 'parity.json'), 'utf8'));
  for (const [key, expected] of Object.entries(parity.expected)) {
    const actual = Core.predictQuantile(model.quantiles[key], parity.query);
    assert.ok(Math.abs(actual - expected) <= Math.max(1e-4, expected * 1e-10), `${key}: ${actual} vs ${expected}`);
  }
});
