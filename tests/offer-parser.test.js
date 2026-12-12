'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Parser = require('../extension/src/offer-parser.js');

function fakeNode(spec = {}) {
  const classes = new Set(spec.classes || []);
  return {
    textContent: spec.text || '',
    title: spec.attributes?.title || '',
    dataset: spec.dataset || {},
    classList: { contains: name => classes.has(name) },
    getAttribute: key => spec.attributes?.[key] ?? null,
    querySelector: selector => spec.descendants?.includes(selector) ? {} : null,
    querySelectorAll: selector => selector === 'img' ? (spec.images || []).map(image => fakeNode({ attributes: image })) : [],
  };
}

function cardFrom(fixture) {
  const classes = new Set(fixture.classes);
  const nodes = Object.fromEntries(Object.entries(fixture.nodes).map(([selector, spec]) =>
    [selector, spec ? fakeNode(spec) : null]));
  return {
    classList: { contains: name => classes.has(name) },
    querySelector: selector => nodes[selector] ?? null,
  };
}

test('parses the current visible PokeIdle offer schema and holds its listing ID', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/market-card-current.json'), 'utf8'));
  const offer = Parser.parseCard(cardFrom(fixture), 1797025700000);
  assert.deepEqual({ id: offer.listingId, species: offer.species, level: offer.level,
    power: offer.power, iv: offer.iv, note: offer.note, quality: offer.quality,
    price: offer.price, currency: offer.currency, retainedUntil: offer.retainedUntil,
    extraKnown: offer.extraKnown }, {
    id: '482910', species: 'Furious Scizor', level: 100, power: 1, iv: 129,
    note: 3.57, quality: 1.787, price: 23000000, currency: 'Coins',
    retainedUntil: 1797025800000, extraKnown: true,
  });
  assert.equal('seller' in offer, false);
  assert.equal('buyer' in offer, false);
  assert.equal(offer.individualIVs, null);
});

test('rejects cards without an ad ID, merged species cards, and closed auctions', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/market-card-current.json'), 'utf8'));
  const noId = structuredClone(fixture); delete noId.nodes['.cm-fav[data-fav]'];
  assert.equal(Parser.parseCard(cardFrom(noId)), null);
  for (const cls of ['cm-card-especie', 'cm-card-selecao', 'leilao', 'cm-fechado']) {
    const copy = structuredClone(fixture); copy.classes.push(cls);
    assert.equal(Parser.parseCard(cardFrom(copy)), null);
  }
});

test('detects Gemas, shiny, TM extras, and refino without guessing individual IVs', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/market-card-current.json'), 'utf8'));
  let copy = structuredClone(fixture);
  copy.nodes['.cm-rodape .cm-preco'].classes.push('orb');
  assert.equal(Parser.parseCard(cardFrom(copy)).currency, 'Gemas');
  copy = structuredClone(fixture); copy.classes.push('shiny');
  assert.equal(Parser.parseCard(cardFrom(copy)).shiny, true);
  copy = structuredClone(fixture); copy.nodes['.cm-tm'] = { text: 'TM AoE · Z-Move' };
  const extra = Parser.parseCard(cardFrom(copy));
  assert.equal(extra.aoeTm, true);
  assert.equal(extra.zMove, true);
  copy = structuredClone(fixture); copy.nodes['.selo-refino'] = { text: '+2' };
  assert.equal(Parser.parseCard(cardFrom(copy)).refinement, 2);
});

test('detects Z and AoE from current selo classes when the badge has no text', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/market-card-current.json'), 'utf8'));
  const copy = structuredClone(fixture);
  copy.nodes['.cm-tm'] = { text: '', descendants: ['.tm-selo.tm-selo-cat', '.tm-selo.aoe'] };
  const offer = Parser.parseCard(cardFrom(copy));
  assert.equal(offer.zMove, true);
  assert.equal(offer.aoeTm, true);
});

test('parses exact and abbreviated Coins prices safely', () => {
  assert.equal(Parser.parsePrice(fakeNode({ text: '23M', attributes: { title: '23000000' } })), 23000000);
  assert.equal(Parser.parsePrice(fakeNode({ text: '1,5B' })), 1500000000);
  assert.equal(Parser.parsePrice(fakeNode({ text: '23.000.000' })), 23000000);
});

test('accepts the live nested ouro price badge and rejects an unidentified currency', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/market-card-current.json'), 'utf8'));
  const coin = Parser.parseCard(cardFrom(fixture));
  assert.equal(coin.currency, 'Coins');
  assert.equal(coin.price, 23000000);
  const unknown = structuredClone(fixture);
  unknown.nodes['.cm-rodape .cm-preco'].descendants = [];
  unknown.nodes['.cm-rodape .cm-preco'].images = [];
  unknown.nodes['.cm-rodape .cm-preco'].text = '24M';
  delete unknown.nodes['.cm-rodape .cm-preco'].attributes.title;
  assert.equal(Parser.parseCard(cardFrom(unknown)).currency, 'Unknown');
});

test('parses a realistic page-two offer card with abbreviated title and native markup classes', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/market-card-page2.json'), 'utf8'));
  const offer = Parser.parseCard(cardFrom(fixture), 1797025700000);
  assert.deepEqual({ id: offer.listingId, species: offer.species, level: offer.level, power: offer.power,
    iv: offer.iv, quality: offer.quality, note: offer.note, price: offer.price, currency: offer.currency },
  { id: '482911', species: 'Furious Scizor', level: 100, power: 3, iv: 101,
    quality: 1.727, note: 3.538, price: 24000000, currency: 'Coins' });
  assert.equal(offer.complete, true);
});
