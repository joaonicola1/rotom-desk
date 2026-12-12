'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto, createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const read = file => readFileSync(join(__dirname, '../extension', file), 'utf8');

test('o pacote público une os três módulos, sem histórico de instalação', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.name, 'Rotom Desk');
  const files = manifest.content_scripts.flatMap(bundle => bundle.js);
  for (const name of ['dock.js', 'src/content.js', 'src/capture/page.js', 'src/pvp/panel.js']) {
    assert.equal(files.filter(file => file === name).length, 1);
  }
  const sandbox = {};
  runInNewContext(read('src/local-seed.js'), sandbox);
  assert.equal(Object.keys(sandbox.__rotomLocalHistory).length, 0);
  for (const icon of Object.values(manifest.icons)) assert.ok(read(icon).length > 0);
});

test('a carga de migração só atende ao perfil, treinador e período corretos', async () => {
  const key = 'pvp-top2000:exemplo:42';
  const id = createHash('sha256').update('perfil|' + key).digest('hex');
  const sample = { player: [{ value: 2, at: 1 }] };
  const db = {};
  const sandbox = {
    crypto: webcrypto, TextEncoder, __rotomLocalHistory: { [id]: sample },
    chrome: { runtime: { id: 'perfil' }, storage: { local: {
      get: async k => ({ [k]: db[k] }), set: async obj => Object.assign(db, obj)
    } } }
  };
  runInNewContext(read('src/account-history.js'), sandbox);
  await sandbox.RotomHistory.restore('pvp-top2000:outro:42');
  await sandbox.RotomHistory.restore('pvp-top2000:exemplo:43');
  assert.deepEqual(db, {});
  await sandbox.RotomHistory.restore(key);
  assert.deepEqual(db[key], sample);
  sandbox.__rotomLocalHistory[id] = { player: [] };
  await sandbox.RotomHistory.restore(key);
  assert.deepEqual(db[key], sample);
});

test('série pública contém só os campos de precificação previstos', () => {
  const fields = new Set(['at', 'species', 'level', 'iv', 'power', 'note', 'quality', 'price',
    'shiny', 'zMove', 'aoeTm', 'refinement', 'individualIVs']);
  for (const sale of JSON.parse(read('data/sales.json'))) {
    assert.ok(Object.keys(sale).every(key => fields.has(key)));
  }
});
