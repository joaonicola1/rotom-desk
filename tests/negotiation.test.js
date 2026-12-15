'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const D=require('../hubzy/negotiation-core');
const J=require('../hubzy/negotiation-journal');
const M=require('../hubzy/market-book');
const now=1797297000000;
const mon={species:'Tyranitar',attributesComplete:true,extrasKnown:true,level:500,power:3,quality:1.75,note:3.7,ivTotal:120,
  individualIVs:{hp:20,atk:20,def:20,spatk:20,spdef:20,speed:20},shiny:false,zMove:false,aoeTm:false,refinement:0};
const bench=D.anchors.flatMap((itemName,i)=>['Coins','Gemas'].flatMap(currency=>
  Array.from({length:6},(_,n)=>({itemName,currency,at:now-(n+1)*60000,kind:'item',quantity:1,unitPrice:currency==='Coins'?6000000+250000*i:1}))));
const quote={listingId:'72',quantity:1,lastSeenAt:now-1000,observedState:'aberto',kind:'pokemon',pokemon:mon,price:10,currency:'Gemas'};
const sales=(currency,unitPrice,pokemon=mon)=>Array.from({length:7},(_,i)=>({kind:'pokemon',currency,unitPrice,quantity:1,pokemon,
  at:now-(i+1)*60000,saleId:i+100}));
const groups=(offers=[],sales=[])=>M.index(offers,[...bench,...sales],null,now);
const fx=D.exchange(groups(),now);
test('median anchor FX uses the adverse direction and never counts a listing as a sale',()=>{
  assert.deepEqual([fx.low,fx.mid,fx.high],[6000000,6500000,7000000]);
  assert.equal(D.exchange(groups(),now+86400000),null);
  assert.equal(D.exchange(M.index([],bench.slice(0,36),null,now),now,D.anchors[0]),null);
  const buy={currency:'Gemas',gross:17};
  const gross=D.equilibrium(buy,'Coins',fx);
  assert.ok(D.result(buy,{gross,currency:'Coins'},fx).profit>=0);
  assert.ok(D.result(buy,{gross:gross-1,currency:'Coins'},fx).profit<0);
  assert.equal(D.result(buy,{gross,currency:'Coins'},null),null);
  assert.equal(D.result(buy,{gross:199900000,currency:'Coins'},fx).profit,50815000);
});
test('simulates both exits and trains only with opportunity cost and sufficient comparables',()=>{
  const out=sales('Coins',120000000);
  const r=D.scan(groups([quote],out),now,1200);
  assert.equal(r.hits.length,1);
  const hit=r.hits[0];
  assert.equal(hit.profit,31900000);
  assert.equal(hit.pension,100000);
  assert.equal(hit.fee,18000000);
  const coins={...quote,currency:'Coins',price:40000000};
  const reverse=D.scan(groups([coins],sales('Gemas',11)),now,1200);
  assert.equal(reverse.hits[0].after,9);
  assert.equal(reverse.hits[0].profit,13900000);
  const trained=groups([coins],sales('Coins',80000000,{...mon,level:750}));
  assert.equal(D.scan(trained,now,1200).hits.length,0);
  const training=D.scan(trained,now,1200,{cost:10000000,hours:6});
  assert.equal(training.hits[0].target,750);
  assert.equal(training.hits[0].profit,17900000);
  assert.equal(D.scan(trained,now,1200,{cost:30000000,hours:6}).hits.length,0);
  const track=D.track([],r,groups([],out));
  assert.equal(track[0].signal,undefined);
  const after={...out[0],at:now+130000};
  const completed=D.track(track,{...r,now:now+200000},M.index([],[after],null,now+200000));
  assert.equal(completed.length,1);assert.equal(completed[0].signal,after.at);
  assert.equal(D.track(completed,{now:now+7*86400000,hits:[]},groups()).length,0);
});
test('excludes stale, unavailable, under-sampled, sold, invalid and expensive offers',()=>{
  const out=sales('Coins',120000000),scan=(row,list=out)=>D.scan(groups([row],list),now,900).hits;
  for(const patch of [{own:true},{auction:true},{quantity:2},{price:28},{price:1},{retainedUntil:now+1000},
    {lastSeenAt:now-120000},{pokemon:{...mon,individualIVs:null}},{pokemon:{...mon,shiny:true}},{pokemon:{...mon,level:901}}])
    assert.equal(scan({...quote,...patch}).length,0);
  assert.equal(scan(quote,out.slice(0,4)).length,0);
  assert.equal(scan(quote,[...out,{...out[0],at:now-500,currency:'Gemas',unitPrice:10}]).length,0);
  const rival={...quote,currency:'Coins',price:70000000,listingId:'73'};
  assert.equal(D.scan(groups([quote,rival],out),now,900).hits.length,0);
});
test('whole lots and integer fees on the lot, no pension for items',()=>{
  const row={...quote,kind:'item',pokemon:null,itemName:'Energy',currency:'Coins',quantityKnown:true,quantity:4,price:6000000};
  const sales=bench.slice(0,6).map((r,i)=>({...r,currency:'Gemas',itemName:'Energy',unitPrice:2,saleId:i+5}));
  const r=D.scan(groups([row],sales),now,1200);
  assert.equal(r.hits[0].after,6);assert.equal(r.hits[0].pension,0);
  assert.equal(r.hits[0].entry,24000000);
  assert.equal(D.scan(groups([{...row,quantityKnown:false}],sales),now,1200).hits.length,0);
});
const header='Data;Tipo;Item;Quantidade;Moeda;Valor total;Valor unitário;Vendedor;Comprador;Nível;Shiny;Nota;IV total;Potência;Qualidade';
const event=(a,b,t,level=500,price=10000000)=>'2026-12-14 10:'+t+';Pokemon;"Tyranitar Nv '+level+'";1;Coins;'+price+';'+price+';'+a+';'+b+';'+level+';;3,7;120;3;1,75';
test('CSV can update previous sales. Excludes ambiguous, circular and simultaneous transfers',()=>{
  const rows=J.parse(['\uFEFF'+header,event('A','Me','00'),event('me','trainer','01'),event('Trainer','C','02',700,30000000)].join('\r\n'),now);
  const first=J.analyze(rows.slice(0,2),'ME',fx);
  const next=J.analyze(rows.slice(1),'me',fx,first);
  assert.equal(next.mine.length,2);
  assert.equal(next.flips.length,1);assert.equal(next.after.length,1);
  assert.equal(next.people[0].trained,1);
  assert.equal(J.analyze(rows,'me',fx,next).after.length,1);
  for(const r of [{buyer:'me'},{at:rows[1].at},{level:490},{power:4}])
    assert.equal(J.analyze([rows[1],{...rows[2],...r}],'me',fx).after.length,0);
  assert.equal(J.analyze([rows[1],{...rows[1],seller:'X'},rows[2]],'me',fx).after.length,0);
  assert.throws(()=>J.parse('A;B;C'));
  assert.notEqual(J.key('A','csv'),J.key('B','csv'));
});
test('individual code links evolutions and incremental costs without inferring a sale',()=>{
  const buy={code:'701',name:'Barboach',type:'Compra',currency:'Coins',gross:8000000,level:100};
  const evolved={...buy,type:'Evolução',name:'Whiscash',gross:100000,level:120};
  const log=J.append(J.append([],buy),evolved);
  assert.equal(J.basis(log,evolved).extra,100000);
  assert.equal(J.basis([...log,{...buy,code:'702',name:evolved.name,level:120}],evolved),null);
  const sold=J.append(log,{...evolved,type:'Venda',gross:9000000});
  assert.equal(J.basis(sold,evolved),null);
  assert.equal(J.timeline(sold,fx)[0].events.at(-1).delta.profit,-550000);
  assert.throws(()=>J.append(sold,evolved));
  assert.throws(()=>J.append(log,{...evolved,level:50}));
});
