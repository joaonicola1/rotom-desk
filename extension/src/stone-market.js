'use strict';

// All timestamps are milliseconds. "at" is the trade, "observedAt" is when we learned of it.
const StoneMarket = (() => {
  const protocol = globalThis.__FeiraLabMarketProtocol ??
    (typeof module !== 'undefined' ? require('./global-market-protocol.js') : null);
  const HOUR = 3600000;
  const policy = Object.freeze({ hours:6, minTrades:5, minMinutes:3, maxAge:HOUR });
  const name = value => String(value || '').trim().replace(/\s+/g,' ').toLowerCase();
  const isStone = value => /\bstone$/.test(name(value));
  const positive = n => Number.isSafeInteger(n) && n>0;
  const reasons = {
    sample:'Histórico insuficiente',
    clusters:'Vendas concentradas em poucos minutos',
    stale:'Sem venda na última hora',
    price:'Preço acima do teto líquido',
    pass:'Dentro do teto'
  };
  function quantile(values,q) {
    const a = [...values].sort((x,y)=>x-y);
    const n = (a.length-1)*q, l = Math.floor(n);
    return a[l]+(n-l)*(a[Math.ceil(n)]-a[l]);
  }
  function indexSales(rows) {
    const index = new Map();
    for (const raw of rows) {
      if (raw?.kind!=='item' || raw.currency!=='Coins') continue;
      const s = protocol.normalizeSale(raw);
      const key = name(s.itemName);
      if (!isStone(key) || /^\d+\s*[×x]/.test(key) || !positive(s.gross) || !positive(s.quantity)
        || !positive(s.at) || !positive(s.observedAt)) continue;
      if (!index.has(key)) index.set(key,new Map());
      const group = index.get(key);
      const id = s.saleId ? 'id:'+s.saleId : [s.at,s.gross,s.quantity].join('/');
      const prior = group.get(id);
      if (!prior || prior.observedAt>s.observedAt) group.set(id,{
        at:s.at, observedAt:s.observedAt, itemId:s.itemId, unit:s.gross/s.quantity
      });
    }
    return index;
  }
  function evidence(index, item, now) {
    const trades = index.get(name(item.itemName));
    const buckets = new Map();
    let count=0, latest=0;
    for (const t of trades?.values() || []) {
      if (t.at>=now || t.observedAt>=now || t.at<now-policy.hours*HOUR) continue;
      if (t.itemId && item.itemId && Number(t.itemId)!==Number(item.itemId)) continue;
      const minute=Math.floor(t.at/60000);
      if (!buckets.has(minute)) buckets.set(minute,[]);
      buckets.get(minute).push(t.unit);
      count++;
      latest=Math.max(latest,t.at);
    }
    const minutes=buckets.size;
    const why = count<policy.minTrades ? 'sample' : minutes<policy.minMinutes ? 'clusters'
      : now-latest>policy.maxAge ? 'stale' : null;
    // Each minute has one vote, even if a buyer split an order over many lots.
    const prices=[...buckets.values()].map(values=>quantile(values,.5));
    return {count,minutes,latest,why,p25:why ? null : Math.floor(quantile(prices,.25))};
  }
  function evaluate(info, cost, roi, ask=Infinity) {
    if (info.why) return {...info,pass:false,reason:reasons[info.why],limit:null};
    const resale=Math.floor(Math.min(info.p25,ask));
    const proceeds=Math.floor(resale*85/100);
    const limit=Math.floor(proceeds*100/(100+Math.round(roi*100)));
    const pass=positive(cost) && cost<=limit;
    return {...info,pass,reason:pass?reasons.pass:reasons.price,resale,limit};
  }
  // Replay only the extra gate on historical reservations. Keep the actual virtual
  // lottery outcomes and subsequent marks, without synthesizing missing order books.
  function replay(ledger,positions,index,roi) {
    const byId = new Map(positions.filter(p=>p.kind==='item').map(p=>[String(p.listingId),p]));
    const rows=[];
    for (const e of ledger) {
      if (e.type!=='item-reservation' || !isStone(e.itemName)) continue;
      const p=byId.get(String(e.listingId));
      const check=evaluate(evidence(index,e,e.at),e.unitPrice,roi,e.askAtDecision ?? Infinity);
      const sold=p?.status==='sold-virtual';
      rows.push({...check,itemName:e.itemName,at:e.at,cost:e.unitPrice,won:!!p,sold,
        net:p ? (sold ? p.realizedNet : p.projectedNet) : null});
    }
    const blocked=rows.filter(r=>!r.pass && Number.isFinite(r.net));
    const avoided=list=>list.reduce((n,r)=>n-r.net,0);
    return {rows, projectedDelta:avoided(blocked.filter(r=>!r.sold)),
      realizedDelta:avoided(blocked.filter(r=>r.sold)),blocked:blocked.length};
  }
  return {policy,isStone,indexSales,evidence,evaluate,replay};
})();
globalThis.__RotomStones = StoneMarket;
if (typeof module!=='undefined') module.exports = StoneMarket;
