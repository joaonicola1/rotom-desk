'use strict';

// Only the most recent page for a specific item can support an opportunity.
// An absent listing is never evidence of a sale.
globalThis.RotomGems=(()=>{
  const R=globalThis.RotomResale??require('./resale');
  const M=globalThis.RotomBook??require('./market-book');
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const key=nick=>'rotom:gems:v1:'+encodeURIComponent(nick);
  const isItem=r=>r?.kind==='item'&&r.currency==='Gemas';
  const valid=n=>Number.isSafeInteger(n)&&n>0;
  const minimums=[0,5,10,20];
  const settings=raw=>({enabled:raw?.enabled!==false,min:minimums.includes(raw?.min)?raw.min:5});
  const price=r=>r.lastPrice??r.price;
  function snapshot(offers,reads={}){
    const latest=new Map();
    for(const o of offers){
      if(!isItem(o)||!valid(o.itemId)||!valid(o.lastSeenAt)||reads[o.itemId]>o.lastSeenAt)continue;
      const at=o.lastSeenAt,prior=latest.get(o.itemId);
      if(!prior||at>prior.at)latest.set(o.itemId,{at,rows:[o]});
      else if(at===prior.at)prior.rows.push(o);
    }
    return latest;
  }
  function scan(pages,sales,own,{balance,now,min}){
    const offers=[],seen=new Set(),market=[];
    for(const {rows,at} of pages.values()){
      if(now<at||now-at>=7200000)continue;
      for(const r of rows){
        if(!isItem(r)||!r.itemName||!r.listingId||seen.has(r.listingId))continue;
        seen.add(r.listingId);offers.push(r);
      }
    }
    const groups=M.index(offers,sales.filter(isItem),own,now);
    const result=R.scan(groups,{now,balance,min,currency:'Gemas',kind:'item'});
    const valued=new Map([...result.hits,...result.watch].map(h=>[h.id,h]));
    for(const pool of groups.values()){
      if(!pool.offers.length)continue;
      const row=pool.offers.reduce((a,b)=>price(a)<=price(b)?a:b);
      const h=valued.get(row.listingId);
      const stale=now-row.lastSeenAt>=900000;
      const cost=row.quantityKnown&&valid(row.quantity*price(row))?row.quantity*price(row):null;
      const why=stale?'Leitura antiga':row.retainedUntil>now?'Em retenção':
        row.observedState!=='aberto'||!cost?'Oferta incompleta':!valid(balance)?'Sem saldo confirmado':
        cost>balance?'Acima do saldo':!h?'Sem referência suficiente':
        h.confidence==='baixa'?'Baixa confiança':h.liquidity==='baixo'?'Pouco volume':
        h.profit<=0?'Sem lucro líquido':h.profit*100<h.cost*min?'Abaixo da meta':'';
      const breakEven=cost?Math.ceil(cost*100/(85*row.quantity)):null;
      market.push({name:row.itemName,unit:price(row),at:row.lastSeenAt,id:row.listingId,
        q:row.quantityKnown?row.quantity:null,cost,why,h,breakEven});
    }
    market.sort((a,b)=>Number(!!a.why)-Number(!!b.why)||Number(!!b.h)-Number(!!a.h)||
      (b.h?.profit??0)-(a.h?.profit??0)||b.at-a.at);
    return {market,hits:market.filter(x=>!x.why)};
  }
  // One extra task at most per interval. While the sniper has priority the
  // two item feeds share that same slot and keep independent cursors.
  function rotation(){
    let next=0,turn=0;
    const cursors={gold:0,orb:0};
    const popular=/^(boss token|key fragment|bicycle fragment|sacrifice bone|shiny stone fragment|water stone|venom stone|rock stone)$/;
    return (ids,names,watched,now)=>{
      if(now<next||!ids.length)return null;
      const focused=ids.filter(id=>valid(id)&&(watched.has(G.normalize(names.get(id)))||popular.test(G.normalize(names.get(id)))));
      const choices=focused.length?focused:ids;
      const currency=turn%2?'gold':'orb';
      const itemId=choices[cursors[currency]%choices.length];
      if(!valid(itemId))return null;
      turn++;cursors[currency]++;next=now+35000;
      return {itemId,currency};
    };
  }
  function scheduler(){
    let next=0,priority=0,rotation=0,focused=true;
    return (ids,targets,now)=>{
      if(now<next||!ids.length)return null;
      const named=targets.filter(id=>ids.includes(id));
      const id=focused&&named.length?named[priority++%named.length]:ids[rotation++%ids.length];
      if(!valid(id))return null;
      focused=!focused;next=now+35000;
      return id;
    };
  }
  return {key,settings,isItem,minimums,snapshot,scan,scheduler,rotation};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomGems;
