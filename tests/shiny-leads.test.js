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

test('recognizes explicit shiny sale posts and checks who authored the message',()=>{
  const {saleIntent}=require('../hubzy/shiny-leads');
  const find=name=>name.toLowerCase()==='graveler'?{name:'Graveler'}:null;
  const line='17:20 [ GUILD ] birant [1234] : Vendo Graveler shiny!';
  assert.deepEqual(saleIntent(line,'birant',find),
    {player:'birant',species:'Graveler',selling:true});
  assert.equal(saleIntent(line,'outro',find),null);
  assert.equal(saleIntent('17:20 birant [1234] : Alguém vende shiny Graveler?', 'birant',find),null);
  assert.equal(saleIntent('17:20 birant [1234] : Não quero vender shiny Graveler', 'birant',find),null);
});

test('uses only game-formatted links to shiny listings of watched species',()=>{
  const {linkedSale}=require('../hubzy/shiny-leads');
  const find=name=>name==='Croagunk'?{name}:null;
  const announcement='estou anunciando 1x de ✨ Croagunk Nv 40 por 2.500 Gemas, confira meu anúncio! Ver anúncio ›';
  assert.equal(linkedSale(announcement,find),'Croagunk');
  assert.equal(linkedSale(announcement.replace('✨ ',''),find),null);
  assert.equal(linkedSale(announcement.replace('Croagunk','Pikachu'),find),null);
});

test('recognizes the seller when chat widgets join timestamp and nickname',()=>{
  const {listingAuthor}=require('../hubzy/shiny-leads');
  assert.equal(listingAuthor('18:49PedroMTR[3069]:estou anunciando 1x de ✨ Whiscash'),'PedroMTR');
  assert.equal(listingAuthor('18:49 [ FON ] PedroMTR [3069] estou anunciando 1x de ✨ Whiscash'),'PedroMTR');
  assert.equal(listingAuthor('Alguém conhece PedroMTR?'),null);
});

test('standard DM asks about the linked shiny without making a price offer',()=>{
  const {standardMessage}=require('../hubzy/shiny-leads');
  assert.equal(standardMessage('Ivysaur'),'Oi! Vi seu anúncio do Ivysaur shiny. Você aceita propostas pelo RMT?');
});

test('recognizes the seller when the online indicator touches the nickname',()=>{
  const {matchesNegotiation}=require('../hubzy/shiny-leads');
  const hit={player:'o_Turra',species:'Charmander'};
  const header='Chat de negociação Charmander · Nv 54 Vendedor: o_Turra· online';
  assert.equal(matchesNegotiation(header,hit),true);
  assert.equal(matchesNegotiation(header.replace('o_Turra','o_Turra2'),hit),false);
  assert.equal(matchesNegotiation(header.replace('Charmander','Charmeleon'),hit),false);
});
