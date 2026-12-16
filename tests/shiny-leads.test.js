'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parse,comparable}=require('../hubzy/shiny-leads');

test('recognizes a public shiny capture with a known species',()=>{
  const find=name=>name==='Graveler'?{name}:null;
  assert.deepEqual(parse('birant capturou um Shiny Graveler!',find),
    {player:'birant',species:'Graveler'});
  assert.equal(parse('birant vende um Shiny Graveler!',find),null);
  assert.equal(parse('birant capturou um Shiny desconhecido!',find),null);
});

test('requires three same-species shiny sales in the chosen currency and window',()=>{
  const now=2e9;
  const sale=(unitPrice,changes={})=>({kind:'pokemon',currency:'Gemas',at:now-10,
    pokemon:{species:'Graveler',shiny:true},unitPrice,...changes});
  const rows=[sale(100),sale(120),sale(150),sale(1,{currency:'Coins'}),
    sale(1,{at:now-8*86400000}),sale(1,{pokemon:{species:'Graveler',shiny:false}})];
  assert.deepEqual(comparable(rows,'Graveler','Gemas',now),{count:3,low:100,high:150,offer:85});
  assert.equal(comparable(rows.slice(0,2),'Graveler','Gemas',now).offer,null);
});
