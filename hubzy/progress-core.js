'use strict';

// Projections belong to the local trainer. Never treat an interval without
// samples as downtime, or a counted knockout as a confirmed starter reward.
globalThis.RotomProgress=(()=>{
  const F=globalThis.RotomFarm??require('./farm-core');
  const minute=60000,hour=60*minute,day=24*hour,goal=150000;
  const key=nick=>'rotom:progress:v1:'+encodeURIComponent(nick);
  const date=at=>Math.floor((at-3*hour)/day);
  const nat=n=>Number.isSafeInteger(n)&&n>=0;
  const fresh=(at,now)=>nat(at)&&at<=now&&now-at<7*day;
  const list=a=>Array.isArray(a)?a:[];
  const label=s=>typeof s==='string'&&s.length>0&&s.length<=96;
  const number=s=>Number(s.replaceAll('.',''));
  // Poképédia → Níveis e XP. Reject levels beyond exact integer precision.
  function xp(level){
    if(!nat(level)||!level||level>80000)return null;
    return (level**3-6*level**2+17*level-12)/3*50;
  }
  function current(level,title){
    const match=/Faltam?\s+([\d.]+)\s+xp para o nível\s+([\d.]+)\s*\(([\d.]+)\s*\/\s*([\d.]+)\s*xp\)/i.exec(title);
    if(!match||xp(level)==null||xp(level+1)==null)return null;
    const [left,next,value,total]=match.slice(1).map(number);
    return next===level+1&&left+value===total&&total===xp(next)-xp(level)?value:null;
  }
  function forecast(level,partial,target,rate){
    if(xp(level)==null||xp(target)==null||target<=level||!Number.isFinite(rate)||rate<=0)return null;
    const step=xp(level+1)-xp(level),need=xp(target)-xp(level);
    if(nat(partial)&&partial<step)return {ms:(need-partial)*hour/rate,exact:true};
    return {ms:need*hour/rate,exact:false};
  }
  function starter(text){
    const m=/([\d.]+)\s*abates como pok[eé]mon ativo\b/i.exec(text);
    const left=/faltam\s*([\d.]+)\s*para Ao2/i.exec(text);
    if(!m||!/habilidades do inicial/i.test(text))return null;
    const n=number(m[1]);
    return nat(n)&&(n>=goal||left&&number(left[1])+n===goal)?n:null;
  }
  // Only timers from the XP breakdown. Ignore unrelated live bonuses and
  // store offers. A rounded display is an approximate expiry, not a receipt.
  const names=['XP Boost Pokemon','XP Boost','VIP','Boost da Guild','Bônus Twitch','Bônus na Kick',
    'Boost dos Atrasados','Boost do Sacrifício Shiny','Boost do Sacrifício','Guild no ranking','Raid Gigantamax','Evento'];
  function timers(text,at){
    const flat=text.replace(/\s+/g,' ').trim();
    if(!/agora cada abate paga/i.test(flat))return null;
    const result=[];
    const parts=flat.split(/(?:desligado|valendo|acaba em\s*((?:\d+\s*[dhms]\s*)+))/i);
    for(let i=0;i<parts.length-1;i+=2){
      if(!parts[i+1])continue;
      const name=names.find(n=>parts[i].includes(n));
      const ms=[...parts[i+1].matchAll(/(\d+)\s*([dhms])/gi)].reduce((s,m)=>
        s+Number(m[1])*({d:day,h:hour,m:minute,s:1000})[m[2].toLowerCase()],0);
      if(name&&ms<=3650*day)result.push({name,end:at+ms});
    }
    return result.length||/desligado/i.test(flat)?result:null;
  }
  function load(data,now){
    const a=data?.initial;
    const initial=label(a?.id)&&label(a.name)&&nat(a.count)&&nat(a.extra)&&fresh(a.at,now)?
      {id:a.id,name:a.name,count:a.count,extra:a.extra,at:a.at}:null;
    return {initial,last:fresh(data?.last,now)?data.last:0,
      timers:list(data?.timers).filter(t=>names.includes(t?.name)&&nat(t.end)&&t.end>now-day).slice(0,names.length),
      gaps:list(data?.gaps).filter(g=>fresh(g?.to,now)&&nat(g.from)&&g.to-g.from>90000).slice(0,48),
      samples:list(data?.samples).filter(s=>fresh(s?.at,now)&&label(s.name)&&label(s.slug)&&
        typeof s.context==='string'&&s.context.length<256&&[s.kills,s.xp,s.ms,s.level].every(nat)&&s.ms>0).slice(0,48)};
  }
  function confirm(state,actor,count,now){
    if(!actor||!label(actor.id)||!label(actor.name)||!nat(count))return;
    state.initial={id:actor.id,name:actor.name,count,extra:0,at:now};
  }
  function status(state,now,{paused,taken,offline}){
    if(paused)return 'Medição pausada';
    if(taken)return 'Sessão pausada pelo jogo';
    if(offline)return 'Conexão interrompida';
    if(state.last&&now-state.last>90000)return 'Sem abates há '+elapsed(now-state.last);
    return '';
  }
  function elapsed(ms){
    if(!Number.isFinite(ms)||ms<0)return '—';
    if(ms<minute)return '< 1 min';
    const m=Math.ceil(ms/minute);
    return ((m>=60?Math.floor(m/60)+'h ':'')+(m%60?m%60+' min':'')).trim();
  }
  function signal(state,at,actor){
    if(state.last&&at-state.last>90000)state.gaps=[{from:state.last,to:at},...state.gaps].slice(0,48);
    if(at<=state.last)return;
    state.last=at;
    const a=state.initial;
    if(a&&actor?.id===a.id&&at>a.at&&a.count+a.extra<goal)a.extra++;
  }
  // First use only. A minute has two real timestamps. Daily aggregates have
  // no such boundaries and must never be used to reconstruct interruptions.
  function gaps(data,nick,now){
    const from=now-day;
    const rows=F.hourKeys(nick,from,now).flatMap(k=>list(data[k]).filter(r=>
      nat(r?.first)&&nat(r.at)&&r.first>=from&&r.first<=r.at&&r.at<=now&&
      Math.floor(r.first/minute)===Math.floor(r.at/minute)&&F.hourKey(nick,r.at)===k));
    const result=[];
    let last=0;
    for(const r of rows.sort((a,b)=>a.first-b.first)){
      if(last&&r.first-last>90000)result.push({from:last,to:r.first});
      last=Math.max(last,r.at);
    }
    return result.slice(-48).reverse();
  }
  // Only compare intervals for the same active Pokémon, bike, XP multiplier,
  // event and confirmed Ao2 state. Do not mix legacy farm totals into this set.
  function context(state,r,actor,bonus){
    if(!actor||!nat(bonus)||r.bike==='unknown')return '';
    const a=state.initial;
    const phase=a&&a.id===actor.id?(a.count>=goal?'ao2':'training'):'unknown';
    return JSON.stringify([actor.id,phase,r.bike,r.bonus,bonus]);
  }
  function measure(state,r,d,ctx){
    if(!ctx||!d.ms)return;
    const {slug,name,level,at}=r;
    const s=state.samples.find(x=>x.context===ctx&&x.slug===slug&&x.level===level&&date(x.at)===date(at))
      ||{context:ctx,name,slug,level,kills:0,xp:0,ms:0};
    s.kills+=d.kills;s.xp+=d.xp;s.ms+=d.ms;s.at=at;
    state.samples=[s,...state.samples.filter(x=>x!==s&&fresh(x.at,at))].slice(0,48);
  }
  function suggest(state,ctx,slug,now,actor){
    const by=new Map();
    for(const r of state.samples){
      if(!ctx||r.context!==ctx||!fresh(r.at,now))continue;
      const id=JSON.stringify([r.slug,r.level]);
      const s=by.get(id)||{name:r.name,slug:r.slug,level:r.level,ms:0,kills:0,xp:0};
      s.kills+=r.kills;s.xp+=r.xp;s.ms+=r.ms;by.set(id,s);
    }
    const rows=[...by.values()].filter(F.ready),active=rows.find(r=>r.slug===slug);
    const a=state.initial,training=a&&a.count<goal&&a.count+a.extra<goal&&a.id===actor?.id;
    const metric=training?'kills':'xp';
    const ranked=rows.sort((a,b)=>F.rate(b,metric)-F.rate(a,metric));
    const winner=active&&ranked.length>1&&F.rate(ranked[0],metric)>F.rate(ranked[1],metric)?ranked[0]:null;
    return {winner,active,metric,rows};
  }
  function daily(entries,balances,now){
    const days=new Map();
    function row(at){
      const k=date(at);
      if(!days.has(k))days.set(k,{day:k,ms:0,kills:0,xp:0,net:0,levels:[]});
      return days.get(k);
    }
    for(const r of entries){
      if(!fresh(r.at,now))continue;
      const d=row(r.at);
      d.ms+=r.ms;d.kills+=r.kills;d.xp+=r.xp;
      d.net=r.unknown||d.net===null?null:d.net+r.gold-r.cost;
    }
    for(const b of list(balances))if(fresh(b?.at,now)&&nat(b.level)&&b.level)row(b.at).levels.push(b.level);
    return [...days.values()].sort((a,b)=>b.day-a.day).slice(0,7);
  }
  return {key,goal,xp,current,forecast,starter,timers,load,confirm,status,elapsed,signal,gaps,context,measure,suggest,daily};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomProgress;
