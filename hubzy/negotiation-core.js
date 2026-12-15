'use strict';

// Paper quotes only. This module has no access to the game or its order queue.
globalThis.RotomDeals=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const M=globalThis.RotomBook??require('./market-book');
  const V=globalThis.RotomValuation??require('../extension/src/guide/valuation');
  const U=globalThis.RotomUpgrades??require('../extension/src/guide/upgrades');
  const day=86400000,units=['Coins','Gemas'],age=120000;
  const anchors=['Boss Token','Key Fragment','Bicycle Fragment','Sacrifice Bone','Shiny Stone Fragment'];
  const price=r=>r.lastPrice??r.price;
  const positive=n=>Number.isSafeInteger(n)&&n>0;
  const opposite=c=>c==='Coins'?'Gemas':'Coins';
  const group=(groups,name,currency,kind='pokemon')=>groups.get(M.group({name,currency,kind}));
  function median(a){
    a.sort((x,y)=>x-y);
    return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
  }
  function exchange(groups,now,exclude=''){
    const refs=[];
    for(const name of anchors){
      if(G.normalize(name)===G.normalize(exclude))continue;
      const pair=units.map(c=>(group(groups,name,c,'item')?.sales||[]).filter(r=>
        r.at<now&&now-r.at<=day&&(!r.observedAt||r.observedAt<=now)&&r.unitPrice>0&&!r.auction));
      if(pair.some(a=>a.length<5||new Set(a.map(r=>Math.floor(r.at/60000))).size<3))continue;
      const [coins,gems]=pair.map(a=>median(a.map(r=>r.unitPrice)));
      refs.push({name,rate:coins/gems});
    }
    if(refs.length<3)return null;
    const rates=refs.map(r=>r.rate);
    return {refs,low:Math.min(...rates),high:Math.max(...rates),mid:median(rates)};
  }
  // Both sides in equivalent Coins, or native Coins when no FX is needed.
  function result(buy,sell,fx,extra=0,mon=true,days=1){
    if(!positive(buy?.gross)||!positive(sell?.gross)||!units.includes(buy.currency)||
      !units.includes(sell.currency)||!Number.isSafeInteger(extra)||extra<0)return null;
    const n=G.net(sell.gross,sell.currency,mon,days);
    if(!n||(!fx&&[buy.currency,sell.currency].includes('Gemas')))return null;
    const cost=buy.gross*(buy.currency==='Gemas'?fx.high:1)+extra;
    const liquid=n.after*(sell.currency==='Gemas'?fx.low:1)-n.pension;
    const profit=liquid-cost;
    if(!Number.isFinite(profit)||cost<=0)return null;
    return {cost,liquid,profit,roi:profit/cost,after:n.after,fee:sell.gross-n.after,pension:n.pension};
  }
  function equilibrium(buy,currency,fx,extra=0){
    if(!result(buy,{currency,gross:1},fx,extra))return null;
    let high=1,low=1;
    const profitable=gross=>result(buy,{currency,gross},fx,extra)?.profit>=0;
    while(!profitable(high)){high*=2;if(!positive(high))return null;}
    while(low<high){
      const middle=low+Math.floor((high-low)/2);
      if(profitable(middle))high=middle;else low=middle+1;
    }
    return low;
  }
  function quote(groups,p,currency,now,kind='pokemon',quantity=1,skip='',above=0){
    const pool=group(groups,p.name,currency,kind);
    if(!pool)return null;
    const sales=pool.sales.filter(r=>now-r.at<=7*day&&(!above||r.pokemon?.level>above));
    const live=pool.offers.filter(o=>o.listingId!==skip&&now-o.lastSeenAt<900000);
    const q={...p,ivTotal:p.ivTotal??p.iv,kind,quantity};
    const report=V.evaluate(q,sales,live,now)[currency];
    if(!report.prices)return null;
    const [low,mid,high]=report.prices,floor=report.offers.length?price(report.offers[0]):null;
    return {low,mid,high,floor,exit:Math.floor(Math.min(low,floor==null?Infinity:floor-1)),
      count:report.count,last:report.last,volume:report.volume,confidence:report.confidence,unknown:report.unknown};
  }
  function scan(groups,now,level,training={}){
    const fx=exchange(groups,now),rates=new Map(),hits=[],watch=[];
    let checked=0,priced=0;
    for(const pool of groups.values()){
      if(!pool.offers.length)continue;
      const fresh=pool.offers.filter(r=>r.observedState==='aberto'&&now>=r.lastSeenAt&&now-r.lastSeenAt<age&&
        !r.own&&!r.auction&&!(r.retainedUntil>now)&&positive(r.quantity)&&positive(price(r)*r.quantity));
      if(!fresh.length)continue;
      const mon=fresh[0].kind==='pokemon',sold=mon?U.indexSales(pool.sales,now):null;
      const candidates=mon?fresh:[fresh.reduce((a,b)=>price(a)<price(b)?a:b)];
      for(const row of candidates){
        const name=G.label(row),p=row.pokemon,q=row.quantity,c=row.currency;
        if(!name||!units.includes(c)||(!mon&&(!row.quantityKnown||row.kind!=='item')))continue;
        if(mon&&(q!==1||!p?.attributesComplete||!p.extrasKnown||p.shiny||!positive(level)||p.level>level||
          !G.validIVs(p)||U.laterSale(row,sold)))continue;
        checked++;
        if(!mon&&!rates.has(name))rates.set(name,exchange(groups,now,name));
        const rate=mon?fx:rates.get(name);
        const entry=price(row)*q;
        const routes=[{currency:opposite(c),target:0}];
        if(mon){
          const target=[100,250,500,750,1000,1250,1500,2000].find(n=>n>=p.level*1.3&&n<=level);
          if(target)routes.push({currency:c,target});
        }
        for(const {currency,target} of routes){
          if(!rate&&(currency==='Gemas'||c==='Gemas'))continue;
          const traits={...p,name,level:target||p?.level};
          if(mon&&p.power!==5&&(traits.level<50||p.note<3.5))continue;
          const dest=group(groups,name,currency,row.kind);
          if(!dest||dest.sales.length<5)continue;
          const band=quote(groups,traits,currency,now,row.kind,q,row.listingId,target?p.level:0);
          if(!band||!positive(band.exit)||band.volume<q)continue;
          const extra=target?training.cost??0:0;
          const outcome=result({gross:entry,currency:c},{gross:band.exit*q,currency},rate,extra,mon);
          if(!outcome)continue;
          priced++;
          const reason=band.unknown||band.confidence==='baixa'?'Amostra fraca':
            target&&!positive(training.hours)?'Informe o custo e as horas de treino':
            outcome.roi>=2?'Preço fora da curva':outcome.roi<.15?'Abaixo de 15%':'';
          const lead={id:row.listingId,name,kind:row.kind,q,entry,from:c,currency,at:row.lastSeenAt,
            level:p?.level,target,traits:mon?traits:null,exit:band.exit*q,count:band.count,floor:band.floor,
            hours:target?training.hours:0,extra,reason,...outcome};
          (reason?watch:hits).push(lead);
        }
      }
    }
    const rank=(a,b)=>b.roi-a.roi;
    return {fx,checked,priced,hits:hits.sort(rank).slice(0,20),watch:watch.sort(rank).slice(0,10),now};
  }
  // A comparable later sale is a liquidity signal, never a receipt.
  function track(previous,scan,groups){
    const keep=previous.filter(x=>scan.now-x.start<7*day);
    for(const row of scan.hits){
      if(keep.some(x=>x.id===row.id&&x.currency===row.currency&&x.entry===row.entry))continue;
      const {id,name,kind,from,currency,entry,exit,q,traits,hours,target}=row;
      keep.unshift({id,name,kind,from,currency,entry,exit,q,traits,hours,target,start:scan.now});
    }
    return keep.slice(0,100).map(x=>{
      if(x.signal)return x;
      const after=x.start+age+(x.hours||0)*3600000;
      const pool=group(groups,x.name,x.currency,x.kind);
      const r=pool?.sales.find(s=>s.at>=after&&s.at<=x.start+3*day&&s.unitPrice*x.q>=x.exit&&s.quantity>=x.q&&
        (!x.traits||V.distance(x.traits,s.pokemon)));
      return r?{...x,signal:r.at}:x;
    });
  }
  return {scan,exchange,result,quote,equilibrium,track,units,anchors};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomDeals;
