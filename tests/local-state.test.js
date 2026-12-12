'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const State = require('../extension/src/local-state.js');

test('undo refunds only the latest open manual scenario and preserves sightings and other entries', () => {
  const state = {
    virtualCoins: 66700000,
    sightings: { 'ad-1': { listingId: 'ad-1', seenCount: 7, price: 24000000 } },
    positions: [
      { id: 'manual-2', listingId: null, status: 'simulated-open', purchasePrice: 23000000, pensionPaid: 300000 },
      { id: 'listed-1', listingId: 'ad-1', status: 'simulated-open', purchasePrice: 1000000, pensionPaid: 300000 },
    ],
    events: [
      { id: 'obs-1', type: 'opportunity-observed', listingId: 'ad-1' },
      { id: 'manual-1', type: 'virtual-buy-simulation', listingId: null },
      { id: 'manual-2', type: 'virtual-buy-simulation', listingId: null },
    ],
  };
  const beforeSightings = structuredClone(state.sightings);
  assert.equal(State.latestUndoableManual(state).position.id, 'manual-2');
  assert.equal(State.undoLatestManualScenario(state, 'manual-2'), true);
  assert.equal(state.virtualCoins, 90000000);
  assert.deepEqual(state.sightings, beforeSightings);
  assert.deepEqual(state.positions.map(position => position.id), ['listed-1']);
  assert.deepEqual(state.events.map(event => event.id), ['obs-1', 'manual-1']);
  assert.equal(State.undoLatestManualScenario(state, 'manual-1'), false);
});

test('CSV rows export deduplicated sightings, read types, refresh counts and price changes', () => {
  const state = {
    sightings: { 'ad-2': { listingId: 'ad-2', species: 'Furious Scizor', price: 24000000,
      firstSeenAt: 1000, lastSeenAt: 3000, seenCount: 3, passiveReadCount: 2,
      refreshConfirmedCount: 1, lastReadType: 'refresh confirmado', level: 100,
      power: 3, iv: 101, note: 3.538, quality: 1.727,
      priceChanges: [{ at: 3000, from: 24000000, to: 23000000 }] } },
    events: [{ id: 'obs-2', type: 'opportunity-observed', at: 1000, listingId: 'ad-2' }],
  };
  const rows = State.observationRows(state, timestamp => String(timestamp));
  assert.equal(rows.length, 3);
  assert.ok(rows[0].includes('refresh_confirmados'));
  assert.equal(rows[1][0], 'observacao');
  assert.equal(rows[1][8], 3);
  assert.equal(rows[1][9], 1);
  assert.equal(rows[1][10], 'refresh confirmado');
  assert.match(rows[1][16], /24000000/);
});

test('price history migration preserves exact changes and labels endpoint-only differences honestly', () => {
  const actual = [{ at: 2000, from: 300, to: 250 }];
  assert.deepEqual(State.priceChangeHistory({ priceChanges: actual, firstPrice: 300, lastPrice: 250 }), actual);
  const recovered = State.priceChangeHistory({ firstPrice: 300, lastPrice: 250, firstSeenAt: 1000, lastSeenAt: 5000 });
  assert.deepEqual(recovered[0].observedBetween, [1000, 5000]);
  assert.equal(recovered[0].from, 300);
  assert.equal(recovered[0].to, 250);
  assert.match(recovered[0].source, /horário exato.*desconhecido/);
  assert.deepEqual(State.priceChangeHistory({ firstPrice: 300, lastPrice: 300 }), []);
});
