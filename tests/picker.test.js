'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../extension/src/guide/engine.js');
const {search,option}=require('../extension/src/guide/picker.js');
const {dex}=require('../extension/data/dex.json');
const options=dex.map(p=>option(p,p.name==='Venusaur'?'Equipe':p.name==='Onix'?'Depósito':null));
test('search prioritizes exact forms, then prefixes, and supports compound type filters',()=>{
  assert.equal(search(options,'venusaur')[0].name,'Venusaur');
  assert.equal(search(options,'Mr Mime')[0].name,'Mr. Mime');
  assert.ok(search(options,'eletrico aço').some(p=>p.name==='Magneton'));
  assert.equal(search(options,'qqqzzz').length,0);
});
test('ownership filter never implies ownership of the rest of the Pokédex',()=>{
  assert.deepEqual(search(options,'',true).map(p=>p.name),['Venusaur','Onix']);
  assert.deepEqual(search(options,'GRAMA',true),[]);
  assert.equal(search(options,'',false).length,1248);
  assert.equal(search(options,'fogo',true).length,0);
});
test('item suggestions do not inherit Pokémon typing',()=>{
  const items=[...options,option({name:'Leaf Stone'})];
  assert.equal(search(items,'leaf stone')[0].name,'Leaf Stone');
  assert.ok(!search(items,'planta').some(p=>p.name==='Leaf Stone'));
});