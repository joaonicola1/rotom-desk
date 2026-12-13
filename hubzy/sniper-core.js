'use strict';

// A listing is a lead, never a spending authorization. Resolve the same five
// fighters again before checkout and use the power shown in the actual ficha.
globalThis.RotomSniperCore=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  const id=n=>typeof n==='string'&&/^[1-9]\d{0,19}$/.test(n);
  const key=nick=>'rotom:sniper:v1:'+encodeURIComponent(nick);
  const lifetime=120000;
  const total=team=>team.reduce((s,t)=>s+t.pvp,0);
  const signature=team=>JSON.stringify(team.map(x=>[x.id,x.name]).sort());
  function validTeam(team,find){
    return Array.isArray(team)&&team.length===5&&team.every(t=>id(t?.id)&&typeof t.name==='string'&&
      find(t.name)?.name===t.name&&pos(t.level)&&pos(t.pvp)&&t.pvp<=1e9)&&new Set(team.map(t=>t.id)).size===5;
  }
  function valid(c,nick,find){
    return !!nick&&c?.v===1&&c.nick===nick&&typeof c.enabled==='boolean'&&validTeam(c.team,find)&&
      Array.isArray(c.slots)&&c.slots.length>0&&c.slots.length<=5&&c.slots.every(id=>c.team.some(t=>t.id===id))&&
      pos(c.limit)&&pos(c.gain)&&c.gain<=1000;
  }
  const fingerprint=c=>JSON.stringify([c.nick,signature(c.team),c.slots,c.limit,c.gain]);
  function armed(c){
    const a=c?.order;
    return !!(c?.enabled&&a&&typeof a.token==='string'&&a.token&&a.scope===fingerprint(c)&&
      (a.listing===null||id(a.listing)));
  }
  function consume(c,token,hit,at){
    if(!armed(c)||c.order.token!==token||(c.order.listing!==null&&c.order.listing!==hit.listingId))return null;
    return {...c,order:null,receipt:{at,name:hit.name,price:hit.price,listingId:hit.listingId}};
  }
  function rank(a,b){
    return a.price/a.delta-b.price/b.delta||b.delta-a.delta||a.price-b.price||a.listingId.localeCompare(b.listingId);
  }
  function score(c,r,env){
    const {now,level,balance,find,matrix,estimate,nick}=env;
    if(!valid(c,nick,find)||!c.enabled||!pos(level)||!pos(balance)||!pos(now)||
       r?.kind!=='pokemon'||r.currency!=='Coins'||!id(r.listingId)||r.own||r.auction||
       !pos(r.price)||r.price>Math.min(c.limit,balance)||!pos(r.at)||r.at>now||now-r.at>=lifetime||
       (r.quantity!=null&&r.quantity!==1)||!['aberto','desconhecido','retido','retencao'].includes(G.normalize(r.observedState))||
       (r.retainedUntil!=null&&!pos(r.retainedUntil)))return null;
    const p=r.pokemon,mon=find(p?.species);
    if(!mon||mon.name!==p.species||!pos(p.level)||p.level>level||!Number.isFinite(p.note)||
       p.note<=0||p.note>10||typeof p.aoeTm!=='boolean')return null;
    const pvp=estimate(p)?.pvp;
    if(!pos(pvp)||pvp>1e9)return null;
    const base=total(c.team);
    let best=null;
    for(const t of c.team){
      if(!c.slots.includes(t.id)||c.team.some(x=>x.id!==t.id&&x.name===mon.name))continue;
      const delta=pvp-t.pvp;
      if(delta*100<base*c.gain)continue;
      const after=G.coverage(c.team.map(x=>x===t?mon:find(x.name)),matrix);
      if(after.attack.length!==18||after.safe.length!==18)continue;
      const hit={...r,name:mon.name,out:t,base,delta,pvp,reach:G.range(mon),oldReach:G.range(find(t.name))};
      if(!best||rank(hit,best)<0)best=hit;
    }
    return best;
  }
  function matches(hit,row){
    const p=hit.pokemon,q=row?.pokemon;
    return row?.listingId===hit.listingId&&row.currency==='Coins'&&row.kind==='pokemon'&&row.price===hit.price&&
      q&&['species','level','power','ivTotal','shiny','aoeTm','zMove','refinement'].every(k=>p[k]===q[k])&&
      ['quality','note'].every(k=>Number.isFinite(p[k])&&Number(p[k].toFixed(3))===q[k]);
  }
  return {key,valid,validTeam,signature,total,fingerprint,armed,consume,rank,score,matches,lifetime};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomSniperCore;
