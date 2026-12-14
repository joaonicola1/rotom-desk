'use strict';

// Two small paper wallets. Never pass these signals to a buyer or infer a
// sale from a disappeared listing. Every price stays in its own currency.
globalThis.RotomEconomy=(()=>{
  const M=globalThis.RotomBook??require('./market-book');
  const V=globalThis.RotomValuation??require('../extension/src/guide/valuation');
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const U=globalThis.RotomUpgrades??require('../extension/src/guide/upgrades');
  const R=globalThis.RotomResale??require('./resale');
  const day=86400000,minute=60000;
  const key=nick=>'rotom:economy:v1:'+encodeURIComponent(nick);
  const costsKey=nick=>'rotom:costs:v1:'+encodeURIComponent(nick);
  const defaults={Coins:{initial:5000000,cap:1000000},Gemas:{initial:60,cap:20}};
  const units=Object.keys(defaults);
  const nat=n=>Number.isSafeInteger(n)&&n>=0;
  const price=r=>r.lastPrice??r.price;
  const reliable=r=>r?.prices&&['média','alta'].includes(r.confidence);
  const stamp=r=>JSON.stringify([r.currency,r.saleId||r.fingerprint||[r.kind,r.at,r.unitPrice,r.quantity,G.label(r)]]);
  const basis=(book,costs={})=>{
    const rows=book?.ledger||M.snapshot({rows:[]},book?.sales||{rows:[]},null,0).ledger;
    return rows.map(r=>{
      const input=costs[r.key],mon=r.kind==='pokemon';
      const pension=mon?input?.pension:0,paid=input?.paid;
      const settlement=G.net(r.gross,r.currency,mon);
      const fee=settlement?r.gross-settlement.after:null;
      const liquid=settlement&&nat(pension)?settlement.after-(r.currency==='Coins'?pension:0):null;
      const profit=liquid!=null&&nat(paid)?liquid-paid:null;
      return {...r,paid,pension,liquid,profit,fee};
    });
  };
  function receipts(rows,from=0,to=Infinity){
    const out={Coins:0,Gemas:0,pending:0,complete:0,pension:0};
    for(const r of rows){
      if(r.at<from||r.at>=to)continue;
      if(r.profit==null){out.pending++;continue;}
      out.complete++;out[r.currency]+=r.profit;
      if(r.currency==='Gemas'){out.Coins-=r.pension;out.pension+=r.pension;}
    }
    return out;
  }
  function pricing(r,groups,now){
    const pool=groups.get(M.group(r)),sales=pool?.sales||[],sold=U.indexSales(sales,now);
    const fresh=(pool?.offers||[]).filter(o=>o.listingId!==r.listingId&&o.observedState==='aberto'&&
      !(o.retainedUntil>now)&&now-o.lastSeenAt<15*minute&&!U.laterSale(o,sold));
    const report=V.evaluate({...r.pokemon,kind:r.kind,name:r.name,quantity:r.quantity},sales,fresh,now,
      {offersLimit:Infinity})[r.currency],other=report.offers[0];
    const floor=other?price(other):null;
    const target=reliable(report)?Math.max(report.prices[0],Math.min(report.prices[1],floor==null?Infinity:floor-1)):null;
    const cheaper=floor!=null&&floor<r.price;
    const ahead=report.offers.filter(o=>price(o)<(target??r.price)).reduce((n,o)=>n+(o.quantity||1),0);
    // Throughput proxy at the proposed price, not a measured listing time.
    const hours=report.countDay>=2&&report.volumeDay>0&&target?
      Math.ceil(24*(ahead+r.quantity)/report.volumeDay):null;
    return {name:r.name,currency:r.currency,price:r.price,quantity:r.quantity,floor,cheaper,target,
      hours,volumeDay:report.volumeDay,count:report.count,confidence:report.confidence};
  }
  function wealth(view,groups,now,inventory=[]){
    const items=inventory.filter(g=>g.source==='Mochila'&&now-g.at<day)
      .flatMap(g=>g.rows.filter(r=>nat(r.stock)&&r.stock).map(r=>({name:r.name,quantity:r.stock,source:'Mochila',kind:'item'})));
    const totals={},cards=[...view.collection.rows.map(p=>({...p,kind:'pokemon',quantity:1})),...items];
    for(const c of units)totals[c]={cash:view.wallet?.[c==='Coins'?'coins':'gems']??null,
      quoted:0,value:0,asks:0,asking:0};
    const used=new Set();
    const rows=cards.map(p=>{
      const mon=p.kind==='pokemon',quotes={};
      for(const c of units){
        const query={kind:p.kind,name:p.name,quantity:p.quantity,currency:c,pokemon:mon?
          {level:p.level,power:p.power,ivTotal:p.iv,note:p.note,quality:p.quality,shiny:p.shiny}:null};
        const pool=groups.get(M.group(query)),sales=pool?.sales||[],sold=U.indexSales(sales,now,2*3600000);
        const live=(pool?.offers||[]).filter(o=>o.observedState==='aberto'&&!(o.retainedUntil>now)&&
          !U.laterSale(o,sold)&&!used.has(c+'|'+o.listingId)&&
          (mon?o.quantity===1&&o.pokemon?.attributesComplete:o.quantityKnown&&o.quantity>=p.quantity));
        const report=V.evaluate({...query.pokemon,kind:p.kind,name:p.name,quantity:p.quantity},sales,live,now)[c];
        const allowed=!mon||(!p.shiny||c==='Gemas')&&(p.shiny||p.power===5||p.level>=50&&p.note>=3.5);
        const value=report.prices?.[1]??null;
        const included=!!(allowed&&value&&(!mon||p.role!=='review'&&p.iv&&p.level&&p.power&&p.quality&&p.note));
        const ask=report.offers[0],asking=ask?price(ask):null;
        const reference=allowed&&!value&&asking&&(!mon||p.role!=='review'&&p.iv&&p.level&&p.power&&p.quality&&p.note);
        const last=report.examples[0]?.unitPrice;
        quotes[c]={value,count:report.count,confidence:report.confidence,included,allowed,asking,last,seen:ask?.lastSeenAt};
        if(included){totals[c].quoted++;totals[c].value+=value*p.quantity;}
        if(reference){
          used.add(c+'|'+ask.listingId);
          totals[c].asks++;totals[c].asking+=asking*p.quantity;
        }
      }
      return {name:p.name,level:p.level,source:p.source,quantity:p.quantity,quotes};
    });
    return {totals,rows};
  }
  function wallet(old,currency){
    return old?.currency===currency?structuredClone(old):{currency,...defaults[currency],
      cash:defaults[currency].initial,profit:0,pension:0,open:[],closed:[],seen:[],used:[],enabled:true,start:0};
  }
  function settle(w,groups,now){
    for(const pos of w.open){
      const pool=groups.get(M.group(pos));
      // The history projection has tmAoe and explicit fields, but unlike a
      // listing it does not carry the extrasKnown flag.
      const later=(pool?.sales||[]).filter(r=>{
        if(r.at<pos.at+2*minute||r.unitPrice<pos.exit)return false;
        if(pos.kind!=='pokemon')return true;
        if(!G.validIVs(r.pokemon))return false;
        const p=V.features(r.pokemon);
        return typeof p.shiny==='boolean'&&typeof p.zMove==='boolean'&&
          typeof p.aoeTm==='boolean'&&nat(p.refinement);
      });
      const sales=V.evaluate({...pos.pokemon,name:pos.name,quantity:pos.quantity,kind:pos.kind},
        later,[],now,{examplesLimit:Infinity})[w.currency];
      const sorted=sales.examples.sort((a,b)=>a.at-b.at);
      for(const row of sorted){
        if((pos.kind==='pokemon'&&row.at>=pos.at+day)||w.used.includes(stamp(row)))continue;
        w.used.unshift(stamp(row));
        pos.remaining-=row.quantity||1;
        if(pos.remaining>0)continue;
        const proceeds=V.proceeds({price:pos.exit,kind:pos.kind,currency:w.currency,quantity:pos.quantity});
        w.cash+=proceeds.liquid;w.profit+=proceeds.liquid-pos.cost;
        pos.sold=row.at;pos.profit=proceeds.liquid-pos.cost;
        w.closed.unshift(pos);break;
      }
    }
    w.open=w.open.filter(p=>!p.sold);
    w.closed=w.closed.slice(0,40);w.used=w.used.slice(0,500);
  }
  function signals(currency,groups,now,level){
    const candidates=new Map();
    for(const [k,pool] of groups){
      if(pool.offers[0]?.currency!==currency||pool.sales.length<6)continue;
      const offers=pool.offers.filter(o=>now-o.lastSeenAt<15*minute&&o.observedState==='aberto'&&
        !(o.retainedUntil>now)&&!o.own&&!o.auction);
      if(offers.length){
        const sold=U.indexSales(pool.sales,now);
        const current=offers.filter(o=>!U.laterSale(o,sold));
        if(current.length)candidates.set(k,{...pool,offers:current});
      }
    }
    const scan=R.scan(candidates,{now,level,balance:Number.MAX_SAFE_INTEGER,currency,min:15});
    const hits=scan.hits.filter(h=>h.liquidity!=='baixo'&&['média','alta'].includes(h.confidence));
    return {hits,checked:scan.checked,priced:scan.priced,candidates};
  }
  function simulate(old,currency,groups,now,level){
    const w=wallet(old,currency);
    if(!w.enabled||!defaults[currency])return w;
    if(!w.start)w.start=now;
    settle(w,groups,now);
    const {checked,hits,candidates}=signals(currency,groups,now,level);
    w.checked=checked;w.at=now;
    for(const h of hits){
      if(h.cost>Math.min(w.cash,w.cap)||w.open.length>=3||w.seen.includes(h.id)||w.open.some(p=>p.name===h.name))continue;
      const pool=candidates.get(M.group(h));
      const offer=pool?.offers.find(o=>o.listingId===h.id);
      if(!offer||now-h.at>2*minute||offer.kind==='pokemon'&&!G.validIVs(offer.pokemon))continue;
      const pokemon=h.kind==='pokemon'?offer.pokemon:null;
      const {species,power,level:l,ivTotal,quality,note,shiny,refinement,zMove,aoeTm,tmElemental,individualIVs}=pokemon||{};
      w.cash-=h.cost;
      if(currency==='Gemas')w.pension+=h.pension;
      const clean=pokemon?{species,power,level:l,ivTotal,quality,note,shiny,refinement,zMove,aoeTm,tmElemental,
        individualIVs:Object.fromEntries(G.ivStats.map(k=>[k,individualIVs[k]]))}:null;
      w.open.push({currency,name:h.name,kind:h.kind,quantity:h.q,remaining:h.q,cost:h.cost,exit:h.exit,mid:h.mid,
        at:now,pokemon:clean,pension:h.pension});
      w.seen.unshift(h.id);
    }
    w.seen=w.seen.slice(0,500);
    return w;
  }
  return {key,costsKey,basis,receipts,wealth,pricing,signals,simulate,wallet,units,defaults};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomEconomy;
