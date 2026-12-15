'use strict';

// A listing is a lead, never a spending authorization. Resolve the same five
// fighters again before checkout and use the power shown in the actual ficha.
globalThis.RotomSniperCore=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  const id=n=>typeof n==='string'&&/^[1-9]\d{0,19}$/.test(n);
  const key=nick=>'rotom:sniper:v1:'+encodeURIComponent(nick);
  const lifetime=120000;
  const prepareAhead=18000,priorityAhead=prepareAhead+3000;
  const historyKey=nick=>'rotom:sniper:history:v1:'+encodeURIComponent(nick);
  const healthKey=nick=>'rotom:sniper:health:v1:'+encodeURIComponent(nick);
  const cap=(c,unit)=>unit==='Coins'?c.limit:unit==='Gemas'?c.gemLimit:null;
  const funds=(env,unit)=>unit==='Coins'?env.balance:unit==='Gemas'?env.gems:null;
  const units=c=>pos(c?.gemLimit)?['Coins','Gemas']:['Coins'];
  // v1 orders without a currency were exclusively for Coins.
  const unitOf=order=>order?.currency===undefined?'Coins':order.currency;
  // A successful page in one currency cannot clear a warning in the other.
  function connection({taken,offline,enabled,hidden,manual,lastAuto,since,now,currency='Coins'}){
    if(taken)return {short:'Jogo pausado',detail:'Conta aberta em outra sessão. Retome no jogo para voltar a monitorar.'};
    if(offline)return {short:'Sem conexão',detail:'Aguardando reconexão com o jogo.'};
    if(!enabled)return {short:'Coleta pausada',detail:'Retome a coleta da Feira.'};
    if(hidden)return {short:'Aba oculta',detail:'Volte à aba do jogo para permitir a conferência.'};
    if(manual)return {short:'RMT manual',detail:'Feche o RMT para retomar a busca automática.'};
    if(now-(lastAuto||since)>=lifetime)return {short:'Sem leituras',detail:'Há 2 min ou mais sem novas fichas automáticas em '+currency+'. Confira a conexão e a Feira.'};
    if(!lastAuto)return {short:'Iniciando',detail:'Aguardando a primeira leitura automática de Pokémon em '+currency+'.'};
    return null;
  }
  const alertsKey=nick=>'rotom:sniper:alerts:v1:'+encodeURIComponent(nick);
  const opportunity=h=>[h.currency,h.listingId,h.price,h.retainedUntil||0].join('|');
  function queue(leads,order,tried,now){
    let ready=null,wake=Infinity,priority=false;
    if(order)for(const h of leads){
      if(h.advisory||h.currency!==unitOf(order)||tried.has(h.listingId)||order.listing&&order.listing!==h.listingId)continue;
      // A retained offer may be prepared, never submitted from this clock.
      if(h.observedState!=='aberto'&&!(h.retainedUntil&&['retido','retencao'].includes(G.normalize(h.observedState))))continue;
      const left=(h.retainedUntil||0)-now;
      if(left<=priorityAhead)priority=true;
      if(left<=prepareAhead)ready??=h;
      else wake=Math.min(wake,left-prepareAhead);
    }
    return {ready,wake,priority};
  }
  function trace(hit,timing,at,clock=performance){
    const start=clock.now(),ms=t=>Math.max(0,Math.round(t*10)/10);
    const stages={};
    if(timing?.receivedAt>=timing?.requestedAt&&timing.receivedAt<=start){
      stages.request=ms(timing.receivedAt-timing.requestedAt);
      stages.analysis=ms(start-timing.receivedAt);
    }
    let prev=start,readyAt;
    return {
      mark(stage){
        const now=clock.now();
        stages[stage]=ms(now-prev);prev=now;
        if(stage==='release')readyAt=now;
      },
      finish(reason,sent=false){
        const end=clock.now();
        return {at,name:hit.name,listingId:hit.listingId,price:hit.price,currency:hit.currency,slot:hit.out.name,
          level:hit.pokemon.level,base:hit.base,delta:hit.delta,
          manual:timing?.manual===true,lead:hit.retainedUntil?hit.retainedUntil-at:null,
          reason,sent,stages:{...stages},total:ms(end-start),
          reaction:sent&&readyAt!=null?ms(end-readyAt):null};
      }
    };
  }
  const total=team=>team.reduce((s,t)=>s+t.pvp,0);
  const signature=team=>JSON.stringify(team.map(x=>[x.id,x.name]).sort());
  function validTeam(team,find){
    return Array.isArray(team)&&team.length===5&&team.every(t=>id(t?.id)&&typeof t.name==='string'&&
      find(t.name)?.name===t.name&&pos(t.level)&&pos(t.pvp)&&t.pvp<=1e9)&&new Set(team.map(t=>t.id)).size===5;
  }
  function valid(c,nick,find){
    return !!nick&&c?.v===1&&c.nick===nick&&typeof c.enabled==='boolean'&&validTeam(c.team,find)&&
      Array.isArray(c.slots)&&c.slots.length>0&&c.slots.length<=5&&c.slots.every(id=>c.team.some(t=>t.id===id))&&
      pos(c.limit)&&(c.gemLimit==null||pos(c.gemLimit))&&pos(c.gain)&&c.gain<=1000;
  }
  function fingerprint(c,currency=unitOf(c.order)){
    const scope=[c.nick,signature(c.team),c.slots,c.limit,c.gain];
    if(currency!=='Coins'||c.gemLimit!=null)scope.push(currency,c.gemLimit);
    return JSON.stringify(scope);
  }
  function armed(c){
    const a=c?.order;
    return !!(c?.enabled&&a&&pos(cap(c,unitOf(a)))&&typeof a.token==='string'&&a.token&&a.scope===fingerprint(c)&&
      (a.listing===null||id(a.listing)));
  }
  function consume(c,token,hit,at){
    if(!armed(c)||hit.advisory||!c.slots.includes(hit.out?.id)||c.order.token!==token||hit.currency!==unitOf(c.order)||
       !pos(hit.price)||hit.price>cap(c,hit.currency)||!id(hit.listingId)||
       (c.order.listing!==null&&c.order.listing!==hit.listingId))return null;
    return {...c,order:null,receipt:{at,name:hit.name,currency:hit.currency,price:hit.price,listingId:hit.listingId}};
  }
  function rank(a,b){
    if(a.currency&&b.currency&&a.currency!==b.currency)return a.currency==='Coins'?-1:1;
    return a.price/a.delta-b.price/b.delta||b.delta-a.delta||a.price-b.price||a.listingId.localeCompare(b.listingId);
  }
  // Review uses the same slot math as live scoring. Only score() accepts a
  // fresh observation for the queue. Review can also explain a failed filter.
  function compare(c,r,env,review){
    const {now,level,find,matrix,estimate,nick}=env;
    const balance=funds(env,r?.currency);
    if(!valid(c,nick,find)||!c.enabled||!pos(level)||!pos(balance)||!pos(now)||
       r?.kind!=='pokemon'||!pos(cap(c,r.currency))||!id(r.listingId)||r.own||r.auction||
       !pos(r.price)||!pos(r.at)||r.at>now||
       (r.quantity!=null&&r.quantity!==1)||!['aberto','desconhecido','retido','retencao'].includes(G.normalize(r.observedState))||
       (r.retainedUntil!=null&&!pos(r.retainedUntil)))return null;
    const p=r.pokemon,mon=find(p?.species);
    if(!mon||mon.name!==p.species||!pos(p.level))return null;
    const reasons=[];
    if(r.price>cap(c,r.currency))reasons.push('limit');
    if(r.price>balance)reasons.push('balance');
    if(p.level>level)reasons.push('level');
    if(!review&&reasons.length)return null;
    const known=Number.isFinite(p.note)&&p.note>0&&p.note<=10&&typeof p.aoeTm==='boolean';
    const power=known?estimate(p)?.pvp:null;
    const pvp=pos(power)&&power<=1e9?power:null;
    if(pvp===null){
      if(!review)return null;
      reasons.push('unknown');
    }
    const base=total(c.team);
    const options=[];
    for(const t of c.team){
      if(!c.slots.includes(t.id))continue;
      const blocked=[...reasons];
      if(c.team.some(x=>x.id!==t.id&&x.name===mon.name))blocked.push('duplicate');
      const delta=pvp===null?null:pvp-t.pvp;
      if(delta!==null&&delta*100<base*c.gain)blocked.push('gain');
      if(!review&&blocked.length)continue;
      const after=G.coverage(c.team.map(x=>x===t?mon:find(x.name)),matrix);
      if(after.attack.length!==18)blocked.push('attack');
      if(after.safe.length!==18)blocked.push('defense');
      if(!review&&blocked.length)continue;
      const hit={...r,name:mon.name,out:t,base,delta,pvp,reach:G.range(mon),oldReach:G.range(find(t.name))};
      options.push(review?{...hit,after,blocked}:hit);
    }
    return options;
  }
  function score(c,r,env){
    if(!pos(r?.at)||env.now-r.at>=lifetime)return null;
    return compare(c,r,env,false)?.sort(rank)[0]??null;
  }
  // Never expand a purchase scope. Evaluate unselected slots separately.
  function alternative(c,row,env){
    if(!valid(c,env.nick,env.find)||c.slots.length===5)return null;
    const slots=c.team.map(t=>t.id).filter(id=>!c.slots.includes(id));
    const hit=score({...c,slots,order:null},row,env);
    return hit?{...hit,advisory:true}:null;
  }
  function alerts(previous,hits,manual){
    const rows=new Map();
    for(const h of hits){
      const {listingId,currency,price,name,base,delta,at}=h;
      rows.set(opportunity(h),{listingId,currency,price,name,base,delta,at,manual,
        retainedUntil:h.retainedUntil||null,slot:h.out.name,slotPower:h.out.pvp,level:h.pokemon.level,
        extended:!!h.extended,advisory:!!h.advisory});
    }
    if(Array.isArray(previous))for(const h of previous){
      if(!h||!id(h.listingId)||!pos(h.at))continue;
      const k=opportunity(h);
      if(!rows.has(k)||rows.get(k).at<h.at)rows.set(k,h);
    }
    return [...rows.values()].sort((a,b)=>b.at-a.at).slice(0,40);
  }
  const review=(c,r,env)=>compare(c,r,env,true)??[];
  function matches(hit,row){
    const p=hit.pokemon,q=row?.pokemon;
    return row?.listingId===hit.listingId&&['Coins','Gemas'].includes(hit.currency)&&row.currency===hit.currency&&row.kind==='pokemon'&&row.price===hit.price&&
      q&&['species','level','power','ivTotal','shiny','aoeTm','zMove','refinement'].every(k=>p[k]===q[k])&&
      ['quality','note'].every(k=>Number.isFinite(p[k])&&Number(p[k].toFixed(3))===q[k]);
  }
  // Monotonic time for local durations. Release times use the game's wall clock.
  function meter(){
    const samples=[],gaps=[],seen=new Set();
    let previous=null,hits=0,early=0,last=null;
    function push(list,value){list.push(value);if(list.length>60)list.shift();}
    const percentile=(list,f)=>list.length?[...list].sort((a,b)=>a-b)[Math.ceil(f*list.length)-1]:null;
    function record(timing,done,leads,at){
      const {requestedAt:start,receivedAt:end,page}=timing||{};
      const timed=[start,end,done].every(Number.isFinite)&&start>=0&&end>=start&&done>=end;
      if(timed&&page===0){
        push(samples,done-start);
        if(previous!==null&&start>previous)push(gaps,start-previous);
        previous=start;
      }
      for(const h of leads){
        const key=opportunity(h);
        if(seen.has(key))continue;
        seen.add(key);
        if(seen.size>1000)seen.delete(seen.values().next().value);
        hits++;
        const lead=h.retainedUntil?h.retainedUntil-at:null;
        if(lead>0)early++;
        last={name:h.name,at,lead,elapsed:timed?done-start:null};
      }
    }
    const report=()=>({n:samples.length,median:percentile(samples,.5),p90:percentile(samples,.9),
      gap:percentile(gaps,.5),hits,early,last});
    return {record,report};
  }
  return {alertsKey,alerts,alternative,cap,funds,units,unitOf,key,valid,validTeam,signature,total,fingerprint,armed,consume,rank,score,review,matches,lifetime,meter,
    historyKey,healthKey,opportunity,queue,trace,prepareAhead,connection};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomSniperCore;
