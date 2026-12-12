'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../extension/src/market-trials.js');
const Auto=require('../extension/src/auto-sim.js');
const Core=require('../extension/src/core.js');
const model=require('../extension/data/model.json');
const sales=require('../extension/data/sales.json');
const t=Date.now()+1000, minute=60000, day=1440*minute;
const item={kind:'item',itemName:'Boss Token',itemId:3,currency:'Coins'};
const sale=(at,extra={})=>({...item,at,observedAt:at,gross:100,quantity:1,...extra});
const db=()=>{
  const data={};
  return {data,get:async k=>({[k]:structuredClone(data[k])}),set:async r=>Object.assign(data,structuredClone(r))};
};
const asks=(price=70)=>[...Array.from({length:5},(_,i)=>({price:100+i,listingId:'r'+i})),{price,listingId:'pick'}]
  .map(x=>({...item,...x,observedState:'aberto',stateExplicit:true,quantity:1,quantityKnown:true,retainedUntil:t+minute}));
const engine=(storage,tape,strategy,options={})=>Auto.createEngine({Core,model,sales,storage,tape,strategy,options:{participants:1,...options}});
test('dynamic tiers count distinct minutes and only trades already observed',()=>{
  const tape=M.createTape();
  const prior=Array.from({length:20},(_,i)=>sale(t-(i+1)*minute));
  tape.add([sale(t),sale(t-minute,{observedAt:t+minute}),sale(t-7*60*minute)],t+minute);
  assert.equal(tape.margin(item,t),null);
  tape.add(prior.slice(0,3),t);
  assert.equal(tape.margin(item,t),.25);
  tape.add(prior.slice(3,5),t);
  assert.equal(tape.margin(item,t),.15);
  tape.add(prior,t);
  assert.equal(tape.margin(item,t),.10);
  assert.equal(tape.margin(item,t+61*minute),null);
});
test('same opportunity, separate wallets and margins, reproducible draw and 7 day checkpoint',async()=>{
  const storage=db(), tape=M.createTape();
  const bots=M.strategies.map(s=>engine(storage,tape,s));
  tape.add(Array.from({length:20},(_,i)=>sale(t-(i+1)*minute)),t);
  await Promise.all(bots.map(b=>b.load()));
  const books=await Promise.all(bots.map(b=>b.observe(asks(76),t)));
  assert.deepEqual(books.map(b=>b.reserved),[76,76,0,76]);
  const bought=await Promise.all(bots.map(b=>b.tick(t+2*minute)));
  assert.deepEqual(bought.map(b=>b.invested),[76,76,0,76]);
  assert.equal(storage.data[Auto.KEY],undefined);
  assert.equal(Object.keys(storage.data).length,4);
  const demand=tape.add([sale(t+4*minute,{quantity:2,gross:200})],t+5*minute);
  const results=await Promise.all(bots.map(b=>b.settle(demand,t+5*minute)));
  assert.deepEqual(results.map(r=>r.profit),[9,9,0,9]);
  assert.deepEqual(results.map(r=>r.available),[90000009,90000009,90000000,90000009]);
  const reload=engine(storage,tape,M.strategies[0]);
  assert.equal((await reload.load()).profit,9);
  assert.equal((await reload.tick(t+7*day)).week.profit,9);
});
test('public demand must clear the queue, respect delay and price, and survive reload without double counting',async()=>{
  const storage=db(), tape=M.createTape();
  const bot=engine(storage,tape);
  await bot.load();await bot.observe(asks(),t);await bot.tick(t+2*minute);
  assert.equal(bot.snapshot().positions[0].ahead,1);
  const rows=tape.add([sale(t+2*minute),sale(t+4*minute,{gross:99}),sale(t+5*minute),
    sale(t+6*minute,{currency:'Gemas'}),sale(t+6*minute,{itemName:'Other'})],t+7*minute);
  await bot.settle(rows,t+7*minute);
  assert.equal(bot.snapshot().realizedProfit,0);
  const again=engine(storage,tape);await again.load();
  await again.settle(rows,t+7*minute);
  assert.equal(again.snapshot().realizedProfit,0);
  const sold=await again.settle(tape.add([sale(t+8*minute,{gross:140})],t+9*minute),t+9*minute);
  assert.equal(sold.realizedProfit,15);
  assert.equal(sold.wallet,90000015);
  assert.equal(sold.positions[0].saleProceeds,85);
  assert.equal((await again.tick(t+3*day)).realizedProfit,15);
});
test('legacy hypothetical schedule is retired, previous cash and inventory are untouched',async()=>{
  const storage=db();
  const bot=engine(storage,M.createTape());
  await bot.load();
  const old=storage.data[Auto.KEY];
  delete old.evidenceStart;
  old.wallet=89999930;
  old.positions.one={...item,id:'one',listingId:'1',purchaseTotal:70,resalePrice:100,
    quantity:1,boughtAt:t-day,status:'inventory',saleScheduled:true,saleAt:t-5000};
  const restored=engine(storage,M.createTape());
  const s=await restored.load();
  assert.equal(s.wallet,89999930);
  assert.equal(s.positions[0].saleAt,undefined);
  assert.equal(s.inventory,1);
  const before=M.normalize(sale(t-60*minute));
  assert.equal((await restored.settle([before],t)).realizedProfit,0);
});
test('Pokémon settlement checks attributes and pension expiry, and a sale cannot fill two positions',()=>{
  const p={species:'Example',power:4,level:100,note:3.8,quality:1.5,ivTotal:108,tmAoe:false,refinement:0,shiny:false};
  const raw={kind:'pokemon',pokemon:p,currency:'Coins',gross:3000000,at:t+5*minute,observedAt:t+7*minute};
  const clean=M.normalize(raw);
  const pos={kind:'pokemon',species:p.species,query:{...p,iv:108},status:'inventory',resalePrice:3000000,
    purchasePrice:2000000,pensionPaid:300000,boughtAt:t,paidDays:3};
  assert.equal(M.normalize({...raw,pokemon:{...p,tmElemental:'FIRE'}}),null);
  assert.equal(M.compatible(pos,M.normalize({...raw,pokemon:{...p,power:3}})),false);
  assert.equal(M.compatible(pos,M.normalize({...raw,pokemon:{...p,ivTotal:150}})),false);
  const state={wallet:0,realizedProfit:0,positions:[{...pos},{...pos}]};
  assert.equal(M.settle(state,[clean],t+6*minute,()=>{}),false);
  M.settle(state,[clean,clean],t+8*minute,()=>{});
  assert.equal(state.realizedProfit,250000);
  assert.equal(state.positions[1].status,'inventory');
  assert.equal(M.settle(state,[M.normalize({...raw,at:t+4*day,observedAt:t+4*day})],t+4*day,()=>{}),false);
});
