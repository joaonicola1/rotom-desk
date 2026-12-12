'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const packageDir = path.join(__dirname, '../extension');
const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'manifest.json'), 'utf8'));
const source = fs.readFileSync(path.join(packageDir, 'src/content.js'), 'utf8');

test('extension is scoped to PokeIdle and has no action/network permissions', () => {
  assert.deepEqual(manifest.permissions, ['storage', 'unlimitedStorage']);
  assert.equal('host_permissions' in manifest, false);
  assert.deepEqual(manifest.content_scripts[0].matches, ['https://pokeidle.io/app*']);
  assert.ok(!/chrome\.(?:tabs|scripting|webRequest)|WebSocket|XMLHttpRequest/.test(source));
  const externalFetches = source.match(/fetch\((?!chrome\.runtime\.getURL)[^)]*\)/g) || [];
  assert.deepEqual(externalFetches, []);
});

test('global reader is an opt-in MAIN-world bridge with only fixed market reads', () => {
  assert.equal(manifest.version, '1.0.0');
  assert.equal(manifest.content_scripts[0].world, 'MAIN');
  assert.equal(manifest.content_scripts[0].run_at, 'document_start');
  assert.ok(manifest.permissions.includes('unlimitedStorage'));
  const bridge = fs.readFileSync(path.join(packageDir, 'src/global-market-bridge.js'), 'utf8');
  assert.match(bridge, /MIN_INTERVAL = 7000/);
  assert.match(bridge, /market-timeout/);
  assert.doesNotMatch(bridge, /market\.comprar|market\.criar|market\.cancelar|vendedor|comprador|token|nick/);
  assert.doesNotMatch(bridge, /XMLHttpRequest|fetch\(|chrome\.tabs|chrome\.scripting/);
});

test('manifest resources exist within the unpacked extension package', () => {
  for (const script of manifest.content_scripts) {
    for (const file of script.js) assert.equal(fs.existsSync(path.join(packageDir, file)), true, file);
  }
  assert.equal(fs.existsSync(path.join(packageDir, manifest.action.default_popup)), true);
  for (const file of manifest.web_accessible_resources[0].resources) {
    assert.equal(fs.existsSync(path.join(packageDir, file)), true, file);
  }
});
