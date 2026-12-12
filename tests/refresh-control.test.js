'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Refresh = require('../extension/src/refresh-control.js');

function button({ label = '', title = '', text = '', icon = false, visible = true,
  type = 'button', tagName = 'BUTTON', classes = ['cm-atualizar'], disabled = false,
  ariaDisabled = 'false' } = {}) {
  return {
    tagName, disabled, textContent: text,
    classList: { contains: name => classes.includes(name) },
    getClientRects: () => visible ? [{}] : [],
    getAttribute: name => ({ type, 'aria-label': label, title, 'aria-disabled': ariaDisabled }[name] ?? null),
    querySelector: selector => selector === 'svg' && icon ? {} : null,
  };
}
function doc(nodes) { return { querySelectorAll: selector => selector === '[id="cm-atualizar"]' ? nodes : [] }; }

test('identifies the unique visible native control across English and translated labels', () => {
  for (const candidate of [
    button({ label: 'Refresh', title: 'Refresh market' }),
    button({ label: 'Atualizar', text: 'Atualizar' }),
    button({ title: 'Actualiser le marché', text: 'Actualiser' }),
    button({ text: 'Refresh', icon: true }),
    button({ text: '', icon: true }),
  ]) {
    const result = Refresh.identify(doc([candidate]));
    assert.equal(result.ok, true, result.reason);
    assert.equal(result.button, candidate);
  }
});

test('pauses for missing, hidden, ambiguous, or structurally changed controls', () => {
  assert.equal(Refresh.identify(doc([])).ok, false);
  assert.equal(Refresh.identify(doc([button({ visible: false })])).ok, false);
  assert.equal(Refresh.identify(doc([button(), button()])).ok, false);
  assert.equal(Refresh.identify(doc([button({ tagName: 'DIV' })])).ok, false);
  assert.equal(Refresh.identify(doc([button({ type: 'submit' })])).ok, false);
  assert.equal(Refresh.identify(doc([button({ classes: ['cm-outra-acao'], icon: true })])).ok, false);
});

test('reports native cooldown state separately from button identity', () => {
  const result = Refresh.identify(doc([button({ label: 'Refresh', ariaDisabled: 'true' })]));
  assert.equal(result.ok, true);
  assert.equal(result.disabled, true);
});
