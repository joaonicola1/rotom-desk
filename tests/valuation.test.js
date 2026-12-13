'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const V=require('../extension/src/guide/valuation');
const {validate}=require('../scripts/check_valuation.cjs');
const now=Date.parse('2026-12-12T11:00Z'), minute=60000;
const pokemon={species:'Magneton',level:100,power:3,shiny:false,note:3.5,quality:1.35,ivTotal:120,
  individualIVs:{spatk:30},aoeTm:false,zMove:false,refinement:0};
const q={kind:'pokemon',name:pokemon.species,...pokemon};
const lot={kind:'item',name:'Leaf Stone',quantity:4};
function sales(query=q,currency='Coins',prices=[100,110,120,130,140,150,160]){
  return prices.map((price,i)=>({at:now-(i+1)*minute,observedAt:now-(i+1)*minute+1,
    kind:query.kind,currency,unitPrice:price,quantity:query.quantity||1,saleId:String(i+1),
    ...(query.kind==='item'?{itemName:query.name}:{pokemon:{...query,species:query.name}})}));
}
const estimate=(query,rows)=>V.evaluate(query,rows,[],now).Coins;
test('currency isolation, identical IDs across currencies, one-sided evidence and listing-only references',()=>{
  const coins=sales(),gems=sales(q,'Gemas',[10,11,12,13,14,15,16]);
  const a=V.evaluate(q,[...coins,...coins,...gems],[],now);
  assert.deepEqual(a.Coins.prices,[110,130,150]);assert.deepEqual(a.Gemas.prices,[11,13,15]);
  assert.equal(a.Coins.count,7);assert.equal(a.Coins.confidence,'média');
  const b=V.evaluate(q,coins,[{...gems[0],lastSeenAt:now,lastPrice:1}],now);
  assert.equal(b.Gemas.prices,null);assert.equal(b.Gemas.competition,1);
  assert.equal(b.Coins.prices[1],130);
  assert.ok(V.warn(90,a.Coins));assert.ok(!V.warn(110,a.Coins));assert.ok(!V.warn(1,b.Gemas));
});
test('shiny, exact form, Z element, AoE and refinement are never priced from plain examples',()=>{
  const special={...q,shiny:true,zMove:true,tmElemental:'FIRE',aoeTm:true,refinement:2};
  for(const other of [q,{...special,shiny:null},{...special,power:2},{...special,tmElemental:'GRASS'},
    {...special,refinement:null},{...special,aoeTm:false},{...special,name:'Other Magneton'},
    {...special,level:200},{...special,quality:1.9},{...special,note:3.95},
    {...special,ivTotal:180},{...special,individualIVs:{spatk:7}}]){
    assert.equal(estimate(special,sales(other)).count,0);
  }
  assert.equal(estimate(special,sales(special)).count,7);
  assert.equal(estimate({...q,name:'Rare'},sales()).prices,null);
});
test('unknown extras lower confidence, resolved attributes win and CSV never overlaps live minutes',()=>{
  const plain=sales(), archive=plain.map((r,i)=>({...pokemon,at:r.at-10*minute,iv:120,price:1000+i,
    individualIVs:null,refinement:null,zMove:null,aoeTm:null}));
  const merged=V.withArchive(plain,[...archive,{...archive[0],at:plain.at(-1).at-1}],now-1);
  // The oldest live minute and every overlapping newer one are excluded.
  assert.equal(V.withArchive(plain,[...archive,{...archive[0],at:plain.at(-1).at+1}],now-1).length,14);
  assert.equal(estimate(q,merged).count,7);
  assert.equal(estimate(q,merged).archive,0);
  const r=estimate(q,V.withArchive([],archive,now-1));
  assert.equal(r.confidence,'baixa');assert.equal(r.archive,7);assert.equal(r.unknown,true);
  assert.equal(estimate({...q,shiny:true},V.withArchive([],archive,now-1)).prices,null);
  assert.equal(estimate(q,V.withArchive([],archive,now+1)).prices,null);
});
test('bursts, very wide prices, old timestamps and future observations do not authorize an estimate',()=>{
  for(const rows of [sales().map(r=>({...r,at:now-1})),sales().slice(0,4),
    sales().map(r=>({...r,at:r.at-4*86400000})),sales().map(r=>({...r,observedAt:now+1})),
    sales().map(r=>({...r,at:now})),sales(q,'Coins',[1,2,3,4,50,60,70])]){
    assert.equal(estimate(q,rows).prices,null);
  }
  const burst=sales().map((r,i)=>({...r,saleId:String(100+i),unitPrice:1,at:now-1}));
  assert.ok(estimate(q,[...sales(),...burst]).prices[1]>=110);
});
test('lot unit price, total, commission, and optional acquisition cost stay in the right currency',()=>{
  assert.equal(estimate(lot,sales(lot)).volume,28);
  assert.deepEqual(V.proceeds({...lot,currency:'Coins',price:61000,cost:40000}),
    {gross:244000,fee:36600,liquid:207400,pension:0,profit:47400});
  const gem=V.proceeds({...q,currency:'Gemas',price:6000,cost:3000,days:2});
  assert.deepEqual(gem,{gross:6000,fee:590,liquid:5410,profit:2410,pension:200000});
  assert.equal(V.proceeds({...q,currency:'Coins',price:200000}).liquid,70000);
  assert.equal(V.proceeds({...q,currency:'Coins',price:200000}).profit,null);
  assert.equal(V.proceeds({...lot,currency:'Gemas',price:Number.MAX_SAFE_INTEGER}),null);
});
test('limited evidence displays an observed median without pricing, warnings or cross-currency pooling',()=>{
  const few=sales(q,'Coins',[100,150,135,110]);
  const r=V.evaluate(q,[...few,...few,...sales(q,'Gemas',[5,6,8])],[],now);
  assert.equal(r.Coins.observedMedian,122.5);
  assert.equal(r.Gemas.observedMedian,6);
  assert.equal(r.Coins.prices,null);
  assert.equal(V.warn(1,r.Coins),false);
  for(const rows of [few.slice(0,2),sales(),few.map(x=>({...x,at:now-1})),
    few.map(x=>({...x,at:x.at-4*86400000})),sales(q,'Coins',[1,2,100])]){
    assert.equal(estimate(q,rows).observedMedian,null);
  }
  assert.equal(validate(sales())['Coins/pokemon'].observed.count,2);
});
test('nearby sales explain differing attributes and never change the strict sample',()=>{
  const nearby=sales({...q,level:140,note:3.7},'Coins',[150,160,170,180]);
  const r=estimate(q,[...nearby,...nearby]);
  assert.equal(r.nearby.length,3);
  assert.deepEqual(r.nearby[0].differences,['level','note']);
  assert.equal(r.count,0);assert.equal(r.prices,null);assert.equal(r.observedMedian,null);
  assert.equal(estimate(q,nearby.map(x=>({...x,at:now-1}))).nearby.length,1);
  assert.equal(estimate(q,[...sales(),...nearby]).nearby.length,0);
  assert.equal(estimate({...q,power:null},nearby).nearby.length,0);
  for(const change of [{name:'Mega Magneton'},{power:2},{level:151},{note:3.8},{ivTotal:171},
    {quality:1.7},{individualIVs:{spatk:10}},{shiny:true},{aoeTm:true},{zMove:true},{refinement:2}]){
    assert.equal(estimate(q,sales({...q,level:140,...change})).nearby.length,0);
  }
  for(const change of [{currency:'Gemas'},{observedAt:now+1},{at:now},{at:now-14*86400000-1}]){
    assert.equal(estimate(q,nearby.map(x=>({...x,...change}))).nearby.length,0);
  }
});
test('walk forward tests never treat late imports, same-time sales or future sales as predictions',()=>{
  const rows=sales(lot);
  assert.equal(validate(rows)['Coins/item'].priced,2);
  assert.equal(validate(rows.map(x=>({...x,observedAt:now})))['Coins/item'].priced,0);
  assert.equal(validate(rows.map(x=>({...x,at:now})))['Coins/item'].priced,0);
  const report=validate(rows)['Coins/item/leaf stone'];
  assert.equal(report.priced,2);assert.ok(report.reference.medianAbsError>0);
});
