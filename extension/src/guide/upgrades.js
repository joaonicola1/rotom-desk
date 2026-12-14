'use strict';

// Pure comparison of observed Coins listings. No alert rules or order API.
globalThis.RotomUpgrades=(()=>{
  const G=globalThis.RotomGuide??require('./engine');
  const V=globalThis.RotomValuation??require('./valuation');
  const TTL=60*60*1000;
  const defaults={enabled:false,limit:100000000,minLevel:800,note:3.5,minIV:100,slots:null};
  const between=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const valid=o=>between(o.limit,1,Number.MAX_SAFE_INTEGER)&&between(o.minLevel,1,9999999)
    &&Number.isFinite(o.note)&&o.note>=0&&o.note<=10&&between(o.minIV,0,192)
    &&(o.slots===null||Array.isArray(o.slots)&&o.slots.length>0&&o.slots.every(s=>typeof s==='string'&&s));
  const key=nick=>'rotom:upgrade:v1:'+encodeURIComponent(nick);
  const id=p=>G.normalize(p.name);
  const lost=(a,b)=>a.filter(t=>!b.includes(t));
  function defaultSlots(team){
    const low=team.slice().sort((a,b)=>a.level-b.level);
    const melee=low.filter(p=>G.range(p.dex)===1);
    return (melee.length>=2?melee:low).slice(0,2).map(id);
  }
  function lineup(team,find){
    return team.map(p=>({...p,dex:find(p.name)}));
  }
  // The public feed has no listing ID. A later match is evidence, never a receipt.
  function signature(row,price){
    const p=row.pokemon;
    if(row.kind!=='pokemon'||!G.validIVs(p)||!G.normalize(p.species)||typeof p.shiny!=='boolean'||
      ![p.level,p.power,p.note,p.quality,price].every(n=>Number.isFinite(n)&&n>0))return null;
    return JSON.stringify([row.currency,G.normalize(p.species),price,p.level,p.power,p.quality,p.note,
      p.shiny,p.refinement,p.zMove,p.tmElemental,p.aoeTm??p.tmAoe,...G.ivStats.map(k=>p.individualIVs[k])]);
  }
  function indexSales(rows,now,windowMs=TTL,latest=new Map()){
    for(const row of rows){
      if(!Number.isSafeInteger(row?.at)||row.at<=0||row.at>now||now-row.at>=windowMs||row.auction)continue;
      const key=signature(row,row.unitPrice);
      if(key&&row.at>(latest.get(key)??0))latest.set(key,row.at);
    }
    return latest;
  }
  function laterSale(row,sales){
    if(!sales?.size)return null;
    const at=sales.get(signature(row,row.lastPrice??row.price));
    return at>row.lastSeenAt?at:null;
  }
  // Recalculate at most once per species and outgoing slot in this pass.
  function scan({rows,team,level,balance,find,matrix,settings,sales,now=Date.now(),windowMs=TTL,perListing=false}){
    const empty=warning=>({warning,results:[],read:0,eligible:0});
    if(!between(windowMs,1,7*24*TTL))return empty('Janela de observação inválida.');
    if(!valid(settings))return empty('Revise os filtros de pesquisa.');
    if(!between(level,1,9999999))return empty('Aguardando o nível do treinador.');
    if(!between(balance,0,Number.MAX_SAFE_INTEGER))return empty('Aguardando saldo em Coins.');
    if(team.length!==5||team.some(p=>!p.dex||!between(p.level,1,9999999)))
      return empty('Deixe os cinco Pokémon da equipe visíveis com nome e nível.');
    const slots=settings.slots??defaultSlots(team);
    const allowed=team.filter(p=>slots.includes(id(p)));
    if(!allowed.length)return empty('A equipe mudou. Escolha as vagas para comparar.');
    const current=G.coverage(team.map(x=>x.dex),matrix);
    const cache=new Map(), latest=new Map();
    for(const row of rows){
      if(!row?.listingId||row.currency!=='Coins'||row.kind!=='pokemon'||row.own||row.auction||
        !Number.isFinite(row.lastSeenAt)||row.lastSeenAt>now||now-row.lastSeenAt>=windowMs)continue;
      const prev=latest.get(String(row.listingId));
      if(!prev||prev.lastSeenAt<=row.lastSeenAt)latest.set(String(row.listingId),row);
    }
    let eligible=0,hidden=0;
    const best=new Map();
    for(const row of latest.values()){
      const p=row.pokemon, price=row.lastPrice??row.price;
      if(!p?.species||!between(price,1,Math.min(balance,settings.limit))||
         !between(p.level,settings.minLevel,level)||!between(p.ivTotal,settings.minIV,192)||
         !between(p.power,1,5)||!Number.isFinite(p.note)||p.note<settings.note||p.note>10||
         !['aberto','desconhecido'].includes(G.normalize(row.observedState||'aberto'))||
         row.retainedUntil>now||row.own===true||row.auction===true)continue;
      const candidate=find(p.species);
      if(!candidate||team.some(t=>t.dex===candidate))continue;
      if(laterSale(row,sales)){hidden++;continue;}
      eligible++;
      const name=candidate.name;
      if(!cache.has(name)){
        cache.set(name,allowed.map(out=>{
          const after=G.coverage(team.map(t=>t===out?candidate:t.dex),matrix);
          const plus=lost(after.attack,current.attack),safe=lost(after.safe,current.safe);
          const minus=lost(current.attack,after.attack),unsafe=lost(current.safe,after.safe);
          return {out,after,plus,safe,minus,unsafe,gain:plus.length+safe.length-minus.length-unsafe.length,
            reach:G.range(candidate)};
        }));
      }
      for(const change of cache.get(name)){
        // Keep the total number of covered types at least as high. A level
        // difference is evidence to investigate, not a combat-power estimate.
        const levels=p.level-change.out.level;
        if(change.gain<0||levels<0||(!change.gain&&levels<100))continue;
        const item={...change,levels,name,p,price,left:balance-price,at:row.lastSeenAt,listingId:String(row.listingId)};
        const key=perListing?item.listingId:name;
        const prev=best.get(key);
        if(!prev||compare(item,prev)<0)best.set(key,item);
      }
    }
    return {results:[...best.values()].sort(compare),current,eligible,hidden,read:latest.size,slots};
  }
  function compare(a,b){
    return b.gain-a.gain||a.minus.length+a.unsafe.length-b.minus.length-b.unsafe.length||
      a.price-b.price||b.p.note-a.p.note||b.levels-a.levels||b.at-a.at||a.name.localeCompare(b.name);
  }
  function report(p,sales,now=Date.now(),currency='Coins'){
    if(!['Coins','Gemas'].includes(currency))return {error:true};
    const name=p.species||p.name;
    if(!name||![p.level,p.power,p.note,p.ivTotal,p.quality].every(n=>Number.isFinite(n)&&n>0))
      return {count:0,incomplete:true};
    const r=V.evaluate({...p,kind:'pokemon',name},sales,[],now)[currency];
    const reference=r.prices?.[1]??null;
    const net=reference?V.proceeds({price:reference,currency,kind:'pokemon',days:1}).liquid:null;
    return {count:r.count,reference,net,last:r.last,confidence:r.confidence,example:r.examples[0]?.unitPrice};
  }
  // The native export uses semicolons and local dates rounded to the minute.
  // Only return the price and public attributes. Never keep participant names.
  function parseCsv(text,now=Date.now()){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const header='Data;Tipo;Item;Quantidade;Moeda;Valor total;Valor unitário;Vendedor;Comprador;Nível;Shiny;Nota;IV total;Potência;Qualidade';
    if(lines.shift()!==header||lines.length>5000)return [];
    const num=v=>/^\d+(?:[.,]\d+)?$/.test(v)?Number(v.replace(',','.')):NaN;
    const list=[];
    for(const line of lines){
      const fields=line.split(';');
      if(fields.length!==15)continue;
      const [date,type,item,qty,currency,total,unit,,,lv,flag,n,iv,p,q]=fields;
      if(currency!=='Coins'||type!=='Pokemon'||qty!=='1'||total!==unit||
          !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(date))continue;
      const at=Date.parse(date.replace(' ','T')+':00-03:00');
      const species=item.replace(/ Nv [\d.]+$/i,'').replace(/^(?:✨\s*)?(?:Shiny\s+)?/i,'').trim();
      const level=num(lv),power=num(p),note=num(n),quality=num(q),price=num(unit),points=num(iv);
      if(!Number.isFinite(at)||at>now||now-at>14*86400000||!between(level,1,9999999)||
         !between(power,1,5)||!between(points,0,192)||!between(price,1,Number.MAX_SAFE_INTEGER)||
         !species||species.length>80||!(note>=0&&note<=10&&quality>0&&quality<=10)||
         !/^(?:sim|não|0|1|true|false)?$/i.test(flag))continue;
      list.push({at,species,level,power,note,quality,price,iv:points,shiny:/^(sim|1|true)$/i.test(flag)});
    }
    return list;
  }
  return {parseCsv,TTL,defaults,valid,key,lineup,defaultSlots,indexSales,laterSale,scan,report};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomUpgrades;
