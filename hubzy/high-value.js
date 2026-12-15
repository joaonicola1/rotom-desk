'use strict';

// A public price comparison. No spending profile, order or purchase API.
globalThis.RotomHighValue=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const U=globalThis.RotomUpgrades??require('../extension/src/guide/upgrades');
  const V=globalThis.RotomValuation??require('../extension/src/guide/valuation');
  const M=globalThis.RotomBook??require('./market-book');
  const key=nick=>'rotom:resale:watch:v1:'+encodeURIComponent(nick);
  const historyKey=nick=>'rotom:resale:signals:v1:'+encodeURIComponent(nick);
  const age=120000,minimum=1000000,limit=200000000,margin=15;
  const price=r=>r.lastPrice??r.price;
  const coinMon=r=>r?.kind==='pokemon'&&r.currency==='Coins'&&!!r.pokemon?.species;
  const held=r=>['retido','retencao'].includes(G.normalize(r.observedState));
  function candidate(r,{level,balance,now}){
    if(!coinMon(r)||r.own||r.auction||r.quantity!==1||!/^\d{1,20}$/.test(r.listingId)||
       !Number.isSafeInteger(r.lastSeenAt)||r.lastSeenAt>now||now-r.lastSeenAt>=age||
       !Number.isSafeInteger(price(r))||price(r)<=minimum||price(r)>limit||!(price(r)<=balance)||
       r.retainedUntil!=null&&(!Number.isSafeInteger(r.retainedUntil)||r.retainedUntil<=0)||
       !(r.observedState==='aberto'||held(r)&&r.retainedUntil>now))return false;
    const p=r.pokemon;
    return p.attributesComplete&&p.extrasKnown&&G.validIVs(p)&&p.level>0&&p.level<=level;
  }
  function scan(batch,offers,sales,book,env){
    const {now}=env,rows=batch.filter(r=>candidate(r,env));
    const hits=[],study=[];
    let checked=0,priced=0;
    if(!rows.length)return {hits,study,checked,priced};
    const species=new Set(rows.map(r=>r.pokemon.species));
    const related=r=>coinMon(r)&&species.has(r.pokemon.species);
    const matches=sales.filter(related),sold=U.indexSales(matches,now,2*U.TTL);
    // The page wins over the cached copy. Keep cheaper competitors even
    // outside the entry range. A retained competitor still caps our exit.
    const visible=new Map();
    for(const r of offers)if(related(r))visible.set(r.listingId,r);
    for(const r of batch)if(coinMon(r))visible.set(r.listingId,r);
    const stock=[];
    for(const r of visible.values())if(!U.laterSale(r,sold))
      stock.push(held(r)?{...r,observedState:'retencao'}:r);
    const groups=M.index(stock,matches,book,now);
    const allowed=new Set([...groups.values()].flatMap(pool=>pool.offers.map(r=>r.listingId)));
    for(const r of rows){
      if(!allowed.has(r.listingId))continue;
      checked++;
      const p=r.pokemon,name=p.species,cost=price(r);
      const report=M.compare({...r,name},groups,now);
      if(report.basic||report.unknown)continue;
      // Scarce sales are for manual study only. Use the lowest observed
      // sale, never a nearby species, asking price or extrapolated premium.
      const thin=!report.prices&&report.observedMedian&&report.count>=3;
      if(!report.prices&&!thin)continue;
      priced++;
      const low=thin?Math.min(...report.examples.map(s=>s.unitPrice)):report.prices[0];
      const floor=report.offers.length?price(report.offers[0]):null;
      const exit=Math.min(low,floor===null?Infinity:floor-1);
      const net=V.proceeds({price:exit,currency:'Coins',kind:'pokemon',days:1,cost});
      if(!net||100*net.profit<margin*cost)continue;
      const strong=['alta','média'].includes(report.confidence)&&report.countDay>=2;
      const signal={id:r.listingId,name,level:p.level,power:p.power,iv:p.ivTotal,shiny:p.shiny,
        at:r.lastSeenAt,release:r.retainedUntil||null,cost,exit,floor,low,profit:net.profit,
        fee:net.fee,pension:net.pension,count:report.count,daily:report.countDay,
        confidence:report.confidence,strong,thin:!!thin};
      (strong?hits:study).push(signal);
    }
    hits.sort(rank);study.sort(rank);
    return {hits,study,checked,priced};
  }
  const rank=(a,b)=>Number(b.strong)-Number(a.strong)||b.profit-a.profit;
  function remember(old,fresh){
    const seen=new Set();
    return [...fresh,...(Array.isArray(old)?old:[])].filter(r=>{
      if(!r?.strong||!Number.isSafeInteger(r.at)||!Number.isSafeInteger(r.cost))return false;
      const id=r.id+'|'+r.cost;
      if(seen.has(id))return false;
      seen.add(id);return true;
    }).slice(0,30);
  }
  return {key,historyKey,age,minimum,limit,margin,coinMon,candidate,scan,remember,rank};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomHighValue;
