'use strict';

// Shared by the two Hubzy worlds. Only the first page explicitly requested by
// the trainer is projected. No account identifiers or counterparty data cross.
globalThis.RotomBook=(()=>{
  const protocol=globalThis.__FeiraLabMarketProtocol??require('../extension/src/global-market-protocol');
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  const currency=v=>['Coins','Gemas'].includes(v);
  const key=name=>'rotom:book:v1:'+encodeURIComponent(name);
  const title=s=>typeof s==='string'?s.trim().slice(0,100):'';
  function project(m){
    if(m?.t!=='market'||!['meus','historico'].includes(m.aba)||Number(m.pagina??0)!==0||
        m.erro||!Array.isArray(m.linhas)||m.linhas.length>500)return null;
    const own=m.aba==='meus',rows=[];
    for(const r of m.linhas){
      if(!r||r.leilao||r.ficha?.leilao||!['pokemon','item'].includes(r.tipo))continue;
      const unit=protocol.currencyLabel(r.moeda??r.moedaId);
      if(!currency(unit))continue;
      const kind=r.tipo;
      if(own){
        if(r.estado&&r.estado!=='aberto')continue;
        const p=protocol.sanitizeLine(r,unit,kind);
        if(!p||!/^\d{1,24}$/.test(p.listingId))continue;
        rows.push({kind,currency:unit,listingId:p.listingId,price:p.price,quantity:p.quantity,
          name:title(p.pokemon?.species??p.itemName),pokemon:p.pokemon});
      }else{
        const time=Number(r.em)||Date.parse(r.em),at=time<1e12?time*1000:time;
        const gross=Number(r.bruto);
        if(!pos(at)||!pos(gross))continue;
        const name=title(r.ficha?.nome||r.itemNome||r.nome||r.descricao);
        const qty=Number(r.qtd??r.quantidade);
        const sale=protocol.normalizeSale({kind,itemName:name,gross,quantity:pos(qty)?qty:1,quantityInferred:!pos(qty)});
        rows.push({kind,currency:unit,name:sale.itemName,quantity:sale.quantity,gross,at});
      }
    }
    return {type:m.aba,more:!!m.temMais||Number(m.total)>m.linhas.length,rows,omitted:m.linhas.length-rows.length};
  }
  function listen(emit){
    let pending='',expires=0;
    window.addEventListener('feira-lab:book-read',e=>{
      pending=['meus','historico'].includes(e.detail)?e.detail:'';
      expires=Date.now()+7000;
    });
    return raw=>{
      if(!pending||Date.now()>expires||!/"t"\s*:\s*"market"/.test(raw))return;
      const response=JSON.parse(raw);
      if(response.aba!==pending)return;
      const page=project(response);
      if(page){pending='';emit('book-result',page);}
    };
  }
  // The event bus is untrusted. Allow-list again before writing to local storage.
  function clean(data,type){
    if(data?.type!==type||!Array.isArray(data.rows)||data.rows.length>500)return null;
    const rows=[];
    for(const r of data.rows){
      if(!['item','pokemon'].includes(r?.kind)||!currency(r.currency)||!pos(r.quantity)||!title(r.name))return null;
      const row={kind:r.kind,currency:r.currency,name:title(r.name),quantity:r.quantity};
      if(type==='meus'){
        if(typeof r.listingId!=='string'||!/^\d{1,24}$/.test(r.listingId)||!pos(r.price))return null;
        row.price=r.price;row.listingId=r.listingId;
        if(r.kind==='pokemon'){
          const p=r.pokemon||{};
          row.pokemon={species:row.name};
          for(const k of ['power','level','ivTotal','quality','note','refinement'])
            if(Number.isFinite(p[k]))row.pokemon[k]=p[k];
          for(const k of ['shiny','zMove','aoeTm'])if(typeof p[k]==='boolean')row.pokemon[k]=p[k];
          if(p.tmElemental)row.pokemon.tmElemental=title(p.tmElemental);
        }
      }else{
        if(!pos(r.at)||!pos(r.gross))return null;
        row.at=r.at;row.gross=r.gross;
      }
      rows.push(row);
    }
    return {rows,more:data.more===true,omitted:pos(data.omitted)?data.omitted:0};
  }
  function snapshot(own,sales,prior,at){
    const old=new Map((prior?.own?.rows||[]).map(r=>[r.listingId,r]));
    const rows=own.rows.map(r=>{
      const before=old.get(r.listingId);
      return {...r,since:before?.since||at,priorPrice:before?.currency===r.currency?
        (before.price!==r.price?before.price:before.priorPrice??null):null};
    });
    // Preserve actual first-page receipts across refreshes. Equal rows can
    // represent separate sales in the same second, so count occurrences.
    const ledger=new Map(),seen=new Map();
    for(const r of prior?.ledger||[])ledger.set(r.key,r);
    for(const page of [prior?.sales,sales]){
      seen.clear();
      for(const r of page?.rows||[]){
        const id=JSON.stringify([r.at,r.kind,r.currency,r.name,r.quantity,r.gross]);
        const index=(seen.get(id)||0)+1;
        seen.set(id,index);
        const key=id+'#'+index;
        ledger.set(key,{...r,key});
      }
    }
    return {at,own:{...own,rows},sales,ledger:[...ledger.values()].sort((a,b)=>b.at-a.at).slice(0,500)};
  }
  const label=r=>r.name||globalThis.RotomGuide.label(r);
  const group=r=>[r.kind,r.currency,globalThis.RotomGuide.normalize(label(r))].join('|');
  // Restrict work to the requested markets, never to just the requested IDs.
  // Cache names only within this pass. Every release reads fresh quotes.
  function matcher(targets){
    const keys=new Set(targets.map(group)),names=new Map();
    for(const r of targets)names.set(r.kind+'|'+r.currency,new Map());
    return r=>{
      const cache=names.get(r.kind+'|'+r.currency);
      if(!cache)return false;
      const name=label(r);
      if(!cache.has(name))cache.set(name,keys.has(group(r)));
      return cache.get(name);
    };
  }
  function index(offers,sales,book,now,targets){
    const mine=new Set((book?.own?.rows||[]).map(r=>r.listingId));
    const matches=targets&&matcher(targets);
    const byName=new Map();
    const bucket=r=>{
      const k=group(r);
      if(!byName.has(k))byName.set(k,{offers:[],sales:[]});
      return byName.get(k);
    };
    for(const r of offers)if((!matches||matches(r))&&!mine.has(r.listingId)&&!r.own&&!r.auction&&currency(r.currency)&&
      ['aberto','desconhecido','retencao','retido'].includes(globalThis.RotomGuide.normalize(r.observedState))&&
      pos(r.lastSeenAt)&&r.lastSeenAt<=now&&now-r.lastSeenAt<7200000&&pos(r.lastPrice??r.price)&&r.listingId)
      bucket(r).offers.push(r);
    for(const r of sales)if(currency(r.currency)&&!r.auction&&r.kind&&r.at<now){
      // The public history appends a serial to houses and bicycles. Keep the
      // rarity, original sale identity, unit price and currency intact.
      const itemName=r.kind==='item'&&r.itemName?.replace(/\s+#\d+$/, '');
      const sale=itemName&&itemName!==r.itemName&&/\b(bicycle|house|bicicleta|casa)\b/i.test(itemName)?
        {...r,itemName}:r;
      if(!matches||matches(sale))bucket(sale).sales.push(sale);
    }
    return byName;
  }
  function compare(r,groups,now){
    const pool=groups.get(group(r))||{offers:[],sales:[]};
    return globalThis.RotomValuation.evaluate({...r.pokemon,kind:r.kind,name:r.name,quantity:r.quantity},pool.sales,
      pool.offers.filter(o=>o.listingId!==r.listingId),now)[r.currency];
  }
  return {key,project,listen,clean,snapshot,index,compare,group};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomBook;
