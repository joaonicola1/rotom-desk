'use strict';

// One per isolated game document. Only public rows live here. Account books,
// spending permissions and checkout confirmations always come from storage.
globalThis.RotomMarketCache=(()=>{
  const windowMs=2*60*60*1000;
  const limit=12000;
  const recent=(r,now)=>Number.isSafeInteger(r?.lastSeenAt)&&r.lastSeenAt>0&&
    now>=r.lastSeenAt&&now-r.lastSeenAt<windowMs;
  const validSale=r=>['Coins','Gemas'].includes(r?.currency)&&['pokemon','item'].includes(r.kind);
  const byTime=(a,b)=>a.at-b.at;
  function immutable(row){
    if(row.pokemon?.individualIVs)Object.freeze(row.pokemon.individualIVs);
    if(row.pokemon)Object.freeze(row.pokemon);
    return Object.freeze(row);
  }
  function create(){
    const offers=new Map(),items=new Map();
    let nextSweep=0,overflow=false,history=null,pending=null,version=0;
    let recovery=null,updates=0,peakMiB=null;
    function heapSample(){
      const bytes=globalThis.performance?.memory?.usedJSHeapSize;
      if(!Number.isFinite(bytes)||bytes<=0)return null;
      const value=Math.round(bytes/1048576);
      peakMiB=Math.max(peakMiB||0,value);
      return value;
    }
    let reads=0,loads=0,fallbacks=0;
    function sweep(now){
      for(const [id,row] of offers)if(!recent(row,now))offers.delete(id);
      nextSweep=now+60000;
    }
    function put(id,row,now){
      if(row?.kind==='item'&&['Gemas','Coins'].includes(row.currency)&&row.itemId&&row.itemName)
        items.set(row.itemId,row.itemName);
      if(overflow){updates++;return;}
      if(now>=nextSweep)sweep(now);
      if(!recent(row,now)){offers.delete(id);return;}
      if(!offers.has(id)&&offers.size>=limit){
        // Never return an incomplete competition set to a pricing decision.
        sweep(now);
        if(offers.size>=limit){overflow=true;offers.clear();return;}
      }
      const {priceChanges,...quote}=row;
      offers.set(id,immutable(quote));
    }
    async function listings(readAll,now=Date.now()){
      reads++;
      heapSample();
      if(overflow){
        if(!recovery){
          fallbacks++;
          const stamp=updates;
          recovery=Promise.resolve().then(readAll).then(rows=>{
            const fresh=rows.filter(row=>recent(row,now));
            if(stamp===updates&&fresh.length<=limit){
              overflow=false;
              for(const row of fresh)put(String(row.listingId),row,now);
            }
            return rows;
          }).finally(()=>{recovery=null;});
        }
        const rows=await recovery;
        return rows.filter(row=>recent(row,now));
      }
      sweep(now);
      return Array.from(offers.values());
    }
    function invalidate(){
      version++;
      history=null;
    }
    function append(rows){
      if(!rows.length)return;
      version++;
      if(history)history=history.concat(rows.filter(validSale).map(immutable)).sort(byTime);
    }
    async function sales(load){
      // A write during the first read must not publish a partial, older snapshot.
      // Share the retry and let callers retry later if storage keeps changing.
      for(let attempt=0;attempt<3;attempt++){
        if(history)return history.slice();
        if(!pending){
          const stamp=version;
          loads++;
          pending=Promise.resolve().then(load).then(rows=>{
            if(stamp===version)history=rows.filter(validSale).map(immutable).sort(byTime);
          }).finally(()=>{pending=null;});
        }
        await pending;
      }
      if(history)return history.slice();
      throw Error('Histórico em atualização. Tente novamente.');
    }
    function metrics(){
      return {offers:offers.size,history:history?.length??null,reads,loads,fallbacks,overflow,
        heapMiB:heapSample(),peakMiB};
    }
    return {put,listings,sales,append,invalidate,metrics,itemNames:()=>new Map(items)};
  }
  return {create,windowMs,limit};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomMarketCache;
