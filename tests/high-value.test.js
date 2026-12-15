'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../hubzy/high-value');
const now=1800000000000,env={level:1499,balance:300000000,now};
const pokemon={species:'Charizard',attributesComplete:true,extrasKnown:true,power:4,level:1406,
  quality:1.707,note:4.364,ivTotal:147,individualIVs:{hp:25,atk:28,def:9,spatk:32,spdef:24,speed:29},
  refinement:0,zMove:false,aoeTm:false,shiny:false};
const row={kind:'pokemon',currency:'Coins',listingId:'101',price:50000000,quantity:1,pokemon,
  observedState:'aberto',lastSeenAt:now-5000};
const sales=Array.from({length:9},(_,i)=>({...row,saleId:String(1+i),unitPrice:138000000,at:now-120000*(i+1)}));
const scan=(batch=[row],offers=[],history=sales,book=null,opts={})=>H.scan(batch,offers,history,book,{...env,...opts});
test('public sales, competition and retention set a conservative net resale profit',()=>{
  const [h]=scan().hits;
  assert.deepEqual([h.exit,h.fee,h.pension,h.profit,h.daily],[138000000,20700000,100000,67200000,9]);
  const held={...row,observedState:'retido',retainedUntil:now+20000};
  const other={...held,listingId:'102',price:80000001};
  const hit=scan([held],[row,other]).hits[0];
  assert.equal(hit.release,now+20000);
  assert.equal(hit.exit,80000000);
  assert.equal(hit.profit,17900000);
  assert.equal(scan([held],[{...other,price:60000000}]).hits.length,0);
  assert.equal(scan([held],[{...other,price:60000000,own:true}]).hits.length,1);
  assert.equal(scan([row],[],sales,{own:{rows:[row]}}).hits.length,0);
});
test('only complete, affordable, current Coin Pokémon above 1M and through 200M',()=>{
  assert.ok(H.candidate({...row,price:200000000},env));
  assert.ok(H.candidate({...row,price:1000001},env));
  for(const patch of [{own:true},{auction:true},{quantity:2},{currency:'Gemas'},{price:1000000},
    {price:200000001},{kind:'item'},{observedState:'retido'},{observedState:'desconhecido'},
    {lastSeenAt:now-120000},{lastSeenAt:now+1},{pokemon:{...pokemon,extrasKnown:false}},
    {pokemon:{...pokemon,level:1500}},{pokemon:{...pokemon,ivTotal:146}}])
    assert.equal(scan([{...row,...patch}]).checked,0);
  assert.equal(scan([row],[],sales,null,{balance:row.price-1}).checked,0);
  assert.equal(scan([row],[],[...sales,{...sales[0],unitPrice:row.price,at:now-1}]).checked,0);
});
test('thin, old or repeated sales never trigger high-value alerts',()=>{
  const res=scan([row],[],sales.slice(0,3));
  assert.equal(res.hits.length,0);
  assert.ok(res.study[0].thin);
  for(const rows of [sales.slice(0,2),sales.map(()=>sales[0]),sales.map(r=>({...r,currency:'Gemas'})),
    sales.map(r=>({...r,pokemon:{...pokemon,power:3}})),sales.map(r=>({...r,auction:true}))])
    assert.equal(scan([row],[],rows).priced,0);
  assert.equal(scan([row],[],sales.map(r=>({...r,at:r.at-86400000}))).hits.length,0);
  const history=Array.from({length:32},(_,i)=>({...scan().hits[0],id:String(i)}));
  const alerts=H.remember(history,[res.study[0],history[1],history[1]]);
  assert.equal(alerts.length,30);
  assert.equal(alerts.filter(r=>r.id==='1').length,1);
  assert.notEqual(H.key('A'),H.key('B'));
});
