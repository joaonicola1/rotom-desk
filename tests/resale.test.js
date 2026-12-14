'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../hubzy/resale'),M=require('../hubzy/market-book');
const now=1797196354724;
const row={listingId:'1',kind:'item',itemName:'Leaf Stone',price:1000,currency:'Coins',
  lastSeenAt:now-60000,quantity:7,quantityKnown:true,observedState:'aberto'};
const sold=Array.from({length:8},(_,i)=>({kind:'item',currency:'Coins',itemName:'Leaf Stone',
  saleId:String(i+1),at:now-(i+1)*120000,unitPrice:1600,quantity:3}));
const scan=(offers=[row],sales=sold,opts={},book=null)=>R.scan(M.index(offers,sales,book,now),
  {now,balance:7000,currency:'Coins',level:1431,min:5,...opts});
test('lot profit uses lower quartile and next price after removing the lot; excludes own and repeated sales',()=>{
  const next={...row,listingId:'2',price:1501},mine={...row,listingId:'3',price:900};
  const res=scan([mine,row,next],[...sold,...sold],{},{own:{rows:[mine]}});
  assert.equal(res.hits.length,1);
  const h=res.hits[0];
  assert.equal(h.exit,1500);
  assert.equal(h.cost,7000);assert.equal(h.fee,1575);assert.equal(h.profit,1925);
  assert.equal(h.count,8);assert.equal(h.daily,8);assert.equal(h.volume,24);
  assert.equal(h.liquidity,'alto');assert.equal(h.stale,false);
  assert.equal(scan().hits[0].exit,1600);
  assert.equal(scan([row,next],sold,{balance:6999}).hits.length,0);
  assert.equal(scan([row,{...next,price:1000}]).hits.length,0);
  assert.equal(scan([row],sold,{min:40}).watch[0].ceiling,971);
});
test('staleness, missing evidence, class, currency, trades and volume are checked independently',()=>{
  for(const change of [{quantityKnown:false},{lastSeenAt:now-7200000},{lastSeenAt:now+1},
    {own:true},{auction:true},{currency:'Gemas'},{observedState:'vendido'},{quantity:0}])
    assert.equal(scan([{...row,...change}]).hits.length,0);
  assert.equal(scan([row],sold.slice(0,4)).hits.length,0);
  assert.equal(scan([row],sold.map(r=>({...r,currency:'Gemas'}))).hits.length,0);
  assert.equal(scan([row],sold,{kind:'pokemon'}).hits.length,0);
  const old=scan([{...row,lastSeenAt:now-900000}],sold.map(r=>({...r,at:r.at-86400000}))).hits[0];
  assert.ok(old.stale);assert.equal(old.liquidity,'baixo');assert.equal(old.volume,0);
  const gems=scan([{...row,currency:'Gemas'}],sold.map(r=>({...r,currency:'Gemas'})),{currency:'Gemas'});
  assert.equal(gems.hits[0].currency,'Gemas');
});
test('Pokémon require an affordable matching card with one day of pension deducted',()=>{
  const pokemon={species:'Charizard',power:1,level:300,ivTotal:121,quality:1.651,shiny:false,note:3.6,
    zMove:false,aoeTm:false,refinement:0,attributesComplete:true,extrasKnown:true};
  const mon={...row,kind:'pokemon',itemName:null,price:1000000,quantity:1,pokemon};
  const sales=sold.map(r=>({...r,kind:'pokemon',pokemon,quantity:1,unitPrice:2000000}));
  const options={balance:1000000};
  assert.equal(scan([mon],sales,options).hits[0].profit,600000);
  assert.equal(scan([mon],sales,{...options,level:250}).hits.length,0);
  for(const change of [{power:3},{shiny:true},{extrasKnown:false},{note:4.0}])
    assert.equal(scan([{...mon,pokemon:{...pokemon,...change}}],sales,options).hits.length,0);
});
test('Pokémon in Gemas keep Coins pension separate and require fresh liquid evidence',()=>{
  const pokemon={species:'Charizard',power:1,level:300,ivTotal:121,quality:1.651,shiny:false,note:3.6,
    zMove:false,aoeTm:false,refinement:0,attributesComplete:true,extrasKnown:true};
  const options={kind:'pokemon',currency:'Gemas',balance:25};
  const offer={...row,...options,itemName:null,price:25,quantity:1,pokemon};
  const sales=sold.map(r=>({...r,kind:'pokemon',currency:'Gemas',pokemon,quantity:1,unitPrice:40}));
  const [hit]=scan([offer],sales,options).hits;
  assert.deepEqual([hit.exit,hit.profit,hit.pension,hit.fee],[40,9,100000,6]);
  for(const extra of [{lastSeenAt:now-900000},{retainedUntil:now+1},{own:true},{auction:true},{price:26}])
    assert.equal(scan([{...offer,...extra}],sales,options).hits.length,0);
  assert.equal(scan([offer],sales.slice(0,5),options).hits.length,0);
  assert.equal(scan([offer],sales.map(x=>({...x,currency:'Coins'})),options).hits.length,0);
});
