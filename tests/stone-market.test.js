'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../extension/src/stone-market.js');
const now=Date.UTC(2026,11,12,5), minute=60000;
const stone={itemName:'Water Stone',itemId:142};
const sale=(age,extra={})=>({...stone,kind:'item',currency:'Coins',at:now-age*minute,observedAt:now-1,
  quantity:1,gross:119271,...extra});
const rows=[1,2,3,4,5].map(i=>sale(i));
const info=x=>M.evidence(M.indexSales(x),stone,now);

test('stone filter rejects future trades, late observations and unclear lot quantities',()=>{
  const s=info([...rows,sale(6,{observedAt:now}),sale(7,{observedAt:now+1}),sale(-1),
    sale(8,{currency:'Gemas'}),sale(9,{itemId:91}),sale(10,{observedAt:null}),
    sale(11,{itemName:'2× Water Stone',quantityInferred:false}),sale(361),sale(12,{quantity:0})]);
  assert.equal(s.count,5);
  assert.equal(s.p25,119271);
  assert.equal(M.isStone('Mega Stone Fragment'),false);
});

test('duplicate sales, bursts and stale data cannot fake liquidity',()=>{
  assert.equal(info(Array(10).fill(rows[0])).why,'sample');
  assert.equal(info(rows.map((r,i)=>({...r,at:now-10000-i}))).why,'clusters');
  assert.equal(info(rows.map(r=>({...r,at:r.at-60*minute}))).why,'stale');
  assert.equal(info([]).why,'sample');
});

test('a minute has one vote, even with split orders and bulk sale names',()=>{
  const lots=rows.map(r=>({...r,itemName:'10× Water Stone',itemId:null,quantityInferred:true,gross:1192710}));
  const burst=Array.from({length:20},(_,i)=>sale(1,{at:now-10000-i,gross:50}));
  const s=info([...lots,...burst]);
  assert.equal(s.p25,119271);
  assert.equal(M.evaluate(s,124000,.15).limit,88156);
  assert.equal(M.evaluate(s,88156,.15).pass,true);
  assert.equal(M.evaluate(s,88157,.15).pass,false);
  assert.equal(M.evaluate(s,88156,.15,100000).pass,false);
});

test('replay separates open marks, sold positions and lost draws without writing to the wallet',()=>{
  const events=[1,2,3,4].map(i=>({...stone,listingId:String(i),type:'item-reservation',at:now,unitPrice:124000}));
  const positions=[{listingId:'1',projectedNet:-100},{listingId:'2',projectedNet:30},
    {listingId:'3',realizedNet:40,projectedNet:70,status:'sold-virtual'}].map(p=>({...p,kind:'item'}));
  const before=structuredClone(positions);
  const r=M.replay(events,positions,M.indexSales(rows),.15);
  assert.equal(r.projectedDelta,70);
  assert.equal(r.realizedDelta,-40);
  assert.equal(r.blocked,3);
  assert.equal(M.replay(events,[],new Map(),.15).realizedDelta,0);
  assert.equal(r.rows[3].net,null);
  assert.deepEqual(positions,before);
});