'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../hubzy/economy-core'),M=require('../hubzy/market-book');
const now=1797196354724;
const pokemon={species:'Charizard',power:1,level:300,ivTotal:120,quality:1.651,shiny:false,note:3.6,
  individualIVs:{hp:20,atk:20,def:20,spatk:20,spdef:20,speed:20},zMove:false,aoeTm:false,refinement:0,
  attributesComplete:true,extrasKnown:true};
const row={listingId:'1',kind:'pokemon',price:20,currency:'Gemas',pokemon,
  lastSeenAt:now-60000,quantity:1,quantityKnown:true,observedState:'aberto'};
const sold=Array.from({length:8},(_,i)=>({kind:'pokemon',currency:'Gemas',pokemon,
  saleId:String(i+1),at:now-(i+1)*120000,unitPrice:40,quantity:1}));
const make=(offers=[row],sales=sold,t=now,book=null)=>M.index(offers,sales,book,t);
const start=(groups=make(),w)=>E.simulate(w,'Gemas',groups,now,500);
test('wallet separates Gemas, pension and receipts and never invents a sale',()=>{
  const w=start();
  assert.equal(w.cash,40);assert.equal(w.pension,100000);assert.equal(w.profit,0);
  assert.equal(start(make(),w).open.length,1);
  function next(at,extra={}){
    const t=now+at+1;
    const sale={...sold[0],at:t-1,saleId:'100',...extra};
    return E.simulate(w,'Gemas',make([],at?[sale]:[],t),t,500);
  }
  for(const x of [next(0),next(119999),next(86400000),next(120000,{unitPrice:39}),
    next(120000,{currency:'Coins'}),next(120000,{pokemon:{...pokemon,shiny:true}})])assert.equal(x.profit,0);
  const {extrasKnown,attributesComplete,aoeTm,...history}=pokemon;
  assert.equal(next(120000,{pokemon:history}).profit,0);
  const exit=next(120000,{pokemon:{...history,tmAoe:aoeTm}});
  assert.equal(exit.open.length,0);assert.equal(exit.profit,14);assert.equal(exit.cash,74);
  assert.equal(exit.closed[0].sold,now+120000);
  assert.equal(w.open.length,1);
  assert.notEqual(E.key('A'),E.key('B'));assert.notEqual(E.costsKey('A'),E.costsKey('B'));
});
test('refuses held, stale, own, expensive, sold and unsupported leads and respects pause',()=>{
  for(const change of [{retainedUntil:now+1},{own:true},{auction:true},{price:21},{lastSeenAt:now-120001},
    {pokemon:{...pokemon,individualIVs:null}},{pokemon:{...pokemon,level:501}}])
    assert.equal(start(make([{...row,...change}])).open.length,0);
  assert.equal(start(make([row],sold,now,{own:{rows:[row]}})).open.length,0);
  assert.equal(start(make([row],[...sold,{...sold[0],saleId:'99',at:now-1,unitPrice:20}])).open.length,0);
  assert.equal(start(make(),{...E.wallet(null,'Gemas'),enabled:false}).open.length,0);
  const above=E.signals('Gemas',make([{...row,price:21}]),now,500);
  assert.equal(above.hits[0].cost,21);
  const coins=E.simulate(null,'Coins',make(),now,500);
  assert.equal(coins.cash,5000000);assert.equal(coins.open.length,0);
});
test('a lot in Coins must fully turn over, with no reused public transaction',()=>{
  const item={...row,kind:'item',itemName:'Leaf Stone',currency:'Coins',quantity:2,price:1000,pokemon:null};
  const sales=sold.map(r=>({...r,kind:'item',itemName:'Leaf Stone',currency:'Coins',unitPrice:2000,pokemon:null}));
  const w=E.simulate(null,'Coins',make([item],sales),now,500);
  assert.equal(w.cash,4998000);
  const sale={...sales[0],at:now+130000,saleId:'90'};
  const tick=(x,rows)=>E.simulate(x,'Coins',make([],rows,now+140000),now+140000,500);
  const partial=tick(w,[sale]);
  assert.equal(tick(partial,[sale]).profit,0);
  assert.equal(tick(partial,[sale,{...sale,saleId:'91'}]).profit,1400);
});
test('real receipts survive changing pages, preserve equal lots and require an explicit basis',()=>{
  const r={kind:'pokemon',currency:'Gemas',quantity:1,gross:40,name:'Charizard',at:now-4};
  const item={...r,kind:'item',currency:'Coins',gross:1000,at:now-2};
  const empty={rows:[]},book=M.snapshot(empty,{rows:[r,r]},null,now);
  const newer=M.snapshot(empty,{rows:[item,r]},book,now+1);
  assert.equal(newer.ledger.length,3);
  const [a,b]=newer.ledger;
  const costs={[a.key]:{paid:200},[b.key]:{paid:20}};
  assert.equal(E.receipts(E.basis(newer,costs)).pending,2);
  costs[b.key].pension=100000;
  const basis=E.basis(newer,costs);
  assert.deepEqual(E.receipts(basis),{pending:1,complete:2,Coins:-99350,Gemas:14,pension:100000});
  assert.equal(E.receipts(basis,now-2,now).Coins,650);
  assert.equal(E.receipts(basis,now-10,now-2).Gemas,14);
});
test('wealth uses independent currency scenarios and competitor alerts ignore stale listings',()=>{
  const view={collection:{rows:[{...pokemon,iv:120,name:'Charizard',role:'hold'}]},wallet:{coins:70,gems:11}};
  const group=make();
  const model=E.wealth(view,group,now);
  assert.equal(model.totals.Gemas.value,40);assert.equal(model.totals.Coins.value,0);
  const thin=E.wealth(view,make([row],sold.slice(0,1)),now);
  assert.equal(thin.totals.Gemas.value,0);assert.equal(thin.totals.Gemas.asking,20);
  assert.equal(thin.rows[0].quotes.Gemas.last,40);
  assert.equal(E.wealth(view,make([{...row,retainedUntil:now+1}],[]),now).totals.Gemas.asks,0);
  const own={...row,listingId:'2',price:50,name:'Charizard'};
  const p=E.pricing(own,group,now);
  assert.equal(p.cheaper,true);assert.equal(p.target,40);assert.equal(p.hours,6);
  assert.equal(E.pricing(own,make([{...row,lastSeenAt:now-900000}]),now).cheaper,false);
  assert.equal(E.pricing(own,make([row],sold.slice(0,4)),now).hours,null);
});
