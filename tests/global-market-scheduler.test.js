'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Scheduler = require('../extension/src/global-market-scheduler.js');

test('full market cycle visits Coins, Gemas, item catalog/items, then starts Coins again', () => {
  const goldEnd = Scheduler.afterPokemonPages('gold');
  assert.deepEqual(goldEnd, { kind: 'pokemon-page', currency: 'orb', page: 0 });
  const gemsEnd = Scheduler.afterPokemonPages('orb');
  assert.deepEqual(gemsEnd, { kind: 'items-catalog' });
  const itemQueueExhausted = Scheduler.afterItems();
  assert.deepEqual(itemQueueExhausted, { kind: 'pokemon-page', currency: 'gold', page: 0 });
});

test('recent page probes keep the scan moving and revisit Coins during long Gemas sweeps', () => {
  assert.deepEqual(Scheduler.continuePokemonPages('gold', 10), {
    kind: 'pokemon-page', currency: 'gold', page: 0, resumePage: 10, refreshPage: true,
  });
  assert.deepEqual(Scheduler.continuePokemonPages('orb', 10), {
    kind: 'pokemon-page', currency: 'gold', page: 0, resumePage: 10, resumeGems: true,
  });
});
