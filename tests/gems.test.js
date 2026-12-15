'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('../hubzy/gems'),G=require('../extension/src/guide/engine');
const now=1797204246000;
const item={kind:'item',itemId:70080,itemName:'Common Bicycle',currency:'Gemas',price:600,listingId:'42',
  quantity:1,quantityKnown:true,observedState:'aberto',lastSeenAt:now-1000};
const sales=Array.from({length:8},(_,i)=>({kind:'item',itemName:'Common Bicycle #000'+i,currency:'Gemas',
  unitPrice:900,at:now-60000*(1+i),saleId:String(i+1),quantity:1}));
const opts={now,balance:3135,min:5};
const scan=(rows=[item],list=sales,config={},book)=>K.scan(K.snapshot(rows),list,book,{...opts,...config});

test('matches numbered bicycles of the same rarity and accounts for the full lot and commission',()=>{
  const other={...item,listingId:'43',price:851};
  const {hits:[x]}=scan([{...item,quantity:2},other]);
  assert.equal(G.catalog([item],{},now)[0].category,'Bicicletas');
  assert.equal(x.h.count,8);assert.equal(x.h.exit,850);assert.equal(x.h.fee,255);
  assert.equal(x.h.profit,245);assert.equal(x.breakEven,706);
  assert.equal(scan([item],sales.map(s=>({...s,itemName:'Uncommon Bicycle #004389'}))).hits.length,0);
  assert.equal(scan([item],sales.map(s=>({...s,currency:'Coins'}))).hits.length,0);
  assert.equal(scan([item],sales,{min:20,balance:599}).hits.length,0);
  assert.equal(scan([item],sales,{}, {own:{rows:[item]}}).market.length,0);
});

test('competing price, low volume, weak evidence, old and incomplete offers cannot generate a signal',()=>{
  assert.equal(scan([item,{...item,price:600,listingId:'44'}]).market[0].why,'Sem lucro líquido');
  assert.equal(scan([{...item,price:760},{...item,price:761,listingId:'45'}]).market[0].breakEven,895);
  assert.equal(scan([item],sales.slice(0,5)).market[0].why,'Baixa confiança');
  assert.equal(scan([item],sales.slice(0,4)).hits.length,0);
  assert.equal(scan([{...item,quantity:9}],sales,{balance:10000}).market[0].why,'Pouco volume');
  for(const patch of [{retainedUntil:now+1},{lastSeenAt:now-900000},{observedState:'desconhecido'},
    {auction:true},{own:true},{quantityKnown:false},{quantity:0},{currency:'Coins'}])
    assert.deepEqual(scan([{...item,...patch}]).hits,[]);
});
test('new pages including empty pages invalidate an old bargain without creating a sale',()=>{
  const page={...item,price:760,lastSeenAt:now,listingId:'48'};
  assert.equal(scan([page,item,item]).market[0].unit,760);
  assert.equal(scan([item,page,page]).market[0].unit,760);
  assert.equal(K.snapshot([item],{70080:now}).size,0);
  assert.equal(K.snapshot([item],{70080:now-1000}).size,1);
});
test('watched items alternate with normal rotation without shortening the shared cadence',()=>{
  const next=K.scheduler(),ids=[1,2,70080];
  assert.equal(next(ids,[70080],now),70080);
  assert.equal(next(ids,[70080],now+34000),null);
  assert.equal(next(ids,[70080],now+35000),1);
  assert.equal(next(ids,[70080],now+70000),70080);
  assert.equal(next(ids,[70080],now+105000),2);
  assert.equal(next(ids,[88888],now+140000),70080);
  assert.equal(next([],[1],now+200000),null);
});

test('priority rotation shares a cooldown across currencies and cycles liquid and watched items',()=>{
  const rotate=K.rotation(),ids=[1,2,3],names=new Map([[2,'Key Fragment'],[3,'Other']]);
  const pick=t=>rotate(ids,names,new Set(['other']),now+t);
  assert.deepEqual(pick(0),{itemId:2,currency:'orb'});
  assert.equal(pick(34999),null);
  assert.deepEqual(pick(35000),{itemId:2,currency:'gold'});
  assert.deepEqual(pick(70000),{itemId:3,currency:'orb'});
  assert.deepEqual(pick(105000),{itemId:3,currency:'gold'});
});
