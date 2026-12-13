'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../extension/src/guide/engine');
require('../extension/src/guide/valuation');
const M=require('../hubzy/market-book');
const now=1797196354724;
const item={id:452,preco:300,moeda:'gold',tipo:'item',qtd:3,ficha:{nome:'Fire Stone',dono:'PRIVATE'},vendedor:'PRIVATE'};
const ad={t:'market',aba:'meus',linhas:[item]};
const clean=m=>M.clean(M.project(m),m.aba);
test('only explicit first page of own listings and actual sales is reduced',()=>{
  const page=clean(ad);
  assert.equal(page.rows[0].name,'Fire Stone');
  const sold=clean({t:'market',aba:'historico',pagina:0,linhas:[
    {tipo:'item',descricao:'502× Earth Stone',moeda:'gold',bruto:27610000,em:now,comprador:'PRIVATE'},
    {tipo:'deposito',rede:'PRIVATE',bruto:1,em:now},{tipo:'saque',descricao:'PRIVATE'},
    {tipo:'pokemon',descricao:'Dragonite',moeda:'orb',bruto:200,em:now}]});
  assert.equal(sold.omitted,2);
  assert.equal(sold.rows[0].quantity,502);
  assert.equal(sold.rows[0].gross,27610000);
  assert.equal(sold.rows[1].currency,'Gemas');
  for(const patch of [{aba:'historicoCompras'},{aba:'historicoGlobal'},{t:'chat'},{pagina:1},{erro:'PRIVATE'}])
    assert.equal(M.project({...ad,...patch}),null);
  assert.ok(!JSON.stringify({page,sold}).includes('PRIVATE'));
  assert.equal(M.clean({...page,type:'meus',rows:[{...page.rows[0],price:-1}]},'meus'),null);
  assert.notEqual(M.key('a'),M.key('A'));
});
test('updates preserve previous prices but never infer sales from missing offers',()=>{
  const old=M.snapshot(clean(ad),{rows:[]},null,now-10000);
  const next=M.snapshot(clean({...ad,linhas:[{...item,preco:200}]}),{rows:[]},old,now);
  assert.equal(next.own.rows[0].priorPrice,300);
  assert.equal(next.own.rows[0].since,now-10000);
  assert.deepEqual(M.snapshot({rows:[]},{rows:[]},next,now+100).sales.rows,[]);
});
test('competitive floor ignores self, stale, wrong currency and closed listings',()=>{
  const book=M.snapshot(clean(ad),{rows:[]},null,now);
  const o={kind:'item',currency:'Coins',itemName:'Fire Stone',observedState:'aberto',price:5,lastSeenAt:now};
  const groups=M.index([{listingId:'452'},{listingId:'9',price:440},{listingId:'10',currency:'Gemas'},
    {listingId:'11',lastSeenAt:now-7200000},{listingId:'12',observedState:'vendido'}].map(x=>({...o,...x})),[],book,now);
  const r=M.compare(book.own.rows[0],groups,now);
  assert.equal(r.competition,1);
  assert.equal(r.offers[0].price,440);
  assert.equal(r.prices,null);
});
