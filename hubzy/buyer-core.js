'use strict';

// RMT orders are single-use. Shop rules describe stock levels, never a spending plan.
globalThis.RotomBuyCore=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  const positive=n=>valid(n)&&n>0;
  const ttl=15*60*1000;
  function amount(text){
    const s=String(text??'').trim();
    if(!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+)$/.test(s))return null;
    const n=Number(s.replaceAll('.',''));
    return valid(n)?n:null;
  }
  const selected=p=>p.direct??p.rules?.[p.index];
  function estimate(p,balance){
    if(!positive(p.price)||!positive(p.units)||!valid(p.reserve)||!valid(balance))return null;
    const product=p.price*p.units;
    if(!positive(product)||!positive(p.budget??product))return null;
    const spend=Math.min(product,p.budget??product,Math.max(0,balance-p.reserve));
    return {spend,left:balance-spend,atLimit:Math.floor(spend/p.price)};
  }
  function validItem(x){
    return x&&[0,1,2].includes(x.category)&&typeof x.name==='string'&&x.name.trim()&&
      positive(x.min)&&positive(x.goal)&&x.goal>=x.min;
  }
  function validate(p){
    if(!p.account)return 'Conta indisponível.';
    if(p.mode==='shop'){
      if(!Array.isArray(p.items)||!p.items.length)return 'Marque pelo menos um item.';
      if(!p.items.every(validItem))return 'Use quantidades inteiras positivas. Complete até o mínimo ou mais.';
      if(new Set(p.items.map(x=>x.category)).size!==p.items.length)return 'Escolha um item por categoria.';
      return '';
    }
    if(!['Coins','Gemas'].includes(p.currency))return 'Moeda indisponível.';
    if(!positive(p.budget)||!valid(p.reserve)||!positive(p.units))return 'Confira o orçamento, a reserva e a quantidade.';
    const r=selected(p);
    if(!Array.isArray(p.rules)||p.direct&&(!G.normalize(r.name)||r.anyPokemon))return 'Informe o nome exato do Pokémon ou item.';
    if(p.mode!=='market'||!r||r.paused||p.paused||!(G.normalize(r.name)||r.anyPokemon===true&&G.hasFilter(r)))
      return 'Escolha uma regra ativa e retome os avisos do Radar.';
    if(!positive(G.ceilings(r)[p.currency]))return 'A regra precisa de um teto na moeda escolhida.';
    if(p.price!=null&&(!positive(p.price)||p.price>G.ceilings(r)[p.currency]))return 'O preço máximo supera o limite do alerta.';
    if(r.excludeOutland)return 'A vitrine não confirma a origem. Regras que excluem Outland ficam só nos alertas.';
    if(r.maxUnits!=null&&(!positive(r.maxUnits)||p.units>r.maxUnits))return 'A quantidade ultrapassa o máximo da regra.';
    return '';
  }
  function plan(p,row,balance){
    if(p.mode!=='market'||validate(p)||!valid(balance)||!positive(row?.price)||p.currency!==row.currency)return null;
    if(!['item','pokemon'].includes(row.kind)||row.observedState!=='aberto'||row.retainedUntil||
      !/^[1-9]\d{0,19}$/.test(row.listingId)||!row.seller||G.normalize(row.seller)===G.normalize(p.account)||
      (p.price!=null&&row.price>p.price)||(selected(p).kind&&row.kind!==selected(p).kind)||
      !G.matches(row,selected(p)))return null;
    const [hit]=G.watch([row],p.direct?[...p.rules,p.direct]:p.rules).alerts;
    if(!positive(hit?.units))return null;
    let n=Math.min(p.units,hit.units);
    const available=Math.min(p.budget,balance-p.reserve);
    n=Math.min(n,Math.floor(available/row.price));
    const total=n*row.price;
    if(!positive(n)||!positive(total)||total>available)return null;
    return {name:row.name??G.label(row),currency:p.currency,price:row.price,units:n,total,balance,left:balance-total};
  }
  // The game accepts up to 9,999 units per order. A confirmed partial
  // batch can finish the same cycle even if stock has crossed the minimum.
  const batch=(item,stock)=>Math.min(item.goal-stock,9999);
  const shopPriceCeiling=item=>item.category===0&&/^pok[eé] ball$/i.test(item.name)?5:Infinity;
  function refill(item,row,balance,filling=false){
    if(!validItem(item)||row?.kind!=='shop'||row.name!==item.name||row.currency!=='Coins'||
       !valid(row.stock)||!positive(row.price)||row.price>shopPriceCeiling(item)||!valid(balance)||row.stock>=item.goal||
       (!filling&&row.stock>=item.min))return null;
    const units=batch(item,row.stock),total=units*row.price;
    if(!positive(total)||total>balance)return null;
    return {name:item.name,currency:'Coins',price:row.price,units,total,balance,left:balance-total};
  }
  // An old array of quantities is a draft, never permission to buy.
  function restore(saved,account,catalog){
    if(!account||saved?.v!==1||saved.enabled!==true||saved.account!==account||
      typeof saved.id!=='string'||!saved.id)return null;
    const p={mode:'shop',account,items:saved.items};
    if(validate(p)||!p.items.every(x=>Object.hasOwn(catalog[x.category][1],x.name)))return null;
    return p;
  }
  function resumeJobs(items,id,record){
    if(record?.id!==id||!Array.isArray(record.jobs)||record.jobs.length!==items.length)return null;
    const jobs=[];
    for(const [i,item] of items.entries()){
      const state=record.jobs[i];
      if(state===null)jobs.push({item});
      else if(state?.filling===true&&item.goal>9999)jobs.push({item,filling:true});
      else if(valid(state?.before)&&state.before<item.goal)
        jobs.push({item,pending:{before:state.before,more:state.before+batch(item,state.before)<item.goal}});
      else return null;
    }
    return jobs;
  }
  function allowed(p,view){
    if(!view.online||!p.account||view.account!==p.account)return false;
    if(p.mode==='shop')return true;
    return p.mode==='market'&&view.visible&&Number.isFinite(p.start)&&view.now>=p.start&&view.now-p.start<ttl;
  }
  return {amount,estimate,validate,plan,batch,refill,shopPriceCeiling,restore,resumeJobs,allowed,ttl};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomBuyCore;
