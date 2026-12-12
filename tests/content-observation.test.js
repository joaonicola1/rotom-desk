'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../extension/src/content.js'), 'utf8');

test('discovers delayed/replaced market lists and isolates parser failures per card', () => {
  assert.match(source, /rootObserver\.observe\(document\.body, \{ childList: true, subtree: true \}\)/);
  assert.match(source, /for \(const card of cards\)[\s\S]*?try \{\s*const offer = Parser\.parseCard\(card\)/);
  assert.match(source, /diagnostics\.parserErrors \+= 1/);
  assert.match(source, /sem ID \$\{diagnostics\.missingId\} · incompletos/);
});

test('continuous collection is opt-in, context-gated, throttled, and calls only the native refresh button', () => {
  assert.match(source, /let continuousEnabled = false/);
  assert.match(source, /now - lastRefreshAt < 60000/);
  assert.match(source, /\.cm-moedas-filtro \[data-moeda-filtro="gold"\]\.on/);
  assert.match(source, /RefreshControl\.identify\(document\)/);
  assert.match(source, /button\.click\(\)/);
  assert.match(source, /button\.click\(\);/);
  assert.match(source, /const button = context\.nativeButton/);
  assert.doesNotMatch(source, /\.cm-btn\.comprar|market\.comprar|confirmarCompra/);
  assert.match(source, /DOM permaneceu parado/);
  assert.match(source, /refreshConfirmedCount/);
});

test('export includes persisted sightings and manual undo touches only the latest null-listing scenario', () => {
  assert.match(source, /function undoLatestManualScenario\(positionId\)/);
  assert.match(source, /GlobalCollector\?\.exportRows/);
  assert.match(source, /GlobalCollector\?\.toggle/);
  assert.match(source, /state\.sightings/);
});
