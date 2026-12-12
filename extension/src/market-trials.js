'use strict';

const MarketTrials = (() => {
  const Protocol = globalThis.__FeiraLabMarketProtocol ??
    (typeof module!=='undefined' ? require('./global-market-protocol.js') : null);
  const minute=60000, day=1440*minute;
  const strategies=[
    {id:'five',label:'5%',roi:.05},{id:'ten',label:'10%',roi:.10},
    {id:'fifteen',label:'15%',roi:.15},{id:'dynamic',label:'Dinâmica',roi:null}
  ];
  const key=s=>'rotom:trial:v1:'+s.id;
  const clean=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
  const positive=n=>Number.isSafeInteger(n) && n>0;
  const cost=p=>p.kind==='item'?p.purchaseTotal:p.purchasePrice+p.pensionPaid;
  const group=t=>t.kind==='item'?'i:'+clean(t.itemName):'p:'+clean(t.pokemon?.species || t.species);
  function normalize(raw){
    if (!raw || raw.currency!=='Coins' || !positive(raw.at) || !positive(raw.observedAt) ||
        !positive(raw.gross) || !['pokemon','item'].includes(raw.kind)) return null;
    const t=Protocol.normalizeSale(raw);
    const qty=t.kind==='item'?t.quantity:1;
    if (!positive(qty) || group(t).length<=2 || /^\d+\s*[x×]/i.test(t.itemName||'')) return null;
    const p=t.pokemon;
    if (t.kind==='pokemon' && (!p || p.shiny!==false || p.tmAoe!==false || p.tmElemental ||
      p.refinement!==0 || p.zMove || p.zState==='present')) return null;
    const id=t.saleId?'id:'+t.saleId:'fp:'+JSON.stringify([group(t),t.at,t.gross,qty,p?.power,p?.level,p?.note,p?.quality,p?.ivTotal]);
    return {id,kind:t.kind,itemName:t.itemName,itemId:t.itemId,pokemon:p,at:t.at,observedAt:t.observedAt,qty,unit:t.gross/qty};
  }
  function compatible(p,t) {
    if(group(p)!==group(t))return false;
    if(p.kind==='item')return !t.itemId || !p.itemId || Number(p.itemId)===Number(t.itemId);
    const q=p.query || p, b=t.pokemon;
    return !!b && b.power===q.power && positive(b.level) && positive(b.ivTotal) &&
      Number.isFinite(b.note) && Number.isFinite(b.quality) &&
      Math.abs(b.level-q.level)<=Math.max(10,q.level*.25) && Math.abs(b.ivTotal-q.iv)<=20 &&
      Math.abs(b.quality-q.quality)<=.100000001 && Math.abs(b.note-q.note)<=.100000001;
  }

  // Keep the public history in memory once, shared between all experimental wallets.
  function createTape(){
    const groups=new Map();
    function add(rows,now){
      const added=[];
      for(const raw of rows){
        const t=normalize(raw);
        if(!t || t.at>now || t.observedAt>now || t.at<now-7*day)continue;
        const g=group(t);
        if(!groups.has(g))groups.set(g,new Map());
        const bucket=groups.get(g);
        if(bucket.has(t.id)){
          if(bucket.get(t.id).observedAt>t.observedAt)bucket.set(t.id,t);
          continue;
        }
        bucket.set(t.id,t);
        added.push(t);
      }
      for(const bucket of groups.values())for(const [k,t] of bucket)if(t.at<now-7*day)bucket.delete(k);
      return added.sort((a,b)=>a.at-b.at);
    }
    function margin(p,now){
      const minutes=new Set();
      let n=0,last=0;
      for(const t of groups.get(group(p))?.values()||[]){
        if(t.at>=now || t.observedAt>=now || now-t.at>6*60*minute || !compatible(p,t))continue;
        n++;minutes.add(Math.floor(t.at/minute));last=Math.max(last,t.at);
      }
      if(n<3 || minutes.size<2 || now-last>60*minute)return null;
      if(n>=20 && minutes.size>=10 && now-last<=15*minute)return .10;
      return n>=5 && minutes.size>=3 && now-last<=30*minute ? .15 : .25;
    }
    return {add,margin,all:()=>[...groups.values()].flatMap(m=>[...m.values()]).sort((a,b)=>a.at-b.at)};
  }

  // A public transaction supplies hypothetical demand, never proof that we were the seller.
  function settle(state,events,now,record) {
    const open=Object.values(state.positions).filter(p=>p.status==='inventory' || p.status==='expired-inventory')
      .sort((a,b)=>a.boughtAt-b.boughtAt);
    if(!open.length)return false;
    const used=state.usedSales ||= {};
    let changed=false;
    for(const t of events){
      if(used[t.id] || t.at>now || t.observedAt>now || t.at<now-7*day)continue;
      for(const p of open){
        if(p.status==='sold-virtual' || t.at<=Math.max(p.boughtAt+2*minute,p.quotedAt||0,state.evidenceStart||0) ||
          t.unit<p.resalePrice || !compatible(p,t))continue;
        const item=p.kind==='item';
        if(!item && t.at>=p.boughtAt+p.paidDays*day)continue;
        // One trade is assigned to one position per wallet. Consume older orders first.
        const units=t.qty;
        used[t.id]=t.at;changed=true;
        const ahead=p.ahead||0;
        p.ahead=Math.max(0,ahead-units);
        p.matchedUnits=(p.matchedUnits||0)+Math.max(0,units-ahead);
        const quantity=item?p.quantity:1;
        if(p.matchedUnits>=quantity){
          const proceeds=Math.floor(p.resalePrice*quantity*85/100);
          const net=proceeds-cost(p);
          state.wallet+=proceeds;state.realizedProfit+=net;
          Object.assign(p,{status:'sold-virtual',soldAt:t.at,confirmedAt:now,saleProceeds:proceeds,realizedNet:net});
          if(item)state.itemCooldowns[p.itemId]=now+30*minute;
          record(item?'item-sale-virtual':'sale-virtual',{positionId:p.id,listingId:p.listingId,
            itemName:p.itemName,species:p.species,quantity,salePrice:p.resalePrice,proceeds,realizedNet:net,
            publicUnit:t.unit,observedAt:t.observedAt,method:'demanda pública compatível'},t.at);
        }
        break;
      }
    }
    if(changed)for(const [id,at] of Object.entries(used))if(at<now-7*day)delete used[id];
    return changed;
  }
  function summary(state,now){
    const all=Object.values(state.positions);
    const sold=all.filter(p=>p.status==='sold-virtual');
    const held=all.filter(p=>p.status!=='sold-virtual');
    const hours=state.startedAt?Math.max(0,(now-state.startedAt)/3600000):0;
    return {startedAt:state.startedAt,elapsed:hours,profit:state.realizedProfit,
      perHour:hours>0?Math.round(state.realizedProfit/hours):null,
      invested:held.reduce((n,p)=>n+cost(p),0),buys:all.length,sold:sold.length,
      losses:sold.filter(p=>p.realizedNet<0).length,
      lossCoins:sold.reduce((n,p)=>n+Math.min(0,p.realizedNet),0),
      sellRate:all.length?Math.round(100*sold.length/all.length):null,
      holdMinutes:sold.length?Math.round(sold.reduce((n,p)=>n+p.soldAt-p.boughtAt,0)/sold.length/minute):null,
      available:state.wallet-state.reserved,reserved:state.reserved,
      pending:Object.keys(state.candidates).length};
  }
  return {strategies,key,createTape,normalize,compatible,summary,settle};
})();
globalThis.__RotomTrials=MarketTrials;
if(typeof module!=='undefined')module.exports=MarketTrials;
