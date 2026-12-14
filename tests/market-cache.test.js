'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create,windowMs,limit}=require('../hubzy/market-cache');
const now=Date.UTC(2026,11,14,15);
const offer=(listingId,age=0)=>({listingId,kind:'pokemon',currency:'Coins',lastSeenAt:now-age,
  price:500,priceChanges:[{from:1000,to:500}],pokemon:{species:'Garchomp',individualIVs:{atk:23}}});
const sale=(at,kind='item')=>({kind,currency:'Coins',at});
const unexpected=()=>assert.fail('should not reread storage');

test('recent offers expire at exactly 2 h, supersede older quotes, and retain no price changes',async()=>{
  const c=create();
  for(const age of [-1,0,windowMs-1,windowMs])c.put(String(age),offer(String(age),age),now);
  const rows=await c.listings(unexpected,now);
  assert.deepEqual(rows.map(o=>o.listingId),['0',String(windowMs-1)]);
  assert.equal('priceChanges' in rows[0],false);
  assert.throws(()=>{rows[0].pokemon.individualIVs.atk=0;},TypeError);
  rows.pop();
  c.put('0',{...offer('0'),price:900},now);
  assert.deepEqual((await c.listings(unexpected,now+1)).map(r=>r.price),[900]);
  c.put('0',null,now+2);
  assert.deepEqual(await c.listings(unexpected,now+2),[]);
  c.put('5',{...offer('5',windowMs+1),kind:'item',currency:'Gemas',itemId:17,itemName:'Revive'},now);
  assert.equal(c.itemNames().get(17),'Revive');
  assert.equal(c.metrics().offers,0);
  assert.equal(create().itemNames().size,0);
});

test('an oversized window falls back to the full source without dropping competitors',async()=>{
  const c=create(),rows=Array.from({length:limit+1},(_,id)=>offer(String(id)));
  for(const row of rows)c.put(row.listingId,row,now);
  assert.equal(c.metrics().overflow,true);
  assert.equal(c.metrics().offers,0);
  const live=await c.listings(async()=>[...rows,offer('expired',windowMs)],now);
  assert.equal(live.length,rows.length);
  const n=live.at(-1).listingId;
  assert.equal(n,String(limit));
  assert.equal(c.metrics().fallbacks,1);
  await assert.rejects(c.listings(async()=>{throw Error('offline');},now),/offline/);
  const load=async()=>[offer('9')];
  await Promise.all([c.listings(load,now),c.listings(unexpected,now)]);
  assert.equal(c.metrics().overflow,false);
  assert.equal((await c.listings(unexpected,now))[0].listingId,'9');
});

test('one shared history load, stable ordering, incremental sales, isolation and pruning',async()=>{
  const c=create();
  let reads=0;
  const load=async()=>{reads++;return [sale(30),sale(10,'pokemon'),sale(20,'invalid')];};
  const [a,b]=await Promise.all([c.sales(load),c.sales(load)]);
  assert.equal(reads,1);
  a.reverse();
  assert.deepEqual(b.map(r=>r.at),[10,30]);
  assert.throws(()=>{a[0].at=9;},TypeError);
  c.append([sale(20)]);
  assert.deepEqual((await c.sales(unexpected)).map(r=>r.at),[10,20,30]);
  assert.equal(c.metrics().loads,1);
  c.invalidate();
  assert.deepEqual(await c.sales(async()=>[]),[]);
  assert.equal(c.metrics().loads,2);
  assert.equal(create().metrics().history,null);
});

test('a write during hydration discards the stale snapshot and shares a single retry',async()=>{
  const c=create();
  let resolve,reads=0;
  const first=new Promise(r=>{resolve=r;});
  const load=async()=>++reads===1?first:[sale(1),sale(2)];
  const requests=Promise.all([c.sales(load),c.sales(load)]);
  await Promise.resolve();
  c.append([sale(2)]);
  resolve([sale(1)]);
  const [a,b]=await requests;
  assert.equal(reads,2);
  assert.deepEqual(a,b);
  assert.deepEqual(b.map(r=>r.at),[1,2]);
  c.invalidate();
  await assert.rejects(c.sales(async()=>{throw Error('quota');}),/quota/);
  assert.deepEqual(await c.sales(async()=>[sale(3)]),[sale(3)]);
  c.invalidate();
  await assert.rejects(c.sales(async()=>{c.invalidate();return []; }),/atualização/);
  assert.equal(c.metrics().history,null);
});
