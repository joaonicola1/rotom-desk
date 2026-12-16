'use strict';

// A real test has its own consent and an append-only debit list. Neither
// simulated positions nor sniper orders confer any authority here.
globalThis.RotomFair=(()=>{
  const E=globalThis.RotomEconomy??require('./economy-core');
  const V=globalThis.RotomValuation??require('../extension/src/guide/valuation');
  const M=globalThis.RotomBook??require('./market-book');
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const B=globalThis.RotomCombat??require('./combat');
  const key=nick=>'rotom:fair:coins:v1:'+encodeURIComponent(nick);
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  const id=v=>typeof v==='string'&&/^[1-9]\d{0,19}$/.test(v);
  const kinds=['pokemon','item','all'];
  const presets=[{budget:1000000,cap:1000000,once:true},{budget:300000,cap:300000,once:true},
    {budget:5000000,cap:1000000,once:false}];
  const margin=15,age=120000;
  const fresh=(at,now)=>pos(at)&&at<=now&&now-at<age;
  function initial(nick,index,kind,token,now){
    if(!nick||!presets[index]||!Number.isInteger(index)||!kinds.includes(kind)||!token||!pos(now))return null;
    return {v:1,nick,token,started:now,enabled:true,kind,currency:'Coins',margin,
      ...presets[index],orders:[],pending:false};
  }
  // Old sent rows have no outcome. They remain reserved until there is
  // positive evidence for this order. Never infer a loss from its age.
  const drawWindow=12000;
  function outcomeValid(r){
    if(!['lost','delivered'].includes(r.outcome)||!pos(r.sentAt)||r.sentAt<r.at||
       !pos(r.resolvedAt)||r.resolvedAt<r.sentAt)return false;
    return r.source==='draw'&&r.resolvedAt-r.sentAt<=drawWindow||
      r.source==='review'&&r.resolvedAt-r.sentAt>drawWindow;
  }
  function totals(p,nick){
    if(!nick||p?.v!==1||p.nick!==nick||p.currency!=='Coins'||typeof p.enabled!=='boolean'||p.pending!==false||
       typeof p.token!=='string'||!p.token||!pos(p.started)||!kinds.includes(p.kind)||p.margin!==margin||
       !presets.some(v=>p.budget===v.budget&&p.cap===v.cap&&p.once===v.once)||
       !Array.isArray(p.orders)||p.once&&p.orders.length>1)return null;
    const ids=new Set();
    let reserved=0,confirmed=0,released=0;
    for(const r of p.orders){
      if(!id(r?.listingId)||!pos(r.cost)||r.cost>p.cap||!kinds.includes(r.kind)||
        r.kind==='all'||p.kind!=='all'&&p.kind!==r.kind||ids.has(r.listingId))return null;
      ids.add(r.listingId);
      if(r.status==='skipped'&&typeof r.reason==='string'&&r.reason.trim())continue;
      if(r.status!=='sent')return null;
      if(r.outcome===undefined)reserved+=r.cost;
      else if(!outcomeValid(r))return null;
      else if(r.outcome==='lost')released+=r.cost;
      else confirmed+=r.cost;
    }
    const balance=p.budget-confirmed-reserved;
    return balance>=0?{balance,reserved,confirmed,released}:null;
  }
  function available(p,nick){
    if(!p?.enabled||p.once&&p.orders?.length)return 0;
    return totals(p,nick)?.balance??0;
  }
  // Re-read under the trainer lock. A late draw can settle an earlier
  // order, but cannot re-arm anything or remove a listing from the ledger.
  function resolve(p,nick,token,expected,outcome,source,now){
    if(!totals(p,nick)||p.token!==token||!id(expected?.listingId))return null;
    const row=p.orders.find(r=>r.listingId===expected.listingId);
    if(row?.status!=='sent'||row.outcome!==undefined||!pos(row.at)||row.at<p.started||
       !pos(row.quantity)||!row.name||!['kind','name','quantity','cost','at','sentAt'].every(k=>row[k]===expected[k]))return null;
    if(source==='review'&&(p.once||!p.enabled))return null;
    const resolved={...row,outcome,source,resolvedAt:now};
    if(!outcomeValid(resolved))return null;
    return {...p,orders:p.orders.map(r=>r===row?resolved:r)};
  }
  function eligible(p,r,{nick,now,balance,level}){
    const remaining=available(p,nick);
    if(!remaining||!pos(now)||now<p.started||!pos(balance)||!id(r?.listingId)||!fresh(r.lastSeenAt,now)||
       r.lastSeenAt<p.started||!['pokemon','item'].includes(r.kind)||p.kind!=='all'&&p.kind!==r.kind||
       r.currency!=='Coins'||r.auction||r.own||r.observedState!=='aberto'||r.retainedUntil!=null&&
       (!pos(r.retainedUntil)||r.retainedUntil>now)||!pos(r.quantity)||!pos(r.price)||
       r.lastPrice!=null&&r.price!==r.lastPrice||!pos(r.price*r.quantity)||
       r.price*r.quantity>Math.min(remaining,p.cap,balance)||p.orders.some(o=>o.listingId===r.listingId))return false;
    if(r.kind==='item')return r.quantityKnown===true&&pos(r.itemId)&&!!G.normalize(r.itemName);
    const m=r.pokemon;
    return r.quantity===1&&m?.attributesComplete===true&&m.extrasKnown===true&&m.shiny===false&&
      m.refinement===0&&m.zMove===false&&!m.tmElemental&&m.aoeTm===false&&G.validIVs(m)&&
      pos(m.level)&&pos(level)&&m.level<=level&&Number.isFinite(m.note)&&m.note>0&&m.note<=10&&
      (m.power===5||m.level>=50&&m.note>=3.5)&&balance-r.price>=100000;
  }
  // Only compare lots already approved by the same filters. Give up to
  // 25% extra weight to turnover and 20% to the expiring observation.
  function score(hit,now){
    const elapsed=Math.max(0,Math.min(age,now-hit.lastSeenAt));
    return hit.profit*(hit.liquidity==='alto'?1.25:1)*(1+0.2*elapsed/age);
  }
  function choose(p,rows,{groups,now,balance,level,nick,find,moves}){
    const env={now,balance,level,nick},relevant=new Map(),byId=new Map();
    for(const r of rows){
      if(!eligible(p,r,env))continue;
      const k=M.group(r),pool=groups.get(k);
      if(!pool||byId.has(r.listingId))continue;
      const matches=pool.offers.filter(o=>o.listingId===r.listingId);
      if(matches.length!==1||!eligible(p,matches[0],env)||!same(r,matches[0]))continue;
      byId.set(r.listingId,r);relevant.set(k,pool);
    }
    const {hits}=E.signals('Coins',relevant,now,level);
    let best=null;
    for(const h of hits){
      const r=byId.get(h.id);
      if(!r||h.currency!=='Coins'||r.kind!==h.kind||h.cost!==r.price*r.quantity||h.q!==r.quantity||
         !pos(h.exit)||!pos(h.profit)||h.profit*100<h.cost*margin)continue;
      const mon=r.kind==='pokemon',pvp=mon?B.tournamentPower(r.pokemon,'pvp',find,moves):null;
      if(mon&&!pos(pvp))continue;
      const hit={...r,name:h.name,pvp,exit:h.exit,profit:h.profit,cost:h.cost,pension:h.pension,liquidity:h.liquidity};
      if(!best||score(hit,now)>score(best,now))best=hit;
    }
    return best;
  }
  function same(r,t){
    if(!r||!t||!['kind','listingId','currency','price','quantity','itemId','itemName'].every(k=>r[k]===t[k]))return false;
    if((r.retainedUntil??null)!==(t.retainedUntil??null))return false;
    if(r.kind==='item')return true;
    const a=r.pokemon,b=t.pokemon;
    return !!a&&!!b&&['species','speciesId','level','power','ivTotal','quality','note','shiny','refinement',
      'aoeTm','zMove','tmElemental'].every(k=>a[k]===b[k])&&
      G.ivStats.every(k=>a.individualIVs?.[k]===b.individualIVs?.[k]);
  }
  // Only the target is projected past its hold. Competitors and historical
  // sales stay at the real clock. The projection has no order or listing ID.
  function preview(p,r,env){
    const {groups,now}=env,release=r.retainedUntil;
    if(!(release>now)||!eligible(p,r,{...env,now:release}))return null;
    const k=M.group(r),pool=groups.get(k);
    const rows=pool?.offers.filter(o=>o.listingId===r.listingId);
    if(rows?.length!==1||!same(r,rows[0])||!eligible(p,rows[0],{...env,now:release}))return null;
    const projected={...rows[0],retainedUntil:null};
    const local=new Map([[k,{...pool,offers:pool.offers.map(o=>o===rows[0]?projected:o)}]]);
    const hit=choose(p,[projected],{...env,groups:local});
    if(hit)return {ready:true,name:hit.name,profit:hit.profit,pvp:hit.pvp,liquidity:hit.liquidity,release};
    return {ready:false,reason:refusal(r,groups,now)};
  }
  function refusal(r,groups,now){
    const pool=groups.get(M.group(r));
    if(!pool||pool.sales.length<6)return 'confidence';
    const report=M.compare({...r,name:G.label(r)},groups,now);
    if(!report.prices||report.unknown||report.basic)return 'confidence';
    if(report.countDay<2||report.volumeDay<r.quantity)return 'liquidity';
    return ['média','alta'].includes(report.confidence)?'other':'confidence';
  }
  // Reserve before interacting with the final confirmation. A crash here
  // must leave the wallet closed even if no receipt ever arrives.
  function debit(p,token,h,env){
    if(!eligible(p,h,env)||p.token!==token||!pos(h.cost)||h.cost!==h.quantity*h.price||!pos(h.exit)||
       !pos(h.profit)||h.profit*100<h.cost*margin)return null;
    const {kind,listingId,name,cost,quantity,exit,profit,pension}=h;
    const check=V.proceeds({kind,currency:'Coins',cost:h.price,price:exit,quantity,days:1});
    if(!check||check.profit!==profit||check.pension!==pension)return null;
    const row={kind,listingId,name,cost,quantity,exit,profit,pension,at:env.now,status:'pending'};
    return {...p,enabled:false,pending:true,orders:[...p.orders,row]};
  }
  function settle(held,status,reason){
    if(held?.enabled!==false||held.pending!==true||held.orders?.at(-1)?.status!=='pending')
      throw Error('Não há reserva pendente.');
    const orders=held.orders.slice();
    orders[orders.length-1]={...orders.at(-1),status,...(reason?{reason}:{})};
    const next={...held,pending:false,orders,enabled:status!=='blocked'&&!held.once};
    if(!available(next,next.nick))next.enabled=false;
    return next;
  }
  // A pre-submit dismissal has no draw to reconcile.
  // Keep the listing in the ledger so even a fresh page cannot retry it.
  function skip(held,reason){
    if(typeof reason!=='string'||!reason.trim())throw Error('Recusa sem motivo.');
    return settle(held,'skipped',reason);
  }
  const finish=(held,sent,reason)=>settle(held,sent===true?'sent':'blocked',reason);
  return {key,initial,available,totals,resolve,drawWindow,eligible,score,choose,same,preview,refusal,debit,finish,skip,presets,margin,age};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomFair;
