'use strict';
// Local only. Replays a snapshot of the public market against two paper
// wallets. Never opens the live DB for writing or imports a checkout module.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {reader}=require('../mcp/source.cjs');
const cache=require('../hubzy/market-cache');
const protocol=require('../extension/src/global-market-protocol');
const M=require('../hubzy/market-book');
const E=require('../hubzy/economy-core');
const K=require('../hubzy/gems');

function chunks(rows){
  const out=[];
  for(let i=0;i<rows.length;i+=250)out.push(JSON.stringify(rows.slice(i,i+250)));
  return out;
}

async function source(){
  const {offers,sales,readAt,gemReads}=await reader()();
  return {quotes:chunks(offers),history:chunks(sales),now:readAt,gemReads};
}

const heap=()=>process.memoryUsage().heapUsed;
const mib=bytes=>+(bytes/1048576).toFixed(2);
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];

async function measure({quotes,history,now,gemReads}){
  let pages=0,peak=0;
  const sample=()=>{peak=Math.max(peak,heap());};
  function read(input,convert,accept){
    for(const chunk of input){
      pages++;
      for(const row of JSON.parse(chunk))accept(convert(row));
      sample();
    }
  }
  function all(){
    const list=[];
    read(quotes,x=>protocol.normalizeStoredItemRecord(x),x=>list.push(x));
    return list;
  }
  function sold(){
    const list=[];
    read(history,x=>protocol.normalizeSale(x),x=>list.push(x));
    return list.sort((a,b)=>a.at-b.at);
  }
  async function cycle(view){
    global.gc();
    const base=heap();
    peak=base;pages=0;
    const [raw,sales]=view?await Promise.all([view.listings(all,now),view.sales(sold)]):[all(),sold()];
    sample();
    const latest=K.snapshot(raw,gemReads);
    const offers=raw.filter(r=>!K.isItem(r)||latest.get(r.itemId)?.at===r.lastSeenAt);
    const groups=M.index(offers,sales,null,now);
    sample();
    const wallets=E.units.map(unit=>E.simulate({...E.wallet(null,unit),enabled:true},unit,groups,now,1500));
    sample();
    // Compare complete paper wallets and the IDs/prices that feed each group.
    const digest=createHash('sha256').update(JSON.stringify(wallets));
    for(const [key,g] of groups){
      digest.update(JSON.stringify([key,g.offers.map(o=>[o.listingId,o.lastPrice,o.price,o.quantity]),
        g.sales.map(s=>[s.saleId,s.at,s.gross,s.quantity])]));
    }
    return {rows:raw.length,sales:sales.length,pages,groups:groups.size,
      sampledMiB:mib(peak-base),digest:digest.digest('hex')};
  }
  await cycle(null); // warm JIT
  const baseline=[];
  for(let i=0;i<3;i++)baseline.push(await cycle(null));
  global.gc();
  const start=heap(),view=cache.create();
  read(quotes,x=>protocol.normalizeStoredItemRecord(x),r=>view.put(r.listingId,r,now));
  await view.sales(sold);
  await new Promise(setImmediate);
  global.gc();
  const retainedMiB=mib(heap()-start);
  const hot=[];
  for(let i=0;i<3;i++)hot.push(await cycle(view));
  assert.ok([...baseline,...hot].every(v=>v.digest===baseline[0].digest),'Market or virtual-wallet mismatch');
  const summary=cycles=>({rows:cycles[0].rows,sales:cycles[0].sales,groups:cycles[0].groups,
    simulatedPageReads:cycles[0].pages,medianSampledGrowthMiB:median(cycles.map(c=>c.sampledMiB))});
  console.log(JSON.stringify({sameResults:true,at:new Date(now),full:summary(baseline),
    warm:summary(hot),overflow:view.metrics().overflow,retainedMiB},null,2));
}

if(!global.gc)throw Error('Use node --expose-gc scripts/bench_market.cjs');
source().then(measure).catch(e=>{console.error(e.message);process.exitCode=1;});
