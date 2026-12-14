'use strict';

// Advisory only. No order, token, queue or checkout lives in the catalog.
globalThis.RotomUpgradeIntel=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const U=globalThis.RotomUpgrades??require('../extension/src/guide/upgrades');
  const S=globalThis.RotomSniperCore??require('./sniper-core');
  function advice(price,report,{blocked=[],risk=false}={}){
    const ref=report?.reference;
    const delta=ref?(price-ref)/ref:null;
    const reliable=ref&&['média','alta'].includes(report.confidence);
    const costly=blocked.includes('limit')||blocked.includes('balance');
    const fails=blocked.some(reason=>reason!=='limit'&&reason!=='balance');
    if(fails)return {grade:'Dispensável',delta};
    if(costly||reliable&&delta>.1)return {grade:'Caro',delta};
    if(!risk&&reliable&&delta<=-.1)return {grade:'Excelente',delta};
    return {grade:'Interessante',delta};
  }
  function overlaps(mon,others){
    return others.filter(p=>p&&p.types.length===mon.types.length&&p.types.every(t=>mon.types.includes(t))).map(p=>p.name);
  }
  const lost=(before,after)=>before.filter(t=>!after.includes(t));
  function slotOrder(a,b){
    return Number(!!a.blocked.length)-Number(!!b.blocked.length)||
      Number(a.blocked.includes('duplicate'))-Number(b.blocked.includes('duplicate'))||
      b.delta-a.delta||a.blocked.length-b.blocked.length;
  }
  function analyze(rows,sales,c,env){
    const {find,matrix,now}=env;
    const good=[],excluded=[];
    if(!c?.enabled||!S.valid(c,env.nick,find))return {good,excluded};
    const current=G.coverage(c.team.map(t=>find(t.name)),matrix);
    const scope=env.allSlots?{...c,slots:c.team.map(t=>t.id),order:null}:c;
    const cheapestSlot=Math.min(...c.team.filter(t=>scope.slots.includes(t.id)).map(t=>t.level));
    for(const r of rows){
      if(!Number.isSafeInteger(r?.lastSeenAt)||now-r.lastSeenAt>=U.TTL||U.laterSale(r,sales))continue;
      const row={...r,price:r.lastPrice??r.price,at:r.lastSeenAt};
      const options=S.review(scope,row,env).map(hit=>({...hit,advisory:!c.slots.includes(hit.out.id)}))
        .sort((a,b)=>!a.blocked.length&&!b.blocked.length&&a.advisory!==b.advisory?
          Number(a.advisory)-Number(b.advisory):slotOrder(a,b));
      if(!options.length)continue;
      const [best,...others]=options;
      // Keep positive alternatives (even below the gain target), and flag
      // unscorable high-level listings the user could reasonably investigate.
      if(best.delta===null?row.pokemon.level<cheapestSlot||row.price>S.funds(env,row.currency):best.delta<=0)continue;
      const blocked=[...best.blocked];
      if(row.observedState!=='aberto'&&!(['retido','retencao'].includes(G.normalize(row.observedState))&&row.retainedUntil))
        blocked.push('state');
      const duplicateTypes=overlaps(find(best.name),c.team.filter(t=>t.id!==best.out.id).map(t=>find(t.name)));
      const item={...best,blocked,others,duplicateTypes,
        minus:lost(current.attack,best.after.attack),unsafe:lost(current.safe,best.after.safe)};
      (blocked.length?excluded:good).push(item);
    }
    const stale=h=>Number(now-h.at>=S.lifetime);
    good.sort((a,b)=>stale(a)-stale(b)||S.rank(a,b));
    excluded.sort((a,b)=>Number(a.blocked.includes('balance'))-Number(b.blocked.includes('balance'))||
      Number(a.blocked.includes('limit'))-Number(b.blocked.includes('limit'))||b.delta-a.delta||b.at-a.at);
    return {good,excluded};
  }
  return {analyze,overlaps,advice};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomUpgradeIntel;
