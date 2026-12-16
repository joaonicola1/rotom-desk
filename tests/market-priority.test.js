'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../extension/src/global-market-protocol');
require('../extension/src/guide/engine');
const Q=require('../hubzy/market-priority');
const now=1797196354724,mode={id:{},cap:1000000,gems:true,pokemon:true};
const radar={priority:()=>true,armed:()=>true,gems:()=>true,orderCurrency:()=>'Gemas',marketFocus:()=>mode};
const cursor={kind:'pokemon-page',currency:'gold',page:11},summary={kind:'items-catalog',summary:true,probe:true};
const names=new Map([[1,'Leaf Stone'],[2,'Water Stone']]);
const sales=[...names.values()].flatMap(itemName=>Array.from({length:8},(_,i)=>({
  currency:'Coins',kind:'item',at:now-i*10000-1,itemName,unitPrice:20000})));

test('fixed public reads project only unit minima and reject arbitrary order, type and out-of-order replies',()=>{
  const price={...cursor,order:'price',probe:true,page:0};
  assert.equal(P.buildRequest(price).pedidos[0].ordem,'baratos');
  assert.equal(P.buildRequest({...price,order:'other'}),null);
  assert.equal(P.buildRequest({...price,page:1}),null);
  assert.equal(P.buildRequest({...price,probe:false}),null);
  assert.equal(P.buildRequest(cursor).pedidos[0].ordem,'recentes');
  assert.equal(P.sanitizeResponse(price,{aba:'vitrine',pagina:0,ordem:'recentes'}),null);
  assert.equal(P.sanitizeResponse(price,{aba:'vitrine',pagina:0,moeda:'gold',ordem:'baratos',linhas:[]}).currency,'Coins');
  const data={aba:'itens',resumo:{12:{minGold:'14000',minOrb:4,listingId:'123',nome:'XX'},
    13:{minGold:true,minOrb:[]},14:{minGold:-10,minOrb:'0'},15:{minGold:2.5,minOrb:1}}};
  assert.deepEqual(P.sanitizeResponse(summary,data),{kind:'items-catalog',minima:[
    {itemId:12,gold:14000,orb:4},{itemId:15,gold:null,orb:1}]});
  assert.equal(P.sanitizeResponse({kind:'items-catalog'},data).minima,undefined);
  assert.equal(P.buildRequest(summary).pedidos.length,1);
});

test('largest viable discount wins a detail, second currency remains alert-only and hints expire',()=>{
  const q=Q.create();q.focus(radar);
  assert.equal(q.select(null,cursor,radar,now).summary,true);
  q.record([{itemId:1,gold:19000,orb:3},{itemId:2,gold:18000}],names,sales,mode,now);
  assert.equal(q.metrics().pending,0);
  const rows=[{itemId:1,gold:14000,orb:1},{itemId:2,gold:4000}];
  q.record(rows,names,sales,mode,now+1000);
  assert.equal(q.metrics().pending,3);
  const top=q.select(summary,cursor,radar,now+1000);
  assert.equal(top.itemId,2);assert.equal(top.currency,'gold');assert.equal(top.resumeTask,cursor);
  q.received(top,now+8200);assert.equal(q.metrics().delay,7200);
  q.record(rows,names,sales,mode,now+9000);
  assert.equal(q.metrics().pending,2);
  q.select(top,cursor,radar,now+122000);assert.equal(q.metrics().pending,0);
  q.focus({marketFocus:()=>({...mode,id:{}})});assert.equal(q.metrics().summaries,0);
});

test('ignore stale, auction and foreign sales, enforce wallet and alert preferences',()=>{
  const q=Q.create(),limited={...mode,gems:false,cap:3000};q.focus(radar);
  for(const patch of [{currency:'Gemas'},{auction:true},{at:now-8*86400000},{at:now+1}]){
    q.record([{itemId:1,gold:2000,orb:1}],names,sales.map(s=>({...s,...patch})),limited,now);
    assert.equal(q.metrics().pending,0);
  }
  q.record([{itemId:1,gold:4000,orb:1}],names,sales,limited,now);
  assert.equal(q.metrics().pending,0);
  q.record([{itemId:1,gold:2000,orb:1}],names,sales,limited,now);
  assert.equal(q.metrics().pending,1);
  assert.equal(q.select(null,cursor,{},now),null);assert.equal(q.metrics().pending,0);
});

test('each 28 reads preserve 14 preferred, 7 other, 3 summaries and catalog progress under load',()=>{
  const q=Q.create(),reads=[];
  let prev=null;
  for(let i=0;i<280;i++){
    const task=q.order(q.select(prev,cursor,radar,now+i*7000));reads.push(task);
    if(task.summary)q.record(Array.from({length:60},(_,j)=>({itemId:j+1,gold:9000-i})),names,sales,mode,now+i*7000);
    if(task.probe)assert.equal(task.resumeTask,cursor);
    assert.ok(q.metrics().pending<=24);prev=task;
  }
  const probes=reads.filter(t=>t.probe&&t.kind==='pokemon-page');
  for(const [currency,count] of [['gold',70],['orb',140]]){
    const feed=probes.filter(t=>t.currency===currency);assert.equal(feed.length,count);
    assert.equal(feed.filter(t=>t.order==='price').length,Math.floor(count/4));
  }
  assert.equal(reads.filter(t=>t.summary).length,30);
  assert.ok(reads.filter(t=>t===cursor).length>=5);
});
