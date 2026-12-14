'use strict';

// Read-only estimates. To remove the cheapest ask we must be able to purchase
// the entire lot. A single-unit projection would leave it competing with us.
globalThis.RotomResale=(()=>{
  const M=globalThis.RotomBook??require('./market-book');
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const V=globalThis.RotomValuation??require('../extension/src/guide/valuation');
  const positive=n=>Number.isSafeInteger(n)&&n>0;
  const price=r=>r.lastPrice??r.price;
  const fresh=15*60000;
  function scan(groups,{now,balance,level,currency='Coins',min=0,kind='all'}){
    const hits=[],watch=[];
    let checked=0,priced=0,blocked=0;
    for(const pool of groups.values()){
      if(pool.offers[0]?.currency!==currency)continue;
      const mon=pool.offers[0].kind==='pokemon';
      if(kind!=='all'&&kind!==pool.offers[0].kind)continue;
      const rows=mon?pool.offers:[pool.offers.reduce((a,b)=>price(a)<=price(b)?a:b)];
      for(const row of rows){
        const name=G.label(row),p=row.pokemon,q=row.quantity;
        if(!name||!positive(q)||(!mon&&!row.quantityKnown)||!positive(price(row)*q)||
           row.observedState!=='aberto'||row.lastSeenAt>now||now-row.lastSeenAt>=7200000)continue;
        if(mon&&(q!==1||!p?.attributesComplete||!p.extrasKnown||!positive(level)||p.level>level))continue;
        checked++;
        if(pool.sales.length<5)continue;
        const report=M.compare({...row,name},groups,now);
        if(!report.prices||report.unknown||report.basic)continue;
        priced++;
        const [low,mid]=report.prices;
        const other=report.offers[0],floor=other?price(other):null;
        const exit=Math.min(low,floor===null?Infinity:floor-1);
        const proceeds=V.proceeds({price:exit,kind:row.kind,currency,quantity:q,cost:price(row),days:1});
        if(!proceeds)continue;
        const cost=price(row)*q,profit=proceeds.profit,roi=profit/cost;
        // Recent, matched public transactions, not listing disappearance.
        const daily=report.countDay,volume=report.volumeDay;
        const liquidity=daily>=5&&volume>=2*q?'alto':daily>=2&&volume>=q?'médio':'baixo';
        // A Pokémon listed in Gemas still incurs pension in Coins. Never
        // convert it to Gemas or treat a stale / untradeable lead as profit.
        if(mon&&currency==='Gemas'&&(now-row.lastSeenAt>=fresh||row.retainedUntil>now||
           liquidity==='baixo'||!['alta','média'].includes(report.confidence)))continue;
        const signal={name,id:row.listingId,kind:row.kind,currency,q,unit:price(row),
          traits:mon?{level:p.level,power:p.power,iv:p.ivTotal,shiny:p.shiny}:null,exit,floor,mid,cost,profit,roi,
          fee:proceeds.fee,pension:proceeds.pension,liquid:proceeds.liquid,liquidity,daily,volume,
          confidence:report.confidence,count:report.count,at:row.lastSeenAt,release:row.retainedUntil,
          stale:now-row.lastSeenAt>=fresh,ceiling:Math.floor(min?proceeds.liquid*100/((100+min)*q):(proceeds.liquid-1)/q)};
        if(!positive(balance)||cost>balance){blocked++;continue;}
        if(profit>0&&profit*100>=cost*min)hits.push(signal);
        else if(signal.ceiling>0)watch.push(signal);
      }
    }
    const grade={'alto':2,'médio':1,'baixo':0};
    hits.sort((a,b)=>Number(a.stale)-Number(b.stale)||grade[b.liquidity]-grade[a.liquidity]||b.profit-a.profit);
    watch.sort((a,b)=>b.roi-a.roi);
    return {hits,watch,checked,priced,blocked};
  }
  return {scan};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomResale;
